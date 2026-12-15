import json
import os
from io import BytesIO

import numpy as np
import pandas as pd
from fastapi import Depends, FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from . import models, schemas
from .database import Base, engine, get_db
from .forecasting import make_forecast


Base.metadata.create_all(bind=engine)
app = FastAPI(title="Smart Canteen Food Waste Planner API", version="1.0.0")
origins = [origin.strip() for origin in os.getenv("CORS_ORIGINS", "http://localhost:5173").split(",") if origin.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def commit_or_conflict(db: Session, message="A record with these values already exists."):
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail=message) from exc


@app.get("/api/health")
def health(db: Session = Depends(get_db)):
    db.execute(func.count(models.FoodItem.id))
    return {"status": "ok", "database": "connected"}


@app.get("/api/items", response_model=list[schemas.ItemOut])
def list_items(db: Session = Depends(get_db)):
    return db.query(models.FoodItem).order_by(models.FoodItem.name).all()


@app.post("/api/items", response_model=schemas.ItemOut, status_code=201)
def create_item(payload: schemas.ItemCreate, db: Session = Depends(get_db)):
    item = models.FoodItem(**payload.model_dump())
    db.add(item)
    commit_or_conflict(db, "An inventory item with this name already exists.")
    db.refresh(item)
    return item


