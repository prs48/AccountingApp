from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import PurchaseReturn
from app.schemas import PurchaseReturnCreate, PurchaseReturnRead
from app.services import cancel_purchase_return, create_purchase_return

router = APIRouter(prefix="/purchase-returns", tags=["purchase-returns"])


@router.post("", response_model=PurchaseReturnRead)
def create_new_purchase_return(payload: PurchaseReturnCreate, db: Session = Depends(get_db)):
    return create_purchase_return(db, payload)


@router.get("", response_model=list[PurchaseReturnRead])
def list_purchase_returns(db: Session = Depends(get_db)):
    return db.query(PurchaseReturn).all()


@router.post("/{purchase_return_id}/cancel", response_model=PurchaseReturnRead)
def cancel_existing_purchase_return(purchase_return_id: int, db: Session = Depends(get_db)):
    return cancel_purchase_return(db, purchase_return_id)
