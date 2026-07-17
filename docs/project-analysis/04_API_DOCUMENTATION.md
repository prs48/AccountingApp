# 04 API Documentation

## Scope
This section documents **all 83 currently exposed API endpoints** from the FastAPI OpenAPI map.

## Conventions
- Validation:
  - Path/query constraints in router signatures (`Query`, typed params)
  - Body validation via Pydantic schemas where request models are declared
  - Additional business validation in service/legacy service layer
- Authentication:
  - `Bearer` means route is protected by token dependency
  - `None` means currently no auth dependency enforced in router

## Endpoint Catalog
| Method | URL | Description | Request Body | Response | Validation | Auth | Related Module |
|---|---|---|---|---|---|---|---|
| POST | /auth/login | Authenticate and issue token | `LoginRequest` | `LoginResponse` | Username/password required | None | Auth |
| GET | /health | Service health check | None | `{status: ok}` | None | None | Health |

| POST | /financial-periods | Create financial period | `FinancialPeriodCreate` | `FinancialPeriodRead` | Date overlap/range rules | None | Financial Periods |
| GET | /financial-periods | List financial periods | None | `list[FinancialPeriodRead]` | None | None | Financial Periods |
| POST | /financial-periods/{period_id}/close | Close period | None | `FinancialPeriodRead` | Period existence/status checks | None | Financial Periods |
| POST | /financial-periods/{period_id}/reopen | Reopen period | `FinancialPeriodReopenRequest` | `FinancialPeriodRead` | Reason + status checks | None | Financial Periods |

| POST | /parties | Create party | `PartyCreate` | `PartyRead` | Party type + fields validated | None | Customers/Suppliers |
| GET | /parties | List parties | None | `list[PartyRead]` | Optional filters in service | None | Customers/Suppliers |
| PUT | /parties/{party_id} | Update party | `PartyUpdate` | `PartyRead` | ID + body validation | None | Customers/Suppliers |
| DELETE | /parties/{party_id} | Delete party | None | Delete status JSON | Existence and relation checks | None | Customers/Suppliers |
| GET | /parties/{party_id}/balance | Customer balance | None | `PartyBalanceRead` | Party + type checks | None | Customers |
| GET | /parties/{party_id}/payable-balance | Supplier payable balance | None | `PartyPayableBalanceRead` | Party + type checks | None | Suppliers |

| POST | /api/items | Create item | `ItemCreate` | `ItemRead` | Field constraints in schema | None | Items |
| GET | /api/items | List items | Query params | Paginated list JSON | Query bounds and sort inputs | None | Items |
| POST | /api/items/import | Import items | multipart form/file | Import status JSON | File/form validation | None | Items |
| GET | /api/items/{item_id} | Get item detail | None | `ItemRead` | ID validation | None | Items |
| PUT | /api/items/{item_id} | Update item | `ItemUpdate` | `ItemRead` | ID + body validation | None | Items |
| DELETE | /api/items/{item_id} | Delete item | None | Delete status JSON | Referential guard checks | None | Items |
| GET | /api/items/{item_id}/stock-movements | Item stock movement history | None | Movement list JSON | ID + limit constraints | None | Items/Stock |

| POST | /sales-orders | Create sales order (legacy) | `SalesOrderCreate` | `SalesOrderRead` | Body + business rules | None | Sales Orders |
| GET | /sales-orders | List sales orders (legacy) | None | `list[SalesOrderRead]` | None | None | Sales Orders |
| PUT | /sales-orders/{order_id} | Update sales order (legacy) | `SalesOrderUpdate` | `SalesOrderRead` | Guard checks on downstream docs | None | Sales Orders |
| POST | /sales-orders/{order_id}/cancel | Cancel sales order (legacy) | None | `SalesOrderRead` | State + downstream checks | None | Sales Orders |

