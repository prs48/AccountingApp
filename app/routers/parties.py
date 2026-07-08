from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import (
    Invoice,
    InvoiceStatus,
    Party,
    Payment,
    PaymentAllocation,
    PaymentBillAllocation,
    PaymentType,
    PurchaseBill,
)
from app.schemas import PartyBalanceRead, PartyCreate, PartyPayableBalanceRead, PartyRead, PartyUpdate

router = APIRouter(prefix="/parties", tags=["parties"])


@router.post("", response_model=PartyRead)
def create_party(payload: PartyCreate, db: Session = Depends(get_db)):
    if payload.tax_id:
        existing = db.query(Party).filter(Party.tax_id == payload.tax_id).first()
        if existing:
            raise HTTPException(status_code=400, detail="Party with this tax_id already exists")

    party = Party(**payload.model_dump())
    db.add(party)
    db.commit()
    db.refresh(party)
    return party


@router.get("", response_model=list[PartyRead])
def list_parties(db: Session = Depends(get_db)):
    return db.query(Party).all()


@router.put("/{party_id}", response_model=PartyRead)
def update_party(party_id: int, payload: PartyUpdate, db: Session = Depends(get_db)):
    party = db.get(Party, party_id)
    if not party:
        raise HTTPException(status_code=404, detail="Party not found")

    if payload.tax_id:
        existing = db.query(Party).filter(Party.tax_id == payload.tax_id, Party.id != party_id).first()
        if existing:
            raise HTTPException(status_code=400, detail="Party with this tax_id already exists")

    party.name = payload.name
    party.party_type = payload.party_type
    party.tax_id = payload.tax_id
    party.credit_limit = payload.credit_limit
    party.payment_terms_days = payload.payment_terms_days

    db.add(party)
    db.commit()
    db.refresh(party)
    return party


@router.delete("/{party_id}")
def delete_party(party_id: int, db: Session = Depends(get_db)):
    party = db.get(Party, party_id)
    if not party:
        raise HTTPException(status_code=404, detail="Party not found")

    db.delete(party)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=400, detail="Party cannot be deleted because transactions exist")

    return {"deleted": True, "party_id": party_id}


@router.get("/{party_id}/balance", response_model=PartyBalanceRead)
def get_party_balance(party_id: int, db: Session = Depends(get_db)):
    party = db.get(Party, party_id)
    if not party:
        raise HTTPException(status_code=404, detail="Party not found")

    total_invoiced = (
        db.query(func.coalesce(func.sum(Invoice.grand_total), 0.0))
        .filter(Invoice.party_id == party_id, Invoice.status == InvoiceStatus.POSTED)
        .scalar()
    )

    total_received = (
        db.query(func.coalesce(func.sum(PaymentAllocation.allocated_amount), 0.0))
        .join(Payment, Payment.id == PaymentAllocation.payment_id)
        .filter(Payment.party_id == party_id, Payment.payment_type == PaymentType.RECEIPT)
        .scalar()
    )

    outstanding = round(float(total_invoiced) - float(total_received), 2)

    return PartyBalanceRead(
        party_id=party_id,
        total_invoiced=round(float(total_invoiced), 2),
        total_received=round(float(total_received), 2),
        outstanding=outstanding,
    )


@router.get("/{party_id}/payable-balance", response_model=PartyPayableBalanceRead)
def get_party_payable_balance(party_id: int, db: Session = Depends(get_db)):
    party = db.get(Party, party_id)
    if not party:
        raise HTTPException(status_code=404, detail="Party not found")

    total_billed = (
        db.query(func.coalesce(func.sum(PurchaseBill.grand_total), 0.0))
        .filter(PurchaseBill.party_id == party_id, PurchaseBill.status == InvoiceStatus.POSTED)
        .scalar()
    )

    total_paid = (
        db.query(func.coalesce(func.sum(PaymentBillAllocation.allocated_amount), 0.0))
        .join(Payment, Payment.id == PaymentBillAllocation.payment_id)
        .filter(Payment.party_id == party_id, Payment.payment_type == PaymentType.PAYMENT)
        .scalar()
    )

    payable_outstanding = round(float(total_billed) - float(total_paid), 2)

    return PartyPayableBalanceRead(
        party_id=party_id,
        total_billed=round(float(total_billed), 2),
        total_paid=round(float(total_paid), 2),
        payable_outstanding=payable_outstanding,
    )
