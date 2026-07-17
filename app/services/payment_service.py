from __future__ import annotations

from datetime import date, datetime, timezone

from fastapi import HTTPException
from sqlalchemy import func, or_, text
from sqlalchemy.orm import Session

from app.models import Party, Payment, PaymentType
from app.schemas import PaymentModuleCreate, PaymentModuleUpdate

_ALLOWED_METHODS = {
    "cash": "cash",
    "bank transfer": "bank_transfer",
    "bank_transfer": "bank_transfer",
    "cheque": "cheque",
    "upi": "upi",
    "card": "card",
}

_ALLOWED_STATUSES = {"pending", "completed", "failed", "canceled"}


def ensure_payment_columns(db: Session) -> None:
    columns = {row[1] for row in db.execute(text("PRAGMA table_info(payments)")).fetchall()}

    if "payment_number" not in columns:
        db.execute(text("ALTER TABLE payments ADD COLUMN payment_number TEXT"))
    if "status" not in columns:
        db.execute(text("ALTER TABLE payments ADD COLUMN status TEXT DEFAULT 'pending'"))
    if "remarks" not in columns:
        db.execute(text("ALTER TABLE payments ADD COLUMN remarks TEXT DEFAULT ''"))
    if "created_by" not in columns:
        db.execute(text("ALTER TABLE payments ADD COLUMN created_by TEXT DEFAULT 'system'"))
    if "updated_at" not in columns:
        db.execute(text("ALTER TABLE payments ADD COLUMN updated_at DATETIME"))
    if "updated_by" not in columns:
        db.execute(text("ALTER TABLE payments ADD COLUMN updated_by TEXT"))
    if "is_deleted" not in columns:
        db.execute(text("ALTER TABLE payments ADD COLUMN is_deleted INTEGER DEFAULT 0"))
    if "deleted_at" not in columns:
        db.execute(text("ALTER TABLE payments ADD COLUMN deleted_at DATETIME"))
    if "deleted_by" not in columns:
        db.execute(text("ALTER TABLE payments ADD COLUMN deleted_by TEXT"))

    db.commit()


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _normalize_method(value: str) -> str:
    method = (value or "").strip().lower()
    normalized = _ALLOWED_METHODS.get(method)
    if not normalized:
        allowed = ", ".join(sorted({"cash", "bank_transfer", "cheque", "upi", "card"}))
        raise HTTPException(status_code=400, detail=f"Invalid payment method. Allowed: {allowed}")
    return normalized


def _normalize_status(value: str | None) -> str:
    status = (value or "pending").strip().lower()
    if status not in _ALLOWED_STATUSES:
        raise HTTPException(status_code=400, detail="Invalid payment status")
    return status


def _assert_party_payment_type(party: Party, payment_type: PaymentType) -> None:
    party_type = str(party.party_type)
    if payment_type == PaymentType.RECEIPT and party_type not in {"customer", "both", "PartyType.CUSTOMER", "PartyType.BOTH"}:
        raise HTTPException(status_code=422, detail="Receipt payments are allowed only for customer parties")
    if payment_type == PaymentType.PAYMENT and party_type not in {"supplier", "both", "PartyType.SUPPLIER", "PartyType.BOTH"}:
        raise HTTPException(status_code=422, detail="Vendor payments are allowed only for supplier parties")


def _next_payment_number(db: Session, payment_date: date) -> str:
    prefix = f"PAY-{payment_date.strftime('%Y%m%d')}-"
    count = (
        db.query(func.count(Payment.id))
        .filter(Payment.payment_number.like(f"{prefix}%"))
        .scalar()
        or 0
    )
    candidate = f"{prefix}{count + 1:03d}"
    while db.query(Payment).filter(Payment.payment_number == candidate).first():
        count += 1
        candidate = f"{prefix}{count + 1:03d}"
    return candidate


def _base_query(db: Session):
    return (
        db.query(Payment)
        .join(Party, Party.id == Payment.party_id)
        .filter(or_(Payment.is_deleted.is_(False), Payment.is_deleted.is_(None)))
    )


