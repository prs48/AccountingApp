from __future__ import annotations

import json
from datetime import datetime, timezone

from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.models import EnterpriseSettings, SettingsAuditLog
from app.schemas import (
    BackupSettingsRead,
    CompanySettingsRead,
    EnterpriseSettingsRead,
    EnterpriseSettingsUpdate,
    GeneralSettingsRead,
    SettingsBackupRequest,
    SettingsRestoreRequest,
    TaxSettingsRead,
    PaymentSettingsRead,
    SecuritySettingsRead,
)


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _default_settings() -> dict:
    return {
        "general": GeneralSettingsRead().model_dump(),
        "company": CompanySettingsRead().model_dump(),
        "sales": {
            "invoice_number_format": "INV-{YYYYMMDD}-{SEQ}",
            "quotation_number_format": "QT-{YYYYMMDD}-{SEQ}",
            "sales_order_number_format": "SO-{YYYYMMDD}-{SEQ}",
            "delivery_number_format": "DN-{YYYYMMDD}-{SEQ}",
            "default_tax": 0.0,
            "default_discount": 0.0,
        },
        "purchase": {
            "purchase_bill_number_format": "PB-{YYYYMMDD}-{SEQ}",
            "purchase_return_number_format": "PR-{YYYYMMDD}-{SEQ}",
            "default_supplier_terms": "",
        },
        "inventory": {
            "negative_stock_allowed": False,
            "default_warehouse": "Main",
            "default_unit": "pcs",
            "stock_valuation_method": "weighted_average",
            "reorder_notifications": True,
        },
        "accounting": {
            "ledger_settings": "standard",
            "journal_settings": "double_entry",
            "fiscal_year": "",
            "default_accounts": {},
            "rounding_rules": "nearest_0.01",
        },
        "tax": TaxSettingsRead().model_dump(),
        "payment": PaymentSettingsRead().model_dump(),
        "email": {
            "smtp_host": "",
            "smtp_port": 587,
            "smtp_user": "",
            "sender_email": "",
            "template_group": "default",
            "notifications_enabled": False,
        },
        "security": SecuritySettingsRead().model_dump(),
        "users_permissions": {
            "manage_users_url": "/users",
            "manage_roles_url": "/roles",
            "permissions_url": "/permissions",
        },
        "backup": BackupSettingsRead().model_dump(mode="json"),
        "audit": {
            "system_logs_enabled": True,
            "activity_logs_enabled": True,
            "change_history_enabled": True,
        },
    }


def ensure_settings_tables(db: Session) -> None:
    settings_columns = {row[1] for row in db.execute(text("PRAGMA table_info(enterprise_settings)")).fetchall()}
    if settings_columns:
        if "users_permissions_settings" not in settings_columns:
            db.execute(text("ALTER TABLE enterprise_settings ADD COLUMN users_permissions_settings TEXT DEFAULT '{}'"))
        if "backup_settings" not in settings_columns:
            db.execute(text("ALTER TABLE enterprise_settings ADD COLUMN backup_settings TEXT DEFAULT '{}'"))
        if "audit_settings" not in settings_columns:
            db.execute(text("ALTER TABLE enterprise_settings ADD COLUMN audit_settings TEXT DEFAULT '{}'"))
        if "updated_by" not in settings_columns:
            db.execute(text("ALTER TABLE enterprise_settings ADD COLUMN updated_by TEXT"))
        if "updated_at" not in settings_columns:
            db.execute(text("ALTER TABLE enterprise_settings ADD COLUMN updated_at DATETIME"))

    audit_columns = {row[1] for row in db.execute(text("PRAGMA table_info(settings_audit_logs)")).fetchall()}
    if audit_columns and "details" not in audit_columns:
        db.execute(text("ALTER TABLE settings_audit_logs ADD COLUMN details TEXT DEFAULT ''"))

    db.commit()


def _safe_json_load(value: str | None, fallback: dict) -> dict:
    if not value:
        return dict(fallback)
    try:
        loaded = json.loads(value)
        if isinstance(loaded, dict):
            return loaded
    except json.JSONDecodeError:
        pass
    return dict(fallback)


