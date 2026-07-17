from __future__ import annotations

from datetime import date, datetime, timezone

from fastapi import HTTPException
from sqlalchemy import func, or_, text
from sqlalchemy.orm import Session

from app.models import (
    DeliveryNote,
    DeliveryNoteLine,
    DeliveryStatus,
    Item,
    Party,
    SalesOrder,
    SalesOrderLine,
)
from app.schemas import DeliveryModuleCreate, DeliveryModuleUpdate

_ALLOWED_STATUSES = {"draft", "ready", "dispatched", "in_transit", "delivered", "cancelled"}


def ensure_delivery_columns(db: Session) -> None:
    columns = {row[1] for row in db.execute(text("PRAGMA table_info(delivery_notes)")).fetchall()}

    if "delivery_number" not in columns:
        db.execute(text("ALTER TABLE delivery_notes ADD COLUMN delivery_number TEXT"))
    if "dispatch_date" not in columns:
        db.execute(text("ALTER TABLE delivery_notes ADD COLUMN dispatch_date DATE"))
    if "expected_delivery_date" not in columns:
        db.execute(text("ALTER TABLE delivery_notes ADD COLUMN expected_delivery_date DATE"))
    if "delivered_date" not in columns:
        db.execute(text("ALTER TABLE delivery_notes ADD COLUMN delivered_date DATE"))
    if "workflow_status" not in columns:
        db.execute(text("ALTER TABLE delivery_notes ADD COLUMN workflow_status TEXT DEFAULT 'draft'"))
    if "carrier" not in columns:
        db.execute(text("ALTER TABLE delivery_notes ADD COLUMN carrier TEXT DEFAULT ''"))
    if "vehicle_number" not in columns:
        db.execute(text("ALTER TABLE delivery_notes ADD COLUMN vehicle_number TEXT DEFAULT ''"))
    if "tracking_number" not in columns:
        db.execute(text("ALTER TABLE delivery_notes ADD COLUMN tracking_number TEXT DEFAULT ''"))
    if "delivery_address" not in columns:
        db.execute(text("ALTER TABLE delivery_notes ADD COLUMN delivery_address TEXT DEFAULT ''"))
    if "remarks" not in columns:
        db.execute(text("ALTER TABLE delivery_notes ADD COLUMN remarks TEXT DEFAULT ''"))
    if "created_by" not in columns:
        db.execute(text("ALTER TABLE delivery_notes ADD COLUMN created_by TEXT DEFAULT 'system'"))
    if "updated_by" not in columns:
        db.execute(text("ALTER TABLE delivery_notes ADD COLUMN updated_by TEXT"))
    if "updated_at" not in columns:
        db.execute(text("ALTER TABLE delivery_notes ADD COLUMN updated_at DATETIME"))
    if "is_deleted" not in columns:
        db.execute(text("ALTER TABLE delivery_notes ADD COLUMN is_deleted INTEGER DEFAULT 0"))
    if "deleted_by" not in columns:
        db.execute(text("ALTER TABLE delivery_notes ADD COLUMN deleted_by TEXT"))
    if "deleted_at" not in columns:
        db.execute(text("ALTER TABLE delivery_notes ADD COLUMN deleted_at DATETIME"))

    line_columns = {row[1] for row in db.execute(text("PRAGMA table_info(delivery_note_lines)")).fetchall()}
    if "unit_price" not in line_columns:
        db.execute(text("ALTER TABLE delivery_note_lines ADD COLUMN unit_price FLOAT DEFAULT 0"))
    if "tax_rate" not in line_columns:
        db.execute(text("ALTER TABLE delivery_note_lines ADD COLUMN tax_rate FLOAT DEFAULT 0"))
    if "line_total" not in line_columns:
        db.execute(text("ALTER TABLE delivery_note_lines ADD COLUMN line_total FLOAT DEFAULT 0"))

    db.commit()


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _normalize_status(value: str | None) -> str:
    normalized = (value or "draft").strip().lower()
    if normalized not in _ALLOWED_STATUSES:
        raise HTTPException(status_code=422, detail="Invalid delivery status")
    return normalized


def _legacy_status_for_workflow(workflow_status: str) -> DeliveryStatus:
    if workflow_status in {"draft", "ready", "dispatched", "in_transit"}:
        return DeliveryStatus.DRAFT
    if workflow_status == "delivered":
        return DeliveryStatus.POSTED
    return DeliveryStatus.CANCELED


