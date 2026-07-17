from __future__ import annotations

from datetime import date, datetime, timezone

from fastapi import HTTPException
from sqlalchemy import func, or_, text
from sqlalchemy.orm import Session

from app.models import (
    Party,
    PurchaseBill,
    PurchaseBillLine,
    PurchaseReturn,
    PurchaseReturnLine,
    PurchaseReturnStatus,
)
from app.schemas import PurchaseReturnModuleCreate, PurchaseReturnModuleUpdate

_ALLOWED_STATUSES = {"pending", "approved", "credited", "cancelled"}


def ensure_purchase_return_columns(db: Session) -> None:
    columns = {row[1] for row in db.execute(text("PRAGMA table_info(purchase_returns)")).fetchall()}

    if "return_number" not in columns:
        db.execute(text("ALTER TABLE purchase_returns ADD COLUMN return_number TEXT"))
    if "workflow_status" not in columns:
        db.execute(text("ALTER TABLE purchase_returns ADD COLUMN workflow_status TEXT DEFAULT 'pending'"))
    if "reason" not in columns:
        db.execute(text("ALTER TABLE purchase_returns ADD COLUMN reason TEXT DEFAULT ''"))
    if "remarks" not in columns:
        db.execute(text("ALTER TABLE purchase_returns ADD COLUMN remarks TEXT DEFAULT ''"))
    if "return_amount" not in columns:
        db.execute(text("ALTER TABLE purchase_returns ADD COLUMN return_amount FLOAT DEFAULT 0"))
    if "created_by" not in columns:
        db.execute(text("ALTER TABLE purchase_returns ADD COLUMN created_by TEXT DEFAULT 'system'"))
    if "updated_by" not in columns:
        db.execute(text("ALTER TABLE purchase_returns ADD COLUMN updated_by TEXT"))
    if "updated_at" not in columns:
        db.execute(text("ALTER TABLE purchase_returns ADD COLUMN updated_at DATETIME"))
    if "is_deleted" not in columns:
        db.execute(text("ALTER TABLE purchase_returns ADD COLUMN is_deleted INTEGER DEFAULT 0"))
    if "deleted_by" not in columns:
        db.execute(text("ALTER TABLE purchase_returns ADD COLUMN deleted_by TEXT"))
    if "deleted_at" not in columns:
        db.execute(text("ALTER TABLE purchase_returns ADD COLUMN deleted_at DATETIME"))

    db.commit()


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _normalize_status(value: str | None) -> str:
    normalized = (value or "pending").strip().lower()
    if normalized not in _ALLOWED_STATUSES:
        raise HTTPException(status_code=422, detail="Invalid purchase return status")
    return normalized


def _legacy_status_for_workflow(workflow_status: str) -> PurchaseReturnStatus:
    mapping = {
        "pending": PurchaseReturnStatus.DRAFT,
        "approved": PurchaseReturnStatus.POSTED,
        "credited": PurchaseReturnStatus.POSTED,
        "cancelled": PurchaseReturnStatus.CANCELED,
    }
    return mapping.get(workflow_status, PurchaseReturnStatus.DRAFT)


def _next_return_number(db: Session, return_date: date) -> str:
    prefix = f"PR-{return_date.strftime('%Y%m%d')}-"
    count = (
        db.query(func.count(PurchaseReturn.id))
        .filter(PurchaseReturn.return_number.like(f"{prefix}%"))
        .scalar()
        or 0
    )
    candidate = f"{prefix}{count + 1:03d}"
    while db.query(PurchaseReturn).filter(PurchaseReturn.return_number == candidate).first():
        count += 1
        candidate = f"{prefix}{count + 1:03d}"
    return candidate


def _validate_supplier(db: Session, party_id: int) -> Party:
    party = db.get(Party, party_id)
    if not party:
        raise HTTPException(status_code=404, detail="Supplier not found")

    party_type = str(party.party_type.value if hasattr(party.party_type, "value") else party.party_type)
    if party_type not in {"supplier", "both"}:
        raise HTTPException(status_code=422, detail="Selected party is not a supplier")
    return party


def _validate_purchase_bill(db: Session, purchase_bill_id: int, party_id: int | None = None) -> PurchaseBill:
    purchase_bill = db.get(PurchaseBill, purchase_bill_id)
    if not purchase_bill:
        raise HTTPException(status_code=404, detail="Purchase bill not found")
    if party_id is not None and purchase_bill.party_id != party_id:
        raise HTTPException(status_code=422, detail="Selected purchase bill does not belong to selected supplier")
    return purchase_bill


