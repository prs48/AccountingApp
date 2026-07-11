from datetime import date

from starlette.testclient import TestClient

from app.main import app


client = TestClient(app)


def test_reports_require_authentication():
    resp = client.get("/reports/ar-aging", params={"as_of_date": str(date.today())})
    assert resp.status_code == 401


def test_reports_enforce_reporter_or_admin_role():
    op_login = client.post("/auth/login", json={"username": "operator", "password": "operator123"})
    assert op_login.status_code == 200
    operator_token = op_login.json()["access_token"]

    forbidden = client.get(
        "/reports/ar-aging",
        params={"as_of_date": str(date.today())},
        headers={"Authorization": f"Bearer {operator_token}"},
    )
    assert forbidden.status_code == 403

    rep_login = client.post("/auth/login", json={"username": "reporter", "password": "report123"})
    assert rep_login.status_code == 200
    reporter_token = rep_login.json()["access_token"]

    allowed = client.get(
        "/reports/ar-aging",
        params={"as_of_date": str(date.today())},
        headers={"Authorization": f"Bearer {reporter_token}"},
    )
    assert allowed.status_code == 200

