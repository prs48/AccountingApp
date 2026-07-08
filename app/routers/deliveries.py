from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import DeliveryNote
from app.schemas import DeliveryFromSalesOrderCreate, DeliveryNoteRead
from app.services import cancel_delivery_note, create_delivery_from_sales_order

router = APIRouter(prefix="/deliveries", tags=["deliveries"])


@router.post("/from-sales-order", response_model=DeliveryNoteRead)
def create_delivery_by_sales_order(payload: DeliveryFromSalesOrderCreate, db: Session = Depends(get_db)):
    return create_delivery_from_sales_order(db, payload)


@router.get("", response_model=list[DeliveryNoteRead])
def list_deliveries(db: Session = Depends(get_db)):
    return db.query(DeliveryNote).all()


@router.post("/{delivery_id}/cancel", response_model=DeliveryNoteRead)
def cancel_delivery(delivery_id: int, db: Session = Depends(get_db)):
    return cancel_delivery_note(db, delivery_id)
