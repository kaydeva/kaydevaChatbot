"""Pydantic v2 API Request & Response Contracts (100% backward-compatible with live frontends)."""

from __future__ import annotations

from typing import Any

from pydantic import AliasChoices, BaseModel, ConfigDict, Field


class ChatRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    session_id: str | None = Field(
        default=None,
        validation_alias=AliasChoices("sessionId", "session_id"),
    )
    channel: str = "web"
    text: str = Field(..., min_length=1)
    lang: str | None = None


class ChatReplyItem(BaseModel):
    type: str  # "text" | "suggestions" | "stars_request"
    text: str | None = None
    suggestions: list[dict[str, str]] | None = None


class ChatResponse(BaseModel):
    replies: list[ChatReplyItem]
    lang: str
    flowReset: bool = True
    finished: bool | None = None


class RatingRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    # Accepts BOTH sessionId (live public/js/app.js) and session_id (legacy api.js)
    session_id: str = Field(
        ...,
        validation_alias=AliasChoices("session_id", "sessionId"),
    )
    stars: int = Field(..., ge=1, le=5)
    comment: str | None = None
    lang: str = "en"


class RatingResponse(BaseModel):
    success: bool = True
    points: int
    badge: str


class LoginRequest(BaseModel):
    password: str


class OrderStatusPatch(BaseModel):
    status: str = Field(..., pattern="^(new|in_progress|done|cancelled)$")


class EscalationPatch(BaseModel):
    resolved: bool = True


class ReindexRequest(BaseModel):
    extract_legacy: bool = False
    recreate: bool = False


class HealthResponse(BaseModel):
    status: str
    timestamp: str
    db: str
    qdrant: dict[str, Any]
    mode: str
    llm_enabled: bool