def _next_delivery_number(db: Session, dispatch_date: date) -> str:
    prefix = f"DN-{dispatch_date.strftime('%Y%m%d')}-"
    count = (
        db.query(func.count(DeliveryNote.id))
        .filter(DeliveryNote.delivery_number.like(f"{prefix}%"))
        .scalar()
        or 0
    )
    candidate = f"{prefix}{count + 1:03d}"
    while db.query(DeliveryNote).filter(DeliveryNote.delivery_number == candidate).first():
        count += 1
        candidate = f"{prefix}{count + 1:03d}"
    return candidate


def _line_total(qty: float, unit_price: float, tax_rate: float) -> tuple[float, float, float]:
    # Keep line math aligned with sales-order and invoice calculations.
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


def _validate_sales_order(db: Session, sales_order_id: int, party_id: int) -> SalesOrder:
    order = db.get(SalesOrder, sales_order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Sales order not found")
    if order.party_id != party_id:
        raise HTTPException(status_code=422, detail="Sales order does not belong to selected customer")
    if bool(getattr(order, "is_deleted", False)):
        raise HTTPException(status_code=422, detail="Selected sales order is deleted")
    return order


def _order_line_map(order: SalesOrder) -> dict[int, SalesOrderLine]:
    return {line.id: line for line in order.lines}


def _upsert_lines(db: Session, delivery: DeliveryNote, order: SalesOrder, lines: list) -> None:
    delivery.lines.clear()
    order_lines_by_id = _order_line_map(order)

    for line in lines:
        item = db.get(Item, line.item_id)
        if not item:
            raise HTTPException(status_code=404, detail=f"Item {line.item_id} not found")

        sales_order_line_id = line.sales_order_line_id
        if sales_order_line_id is not None:
            order_line = order_lines_by_id.get(sales_order_line_id)
            if not order_line:
                raise HTTPException(status_code=422, detail="Delivery line does not belong to selected sales order")
            if order_line.item_id != item.id:
                raise HTTPException(status_code=422, detail="Delivery line item mismatch with sales order line")
        else:
            matched = next((entry for entry in order.lines if entry.item_id == item.id), None)
            sales_order_line_id = matched.id if matched else None

        _net, _tax, total = _line_total(line.qty, line.unit_price, item.tax_rate)

        delivery.lines.append(
            DeliveryNoteLine(
                sales_order_line_id=sales_order_line_id,
                item_id=item.id,
                qty=line.qty,
                unit_price=line.unit_price,
                tax_rate=item.tax_rate,
                line_total=round(total, 2),
            )
        )


def _serialize(delivery: DeliveryNote) -> dict:
    party = delivery.party
    order = delivery.sales_order

    history: list[dict] = []
    if delivery.created_at:
        history.append(
            {
                "event": "created",
                "actor": delivery.created_by or "system",
                "occurred_at": delivery.created_at,
                "details": "Delivery note created",
            }
        )
    if delivery.updated_at:
        history.append(
            {
                "event": "updated",
                "actor": delivery.updated_by or "system",
                "occurred_at": delivery.updated_at,
                "details": "Delivery note updated",
            }
        )
    history.sort(key=lambda event: event["occurred_at"], reverse=True)

    return {
        "id": delivery.id,
        "delivery_number": delivery.delivery_number or f"DN-{delivery.id}",
        "party_id": delivery.party_id,
        "sales_order_id": delivery.sales_order_id,
        "sales_order_number": (order.order_number if order else ""),
        "customer": party.name if party else "Unknown",
        "dispatch_date": delivery.dispatch_date or delivery.delivery_date,
        "expected_delivery_date": delivery.expected_delivery_date or delivery.dispatch_date or delivery.delivery_date,
        "delivered_date": delivery.delivered_date,
        "delivery_status": delivery.workflow_status or "draft",
        "carrier": delivery.carrier or "",
        "vehicle_number": delivery.vehicle_number or "",
        "tracking_number": delivery.tracking_number or "",
        "delivery_address": delivery.delivery_address or "",
        "remarks": delivery.remarks or "",
        "created_by": delivery.created_by or "system",
        "created_at": delivery.created_at or _utc_now(),
        "updated_by": delivery.updated_by,
        "updated_at": delivery.updated_at,
        "lines": [
            {
                "item_id": line.item_id,
                "item_name": line.item.name if line.item else "Unknown",
                "sales_order_line_id": line.sales_order_line_id,
                "qty": float(line.qty),
                "unit_price": float(line.unit_price or 0),
                "tax_rate": float(line.tax_rate or 0),
                "line_total": float(line.line_total or 0),
            }
            for line in delivery.lines
        ],
        "history": history,
    }


def list_deliveries(
    db: Session,
    *,
    page: int = 1,
    page_size: int = 25,
    search: str | None = None,
    customer_id: int | None = None,
    status: str | None = None,
    carrier: str | None = None,
    start_date: date | None = None,
    end_date: date | None = None,
) -> dict:
    ensure_delivery_columns(db)
    query = (
        db.query(DeliveryNote)
        .join(Party, Party.id == DeliveryNote.party_id)
        .filter(or_(DeliveryNote.is_deleted.is_(False), DeliveryNote.is_deleted.is_(None)))
    )

    if search:
        like = f"%{search.strip()}%"
        query = query.filter(
            or_(
                DeliveryNote.delivery_number.ilike(like),
                DeliveryNote.tracking_number.ilike(like),
                DeliveryNote.carrier.ilike(like),
                Party.name.ilike(like),
            )
        )
    if customer_id is not None:
        query = query.filter(DeliveryNote.party_id == customer_id)
    if status and status != "all":
        query = query.filter(DeliveryNote.workflow_status == _normalize_status(status))
    if carrier and carrier != "all":
        query = query.filter(DeliveryNote.carrier.ilike(carrier))
    if start_date is not None:
        query = query.filter(DeliveryNote.dispatch_date >= start_date)
    if end_date is not None:
        query = query.filter(DeliveryNote.dispatch_date <= end_date)

    total = query.count()
    rows = (
        query.order_by(DeliveryNote.dispatch_date.desc(), DeliveryNote.id.desc())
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


def get_delivery(db: Session, delivery_id: int) -> dict:
    ensure_delivery_columns(db)
    delivery = (
        db.query(DeliveryNote)
        .filter(DeliveryNote.id == delivery_id)
        .filter(or_(DeliveryNote.is_deleted.is_(False), DeliveryNote.is_deleted.is_(None)))
        .first()
    )
    if not delivery:
        raise HTTPException(status_code=404, detail="Delivery note not found")
    return _serialize(delivery)


def create_delivery(db: Session, payload: DeliveryModuleCreate) -> dict:
    ensure_delivery_columns(db)

    _validate_customer(db, payload.party_id)
    order = _validate_sales_order(db, payload.sales_order_id, payload.party_id)

    if payload.expected_delivery_date < payload.dispatch_date:
        raise HTTPException(status_code=422, detail="Expected delivery date cannot be before dispatch date")
    if payload.delivered_date and payload.delivered_date < payload.dispatch_date:
        raise HTTPException(status_code=422, detail="Delivered date cannot be before dispatch date")

    workflow_status = _normalize_status(payload.status)

    delivery = DeliveryNote(
        delivery_number=_next_delivery_number(db, payload.dispatch_date),
        party_id=payload.party_id,
        sales_order_id=payload.sales_order_id,
        delivery_date=payload.dispatch_date,
        dispatch_date=payload.dispatch_date,
        expected_delivery_date=payload.expected_delivery_date,
        delivered_date=payload.delivered_date,
        workflow_status=workflow_status,
        status=_legacy_status_for_workflow(workflow_status),
        carrier=(payload.carrier or "").strip(),
        vehicle_number=(payload.vehicle_number or "").strip(),
        tracking_number=(payload.tracking_number or "").strip(),
        delivery_address=(payload.delivery_address or "").strip(),
        remarks=(payload.remarks or "").strip(),
        created_by=(payload.created_by or "system").strip() or "system",
        created_at=_utc_now(),
    )

    _upsert_lines(db, delivery, order, payload.lines)

    db.add(delivery)
    db.commit()
    db.refresh(delivery)

    return _serialize(delivery)


def update_delivery(db: Session, delivery_id: int, payload: DeliveryModuleUpdate) -> dict:
    ensure_delivery_columns(db)
    delivery = (
        db.query(DeliveryNote)
        .filter(DeliveryNote.id == delivery_id)
        .filter(or_(DeliveryNote.is_deleted.is_(False), DeliveryNote.is_deleted.is_(None)))
        .first()
    )
    if not delivery:
        raise HTTPException(status_code=404, detail="Delivery note not found")

    next_party_id = payload.party_id if payload.party_id is not None else delivery.party_id
    next_order_id = payload.sales_order_id if payload.sales_order_id is not None else delivery.sales_order_id

    _validate_customer(db, next_party_id)
    order = _validate_sales_order(db, next_order_id, next_party_id)

    delivery.party_id = next_party_id
    delivery.sales_order_id = next_order_id

    if payload.dispatch_date is not None:
        delivery.dispatch_date = payload.dispatch_date
        delivery.delivery_date = payload.dispatch_date
    if payload.expected_delivery_date is not None:
        delivery.expected_delivery_date = payload.expected_delivery_date
    if payload.delivered_date is not None:
        delivery.delivered_date = payload.delivered_date
    if payload.delivery_address is not None:
        delivery.delivery_address = payload.delivery_address.strip()
    if payload.carrier is not None:
        delivery.carrier = payload.carrier.strip()
    if payload.vehicle_number is not None:
        delivery.vehicle_number = payload.vehicle_number.strip()
    if payload.tracking_number is not None:
        delivery.tracking_number = payload.tracking_number.strip()
    if payload.remarks is not None:
        delivery.remarks = payload.remarks.strip()
    if payload.status is not None:
        delivery.workflow_status = _normalize_status(payload.status)
        delivery.status = _legacy_status_for_workflow(delivery.workflow_status)

    dispatch_date = delivery.dispatch_date or delivery.delivery_date
    expected_delivery_date = delivery.expected_delivery_date or dispatch_date
    if dispatch_date and expected_delivery_date and expected_delivery_date < dispatch_date:
        raise HTTPException(status_code=422, detail="Expected delivery date cannot be before dispatch date")
    if delivery.delivered_date and dispatch_date and delivery.delivered_date < dispatch_date:
        raise HTTPException(status_code=422, detail="Delivered date cannot be before dispatch date")

    if payload.lines is not None:
        _upsert_lines(db, delivery, order, payload.lines)

    delivery.updated_by = (payload.updated_by or "system").strip() or "system"
    delivery.updated_at = _utc_now()

    db.add(delivery)
    db.commit()
    db.refresh(delivery)

    return _serialize(delivery)


def delete_delivery(db: Session, delivery_id: int, *, deleted_by: str = "system") -> dict:
    ensure_delivery_columns(db)
    delivery = (
        db.query(DeliveryNote)
        .filter(DeliveryNote.id == delivery_id)
        .filter(or_(DeliveryNote.is_deleted.is_(False), DeliveryNote.is_deleted.is_(None)))
        .first()
    )
    if not delivery:
        raise HTTPException(status_code=404, detail="Delivery note not found")

    delivery.workflow_status = "cancelled"
    delivery.status = DeliveryStatus.CANCELED
    delivery.is_deleted = True
    delivery.deleted_by = deleted_by.strip() or "system"
    delivery.deleted_at = _utc_now()
    delivery.updated_by = deleted_by.strip() or "system"
    delivery.updated_at = _utc_now()

    db.add(delivery)
    db.commit()

    return {"id": delivery_id, "deleted": True}


def summary(db: Session) -> dict:
    ensure_delivery_columns(db)
    query = db.query(DeliveryNote).filter(or_(DeliveryNote.is_deleted.is_(False), DeliveryNote.is_deleted.is_(None)))

    total_deliveries = query.count()
    pending_dispatch = query.filter(DeliveryNote.workflow_status.in_(["draft", "ready"])) .count()
    in_transit = query.filter(DeliveryNote.workflow_status.in_(["dispatched", "in_transit"])) .count()
    delivered = query.filter(DeliveryNote.workflow_status == "delivered").count()

    return {
        "total_deliveries": int(total_deliveries),
        "pending_dispatch": int(pending_dispatch),
        "in_transit": int(in_transit),
        "delivered": int(delivered),
    }


def convert_from_sales_order(db: Session, sales_order_id: int) -> dict:
    # TODO: Implement sales-order to delivery-note conversion when workflow contracts are finalized.
    _ = db
    _ = sales_order_id
    return {
        "implemented": False,
        "message": "Conversion logic will be implemented in a future sprint.",
    }


def mark_as_dispatched(db: Session, delivery_id: int) -> dict:
    # TODO: Implement dispatch state transition with stock and logistics hooks.
    _ = db
    _ = delivery_id
    return {
        "implemented": False,
        "message": "Workflow logic will be implemented in a future sprint.",
    }


def mark_as_delivered(db: Session, delivery_id: int) -> dict:
    # TODO: Implement delivered state transition with proof-of-delivery hooks.
    _ = db
    _ = delivery_id
    return {
        "implemented": False,
        "message": "Workflow logic will be implemented in a future sprint.",
    }


def generate_invoice(db: Session, delivery_id: int) -> dict:
    # TODO: Implement delivery to invoice generation once invoice workflow contract is finalized.
    _ = db
    _ = delivery_id
    return {
        "implemented": False,
        "message": "Workflow logic will be implemented in a future sprint.",
    }
