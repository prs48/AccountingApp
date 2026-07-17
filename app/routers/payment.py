from datetime import date

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.db import get_db
from app.schemas import (
    PaymentModuleCreate,
    PaymentModuleListResponse,
    PaymentModuleRead,
    PaymentModuleUpdate,
    PaymentSummaryRead,
)
from app.services import payment_service

router = APIRouter(prefix="/api/payments", tags=["payment"])


@router.get("/summary", response_model=PaymentSummaryRead)
def get_payment_summary(db: Session = Depends(get_db)):
    return payment_service.payment_summary(db)


@router.get("", response_model=PaymentModuleListResponse)
def list_payments(
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=100),
    search: str | None = Query(None),
    start_date: date | None = Query(None),
    end_date: date | None = Query(None),
    party_type: str | None = Query(None),
    payment_type: str | None = Query(None),
    payment_method: str | None = Query(None),
    status: str | None = Query(None),
    db: Session = Depends(get_db),
):
    return payment_service.list_payments(
        db,
        page=page,
        page_size=page_size,
        search=search,
        start_date=start_date,
        end_date=end_date,
        party_type=party_type,
        payment_type=payment_type,
        payment_method=payment_method,
        status=status,
    )


@router.get("/{payment_id}", response_model=PaymentModuleRead)
def get_payment(payment_id: int, db: Session = Depends(get_db)):
    return payment_service.get_payment(db, payment_id)


@router.post("", response_model=PaymentModuleRead)
def create_payment(payload: PaymentModuleCreate, db: Session = Depends(get_db)):
    return payment_service.create_payment(db, payload)


@router.put("/{payment_id}", response_model=PaymentModuleRead)
def update_payment(payment_id: int, payload: PaymentModuleUpdate, db: Session = Depends(get_db)):
    return payment_service.update_payment(db, payment_id, payload)


@router.delete("/{payment_id}")
def delete_payment(payment_id: int, deleted_by: str = Query("system"), db: Session = Depends(get_db)):
    return payment_service.delete_payment(db, payment_id, deleted_by=deleted_by)
