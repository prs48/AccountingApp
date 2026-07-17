from datetime import date

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.db import get_db
from app.schemas import (
    PurchaseReturnModuleCreate,
    PurchaseReturnModuleListResponse,
    PurchaseReturnModuleRead,
    PurchaseReturnModuleUpdate,
    PurchaseReturnSummaryRead,
)
from app.services import purchase_return_service

router = APIRouter(prefix="/api/purchase-returns", tags=["purchase-returns"])


@router.get("/summary", response_model=PurchaseReturnSummaryRead)
def purchase_return_summary(db: Session = Depends(get_db)):
    return purchase_return_service.summary(db)


@router.get("", response_model=PurchaseReturnModuleListResponse)
def list_purchase_returns(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=200),
    search: str | None = Query(default=None),
    supplier_id: int | None = Query(default=None),
    status: str | None = Query(default=None),
    reason: str | None = Query(default=None),
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    db: Session = Depends(get_db),
):
    return purchase_return_service.list_purchase_returns(
        db,
        page=page,
        page_size=page_size,
        search=search,
        supplier_id=supplier_id,
        status=status,
        reason=reason,
        start_date=start_date,
        end_date=end_date,
    )


@router.get("/{purchase_return_id}", response_model=PurchaseReturnModuleRead)
def get_purchase_return(purchase_return_id: int, db: Session = Depends(get_db)):
    return purchase_return_service.get_purchase_return(db, purchase_return_id)


@router.post("", response_model=PurchaseReturnModuleRead)
def create_purchase_return(payload: PurchaseReturnModuleCreate, db: Session = Depends(get_db)):
    return purchase_return_service.create_purchase_return(db, payload)


@router.put("/{purchase_return_id}", response_model=PurchaseReturnModuleRead)
def update_purchase_return(
    purchase_return_id: int,
    payload: PurchaseReturnModuleUpdate,
    db: Session = Depends(get_db),
):
    return purchase_return_service.update_purchase_return(db, purchase_return_id, payload)


@router.delete("/{purchase_return_id}")
def delete_purchase_return(
    purchase_return_id: int,
    deleted_by: str = Query(default="system"),
    db: Session = Depends(get_db),
):
    return purchase_return_service.delete_purchase_return(db, purchase_return_id, deleted_by=deleted_by)
