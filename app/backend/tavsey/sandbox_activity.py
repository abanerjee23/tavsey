from datetime import date
from decimal import Decimal

from .db import PLAID_SANDBOX_OWNER, connect
from .plaid_sandbox import create_sandbox_connection, read_initial_history, read_sync


def ensure_connection(request):
    with connect() as conn:
        conn.execute("SELECT pg_advisory_xact_lock(1420464421)")
        if conn.execute("SELECT 1 FROM plaid_sandbox_connection WHERE owner_id = %s",
                        (PLAID_SANDBOX_OWNER,)).fetchone():
            return
        conn.execute("INSERT INTO budget_profile VALUES (%s, 0)", (PLAID_SANDBOX_OWNER,))
        access_token = create_sandbox_connection(request)
        conn.execute("INSERT INTO plaid_sandbox_connection (owner_id, access_token) VALUES (%s, %s)",
                     (PLAID_SANDBOX_OWNER, access_token))


def save_transaction(conn, row):
    pence = -Decimal(row["amount"]) * 100
    if row["iso_currency_code"] != "GBP" or not pence.is_finite() or pence != int(pence) or not pence:
        raise ValueError("Expected a non-zero GBP amount in whole pence from Plaid Sandbox")
    pending = row["pending"]
    bank_date = date.fromisoformat(row["date"])
    authorized = row.get("authorized_date")
    purchase_on = date.fromisoformat(authorized) if authorized else (bank_date if pending else None)
    conn.execute(
        "INSERT INTO bank_account VALUES (%s, %s, %s) ON CONFLICT DO NOTHING",
        (PLAID_SANDBOX_OWNER, row["account_id"], "Royal Bank of Plaid · Sandbox"),
    )
    conn.execute(
        """INSERT INTO bank_record (owner_id, id, account_id, merchant, signed_pence,
                                    status, purchase_on, booked_on)
           VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
           ON CONFLICT (owner_id, id) DO UPDATE SET
               account_id = EXCLUDED.account_id, merchant = EXCLUDED.merchant,
               signed_pence = EXCLUDED.signed_pence, status = EXCLUDED.status,
               purchase_on = EXCLUDED.purchase_on, booked_on = EXCLUDED.booked_on""",
        (PLAID_SANDBOX_OWNER, row["transaction_id"], row["account_id"], row["name"], int(pence),
         "pending" if pending else "posted", purchase_on, None if pending else bank_date),
    )


def sync_sandbox_activity(request):
    ensure_connection(request)
    with connect() as conn:
        state = conn.execute(
            """SELECT access_token, sync_cursor FROM plaid_sandbox_connection
               WHERE owner_id = %s FOR UPDATE""", (PLAID_SANDBOX_OWNER,),
        ).fetchone()
        cursor = state["sync_cursor"]
        if cursor is None:
            records, cursor = read_initial_history(request, state["access_token"])
            for row in records.values():
                save_transaction(conn, row)
        else:
            pages, next_cursor = read_sync(request, state["access_token"], cursor)
            if not next_cursor:
                raise ValueError("Plaid returned no cursor for the Sandbox update")
            for page in pages:
                for row in page["added"] + page["modified"]:
                    save_transaction(conn, row)
                for row in page["removed"]:
                    conn.execute("DELETE FROM bank_record WHERE owner_id = %s AND id = %s",
                                 (PLAID_SANDBOX_OWNER, row["transaction_id"]))
            cursor = next_cursor
        conn.execute("""UPDATE plaid_sandbox_connection SET sync_cursor = %s, synced_at = now()
                        WHERE owner_id = %s""", (cursor, PLAID_SANDBOX_OWNER))


def read_sandbox_activity(conn):
    state = conn.execute(
        "SELECT synced_at FROM plaid_sandbox_connection WHERE owner_id = %s", (PLAID_SANDBOX_OWNER,),
    ).fetchone()
    if not state or state["synced_at"] is None:
        return None
    records = conn.execute(
        """SELECT r.id, r.merchant, r.status, r.signed_pence, r.purchase_on, r.booked_on, a.label AS account
           FROM bank_record r
           JOIN bank_account a ON (a.owner_id, a.id) = (r.owner_id, r.account_id)
           WHERE r.owner_id = %s
           ORDER BY coalesce(r.booked_on, r.purchase_on) DESC, r.id""", (PLAID_SANDBOX_OWNER,),
    ).fetchall()
    return {
        "synced_at": state["synced_at"],
        "posted_pence": sum(row["signed_pence"] for row in records if row["status"] == "posted"),
        "transactions": records,
    }
