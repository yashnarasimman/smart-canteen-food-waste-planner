from datetime import date, timedelta

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from backend.app.database import Base, get_db
from backend.app.main import app


engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
TestingSession = sessionmaker(bind=engine, autoflush=False, autocommit=False)
Base.metadata.create_all(bind=engine)


def override_db():
    db = TestingSession()
    try:
        yield db
    finally:
        db.close()


app.dependency_overrides[get_db] = override_db
client = TestClient(app)


def setup_function():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)


def test_record_derives_leftover_and_rejects_unbalanced_record():
    item = client.post("/api/items", json={"name": "Rice", "unit_cost": 1.5}).json()
    response = client.post("/api/records", json={
        "item_id": item["id"], "record_date": "2026-01-01",
        "prepared": 20, "sold": 15,
    })
    assert response.status_code == 201
    assert response.json()["leftover"] == 5
    invalid = client.post("/api/records", json={
        "item_id": item["id"], "record_date": "2026-01-02",
        "prepared": 20, "sold": 15, "leftover": 2,
    })
    assert invalid.status_code == 422
    update = client.put(f"/api/records/{response.json()['id']}", json={
        "item_id": item["id"], "record_date": "2026-01-01",
        "prepared": 22, "sold": 15, "leftover": 7,
    })
    assert update.status_code == 200
    assert update.json()["prepared"] == 22
    assert client.delete(f"/api/records/{response.json()['id']}").status_code == 204


def test_stockout_is_counted_as_censored_not_used_as_training_data():
    item = client.post("/api/items", json={"name": "Soup"}).json()
    for i in range(6):
        client.post("/api/records", json={
            "item_id": item["id"], "record_date": (date.today() - timedelta(days=6-i)).isoformat(),
            "prepared": 10, "sold": 10 if i == 5 else 7, "leftover": 0 if i == 5 else 3,
            "stockout": i == 5,
        })
    result = client.post("/api/forecasts", json={"item_id": item["id"], "horizon": 2, "method": "rolling"})
    assert result.status_code == 200
    assert result.json()["censored_records_excluded"] == 1
    assert result.json()["training_records"] == 5
    assert result.json()["days"][0]["demand"] == 7


def test_cancelled_event_does_not_inflate_forecast_and_penalty_changes_simulation_cost():
    item = client.post("/api/items", json={"name": "Noodles", "unit_cost": 1}).json()
    latest = date.today()
    for i, demand in enumerate([8, 10, 12, 10, 8, 12, 10]):
        client.post("/api/records", json={
            "item_id": item["id"], "record_date": (latest - timedelta(days=6-i)).isoformat(),
            "prepared": 15, "sold": demand, "leftover": 15-demand,
        })
    event_date = latest + timedelta(days=1)
    event = client.post("/api/events", json={
        "name": "Campus fair", "scheduled_for": event_date.isoformat(), "demand_multiplier": 2.0,
    }).json()
    cancelled = client.put(f"/api/events/{event['id']}", json={
        "name": "Campus fair", "scheduled_for": event_date.isoformat(),
        "demand_multiplier": 2.0, "status": "cancelled",
    })
    assert cancelled.status_code == 200
    forecast = client.post("/api/forecasts", json={"item_id": item["id"], "horizon": 1, "method": "rolling"}).json()
    assert forecast["days"][0]["demand"] == 10
    low = client.post("/api/simulations", json={"item_id": item["id"], "shortage_penalty": 1}).json()
    high = client.post("/api/simulations", json={"item_id": item["id"], "shortage_penalty": 5}).json()
    assert len(high["policies"]) == 3
    assert high["policies"][0]["lost_sales_cost"] > low["policies"][0]["lost_sales_cost"]
    week = client.post("/api/simulations", json={
        "item_id": item["id"], "shortage_penalty": 1, "horizon": 7,
    }).json()
    day = client.post("/api/simulations", json={
        "item_id": item["id"], "shortage_penalty": 1, "horizon": 1,
    }).json()
    assert abs(week["policies"][0]["total_cost"] - day["policies"][0]["total_cost"] * 7) < 0.05


def test_csv_import_is_atomic_and_override_is_persisted():
    item = client.post("/api/items", json={"name": "Lentil curry", "unit_cost": 2.5}).json()
    invalid_csv = (
        "date,item_name,prepared,sold,leftover\n"
        "2026-02-01,Lentil curry,10,7,3\n"
        "2026-02-02,Lentil curry,10,8,1\n"
    )
    invalid = client.post(
        "/api/records/upload-csv",
        files={"file": ("records.csv", invalid_csv, "text/csv")},
    )
    assert invalid.status_code == 422
    assert client.get("/api/records").json() == []

    valid_csv = "date,item_name,prepared,sold,leftover,disposed,stockout\n2026-02-01,Lentil curry,10,7,,,false\n"
    uploaded = client.post(
        "/api/records/upload-csv",
        files={"file": ("records.csv", valid_csv, "text/csv")},
    )
    assert uploaded.status_code == 200
    assert uploaded.json()["imported"] == 1
    forecast = client.post("/api/forecasts", json={"item_id": item["id"], "method": "rolling"}).json()
    saved = client.post("/api/overrides", json={
        "item_id": item["id"], "forecast_id": forecast["forecast_id"],
        "recommended_quantity": 7, "approved_quantity": 6,
        "reason": "Lower attendance expected", "manager_name": "Asha Rao",
    })
    assert saved.status_code == 201
    assert saved.json()["approved_quantity"] == 6
    assert client.get("/api/overrides").json()[0]["reason"] == "Lower attendance expected"