| GET | /api/sales-orders/summary | Sales order KPI summary | None | `SalesOrderSummaryRead` | Optional filter validation | None | Sales Orders |
| GET | /api/sales-orders | List sales orders (v2) | Query params | `SalesOrderModuleListResponse` | Query/path checks | None | Sales Orders |
| GET | /api/sales-orders/{sales_order_id} | Get sales order (v2) | None | `SalesOrderModuleRead` | ID validation | None | Sales Orders |
| POST | /api/sales-orders | Create sales order (v2) | `SalesOrderModuleCreate` | `SalesOrderModuleRead` | Schema + business validation | None | Sales Orders |
| PUT | /api/sales-orders/{sales_order_id} | Update sales order (v2) | `SalesOrderModuleUpdate` | `SalesOrderModuleRead` | Schema + state validation | None | Sales Orders |
| DELETE | /api/sales-orders/{sales_order_id} | Delete sales order (v2) | None | Delete status JSON | Soft-delete style status handling | None | Sales Orders |

| POST | /quotations | Create quotation (legacy) | `QuotationCreate` | `QuotationRead` | Body validation | None | Quotations |
| GET | /quotations | List quotations (legacy) | None | `list[QuotationRead]` | None | None | Quotations |
| POST | /quotations/{quotation_id}/convert | Convert quotation to sales order (legacy) | None | `QuotationConvertRead` | Status + linkage checks | None | Quotations |

| GET | /api/quotations/summary | Quotation KPI summary | None | `QuotationSummaryRead` | Optional query validation | None | Quotations |
| GET | /api/quotations | List quotations (v2) | Query params | `QuotationModuleListResponse` | Query checks | None | Quotations |
| GET | /api/quotations/{quotation_id} | Get quotation (v2) | None | `QuotationModuleRead` | ID validation | None | Quotations |
| POST | /api/quotations | Create quotation (v2) | `QuotationModuleCreate` | `QuotationModuleRead` | Schema + business validation | None | Quotations |
| PUT | /api/quotations/{quotation_id} | Update quotation (v2) | `QuotationModuleUpdate` | `QuotationModuleRead` | State + schema checks | None | Quotations |
| DELETE | /api/quotations/{quotation_id} | Delete quotation (v2) | None | Delete status JSON | ID/state checks | None | Quotations |

| POST | /deliveries/from-sales-order | Create delivery from sales order (legacy) | `DeliveryFromSalesOrderCreate` | `DeliveryNoteRead` | Order + quantity validations | None | Deliveries |
| GET | /deliveries | List deliveries (legacy) | None | `list[DeliveryNoteRead]` | None | None | Deliveries |
| POST | /deliveries/{delivery_id}/cancel | Cancel delivery (legacy) | None | `DeliveryNoteRead` | State + stock rollback validation | None | Deliveries |

| GET | /api/deliveries/summary | Delivery KPI summary | None | `DeliverySummaryRead` | Query checks | None | Deliveries |
| GET | /api/deliveries | List deliveries (v2) | Query params | `DeliveryModuleListResponse` | Query checks | None | Deliveries |
| GET | /api/deliveries/{delivery_id} | Get delivery (v2) | None | `DeliveryModuleRead` | ID validation | None | Deliveries |
| POST | /api/deliveries | Create delivery (v2) | `DeliveryModuleCreate` | `DeliveryModuleRead` | Schema + business rules | None | Deliveries |
| PUT | /api/deliveries/{delivery_id} | Update delivery (v2) | `DeliveryModuleUpdate` | `DeliveryModuleRead` | Status + body checks | None | Deliveries |
| DELETE | /api/deliveries/{delivery_id} | Delete delivery (v2) | None | Delete status JSON | ID/state checks | None | Deliveries |

| POST | /invoices | Create invoice (legacy) | `InvoiceCreate` | `InvoiceRead` | Party/item/stock/period validations | None | Invoices |
| POST | /invoices/from-sales-order | Create invoice from sales order (legacy) | `InvoiceFromSalesOrderCreate` | `InvoiceRead` | Delivery/invoicing quantity checks | None | Invoices |
| GET | /invoices | List invoices (legacy) | None | `list[InvoiceRead]` | Optional query filters | None | Invoices |
| PUT | /invoices/{invoice_id} | Update invoice (legacy) | `InvoiceUpdate` | `InvoiceRead` | Allocation/return guard checks | None | Invoices |
| POST | /invoices/{invoice_id}/cancel | Cancel invoice (legacy) | None | `InvoiceRead` | Allocation/return/period checks | None | Invoices |

