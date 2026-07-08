from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.auth import require_roles
from app.db import get_db
from app.models import (
    Invoice,
    InvoiceStatus,
    JournalEntry,
    JournalLine,
    Party,
    Payment,
    PaymentAllocation,
    PaymentBillAllocation,
    PaymentType,
    PurchaseBill,
    SalesReturn,
    SalesReturnStatus,
    Account,
    AccountType,
)
from app.schemas import (
    AgingReportRead,
    AgingRow,
    AgingSummary,
    GeneralLedgerLineRead,
    GeneralLedgerReportRead,
    PartyStatementReportRead,
    PartyStatementRow,
    ProfitLossReportRead,
    ProfitLossRow,
    ProfitLossSummary,
    TrialBalanceReportRead,
    TrialBalanceRow,
    TrialBalanceSummary,
    UnappliedAdvanceRow,
    UnappliedAdvancesReportRead,
)

router = APIRouter(prefix="/reports", tags=["reports"], dependencies=[Depends(require_roles("admin", "reporter"))])


def _validate_range(from_date: date, to_date: date) -> None:
    if from_date > to_date:
        raise HTTPException(status_code=400, detail="from_date cannot be after to_date")


def _parse_bucket_edges(bucket_edges: str) -> list[int]:
    try:
        edges = [int(x.strip()) for x in bucket_edges.split(",") if x.strip()]
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="bucket_edges must be a comma-separated list of integers") from exc

    if not edges:
        raise HTTPException(status_code=400, detail="bucket_edges cannot be empty")
    if sorted(edges) != edges or len(set(edges)) != len(edges):
        raise HTTPException(status_code=400, detail="bucket_edges must be strictly increasing")
    if edges[0] < 0:
        raise HTTPException(status_code=400, detail="bucket_edges must be non-negative")
    return edges


def _label_for_days(days: int, edges: list[int]) -> str:
    start = 0
    for edge in edges:
        if days <= edge:
            return f"{start}-{edge}"
        start = edge + 1
    return f"{edges[-1] + 1}+"


def _empty_bucket_totals(edges: list[int]) -> dict[str, float]:
    labels = []
    start = 0
    for edge in edges:
        labels.append(f"{start}-{edge}")
        start = edge + 1
    labels.append(f"{edges[-1] + 1}+")
    return {label: 0.0 for label in labels}


@router.get("/ar-aging", response_model=AgingReportRead)
def ar_aging(
    as_of_date: date = Query(default_factory=date.today),
    bucket_edges: str = Query(default="30,60,90"),
    db: Session = Depends(get_db),
):
    edges = _parse_bucket_edges(bucket_edges)
    rows: list[AgingRow] = []
    bucket_totals = _empty_bucket_totals(edges)

    invoices = db.query(Invoice).join(Party, Party.id == Invoice.party_id).filter(Invoice.status == InvoiceStatus.POSTED).all()

    for inv in invoices:
        allocated = (
            db.query(func.coalesce(func.sum(PaymentAllocation.allocated_amount), 0.0))
            .join(Payment, Payment.id == PaymentAllocation.payment_id)
            .filter(PaymentAllocation.invoice_id == inv.id, Payment.payment_type == PaymentType.RECEIPT)
            .scalar()
        )
        outstanding = round(float(inv.grand_total) - float(allocated), 2)
        if outstanding <= 0:
            continue

        overdue_days = max((as_of_date - inv.due_date).days, 0)
        bucket = _label_for_days(overdue_days, edges)

        rows.append(
            AgingRow(
                party_id=inv.party_id,
                party_name=inv.party.name,
                doc_id=inv.id,
                doc_date=inv.invoice_date,
                due_date=inv.due_date,
                outstanding=outstanding,
                overdue_days=overdue_days,
                bucket=bucket,
            )
        )
        bucket_totals[bucket] = round(bucket_totals[bucket] + outstanding, 2)

    total_outstanding = round(sum(r.outstanding for r in rows), 2)
    return AgingReportRead(
        as_of_date=as_of_date,
        bucket_edges=edges,
        rows=rows,
        summary=AgingSummary(total_outstanding=total_outstanding, bucket_totals=bucket_totals),
    )