def _serialize(payment: Payment) -> dict:
    party = payment.party
    allocations: list[dict] = []
    total_allocated = 0.0

    for allocation in payment.allocations or []:
        amount = float(allocation.allocated_amount or 0)
        total_allocated += amount
        allocations.append(
            {
                "allocation_type": "invoice",
                "document_id": allocation.invoice_id,
                "document_label": f"INV-{allocation.invoice_id}",
                "allocated_amount": amount,
            }
        )

    for allocation in payment.bill_allocations or []:
        amount = float(allocation.allocated_amount or 0)
        total_allocated += amount
        allocations.append(
            {
                "allocation_type": "purchase_bill",
                "document_id": allocation.purchase_bill_id,
                "document_label": f"BILL-{allocation.purchase_bill_id}",
                "allocated_amount": amount,
            }
        )

    history_events: list[dict] = []
    if payment.created_at:
        history_events.append(
            {
                "event": "created",
                "actor": payment.created_by or "system",
                "occurred_at": payment.created_at,
                "details": "Payment recorded",
            }
        )
    if payment.updated_at:
        history_events.append(
            {
                "event": "updated",
                "actor": payment.updated_by or "system",
                "occurred_at": payment.updated_at,
                "details": "Payment details updated",
            }
        )

    history_events.sort(key=lambda event: event["occurred_at"], reverse=True)

    notes: list[dict] = []
    if payment.remarks:
        notes.append(
            {
                "title": "Remarks",
                "body": payment.remarks,
                "created_by": payment.updated_by or payment.created_by or "system",
                "created_at": payment.updated_at or payment.created_at or _utc_now(),
            }
        )

    unapplied_amount = float(payment.unapplied_amount or max((float(payment.amount or 0) - total_allocated), 0.0))

    return {
        "id": payment.id,
        "payment_number": payment.payment_number or f"PAY-{payment.id}",
        "payment_date": payment.payment_date,
        "party_id": payment.party_id,
        "party_name": party.name if party else "Unknown",
        "party_type": str(party.party_type.value if hasattr(party.party_type, "value") else party.party_type) if party else "",
        "payment_type": payment.payment_type,
        "payment_method": payment.payment_mode,
        "reference_number": payment.reference or "",
        "amount": float(payment.amount or 0),
        "status": (payment.status or "pending").lower(),
        "remarks": payment.remarks or "",
        "created_by": payment.created_by or "system",
        "created_at": payment.created_at,
        "updated_by": payment.updated_by,
        "updated_at": payment.updated_at,
        "allocations": allocations,
        "total_allocated": round(total_allocated, 2),
        "unapplied_amount": round(unapplied_amount, 2),
        "history_events": history_events,
        "notes": notes,
    }


