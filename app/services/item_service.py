from typing import List, Tuple, Optional
from sqlalchemy.orm import Session
from sqlalchemy import func
from app.models import Item, StockMovement


def list_items(db: Session, page:int=1, page_size:int=25, sort_by:str='name', sort_dir:str='asc', q:Optional[str]=None) -> Tuple[List[dict], int]:
    query = db.query(Item)
    if q:
        q_like = f"%{q}%"
        query = query.filter((Item.name.ilike(q_like)) | (Item.sku.ilike(q_like)))
    total = query.count()
    sort_col = getattr(Item, sort_by, Item.name)
    if sort_dir == 'desc':
        sort_col = sort_col.desc()
    else:
        sort_col = sort_col.asc()
    items = query.order_by(sort_col).offset((page-1)*page_size).limit(page_size).all()

    def map_item(it: Item) -> dict:
        return {
            'id': it.id,
            'name': it.name,
            'sku': it.sku,
            'barcode': getattr(it, 'barcode', None) if hasattr(it, 'barcode') else None,
            'hsn': getattr(it, 'hsn', None) if hasattr(it, 'hsn') else None,
            'category': getattr(it, 'category', None) if hasattr(it, 'category') else None,
            'available_stock': float(it.stock_qty or 0.0),
            'reserved_stock': 0.0,
            'unit': it.uom,
            'purchase_price': float(it.purchase_price or 0.0),
            'sales_price': float(it.sales_price or 0.0),
            'gst': float(getattr(it, 'tax_rate', getattr(it, 'gst', 0.0)) or 0.0),
            'status': 'active' if (it.stock_qty or 0) > 0 else 'inactive',
            'image_url': getattr(it, 'image_url', None) if hasattr(it, 'image_url') else None,
        }

    return [map_item(i) for i in items], total


def get_item(db: Session, item_id:int) -> Optional[dict]:
    it = db.query(Item).filter(Item.id==item_id).first()
    if not it: return None
    return {
        'id': it.id,
        'name': it.name,
        'sku': it.sku,
        'barcode': getattr(it, 'barcode', None) if hasattr(it, 'barcode') else None,
        'hsn': getattr(it, 'hsn', None) if hasattr(it, 'hsn') else None,
        'category': getattr(it, 'category', None) if hasattr(it, 'category') else None,
        'available_stock': float(it.stock_qty or 0.0),
        'reserved_stock': 0.0,
        'warehouse': 'Main',
        'purchase_price': float(it.purchase_price or 0.0),
        'sales_price': float(it.sales_price or 0.0),
        'gst': float(getattr(it, 'tax_rate', getattr(it, 'gst', 0.0)) or 0.0),
        'reorder_level': float(it.reorder_level or 0.0),
        'max_stock': float(getattr(it,'max_stock',0.0) or 0.0),
        'min_stock': float(getattr(it,'min_stock',0.0) or 0.0),
        'notes': getattr(it,'notes', None),
        'image_url': getattr(it,'image_url', None),
    }


def create_item(db: Session, payload: dict) -> dict:
    it = Item(
        sku = payload.get('sku') or payload.get('name')[:30],
        name = payload.get('name') or 'Unnamed Item',
        uom = payload.get('unit') or payload.get('uom') or 'pcs',
        sales_price = float(payload.get('sales_price') or 0.0),
        purchase_price = float(payload.get('purchase_price') or 0.0),
        tax_rate = float(payload.get('gst') or payload.get('tax_rate') or 0.0),
        stock_qty = float(payload.get('available_stock') or payload.get('stock_qty') or 0.0),
        reorder_level = float(payload.get('reorder_level') or 0.0),
    )
    # attach optional attributes if the model supports them
    if hasattr(it, 'hsn') and payload.get('hsn'):
        setattr(it, 'hsn', payload.get('hsn'))
    db.add(it)
    db.commit()
    db.refresh(it)
    return get_item(db, it.id)


def update_item(db: Session, item_id:int, payload:dict) -> Optional[dict]:
    it = db.query(Item).filter(Item.id==item_id).first()
    if not it: return None
    for k,v in payload.items():
        if hasattr(it, k):
            setattr(it, k, v)
    db.add(it)
    db.commit()
    db.refresh(it)
    return get_item(db, it.id)


def delete_item(db: Session, item_id:int) -> bool:
    it = db.query(Item).filter(Item.id==item_id).first()
    if not it: return False
    db.delete(it)
    db.commit()
    return True


def item_stock_movements(db: Session, item_id:int, limit:int=50):
    rows = db.query(StockMovement).filter(StockMovement.item_id==item_id).order_by(StockMovement.created_at.desc()).limit(limit).all()
    return [ {'id':r.id, 'type':r.movement_type.value, 'qty':float(r.qty), 'reason':r.reason, 'ref':r.reference, 'date':r.created_at.isoformat()} for r in rows ]