@router.get("/ap-aging", response_model=AgingReportRead)
def ap_aging(
    as_of_date: date = Query(default_factory=date.today),
    bucket_edges: str = Query(default="30,60,90"),
    db: Session = Depends(get_db),
):
    edges = _parse_bucket_edges(bucket_edges)
    rows: list[AgingRow] = []
    bucket_totals = _empty_bucket_totals(edges)

    bills = (
        db.query(PurchaseBill)
        .join(Party, Party.id == PurchaseBill.party_id)
        .filter(PurchaseBill.status == InvoiceStatus.POSTED)
        .all()
    )

    for bill in bills:
        allocated = (
            db.query(func.coalesce(func.sum(PaymentBillAllocation.allocated_amount), 0.0))
            .join(Payment, Payment.id == PaymentBillAllocation.payment_id)
            .filter(PaymentBillAllocation.purchase_bill_id == bill.id, Payment.payment_type == PaymentType.PAYMENT)
            .scalar()
        )
        outstanding = round(float(bill.grand_total) - float(allocated), 2)
        if outstanding <= 0:
            continue

        overdue_days = max((as_of_date - bill.due_date).days, 0)
        bucket = _label_for_days(overdue_days, edges)

        rows.append(
            AgingRow(
                party_id=bill.party_id,
                party_name=bill.party.name,
                doc_id=bill.id,
                doc_date=bill.bill_date,
                due_date=bill.due_date,
                outstanding=outstanding,
                overdue_days=overdue_days,
                bucket=bucket,
            )
        )
        bucket_totals[bucket] = round(bucket_totals[bucket] + outstanding, 2)

    total_outstanding = round(sum(r.outstanding for r in rows), 2)
    return AgingReportRead(
        as_of_date=as_of_date,
        bucket_edges=edges,
        rows=rows,
        summary=AgingSummary(total_outstanding=total_outstanding, bucket_totals=bucket_totals),
    )


@router.get("/trial-balance", response_model=TrialBalanceReportRead)
def trial_balance(
    from_date: date,
    to_date: date,
    db: Session = Depends(get_db),
):
    _validate_range(from_date, to_date)

    rows: list[TrialBalanceRow] = []
    total_debit = 0.0
    total_credit = 0.0
    total_net_debit = 0.0
    total_net_credit = 0.0

    account_sums = (
        db.query(
            Account.id.label("account_id"),
            Account.code.label("account_code"),
            Account.name.label("account_name"),
            func.coalesce(func.sum(JournalLine.debit), 0.0).label("debit_sum"),
            func.coalesce(func.sum(JournalLine.credit), 0.0).label("credit_sum"),
        )
        .join(JournalLine, JournalLine.account_id == Account.id)
        .join(JournalEntry, JournalEntry.id == JournalLine.entry_id)
        .filter(JournalEntry.entry_date >= from_date, JournalEntry.entry_date <= to_date)
        .group_by(Account.id, Account.code, Account.name)
        .order_by(Account.code.asc())
        .all()
    )

    for rec in account_sums:
        debit = round(float(rec.debit_sum), 2)
        credit = round(float(rec.credit_sum), 2)
        net = round(debit - credit, 2)
        net_debit = round(max(net, 0.0), 2)
        net_credit = round(max(-net, 0.0), 2)

        rows.append(
            TrialBalanceRow(
                account_id=rec.account_id,
                account_code=rec.account_code,
                account_name=rec.account_name,
                total_debit=debit,
                total_credit=credit,
                net_debit=net_debit,
                net_credit=net_credit,
            )
        )

        total_debit = round(total_debit + debit, 2)
        total_credit = round(total_credit + credit, 2)
        total_net_debit = round(total_net_debit + net_debit, 2)
        total_net_credit = round(total_net_credit + net_credit, 2)

    return TrialBalanceReportRead(
        from_date=from_date,
        to_date=to_date,
        rows=rows,
        summary=TrialBalanceSummary(
            total_debit=total_debit,
            total_credit=total_credit,
            total_net_debit=total_net_debit,
            total_net_credit=total_net_credit,
        ),
    )


