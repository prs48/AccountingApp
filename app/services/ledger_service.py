from __future__ import annotations

from datetime import date, datetime, timezone

from fastapi import HTTPException
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.models import (
    Account,
    LedgerEntry,
    LedgerEntryStatus,
    LedgerVoucherType,
)
from app.schemas import LedgerEntryCreate, LedgerEntryUpdate

_ALLOWED_STATUSES = {status.value for status in LedgerEntryStatus}
_ALLOWED_VOUCHER_TYPES = {voucher_type.value for voucher_type in LedgerVoucherType}


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _validate_amounts(debit: float, credit: float) -> tuple[float, float]:
    normalized_debit = round(float(debit or 0), 2)
    normalized_credit = round(float(credit or 0), 2)

    if normalized_debit < 0 or normalized_credit < 0:
        raise HTTPException(status_code=422, detail="Debit and credit must be non-negative")
    if normalized_debit == 0 and normalized_credit == 0:
        raise HTTPException(status_code=422, detail="Either debit or credit must be greater than zero")
    if normalized_debit > 0 and normalized_credit > 0:
        raise HTTPException(status_code=422, detail="Only one side is allowed for single ledger posting")

    return normalized_debit, normalized_credit


def _normalize_status(value: str | LedgerEntryStatus | None) -> LedgerEntryStatus:
    if isinstance(value, LedgerEntryStatus):
        return value
    candidate = str(value or LedgerEntryStatus.POSTED.value).strip().lower()
    if candidate not in _ALLOWED_STATUSES:
        raise HTTPException(status_code=422, detail="Invalid ledger status")
    return LedgerEntryStatus(candidate)


def _normalize_voucher_type(value: str | LedgerVoucherType | None) -> LedgerVoucherType:
    if isinstance(value, LedgerVoucherType):
        return value
    candidate = str(value or LedgerVoucherType.MANUAL.value).strip().lower()
    if candidate not in _ALLOWED_VOUCHER_TYPES:
        raise HTTPException(status_code=422, detail="Invalid voucher type")
    return LedgerVoucherType(candidate)


def _next_voucher_number(db: Session, transaction_date: date) -> str:
    prefix = f"VCH-{transaction_date.strftime('%Y%m%d')}-"
    count = db.query(func.count(LedgerEntry.id)).filter(LedgerEntry.voucher_number.like(f"{prefix}%")).scalar() or 0

    candidate = f"{prefix}{count + 1:03d}"
    while db.query(LedgerEntry).filter(LedgerEntry.voucher_number == candidate).first():
        count += 1
        candidate = f"{prefix}{count + 1:03d}"
    return candidate


def _query_by_account_scope(db: Session, account_id: int | None, account_name: str | None):
    query = db.query(LedgerEntry).filter(or_(LedgerEntry.is_deleted.is_(False), LedgerEntry.is_deleted.is_(None)))
    if account_id is not None:
        return query.filter(LedgerEntry.account_id == account_id)
    return query.filter(LedgerEntry.account_name == (account_name or ""))


def _recalculate_balances(db: Session, account_id: int | None, account_name: str | None) -> None:
    rows = (
        _query_by_account_scope(db, account_id, account_name)
        .order_by(LedgerEntry.transaction_date.asc(), LedgerEntry.id.asc())
        .all()
    )

    running_balance = 0.0
    for row in rows:
        running_balance = round(running_balance + float(row.debit or 0) - float(row.credit or 0), 2)
        row.balance = running_balance
        db.add(row)


def _serialize(entry: LedgerEntry) -> dict:
    account_label = entry.account.name if entry.account else (entry.account_name or "Unassigned")

    audit_trail: list[dict] = [
        {
            "event": "created",
            "actor": entry.created_by or "system",
            "occurred_at": entry.created_at,
            "details": "Ledger entry created",
        }
    ]
    if entry.updated_at:
        audit_trail.append(
            {
                "event": "updated",
                "actor": entry.updated_by or "system",
                "occurred_at": entry.updated_at,
                "details": "Ledger entry updated",
            }
        )
    if entry.deleted_at:
        audit_trail.append(
            {
                "event": "deleted",
                "actor": entry.deleted_by or "system",
                "occurred_at": entry.deleted_at,
                "details": "Ledger entry soft deleted",
            }
        )

    audit_trail.sort(key=lambda event: event["occurred_at"], reverse=True)

    return {
        "id": entry.id,
        "voucher_number": entry.voucher_number,
        "transaction_date": entry.transaction_date,
        "posting_date": entry.posting_date,
        "account_id": entry.account_id,
        "account": account_label,
        "description": entry.description or "",
        "debit": round(float(entry.debit or 0), 2),
        "credit": round(float(entry.credit or 0), 2),
        "balance": round(float(entry.balance or 0), 2),
        "reference": entry.reference or "",
        "voucher_type": entry.voucher_type,
        "status": entry.status,
        "created_by": entry.created_by or "system",
        "created_at": entry.created_at,
        "updated_by": entry.updated_by,
        "updated_at": entry.updated_at,
        "journal_entries": ["TODO: Journal entry lines will be linked in double-entry phase."],
        "related_transactions": ["TODO: Source transaction linking will be added in integration phase."],
        "audit_trail": audit_trail,
    }


