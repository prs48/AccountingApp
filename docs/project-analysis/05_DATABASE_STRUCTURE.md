# 05 Database Structure

## Database Engine and Access Layer
- Engine: SQLite (`sqlite:///./accounting.db`)
- ORM: SQLAlchemy declarative base from `app/db.py`
- Session lifecycle: `SessionLocal` via dependency `get_db()`
- Startup behavior: `Base.metadata.create_all(bind=engine)` in `app/main.py`

## Tables (from `app/models.py`)

| Table | Primary Purpose | Key Columns | Audit/Soft Delete |
|---|---|---|---|
| `company_profile` | Branding/company metadata | name, tax_id, address, contact fields | `updated_at` only |
| `parties` | Customers/suppliers master | name, party_type, tax/contact/balance fields | `created_at` |
| `items` | Inventory item master | sku (unique/index), prices, stock_qty | `created_at` |
| `sales_orders` | Sales order header | order_number (unique/index), party_id, totals, status | created/updated/deleted actor+time |
| `sales_order_lines` | Sales order lines | order_id, item_id, qty, unit_price | none |
| `quotations` | Quotation header | quotation_number (unique/index), party_id, totals, status | created/updated/deleted actor+time |
| `quotation_lines` | Quotation lines | quotation_id, item_id, qty, price | none |
| `invoices` | Invoice header | invoice_number (unique/index), party_id, sales_order_id, totals, status | no deleted fields |
| `invoice_lines` | Invoice lines | invoice_id, item_id, qty, price | none |
| `sales_returns` | Sales return header | return_number (unique/index), party_id, invoice_id, totals, workflow fields | created/updated/deleted actor+time |
| `sales_return_lines` | Sales return lines | sales_return_id, invoice_line_id, item_id, qty | none |
| `delivery_notes` | Delivery header | delivery_number (unique/index), party_id, sales_order_id, totals, status | created/updated/deleted actor+time |
| `delivery_note_lines` | Delivery lines | delivery_note_id, sales_order_line_id, item_id, qty | none |
| `stock_movements` | Inventory movement log | item_id, movement_type, qty, reason, reference | `created_at` |
| `payments` | Payment/receipt header | payment_number (unique/index), party_id, type, amount, unapplied | created/updated/deleted actor+time |
| `payment_allocations` | Payment->invoice allocation | payment_id, invoice_id, allocated_amount | none |
| `purchase_bills` | Purchase bill header | party_id, bill_date, totals, status | no explicit deleted fields |
| `purchase_bill_lines` | Purchase bill lines | bill_id, item_id, qty, price | none |
| `purchase_returns` | Purchase return header | return_number (unique/index), party_id, purchase_bill_id, totals, status | created/updated/deleted actor+time |
| `purchase_return_lines` | Purchase return lines | purchase_return_id, purchase_bill_line_id, item_id, qty | none |
| `payment_bill_allocations` | Payment->purchase-bill allocation | payment_id, purchase_bill_id, allocated_amount | none |
| `ledger_entries` | Ledger/voucher entries | voucher_number (unique/index), account_id, debit/credit, status | created/updated/deleted actor+time |
| `accounts` | Chart of accounts | code (unique/index), name, account_type | no timestamps |
| `journal_entries` | Journal header | entry_date, source_type, source_id, narration | `created_at` |
| `journal_lines` | Journal detail lines | entry_id, account_id, debit, credit | none |
| `financial_periods` | Period open/close control | name, start/end, status, closed_at | `created_at`, reopen_reason |
| `enterprise_settings` | Global ERP settings JSON sections | section JSON text columns, actor timestamps | created/updated actor+time |
| `settings_audit_logs` | Settings audit trail | section(index), action, actor, details | `created_at` |

## Relationships and Foreign Keys

### Sales Flow
- `sales_orders.party_id -> parties.id`
- `sales_order_lines.order_id -> sales_orders.id`
- `sales_order_lines.item_id -> items.id`
- `invoices.party_id -> parties.id`
- `invoices.sales_order_id -> sales_orders.id` (nullable)
- `invoice_lines.invoice_id -> invoices.id`
- `invoice_lines.item_id -> items.id`
- `delivery_notes.party_id -> parties.id`
- `delivery_notes.sales_order_id -> sales_orders.id`
- `delivery_note_lines.delivery_note_id -> delivery_notes.id`
- `delivery_note_lines.sales_order_line_id -> sales_order_lines.id`
- `delivery_note_lines.item_id -> items.id`

### Return Flow
- `sales_returns.party_id -> parties.id`
- `sales_returns.invoice_id -> invoices.id`
- `sales_return_lines.sales_return_id -> sales_returns.id`
- `sales_return_lines.invoice_line_id -> invoice_lines.id`
- `sales_return_lines.item_id -> items.id`

### Purchase Flow
- `purchase_bills.party_id -> parties.id`
- `purchase_bill_lines.bill_id -> purchase_bills.id`
- `purchase_bill_lines.item_id -> items.id`
- `purchase_returns.party_id -> parties.id`
- `purchase_returns.purchase_bill_id -> purchase_bills.id`
- `purchase_return_lines.purchase_return_id -> purchase_returns.id`
- `purchase_return_lines.purchase_bill_line_id -> purchase_bill_lines.id`
- `purchase_return_lines.item_id -> items.id`

