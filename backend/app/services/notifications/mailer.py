"""Async SMTP email notification service with verified TLS and DB outbox fallback."""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from email.message import EmailMessage
from typing import Any

import aiosmtplib

from app.core.config import get_settings
from app.db.repositories.store import KaydevaRepository
from app.db.session import get_session_factory

logger = logging.getLogger(__name__)


def build_order_email_body(order: dict[str, Any]) -> str:
    return (
        "📦 NEW ORDER FROM KAYDEVA CHATBOT\n\n"
        f"Service: {order.get('service_title')}\n"
        f"Description: {order.get('description')}\n"
        f"Budget: {order.get('budget')}\n"
        f"Deadline: {order.get('deadline')}\n"
        f"Contact: {order.get('contact') or 'Not provided'}\n"
        f"Language: {order.get('lang')}\n"
        f"Channel: {order.get('channel')}\n"
        f"Status: {order.get('status', 'new')}\n"
        f"Received at: {order.get('created_at', datetime.now(timezone.utc).isoformat())}\n\n"
        "---\nKaydeva Digital Development Studio\n"
    )


def build_escalation_email_body(esc: dict[str, Any]) -> str:
    return (
        "⚠️ ESCALATED QUESTION FROM KAYDEVA CHATBOT\n\n"
        f"Question ({esc.get('lang', 'en')}): \"{esc.get('question', '')}\"\n\n"
        f"Preliminary answer: {esc.get('preliminary_answer') or '(in progress)'}\n\n"
        f"Channel: {esc.get('channel', 'web')}\n"
        f"Received at: {esc.get('created_at', datetime.now(timezone.utc).isoformat())}\n\n"
        "---\nKaydeva Digital Development Studio\n"
    )


def build_consultation_email_body(consultation: dict[str, Any]) -> str:
    phase = consultation.get("phase", "analysis")
    phase_label = (
        "📋 NEW CONSULTATION — ANALYSIS READY"
        if phase == "analysis"
        else "📋 CONSULTATION CONTACT COLLECTED"
    )
    contact = consultation.get("contact")
    contact_line = f"📧 Contact: {contact}" if contact else "📧 Contact: Not yet provided"
    analysis_text = consultation.get("analysis_text") or ""
    return (
        f"{phase_label}\n"
        "━━━━━━━━━━━━━━━━━━━━━━━━━━\n"
        f"🗣 Customer Message: {consultation.get('original_message', '')}\n"
        f"🏢 Business Type: {', '.join(consultation.get('business_types') or []) or 'Not detected'}\n"
        f"👥 Team Size: {consultation.get('employees') or 'Not specified'}\n"
        f"⚠️ Problems: {', '.join(consultation.get('problems') or []) or 'Not specified'}\n"
        f"💡 Recommended Services: {', '.join(consultation.get('service_names') or [])}\n"
        f"{contact_line}\n"
        f"🌐 Channel: {consultation.get('channel', 'web')}\n"
        f"💬 Language: {consultation.get('lang', 'en')}\n"
        f"⏰ Time: {datetime.now(timezone.utc).isoformat()}\n"
        "━━━━━━━━━━━━━━━━━━━━━━━━━━\n"
        f"{analysis_text}\n"
    )


async def dispatch_email_and_log(
    *,
    email_type: str,
    subject: str,
    body: str,
    recipient: str | None = None,
) -> dict[str, Any]:
    """Send via SMTP if configured; otherwise save cleanly to DB `emails` outbox."""
    settings = get_settings()
    to_addr = recipient or settings.owner_email
    status = "outbox"
    error_msg: str | None = None

    if settings.smtp_host and settings.smtp_user and settings.smtp_pass:
        msg = EmailMessage()
        msg["From"] = settings.mail_from
        msg["To"] = to_addr
        msg["Subject"] = subject
        msg.set_content(body)
        try:
            await aiosmtplib.send(
                msg,
                hostname=settings.smtp_host,
                port=settings.smtp_port,
                username=settings.smtp_user,
                password=settings.smtp_pass,
                start_tls=True,
                timeout=15.0,
            )
            status = "sent"
        except Exception as exc:
            logger.warning("SMTP send failed (falling back to DB outbox): %s", exc)
            status = "outbox"
            error_msg = str(exc)
    else:
        logger.info("Email logged to DB outbox (SMTP not configured): [%s] %s", email_type, subject)

    try:
        factory = get_session_factory()
        async with factory() as db_session:
            repo = KaydevaRepository(db_session)
            await repo.log_email(
                email_type=email_type,
                subject=subject,
                body=body,
                recipient=to_addr,
                status=status,
                error=error_msg,
            )
            await db_session.commit()
    except Exception as exc:
        logger.warning("Email outbox DB logging failed: %s", exc)

    return {"status": status, "recipient": to_addr, "error": error_msg}
