# Testing and acceptance scenarios

## Automated checks

Run from the repository root after installing `backend\requirements.txt`:

```powershell
python -m pytest backend\tests -q
```

The API tests use an isolated in-memory SQLite database and cover quantity reconciliation, censored stock-outs, event cancellation, and shortage-penalty sensitivity.

## Acceptance tests

| ID | Scenario | Expected behavior | Test coverage |
|---|---|---|---|
| AT-01 | A best-selling item sells out early | Record the stock-out and observed sales, but do not treat observed sales as uncensored demand. Forecast response reports censored rows excluded and trains on remaining non-stock-out history. | `test_stockout_is_counted_as_censored_not_used_as_training_data` |
| AT-02 | One planned event is cancelled | A planned event can multiply demand on its scheduled day. Changing its status to `cancelled` removes that uplift from subsequent forecasts. | `test_cancelled_event_does_not_inflate_forecast_and_penalty_changes_simulation_cost` |
| AT-03 | Manager changes the shortage penalty | Policy quantities remain driven by demand history, while estimated lost-sales and total costs respond to the configured per-unit shortage penalty. | `test_cancelled_event_does_not_inflate_forecast_and_penalty_changes_simulation_cost` |

## Interpretation

Policy comparison is a historical back-test over recorded non-stock-out days, not actual future cost or a claimed financial saving. Waste cost uses each item's recorded unit cost; shortage penalty is a user-provided assumption. Forecast intervals use historical variability and should be treated as approximate.