def _ensure_account(db: Session, account_id: int | None, account_name: str) -> tuple[int | None, str]:
    if account_id is None:
        return None, account_name.strip()

    account = db.get(Account, account_id)
    if not account:
        raise HTTPException(status_code=404, detail="Account not found")
    return account.id, account.name


def _trigger_future_posting_hooks(entry: LedgerEntry) -> None:
    # TODO: Auto-post ledger entries from Invoices when invoice posting flow is finalized.
    # TODO: Auto-post ledger entries from Purchase Bills when posting lifecycle is finalized.
    # TODO: Auto-post ledger entries from Payments after settlement integration is completed.
    # TODO: Auto-post ledger entries from Sales Returns after return posting integration is completed.
    # TODO: Auto-post ledger entries from Purchase Returns after return posting integration is completed.
    _ = entry


def auto_post_from_invoice(*args, **kwargs) -> dict:
    # TODO: Implement invoice to ledger posting orchestration.
    return {"implemented": False, "message": "Invoice posting integration pending."}


def auto_post_from_purchase_bill(*args, **kwargs) -> dict:
    # TODO: Implement purchase bill to ledger posting orchestration.
    return {"implemented": False, "message": "Purchase bill posting integration pending."}


def auto_post_from_payment(*args, **kwargs) -> dict:
    # TODO: Implement payment to ledger posting orchestration.
    return {"implemented": False, "message": "Payment posting integration pending."}


def auto_post_from_sales_return(*args, **kwargs) -> dict:
    # TODO: Implement sales return to ledger posting orchestration.
    return {"implemented": False, "message": "Sales return posting integration pending."}


def auto_post_from_purchase_return(*args, **kwargs) -> dict:
    # TODO: Implement purchase return to ledger posting orchestration.
    return {"implemented": False, "message": "Purchase return posting integration pending."}


