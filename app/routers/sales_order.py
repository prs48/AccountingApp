from datetime import date

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.db import get_db
from app.schemas import (
    SalesOrderModuleCreate,
    SalesOrderModuleListResponse,
    SalesOrderModuleRead,
    SalesOrderModuleUpdate,
    SalesOrderSummaryRead,
)
from app.services import sales_order_service

router = APIRouter(prefix="/api/sales-orders", tags=["sales_order"])


@router.get("/summary", response_model=SalesOrderSummaryRead)
def get_sales_order_summary(db: Session = Depends(get_db)):
    return sales_order_service.summary(db)


@router.get("", response_model=SalesOrderModuleListResponse)
def list_sales_orders(
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=100),
    search: str | None = Query(None),
    customer_id: int | None = Query(None),
    status: str | None = Query(None),
    sales_person: str | None = Query(None),
    start_date: date | None = Query(None),
    end_date: date | None = Query(None),
    db: Session = Depends(get_db),
):
    return sales_order_service.list_sales_orders(
        db,
        page=page,
        page_size=page_size,
        search=search,
        customer_id=customer_id,
        status=status,
        sales_person=sales_person,
        start_date=start_date,
        end_date=end_date,
    )


@router.get("/{sales_order_id}", response_model=SalesOrderModuleRead)
def get_sales_order(sales_order_id: int, db: Session = Depends(get_db)):
    return sales_order_service.get_sales_order(db, sales_order_id)


@router.post("", response_model=SalesOrderModuleRead)
def create_sales_order(payload: SalesOrderModuleCreate, db: Session = Depends(get_db)):
    return sales_order_service.create_sales_order(db, payload)


@router.put("/{sales_order_id}", response_model=SalesOrderModuleRead)
def update_sales_order(
    sales_order_id: int,
    payload: SalesOrderModuleUpdate,
    db: Session = Depends(get_db),
):
    return sales_order_service.update_sales_order(db, sales_order_id, payload)


@router.delete("/{sales_order_id}")
def delete_sales_order(
    sales_order_id: int,
    deleted_by: str = Query("system"),
    db: Session = Depends(get_db),
):
    return sales_order_service.delete_sales_order(db, sales_order_id, deleted_by=deleted_by)
