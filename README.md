# Smart Canteen Food Waste Planner

A web application for tracking canteen inventory and daily production, forecasting demand, comparing preparation policies, and documenting manager overrides. Recorded observations are kept separate from forecasts and simulated estimates.

## Project overview

- **Frontend:** React, Vite, Tailwind CSS, Recharts, Lucide React
- **Backend:** FastAPI, SQLAlchemy, Pandas, NumPy, scikit-learn
- **Database:** SQLite for local development; PostgreSQL via `DATABASE_URL` in production
- **API docs:** Swagger UI at `/docs`

## Requirements

- Python 3.10+
- Node.js 20+
- npm
- VS Code (recommended)
- PostgreSQL for a persistent hosted deployment

## Architecture

The React single-page application calls the FastAPI REST API. FastAPI validates requests with Pydantic, uses SQLAlchemy for persistence, and keeps forecast/simulation outputs separate from recorded observations. `DATABASE_URL` selects SQLite or PostgreSQL; `CORS_ORIGINS` controls allowed browser origins.

## Database design

| Table | Purpose |
|---|---|
| `users` | Optional manager identities for override attribution |
| `food_items` | Inventory items, unit cost, and current stock |
| `daily_records` | Prepared, sold, leftover, disposed, and stock-out observations |
| `events` | Planned events and cancellation status |
| `forecasts` | Saved forecast outputs and method/uncertainty metadata |
| `simulations` | Saved three-policy cost comparisons |
| `manager_overrides` | Recommended versus approved preparation quantities |

Daily records enforce non-negative quantities and the balance `prepared = sold + leftover + disposed`. When no leftover is supplied, the API derives it. A stock-out observation is treated as censored demand and excluded from uncensored training observations; recorded sales are never relabeled as total demand.

## Installation and execution (PowerShell)

From the project root:

```powershell
py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r backend\requirements.txt
Copy-Item .env.example .env
uvicorn app.main:app --app-dir backend --reload --host 127.0.0.1 --port 8001
```

In a second VS Code terminal:

```powershell
cd frontend
Copy-Item .env.example .env
npm install
npm run dev
```

Open `http://localhost:5173`. The API is at `http://127.0.0.1:8001`; interactive docs are at `http://127.0.0.1:8001/docs`.

If PowerShell blocks virtual-environment activation, run `Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass` in that terminal and activate again.

## Database initialization and schema changes

On first backend startup, SQLAlchemy creates the required tables automatically. Local SQLite data is stored in `canteen.db` in the backend process's working directory; this file is ignored by Git. For PostgreSQL, create an empty database and set `DATABASE_URL` before starting the service. This initial project version uses table creation rather than Alembic migrations; before changing an existing production schema, take a database backup and apply an explicit migration plan rather than dropping tables.

## API overview

- `GET/POST/PUT/DELETE /api/items` — inventory CRUD
- `GET/POST/PUT/DELETE /api/records` — daily-record CRUD and balance validation
- `POST /api/records/upload-csv` — validate and import a CSV (all-or-nothing)
- `GET/POST/PUT/DELETE /api/events` — planned event CRUD/cancellation
- `POST /api/forecasts` — rolling, seasonal, or random-forest forecast; persists result
- `GET /api/forecasts` — retrieve saved forecast history
- `POST /api/simulations` — compare three policies and persist cost estimates
- `GET /api/simulations` — retrieve saved simulation history
- `POST /api/overrides` — save a manager's approved quantity and reason
- `GET /api/analytics/summary` — current database-backed dashboard totals
- `GET /api/health` — service/database health

See the live Swagger UI for request/response schemas.

## CSV format

Required headers: `date,item_name,prepared,sold`. Optional headers: `leftover,disposed,stockout`. Dates use ISO format (`YYYY-MM-DD`); quantities are non-negative integers. Each row must satisfy the quantity balance; omitted leftovers are derived. Existing inventory items are matched by name, case-insensitively. Invalid files are rejected without partially importing rows.

## Testing

From the project root:

```powershell
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
python -m pytest backend\tests -q
```

Acceptance scenarios and expected behavior are documented in [docs/testing.md](docs/testing.md).

## Deployment

The repository is deployable as two services: backend on Render, frontend on Vercel, with a managed PostgreSQL database. Never commit `.env` or production credentials.

1. Push this project to a GitHub repository (see below).
2. Create a managed PostgreSQL database and set Render's `DATABASE_URL` to its internal connection URL. Set `CORS_ORIGINS` to the exact Vercel origin.
3. Create a Render Web Service from the repository. Root directory: `backend`; build command: `pip install -r requirements.txt`; start command: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`. Set `DATABASE_URL`, `CORS_ORIGINS`, and `ENVIRONMENT=production`.
4. Create a Vercel project using `frontend` as its root directory. Set `VITE_API_BASE_URL` to the Render service origin (without a trailing slash), then deploy.
5. Add the final Vercel origin to Render's `CORS_ORIGINS`; redeploy if needed. Verify `/api/health`, `/docs`, browser requests, and persistence after a service restart.

Deployment cannot be claimed complete until accounts, database, and public URLs are configured and tested. This local workspace does not contain deployment credentials.

## GitHub setup

Create an empty repository on GitHub, then run in PowerShell from the project root:

```powershell
git init
git add .
git commit -m "Build smart canteen food waste planner"
git branch -M main
git remote add origin https://github.com/<YOUR-USERNAME>/<YOUR-REPOSITORY>.git
git push -u origin main
```

Replace the placeholder remote with your repository URL. Check `git status` and confirm `.env` is not listed before pushing.

## Limitations and future enhancements

Forecasts are decision-support estimates, not guarantees. Seasonal performance needs sufficient, representative history; the random-forest option requires a minimum history and falls back explicitly. Stock-out days have unknown true demand and are excluded rather than imputed. The initial version has no authentication/authorization; deploy only for trusted demonstration use until manager accounts and access controls are added. Consider event attendance inputs, holiday calendars, richer censored-demand models, database migrations, and role-based access before production use.
