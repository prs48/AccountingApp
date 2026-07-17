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

    customers = client.get("/customers")
    assert customers.status_code == 200
    assert "text/html" in customers.headers.get("content-type", "")

    suppliers = client.get("/suppliers")
    assert suppliers.status_code == 200
    assert "text/html" in suppliers.headers.get("content-type", "")

    stock = client.get("/stock")
    assert stock.status_code == 200
    assert "text/html" in stock.headers.get("content-type", "")

    purchase_bills = client.get("/purchase-bills")
    assert purchase_bills.status_code == 200
    assert "text/html" in purchase_bills.headers.get("content-type", "")

    purchase_bill_form = client.get("/purchase-bill-create")
    assert purchase_bill_form.status_code == 200
    assert "text/html" in purchase_bill_form.headers.get("content-type", "")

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

    suppliers_css = client.get("/static/css/suppliers.css")
    assert suppliers_css.status_code == 200
    assert "text/css" in suppliers_css.headers.get("content-type", "")

    suppliers_js = client.get("/static/js/suppliers.js")
    assert suppliers_js.status_code == 200
    assert "javascript" in suppliers_js.headers.get("content-type", "")

    purchase_bills_css = client.get("/static/css/purchase-bills.css")
    assert purchase_bills_css.status_code == 200
    assert "text/css" in purchase_bills_css.headers.get("content-type", "")

    purchase_bills_js = client.get("/static/js/purchase-bills.js")
    assert purchase_bills_js.status_code == 200
    assert "javascript" in purchase_bills_js.headers.get("content-type", "")

    purchase_bill_form_css = client.get("/static/css/purchase-bill-form.css")
    assert purchase_bill_form_css.status_code == 200
    assert "text/css" in purchase_bill_form_css.headers.get("content-type", "")

    purchase_bill_form_js = client.get("/static/js/purchase-bill-form.js")
    assert purchase_bill_form_js.status_code == 200
    assert "javascript" in purchase_bill_form_js.headers.get("content-type", "")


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


def test_masters_delivery_payment_hierarchy_markers_present():
    masters = client.get("/masters")
    assert masters.status_code == 200
    html = masters.text

    assert 'id="view-delivery-create"' in html
    assert "Delivery Header" in html
    assert "Line Delivery" in html
    assert 'class="cta-row"' in html
    assert 'id="createDeliveryBtn"' in html

    assert 'id="view-payment-receipt"' in html
    assert "Receipt Header" in html
    assert "Invoice Allocation" in html
    assert 'id="createReceiptBtn"' in html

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
