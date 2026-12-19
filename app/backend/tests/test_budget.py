import os
from concurrent.futures import ThreadPoolExecutor
from unittest import TestCase
from unittest.mock import Mock, patch
from uuid import uuid4

import psycopg
from fastapi.testclient import TestClient
from psycopg import sql
from psycopg.conninfo import make_conninfo

from tavsey.api import app
from tavsey.budget import BudgetNotFound, read_month
from tavsey.db import DEMO_OWNER, connect, migrate
from tavsey.fixtures import DEMO_MONTH
from tavsey.plaid_sandbox import PlaidError
from tavsey.sandbox_activity import sync_sandbox_activity
from tavsey.worker import enqueue_fixture, run_next


class BudgetTest(TestCase):
    def setUp(self):
        database = os.environ["TAVSEY_TEST_DATABASE_URL"]
        schema = "budget_test_" + uuid4().hex
        identifier = sql.Identifier(schema)
        with psycopg.connect(database) as conn:
            conn.execute(sql.SQL("CREATE SCHEMA {}").format(identifier))

        def drop_schema():
            with psycopg.connect(database) as conn:
                conn.execute(sql.SQL("DROP SCHEMA {} CASCADE").format(identifier))

        self.addCleanup(drop_schema)
        self.enterContext(patch.dict(
            os.environ, DATABASE_URL=make_conninfo(database, options=f"-c search_path={schema}"),
        ))
        migrate()
        migrate()
        enqueue_fixture()
        self.assertTrue(run_next())
        self.client = self.enterContext(TestClient(app))

    def month(self, month="2026-11-01"):
        response = self.client.get(f"/months/{month}")
        self.assertEqual(response.status_code, 200)
        return response.json()

    def match(self, decision, identifier="harbour"):
        return self.client.post(f"/matches/{identifier}", json={"decision": decision})

    def test_private_bank_connect_sync_reauthorize_and_disconnect(self):
        self.enterContext(patch.dict(os.environ, TAVSEY_OWNER_USER_ID="test-owner", TAVSEY_PRIVATE_API_KEY="test-key"))
        headers = {"X-Tavsey-Private-Key": "test-key"}
        path = "/private/bank"
        self.assertEqual(self.client.get(path).status_code, 403)
        self.assertEqual(self.client.post(path + "/link-token", json={}).status_code, 403)
        self.assertEqual(self.client.get(path, headers=headers).json(), {"connection": None, "transactions": []})

        transaction = {"transaction_id": "purchase", "account_id": "current", "name": "Groceries",
                       "iso_currency_code": "GBP", "amount": 26, "pending": False, "date": "2026-12-12"}
        page = {"added": [transaction], "modified": [], "removed": [], "has_more": False,
                "next_cursor": "synced", "transactions_update_status": "HISTORICAL_UPDATE_COMPLETE"}
        request = Mock(side_effect=[{"link_token": "sandbox-link"}, {"item_id": "sandbox-item", "access_token": "private-token"},
                                    page, page, PlaidError("/transactions/sync", "ITEM_LOGIN_REQUIRED"),
                                    {"link_token": "reconnect-link"}, {},
                                    {"item_id": "another-item", "access_token": "another-token"}])
        with patch("tavsey.private_bank.configured_request", return_value=request):
            token = self.client.post(path + "/link-token", headers=headers, json={})
            self.assertEqual(token.json(), {"link_token": "sandbox-link"})
            connection = {"public_token": "public-sandbox-test", "institution": "Royal Bank of Plaid"}
            self.assertEqual(self.client.post(path + "/connect", headers=headers, json=connection).status_code, 200)
            self.assertEqual(self.client.post(path + "/connect", headers=headers, json=connection).status_code, 409)
            for _ in range(2):
                self.assertEqual(self.client.post(path + "/sync", headers=headers).json(), {"history_complete": True})
            activity = self.client.get(path, headers=headers).json()
            self.assertEqual(activity["transactions"], [{"id": "purchase", "merchant": "Groceries", "signed_amount": "-26",
                                                          "currency": "GBP", "pending": False, "bank_date": "2026-12-12"}])
            self.assertNotIn("access_token", activity["connection"])
            self.assertEqual(self.client.post(path + "/sync", headers=headers).status_code, 409)
            reconnect = self.client.post(path + "/link-token", headers=headers, json={"reconnect": True})
            self.assertEqual(reconnect.json(), {"link_token": "reconnect-link"})
            self.assertEqual(request.call_args.args[1]["access_token"], "private-token")
            self.assertEqual(self.client.post(path + "/disconnect", headers=headers).json(), {"connected": False})
            self.assertEqual(self.client.get(path, headers=headers).json(), {"connection": None, "transactions": []})
            self.assertEqual(self.client.post(path + "/connect", headers=headers, json=connection).status_code, 200)
            self.assertEqual(self.client.get(path, headers=headers).json()["transactions"], [])

    def test_sandbox_sync_is_visible_and_keeps_cursor_with_bank_updates(self):
        self.assertEqual(self.client.get("/sandbox/activity").status_code, 404)
        original_budget = self.month()
        salary = {"transaction_id": "salary", "account_id": "current", "iso_currency_code": "GBP",
                  "name": "Sandbox salary", "amount": -1000, "pending": False, "date": "2026-11-05"}
        groceries = {**salary, "transaction_id": "groceries", "name": "Sandbox groceries", "amount": 30}
        hold = {**salary, "transaction_id": "hold", "name": "Sandbox pending purchase", "amount": 26, "pending": True}
        posted = {**hold, "transaction_id": "settled", "pending_transaction_id": "hold",
                  "pending": False, "date": "2026-11-06"}

        def page(cursor, *, added=(), modified=(), removed=()):
            return {"next_cursor": cursor, "has_more": False,
                    "transactions_update_status": "HISTORICAL_UPDATE_COMPLETE",
                    "added": list(added), "modified": list(modified), "removed": list(removed)}

        request = Mock(side_effect=[{"public_token": "public"}, {"access_token": "access"},
                                    page("initial", added=[salary, groceries, hold])])
        sync_sandbox_activity(request)
        activity = self.client.get("/sandbox/activity").json()
        self.assertEqual(activity["posted_pence"], 97_000)
        self.assertEqual({row["status"] for row in activity["transactions"]}, {"pending", "posted"})
        self.assertNotIn("access_token", activity)

        invalid = {**salary, "iso_currency_code": "USD"}
        request = Mock(return_value=page("new", added=[posted], modified=[invalid]))
        with self.assertRaisesRegex(ValueError, "Expected a non-zero GBP amount"):
            sync_sandbox_activity(request)
        self.assertEqual(self.client.get("/sandbox/activity").json(), activity)

        settlement = page("new", added=[posted], removed=[{"transaction_id": "hold"}])
        request = Mock(side_effect=[settlement, settlement])
        sync_sandbox_activity(request)
        sync_sandbox_activity(request)
        self.assertEqual([call.args[1]["cursor"] for call in request.call_args_list], ["initial", "new"])
        activity = self.client.get("/sandbox/activity").json()
        self.assertEqual(activity["posted_pence"], 94_400)
        self.assertEqual({(row["id"], row["status"]) for row in activity["transactions"]},
                         {("salary", "posted"), ("groceries", "posted"), ("settled", "posted")})
        self.assertEqual(self.month(), original_budget)

    @staticmethod
    def bucket(result, identifier):
        return next(bucket for bucket in result["buckets"] if bucket["id"] == identifier)

    def test_month_totals_and_replay(self):
        summary = self.month()
        self.assertEqual(summary["original_projected_pence"], 60_000)
        self.assertEqual(summary["projected_pence"], 60_000)
        self.assertEqual(summary["net_pence"], 58_000)
        self.assertEqual(summary["received_pence"], 100_000)
        self.assertEqual(summary["awaiting_pence"], 3_000)
        self.assertEqual(self.bucket(summary, "groceries")["remaining_pence"], 2_000)
        self.assertEqual(self.bucket(summary, "household")["remaining_pence"], -4_000)
        self.assertEqual(self.bucket(summary, "card")["spent_pence"], 5_000)
        excluded = {r["id"] for r in summary["other_records"] if r["display_status"] == "Excluded"}
        self.assertEqual(excluded, {"repayment-credit", "transfer", "transfer-credit"})
        enqueue_fixture()
        self.assertTrue(run_next())
        self.assertFalse(run_next())
        self.assertEqual(self.month(), summary)

    def test_match_exposes_both_bank_records_independently(self):
        with connect() as conn:
            conn.execute(
                """UPDATE bank_record SET merchant = 'Harbour Market settlement'
                   WHERE owner_id = %s AND id = 'groceries-posted'""", (DEMO_OWNER,),
            )
        groceries = self.bucket(self.month(), "groceries")
        pending = next(row for row in groceries["transactions"] if row["match_status"] == "proposed")
        self.assertEqual((pending["merchant"], pending["signed_pence"]), ("Harbour Market", -2600))
        self.assertEqual(pending["posted_record"], {
            "id": "groceries-posted", "merchant": "Harbour Market settlement",
            "status": "posted", "signed_pence": -3000, "account": "Demo current account",
            "account_id": "current", "purchase_on": "2026-11-16", "booked_on": "2026-11-17",
            "bucket_id": "groceries", "budget_month": "2026-11-01",
        })
        self.assertEqual(groceries["spent_pence"], 13000)

    def test_concurrent_confirmation_counts_once_and_preserves_initial_snapshot(self):
        with ThreadPoolExecutor(max_workers=2) as pool:
            responses = list(pool.map(self.match, ("confirmed", "confirmed")))
        self.assertEqual([response.status_code for response in responses], [200, 200])
        enqueue_fixture()
        self.assertTrue(run_next())
        summary = self.month()
        self.assertEqual(summary["net_pence"], 55_000)
        self.assertEqual(summary["awaiting_pence"], 0)
        groceries = self.bucket(summary, "groceries")
        self.assertEqual(groceries["remaining_pence"], -1_000)
        ids = {r["id"] for r in groceries["transactions"]}
        self.assertIn("groceries-posted", ids)
        self.assertNotIn("groceries-pending", ids)
        with connect() as conn:
            snapshots = conn.execute(
                "SELECT result FROM budget_snapshot WHERE month = %s ORDER BY id",
                (DEMO_MONTH,),
            ).fetchall()
            self.assertEqual([s["result"]["net_pence"] for s in snapshots], [58_000, 55_000])
            self.assertEqual(conn.execute("SELECT count(*) AS n FROM budget_change").fetchone()["n"], 1)

    def test_rejected_posted_record_is_retained_in_review(self):
        self.assertEqual(self.match("rejected").status_code, 200)
        self.assertEqual(self.match("confirmed").status_code, 409)
        review = self.bucket(self.month(), "review")
        self.assertIn("groceries-posted", {r["id"] for r in review["transactions"]})
        self.assertEqual(review["spent_pence"], 3_000)

    def test_refund_applies_once(self):
        for _ in range(2):
            response = self.client.post("/refunds/refund/approve")
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.json()["net_pence"], 59_000)
        self.assertEqual(self.month()["received_pence"], 100_000)
        self.assertEqual(self.bucket(self.month(), "household")["spent_pence"], 13_000)

    def test_january_posting_applies_only_to_december(self):
        december = self.month("2026-12-01")
        january = self.month("2027-01-01")
        self.assertEqual(december["net_pence"], 100_000)
        self.assertEqual(december["awaiting_pence"], 2_200)
        self.assertEqual(january["awaiting_pence"], 0)
        self.assertEqual(self.bucket(january, "groceries")["transactions"], [])
        pending, = self.bucket(december, "groceries")["transactions"]
        self.assertEqual(pending["id"], "dec-pending")
        self.assertEqual(pending["posted_record"]["budget_month"], "2027-01-01")

        response = self.match("confirmed", "cross-month")
        self.assertEqual(response.status_code, 200)
        december = self.month("2026-12-01")
        january = self.month("2027-01-01")
        self.assertEqual(december["net_pence"], 97_800)
        self.assertEqual(december["awaiting_pence"], 0)
        self.assertEqual(january["net_pence"], 100_000)
        posted, = self.bucket(december, "groceries")["transactions"]
        self.assertEqual(posted["budget_month"], "2026-12-01")
        self.assertEqual(posted["booked_on"], "2027-01-01")
        self.assertEqual([s["result"]["awaiting_pence"] for s in december["history"]], [2_200, 0])
        self.assertEqual(len(january["history"]), 2)

        self.assertEqual(self.match("confirmed", "cross-month").status_code, 200)
        self.assertEqual(self.month("2026-12-01"), december)
        self.assertEqual(self.month("2027-01-01"), january)
        with connect() as conn:
            self.assertEqual(conn.execute("SELECT count(*) AS n FROM budget_change").fetchone()["n"], 1)

    def test_match_can_be_confirmed_without_a_plan_in_the_posting_month(self):
        with connect() as conn:
            conn.execute(
                """UPDATE bank_record SET purchase_on = '2027-01-31',
                          booked_on = CASE WHEN status = 'posted' THEN DATE '2027-02-01' END
                   WHERE owner_id = %s AND id IN ('dec-pending', 'jan-posted')""",
                (DEMO_OWNER,),
            )
            conn.execute(
                """UPDATE budget_decision SET budget_month =
                       CASE record_id WHEN 'dec-pending' THEN DATE '2027-01-01' ELSE DATE '2027-02-01' END
                   WHERE owner_id = %s AND record_id IN ('dec-pending', 'jan-posted')""",
                (DEMO_OWNER,),
            )
        self.assertEqual(self.month("2027-01-01")["awaiting_pence"], 2_200)
        self.assertEqual(self.match("confirmed", "cross-month").status_code, 200)
        january = self.month("2027-01-01")
        self.assertEqual(january["net_pence"], 97_800)
        posted, = self.bucket(january, "groceries")["transactions"]
        self.assertEqual(posted["booked_on"], "2027-02-01")
        self.assertEqual(len(january["history"]), 2)
        self.assertEqual(self.client.get("/months/2027-02-01").status_code, 404)

    def test_rejected_cross_month_charge_stays_in_its_posting_month(self):
        response = self.match("rejected", "cross-month")
        self.assertEqual(response.status_code, 200)
        december = self.month("2026-12-01")
        january = self.month("2027-01-01")
        self.assertEqual(december["awaiting_pence"], 0)
        self.assertEqual(december["net_pence"], 100_000)
        posted, = self.bucket(january, "review")["transactions"]
        self.assertEqual(posted["id"], "jan-posted")
        self.assertEqual(posted["counted_pence"], 2_200)

    def test_retry_after_worker_import_failure(self):
        enqueue_fixture()
        with patch("tavsey.worker.import_demo", side_effect=RuntimeError):
            with self.assertRaises(RuntimeError):
                run_next()
        self.assertTrue(run_next())
        self.assertFalse(run_next())
        self.assertEqual(self.month()["net_pence"], 58_000)

    def test_reads_require_matching_owner(self):
        with connect() as conn:
            with self.assertRaises(BudgetNotFound):
                read_month(conn, "another-user", DEMO_MONTH)
            self.assertEqual(read_month(conn, DEMO_OWNER, DEMO_MONTH)["net_pence"], 58_000)