@app.put("/api/items/{item_id}", response_model=schemas.ItemOut)
def update_item(item_id: int, payload: schemas.ItemUpdate, db: Session = Depends(get_db)):
    item = db.get(models.FoodItem, item_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Inventory item not found.")
    for key, value in payload.model_dump().items():
        setattr(item, key, value)
    commit_or_conflict(db, "An inventory item with this name already exists.")
    db.refresh(item)
    return item


@app.delete("/api/items/{item_id}", status_code=204)
def delete_item(item_id: int, db: Session = Depends(get_db)):
    item = db.get(models.FoodItem, item_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Inventory item not found.")
    db.delete(item)
    db.commit()


@app.get("/api/records", response_model=list[schemas.RecordOut])
def list_records(item_id: int | None = None, limit: int = 500, db: Session = Depends(get_db)):
    query = db.query(models.DailyRecord)
    if item_id is not None:
        query = query.filter(models.DailyRecord.item_id == item_id)
    return query.order_by(models.DailyRecord.record_date.desc(), models.DailyRecord.id.desc()).limit(min(limit, 2000)).all()


@app.post("/api/records", response_model=schemas.RecordOut, status_code=201)
def create_record(payload: schemas.RecordCreate, db: Session = Depends(get_db)):
    if db.get(models.FoodItem, payload.item_id) is None:
        raise HTTPException(status_code=404, detail="Inventory item not found.")
    record = models.DailyRecord(**payload.model_dump())
    db.add(record)
    db.commit()
    db.refresh(record)
    return record


@app.put("/api/records/{record_id}", response_model=schemas.RecordOut)
def update_record(record_id: int, payload: schemas.RecordCreate, db: Session = Depends(get_db)):
    record = db.get(models.DailyRecord, record_id)
    if record is None:
        raise HTTPException(status_code=404, detail="Daily record not found.")
    if db.get(models.FoodItem, payload.item_id) is None:
        raise HTTPException(status_code=404, detail="Inventory item not found.")
    for key, value in payload.model_dump().items():
        setattr(record, key, value)
    db.commit()
    db.refresh(record)
    return record


@app.delete("/api/records/{record_id}", status_code=204)
def delete_record(record_id: int, db: Session = Depends(get_db)):
    record = db.get(models.DailyRecord, record_id)
    if record is None:
        raise HTTPException(status_code=404, detail="Daily record not found.")
    db.delete(record)
    db.commit()


@app.post("/api/records/upload-csv")
async def upload_csv(file: UploadFile = File(...), db: Session = Depends(get_db)):
    if not file.filename or not file.filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Upload a .csv file.")
    try:
        content = await file.read()
        frame = pd.read_csv(BytesIO(content))
    except Exception as exc:
        raise HTTPException(status_code=400, detail="CSV could not be parsed.") from exc
    required = {"date", "item_name", "prepared", "sold"}
    if not required.issubset(frame.columns) or frame.empty:
        raise HTTPException(status_code=422, detail=f"CSV must contain rows and columns: {', '.join(sorted(required))}.")
    allowed = required | {"leftover", "disposed", "stockout"}
    if set(frame.columns) - allowed:
        raise HTTPException(status_code=422, detail="CSV contains unsupported columns.")
    items = {item.name.casefold(): item for item in db.query(models.FoodItem).all()}
    pending = []
    errors = []
    for index, row in frame.iterrows():
        row_number = int(index) + 2
        try:
            name = str(row["item_name"]).strip()
            item = items.get(name.casefold())
            if not name or item is None:
                raise ValueError(f"unknown inventory item '{name}'")
            day_value = str(row["date"]).strip()
            day = pd.to_datetime(day_value, format="%Y-%m-%d", errors="raise").date()
            prepared, sold = int(row["prepared"]), int(row["sold"])
            disposed_value = row.get("disposed", 0)
            disposed = 0 if pd.isna(disposed_value) else int(disposed_value)
            leftover_value = row.get("leftover")
            leftover = prepared - sold - disposed if pd.isna(leftover_value) else int(leftover_value)
            stockout_value = row.get("stockout", False)
            if pd.isna(stockout_value):
                stockout = False
            else:
                normalized = str(stockout_value).strip().lower()
                if normalized not in ("true", "false", "1", "0", "yes", "no"):
                    raise ValueError("stockout must be true/false, yes/no, or 1/0")
                stockout = normalized in ("true", "1", "yes")
            if min(prepared, sold, disposed, leftover) < 0 or prepared != sold + disposed + leftover:
                raise ValueError("prepared must equal sold + leftover + disposed; all quantities must be non-negative")
            pending.append(models.DailyRecord(item_id=item.id, record_date=day, prepared=prepared, sold=sold, leftover=leftover, disposed=disposed, stockout=stockout))
        except (ValueError, TypeError, OverflowError) as exc:
            errors.append(f"Row {row_number}: {exc}")
    if errors:
        raise HTTPException(status_code=422, detail={"message": "No rows imported; correct the CSV and retry.", "errors": errors[:20]})
    db.add_all(pending)
    db.commit()
    return {"imported": len(pending), "message": f"Imported {len(pending)} observed records."}


@app.get("/api/events", response_model=list[schemas.EventOut])
def list_events(db: Session = Depends(get_db)):
    return db.query(models.Event).order_by(models.Event.scheduled_for.desc()).all()


@app.post("/api/events", response_model=schemas.EventOut, status_code=201)
def create_event(payload: schemas.EventCreate, db: Session = Depends(get_db)):
    event = models.Event(**payload.model_dump())
    db.add(event)
    db.commit()
    db.refresh(event)
    return event


@app.put("/api/events/{event_id}", response_model=schemas.EventOut)
def update_event(event_id: int, payload: schemas.EventCreate, db: Session = Depends(get_db)):
    event = db.get(models.Event, event_id)
    if event is None:
        raise HTTPException(status_code=404, detail="Event not found.")
    for key, value in payload.model_dump().items():
        setattr(event, key, value)
    db.commit()
    db.refresh(event)
    return event


@app.delete("/api/events/{event_id}", status_code=204)
def delete_event(event_id: int, db: Session = Depends(get_db)):
    event = db.get(models.Event, event_id)
    if event is None:
        raise HTTPException(status_code=404, detail="Event not found.")
    db.delete(event)
    db.commit()


@app.post("/api/forecasts")
def create_forecast(payload: schemas.ForecastRequest, db: Session = Depends(get_db)):
    item = db.get(models.FoodItem, payload.item_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Inventory item not found.")
    records = db.query(models.DailyRecord).filter_by(item_id=payload.item_id).order_by(models.DailyRecord.record_date).all()
    events = db.query(models.Event).filter(models.Event.status == "planned").all()
    try:
        result = make_forecast(records, payload.horizon, payload.method, events)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    result["item_id"] = item.id
    result["item_name"] = item.name
    saved = models.Forecast(item_id=item.id, method=result["method"], horizon=payload.horizon, payload=json.dumps(result))
    db.add(saved)
    db.commit()
    result["forecast_id"] = saved.id
    return result


@app.get("/api/forecasts")
def list_forecasts(item_id: int | None = None, limit: int = 100, db: Session = Depends(get_db)):
    query = db.query(models.Forecast)
    if item_id is not None:
        query = query.filter(models.Forecast.item_id == item_id)
    rows = query.order_by(models.Forecast.created_at.desc()).limit(min(limit, 500)).all()
    return [
        {**json.loads(row.payload), "forecast_id": row.id, "created_at": row.created_at.isoformat()}
        for row in rows
    ]


@app.post("/api/simulations")
def create_simulation(payload: schemas.SimulationRequest, db: Session = Depends(get_db)):
    item = db.get(models.FoodItem, payload.item_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Inventory item not found.")
    records = db.query(models.DailyRecord).filter_by(item_id=payload.item_id, stockout=False).order_by(models.DailyRecord.record_date).all()
    if not records:
        raise HTTPException(status_code=422, detail="At least one non-stock-out observation is required for simulation.")
    history = np.array([record.sold for record in records], dtype=float)
    mean = float(np.mean(history))
    spread = float(np.std(history, ddof=1)) if len(history) > 1 else 0.0
    unit_cost = item.unit_cost if payload.unit_cost is None else payload.unit_cost
    policies = [
        ("Lean prep", max(0, int(round(mean)))),
        ("Balanced prep", max(0, int(round(mean + 0.5 * spread)))),
        ("Buffer prep", max(0, int(round(mean + 1.28 * spread)))),
    ]
    results = []
    for name, quantity in policies:
        overage = np.maximum(quantity - history, 0)
        shortage = np.maximum(history - quantity, 0)
        waste_units = float(np.mean(overage) * payload.horizon)
        shortage_units = float(np.mean(shortage) * payload.horizon)
        waste_cost = waste_units * unit_cost
        lost_sales_cost = shortage_units * payload.shortage_penalty
        results.append({
            "policy": name,
            "prep_quantity": quantity,
            "expected_waste_units": round(waste_units, 2),
            "expected_shortage_units": round(shortage_units, 2),
            "waste_cost": round(waste_cost, 2),
            "lost_sales_cost": round(lost_sales_cost, 2),
            "total_cost": round(waste_cost + lost_sales_cost, 2),
        })
    result = {
        "item_id": item.id,
        "item_name": item.name,
        "horizon": payload.horizon,
        "unit_cost": unit_cost,
        "shortage_penalty": payload.shortage_penalty,
        "historical_observations": len(history),
        "policies": results,
        "note": "Illustrative historical back-test scaled to the selected horizon; costs are estimates, not actual transactions.",
    }
    saved = models.Simulation(item_id=item.id, horizon=payload.horizon, shortage_penalty=payload.shortage_penalty, payload=json.dumps(result))
    db.add(saved)
    db.commit()
    result["simulation_id"] = saved.id
    return result


@app.get("/api/simulations")
def list_simulations(item_id: int | None = None, limit: int = 100, db: Session = Depends(get_db)):
    query = db.query(models.Simulation)
    if item_id is not None:
        query = query.filter(models.Simulation.item_id == item_id)
    rows = query.order_by(models.Simulation.created_at.desc()).limit(min(limit, 500)).all()
    return [
        {**json.loads(row.payload), "simulation_id": row.id, "created_at": row.created_at.isoformat()}
        for row in rows
    ]


@app.post("/api/overrides", status_code=201)
def create_override(payload: schemas.OverrideRequest, db: Session = Depends(get_db)):
    if db.get(models.FoodItem, payload.item_id) is None:
        raise HTTPException(status_code=404, detail="Inventory item not found.")
    if payload.forecast_id is not None:
        forecast = db.get(models.Forecast, payload.forecast_id)
        if forecast is None or forecast.item_id != payload.item_id:
            raise HTTPException(status_code=404, detail="Forecast not found for this inventory item.")
    manager = None
    if payload.manager_name:
        email = f"manager-{payload.manager_name.strip().casefold().replace(' ', '-')}@local.invalid"
        manager = db.query(models.User).filter_by(email=email).first()
        if manager is None:
            manager = models.User(name=payload.manager_name.strip(), email=email)
            db.add(manager)
            db.flush()
    override = models.ManagerOverride(
        item_id=payload.item_id,
        manager_id=manager.id if manager else None,
        forecast_id=payload.forecast_id,
        recommended_quantity=payload.recommended_quantity,
        approved_quantity=payload.approved_quantity,
        reason=payload.reason,
    )
    db.add(override)
    db.commit()
    db.refresh(override)
    return {"id": override.id, "item_id": override.item_id, "recommended_quantity": override.recommended_quantity, "approved_quantity": override.approved_quantity, "reason": override.reason, "created_at": override.created_at}


@app.get("/api/overrides")
def list_overrides(db: Session = Depends(get_db)):
    return db.query(models.ManagerOverride).order_by(models.ManagerOverride.created_at.desc()).limit(100).all()


@app.get("/api/analytics/summary")
def analytics_summary(db: Session = Depends(get_db)):
    items = db.query(func.count(models.FoodItem.id)).scalar() or 0
    records = db.query(models.DailyRecord).all()
    prepared = sum(record.prepared for record in records)
    sold = sum(record.sold for record in records)
    leftover = sum(record.leftover for record in records)
    waste_cost = sum(record.leftover * record.item.unit_cost for record in records)
    return {
        "inventory_items": items,
        "recorded_days": len(records),
        "prepared_total": prepared,
        "sold_total": sold,
        "leftover_total": leftover,
        "waste_rate": round(leftover / prepared * 100, 1) if prepared else 0,
        "recorded_waste_cost": round(waste_cost, 2),
        "observations_are_real": True,
    }


@app.get("/api/analytics/daily")
def analytics_daily(db: Session = Depends(get_db)):
    rows = db.query(models.DailyRecord).order_by(models.DailyRecord.record_date).all()
    grouped = {}
    for row in rows:
        key = row.record_date.isoformat()
        entry = grouped.setdefault(key, {"date": key, "prepared": 0, "sold": 0, "leftover": 0})
        entry["prepared"] += row.prepared
        entry["sold"] += row.sold
        entry["leftover"] += row.leftover
    return list(grouped.values())[-30:]


@app.get("/api/analytics/waste")
def analytics_waste(db: Session = Depends(get_db)):
    rows = db.query(models.DailyRecord).all()
    grouped = {}
    for row in rows:
        entry = grouped.setdefault(row.item.name, {"item": row.item.name, "leftover": 0, "waste_cost": 0.0, "sold": 0})
        entry["leftover"] += row.leftover
        entry["sold"] += row.sold
        entry["waste_cost"] += row.leftover * row.item.unit_cost
    return sorted(grouped.values(), key=lambda row: row["leftover"], reverse=True)


@app.get("/api/settings")
def get_settings():
    return {"environment": os.getenv("ENVIRONMENT", "development"), "database": "postgresql" if not engine.url.drivername.startswith("sqlite") else "sqlite", "cors_origins": origins}
