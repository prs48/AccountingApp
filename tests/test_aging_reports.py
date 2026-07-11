from datetime import date, timedelta
from uuid import uuid4

from starlette.testclient import TestClient

from app.main import app


client = TestClient(app)


def _report_headers() -> dict[str, str]:
    login_resp = client.post("/auth/login", json={"username": "reporter", "password": "report123"})
    assert login_resp.status_code == 200
    token = login_resp.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_ar_and_ap_aging_reports_bucket_outstanding_correctly():
    token = uuid4().hex[:8]
    headers = _report_headers()

    customer_resp = client.post(
        "/parties",
        json={
            "name": f"Aging Customer {token}",
            "party_type": "customer",
            "tax_id": f"AR-{token}",
            "payment_terms_days": 0,
        },
    )
    assert customer_resp.status_code == 200
    customer_id = customer_resp.json()["id"]

    supplier_resp = client.post(
        "/parties",
        json={
            "name": f"Aging Supplier {token}",
            "party_type": "supplier",
            "tax_id": f"AP-{token}",
            "payment_terms_days": 0,
        },
    )
    assert supplier_resp.status_code == 200
    supplier_id = supplier_resp.json()["id"]

    item_resp = client.post(
        "/items",
        json={
            "sku": f"AGING-SKU-{token}",
            "name": f"Aging Item {token}",
            "sales_price": 100,
            "purchase_price": 70,
            "tax_rate": 10,
            "opening_stock_qty": 20,
        },
    )
    assert item_resp.status_code == 200
    item_id = item_resp.json()["id"]

    today = date.today()

    old_invoice_date = today - timedelta(days=40)
    inv_resp = client.post(
        "/invoices",
        json={
            "party_id": customer_id,
            "invoice_date": str(old_invoice_date),
            "lines": [{"item_id": item_id, "qty": 2, "unit_price": 100}],
        },
    )
    assert inv_resp.status_code == 200
    invoice = inv_resp.json()

    old_bill_date = today - timedelta(days=70)
    bill_resp = client.post(
        "/purchase-bills",
        json={
            "party_id": supplier_id,
            "bill_date": str(old_bill_date),
            "lines": [{"item_id": item_id, "qty": 2, "unit_price": 70}],
        },
    )
    assert bill_resp.status_code == 200
    bill = bill_resp.json()

    payment_resp = client.post(
        "/payments",
        json={
            "party_id": supplier_id,
            "payment_type": "payment",
            "amount": 50,
            "payment_date": str(today),
            "payment_mode": "bank",
            "bill_allocations": [{"purchase_bill_id": bill["id"], "allocated_amount": 50}],
            "allocations": [],
        },
    )
    assert payment_resp.status_code == 200

    ar_resp = client.get(
        "/reports/ar-aging",
        params={"as_of_date": str(today), "bucket_edges": "30,60,90"},
        headers=headers,
    )
    assert ar_resp.status_code == 200
    ar = ar_resp.json()
    ar_row = next(r for r in ar["rows"] if r["doc_id"] == invoice["id"])
    assert ar_row["bucket"] == "31-60"
    assert round(float(ar_row["outstanding"]), 2) == round(float(invoice["grand_total"]), 2)

    ap_resp = client.get(
        "/reports/ap-aging",
        params={"as_of_date": str(today), "bucket_edges": "30,60,90"},
        headers=headers,
    )
    assert ap_resp.status_code == 200
    ap = ap_resp.json()
    ap_row = next(r for r in ap["rows"] if r["doc_id"] == bill["id"])
    assert ap_row["bucket"] == "61-90"
    expected_outstanding = round(float(bill["grand_total"]) - 50.0, 2)
    assert round(float(ap_row["outstanding"]), 2) == expected_outstanding

