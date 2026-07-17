from datetime import date, datetime, timezone
from enum import Enum

from sqlalchemy import Date, DateTime, Enum as SQLEnum, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base


class PartyType(str, Enum):
    CUSTOMER = "customer"
    SUPPLIER = "supplier"
    BOTH = "both"


class SalesOrderStatus(str, Enum):
    DRAFT = "draft"
    CONFIRMED = "confirmed"
    PARTIALLY_FULFILLED = "partially_fulfilled"
    COMPLETED = "completed"
    CANCELED = "canceled"


class InvoiceStatus(str, Enum):
    DRAFT = "draft"
    POSTED = "posted"
    CANCELED = "canceled"


class QuotationStatus(str, Enum):
    DRAFT = "draft"
    APPROVED = "approved"
    CONVERTED = "converted"
    EXPIRED = "expired"
    CANCELED = "canceled"


class DeliveryStatus(str, Enum):
    DRAFT = "draft"
    POSTED = "posted"
    CANCELED = "canceled"


class SalesReturnStatus(str, Enum):
    DRAFT = "draft"
    POSTED = "posted"
    CANCELED = "canceled"


class PurchaseReturnStatus(str, Enum):
    DRAFT = "draft"
    POSTED = "posted"
    CANCELED = "canceled"


class PaymentType(str, Enum):
    RECEIPT = "receipt"
    PAYMENT = "payment"


class MovementType(str, Enum):
    IN = "in"
    OUT = "out"
    ADJUSTMENT = "adjustment"


class AccountType(str, Enum):
    ASSET = "asset"
    LIABILITY = "liability"
    EQUITY = "equity"
    INCOME = "income"
    EXPENSE = "expense"


class FinancialPeriodStatus(str, Enum):
    OPEN = "open"
    CLOSED = "closed"


class CompanyProfile(Base):
    __tablename__ = "company_profile"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    company_name: Mapped[str] = mapped_column(String(200), default="NewApp Accounting")
    company_tax_id: Mapped[str | None] = mapped_column(String(100), nullable=True)
    company_address: Mapped[str | None] = mapped_column(String(300), nullable=True)
    company_signature_image_data: Mapped[str | None] = mapped_column(Text, nullable=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))


class Party(Base):
    __tablename__ = "parties"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    # Basic
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    party_type: Mapped[PartyType] = mapped_column(SQLEnum(PartyType), nullable=False)
    # Contact
    phone: Mapped[str | None] = mapped_column(String(20), nullable=True)
    email: Mapped[str | None] = mapped_column(String(120), nullable=True)
    # Address
    billing_address: Mapped[str | None] = mapped_column(Text, nullable=True)
    shipping_address: Mapped[str | None] = mapped_column(Text, nullable=True)
    city: Mapped[str | None] = mapped_column(String(80), nullable=True)
    state: Mapped[str | None] = mapped_column(String(80), nullable=True)
    country: Mapped[str | None] = mapped_column(String(80), nullable=True)
    pincode: Mapped[str | None] = mapped_column(String(15), nullable=True)
    # Tax
    tax_id: Mapped[str | None] = mapped_column(String(100), nullable=True)
    pan: Mapped[str | None] = mapped_column(String(20), nullable=True)
    # Financial
    credit_limit: Mapped[float] = mapped_column(Float, default=0.0)
    payment_terms_days: Mapped[int] = mapped_column(Integer, default=0)
    opening_balance: Mapped[float] = mapped_column(Float, default=0.0)
    # Notes
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc)
    )

class Item(Base):
    __tablename__ = "items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    sku: Mapped[str] = mapped_column(String(100), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    uom: Mapped[str] = mapped_column(String(50), default="pcs")
    sales_price: Mapped[float] = mapped_column(Float, default=0.0)
    purchase_price: Mapped[float] = mapped_column(Float, default=0.0)
    tax_rate: Mapped[float] = mapped_column(Float, default=0.0)
    stock_qty: Mapped[float] = mapped_column(Float, default=0.0)
    reorder_level: Mapped[float] = mapped_column(Float, default=0.0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))


