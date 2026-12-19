import os
from pathlib import Path

import psycopg
from psycopg.rows import dict_row

DEMO_OWNER = "tavsey-demo"
PLAID_SANDBOX_OWNER = "tavsey-plaid-sandbox"


def connect():
    return psycopg.connect(os.environ["DATABASE_URL"], row_factory=dict_row, connect_timeout=5)


def migrate():
    with connect() as conn:
        conn.execute("SELECT pg_advisory_xact_lock(1420464420)")
        conn.execute("CREATE TABLE IF NOT EXISTS tavsey_migration (version integer PRIMARY KEY)")
        if not conn.execute("SELECT 1 FROM tavsey_migration WHERE version = 1").fetchone():
            conn.execute(Path(__file__).with_name("schema.sql").read_text())
            conn.execute("INSERT INTO tavsey_migration VALUES (1)")
        if not conn.execute("SELECT 1 FROM tavsey_migration WHERE version = 2").fetchone():
            conn.execute("""CREATE TABLE plaid_sandbox_connection (
                owner_id text PRIMARY KEY REFERENCES budget_profile CHECK (owner_id = 'tavsey-plaid-sandbox'),
                access_token text NOT NULL,
                sync_cursor text,
                synced_at timestamptz
            )""")
            conn.execute("INSERT INTO tavsey_migration VALUES (2)")
        if not conn.execute("SELECT 1 FROM tavsey_migration WHERE version = 3").fetchone():
            conn.execute("""CREATE TABLE private_bank_connection (
                owner_id text PRIMARY KEY,
                item_id text UNIQUE NOT NULL,
                access_token text NOT NULL,
                institution text NOT NULL,
                sync_cursor text,
                history_complete boolean NOT NULL DEFAULT false,
                synced_at timestamptz
            );
            CREATE TABLE private_bank_transaction (
                owner_id text REFERENCES private_bank_connection ON DELETE CASCADE,
                id text,
                account_id text NOT NULL,
                merchant text NOT NULL,
                signed_amount numeric NOT NULL,
                currency text,
                pending boolean NOT NULL,
                bank_date date NOT NULL,
                PRIMARY KEY (owner_id, id)
            )""")
            conn.execute("INSERT INTO tavsey_migration VALUES (3)")


if __name__ == "__main__":
    migrate()
