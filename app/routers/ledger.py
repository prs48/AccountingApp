from datetime import date

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session, joinedload

from app.db import get_db
from app.models import Account, JournalEntry, JournalLine
from app.schemas import (
    AccountRead,
    JournalEntryRead,
    LedgerEntryCreate,
    LedgerEntryListResponse,
    LedgerEntryRead,
    LedgerEntryUpdate,
    LedgerSummaryRead,
)
from app.services import ledger_service

router = APIRouter(prefix="", tags=["ledger"])


@router.get("/ledger/accounts", response_model=list[AccountRead])
def list_accounts(db: Session = Depends(get_db)):
    return db.query(Account).order_by(Account.code.asc()).all()


@router.get("/ledger/journal-entries", response_model=list[JournalEntryRead])
def list_journal_entries(
    source_type: str | None = None,
    source_id: int | None = None,
    db: Session = Depends(get_db),
):
    query = db.query(JournalEntry).options(
        joinedload(JournalEntry.lines).joinedload(JournalLine.account)
    )

    if source_type:
        query = query.filter(JournalEntry.source_type == source_type)
    if source_id is not None:
        query = query.filter(JournalEntry.source_id == source_id)

    return query.order_by(JournalEntry.id.asc()).all()


@router.get("/api/ledger/summary", response_model=LedgerSummaryRead)
def ledger_summary(db: Session = Depends(get_db)):
    return ledger_service.summary(db)


@router.get("/api/ledger", response_model=LedgerEntryListResponse)
def list_ledger_entries(
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=100),
    search: str | None = Query(None),
    start_date: date | None = Query(None),
    end_date: date | None = Query(None),
    account: str | None = Query(None),
    voucher_type: str | None = Query(None),
    status: str | None = Query(None),
    db: Session = Depends(get_db),
):
    return ledger_service.list_entries(
        db,
        page=page,
        page_size=page_size,
        search=search,
        start_date=start_date,
        end_date=end_date,
        account=account,
        voucher_type=voucher_type,
        status=status,
    )


@router.get("/api/ledger/{entry_id}", response_model=LedgerEntryRead)
def get_ledger_entry(entry_id: int, db: Session = Depends(get_db)):
    return ledger_service.get_entry(db, entry_id)


@router.post("/api/ledger", response_model=LedgerEntryRead)
def create_ledger_entry(payload: LedgerEntryCreate, db: Session = Depends(get_db)):
    return ledger_service.create_entry(db, payload)


@router.put("/api/ledger/{entry_id}", response_model=LedgerEntryRead)
def update_ledger_entry(entry_id: int, payload: LedgerEntryUpdate, db: Session = Depends(get_db)):
    return ledger_service.update_entry(db, entry_id, payload)


@router.delete("/api/ledger/{entry_id}")
def delete_ledger_entry(entry_id: int, deleted_by: str = Query("system"), db: Session = Depends(get_db)):
    return ledger_service.delete_entry(db, entry_id, deleted_by=deleted_by)
