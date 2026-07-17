from __future__ import annotations

from datetime import date, datetime, timezone

from fastapi import HTTPException
from sqlalchemy import func, or_, text
from sqlalchemy.orm import Session

from app.models import Item, Party, Quotation, QuotationLine
from app.schemas import QuotationModuleCreate, QuotationModuleUpdate

_ALLOWED_STATUSES = {"draft", "submitted", "accepted", "expired", "canceled"}


def ensure_quotation_columns(db: Session) -> None:
    columns = {row[1] for row in db.execute(text("PRAGMA table_info(quotations)")).fetchall()}

    if "quotation_number" not in columns:
        db.execute(text("ALTER TABLE quotations ADD COLUMN quotation_number TEXT"))
    if "expiry_date" not in columns:
        db.execute(text("ALTER TABLE quotations ADD COLUMN expiry_date DATE"))
    if "workflow_status" not in columns:
        db.execute(text("ALTER TABLE quotations ADD COLUMN workflow_status TEXT DEFAULT 'draft'"))
    if "sales_person" not in columns:
        db.execute(text("ALTER TABLE quotations ADD COLUMN sales_person TEXT DEFAULT ''"))
    if "discount_amount" not in columns:
        db.execute(text("ALTER TABLE quotations ADD COLUMN discount_amount FLOAT DEFAULT 0"))
    if "shipping_amount" not in columns:
        db.execute(text("ALTER TABLE quotations ADD COLUMN shipping_amount FLOAT DEFAULT 0"))
    if "terms_conditions" not in columns:
        db.execute(text("ALTER TABLE quotations ADD COLUMN terms_conditions TEXT DEFAULT ''"))
    if "remarks" not in columns:
        db.execute(text("ALTER TABLE quotations ADD COLUMN remarks TEXT DEFAULT ''"))
    if "created_by" not in columns:
        db.execute(text("ALTER TABLE quotations ADD COLUMN created_by TEXT DEFAULT 'system'"))
    if "created_at" not in columns:
        db.execute(text("ALTER TABLE quotations ADD COLUMN created_at DATETIME"))
    if "updated_by" not in columns:
        db.execute(text("ALTER TABLE quotations ADD COLUMN updated_by TEXT"))
    if "updated_at" not in columns:
        db.execute(text("ALTER TABLE quotations ADD COLUMN updated_at DATETIME"))
    if "is_deleted" not in columns:
        db.execute(text("ALTER TABLE quotations ADD COLUMN is_deleted INTEGER DEFAULT 0"))
    if "deleted_by" not in columns:
        db.execute(text("ALTER TABLE quotations ADD COLUMN deleted_by TEXT"))
    if "deleted_at" not in columns:
        db.execute(text("ALTER TABLE quotations ADD COLUMN deleted_at DATETIME"))

    db.commit()


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _normalize_status(value: str | None) -> str:
    normalized = (value or "draft").strip().lower()
    if normalized not in _ALLOWED_STATUSES:
        raise HTTPException(status_code=422, detail="Invalid quotation status")
    return normalized


def _next_quotation_number(db: Session, quote_date: date) -> str:
    prefix = f"QT-{quote_date.strftime('%Y%m%d')}-"
    count = (
        db.query(func.count(Quotation.id))
        .filter(Quotation.quotation_number.like(f"{prefix}%"))
        .scalar()
        or 0
    )
    candidate = f"{prefix}{count + 1:03d}"
    while db.query(Quotation).filter(Quotation.quotation_number == candidate).first():
        count += 1
        candidate = f"{prefix}{count + 1:03d}"
    return candidate


def _line_total(qty: float, unit_price: float, tax_rate: float) -> tuple[float, float, float]:
    # Keep calculation aligned with invoice/service logic for consistency.
    net = float(qty) * float(unit_price)
    tax = net * (float(tax_rate or 0) / 100.0)
    total = net + tax
    return net, tax, total


