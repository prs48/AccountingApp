from datetime import date

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.db import get_db
from app.schemas import (
    QuotationModuleCreate,
    QuotationModuleListResponse,
    QuotationModuleRead,
    QuotationModuleUpdate,
    QuotationSummaryRead,
)
from app.services import quotation_service

router = APIRouter(prefix="/api/quotations", tags=["quotation"])


@router.get("/summary", response_model=QuotationSummaryRead)
def get_quotation_summary(db: Session = Depends(get_db)):
    return quotation_service.summary(db)


@router.get("", response_model=QuotationModuleListResponse)
def list_quotations(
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
    return quotation_service.list_quotations(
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


@router.get("/{quotation_id}", response_model=QuotationModuleRead)
def get_quotation(quotation_id: int, db: Session = Depends(get_db)):
    return quotation_service.get_quotation(db, quotation_id)


@router.post("", response_model=QuotationModuleRead)
def create_quotation(payload: QuotationModuleCreate, db: Session = Depends(get_db)):
    return quotation_service.create_quotation(db, payload)


@router.put("/{quotation_id}", response_model=QuotationModuleRead)
def update_quotation(quotation_id: int, payload: QuotationModuleUpdate, db: Session = Depends(get_db)):
    return quotation_service.update_quotation(db, quotation_id, payload)


@router.delete("/{quotation_id}")
def delete_quotation(quotation_id: int, deleted_by: str = Query("system"), db: Session = Depends(get_db)):
    return quotation_service.delete_quotation(db, quotation_id, deleted_by=deleted_by)
