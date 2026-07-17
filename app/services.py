from datetime import date, datetime, timedelta, timezone

from fastapi import HTTPException
from sqlalchemy import func, text
from sqlalchemy.orm import Session

from app import models
from app.schemas import (
    DeliveryFromSalesOrderCreate,
    FinancialPeriodCreate,
    FinancialPeriodReopenRequest,
    InvoiceCreate,
    InvoiceUpdate,
    InvoiceFromSalesOrderCreate,
    PaymentCreate,
    PurchaseBillCreate,
    PurchaseReturnCreate,
    QuotationCreate,
    SalesReturnCreate,
    SalesOrderCreate,
    SalesOrderUpdate,
)


def _ensure_period_open(db: Session, posting_date: date) -> None:
    period = (
        db.query(models.FinancialPeriod)
        .filter(models.FinancialPeriod.start_date <= posting_date, models.FinancialPeriod.end_date >= posting_date)
        .order_by(models.FinancialPeriod.start_date.desc())
        .first()
    )
    if period and period.status == models.FinancialPeriodStatus.CLOSED:
        raise HTTPException(
            status_code=400,
            detail=(
                f"Financial period '{period.name}' is closed for date {posting_date}. "
                "Reopen the period before posting transactions."
            ),
        )


def create_financial_period(db: Session, payload: FinancialPeriodCreate) -> models.FinancialPeriod:
    if payload.start_date > payload.end_date:
        raise HTTPException(status_code=400, detail="start_date cannot be after end_date")

    overlap = (
        db.query(models.FinancialPeriod)
        .filter(
            models.FinancialPeriod.start_date <= payload.end_date,
            models.FinancialPeriod.end_date >= payload.start_date,
        )
        .first()
    )
    if overlap:
        raise HTTPException(
            status_code=400,
            detail=f"Financial period overlaps with existing period '{overlap.name}'",
        )

    period = models.FinancialPeriod(
        name=payload.name,
        start_date=payload.start_date,
        end_date=payload.end_date,
        status=models.FinancialPeriodStatus.OPEN,
    )
    db.add(period)
    db.commit()
    db.refresh(period)
    return period


def close_financial_period(db: Session, period_id: int) -> models.FinancialPeriod:
    period = db.get(models.FinancialPeriod, period_id)
    if not period:
        raise HTTPException(status_code=404, detail="Financial period not found")
    if period.status == models.FinancialPeriodStatus.CLOSED:
        raise HTTPException(status_code=400, detail="Financial period is already closed")

    period.status = models.FinancialPeriodStatus.CLOSED
    period.closed_at = datetime.now(timezone.utc)
    db.add(period)
    db.commit()
    db.refresh(period)
    return period


def reopen_financial_period(
    db: Session, period_id: int, payload: FinancialPeriodReopenRequest
) -> models.FinancialPeriod:
    period = db.get(models.FinancialPeriod, period_id)
    if not period:
        raise HTTPException(status_code=404, detail="Financial period not found")
    if period.status == models.FinancialPeriodStatus.OPEN:
        raise HTTPException(status_code=400, detail="Financial period is already open")

    period.status = models.FinancialPeriodStatus.OPEN
    period.reopen_reason = payload.reason
    db.add(period)
    db.commit()
    db.refresh(period)
    return period


def _calculate_line_total(qty: float, unit_price: float, tax_rate: float) -> tuple[float, float, float]:
    net = qty * unit_price
    tax = net * (tax_rate / 100.0)
    total = net + tax
    return net, tax, total


def ensure_invoice_columns(db: Session) -> None:
    columns = {row[1] for row in db.execute(text("PRAGMA table_info(invoices)")).fetchall()}
    if "invoice_number" not in columns:
        db.execute(text("ALTER TABLE invoices ADD COLUMN invoice_number TEXT"))
        db.commit()


def _next_invoice_number(db: Session, invoice_date: date) -> str:
    prefix = f"INV-{invoice_date.strftime('%Y%m%d')}-"
    count = (
        db.query(func.count(models.Invoice.id))
        .filter(models.Invoice.invoice_number.like(f"{prefix}%"))
        .scalar()
        or 0
    )
    candidate = f"{prefix}{count + 1:03d}"
    while db.query(models.Invoice).filter(models.Invoice.invoice_number == candidate).first():
        count += 1
        candidate = f"{prefix}{count + 1:03d}"
    return candidate


def backfill_invoice_numbers(db: Session) -> None:
    ensure_invoice_columns(db)
    missing = (
        db.query(models.Invoice)
        .filter(models.Invoice.invoice_number.is_(None))
        .order_by(models.Invoice.invoice_date.asc(), models.Invoice.id.asc())
        .all()
    )
    if not missing:
        return

    for invoice in missing:
        invoice.invoice_number = _next_invoice_number(db, invoice.invoice_date)
        db.add(invoice)

    db.commit()


def _get_or_create_account(
    db: Session,
    code: str,
    name: str,
    account_type: models.AccountType,
) -> models.Account:
    account = db.query(models.Account).filter(models.Account.code == code).first()
    if account:
        return account
    account = models.Account(code=code, name=name, account_type=account_type)
    db.add(account)
    db.flush()
    return account


def _post_journal_entry(
    db: Session,
    entry_date,
    source_type: str,
    source_id: int,
    narration: str,
    lines: list[tuple[models.Account, float, float]],
) -> models.JournalEntry:
    total_debit = round(sum(debit for _, debit, _ in lines), 2)
    total_credit = round(sum(credit for _, _, credit in lines), 2)
    if total_debit != total_credit:
        raise HTTPException(status_code=500, detail="Journal entry is not balanced")

    entry = models.JournalEntry(
        entry_date=entry_date,
        source_type=source_type,
        source_id=source_id,
        narration=narration,
    )
    for account, debit, credit in lines:
        entry.lines.append(models.JournalLine(account_id=account.id, debit=debit, credit=credit))

    db.add(entry)
    db.flush()
    return entry


def _post_invoice_journal(db: Session, invoice: models.Invoice) -> None:
    ar_account = _get_or_create_account(db, "AR", "Accounts Receivable", models.AccountType.ASSET)
    sales_account = _get_or_create_account(db, "SALES", "Sales Revenue", models.AccountType.INCOME)
    tax_account = _get_or_create_account(db, "TAX_PAY", "Tax Payable", models.AccountType.LIABILITY)

    lines: list[tuple[models.Account, float, float]] = [
        (ar_account, round(invoice.grand_total, 2), 0.0),
        (sales_account, 0.0, round(invoice.subtotal, 2)),
    ]
    if round(invoice.tax_total, 2) > 0:
        lines.append((tax_account, 0.0, round(invoice.tax_total, 2)))

    _post_journal_entry(
        db=db,
        entry_date=invoice.invoice_date,
        source_type="invoice",
        source_id=invoice.id,
        narration=f"Invoice posted #{invoice.id}",
        lines=lines,
    )


