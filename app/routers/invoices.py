from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session


from typing import Optional
from fastapi import Query

from app.db import get_db
from app.models import Invoice
from app.schemas import InvoiceCreate, InvoiceFromSalesOrderCreate, InvoiceRead, InvoiceUpdate
from app.services import cancel_invoice, create_invoice, create_invoice_from_sales_order, update_invoice

router = APIRouter(prefix="/invoices", tags=["invoices"])


@router.post("", response_model=InvoiceRead)
def create_new_invoice(payload: InvoiceCreate, db: Session = Depends(get_db)):
    return create_invoice(db, payload)


@router.post("/from-sales-order", response_model=InvoiceRead)
def create_invoice_by_sales_order(payload: InvoiceFromSalesOrderCreate, db: Session = Depends(get_db)):
    return create_invoice_from_sales_order(db, payload)


@router.get("", response_model=list[InvoiceRead])
def list_invoices(
    party_id: Optional[int] = Query(None),
    db: Session = Depends(get_db),
):
    query = db.query(Invoice)

    if party_id is not None:
        query = query.filter(Invoice.party_id == party_id)

    return query.all()


@router.put("/{invoice_id}", response_model=InvoiceRead)
def update_existing_invoice(invoice_id: int, payload: InvoiceUpdate, db: Session = Depends(get_db)):
    return update_invoice(db, invoice_id, payload)


@router.post("/{invoice_id}/cancel", response_model=InvoiceRead)
def cancel_existing_invoice(invoice_id: int, db: Session = Depends(get_db)):
    return cancel_invoice(db, invoice_id)