def _serialize(quotation: Quotation) -> dict:
    party = quotation.party

    history: list[dict] = []
    if quotation.created_at:
        history.append(
            {
                "event": "created",
                "actor": quotation.created_by or "system",
                "occurred_at": quotation.created_at,
                "details": "Quotation created",
            }
        )
    if quotation.updated_at:
        history.append(
            {
                "event": "updated",
                "actor": quotation.updated_by or "system",
                "occurred_at": quotation.updated_at,
                "details": "Quotation updated",
            }
        )
    history.sort(key=lambda event: event["occurred_at"], reverse=True)

    notes: list[str] = []
    if quotation.remarks:
        notes.append(quotation.remarks)

    subtotal = float(quotation.subtotal or 0)
    tax_total = float(quotation.tax_total or 0)
    discount = float(getattr(quotation, "discount_amount", 0) or 0)
    shipping = float(getattr(quotation, "shipping_amount", 0) or 0)
    total_amount = round(subtotal + tax_total - discount + shipping, 2)

    return {
        "id": quotation.id,
        "quotation_number": quotation.quotation_number or f"QT-{quotation.id}",
        "party_id": quotation.party_id,
        "customer": party.name if party else "Unknown",
        "quote_date": quotation.quote_date,
        "expiry_date": quotation.expiry_date or quotation.quote_date,
        "sales_person": quotation.sales_person or "",
        "subtotal": round(subtotal, 2),
        "tax_total": round(tax_total, 2),
        "discount_amount": round(discount, 2),
        "shipping_amount": round(shipping, 2),
        "total_amount": total_amount,
        "status": quotation.workflow_status or "draft",
        "terms_conditions": quotation.terms_conditions or "",
        "remarks": quotation.remarks or "",
        "created_by": quotation.created_by or "system",
        "created_at": quotation.created_at or _utc_now(),
        "updated_by": quotation.updated_by,
        "updated_at": quotation.updated_at,
        "lines": [
            {
                "item_id": line.item_id,
                "item_name": line.item.name if line.item else "Unknown",
                "qty": float(line.qty),
                "unit_price": float(line.unit_price),
                "tax_rate": float(line.tax_rate),
                "line_total": float(line.line_total),
            }
            for line in quotation.lines
        ],
        "history": history,
        "notes": notes,
    }


def _validate_party(db: Session, party_id: int) -> Party:
    party = db.get(Party, party_id)
    if not party:
        raise HTTPException(status_code=404, detail="Customer not found")

    party_type = str(party.party_type.value if hasattr(party.party_type, "value") else party.party_type)
    if party_type not in {"customer", "both"}:
        raise HTTPException(status_code=422, detail="Selected party is not a customer")
    return party


def _upsert_lines(db: Session, quotation: Quotation, lines: list) -> tuple[float, float]:
    quotation.lines.clear()

    subtotal = 0.0
    tax_total = 0.0

    for line in lines:
        item = db.get(Item, line.item_id)
        if not item:
            raise HTTPException(status_code=404, detail=f"Item {line.item_id} not found")

        net, tax, total = _line_total(line.qty, line.unit_price, item.tax_rate)
        subtotal += net
        tax_total += tax

        quotation.lines.append(
            QuotationLine(
                item_id=item.id,
                qty=line.qty,
                unit_price=line.unit_price,
                tax_rate=item.tax_rate,
                line_total=round(total, 2),
            )
        )

    return round(subtotal, 2), round(tax_total, 2)


