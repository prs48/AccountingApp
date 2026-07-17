from __future__ import annotations

from datetime import date, datetime, timezone

from fastapi import HTTPException
from sqlalchemy import func, or_, text
from sqlalchemy.orm import Session

from app.models import Item, Party, SalesOrder, SalesOrderLine, SalesOrderStatus
from app.schemas import SalesOrderModuleCreate, SalesOrderModuleUpdate

_ALLOWED_STATUSES = {"draft", "confirmed", "processing", "completed", "cancelled"}


def ensure_sales_order_columns(db: Session) -> None:
    columns = {row[1] for row in db.execute(text("PRAGMA table_info(sales_orders)")).fetchall()}

    if "order_number" not in columns:
        db.execute(text("ALTER TABLE sales_orders ADD COLUMN order_number TEXT"))
    if "expected_delivery_date" not in columns:
        db.execute(text("ALTER TABLE sales_orders ADD COLUMN expected_delivery_date DATE"))
    if "workflow_status" not in columns:
        db.execute(text("ALTER TABLE sales_orders ADD COLUMN workflow_status TEXT DEFAULT 'draft'"))
    if "sales_person" not in columns:
        db.execute(text("ALTER TABLE sales_orders ADD COLUMN sales_person TEXT DEFAULT ''"))
    if "discount_amount" not in columns:
        db.execute(text("ALTER TABLE sales_orders ADD COLUMN discount_amount FLOAT DEFAULT 0"))
    if "shipping_amount" not in columns:
        db.execute(text("ALTER TABLE sales_orders ADD COLUMN shipping_amount FLOAT DEFAULT 0"))
    if "terms_conditions" not in columns:
        db.execute(text("ALTER TABLE sales_orders ADD COLUMN terms_conditions TEXT DEFAULT ''"))
    if "remarks" not in columns:
        db.execute(text("ALTER TABLE sales_orders ADD COLUMN remarks TEXT DEFAULT ''"))
    if "created_by" not in columns:
        db.execute(text("ALTER TABLE sales_orders ADD COLUMN created_by TEXT DEFAULT 'system'"))
    if "created_at" not in columns:
        db.execute(text("ALTER TABLE sales_orders ADD COLUMN created_at DATETIME"))
    if "updated_by" not in columns:
        db.execute(text("ALTER TABLE sales_orders ADD COLUMN updated_by TEXT"))
    if "updated_at" not in columns:
        db.execute(text("ALTER TABLE sales_orders ADD COLUMN updated_at DATETIME"))
    if "is_deleted" not in columns:
        db.execute(text("ALTER TABLE sales_orders ADD COLUMN is_deleted INTEGER DEFAULT 0"))
    if "deleted_by" not in columns:
        db.execute(text("ALTER TABLE sales_orders ADD COLUMN deleted_by TEXT"))
    if "deleted_at" not in columns:
        db.execute(text("ALTER TABLE sales_orders ADD COLUMN deleted_at DATETIME"))

    db.commit()


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _normalize_status(value: str | None) -> str:
    normalized = (value or "draft").strip().lower()
    if normalized not in _ALLOWED_STATUSES:
        raise HTTPException(status_code=422, detail="Invalid sales order status")
    return normalized


def _legacy_status_for_workflow(workflow_status: str) -> SalesOrderStatus:
    mapping = {
        "draft": SalesOrderStatus.DRAFT,
        "confirmed": SalesOrderStatus.CONFIRMED,
        "processing": SalesOrderStatus.PARTIALLY_FULFILLED,
        "completed": SalesOrderStatus.COMPLETED,
        "cancelled": SalesOrderStatus.CANCELED,
    }
    return mapping.get(workflow_status, SalesOrderStatus.DRAFT)


