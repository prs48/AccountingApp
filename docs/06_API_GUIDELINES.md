# Accounting Operations ERP (AO ERP)

# 06_API_GUIDELINES.md

**Version:** 2.0.0
**Status:** Active

---

# Purpose

This document defines the API standards for the Accounting Operations ERP.

Every API endpoint must follow these guidelines to ensure:

* Consistency
* Predictability
* Easy frontend integration
* Maintainability
* Scalability

---

# API Design Principles

Every API should be:

* RESTful
* Predictable
* Stateless
* Version-ready
* Consistent
* Easy to consume

Business logic belongs in the Service layer, not in the API layer.

---

# Base URL

Current

```text
/api
```

Future (Versioning)

```text
/api/v1
```

---

# Endpoint Naming

Use plural nouns.

Good

```text
GET    /api/customers
GET    /api/items
GET    /api/invoices

POST   /api/customers
PUT    /api/customers/{id}
DELETE /api/customers/{id}
```

Avoid

```text
/getCustomers
/createInvoice
/updateItem
```

---

# HTTP Methods

GET

Retrieve data.

POST

Create new data.

PUT

Replace existing resource.

PATCH

Update specific fields.

DELETE

Delete resource.

---

# Standard Success Response

Every successful API should return:

```json
{
    "success": true,
    "message": "Customer created successfully.",
    "data": {},
    "errors": null
}
```

---

# Standard Error Response

Every failed request should return:

```json
{
    "success": false,
    "message": "Validation failed.",
    "data": null,
    "errors": [
        {
            "field": "email",
            "message": "Email is required."
        }
    ]
}
```

---

# List Response

Collection endpoints should return:

```json
{
    "success": true,
    "message": "",
    "data": [],
    "pagination": {
        "page": 1,
        "page_size": 25,
        "total_records": 250,
        "total_pages": 10
    }
}
```

---

# Pagination

Default page size

25

Allowed

10

25

50

100

Maximum

100

---

# Sorting

Supported query parameters

```text
sort_by=name

sort_by=created_at

sort_by=invoice_date

sort_order=asc

sort_order=desc
```

---

# Searching

Standard parameter

```text
search=laptop
```

Search should be case-insensitive where practical.

---

# Filtering

Use query parameters.

Examples

```text
status=active

category=electronics

customer_id=5

warehouse_id=2

financial_year=2026
```

Filters should be composable.

---

# Date Range

Standard format

```text
start_date=2026-01-01

end_date=2026-12-31
```

Use ISO-8601 date format.

---

# Resource IDs

Use numeric IDs or UUIDs consistently across the project.

Do not mix formats within the same entity type.

---

# Validation

All input must be validated.

Validation occurs:

* Frontend
* Backend

Backend validation is mandatory.

---

# Authentication

Protected APIs require authentication.

Authorization header:

```text
Authorization: Bearer <token>
```

Future support:

* Token refresh
* Role-based permissions

---

# Authorization

Permissions should be checked in the service layer or dedicated authorization layer.

Examples:

* View Customer
* Create Invoice
* Delete Payment

---

# HTTP Status Codes

200 OK

Successful request.

201 Created

Resource created.

204 No Content

Successful delete.

400 Bad Request

Validation failure.

401 Unauthorized

Authentication required.

403 Forbidden

Permission denied.

404 Not Found

Resource not found.

409 Conflict

Duplicate resource.

422 Unprocessable Entity

Business validation failed.

500 Internal Server Error

Unexpected error.

---

# File Upload

Use multipart/form-data.

Return uploaded file metadata.

Example:

```json
{
    "file_name": "invoice.pdf",
    "file_size": 245812,
    "content_type": "application/pdf"
}
```

---

# Soft Delete

Where supported, use soft delete.

Deleted records should not appear in normal queries.

---

# Audit Fields

Every entity should support:

* created_at
* created_by
* updated_at
* updated_by

Future:

* deleted_at
* deleted_by

---

# Error Messages

Messages should be:

* Human-readable
* Specific
* Actionable

Good

"Invoice number already exists."

Bad

"Error 104."

---

# API Versioning

Current

v1

Future

```text
/api/v2
```

Breaking changes must introduce a new version.

---

# Performance

Avoid returning unnecessary fields.

Support pagination for large datasets.

Batch requests where appropriate.

---

# Security

Validate all input.

Escape output where necessary.

Never expose:

* Passwords
* Tokens
* Internal stack traces

Sensitive operations must require authentication.

---

# Logging

Log:

* Errors
* Warnings
* Business events

Do not log:

* Passwords
* Tokens
* Sensitive personal data

---

# Documentation

Every endpoint should include:

* Purpose
* Request example
* Response example
* Error cases

---

# API Checklist

Before creating a new endpoint:

✓ Uses correct HTTP method

✓ Uses consistent naming

✓ Validates input

✓ Returns standard response

✓ Returns correct status code

✓ Includes pagination if required

✓ Supports filtering if applicable

✓ Uses authentication if required

✓ Is documented

---

# Example Endpoints

Customers

```text
GET    /api/customers
GET    /api/customers/{id}
POST   /api/customers
PUT    /api/customers/{id}
DELETE /api/customers/{id}
```

Items

```text
GET    /api/items
POST   /api/items
```

Invoices

```text
GET    /api/invoices
POST   /api/invoices
POST   /api/invoices/{id}/post
POST   /api/invoices/{id}/cancel
```

Payments

```text
GET    /api/payments
POST   /api/payments
```

Reports

```text
GET /api/reports/trial-balance
GET /api/reports/profit-loss
GET /api/reports/balance-sheet
```

---

# Guiding Principle

Every API should be intuitive enough that a frontend developer can understand how to use it without reading the implementation.
