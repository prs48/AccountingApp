from datetime import date
from uuid import uuid4

from starlette.testclient import TestClient

from app.main import app


client = TestClient(app)


def test_purchase_bill_and_payment_allocation_flow():
    token = uuid4().hex[:8]

    supplier_resp = client.post(
        "/parties",
        json={
            "name": f"Supplier {token}",
            "party_type": "supplier",
            "tax_id": f"SUP-{token}",
            "payment_terms_days": 10,
        },
    )
    assert supplier_resp.status_code == 200
    supplier_id = supplier_resp.json()["id"]

    item_resp = client.post(
        "/items",
        json={
            "sku": f"AP-SKU-{token}",
            "name": f"AP Item {token}",
            "purchase_price": 50,
            "tax_rate": 10,
            "opening_stock_qty": 0,
        },
    )
    assert item_resp.status_code == 200
    item = item_resp.json()

    bill_resp = client.post(
        "/purchase-bills",
        json={
            "party_id": supplier_id,
            "bill_date": str(date.today()),
            "lines": [
                {
                    "item_id": item["id"],
                    "qty": 4,
                    "unit_price": 50,
                }
            ],
        },
    )
    assert bill_resp.status_code == 200
    bill = bill_resp.json()

    assert round(float(bill["grand_total"]), 2) == 220.0

    payment_resp = client.post(
        "/payments",
        json={
            "party_id": supplier_id,
            "payment_type": "payment",
            "amount": bill["grand_total"],
            "payment_date": str(date.today()),
            "payment_mode": "bank",
            "reference": f"BANK-{token}",
            "allocations": [],
            "bill_allocations": [
                {
                    "purchase_bill_id": bill["id"],
                    "allocated_amount": bill["grand_total"],
                }
            ],
        },
    )
    assert payment_resp.status_code == 200
    payment = payment_resp.json()
    assert len(payment["bill_allocations"]) == 1
    assert round(float(payment["unapplied_amount"]), 2) == 0.0

    payable_balance_resp = client.get(f"/parties/{supplier_id}/payable-balance")
    assert payable_balance_resp.status_code == 200
    payable_balance = payable_balance_resp.json()
    assert round(float(payable_balance["payable_outstanding"]), 2) == 0.0

    bill_journal_resp = client.get(
        "/ledger/journal-entries",
        params={"source_type": "purchase_bill", "source_id": bill["id"]},
    )
    assert bill_journal_resp.status_code == 200
    bill_entries = bill_journal_resp.json()
    assert len(bill_entries) == 1

    bill_debit = round(sum(float(line["debit"]) for line in bill_entries[0]["lines"]), 2)
    bill_credit = round(sum(float(line["credit"]) for line in bill_entries[0]["lines"]), 2)
    assert bill_debit == bill_credit
    assert bill_debit == round(float(bill["grand_total"]), 2)

    payment_journal_resp = client.get(
        "/ledger/journal-entries",
        params={"source_type": "payment", "source_id": payment["id"]},
    )
    assert payment_journal_resp.status_code == 200
    payment_entries = payment_journal_resp.json()
    assert len(payment_entries) == 1

    payment_debit = round(sum(float(line["debit"]) for line in payment_entries[0]["lines"]), 2)
    payment_credit = round(sum(float(line["credit"]) for line in payment_entries[0]["lines"]), 2)
    assert payment_debit == payment_credit
    assert payment_debit == round(float(payment["amount"]), 2)

