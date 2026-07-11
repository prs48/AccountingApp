# Accounting Operations ERP (AO ERP)

## Architecture Document

**Version:** 2.0.0
**Status:** Active
**Last Updated:** July 2026

---

# 1. Vision

Accounting Operations ERP is a modern web-based Enterprise Resource Planning (ERP) system focused on accounting, inventory, sales, purchasing, payments, reporting, and business operations.

The primary goals are:

* Clean architecture
* Professional UI/UX
* Modular design
* Reusable components
* High maintainability
* Easy onboarding for new developers
* Production-ready codebase

This project prioritizes maintainability and consistency over rapid feature development.

---

# 2. Architecture Principles

The project follows these principles:

1. Separation of Concerns
2. Single Responsibility Principle
3. Reusability
4. Consistent Design System
5. API-first Architecture
6. Modular Development
7. Backward Compatibility
8. Incremental Refactoring

---

# 3. High-Level Architecture

```
Browser
    │
    ▼
Frontend (HTML + CSS + JavaScript)
    │
    ▼
Shared JavaScript Layer
(api.js, auth.js, utils.js)
    │
    ▼
FastAPI Routers
    │
    ▼
Service Layer
    │
    ▼
Database Layer
    │
    ▼
SQLite / PostgreSQL
```

Business logic must never exist inside HTML or router files.

---

# 4. Backend Architecture

The backend follows a layered architecture.

```
Router
    │
    ▼
Service
    │
    ▼
Database
```

Responsibilities:

### Routers

Responsible only for:

* URL routing
* Request validation
* Calling services
* Returning responses

Routers must not contain business logic.

---

### Services

Responsible for:

* Business rules
* Calculations
* Validation
* Transactions
* Database operations

---

### Models

Responsible for:

* Database structure
* Relationships
* Constraints

---

### Schemas

Responsible for:

* Request validation
* Response serialization
* API contracts

---

# 5. Frontend Architecture

```
HTML
    │
    ▼
JavaScript
    │
    ▼
api.js
    │
    ▼
FastAPI
```

Responsibilities:

HTML

* Structure only

CSS

* Presentation only

JavaScript

* Behaviour only

No inline CSS.

No inline JavaScript.

---

# 6. Shared Design System

Shared resources belong to dedicated files.

theme.css

* Colors
* Typography
* Shadows
* Border radius
* Spacing tokens
* Animation tokens

layout.css

* Sidebar
* Topbar
* Footer
* Application shell
* Responsive layout

components.css

* Buttons
* Cards
* Badges
* Alerts
* Progress bars
* KPI cards

forms.css

* Inputs
* Labels
* Validation
* Form layouts

tables.css

* ERP tables
* Pagination
* Sorting
* Sticky headers

utilities.css

* Helper classes
* Flex helpers
* Spacing helpers
* Visibility helpers

---

# 7. Shared JavaScript

Shared functionality belongs in reusable modules.

api.js

* HTTP requests
* Authentication headers
* Error handling

auth.js

* Authentication helpers
* Current user
* Logout

toast.js

* Notifications

modal.js

* Modal management

drawer.js

* Drawer management

utils.js

* Generic helper functions

---

# 8. Routing Strategy

Frontend routes

Responsible only for rendering pages.

Examples:

* /dashboard
* /customers
* /items
* /invoice-list
* /invoice-create

API routes

Responsible only for JSON APIs.

Examples:

* /api/customers
* /api/items
* /api/invoices

Business logic must never exist in frontend routes.

---

# 9. Module Structure

Every business module should follow the same structure.

* List View
* Create
* Edit
* View
* Print (where applicable)

This provides a consistent user experience across the ERP.

---

# 10. Error Handling

Every API should return a consistent response structure.

Example:

```
{
    "success": true,
    "message": "Invoice created successfully.",
    "data": { }
}
```

Errors should be descriptive and suitable for displaying to users.

---

# 11. Future Architecture

The following improvements are planned:

* Repository Pattern
* Permission System
* Audit Trail
* Activity Timeline
* Plugin Architecture
* Theme Engine
* Multi-company Support
* Multi-currency Support
* Background Jobs
* WebSocket Notifications

These enhancements should not require major restructuring because the current architecture is designed to support incremental growth.

---

# 12. Development Philosophy

Every new feature must satisfy the following:

* Modular
* Reusable
* Tested
* Documented
* Consistent with the design system

Code should always be written for long-term maintainability rather than short-term speed.

---

# 13. Versioning

Version 1.x

Basic Accounting Application

Version 2.x

Professional ERP Platform

Version 3.x

Enterprise ERP Platform

---

# 14. Guiding Principle

> Build software that is easy to understand, easy to extend, and enjoyable to maintain.