def list_payments(
    db: Session,
    *,
    page: int = 1,
    page_size: int = 25,
    search: str | None = None,
    start_date: date | None = None,
    end_date: date | None = None,
    party_type: str | None = None,
    payment_type: str | None = None,
    payment_method: str | None = None,
    status: str | None = None,
) -> dict:
    ensure_payment_columns(db)
    query = _base_query(db)

    if search:
        like = f"%{search.strip()}%"
        query = query.filter(
            or_(
                Payment.payment_number.ilike(like),
                Payment.reference.ilike(like),
                Party.name.ilike(like),
            )
        )
    if start_date:
        query = query.filter(Payment.payment_date >= start_date)
    if end_date:
        query = query.filter(Payment.payment_date <= end_date)
    if party_type and party_type != "all":
        query = query.filter(Party.party_type == party_type)
    if payment_type and payment_type != "all":
        query = query.filter(Payment.payment_type == payment_type)
    if payment_method and payment_method != "all":
        query = query.filter(Payment.payment_mode == _normalize_method(payment_method))
    if status and status != "all":
        query = query.filter(Payment.status == _normalize_status(status))

    total = query.count()
    rows = (
        query.order_by(Payment.payment_date.desc(), Payment.id.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )

    return {
        "items": [_serialize(row) for row in rows],
        "total": total,
        "page": page,
        "page_size": page_size,
    }


def get_payment(db: Session, payment_id: int) -> dict:
    ensure_payment_columns(db)
    payment = _base_query(db).filter(Payment.id == payment_id).first()
    if not payment:
        raise HTTPException(status_code=404, detail="Payment not found")
    return _serialize(payment)


def _allocation_placeholder(payment_id: int) -> dict:
    # TODO: Integrate payment allocation against invoices and purchase bills.
    return {
        "payment_id": payment_id,
        "message": "Allocation engine will be integrated in a future sprint.",
    }


def _ledger_placeholder(payment_id: int) -> dict:
    # TODO: Integrate ledger posting once finance module migration is complete.
    return {
        "payment_id": payment_id,
        "message": "Ledger posting is deferred for future integration.",
    }


def create_payment(db: Session, payload: PaymentModuleCreate) -> dict:
    ensure_payment_columns(db)

    if payload.amount <= 0:
        raise HTTPException(status_code=422, detail="Payment amount must be positive")

    party = db.get(Party, payload.party_id)
    if not party:
        raise HTTPException(status_code=404, detail="Party not found")

    _assert_party_payment_type(party, payload.payment_type)

    payment = Payment(
        payment_number=_next_payment_number(db, payload.payment_date),
        party_id=payload.party_id,
        payment_type=payload.payment_type,
        amount=round(payload.amount, 2),
        payment_date=payload.payment_date,
        payment_mode=_normalize_method(payload.payment_method),
        reference=(payload.reference_number or "").strip(),
        remarks=(payload.remarks or "").strip(),
        status=_normalize_status(payload.status),
        unapplied_amount=round(payload.amount, 2),
        created_by=(payload.created_by or "system").strip() or "system",
        created_at=_utc_now(),
    )

    db.add(payment)
    db.flush()

    _allocation_placeholder(payment.id)
    _ledger_placeholder(payment.id)

    db.commit()
    db.refresh(payment)
    return _serialize(payment)


def update_payment(db: Session, payment_id: int, payload: PaymentModuleUpdate) -> dict:
    ensure_payment_columns(db)
    payment = _base_query(db).filter(Payment.id == payment_id).first()
    if not payment:
        raise HTTPException(status_code=404, detail="Payment not found")

    party = payment.party
    if payload.party_id is not None and payload.party_id != payment.party_id:
        next_party = db.get(Party, payload.party_id)
        if not next_party:
            raise HTTPException(status_code=404, detail="Party not found")
        party = next_party
        payment.party_id = next_party.id

    next_payment_type = payload.payment_type or payment.payment_type
    _assert_party_payment_type(party, next_payment_type)

    if payload.payment_type is not None:
        payment.payment_type = payload.payment_type
    if payload.amount is not None and payload.amount <= 0:
        raise HTTPException(status_code=422, detail="Payment amount must be positive")
    if payload.amount is not None:
        payment.amount = round(payload.amount, 2)
    if payload.payment_date is not None:
        payment.payment_date = payload.payment_date
    if payload.payment_method is not None:
        payment.payment_mode = _normalize_method(payload.payment_method)
    if payload.reference_number is not None:
        payment.reference = payload.reference_number.strip()
    if payload.remarks is not None:
        payment.remarks = payload.remarks.strip()
    if payload.status is not None:
        payment.status = _normalize_status(payload.status)

    payment.updated_at = _utc_now()
    payment.updated_by = (payload.updated_by or "system").strip() or "system"

    _allocation_placeholder(payment.id)
    _ledger_placeholder(payment.id)

    db.add(payment)
    db.commit()
    db.refresh(payment)
    return _serialize(payment)


def delete_payment(db: Session, payment_id: int, *, deleted_by: str = "system") -> dict:
    ensure_payment_columns(db)
    payment = _base_query(db).filter(Payment.id == payment_id).first()
    if not payment:
        raise HTTPException(status_code=404, detail="Payment not found")

    payment.is_deleted = True
    payment.deleted_at = _utc_now()
    payment.deleted_by = deleted_by.strip() or "system"
    payment.updated_at = _utc_now()
    payment.updated_by = deleted_by.strip() or "system"

    db.add(payment)
    db.commit()

    return {
        "id": payment_id,
        "deleted": True,
    }


def payment_summary(db: Session) -> dict:
    ensure_payment_columns(db)
    query = _base_query(db)

    total_receipts = query.filter(Payment.payment_type == PaymentType.RECEIPT).with_entities(func.coalesce(func.sum(Payment.amount), 0.0)).scalar() or 0.0
    total_payments = query.filter(Payment.payment_type == PaymentType.PAYMENT).with_entities(func.coalesce(func.sum(Payment.amount), 0.0)).scalar() or 0.0
    pending_payments = query.filter(Payment.status == "pending").count()
    todays_transactions = query.filter(Payment.payment_date == date.today()).count()

    return {
        "total_receipts": round(float(total_receipts), 2),
        "total_payments": round(float(total_payments), 2),
        "pending_payments": int(pending_payments),
        "todays_transactions": int(todays_transactions),
    }