### Payment and Ledger Flow
- `payments.party_id -> parties.id`
- `payment_allocations.payment_id -> payments.id`
- `payment_allocations.invoice_id -> invoices.id`
- `payment_bill_allocations.payment_id -> payments.id`
- `payment_bill_allocations.purchase_bill_id -> purchase_bills.id`
- `ledger_entries.account_id -> accounts.id` (nullable)
- `journal_lines.entry_id -> journal_entries.id`
- `journal_lines.account_id -> accounts.id`

### Inventory
- `stock_movements.item_id -> items.id`

## Indexes and Uniqueness (Key Observations)
- Primary keys are indexed (`id` on all tables).
- Business document numbers are unique and indexed where present:
  - `items.sku`, `sales_orders.order_number`, `quotations.quotation_number`, `invoices.invoice_number`, `delivery_notes.delivery_number`, `sales_returns.return_number`, `purchase_returns.return_number`, `payments.payment_number`, `ledger_entries.voucher_number`, `accounts.code`.
- `settings_audit_logs.section` is indexed for section-level retrieval.

## Audit Fields Coverage
### Present broadly
- `created_at`, `created_by`, `updated_at`, `updated_by` in many operational headers (sales orders, quotations, returns, delivery, payments, ledger entries, settings).

### Partial coverage
- Some core entities have only timestamp or no audit metadata (`items`, `purchase_bills`, line tables, accounts).

## Soft Delete Coverage
### Implemented (header-level in selected modules)
- `sales_orders`, `quotations`, `sales_returns`, `delivery_notes`, `payments`, `purchase_returns`, `ledger_entries`
  - via `deleted_at`, `deleted_by` columns

### Not Implemented Globally
- No universal soft delete policy across all business tables.
- Several core tables have no delete metadata (`invoices`, `purchase_bills`, most line tables, `items`, `parties`, etc.).

## Missing or Weak Relationships
- No explicit relation from invoices to deliveries (only indirect via sales orders in logic).
- No warehouse model or stock-location foreign keys.
- No persistent user table referenced by `created_by/updated_by/deleted_by`.
- `journal_entries.source_type/source_id` is polymorphic but not FK-constrained.
- Settings JSON sections are text blobs (no normalized child tables).

## Future Improvements
- Introduce migration framework (Alembic) to replace runtime `ALTER TABLE` helpers.
- Normalize soft delete and audit fields for all business entities.
- Add user table and FK relationships for actor fields.
- Add warehouse/location entities and movement dimensions.
- Add document linkage tables for invoice-delivery/order traceability.
- Add indexes for common filters (status/date/party_id) where high-read.

## ER Diagram (Mermaid)
```mermaid
erDiagram
  PARTIES ||--o{ SALES_ORDERS : places
  SALES_ORDERS ||--o{ SALES_ORDER_LINES : contains
  ITEMS ||--o{ SALES_ORDER_LINES : referenced_by

  PARTIES ||--o{ QUOTATIONS : receives
  QUOTATIONS ||--o{ QUOTATION_LINES : contains
  ITEMS ||--o{ QUOTATION_LINES : referenced_by

  PARTIES ||--o{ INVOICES : billed_to
  SALES_ORDERS ||--o{ INVOICES : source_order
  INVOICES ||--o{ INVOICE_LINES : contains
  ITEMS ||--o{ INVOICE_LINES : referenced_by

  PARTIES ||--o{ DELIVERY_NOTES : delivered_to
  SALES_ORDERS ||--o{ DELIVERY_NOTES : fulfills
  DELIVERY_NOTES ||--o{ DELIVERY_NOTE_LINES : contains
  SALES_ORDER_LINES ||--o{ DELIVERY_NOTE_LINES : sourced_from
  ITEMS ||--o{ DELIVERY_NOTE_LINES : referenced_by

  PARTIES ||--o{ SALES_RETURNS : returns_from
  INVOICES ||--o{ SALES_RETURNS : return_against
  SALES_RETURNS ||--o{ SALES_RETURN_LINES : contains
  INVOICE_LINES ||--o{ SALES_RETURN_LINES : return_source
  ITEMS ||--o{ SALES_RETURN_LINES : referenced_by

  PARTIES ||--o{ PURCHASE_BILLS : supplied_by
  PURCHASE_BILLS ||--o{ PURCHASE_BILL_LINES : contains
  ITEMS ||--o{ PURCHASE_BILL_LINES : referenced_by

  PARTIES ||--o{ PURCHASE_RETURNS : return_to
  PURCHASE_BILLS ||--o{ PURCHASE_RETURNS : return_against
  PURCHASE_RETURNS ||--o{ PURCHASE_RETURN_LINES : contains
  PURCHASE_BILL_LINES ||--o{ PURCHASE_RETURN_LINES : return_source
  ITEMS ||--o{ PURCHASE_RETURN_LINES : referenced_by

  ITEMS ||--o{ STOCK_MOVEMENTS : movements

  PARTIES ||--o{ PAYMENTS : transacts
  PAYMENTS ||--o{ PAYMENT_ALLOCATIONS : allocates
  INVOICES ||--o{ PAYMENT_ALLOCATIONS : allocated_to

  PAYMENTS ||--o{ PAYMENT_BILL_ALLOCATIONS : allocates
  PURCHASE_BILLS ||--o{ PAYMENT_BILL_ALLOCATIONS : allocated_to

  ACCOUNTS ||--o{ LEDGER_ENTRIES : posted_on
  JOURNAL_ENTRIES ||--o{ JOURNAL_LINES : contains
  ACCOUNTS ||--o{ JOURNAL_LINES : used_by

  ENTERPRISE_SETTINGS ||--o{ SETTINGS_AUDIT_LOGS : tracked_by
```
