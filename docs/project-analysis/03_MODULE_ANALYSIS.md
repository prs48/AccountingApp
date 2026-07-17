# 03 Module Analysis

This analysis is strictly based on current source files, router/service code, template assets, and TODO markers.

## Dashboard
### Purpose
Executive snapshot (KPIs, trends, notifications, quick actions) for daily operations.

### Backend Files
- `app/main.py` (`/dashboard`, `/dashboard/summary`)

### Frontend Files
- Template: `app/templates/dashboard.html`
- JS: `app/static/js/dashboard-shell.js`
- CSS: `app/static/css/dashboard.css`

### Data Layer
- Uses aggregated reads from `Invoice`, `PurchaseBill`, `Payment`, `Party`, `Item`.

### Implemented Features
- KPI cards and chart rendering.
- API-backed summary payload.
- Shell-level user info binding.

### Pending Features
- Personalized dashboard variants by role.
- Real notification feed integration.

### Missing APIs
- Dedicated `/api/dashboard/*` namespace (current summary endpoint is non-`/api`).

### Known Issues
- Some dashboard values are fallback/static when summary fails.

### Dependencies
- `Chart.js`, shared shell scripts, FastAPI route in `main.py`.

---

## Items
### Purpose
Item master management and stock movement visibility.

### Backend Files
- Routers: `app/routers/items.py`
- Services: `app/services/item_service.py`

### Frontend Files
- Template: `app/templates/items.html`
- JS: `app/static/js/items.js`
- CSS: `app/static/css/items.css`

### Database Models
- `Item`, `StockMovement`

### Schemas
- `ItemCreate`, `ItemUpdate`, `ItemRead`, `StockMovementRead`

### Implemented Features
- CRUD endpoints.
- Stock movement listing per item.
- CSV/import route present (`/api/items/import`).

### Pending Features
- Advanced media/image handling and validation hardening.
- Better pagination defaults and constraints for list route.

### Missing APIs
- Bulk update/delete endpoints.

### Known Issues
- Route file contains duplicated POST declaration comment history.

### Dependencies
- Item service, stock movement model, form-data parsing (`python-multipart`).

---

## Customers
### Purpose
Customer management UI built over shared parties backend.

### Backend Files
- Router: `app/routers/parties.py` (shared)
- Legacy business logic: `app/services.py`

### Frontend Files
- Template: `app/templates/customers.html`
- JS: `app/static/js/customers.js`
- CSS: `app/static/css/customers.css`

### Database Models
- `Party` (`party_type` = customer/both)

### Schemas
- `PartyCreate`, `PartyUpdate`, `PartyRead`, `PartyBalanceRead`

### Implemented Features
- Create/list/update/delete customers via party endpoints.
- Balance endpoint integration.

### Pending Features
- Dedicated customer-only API namespace.
- Customer-specific validation/business rules separated from suppliers.

### Missing APIs
- `/api/customers/*` namespace.

### Known Issues
- Customer and supplier concerns are coupled in one generic router/service.

### Dependencies
- Parties API + shared form/list rendering patterns.

---

## Suppliers
### Purpose
Supplier management UI built over shared parties backend.

### Backend Files
- Router: `app/routers/parties.py`
- Legacy business logic: `app/services.py`

### Frontend Files
- Template: `app/templates/suppliers.html`
- JS: `app/static/js/suppliers.js`
- CSS: `app/static/css/suppliers.css`

### Database Models
- `Party` (`party_type` = supplier/both)

### Schemas
- `PartyCreate`, `PartyUpdate`, `PartyRead`, `PartyPayableBalanceRead`

### Implemented Features
- Supplier CRUD through parties endpoints.
- Payable balance endpoint.

### Pending Features
- Supplier-specific API namespace and validation profile.

### Missing APIs
- `/api/suppliers/*` namespace.

### Known Issues
- Shared party model and UI controller increases branching complexity.

### Dependencies
- Parties API + supplier filter logic in frontend.

---

## Invoices
### Purpose
Sales billing with posting, update/cancel constraints, and order conversion support.

### Backend Files
- Router: `app/routers/invoices.py`
- Services: `app/services.py` (legacy core posting)

