from datetime import date

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.db import get_db
from app.schemas import (
    SalesReturnModuleCreate,
    SalesReturnModuleListResponse,
    SalesReturnModuleRead,
    SalesReturnModuleUpdate,
    SalesReturnSummaryRead,
)
from app.services import sales_return_service

router = APIRouter(prefix="/api/sales-returns", tags=["sales-returns"])


@router.get("/summary", response_model=SalesReturnSummaryRead)
def sales_return_summary(db: Session = Depends(get_db)):
    return sales_return_service.summary(db)


@router.get("/", response_model=SalesReturnModuleListResponse)
def list_sales_returns(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=200),
    search: str | None = Query(default=None),
    customer_id: int | None = Query(default=None),
    status: str | None = Query(default=None),
    reason: str | None = Query(default=None),
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    db: Session = Depends(get_db),
):
    return sales_return_service.list_sales_returns(
        db,
        page=page,
        page_size=page_size,
        search=search,
        customer_id=customer_id,
        status=status,
        reason=reason,
        start_date=start_date,
        end_date=end_date,
    )


@router.get("/{sales_return_id}", response_model=SalesReturnModuleRead)
def get_sales_return(sales_return_id: int, db: Session = Depends(get_db)):
    return sales_return_service.get_sales_return(db, sales_return_id)


@router.post("/", response_model=SalesReturnModuleRead)
def create_sales_return(payload: SalesReturnModuleCreate, db: Session = Depends(get_db)):
    return sales_return_service.create_sales_return(db, payload)


@router.put("/{sales_return_id}", response_model=SalesReturnModuleRead)
def update_sales_return(
    sales_return_id: int,
    payload: SalesReturnModuleUpdate,
    db: Session = Depends(get_db),
):
    return sales_return_service.update_sales_return(db, sales_return_id, payload)


@router.delete("/{sales_return_id}")
def delete_sales_return(
    sales_return_id: int,
    deleted_by: str = Query(default="system"),
    db: Session = Depends(get_db),
):
    return sales_return_service.delete_sales_return(db, sales_return_id, deleted_by=deleted_by)


@router.post("/{sales_return_id}/reverse-stock")
def reverse_sales_return_stock(sales_return_id: int, db: Session = Depends(get_db)):
    return sales_return_service.reverse_stock(db, sales_return_id)


@router.post("/{sales_return_id}/process-refund")
def process_sales_return_refund(sales_return_id: int, db: Session = Depends(get_db)):
    return sales_return_service.process_refund(db, sales_return_id)


@router.post("/{sales_return_id}/post-ledger")
def post_sales_return_ledger(sales_return_id: int, db: Session = Depends(get_db)):
    return sales_return_service.post_ledger_entry(db, sales_return_id)
