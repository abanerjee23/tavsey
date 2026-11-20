import os
from pathlib import Path

import psycopg
from psycopg.rows import dict_row

DEMO_OWNER = "tavsey-demo"


def connect():
    return psycopg.connect(os.environ["DATABASE_URL"], row_factory=dict_row, connect_timeout=5)


def migrate():
    with connect() as conn:
        conn.execute("SELECT pg_advisory_xact_lock(1420464420)")
        conn.execute("CREATE TABLE IF NOT EXISTS tavsey_migration (version integer PRIMARY KEY)")
        if not conn.execute("SELECT 1 FROM tavsey_migration WHERE version = 1").fetchone():
            conn.execute(Path(__file__).with_name("schema.sql").read_text())
            conn.execute("INSERT INTO tavsey_migration VALUES (1)")


if __name__ == "__main__":
    migrate()
