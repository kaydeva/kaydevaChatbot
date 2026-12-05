"""FastAPI API Routers preserving 100% of Kaydeva public & admin contracts."""

from __future__ import annotations

import asyncio
import time
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, Request, Response
from fastapi.responses import PlainTextResponse
from sqlalchemy import text as sql_text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.security import (
    SESSION_COOKIE_NAME,
    SESSION_MAX_AGE_SECONDS,
    create_session_cookie_value,
    require_admin_if_configured,
    verify_dashboard_password,
)
from app.db.repositories.store import KaydevaRepository
from app.db.session import get_db
from app.schemas.contracts import (
    ChatRequest,
    EscalationPatch,
    LoginRequest,
    OrderStatusPatch,
    RatingRequest,
    RatingResponse,
    ReindexRequest,
)
from app.services.chat.orchestrator import ChatOrchestrator
from app.services.chat.templates import get_suggestions
from app.services.rag.ingestion import ingest_corpus_to_qdrant
from app.services.rag.qdrant_store import get_qdrant_store

router = APIRouter(prefix="/api")

_orchestrator: ChatOrchestrator | None = None


def get_orchestrator() -> ChatOrchestrator:
    global _orchestrator
    if _orchestrator is None:
        _orchestrator = ChatOrchestrator()
    return _orchestrator


# ─── HEALTH ──────────────────────────────────────────────────────────


