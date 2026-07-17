# 02 Project Structure

## Repository Overview
This repository mixes backend, server-rendered frontend, tests, docs, and Android wrapper assets.

```text
NewApp/
├── app/
│   ├── main.py
│   ├── db.py
│   ├── auth.py
│   ├── models.py
│   ├── schemas.py
│   ├── services.py
│   ├── routers/
│   ├── services/
│   ├── templates/
│   └── static/
├── docs/
├── tests/
├── android/
├── accounting.db
├── requirements.txt
├── package.json
├── capacitor.config.json
├── pytest.ini
├── update_db.py
└── README.md
```

## Folder-by-Folder Analysis

### app/
Contains all Python application logic, data contracts, and web UI assets.

#### app/routers/
API and HTTP routing layer. Routers are mostly thin wrappers around services.

Important router groups:
- Legacy workflow routers: `invoices.py`, `sales_orders.py`, `deliveries.py`, `payments.py`, `purchase_returns.py`, etc.
- V2 module routers: `sales_order.py`, `delivery.py`, `payment.py`, `quotation.py`, `sales_return.py`, `purchase_return.py`, `settings.py`
- Governance routers: `reports.py`, `financial_periods.py`, `auth.py`, `company_profile.py`, `health.py`

#### app/services/
Newer service-layer modules for v2 APIs and modular business logic.

Key files:
- `sales_return_service.py`
- `purchase_return_service.py`
- `delivery_service.py`
- `sales_order_service.py`
- `quotation_service.py`
- `payment_service.py`
- `ledger_service.py`
- `settings_service.py`

#### app/templates/
Jinja templates for each module page.
- Base shell: `base.html`
- Partials: `partials/sidebar.html`, `partials/topbar.html`
- Module pages: customers, suppliers, items, stock, invoices, purchase bills, payments, ledger, quotations, sales orders, deliveries, returns, settings

#### app/static/
Frontend static assets.
- `css/`: shared + module CSS
- `js/`: shared + module scripts
- Legacy standalone pages: `login.html`, `masters.html`, `design-system.html`
- Legacy scripts: `masters.js`, `app.js`, `dashboard.js`
- `shared/app-shell.html`: reusable shell fragment

### docs/
Project governance/standards documents:
- Architecture, folder standards, design system, component library, coding/API/database guidelines, roadmap, decisions, copilot rules

### tests/
Pytest suite for:
- Health/auth access
- Master data CRUD
- Sales/purchase/order/delivery/return workflows
- Ledger postings and reports
- Frontend shell smoke checks

### android/
Capacitor-generated Android wrapper project that loads FastAPI-hosted web app.

## Important File Responsibilities

| File | Purpose | Dependencies | Responsibility |
|---|---|---|---|
| `app/main.py` | App bootstrap, route registration, template routes, startup data fixes | FastAPI, routers, service ensure helpers, Jinja2 | Composition root of backend + web UI routing |
| `app/db.py` | DB engine/session/base setup | SQLAlchemy | Database connection/session lifecycle |
| `app/auth.py` | In-memory login + bearer role checks | FastAPI security, secrets | Authentication and role guard helper logic |
| `app/models.py` | All ORM enums and table models | SQLAlchemy ORM | Canonical data model definitions |
| `app/schemas.py` | All Pydantic request/response contracts | Pydantic, enums from models | API contract and validation layer |
| `app/services.py` | Legacy monolithic business logic for many flows | SQLAlchemy models/schemas | Core posting, inventory, invoices, orders, returns, reports support |
| `app/services/__init__.py` | Re-exports legacy service symbols and module services | importlib, `app/services.py` | Transitional compatibility bridge |
| `app/routers/reports.py` | Financial reporting APIs | services + auth role guard | Role-protected reports endpoint surface |
| `app/routers/settings.py` | Enterprise settings APIs | `settings_service`, settings schemas | Section-wise settings read/update endpoints |
| `app/services/settings_service.py` | Settings persistence, validation, audit events, placeholders | `EnterpriseSettings`, `SettingsAuditLog`, settings schemas | Central business logic for settings module |
| `app/templates/base.html` | Shared shell frame with sidebar/topbar and script includes | static shell CSS/JS + partials | App-level layout and shared includes |
| `app/templates/partials/sidebar.html` | Primary module navigation | Lucide icons, shell styling | Navigation consistency across pages |
| `app/templates/partials/topbar.html` | Search/profile/top actions header | shell JS and CSS | Shared topbar interaction elements |
| `app/static/js/shell.js` | Shell interactions (sidebar, clock, profile menu) | DOM + shared template IDs | Shared page-level behavior |
| `app/static/js/api.js` | Shared request helper utilities | Fetch, auth storage | Common API request abstraction |
| `app/static/js/toast.js` | Toast notification helper | DOM | Unified non-blocking user notifications |
| `app/static/js/masters.js` | Legacy large all-in-one UI controller | many legacy routes | Legacy multi-module UI behavior |
| `app/static/css/theme.css` | Global tokens | CSS variables | Design system token source |
| `app/static/css/components.css` | Shared UI component styles | theme/layout tokens | Reusable component styling |
| `app/static/css/layout.css` | Shell and responsive layout styles | theme tokens | Structural page layout |
| `app/static/css/forms.css` | Shared form styling | component utilities | Form consistency |
| `app/static/css/tables.css` | Shared table styles | component utilities | Data table consistency |
| `app/static/css/utilities.css` | Utility helper classes | base CSS | Common spacing/display helpers |
| `tests/test_quote_order_invoice_flow.py` | End-to-end quote->order->invoice behavior checks | TestClient, API routes | Regression protection for core sales workflow |
| `tests/test_sales_return_flow.py` | Sales return posting and constraint checks | TestClient, services/routes | Verifies stock + journal + over-return guard |
| `requirements.txt` | Python dependency lock list | pip | Reproducible backend environment |
| `package.json` | Capacitor tooling scripts/deps | npm/capacitor | Android wrapper build commands |
| `capacitor.config.json` | Mobile webview app/server target | Capacitor | Android app runtime URL config |
| `pytest.ini` | Pytest configuration | pytest | Test import path setup |
| `update_db.py` | One-off SQLite ALTER helper for parties columns | sqlite3 | Manual migration utility script |

