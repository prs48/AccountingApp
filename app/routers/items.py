from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Item, MovementType, StockMovement
from app.schemas import ItemCreate, ItemRead, ItemUpdate

router = APIRouter(prefix="/items", tags=["items"])


@router.post("", response_model=ItemRead)
def create_item(payload: ItemCreate, db: Session = Depends(get_db)):
    existing = db.query(Item).filter(Item.sku == payload.sku).first()
    if existing:
        raise HTTPException(status_code=400, detail="Item with this SKU already exists")

    item = Item(
        sku=payload.sku,
        name=payload.name,
        uom=payload.uom,
        sales_price=payload.sales_price,
        purchase_price=payload.purchase_price,
        tax_rate=payload.tax_rate,
        stock_qty=payload.opening_stock_qty,
        reorder_level=payload.reorder_level,
    )
    db.add(item)
    db.flush()

    if payload.opening_stock_qty > 0:
        db.add(
            StockMovement(
                item_id=item.id,
                movement_type=MovementType.IN,
                qty=payload.opening_stock_qty,
                reason="Opening stock",
                reference="opening",
            )
        )

    db.commit()
    db.refresh(item)
    return item


@router.get("", response_model=list[ItemRead])
def list_items(db: Session = Depends(get_db)):
    return db.query(Item).all()


@router.put("/{item_id}", response_model=ItemRead)
def update_item(item_id: int, payload: ItemUpdate, db: Session = Depends(get_db)):
    item = db.get(Item, item_id)
    if not item:
        raise HTTPException(status_code=404, detail="Item not found")

    existing = db.query(Item).filter(Item.sku == payload.sku, Item.id != item_id).first()
    if existing:
        raise HTTPException(status_code=400, detail="Item with this SKU already exists")

    item.sku = payload.sku
    item.name = payload.name
    item.uom = payload.uom
    item.sales_price = payload.sales_price
    item.purchase_price = payload.purchase_price
    item.tax_rate = payload.tax_rate
    item.reorder_level = payload.reorder_level

    db.add(item)
    db.commit()
    db.refresh(item)
    return item


@router.delete("/{item_id}")
def delete_item(item_id: int, db: Session = Depends(get_db)):
    item = db.get(Item, item_id)
    if not item:
        raise HTTPException(status_code=404, detail="Item not found")

    db.delete(item)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=400, detail="Item cannot be deleted because transactions exist")

    return {"deleted": True, "item_id": item_id}
