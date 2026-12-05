"""SQLAlchemy 2.0 ORM models reconciled with existing Kaydeva Supabase/PostgreSQL schema."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from sqlalchemy import (
    JSON,
    BigInteger,
    Boolean,
    CheckConstraint,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.db.session import Base

# Portable types: native JSONB/BIGSERIAL on PostgreSQL, JSON/INTEGER on SQLite local tests
JSONType = JSON().with_variant(JSONB(), "postgresql")
PKInt = BigInteger().with_variant(Integer(), "sqlite")


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Conversation(Base):
    __tablename__ = "conversations"

    id: Mapped[str] = mapped_column(String(255), primary_key=True)
    channel: Mapped[str] = mapped_column(String(64), default="web", nullable=False)
    language: Mapped[str] = mapped_column(String(16), default="en", nullable=False)
    main_intent: Mapped[str] = mapped_column(String(64), default="other", nullable=False)
    total_messages: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    success: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    rating: Mapped[int | None] = mapped_column(Integer, nullable=True)
    converted_to_order: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    ended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    __table_args__ = (
        Index("idx_conversations_language", "language"),
        Index("idx_conversations_main_intent", "main_intent"),
        Index("idx_conversations_created_at", "created_at"),
    )


class ConversationMemory(Base):
    """Persistent working memory, user profile, discourse state, and FSM state."""

    __tablename__ = "conversation_memory"

    conversation_id: Mapped[str] = mapped_column(
        String(255), ForeignKey("conversations.id", ondelete="CASCADE"), primary_key=True
    )
    profile_json: Mapped[dict[str, Any]] = mapped_column(JSONType, default=dict, nullable=False)
    discourse_json: Mapped[dict[str, Any]] = mapped_column(JSONType, default=dict, nullable=False)
    fsm_json: Mapped[dict[str, Any]] = mapped_column(JSONType, default=dict, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )


class Message(Base):
    __tablename__ = "messages"

    id: Mapped[int] = mapped_column(PKInt, primary_key=True, autoincrement=True)
    conversation_id: Mapped[str] = mapped_column(
        String(255), ForeignKey("conversations.id", ondelete="CASCADE"), nullable=False, index=True
    )
    sender: Mapped[str] = mapped_column(String(16), nullable=False)  # 'user' | 'agent'
    content: Mapped[str] = mapped_column(Text, nullable=False)
    lang: Mapped[str] = mapped_column(String(16), default="en", nullable=False)
    dialect: Mapped[str | None] = mapped_column(String(16), nullable=True)
    arabizi: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    emotion: Mapped[str] = mapped_column(String(32), default="neutral", nullable=False)
    emotion_intensity: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    intent: Mapped[str] = mapped_column(String(64), default="question", nullable=False)
    kb_score: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    rag_sources: Mapped[list[dict[str, Any]] | None] = mapped_column(JSONType, nullable=True)
    escalated: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    channel: Mapped[str] = mapped_column(String(64), default="web", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    __table_args__ = (
        CheckConstraint("sender IN ('user', 'agent')", name="ck_messages_sender"),
        Index("idx_messages_lang", "lang"),
        Index("idx_messages_emotion", "emotion"),
        Index("idx_messages_intent", "intent"),
        Index("idx_messages_created_at", "created_at"),
    )


class Order(Base):
    __tablename__ = "orders"

    id: Mapped[int] = mapped_column(PKInt, primary_key=True, autoincrement=True)
    conversation_id: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    service: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    budget: Mapped[str | None] = mapped_column(String(255), nullable=True)
    deadline: Mapped[str | None] = mapped_column(String(255), nullable=True)
    contact: Mapped[str | None] = mapped_column(String(255), nullable=True)
    lang: Mapped[str] = mapped_column(String(16), default="en", nullable=False)
    channel: Mapped[str] = mapped_column(String(64), default="web", nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="new", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    __table_args__ = (
        CheckConstraint("status IN ('new', 'in_progress', 'done', 'cancelled')", name="ck_orders_status"),
        Index("idx_orders_service", "service"),
        Index("idx_orders_created_at", "created_at"),
    )


class Escalation(Base):
    __tablename__ = "escalations"

    id: Mapped[int] = mapped_column(PKInt, primary_key=True, autoincrement=True)
    conversation_id: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    question: Mapped[str] = mapped_column(Text, nullable=False)
    preliminary_answer: Mapped[str | None] = mapped_column(Text, nullable=True)
    reason: Mapped[str] = mapped_column(Text, nullable=False)
    lang: Mapped[str] = mapped_column(String(16), default="en", nullable=False)
    channel: Mapped[str] = mapped_column(String(64), default="web", nullable=False)
    resolved: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    __table_args__ = (Index("idx_escalations_created_at", "created_at"),)


class Rating(Base):
    __tablename__ = "ratings"

    id: Mapped[int] = mapped_column(PKInt, primary_key=True, autoincrement=True)
    session_id: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)
    stars: Mapped[int] = mapped_column(Integer, nullable=False)
    comment: Mapped[str | None] = mapped_column(Text, nullable=True)
    points: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    badge: Mapped[str] = mapped_column(String(64), default="", nullable=False)
    lang: Mapped[str] = mapped_column(String(16), default="en", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    __table_args__ = (
        CheckConstraint("stars >= 1 AND stars <= 5", name="ck_ratings_stars"),
        Index("idx_ratings_stars", "stars"),
    )


class Lead(Base):
    __tablename__ = "leads"

    id: Mapped[int] = mapped_column(PKInt, primary_key=True, autoincrement=True)
    conversation_id: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    contact: Mapped[str] = mapped_column(String(255), nullable=False)
    preferred_service: Mapped[str | None] = mapped_column(String(255), nullable=True)
    business_type: Mapped[str | None] = mapped_column(String(128), nullable=True)
    company_size: Mapped[str | None] = mapped_column(String(64), nullable=True)
    urgency_level: Mapped[str] = mapped_column(String(32), default="normal", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class ServiceInquiry(Base):
    __tablename__ = "service_inquiries"

    id: Mapped[int] = mapped_column(PKInt, primary_key=True, autoincrement=True)
    conversation_id: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    user_contact: Mapped[str | None] = mapped_column(String(255), nullable=True)
    service_type: Mapped[str] = mapped_column(String(255), nullable=False)
    business_type: Mapped[str | None] = mapped_column(String(128), nullable=True)
    details: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class PricingRequest(Base):
    __tablename__ = "pricing_requests"

    id: Mapped[int] = mapped_column(PKInt, primary_key=True, autoincrement=True)
    conversation_id: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    service_type: Mapped[str] = mapped_column(String(128), default="inquiry", nullable=False)
    price_range_provided: Mapped[str | None] = mapped_column(String(255), nullable=True)
    user_budget: Mapped[str | None] = mapped_column(String(128), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class EmailLog(Base):
    __tablename__ = "emails"

    id: Mapped[int] = mapped_column(PKInt, primary_key=True, autoincrement=True)
    type: Mapped[str] = mapped_column(String(64), default="order", nullable=False)
    subject: Mapped[str] = mapped_column(String(512), default="", nullable=False)
    body: Mapped[str] = mapped_column(Text, default="", nullable=False)
    recipient: Mapped[str] = mapped_column(String(255), default="", nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="pending", nullable=False)
    error: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class KBDocument(Base):
    """Audit registry of ingested knowledge documents synchronized with Qdrant."""

    __tablename__ = "kb_documents"

    doc_id: Mapped[str] = mapped_column(String(255), primary_key=True)
    source_file: Mapped[str] = mapped_column(String(255), nullable=False)
    category: Mapped[str] = mapped_column(String(64), nullable=False)
    content_hash: Mapped[str] = mapped_column(String(128), nullable=False)
    chunk_count: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    version: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    synced_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