@router.get("/profit-loss", response_model=ProfitLossReportRead)
def profit_loss(
    from_date: date,
    to_date: date,
    db: Session = Depends(get_db),
):
    _validate_range(from_date, to_date)

    rows: list[ProfitLossRow] = []
    total_income = 0.0
    total_expense = 0.0

    recs = (
        db.query(
            Account.id.label("account_id"),
            Account.code.label("account_code"),
            Account.name.label("account_name"),
            Account.account_type.label("account_type"),
            func.coalesce(func.sum(JournalLine.debit), 0.0).label("debit_sum"),
            func.coalesce(func.sum(JournalLine.credit), 0.0).label("credit_sum"),
        )
        .join(JournalLine, JournalLine.account_id == Account.id)
        .join(JournalEntry, JournalEntry.id == JournalLine.entry_id)
        .filter(
            JournalEntry.entry_date >= from_date,
            JournalEntry.entry_date <= to_date,
            Account.account_type.in_([AccountType.INCOME, AccountType.EXPENSE]),
        )
        .group_by(Account.id, Account.code, Account.name, Account.account_type)
        .order_by(Account.code.asc())
        .all()
    )

    for rec in recs:
        debit = round(float(rec.debit_sum), 2)
        credit = round(float(rec.credit_sum), 2)

        if rec.account_type == AccountType.INCOME:
            amount = round(credit - debit, 2)
            section = "income"
            total_income = round(total_income + amount, 2)
        else:
            amount = round(debit - credit, 2)
            section = "expense"
            total_expense = round(total_expense + amount, 2)

        rows.append(
            ProfitLossRow(
                account_id=rec.account_id,
                account_code=rec.account_code,
                account_name=rec.account_name,
                section=section,
                amount=amount,
            )
        )

    return ProfitLossReportRead(
        from_date=from_date,
        to_date=to_date,
        rows=rows,
        summary=ProfitLossSummary(
            total_income=round(total_income, 2),
            total_expense=round(total_expense, 2),
            net_profit=round(total_income - total_expense, 2),
        ),
    )


@router.get("/general-ledger", response_model=GeneralLedgerReportRead)
def general_ledger(
    account_id: int,
    from_date: date,
    to_date: date,
    db: Session = Depends(get_db),
):
    _validate_range(from_date, to_date)

    account = db.get(Account, account_id)
    if not account:
        raise HTTPException(status_code=404, detail="Account not found")

    opening_debit = (
        db.query(func.coalesce(func.sum(JournalLine.debit), 0.0))
        .join(JournalEntry, JournalEntry.id == JournalLine.entry_id)
        .filter(JournalLine.account_id == account_id, JournalEntry.entry_date < from_date)
        .scalar()
    )
    opening_credit = (
        db.query(func.coalesce(func.sum(JournalLine.credit), 0.0))
        .join(JournalEntry, JournalEntry.id == JournalLine.entry_id)
        .filter(JournalLine.account_id == account_id, JournalEntry.entry_date < from_date)
        .scalar()
    )
    opening_balance = round(float(opening_debit) - float(opening_credit), 2)

    recs = (
        db.query(JournalLine, JournalEntry)
        .join(JournalEntry, JournalEntry.id == JournalLine.entry_id)
        .filter(
            JournalLine.account_id == account_id,
            JournalEntry.entry_date >= from_date,
            JournalEntry.entry_date <= to_date,
        )
        .order_by(JournalEntry.entry_date.asc(), JournalEntry.id.asc(), JournalLine.id.asc())
        .all()
    )

    lines: list[GeneralLedgerLineRead] = []
    running = opening_balance
    total_debit = 0.0
    total_credit = 0.0

    for jl, je in recs:
        debit = round(float(jl.debit), 2)
        credit = round(float(jl.credit), 2)
        running = round(running + debit - credit, 2)
        total_debit = round(total_debit + debit, 2)
        total_credit = round(total_credit + credit, 2)

        lines.append(
            GeneralLedgerLineRead(
                entry_id=je.id,
                entry_date=je.entry_date,
                source_type=je.source_type,
                source_id=je.source_id,
                narration=je.narration,
                debit=debit,
                credit=credit,
                running_balance=running,
            )
        )

    return GeneralLedgerReportRead(
        account_id=account.id,
        account_code=account.code,
        account_name=account.name,
        from_date=from_date,
        to_date=to_date,
        opening_balance=opening_balance,
        total_debit=total_debit,
        total_credit=total_credit,
        closing_balance=running,
        lines=lines,
    )


