from datetime import date
from uuid import uuid4

from starlette.testclient import TestClient

from app.main import app


client = TestClient(app)


def _create_customer_and_item(token: str) -> tuple[int, int]:
    party_resp = client.post(
        "/parties",
        json={
            "name": f"Delivery Customer {token}",
            "party_type": "customer",
            "tax_id": f"D-{token}",
            "payment_terms_days": 7,
        },
    )
    assert party_resp.status_code == 200
    party_id = party_resp.json()["id"]

    item_resp = client.post(
        "/items",
        json={
            "sku": f"D-SKU-{token}",
            "name": f"Delivery Item {token}",
            "sales_price": 40,
            "tax_rate": 10,
            "opening_stock_qty": 10,
        },
    )
    assert item_resp.status_code == 200
    item_id = item_resp.json()["id"]
    return party_id, item_id


def _create_order_line(party_id: int, item_id: int) -> tuple[int, int]:
    so_resp = client.post(
        "/sales-orders",
        json={
            "party_id": party_id,
            "lines": [{"item_id": item_id, "qty": 4, "unit_price": 40}],
        },
    )
    assert so_resp.status_code == 200
    so = so_resp.json()
    return so["id"], so["lines"][0]["id"]


def test_cancel_delivery_rolls_back_stock_and_order_status():
    token = uuid4().hex[:8]
    party_id, item_id = _create_customer_and_item(token)
    order_id, order_line_id = _create_order_line(party_id, item_id)

    delivery_resp = client.post(
        "/deliveries/from-sales-order",
        json={
            "sales_order_id": order_id,
            "delivery_date": str(date.today()),
            "lines": [{"order_line_id": order_line_id, "qty": 2}],
        },
    )
    assert delivery_resp.status_code == 200
    delivery_id = delivery_resp.json()["id"]

    item_after_delivery = client.get("/items").json()
    current_item = next(i for i in item_after_delivery if i["id"] == item_id)
    assert round(float(current_item["stock_qty"]), 2) == 8.0

    cancel_resp = client.post(f"/deliveries/{delivery_id}/cancel")
    assert cancel_resp.status_code == 200
    assert cancel_resp.json()["status"] == "canceled"

    item_after_cancel = client.get("/items").json()
    current_item_after_cancel = next(i for i in item_after_cancel if i["id"] == item_id)
    assert round(float(current_item_after_cancel["stock_qty"]), 2) == 10.0

    orders_resp = client.get("/sales-orders")
    order = next(o for o in orders_resp.json() if o["id"] == order_id)
    assert order["status"] == "confirmed"


def test_cancel_delivery_blocked_if_invoiced_qty_would_exceed_delivered():
    token = uuid4().hex[:8]
    party_id, item_id = _create_customer_and_item(token)
    order_id, order_line_id = _create_order_line(party_id, item_id)

    delivery_resp = client.post(
        "/deliveries/from-sales-order",
        json={
            "sales_order_id": order_id,
            "delivery_date": str(date.today()),
            "lines": [{"order_line_id": order_line_id, "qty": 2}],
        },
    )
    assert delivery_resp.status_code == 200
    delivery_id = delivery_resp.json()["id"]

    invoice_resp = client.post(
        "/invoices/from-sales-order",
        json={
            "sales_order_id": order_id,
            "invoice_date": str(date.today()),
            "lines": [{"order_line_id": order_line_id, "qty": 2}],
        },
    )
    assert invoice_resp.status_code == 200

    cancel_resp = client.post(f"/deliveries/{delivery_id}/cancel")
    assert cancel_resp.status_code == 400

