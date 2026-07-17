from __future__ import annotations

from datetime import date, datetime, timezone

from fastapi import HTTPException
from sqlalchemy import func, or_, text
from sqlalchemy.orm import Session

from app.models import (
    Invoice,
    InvoiceLine,
    LedgerEntry,
    LedgerEntryStatus,
    LedgerVoucherType,
    MovementType,
    Party,
    Payment,
    PaymentType,
    SalesReturn,
    SalesReturnLine,
    SalesReturnStatus,
    StockMovement,
)
from app.schemas import SalesReturnModuleCreate, SalesReturnModuleUpdate

_ALLOWED_STATUSES = {"pending", "approved", "refunded", "cancelled"}


def ensure_sales_return_columns(db: Session) -> None:
    columns = {row[1] for row in db.execute(text("PRAGMA table_info(sales_returns)")).fetchall()}

    if "return_number" not in columns:
        db.execute(text("ALTER TABLE sales_returns ADD COLUMN return_number TEXT"))
    if "workflow_status" not in columns:
        db.execute(text("ALTER TABLE sales_returns ADD COLUMN workflow_status TEXT DEFAULT 'pending'"))
    if "reason" not in columns:
        db.execute(text("ALTER TABLE sales_returns ADD COLUMN reason TEXT DEFAULT ''"))
    if "remarks" not in columns:
        db.execute(text("ALTER TABLE sales_returns ADD COLUMN remarks TEXT DEFAULT ''"))
    if "refund_amount" not in columns:
        db.execute(text("ALTER TABLE sales_returns ADD COLUMN refund_amount FLOAT DEFAULT 0"))
    if "created_by" not in columns:
        db.execute(text("ALTER TABLE sales_returns ADD COLUMN created_by TEXT DEFAULT 'system'"))
    if "updated_by" not in columns:
        db.execute(text("ALTER TABLE sales_returns ADD COLUMN updated_by TEXT"))
    if "updated_at" not in columns:
        db.execute(text("ALTER TABLE sales_returns ADD COLUMN updated_at DATETIME"))
    if "is_deleted" not in columns:
        db.execute(text("ALTER TABLE sales_returns ADD COLUMN is_deleted INTEGER DEFAULT 0"))
    if "deleted_by" not in columns:
        db.execute(text("ALTER TABLE sales_returns ADD COLUMN deleted_by TEXT"))
    if "deleted_at" not in columns:
        db.execute(text("ALTER TABLE sales_returns ADD COLUMN deleted_at DATETIME"))

    db.commit()

    invoice_columns = {row[1] for row in db.execute(text("PRAGMA table_info(invoices)")).fetchall()}
    if "invoice_number" not in invoice_columns:
        db.execute(text("ALTER TABLE invoices ADD COLUMN invoice_number TEXT"))
        db.commit()


def _next_invoice_number(db: Session, invoice_date: date) -> str:
    prefix = f"INV-{invoice_date.strftime('%Y%m%d')}-"
    count = (
        db.query(func.count(Invoice.id))
        .filter(Invoice.invoice_number.like(f"{prefix}%"))
        .scalar()
        or 0
    )
    candidate = f"{prefix}{count + 1:03d}"
    while db.query(Invoice).filter(Invoice.invoice_number == candidate).first():
        count += 1
        candidate = f"{prefix}{count + 1:03d}"
    return candidate


def _ensure_invoices_have_numbers(db: Session, invoices: list[Invoice]) -> None:
    changed = False
    for invoice in invoices:
        if invoice and not invoice.invoice_number:
            invoice.invoice_number = _next_invoice_number(db, invoice.invoice_date)
            db.add(invoice)
            changed = True
    if changed:
        db.commit()
        for invoice in invoices:
            if invoice:
                db.refresh(invoice)


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _normalize_status(value: str | None) -> str:
    normalized = (value or "pending").strip().lower()
    if normalized not in _ALLOWED_STATUSES:
        raise HTTPException(status_code=422, detail="Invalid sales return status")
    return normalized


def _legacy_status_for_workflow(workflow_status: str) -> SalesReturnStatus:
    mapping = {
        "pending": SalesReturnStatus.DRAFT,
        "approved": SalesReturnStatus.POSTED,
        "refunded": SalesReturnStatus.POSTED,
        "cancelled": SalesReturnStatus.CANCELED,
    }
    return mapping.get(workflow_status, SalesReturnStatus.DRAFT)