@router.get("/party-statement/{party_id}", response_model=PartyStatementReportRead)
def party_statement(
    party_id: int,
    from_date: date,
    to_date: date,
    db: Session = Depends(get_db),
):
    _validate_range(from_date, to_date)
    party = db.get(Party, party_id)
    if not party:
        raise HTTPException(status_code=404, detail="Party not found")

    txs: list[tuple[date, str, int, float, float]] = []

    invoices = (
        db.query(Invoice)
        .filter(Invoice.party_id == party_id, Invoice.status == InvoiceStatus.POSTED, Invoice.invoice_date <= to_date)
        .all()
    )
    for inv in invoices:
        txs.append((inv.invoice_date, "invoice", inv.id, round(float(inv.grand_total), 2), 0.0))

    sales_returns = (
        db.query(SalesReturn)
        .filter(
            SalesReturn.party_id == party_id,
            SalesReturn.status == SalesReturnStatus.POSTED,
            SalesReturn.return_date <= to_date,
        )
        .all()
    )
    for sr in sales_returns:
        txs.append((sr.return_date, "sales_return", sr.id, 0.0, round(float(sr.grand_total), 2)))

    receipts = (
        db.query(Payment)
        .filter(Payment.party_id == party_id, Payment.payment_type == PaymentType.RECEIPT, Payment.payment_date <= to_date)
        .all()
    )
    for p in receipts:
        txs.append((p.payment_date, "receipt", p.id, 0.0, round(float(p.amount), 2)))

    txs.sort(key=lambda x: (x[0], x[1], x[2]))

    opening_balance = 0.0
    rows: list[PartyStatementRow] = []
    running = 0.0

    for tx_date, doc_type, doc_id, debit, credit in txs:
        if tx_date < from_date:
            opening_balance = round(opening_balance + debit - credit, 2)
            continue

        running = round((opening_balance if not rows else running) + debit - credit, 2)
        rows.append(
            PartyStatementRow(
                tx_date=tx_date,
                doc_type=doc_type,
                doc_id=doc_id,
                debit=debit,
                credit=credit,
                balance_after=running,
            )
        )

    closing_balance = rows[-1].balance_after if rows else opening_balance
    return PartyStatementReportRead(
        party_id=party.id,
        party_name=party.name,
        from_date=from_date,
        to_date=to_date,
        opening_balance=round(opening_balance, 2),
        closing_balance=round(closing_balance, 2),
        rows=rows,
    )


@router.get("/unapplied-advances", response_model=UnappliedAdvancesReportRead)
def unapplied_advances(
    party_type: str = Query(pattern="^(customer|supplier)$"),
    db: Session = Depends(get_db),
):
    if party_type == "customer":
        payment_type = PaymentType.RECEIPT
    else:
        payment_type = PaymentType.PAYMENT

    payments = (
        db.query(Payment)
        .join(Party, Party.id == Payment.party_id)
        .filter(Payment.payment_type == payment_type, Payment.unapplied_amount > 0)
        .order_by(Payment.payment_date.asc(), Payment.id.asc())
        .all()
    )

    rows: list[UnappliedAdvanceRow] = []
    total_unapplied = 0.0
    for p in payments:
        rows.append(
            UnappliedAdvanceRow(
                payment_id=p.id,
                party_id=p.party_id,
                party_name=p.party.name,
                payment_date=p.payment_date,
                payment_type=p.payment_type,
                amount=round(float(p.amount), 2),
                unapplied_amount=round(float(p.unapplied_amount), 2),
            )
        )
        total_unapplied = round(total_unapplied + float(p.unapplied_amount), 2)

    return UnappliedAdvancesReportRead(
        party_type=party_type,
        rows=rows,
        total_unapplied=round(total_unapplied, 2),
    )