def _post_payment_journal(db: Session, payment: models.Payment, total_allocated: float) -> None:
    mode = payment.payment_mode.strip().lower()
    bank_modes = {"bank", "neft", "rtgs", "upi", "card", "online", "wire"}
    cash_or_bank = (
        _get_or_create_account(db, "BANK", "Bank", models.AccountType.ASSET)
        if mode in bank_modes
        else _get_or_create_account(db, "CASH", "Cash In Hand", models.AccountType.ASSET)
    )
    ar_account = _get_or_create_account(db, "AR", "Accounts Receivable", models.AccountType.ASSET)
    ap_account = _get_or_create_account(db, "AP", "Accounts Payable", models.AccountType.LIABILITY)
    cust_adv_account = _get_or_create_account(
        db, "CUST_ADV", "Customer Advances", models.AccountType.LIABILITY
    )

    lines: list[tuple[models.Account, float, float]]
    if payment.payment_type == models.PaymentType.RECEIPT:
        lines = [(cash_or_bank, round(payment.amount, 2), 0.0)]
        if round(total_allocated, 2) > 0:
            lines.append((ar_account, 0.0, round(total_allocated, 2)))
        if round(payment.unapplied_amount, 2) > 0:
            lines.append((cust_adv_account, 0.0, round(payment.unapplied_amount, 2)))
    else:
        lines = [
            (ap_account, round(payment.amount, 2), 0.0),
            (cash_or_bank, 0.0, round(payment.amount, 2)),
        ]

    _post_journal_entry(
        db=db,
        entry_date=payment.payment_date,
        source_type="payment",
        source_id=payment.id,
        narration=f"Payment posted #{payment.id}",
        lines=lines,
    )


def _post_purchase_bill_journal(db: Session, bill: models.PurchaseBill) -> None:
    inventory_account = _get_or_create_account(db, "INV", "Inventory", models.AccountType.ASSET)
    tax_input_account = _get_or_create_account(db, "TAX_REC", "Tax Receivable", models.AccountType.ASSET)
    ap_account = _get_or_create_account(db, "AP", "Accounts Payable", models.AccountType.LIABILITY)

    lines: list[tuple[models.Account, float, float]] = [
        (inventory_account, round(bill.subtotal, 2), 0.0),
        (ap_account, 0.0, round(bill.grand_total, 2)),
    ]
    if round(bill.tax_total, 2) > 0:
        lines.insert(1, (tax_input_account, round(bill.tax_total, 2), 0.0))

    _post_journal_entry(
        db=db,
        entry_date=bill.bill_date,
        source_type="purchase_bill",
        source_id=bill.id,
        narration=f"Purchase bill posted #{bill.id}",
        lines=lines,
    )


def _post_sales_return_journal(db: Session, sales_return: models.SalesReturn) -> None:
    ar_account = _get_or_create_account(db, "AR", "Accounts Receivable", models.AccountType.ASSET)
    sales_return_account = _get_or_create_account(
        db, "SALES_RET", "Sales Returns", models.AccountType.EXPENSE
    )
    tax_account = _get_or_create_account(db, "TAX_PAY", "Tax Payable", models.AccountType.LIABILITY)

    lines: list[tuple[models.Account, float, float]] = [
        (sales_return_account, round(sales_return.subtotal, 2), 0.0),
        (ar_account, 0.0, round(sales_return.grand_total, 2)),
    ]
    if round(sales_return.tax_total, 2) > 0:
        lines.insert(1, (tax_account, round(sales_return.tax_total, 2), 0.0))

    _post_journal_entry(
        db=db,
        entry_date=sales_return.return_date,
        source_type="sales_return",
        source_id=sales_return.id,
        narration=f"Sales return posted #{sales_return.id}",
        lines=lines,
    )


def _post_purchase_return_journal(db: Session, purchase_return: models.PurchaseReturn) -> None:
    ap_account = _get_or_create_account(db, "AP", "Accounts Payable", models.AccountType.LIABILITY)
    purchase_return_account = _get_or_create_account(
        db, "PUR_RET", "Purchase Returns", models.AccountType.INCOME
    )
    tax_input_account = _get_or_create_account(db, "TAX_REC", "Tax Receivable", models.AccountType.ASSET)

    lines: list[tuple[models.Account, float, float]] = [
        (ap_account, round(purchase_return.grand_total, 2), 0.0),
        (purchase_return_account, 0.0, round(purchase_return.subtotal, 2)),
    ]
    if round(purchase_return.tax_total, 2) > 0:
        lines.insert(1, (tax_input_account, 0.0, round(purchase_return.tax_total, 2)))

    _post_journal_entry(
        db=db,
        entry_date=purchase_return.return_date,
        source_type="purchase_return",
        source_id=purchase_return.id,
        narration=f"Purchase return posted #{purchase_return.id}",
        lines=lines,
    )


def _post_sales_return_cancel_journal(db: Session, sales_return: models.SalesReturn) -> None:
    ar_account = _get_or_create_account(db, "AR", "Accounts Receivable", models.AccountType.ASSET)
    sales_return_account = _get_or_create_account(
        db, "SALES_RET", "Sales Returns", models.AccountType.EXPENSE
    )
    tax_account = _get_or_create_account(db, "TAX_PAY", "Tax Payable", models.AccountType.LIABILITY)

    lines: list[tuple[models.Account, float, float]] = [
        (ar_account, round(sales_return.grand_total, 2), 0.0),
        (sales_return_account, 0.0, round(sales_return.subtotal, 2)),
    ]
    if round(sales_return.tax_total, 2) > 0:
        lines.append((tax_account, 0.0, round(sales_return.tax_total, 2)))

    _post_journal_entry(
        db=db,
        entry_date=sales_return.return_date,
        source_type="sales_return_cancel",
        source_id=sales_return.id,
        narration=f"Sales return canceled #{sales_return.id}",
        lines=lines,
    )


def _post_purchase_return_cancel_journal(db: Session, purchase_return: models.PurchaseReturn) -> None:
    ap_account = _get_or_create_account(db, "AP", "Accounts Payable", models.AccountType.LIABILITY)
    purchase_return_account = _get_or_create_account(
        db, "PUR_RET", "Purchase Returns", models.AccountType.INCOME
    )
    tax_input_account = _get_or_create_account(db, "TAX_REC", "Tax Receivable", models.AccountType.ASSET)

    lines: list[tuple[models.Account, float, float]] = [
        (purchase_return_account, round(purchase_return.subtotal, 2), 0.0),
        (ap_account, 0.0, round(purchase_return.grand_total, 2)),
    ]
    if round(purchase_return.tax_total, 2) > 0:
        lines.insert(1, (tax_input_account, round(purchase_return.tax_total, 2), 0.0))

    _post_journal_entry(
        db=db,
        entry_date=purchase_return.return_date,
        source_type="purchase_return_cancel",
        source_id=purchase_return.id,
        narration=f"Purchase return canceled #{purchase_return.id}",
        lines=lines,
    )


