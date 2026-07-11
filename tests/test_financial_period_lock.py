from datetime import date, timedelta
from uuid import uuid4

from starlette.testclient import TestClient

from app.main import app


client = TestClient(app)


def test_closed_period_blocks_posting_and_reopen_allows_it():
    token = uuid4().hex[:8]

    periods_resp = client.get("/financial-periods")
    assert periods_resp.status_code == 200
    periods = periods_resp.json()

    today = date.today()
    latest_end = today
    for p in periods:
        period_end = date.fromisoformat(p["end_date"])
        if period_end > latest_end:
            latest_end = period_end
    target_date = latest_end + timedelta(days=1)

    period_resp = client.post(
        "/financial-periods",
        json={
            "name": f"FY Lock {token}",
            "start_date": str(target_date),
            "end_date": str(target_date),
        },
    )
    assert period_resp.status_code == 200
    period_id = period_resp.json()["id"]

    close_resp = client.post(f"/financial-periods/{period_id}/close")
    assert close_resp.status_code == 200
    assert close_resp.json()["status"] == "closed"

    party_resp = client.post(
        "/parties",
        json={
            "name": f"Period Customer {token}",
            "party_type": "customer",
            "tax_id": f"FP-{token}",
            "payment_terms_days": 5,
        },
    )
    assert party_resp.status_code == 200
    party_id = party_resp.json()["id"]

    item_resp = client.post(
        "/items",
        json={
            "sku": f"FP-SKU-{token}",
            "name": f"Period Item {token}",
            "sales_price": 50,
            "tax_rate": 10,
            "opening_stock_qty": 5,
        },
    )
    assert item_resp.status_code == 200
    item_id = item_resp.json()["id"]

    blocked_invoice_resp = client.post(
        "/invoices",
        json={
            "party_id": party_id,
            "invoice_date": str(target_date),
            "lines": [{"item_id": item_id, "qty": 1, "unit_price": 50}],
        },
    )
    assert blocked_invoice_resp.status_code == 400

    reopen_resp = client.post(
        f"/financial-periods/{period_id}/reopen",
        json={"reason": "Correction entry required"},
    )
    assert reopen_resp.status_code == 200
    assert reopen_resp.json()["status"] == "open"

    invoice_resp = client.post(
        "/invoices",
        json={
            "party_id": party_id,
            "invoice_date": str(target_date),
            "lines": [{"item_id": item_id, "qty": 1, "unit_price": 50}],
        },
    )
    assert invoice_resp.status_code == 200

