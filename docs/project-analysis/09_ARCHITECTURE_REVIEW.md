# 09 Architecture Review

## Overall Verdict
The architecture is workable and already supports many ERP workflows, but it is in a **transitional hybrid state**. Core strength is the service-oriented direction; main weakness is duplicated route/service surfaces and uneven standard adoption.

## 1) Folder Structure Review
### Current State
- Good top-level separation: `app`, `docs`, `tests`, `android`.
- Within `app`, concerns are mostly separated (`routers`, `services`, `templates`, `static`).
- Models/schemas remain monolithic (`models.py`, `schemas.py`) despite docs targeting domain folders.

### Assessment
- Score: **7/10**
- Strength: understandable structure for small-mid team.
- Gap: domain modularity not fully realized.

### Recommendation
- Move to domain-based model/schema modules gradually.

## 2) Naming Review
### Current State
- Naming is generally clear and domain-oriented.
- Inconsistency exists between legacy and v2 module names:
  - plural legacy files (`sales_orders.py`, `purchase_returns.py`)
  - singular v2 files (`sales_order.py`, `purchase_return.py`)

### Assessment
- Score: **6.5/10**

### Recommendation
- Standardize naming convention across routers/services.

## 3) Service Layer Review
### Current State
- Good trend toward dedicated service modules (`app/services/*_service.py`).
- Legacy monolithic `app/services.py` still contains critical business logic.
- `app/services/__init__.py` uses dynamic re-export to bridge both worlds.

### Assessment
- Score: **7/10**
- Strength: business logic mostly in services, not routers.
- Risk: dual-service architecture can diverge.

### Recommendation
- Converge to one service strategy and demote monolith to compatibility wrapper only.

## 4) Router Layer Review
### Current State
- Routers are generally thin and dependency-driven.
- Duplicate router surfaces for multiple modules (legacy + v2).
- Auth dependencies are applied selectively (mainly reports and company profile).

### Assessment
- Score: **6.5/10**

### Recommendation
- Consolidate into one API namespace and apply module-level auth policies.

## 5) Schema Layer Review
### Current State
- Extensive Pydantic schema coverage with module-specific contracts.
- All schemas are in one large file.
- Contract consistency (response envelope style) differs from documented API guideline.

### Assessment
- Score: **7/10**

### Recommendation
- Split schemas by domain and standardize response patterns.

## 6) Database Layer Review
### Current State
- Rich relational model for ERP core entities and flows.
- Good FK coverage for transactional relationships.
- Runtime schema adjustments are implemented via service startup `ALTER TABLE` helpers.
- No formal migration framework.

### Assessment
- Score: **7.5/10**

### Recommendation
- Introduce migrations (Alembic), normalize soft delete/audit fields, add user FK references.

## 7) Frontend Architecture Review
### Current State
- Strong modular page mapping (template + module JS + module CSS).
- Shared shell/partials and utility scripts are present.
- Legacy `masters.html`/`masters.js` still coexist.
- Several module drawers have placeholder tabs.

### Assessment
- Score: **7/10**

### Recommendation
- Continue component extraction and remove legacy all-in-one UI once parity is reached.

## 8) Component Reuse Review
### Current State
- Base shell and top-level shared CSS/JS are implemented.
- Reuse exists, but list/filter/drawer logic is duplicated in module scripts.

### Assessment
- Score: **6.5/10**

### Recommendation
- Build shared frontend controllers for repeated table/drawer workflows.

## 9) Scalability Review
### Current State
- Architecture can scale functionally for near-term growth.
- Main scaling blockers:
  - dual route/service surfaces
  - monolithic model/schema files
  - weak auth standardization
  - missing migration discipline

### Assessment
- Score: **6.5/10**

### Recommendation
- Prioritize consolidation and governance before adding major new modules.

## 10) Maintainability Review
### Current State
- Readable module structure and good test presence for critical business flows.
- Large files and duplicated patterns increase change-risk.

### Assessment
- Score: **7/10**

### Recommendation
- Use phased refactor plan with module-by-module cutover and parity testing.

## Architecture Health Matrix
| Dimension | Score (10) | Status |
|---|---:|---|
| Folder Structure | 7.0 | Good, not fully modularized |
| Naming Consistency | 6.5 | Mixed legacy/v2 patterns |
| Service Layer | 7.0 | Strong direction, hybrid implementation |
| Router Layer | 6.5 | Thin but duplicated and unevenly secured |
| Schema Layer | 7.0 | Comprehensive but monolithic |
| Database Layer | 7.5 | Good relational core, migration gap |
| Frontend Architecture | 7.0 | Modular pages + legacy overlap |
| Component Reuse | 6.5 | Partial reuse, repeated module logic |
| Scalability | 6.5 | Limited by transition debt |
| Maintainability | 7.0 | Manageable with planned consolidation |

## Key Recommendations (Ordered)
1. Consolidate duplicate legacy/v2 APIs per module.
2. Complete all service TODO placeholders in workflow-critical modules.
3. Standardize auth across transactional APIs.
4. Introduce migration framework and schema governance.
5. Split monolithic models/schemas/services by domain.
6. Extract reusable frontend list/drawer modules and retire legacy masters page.
