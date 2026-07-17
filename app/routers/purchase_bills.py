from datetime import date, timedelta
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import InvoiceStatus, Party, PurchaseBill, PurchaseBillLine
from app.schemas import PurchaseBillCreate, PurchaseBillRead

router = APIRouter(prefix="/api/purchase-bills", tags=["purchase-bills"])


def _normalize_lines(lines: list[dict[str, Any]]) -> list[dict[str, Any]]:
    normalized: list[dict[str, Any]] = []
    for line in lines:
        quantity = line.get("quantity") if "quantity" in line else line.get("qty")
        unit_price = line.get("unit_price")
        if quantity is None or unit_price is None:
            continue
        normalized.append(
            {
                "item_id": line.get("item_id"),
                "qty": float(quantity),
                "unit_price": float(unit_price),
                "discount": float(line.get("discount") or 0),
                "tax_amount": float(line.get("tax_amount") or 0),
                "item_name": line.get("item_name"),
                "hsn_code": line.get("hsn_code"),
                "uom": line.get("uom"),
            }
        )
    return normalized


def _serialize_purchase_bill(bill: PurchaseBill) -> dict[str, Any]:
    return {
        "id": bill.id,
        "party_id": bill.party_id,
        "bill_date": bill.bill_date,
        "due_date": bill.due_date,
        "status": bill.status,
        "subtotal": bill.subtotal,
        "tax_total": bill.tax_total,
        "grand_total": bill.grand_total,
        "lines": [
            {
                "id": line.id,
                "item_id": line.item_id,
                "qty": line.qty,
                "unit_price": line.unit_price,
                "tax_rate": line.tax_rate,
                "line_total": line.line_total,
            }
            for line in bill.lines
        ],
        "bill_number": f"PB-{bill.id:04d}",
        "supplier_name": bill.party.name if bill.party else "",
        "payment_status": "unpaid",
    }


@router.post("", response_model=PurchaseBillRead)
def create_new_purchase_bill(payload: dict[str, Any], db: Session = Depends(get_db)):
    party_id = payload.get("party_id") or payload.get("supplier_id")
    if not party_id:
        raise HTTPException(status_code=400, detail="party_id is required")

    bill_date = payload.get("bill_date") or date.today()
    lines = _normalize_lines(payload.get("lines") or [])
    if not lines:
        raise HTTPException(status_code=400, detail="At least one line is required")

    party = db.get(Party, int(party_id))
    if not party:
        raise HTTPException(status_code=404, detail="Party not found")
    if party.party_type == "customer":
        raise HTTPException(status_code=400, detail="Selected party is not a supplier")

    due_date = bill_date + timedelta(days=party.payment_terms_days)
    bill = PurchaseBill(
        party_id=party.id,
        bill_date=bill_date,
        due_date=due_date,
        status=InvoiceStatus.POSTED if str(payload.get("status") or "").lower() == "posted" else InvoiceStatus.DRAFT,
        subtotal=0.0,
        tax_total=0.0,
        grand_total=0.0,
    )
    db.add(bill)
    db.flush()

    subtotal = 0.0
    tax_total = 0.0
    for line in lines:
        item_id = int(line["item_id"])
        item = db.get("app.models.Item", item_id) if False else None
        # Resolve items through the ORM directly since the item model is available via imports.
        from app.models import Item

        item = db.get(Item, item_id)
        if not item:
            raise HTTPException(status_code=404, detail=f"Item {item_id} not found")

        qty = float(line["qty"])
        unit_price = float(line["unit_price"])
        net = round(qty * unit_price, 2)
        tax = round(net * (item.tax_rate / 100), 2)
        total = round(net + tax, 2)
        subtotal += net
        tax_total += tax
        bill.lines.append(
            PurchaseBillLine(
                item_id=item.id,
                qty=qty,
                unit_price=unit_price,
                tax_rate=item.tax_rate,
                line_total=total,
            )
        )

    bill.subtotal = round(subtotal, 2)
    bill.tax_total = round(tax_total, 2)
    bill.grand_total = round(subtotal + tax_total, 2)
    db.add(bill)
    db.commit()
    db.refresh(bill)
    return _serialize_purchase_bill(bill)


@router.get("", response_model=list[PurchaseBillRead])
def list_purchase_bills(db: Session = Depends(get_db)):
    bills = db.query(PurchaseBill).all()
    return [_serialize_purchase_bill(bill) for bill in bills]


@router.get("/{bill_id}", response_model=PurchaseBillRead)
def get_purchase_bill(bill_id: int, db: Session = Depends(get_db)):
    bill = db.get(PurchaseBill, bill_id)
    if not bill:
        raise HTTPException(status_code=404, detail="Purchase bill not found")
    return _serialize_purchase_bill(bill)


@router.put("/{bill_id}", response_model=PurchaseBillRead)
def update_purchase_bill(bill_id: int, payload: dict[str, Any], db: Session = Depends(get_db)):
    bill = db.get(PurchaseBill, bill_id)
    if not bill:
        raise HTTPException(status_code=404, detail="Purchase bill not found")

    party_id = payload.get("party_id") or payload.get("supplier_id")
    if party_id is not None:
        party = db.get(Party, int(party_id))
        if not party:
            raise HTTPException(status_code=404, detail="Party not found")
        bill.party_id = party.id

    if payload.get("bill_date"):
        bill.bill_date = payload["bill_date"]
        bill.due_date = bill.bill_date + timedelta(days=(db.get(Party, bill.party_id).payment_terms_days if db.get(Party, bill.party_id) else 0))

    bill.status = InvoiceStatus.POSTED if str(payload.get("status") or "").lower() == "posted" else InvoiceStatus.DRAFT
    bill.lines.clear()
    db.flush()

    lines = _normalize_lines(payload.get("lines") or [])
    subtotal = 0.0
    tax_total = 0.0
    for line in lines:
        from app.models import Item

        item = db.get(Item, int(line["item_id"]))
        if not item:
            raise HTTPException(status_code=404, detail=f"Item {line['item_id']} not found")

        qty = float(line["qty"])
        unit_price = float(line["unit_price"])
        net = round(qty * unit_price, 2)
        tax = round(net * (item.tax_rate / 100), 2)
        total = round(net + tax, 2)
        subtotal += net
        tax_total += tax
        bill.lines.append(
            PurchaseBillLine(
                item_id=item.id,
                qty=qty,
                unit_price=unit_price,
                tax_rate=item.tax_rate,
                line_total=total,
            )
        )

    bill.subtotal = round(subtotal, 2)
    bill.tax_total = round(tax_total, 2)
    bill.grand_total = round(subtotal + tax_total, 2)
    db.add(bill)
    db.commit()
    db.refresh(bill)
    return _serialize_purchase_bill(bill)
