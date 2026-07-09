from pathlib import Path

from fastapi import FastAPI
from fastapi.responses import FileResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles

from app.db import Base, engine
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

Base.metadata.create_all(bind=engine)

app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")


@app.get("/", include_in_schema=False)
def frontend_root() -> RedirectResponse:
	return RedirectResponse(url="/login")


@app.get("/login", include_in_schema=False)
def frontend_login() -> FileResponse:
	return FileResponse(STATIC_DIR / "login.html")


@app.get("/dashboard", include_in_schema=False)
def frontend_dashboard() -> FileResponse:
	return FileResponse(STATIC_DIR / "index.html")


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