### Frontend Files
- Templates: `app/templates/invoices.html`, `app/templates/invoice-form.html`
- JS: `app/static/js/invoices.js`, `app/static/js/invoice-form.js`
- CSS: `app/static/css/invoices.css`, `app/static/css/invoice-form.css`, `app/static/css/invoice-bill-form.css`

### Database Models
- `Invoice`, `InvoiceLine`, `PaymentAllocation`, `StockMovement`, `JournalEntry`, `JournalLine`

### Schemas
- `InvoiceCreate`, `InvoiceUpdate`, `InvoiceRead`, `InvoiceFromSalesOrderCreate`

### Implemented Features
- Create/update/cancel invoice.
- Create invoice from sales order.
- Stock and journal posting.
- Guardrails for allocated/cancelled/returned cases.

### Pending Features
- Consolidated `/api/invoices` v2 namespace.
- Export/document lifecycle enhancements.

### Missing APIs
- `GET /invoices/{id}` (not explicitly exposed in legacy router).

### Known Issues
- Invoice logic remains in monolithic legacy service.

### Dependencies
- Financial periods, stock, ledger posting helpers, party/item masters.

---

## Purchase Bills
### Purpose
Supplier bill entry and tracking with item lines.

### Backend Files
- Router: `app/routers/purchase_bills.py`
- Service logic in router + legacy service operations

### Frontend Files
- Templates: `app/templates/purchase-bills.html`, `app/templates/purchase-bill-form.html`
- JS: `app/static/js/purchase-bills.js`, `app/static/js/purchase-bill-form.js`
- CSS: `app/static/css/purchase-bills.css`, `app/static/css/purchase-bill-form.css`

### Database Models
- `PurchaseBill`, `PurchaseBillLine`

### Schemas
- `PurchaseBillCreate`, `PurchaseBillRead`, line schemas

### Implemented Features
- Create/list/get/update purchase bills.
- Frontend list and form workflows.

### Pending Features
- Approval/status lifecycle and richer validation rules.

### Missing APIs
- Delete/cancel endpoint for purchase bills.

### Known Issues
- Business logic partially embedded in router.

### Dependencies
- Items, suppliers, payment allocation flow.

---

## Stock
### Purpose
Inventory snapshot, movement history, and adjustments.

### Backend Files
- Router: `app/routers/stock.py`

### Frontend Files
- Template: `app/templates/stock.html`
- JS: `app/static/js/stock.js`
- CSS: `app/static/css/stock.css`

### Database Models
- `Item`, `StockMovement`, linked purchase/sales lines

### Schemas
- `StockMovementCreate`, `StockMovementRead`

### Implemented Features
- Summary, item-level stock and histories.
- Movement and adjustment creation endpoints.

### Pending Features
- Multi-warehouse and transfer workflows.

### Missing APIs
- Warehouse scoped stock APIs.

### Known Issues
- No warehouse/entity dimension in model.

### Dependencies
- Item master, purchase bills, invoices, returns.

---

## Payments
### Purpose
Receipts/payments tracking and (partial) settlement workflow.

### Backend Files
- Legacy router: `app/routers/payments.py`
- V2 router: `app/routers/payment.py`
- Services: `app/services.py` + `app/services/payment_service.py`

### Frontend Files
- Templates: `app/templates/payments.html`, `app/templates/payment-form.html`
- JS: `app/static/js/payments.js`, `app/static/js/payment-form.js`
- CSS: `app/static/css/payments.css`, `app/static/css/payment-form.css`

### Database Models
- `Payment`, `PaymentAllocation`, `PaymentBillAllocation`

### Schemas
- `PaymentCreate`, `PaymentRead`, `PaymentModuleCreate`, `PaymentModuleRead`, summary/list schemas

### Implemented Features
- Create/list in legacy flow.
- Summary/list/detail/update/delete in v2 flow.

### Pending Features
- Allocation orchestration against invoices/bills in v2.
- Ledger posting integration in v2.

### Missing APIs
- Dedicated allocation management endpoints in v2 (`/api/payments/{id}/allocations`).

### Known Issues
- TODO placeholders in `payment_service.py` for allocation and ledger integration.

### Dependencies
- Parties, invoices, purchase bills, ledger.

---

## Ledger
### Purpose
General ledger entries, summaries, account-level and journal-level reporting.

### Backend Files
- Router: `app/routers/ledger.py`
- Service: `app/services/ledger_service.py`
- Legacy posting logic: `app/services.py`