@router.get("/health")
async def health(db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    settings = get_settings()
    db_status = "ok"
    try:
        await db.execute(sql_text("SELECT 1"))
    except Exception as exc:
        db_status = f"error: {exc}"

    qdrant_stats = get_qdrant_store().collection_stats()
    orch = get_orchestrator()
    llm_active = orch.optional_llm.is_enabled
    return {
        "status": "ok" if db_status == "ok" else "degraded",
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "db": db_status,
        "qdrant": qdrant_stats,
        "mode": "qdrant_rag_with_free_llm_cascade" if llm_active else "local_hybrid_rag",
        "llm_enabled": llm_active,
        "llm_providers": orch.optional_llm.active_providers(),
    }


# ─── CHAT & SUGGESTIONS ──────────────────────────────────────────────


@router.post("/chat")
async def chat(
    payload: ChatRequest,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    sid = payload.session_id or f"tmp_{int(time.time() * 1000)}"
    orchestrator = get_orchestrator()
    return await orchestrator.handle_message(
        db,
        session_id=sid,
        text=payload.text,
        channel=payload.channel or "web",
        lang_hint=payload.lang,
        background_tasks=background_tasks,
    )


@router.get("/suggestions")
async def suggestions(lang: str = Query(default="en")) -> dict[str, Any]:
    return {"suggestions": get_suggestions(lang)}


# ─── RATINGS ─────────────────────────────────────────────────────────


@router.post("/rating", response_model=RatingResponse)
async def submit_rating(
    payload: RatingRequest,
    db: AsyncSession = Depends(get_db),
) -> RatingResponse:
    repo = KaydevaRepository(db)
    points, badge = await repo.save_rating(
        payload.session_id,
        stars=payload.stars,
        comment=payload.comment,
        lang=payload.lang or "en",
    )
    await db.commit()
    return RatingResponse(success=True, points=points, badge=badge)


# ─── AUTH (Dashboard Login / Logout) ─────────────────────────────────


@router.post("/login")
async def login(payload: LoginRequest, response: Response) -> dict[str, Any]:
    settings = get_settings()
    if not settings.dashboard_password:
        raise HTTPException(status_code=500, detail="DASHBOARD_PASSWORD not configured")
    if not verify_dashboard_password(payload.password):
        raise HTTPException(status_code=401, detail="Wrong password")

    cookie_val = create_session_cookie_value()
    is_prod = settings.app_env.lower() == "production"
    response.set_cookie(
        key=SESSION_COOKIE_NAME,
        value=cookie_val,
        max_age=SESSION_MAX_AGE_SECONDS,
        httponly=True,
        secure=is_prod,
        samesite="none" if is_prod else "lax",
        path="/",
    )
    return {"success": True}


@router.post("/logout")
async def logout(response: Response) -> dict[str, Any]:
    response.delete_cookie(key=SESSION_COOKIE_NAME, path="/")
    return {"success": True}


# ─── ANALYTICS & EXECUTIVE DASHBOARD DATA ────────────────────────────


@router.get("/analytics")
async def analytics(db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    repo = KaydevaRepository(db)
    stats = await repo.get_session_stats()
    top_questions = await repo.get_top_questions(limit=10)
    return {"stats": stats, "topQuestions": top_questions}


@router.get("/analytics/advanced")
async def analytics_advanced(db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    repo = KaydevaRepository(db)
    return await repo.get_advanced_analytics()


@router.get("/orders")
async def list_orders(db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    repo = KaydevaRepository(db)
    rows = await repo.list_orders()
    return {
        "orders": [
            {
                "id": o.id,
                "service_title": o.service,
                "service": o.service,
                "description": o.description,
                "budget": o.budget,
                "deadline": o.deadline,
                "contact": o.contact,
                "status": o.status,
                "lang": o.lang,
                "channel": o.channel,
                "created_at": o.created_at.isoformat() if o.created_at else "",
            }
            for o in rows
        ]
    }


@router.patch("/orders/{order_id}", dependencies=[Depends(require_admin_if_configured)])
async def patch_order_status(
    order_id: int, payload: OrderStatusPatch, db: AsyncSession = Depends(get_db)
) -> dict[str, Any]:
    repo = KaydevaRepository(db)
    updated = await repo.update_order_status(order_id, payload.status)
    if not updated:
        raise HTTPException(status_code=404, detail="Order not found")
    await db.commit()
    return {"success": True, "id": updated.id, "status": updated.status}


@router.get("/escalations")
async def list_escalations(db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    repo = KaydevaRepository(db)
    rows = await repo.list_escalations()
    return {
        "escalations": [
            {
                "id": e.id,
                "question": e.question,
                "preliminary_answer": e.preliminary_answer or e.reason,
                "reason": e.reason,
                "category": e.reason,
                "lang": e.lang,
                "resolved": e.resolved,
                "status": "resolved" if e.resolved else "open",
                "created_at": e.created_at.isoformat() if e.created_at else "",
            }
            for e in rows
        ]
    }


@router.patch("/escalations/{escalation_id}", dependencies=[Depends(require_admin_if_configured)])
async def patch_escalation(
    escalation_id: int, payload: EscalationPatch, db: AsyncSession = Depends(get_db)
) -> dict[str, Any]:
    repo = KaydevaRepository(db)
    updated = await repo.resolve_escalation(escalation_id, payload.resolved)
    if not updated:
        raise HTTPException(status_code=404, detail="Escalation not found")
    await db.commit()
    return {"success": True, "id": updated.id, "resolved": updated.resolved}


@router.get("/ratings")
async def list_ratings(db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    repo = KaydevaRepository(db)
    rows = await repo.list_ratings()
    return {
        "ratings": [
            {
                "id": r.id,
                "session_id": r.session_id,
                "stars": r.stars,
                "comment": r.comment,
                "points": r.points,
                "badge": r.badge,
                "lang": r.lang,
                "created_at": r.created_at.isoformat() if r.created_at else "",
            }
            for r in rows
        ]
    }


@router.get("/contacts")
async def list_contacts(db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    repo = KaydevaRepository(db)
    return {"contacts": await repo.get_contacts()}


# ─── ADMIN RAG OPERATIONS ────────────────────────────────────────────


@router.get("/admin/rag/status")
async def rag_status() -> dict[str, Any]:
    settings = get_settings()
    return {
        "qdrant": get_qdrant_store().collection_stats(),
        "embedding_model": settings.embedding_model,
        "sparse_model": settings.sparse_model,
        "reranker_enabled": settings.reranker_enabled,
        "reranker_model": settings.reranker_model,
    }


@router.post("/admin/rag/reindex", dependencies=[Depends(require_admin_if_configured)])
async def rag_reindex(payload: ReindexRequest) -> dict[str, Any]:
    summary = await asyncio.to_thread(ingest_corpus_to_qdrant, recreate=payload.recreate)
    return {"success": True, **summary}


# ─── OMNICHANNEL WEBHOOKS (WhatsApp & Messenger) ─────────────────────


@router.post("/channels/whatsapp")
async def whatsapp_webhook(
    request: Request,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    content_type = request.headers.get("content-type", "")
    if "application/x-www-form-urlencoded" in content_type:
        form = await request.form()
        body = dict(form)
    else:
        body = await request.json()

    orchestrator = get_orchestrator()
    if body.get("Body") is not None and body.get("From"):
        sid = str(body.get("SessionId") or f"wa_{body['From']}")
        res = await orchestrator.handle_message(
            db, session_id=sid, text=str(body.get("Body", "")), channel="whatsapp", background_tasks=background_tasks
        )
        return {"type": "whatsapp", **res}
    if body.get("sender") and body.get("message_text"):
        sid = str(body["sender"])
        res = await orchestrator.handle_message(
            db, session_id=sid, text=str(body["message_text"]), channel="messenger", background_tasks=background_tasks
        )
        return {"type": "messenger", **res}

    raise HTTPException(status_code=400, detail="Unsupported WhatsApp webhook format")


@router.get("/channels/messenger")
async def messenger_verify(
    hub_mode: str | None = Query(default=None, alias="hub.mode"),
    hub_challenge: str | None = Query(default=None, alias="hub.challenge"),
    hub_verify_token: str | None = Query(default=None, alias="hub.verify_token"),
) -> Response:
    settings = get_settings()
    if hub_mode == "subscribe" and settings.messenger_verify_token and hub_verify_token == settings.messenger_verify_token:
        return PlainTextResponse(content=hub_challenge or "", status_code=200)
    raise HTTPException(status_code=403, detail="Invalid verify token")


@router.post("/channels/messenger")
async def messenger_webhook(
    request: Request,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    body = await request.json()
    orchestrator = get_orchestrator()
    for entry in body.get("entry") or []:
        for change in entry.get("changes") or []:
            value = change.get("value") or {}
            messages = value.get("messages") or []
            if messages:
                msg = messages[0]
                sender = msg.get("sender") or msg.get("from")
                text_body = (msg.get("text") or {}).get("body")
                if sender and text_body:
                    await orchestrator.handle_message(
                        db,
                        session_id=str(sender),
                        text=str(text_body),
                        channel="messenger",
                        background_tasks=background_tasks,
                    )
    return {"status": "processed"}