def _recalculate_sales_order_status_from_deliveries(db: Session, order: models.SalesOrder) -> None:
    total_order_qty = round(sum(line.qty for line in order.lines), 2)
    total_delivered_qty = (
        db.query(func.coalesce(func.sum(models.DeliveryNoteLine.qty), 0.0))
        .join(models.DeliveryNote, models.DeliveryNote.id == models.DeliveryNoteLine.delivery_note_id)
        .filter(
            models.DeliveryNote.sales_order_id == order.id,
            models.DeliveryNote.status == models.DeliveryStatus.POSTED,
        )
        .scalar()
    )
    total_delivered_qty = round(float(total_delivered_qty), 2)

    if total_delivered_qty <= 0:
        order.status = models.SalesOrderStatus.CONFIRMED
    elif total_delivered_qty >= total_order_qty:
        order.status = models.SalesOrderStatus.COMPLETED
    else:
        order.status = models.SalesOrderStatus.PARTIALLY_FULFILLED


def create_sales_order(db: Session, payload: SalesOrderCreate) -> models.SalesOrder:
    party = db.get(models.Party, payload.party_id)
    if not party:
        raise HTTPException(status_code=404, detail="Party not found")

    order = models.SalesOrder(party_id=payload.party_id, status=models.SalesOrderStatus.CONFIRMED)

    subtotal = 0.0
    tax_total = 0.0

    for line in payload.lines:
        item = db.get(models.Item, line.item_id)
        if not item:
            raise HTTPException(status_code=404, detail=f"Item {line.item_id} not found")

        net, tax, total = _calculate_line_total(line.qty, line.unit_price, item.tax_rate)
        subtotal += net
        tax_total += tax

        order.lines.append(
            models.SalesOrderLine(
                item_id=item.id,
                qty=line.qty,
                unit_price=line.unit_price,
                tax_rate=item.tax_rate,
                line_total=total,
            )
        )

    order.subtotal = round(subtotal, 2)
    order.tax_total = round(tax_total, 2)
    order.grand_total = round(subtotal + tax_total, 2)

    db.add(order)
    db.commit()
    db.refresh(order)
    return order


