from datetime import date
from uuid import uuid4

from starlette.testclient import TestClient

from app.main import app


client = TestClient(app)


def _sum_lines(lines: list[dict]) -> tuple[float, float]:
    total_debit = round(sum(float(line["debit"]) for line in lines), 2)
    total_credit = round(sum(float(line["credit"]) for line in lines), 2)
    return total_debit, total_credit


def test_invoice_and_receipt_journal_entries_balanced():
    token = uuid4().hex[:8]

    party_resp = client.post(
        "/parties",
        json={
            "name": f"Ledger Party {token}",
            "party_type": "customer",
            "tax_id": f"LEDGER-{token}",
            "payment_terms_days": 7,
        },
    )
    assert party_resp.status_code == 200
    party_id = party_resp.json()["id"]

    item_resp = client.post(
        "/items",
        json={
            "sku": f"L-SKU-{token}",
            "name": f"Ledger Item {token}",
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

    invoice_journal_resp = client.get(
        "/ledger/journal-entries",
        params={"source_type": "invoice", "source_id": invoice["id"]},
    )
    assert invoice_journal_resp.status_code == 200
    invoice_entries = invoice_journal_resp.json()
    assert len(invoice_entries) == 1

    invoice_debit, invoice_credit = _sum_lines(invoice_entries[0]["lines"])
    assert invoice_debit == invoice_credit
    assert invoice_debit == round(float(invoice["grand_total"]), 2)

    payment_resp = client.post(
        "/payments",
        json={
            "party_id": party_id,
            "payment_type": "receipt",
            "amount": invoice["grand_total"],
            "payment_date": str(date.today()),
            "payment_mode": "bank",
            "reference": f"PMT-{token}",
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

    payment_journal_resp = client.get(
        "/ledger/journal-entries",
        params={"source_type": "payment", "source_id": payment["id"]},
    )
    assert payment_journal_resp.status_code == 200
    payment_entries = payment_journal_resp.json()
    assert len(payment_entries) == 1

    payment_debit, payment_credit = _sum_lines(payment_entries[0]["lines"])
    assert payment_debit == payment_credit
    assert payment_debit == round(float(payment["amount"]), 2)

