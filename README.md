# Accounting Operations App (MVP Backend)

This repository contains an MVP backend for managing:
- Parties (customers/suppliers)
- Items and stock
- Sales orders
- Invoices
- Stock movements

## Quick start

1. Create and activate a virtual environment.
   Windows PowerShell example:
   python -m venv .venv
   .\.venv\Scripts\Activate.ps1
2. Install dependencies:
   python -m pip install -r requirements.txt
3. Run the API:
   uvicorn app.main:app --reload
4. Open docs:
   http://127.0.0.1:8000/docs
5. Open login page:
   http://127.0.0.1:8000/login
6. Open Sprint 1 finance dashboard (after login):
   http://127.0.0.1:8000/dashboard
7. Open Sprint 2 master data screen (after login):
   http://127.0.0.1:8000/masters

## Dependency hygiene

Use these checks after dependency updates:

1. Verify installed packages are consistent:
   python -m pip check
2. Run automated tests:
   pytest

Notes:
- Test suite uses Starlette TestClient with `httpx2` (pinned in requirements.txt).
- Keep dependencies pinned in requirements.txt for reproducible local runs.

## API modules

- /auth/login
- /health
- /financial-periods
- /financial-periods/{id}/close
- /financial-periods/{id}/reopen
- /parties
- /items
- /sales-orders
- /quotations
- /deliveries
- /deliveries/from-sales-order
- /deliveries/{id}/cancel
- /invoices
- /invoices/from-sales-order
- /sales-returns
- /sales-returns/{id}/cancel
- /stock
- /payments
- /purchase-bills
- /purchase-returns
- /purchase-returns/{id}/cancel
- /reports/ar-aging
- /reports/ap-aging
- /reports/trial-balance
- /reports/profit-loss
- /reports/general-ledger
- /reports/party-statement/{id}
- /reports/unapplied-advances
- /parties/{id}/balance
- /parties/{id}/payable-balance

## Notes

- SQLite is used for development.
- This is a starter implementation aligned with the approved user stories.
- Finance report endpoints require bearer auth with role `admin` or `reporter`.
- Default users for local MVP testing:
   - admin / admin123
   - reporter / report123
   - operator / operator123 (intentionally blocked from reports)

## Android App (Capacitor)

This project is Android-enabled using Capacitor.

### Prerequisites

1. Node.js and npm installed.
2. Android Studio installed with Android SDK.
3. JDK 17+ available.
4. FastAPI backend running and reachable from emulator/device.

### Current configuration

- Capacitor config file: capacitor.config.json
- App ID: com.newapp.accounting
- For Android emulator, backend URL is set to: http://10.0.2.2:8000/login

If you run on a real phone, replace server.url in capacitor.config.json with your machine LAN URL, for example:
- http://192.168.1.25:8000/login

### Commands

1. Install Node dependencies:
   npm install
2. Sync Android project:
   npm run cap:sync
3. Open Android Studio project:
   npm run cap:open
4. Run directly on connected Android target:
   npm run android:run

### Build APK in Android Studio

1. Open the android project (npm run cap:open).
2. Wait for Gradle sync to finish.
3. Use Build > Build Bundle(s) / APK(s) > Build APK(s).
4. Output is available under android/app/build/outputs/apk/

### Important

- Because the app loads your backend URL, API and UI both come from FastAPI.
- Keep backend running while testing debug app builds.
- For production, switch server.url to your deployed HTTPS domain.
