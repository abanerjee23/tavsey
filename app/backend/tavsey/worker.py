import argparse
import sys
import time

from .db import connect
from .fixtures import import_demo
from .plaid_sandbox import PlaidError, configured_request
from .sandbox_activity import sync_sandbox_activity


def enqueue_fixture():
    with connect() as conn:
        conn.execute("INSERT INTO fixture_job DEFAULT VALUES")


def run_next():
    with connect() as conn:
        job = conn.execute(
            """SELECT id FROM fixture_job WHERE finished_at IS NULL
               ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED"""
        ).fetchone()
        if not job:
            return False
        import_demo(conn)
        conn.execute("UPDATE fixture_job SET finished_at = now() WHERE id = %s", (job["id"],))
        return True


def main():
    parser = argparse.ArgumentParser(description="Run the local test data worker.")
    parser.add_argument("command", choices=("queue-demo", "once", "serve", "sync-plaid-sandbox"))
    args = parser.parse_args()
    if args.command == "queue-demo":
        enqueue_fixture()
    elif args.command == "once":
        run_next()
    elif args.command == "sync-plaid-sandbox":
        try:
            sync_sandbox_activity(configured_request())
        except (KeyError, TypeError):
            sys.exit("Plaid returned an unexpected response shape")
        except (PlaidError, ValueError) as exc:
            sys.exit(str(exc))
        print("Synced Plaid Sandbox activity to Tavsey.")
    else:
        while True:
            if not run_next():
                time.sleep(1)


if __name__ == "__main__":
    main()