## Frontend File Mapping by Module
| Module Page | Template | CSS | JS |
|---|---|---|---|
| Dashboard | `dashboard.html` | `/static/css/dashboard.css` | `/static/js/dashboard-shell.js` |
| Items | `items.html` | `/static/css/items.css` | `/static/js/items.js` |
| Customers | `customers.html` | `/static/css/customers.css` | `/static/js/customers.js` |
| Suppliers | `suppliers.html` | `/static/css/suppliers.css` | `/static/js/suppliers.js` |
| Invoices | `invoices.html`, `invoice-form.html` | `/static/css/invoices.css`, `/static/css/invoice-form.css` | `/static/js/invoices.js`, `/static/js/invoice-form.js` |
| Purchase Bills | `purchase-bills.html`, `purchase-bill-form.html` | `/static/css/purchase-bills.css`, `/static/css/purchase-bill-form.css` | `/static/js/purchase-bills.js`, `/static/js/purchase-bill-form.js` |
| Stock | `stock.html` | `/static/css/stock.css` | `/static/js/stock.js` |
| Payments | `payments.html`, `payment-form.html` | `/static/css/payments.css`, `/static/css/payment-form.css` | `/static/js/payments.js`, `/static/js/payment-form.js` |
| Ledger | `ledger.html`, `ledger-detail.html` | `/static/css/ledger.css` | `/static/js/ledger.js` |
| Quotations | `quotations.html`, `quotation-form.html` | `/static/css/quotations.css`, `/static/css/quotation-form.css` | `/static/js/quotations.js`, `/static/js/quotation-form.js` |
| Sales Orders | `sales-orders.html`, `sales-order-form.html` | `/static/css/sales-orders.css`, `/static/css/sales-order-form.css` | `/static/js/sales-orders.js`, `/static/js/sales-order-form.js` |
| Deliveries | `deliveries.html`, `delivery-form.html` | `/static/css/deliveries.css`, `/static/css/delivery-form.css` | `/static/js/deliveries.js`, `/static/js/delivery-form.js` |
| Sales Returns | `sales-returns.html`, `sales-return-form.html` | `/static/css/sales-returns.css`, `/static/css/sales-return-form.css` | `/static/js/sales-returns.js`, `/static/js/sales-return-form.js` |
| Purchase Returns | `purchase-returns.html`, `purchase-return-form.html` | `/static/css/purchase-returns.css`, `/static/css/purchase-return-form.css` | `/static/js/purchase-returns.js`, `/static/js/purchase-return-form.js` |
| Settings | `settings.html` | `/static/css/settings.css` | `/static/js/settings.js` |

## Structural Observations
- The repository is in a migration state from legacy monolithic service/router patterns to modular v2 services/routers.
- Data model and schema files are still monolithic single files (`models.py`, `schemas.py`).
- There are two frontend paradigms in parallel:
  - Modern module pages under `templates/` + `static/js` + `static/css`
  - Legacy all-in-one pages in `static/masters.html` and `static/masters.js`
