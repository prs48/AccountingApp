from datetime import date
from uuid import uuid4

from starlette.testclient import TestClient

from app.main import app


client = TestClient(app)


def test_create_receipt_with_invoice_allocation():
    token = uuid4().hex[:8]

    party_resp = client.post(
        "/parties",
        json={
            "name": f"Acme Corp {token}",
            "party_type": "customer",
            "tax_id": f"TAX-{token}",
            "payment_terms_days": 15,
        },
    )
    assert party_resp.status_code == 200
    party_id = party_resp.json()["id"]

    item_resp = client.post(
        "/items",
        json={
            "sku": f"SKU-{token}",
            "name": f"Item {token}",
            "sales_price": 100,
            "tax_rate": 10,
            "opening_stock_qty": 20,
        },
    )
    assert item_resp.status_code == 200
    item_id = item_resp.json()["id"]

    invoice_resp = client.post(
        "/invoices",
        json={
            "party_id": party_id,
            "invoice_date": str(date.today()),
            "lines": [
                {
                    "item_id": item_id,
                    "qty": 2,
                    "unit_price": 100,
                }
            ],
        },
    )
    assert invoice_resp.status_code == 200
    invoice = invoice_resp.json()

    payment_resp = client.post(
        "/payments",
        json={
            "party_id": party_id,
            "payment_type": "receipt",
            "amount": invoice["grand_total"],
            "payment_date": str(date.today()),
            "payment_mode": "bank",
            "reference": "NEFT-1",
            "allocations": [
                {
                    "invoice_id": invoice["id"],
                    "allocated_amount": invoice["grand_total"],
                }
            ],
        },
    )

    assert payment_resp.status_code == 200
    payment = payment_resp.json()
    assert payment["unapplied_amount"] == 0.0
    assert len(payment["allocations"]) == 1

    balance_resp = client.get(f"/parties/{party_id}/balance")
    assert balance_resp.status_code == 200
    balance = balance_resp.json()
    assert balance["outstanding"] == 0.0

