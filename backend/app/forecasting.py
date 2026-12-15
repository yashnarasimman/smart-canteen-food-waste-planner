from datetime import timedelta

import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestRegressor


def make_forecast(records, horizon, method, events):
    observations = [r for r in records if not r.stockout]
    censored_count = len(records) - len(observations)
    if not observations:
        raise ValueError("At least one non-stock-out daily record is required to forecast demand.")

    data = pd.DataFrame(
        [{"date": r.record_date, "demand": r.sold} for r in observations]
    ).sort_values("date")
    series = data.set_index("date")["demand"].astype(float)
    selected = method
    if method == "auto":
        selected = "random_forest" if len(series) >= 28 else "seasonal" if len(series) >= 14 else "rolling"
    if selected == "random_forest" and len(series) < 14:
        selected = "rolling"

    values = series.to_numpy()
    last_day = data["date"].iloc[-1]
    if selected == "seasonal" and len(values) >= 14:
        by_weekday = data.assign(weekday=data["date"].map(lambda day: day.weekday())).groupby("weekday")["demand"].mean()
        predictions = [
            float(by_weekday.get((last_day + timedelta(days=step + 1)).weekday(), np.mean(values)))
            for step in range(horizon)
        ]
    elif selected == "random_forest" and len(values) >= 14:
        frame = pd.DataFrame({"demand": values})
        frame["lag_1"] = frame["demand"].shift(1)
        frame["lag_7"] = frame["demand"].shift(7)
        frame["weekday"] = [(d.weekday()) for d in data["date"]]
        frame = frame.dropna()
        features = ["lag_1", "lag_7", "weekday"]
        model = RandomForestRegressor(n_estimators=100, random_state=17, min_samples_leaf=2)
        model.fit(frame[features], frame["demand"])
        rolling = list(values)
        predictions = []
        for step in range(1, horizon + 1):
            x = pd.DataFrame([{
                "lag_1": rolling[-1],
                "lag_7": rolling[-7] if len(rolling) >= 7 else float(np.mean(rolling)),
                "weekday": (last_day + timedelta(days=step)).weekday(),
            }])
            value = max(0.0, float(model.predict(x[features])[0]))
            predictions.append(value)
            rolling.append(value)
    else:
        selected = "rolling" if selected not in ("rolling", "seasonal") else selected
        window = min(7, len(values))
        mean = float(np.mean(values[-window:]))
        predictions = [mean] * horizon

    spread = float(np.std(values, ddof=1)) if len(values) > 1 else 0.0
    event_by_date = {e.scheduled_for: e for e in events if e.status == "planned"}
    start = max(r.record_date for r in records) + timedelta(days=1)
    days = []
    for i, raw in enumerate(predictions):
        forecast_date = start + timedelta(days=i)
        event = event_by_date.get(forecast_date)
        multiplier = event.demand_multiplier if event else 1.0
        demand = max(0.0, raw * multiplier)
        days.append({
            "date": forecast_date.isoformat(),
            "demand": round(demand, 1),
            "lower": round(max(0.0, demand - 1.96 * spread), 1),
            "upper": round(demand + 1.96 * spread, 1),
            "event": event.name if event else None,
        })
    return {
        "method": selected,
        "requested_method": method,
        "days": days,
        "censored_records_excluded": censored_count,
        "training_records": len(observations),
        "uncertainty_note": "Intervals use historical non-stock-out demand variability; censored stock-out records are excluded.",
        "recommended_quantity": int(round(float(np.mean([d["demand"] for d in days])))),
    }
