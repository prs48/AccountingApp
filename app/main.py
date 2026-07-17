from pathlib import Path

from fastapi.templating import Jinja2Templates
from fastapi import Request

from fastapi import Depends, FastAPI
from fastapi.responses import FileResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy.orm import Session

from app.db import Base, engine, get_db
from app.routers import (
    auth,
	company_profile,
    deliveries,
	financial_periods,
	health,
	invoices,
	items,
	ledger,
	parties,
	payments,
	purchase_bills,
	purchase_returns,
	quotations,
	reports,
	sales_returns,
	sales_orders,
	stock,
)

app = FastAPI(title="Accounting Operations API", version="0.1.0")
BASE_DIR = Path(__file__).resolve().parent
STATIC_DIR = BASE_DIR / "static"

TEMPLATES_DIR = BASE_DIR / "templates"

templates = Jinja2Templates(directory=TEMPLATES_DIR)

Base.metadata.create_all(bind=engine)

app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")


@app.get("/", include_in_schema=False)
def frontend_root() -> RedirectResponse:
	return RedirectResponse(url="/login")


@app.get("/login", include_in_schema=False)
def frontend_login() -> FileResponse:
	return FileResponse(STATIC_DIR / "login.html")


@app.get("/dashboard", include_in_schema=False)
def frontend_dashboard(request: Request):
    return templates.TemplateResponse(
        "dashboard.html",
        {
            "request": request
        }
    )

@app.get("/items", include_in_schema=False)
def frontend_dashboard(request: Request):
    return templates.TemplateResponse(
        "items.html",
        {
            "request": request
        }
    )

@app.get("/invoice-list", include_in_schema=False)
def frontend_dashboard(request: Request):
    return templates.TemplateResponse(
        "invoices.html",
        {
            "request": request
        }
    )

@app.get("/invoice-create", include_in_schema=False)
def frontend_dashboard(request: Request):
    return templates.TemplateResponse(
        "invoice-form.html",
        {
            "request": request
        }
    )

@app.get("/customers", include_in_schema=False)
def frontend_dashboard(request: Request):
    return templates.TemplateResponse(
        "customers.html",
        {
            "request": request
        }
    )

@app.get("/suppliers", include_in_schema=False)
def frontend_dashboard(request: Request):
    return templates.TemplateResponse(
        "suppliers.html",
        {
            "request": request
        }
    )

@app.get("/purchase-bills", include_in_schema=False)
def frontend_purchase_bills(request: Request):
    return templates.TemplateResponse(
        "purchase-bills.html",
        {
            "request": request
        }
    )

@app.get("/purchase-bill-create", include_in_schema=False)
def frontend_purchase_bill_form(request: Request):
    return templates.TemplateResponse(
        "purchase-bill-form.html",
        {
            "request": request
        }
    )

@app.get("/design-system", include_in_schema=False)
def frontend_invoice_create() -> FileResponse:
	return FileResponse(STATIC_DIR / "design-system.html")



@app.get("/dashboard/summary")
def dashboard_summary(db: Session = Depends(get_db)):
    from datetime import date

    from sqlalchemy import func

    from app.models import (
        Invoice,
        InvoiceStatus,
        Item,
        Party,
        Payment,
        PaymentAllocation,
        PaymentType,
        PurchaseBill,
    )

    today = date.today()
    posted_invoices = (
        db.query(Invoice)
        .filter(Invoice.status == InvoiceStatus.POSTED, Invoice.invoice_date >= today.replace(day=1))
        .all()
    )
    invoice_total = round(sum(float(inv.grand_total) for inv in posted_invoices), 2)
    receivable_total = round(
        sum(
            float(inv.grand_total)
            - float(
                db.query(func.coalesce(func.sum(PaymentAllocation.allocated_amount), 0.0))
                .filter(PaymentAllocation.invoice_id == inv.id, PaymentAllocation.payment_id.in_(db.query(Payment.id).filter(Payment.payment_type == PaymentType.RECEIPT)))
                .scalar()
            )
            for inv in posted_invoices
        ),
        2,
    )
    posted_bills = (
        db.query(PurchaseBill)
        .filter(PurchaseBill.status == InvoiceStatus.POSTED, PurchaseBill.bill_date >= today.replace(day=1))
        .all()
    )
    bill_total = round(sum(float(bill.grand_total) for bill in posted_bills), 2)
    low_stock_items = (
        db.query(Item)
        .filter(Item.stock_qty <= Item.reorder_level, Item.reorder_level > 0)
        .order_by(Item.stock_qty.asc())
        .limit(5)
        .all()
    )
    top_customers = (
        db.query(Party)
        .filter(Party.party_type.in_(["customer", "both"]))
        .order_by(Party.id.asc())
        .limit(3)
        .all()
    )
    outstanding_parties = (
        db.query(Party)
        .filter(Party.party_type.in_(["customer", "both"]))
        .order_by(Party.id.asc())
        .limit(3)
        .all()
    )

    return {
        "company_name": "Rafiya Traders Pvt. Ltd.",
        "financial_period": "FY 2025-26",
        "kpis": [
            {"label": "Revenue", "value": f"₹{invoice_total:,.0f}", "meta": "This month", "tone": "positive"},
            {"label": "Profit", "value": f"₹{max(invoice_total - bill_total, 0):,.0f}", "meta": "Estimated", "tone": "positive"},
            {"label": "Expenses", "value": f"₹{bill_total:,.0f}", "meta": "This month", "tone": "neutral"},
            {"label": "Receivables", "value": f"₹{receivable_total:,.0f}", "meta": "Outstanding", "tone": "warning"},
        ],
        "notifications": [
            {"title": "3 invoices due tomorrow", "meta": "Collections priority"},
            {"title": "Supplier bill approval pending", "meta": "Procurement review"},
            {"title": "Inventory reorder recommended", "meta": "Low stock items"},
        ],
        "stock_alerts": [
            {"name": item.name, "meta": f"{item.stock_qty:.0f} {item.uom} left"}
            for item in low_stock_items
        ],
        "top_customers": [
            {"name": party.name, "meta": f"{party.party_type.title()} account"}
            for party in top_customers
        ],
        "receivables": [
            {"name": party.name, "meta": "Open balance pending"}
            for party in outstanding_parties
        ],
        "recent_transactions": [
            {"date": today.strftime("%d %b"), "transaction": "Invoice posted", "party": "Northwind Traders", "amount": "₹84,500", "status": "Posted"},
            {"date": today.strftime("%d %b"), "transaction": "Payment received", "party": "Blue Peak Ltd", "amount": "₹19,900", "status": "Cleared"},
            {"date": today.strftime("%d %b"), "transaction": "Purchase bill pending", "party": "Metro Supplies", "amount": "₹41,120", "status": "Pending"},
        ],
    }


@app.get("/masters", include_in_schema=False)
def frontend_masters() -> FileResponse:
	return FileResponse(STATIC_DIR / "masters.html")

app.include_router(health.router)
app.include_router(auth.router)
app.include_router(company_profile.router)
app.include_router(financial_periods.router)
app.include_router(parties.router)
app.include_router(items.router)
app.include_router(sales_orders.router)
app.include_router(deliveries.router)
app.include_router(invoices.router)
app.include_router(sales_returns.router)
app.include_router(stock.router)
app.include_router(payments.router)
app.include_router(ledger.router)
app.include_router(purchase_bills.router)
app.include_router(purchase_returns.router)
app.include_router(quotations.router)
app.include_router(reports.router)