def _next_return_number(db: Session, return_date: date) -> str:
    prefix = f"SR-{return_date.strftime('%Y%m%d')}-"
    count = (
        db.query(func.count(SalesReturn.id))
        .filter(SalesReturn.return_number.like(f"{prefix}%"))
        .scalar()
        or 0
    )
    candidate = f"{prefix}{count + 1:03d}"
    while db.query(SalesReturn).filter(SalesReturn.return_number == candidate).first():
        count += 1
        candidate = f"{prefix}{count + 1:03d}"
    return candidate


def _active_returns_for_invoice_line(
    db: Session,
    *,
    invoice_line_id: int,
    exclude_sales_return_id: int | None = None,
) -> float:
    query = (
        db.query(func.coalesce(func.sum(SalesReturnLine.qty), 0.0))
        .join(SalesReturn, SalesReturn.id == SalesReturnLine.sales_return_id)
        .filter(SalesReturnLine.invoice_line_id == invoice_line_id)
        .filter(or_(SalesReturn.is_deleted.is_(False), SalesReturn.is_deleted.is_(None)))
        .filter(SalesReturn.workflow_status != "cancelled")
    )
    if exclude_sales_return_id is not None:
        query = query.filter(SalesReturn.id != exclude_sales_return_id)
    value = query.scalar() or 0.0
    return float(value)


def _validate_invoice(db: Session, invoice_id: int, party_id: int | None = None) -> Invoice:
    invoice = db.get(Invoice, invoice_id)
    if not invoice:
        raise HTTPException(status_code=404, detail="Original invoice not found")
    if party_id is not None and invoice.party_id != party_id:
        raise HTTPException(status_code=422, detail="Selected invoice does not belong to selected customer")
    return invoice


def _validate_customer(db: Session, party_id: int) -> Party:
    party = db.get(Party, party_id)
    if not party:
        raise HTTPException(status_code=404, detail="Customer not found")

    party_type = str(party.party_type.value if hasattr(party.party_type, "value") else party.party_type)
    if party_type not in {"customer", "both"}:
        raise HTTPException(status_code=422, detail="Selected party is not a customer")
    return party


def _upsert_lines(
    db: Session,
    sales_return: SalesReturn,
    lines: list,
    *,
    exclude_sales_return_id: int | None = None,
) -> tuple[float, float]:
    sales_return.lines.clear()

    subtotal = 0.0
    tax_total = 0.0

    for line in lines:
        invoice_line = db.get(InvoiceLine, line.invoice_line_id)
        if not invoice_line:
            raise HTTPException(status_code=404, detail=f"Invoice line {line.invoice_line_id} not found")

        already_returned = _active_returns_for_invoice_line(
            db,
            invoice_line_id=invoice_line.id,
            exclude_sales_return_id=exclude_sales_return_id,
        )
        allowed_qty = float(invoice_line.qty) - already_returned
        if float(line.qty) > allowed_qty + 1e-9:
            raise HTTPException(
                status_code=422,
                detail=(
                    f"Return quantity exceeds sold quantity for invoice line {invoice_line.id}. "
                    f"Allowed: {max(allowed_qty, 0):.2f}"
                ),
            )

        net = float(line.qty) * float(invoice_line.unit_price)
        tax = net * (float(invoice_line.tax_rate or 0) / 100.0)
        total = net + tax

        subtotal += net
        tax_total += tax

        sales_return.lines.append(
            SalesReturnLine(
                invoice_line_id=invoice_line.id,
                item_id=invoice_line.item_id,
                qty=float(line.qty),
                unit_price=float(invoice_line.unit_price),
                tax_rate=float(invoice_line.tax_rate or 0),
                line_total=round(total, 2),
            )
        )

    return round(subtotal, 2), round(tax_total, 2)


