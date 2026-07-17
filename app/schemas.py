from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, Field

from app.models import (
    AccountType,
    InvoiceStatus,
    LedgerEntryStatus,
    LedgerVoucherType,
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
    invoice_number: str | None = None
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


class PurchaseReturnModuleLineCreate(BaseModel):
    purchase_bill_line_id: int
    qty: float = Field(gt=0)


class PurchaseReturnModuleLineRead(BaseModel):
    purchase_bill_line_id: int
    item_id: int
    item_name: str
    purchased_qty: float
    returned_qty: float
    qty: float
    unit_price: float
    tax_rate: float
    line_total: float


class PurchaseReturnModuleCreate(BaseModel):
    purchase_bill_id: int
    party_id: int
    return_date: date
    reason: str = Field(default="", max_length=200)
    remarks: str = Field(default="", max_length=1000)
    status: str = Field(default="pending", max_length=30)
    created_by: str = Field(default="system", max_length=120)
    lines: list[PurchaseReturnModuleLineCreate] = Field(min_length=1)


class PurchaseReturnModuleUpdate(BaseModel):
    purchase_bill_id: int | None = None
    party_id: int | None = None
    return_date: date | None = None
    reason: str | None = Field(default=None, max_length=200)
    remarks: str | None = Field(default=None, max_length=1000)
    status: str | None = Field(default=None, max_length=30)
    updated_by: str = Field(default="system", max_length=120)
    lines: list[PurchaseReturnModuleLineCreate] | None = Field(default=None, min_length=1)


class PurchaseReturnAuditEventRead(BaseModel):
    event: str
    actor: str
    occurred_at: datetime
    details: str = ""


class PurchaseReturnWorkflowRead(BaseModel):
    stock_reversed: bool = False
    supplier_credit_created: bool = False
    supplier_credit_payment_id: int | None = None
    ledger_posted: bool = False
    ledger_entry_ids: list[int] = Field(default_factory=list)


class PurchaseReturnModuleRead(BaseModel):
    id: int
    return_number: str
    purchase_bill_id: int
    bill_number: str
    party_id: int
    supplier: str
    return_date: date
    reason: str
    remarks: str
    return_amount: float
    status: str
    created_by: str
    created_at: datetime
    updated_by: str | None = None
    updated_at: datetime | None = None
    lines: list[PurchaseReturnModuleLineRead] = Field(default_factory=list)
    history: list[PurchaseReturnAuditEventRead] = Field(default_factory=list)
    notes: list[str] = Field(default_factory=list)
    workflow: PurchaseReturnWorkflowRead = Field(default_factory=PurchaseReturnWorkflowRead)


class PurchaseReturnModuleListResponse(BaseModel):
    items: list[PurchaseReturnModuleRead]
    total: int
    page: int
    page_size: int


class PurchaseReturnSummaryRead(BaseModel):
    total_returns: int
    pending_returns: int
    approved_returns: int
    credited_returns: int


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


class PaymentModuleCreate(BaseModel):
    party_id: int
    payment_type: PaymentType
    amount: float = Field(gt=0)
    payment_date: date
    payment_method: str = Field(min_length=2, max_length=50)
    reference_number: str = Field(default="", max_length=100)
    remarks: str = Field(default="", max_length=500)
    status: str = Field(default="pending", max_length=30)
    created_by: str = Field(default="system", max_length=120)


class PaymentModuleUpdate(BaseModel):
    party_id: int | None = None
    payment_type: PaymentType | None = None
    amount: float | None = Field(default=None, gt=0)
    payment_date: date | None = None
    payment_method: str | None = Field(default=None, min_length=2, max_length=50)
    reference_number: str | None = Field(default=None, max_length=100)
    remarks: str | None = Field(default=None, max_length=500)
    status: str | None = Field(default=None, max_length=30)
    updated_by: str = Field(default="system", max_length=120)


class PaymentAllocationOverviewRead(BaseModel):
    allocation_type: str
    document_id: int
    document_label: str
    allocated_amount: float


class PaymentHistoryEventRead(BaseModel):
    event: str
    actor: str
    occurred_at: datetime
    details: str = ""


class PaymentNoteRead(BaseModel):
    title: str
    body: str
    created_by: str
    created_at: datetime


class PaymentModuleRead(BaseModel):
    id: int
    payment_number: str
    payment_date: date
    party_id: int
    party_name: str
    party_type: str
    payment_type: PaymentType
    payment_method: str
    reference_number: str
    amount: float
    status: str
    remarks: str
    created_by: str
    created_at: datetime
    updated_by: str | None = None
    updated_at: datetime | None = None
    allocations: list[PaymentAllocationOverviewRead] = Field(default_factory=list)
    total_allocated: float = 0.0
    unapplied_amount: float = 0.0
    history_events: list[PaymentHistoryEventRead] = Field(default_factory=list)
    notes: list[PaymentNoteRead] = Field(default_factory=list)


class PaymentModuleListResponse(BaseModel):
    items: list[PaymentModuleRead]
    total: int
    page: int
    page_size: int


class PaymentSummaryRead(BaseModel):
    total_receipts: float
    total_payments: float
    pending_payments: int
    todays_transactions: int


class LedgerEntryCreate(BaseModel):
    transaction_date: date
    posting_date: date | None = None
    account_id: int | None = None
    account_name: str = Field(default="", max_length=160)
    description: str = Field(default="", max_length=1000)
    debit: float = Field(default=0.0, ge=0)
    credit: float = Field(default=0.0, ge=0)
    reference: str = Field(default="", max_length=120)
    voucher_type: LedgerVoucherType = LedgerVoucherType.MANUAL
    status: LedgerEntryStatus = LedgerEntryStatus.POSTED
    created_by: str = Field(default="system", max_length=120)


class LedgerEntryUpdate(BaseModel):
    transaction_date: date | None = None
    posting_date: date | None = None
    account_id: int | None = None
    account_name: str | None = Field(default=None, max_length=160)
    description: str | None = Field(default=None, max_length=1000)
    debit: float | None = Field(default=None, ge=0)
    credit: float | None = Field(default=None, ge=0)
    reference: str | None = Field(default=None, max_length=120)
    voucher_type: LedgerVoucherType | None = None
    status: LedgerEntryStatus | None = None
    updated_by: str = Field(default="system", max_length=120)


class LedgerAuditEventRead(BaseModel):
    event: str
    actor: str
    occurred_at: datetime
    details: str = ""


class LedgerEntryRead(BaseModel):
    id: int
    voucher_number: str
    transaction_date: date
    posting_date: date
    account_id: int | None = None
    account: str
    description: str
    debit: float
    credit: float
    balance: float
    reference: str
    voucher_type: LedgerVoucherType
    status: LedgerEntryStatus
    created_by: str
    created_at: datetime
    updated_by: str | None = None
    updated_at: datetime | None = None
    journal_entries: list[str] = Field(default_factory=list)
    related_transactions: list[str] = Field(default_factory=list)
    audit_trail: list[LedgerAuditEventRead] = Field(default_factory=list)


class LedgerEntryListResponse(BaseModel):
    items: list[LedgerEntryRead]
    total: int
    page: int
    page_size: int


class LedgerSummaryRead(BaseModel):
    total_debit: float
    total_credit: float
    balance: float
    todays_entries: int


class DeliveryModuleLineCreate(BaseModel):
    item_id: int
    sales_order_line_id: int | None = None
    qty: float = Field(gt=0)
    unit_price: float = Field(ge=0)


class DeliveryModuleLineRead(BaseModel):
    item_id: int
    item_name: str
    sales_order_line_id: int | None = None
    qty: float
    unit_price: float
    tax_rate: float
    line_total: float


class DeliveryModuleCreate(BaseModel):
    party_id: int
    sales_order_id: int
    dispatch_date: date
    expected_delivery_date: date
    delivered_date: date | None = None
    delivery_address: str = Field(default="", max_length=2000)
    carrier: str = Field(default="", max_length=120)
    vehicle_number: str = Field(default="", max_length=80)
    tracking_number: str = Field(default="", max_length=120)
    remarks: str = Field(default="", max_length=1000)
    status: str = Field(default="draft", max_length=30)
    created_by: str = Field(default="system", max_length=120)
    lines: list[DeliveryModuleLineCreate] = Field(min_length=1)


class DeliveryModuleUpdate(BaseModel):
    party_id: int | None = None
    sales_order_id: int | None = None
    dispatch_date: date | None = None
    expected_delivery_date: date | None = None
    delivered_date: date | None = None
    delivery_address: str | None = Field(default=None, max_length=2000)
    carrier: str | None = Field(default=None, max_length=120)
    vehicle_number: str | None = Field(default=None, max_length=80)
    tracking_number: str | None = Field(default=None, max_length=120)
    remarks: str | None = Field(default=None, max_length=1000)
    status: str | None = Field(default=None, max_length=30)
    updated_by: str = Field(default="system", max_length=120)
    lines: list[DeliveryModuleLineCreate] | None = Field(default=None, min_length=1)


class DeliveryAuditEventRead(BaseModel):
    event: str
    actor: str
    occurred_at: datetime
    details: str = ""


class DeliveryModuleRead(BaseModel):
    id: int
    delivery_number: str
    party_id: int
    sales_order_id: int
    sales_order_number: str
    customer: str
    dispatch_date: date
    expected_delivery_date: date
    delivered_date: date | None = None
    delivery_status: str
    carrier: str
    vehicle_number: str
    tracking_number: str
    delivery_address: str
    remarks: str
    created_by: str
    created_at: datetime
    updated_by: str | None = None
    updated_at: datetime | None = None
    lines: list[DeliveryModuleLineRead] = Field(default_factory=list)
    history: list[DeliveryAuditEventRead] = Field(default_factory=list)


class DeliveryModuleListResponse(BaseModel):
    items: list[DeliveryModuleRead]
    total: int
    page: int
    page_size: int


class DeliverySummaryRead(BaseModel):
    total_deliveries: int
    pending_dispatch: int
    in_transit: int
    delivered: int


class SalesReturnModuleLineCreate(BaseModel):
    invoice_line_id: int
    qty: float = Field(gt=0)


class SalesReturnModuleLineRead(BaseModel):
    invoice_line_id: int
    item_id: int
    item_name: str
    sold_qty: float
    returned_qty: float
    qty: float
    unit_price: float
    tax_rate: float
    line_total: float


class SalesReturnModuleCreate(BaseModel):
    invoice_id: int
    party_id: int
    return_date: date
    reason: str = Field(default="", max_length=200)
    remarks: str = Field(default="", max_length=1000)
    status: str = Field(default="pending", max_length=30)
    created_by: str = Field(default="system", max_length=120)
    lines: list[SalesReturnModuleLineCreate] = Field(min_length=1)


class SalesReturnModuleUpdate(BaseModel):
    invoice_id: int | None = None
    party_id: int | None = None
    return_date: date | None = None
    reason: str | None = Field(default=None, max_length=200)
    remarks: str | None = Field(default=None, max_length=1000)
    status: str | None = Field(default=None, max_length=30)
    updated_by: str = Field(default="system", max_length=120)
    lines: list[SalesReturnModuleLineCreate] | None = Field(default=None, min_length=1)


class SalesReturnAuditEventRead(BaseModel):
    event: str
    actor: str
    occurred_at: datetime
    details: str = ""


class SalesReturnWorkflowRead(BaseModel):
    stock_reversed: bool = False
    refund_processed: bool = False
    refund_payment_id: int | None = None
    ledger_posted: bool = False
    ledger_entry_ids: list[int] = Field(default_factory=list)


class SalesReturnModuleRead(BaseModel):
    id: int
    return_number: str
    invoice_id: int
    invoice_number: str
    party_id: int
    customer: str
    return_date: date
    reason: str
    remarks: str
    refund_amount: float
    status: str
    created_by: str
    created_at: datetime
    updated_by: str | None = None
    updated_at: datetime | None = None
    lines: list[SalesReturnModuleLineRead] = Field(default_factory=list)
    history: list[SalesReturnAuditEventRead] = Field(default_factory=list)
    notes: list[str] = Field(default_factory=list)
    workflow: SalesReturnWorkflowRead = Field(default_factory=SalesReturnWorkflowRead)


class SalesReturnModuleListResponse(BaseModel):
    items: list[SalesReturnModuleRead]
    total: int
    page: int
    page_size: int


class SalesReturnSummaryRead(BaseModel):
    total_returns: int
    pending_returns: int
    approved_returns: int
    refunded_returns: int


class SalesOrderModuleLineCreate(BaseModel):
    item_id: int
    qty: float = Field(gt=0)
    unit_price: float = Field(ge=0)


class SalesOrderModuleLineRead(BaseModel):
    item_id: int
    item_name: str
    qty: float
    unit_price: float
    tax_rate: float
    line_total: float


class SalesOrderModuleCreate(BaseModel):
    party_id: int
    order_date: date
    expected_delivery_date: date
    sales_person: str = Field(default="", max_length=120)
    discount_amount: float = Field(default=0.0, ge=0)
    shipping_amount: float = Field(default=0.0, ge=0)
    terms_conditions: str = Field(default="", max_length=2000)
    remarks: str = Field(default="", max_length=1000)
    status: str = Field(default="draft", max_length=30)
    created_by: str = Field(default="system", max_length=120)
    lines: list[SalesOrderModuleLineCreate] = Field(min_length=1)


class SalesOrderModuleUpdate(BaseModel):
    party_id: int | None = None
    order_date: date | None = None
    expected_delivery_date: date | None = None
    sales_person: str | None = Field(default=None, max_length=120)
    discount_amount: float | None = Field(default=None, ge=0)
    shipping_amount: float | None = Field(default=None, ge=0)
    terms_conditions: str | None = Field(default=None, max_length=2000)
    remarks: str | None = Field(default=None, max_length=1000)
    status: str | None = Field(default=None, max_length=30)
    updated_by: str = Field(default="system", max_length=120)
    lines: list[SalesOrderModuleLineCreate] | None = Field(default=None, min_length=1)


class SalesOrderAuditEventRead(BaseModel):
    event: str
    actor: str
    occurred_at: datetime
    details: str = ""


class SalesOrderModuleRead(BaseModel):
    id: int
    order_number: str
    party_id: int
    customer: str
    order_date: date
    expected_delivery_date: date
    sales_person: str
    subtotal: float
    tax_total: float
    discount_amount: float
    shipping_amount: float
    total_amount: float
    status: str
    terms_conditions: str
    remarks: str
    created_by: str
    created_at: datetime
    updated_by: str | None = None
    updated_at: datetime | None = None
    lines: list[SalesOrderModuleLineRead] = Field(default_factory=list)
    history: list[SalesOrderAuditEventRead] = Field(default_factory=list)


class SalesOrderModuleListResponse(BaseModel):
    items: list[SalesOrderModuleRead]
    total: int
    page: int
    page_size: int


class SalesOrderSummaryRead(BaseModel):
    total_orders: int
    pending_orders: int
    confirmed_orders: int
    completed_orders: int


class QuotationModuleLineCreate(BaseModel):
    item_id: int
    qty: float = Field(gt=0)
    unit_price: float = Field(ge=0)


class QuotationModuleLineRead(BaseModel):
    item_id: int
    item_name: str
    qty: float
    unit_price: float
    tax_rate: float
    line_total: float


class QuotationModuleCreate(BaseModel):
    party_id: int
    quote_date: date
    expiry_date: date
    sales_person: str = Field(default="", max_length=120)
    discount_amount: float = Field(default=0.0, ge=0)
    shipping_amount: float = Field(default=0.0, ge=0)
    terms_conditions: str = Field(default="", max_length=2000)
    remarks: str = Field(default="", max_length=1000)
    status: str = Field(default="draft", max_length=30)
    created_by: str = Field(default="system", max_length=120)
    lines: list[QuotationModuleLineCreate] = Field(min_length=1)


class QuotationModuleUpdate(BaseModel):
    party_id: int | None = None
    quote_date: date | None = None
    expiry_date: date | None = None
    sales_person: str | None = Field(default=None, max_length=120)
    discount_amount: float | None = Field(default=None, ge=0)
    shipping_amount: float | None = Field(default=None, ge=0)
    terms_conditions: str | None = Field(default=None, max_length=2000)
    remarks: str | None = Field(default=None, max_length=1000)
    status: str | None = Field(default=None, max_length=30)
    updated_by: str = Field(default="system", max_length=120)
    lines: list[QuotationModuleLineCreate] | None = Field(default=None, min_length=1)


class QuotationAuditEventRead(BaseModel):
    event: str
    actor: str
    occurred_at: datetime
    details: str = ""


class QuotationModuleRead(BaseModel):
    id: int
    quotation_number: str
    party_id: int
    customer: str
    quote_date: date
    expiry_date: date
    sales_person: str
    subtotal: float
    tax_total: float
    discount_amount: float
    shipping_amount: float
    total_amount: float
    status: str
    terms_conditions: str
    remarks: str
    created_by: str
    created_at: datetime
    updated_by: str | None = None
    updated_at: datetime | None = None
    lines: list[QuotationModuleLineRead] = Field(default_factory=list)
    history: list[QuotationAuditEventRead] = Field(default_factory=list)
    notes: list[str] = Field(default_factory=list)


class QuotationModuleListResponse(BaseModel):
    items: list[QuotationModuleRead]
    total: int
    page: int
    page_size: int


class QuotationSummaryRead(BaseModel):
    total_quotations: int
    draft_quotations: int
    accepted_quotations: int
    expired_quotations: int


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


class GeneralSettingsRead(BaseModel):
    financial_year: str = ""
    currency: str = "INR"
    language: str = "en"
    timezone: str = "Asia/Kolkata"
    branch_management_enabled: bool = False


class CompanySettingsRead(BaseModel):
    company_name: str = "NewApp Accounting"
    company_tax_id: str = ""
    company_address: str = ""
    branches: list[dict] = Field(default_factory=list)


class SalesSettingsRead(BaseModel):
    invoice_number_format: str = "INV-{YYYYMMDD}-{SEQ}"
    quotation_number_format: str = "QT-{YYYYMMDD}-{SEQ}"
    sales_order_number_format: str = "SO-{YYYYMMDD}-{SEQ}"
    delivery_number_format: str = "DN-{YYYYMMDD}-{SEQ}"
    default_tax: float = 0.0
    default_discount: float = 0.0


class PurchaseSettingsRead(BaseModel):
    purchase_bill_number_format: str = "PB-{YYYYMMDD}-{SEQ}"
    purchase_return_number_format: str = "PR-{YYYYMMDD}-{SEQ}"
    default_supplier_terms: str = ""


class InventorySettingsRead(BaseModel):
    negative_stock_allowed: bool = False
    default_warehouse: str = "Main"
    default_unit: str = "pcs"
    stock_valuation_method: str = "weighted_average"
    reorder_notifications: bool = True


class AccountingSettingsRead(BaseModel):
    ledger_settings: str = "standard"
    journal_settings: str = "double_entry"
    fiscal_year: str = ""
    default_accounts: dict = Field(default_factory=dict)
    rounding_rules: str = "nearest_0.01"


class TaxSettingsRead(BaseModel):
    gst_enabled: bool = True
    vat_enabled: bool = False
    tax_groups: list[dict] = Field(default_factory=list)
    tax_percentages: list[float] = Field(default_factory=lambda: [0.0, 5.0, 12.0, 18.0])
    tax_registration: str = ""


class PaymentSettingsRead(BaseModel):
    payment_methods: list[str] = Field(default_factory=lambda: ["cash", "bank_transfer", "upi"])
    default_payment_terms: str = "Due on receipt"
    bank_accounts: list[str] = Field(default_factory=list)
    upi_ids: list[str] = Field(default_factory=list)
    cash_accounts: list[str] = Field(default_factory=lambda: ["Main Cash"])


class EmailSettingsRead(BaseModel):
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    sender_email: str = ""
    template_group: str = "default"
    notifications_enabled: bool = False


class SecuritySettingsRead(BaseModel):
    password_policy: str = "strong"
    min_password_length: int = 8
    session_timeout_minutes: int = 30
    two_factor_placeholder_enabled: bool = False


class UsersPermissionsSettingsRead(BaseModel):
    manage_users_url: str = "/users"
    manage_roles_url: str = "/roles"
    permissions_url: str = "/permissions"


class BackupSettingsRead(BaseModel):
    last_backup_at: datetime | None = None
    last_backup_by: str | None = None
    auto_backup_enabled: bool = False
    export_format: str = "json"


class AuditSettingsRead(BaseModel):
    system_logs_enabled: bool = True
    activity_logs_enabled: bool = True
    change_history_enabled: bool = True


class SettingsAuditEventRead(BaseModel):
    section: str
    action: str
    actor: str
    details: str
    occurred_at: datetime


class EnterpriseSettingsRead(BaseModel):
    id: int
    general: GeneralSettingsRead
    company: CompanySettingsRead
    sales: SalesSettingsRead
    purchase: PurchaseSettingsRead
    inventory: InventorySettingsRead
    accounting: AccountingSettingsRead
    tax: TaxSettingsRead
    payment: PaymentSettingsRead
    email: EmailSettingsRead
    security: SecuritySettingsRead
    users_permissions: UsersPermissionsSettingsRead
    backup: BackupSettingsRead
    audit: AuditSettingsRead
    created_by: str
    created_at: datetime
    updated_by: str | None = None
    updated_at: datetime | None = None
    history: list[SettingsAuditEventRead] = Field(default_factory=list)


class EnterpriseSettingsUpdate(BaseModel):
    general: GeneralSettingsRead | None = None
    company: CompanySettingsRead | None = None
    sales: SalesSettingsRead | None = None
    purchase: PurchaseSettingsRead | None = None
    inventory: InventorySettingsRead | None = None
    accounting: AccountingSettingsRead | None = None
    tax: TaxSettingsRead | None = None
    payment: PaymentSettingsRead | None = None
    email: EmailSettingsRead | None = None
    security: SecuritySettingsRead | None = None
    users_permissions: UsersPermissionsSettingsRead | None = None
    backup: BackupSettingsRead | None = None
    audit: AuditSettingsRead | None = None
    updated_by: str = Field(default="system", max_length=120)


class SettingsBackupRequest(BaseModel):
    requested_by: str = Field(default="system", max_length=120)


class SettingsRestoreRequest(BaseModel):
    requested_by: str = Field(default="system", max_length=120)
    backup_file_name: str = Field(min_length=1, max_length=250)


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
