from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import FinancialPeriod
from app.schemas import FinancialPeriodCreate, FinancialPeriodRead, FinancialPeriodReopenRequest
from app.services import close_financial_period, create_financial_period, reopen_financial_period

router = APIRouter(prefix="/financial-periods", tags=["financial-periods"])


@router.post("", response_model=FinancialPeriodRead)
def create_period(payload: FinancialPeriodCreate, db: Session = Depends(get_db)):
    return create_financial_period(db, payload)


@router.get("", response_model=list[FinancialPeriodRead])
def list_periods(db: Session = Depends(get_db)):
    return db.query(FinancialPeriod).all()


@router.post("/{period_id}/close", response_model=FinancialPeriodRead)
def close_period(period_id: int, db: Session = Depends(get_db)):
    return close_financial_period(db, period_id)


@router.post("/{period_id}/reopen", response_model=FinancialPeriodRead)
def reopen_period(period_id: int, payload: FinancialPeriodReopenRequest, db: Session = Depends(get_db)):
    return reopen_financial_period(db, period_id, payload)
