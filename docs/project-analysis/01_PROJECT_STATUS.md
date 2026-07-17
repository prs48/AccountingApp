# 01 Project Status

## Project Purpose
Accounting Operations ERP is a FastAPI + server-rendered frontend ERP for accounting operations: master data, sales, purchasing, inventory, payments, ledger, reporting, period control, and enterprise settings.

## Current Implementation Status (Snapshot)
- Backend: Implemented with two API surfaces in parallel:
  - Legacy routes (for existing flows): `/invoices`, `/sales-orders`, `/deliveries`, `/payments`, etc.
  - New module routes (service-driven): `/api/sales-orders`, `/api/deliveries`, `/api/payments`, `/api/quotations`, `/api/settings`, etc.
- Frontend: Multi-page Jinja templates with module-specific JS/CSS and shared shell (`base.html`, sidebar/topbar partials).
- Database: SQLite ORM with broad transactional coverage and startup column-backfill helpers.
- Tests: 22 tests across auth, finance reports, posting flows, returns, cancellations, and frontend shell smoke checks.

## High-Level Progress
| Area | Status | Evidence |
|---|---|---|
| Backend core modules | Partially Completed | 26 router files, 10 service files, legacy + v2 module APIs |
| Frontend modules | Partially Completed | 25 templates, 30 JS files, 31 CSS files |
| API surface | Partially Completed | 83 OpenAPI paths; inconsistent prefixing and duplicate module surfaces |
| Database model | Completed (MVP scope) | 24+ business tables plus settings + audit tables |
| Workflow completeness | Partially Completed | Conversion/dispatch/credit/ledger integration has TODO placeholders in several services |

## Overall Completion Estimate
- Overall completion: **78%** (MVP+ level)
- Backend completion: **82%**
- Frontend completion: **76%**
- API maturity: **74%**
- Database maturity: **83%**

## Technical Stack
- Backend: FastAPI, SQLAlchemy 2.x, Pydantic 2.x
- Runtime: Uvicorn
- Database: SQLite (`accounting.db`), PostgreSQL marked as future target
- Frontend: Jinja templates, vanilla JavaScript, CSS modules
- Mobile shell: Capacitor Android project
- Testing: Pytest, Starlette TestClient

## Architecture Summary
- Layering pattern in practice:
  - Router layer (`app/routers`)
  - Service layer (`app/services/*.py` and legacy `app/services.py`)
  - ORM + schema contracts (`app/models.py`, `app/schemas.py`)
- Frontend architecture:
  - Shared shell + partials
  - Page-per-module templates
  - Module JS controllers
  - Module CSS + shared utility/theme/layout files
- Transitional architecture is active:
  - Legacy monolithic service + legacy routers still in use
  - New v2 module services/routers added alongside legacy routes

## Module Status Matrix
### Legend
- Completed = Feature set available and tested at module level
- Partially Completed = Core flows available, but TODO/placeholders/integration gaps remain
- Not Started = No dedicated module implementation

