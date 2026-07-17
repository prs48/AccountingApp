from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Item, MovementType, StockMovement
from app.schemas import StockMovementCreate
from app.services import apply_stock_movement

router = APIRouter(prefix="/stock", tags=["stock"])


def _serialize_item(item: Item) -> dict:
    current_stock = float(item.stock_qty or 0.0)
    reserved_stock = 0.0
    available_stock = current_stock - reserved_stock
    reorder_level = float(item.reorder_level or 0.0)

    if current_stock <= 0:
        status = "out"
    elif reorder_level > 0 and current_stock <= reorder_level:
        status = "low"
    else:
        status = "in"

    return {
        "id": item.id,
        "sku": item.sku,
        "name": item.name,
        "category": getattr(item, "category", None),
        "current_stock": round(current_stock, 2),
        "reserved_stock": round(reserved_stock, 2),
        "available_stock": round(available_stock, 2),
        "reorder_level": round(reorder_level, 2),
        "average_cost": round(float(item.purchase_price or 0.0), 2),
        "stock_value": round(current_stock * float(item.purchase_price or 0.0), 2),
        "status": status,
    }


def _serialize_movement(movement: StockMovement) -> dict:
    return {
        "id": movement.id,
        "item_id": movement.item_id,
        "item_name": movement.item.name if movement.item else None,
        "movement_type": movement.movement_type.value,
        "qty": float(movement.qty),
        "reason": movement.reason,
        "reference": movement.reference,
        "created_at": movement.created_at,
    }


@router.get("/summary")
def stock_summary(db: Session = Depends(get_db)):
    total_items = db.query(func.count(Item.id)).scalar() or 0
    total_stock_qty = db.query(func.coalesce(func.sum(Item.stock_qty), 0.0)).scalar() or 0.0
    total_stock_value = db.query(func.coalesce(func.sum(Item.stock_qty * Item.purchase_price), 0.0)).scalar() or 0.0
    low_stock_count = db.query(func.count(Item.id)).filter(Item.reorder_level > 0, Item.stock_qty <= Item.reorder_level, Item.stock_qty > 0).scalar() or 0
    out_of_stock_count = db.query(func.count(Item.id)).filter(Item.stock_qty <= 0).scalar() or 0

    return {
        "total_items": int(total_items),
        "total_stock_qty": round(float(total_stock_qty), 2),
        "total_stock_value": round(float(total_stock_value), 2),
        "low_stock_items": int(low_stock_count),
        "out_of_stock_items": int(out_of_stock_count),
    }


@router.get("/items")
def list_stock_items(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=500),
    q: str | None = Query(None),
    category: str | None = Query(None),
    stock_status: str | None = Query(None, pattern="^(in|low|out)$"),
    sort_by: str = Query("name"),
    sort_dir: str = Query("asc", pattern="^(asc|desc)$"),
    db: Session = Depends(get_db),
):
    query = db.query(Item)

    if q:
        like = f"%{q.strip()}%"
        query = query.filter((Item.name.ilike(like)) | (Item.sku.ilike(like)))

    if category:
        if hasattr(Item, "category"):
            query = query.filter(getattr(Item, "category").ilike(category))
        else:
            return {
                "items": [],
                "total": 0,
                "page": page,
                "page_size": page_size,
            }

    if stock_status == "out":
        query = query.filter(Item.stock_qty <= 0)
    elif stock_status == "low":
        query = query.filter(Item.reorder_level > 0, Item.stock_qty <= Item.reorder_level, Item.stock_qty > 0)
    elif stock_status == "in":
        query = query.filter((Item.stock_qty > Item.reorder_level) | (Item.reorder_level <= 0))

    sort_map = {
        "name": Item.name,
        "sku": Item.sku,
        "stock_qty": Item.stock_qty,
        "reorder_level": Item.reorder_level,
        "purchase_price": Item.purchase_price,
    }
    sort_column = sort_map.get(sort_by, Item.name)
    sort_column = sort_column.desc() if sort_dir == "desc" else sort_column.asc()

    total = query.count()
    rows = query.order_by(sort_column).offset((page - 1) * page_size).limit(page_size).all()

    return {
        "items": [_serialize_item(item) for item in rows],
        "total": total,
        "page": page,
        "page_size": page_size,
    }


