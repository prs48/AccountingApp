from datetime import date

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.db import get_db
from app.schemas import (
    DeliveryModuleCreate,
    DeliveryModuleListResponse,
    DeliveryModuleRead,
    DeliveryModuleUpdate,
    DeliverySummaryRead,
)
from app.services import delivery_service

router = APIRouter(prefix="/api/deliveries", tags=["delivery"])


@router.get("/summary", response_model=DeliverySummaryRead)
def get_delivery_summary(db: Session = Depends(get_db)):
    return delivery_service.summary(db)


@router.get("", response_model=DeliveryModuleListResponse)
def list_deliveries(
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=100),
    search: str | None = Query(None),
    customer_id: int | None = Query(None),
    status: str | None = Query(None),
    carrier: str | None = Query(None),
    start_date: date | None = Query(None),
    end_date: date | None = Query(None),
    db: Session = Depends(get_db),
):
    return delivery_service.list_deliveries(
        db,
        page=page,
        page_size=page_size,
        search=search,
        customer_id=customer_id,
        status=status,
        carrier=carrier,
        start_date=start_date,
        end_date=end_date,
    )


@router.get("/{delivery_id}", response_model=DeliveryModuleRead)
def get_delivery(delivery_id: int, db: Session = Depends(get_db)):
    return delivery_service.get_delivery(db, delivery_id)


@router.post("", response_model=DeliveryModuleRead)
def create_delivery(payload: DeliveryModuleCreate, db: Session = Depends(get_db)):
    return delivery_service.create_delivery(db, payload)


@router.put("/{delivery_id}", response_model=DeliveryModuleRead)
def update_delivery(
    delivery_id: int,
    payload: DeliveryModuleUpdate,
    db: Session = Depends(get_db),
):
    return delivery_service.update_delivery(db, delivery_id, payload)


@router.delete("/{delivery_id}")
def delete_delivery(
    delivery_id: int,
    deleted_by: str = Query("system"),
    db: Session = Depends(get_db),
):
    return delivery_service.delete_delivery(db, delivery_id, deleted_by=deleted_by)