| Module | Status | Implemented Features | Missing Features / TODO |
|---|---|---|---|
| Dashboard | Completed | `/dashboard`, summary API, KPI/cards/charts shell | No role-scoped dashboard variants |
| Items | Completed | CRUD, import route, stock movement listing, UI list + drawer + form | Hard pagination defaults are large; limited validation consistency |
| Customers | Completed | Uses parties APIs with customer filtering, full UI list and management | No dedicated customer-only backend namespace |
| Suppliers | Completed | Uses parties APIs with supplier filtering, full UI list and management | No dedicated supplier-only backend namespace |
| Invoices | Completed | Create/update/cancel, from sales order, stock and journal posting integration | No explicit `/api/invoices` namespace yet |
| Purchase Bills | Completed | Create/list/get/update in `/api/purchase-bills`, UI list/form | Deeper approval workflow not implemented |
| Stock | Completed | Summary, item stock views, movement history, adjustments | No warehouse dimension/multi-location model |
| Payments | Partially Completed | Legacy `/payments` and v2 `/api/payments`, summary/list/detail/update/delete | Allocation + ledger placeholders remain in `payment_service.py` |
| Ledger | Partially Completed | Entry CRUD, summary, accounts/journal endpoints, UI | Autopost integration placeholders remain in `ledger_service.py` |
| Quotations | Partially Completed | Legacy and v2 CRUD/summary, UI list/form | Quotation->sales-order conversion TODO in v2 service |
| Sales Orders | Partially Completed | Legacy and v2 CRUD/summary, UI list/form | Quotation/delivery/invoice conversion TODOs in v2 service |
| Deliveries | Partially Completed | Legacy `/deliveries` and v2 `/api/deliveries`, summary/list/detail CRUD | Conversion/dispatch/delivered/invoice generation TODOs in v2 service; non-overview UI tabs are placeholders |
| Sales Returns | Completed | Legacy + v2 module routes, return posting, stock reverse/refund/ledger actions, tests | UI polish and consistency improvements pending |
| Purchase Returns | Partially Completed | Legacy flows + v2 CRUD/summary, posting and constraints in tests | Reverse stock/supplier credit/post-ledger TODOs in v2 service; non-overview UI tabs placeholder |
| Settings | Partially Completed | Full settings API under `/api/settings`, section updates, settings UI, backup/restore endpoints, audit log table | Email/SMS/2FA/backup/restore integrations are placeholder TODOs; history tab is placeholder |
| Reports | Completed | AR/AP aging, trial balance, P&L, general ledger, party statement, unapplied advances; role-guarded | Export variants and advanced report UX not implemented |
| Financial Periods | Completed | Create/list/close/reopen + period lock behavior covered by tests | No explicit period UI module page |
| Auth | Completed | `/auth/login`, in-memory bearer token map, role checks on reports/company profile | No persistent user store/logout/token expiry/refresh endpoints |

## Modules Not Implemented (Dedicated Module Scope)
The following enterprise modules are not implemented as dedicated modules in current source:
- User Management module (UI + CRUD + persistent users)
- Role/Permission administration module (beyond hardcoded roles)
- Workflow approval engine module
- Notification center module
- Multi-company module
- Multi-warehouse module
- Multi-currency module

## Backend Progress
- Strong transactional coverage in legacy `app/services.py` and v2 services.
- New module services implement thin-router + service-logic pattern.
- Remaining work is primarily integration TODOs and API unification.

## Frontend Progress
- All requested ERP pages exist as templates with module JS/CSS.
- Shared shell implemented with sidebar/topbar and reusable patterns.
- Several module drawers still contain explicit placeholder tabs (deliveries, ledger, quotations, sales orders, purchase returns, settings history).

## API Progress
- 83 documented paths in OpenAPI.
- Coverage is broad, but route naming/prefixing is mixed (`/api/...` and non-`/api` namespaces both active).
- Some modules expose both legacy and v2 endpoints simultaneously.

## Database Progress
- Rich transactional model with relationships across sales/purchase/inventory/payments/ledger.
- Audit-like metadata exists in many module-v2 records; not universally normalized.
- Soft delete pattern is not implemented as a global strategy.

## Status Checklists
### Completed Foundations
- [x] Multi-module backend routing
- [x] ORM data model for core ERP entities
- [x] Role-protected finance report endpoints
- [x] Frontend shell and module pages
- [x] Test suite for critical finance and return flows

### Remaining Priority TODO Themes
- [ ] Finish v2 conversion workflows (quotation->order, order->delivery/invoice)
- [ ] Finish delivery workflow transitions and invoice generation integration
- [ ] Finish purchase return v2 stock/credit/ledger action implementations
- [ ] Replace UI placeholder tabs with real data sections
- [ ] Consolidate duplicate legacy/v2 route surfaces
- [ ] Introduce persistent auth/session model
