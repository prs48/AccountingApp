from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Payment
from app.schemas import PaymentCreate, PaymentRead
from app.services import create_payment

router = APIRouter(prefix="/payments", tags=["payments"])


@router.post("", response_model=PaymentRead)
def create_new_payment(payload: PaymentCreate, db: Session = Depends(get_db)):
    return create_payment(db, payload)


@router.get("", response_model=list[PaymentRead])
def list_payments(db: Session = Depends(get_db)):
    return db.query(Payment).all()