def _next_order_number(db: Session, order_date: date) -> str:
    prefix = f"SO-{order_date.strftime('%Y%m%d')}-"
    count = (
        db.query(func.count(SalesOrder.id))
        .filter(SalesOrder.order_number.like(f"{prefix}%"))
        .scalar()
        or 0
    )
    candidate = f"{prefix}{count + 1:03d}"
    while db.query(SalesOrder).filter(SalesOrder.order_number == candidate).first():
        count += 1
        candidate = f"{prefix}{count + 1:03d}"
    return candidate


def _line_total(qty: float, unit_price: float, tax_rate: float) -> tuple[float, float, float]:
    # Keep line math aligned with invoice and quotation calculations.
    net = float(qty) * float(unit_price)
    tax = net * (float(tax_rate or 0) / 100.0)
    total = net + tax
    return net, tax, total


def _validate_customer(db: Session, party_id: int) -> Party:
    party = db.get(Party, party_id)
    if not party:
        raise HTTPException(status_code=404, detail="Customer not found")

    party_type = str(party.party_type.value if hasattr(party.party_type, "value") else party.party_type)
    if party_type not in {"customer", "both"}:
        raise HTTPException(status_code=422, detail="Selected party is not a customer")
    return party


def _upsert_lines(db: Session, order: SalesOrder, lines: list) -> tuple[float, float]:
    order.lines.clear()

    subtotal = 0.0
    tax_total = 0.0

    for line in lines:
        item = db.get(Item, line.item_id)
        if not item:
            raise HTTPException(status_code=404, detail=f"Item {line.item_id} not found")

        net, tax, total = _line_total(line.qty, line.unit_price, item.tax_rate)
        subtotal += net
        tax_total += tax

        order.lines.append(
            SalesOrderLine(
                item_id=item.id,
                qty=line.qty,
                unit_price=line.unit_price,
                tax_rate=item.tax_rate,
                line_total=round(total, 2),
            )
        )

    return round(subtotal, 2), round(tax_total, 2)


def _serialize(order: SalesOrder) -> dict:
    party = order.party

    history: list[dict] = []
    if order.created_at:
        history.append(
            {
                "event": "created",
                "actor": order.created_by or "system",
                "occurred_at": order.created_at,
                "details": "Sales order created",
            }
        )
    if order.updated_at:
        history.append(
            {
                "event": "updated",
                "actor": order.updated_by or "system",
                "occurred_at": order.updated_at,
                "details": "Sales order updated",
            }
        )
    history.sort(key=lambda event: event["occurred_at"], reverse=True)

    subtotal = float(order.subtotal or 0)
    tax_total = float(order.tax_total or 0)
    discount = float(getattr(order, "discount_amount", 0) or 0)
    shipping = float(getattr(order, "shipping_amount", 0) or 0)
    total_amount = round(subtotal + tax_total - discount + shipping, 2)

    return {
        "id": order.id,
        "order_number": order.order_number or f"SO-{order.id}",
        "party_id": order.party_id,
        "customer": party.name if party else "Unknown",
        "order_date": order.order_date,
        "expected_delivery_date": order.expected_delivery_date or order.order_date,
        "sales_person": order.sales_person or "",
        "subtotal": round(subtotal, 2),
        "tax_total": round(tax_total, 2),
        "discount_amount": round(discount, 2),
        "shipping_amount": round(shipping, 2),
        "total_amount": total_amount,
        "status": order.workflow_status or "draft",
        "terms_conditions": order.terms_conditions or "",
        "remarks": order.remarks or "",
        "created_by": order.created_by or "system",
        "created_at": order.created_at or _utc_now(),
        "updated_by": order.updated_by,
        "updated_at": order.updated_at,
        "lines": [
            {
                "item_id": line.item_id,
                "item_name": line.item.name if line.item else "Unknown",
                "qty": float(line.qty),
                "unit_price": float(line.unit_price),
                "tax_rate": float(line.tax_rate),
                "line_total": float(line.line_total),
            }
            for line in order.lines
        ],
        "history": history,
    }


