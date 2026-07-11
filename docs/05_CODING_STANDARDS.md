# Accounting Operations ERP (AO ERP)

# 05_CODING_STANDARDS.md

**Version:** 2.0.0
**Status:** Active

---

# Purpose

This document defines the coding standards for the entire ERP project.

All contributors must follow these standards to ensure:

* Readability
* Maintainability
* Consistency
* Scalability

Code should be easy to understand before it is clever.

---

# General Principles

Follow these principles:

* Keep code simple.
* Avoid duplication.
* Prefer readability over brevity.
* One responsibility per function.
* One responsibility per file.
* Keep modules loosely coupled.
* Prefer composition over duplication.

---

# Python Standards

## Naming

Functions

```python
create_invoice()

get_customer()

calculate_total()

update_stock()
```

Variables

```python
customer_name

invoice_total

payment_status
```

Classes

```python
InvoiceService

CustomerRepository

PaymentSchema
```

Constants

```python
MAX_LOGIN_ATTEMPTS

DEFAULT_PAGE_SIZE
```

---

## Function Size

Recommended

20–40 lines

Maximum

60 lines

Large functions should be split into smaller helper functions.

---

## Function Responsibilities

A function should perform one task only.

Good

```python
calculate_tax()
```

Bad

```python
calculate_tax_and_save_invoice_and_send_email()
```

---

## Business Logic

Business logic belongs only inside the Service layer.

Never place business logic inside:

* Routers
* Models
* HTML
* JavaScript UI code

---

# Router Standards

Routers should only:

* Validate requests
* Call services
* Return responses

Never:

* Execute SQL
* Perform calculations
* Access templates directly (except frontend page routing)

---

# Service Standards

Services contain:

* Business rules
* Calculations
* Validation
* Transactions

Services should not return HTML.

---

# Database Standards

Avoid inline SQL.

Prefer ORM operations.

Every database change should go through the service layer.

---

# JavaScript Standards

Use modern JavaScript.

Prefer:

```javascript
const

let

async

await
```

Avoid:

```javascript
var
```

---

## Functions

Good

```javascript
loadCustomers()

renderTable()

updateSummary()

showToast()
```

Avoid

```javascript
run()

doIt()

test()

temp()
```

---

## Async

Always use

```javascript
async

await
```

Avoid deeply nested Promise chains.

---

## DOM Access

Cache frequently used elements.

Example

```javascript
const customerTable = document.getElementById("customerTable");
```

Avoid repeatedly querying the same element.

---

## API Calls

Always use

```javascript
api.get()

api.post()

api.put()

api.delete()
```

Never call fetch() directly inside module code once api.js exists.

---

# HTML Standards

HTML should contain:

Structure only.

No inline CSS.

No inline JavaScript.

No business logic.

Use semantic elements whenever appropriate.

---

# CSS Standards

Use CSS variables.

Never hardcode colors already defined in theme.css.

Shared styles belong in shared CSS.

Module CSS should only contain module-specific styles.

---

## Naming

Prefer descriptive names.

Example

```css
.invoice-summary

.customer-avatar

.payment-history
```

Avoid

```css
.box1

.box2

.red-button

.left-panel
```

---

# Comments

Comment only when necessary.

Good

```python
# Calculate GST before discount
```

Avoid

```python
# Increment i

i += 1
```

The code should explain itself whenever possible.

---

# Error Handling

Handle expected errors gracefully.

Return meaningful messages.

Do not expose internal implementation details to users.

---

# Logging

Use structured logging.

Log:

* Errors
* Warnings
* Important events

Do not log:

* Passwords
* Tokens
* Sensitive personal information

---

# File Naming

Use snake_case.

Examples

```text
invoice_service.py

customer_schema.py

payment_router.py
```

---

# Folder Naming

Use lowercase.

Use snake_case where necessary.

---

# Import Order

Python

1. Standard Library

2. Third-party Libraries

3. Local Imports

JavaScript

1. Shared Utilities

2. Shared Components

3. Module Files

---

# Git Standards

Commit Messages

Format

```text
type: short description
```

Examples

```text
feat: add customer drawer

fix: resolve invoice tax calculation

refactor: extract shared button styles

docs: add architecture guide

test: add invoice API tests
```

---

# Code Review Checklist

Before submitting code:

* Code compiles
* No duplicate logic
* No unused imports
* No commented-out code
* No console.log() left behind
* Error handling included
* Uses shared components
* Uses shared utilities
* Documentation updated if required

---

# Performance

Avoid unnecessary DOM updates.

Avoid duplicate API calls.

Cache reusable data when appropriate.

Lazy load large datasets where possible.

---

# Security

Never trust user input.

Validate on both frontend and backend.

Escape user-generated content before rendering.

Never expose secrets in frontend code.

---

# Accessibility

Support keyboard navigation.

Provide visible focus states.

Use descriptive labels.

Maintain sufficient color contrast.

---

# Testing

Every new feature should include:

* Happy path testing
* Validation testing
* Error scenario testing

Critical business logic should have automated tests where practical.

---

# Guiding Principle

Write code that another developer can understand without asking the original author.

Clean, consistent, and predictable code is more valuable than clever code.