def _active_returns_for_bill_line(
    db: Session,
    *,
    purchase_bill_line_id: int,
    exclude_purchase_return_id: int | None = None,
) -> float:
    query = (
        db.query(func.coalesce(func.sum(PurchaseReturnLine.qty), 0.0))
        .join(PurchaseReturn, PurchaseReturn.id == PurchaseReturnLine.purchase_return_id)
        .filter(PurchaseReturnLine.purchase_bill_line_id == purchase_bill_line_id)
        .filter(or_(PurchaseReturn.is_deleted.is_(False), PurchaseReturn.is_deleted.is_(None)))
        .filter(PurchaseReturn.workflow_status != "cancelled")
    )
    if exclude_purchase_return_id is not None:
        query = query.filter(PurchaseReturn.id != exclude_purchase_return_id)
    return float(query.scalar() or 0.0)


def _upsert_lines(
    db: Session,
    purchase_return: PurchaseReturn,
    lines: list,
    *,
    exclude_purchase_return_id: int | None = None,
) -> tuple[float, float]:
    purchase_return.lines.clear()

    subtotal = 0.0
    tax_total = 0.0

    for line in lines:
        bill_line = db.get(PurchaseBillLine, line.purchase_bill_line_id)
        if not bill_line:
            raise HTTPException(status_code=404, detail=f"Purchase bill line {line.purchase_bill_line_id} not found")
        if bill_line.bill_id != purchase_return.purchase_bill_id:
            raise HTTPException(status_code=422, detail="Purchase return line does not belong to selected purchase bill")

        already_returned = _active_returns_for_bill_line(
            db,
            purchase_bill_line_id=bill_line.id,
            exclude_purchase_return_id=exclude_purchase_return_id,
        )
        allowed_qty = float(bill_line.qty) - already_returned
        if float(line.qty) > allowed_qty + 1e-9:
            raise HTTPException(
                status_code=422,
                detail=(
                    f"Return quantity exceeds purchased quantity for bill line {bill_line.id}. "
                    f"Allowed: {max(allowed_qty, 0):.2f}"
                ),
            )

        net = float(line.qty) * float(bill_line.unit_price)
        tax = net * (float(bill_line.tax_rate or 0) / 100.0)
        total = net + tax

        subtotal += net
        tax_total += tax

        purchase_return.lines.append(
            PurchaseReturnLine(
                purchase_bill_line_id=bill_line.id,
                item_id=bill_line.item_id,
                qty=float(line.qty),
                unit_price=float(bill_line.unit_price),
                tax_rate=float(bill_line.tax_rate or 0),
                line_total=round(total, 2),
            )
        )

    return round(subtotal, 2), round(tax_total, 2)


def _serialize(purchase_return: PurchaseReturn) -> dict:
    party = purchase_return.party
    purchase_bill = purchase_return.purchase_bill

    history: list[dict] = []
    if purchase_return.created_at:
        history.append(
            {
                "event": "created",
                "actor": purchase_return.created_by or "system",
                "occurred_at": purchase_return.created_at,
                "details": "Purchase return created",
            }
        )
    if purchase_return.updated_at:
        history.append(
            {
                "event": "updated",
                "actor": purchase_return.updated_by or "system",
                "occurred_at": purchase_return.updated_at,
                "details": "Purchase return updated",
            }
        )
    history.sort(key=lambda event: event["occurred_at"], reverse=True)

    notes: list[str] = []
    if purchase_return.remarks:
        notes.append(purchase_return.remarks)

    return {
        "id": purchase_return.id,
        "return_number": purchase_return.return_number or f"PR-{purchase_return.id}",
        "purchase_bill_id": purchase_return.purchase_bill_id,
        "bill_number": f"PB-{purchase_return.purchase_bill_id:04d}",
        "party_id": purchase_return.party_id,
        "supplier": party.name if party else "Unknown",
        "return_date": purchase_return.return_date,
        "reason": purchase_return.reason or "",
        "remarks": purchase_return.remarks or "",
        "return_amount": round(float(purchase_return.return_amount or purchase_return.grand_total or 0), 2),
        "status": purchase_return.workflow_status or "pending",
        "created_by": purchase_return.created_by or "system",
        "created_at": purchase_return.created_at or _utc_now(),
        "updated_by": purchase_return.updated_by,
        "updated_at": purchase_return.updated_at,
        "lines": [
            {
                "purchase_bill_line_id": line.purchase_bill_line_id,
                "item_id": line.item_id,
                "item_name": line.item.name if line.item else "Unknown",
                "purchased_qty": float(line.purchase_bill_line.qty) if line.purchase_bill_line else float(line.qty),
                "returned_qty": float(line.qty),
                "qty": float(line.qty),
                "unit_price": float(line.unit_price),
                "tax_rate": float(line.tax_rate),
                "line_total": float(line.line_total),
            }
            for line in purchase_return.lines
        ],
        "history": history,
        "notes": notes,
        "workflow": {
            "stock_reversed": False,
            "supplier_credit_created": False,
            "supplier_credit_payment_id": None,
            "ledger_posted": False,
            "ledger_entry_ids": [],
        },
    }