def list_sales_orders(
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
    ensure_sales_order_columns(db)
    query = (
        db.query(SalesOrder)
        .join(Party, Party.id == SalesOrder.party_id)
        .filter(or_(SalesOrder.is_deleted.is_(False), SalesOrder.is_deleted.is_(None)))
    )

    if search:
        like = f"%{search.strip()}%"
        query = query.filter(
            or_(
                SalesOrder.order_number.ilike(like),
                Party.name.ilike(like),
                SalesOrder.sales_person.ilike(like),
                SalesOrder.remarks.ilike(like),
            )
        )
    if customer_id is not None:
        query = query.filter(SalesOrder.party_id == customer_id)
    if status and status != "all":
        query = query.filter(SalesOrder.workflow_status == _normalize_status(status))
    if sales_person and sales_person != "all":
        query = query.filter(SalesOrder.sales_person.ilike(sales_person))
    if start_date is not None:
        query = query.filter(SalesOrder.order_date >= start_date)
    if end_date is not None:
        query = query.filter(SalesOrder.order_date <= end_date)

    total = query.count()
    rows = (
        query.order_by(SalesOrder.order_date.desc(), SalesOrder.id.desc())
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


def get_sales_order(db: Session, sales_order_id: int) -> dict:
    ensure_sales_order_columns(db)
    order = (
        db.query(SalesOrder)
        .filter(SalesOrder.id == sales_order_id)
        .filter(or_(SalesOrder.is_deleted.is_(False), SalesOrder.is_deleted.is_(None)))
        .first()
    )
    if not order:
        raise HTTPException(status_code=404, detail="Sales order not found")
    return _serialize(order)


def create_sales_order(db: Session, payload: SalesOrderModuleCreate) -> dict:
    ensure_sales_order_columns(db)

    _validate_customer(db, payload.party_id)
    if payload.expected_delivery_date < payload.order_date:
        raise HTTPException(status_code=422, detail="Expected delivery date cannot be before order date")

    workflow_status = _normalize_status(payload.status)

    order = SalesOrder(
        order_number=_next_order_number(db, payload.order_date),
        party_id=payload.party_id,
        order_date=payload.order_date,
        expected_delivery_date=payload.expected_delivery_date,
        workflow_status=workflow_status,
        status=_legacy_status_for_workflow(workflow_status),
        sales_person=(payload.sales_person or "").strip(),
        discount_amount=round(payload.discount_amount, 2),
        shipping_amount=round(payload.shipping_amount, 2),
        terms_conditions=(payload.terms_conditions or "").strip(),
        remarks=(payload.remarks or "").strip(),
        created_by=(payload.created_by or "system").strip() or "system",
        created_at=_utc_now(),
    )

    subtotal, tax_total = _upsert_lines(db, order, payload.lines)
    order.subtotal = subtotal
    order.tax_total = tax_total
    order.grand_total = round(subtotal + tax_total - order.discount_amount + order.shipping_amount, 2)

    db.add(order)
    db.commit()
    db.refresh(order)

    return _serialize(order)


def update_sales_order(db: Session, sales_order_id: int, payload: SalesOrderModuleUpdate) -> dict:
    ensure_sales_order_columns(db)
    order = (
        db.query(SalesOrder)
        .filter(SalesOrder.id == sales_order_id)
        .filter(or_(SalesOrder.is_deleted.is_(False), SalesOrder.is_deleted.is_(None)))
        .first()
    )
    if not order:
        raise HTTPException(status_code=404, detail="Sales order not found")

    if payload.party_id is not None:
        _validate_customer(db, payload.party_id)
        order.party_id = payload.party_id
    if payload.order_date is not None:
        order.order_date = payload.order_date
    if payload.expected_delivery_date is not None:
        order.expected_delivery_date = payload.expected_delivery_date
    if payload.sales_person is not None:
        order.sales_person = payload.sales_person.strip()
    if payload.discount_amount is not None:
        order.discount_amount = round(payload.discount_amount, 2)
    if payload.shipping_amount is not None:
        order.shipping_amount = round(payload.shipping_amount, 2)
    if payload.terms_conditions is not None:
        order.terms_conditions = payload.terms_conditions.strip()
    if payload.remarks is not None:
        order.remarks = payload.remarks.strip()
    if payload.status is not None:
        order.workflow_status = _normalize_status(payload.status)
        order.status = _legacy_status_for_workflow(order.workflow_status)

    if (
        order.expected_delivery_date
        and order.order_date
        and order.expected_delivery_date < order.order_date
    ):
        raise HTTPException(status_code=422, detail="Expected delivery date cannot be before order date")

    if payload.lines is not None:
        subtotal, tax_total = _upsert_lines(db, order, payload.lines)
    else:
        subtotal = float(order.subtotal or 0)
        tax_total = float(order.tax_total or 0)

    order.subtotal = round(subtotal, 2)
    order.tax_total = round(tax_total, 2)
    order.grand_total = round(
        order.subtotal + order.tax_total - float(order.discount_amount or 0) + float(order.shipping_amount or 0),
        2,
    )

    order.updated_by = (payload.updated_by or "system").strip() or "system"
    order.updated_at = _utc_now()

    db.add(order)
    db.commit()
    db.refresh(order)

    return _serialize(order)


def delete_sales_order(db: Session, sales_order_id: int, *, deleted_by: str = "system") -> dict:
    ensure_sales_order_columns(db)
    order = (
        db.query(SalesOrder)
        .filter(SalesOrder.id == sales_order_id)
        .filter(or_(SalesOrder.is_deleted.is_(False), SalesOrder.is_deleted.is_(None)))
        .first()
    )
    if not order:
        raise HTTPException(status_code=404, detail="Sales order not found")

    order.workflow_status = "cancelled"
    order.status = SalesOrderStatus.CANCELED
    order.is_deleted = True
    order.deleted_by = deleted_by.strip() or "system"
    order.deleted_at = _utc_now()
    order.updated_by = deleted_by.strip() or "system"
    order.updated_at = _utc_now()

    db.add(order)
    db.commit()

    return {"id": sales_order_id, "deleted": True}


def summary(db: Session) -> dict:
    ensure_sales_order_columns(db)
    query = db.query(SalesOrder).filter(or_(SalesOrder.is_deleted.is_(False), SalesOrder.is_deleted.is_(None)))

    total_orders = query.count()
    pending_orders = query.filter(SalesOrder.workflow_status.in_(["draft", "processing"])) .count()
    confirmed_orders = query.filter(SalesOrder.workflow_status == "confirmed").count()
    completed_orders = query.filter(SalesOrder.workflow_status == "completed").count()

    return {
        "total_orders": int(total_orders),
        "pending_orders": int(pending_orders),
        "confirmed_orders": int(confirmed_orders),
        "completed_orders": int(completed_orders),
    }


def convert_from_quotation(db: Session, quotation_id: int) -> dict:
    # TODO: Implement quotation to sales-order conversion after workflow contracts are finalized.
    _ = db
    _ = quotation_id
    return {
        "implemented": False,
        "message": "Conversion logic will be implemented in a future sprint.",
    }


def convert_to_delivery(db: Session, sales_order_id: int) -> dict:
    # TODO: Implement sales-order to delivery conversion after delivery module workflow integration.
    _ = db
    _ = sales_order_id
    return {
        "implemented": False,
        "message": "Conversion logic will be implemented in a future sprint.",
    }


def convert_to_invoice(db: Session, sales_order_id: int) -> dict:
    # TODO: Implement sales-order to invoice conversion after invoice workflow integration.
    _ = db
    _ = sales_order_id
    return {
        "implemented": False,
        "message": "Conversion logic will be implemented in a future sprint.",
    }
