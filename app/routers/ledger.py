from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session, joinedload

from app.db import get_db
from app.models import Account, JournalEntry, JournalLine
from app.schemas import AccountRead, JournalEntryRead

router = APIRouter(prefix="/ledger", tags=["ledger"])


@router.get("/accounts", response_model=list[AccountRead])
def list_accounts(db: Session = Depends(get_db)):
    return db.query(Account).order_by(Account.code.asc()).all()


@router.get("/journal-entries", response_model=list[JournalEntryRead])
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