def _get_active_purchase_return(db: Session, purchase_return_id: int) -> PurchaseReturn:
    purchase_return = (
        db.query(PurchaseReturn)
        .filter(PurchaseReturn.id == purchase_return_id)
        .filter(or_(PurchaseReturn.is_deleted.is_(False), PurchaseReturn.is_deleted.is_(None)))
        .first()
    )
    if not purchase_return:
        raise HTTPException(status_code=404, detail="Purchase return not found")
    return purchase_return


def list_purchase_returns(
    db: Session,
    *,
    page: int = 1,
    page_size: int = 25,
    search: str | None = None,
    supplier_id: int | None = None,
    status: str | None = None,
    reason: str | None = None,
    start_date: date | None = None,
    end_date: date | None = None,
) -> dict:
    ensure_purchase_return_columns(db)
    query = (
        db.query(PurchaseReturn)
        .join(Party, Party.id == PurchaseReturn.party_id)
        .join(PurchaseBill, PurchaseBill.id == PurchaseReturn.purchase_bill_id)
        .filter(or_(PurchaseReturn.is_deleted.is_(False), PurchaseReturn.is_deleted.is_(None)))
    )

    if search:
        search_value = search.strip()
        like = f"%{search_value}%"
        query = query.filter(
            or_(
                PurchaseReturn.return_number.ilike(like),
                PurchaseReturn.reason.ilike(like),
                PurchaseReturn.remarks.ilike(like),
                Party.name.ilike(like),
            )
        )
        if search_value.isdigit():
            query = query.union(
                db.query(PurchaseReturn)
                .join(Party, Party.id == PurchaseReturn.party_id)
                .join(PurchaseBill, PurchaseBill.id == PurchaseReturn.purchase_bill_id)
                .filter(or_(PurchaseReturn.is_deleted.is_(False), PurchaseReturn.is_deleted.is_(None)))
                .filter(PurchaseBill.id == int(search_value))
            )

    if supplier_id is not None:
        query = query.filter(PurchaseReturn.party_id == supplier_id)
    if status and status != "all":
        query = query.filter(PurchaseReturn.workflow_status == _normalize_status(status))
    if reason and reason != "all":
        query = query.filter(PurchaseReturn.reason.ilike(f"%{reason.strip()}%"))
    if start_date is not None:
        query = query.filter(PurchaseReturn.return_date >= start_date)
    if end_date is not None:
        query = query.filter(PurchaseReturn.return_date <= end_date)

    total = query.count()
    rows = (
        query.order_by(PurchaseReturn.return_date.desc(), PurchaseReturn.id.desc())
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


def get_purchase_return(db: Session, purchase_return_id: int) -> dict:
    ensure_purchase_return_columns(db)
    purchase_return = _get_active_purchase_return(db, purchase_return_id)
    return _serialize(purchase_return)


def create_purchase_return(db: Session, payload: PurchaseReturnModuleCreate) -> dict:
    ensure_purchase_return_columns(db)

    _validate_supplier(db, payload.party_id)
    _validate_purchase_bill(db, payload.purchase_bill_id, payload.party_id)

    workflow_status = _normalize_status(payload.status)

    purchase_return = PurchaseReturn(
        return_number=_next_return_number(db, payload.return_date),
        party_id=payload.party_id,
        purchase_bill_id=payload.purchase_bill_id,
        return_date=payload.return_date,
        workflow_status=workflow_status,
        status=_legacy_status_for_workflow(workflow_status),
        reason=(payload.reason or "").strip(),
        remarks=(payload.remarks or "").strip(),
        created_by=(payload.created_by or "system").strip() or "system",
        created_at=_utc_now(),
    )

    subtotal, tax_total = _upsert_lines(db, purchase_return, payload.lines)
    purchase_return.subtotal = subtotal
    purchase_return.tax_total = tax_total
    purchase_return.grand_total = round(subtotal + tax_total, 2)
    purchase_return.return_amount = purchase_return.grand_total

    db.add(purchase_return)
    db.commit()
    db.refresh(purchase_return)

    return _serialize(purchase_return)


def update_purchase_return(db: Session, purchase_return_id: int, payload: PurchaseReturnModuleUpdate) -> dict:
    ensure_purchase_return_columns(db)
    purchase_return = _get_active_purchase_return(db, purchase_return_id)

    next_party_id = payload.party_id if payload.party_id is not None else purchase_return.party_id
    next_purchase_bill_id = payload.purchase_bill_id if payload.purchase_bill_id is not None else purchase_return.purchase_bill_id

    _validate_supplier(db, next_party_id)
    _validate_purchase_bill(db, next_purchase_bill_id, next_party_id)

    purchase_return.party_id = next_party_id
    purchase_return.purchase_bill_id = next_purchase_bill_id

    if payload.return_date is not None:
        purchase_return.return_date = payload.return_date
    if payload.reason is not None:
        purchase_return.reason = payload.reason.strip()
    if payload.remarks is not None:
        purchase_return.remarks = payload.remarks.strip()
    if payload.status is not None:
        purchase_return.workflow_status = _normalize_status(payload.status)
        purchase_return.status = _legacy_status_for_workflow(purchase_return.workflow_status)

    if payload.lines is not None:
        subtotal, tax_total = _upsert_lines(
            db,
            purchase_return,
            payload.lines,
            exclude_purchase_return_id=purchase_return.id,
        )
    else:
        subtotal = float(purchase_return.subtotal or 0)
        tax_total = float(purchase_return.tax_total or 0)

    purchase_return.subtotal = round(subtotal, 2)
    purchase_return.tax_total = round(tax_total, 2)
    purchase_return.grand_total = round(subtotal + tax_total, 2)
    purchase_return.return_amount = purchase_return.grand_total

    purchase_return.updated_by = (payload.updated_by or "system").strip() or "system"
    purchase_return.updated_at = _utc_now()

    db.add(purchase_return)
    db.commit()
    db.refresh(purchase_return)

    return _serialize(purchase_return)


def delete_purchase_return(db: Session, purchase_return_id: int, *, deleted_by: str = "system") -> dict:
    ensure_purchase_return_columns(db)
    purchase_return = _get_active_purchase_return(db, purchase_return_id)

    purchase_return.workflow_status = "cancelled"
    purchase_return.status = PurchaseReturnStatus.CANCELED
    purchase_return.is_deleted = True
    purchase_return.deleted_by = deleted_by.strip() or "system"
    purchase_return.deleted_at = _utc_now()
    purchase_return.updated_by = deleted_by.strip() or "system"
    purchase_return.updated_at = _utc_now()

    db.add(purchase_return)
    db.commit()

    return {"id": purchase_return_id, "deleted": True}


def summary(db: Session) -> dict:
    ensure_purchase_return_columns(db)
    query = db.query(PurchaseReturn).filter(or_(PurchaseReturn.is_deleted.is_(False), PurchaseReturn.is_deleted.is_(None)))

    total_returns = query.count()
    pending_returns = query.filter(PurchaseReturn.workflow_status == "pending").count()
    approved_returns = query.filter(PurchaseReturn.workflow_status == "approved").count()
    credited_returns = query.filter(PurchaseReturn.workflow_status == "credited").count()

    return {
        "total_returns": int(total_returns),
        "pending_returns": int(pending_returns),
        "approved_returns": int(approved_returns),
        "credited_returns": int(credited_returns),
    }


def reverse_stock(db: Session, purchase_return_id: int) -> dict:
    # TODO: Implement purchase return stock reversal workflow in a future sprint.
    _ = db
    _ = purchase_return_id
    return {
        "implemented": False,
        "message": "Stock reversal will be implemented in a future sprint.",
    }


def supplier_credit(db: Session, purchase_return_id: int) -> dict:
    # TODO: Implement supplier credit workflow in a future sprint.
    _ = db
    _ = purchase_return_id
    return {
        "implemented": False,
        "message": "Supplier credit workflow will be implemented in a future sprint.",
    }


def post_ledger_entry(db: Session, purchase_return_id: int) -> dict:
    # TODO: Implement purchase return ledger posting workflow in a future sprint.
    _ = db
    _ = purchase_return_id
    return {
        "implemented": False,
        "message": "Ledger posting will be implemented in a future sprint.",
    }
