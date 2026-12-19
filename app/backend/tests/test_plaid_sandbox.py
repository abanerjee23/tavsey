from decimal import Decimal
import json
from unittest import TestCase
from unittest.mock import Mock, patch

from tavsey.plaid_sandbox import PlaidError, read_sync, run


def sync_page(cursor, *, added=(), more=False, status="HISTORICAL_UPDATE_COMPLETE"):
    return {
        "next_cursor": cursor, "has_more": more, "transactions_update_status": status,
        "added": list(added), "modified": [], "removed": [],
    }


class PlaidSandboxTest(TestCase):
    @patch("tavsey.plaid_sandbox.time.sleep")
    def test_gbp_check_uses_returned_cursor_and_removes_synthetic_connection(self, sleep):
        salary = dict(transaction_id="salary", iso_currency_code="GBP", amount=-1000, pending=False)
        groceries = dict(transaction_id="groceries", iso_currency_code="GBP", amount=30, pending=False)
        hold = dict(transaction_id="hold", iso_currency_code="GBP", amount=Decimal("26"), pending=True)
        request = Mock(side_effect=[
            {"public_token": "public"}, {"access_token": "access"},
            sync_page("", status="NOT_READY"),
            sync_page("page-two", added=[salary], more=True),
            sync_page("history", added=[groceries, hold]),
            sync_page("history"), {},
        ])

        self.assertEqual(
            run(request),
            "2 posted, 1 pending, £970.00 net posted. Repeat sync returned zero changes.",
        )
        token_options = request.call_args_list[0].args[1]["options"]
        account, = json.loads(token_options["override_password"])["override_accounts"]
        self.assertEqual(account["currency"], "GBP")
        sleep.assert_called_once_with(2)
        self.assertEqual(
            [call.args[1].get("cursor") for call in request.call_args_list[2:6]],
            [None, None, "page-two", "history"],
        )
        request.assert_called_with("/item/remove", {"access_token": "access"})

    def test_mutation_discards_incomplete_pages_and_restarts_at_original_cursor(self):
        abandoned_page = sync_page("stale", more=True)
        recovered_page = sync_page("recovered")
        request = Mock(side_effect=[
            abandoned_page,
            PlaidError("/transactions/sync", "TRANSACTIONS_SYNC_MUTATION_DURING_PAGINATION"),
            recovered_page,
        ])

        self.assertEqual(read_sync(request, "access", "original"), ([recovered_page], "recovered"))
        self.assertEqual(
            [call.args[1]["cursor"] for call in request.call_args_list],
            ["original", "stale", "original"],
        )

    def test_failed_transaction_check_still_removes_synthetic_connection(self):
        request = Mock(side_effect=[
            {"public_token": "public"}, {"access_token": "access"}, sync_page("history"), {},
        ])

        with self.assertRaisesRegex(ValueError, "Expected GBP transactions"):
            run(request)
        request.assert_called_with("/item/remove", {"access_token": "access"})