@router.get("/items/{item_id}")
def get_stock_item(item_id: int, db: Session = Depends(get_db)):
    item = db.get(Item, item_id)
    if not item:
        raise HTTPException(status_code=404, detail="Item not found")

    last_purchase = (
        db.query(StockMovement)
        .filter(StockMovement.item_id == item_id, StockMovement.movement_type == MovementType.IN)
        .order_by(StockMovement.created_at.desc())
        .first()
    )
    last_sale = (
        db.query(StockMovement)
        .filter(StockMovement.item_id == item_id, StockMovement.movement_type == MovementType.OUT)
        .order_by(StockMovement.created_at.desc())
        .first()
    )

    payload = _serialize_item(item)
    payload.update(
        {
            "uom": item.uom,
            "last_purchase_at": last_purchase.created_at if last_purchase else None,
            "last_sale_at": last_sale.created_at if last_sale else None,
        }
    )
    return payload


@router.get("/items/{item_id}/movements")
def item_movements(
    item_id: int,
    limit: int = Query(50, ge=1, le=1000),
    movement_type: str | None = Query(None, pattern="^(in|out|adjustment)$"),
    db: Session = Depends(get_db),
):
    item = db.get(Item, item_id)
    if not item:
        raise HTTPException(status_code=404, detail="Item not found")

    query = db.query(StockMovement).filter(StockMovement.item_id == item_id)
    if movement_type:
        query = query.filter(StockMovement.movement_type == MovementType(movement_type))

    rows = query.order_by(StockMovement.created_at.desc()).limit(limit).all()
    return [_serialize_movement(row) for row in rows]


@router.get("/items/{item_id}/purchase-history")
def item_purchase_history(item_id: int, limit: int = Query(50, ge=1, le=1000), db: Session = Depends(get_db)):
    return item_movements(item_id=item_id, limit=limit, movement_type="in", db=db)


@router.get("/items/{item_id}/sales-history")
def item_sales_history(item_id: int, limit: int = Query(50, ge=1, le=1000), db: Session = Depends(get_db)):
    return item_movements(item_id=item_id, limit=limit, movement_type="out", db=db)


@router.get("/items/{item_id}/adjustments")
def item_adjustments(item_id: int, limit: int = Query(50, ge=1, le=1000), db: Session = Depends(get_db)):
    return item_movements(item_id=item_id, limit=limit, movement_type="adjustment", db=db)


@router.post("/movements")
def create_stock_movement(payload: StockMovementCreate, db: Session = Depends(get_db)):
    movement = StockMovement(**payload.model_dump())
    created = apply_stock_movement(db, movement)
    return _serialize_movement(created)


@router.post("/adjustments")
def create_stock_adjustment(payload: StockMovementCreate, db: Session = Depends(get_db)):
    movement = StockMovement(**payload.model_dump())
    created = apply_stock_movement(db, movement)
    return _serialize_movement(created)


@router.get("/movements")
def list_stock_movements(
    item_id: int | None = Query(None),
    movement_type: str | None = Query(None, pattern="^(in|out|adjustment)$"),
    from_date: date | None = Query(None),
    to_date: date | None = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=500),
    paginated: bool = Query(False),
    db: Session = Depends(get_db),
):
    query = db.query(StockMovement)

    if item_id is not None:
        query = query.filter(StockMovement.item_id == item_id)
    if movement_type:
        query = query.filter(StockMovement.movement_type == MovementType(movement_type))
    if from_date is not None:
        query = query.filter(func.date(StockMovement.created_at) >= from_date)
    if to_date is not None:
        query = query.filter(func.date(StockMovement.created_at) <= to_date)

    total = query.count()
    rows = (
        query.order_by(StockMovement.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    payload = [_serialize_movement(row) for row in rows]
    if not paginated:
        return payload

    return {
        "movements": payload,
        "total": total,
        "page": page,
        "page_size": page_size,
    }


@router.get("/movements/{movement_id}")
def get_stock_movement(movement_id: int, db: Session = Depends(get_db)):
    movement = db.get(StockMovement, movement_id)
    if not movement:
        raise HTTPException(status_code=404, detail="Stock movement not found")
    return _serialize_movement(movement)
