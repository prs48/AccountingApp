from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db import get_db
from app.schemas import (
    CompanySettingsRead,
    EnterpriseSettingsRead,
    EnterpriseSettingsUpdate,
    GeneralSettingsRead,
    PaymentSettingsRead,
    SecuritySettingsRead,
    SettingsBackupRequest,
    SettingsRestoreRequest,
    TaxSettingsRead,
)
from app.services import settings_service

router = APIRouter(prefix="/api/settings", tags=["settings"])


@router.get("", response_model=EnterpriseSettingsRead)
def get_settings(db: Session = Depends(get_db)):
    return settings_service.get_settings(db)


@router.put("", response_model=EnterpriseSettingsRead)
def update_settings(payload: EnterpriseSettingsUpdate, db: Session = Depends(get_db)):
    return settings_service.update_settings(db, payload)


@router.get("/company", response_model=CompanySettingsRead)
def get_company_settings(db: Session = Depends(get_db)):
    return settings_service.get_company_settings(db)


@router.put("/company", response_model=CompanySettingsRead)
def update_company_settings(payload: CompanySettingsRead, db: Session = Depends(get_db)):
    return settings_service.update_company_settings(db, payload)


@router.get("/general", response_model=GeneralSettingsRead)
def get_general_settings(db: Session = Depends(get_db)):
    return settings_service.get_general_settings(db)


@router.put("/general", response_model=GeneralSettingsRead)
def update_general_settings(payload: GeneralSettingsRead, db: Session = Depends(get_db)):
    return settings_service.update_general_settings(db, payload)


@router.get("/tax", response_model=TaxSettingsRead)
def get_tax_settings(db: Session = Depends(get_db)):
    return settings_service.get_tax_settings(db)


@router.put("/tax", response_model=TaxSettingsRead)
def update_tax_settings(payload: TaxSettingsRead, db: Session = Depends(get_db)):
    return settings_service.update_tax_settings(db, payload)


@router.get("/payment", response_model=PaymentSettingsRead)
def get_payment_settings(db: Session = Depends(get_db)):
    return settings_service.get_payment_settings(db)


@router.put("/payment", response_model=PaymentSettingsRead)
def update_payment_settings(payload: PaymentSettingsRead, db: Session = Depends(get_db)):
    return settings_service.update_payment_settings(db, payload)


@router.get("/security", response_model=SecuritySettingsRead)
def get_security_settings(db: Session = Depends(get_db)):
    return settings_service.get_security_settings(db)


@router.put("/security", response_model=SecuritySettingsRead)
def update_security_settings(payload: SecuritySettingsRead, db: Session = Depends(get_db)):
    return settings_service.update_security_settings(db, payload)


@router.get("/backup")
def get_backup_settings(db: Session = Depends(get_db)):
    return settings_service.get_backup_settings(db)


@router.post("/backup")
def create_backup(payload: SettingsBackupRequest, db: Session = Depends(get_db)):
    return settings_service.create_backup(db, payload)


@router.post("/restore")
def restore_backup(payload: SettingsRestoreRequest, db: Session = Depends(get_db)):
    return settings_service.restore_backup(db, payload)