class SalesOrder(Base):
    __tablename__ = "sales_orders"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    party_id: Mapped[int] = mapped_column(ForeignKey("parties.id"), nullable=False)
    order_date: Mapped[date] = mapped_column(Date, default=date.today)
    status: Mapped[SalesOrderStatus] = mapped_column(SQLEnum(SalesOrderStatus), default=SalesOrderStatus.DRAFT)
    subtotal: Mapped[float] = mapped_column(Float, default=0.0)
    tax_total: Mapped[float] = mapped_column(Float, default=0.0)
    grand_total: Mapped[float] = mapped_column(Float, default=0.0)

    party: Mapped[Party] = relationship("Party")
    lines: Mapped[list["SalesOrderLine"]] = relationship(
        "SalesOrderLine", cascade="all, delete-orphan", back_populates="order"
    )


class SalesOrderLine(Base):
    __tablename__ = "sales_order_lines"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    order_id: Mapped[int] = mapped_column(ForeignKey("sales_orders.id"), nullable=False)
    item_id: Mapped[int] = mapped_column(ForeignKey("items.id"), nullable=False)
    qty: Mapped[float] = mapped_column(Float, nullable=False)
    unit_price: Mapped[float] = mapped_column(Float, nullable=False)
    tax_rate: Mapped[float] = mapped_column(Float, default=0.0)
    line_total: Mapped[float] = mapped_column(Float, default=0.0)

    order: Mapped[SalesOrder] = relationship("SalesOrder", back_populates="lines")
    item: Mapped[Item] = relationship("Item")


class Quotation(Base):
    __tablename__ = "quotations"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    party_id: Mapped[int] = mapped_column(ForeignKey("parties.id"), nullable=False)
    quote_date: Mapped[date] = mapped_column(Date, default=date.today)
    status: Mapped[QuotationStatus] = mapped_column(SQLEnum(QuotationStatus), default=QuotationStatus.APPROVED)
    subtotal: Mapped[float] = mapped_column(Float, default=0.0)
    tax_total: Mapped[float] = mapped_column(Float, default=0.0)
    grand_total: Mapped[float] = mapped_column(Float, default=0.0)

    party: Mapped[Party] = relationship("Party")
    lines: Mapped[list["QuotationLine"]] = relationship(
        "QuotationLine", cascade="all, delete-orphan", back_populates="quotation"
    )


class QuotationLine(Base):
    __tablename__ = "quotation_lines"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    quotation_id: Mapped[int] = mapped_column(ForeignKey("quotations.id"), nullable=False)
    item_id: Mapped[int] = mapped_column(ForeignKey("items.id"), nullable=False)
    qty: Mapped[float] = mapped_column(Float, nullable=False)
    unit_price: Mapped[float] = mapped_column(Float, nullable=False)
    tax_rate: Mapped[float] = mapped_column(Float, default=0.0)
    line_total: Mapped[float] = mapped_column(Float, default=0.0)

    quotation: Mapped[Quotation] = relationship("Quotation", back_populates="lines")
    item: Mapped[Item] = relationship("Item")


class Invoice(Base):
    __tablename__ = "invoices"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    party_id: Mapped[int] = mapped_column(ForeignKey("parties.id"), nullable=False)
    sales_order_id: Mapped[int | None] = mapped_column(ForeignKey("sales_orders.id"), nullable=True)
    invoice_date: Mapped[date] = mapped_column(Date, default=date.today)
    due_date: Mapped[date] = mapped_column(Date, default=date.today)
    status: Mapped[InvoiceStatus] = mapped_column(SQLEnum(InvoiceStatus), default=InvoiceStatus.DRAFT)
    subtotal: Mapped[float] = mapped_column(Float, default=0.0)
    tax_total: Mapped[float] = mapped_column(Float, default=0.0)
    grand_total: Mapped[float] = mapped_column(Float, default=0.0)

    party: Mapped[Party] = relationship("Party")
    lines: Mapped[list["InvoiceLine"]] = relationship(
        "InvoiceLine", cascade="all, delete-orphan", back_populates="invoice"
    )


