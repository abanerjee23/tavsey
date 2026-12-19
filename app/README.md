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

## Try Plaid Sandbox

Use the client ID and **Sandbox** secret from the [Plaid Dashboard](https://dashboard.plaid.com/developers/keys). From `app/backend`, put `PLAID_CLIENT_ID` and `PLAID_SANDBOX_SECRET` in a local `.env.plaid` file as `NAME=value` on separate lines. This file is ignored by Git.

```sh
uv run --locked --env-file .env.plaid python -m tavsey.plaid_sandbox
```

The command creates a synthetic GBP account at Royal Bank of Plaid and waits for history. It checks for two posted rows netting £970, one pending row excluded from the total, and zero changes on the second sync. It removes the temporary Sandbox connection after the check. It uses the Sandbox API directly and keeps its working data in memory. Use [Sandbox Studio](https://dashboard.plaid.com/developers/sandbox) to try the separate Link consent flow.

## See Plaid Sandbox in Tavsey

With the local dashboard set up as above, use the same `DATABASE_URL` from `app/backend` to apply the database migration and run the worker.

```sh
uv run --locked python -m tavsey.db
uv run --locked --env-file .env.plaid python -m tavsey.worker sync-plaid-sandbox
```

Open [Accounts](http://127.0.0.1:3000/?view=accounts) and look for **Plaid Sandbox**. The worker keeps one synthetic connection in the local database, saves its cursor with each batch, and resumes from it when you rerun the command. Refresh the page after syncing. The account shows all imported activity independently of the selected budget month. Keep the local database private because it holds the Sandbox access token.

## Try the private bank connection

Use a Clerk development instance and a test user for this flow. In the web service's ignored `.env.local`, set `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, and `NEXT_PUBLIC_CLERK_SIGN_IN_URL=/sign-in`. Set `TAVSEY_OWNER_USER_ID` to the allowed Clerk user's ID and `TAVSEY_PRIVATE_API_KEY` to a random shared key. Set the same owner ID and shared key in the backend's ignored `.env.link`. The backend also needs `.env.plaid` with Sandbox credentials.

From `app/backend` with `DATABASE_URL` set, apply the migration and serve the API on loopback.

```sh
uv run --locked python -m tavsey.db
uv run --locked --env-file .env.plaid --env-file .env.link uvicorn tavsey.api:app --host 127.0.0.1 --port 8012
```

From `app/web`, run the app on the `localhost` hostname used by the browser for Clerk's local handshake.

```sh
TAVSEY_API_URL=http://127.0.0.1:8012 npm exec -- next dev --hostname localhost --port 3004
```

Open [Bank connection](http://localhost:3004/bank), sign in as the configured test user and choose **Connect a bank**. Use a [Plaid Sandbox test institution](https://plaid.com/docs/sandbox/institutions/) and test credentials. The connection imports transaction history and uses the saved sync cursor on subsequent syncs. **Disconnect bank** removes the Plaid connection and its imported rows. For a Sandbox bank that uses OAuth, register `http://localhost:3004/bank` in Plaid's allowed redirect URIs and set `PLAID_SANDBOX_REDIRECT_URI` to that URL in `.env.link` before restarting the API.

## Checks

Run the backend tests with a local PostgreSQL connection whose role can create schemas. The tests create and clean up their own temporary schemas.

```sh
cd backend
TAVSEY_TEST_DATABASE_URL="$DATABASE_URL" uv run python -m unittest discover -s tests -v
```

Run `npm run typecheck` and `npm run build` from the web folder.

## Current scope

This build uses a fixed synthetic identity and loopback services. Use invented records for this build. The October reconciliation requires the original plan, later revisions and statements with booked activity and balances for the in-scope accounts. Real data use requires the private import and identity controls in the build plan.
