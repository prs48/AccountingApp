from uuid import uuid4

from starlette.testclient import TestClient

from app.main import app


client = TestClient(app)


def test_party_create_and_delete():
    token = uuid4().hex[:8]
    create_resp = client.post(
        "/parties",
        json={
            "name": f"Delete Party {token}",
            "party_type": "customer",
            "tax_id": f"DEL-P-{token}",
            "payment_terms_days": 0,
        },
    )
    assert create_resp.status_code == 200
    party_id = create_resp.json()["id"]

    del_resp = client.delete(f"/parties/{party_id}")
    assert del_resp.status_code == 200
    assert del_resp.json()["deleted"] is True

    missing_resp = client.delete(f"/parties/{party_id}")
    assert missing_resp.status_code == 404


def test_party_update():
    token = uuid4().hex[:8]
    create_resp = client.post(
        "/parties",
        json={
            "name": f"Update Party {token}",
            "party_type": "customer",
            "tax_id": f"UP-P-{token}",
            "payment_terms_days": 0,
        },
    )
    assert create_resp.status_code == 200
    party_id = create_resp.json()["id"]

    update_resp = client.put(
        f"/parties/{party_id}",
        json={
            "name": f"Updated Party {token}",
            "party_type": "both",
            "tax_id": f"UP2-P-{token}",
            "payment_terms_days": 15,
            "credit_limit": 1000,
        },
    )
    assert update_resp.status_code == 200
    updated = update_resp.json()
    assert updated["name"].startswith("Updated Party")
    assert updated["party_type"] == "both"


def test_item_create_and_delete():
    token = uuid4().hex[:8]
    create_resp = client.post(
        "/items",
        json={
            "sku": f"DEL-I-{token}",
            "name": f"Delete Item {token}",
            "sales_price": 10,
            "purchase_price": 7,
            "tax_rate": 5,
            "opening_stock_qty": 0,
        },
    )
    assert create_resp.status_code == 200
    item_id = create_resp.json()["id"]

    del_resp = client.delete(f"/items/{item_id}")
    assert del_resp.status_code == 200
    assert del_resp.json()["deleted"] is True

    missing_resp = client.delete(f"/items/{item_id}")
    assert missing_resp.status_code == 404


def test_item_update():
    token = uuid4().hex[:8]
    create_resp = client.post(
        "/items",
        json={
            "sku": f"UP-I-{token}",
            "name": f"Update Item {token}",
            "sales_price": 10,
            "purchase_price": 7,
            "tax_rate": 5,
            "opening_stock_qty": 0,
        },
    )
    assert create_resp.status_code == 200
    item_id = create_resp.json()["id"]

    update_resp = client.put(
        f"/items/{item_id}",
        json={
            "sku": f"UP2-I-{token}",
            "name": f"Updated Item {token}",
            "uom": "pcs",
            "sales_price": 22,
            "purchase_price": 11,
            "tax_rate": 8,
            "reorder_level": 3,
        },
    )
    assert update_resp.status_code == 200
    updated = update_resp.json()
    assert updated["sku"].startswith("UP2-I-")
    assert round(float(updated["sales_price"]), 2) == 22.0

