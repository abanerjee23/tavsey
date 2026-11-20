from datetime import date

from .budget import capture_snapshot, lock_budget
from .db import DEMO_OWNER

DEMO_MONTH = date(2026, 11, 1)
DECEMBER = date(2026, 12, 1)
JANUARY = date(2027, 1, 1)
MONTHS = (DEMO_MONTH, DECEMBER, JANUARY)

BUCKETS = (
    ("groceries", "Groceries", "sage", 15_000),
    ("travel", "Travel", "sky", 10_000),
    ("household", "Household", "apricot", 10_000),
    ("card", "Card repayment", "lilac", 5_000),
)

# Imported bank evidence has signed pence (a debit is negative). Decisions
# carry budgeting semantics independently of the bank's activity and dates.
RECORDS = (
    ("salary", "current", "Acme Payroll", 100_000, "posted", "2026-11-02", "2026-11-02",
     None, DEMO_MONTH, "salary", False),
    ("groceries-1", "current", "Harbour Market", -6_500, "posted", "2026-11-05", "2026-11-05",
     "groceries", DEMO_MONTH, "expense", False),
    ("groceries-2", "card", "Orchard Food Hall", -4_200, "posted", "2026-11-10", "2026-11-11",
     "groceries", DEMO_MONTH, "expense", False),
    ("groceries-3", "current", "North Street Grocer", -2_300, "posted", "2026-11-14", "2026-11-14",
     "groceries", DEMO_MONTH, "expense", False),
    ("groceries-pending", "current", "Harbour Market", -2_600, "pending", "2026-11-16", None,
     "groceries", DEMO_MONTH, "expense", False),
    ("groceries-posted", "current", "Harbour Market", -3_000, "posted", "2026-11-16", "2026-11-17",
     "groceries", DEMO_MONTH, "expense", False),
    ("rail", "current", "Northline Rail", -8_500, "posted", "2026-11-03", "2026-11-03",
     "travel", DEMO_MONTH, "expense", False),
    ("bus", "current", "City Bus", -1_500, "posted", "2026-11-12", "2026-11-12",
     "travel", DEMO_MONTH, "expense", False),
    ("household-1", "current", "Elm Home Store", -9_500, "posted", "2026-11-06", "2026-11-06",
     "household", DEMO_MONTH, "expense", False),
    ("household-2", "current", "Hearth Energy", -4_500, "posted", "2026-11-16", "2026-11-16",
     "household", DEMO_MONTH, "expense", False),
    ("refund", "current", "Elm Home Store", 1_000, "posted", "2026-11-17", "2026-11-17",
     "household", DEMO_MONTH, "refund", False),
    ("repayment", "current", "Card direct debit", -5_000, "posted", "2026-11-15", "2026-11-15",
     "card", DEMO_MONTH, "repayment", False),
    ("repayment-credit", "card", "Payment received", 5_000, "posted", "2026-11-15", "2026-11-15",
     None, DEMO_MONTH, "repayment_credit", False),
    ("transfer", "current", "Transfer to savings", -10_000, "posted", "2026-11-07", "2026-11-07",
     None, DEMO_MONTH, "unresolved", True),
    ("transfer-credit", "savings", "Transfer from current", 10_000, "posted", "2026-11-07", "2026-11-07",
     None, DEMO_MONTH, "unresolved", True),
    ("dec-pending", "current", "Orchard Food Hall", -2_000, "pending", "2026-12-28", None,
     "groceries", DECEMBER, "expense", False),
    ("jan-posted", "current", "Orchard Food Hall", -2_200, "posted", "2026-12-28", "2027-01-01",
     "groceries", JANUARY, "expense", False),
)


def import_demo(conn):
    owner = DEMO_OWNER
    conn.execute("INSERT INTO budget_profile VALUES (%s, 100000) ON CONFLICT DO NOTHING", (owner,))
    lock_budget(conn, owner)
    with conn.cursor() as cur:
        cur.executemany(
            "INSERT INTO bucket VALUES (%s, %s, %s, %s, %s) ON CONFLICT DO NOTHING",
            [(owner, key, name, colour, index) for index, (key, name, colour, _) in enumerate(BUCKETS)],
        )
        cur.executemany(
            """INSERT INTO month_plan (owner_id, month, revision, income_pence)
               VALUES (%s, %s, 1, 100000) ON CONFLICT DO NOTHING""",
            [(owner, month) for month in MONTHS],
        )
        cur.executemany(
            "INSERT INTO allocation VALUES (%s, %s, 1, %s, %s) ON CONFLICT DO NOTHING",
            [(owner, month, key, pence) for month in MONTHS for key, _, _, pence in BUCKETS],
        )
        cur.executemany(
            "INSERT INTO bank_account VALUES (%s, %s, %s) ON CONFLICT DO NOTHING",
            [(owner, "current", "Demo current account"), (owner, "card", "Demo credit card"),
             (owner, "savings", "Demo savings account")],
        )
        cur.executemany(
            """INSERT INTO bank_record (owner_id, id, account_id, merchant, signed_pence,
                                        status, purchase_on, booked_on)
               VALUES (%s, %s, %s, %s, %s, %s, %s, %s) ON CONFLICT DO NOTHING""",
            [(owner, *row[:7]) for row in RECORDS],
        )
        cur.executemany(
            """INSERT INTO budget_decision (owner_id, record_id, bucket_id, budget_month, kind, own_transfer)
               VALUES (%s, %s, %s, %s, %s, %s) ON CONFLICT DO NOTHING""",
            [(owner, row[0], *row[7:]) for row in RECORDS],
        )
        cur.executemany(
            """INSERT INTO match_proposal (owner_id, id, pending_id, posted_id)
               VALUES (%s, %s, %s, %s) ON CONFLICT DO NOTHING""",
            [(owner, "harbour", "groceries-pending", "groceries-posted"),
             (owner, "cross-month", "dec-pending", "jan-posted")],
        )
    for month in MONTHS:
        capture_snapshot(conn, owner, month, "initial")