### Frontend Files
- Templates: `app/templates/ledger.html`, `app/templates/ledger-detail.html`
- JS: `app/static/js/ledger.js`
- CSS: `app/static/css/ledger.css`

### Database Models
- `LedgerEntry`, `Account`, `JournalEntry`, `JournalLine`

### Schemas
- `LedgerEntryCreate`, `LedgerEntryUpdate`, `LedgerEntryRead`, summary/list schemas

### Implemented Features
- Ledger entry CRUD and summary.
- Accounts/journal read endpoints.

### Pending Features
- Auto-post integration completion in modular service.
- Full journal/transaction linking in drawer tabs.

### Missing APIs
- Explicit endpoint to trigger autopost from document IDs.

### Known Issues
- Placeholder TODOs in `ledger_service.py` and UI tab placeholders in `ledger.js`.

### Dependencies
- Invoice/payment/return events, account model.

---

## Quotations
### Purpose
Quotation creation and lifecycle before order conversion.

### Backend Files
- Legacy router: `app/routers/quotations.py`
- V2 router: `app/routers/quotation.py`
- Service: `app/services/quotation_service.py`

### Frontend Files
- Templates: `app/templates/quotations.html`, `app/templates/quotation-form.html`
- JS: `app/static/js/quotations.js`, `app/static/js/quotation-form.js`
- CSS: `app/static/css/quotations.css`, `app/static/css/quotation-form.css`

### Database Models
- `Quotation`, `QuotationLine`

### Schemas
- Legacy and module schemas for quotation create/read/list/summary

### Implemented Features
- CRUD and summary endpoints.
- Legacy convert endpoint exists (`/quotations/{id}/convert`).

### Pending Features
- V2 conversion implementation to sales order.

### Missing APIs
- `/api/quotations/{id}/convert` endpoint.

### Known Issues
- `quotation_service.py` conversion TODO; non-overview drawer tabs placeholder in `quotations.js`.

### Dependencies
- Party, item, sales order domain.

---

## Sales Orders
### Purpose
Order capture and lifecycle before delivery/invoicing.

### Backend Files
- Legacy router: `app/routers/sales_orders.py`
- V2 router: `app/routers/sales_order.py`
- Service: `app/services/sales_order_service.py`

### Frontend Files
- Templates: `app/templates/sales-orders.html`, `app/templates/sales-order-form.html`
- JS: `app/static/js/sales-orders.js`, `app/static/js/sales-order-form.js`
- CSS: `app/static/css/sales-orders.css`, `app/static/css/sales-order-form.css`

### Database Models
- `SalesOrder`, `SalesOrderLine`

### Schemas
- `SalesOrderCreate/Update/Read` + module summary/list schemas

### Implemented Features
- Legacy create/list/update/cancel.
- V2 CRUD/summary/list/detail.

### Pending Features
- Conversion pipelines (from quotation, to delivery, to invoice) in v2.

### Missing APIs
- Dedicated conversion action endpoints in `/api/sales-orders/*`.

### Known Issues
- Service TODOs for conversion hooks; drawer placeholder tabs in `sales-orders.js`.

### Dependencies
- Parties, items, deliveries, invoices.

---

## Deliveries
### Purpose
Delivery notes and fulfillment tracking.

### Backend Files
- Legacy router: `app/routers/deliveries.py`
- V2 router: `app/routers/delivery.py`
- Service: `app/services/delivery_service.py`

### Frontend Files
- Templates: `app/templates/deliveries.html`, `app/templates/delivery-form.html`
- JS: `app/static/js/deliveries.js`, `app/static/js/delivery-form.js`
- CSS: `app/static/css/deliveries.css`, `app/static/css/delivery-form.css`

### Database Models
- `DeliveryNote`, `DeliveryNoteLine`

### Schemas
- Legacy and module delivery schemas, summary/list schemas

### Implemented Features
- Legacy create from sales order, list, cancel.
- V2 summary/list/detail/create/update/delete.

### Pending Features
- Conversion from sales order in v2 service.
- Dispatch/delivered state transitions.
- Delivery->invoice generation workflow.

### Missing APIs
- `/api/deliveries/{id}/dispatch`, `/api/deliveries/{id}/deliver`, `/api/deliveries/{id}/generate-invoice`.

