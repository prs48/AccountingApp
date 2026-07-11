from datetime import date
from uuid import uuid4

from starlette.testclient import TestClient

from app.main import app


client = TestClient(app)


def test_sales_return_posts_stock_and_journal_and_blocks_overreturn():
    token = uuid4().hex[:8]

    party_resp = client.post(
        "/parties",
        json={
            "name": f"Return Customer {token}",
            "party_type": "customer",
            "tax_id": f"R-{token}",
            "payment_terms_days": 7,
        },
    )
    assert party_resp.status_code == 200
    party_id = party_resp.json()["id"]

    item_resp = client.post(
        "/items",
        json={
            "sku": f"R-SKU-{token}",
            "name": f"Return Item {token}",
            "sales_price": 100,
            "tax_rate": 10,
            "opening_stock_qty": 10,
        },
    )
    assert item_resp.status_code == 200
    item_id = item_resp.json()["id"]

    invoice_resp = client.post(
        "/invoices",
        json={
            "party_id": party_id,
            "invoice_date": str(date.today()),
            "lines": [{"item_id": item_id, "qty": 2, "unit_price": 100}],
        },
    )
    assert invoice_resp.status_code == 200
    invoice = invoice_resp.json()
    invoice_line_id = invoice["lines"][0]["id"]

    item_after_invoice = next(i for i in client.get("/items").json() if i["id"] == item_id)
    assert round(float(item_after_invoice["stock_qty"]), 2) == 8.0

    sales_return_resp = client.post(
        "/sales-returns",
        json={
            "invoice_id": invoice["id"],
            "return_date": str(date.today()),
            "lines": [{"invoice_line_id": invoice_line_id, "qty": 1}],
        },
    )
    assert sales_return_resp.status_code == 200
    sales_return = sales_return_resp.json()

    item_after_return = next(i for i in client.get("/items").json() if i["id"] == item_id)
    assert round(float(item_after_return["stock_qty"]), 2) == 9.0

    journal_resp = client.get(
        "/ledger/journal-entries",
        params={"source_type": "sales_return", "source_id": sales_return["id"]},
    )
    assert journal_resp.status_code == 200
    entries = journal_resp.json()
    assert len(entries) == 1

    debit = round(sum(float(line["debit"]) for line in entries[0]["lines"]), 2)
    credit = round(sum(float(line["credit"]) for line in entries[0]["lines"]), 2)
    assert debit == credit
    assert debit == round(float(sales_return["grand_total"]), 2)

    over_return_resp = client.post(
        "/sales-returns",
        json={
            "invoice_id": invoice["id"],
            "return_date": str(date.today()),
            "lines": [{"invoice_line_id": invoice_line_id, "qty": 2}],
        },
    )
    assert over_return_resp.status_code == 400

    cancel_resp = client.post(f"/sales-returns/{sales_return['id']}/cancel")
    assert cancel_resp.status_code == 200
    assert cancel_resp.json()["status"] == "canceled"

    item_after_cancel = next(i for i in client.get("/items").json() if i["id"] == item_id)
    assert round(float(item_after_cancel["stock_qty"]), 2) == 8.0

    cancel_journal_resp = client.get(
        "/ledger/journal-entries",
        params={"source_type": "sales_return_cancel", "source_id": sales_return["id"]},
    )
    assert cancel_journal_resp.status_code == 200
    cancel_entries = cancel_journal_resp.json()
    assert len(cancel_entries) == 1

    cancel_debit = round(sum(float(line["debit"]) for line in cancel_entries[0]["lines"]), 2)
    cancel_credit = round(sum(float(line["credit"]) for line in cancel_entries[0]["lines"]), 2)
    assert cancel_debit == cancel_credit
    assert cancel_debit == round(float(sales_return["grand_total"]), 2)

    second_cancel_resp = client.post(f"/sales-returns/{sales_return['id']}/cancel")
    assert second_cancel_resp.status_code == 400

