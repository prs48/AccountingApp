# 08 Refactoring Plan

## Objective
Reduce duplication, stabilize architecture, and improve maintainability while preserving current business behavior.

## Guiding Constraints
- No big-bang rewrite.
- Keep APIs backward compatible during transition.
- Refactor module-by-module with tests and parity checks.

## Refactoring Streams

### Stream A: API Surface Consolidation
#### Goal
Retire duplicate legacy/v2 endpoints gradually.

#### Plan
1. Define target namespace standard (`/api/...`) per module.
2. For each module, map legacy routes to v2 equivalents.
3. Add compatibility wrappers if needed.
4. Deprecate legacy routes once UI and tests are aligned.

#### Modules to prioritize
- Payments
- Sales Orders
- Deliveries
- Quotations
- Purchase Returns

---

### Stream B: Service Layer Unification
#### Goal
Eliminate business-logic duplication between `app/services.py` and modular services.

#### Plan
1. Extract domain service adapters from `app/services.py`:
  - invoice_service
  - party_service
   - purchase_bill_service
2. Move domain logic into `app/services/<domain>_service.py`.
3. Keep `app/services.py` as temporary compatibility façade only.
4. Remove re-export complexity in `app/services/__init__.py` after migration.

---

### Stream C: Data Contract and Model Modularization
#### Goal
Split monolithic `models.py` and `schemas.py` into domain modules.

#### Target Structure
```text
app/
  models/
    parties.py
    items.py
    sales.py
    purchase.py
    stock.py
    payments.py
    ledger.py
    settings.py
  schemas/
    parties.py
    items.py
    sales.py
    purchase.py
    stock.py
    payments.py
    ledger.py
    settings.py
```

#### Benefits
- Smaller files
- Better ownership
- Lower merge conflict frequency

---

### Stream D: Frontend Controller Refactor
#### Goal
Reduce repetitive module JS for list/filter/pagination/drawer patterns.

#### Reusable Components to Extract
- List state manager (search/filter/sort/page)
- Drawer tab manager
- Status badge renderer
- Common table action handlers
- Date and currency format utilities
- API error handler wrapper

#### Suggested Shared JS Additions
- `app/static/js/modules/list-controller.js`
- `app/static/js/modules/drawer-controller.js`
- `app/static/js/modules/form-controller.js`
- `app/static/js/modules/workflow-actions.js`

#### Files with highest payoff
- `customers.js`, `suppliers.js`, `items.js`, `payments.js`, `sales-orders.js`, `quotations.js`, `deliveries.js`, `purchase-returns.js`, `sales-returns.js`

---

### Stream E: HTML/CSS Duplication Reduction
#### Goal
Normalize module page shells and component usage.

#### Reusable Template Partial Candidates
- KPI card grid
- Standard toolbar (search + filters + actions)
- Standard table shell (header/body/pager/empty/loading states)
- Standard right drawer shell with tabs

#### CSS Consolidation Targets
- Move repeated table/list/drawer/button chips to shared files:
  - `components.css`
  - `tables.css`
  - `forms.css`
- Keep module CSS only for module-specific visual rules.

---

### Stream F: Auth and Security Refactor
#### Goal
Apply consistent security policy across APIs.

#### Plan
1. Introduce central dependency matrix by module.
2. Add auth to transactional routes in phases.
3. Add logout and token expiry.
4. Replace in-memory token store with persistent/session-backed strategy.

---

## Suggested File Merge/Move Actions

### Merge or Replace
- Merge/replace `app/routers/sales_orders.py` into `app/routers/sales_order.py` target API.
- Merge/replace `app/routers/deliveries.py` into `app/routers/delivery.py` target API.
- Merge/replace `app/routers/payments.py` into `app/routers/payment.py` target API.
- Merge/replace `app/routers/quotations.py` into `app/routers/quotation.py` target API.
- Merge/replace `app/routers/purchase_returns.py` into `app/routers/purchase_return.py` target API.
- Decompose `app/services.py` into domain services and retain shim temporarily.

### Legacy Frontend Decomposition
- Break `app/static/masters.js` into module-specific controllers (or retire once module pages are fully adopted).
- Retire `app/static/masters.html` after parity checklist is complete.

## Refactoring Milestones

### Milestone 1 (Stabilization)
- Complete all existing service TODOs.
- Add/expand integration tests for v2 module routes.
- Freeze new legacy endpoint additions.

### Milestone 2 (Consolidation)
- Migrate one module at a time to single v2 route + single service.
- Remove duplicate routers after test parity.

### Milestone 3 (Modularization)
- Split models/schemas by domain.
- Introduce shared frontend module framework.

### Milestone 4 (Hardening)
- Security standardization and auth coverage.
- DB migrations and schema governance.
- Performance tuning for reports and heavy lists.

## Risk Management
- Use feature flags or compatibility adapters for route transitions.
- Keep regression suite green before removing legacy paths.
- Add module parity checklists (API + UI + tests) before cutover.

## Success Metrics
- Reduction in duplicate endpoint surfaces.
- Reduction in average module JS file size.
- Reduction in TODO placeholders in production modules.
- Increase in authenticated endpoint percentage.
- Increase in test coverage for v2 workflows.
