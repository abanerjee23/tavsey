from datetime import date

from psycopg.types.json import Jsonb


class BudgetNotFound(Exception):
    pass


class BudgetConflict(Exception):
    pass


def read_month(conn, owner, month):
    plans = conn.execute(
        """SELECT revision, income_pence FROM month_plan
           WHERE owner_id = %s AND month = %s ORDER BY revision""",
        (owner, month),
    ).fetchall()
    if not plans:
        raise BudgetNotFound("No saved plan for this month.")

    allocations = conn.execute(
        """SELECT b.id, b.name, b.colour, a.revision, a.pence AS allocated_pence
           FROM allocation a JOIN bucket b ON (b.owner_id, b.id) = (a.owner_id, a.bucket_id)
           WHERE a.owner_id = %s AND a.month = %s AND a.revision IN (%s, %s)
           ORDER BY b.position""",
        (owner, month, plans[0]["revision"], plans[-1]["revision"]),
    ).fetchall()
    rows = conn.execute(
        """SELECT r.id, r.merchant, r.status, r.signed_pence, r.purchase_on, r.booked_on,
                  a.label AS account, r.account_id, d.bucket_id, d.budget_month, d.kind, d.approved, d.own_transfer,
                  p.id AS match_id, p.status AS match_status, p.pending_id, p.posted_id,
                  candidate.signed_pence AS counterpart_pence, candidate.booked_on AS counterpart_booked_on,
                  CASE WHEN r.id = p.pending_id AND p.status = 'proposed' THEN
                    jsonb_build_object(
                      'id', candidate.id, 'merchant', candidate.merchant, 'status', candidate.status,
                      'signed_pence', candidate.signed_pence, 'account', ca.label,
                      'account_id', candidate.account_id, 'purchase_on', candidate.purchase_on,
                      'booked_on', candidate.booked_on, 'bucket_id', cd.bucket_id,
                      'budget_month', cd.budget_month
                    )
                  END AS posted_record
           FROM budget_decision d
           JOIN bank_record r ON (r.owner_id, r.id) = (d.owner_id, d.record_id)
           JOIN bank_account a ON (a.owner_id, a.id) = (r.owner_id, r.account_id)
           LEFT JOIN match_proposal p ON p.owner_id = r.owner_id
             AND r.id IN (p.pending_id, p.posted_id)
           LEFT JOIN bank_record candidate ON (candidate.owner_id, candidate.id) = (p.owner_id, p.posted_id)
           LEFT JOIN bank_account ca ON (ca.owner_id, ca.id) = (candidate.owner_id, candidate.account_id)
           LEFT JOIN budget_decision cd ON (cd.owner_id, cd.record_id) = (candidate.owner_id, candidate.id)
           WHERE d.owner_id = %s AND d.budget_month = %s
           ORDER BY coalesce(r.purchase_on, r.booked_on) DESC NULLS LAST, r.id""",
        (owner, month),
    ).fetchall()
    return calculate_month(month, plans, allocations, rows)


def calculate_month(month, plans, allocations, rows):
    first, latest = plans[0], plans[-1]
    original = first["income_pence"] - sum(
        row["allocated_pence"] for row in allocations if row["revision"] == first["revision"]
    )
    buckets = {
        row["id"]: {
            "id": row["id"], "name": row["name"], "colour": row["colour"],
            "allocated_pence": row["allocated_pence"], "spent_pence": 0, "transactions": [],
        }
        for row in allocations if row["revision"] == latest["revision"]
    }
    projected = latest["income_pence"] - sum(row["allocated_pence"] for row in buckets.values())
    review = {"id": "review", "name": "Needs review", "colour": "slate",
              "allocated_pence": 0, "spent_pence": 0, "transactions": []}
    revised_rows = []
    received = 0
    payers = set()
    latest_included = None
    awaiting = 0
    unresolved = 0
    for row in rows:
        effect, status = record_effect(row)
        if status == "Replaced":
            continue
        row = row | {"counted_pence": effect, "display_status": status}
        # The pending row carries the proposal, even when the posted record
        # has a different budget month.
        if status == "Pending" and row["match_status"] == "proposed":
            awaiting += max(0, -(row["counterpart_pence"] or 0))
        if status == "Needs review":
            unresolved += 1
        if status == "Received":
            received += row["signed_pence"]
            payers.add(row["merchant"])
        if effect or status == "Received":
            latest_included = max(filter(None, (latest_included, row["booked_on"])))
        if status in {"Excluded", "Received"}:
            revised_rows.append(public_record(row))
            continue
        bucket = buckets.get(row["bucket_id"], review)
        if status == "Needs review":
            bucket = review
        bucket["spent_pence"] += effect
        if row["match_status"] == "proposed" and row["id"] == row["posted_id"]:
            continue  # The pending row presents both records in one proposal.
        bucket["transactions"].append(public_record(row))
    if review["transactions"]:
        buckets["review"] = review
    for bucket in buckets.values():
        bucket["remaining_pence"] = bucket["allocated_pence"] - bucket["spent_pence"]
    return {
        "month": month.isoformat(),
        "revision": latest["revision"],
        "as_of": latest_included.isoformat() if latest_included else None,
        "income_baseline_pence": latest["income_pence"],
        "received_pence": received,
        "payers": sorted(payers),
        "original_projected_pence": original,
        "projected_pence": projected,
        "net_pence": latest["income_pence"] - sum(b["spent_pence"] for b in buckets.values()),
        "awaiting_pence": awaiting,
        "unresolved_count": unresolved,
        "buckets": list(buckets.values()),
        "other_records": revised_rows,
    }


