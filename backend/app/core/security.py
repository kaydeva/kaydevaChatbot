"""Stateless signed cookie auth and bearer token checks for Admin Dashboard."""

from __future__ import annotations

import hmac

from fastapi import Cookie, Header, HTTPException, Request, status
from itsdangerous import BadSignature, SignatureExpired, URLSafeTimedSerializer

from app.core.config import get_settings

SESSION_COOKIE_NAME = "__dash_session"
SESSION_MAX_AGE_SECONDS = 86400  # 24 hours


def _serializer() -> URLSafeTimedSerializer:
    settings = get_settings()
    return URLSafeTimedSerializer(settings.session_secret_key, salt="kaydeva-dashboard-session")


def verify_dashboard_password(password: str) -> bool:
    settings = get_settings()
    if not settings.dashboard_password:
        return False
    return hmac.compare_digest(password.encode("utf-8"), settings.dashboard_password.encode("utf-8"))


def create_session_cookie_value() -> str:
    return _serializer().dumps({"role": "admin"})


def verify_session_cookie(token: str | None) -> bool:
    if not token:
        return False
    try:
        data = _serializer().loads(token, max_age=SESSION_MAX_AGE_SECONDS)
        return isinstance(data, dict) and data.get("role") == "admin"
    except (BadSignature, SignatureExpired):
        return False


def is_admin_authenticated(request: Request) -> bool:
    settings = get_settings()
    # If neither password nor token is configured in local dev, allow open access with warning
    if not settings.dashboard_password and not settings.dashboard_token:
        return True

    cookie_val = request.cookies.get(SESSION_COOKIE_NAME)
    if verify_session_cookie(cookie_val):
        return True

    if settings.dashboard_token:
        auth_header = request.headers.get("authorization", "")
        bearer = auth_header.removeprefix("Bearer ").strip() if auth_header.startswith("Bearer ") else ""
        query_token = request.query_params.get("token", "")
        candidate = bearer or query_token
        if candidate and hmac.compare_digest(candidate, settings.dashboard_token):
            return True

    return False


async def require_admin_if_configured(
    request: Request,
    authorization: str | None = Header(default=None),
    dash_session: str | None = Cookie(default=None, alias=SESSION_COOKIE_NAME),
) -> None:
    """Protect admin mutation endpoints when DASHBOARD_TOKEN or DASHBOARD_PASSWORD is set."""
    _ = authorization, dash_session
    settings = get_settings()
    if not settings.dashboard_password and not settings.dashboard_token:
        return
    if not is_admin_authenticated(request):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Admin authentication required")
