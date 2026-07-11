from datetime import date, timedelta
from uuid import uuid4

from starlette.testclient import TestClient

from app.main import app


client = TestClient(app)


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


def test_invoice_update_and_cancel():
    token = uuid4().hex[:8]
    tx_date = _next_free_date()

    party_resp = client.post(
        "/parties",
        json={
            "name": f"Inv Edit Customer {token}",
            "party_type": "customer",
            "tax_id": f"IEC-{token}",
            "payment_terms_days": 0,
        },
    )
    assert party_resp.status_code == 200
    party_id = party_resp.json()["id"]

    item_resp = client.post(
        "/items",
        json={
            "sku": f"IEC-SKU-{token}",
            "name": f"Inv Edit Item {token}",
            "sales_price": 50,
            "purchase_price": 20,
            "tax_rate": 5,
            "opening_stock_qty": 20,
        },
    )
    assert item_resp.status_code == 200
    item_id = item_resp.json()["id"]

    item2_resp = client.post(
        "/items",
        json={
            "sku": f"IEC-SKU2-{token}",
            "name": f"Inv Edit Item 2 {token}",
            "sales_price": 40,
            "purchase_price": 20,
            "tax_rate": 5,
            "opening_stock_qty": 20,
        },
    )
    assert item2_resp.status_code == 200
    item2_id = item2_resp.json()["id"]

    party2_resp = client.post(
        "/parties",
        json={
            "name": f"Inv Edit Customer 2 {token}",
            "party_type": "customer",
            "tax_id": f"IEC2-{token}",
            "payment_terms_days": 5,
        },
    )
    assert party2_resp.status_code == 200
    party2_id = party2_resp.json()["id"]

    inv_resp = client.post(
        "/invoices",
        json={
            "party_id": party_id,
            "invoice_date": str(tx_date),
            "lines": [{"item_id": item_id, "qty": 2, "unit_price": 50}],
        },
    )
    assert inv_resp.status_code == 200
    invoice_id = inv_resp.json()["id"]

    update_date = tx_date + timedelta(days=1)
    upd_resp = client.put(
        f"/invoices/{invoice_id}",
        json={
            "invoice_date": str(update_date),
            "party_id": party2_id,
            "lines": [{"item_id": item2_id, "qty": 3, "unit_price": 40}],
        },
    )
    assert upd_resp.status_code == 200
    assert upd_resp.json()["invoice_date"] == str(update_date)
    assert upd_resp.json()["party_id"] == party2_id
    assert len(upd_resp.json()["lines"]) == 1
    assert upd_resp.json()["lines"][0]["item_id"] == item2_id

    cancel_resp = client.post(f"/invoices/{invoice_id}/cancel")
    assert cancel_resp.status_code == 200
    assert cancel_resp.json()["status"] == "canceled"


def test_invoice_from_sales_order_cannot_change_lines_or_party():
    token = uuid4().hex[:8]
    tx_date = _next_free_date()

    party_resp = client.post(
        "/parties",
        json={
            "name": f"SO Inv Customer {token}",
            "party_type": "customer",
            "tax_id": f"SOI-{token}",
            "payment_terms_days": 0,
        },
    )
    assert party_resp.status_code == 200
    party_id = party_resp.json()["id"]

    other_party_resp = client.post(
        "/parties",
        json={
            "name": f"SO Inv Customer 2 {token}",
            "party_type": "customer",
            "tax_id": f"SOI2-{token}",
            "payment_terms_days": 0,
        },
    )
    assert other_party_resp.status_code == 200
    other_party_id = other_party_resp.json()["id"]

    item_resp = client.post(
        "/items",
        json={
            "sku": f"SOI-SKU-{token}",
            "name": f"SO Inv Item {token}",
            "sales_price": 70,
            "purchase_price": 40,
            "tax_rate": 5,
            "opening_stock_qty": 40,
        },
    )
    assert item_resp.status_code == 200
    item_id = item_resp.json()["id"]

    so_resp = client.post(
        "/sales-orders",
        json={
            "party_id": party_id,
            "lines": [{"item_id": item_id, "qty": 2, "unit_price": 70}],
        },
    )
    assert so_resp.status_code == 200
    so_data = so_resp.json()
    so_id = so_data["id"]
    so_line_id = so_data["lines"][0]["id"]

    delivery_resp = client.post(
        "/deliveries/from-sales-order",
        json={
            "sales_order_id": so_id,
            "delivery_date": str(tx_date),
            "lines": [{"order_line_id": so_line_id, "qty": 2}],
        },
    )
    assert delivery_resp.status_code == 200

    inv_resp = client.post(
        "/invoices/from-sales-order",
        json={
            "sales_order_id": so_id,
            "invoice_date": str(tx_date),
            "lines": [],
        },
    )
    assert inv_resp.status_code == 200
    inv_id = inv_resp.json()["id"]

    upd_lines_resp = client.put(
        f"/invoices/{inv_id}",
        json={
            "invoice_date": str(tx_date),
            "lines": [{"item_id": item_id, "qty": 1, "unit_price": 70}],
        },
    )
    assert upd_lines_resp.status_code == 400
    assert "cannot change lines" in upd_lines_resp.json()["detail"]

    upd_party_resp = client.put(
        f"/invoices/{inv_id}",
        json={
            "invoice_date": str(tx_date),
            "party_id": other_party_id,
        },
    )
    assert upd_party_resp.status_code == 400
    assert "cannot change party" in upd_party_resp.json()["detail"]


def test_sales_order_update_and_cancel():
    token = uuid4().hex[:8]

    party_resp = client.post(
        "/parties",
        json={
            "name": f"SO Edit Customer {token}",
            "party_type": "customer",
            "tax_id": f"SOE-{token}",
            "payment_terms_days": 0,
        },
    )
    assert party_resp.status_code == 200
    party_id = party_resp.json()["id"]

    item_resp = client.post(
        "/items",
        json={
            "sku": f"SOE-SKU-{token}",
            "name": f"SO Edit Item {token}",
            "sales_price": 100,
            "purchase_price": 60,
            "tax_rate": 10,
            "opening_stock_qty": 20,
        },
    )
    assert item_resp.status_code == 200
    item_id = item_resp.json()["id"]

    so_resp = client.post(
        "/sales-orders",
        json={
            "party_id": party_id,
            "lines": [{"item_id": item_id, "qty": 2, "unit_price": 100}],
        },
    )
    assert so_resp.status_code == 200
    order_id = so_resp.json()["id"]

    upd_resp = client.put(
        f"/sales-orders/{order_id}",
        json={
            "party_id": party_id,
            "lines": [{"item_id": item_id, "qty": 3, "unit_price": 100}],
        },
    )
    assert upd_resp.status_code == 200
    assert round(float(upd_resp.json()["grand_total"]), 2) > round(float(so_resp.json()["grand_total"]), 2)

    cancel_resp = client.post(f"/sales-orders/{order_id}/cancel")
    assert cancel_resp.status_code == 200
    assert cancel_resp.json()["status"] == "canceled"

