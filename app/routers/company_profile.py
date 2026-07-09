from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.auth import get_current_user, require_roles
from app.db import get_db
from app.models import CompanyProfile
from app.schemas import CompanyProfileRead, CompanyProfileUpdate

router = APIRouter(prefix="/company-profile", tags=["company-profile"])

MAX_SIGNATURE_DATA_LENGTH = 2_000_000


def _defaults() -> dict[str, str]:
    return {
        "company_name": "NewApp Accounting",
        "company_tax_id": "",
        "company_address": "",
        "company_signature_image_data": "",
    }


def _ensure_signature_column(db: Session) -> None:
    columns = [row[1] for row in db.execute(text("PRAGMA table_info(company_profile)")).fetchall()]
    if "company_signature_image_data" in columns:
        return
    db.execute(text("ALTER TABLE company_profile ADD COLUMN company_signature_image_data TEXT"))
    db.commit()


def _normalize_signature_data(value: str) -> str:
    data = (value or "").strip()
    if not data:
        return ""
    if not data.startswith("data:image/png;base64,"):
        raise ValueError("Signature image must be a PNG data URL")
    if len(data) > MAX_SIGNATURE_DATA_LENGTH:
        raise ValueError("Signature image is too large")
    return data


def _to_read(profile: CompanyProfile | CompanyProfileRead) -> CompanyProfileRead:
    return CompanyProfileRead(
        id=profile.id,
        company_name=(profile.company_name or "NewApp Accounting"),
        company_tax_id=(profile.company_tax_id or ""),
        company_address=(profile.company_address or ""),
        company_signature_image_data=(profile.company_signature_image_data or ""),
    )


@router.get("", response_model=CompanyProfileRead, dependencies=[Depends(get_current_user)])
def get_company_profile(db: Session = Depends(get_db)):
    _ensure_signature_column(db)
    profile = db.get(CompanyProfile, 1)
    if profile:
        return _to_read(profile)
    defaults = _defaults()
    return CompanyProfileRead(id=1, **defaults)


@router.put("", response_model=CompanyProfileRead, dependencies=[Depends(require_roles("admin", "operator"))])
def upsert_company_profile(payload: CompanyProfileUpdate, db: Session = Depends(get_db)):
    _ensure_signature_column(db)
    profile = db.get(CompanyProfile, 1)
    if not profile:
        profile = CompanyProfile(id=1)
    try:
        signature_data = _normalize_signature_data(payload.company_signature_image_data)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    profile.company_name = payload.company_name.strip()
    profile.company_tax_id = payload.company_tax_id.strip()
    profile.company_address = payload.company_address.strip()
    profile.company_signature_image_data = signature_data
    db.add(profile)
    db.commit()
    db.refresh(profile)
    return _to_read(profile)
