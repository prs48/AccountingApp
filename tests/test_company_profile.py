from starlette.testclient import TestClient

from app.main import app


client = TestClient(app)


def _login(username: str, password: str) -> str:
    resp = client.post("/auth/login", json={"username": username, "password": password})
    assert resp.status_code == 200
    return resp.json()["access_token"]


def test_company_profile_requires_authentication_for_read():
    resp = client.get("/company-profile")
    assert resp.status_code == 401


def test_company_profile_allows_operator_update_and_readback():
    operator_token = _login("operator", "operator123")
    signature_png_data = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO2Qv9sAAAAASUVORK5CYII="

    update_resp = client.put(
        "/company-profile",
        json={
            "company_name": "Northwind Traders",
            "company_tax_id": "GST-778899",
            "company_address": "221B Finance Street, Suite 5",
            "company_signature_image_data": signature_png_data,
        },
        headers={"Authorization": f"Bearer {operator_token}"},
    )
    assert update_resp.status_code == 200

    read_resp = client.get(
        "/company-profile",
        headers={"Authorization": f"Bearer {operator_token}"},
    )
    assert read_resp.status_code == 200
    payload = read_resp.json()
    assert payload["company_name"] == "Northwind Traders"
    assert payload["company_tax_id"] == "GST-778899"
    assert payload["company_address"] == "221B Finance Street, Suite 5"
    assert payload["company_signature_image_data"] == signature_png_data


def test_company_profile_rejects_reporter_update():
    reporter_token = _login("reporter", "report123")
    denied = client.put(
        "/company-profile",
        json={
            "company_name": "Readonly Corp",
            "company_tax_id": "",
            "company_address": "",
            "company_signature_image_data": "",
        },
        headers={"Authorization": f"Bearer {reporter_token}"},
    )
    assert denied.status_code == 403


def test_company_profile_rejects_non_png_signature_data():
    operator_token = _login("operator", "operator123")
    bad_payload = client.put(
        "/company-profile",
        json={
            "company_name": "Northwind Traders",
            "company_tax_id": "GST-778899",
            "company_address": "221B Finance Street, Suite 5",
            "company_signature_image_data": "data:image/jpeg;base64,abcd",
        },
        headers={"Authorization": f"Bearer {operator_token}"},
    )
    assert bad_payload.status_code == 400
