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


def _next_free_date() -> date:
    periods_resp = client.get("/financial-periods")
    assert periods_resp.status_code == 200
    periods = periods_resp.json()

    latest_end = date.today()
    for p in periods:
        period_end = date.fromisoformat(p["end_date"])
        if period_end > latest_end:
            latest_end = period_end
    return latest_end + timedelta(days=1)


def test_sprint1_finance_reports_endpoints():
    token = uuid4().hex[:8]
    tx_date = _next_free_date()
    headers = _report_headers()

    customer_resp = client.post(
        "/parties",
        json={
            "name": f"Sprint1 Customer {token}",
            "party_type": "customer",
            "tax_id": f"S1C-{token}",
            "payment_terms_days": 0,
        },
    )
    assert customer_resp.status_code == 200
    customer_id = customer_resp.json()["id"]

    supplier_resp = client.post(
        "/parties",
        json={
            "name": f"Sprint1 Supplier {token}",
            "party_type": "supplier",
            "tax_id": f"S1S-{token}",
            "payment_terms_days": 0,
        },
    )
    assert supplier_resp.status_code == 200
    supplier_id = supplier_resp.json()["id"]

    item_resp = client.post(
        "/items",
        json={
            "sku": f"S1-SKU-{token}",
            "name": f"Sprint1 Item {token}",
            "sales_price": 100,
            "purchase_price": 70,
            "tax_rate": 10,
            "opening_stock_qty": 20,
        },
    )
    assert item_resp.status_code == 200
    item_id = item_resp.json()["id"]

    inv_resp = client.post(
        "/invoices",
        json={
            "party_id": customer_id,
            "invoice_date": str(tx_date),
            "lines": [{"item_id": item_id, "qty": 1, "unit_price": 100}],
        },
    )
    assert inv_resp.status_code == 200
    invoice = inv_resp.json()

    receipt_resp = client.post(
        "/payments",
        json={
            "party_id": customer_id,
            "payment_type": "receipt",
            "amount": 150,
            "payment_date": str(tx_date),
            "payment_mode": "bank",
            "allocations": [{"invoice_id": invoice["id"], "allocated_amount": invoice["grand_total"]}],
            "bill_allocations": [],
        },
    )
    assert receipt_resp.status_code == 200

    bill_resp = client.post(
        "/purchase-bills",
        json={
            "party_id": supplier_id,
            "bill_date": str(tx_date),
            "lines": [{"item_id": item_id, "qty": 1, "unit_price": 70}],
        },
    )
    assert bill_resp.status_code == 200
    bill = bill_resp.json()

    payment_resp = client.post(
        "/payments",
        json={
            "party_id": supplier_id,
            "payment_type": "payment",
            "amount": 80,
            "payment_date": str(tx_date),
            "payment_mode": "bank",
            "allocations": [],
            "bill_allocations": [{"purchase_bill_id": bill["id"], "allocated_amount": 50}],
        },
    )
    assert payment_resp.status_code == 200

    tb_resp = client.get(
        "/reports/trial-balance",
        params={"from_date": str(tx_date), "to_date": str(tx_date)},
        headers=headers,
    )
    assert tb_resp.status_code == 200
    tb = tb_resp.json()
    assert round(float(tb["summary"]["total_debit"]), 2) == round(float(tb["summary"]["total_credit"]), 2)

    pl_resp = client.get(
        "/reports/profit-loss",
        params={"from_date": str(tx_date), "to_date": str(tx_date)},
        headers=headers,
    )
    assert pl_resp.status_code == 200
    pl = pl_resp.json()
    assert "summary" in pl
    assert "net_profit" in pl["summary"]

    accounts_resp = client.get("/ledger/accounts")
    assert accounts_resp.status_code == 200
    ar_account = next(a for a in accounts_resp.json() if a["code"] == "AR")

    gl_resp = client.get(
        "/reports/general-ledger",
        params={"account_id": ar_account["id"], "from_date": str(tx_date), "to_date": str(tx_date)},
        headers=headers,
    )
    assert gl_resp.status_code == 200
    gl = gl_resp.json()
    assert gl["account_code"] == "AR"
    assert len(gl["lines"]) >= 1

    ps_resp = client.get(
        f"/reports/party-statement/{customer_id}",
        params={"from_date": str(tx_date), "to_date": str(tx_date)},
        headers=headers,
    )
    assert ps_resp.status_code == 200
    ps = ps_resp.json()
    assert ps["party_id"] == customer_id
    assert len(ps["rows"]) >= 1

    ua_customer_resp = client.get("/reports/unapplied-advances", params={"party_type": "customer"}, headers=headers)
    assert ua_customer_resp.status_code == 200
    ua_customer = ua_customer_resp.json()
    assert any(r["party_id"] == customer_id for r in ua_customer["rows"])

    ua_supplier_resp = client.get("/reports/unapplied-advances", params={"party_type": "supplier"}, headers=headers)
    assert ua_supplier_resp.status_code == 200
    ua_supplier = ua_supplier_resp.json()
    assert any(r["party_id"] == supplier_id for r in ua_supplier["rows"])