| POST | /sales-returns | Create sales return (legacy) | `SalesReturnCreate` | `SalesReturnRead` | Invoice/quantity validations | None | Sales Returns |
| GET | /sales-returns | List sales returns (legacy) | None | `list[SalesReturnRead]` | Filters/paging checks | None | Sales Returns |
| POST | /sales-returns/{sales_return_id}/cancel | Cancel sales return (legacy) | None | `SalesReturnRead` | State and reversal checks | None | Sales Returns |

| GET | /api/sales-returns/summary | Sales return KPI summary | None | `SalesReturnSummaryRead` | Query checks | None | Sales Returns |
| GET | /api/sales-returns/ | List sales returns (v2) | Query params | `SalesReturnModuleListResponse` | Query checks | None | Sales Returns |
| GET | /api/sales-returns/{sales_return_id} | Get sales return (v2) | None | `SalesReturnModuleRead` | ID validation | None | Sales Returns |
| POST | /api/sales-returns/ | Create sales return (v2) | `SalesReturnModuleCreate` | `SalesReturnModuleRead` | Schema + over-return checks | None | Sales Returns |
| PUT | /api/sales-returns/{sales_return_id} | Update sales return (v2) | `SalesReturnModuleUpdate` | `SalesReturnModuleRead` | State + line validations | None | Sales Returns |
| DELETE | /api/sales-returns/{sales_return_id} | Delete sales return (v2) | None | Delete status JSON | Status checks | None | Sales Returns |
| POST | /api/sales-returns/{sales_return_id}/reverse-stock | Reverse stock for return (v2) | None | Action result JSON | Workflow/state checks | None | Sales Returns |
| POST | /api/sales-returns/{sales_return_id}/process-refund | Process refund action (v2) | None | Action result JSON | Workflow/state checks | None | Sales Returns |
| POST | /api/sales-returns/{sales_return_id}/post-ledger | Post ledger entry action (v2) | None | Action result JSON | Workflow/state checks | None | Sales Returns |

| POST | /purchase-returns | Create purchase return (legacy) | `PurchaseReturnCreate` | `PurchaseReturnRead` | Bill/quantity validations | None | Purchase Returns |
| GET | /purchase-returns | List purchase returns (legacy) | None | `list[PurchaseReturnRead]` | Filters/paging checks | None | Purchase Returns |
| POST | /purchase-returns/{purchase_return_id}/cancel | Cancel purchase return (legacy) | None | `PurchaseReturnRead` | State/rollback checks | None | Purchase Returns |

| GET | /api/purchase-returns/summary | Purchase return KPI summary | None | `PurchaseReturnSummaryRead` | Query checks | None | Purchase Returns |
| GET | /api/purchase-returns | List purchase returns (v2) | Query params | `PurchaseReturnModuleListResponse` | Query checks | None | Purchase Returns |
| GET | /api/purchase-returns/{purchase_return_id} | Get purchase return (v2) | None | `PurchaseReturnModuleRead` | ID validation | None | Purchase Returns |
| POST | /api/purchase-returns | Create purchase return (v2) | `PurchaseReturnModuleCreate` | `PurchaseReturnModuleRead` | Schema + over-return checks | None | Purchase Returns |
| PUT | /api/purchase-returns/{purchase_return_id} | Update purchase return (v2) | `PurchaseReturnModuleUpdate` | `PurchaseReturnModuleRead` | State + line validations | None | Purchase Returns |
| DELETE | /api/purchase-returns/{purchase_return_id} | Delete purchase return (v2) | None | Delete status JSON | Status checks | None | Purchase Returns |

