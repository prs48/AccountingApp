from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import SalesReturn
from app.schemas import SalesReturnCreate, SalesReturnRead
from app.services import cancel_sales_return, create_sales_return

router = APIRouter(prefix="/sales-returns", tags=["sales-returns"])


@router.post("", response_model=SalesReturnRead)
def create_new_sales_return(payload: SalesReturnCreate, db: Session = Depends(get_db)):
    return create_sales_return(db, payload)


@router.get("", response_model=list[SalesReturnRead])
def list_sales_returns(db: Session = Depends(get_db)):
    return db.query(SalesReturn).all()


@router.post("/{sales_return_id}/cancel", response_model=SalesReturnRead)
def cancel_existing_sales_return(sales_return_id: int, db: Session = Depends(get_db)):
    return cancel_sales_return(db, sales_return_id)
