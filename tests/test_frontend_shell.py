from fastapi.testclient import TestClient

from app.main import app


client = TestClient(app)


def test_frontend_index_and_assets_available():
    root = client.get("/", follow_redirects=False)
    assert root.status_code in (302, 307)
    assert root.headers.get("location") == "/login"

    login = client.get("/login")
    assert login.status_code == 200
    assert "text/html" in login.headers.get("content-type", "")

    dashboard = client.get("/dashboard")
    assert dashboard.status_code == 200
    assert "text/html" in dashboard.headers.get("content-type", "")

    masters = client.get("/masters")
    assert masters.status_code == 200
    assert "text/html" in masters.headers.get("content-type", "")

    login_js = client.get("/static/login.js")
    assert login_js.status_code == 200
    assert "javascript" in login_js.headers.get("content-type", "")

    dashboard_js = client.get("/static/dashboard.js")
    assert dashboard_js.status_code == 200
    assert "javascript" in dashboard_js.headers.get("content-type", "")

    masters_js = client.get("/static/masters.js")
    assert masters_js.status_code == 200
    assert "javascript" in masters_js.headers.get("content-type", "")

    css = client.get("/static/styles.css")
    assert css.status_code == 200
    assert "text/css" in css.headers.get("content-type", "")
