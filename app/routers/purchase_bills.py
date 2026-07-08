from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import PurchaseBill
from app.schemas import PurchaseBillCreate, PurchaseBillRead
from app.services import create_purchase_bill

router = APIRouter(prefix="/purchase-bills", tags=["purchase-bills"])


@router.post("", response_model=PurchaseBillRead)
def create_new_purchase_bill(payload: PurchaseBillCreate, db: Session = Depends(get_db)):
    return create_purchase_bill(db, payload)


@router.get("", response_model=list[PurchaseBillRead])
def list_purchase_bills(db: Session = Depends(get_db)):
    return db.query(PurchaseBill).all()
