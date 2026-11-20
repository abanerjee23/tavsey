import argparse
import time

from .db import connect
from .fixtures import import_demo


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
    parser = argparse.ArgumentParser(description="Run the local synthetic fixture worker.")
    parser.add_argument("command", choices=("queue-demo", "once", "serve"))
    args = parser.parse_args()
    if args.command == "queue-demo":
        enqueue_fixture()
    elif args.command == "once":
        run_next()
    else:
        while True:
            if not run_next():
                time.sleep(1)


if __name__ == "__main__":
    main()
