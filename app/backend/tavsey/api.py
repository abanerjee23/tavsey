from datetime import date
from typing import Literal

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from .budget import BudgetConflict, BudgetNotFound, approve_refund, decide_match, read_month
from .db import DEMO_OWNER, connect

app = FastAPI(title="Tavsey synthetic budget", docs_url=None, redoc_url=None)


class MatchDecision(BaseModel):
    decision: Literal["confirmed", "rejected"]


@app.exception_handler(BudgetNotFound)
async def missing_budget(_request: Request, exc: BudgetNotFound):
    return JSONResponse(status_code=404, content={"detail": str(exc)})


@app.exception_handler(BudgetConflict)
async def invalid_decision(_request: Request, exc: BudgetConflict):
    return JSONResponse(status_code=409, content={"detail": str(exc)})


@app.get("/months/{month}")
def month_summary(month: date):
    if month.day != 1:
        raise HTTPException(422, "Use the first day of the budget month.")
    with connect() as conn:
        conn.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY")
        current = read_month(conn, DEMO_OWNER, month)
        history = conn.execute(
            """SELECT id, saved_at, result FROM budget_snapshot
               WHERE owner_id = %s AND month = %s ORDER BY id""",
            (DEMO_OWNER, month),
        ).fetchall()
        return {**current, "history": history}


@app.post("/matches/{match_id}")
def match_decision(match_id: str, body: MatchDecision):
    with connect() as conn:
        return decide_match(conn, DEMO_OWNER, match_id, body.decision)


@app.post("/refunds/{record_id}/approve")
def refund_decision(record_id: str):
    with connect() as conn:
        return approve_refund(conn, DEMO_OWNER, record_id)