def _safe_json_dump(value: dict) -> str:
    return json.dumps(value, separators=(",", ":"), ensure_ascii=True)


def _get_or_create_settings_row(db: Session) -> EnterpriseSettings:
    row = db.get(EnterpriseSettings, 1)
    defaults = _default_settings()
    if row:
        return row

    row = EnterpriseSettings(
        id=1,
        general_settings=_safe_json_dump(defaults["general"]),
        company_settings=_safe_json_dump(defaults["company"]),
        sales_settings=_safe_json_dump(defaults["sales"]),
        purchase_settings=_safe_json_dump(defaults["purchase"]),
        inventory_settings=_safe_json_dump(defaults["inventory"]),
        accounting_settings=_safe_json_dump(defaults["accounting"]),
        tax_settings=_safe_json_dump(defaults["tax"]),
        payment_settings=_safe_json_dump(defaults["payment"]),
        email_settings=_safe_json_dump(defaults["email"]),
        security_settings=_safe_json_dump(defaults["security"]),
        users_permissions_settings=_safe_json_dump(defaults["users_permissions"]),
        backup_settings=_safe_json_dump(defaults["backup"]),
        audit_settings=_safe_json_dump(defaults["audit"]),
        created_by="system",
        created_at=_utc_now(),
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


def _settings_dict(row: EnterpriseSettings) -> dict:
    defaults = _default_settings()
    return {
        "general": _safe_json_load(row.general_settings, defaults["general"]),
        "company": _safe_json_load(row.company_settings, defaults["company"]),
        "sales": _safe_json_load(row.sales_settings, defaults["sales"]),
        "purchase": _safe_json_load(row.purchase_settings, defaults["purchase"]),
        "inventory": _safe_json_load(row.inventory_settings, defaults["inventory"]),
        "accounting": _safe_json_load(row.accounting_settings, defaults["accounting"]),
        "tax": _safe_json_load(row.tax_settings, defaults["tax"]),
        "payment": _safe_json_load(row.payment_settings, defaults["payment"]),
        "email": _safe_json_load(row.email_settings, defaults["email"]),
        "security": _safe_json_load(row.security_settings, defaults["security"]),
        "users_permissions": _safe_json_load(row.users_permissions_settings, defaults["users_permissions"]),
        "backup": _safe_json_load(row.backup_settings, defaults["backup"]),
        "audit": _safe_json_load(row.audit_settings, defaults["audit"]),
    }


def _serialize(row: EnterpriseSettings, data: dict, history_limit: int = 40) -> dict:
    history_rows = (
        row._sa_instance_state.session.query(SettingsAuditLog)
        .order_by(SettingsAuditLog.created_at.desc(), SettingsAuditLog.id.desc())
        .limit(history_limit)
        .all()
    )
    history = [
        {
            "section": entry.section,
            "action": entry.action,
            "actor": entry.actor,
            "details": entry.details,
            "occurred_at": entry.created_at,
        }
        for entry in history_rows
    ]

    return {
        "id": row.id,
        "general": data["general"],
        "company": data["company"],
        "sales": data["sales"],
        "purchase": data["purchase"],
        "inventory": data["inventory"],
        "accounting": data["accounting"],
        "tax": data["tax"],
        "payment": data["payment"],
        "email": data["email"],
        "security": data["security"],
        "users_permissions": data["users_permissions"],
        "backup": data["backup"],
        "audit": data["audit"],
        "created_by": row.created_by or "system",
        "created_at": row.created_at,
        "updated_by": row.updated_by,
        "updated_at": row.updated_at,
        "history": history,
    }


def _audit(db: Session, *, section: str, actor: str, details: str, action: str = "updated") -> None:
    db.add(
        SettingsAuditLog(
            section=section,
            action=action,
            actor=(actor or "system").strip() or "system",
            details=details,
            created_at=_utc_now(),
        )
    )


def _validate_required_fields(data: dict) -> None:
    general = data["general"]
    if not str(general.get("financial_year", "")).strip():
        raise HTTPException(status_code=422, detail="General setting 'financial_year' is required")
    if not str(general.get("currency", "")).strip():
        raise HTTPException(status_code=422, detail="General setting 'currency' is required")
    if not str(general.get("language", "")).strip():
        raise HTTPException(status_code=422, detail="General setting 'language' is required")
    if not str(general.get("timezone", "")).strip():
        raise HTTPException(status_code=422, detail="General setting 'timezone' is required")

    company = data["company"]
    if not str(company.get("company_name", "")).strip():
        raise HTTPException(status_code=422, detail="Company setting 'company_name' is required")

    payment = data["payment"]
    methods = payment.get("payment_methods") or []
    if not isinstance(methods, list) or not methods:
        raise HTTPException(status_code=422, detail="At least one payment method is required")

    security = data["security"]
    session_timeout = int(security.get("session_timeout_minutes") or 0)
    min_length = int(security.get("min_password_length") or 0)
    if session_timeout <= 0:
        raise HTTPException(status_code=422, detail="Session timeout must be greater than zero")
    if min_length < 6:
        raise HTTPException(status_code=422, detail="Minimum password length must be at least 6")


_SECTION_COLUMN_MAP = {
    "general": "general_settings",
    "company": "company_settings",
    "sales": "sales_settings",
    "purchase": "purchase_settings",
    "inventory": "inventory_settings",
    "accounting": "accounting_settings",
    "tax": "tax_settings",
    "payment": "payment_settings",
    "email": "email_settings",
    "security": "security_settings",
    "users_permissions": "users_permissions_settings",
    "backup": "backup_settings",
    "audit": "audit_settings",
}


def get_settings(db: Session) -> dict:
    ensure_settings_tables(db)
    row = _get_or_create_settings_row(db)
    return _serialize(row, _settings_dict(row))


def update_settings(db: Session, payload: EnterpriseSettingsUpdate) -> dict:
    ensure_settings_tables(db)
    row = _get_or_create_settings_row(db)
    data = _settings_dict(row)

    changed_sections: list[str] = []
    for section in _SECTION_COLUMN_MAP:
        section_payload = getattr(payload, section, None)
        if section_payload is None:
            continue
        data[section] = section_payload.model_dump(mode="json")
        setattr(row, _SECTION_COLUMN_MAP[section], _safe_json_dump(data[section]))
        changed_sections.append(section)

    _validate_required_fields(data)

    actor = (payload.updated_by or "system").strip() or "system"
    row.updated_by = actor
    row.updated_at = _utc_now()

    if changed_sections:
        _audit(
            db,
            section=",".join(changed_sections),
            actor=actor,
            details=f"Updated settings sections: {', '.join(changed_sections)}",
        )

    db.add(row)
    db.commit()
    db.refresh(row)
    return _serialize(row, _settings_dict(row))


def get_section(db: Session, section: str) -> dict:
    payload = get_settings(db)
    if section not in payload:
        raise HTTPException(status_code=404, detail="Settings section not found")
    return payload[section]


def update_section(db: Session, section: str, section_payload: dict, *, updated_by: str = "system") -> dict:
    ensure_settings_tables(db)
    row = _get_or_create_settings_row(db)
    if section not in _SECTION_COLUMN_MAP:
        raise HTTPException(status_code=404, detail="Settings section not found")

    data = _settings_dict(row)
    data[section] = section_payload
    _validate_required_fields(data)

    setattr(row, _SECTION_COLUMN_MAP[section], _safe_json_dump(section_payload))
    row.updated_by = (updated_by or "system").strip() or "system"
    row.updated_at = _utc_now()

    _audit(
        db,
        section=section,
        actor=row.updated_by,
        details=f"Updated {section} settings",
    )

    db.add(row)
    db.commit()
    db.refresh(row)
    return _serialize(row, _settings_dict(row))[section]


def get_company_settings(db: Session) -> dict:
    return get_section(db, "company")


def update_company_settings(db: Session, payload: CompanySettingsRead, *, updated_by: str = "system") -> dict:
    if not payload.company_name.strip():
        raise HTTPException(status_code=422, detail="Company name is required")
    return update_section(db, "company", payload.model_dump(mode="json"), updated_by=updated_by)


def get_general_settings(db: Session) -> dict:
    return get_section(db, "general")


def update_general_settings(db: Session, payload: GeneralSettingsRead, *, updated_by: str = "system") -> dict:
    return update_section(db, "general", payload.model_dump(mode="json"), updated_by=updated_by)


def get_tax_settings(db: Session) -> dict:
    return get_section(db, "tax")


def update_tax_settings(db: Session, payload: TaxSettingsRead, *, updated_by: str = "system") -> dict:
    registration = str(payload.tax_registration or "").strip()
    if (payload.gst_enabled or payload.vat_enabled) and not registration:
        raise HTTPException(status_code=422, detail="Tax registration is required when GST or VAT is enabled")
    return update_section(db, "tax", payload.model_dump(mode="json"), updated_by=updated_by)


def get_payment_settings(db: Session) -> dict:
    return get_section(db, "payment")


def update_payment_settings(db: Session, payload: PaymentSettingsRead, *, updated_by: str = "system") -> dict:
    if not payload.payment_methods:
        raise HTTPException(status_code=422, detail="At least one payment method is required")
    return update_section(db, "payment", payload.model_dump(mode="json"), updated_by=updated_by)


def get_security_settings(db: Session) -> dict:
    return get_section(db, "security")


def update_security_settings(db: Session, payload: SecuritySettingsRead, *, updated_by: str = "system") -> dict:
    if payload.session_timeout_minutes <= 0:
        raise HTTPException(status_code=422, detail="Session timeout must be greater than zero")
    if payload.min_password_length < 6:
        raise HTTPException(status_code=422, detail="Minimum password length must be at least 6")
    return update_section(db, "security", payload.model_dump(mode="json"), updated_by=updated_by)


def get_backup_settings(db: Session) -> dict:
    return get_section(db, "backup")


def create_backup(db: Session, payload: SettingsBackupRequest) -> dict:
    backup_info = backup_integration_placeholder(payload.requested_by)

    current = get_backup_settings(db)
    current["last_backup_at"] = _utc_now().isoformat()
    current["last_backup_by"] = payload.requested_by

    updated_backup = update_section(db, "backup", current, updated_by=payload.requested_by)
    return {
        "backup": updated_backup,
        "integration": backup_info,
    }


def restore_backup(db: Session, payload: SettingsRestoreRequest) -> dict:
    if not payload.backup_file_name.strip():
        raise HTTPException(status_code=422, detail="Backup file name is required")

    restore_info = restore_integration_placeholder(payload.requested_by, payload.backup_file_name)
    _audit(
        db,
        section="backup",
        actor=(payload.requested_by or "system").strip() or "system",
        action="restore_requested",
        details=f"Restore requested for backup file {payload.backup_file_name}",
    )
    db.commit()
    return restore_info


def email_integration_placeholder(requested_by: str) -> dict:
    # TODO: Integrate SMTP provider and template dispatch pipeline.
    return {
        "implemented": False,
        "service": "email",
        "requested_by": requested_by,
        "message": "Email integration will be implemented in a future sprint.",
    }


def backup_integration_placeholder(requested_by: str) -> dict:
    # TODO: Integrate filesystem/cloud backup orchestration.
    return {
        "implemented": False,
        "service": "backup",
        "requested_by": requested_by,
        "message": "Backup integration will be implemented in a future sprint.",
    }


def restore_integration_placeholder(requested_by: str, backup_file_name: str) -> dict:
    # TODO: Integrate validated restore workflow with transactional safety checks.
    return {
        "implemented": False,
        "service": "restore",
        "requested_by": requested_by,
        "backup_file_name": backup_file_name,
        "message": "Restore integration will be implemented in a future sprint.",
    }


def sms_integration_placeholder(requested_by: str) -> dict:
    # TODO: Integrate SMS gateway for notification workflows.
    return {
        "implemented": False,
        "service": "sms",
        "requested_by": requested_by,
        "message": "SMS integration will be implemented in a future sprint.",
    }


def two_factor_integration_placeholder(requested_by: str) -> dict:
    # TODO: Integrate 2FA provider and enrollment/verification workflows.
    return {
        "implemented": False,
        "service": "2fa",
        "requested_by": requested_by,
        "message": "2FA integration will be implemented in a future sprint.",
    }
