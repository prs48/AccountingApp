from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import SalesOrder
from app.schemas import SalesOrderCreate, SalesOrderRead, SalesOrderUpdate
from app.services import cancel_sales_order, create_sales_order, update_sales_order

router = APIRouter(prefix="/sales-orders", tags=["sales-orders"])


@router.post("", response_model=SalesOrderRead)
def create_order(payload: SalesOrderCreate, db: Session = Depends(get_db)):
    return create_sales_order(db, payload)


@router.get("", response_model=list[SalesOrderRead])
def list_orders(db: Session = Depends(get_db)):
    return db.query(SalesOrder).all()


@router.put("/{order_id}", response_model=SalesOrderRead)
def update_order(order_id: int, payload: SalesOrderUpdate, db: Session = Depends(get_db)):
    return update_sales_order(db, order_id, payload)


@router.post("/{order_id}/cancel", response_model=SalesOrderRead)
def cancel_order(order_id: int, db: Session = Depends(get_db)):
    return cancel_sales_order(db, order_id)