### Known Issues
- Explicit TODOs in `delivery_service.py`; placeholder tabs in `deliveries.js`.

### Dependencies
- Sales orders, stock movements, invoice domain.

---

## Sales Returns
### Purpose
Customer return processing with stock reversal/refund/ledger integration.

### Backend Files
- Legacy router: `app/routers/sales_returns.py`
- V2 router: `app/routers/sales_return.py`
- Service: `app/services/sales_return_service.py`

### Frontend Files
- Templates: `app/templates/sales-returns.html`, `app/templates/sales-return-form.html`
- JS: `app/static/js/sales-returns.js`, `app/static/js/sales-return-form.js`
- CSS: `app/static/css/sales-returns.css`, `app/static/css/sales-return-form.css`

### Database Models
- `SalesReturn`, `SalesReturnLine`

### Schemas
- Legacy and module return schemas, summary/workflow schemas

### Implemented Features
- Legacy create/list/cancel.
- V2 summary/list/detail/create/update/delete.
- V2 workflow actions: reverse stock, process refund, post ledger.
- Test coverage for posted stock/journal and over-return constraints.

### Pending Features
- Additional workflow UX and audit-depth enhancements.

### Missing APIs
- None critical for current designed flow.

### Known Issues
- Coexistence of legacy and v2 surfaces increases maintenance burden.

### Dependencies
- Invoices, stock, payments, ledger.

---

## Purchase Returns
### Purpose
Supplier return processing and financial adjustments.

### Backend Files
- Legacy router: `app/routers/purchase_returns.py`
- V2 router: `app/routers/purchase_return.py`
- Service: `app/services/purchase_return_service.py`

### Frontend Files
- Templates: `app/templates/purchase-returns.html`, `app/templates/purchase-return-form.html`
- JS: `app/static/js/purchase-returns.js`, `app/static/js/purchase-return-form.js`
- CSS: `app/static/css/purchase-returns.css`, `app/static/css/purchase-return-form.css`

### Database Models
- `PurchaseReturn`, `PurchaseReturnLine`

### Schemas
- Legacy and module return schemas, summary/workflow schemas

### Implemented Features
- Legacy create/list/cancel.
- V2 summary/list/detail/create/update/delete.
- Test verifies posted stock/journal and over-return constraints in flow.

### Pending Features
- V2 reverse stock, supplier credit, ledger posting actions.

### Missing APIs
- `/api/purchase-returns/{id}/reverse-stock`
- `/api/purchase-returns/{id}/supplier-credit`
- `/api/purchase-returns/{id}/post-ledger`

### Known Issues
- Service TODO markers for key workflow actions; placeholder tabs in `purchase-returns.js`.

### Dependencies
- Purchase bills, stock, accounts payable, ledger.

---

## Settings
### Purpose
Enterprise configuration management for company/general/tax/payment/security and related controls.

### Backend Files
- Router: `app/routers/settings.py`
- Service: `app/services/settings_service.py`
- Startup hook: `settings_service.ensure_settings_tables` in `app/main.py`

### Frontend Files
- Template: `app/templates/settings.html`
- JS: `app/static/js/settings.js`
- CSS: `app/static/css/settings.css`

### Database Models
- `EnterpriseSettings`, `SettingsAuditLog`

### Schemas
- Section read schemas + `EnterpriseSettingsRead`, `EnterpriseSettingsUpdate`, backup/restore request schemas

### Implemented Features
- Full settings fetch/update.
- Section-level GET/PUT for company/general/tax/payment/security.
- Backup + restore request endpoints.
- Audit event recording.

### Pending Features
- Actual external integrations for email/SMS/2FA/backup/restore.
- Rich history tab rendering in frontend.

### Missing APIs
- Dedicated endpoints for email/sms/2fa test/verify operations.

### Known Issues
- Placeholder integration functions explicitly marked TODO in `settings_service.py`.
- Frontend history tab has TODO placeholder message.

### Dependencies
- Settings tables, JSON payload persistence, shell UI patterns.

---

## Cross-Module Known Issues
- Dual API surfaces (legacy + v2) across multiple modules.
- Large monolithic files (`services.py`, `models.py`, `schemas.py`, `masters.js`, `masters.html`).
- Partial auth enforcement (mostly reports and company profile only).
- Placeholder drawer tabs in several module UIs.
