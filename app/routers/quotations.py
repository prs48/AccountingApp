from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Quotation
from app.schemas import QuotationConvertRead, QuotationCreate, QuotationRead
from app.services import convert_quotation_to_sales_order, create_quotation

router = APIRouter(prefix="/quotations", tags=["quotations"])


@router.post("", response_model=QuotationRead)
def create_new_quotation(payload: QuotationCreate, db: Session = Depends(get_db)):
    return create_quotation(db, payload)


@router.get("", response_model=list[QuotationRead])
def list_quotations(db: Session = Depends(get_db)):
    return db.query(Quotation).all()


@router.post("/{quotation_id}/convert", response_model=QuotationConvertRead)
def convert_to_sales_order(quotation_id: int, db: Session = Depends(get_db)):
    order = convert_quotation_to_sales_order(db, quotation_id)
    return QuotationConvertRead(quotation_id=quotation_id, sales_order_id=order.id)