| POST | /payments | Create payment (legacy) | `PaymentCreate` | `PaymentRead` | Payment type/allocation checks | None | Payments |
| GET | /payments | List payments (legacy) | None | `list[PaymentRead]` | Optional filters | None | Payments |

| GET | /api/payments/summary | Payment KPI summary | None | `PaymentSummaryRead` | Query checks | None | Payments |
| GET | /api/payments | List payments (v2) | Query params | `PaymentModuleListResponse` | Query checks | None | Payments |
| GET | /api/payments/{payment_id} | Get payment (v2) | None | `PaymentModuleRead` | ID validation | None | Payments |
| POST | /api/payments | Create payment (v2) | `PaymentModuleCreate` | `PaymentModuleRead` | Schema + party/type validations | None | Payments |
| PUT | /api/payments/{payment_id} | Update payment (v2) | `PaymentModuleUpdate` | `PaymentModuleRead` | State + schema checks | None | Payments |
| DELETE | /api/payments/{payment_id} | Delete payment (v2) | None | Delete status JSON | State checks | None | Payments |

| GET | /ledger/accounts | List ledger accounts | Query params | `list[AccountRead]` | Search/pagination checks | None | Ledger |
| GET | /ledger/journal-entries | List journal entries | Query params | `list[JournalEntryRead]` | Date/page filter checks | None | Ledger |
| GET | /api/ledger/summary | Ledger summary | None | `LedgerSummaryRead` | Query checks | None | Ledger |
| GET | /api/ledger | List ledger entries | Query params | `LedgerEntryListResponse` | Query bounds and sort | None | Ledger |
| GET | /api/ledger/{entry_id} | Get ledger entry | None | `LedgerEntryRead` | ID validation | None | Ledger |
| POST | /api/ledger | Create ledger entry | `LedgerEntryCreate` | `LedgerEntryRead` | Debit/credit and account validation | None | Ledger |
| PUT | /api/ledger/{entry_id} | Update ledger entry | `LedgerEntryUpdate` | `LedgerEntryRead` | State and amount validations | None | Ledger |
| DELETE | /api/ledger/{entry_id} | Delete ledger entry | Query `deleted_by` | Delete status JSON | ID/query validation | None | Ledger |

| GET | /stock/summary | Stock overview metrics | None | Summary JSON | Optional query checks | None | Stock |
| GET | /stock/items | Stock item listing | Query params | Item stock list JSON | Query and filter checks | None | Stock |
| GET | /stock/items/{item_id} | Stock detail for one item | None | Stock item detail JSON | ID validation | None | Stock |
| GET | /stock/items/{item_id}/movements | Movement history by item | Query params | Movement list JSON | ID + limit checks | None | Stock |
| GET | /stock/items/{item_id}/purchase-history | Purchase history by item | Query params | History JSON | ID + limit checks | None | Stock |
| GET | /stock/items/{item_id}/sales-history | Sales history by item | Query params | History JSON | ID + limit checks | None | Stock |
| GET | /stock/items/{item_id}/adjustments | Adjustment history by item | Query params | History JSON | ID + limit checks | None | Stock |
| POST | /stock/movements | Create stock movement | `StockMovementCreate` | `StockMovementRead` | Movement type/qty checks | None | Stock |
| POST | /stock/adjustments | Create stock adjustment | `StockMovementCreate` | `StockMovementRead` | Adjustment reason/qty checks | None | Stock |
| GET | /stock/movements | List all stock movements | Query params | Movement list JSON | Query checks | None | Stock |
| GET | /stock/movements/{movement_id} | Get stock movement detail | None | Movement detail JSON | ID validation | None | Stock |

