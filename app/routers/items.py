from fastapi import APIRouter, Depends, HTTPException, Query
from typing import Optional
from sqlalchemy.orm import Session

from app.db import get_db
from app.schemas import ItemCreate, ItemRead, ItemUpdate
from app.services import item_service

import csv
import io

from fastapi import UploadFile, File

router = APIRouter(prefix="/api/items", tags=["items"])


# @router.post("", response_model=ItemRead)
# def create_item(payload: ItemCreate, db: Session = Depends(get_db)):
#     # delegate to service layer
#     existing_items, _ = item_service.list_items(db, q=payload.sku)
#     for it in existing_items:
#         if it.get('sku') == payload.sku:
#             raise HTTPException(status_code=400, detail="Item with this SKU already exists")
#     return item_service.create_item(db, payload.model_dump())

@router.post("", response_model=ItemRead)
def create_item(payload: ItemCreate, db: Session = Depends(get_db)):
    it = item_service.create_item(db, payload.model_dump())

    return {
        "id": it["id"],
        "sku": it.get("sku", ""),
        "name": it.get("name", ""),
        "uom": it.get("unit") or it.get("uom") or "pcs",
        "sales_price": it.get("sales_price", 0.0),
        "purchase_price": it.get("purchase_price", 0.0),
        "tax_rate": it.get("gst", it.get("tax_rate", 0.0)),
        "stock_qty": it.get("available_stock", it.get("stock_qty", 0.0)),
        "reorder_level": it.get("reorder_level", 0.0),
    }


@router.get("")
def list_items(page: int = Query(1, ge=1), page_size: int = Query(500, ge=1, le=2000), sort_by: str = 'name', sort_dir: str = 'asc', q: Optional[str] = None, db: Session = Depends(get_db)):
    items, total = item_service.list_items(db, page=page, page_size=page_size, sort_by=sort_by, sort_dir=sort_dir, q=q)
    # map to ItemRead-compatible objects where possible
    return {
    "items": [
        {
            "id": i["id"],
            "sku": i.get("sku", ""),
            "name": i.get("name", ""),
            "uom": i.get("unit", "pcs"),
            "sales_price": i.get("sales_price", 0.0),
            "purchase_price": i.get("purchase_price", 0.0),
            "tax_rate": i.get("gst", 0.0),
            "stock_qty": i.get("available_stock", 0.0),
            "reorder_level": i.get("reorder_level", 0.0),
        }
        for i in items
    ],
    "total": total
}

@router.post("/import")
async def import_items(
    file: UploadFile = File(...),
    db: Session = Depends(get_db)
    ):
    contents = await file.read()
    csv_data = io.StringIO(contents.decode("utf-8"))
    reader = csv.DictReader(csv_data)
    imported = 0
    for row in reader:
        payload = {
            "name": row.get("Name", "").strip(),
            "sku": row.get("SKU", "").strip(),
            "purchase_price": float(row.get("Purchase Price", 0) or 0),
            "sales_price": float(row.get("Sales Price", 0) or 0),
            "tax_rate": float(row.get("GST", 0) or 0),
            "uom": row.get("Unit", "pcs"),
            "reorder_level": float(row.get("Reorder Level", 0) or 0)
        }
        try:
            item_service.create_item(db, payload)
            imported += 1
        except Exception:
            db.rollback()

    return {
        "success": True,
        "imported": imported
    }

@router.put("/{item_id}", response_model=ItemRead)
def update_item(item_id: int, payload: ItemUpdate, db: Session = Depends(get_db)):
    it = item_service.update_item(db, item_id, payload.model_dump())
    if not it:
        raise HTTPException(status_code=404, detail="Item not found")
    # return ItemRead-compatible shape
    return {
        'id': it['id'],
        'sku': it.get('sku',''),
        'name': it.get('name',''),
        'uom': it.get('unit','pcs'),
        'sales_price': it.get('sales_price',0.0),
        'purchase_price': it.get('purchase_price',0.0),
        'tax_rate': it.get('gst',0.0),
        'stock_qty': it.get('available_stock',0.0),
        'reorder_level': it.get('reorder_level',0.0),
    }

@router.get("/{item_id}", response_model=ItemRead)
def get_item(item_id: int, db: Session = Depends(get_db)):
    it = item_service.get_item(db, item_id)

    if not it:
        raise HTTPException(status_code=404, detail="Item not found")

    return {
        "id": it["id"],
        "sku": it.get("sku", ""),
        "name": it.get("name", ""),
        "uom": it.get("unit", "pcs"),
        "sales_price": it.get("sales_price", 0.0),
        "purchase_price": it.get("purchase_price", 0.0),
        "tax_rate": it.get("gst", 0.0),
        "stock_qty": it.get("available_stock", 0.0),
        "reorder_level": it.get("reorder_level", 0.0),
    }

@router.delete("/{item_id}")
def delete_item(item_id: int, db: Session = Depends(get_db)):
    ok = item_service.delete_item(db, item_id)
    if not ok:
        raise HTTPException(status_code=404, detail="Item not found")
    return {"deleted": True, "item_id": item_id}


@router.get("/{item_id}/stock-movements")
def stock_movements(item_id: int, limit: int = Query(50, ge=1, le=1000), db: Session = Depends(get_db)):
    return item_service.item_stock_movements(db, item_id, limit=limit)