def _serialize(sales_return: SalesReturn) -> dict:
    party = sales_return.party
    invoice = sales_return.invoice

    stock_refs = [
        f"sales_return:reverse_stock:{sales_return.id}:line:{line.id}"
        for line in sales_return.lines
    ]
    stock_reversed = False
    if stock_refs and sales_return._sa_instance_state.session:
        stock_reversed = (
            sales_return._sa_instance_state.session.query(func.count(StockMovement.id))
            .filter(StockMovement.reference.in_(stock_refs))
            .scalar()
            or 0
        ) >= len(stock_refs)

    payment_reference = f"sales_return_refund:{sales_return.id}"
    refund_payment = None
    if sales_return._sa_instance_state.session:
        refund_payment = (
            sales_return._sa_instance_state.session.query(Payment)
            .filter(Payment.reference == payment_reference)
            .first()
        )

    ledger_reference = f"sales_return_ledger:{sales_return.id}"
    ledger_entries = []
    if sales_return._sa_instance_state.session:
        ledger_entries = (
            sales_return._sa_instance_state.session.query(LedgerEntry)
            .filter(
                LedgerEntry.source_module == "sales_return",
                LedgerEntry.source_id == sales_return.id,
                LedgerEntry.reference == ledger_reference,
            )
            .order_by(LedgerEntry.id.asc())
            .all()
        )

    history: list[dict] = []
    if sales_return.created_at:
        history.append(
            {
                "event": "created",
                "actor": sales_return.created_by or "system",
                "occurred_at": sales_return.created_at,
                "details": "Sales return created",
            }
        )
    if sales_return.updated_at:
        history.append(
            {
                "event": "updated",
                "actor": sales_return.updated_by or "system",
                "occurred_at": sales_return.updated_at,
                "details": "Sales return updated",
            }
        )

    if stock_reversed:
        history.append(
            {
                "event": "stock_reversed",
                "actor": sales_return.updated_by or sales_return.created_by or "system",
                "occurred_at": sales_return.updated_at or sales_return.created_at,
                "details": "Stock quantities were increased for returned items",
            }
        )
    if refund_payment:
        history.append(
            {
                "event": "refund_processed",
                "actor": refund_payment.created_by or "system",
                "occurred_at": refund_payment.created_at,
                "details": f"Refund payment posted ({refund_payment.payment_number or ('PAY-' + str(refund_payment.id))})",
            }
        )
    if ledger_entries:
        history.append(
            {
                "event": "ledger_posted",
                "actor": sales_return.updated_by or sales_return.created_by or "system",
                "occurred_at": sales_return.updated_at or sales_return.created_at,
                "details": f"{len(ledger_entries)} ledger entry rows posted",
            }
        )
    history.sort(key=lambda event: event["occurred_at"], reverse=True)

    notes: list[str] = []
    if sales_return.remarks:
        notes.append(sales_return.remarks)

    return {
        "id": sales_return.id,
        "return_number": sales_return.return_number or f"SR-{sales_return.id}",
        "invoice_id": sales_return.invoice_id,
        "invoice_number": invoice.invoice_number if invoice else "",
        "party_id": sales_return.party_id,
        "customer": party.name if party else "Unknown",
        "return_date": sales_return.return_date,
        "reason": sales_return.reason or "",
        "remarks": sales_return.remarks or "",
        "refund_amount": round(float(sales_return.refund_amount or 0), 2),
        "status": sales_return.workflow_status or "pending",
        "created_by": sales_return.created_by or "system",
        "created_at": sales_return.created_at or _utc_now(),
        "updated_by": sales_return.updated_by,
        "updated_at": sales_return.updated_at,
        "lines": [
            {
                "invoice_line_id": line.invoice_line_id,
                "item_id": line.item_id,
                "item_name": line.item.name if line.item else "Unknown",
                "sold_qty": float(line.invoice_line.qty) if line.invoice_line else float(line.qty),
                "returned_qty": float(line.qty),
                "qty": float(line.qty),
                "unit_price": float(line.unit_price),
                "tax_rate": float(line.tax_rate),
                "line_total": float(line.line_total),
            }
            for line in sales_return.lines
        ],
        "history": history,
        "notes": notes,
        "workflow": {
            "stock_reversed": stock_reversed,
            "refund_processed": bool(refund_payment),
            "refund_payment_id": refund_payment.id if refund_payment else None,
            "ledger_posted": bool(ledger_entries),
            "ledger_entry_ids": [entry.id for entry in ledger_entries],
        },
    }


def _next_ledger_voucher_number(db: Session, transaction_date: date) -> str:
    prefix = f"VCH-{transaction_date.strftime('%Y%m%d')}-"
    count = (
        db.query(func.count(LedgerEntry.id))
        .filter(LedgerEntry.voucher_number.like(f"{prefix}%"))
        .scalar()
        or 0
    )
    candidate = f"{prefix}{count + 1:03d}"
    while db.query(LedgerEntry).filter(LedgerEntry.voucher_number == candidate).first():
        count += 1
        candidate = f"{prefix}{count + 1:03d}"
    return candidate


def _get_active_sales_return(db: Session, sales_return_id: int) -> SalesReturn:
    sales_return = (
        db.query(SalesReturn)
        .filter(SalesReturn.id == sales_return_id)
        .filter(or_(SalesReturn.is_deleted.is_(False), SalesReturn.is_deleted.is_(None)))
        .first()
    )
    if not sales_return:
        raise HTTPException(status_code=404, detail="Sales return not found")
    return sales_return