def list_quotations(
    db: Session,
    *,
    page: int = 1,
    page_size: int = 25,
    search: str | None = None,
    customer_id: int | None = None,
    status: str | None = None,
    sales_person: str | None = None,
    start_date: date | None = None,
    end_date: date | None = None,
) -> dict:
    ensure_quotation_columns(db)
    query = (
        db.query(Quotation)
        .join(Party, Party.id == Quotation.party_id)
        .filter(or_(Quotation.is_deleted.is_(False), Quotation.is_deleted.is_(None)))
    )

    if search:
        like = f"%{search.strip()}%"
        query = query.filter(
            or_(
                Quotation.quotation_number.ilike(like),
                Party.name.ilike(like),
                Quotation.sales_person.ilike(like),
                Quotation.remarks.ilike(like),
            )
        )
    if customer_id is not None:
        query = query.filter(Quotation.party_id == customer_id)
    if status and status != "all":
        query = query.filter(Quotation.workflow_status == _normalize_status(status))
    if sales_person and sales_person != "all":
        query = query.filter(Quotation.sales_person.ilike(sales_person))
    if start_date is not None:
        query = query.filter(Quotation.quote_date >= start_date)
    if end_date is not None:
        query = query.filter(Quotation.quote_date <= end_date)

    total = query.count()
    rows = (
        query.order_by(Quotation.quote_date.desc(), Quotation.id.desc())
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


def get_quotation(db: Session, quotation_id: int) -> dict:
    ensure_quotation_columns(db)
    quotation = (
        db.query(Quotation)
        .filter(Quotation.id == quotation_id)
        .filter(or_(Quotation.is_deleted.is_(False), Quotation.is_deleted.is_(None)))
        .first()
    )
    if not quotation:
        raise HTTPException(status_code=404, detail="Quotation not found")
    return _serialize(quotation)


def create_quotation(db: Session, payload: QuotationModuleCreate) -> dict:
    ensure_quotation_columns(db)

    _validate_party(db, payload.party_id)
    if payload.expiry_date < payload.quote_date:
        raise HTTPException(status_code=422, detail="Expiry date cannot be before quotation date")

    workflow_status = _normalize_status(payload.status)

    quotation = Quotation(
        quotation_number=_next_quotation_number(db, payload.quote_date),
        party_id=payload.party_id,
        quote_date=payload.quote_date,
        expiry_date=payload.expiry_date,
        workflow_status=workflow_status,
        sales_person=(payload.sales_person or "").strip(),
        discount_amount=round(payload.discount_amount, 2),
        shipping_amount=round(payload.shipping_amount, 2),
        terms_conditions=(payload.terms_conditions or "").strip(),
        remarks=(payload.remarks or "").strip(),
        created_by=(payload.created_by or "system").strip() or "system",
        created_at=_utc_now(),
    )

    subtotal, tax_total = _upsert_lines(db, quotation, payload.lines)
    quotation.subtotal = subtotal
    quotation.tax_total = tax_total
    quotation.grand_total = round(subtotal + tax_total - quotation.discount_amount + quotation.shipping_amount, 2)

    db.add(quotation)
    db.commit()
    db.refresh(quotation)

    return _serialize(quotation)


def update_quotation(db: Session, quotation_id: int, payload: QuotationModuleUpdate) -> dict:
    ensure_quotation_columns(db)
    quotation = (
        db.query(Quotation)
        .filter(Quotation.id == quotation_id)
        .filter(or_(Quotation.is_deleted.is_(False), Quotation.is_deleted.is_(None)))
        .first()
    )
    if not quotation:
        raise HTTPException(status_code=404, detail="Quotation not found")

    if payload.party_id is not None:
        _validate_party(db, payload.party_id)
        quotation.party_id = payload.party_id
    if payload.quote_date is not None:
        quotation.quote_date = payload.quote_date
    if payload.expiry_date is not None:
        quotation.expiry_date = payload.expiry_date
    if payload.sales_person is not None:
        quotation.sales_person = payload.sales_person.strip()
    if payload.discount_amount is not None:
        quotation.discount_amount = round(payload.discount_amount, 2)
    if payload.shipping_amount is not None:
        quotation.shipping_amount = round(payload.shipping_amount, 2)
    if payload.terms_conditions is not None:
        quotation.terms_conditions = payload.terms_conditions.strip()
    if payload.remarks is not None:
        quotation.remarks = payload.remarks.strip()
    if payload.status is not None:
        quotation.workflow_status = _normalize_status(payload.status)

    if quotation.expiry_date and quotation.quote_date and quotation.expiry_date < quotation.quote_date:
        raise HTTPException(status_code=422, detail="Expiry date cannot be before quotation date")

    if payload.lines is not None:
        subtotal, tax_total = _upsert_lines(db, quotation, payload.lines)
    else:
        subtotal = float(quotation.subtotal or 0)
        tax_total = float(quotation.tax_total or 0)

    quotation.subtotal = round(subtotal, 2)
    quotation.tax_total = round(tax_total, 2)
    quotation.grand_total = round(quotation.subtotal + quotation.tax_total - float(quotation.discount_amount or 0) + float(quotation.shipping_amount or 0), 2)

    quotation.updated_by = (payload.updated_by or "system").strip() or "system"
    quotation.updated_at = _utc_now()

    db.add(quotation)
    db.commit()
    db.refresh(quotation)

    return _serialize(quotation)


def delete_quotation(db: Session, quotation_id: int, *, deleted_by: str = "system") -> dict:
    ensure_quotation_columns(db)
    quotation = (
        db.query(Quotation)
        .filter(Quotation.id == quotation_id)
        .filter(or_(Quotation.is_deleted.is_(False), Quotation.is_deleted.is_(None)))
        .first()
    )
    if not quotation:
        raise HTTPException(status_code=404, detail="Quotation not found")

    quotation.is_deleted = True
    quotation.deleted_by = deleted_by.strip() or "system"
    quotation.deleted_at = _utc_now()
    quotation.updated_by = deleted_by.strip() or "system"
    quotation.updated_at = _utc_now()

    db.add(quotation)
    db.commit()

    return {"id": quotation_id, "deleted": True}


def summary(db: Session) -> dict:
    ensure_quotation_columns(db)
    query = db.query(Quotation).filter(or_(Quotation.is_deleted.is_(False), Quotation.is_deleted.is_(None)))

    total_quotations = query.count()
    draft_quotations = query.filter(Quotation.workflow_status == "draft").count()
    accepted_quotations = query.filter(Quotation.workflow_status.in_(["accepted", "submitted"])) .count()
    expired_quotations = query.filter(Quotation.workflow_status == "expired").count()

    return {
        "total_quotations": int(total_quotations),
        "draft_quotations": int(draft_quotations),
        "accepted_quotations": int(accepted_quotations),
        "expired_quotations": int(expired_quotations),
    }


def convert_to_sales_order(db: Session, quotation_id: int) -> dict:
    # TODO: Implement quotation to sales-order conversion once sales order service contracts are finalized.
    _ = db
    _ = quotation_id
    return {
        "implemented": False,
        "message": "Conversion logic will be implemented in a future sprint.",
    }