def list_entries(
    db: Session,
    *,
    page: int = 1,
    page_size: int = 25,
    search: str | None = None,
    start_date: date | None = None,
    end_date: date | None = None,
    account: str | None = None,
    voucher_type: str | None = None,
    status: str | None = None,
) -> dict:
    query = db.query(LedgerEntry).filter(or_(LedgerEntry.is_deleted.is_(False), LedgerEntry.is_deleted.is_(None)))

    if search:
        like = f"%{search.strip()}%"
        query = query.filter(
            or_(
                LedgerEntry.voucher_number.ilike(like),
                LedgerEntry.account_name.ilike(like),
                LedgerEntry.reference.ilike(like),
                LedgerEntry.description.ilike(like),
            )
        )
    if start_date:
        query = query.filter(LedgerEntry.transaction_date >= start_date)
    if end_date:
        query = query.filter(LedgerEntry.transaction_date <= end_date)
    if account and account != "all":
        if account.isdigit():
            query = query.filter(LedgerEntry.account_id == int(account))
        else:
            query = query.filter(LedgerEntry.account_name == account)
    if voucher_type and voucher_type != "all":
        query = query.filter(LedgerEntry.voucher_type == _normalize_voucher_type(voucher_type))
    if status and status != "all":
        query = query.filter(LedgerEntry.status == _normalize_status(status))

    total = query.count()
    rows = (
        query.order_by(LedgerEntry.transaction_date.desc(), LedgerEntry.id.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )

    return {
        "items": [_serialize(row) for row in rows],
        "total": total,
        "page": page,
        "page_size": page_size,
    }


def get_entry(db: Session, entry_id: int) -> dict:
    row = (
        db.query(LedgerEntry)
        .filter(LedgerEntry.id == entry_id)
        .filter(or_(LedgerEntry.is_deleted.is_(False), LedgerEntry.is_deleted.is_(None)))
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="Ledger entry not found")
    return _serialize(row)


def create_entry(db: Session, payload: LedgerEntryCreate) -> dict:
    debit, credit = _validate_amounts(payload.debit, payload.credit)
    account_id, account_name = _ensure_account(db, payload.account_id, payload.account_name)

    entry = LedgerEntry(
        voucher_number=_next_voucher_number(db, payload.transaction_date),
        transaction_date=payload.transaction_date,
        posting_date=payload.posting_date or payload.transaction_date,
        account_id=account_id,
        account_name=account_name,
        description=(payload.description or "").strip(),
        debit=debit,
        credit=credit,
        balance=0.0,
        reference=(payload.reference or "").strip(),
        voucher_type=_normalize_voucher_type(payload.voucher_type),
        status=_normalize_status(payload.status),
        created_by=(payload.created_by or "system").strip() or "system",
        created_at=_utc_now(),
    )

    db.add(entry)
    db.flush()

    _trigger_future_posting_hooks(entry)
    _recalculate_balances(db, entry.account_id, entry.account_name)

    db.commit()
    db.refresh(entry)
    return _serialize(entry)


def update_entry(db: Session, entry_id: int, payload: LedgerEntryUpdate) -> dict:
    entry = (
        db.query(LedgerEntry)
        .filter(LedgerEntry.id == entry_id)
        .filter(or_(LedgerEntry.is_deleted.is_(False), LedgerEntry.is_deleted.is_(None)))
        .first()
    )
    if not entry:
        raise HTTPException(status_code=404, detail="Ledger entry not found")

    old_account_id = entry.account_id
    old_account_name = entry.account_name

    if payload.account_id is not None:
        resolved_id, resolved_name = _ensure_account(db, payload.account_id, payload.account_name or entry.account_name)
        entry.account_id = resolved_id
        entry.account_name = resolved_name
    elif payload.account_name is not None:
        entry.account_name = payload.account_name.strip()

    next_debit = payload.debit if payload.debit is not None else entry.debit
    next_credit = payload.credit if payload.credit is not None else entry.credit
    entry.debit, entry.credit = _validate_amounts(next_debit, next_credit)

    if payload.transaction_date is not None:
        entry.transaction_date = payload.transaction_date
    if payload.posting_date is not None:
        entry.posting_date = payload.posting_date
    if payload.description is not None:
        entry.description = payload.description.strip()
    if payload.reference is not None:
        entry.reference = payload.reference.strip()
    if payload.voucher_type is not None:
        entry.voucher_type = _normalize_voucher_type(payload.voucher_type)
    if payload.status is not None:
        entry.status = _normalize_status(payload.status)

    entry.updated_at = _utc_now()
    entry.updated_by = (payload.updated_by or "system").strip() or "system"

    _trigger_future_posting_hooks(entry)

    db.add(entry)
    _recalculate_balances(db, old_account_id, old_account_name)
    _recalculate_balances(db, entry.account_id, entry.account_name)
    db.commit()
    db.refresh(entry)
    return _serialize(entry)


def delete_entry(db: Session, entry_id: int, *, deleted_by: str = "system") -> dict:
    entry = (
        db.query(LedgerEntry)
        .filter(LedgerEntry.id == entry_id)
        .filter(or_(LedgerEntry.is_deleted.is_(False), LedgerEntry.is_deleted.is_(None)))
        .first()
    )
    if not entry:
        raise HTTPException(status_code=404, detail="Ledger entry not found")

    account_id = entry.account_id
    account_name = entry.account_name

    entry.is_deleted = True
    entry.deleted_at = _utc_now()
    entry.deleted_by = deleted_by.strip() or "system"
    entry.updated_at = _utc_now()
    entry.updated_by = deleted_by.strip() or "system"

    db.add(entry)
    _recalculate_balances(db, account_id, account_name)
    db.commit()

    return {"id": entry_id, "deleted": True}


def summary(db: Session) -> dict:
    query = db.query(LedgerEntry).filter(or_(LedgerEntry.is_deleted.is_(False), LedgerEntry.is_deleted.is_(None)))

    total_debit = query.with_entities(func.coalesce(func.sum(LedgerEntry.debit), 0.0)).scalar() or 0.0
    total_credit = query.with_entities(func.coalesce(func.sum(LedgerEntry.credit), 0.0)).scalar() or 0.0
    todays_entries = query.filter(LedgerEntry.transaction_date == date.today()).count()

    return {
        "total_debit": round(float(total_debit), 2),
        "total_credit": round(float(total_credit), 2),
        "balance": round(float(total_debit) - float(total_credit), 2),
        "todays_entries": int(todays_entries),
    }
