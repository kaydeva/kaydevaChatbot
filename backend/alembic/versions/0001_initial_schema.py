"""Initial Kaydeva schema (additive and backward-compatible with existing Supabase tables).

Revision ID: 0001_initial_schema
Revises:
Create Date: 2026-12-02 15:25:00
"""

from __future__ import annotations

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0001_initial_schema"
down_revision = None
branch_labels = None
depends_on = None

JSONType = sa.JSON().with_variant(postgresql.JSONB(), "postgresql")
PKInt = sa.BigInteger().with_variant(sa.Integer(), "sqlite")


def _existing_tables() -> set[str]:
    bind = op.get_bind()
    return set(sa.inspect(bind).get_table_names())


def _existing_columns(table: str) -> set[str]:
    bind = op.get_bind()
    return {c["name"] for c in sa.inspect(bind).get_columns(table)}


def upgrade() -> None:
    tables = _existing_tables()

    if "conversations" not in tables:
        op.create_table(
            "conversations",
            sa.Column("id", sa.String(255), primary_key=True),
            sa.Column("channel", sa.String(64), nullable=False, server_default="web"),
            sa.Column("language", sa.String(16), nullable=False, server_default="en"),
            sa.Column("main_intent", sa.String(64), nullable=False, server_default="other"),
            sa.Column("total_messages", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("success", sa.Boolean(), nullable=False, server_default=sa.text("true")),
            sa.Column("rating", sa.Integer(), nullable=True),
            sa.Column("converted_to_order", sa.Boolean(), nullable=False, server_default=sa.text("false")),
            sa.Column("summary", sa.Text(), nullable=True),
            sa.Column("started_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.Column("ended_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        )
    else:
        cols = _existing_columns("conversations")
        for name, col in [
            ("channel", sa.Column("channel", sa.String(64), server_default="web")),
            ("language", sa.Column("language", sa.String(16), server_default="en")),
            ("main_intent", sa.Column("main_intent", sa.String(64), server_default="other")),
            ("total_messages", sa.Column("total_messages", sa.Integer(), server_default="0")),
            ("success", sa.Column("success", sa.Boolean(), server_default=sa.text("true"))),
            ("rating", sa.Column("rating", sa.Integer(), nullable=True)),
            ("converted_to_order", sa.Column("converted_to_order", sa.Boolean(), server_default=sa.text("false"))),
            ("summary", sa.Column("summary", sa.Text(), nullable=True)),
            ("started_at", sa.Column("started_at", sa.DateTime(timezone=True), server_default=sa.func.now())),
            ("ended_at", sa.Column("ended_at", sa.DateTime(timezone=True), nullable=True)),
        ]:
            if name not in cols:
                op.add_column("conversations", col)

    if "conversation_memory" not in tables:
        op.create_table(
            "conversation_memory",
            sa.Column(
                "conversation_id",
                sa.String(255),
                sa.ForeignKey("conversations.id", ondelete="CASCADE"),
                primary_key=True,
            ),
            sa.Column("profile_json", JSONType, nullable=False),
            sa.Column("discourse_json", JSONType, nullable=False),
            sa.Column("fsm_json", JSONType, nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        )

    if "messages" not in tables:
        op.create_table(
            "messages",
            sa.Column("id", PKInt, primary_key=True, autoincrement=True),
            sa.Column(
                "conversation_id",
                sa.String(255),
                sa.ForeignKey("conversations.id", ondelete="CASCADE"),
                nullable=False,
            ),
            sa.Column("sender", sa.String(16), nullable=False),
            sa.Column("content", sa.Text(), nullable=False),
            sa.Column("lang", sa.String(16), nullable=False, server_default="en"),
            sa.Column("dialect", sa.String(16), nullable=True),
            sa.Column("arabizi", sa.Boolean(), nullable=False, server_default=sa.text("false")),
            sa.Column("emotion", sa.String(32), nullable=False, server_default="neutral"),
            sa.Column("emotion_intensity", sa.Float(), nullable=False, server_default="0"),
            sa.Column("intent", sa.String(64), nullable=False, server_default="question"),
            sa.Column("kb_score", sa.Float(), nullable=False, server_default="0"),
            sa.Column("rag_sources", JSONType, nullable=True),
            sa.Column("escalated", sa.Boolean(), nullable=False, server_default=sa.text("false")),
            sa.Column("channel", sa.String(64), nullable=False, server_default="web"),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        )
    else:
        cols = _existing_columns("messages")
        for name, col in [
            ("content", sa.Column("content", sa.Text(), nullable=True)),
            ("lang", sa.Column("lang", sa.String(16), server_default="en")),
            ("dialect", sa.Column("dialect", sa.String(16), nullable=True)),
            ("arabizi", sa.Column("arabizi", sa.Boolean(), server_default=sa.text("false"))),
            ("emotion", sa.Column("emotion", sa.String(32), server_default="neutral")),
            ("emotion_intensity", sa.Column("emotion_intensity", sa.Float(), server_default="0")),
            ("intent", sa.Column("intent", sa.String(64), server_default="question")),
            ("kb_score", sa.Column("kb_score", sa.Float(), server_default="0")),
            ("rag_sources", sa.Column("rag_sources", JSONType, nullable=True)),
            ("escalated", sa.Column("escalated", sa.Boolean(), server_default=sa.text("false"))),
            ("channel", sa.Column("channel", sa.String(64), server_default="web")),
        ]:
            if name not in cols:
                op.add_column("messages", col)

    if "orders" not in tables:
        op.create_table(
            "orders",
            sa.Column("id", PKInt, primary_key=True, autoincrement=True),
            sa.Column("conversation_id", sa.String(255), nullable=False),
            sa.Column("service", sa.String(255), nullable=False),
            sa.Column("description", sa.Text(), nullable=True),
            sa.Column("budget", sa.String(255), nullable=True),
            sa.Column("deadline", sa.String(255), nullable=True),
            sa.Column("contact", sa.String(255), nullable=True),
            sa.Column("lang", sa.String(16), nullable=False, server_default="en"),
            sa.Column("channel", sa.String(64), nullable=False, server_default="web"),
            sa.Column("status", sa.String(32), nullable=False, server_default="new"),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        )
    else:
        cols = _existing_columns("orders")
        for name, col in [
            ("lang", sa.Column("lang", sa.String(16), server_default="en")),
            ("channel", sa.Column("channel", sa.String(64), server_default="web")),
        ]:
            if name not in cols:
                op.add_column("orders", col)

    if "escalations" not in tables:
        op.create_table(
            "escalations",
            sa.Column("id", PKInt, primary_key=True, autoincrement=True),
            sa.Column("conversation_id", sa.String(255), nullable=False),
            sa.Column("question", sa.Text(), nullable=False),
            sa.Column("preliminary_answer", sa.Text(), nullable=True),
            sa.Column("reason", sa.Text(), nullable=False),
            sa.Column("lang", sa.String(16), nullable=False, server_default="en"),
            sa.Column("channel", sa.String(64), nullable=False, server_default="web"),
            sa.Column("resolved", sa.Boolean(), nullable=False, server_default=sa.text("false")),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        )
    else:
        cols = _existing_columns("escalations")
        for name, col in [
            ("preliminary_answer", sa.Column("preliminary_answer", sa.Text(), nullable=True)),
            ("lang", sa.Column("lang", sa.String(16), server_default="en")),
            ("channel", sa.Column("channel", sa.String(64), server_default="web")),
        ]:
            if name not in cols:
                op.add_column("escalations", col)

    if "ratings" not in tables:
        op.create_table(
            "ratings",
            sa.Column("id", PKInt, primary_key=True, autoincrement=True),
            sa.Column("session_id", sa.String(255), unique=True, nullable=False),
            sa.Column("stars", sa.Integer(), nullable=False),
            sa.Column("comment", sa.Text(), nullable=True),
            sa.Column("points", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("badge", sa.String(64), nullable=False, server_default=""),
            sa.Column("lang", sa.String(16), nullable=False, server_default="en"),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        )

    if "leads" not in tables:
        op.create_table(
            "leads",
            sa.Column("id", PKInt, primary_key=True, autoincrement=True),
            sa.Column("conversation_id", sa.String(255), nullable=False),
            sa.Column("contact", sa.String(255), nullable=False),
            sa.Column("preferred_service", sa.String(255), nullable=True),
            sa.Column("business_type", sa.String(128), nullable=True),
            sa.Column("company_size", sa.String(64), nullable=True),
            sa.Column("urgency_level", sa.String(32), nullable=False, server_default="normal"),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        )

    if "service_inquiries" not in tables:
        op.create_table(
            "service_inquiries",
            sa.Column("id", PKInt, primary_key=True, autoincrement=True),
            sa.Column("conversation_id", sa.String(255), nullable=False),
            sa.Column("user_contact", sa.String(255), nullable=True),
            sa.Column("service_type", sa.String(255), nullable=False),
            sa.Column("business_type", sa.String(128), nullable=True),
            sa.Column("details", sa.Text(), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        )

    if "pricing_requests" not in tables:
        op.create_table(
            "pricing_requests",
            sa.Column("id", PKInt, primary_key=True, autoincrement=True),
            sa.Column("conversation_id", sa.String(255), nullable=False),
            sa.Column("service_type", sa.String(128), nullable=False, server_default="inquiry"),
            sa.Column("price_range_provided", sa.String(255), nullable=True),
            sa.Column("user_budget", sa.String(128), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        )

    if "emails" not in tables:
        op.create_table(
            "emails",
            sa.Column("id", PKInt, primary_key=True, autoincrement=True),
            sa.Column("type", sa.String(64), nullable=False, server_default="order"),
            sa.Column("subject", sa.String(512), nullable=False, server_default=""),
            sa.Column("body", sa.Text(), nullable=False, server_default=""),
            sa.Column("recipient", sa.String(255), nullable=False, server_default=""),
            sa.Column("status", sa.String(32), nullable=False, server_default="pending"),
            sa.Column("error", sa.Text(), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        )

    if "kb_documents" not in tables:
        op.create_table(
            "kb_documents",
            sa.Column("doc_id", sa.String(255), primary_key=True),
            sa.Column("source_file", sa.String(255), nullable=False),
            sa.Column("category", sa.String(64), nullable=False),
            sa.Column("content_hash", sa.String(128), nullable=False),
            sa.Column("chunk_count", sa.Integer(), nullable=False, server_default="1"),
            sa.Column("version", sa.Integer(), nullable=False, server_default="1"),
            sa.Column("synced_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        )


def downgrade() -> None:
    # Additive-only safety: do not drop existing production tables in downgrade
    op.drop_table("kb_documents")
    op.drop_table("conversation_memory")
