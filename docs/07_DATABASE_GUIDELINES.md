# Accounting Operations ERP (AO ERP)

# 07_DATA_ARCHITECTURE.md

**Version:** 2.0.0
**Status:** Active

---

# Purpose

This document defines the standards for designing, storing, validating, and maintaining data throughout the ERP.

The objective is to ensure:

* Consistency
* Data Integrity
* Performance
* Scalability
* Easy Maintenance

The project should be able to migrate from SQLite to PostgreSQL (or another relational database) with minimal changes.

---

# Database Philosophy

The database is the source of truth.

Business rules belong in the Service layer.

The database should enforce integrity, while services enforce business behavior.

---

# Database Engine

Current

SQLite

Future

PostgreSQL

The application should avoid vendor-specific SQL whenever possible.

---

# Naming Conventions

## Tables

Use lowercase snake_case.

Examples

```text
customers

customer_addresses

items

item_categories

sales_orders

sales_order_items

purchase_bills

payments
```

---

## Columns

Use lowercase snake_case.

Examples

```text
customer_name

invoice_date

payment_status

created_at

updated_at
```

Avoid abbreviations unless they are industry standards (GST, HSN, SKU).

---

## Primary Keys

Every table must have:

```text
id
```

Type

Integer (current)

Future

UUID support can be introduced without changing business logic.

---

## Foreign Keys

Always use

```text
customer_id

invoice_id

item_id

warehouse_id
```

Never

```text
cust

inv

itm
```

---

# Audit Fields

Every business table should contain:

```text
created_at

created_by

updated_at

updated_by
```

Future

```text
deleted_at

deleted_by
```

These fields enable auditing and future soft-delete support.

---

# Soft Delete Strategy

Business entities should support soft delete where appropriate.

Instead of permanently deleting:

```text
deleted_at

deleted_by
```

Normal queries should ignore deleted records.

Administrative reports may include them when required.

---

# Relationships

Use explicit foreign keys.

Examples

Customer

↓

Invoices

↓

Invoice Items

↓

Payments

Item

↓

Stock

↓

Purchase Bills

↓

Sales Orders

Avoid circular dependencies.

---

# Master Data vs Transaction Data

Master Data

* Customers
* Suppliers
* Items
* Warehouses
* Tax Rates
* Units of Measure

Transaction Data

* Invoices
* Sales Orders
* Purchase Bills
* Payments
* Stock Movements

Master data changes infrequently.

Transaction data is immutable whenever practical.

---

# Status Fields

Avoid free-text statuses.

Use controlled values.

Example

Invoice

Draft

Posted

Cancelled

Paid

Overdue

Payment

Pending

Completed

Failed

Refunded

Future implementations may use enums or lookup tables.

---

# Monetary Values

Store monetary values using decimal types.

Avoid floating-point precision issues.

Always store:

* Unit Price
* Discount
* Tax Amount
* Total Amount

Separately.

Never calculate totals only from stored final values.

---

# Date and Time

Store timestamps in UTC.

Display dates in the user's local timezone.

Use ISO-8601 formatting for APIs.

---

# Inventory Rules

Inventory must never be derived from sales alone.

Maintain a dedicated stock movement history.

Each movement records:

* Item
* Quantity
* Warehouse
* Movement Type
* Reference Document
* Timestamp

Stock is calculated from movements.

---

# Referential Integrity

Use foreign key constraints.

Do not allow orphan records.

Example

Invoice Items cannot exist without an Invoice.

Payments cannot reference non-existent Invoices.

---

# Indexing Strategy

Add indexes for:

* Foreign Keys
* Invoice Number
* Customer Name (where appropriate)
* Item SKU
* Barcode
* Created Date
* Invoice Date

Review indexes periodically based on usage.

---

# Data Validation

Validation occurs at multiple layers.

Frontend

Basic user validation.

Backend

Business validation.

Database

Constraints and relationships.

No layer replaces another.

---

# Migration Strategy

Database schema changes should be incremental.

Avoid destructive changes.

Prefer:

* Add columns
* Migrate data
* Remove deprecated columns in a later release

---

# Backup Strategy

Future versions should support:

* Scheduled Backups
* Manual Backup
* Restore
* Export

---

# Reporting

Reports should read transaction data.

Reports should never modify business data.

---

# Security

Sensitive data must never be stored in plain text.

Passwords

Hashed.

Tokens

Encrypted or securely managed.

Personally identifiable information should be handled according to applicable privacy requirements.

---

# Performance

Avoid N+1 query problems.

Use eager loading where appropriate.

Paginate large datasets.

Optimize expensive reports.

Cache reference data when appropriate.

---

# Future Data Architecture

The following enhancements are planned:

* Multi-company support
* Multi-warehouse inventory
* Multi-currency accounting
* Cost centers
* Branch management
* Approval workflows
* Audit trail
* Change history
* Attachment management

The current architecture should allow these features without major redesign.

---

# Data Ownership

Each business module owns its own data.

Examples

Customers

Customer records

Items

Inventory records

Invoices

Invoice transactions

Payments

Payment transactions

Reports

Read-only access

Modules should interact through services, not by directly manipulating another module's internal logic.

---

# Guiding Principle

Protect data integrity above all else.

A clean, consistent, and trustworthy data model is the foundation of a reliable ERP system.
