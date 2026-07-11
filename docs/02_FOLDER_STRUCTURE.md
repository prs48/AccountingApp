# Accounting Operations ERP (AO ERP)

# 02_FOLDER_STRUCTURE.md

**Version:** 2.0.0
**Status:** Active

---

# Purpose

This document defines the official folder structure of the project.

Every new file must follow this structure.

If a file does not clearly belong to a folder, the architecture should be reviewed before adding it.

---

# Root Structure

```text
AccountingOperationsERP/

├── app/
├── docs/
├── tests/
├── android/
├── refPics/
├── README.md
├── requirements.txt
├── package.json
└── capacitor.config.json
```

---

# Application Structure

```text
app/

├── main.py
├── db.py

├── routers/
├── services/
├── repositories/          (Future)

├── models/
├── schemas/

├── static/
├── templates/             (Future)

├── middleware/            (Future)

├── core/                  (Future)

└── utils/                 (Future)
```

---

# Routers

Location

```text
app/routers/
```

Purpose

Responsible only for routing.

Each business module owns its own router.

Example

```text
routers/

auth.py

frontend.py

dashboard.py

customers.py

items.py

invoices.py

payments.py

reports.py

sales_orders.py

purchase_bills.py
```

Rules

* No SQL
* No business logic
* No calculations
* Call services only

---

# Services

Location

```text
app/services/
```

Purpose

Business logic.

Example

```text
dashboard_service.py

customer_service.py

invoice_service.py

item_service.py

payment_service.py
```

Rules

* Business rules
* Calculations
* Transactions
* Database access

---

# Models

Location

```text
app/models/
```

Purpose

SQLAlchemy database models.

Future structure

```text
models/

customer.py

invoice.py

item.py

payment.py

report.py
```

Rules

One business entity per file.

---

# Schemas

Location

```text
app/schemas/
```

Purpose

Pydantic models.

Future

```text
schemas/

customer.py

invoice.py

item.py

payment.py
```

---

# Static

```text
static/

css/

js/

pages/

assets/
```

---

# CSS

```text
css/

theme.css

layout.css

components.css

forms.css

tables.css

utilities.css

dashboard.css

customers.css

items.css

invoices.css
```

Rules

Shared CSS first.

Module CSS second.

Never duplicate styles.

---

# JavaScript

```text
js/

api.js

auth.js

toast.js

drawer.js

modal.js

utils.js

dashboard.js

customers.js

items.js

invoices.js
```

Rules

Reusable logic belongs in shared JS.

Module JS contains only page-specific behaviour.

---

# Pages

```text
pages/

dashboard/

customers/

items/

invoices/

payments/

reports/
```

Each page folder contains

```text
dashboard/

dashboard.html

dashboard.css

dashboard.js
```

Future migration only.

Current structure may remain until migration is complete.

---

# Assets

```text
assets/

images/

icons/

fonts/

logos/
```

Rules

Never mix CSS, images and JavaScript together.

---

# Templates (Future)

```text
templates/

base.html

sidebar.html

navbar.html

footer.html

modal.html

drawer.html
```

Purpose

Reusable layout.

---

# Tests

```text
tests/

unit/

integration/

ui/
```

Purpose

Keep tests separated by type.

---

# Documentation

```text
docs/

01_ARCHITECTURE.md

02_FOLDER_STRUCTURE.md

03_DESIGN_SYSTEM.md

04_COMPONENT_LIBRARY.md

05_CODING_STANDARDS.md

06_API_GUIDELINES.md

07_DATABASE_GUIDELINES.md

08_PROJECT_ROADMAP.md

09_PROJECT_DECISIONS.md

10_COPILOT_RULES.md
```

---

# Naming Rules

Folders

lowercase

snake_case

Examples

```text
sales_orders

purchase_returns

customer_groups
```

Files

snake_case

Examples

```text
invoice_service.py

customer_router.py

payment_schema.py
```

CSS

Module based.

JavaScript

Module based.

Python

snake_case.

---

# Folder Ownership

| Folder       | Responsibility        |
| ------------ | --------------------- |
| routers      | Routing only          |
| services     | Business logic        |
| models       | Database entities     |
| schemas      | Validation            |
| static/css   | Styling               |
| static/js    | Frontend logic        |
| static/pages | HTML pages            |
| assets       | Images, icons, fonts  |
| docs         | Project documentation |
| tests        | Automated testing     |

---

# Growth Strategy

The folder structure should grow by adding new modules, not by modifying existing architecture.

Whenever possible:

* Extend existing folders.
* Avoid creating unnecessary top-level directories.
* Keep business modules isolated.
* Keep shared resources centralized.

---

# Guiding Principle

> Every file should have one clear responsibility and one obvious location.