def public_record(row):
    return {
        key: value.isoformat() if isinstance(value, date) else value
        for key, value in row.items()
    }


def record_effect(row):
    if row["id"] == row["pending_id"] and row["match_status"] == "confirmed":
        return 0, "Replaced"
    if row["own_transfer"] or row["kind"] == "repayment_credit":
        return 0, "Excluded"
    if row["status"] == "pending":
        return 0, "Pending"
    amount = row["signed_pence"]
    match_status = row["match_status"]
    if match_status == "proposed":
        return 0, "Awaiting confirmation"
    if row["kind"] == "salary" and amount > 0:
        return 0, "Received"
    if row["kind"] in {"refund", "contribution"} and row["approved"] and amount > 0:
        return -amount, "Posted"
    if match_status == "rejected" or row["kind"] in {"unresolved", "refund", "contribution"}:
        return max(0, -amount), "Needs review"
    return max(0, -amount), "Posted"


def capture_snapshot(conn, owner, month, event_key):
    result = read_month(conn, owner, month)
    conn.execute(
        """INSERT INTO budget_snapshot (owner_id, month, plan_revision, event_key, result)
           VALUES (%s, %s, %s, %s, %s) ON CONFLICT (owner_id, month, event_key) DO NOTHING""",
        (owner, month, result["revision"], event_key, Jsonb(result)),
    )
    return result


def lock_budget(conn, owner):
    conn.execute("SELECT 1 FROM budget_profile WHERE owner_id = %s FOR UPDATE", (owner,))


def record_change(conn, owner, target, action, month, *, other_month=None):
    change = conn.execute(
        """INSERT INTO budget_change (owner_id, target_id, action)
           VALUES (%s, %s, %s) RETURNING id""",
        (owner, target, action),
    ).fetchone()
    event_key = f"change:{change['id']}"
    result = capture_snapshot(conn, owner, month, event_key)
    if other_month and other_month != month and conn.execute(
        "SELECT 1 FROM month_plan WHERE owner_id = %s AND month = %s LIMIT 1",
        (owner, other_month),
    ).fetchone():
        capture_snapshot(conn, owner, other_month, event_key)
    return result


def decide_match(conn, owner, match_id, decision):
    lock_budget(conn, owner)
    proposal = conn.execute(
        """SELECT p.status, p.posted_id,
                  x.status AS pending_status, y.status AS posted_status,
                  x.account_id = y.account_id AS same_account, x.signed_pence AS pending_amount,
                  y.signed_pence AS posted_amount, a.bucket_id, a.budget_month AS purchase_month,
                  a.own_transfer OR b.own_transfer AS transfer, b.budget_month AS posted_month
           FROM match_proposal p
           JOIN bank_record x ON (x.owner_id, x.id) = (p.owner_id, p.pending_id)
           JOIN bank_record y ON (y.owner_id, y.id) = (p.owner_id, p.posted_id)
           JOIN budget_decision a ON (a.owner_id, a.record_id) = (p.owner_id, p.pending_id)
           JOIN budget_decision b ON (b.owner_id, b.record_id) = (p.owner_id, p.posted_id)
           WHERE p.owner_id = %s AND p.id = %s""",
        (owner, match_id),
    ).fetchone()
    if not proposal:
        raise BudgetNotFound("That match is no longer available.")
    if proposal["status"] == decision:
        return read_month(conn, owner, proposal["purchase_month"])
    if proposal["status"] != "proposed":
        raise BudgetConflict("This match already has a decision. Reload the month to see it.")
    if (proposal["pending_status"] != "pending" or proposal["posted_status"] != "posted"
            or not proposal["same_account"] or proposal["transfer"]
            or proposal["pending_amount"] >= 0 or proposal["posted_amount"] >= 0):
        raise BudgetConflict("These transactions no longer qualify for matching.")
    conn.execute(
        """UPDATE match_proposal SET status = %s, decided_at = now()
           WHERE owner_id = %s AND id = %s""",
        (decision, owner, match_id),
    )
    purchase_month = proposal["purchase_month"]
    if decision == "confirmed":
        conn.execute(
            """UPDATE budget_decision SET bucket_id = %s, budget_month = %s
               WHERE owner_id = %s AND record_id = %s""",
            (proposal["bucket_id"], purchase_month, owner, proposal["posted_id"]),
        )
    return record_change(
        conn, owner, match_id, decision, purchase_month, other_month=proposal["posted_month"],
    )


def approve_refund(conn, owner, record_id):
    lock_budget(conn, owner)
    refund = conn.execute(
        """SELECT d.approved, d.budget_month, d.bucket_id, d.own_transfer
           FROM budget_decision d
           JOIN bank_record r ON (r.owner_id, r.id) = (d.owner_id, d.record_id)
           WHERE d.owner_id = %s AND d.record_id = %s AND d.kind = 'refund'
             AND r.status = 'posted' AND r.signed_pence > 0""",
        (owner, record_id),
    ).fetchone()
    if not refund:
        raise BudgetNotFound("That refund is no longer available.")
    if refund["own_transfer"] or not refund["bucket_id"]:
        raise BudgetConflict("The refund needs a spending bucket before you can apply it.")
    if refund["approved"]:
        return read_month(conn, owner, refund["budget_month"])
    conn.execute(
        "UPDATE budget_decision SET approved = true WHERE owner_id = %s AND record_id = %s",
        (owner, record_id),
    )
    return record_change(conn, owner, record_id, "approve refund", refund["budget_month"])
