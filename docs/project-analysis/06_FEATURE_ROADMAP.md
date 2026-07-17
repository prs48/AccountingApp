# 06 Feature Roadmap

## Delivery Bands

### Completed Features
- Authentication login endpoint and bearer token checks (in-memory user store)
- Financial periods create/list/close/reopen and posting lock behavior
- Parties (customer/supplier) CRUD + balance endpoints
- Items CRUD + item stock movement tracking + import endpoint
- Invoices create/update/cancel + create-from-sales-order flow
- Purchase bills create/list/get/update
- Stock summary, movement history, adjustments, purchase/sales history
- Reports: AR/AP aging, trial balance, P&L, general ledger, party statement, unapplied advances
- Sales returns workflow with stock/refund/ledger actions (v2) and tests
- Settings module APIs and UI (with placeholders for external integrations)

### In Progress
- Legacy route to v2 route consolidation across sales/purchase/payment modules
- Conversion workflow completion in v2 services (quotation/order/delivery/invoice)
- Placeholder drawer tabs replacement in multiple module UIs
- Payment allocation and ledger integration completion in modular payment service
- Purchase return v2 action completion (reverse stock, supplier credit, post-ledger)

### Pending
- Unified auth enforcement over transactional APIs
- Persistent users, logout, token expiry/refresh
- API versioning and response format normalization
- DB migration framework (Alembic) and schema evolution discipline
- Multi-warehouse inventory modeling

### Future Enterprise Features
- User and role management module with UI and DB-backed permissions
- Multi-company and multi-currency support
- Approval workflows and activity timeline engine
- Notification center and communication integrations
- Document attachments and workflow automation hooks

## Priority Plan

### High Priority
- Complete v2 conversion and workflow TODOs in delivery/sales order/quotation/purchase return/payment services
- Standardize API namespace and deprecate duplicated legacy routes safely
- Enforce auth/authorization for sensitive transactional APIs
- Introduce migration/versioned schema change process

### Medium Priority
- Replace all module placeholder tabs with production sections
- Normalize audit/soft-delete model fields across entities
- Split monolithic `models.py`, `schemas.py`, `services.py` into domain modules
- Add missing action APIs for purchase return and delivery workflow transitions

### Low Priority
- Advanced UX enhancements and dashboard personalization
- Additional exports and reporting UX improvements
- Mobile/offline quality improvements for Capacitor shell

## Module Completion Estimates
| Module | Estimated Completion | Notes |
|---|---:|---|
| Dashboard | 80% | Operational with summary API; limited role personalization |
| Items | 85% | CRUD and stock movement complete; bulk/advanced APIs pending |
| Customers | 82% | Functional via parties module; no dedicated customer namespace |
| Suppliers | 82% | Functional via parties module; no dedicated supplier namespace |
| Invoices | 90% | Strong posting/cancel/update flow and tests |
| Purchase Bills | 84% | Core flow present; lifecycle/approval depth pending |
| Stock | 86% | Good movement and history support; no warehouse layer |
| Payments | 74% | Core CRUD complete; allocation/ledger placeholders in v2 |
| Ledger | 76% | CRUD + reporting endpoints complete; integration TODOs remain |
| Quotations | 72% | CRUD complete; v2 conversion TODO |
| Sales Orders | 73% | CRUD complete; conversion TODOs |
| Deliveries | 68% | CRUD and summary complete; dispatch/delivered/invoice TODOs |
| Sales Returns | 90% | Strong legacy + v2 + workflow actions + tests |
| Purchase Returns | 78% | Core flow present; v2 action TODOs |
| Settings | 70% | Section APIs/UI complete; integration placeholders remain |
| Reports | 88% | Strong coverage and role-protected endpoints |
| Financial Periods | 85% | Complete API and lock enforcement |
| Auth | 65% | Login + bearer checks only, no persistent auth lifecycle |

## Quarter-Oriented Suggested Roadmap
### Q1 (Stabilize)
- Finish all service TODO workflows
- Harden auth for transactional endpoints
- Add missing module action APIs

### Q2 (Consolidate)
- Deprecate duplicated legacy endpoints
- Move to domain-split models/schemas/services
- Add migration framework and release schema versioning

### Q3 (Enterprise Readiness)
- User/role management
- Multi-company + warehouse foundations
- Integration endpoints (email/sms/backup restore)

### Q4 (Scale and UX)
- Reporting/export enhancements
- Performance and indexing pass
- Mobile quality hardening and operational observability