| GET | /reports/ar-aging | Accounts receivable aging | Query params | `AgingReportRead` | Date/bucket validation | Bearer | Reports |
| GET | /reports/ap-aging | Accounts payable aging | Query params | `AgingReportRead` | Date/bucket validation | Bearer | Reports |
| GET | /reports/trial-balance | Trial balance report | Query params | `TrialBalanceReportRead` | Date/range validation | Bearer | Reports |
| GET | /reports/profit-loss | Profit & loss report | Query params | `ProfitLossReportRead` | Date/range validation | Bearer | Reports |
| GET | /reports/general-ledger | General ledger report | Query params | `GeneralLedgerReportRead` | Date/account filters | Bearer | Reports |
| GET | /reports/party-statement/{party_id} | Party statement report | Query params | `PartyStatementReportRead` | Party/date validation | Bearer | Reports |
| GET | /reports/unapplied-advances | Unapplied advances report | Query params | `UnappliedAdvancesReportRead` | Date/type validation | Bearer | Reports |

| GET | /company-profile | Get company profile | None | `CompanyProfileRead` | Auth + read validations | Bearer | Company Profile |
| PUT | /company-profile | Update company profile | `CompanyProfileUpdate` | `CompanyProfileRead` | Role check + PNG signature validation | Bearer | Company Profile |

| GET | /api/settings | Get enterprise settings | None | `EnterpriseSettingsRead` | Section schema normalization | None | Settings |
| PUT | /api/settings | Update enterprise settings | `EnterpriseSettingsUpdate` | `EnterpriseSettingsRead` | Required field and section validation | None | Settings |
| GET | /api/settings/company | Get company settings section | None | `CompanySettingsRead` | Section validation | None | Settings |
| PUT | /api/settings/company | Update company settings section | `CompanySettingsRead` | `CompanySettingsRead` | Company name required | None | Settings |
| GET | /api/settings/general | Get general settings section | None | `GeneralSettingsRead` | Section validation | None | Settings |
| PUT | /api/settings/general | Update general settings section | `GeneralSettingsRead` | `GeneralSettingsRead` | Required general fields | None | Settings |
| GET | /api/settings/tax | Get tax settings section | None | `TaxSettingsRead` | Section validation | None | Settings |
| PUT | /api/settings/tax | Update tax settings section | `TaxSettingsRead` | `TaxSettingsRead` | Registration required if GST/VAT enabled | None | Settings |
| GET | /api/settings/payment | Get payment settings section | None | `PaymentSettingsRead` | Section validation | None | Settings |
| PUT | /api/settings/payment | Update payment settings section | `PaymentSettingsRead` | `PaymentSettingsRead` | Non-empty payment methods required | None | Settings |
| GET | /api/settings/security | Get security settings section | None | `SecuritySettingsRead` | Section validation | None | Settings |
| PUT | /api/settings/security | Update security settings section | `SecuritySettingsRead` | `SecuritySettingsRead` | Session timeout/password minimum checks | None | Settings |
| GET | /api/settings/backup | Get backup settings section | None | Backup settings JSON | Section validation | None | Settings |
| POST | /api/settings/backup | Trigger backup request | `SettingsBackupRequest` | Backup action JSON | Requestor field validation | None | Settings |
| POST | /api/settings/restore | Trigger restore request | `SettingsRestoreRequest` | Restore action JSON | Backup file name required | None | Settings |

| GET | /dashboard/summary | Dashboard widget payload | None | Summary JSON payload | Aggregate query safety checks | None | Dashboard |

## Missing APIs (Current Gaps)
- Quotations (v2): `/api/quotations/{id}/convert` (legacy conversion exists only under `/quotations/{id}/convert`).
- Sales Orders (v2): conversion action APIs are not exposed (`from-quotation`, `to-delivery`, `to-invoice`).
- Deliveries (v2): dispatch/delivered/generate-invoice action APIs are not exposed.
- Purchase Returns (v2): action APIs for reverse stock/supplier credit/post-ledger are not exposed.
- Payments (v2): allocation action APIs are not exposed.
- Settings: no dedicated endpoints for email test, SMS test, or 2FA setup/verify.

## Authentication Placeholder Review
Current auth coverage is selective:
- Protected: `/reports/*`, `/company-profile`
- Unprotected: most transactional APIs

Recommendation: define and apply consistent auth policy by module (read/write scopes, role matrix, token lifecycle).