def list_sales_returns(
    db: Session,
    *,
    page: int = 1,
    page_size: int = 25,
    search: str | None = None,
    customer_id: int | None = None,
    status: str | None = None,
    reason: str | None = None,
    start_date: date | None = None,
    end_date: date | None = None,
) -> dict:
    ensure_sales_return_columns(db)
    query = (
        db.query(SalesReturn)
        .join(Party, Party.id == SalesReturn.party_id)
        .join(Invoice, Invoice.id == SalesReturn.invoice_id)
        .filter(or_(SalesReturn.is_deleted.is_(False), SalesReturn.is_deleted.is_(None)))
    )

    if search:
        search_value = search.strip()
        like = f"%{search_value}%"
        query = query.filter(
            or_(
                SalesReturn.return_number.ilike(like),
                Invoice.invoice_number.ilike(like),
                SalesReturn.reason.ilike(like),
                SalesReturn.remarks.ilike(like),
                Party.name.ilike(like),
            )
        )
        if search_value.isdigit():
            query = query.union(
                db.query(SalesReturn)
                .join(Party, Party.id == SalesReturn.party_id)
                .join(Invoice, Invoice.id == SalesReturn.invoice_id)
                .filter(or_(SalesReturn.is_deleted.is_(False), SalesReturn.is_deleted.is_(None)))
                .filter(Invoice.id == int(search_value))
            )
    if customer_id is not None:
        query = query.filter(SalesReturn.party_id == customer_id)
    if status and status != "all":
        query = query.filter(SalesReturn.workflow_status == _normalize_status(status))
    if reason and reason != "all":
        query = query.filter(SalesReturn.reason.ilike(f"%{reason.strip()}%"))
    if start_date is not None:
        query = query.filter(SalesReturn.return_date >= start_date)
    if end_date is not None:
        query = query.filter(SalesReturn.return_date <= end_date)

    total = query.count()
    rows = (
        query.order_by(SalesReturn.return_date.desc(), SalesReturn.id.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )

    _ensure_invoices_have_numbers(db, [row.invoice for row in rows if row.invoice])

    return {
        "items": [_serialize(row) for row in rows],
        "total": total,
        "page": page,
        "page_size": page_size,
    }


def get_sales_return(db: Session, sales_return_id: int) -> dict:
    ensure_sales_return_columns(db)
    sales_return = _get_active_sales_return(db, sales_return_id)
    if sales_return.invoice:
        _ensure_invoices_have_numbers(db, [sales_return.invoice])
    return _serialize(sales_return)


def create_sales_return(db: Session, payload: SalesReturnModuleCreate) -> dict:
    ensure_sales_return_columns(db)

    _validate_customer(db, payload.party_id)
    invoice = _validate_invoice(db, payload.invoice_id, payload.party_id)
    _ensure_invoices_have_numbers(db, [invoice])

    workflow_status = _normalize_status(payload.status)

    sales_return = SalesReturn(
        return_number=_next_return_number(db, payload.return_date),
        party_id=payload.party_id,
        invoice_id=payload.invoice_id,
        return_date=payload.return_date,
        workflow_status=workflow_status,
        status=_legacy_status_for_workflow(workflow_status),
        reason=(payload.reason or "").strip(),
        remarks=(payload.remarks or "").strip(),
        created_by=(payload.created_by or "system").strip() or "system",
        created_at=_utc_now(),
    )

    subtotal, tax_total = _upsert_lines(db, sales_return, payload.lines)
    sales_return.subtotal = subtotal
    sales_return.tax_total = tax_total
    sales_return.grand_total = round(subtotal + tax_total, 2)
    sales_return.refund_amount = sales_return.grand_total

    if invoice.party_id != sales_return.party_id:
        raise HTTPException(status_code=422, detail="Selected invoice does not belong to selected customer")

    db.add(sales_return)
    db.commit()
    db.refresh(sales_return)

    return _serialize(sales_return)


def update_sales_return(db: Session, sales_return_id: int, payload: SalesReturnModuleUpdate) -> dict:
    ensure_sales_return_columns(db)
    sales_return = _get_active_sales_return(db, sales_return_id)

    next_party_id = payload.party_id if payload.party_id is not None else sales_return.party_id
    next_invoice_id = payload.invoice_id if payload.invoice_id is not None else sales_return.invoice_id

    _validate_customer(db, next_party_id)
    invoice = _validate_invoice(db, next_invoice_id, next_party_id)
    _ensure_invoices_have_numbers(db, [invoice])

    sales_return.party_id = next_party_id
    sales_return.invoice_id = next_invoice_id

    if payload.return_date is not None:
        sales_return.return_date = payload.return_date
    if payload.reason is not None:
        sales_return.reason = payload.reason.strip()
    if payload.remarks is not None:
        sales_return.remarks = payload.remarks.strip()
    if payload.status is not None:
        sales_return.workflow_status = _normalize_status(payload.status)
        sales_return.status = _legacy_status_for_workflow(sales_return.workflow_status)

    if payload.lines is not None:
        subtotal, tax_total = _upsert_lines(
            db,
            sales_return,
            payload.lines,
            exclude_sales_return_id=sales_return.id,
        )
    else:
        subtotal = float(sales_return.subtotal or 0)
        tax_total = float(sales_return.tax_total or 0)

    sales_return.subtotal = round(subtotal, 2)
    sales_return.tax_total = round(tax_total, 2)
    sales_return.grand_total = round(subtotal + tax_total, 2)
    sales_return.refund_amount = sales_return.grand_total

    sales_return.updated_by = (payload.updated_by or "system").strip() or "system"
    sales_return.updated_at = _utc_now()

    db.add(sales_return)
    db.commit()
    db.refresh(sales_return)

    return _serialize(sales_return)


def delete_sales_return(db: Session, sales_return_id: int, *, deleted_by: str = "system") -> dict:
    ensure_sales_return_columns(db)
    sales_return = _get_active_sales_return(db, sales_return_id)

    sales_return.workflow_status = "cancelled"
    sales_return.status = SalesReturnStatus.CANCELED
    sales_return.is_deleted = True
    sales_return.deleted_by = deleted_by.strip() or "system"
    sales_return.deleted_at = _utc_now()
    sales_return.updated_by = deleted_by.strip() or "system"
    sales_return.updated_at = _utc_now()

    db.add(sales_return)
    db.commit()

    return {"id": sales_return_id, "deleted": True}


def summary(db: Session) -> dict:
    ensure_sales_return_columns(db)
    query = db.query(SalesReturn).filter(or_(SalesReturn.is_deleted.is_(False), SalesReturn.is_deleted.is_(None)))

    total_returns = query.count()
    pending_returns = query.filter(SalesReturn.workflow_status == "pending").count()
    approved_returns = query.filter(SalesReturn.workflow_status == "approved").count()
    refunded_returns = query.filter(SalesReturn.workflow_status == "refunded").count()

    return {
        "total_returns": int(total_returns),
        "pending_returns": int(pending_returns),
        "approved_returns": int(approved_returns),
        "refunded_returns": int(refunded_returns),
    }


def process_refund(db: Session, sales_return_id: int) -> dict:
    ensure_sales_return_columns(db)
    sales_return = _get_active_sales_return(db, sales_return_id)

    if sales_return.workflow_status == "cancelled":
        raise HTTPException(status_code=400, detail="Cancelled sales return cannot be refunded")

    reference = f"sales_return_refund:{sales_return.id}"
    existing_payment = db.query(Payment).filter(Payment.reference == reference).first()
    if existing_payment:
        if sales_return.workflow_status != "refunded":
            sales_return.workflow_status = "refunded"
            sales_return.status = _legacy_status_for_workflow("refunded")
            sales_return.updated_by = "system"
            sales_return.updated_at = _utc_now()
            db.add(sales_return)
            db.commit()
            db.refresh(sales_return)
        return {
            "implemented": True,
            "already_processed": True,
            "sales_return": _serialize(sales_return),
            "payment_id": existing_payment.id,
            "payment_number": existing_payment.payment_number,
        }

    payment_number = f"PMT-SR-{sales_return.return_date.strftime('%Y%m%d')}-{sales_return.id:03d}"
    payment = Payment(
        payment_number=payment_number,
        party_id=sales_return.party_id,
        payment_type=PaymentType.PAYMENT,
        amount=round(float(sales_return.refund_amount or sales_return.grand_total or 0), 2),
        payment_date=sales_return.return_date,
        payment_mode="bank",
        reference=reference,
        status="posted",
        remarks=f"Refund for sales return {sales_return.return_number or sales_return.id}",
        unapplied_amount=0.0,
        created_by="system",
        created_at=_utc_now(),
    )
    db.add(payment)

    sales_return.workflow_status = "refunded"
    sales_return.status = _legacy_status_for_workflow("refunded")
    sales_return.updated_by = "system"
    sales_return.updated_at = _utc_now()
    db.add(sales_return)

    db.commit()
    db.refresh(sales_return)
    db.refresh(payment)

    return {
        "implemented": True,
        "already_processed": False,
        "sales_return": _serialize(sales_return),
        "payment_id": payment.id,
        "payment_number": payment.payment_number,
    }


def reverse_stock(db: Session, sales_return_id: int) -> dict:
    ensure_sales_return_columns(db)
    sales_return = _get_active_sales_return(db, sales_return_id)

    if sales_return.workflow_status == "cancelled":
        raise HTTPException(status_code=400, detail="Cancelled sales return cannot reverse stock")

    created = 0
    for line in sales_return.lines:
        reference = f"sales_return:reverse_stock:{sales_return.id}:line:{line.id}"
        existing = db.query(StockMovement).filter(StockMovement.reference == reference).first()
        if existing:
            continue

        item = line.item
        if not item:
            raise HTTPException(status_code=404, detail=f"Item not found for line {line.id}")

        item.stock_qty = round(float(item.stock_qty or 0) + float(line.qty), 2)
        db.add(item)
        db.add(
            StockMovement(
                item_id=item.id,
                movement_type=MovementType.IN,
                qty=float(line.qty),
                reason="Sales return stock reversal",
                reference=reference,
            )
        )
        created += 1

    if sales_return.workflow_status == "pending":
        sales_return.workflow_status = "approved"
        sales_return.status = _legacy_status_for_workflow("approved")
    sales_return.updated_by = "system"
    sales_return.updated_at = _utc_now()
    db.add(sales_return)

    db.commit()
    db.refresh(sales_return)

    return {
        "implemented": True,
        "already_processed": created == 0,
        "movements_created": created,
        "sales_return": _serialize(sales_return),
    }


def post_ledger_entry(db: Session, sales_return_id: int) -> dict:
    ensure_sales_return_columns(db)
    sales_return = _get_active_sales_return(db, sales_return_id)

    if sales_return.workflow_status == "cancelled":
        raise HTTPException(status_code=400, detail="Cancelled sales return cannot post ledger")

    reference = f"sales_return_ledger:{sales_return.id}"
    existing = (
        db.query(LedgerEntry)
        .filter(
            LedgerEntry.source_module == "sales_return",
            LedgerEntry.source_id == sales_return.id,
            LedgerEntry.reference == reference,
        )
        .all()
    )
    if existing:
        return {
            "implemented": True,
            "already_processed": True,
            "ledger_entry_ids": [entry.id for entry in existing],
            "sales_return": _serialize(sales_return),
        }

    rows_to_create: list[tuple[str, float, float, str]] = [
        ("Sales Returns", round(float(sales_return.subtotal or 0), 2), 0.0, "Sales return value"),
    ]
    if round(float(sales_return.tax_total or 0), 2) > 0:
        rows_to_create.append(("Tax Payable", round(float(sales_return.tax_total or 0), 2), 0.0, "Tax reversal"))
    rows_to_create.append(("Accounts Receivable", 0.0, round(float(sales_return.grand_total or 0), 2), "Customer receivable reduction"))

    created_ids: list[int] = []
    for account_name, debit, credit, description in rows_to_create:
        entry = LedgerEntry(
            voucher_number=_next_ledger_voucher_number(db, sales_return.return_date),
            transaction_date=sales_return.return_date,
            posting_date=sales_return.return_date,
            account_id=None,
            account_name=account_name,
            description=description,
            debit=debit,
            credit=credit,
            balance=0.0,
            reference=reference,
            voucher_type=LedgerVoucherType.JOURNAL,
            status=LedgerEntryStatus.POSTED,
            source_module="sales_return",
            source_id=sales_return.id,
            created_by="system",
            created_at=_utc_now(),
        )
        db.add(entry)
        db.flush()
        created_ids.append(entry.id)

    if sales_return.workflow_status == "pending":
        sales_return.workflow_status = "approved"
        sales_return.status = _legacy_status_for_workflow("approved")
    sales_return.updated_by = "system"
    sales_return.updated_at = _utc_now()
    db.add(sales_return)

    db.commit()
    db.refresh(sales_return)

    return {
        "implemented": True,
        "already_processed": False,
        "ledger_entry_ids": created_ids,
        "sales_return": _serialize(sales_return),
    }
