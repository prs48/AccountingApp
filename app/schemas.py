from datetime import date

from pydantic import BaseModel, ConfigDict, Field

from app.models import (
    AccountType,
    InvoiceStatus,
    MovementType,
    PartyType,
    PaymentType,
    DeliveryStatus,
    FinancialPeriodStatus,
    QuotationStatus,
    PurchaseReturnStatus,
    SalesReturnStatus,
    SalesOrderStatus,
)


class PartyCreate(BaseModel):

    name: str
    party_type: PartyType
    phone: str | None = None
    email: str | None = None
    billing_address: str | None = None
    shipping_address: str | None = None
    city: str | None = None
    state: str | None = None
    country: str | None = None
    pincode: str | None = None
    tax_id: str | None = None
    pan: str | None = None
    credit_limit: float = 0
    payment_terms_days: int = 0
    opening_balance: float = 0
    notes: str | None = None


class PartyUpdate(BaseModel):

    name: str
    party_type: PartyType
    phone: str | None = None
    email: str | None = None
    billing_address: str | None = None
    shipping_address: str | None = None
    city: str | None = None
    state: str | None = None
    country: str | None = None
    pincode: str | None = None
    tax_id: str | None = None
    pan: str | None = None
    credit_limit: float = 0
    payment_terms_days: int = 0
    opening_balance: float = 0
    notes: str | None = None


class PartyRead(PartyCreate):

    id: int

    model_config = ConfigDict(from_attributes=True)


class ItemCreate(BaseModel):
    sku: str = Field(min_length=1, max_length=100)
    name: str = Field(min_length=1, max_length=200)
    uom: str = "pcs"
    sales_price: float = 0.0
    purchase_price: float = 0.0
    tax_rate: float = 0.0
    opening_stock_qty: float = 0.0
    reorder_level: float = 0.0


class ItemUpdate(BaseModel):
    sku: str = Field(min_length=1, max_length=100)
    name: str = Field(min_length=1, max_length=200)
    uom: str = "pcs"
    sales_price: float = 0.0
    purchase_price: float = 0.0
    tax_rate: float = 0.0
    reorder_level: float = 0.0


class ItemRead(BaseModel):
    id: int
    sku: str
    name: str
    uom: str
    sales_price: float
    purchase_price: float
    tax_rate: float
    stock_qty: float
    reorder_level: float

    model_config = ConfigDict(from_attributes=True)


class OrderLineCreate(BaseModel):
    item_id: int
    qty: float = Field(gt=0)
    unit_price: float = Field(ge=0)


class SalesOrderCreate(BaseModel):
    party_id: int
    lines: list[OrderLineCreate] = Field(min_length=1)


class SalesOrderUpdate(BaseModel):
    party_id: int
    lines: list[OrderLineCreate] = Field(min_length=1)


class SalesOrderLineRead(BaseModel):
    id: int
    item_id: int
    qty: float
    unit_price: float
    tax_rate: float
    line_total: float

    model_config = ConfigDict(from_attributes=True)


class SalesOrderRead(BaseModel):
    id: int
    party_id: int
    status: SalesOrderStatus
    subtotal: float
    tax_total: float
    grand_total: float
    lines: list[SalesOrderLineRead]

    model_config = ConfigDict(from_attributes=True)


class QuotationLineCreate(BaseModel):
    item_id: int
    qty: float = Field(gt=0)
    unit_price: float = Field(ge=0)


class QuotationCreate(BaseModel):
    party_id: int
    quote_date: date
    lines: list[QuotationLineCreate] = Field(min_length=1)


class QuotationLineRead(BaseModel):
    id: int
    item_id: int
    qty: float
    unit_price: float
    tax_rate: float
    line_total: float

    model_config = ConfigDict(from_attributes=True)


class QuotationRead(BaseModel):
    id: int
    party_id: int
    quote_date: date
    status: QuotationStatus
    subtotal: float
    tax_total: float
    grand_total: float
    lines: list[QuotationLineRead]

    model_config = ConfigDict(from_attributes=True)


class QuotationConvertRead(BaseModel):
    quotation_id: int
    sales_order_id: int


class InvoiceLineCreate(BaseModel):
    item_id: int
    qty: float = Field(gt=0)
    unit_price: float = Field(ge=0)


class InvoiceCreate(BaseModel):
    party_id: int
    sales_order_id: int | None = None
    invoice_date: date
    lines: list[InvoiceLineCreate] = Field(min_length=1)


class InvoiceUpdate(BaseModel):
    invoice_date: date
    party_id: int | None = None
    lines: list[InvoiceLineCreate] | None = Field(default=None, min_length=1)


class InvoiceFromSalesOrderLineCreate(BaseModel):
    order_line_id: int
    qty: float = Field(gt=0)


class InvoiceFromSalesOrderCreate(BaseModel):
    sales_order_id: int
    invoice_date: date
    lines: list[InvoiceFromSalesOrderLineCreate] = Field(default_factory=list)


