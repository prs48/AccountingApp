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


def test_invoice_list_page_and_assets_available():
    invoice_page = client.get("/invoice-list")
    assert invoice_page.status_code == 200
    assert "text/html" in invoice_page.headers.get("content-type", "")

    invoice_css = client.get("/static/invoices.css")
    assert invoice_css.status_code == 200
    assert "text/css" in invoice_css.headers.get("content-type", "")

    invoice_js = client.get("/static/invoices.js")
    assert invoice_js.status_code == 200
    assert "javascript" in invoice_js.headers.get("content-type", "")


def test_invoice_create_page_and_assets_available():
    invoice_create_page = client.get("/invoice-create")
    assert invoice_create_page.status_code == 200
    assert "text/html" in invoice_create_page.headers.get("content-type", "")

    invoice_create_css = client.get("/static/invoice-form.css")
    assert invoice_create_css.status_code == 200
    assert "text/css" in invoice_create_css.headers.get("content-type", "")

    invoice_create_js = client.get("/static/invoice-form.js")
    assert invoice_create_js.status_code == 200
    assert "javascript" in invoice_create_js.headers.get("content-type", "")


def test_dashboard_summary_route_returns_widget_payload():
    response = client.get("/dashboard/summary")
    assert response.status_code == 200
    payload = response.json()
    assert payload["company_name"]
    assert payload["financial_period"]
    assert "kpis" in payload
    assert "notifications" in payload
    assert "stock_alerts" in payload
    assert "top_customers" in payload
    assert "receivables" in payload
    assert "recent_transactions" in payload
