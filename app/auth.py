import os
import secrets
from dataclasses import dataclass
from typing import Callable

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer


@dataclass
class AuthUser:
    username: str
    role: str
    full_name: str


# Simple seed users for MVP auth. These can be replaced by DB-backed users later.
USERS = {
    "admin": {
        "password": os.getenv("APP_ADMIN_PASSWORD", "admin123"),
        "role": "admin",
        "full_name": "System Administrator",
    },
    "reporter": {
        "password": os.getenv("APP_REPORTER_PASSWORD", "report123"),
        "role": "reporter",
        "full_name": "Finance Reporter",
    },
    "operator": {
        "password": os.getenv("APP_OPERATOR_PASSWORD", "operator123"),
        "role": "operator",
        "full_name": "Operations User",
    },
}

security = HTTPBearer(auto_error=False)
TOKENS: dict[str, AuthUser] = {}


def login_user(username: str, password: str) -> tuple[str, AuthUser]:
    rec = USERS.get(username)
    if rec is None or not secrets.compare_digest(str(rec["password"]), str(password)):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid username or password")

    token = secrets.token_urlsafe(32)
    user = AuthUser(username=username, role=str(rec["role"]), full_name=str(rec["full_name"]))
    TOKENS[token] = user
    return token, user


def get_current_user(credentials: HTTPAuthorizationCredentials | None = Depends(security)) -> AuthUser:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required")

    user = TOKENS.get(credentials.credentials)
    if user is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token")
    return user


def require_roles(*roles: str) -> Callable:
    allowed = set(roles)

    def _role_guard(user: AuthUser = Depends(get_current_user)) -> AuthUser:
        if user.role not in allowed:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Insufficient role permissions")
        return user

    return _role_guard
