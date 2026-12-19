"""Run a disposable Plaid Transactions check against a synthetic GBP account."""

import argparse
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from functools import partial
from http.client import HTTPException, HTTPSConnection
import json
import os
import sys
import time


class PlaidError(Exception):
    def __init__(self, endpoint, code):
        self.code = code
        super().__init__(f"{endpoint} returned {code}")


def plaid_request(client_id, secret, endpoint, body):
    connection = HTTPSConnection("sandbox.plaid.com", timeout=10)
    try:
        connection.request("POST", endpoint, json.dumps(body), {
            "Content-Type": "application/json",
            "Plaid-Version": "2020-09-14",
            "PLAID-CLIENT-ID": client_id,
            "PLAID-SECRET": secret,
        })
        response = connection.getresponse()
        try:
            payload = json.loads(response.read(), parse_float=Decimal)
        except (ValueError, UnicodeError):
            raise PlaidError(endpoint, f"HTTP {response.status} with unreadable JSON") from None
    except (OSError, HTTPException):
        raise PlaidError(endpoint, "a network error or timeout") from None
    finally:
        connection.close()

    if not isinstance(payload, dict):
        raise PlaidError(endpoint, "an invalid response")
    if response.status != 200:
        raise PlaidError(endpoint, payload.get("error_code") or f"HTTP {response.status}")
    return payload


def synthetic_account(today):
    transactions = [
        ("Sandbox salary", -1000, today - timedelta(days=14), today - timedelta(days=14)),
        ("Sandbox groceries", 30, today - timedelta(days=7), today - timedelta(days=6)),
        ("Sandbox pending purchase", 26, today - timedelta(days=1), today + timedelta(days=3)),
    ]
    return {"override_accounts": [{
        "type": "depository",
        "subtype": "checking",
        "currency": "GBP",
        "transactions": [
            {
                "description": description,
                "amount": amount,
                "currency": "GBP",
                "date_transacted": purchased.isoformat(),
                "date_posted": posted.isoformat(),
            }
            for description, amount, purchased, posted in transactions
        ],
    }]}


def read_sync(request, access_token, start_cursor):
    # A mutation invalidates all pages read for this update. Retry from the original cursor.
    for attempt in range(2):
        cursor = start_cursor
        pages = []
        seen_cursors = {cursor}
        try:
            while True:
                body = {"access_token": access_token}
                if cursor:
                    body["cursor"] = cursor
                page = request("/transactions/sync", body)
                pages.append(page)
                cursor = page["next_cursor"]
                if not page["has_more"]:
                    return pages, cursor
                if not cursor or cursor in seen_cursors:
                    raise ValueError("Plaid repeated a pagination cursor")
                seen_cursors.add(cursor)
        except PlaidError as exc:
            if attempt or exc.code != "TRANSACTIONS_SYNC_MUTATION_DURING_PAGINATION":
                raise


def apply_updates(records, pages):
    for page in pages:
        for record in page["added"] + page["modified"]:
            records[record["transaction_id"]] = record
        for record in page["removed"]:
            records.pop(record["transaction_id"], None)


def read_initial_history(request, access_token):
    cursor = ""
    records = {}
    deadline = time.monotonic() + 60
    while True:
        pages, cursor = read_sync(request, access_token, cursor)
        apply_updates(records, pages)
        if pages[-1]["transactions_update_status"] == "HISTORICAL_UPDATE_COMPLETE":
            break
        if time.monotonic() >= deadline:
            raise ValueError("Sandbox history did not finish loading within 60 seconds")
        time.sleep(2)
    if not cursor:
        raise ValueError("Plaid returned no cursor for the completed history")
    return records, cursor


def check_transactions(request, access_token):
    records, cursor = read_initial_history(request, access_token)
    if {row["iso_currency_code"] for row in records.values()} != {"GBP"}:
        raise ValueError("Expected GBP transactions from the synthetic account")
    pending = [row for row in records.values() if row["pending"]]
    posted = [row for row in records.values() if not row["pending"]]
    # Plaid reports outflows as positive. Tavsey uses negative outflows.
    signed_total = sum(-Decimal(row["amount"]) for row in posted)
    if (len(posted), len(pending), signed_total) != (2, 1, Decimal("970")):
        raise ValueError("Expected 2 posted transactions netting £970 and 1 pending purchase")

    replay, _ = read_sync(request, access_token, cursor)
    if any(page[key] for page in replay for key in ("added", "modified", "removed")):
        raise ValueError("Repeat sync returned changes for the fixed Sandbox account")
    return f"{len(posted)} posted, {len(pending)} pending, £{signed_total:.2f} net posted. Repeat sync returned zero changes."


def create_sandbox_connection(request):
    public_token = request("/sandbox/public_token/create", {
        "institution_id": "ins_117650",
        "initial_products": ["transactions"],
        "options": {
            "override_username": "user_custom",
            "override_password": json.dumps(synthetic_account(datetime.now(UTC).date())),
        },
    })["public_token"]
    return request("/item/public_token/exchange", {"public_token": public_token})["access_token"]


def run(request):
    access_token = create_sandbox_connection(request)
    try:
        summary = check_transactions(request, access_token)
    finally:
        request("/item/remove", {"access_token": access_token})
    return summary


def configured_request():
    client_id = os.environ.get("PLAID_CLIENT_ID", "").strip()
    secret = os.environ.get("PLAID_SANDBOX_SECRET", "").strip()
    if not client_id or not secret:
        raise ValueError("Set PLAID_CLIENT_ID and PLAID_SANDBOX_SECRET from the Plaid Dashboard")
    return partial(plaid_request, client_id, secret)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.parse_args()
    try:
        print(run(configured_request()))
    except (KeyError, TypeError):
        sys.exit("Plaid returned an unexpected response shape")
    except (PlaidError, ValueError) as exc:
        sys.exit(str(exc))


if __name__ == "__main__":
    main()