class DeliveryFromSalesOrderLineCreate(BaseModel):
    order_line_id: int
    qty: float = Field(gt=0)


class DeliveryFromSalesOrderCreate(BaseModel):
    sales_order_id: int
    delivery_date: date
    lines: list[DeliveryFromSalesOrderLineCreate] = Field(default_factory=list)


class DeliveryNoteLineRead(BaseModel):
    id: int
    sales_order_line_id: int
    item_id: int
    qty: float

    model_config = ConfigDict(from_attributes=True)


class DeliveryNoteRead(BaseModel):
    id: int
    party_id: int
    sales_order_id: int
    delivery_date: date
    status: DeliveryStatus
    lines: list[DeliveryNoteLineRead]

    model_config = ConfigDict(from_attributes=True)


class InvoiceLineRead(BaseModel):
    id: int
    item_id: int
    qty: float
    unit_price: float
    tax_rate: float
    line_total: float

    model_config = ConfigDict(from_attributes=True)


class InvoiceRead(BaseModel):
    id: int
    party_id: int
    sales_order_id: int | None
    invoice_date: date
    due_date: date
    status: InvoiceStatus
    subtotal: float
    tax_total: float
    grand_total: float
    lines: list[InvoiceLineRead]

    model_config = ConfigDict(from_attributes=True)


class SalesReturnLineCreate(BaseModel):
    invoice_line_id: int
    qty: float = Field(gt=0)


class SalesReturnCreate(BaseModel):
    invoice_id: int
    return_date: date
    lines: list[SalesReturnLineCreate] = Field(min_length=1)


class SalesReturnLineRead(BaseModel):
    id: int
    invoice_line_id: int
    item_id: int
    qty: float
    unit_price: float
    tax_rate: float
    line_total: float

    model_config = ConfigDict(from_attributes=True)


class SalesReturnRead(BaseModel):
    id: int
    party_id: int
    invoice_id: int
    return_date: date
    status: SalesReturnStatus
    subtotal: float
    tax_total: float
    grand_total: float
    lines: list[SalesReturnLineRead]

    model_config = ConfigDict(from_attributes=True)


class PurchaseBillLineCreate(BaseModel):
    item_id: int
    qty: float = Field(gt=0)
    unit_price: float = Field(ge=0)


class PurchaseBillCreate(BaseModel):
    party_id: int
    bill_date: date
    lines: list[PurchaseBillLineCreate] = Field(min_length=1)


class PurchaseBillLineRead(BaseModel):
    id: int
    item_id: int
    qty: float
    unit_price: float
    tax_rate: float
    line_total: float

    model_config = ConfigDict(from_attributes=True)


class PurchaseBillRead(BaseModel):
    id: int
    party_id: int
    bill_date: date
    due_date: date
    status: InvoiceStatus
    subtotal: float
    tax_total: float
    grand_total: float
    lines: list[PurchaseBillLineRead]

    model_config = ConfigDict(from_attributes=True)


class PurchaseReturnLineCreate(BaseModel):
    purchase_bill_line_id: int
    qty: float = Field(gt=0)


class PurchaseReturnCreate(BaseModel):
    purchase_bill_id: int
    return_date: date
    lines: list[PurchaseReturnLineCreate] = Field(min_length=1)


class PurchaseReturnLineRead(BaseModel):
    id: int
    purchase_bill_line_id: int
    item_id: int
    qty: float
    unit_price: float
    tax_rate: float
    line_total: float

    model_config = ConfigDict(from_attributes=True)


class PurchaseReturnRead(BaseModel):
    id: int
    party_id: int
    purchase_bill_id: int
    return_date: date
    status: PurchaseReturnStatus
    subtotal: float
    tax_total: float
    grand_total: float
    lines: list[PurchaseReturnLineRead]

    model_config = ConfigDict(from_attributes=True)


class StockMovementCreate(BaseModel):
    item_id: int
    movement_type: MovementType
    qty: float = Field(gt=0)
    reason: str = ""
    reference: str = ""


class StockMovementRead(BaseModel):
    id: int
    item_id: int
    movement_type: MovementType
    qty: float
    reason: str
    reference: str

    model_config = ConfigDict(from_attributes=True)


class PaymentAllocationCreate(BaseModel):
    invoice_id: int
    allocated_amount: float = Field(gt=0)


class PaymentCreate(BaseModel):
    party_id: int
    payment_type: PaymentType
    amount: float = Field(gt=0)
    payment_date: date
    payment_mode: str = "cash"
    reference: str = ""
    allocations: list[PaymentAllocationCreate] = Field(default_factory=list)
    bill_allocations: list["PaymentBillAllocationCreate"] = Field(default_factory=list)


class PaymentAllocationRead(BaseModel):
    id: int
    invoice_id: int
    allocated_amount: float

    model_config = ConfigDict(from_attributes=True)


class PaymentBillAllocationCreate(BaseModel):
    purchase_bill_id: int
    allocated_amount: float = Field(gt=0)


