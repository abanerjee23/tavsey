from datetime import date
from decimal import Decimal
import os
from secrets import compare_digest
from typing import Annotated

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field

from .db import connect
from .plaid_sandbox import PlaidError, configured_request, read_sync


router = APIRouter(prefix="/private/bank")


def private_owner(x_tavsey_private_key: Annotated[str | None, Header()] = None):
    expected = os.environ.get("TAVSEY_PRIVATE_API_KEY")
    owner = os.environ.get("TAVSEY_OWNER_USER_ID")
    if not expected or not owner:
        raise HTTPException(503, "Private bank connections are unavailable.")
    if not x_tavsey_private_key or not compare_digest(expected.encode(), x_tavsey_private_key.encode()):
        raise HTTPException(403, "Private bank connection access denied.")
    return owner


Owner = Annotated[str, Depends(private_owner)]


def sandbox_request():
    try:
        return configured_request()
    except ValueError:
        raise HTTPException(503, "Plaid Sandbox is unavailable.") from None


def provider_call(request, path, payload):
    try:
        return request(path, payload)
    except PlaidError as exc:
        if exc.code == "ITEM_LOGIN_REQUIRED":
            raise HTTPException(409, "Reconnect in Plaid to continue syncing.") from None
        raise HTTPException(502, "Plaid Sandbox could not complete the request. Try again.") from None


def lock_connection(conn, owner):
    conn.execute("SELECT pg_advisory_xact_lock(hashtextextended(%s, 0))", (f"tavsey-private-bank:{owner}",))
    return conn.execute("SELECT * FROM private_bank_connection WHERE owner_id = %s", (owner,)).fetchone()


class LinkTokenRequest(BaseModel):
    reconnect: bool = False


class ConnectRequest(BaseModel):
    public_token: str = Field(min_length=1, max_length=256)
    institution: str = Field(min_length=1, max_length=150)


@router.post("/link-token")
def create_link_token(body: LinkTokenRequest, owner: Owner):
    request = sandbox_request()
    payload = {"client_name": "Tavsey Sandbox", "country_codes": ["GB"], "language": "en",
               "user": {"client_user_id": owner}}
    redirect_uri = os.environ.get("PLAID_SANDBOX_REDIRECT_URI")
    if redirect_uri:
        payload["redirect_uri"] = redirect_uri
    with connect() as conn:
        connection = lock_connection(conn, owner)
        if body.reconnect:
            if not connection:
                raise HTTPException(404, "Connect a bank before trying to reconnect.")
            payload["access_token"] = connection["access_token"]
        else:
            if connection:
                raise HTTPException(409, "Disconnect the current bank before connecting another.")
            payload["products"] = ["transactions"]
    result = provider_call(request, "/link/token/create", payload)
    return {"link_token": result["link_token"]}


@router.post("/connect")
def connect_bank(body: ConnectRequest, owner: Owner):
    if not body.public_token.startswith("public-sandbox-"):
        raise HTTPException(422, "Use a Plaid Sandbox connection.")
    request = sandbox_request()
    with connect() as conn:
        if lock_connection(conn, owner):
            raise HTTPException(409, "A bank is already connected.")
        result = provider_call(request, "/item/public_token/exchange", {"public_token": body.public_token})
        conn.execute("""INSERT INTO private_bank_connection (owner_id, item_id, access_token, institution)
                        VALUES (%s, %s, %s, %s)""",
                     (owner, result["item_id"], result["access_token"], body.institution))
    return {"connected": True}


@router.get("")
def bank_activity(owner: Owner):
    with connect() as conn:
        conn.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY")
        connection = conn.execute("""SELECT institution, history_complete, synced_at FROM private_bank_connection
                                     WHERE owner_id = %s""", (owner,)).fetchone()
        if connection is None:
            return {"connection": None, "transactions": []}
        rows = conn.execute("""SELECT id, merchant, signed_amount::text AS signed_amount, currency, pending, bank_date
                               FROM private_bank_transaction WHERE owner_id = %s
                               ORDER BY bank_date DESC, id""", (owner,)).fetchall()
    return {"connection": connection, "transactions": rows}


@router.post("/sync")
def sync_bank(owner: Owner):
    request = sandbox_request()
    with connect() as conn:
        connection = lock_connection(conn, owner)
        if not connection:
            raise HTTPException(404, "Connect a bank before syncing transactions.")
        try:
            pages, cursor = read_sync(request, connection["access_token"], connection["sync_cursor"])
        except PlaidError as exc:
            if exc.code == "ITEM_LOGIN_REQUIRED":
                raise HTTPException(409, "Reconnect in Plaid to continue syncing.") from None
            raise HTTPException(502, "Plaid Sandbox could not sync. Try again.") from None
        for page in pages:
            for row in page["added"] + page["modified"]:
                conn.execute("""INSERT INTO private_bank_transaction VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
                                ON CONFLICT (owner_id, id) DO UPDATE SET account_id = EXCLUDED.account_id,
                                merchant = EXCLUDED.merchant, signed_amount = EXCLUDED.signed_amount,
                                currency = EXCLUDED.currency, pending = EXCLUDED.pending, bank_date = EXCLUDED.bank_date""",
                             (owner, row["transaction_id"], row["account_id"], row["name"], -Decimal(row["amount"]),
                              row["iso_currency_code"], row["pending"], date.fromisoformat(row["date"])))
            for row in page["removed"]:
                conn.execute("DELETE FROM private_bank_transaction WHERE owner_id = %s AND id = %s",
                             (owner, row["transaction_id"]))
        complete = connection["history_complete"] or (
            bool(cursor) and pages[-1].get("transactions_update_status") == "HISTORICAL_UPDATE_COMPLETE"
        )
        conn.execute("""UPDATE private_bank_connection
                        SET sync_cursor = %s, history_complete = %s, synced_at = now() WHERE owner_id = %s""",
                     (cursor or connection["sync_cursor"], complete, owner))
    return {"history_complete": complete}


@router.post("/disconnect")
def disconnect_bank(owner: Owner):
    with connect() as conn:
        connection = lock_connection(conn, owner)
        if connection:
            request = sandbox_request()
            try:
                request("/item/remove", {"access_token": connection["access_token"]})
            except PlaidError as exc:
                if exc.code != "ITEM_NOT_FOUND":
                    raise HTTPException(502, "Plaid Sandbox could not disconnect. Try again.") from None
            conn.execute("DELETE FROM private_bank_connection WHERE owner_id = %s", (owner,))
    return {"connected": False}
