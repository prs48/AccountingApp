from datetime import date
from uuid import uuid4

from starlette.testclient import TestClient

from app.main import app


client = TestClient(app)


def test_quote_to_order_and_partial_invoice_flow():
    token = uuid4().hex[:8]

    party_resp = client.post(
        "/parties",
        json={
            "name": f"Quote Customer {token}",
            "party_type": "customer",
            "tax_id": f"Q-{token}",
            "payment_terms_days": 5,
        },
    )
    assert party_resp.status_code == 200
    party_id = party_resp.json()["id"]

    item_resp = client.post(
        "/items",
        json={
            "sku": f"Q-SKU-{token}",
            "name": f"Quote Item {token}",
            "sales_price": 75,
            "tax_rate": 10,
            "opening_stock_qty": 20,
        },
    )
    assert item_resp.status_code == 200
    item_id = item_resp.json()["id"]

    quote_resp = client.post(
        "/quotations",
        json={
            "party_id": party_id,
            "quote_date": str(date.today()),
            "lines": [{"item_id": item_id, "qty": 5, "unit_price": 75}],
        },
    )
    assert quote_resp.status_code == 200
    quote = quote_resp.json()

    convert_resp = client.post(f"/quotations/{quote['id']}/convert")
    assert convert_resp.status_code == 200
    order_id = convert_resp.json()["sales_order_id"]

    orders_resp = client.get("/sales-orders")
    assert orders_resp.status_code == 200
    order = next(o for o in orders_resp.json() if o["id"] == order_id)
    order_line_id = order["lines"][0]["id"]

    first_delivery_resp = client.post(
        "/deliveries/from-sales-order",
        json={
            "sales_order_id": order_id,
            "delivery_date": str(date.today()),
            "lines": [{"order_line_id": order_line_id, "qty": 2}],
        },
    )
    assert first_delivery_resp.status_code == 200

    orders_after_delivery_1 = client.get("/sales-orders")
    order_after_delivery_1 = next(o for o in orders_after_delivery_1.json() if o["id"] == order_id)
    assert order_after_delivery_1["status"] == "partially_fulfilled"

    first_invoice_resp = client.post(
        "/invoices/from-sales-order",
        json={
            "sales_order_id": order_id,
            "invoice_date": str(date.today()),
            "lines": [{"order_line_id": order_line_id, "qty": 2}],
        },
    )
    assert first_invoice_resp.status_code == 200

    no_delivery_invoice_resp = client.post(
        "/invoices/from-sales-order",
        json={
            "sales_order_id": order_id,
            "invoice_date": str(date.today()),
            "lines": [],
        },
    )
    assert no_delivery_invoice_resp.status_code == 400

    second_delivery_resp = client.post(
        "/deliveries/from-sales-order",
        json={
            "sales_order_id": order_id,
            "delivery_date": str(date.today()),
            "lines": [],
        },
    )
    assert second_delivery_resp.status_code == 200

    orders_after_delivery_2 = client.get("/sales-orders")
    order_after_delivery_2 = next(o for o in orders_after_delivery_2.json() if o["id"] == order_id)
    assert order_after_delivery_2["status"] == "completed"

    second_invoice_resp = client.post(
        "/invoices/from-sales-order",
        json={
            "sales_order_id": order_id,
            "invoice_date": str(date.today()),
            "lines": [],
        },
    )
    assert second_invoice_resp.status_code == 200

    orders_resp3 = client.get("/sales-orders")
    order3 = next(o for o in orders_resp3.json() if o["id"] == order_id)
    assert order3["status"] == "completed"

