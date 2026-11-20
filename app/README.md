# Tavsey local budget

The synthetic build runs a Next.js dashboard, a FastAPI service, a PostgreSQL database and a separate fixture worker. November 2026 starts with £600 projected savings, £580 net savings and £1,000 received salary. The Groceries bucket has a £26 pending purchase with a £30 posted counterpart. Confirming the match moves net savings to £550. The December sample includes a purchase booked in January.

## Run locally

Use Node.js 20.9 or newer, Python 3.12 or newer, uv and a local PostgreSQL database. Use a dedicated empty database and configure its connection before running the backend.

```sh
cd backend
uv sync --locked
export DATABASE_URL=postgresql://localhost/tavsey_dev
uv run python -m tavsey.db
uv run python -m tavsey.worker queue-demo
uv run python -m tavsey.worker once
uv run uvicorn tavsey.api:app --host 127.0.0.1 --port 8010
```

In a separate terminal, from the application folder:

```sh
cd web
npm ci
npm run dev
```

Open [the local dashboard](http://127.0.0.1:3000). A running worker can consume repeated fixture jobs using `uv run python -m tavsey.worker serve`. Re-queuing the fixture preserves saved decisions.

## Checks

Run the backend tests with a local PostgreSQL connection whose role can create schemas. The tests create and clean up their own temporary schemas.

```sh
cd backend
TAVSEY_TEST_DATABASE_URL="$DATABASE_URL" uv run python -m unittest discover -s tests -v
```

Run `npm run typecheck` and `npm run build` from the web folder.

## Current scope

This build uses a fixed synthetic identity and loopback services. Use invented records for this build. The October reconciliation requires the original plan, later revisions and statements with booked activity and balances for the in-scope accounts. Real data use requires the private import and identity controls in the build plan.