class InvoiceLine(Base):
    __tablename__ = "invoice_lines"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    invoice_id: Mapped[int] = mapped_column(ForeignKey("invoices.id"), nullable=False)
    item_id: Mapped[int] = mapped_column(ForeignKey("items.id"), nullable=False)
    qty: Mapped[float] = mapped_column(Float, nullable=False)
    unit_price: Mapped[float] = mapped_column(Float, nullable=False)
    tax_rate: Mapped[float] = mapped_column(Float, default=0.0)
    line_total: Mapped[float] = mapped_column(Float, default=0.0)

    invoice: Mapped[Invoice] = relationship("Invoice", back_populates="lines")
    item: Mapped[Item] = relationship("Item")


class SalesReturn(Base):
    __tablename__ = "sales_returns"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    party_id: Mapped[int] = mapped_column(ForeignKey("parties.id"), nullable=False)
    invoice_id: Mapped[int] = mapped_column(ForeignKey("invoices.id"), nullable=False)
    return_date: Mapped[date] = mapped_column(Date, default=date.today)
    status: Mapped[SalesReturnStatus] = mapped_column(SQLEnum(SalesReturnStatus), default=SalesReturnStatus.POSTED)
    subtotal: Mapped[float] = mapped_column(Float, default=0.0)
    tax_total: Mapped[float] = mapped_column(Float, default=0.0)
    grand_total: Mapped[float] = mapped_column(Float, default=0.0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    party: Mapped[Party] = relationship("Party")
    invoice: Mapped[Invoice] = relationship("Invoice")
    lines: Mapped[list["SalesReturnLine"]] = relationship(
        "SalesReturnLine", cascade="all, delete-orphan", back_populates="sales_return"
    )


class SalesReturnLine(Base):
    __tablename__ = "sales_return_lines"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    sales_return_id: Mapped[int] = mapped_column(ForeignKey("sales_returns.id"), nullable=False)
    invoice_line_id: Mapped[int] = mapped_column(ForeignKey("invoice_lines.id"), nullable=False)
    item_id: Mapped[int] = mapped_column(ForeignKey("items.id"), nullable=False)
    qty: Mapped[float] = mapped_column(Float, nullable=False)
    unit_price: Mapped[float] = mapped_column(Float, nullable=False)
    tax_rate: Mapped[float] = mapped_column(Float, default=0.0)
    line_total: Mapped[float] = mapped_column(Float, default=0.0)

    sales_return: Mapped[SalesReturn] = relationship("SalesReturn", back_populates="lines")
    invoice_line: Mapped[InvoiceLine] = relationship("InvoiceLine")
    item: Mapped[Item] = relationship("Item")


class DeliveryNote(Base):
    __tablename__ = "delivery_notes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    party_id: Mapped[int] = mapped_column(ForeignKey("parties.id"), nullable=False)
    sales_order_id: Mapped[int] = mapped_column(ForeignKey("sales_orders.id"), nullable=False)
    delivery_date: Mapped[date] = mapped_column(Date, default=date.today)
    status: Mapped[DeliveryStatus] = mapped_column(SQLEnum(DeliveryStatus), default=DeliveryStatus.POSTED)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    party: Mapped[Party] = relationship("Party")
    lines: Mapped[list["DeliveryNoteLine"]] = relationship(
        "DeliveryNoteLine", cascade="all, delete-orphan", back_populates="delivery_note"
    )


class DeliveryNoteLine(Base):
    __tablename__ = "delivery_note_lines"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    delivery_note_id: Mapped[int] = mapped_column(ForeignKey("delivery_notes.id"), nullable=False)
    sales_order_line_id: Mapped[int] = mapped_column(ForeignKey("sales_order_lines.id"), nullable=False)
    item_id: Mapped[int] = mapped_column(ForeignKey("items.id"), nullable=False)
    qty: Mapped[float] = mapped_column(Float, nullable=False)

    delivery_note: Mapped[DeliveryNote] = relationship("DeliveryNote", back_populates="lines")
    sales_order_line: Mapped[SalesOrderLine] = relationship("SalesOrderLine")
    item: Mapped[Item] = relationship("Item")


class StockMovement(Base):
    __tablename__ = "stock_movements"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    item_id: Mapped[int] = mapped_column(ForeignKey("items.id"), nullable=False)
    movement_type: Mapped[MovementType] = mapped_column(SQLEnum(MovementType), nullable=False)
    qty: Mapped[float] = mapped_column(Float, nullable=False)
    reason: Mapped[str] = mapped_column(String(200), default="")
    reference: Mapped[str] = mapped_column(String(200), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    item: Mapped[Item] = relationship("Item")


class Payment(Base):
    __tablename__ = "payments"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    party_id: Mapped[int] = mapped_column(ForeignKey("parties.id"), nullable=False)
    payment_type: Mapped[PaymentType] = mapped_column(SQLEnum(PaymentType), nullable=False)
    amount: Mapped[float] = mapped_column(Float, nullable=False)
    payment_date: Mapped[date] = mapped_column(Date, default=date.today)
    payment_mode: Mapped[str] = mapped_column(String(50), default="cash")
    reference: Mapped[str] = mapped_column(String(100), default="")
    unapplied_amount: Mapped[float] = mapped_column(Float, default=0.0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    party: Mapped[Party] = relationship("Party")
    allocations: Mapped[list["PaymentAllocation"]] = relationship(
        "PaymentAllocation", cascade="all, delete-orphan", back_populates="payment"
    )
    bill_allocations: Mapped[list["PaymentBillAllocation"]] = relationship(
        "PaymentBillAllocation", cascade="all, delete-orphan", back_populates="payment"
    )


class PaymentAllocation(Base):
    __tablename__ = "payment_allocations"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    payment_id: Mapped[int] = mapped_column(ForeignKey("payments.id"), nullable=False)
    invoice_id: Mapped[int] = mapped_column(ForeignKey("invoices.id"), nullable=False)
    allocated_amount: Mapped[float] = mapped_column(Float, nullable=False)

    payment: Mapped[Payment] = relationship("Payment", back_populates="allocations")
    invoice: Mapped[Invoice] = relationship("Invoice")


class PurchaseBill(Base):
    __tablename__ = "purchase_bills"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    party_id: Mapped[int] = mapped_column(ForeignKey("parties.id"), nullable=False)
    bill_date: Mapped[date] = mapped_column(Date, default=date.today)
    due_date: Mapped[date] = mapped_column(Date, default=date.today)
    status: Mapped[InvoiceStatus] = mapped_column(SQLEnum(InvoiceStatus), default=InvoiceStatus.DRAFT)
    subtotal: Mapped[float] = mapped_column(Float, default=0.0)
    tax_total: Mapped[float] = mapped_column(Float, default=0.0)
    grand_total: Mapped[float] = mapped_column(Float, default=0.0)

    party: Mapped[Party] = relationship("Party")
    lines: Mapped[list["PurchaseBillLine"]] = relationship(
        "PurchaseBillLine", cascade="all, delete-orphan", back_populates="bill"
    )


class PurchaseBillLine(Base):
    __tablename__ = "purchase_bill_lines"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    bill_id: Mapped[int] = mapped_column(ForeignKey("purchase_bills.id"), nullable=False)
    item_id: Mapped[int] = mapped_column(ForeignKey("items.id"), nullable=False)
    qty: Mapped[float] = mapped_column(Float, nullable=False)
    unit_price: Mapped[float] = mapped_column(Float, nullable=False)
    tax_rate: Mapped[float] = mapped_column(Float, default=0.0)
    line_total: Mapped[float] = mapped_column(Float, default=0.0)

    bill: Mapped[PurchaseBill] = relationship("PurchaseBill", back_populates="lines")
    item: Mapped[Item] = relationship("Item")


class PurchaseReturn(Base):
    __tablename__ = "purchase_returns"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    party_id: Mapped[int] = mapped_column(ForeignKey("parties.id"), nullable=False)
    purchase_bill_id: Mapped[int] = mapped_column(ForeignKey("purchase_bills.id"), nullable=False)
    return_date: Mapped[date] = mapped_column(Date, default=date.today)
    status: Mapped[PurchaseReturnStatus] = mapped_column(
        SQLEnum(PurchaseReturnStatus), default=PurchaseReturnStatus.POSTED
    )
    subtotal: Mapped[float] = mapped_column(Float, default=0.0)
    tax_total: Mapped[float] = mapped_column(Float, default=0.0)
    grand_total: Mapped[float] = mapped_column(Float, default=0.0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    party: Mapped[Party] = relationship("Party")
    purchase_bill: Mapped[PurchaseBill] = relationship("PurchaseBill")
    lines: Mapped[list["PurchaseReturnLine"]] = relationship(
        "PurchaseReturnLine", cascade="all, delete-orphan", back_populates="purchase_return"
    )


class PurchaseReturnLine(Base):
    __tablename__ = "purchase_return_lines"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    purchase_return_id: Mapped[int] = mapped_column(ForeignKey("purchase_returns.id"), nullable=False)
    purchase_bill_line_id: Mapped[int] = mapped_column(ForeignKey("purchase_bill_lines.id"), nullable=False)
    item_id: Mapped[int] = mapped_column(ForeignKey("items.id"), nullable=False)
    qty: Mapped[float] = mapped_column(Float, nullable=False)
    unit_price: Mapped[float] = mapped_column(Float, nullable=False)
    tax_rate: Mapped[float] = mapped_column(Float, default=0.0)
    line_total: Mapped[float] = mapped_column(Float, default=0.0)

    purchase_return: Mapped[PurchaseReturn] = relationship("PurchaseReturn", back_populates="lines")
    purchase_bill_line: Mapped[PurchaseBillLine] = relationship("PurchaseBillLine")
    item: Mapped[Item] = relationship("Item")


class PaymentBillAllocation(Base):
    __tablename__ = "payment_bill_allocations"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    payment_id: Mapped[int] = mapped_column(ForeignKey("payments.id"), nullable=False)
    purchase_bill_id: Mapped[int] = mapped_column(ForeignKey("purchase_bills.id"), nullable=False)
    allocated_amount: Mapped[float] = mapped_column(Float, nullable=False)

    payment: Mapped[Payment] = relationship("Payment", back_populates="bill_allocations")
    purchase_bill: Mapped[PurchaseBill] = relationship("PurchaseBill")


class Account(Base):
    __tablename__ = "accounts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    code: Mapped[str] = mapped_column(String(50), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    account_type: Mapped[AccountType] = mapped_column(SQLEnum(AccountType), nullable=False)

    lines: Mapped[list["JournalLine"]] = relationship("JournalLine", back_populates="account")


class JournalEntry(Base):
    __tablename__ = "journal_entries"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    entry_date: Mapped[date] = mapped_column(Date, default=date.today)
    source_type: Mapped[str] = mapped_column(String(50), nullable=False)
    source_id: Mapped[int] = mapped_column(Integer, nullable=False)
    narration: Mapped[str] = mapped_column(String(250), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    lines: Mapped[list["JournalLine"]] = relationship(
        "JournalLine", cascade="all, delete-orphan", back_populates="entry"
    )


class JournalLine(Base):
    __tablename__ = "journal_lines"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    entry_id: Mapped[int] = mapped_column(ForeignKey("journal_entries.id"), nullable=False)
    account_id: Mapped[int] = mapped_column(ForeignKey("accounts.id"), nullable=False)
    debit: Mapped[float] = mapped_column(Float, default=0.0)
    credit: Mapped[float] = mapped_column(Float, default=0.0)

    entry: Mapped[JournalEntry] = relationship("JournalEntry", back_populates="lines")
    account: Mapped[Account] = relationship("Account", back_populates="lines")


class FinancialPeriod(Base):
    __tablename__ = "financial_periods"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(80), nullable=False)
    start_date: Mapped[date] = mapped_column(Date, nullable=False)
    end_date: Mapped[date] = mapped_column(Date, nullable=False)
    status: Mapped[FinancialPeriodStatus] = mapped_column(
        SQLEnum(FinancialPeriodStatus), default=FinancialPeriodStatus.OPEN
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    closed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    reopen_reason: Mapped[str | None] = mapped_column(String(250), nullable=True)
