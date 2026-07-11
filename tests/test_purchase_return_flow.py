from datetime import date
from uuid import uuid4

from starlette.testclient import TestClient

from app.main import app


client = TestClient(app)


def test_purchase_return_posts_stock_and_journal_and_blocks_overreturn():
    token = uuid4().hex[:8]

    supplier_resp = client.post(
        "/parties",
        json={
            "name": f"Return Supplier {token}",
            "party_type": "supplier",
            "tax_id": f"PR-{token}",
            "payment_terms_days": 10,
        },
    )
    assert supplier_resp.status_code == 200
    supplier_id = supplier_resp.json()["id"]

    item_resp = client.post(
        "/items",
        json={
            "sku": f"PR-SKU-{token}",
            "name": f"Purchase Return Item {token}",
            "purchase_price": 70,
            "tax_rate": 10,
            "opening_stock_qty": 0,
        },
    )
    assert item_resp.status_code == 200
    item_id = item_resp.json()["id"]

    bill_resp = client.post(
        "/purchase-bills",
        json={
            "party_id": supplier_id,
            "bill_date": str(date.today()),
            "lines": [{"item_id": item_id, "qty": 3, "unit_price": 70}],
        },
    )
    assert bill_resp.status_code == 200
    bill = bill_resp.json()
    bill_line_id = bill["lines"][0]["id"]

    item_after_bill = next(i for i in client.get("/items").json() if i["id"] == item_id)
    assert round(float(item_after_bill["stock_qty"]), 2) == 3.0

    purchase_return_resp = client.post(
        "/purchase-returns",
        json={
            "purchase_bill_id": bill["id"],
            "return_date": str(date.today()),
            "lines": [{"purchase_bill_line_id": bill_line_id, "qty": 1}],
        },
    )
    assert purchase_return_resp.status_code == 200
    purchase_return = purchase_return_resp.json()

    item_after_return = next(i for i in client.get("/items").json() if i["id"] == item_id)
    assert round(float(item_after_return["stock_qty"]), 2) == 2.0

    journal_resp = client.get(
        "/ledger/journal-entries",
        params={"source_type": "purchase_return", "source_id": purchase_return["id"]},
    )
    assert journal_resp.status_code == 200
    entries = journal_resp.json()
    assert len(entries) == 1

    debit = round(sum(float(line["debit"]) for line in entries[0]["lines"]), 2)
    credit = round(sum(float(line["credit"]) for line in entries[0]["lines"]), 2)
    assert debit == credit
    assert debit == round(float(purchase_return["grand_total"]), 2)

    over_return_resp = client.post(
        "/purchase-returns",
        json={
            "purchase_bill_id": bill["id"],
            "return_date": str(date.today()),
            "lines": [{"purchase_bill_line_id": bill_line_id, "qty": 3}],
        },
    )
    assert over_return_resp.status_code == 400

    cancel_resp = client.post(f"/purchase-returns/{purchase_return['id']}/cancel")
    assert cancel_resp.status_code == 200
    assert cancel_resp.json()["status"] == "canceled"

    item_after_cancel = next(i for i in client.get("/items").json() if i["id"] == item_id)
    assert round(float(item_after_cancel["stock_qty"]), 2) == 3.0

    cancel_journal_resp = client.get(
        "/ledger/journal-entries",
        params={"source_type": "purchase_return_cancel", "source_id": purchase_return["id"]},
    )
    assert cancel_journal_resp.status_code == 200
    cancel_entries = cancel_journal_resp.json()
    assert len(cancel_entries) == 1

    cancel_debit = round(sum(float(line["debit"]) for line in cancel_entries[0]["lines"]), 2)
    cancel_credit = round(sum(float(line["credit"]) for line in cancel_entries[0]["lines"]), 2)
    assert cancel_debit == cancel_credit
    assert cancel_debit == round(float(purchase_return["grand_total"]), 2)

    second_cancel_resp = client.post(f"/purchase-returns/{purchase_return['id']}/cancel")
    assert second_cancel_resp.status_code == 400