class PaymentBillAllocationRead(BaseModel):
    id: int
    purchase_bill_id: int
    allocated_amount: float

    model_config = ConfigDict(from_attributes=True)


class PaymentRead(BaseModel):
    id: int
    party_id: int
    payment_type: PaymentType
    amount: float
    payment_date: date
    payment_mode: str
    reference: str
    unapplied_amount: float
    allocations: list[PaymentAllocationRead]
    bill_allocations: list[PaymentBillAllocationRead]

    model_config = ConfigDict(from_attributes=True)


class PartyBalanceRead(BaseModel):
    party_id: int
    total_invoiced: float
    total_received: float
    outstanding: float


class PartyPayableBalanceRead(BaseModel):
    party_id: int
    total_billed: float
    total_paid: float
    payable_outstanding: float


class FinancialPeriodCreate(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    start_date: date
    end_date: date


class FinancialPeriodRead(BaseModel):
    id: int
    name: str
    start_date: date
    end_date: date
    status: FinancialPeriodStatus
    reopen_reason: str | None = None

    model_config = ConfigDict(from_attributes=True)


class FinancialPeriodReopenRequest(BaseModel):
    reason: str = Field(min_length=3, max_length=250)


class AccountRead(BaseModel):
    id: int
    code: str
    name: str
    account_type: AccountType

    model_config = ConfigDict(from_attributes=True)


class JournalLineRead(BaseModel):
    id: int
    account_id: int
    debit: float
    credit: float
    account: AccountRead

    model_config = ConfigDict(from_attributes=True)


class JournalEntryRead(BaseModel):
    id: int
    entry_date: date
    source_type: str
    source_id: int
    narration: str
    lines: list[JournalLineRead]

    model_config = ConfigDict(from_attributes=True)


class AgingRow(BaseModel):
    party_id: int
    party_name: str
    doc_id: int
    doc_date: date
    due_date: date
    outstanding: float
    overdue_days: int
    bucket: str


class AgingSummary(BaseModel):
    total_outstanding: float
    bucket_totals: dict[str, float]


class AgingReportRead(BaseModel):
    as_of_date: date
    bucket_edges: list[int]
    rows: list[AgingRow]
    summary: AgingSummary


class TrialBalanceRow(BaseModel):
    account_id: int
    account_code: str
    account_name: str
    total_debit: float
    total_credit: float
    net_debit: float
    net_credit: float


class TrialBalanceSummary(BaseModel):
    total_debit: float
    total_credit: float
    total_net_debit: float
    total_net_credit: float


class TrialBalanceReportRead(BaseModel):
    from_date: date
    to_date: date
    rows: list[TrialBalanceRow]
    summary: TrialBalanceSummary


class ProfitLossRow(BaseModel):
    account_id: int
    account_code: str
    account_name: str
    section: str
    amount: float


class ProfitLossSummary(BaseModel):
    total_income: float
    total_expense: float
    net_profit: float


class ProfitLossReportRead(BaseModel):
    from_date: date
    to_date: date
    rows: list[ProfitLossRow]
    summary: ProfitLossSummary


class GeneralLedgerLineRead(BaseModel):
    entry_id: int
    entry_date: date
    source_type: str
    source_id: int
    narration: str
    debit: float
    credit: float
    running_balance: float


class GeneralLedgerReportRead(BaseModel):
    account_id: int
    account_code: str
    account_name: str
    from_date: date
    to_date: date
    opening_balance: float
    total_debit: float
    total_credit: float
    closing_balance: float
    lines: list[GeneralLedgerLineRead]


class PartyStatementRow(BaseModel):
    tx_date: date
    doc_type: str
    doc_id: int
    debit: float
    credit: float
    balance_after: float


class PartyStatementReportRead(BaseModel):
    party_id: int
    party_name: str
    from_date: date
    to_date: date
    opening_balance: float
    closing_balance: float
    rows: list[PartyStatementRow]


class UnappliedAdvanceRow(BaseModel):
    payment_id: int
    party_id: int
    party_name: str
    payment_date: date
    payment_type: PaymentType
    amount: float
    unapplied_amount: float


class UnappliedAdvancesReportRead(BaseModel):
    party_type: str
    rows: list[UnappliedAdvanceRow]
    total_unapplied: float


class LoginRequest(BaseModel):
    username: str = Field(min_length=1, max_length=100)
    password: str = Field(min_length=1, max_length=100)


class LoginResponse(BaseModel):
    access_token: str
    token_type: str
    username: str
    role: str
    full_name: str


class CompanyProfileUpdate(BaseModel):
    company_name: str = Field(min_length=1, max_length=200)
    company_tax_id: str = Field(default="", max_length=100)
    company_address: str = Field(default="", max_length=300)
    company_signature_image_data: str = Field(default="")


class CompanyProfileRead(BaseModel):
    id: int
    company_name: str
    company_tax_id: str
    company_address: str
    company_signature_image_data: str

    model_config = ConfigDict(from_attributes=True)