def update_sales_order(db: Session, order_id: int, payload: SalesOrderUpdate) -> models.SalesOrder:
    order = db.get(models.SalesOrder, order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Sales order not found")
    if order.status == models.SalesOrderStatus.CANCELED:
        raise HTTPException(status_code=400, detail="Canceled sales order cannot be updated")

    has_delivery = (
        db.query(models.DeliveryNote)
        .filter(models.DeliveryNote.sales_order_id == order_id, models.DeliveryNote.status == models.DeliveryStatus.POSTED)
        .first()
    )
    if has_delivery:
        raise HTTPException(status_code=400, detail="Sales order cannot be updated after delivery")

    has_invoice = (
        db.query(models.Invoice)
        .filter(models.Invoice.sales_order_id == order_id, models.Invoice.status == models.InvoiceStatus.POSTED)
        .first()
    )
    if has_invoice:
        raise HTTPException(status_code=400, detail="Sales order cannot be updated after invoicing")

    party = db.get(models.Party, payload.party_id)
    if not party:
        raise HTTPException(status_code=404, detail="Party not found")

    order.party_id = payload.party_id
    order.lines.clear()

    subtotal = 0.0
    tax_total = 0.0
    for line in payload.lines:
        item = db.get(models.Item, line.item_id)
        if not item:
            raise HTTPException(status_code=404, detail=f"Item {line.item_id} not found")

        net, tax, total = _calculate_line_total(line.qty, line.unit_price, item.tax_rate)
        subtotal += net
        tax_total += tax

        order.lines.append(
            models.SalesOrderLine(
                item_id=item.id,
                qty=line.qty,
                unit_price=line.unit_price,
                tax_rate=item.tax_rate,
                line_total=total,
            )
        )

    order.subtotal = round(subtotal, 2)
    order.tax_total = round(tax_total, 2)
    order.grand_total = round(subtotal + tax_total, 2)
    order.status = models.SalesOrderStatus.CONFIRMED

    db.add(order)
    db.commit()
    db.refresh(order)
    return order


def cancel_sales_order(db: Session, order_id: int) -> models.SalesOrder:
    order = db.get(models.SalesOrder, order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Sales order not found")
    if order.status == models.SalesOrderStatus.CANCELED:
        raise HTTPException(status_code=400, detail="Sales order is already canceled")

    has_delivery = (
        db.query(models.DeliveryNote)
        .filter(models.DeliveryNote.sales_order_id == order_id, models.DeliveryNote.status == models.DeliveryStatus.POSTED)
        .first()
    )
    if has_delivery:
        raise HTTPException(status_code=400, detail="Sales order cannot be canceled after delivery")

    has_invoice = (
        db.query(models.Invoice)
        .filter(models.Invoice.sales_order_id == order_id, models.Invoice.status == models.InvoiceStatus.POSTED)
        .first()
    )
    if has_invoice:
        raise HTTPException(status_code=400, detail="Sales order cannot be canceled after invoicing")

    order.status = models.SalesOrderStatus.CANCELED
    db.add(order)
    db.commit()
    db.refresh(order)
    return order


def create_quotation(db: Session, payload: QuotationCreate) -> models.Quotation:
    party = db.get(models.Party, payload.party_id)
    if not party:
        raise HTTPException(status_code=404, detail="Party not found")

    quote = models.Quotation(
        party_id=payload.party_id,
        quote_date=payload.quote_date,
        status=models.QuotationStatus.APPROVED,
    )

    subtotal = 0.0
    tax_total = 0.0
    for line in payload.lines:
        item = db.get(models.Item, line.item_id)
        if not item:
            raise HTTPException(status_code=404, detail=f"Item {line.item_id} not found")

        net, tax, total = _calculate_line_total(line.qty, line.unit_price, item.tax_rate)
        subtotal += net
        tax_total += tax

        quote.lines.append(
            models.QuotationLine(
                item_id=item.id,
                qty=line.qty,
                unit_price=line.unit_price,
                tax_rate=item.tax_rate,
                line_total=total,
            )
        )

    quote.subtotal = round(subtotal, 2)
    quote.tax_total = round(tax_total, 2)
    quote.grand_total = round(subtotal + tax_total, 2)

    db.add(quote)
    db.commit()
    db.refresh(quote)
    return quote


def convert_quotation_to_sales_order(db: Session, quotation_id: int) -> models.SalesOrder:
    quote = db.get(models.Quotation, quotation_id)
    if not quote:
        raise HTTPException(status_code=404, detail="Quotation not found")
    if quote.status != models.QuotationStatus.APPROVED:
        raise HTTPException(status_code=400, detail="Only approved quotations can be converted")

    order = models.SalesOrder(
        party_id=quote.party_id,
        status=models.SalesOrderStatus.CONFIRMED,
        subtotal=quote.subtotal,
        tax_total=quote.tax_total,
        grand_total=quote.grand_total,
    )

    for line in quote.lines:
        order.lines.append(
            models.SalesOrderLine(
                item_id=line.item_id,
                qty=line.qty,
                unit_price=line.unit_price,
                tax_rate=line.tax_rate,
                line_total=line.line_total,
            )
        )

    quote.status = models.QuotationStatus.CONVERTED

    db.add(order)
    db.commit()
    db.refresh(order)
    return order


def create_invoice(db: Session, payload: InvoiceCreate, skip_stock_movement: bool = False) -> models.Invoice:
    ensure_invoice_columns(db)
    _ensure_period_open(db, payload.invoice_date)

    party = db.get(models.Party, payload.party_id)
    if not party:
        raise HTTPException(status_code=404, detail="Party not found")

    due_date = payload.invoice_date + timedelta(days=party.payment_terms_days)

    invoice = models.Invoice(
        invoice_number=_next_invoice_number(db, payload.invoice_date),
        party_id=payload.party_id,
        sales_order_id=payload.sales_order_id,
        invoice_date=payload.invoice_date,
        due_date=due_date,
        status=models.InvoiceStatus.POSTED,
    )

    subtotal = 0.0
    tax_total = 0.0

    for line in payload.lines:
        item = db.get(models.Item, line.item_id)
        if not item:
            raise HTTPException(status_code=404, detail=f"Item {line.item_id} not found")

        if not skip_stock_movement and item.stock_qty < line.qty:
            raise HTTPException(
                status_code=400,
                detail=f"Insufficient stock for item {item.sku}. Available={item.stock_qty}, requested={line.qty}",
            )

        net, tax, total = _calculate_line_total(line.qty, line.unit_price, item.tax_rate)
        subtotal += net
        tax_total += tax

        invoice.lines.append(
            models.InvoiceLine(
                item_id=item.id,
                qty=line.qty,
                unit_price=line.unit_price,
                tax_rate=item.tax_rate,
                line_total=total,
            )
        )

        if not skip_stock_movement:
            item.stock_qty = round(item.stock_qty - line.qty, 2)

            db.add(
                models.StockMovement(
                    item_id=item.id,
                    movement_type=models.MovementType.OUT,
                    qty=line.qty,
                    reason="Sale invoice posted",
                    reference="invoice:new",
                )
            )

    invoice.subtotal = round(subtotal, 2)
    invoice.tax_total = round(tax_total, 2)
    invoice.grand_total = round(subtotal + tax_total, 2)

    db.add(invoice)
    db.flush()
    _post_invoice_journal(db, invoice)
    db.commit()
    db.refresh(invoice)
    return invoice


def update_invoice(db: Session, invoice_id: int, payload: InvoiceUpdate) -> models.Invoice:
    invoice = db.get(models.Invoice, invoice_id)
    if not invoice:
        raise HTTPException(status_code=404, detail="Invoice not found")
    if invoice.status != models.InvoiceStatus.POSTED:
        raise HTTPException(status_code=400, detail="Only posted invoices can be updated")

    has_alloc = (
        db.query(models.PaymentAllocation)
        .filter(models.PaymentAllocation.invoice_id == invoice_id)
        .first()
    )
    if has_alloc:
        raise HTTPException(status_code=400, detail="Invoice with payment allocations cannot be updated")

    has_return = (
        db.query(models.SalesReturn)
        .filter(models.SalesReturn.invoice_id == invoice_id, models.SalesReturn.status == models.SalesReturnStatus.POSTED)
        .first()
    )
    if has_return:
        raise HTTPException(status_code=400, detail="Invoice with posted returns cannot be updated")

    _ensure_period_open(db, payload.invoice_date)
    target_party_id = payload.party_id if payload.party_id is not None else invoice.party_id

    if invoice.sales_order_id is not None and payload.lines is not None:
        raise HTTPException(status_code=400, detail="Invoice created from sales order cannot change lines")
    if invoice.sales_order_id is not None and payload.party_id is not None and payload.party_id != invoice.party_id:
        raise HTTPException(status_code=400, detail="Invoice created from sales order cannot change party")

    party = db.get(models.Party, target_party_id)
    if not party:
        raise HTTPException(status_code=404, detail="Party not found")

    invoice.party_id = target_party_id
    invoice.invoice_date = payload.invoice_date
    invoice.due_date = payload.invoice_date + timedelta(days=party.payment_terms_days)

    if payload.lines is not None:
        for existing in invoice.lines:
            item = db.get(models.Item, existing.item_id)
            if not item:
                raise HTTPException(status_code=404, detail=f"Item {existing.item_id} not found")
            item.stock_qty = round(item.stock_qty + existing.qty, 2)
            db.add(
                models.StockMovement(
                    item_id=existing.item_id,
                    movement_type=models.MovementType.IN,
                    qty=existing.qty,
                    reason="Invoice updated line reversal",
                    reference=f"invoice:update:reverse:{invoice.id}",
                )
            )

        invoice.lines = []
        subtotal = 0.0
        tax_total = 0.0

        for line in payload.lines:
            item = db.get(models.Item, line.item_id)
            if not item:
                raise HTTPException(status_code=404, detail=f"Item {line.item_id} not found")
            if item.stock_qty < line.qty:
                raise HTTPException(status_code=400, detail=f"Insufficient stock for item {item.sku}")

            net, tax, total = _calculate_line_total(line.qty, line.unit_price, item.tax_rate)
            subtotal += net
            tax_total += tax
            invoice.lines.append(
                models.InvoiceLine(
                    item_id=item.id,
                    qty=line.qty,
                    unit_price=line.unit_price,
                    tax_rate=item.tax_rate,
                    line_total=total,
                )
            )

            item.stock_qty = round(item.stock_qty - line.qty, 2)
            db.add(
                models.StockMovement(
                    item_id=item.id,
                    movement_type=models.MovementType.OUT,
                    qty=line.qty,
                    reason="Invoice updated",
                    reference=f"invoice:update:{invoice.id}",
                )
            )

        invoice.subtotal = round(subtotal, 2)
        invoice.tax_total = round(tax_total, 2)
        invoice.grand_total = round(subtotal + tax_total, 2)

    db.add(invoice)

    entries = (
        db.query(models.JournalEntry)
        .filter(models.JournalEntry.source_type == "invoice", models.JournalEntry.source_id == invoice_id)
        .all()
    )
    for e in entries:
        db.delete(e)

    _post_invoice_journal(db, invoice)

    db.commit()
    db.refresh(invoice)
    return invoice


def cancel_invoice(db: Session, invoice_id: int) -> models.Invoice:
    invoice = db.get(models.Invoice, invoice_id)
    if not invoice:
        raise HTTPException(status_code=404, detail="Invoice not found")
    if invoice.status == models.InvoiceStatus.CANCELED:
        raise HTTPException(status_code=400, detail="Invoice is already canceled")
    if invoice.status != models.InvoiceStatus.POSTED:
        raise HTTPException(status_code=400, detail="Only posted invoices can be canceled")

    has_alloc = (
        db.query(models.PaymentAllocation)
        .filter(models.PaymentAllocation.invoice_id == invoice_id)
        .first()
    )
    if has_alloc:
        raise HTTPException(status_code=400, detail="Invoice with payment allocations cannot be canceled")

    has_return = (
        db.query(models.SalesReturn)
        .filter(models.SalesReturn.invoice_id == invoice_id, models.SalesReturn.status == models.SalesReturnStatus.POSTED)
        .first()
    )
    if has_return:
        raise HTTPException(status_code=400, detail="Invoice with posted returns cannot be canceled")

    _ensure_period_open(db, date.today())

    for line in invoice.lines:
        item = db.get(models.Item, line.item_id)
        if not item:
            raise HTTPException(status_code=404, detail=f"Item {line.item_id} not found")
        item.stock_qty = round(item.stock_qty + line.qty, 2)
        db.add(
            models.StockMovement(
                item_id=line.item_id,
                movement_type=models.MovementType.IN,
                qty=line.qty,
                reason="Invoice canceled",
                reference=f"invoice:cancel:{invoice.id}",
            )
        )

    ar_account = _get_or_create_account(db, "AR", "Accounts Receivable", models.AccountType.ASSET)
    sales_account = _get_or_create_account(db, "SALES", "Sales Revenue", models.AccountType.INCOME)
    tax_account = _get_or_create_account(db, "TAX_PAY", "Tax Payable", models.AccountType.LIABILITY)

    lines: list[tuple[models.Account, float, float]] = [
        (sales_account, round(invoice.subtotal, 2), 0.0),
        (ar_account, 0.0, round(invoice.grand_total, 2)),
    ]
    if round(invoice.tax_total, 2) > 0:
        lines.insert(1, (tax_account, round(invoice.tax_total, 2), 0.0))

    _post_journal_entry(
        db=db,
        entry_date=date.today(),
        source_type="invoice_cancel",
        source_id=invoice.id,
        narration=f"Invoice canceled #{invoice.id}",
        lines=lines,
    )

    invoice.status = models.InvoiceStatus.CANCELED
    db.add(invoice)
    db.commit()
    db.refresh(invoice)
    return invoice


def create_invoice_from_sales_order(db: Session, payload: InvoiceFromSalesOrderCreate) -> models.Invoice:
    order = db.get(models.SalesOrder, payload.sales_order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Sales order not found")
    if order.status == models.SalesOrderStatus.CANCELED:
        raise HTTPException(status_code=400, detail="Sales order is not billable")

    order_lines_map = {line.id: line for line in order.lines}
    delivered_by_line_id: dict[int, float] = {}
    for order_line in order.lines:
        delivered_qty = (
            db.query(func.coalesce(func.sum(models.DeliveryNoteLine.qty), 0.0))
            .join(models.DeliveryNote, models.DeliveryNote.id == models.DeliveryNoteLine.delivery_note_id)
            .filter(
                models.DeliveryNote.sales_order_id == order.id,
                models.DeliveryNoteLine.sales_order_line_id == order_line.id,
                models.DeliveryNote.status == models.DeliveryStatus.POSTED,
            )
            .scalar()
        )
        delivered_by_line_id[order_line.id] = round(float(delivered_qty), 2)

    invoiced_by_item_id: dict[int, float] = {}
    for order_line in order.lines:
        already_invoiced = (
            db.query(func.coalesce(func.sum(models.InvoiceLine.qty), 0.0))
            .join(models.Invoice, models.Invoice.id == models.InvoiceLine.invoice_id)
            .filter(
                models.Invoice.sales_order_id == order.id,
                models.InvoiceLine.item_id == order_line.item_id,
                models.Invoice.status == models.InvoiceStatus.POSTED,
            )
            .scalar()
        )
        invoiced_by_item_id[order_line.item_id] = round(float(already_invoiced), 2)

    selected: list[tuple[models.SalesOrderLine, float]] = []
    for order_line in order.lines:
        delivered_remaining = round(
            delivered_by_line_id.get(order_line.id, 0.0) - invoiced_by_item_id.get(order_line.item_id, 0.0), 2
        )
        if delivered_remaining > 0:
            selected.append((order_line, delivered_remaining))

    if not selected:
        raise HTTPException(status_code=400, detail="No billable quantity remaining for this sales order")

    selection_map = {line.id: qty for line, qty in selected}
    final_lines: list[tuple[models.SalesOrderLine, float]] = []

    if payload.lines:
        for req_line in payload.lines:
            order_line = order_lines_map.get(req_line.order_line_id)
            if not order_line:
                raise HTTPException(status_code=404, detail=f"Order line {req_line.order_line_id} not found")

            remaining = selection_map.get(order_line.id, 0.0)
            if req_line.qty > remaining:
                raise HTTPException(
                    status_code=400,
                    detail=f"Requested qty exceeds remaining for order line {order_line.id}. Remaining={remaining}",
                )
            if req_line.qty > 0:
                final_lines.append((order_line, req_line.qty))
    else:
        final_lines = selected

    if not final_lines:
        raise HTTPException(status_code=400, detail="No invoice lines were selected")

    invoice_payload = InvoiceCreate(
        party_id=order.party_id,
        sales_order_id=order.id,
        invoice_date=payload.invoice_date,
        lines=[
            {"item_id": line.item_id, "qty": qty, "unit_price": line.unit_price}
            for line, qty in final_lines
        ],
    )

    invoice = create_invoice(db, invoice_payload, skip_stock_movement=True)

    db.commit()
    db.refresh(invoice)
    return invoice


def create_delivery_from_sales_order(db: Session, payload: DeliveryFromSalesOrderCreate) -> models.DeliveryNote:
    _ensure_period_open(db, payload.delivery_date)

    order = db.get(models.SalesOrder, payload.sales_order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Sales order not found")
    if order.status in {models.SalesOrderStatus.CANCELED, models.SalesOrderStatus.COMPLETED}:
        raise HTTPException(status_code=400, detail="Sales order is not deliverable")

    order_lines_map = {line.id: line for line in order.lines}

    delivered_so_far: dict[int, float] = {}
    for order_line in order.lines:
        delivered_qty = (
            db.query(func.coalesce(func.sum(models.DeliveryNoteLine.qty), 0.0))
            .join(models.DeliveryNote, models.DeliveryNote.id == models.DeliveryNoteLine.delivery_note_id)
            .filter(
                models.DeliveryNote.sales_order_id == order.id,
                models.DeliveryNoteLine.sales_order_line_id == order_line.id,
                models.DeliveryNote.status == models.DeliveryStatus.POSTED,
            )
            .scalar()
        )
        delivered_so_far[order_line.id] = round(float(delivered_qty), 2)

    remaining_by_line: dict[int, float] = {}
    for order_line in order.lines:
        remaining_by_line[order_line.id] = round(order_line.qty - delivered_so_far.get(order_line.id, 0.0), 2)

    requested: list[tuple[models.SalesOrderLine, float]] = []
    if payload.lines:
        for req_line in payload.lines:
            order_line = order_lines_map.get(req_line.order_line_id)
            if not order_line:
                raise HTTPException(status_code=404, detail=f"Order line {req_line.order_line_id} not found")
            remaining = remaining_by_line.get(order_line.id, 0.0)
            if req_line.qty > remaining:
                raise HTTPException(
                    status_code=400,
                    detail=f"Requested qty exceeds remaining for order line {order_line.id}. Remaining={remaining}",
                )
            requested.append((order_line, req_line.qty))
    else:
        for order_line in order.lines:
            remaining = remaining_by_line.get(order_line.id, 0.0)
            if remaining > 0:
                requested.append((order_line, remaining))

    if not requested:
        raise HTTPException(status_code=400, detail="No deliverable quantity remaining for this sales order")

    for order_line, qty in requested:
        item = db.get(models.Item, order_line.item_id)
        if not item:
            raise HTTPException(status_code=404, detail=f"Item {order_line.item_id} not found")
        if item.stock_qty < qty:
            raise HTTPException(
                status_code=400,
                detail=f"Insufficient stock for item {item.sku}. Available={item.stock_qty}, requested={qty}",
            )

    delivery = models.DeliveryNote(
        party_id=order.party_id,
        sales_order_id=order.id,
        delivery_date=payload.delivery_date,
        status=models.DeliveryStatus.POSTED,
    )

    for order_line, qty in requested:
        item = db.get(models.Item, order_line.item_id)
        item.stock_qty = round(item.stock_qty - qty, 2)

        delivery.lines.append(
            models.DeliveryNoteLine(
                sales_order_line_id=order_line.id,
                item_id=order_line.item_id,
                qty=qty,
            )
        )

        db.add(
            models.StockMovement(
                item_id=order_line.item_id,
                movement_type=models.MovementType.OUT,
                qty=qty,
                reason="Delivery note posted",
                reference="delivery_note:new",
            )
        )

    db.add(delivery)
    db.flush()

    _recalculate_sales_order_status_from_deliveries(db, order)
    db.add(order)

    db.commit()
    db.refresh(delivery)
    return delivery


def cancel_delivery_note(db: Session, delivery_id: int) -> models.DeliveryNote:
    _ensure_period_open(db, date.today())

    delivery = db.get(models.DeliveryNote, delivery_id)
    if not delivery:
        raise HTTPException(status_code=404, detail="Delivery note not found")
    if delivery.status == models.DeliveryStatus.CANCELED:
        raise HTTPException(status_code=400, detail="Delivery note is already canceled")

    order = db.get(models.SalesOrder, delivery.sales_order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Sales order not found for delivery note")

    canceled_qty_by_item: dict[int, float] = {}
    for line in delivery.lines:
        canceled_qty_by_item[line.item_id] = round(canceled_qty_by_item.get(line.item_id, 0.0) + line.qty, 2)

    order_item_ids = {line.item_id for line in order.lines}
    for item_id in order_item_ids:
        posted_delivered = (
            db.query(func.coalesce(func.sum(models.DeliveryNoteLine.qty), 0.0))
            .join(models.DeliveryNote, models.DeliveryNote.id == models.DeliveryNoteLine.delivery_note_id)
            .filter(
                models.DeliveryNote.sales_order_id == order.id,
                models.DeliveryNoteLine.item_id == item_id,
                models.DeliveryNote.status == models.DeliveryStatus.POSTED,
            )
            .scalar()
        )
        posted_delivered = round(float(posted_delivered), 2)
        delivered_after_cancel = round(posted_delivered - canceled_qty_by_item.get(item_id, 0.0), 2)

        already_invoiced = (
            db.query(func.coalesce(func.sum(models.InvoiceLine.qty), 0.0))
            .join(models.Invoice, models.Invoice.id == models.InvoiceLine.invoice_id)
            .filter(
                models.Invoice.sales_order_id == order.id,
                models.InvoiceLine.item_id == item_id,
                models.Invoice.status == models.InvoiceStatus.POSTED,
            )
            .scalar()
        )
        already_invoiced = round(float(already_invoiced), 2)

        if already_invoiced > delivered_after_cancel:
            raise HTTPException(
                status_code=400,
                detail=(
                    "Cannot cancel delivery note because invoiced quantity would exceed delivered quantity "
                    f"for item {item_id}"
                ),
            )

    for line in delivery.lines:
        item = db.get(models.Item, line.item_id)
        if not item:
            raise HTTPException(status_code=404, detail=f"Item {line.item_id} not found")

        item.stock_qty = round(item.stock_qty + line.qty, 2)
        db.add(
            models.StockMovement(
                item_id=line.item_id,
                movement_type=models.MovementType.IN,
                qty=line.qty,
                reason="Delivery note canceled",
                reference=f"delivery_note:cancel:{delivery.id}",
            )
        )

    delivery.status = models.DeliveryStatus.CANCELED
    db.add(delivery)
    db.flush()

    _recalculate_sales_order_status_from_deliveries(db, order)
    db.add(order)

    db.commit()
    db.refresh(delivery)
    return delivery


def create_purchase_bill(db: Session, payload: PurchaseBillCreate) -> models.PurchaseBill:
    _ensure_period_open(db, payload.bill_date)

    party = db.get(models.Party, payload.party_id)
    if not party:
        raise HTTPException(status_code=404, detail="Party not found")

    if party.party_type == models.PartyType.CUSTOMER:
        raise HTTPException(status_code=400, detail="Selected party is not a supplier")

    due_date = payload.bill_date + timedelta(days=party.payment_terms_days)

    bill = models.PurchaseBill(
        party_id=payload.party_id,
        bill_date=payload.bill_date,
        due_date=due_date,
        status=models.InvoiceStatus.POSTED,
    )

    subtotal = 0.0
    tax_total = 0.0

    for line in payload.lines:
        item = db.get(models.Item, line.item_id)
        if not item:
            raise HTTPException(status_code=404, detail=f"Item {line.item_id} not found")

        net, tax, total = _calculate_line_total(line.qty, line.unit_price, item.tax_rate)
        subtotal += net
        tax_total += tax

        bill.lines.append(
            models.PurchaseBillLine(
                item_id=item.id,
                qty=line.qty,
                unit_price=line.unit_price,
                tax_rate=item.tax_rate,
                line_total=total,
            )
        )

        item.stock_qty = round(item.stock_qty + line.qty, 2)
        db.add(
            models.StockMovement(
                item_id=item.id,
                movement_type=models.MovementType.IN,
                qty=line.qty,
                reason="Purchase bill posted",
                reference="purchase_bill:new",
            )
        )

    bill.subtotal = round(subtotal, 2)
    bill.tax_total = round(tax_total, 2)
    bill.grand_total = round(subtotal + tax_total, 2)

    db.add(bill)
    db.flush()
    _post_purchase_bill_journal(db, bill)
    db.commit()
    db.refresh(bill)
    return bill


def create_sales_return(db: Session, payload: SalesReturnCreate) -> models.SalesReturn:
    _ensure_period_open(db, payload.return_date)

    invoice = db.get(models.Invoice, payload.invoice_id)
    if not invoice:
        raise HTTPException(status_code=404, detail="Invoice not found")
    if invoice.status != models.InvoiceStatus.POSTED:
        raise HTTPException(status_code=400, detail="Only posted invoices can be returned")

    invoice_lines_map = {line.id: line for line in invoice.lines}

    sales_return = models.SalesReturn(
        party_id=invoice.party_id,
        invoice_id=invoice.id,
        return_date=payload.return_date,
        status=models.SalesReturnStatus.POSTED,
    )

    subtotal = 0.0
    tax_total = 0.0

    for line in payload.lines:
        invoice_line = invoice_lines_map.get(line.invoice_line_id)
        if not invoice_line:
            raise HTTPException(status_code=404, detail=f"Invoice line {line.invoice_line_id} not found")

        already_returned = (
            db.query(func.coalesce(func.sum(models.SalesReturnLine.qty), 0.0))
            .join(models.SalesReturn, models.SalesReturn.id == models.SalesReturnLine.sales_return_id)
            .filter(
                models.SalesReturn.invoice_id == invoice.id,
                models.SalesReturnLine.invoice_line_id == invoice_line.id,
                models.SalesReturn.status == models.SalesReturnStatus.POSTED,
            )
            .scalar()
        )
        remaining = round(invoice_line.qty - float(already_returned), 2)
        if line.qty > remaining:
            raise HTTPException(
                status_code=400,
                detail=f"Return qty exceeds remaining for invoice line {invoice_line.id}. Remaining={remaining}",
            )

        net, tax, total = _calculate_line_total(line.qty, invoice_line.unit_price, invoice_line.tax_rate)
        subtotal += net
        tax_total += tax

        sales_return.lines.append(
            models.SalesReturnLine(
                invoice_line_id=invoice_line.id,
                item_id=invoice_line.item_id,
                qty=line.qty,
                unit_price=invoice_line.unit_price,
                tax_rate=invoice_line.tax_rate,
                line_total=total,
            )
        )

        item = db.get(models.Item, invoice_line.item_id)
        if not item:
            raise HTTPException(status_code=404, detail=f"Item {invoice_line.item_id} not found")
        item.stock_qty = round(item.stock_qty + line.qty, 2)

        db.add(
            models.StockMovement(
                item_id=invoice_line.item_id,
                movement_type=models.MovementType.IN,
                qty=line.qty,
                reason="Sales return posted",
                reference="sales_return:new",
            )
        )

    sales_return.subtotal = round(subtotal, 2)
    sales_return.tax_total = round(tax_total, 2)
    sales_return.grand_total = round(subtotal + tax_total, 2)

    db.add(sales_return)
    db.flush()
    _post_sales_return_journal(db, sales_return)
    db.commit()
    db.refresh(sales_return)
    return sales_return


def cancel_sales_return(db: Session, sales_return_id: int) -> models.SalesReturn:
    _ensure_period_open(db, date.today())

    sales_return = db.get(models.SalesReturn, sales_return_id)
    if not sales_return:
        raise HTTPException(status_code=404, detail="Sales return not found")
    if sales_return.status == models.SalesReturnStatus.CANCELED:
        raise HTTPException(status_code=400, detail="Sales return is already canceled")

    for line in sales_return.lines:
        item = db.get(models.Item, line.item_id)
        if not item:
            raise HTTPException(status_code=404, detail=f"Item {line.item_id} not found")
        if item.stock_qty < line.qty:
            raise HTTPException(
                status_code=400,
                detail=(
                    f"Insufficient stock to cancel sales return for item {item.sku}. "
                    f"Available={item.stock_qty}, required={line.qty}"
                ),
            )

    for line in sales_return.lines:
        item = db.get(models.Item, line.item_id)
        item.stock_qty = round(item.stock_qty - line.qty, 2)
        db.add(
            models.StockMovement(
                item_id=line.item_id,
                movement_type=models.MovementType.OUT,
                qty=line.qty,
                reason="Sales return canceled",
                reference=f"sales_return:cancel:{sales_return.id}",
            )
        )

    sales_return.status = models.SalesReturnStatus.CANCELED
    db.add(sales_return)
    db.flush()
    _post_sales_return_cancel_journal(db, sales_return)
    db.commit()
    db.refresh(sales_return)
    return sales_return


def create_purchase_return(db: Session, payload: PurchaseReturnCreate) -> models.PurchaseReturn:
    _ensure_period_open(db, payload.return_date)

    bill = db.get(models.PurchaseBill, payload.purchase_bill_id)
    if not bill:
        raise HTTPException(status_code=404, detail="Purchase bill not found")
    if bill.status != models.InvoiceStatus.POSTED:
        raise HTTPException(status_code=400, detail="Only posted purchase bills can be returned")

    bill_lines_map = {line.id: line for line in bill.lines}

    purchase_return = models.PurchaseReturn(
        party_id=bill.party_id,
        purchase_bill_id=bill.id,
        return_date=payload.return_date,
        status=models.PurchaseReturnStatus.POSTED,
    )

    subtotal = 0.0
    tax_total = 0.0

    for line in payload.lines:
        bill_line = bill_lines_map.get(line.purchase_bill_line_id)
        if not bill_line:
            raise HTTPException(status_code=404, detail=f"Purchase bill line {line.purchase_bill_line_id} not found")

        already_returned = (
            db.query(func.coalesce(func.sum(models.PurchaseReturnLine.qty), 0.0))
            .join(models.PurchaseReturn, models.PurchaseReturn.id == models.PurchaseReturnLine.purchase_return_id)
            .filter(
                models.PurchaseReturn.purchase_bill_id == bill.id,
                models.PurchaseReturnLine.purchase_bill_line_id == bill_line.id,
                models.PurchaseReturn.status == models.PurchaseReturnStatus.POSTED,
            )
            .scalar()
        )
        remaining = round(bill_line.qty - float(already_returned), 2)
        if line.qty > remaining:
            raise HTTPException(
                status_code=400,
                detail=(
                    f"Return qty exceeds remaining for purchase bill line {bill_line.id}. "
                    f"Remaining={remaining}"
                ),
            )

        item = db.get(models.Item, bill_line.item_id)
        if not item:
            raise HTTPException(status_code=404, detail=f"Item {bill_line.item_id} not found")
        if item.stock_qty < line.qty:
            raise HTTPException(
                status_code=400,
                detail=f"Insufficient stock for item {item.sku}. Available={item.stock_qty}, requested={line.qty}",
            )

        net, tax, total = _calculate_line_total(line.qty, bill_line.unit_price, bill_line.tax_rate)
        subtotal += net
        tax_total += tax

        purchase_return.lines.append(
            models.PurchaseReturnLine(
                purchase_bill_line_id=bill_line.id,
                item_id=bill_line.item_id,
                qty=line.qty,
                unit_price=bill_line.unit_price,
                tax_rate=bill_line.tax_rate,
                line_total=total,
            )
        )

        item.stock_qty = round(item.stock_qty - line.qty, 2)
        db.add(
            models.StockMovement(
                item_id=bill_line.item_id,
                movement_type=models.MovementType.OUT,
                qty=line.qty,
                reason="Purchase return posted",
                reference="purchase_return:new",
            )
        )

    purchase_return.subtotal = round(subtotal, 2)
    purchase_return.tax_total = round(tax_total, 2)
    purchase_return.grand_total = round(subtotal + tax_total, 2)

    db.add(purchase_return)
    db.flush()
    _post_purchase_return_journal(db, purchase_return)
    db.commit()
    db.refresh(purchase_return)
    return purchase_return


def cancel_purchase_return(db: Session, purchase_return_id: int) -> models.PurchaseReturn:
    _ensure_period_open(db, date.today())

    purchase_return = db.get(models.PurchaseReturn, purchase_return_id)
    if not purchase_return:
        raise HTTPException(status_code=404, detail="Purchase return not found")
    if purchase_return.status == models.PurchaseReturnStatus.CANCELED:
        raise HTTPException(status_code=400, detail="Purchase return is already canceled")

    for line in purchase_return.lines:
        item = db.get(models.Item, line.item_id)
        if not item:
            raise HTTPException(status_code=404, detail=f"Item {line.item_id} not found")
        item.stock_qty = round(item.stock_qty + line.qty, 2)
        db.add(
            models.StockMovement(
                item_id=line.item_id,
                movement_type=models.MovementType.IN,
                qty=line.qty,
                reason="Purchase return canceled",
                reference=f"purchase_return:cancel:{purchase_return.id}",
            )
        )

    purchase_return.status = models.PurchaseReturnStatus.CANCELED
    db.add(purchase_return)
    db.flush()
    _post_purchase_return_cancel_journal(db, purchase_return)
    db.commit()
    db.refresh(purchase_return)
    return purchase_return


def apply_stock_movement(db: Session, movement: models.StockMovement) -> models.StockMovement:
    item = db.get(models.Item, movement.item_id)
    if not item:
        raise HTTPException(status_code=404, detail="Item not found")

    if movement.movement_type == models.MovementType.IN:
        item.stock_qty = round(item.stock_qty + movement.qty, 2)
    elif movement.movement_type == models.MovementType.OUT:
        if item.stock_qty < movement.qty:
            raise HTTPException(status_code=400, detail="Insufficient stock")
        item.stock_qty = round(item.stock_qty - movement.qty, 2)
    else:
        item.stock_qty = round(item.stock_qty + movement.qty, 2)

    db.add(movement)
    db.commit()
    db.refresh(movement)
    return movement


def create_payment(db: Session, payload: PaymentCreate) -> models.Payment:
    _ensure_period_open(db, payload.payment_date)

    party = db.get(models.Party, payload.party_id)
    if not party:
        raise HTTPException(status_code=404, detail="Party not found")

    total_allocated_receipts = round(sum(a.allocated_amount for a in payload.allocations), 2)
    total_allocated_bills = round(sum(a.allocated_amount for a in payload.bill_allocations), 2)
    total_allocated = round(total_allocated_receipts + total_allocated_bills, 2)
    if total_allocated > round(payload.amount, 2):
        raise HTTPException(status_code=400, detail="Total allocations cannot exceed payment amount")

    payment = models.Payment(
        party_id=payload.party_id,
        payment_type=payload.payment_type,
        amount=payload.amount,
        payment_date=payload.payment_date,
        payment_mode=payload.payment_mode,
        reference=payload.reference,
        unapplied_amount=round(payload.amount - total_allocated, 2),
    )

    if payload.payment_type == models.PaymentType.RECEIPT:
        if payload.bill_allocations:
            raise HTTPException(status_code=400, detail="Bill allocations are not valid for receipt type")

        for allocation in payload.allocations:
            invoice = db.get(models.Invoice, allocation.invoice_id)
            if not invoice:
                raise HTTPException(status_code=404, detail=f"Invoice {allocation.invoice_id} not found")
            if invoice.party_id != payload.party_id:
                raise HTTPException(status_code=400, detail="Invoice does not belong to payment party")
            if invoice.status != models.InvoiceStatus.POSTED:
                raise HTTPException(status_code=400, detail=f"Invoice {invoice.id} is not posted")

            already_allocated = (
                db.query(func.coalesce(func.sum(models.PaymentAllocation.allocated_amount), 0.0))
                .join(models.Payment, models.Payment.id == models.PaymentAllocation.payment_id)
                .filter(
                    models.PaymentAllocation.invoice_id == invoice.id,
                    models.Payment.payment_type == models.PaymentType.RECEIPT,
                )
                .scalar()
            )
            remaining = round(invoice.grand_total - float(already_allocated), 2)
            if allocation.allocated_amount > remaining:
                raise HTTPException(
                    status_code=400,
                    detail=f"Allocation exceeds outstanding for invoice {invoice.id}. Remaining={remaining}",
                )

            payment.allocations.append(
                models.PaymentAllocation(
                    invoice_id=invoice.id,
                    allocated_amount=allocation.allocated_amount,
                )
            )
    else:
        if payload.allocations:
            raise HTTPException(status_code=400, detail="Invoice allocations are not valid for payment type")

        for allocation in payload.bill_allocations:
            bill = db.get(models.PurchaseBill, allocation.purchase_bill_id)
            if not bill:
                raise HTTPException(status_code=404, detail=f"Purchase bill {allocation.purchase_bill_id} not found")
            if bill.party_id != payload.party_id:
                raise HTTPException(status_code=400, detail="Purchase bill does not belong to payment party")
            if bill.status != models.InvoiceStatus.POSTED:
                raise HTTPException(status_code=400, detail=f"Purchase bill {bill.id} is not posted")

            already_allocated = (
                db.query(func.coalesce(func.sum(models.PaymentBillAllocation.allocated_amount), 0.0))
                .join(models.Payment, models.Payment.id == models.PaymentBillAllocation.payment_id)
                .filter(
                    models.PaymentBillAllocation.purchase_bill_id == bill.id,
                    models.Payment.payment_type == models.PaymentType.PAYMENT,
                )
                .scalar()
            )
            remaining = round(bill.grand_total - float(already_allocated), 2)
            if allocation.allocated_amount > remaining:
                raise HTTPException(
                    status_code=400,
                    detail=f"Allocation exceeds outstanding for purchase bill {bill.id}. Remaining={remaining}",
                )

            payment.bill_allocations.append(
                models.PaymentBillAllocation(
                    purchase_bill_id=bill.id,
                    allocated_amount=allocation.allocated_amount,
                )
            )

    db.add(payment)
    db.flush()
    _post_payment_journal(db, payment, total_allocated)
    db.commit()
    db.refresh(payment)
    return payment
