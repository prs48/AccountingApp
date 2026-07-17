# 07 Technical Debt

## Executive View
The codebase is functional and feature-rich for MVP+, but carries transitional debt from parallel legacy/v2 implementations, monolithic files, selective auth enforcement, and explicit placeholder workflows.

## 1) Duplicate Code and Parallel Surfaces

### A. Duplicate API namespaces
- Legacy and v2 routers coexist for same domains:
  - sales orders: `/sales-orders` and `/api/sales-orders`
  - deliveries: `/deliveries` and `/api/deliveries`
  - payments: `/payments` and `/api/payments`
  - quotations: `/quotations` and `/api/quotations`
  - sales returns: `/sales-returns` and `/api/sales-returns`
  - purchase returns: `/purchase-returns` and `/api/purchase-returns`

Impact:
- Double maintenance
- Inconsistent behavior risk
- Higher onboarding complexity

### B. Business logic split and overlap
- `app/services.py` contains legacy monolithic logic.
- `app/services/*.py` introduces modular services for v2 flows.

Impact:
- Logic drift risk between legacy and v2 paths.

### C. Frontend behavior duplication
- Similar list/filter/drawer controllers repeated across module JS files.
- Repeated placeholder-tab implementation in multiple modules (`deliveries.js`, `ledger.js`, `purchase-returns.js`, `quotations.js`, `sales-orders.js`).

Impact:
- Harder bug fixes and consistency management.

## 2) Potentially Unused or Transitional Files

| File | Observation | Debt Type |
|---|---|---|
| `app/routers/frontend.py` | Router exists but no routes implemented | Dead/transitional code |
| `app/static/masters.html` | Large legacy all-in-one page alongside modular templates | Legacy overlap |
| `app/static/masters.js` | Very large legacy controller (111 KB) coexisting with module JS | Legacy overlap |
| `update_db.py` | One-off manual migration script | Operational drift risk |
| Root `dashboard.html`, `sidebar.html`, `topbar.html` | Duplicate standalone fragments vs template partial system | Duplication |

## 3) Large Files (Refactor Candidates)

| File | Size | Concern |
|---|---:|---|
| `app/static/masters.js` | 111,402 bytes | Very high complexity legacy frontend |
| `app/services.py` | 59,657 bytes | Monolithic business logic |
| `app/schemas.py` | 38,261 bytes | Monolithic schema contract file |
| `app/static/masters.html` | 33,661 bytes | Legacy page complexity |
| `app/models.py` | 33,177 bytes | Monolithic model definitions |
| `app/services/sales_return_service.py` | 28,661 bytes | Large module service complexity |
| `app/routers/reports.py` | 17,257 bytes | Heavy route+query/report logic |

## 4) Missing or Weak Validations
- Auth validation is not consistently enforced on transactional APIs (most are unauthenticated).
- Mixed validation style: some routers strongly typed; others accept generic `dict[str, Any]` payloads (example: purchase bills router).
- JSON-as-text settings sections rely on service-level checks, not DB constraints.
- No centralized request/response envelope despite documented guideline.

## 5) Security Concerns
- In-memory token store in `app/auth.py`:
  - no persistence
  - no expiry/rotation
  - no logout endpoint
- Many business-critical endpoints are public by default.
- No API rate limiting layer observed.
- Actor fields (`created_by`, `updated_by`) are often free-text and can be spoofed by callers.

## 6) Performance Improvement Opportunities
- Add targeted DB indexes for common filters (date, status, party_id where heavy read).
- Move expensive report calculations toward optimized query patterns/caching.
- Reduce repeated frontend code by shared list/drawer abstractions.
- Limit oversized default page sizes (`/api/items` currently allows large page_size values).

## 7) Database Improvement Opportunities
- Introduce Alembic migration management.
- Normalize soft delete strategy across all entities.
- Normalize actor fields with user FK once user table exists.
- Add warehouse/location tables and FKs for stock scalability.
- Improve referential design for polymorphic journal source linking.

## 8) UI/UX Consistency Gaps
- Placeholder tabs still visible in multiple modules.
- Legacy `masters` UX and modern module UX both exist, increasing inconsistency.
- Global component reuse exists but is not fully enforced across all pages/scripts.

## 9) TODO and Placeholder Hotspots
High-impact TODOs identified in services:
- `delivery_service.py`: conversion/dispatch/delivered/generate-invoice TODOs
- `sales_order_service.py`: conversion TODOs
- `quotation_service.py`: conversion TODO
- `purchase_return_service.py`: reverse stock/supplier credit/post-ledger TODOs
- `payment_service.py`: allocation + ledger integration placeholders
- `ledger_service.py`: autopost integration placeholders
- `settings_service.py`: email/backup/restore/sms/2fa placeholders

Frontend placeholders:
- `deliveries.js`, `ledger.js`, `purchase-returns.js`, `quotations.js`, `sales-orders.js`, `settings.js` history tab

## 10) Improvement Suggestions (Actionable)
### Immediate (1-2 sprints)
- Finish service-layer TODO workflows for delivery/order/quotation/purchase return/payment/ledger/settings integrations.
- Enforce auth dependencies on transactional routers.
- Decommission one duplicate API surface per module (legacy or v2, phased).

### Mid-term (3-5 sprints)
- Split monolithic `models.py`, `schemas.py`, `services.py` by domain.
- Replace placeholder drawer tabs with real module subviews.
- Standardize API response envelope and error schema.

### Long-term
- Add migration/versioning framework and release discipline.
- Introduce persistent user/permission model and audit FK relationships.
- Add observability/metrics and performance profiling for reports.
