from starlette.testclient import TestClient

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


<<<<<<< HEAD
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
=======
def test_masters_delivery_payment_hierarchy_markers_present():
    masters = client.get("/masters")
    assert masters.status_code == 200
    html = masters.text

    # Delivery structure
    assert 'id="view-delivery-create"' in html
    assert "Delivery Header" in html
    assert "Line Delivery" in html
    assert 'class="cta-row"' in html
    assert 'id="createDeliveryBtn"' in html

    # Customer receipt structure
    assert 'id="view-payment-receipt"' in html
    assert "Receipt Header" in html
    assert "Invoice Allocation" in html
    assert 'id="createReceiptBtn"' in html

    # Supplier payment structure
    assert 'id="view-payment-supplier-payment"' in html
    assert "Supplier Payment Header" in html
    assert "Purchase Bill Allocation" in html
    assert 'id="createSupplierPaymentBtn"' in html

    css = client.get("/static/styles.css")
    assert css.status_code == 200
    css_text = css.text
    assert ".flow-section" in css_text
    assert ".subhead" in css_text
    assert ".cta-row" in css_text

>>>>>>> 6e185ffb7a51973d22e3f9c6144c159275b42c35
