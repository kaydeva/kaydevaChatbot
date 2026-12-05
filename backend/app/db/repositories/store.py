"""Async SQLAlchemy 2.0 Repository Layer for Kaydeva Chatbot & Executive Analytics."""

from __future__ import annotations

from collections import Counter
from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy import desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import (
    Conversation,
    ConversationMemory,
    EmailLog,
    Escalation,
    Lead,
    Message,
    Order,
    PricingRequest,
    Rating,
    ServiceInquiry,
    utcnow,
)
from app.services.reasoning.memory import SessionMemory, default_discourse, default_fsm, default_profile


class KaydevaRepository:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    # ─── CONVERSATIONS & PERSISTENT MEMORY ────────────────────────────

    async def get_or_create_conversation(
        self, conversation_id: str, channel: str = "web", lang: str = "en"
    ) -> Conversation:
        conv = await self.session.get(Conversation, conversation_id)
        if conv is None:
            conv = Conversation(
                id=conversation_id,
                channel=channel or "web",
                language=lang or "en",
                main_intent="other",
                total_messages=0,
                started_at=utcnow(),
                created_at=utcnow(),
            )
            self.session.add(conv)
            await self.session.flush()
        return conv

    async def load_memory(self, conversation_id: str) -> SessionMemory:
        row = await self.session.get(ConversationMemory, conversation_id)
        if row is None:
            return SessionMemory(
                conversation_id=conversation_id,
                profile=default_profile(),
                discourse=default_discourse(),
                fsm=default_fsm(),
            )
        return SessionMemory.from_dicts(
            conversation_id,
            row.profile_json,
            row.discourse_json,
            row.fsm_json,
        )

    async def save_memory(self, memory: SessionMemory) -> None:
        row = await self.session.get(ConversationMemory, memory.conversation_id)
        if row is None:
            row = ConversationMemory(
                conversation_id=memory.conversation_id,
                profile_json=dict(memory.profile),
                discourse_json=dict(memory.discourse),
                fsm_json=dict(memory.fsm),
                updated_at=utcnow(),
            )
            self.session.add(row)
        else:
            row.profile_json = dict(memory.profile)
            row.discourse_json = dict(memory.discourse)
            row.fsm_json = dict(memory.fsm)
            row.updated_at = utcnow()
        await self.session.flush()

    # ─── MESSAGES ─────────────────────────────────────────────────────

    async def add_message(
        self,
        conversation_id: str,
        *,
        sender: str,
        content: str,
        lang: str = "en",
        dialect: str | None = None,
        arabizi: bool = False,
        emotion: str = "neutral",
        emotion_intensity: float = 0.0,
        intent: str = "question",
        kb_score: float = 0.0,
        rag_sources: list[dict[str, Any]] | None = None,
        escalated: bool = False,
        channel: str = "web",
    ) -> Message:
        conv = await self.get_or_create_conversation(conversation_id, channel=channel, lang=lang)
        msg = Message(
            conversation_id=conversation_id,
            sender="user" if sender == "user" else "agent",
            content=content,
            lang=lang or "en",
            dialect=dialect,
            arabizi=arabizi,
            emotion=emotion or "neutral",
            emotion_intensity=float(emotion_intensity or 0.0),
            intent=intent or "question",
            kb_score=float(kb_score or 0.0),
            rag_sources=rag_sources,
            escalated=bool(escalated),
            channel=channel or "web",
            created_at=utcnow(),
        )
        self.session.add(msg)
        conv.total_messages = (conv.total_messages or 0) + 1
        conv.language = lang or conv.language
        conv.ended_at = utcnow()
        if intent == "pricing":
            conv.main_intent = "pricing"
        elif intent and "order" in intent:
            conv.main_intent = "order"
        elif intent in ("consultation", "help_me_think"):
            conv.main_intent = "idea"
        elif conv.main_intent == "other" and intent not in ("greeting", "howareyou", "thankyou"):
            conv.main_intent = "service"
        if escalated:
            conv.success = False
        await self.session.flush()
        return msg

    async def get_recent_messages(self, conversation_id: str, limit: int = 8) -> list[dict[str, str]]:
        """Return the last N messages of a conversation in chronological order for multi-turn LLM context."""
        res = await self.session.execute(
            select(Message)
            .where(Message.conversation_id == conversation_id)
            .order_by(desc(Message.id))
            .limit(limit)
        )
        rows = list(reversed(res.scalars().all()))
        return [
            {"role": "user" if r.sender == "user" else "assistant", "content": (r.content or "")[:600]}
            for r in rows
            if r.content
        ]

    async def get_recent_messages(self, conversation_id: str, limit: int = 8) -> list[Message]:
        stmt = (
            select(Message)
            .where(Message.conversation_id == conversation_id)
            .order_by(desc(Message.id))
            .limit(limit)
        )
        rows = list((await self.session.execute(stmt)).scalars().all())
        rows.reverse()
        return rows

    # ─── ORDERS ───────────────────────────────────────────────────────

    async def create_order(
        self,
        conversation_id: str,
        *,
        service_title: str,
        description: str = "",
        budget: str | None = None,
        deadline: str | None = None,
        contact: str | None = None,
        lang: str = "en",
        channel: str = "web",
    ) -> Order:
        conv = await self.get_or_create_conversation(conversation_id, channel=channel, lang=lang)
        order = Order(
            conversation_id=conversation_id,
            service=service_title or "Custom Solution",
            description=description or "",
            budget=budget,
            deadline=deadline,
            contact=contact,
            lang=lang or "en",
            channel=channel or "web",
            status="new",
            created_at=utcnow(),
        )
        self.session.add(order)
        conv.main_intent = "order"
        conv.converted_to_order = True
        conv.success = True
        conv.summary = (
            f"Order created for {service_title}. Deadline: {deadline or 'N/A'}. "
            f"Contact: {contact or 'N/A'}. Budget: {budget or 'N/A'}."
        )
        conv.ended_at = utcnow()
        await self.session.flush()
        return order

    async def list_orders(self, conversation_id: str | None = None) -> list[Order]:
        stmt = select(Order).order_by(desc(Order.created_at))
        if conversation_id:
            stmt = stmt.where(Order.conversation_id == conversation_id)
        return list((await self.session.execute(stmt)).scalars().all())

    async def update_order_status(self, order_id: int, status: str) -> Order | None:
        order = await self.session.get(Order, order_id)
        if order:
            order.status = status
            await self.session.flush()
        return order

    # ─── ESCALATIONS ──────────────────────────────────────────────────

    async def create_escalation(
        self,
        conversation_id: str,
        *,
        question: str,
        preliminary_answer: str | None = None,
        reason: str = "Requires human follow-up from Kathy.",
        lang: str = "en",
        channel: str = "web",
    ) -> Escalation:
        esc = Escalation(
            conversation_id=conversation_id,
            question=question,
            preliminary_answer=preliminary_answer,
            reason=reason,
            lang=lang or "en",
            channel=channel or "web",
            resolved=False,
            created_at=utcnow(),
        )
        self.session.add(esc)
        await self.session.flush()
        return esc

    async def list_escalations(self, conversation_id: str | None = None) -> list[Escalation]:
        stmt = select(Escalation).order_by(desc(Escalation.created_at))
        if conversation_id:
            stmt = stmt.where(Escalation.conversation_id == conversation_id)
        return list((await self.session.execute(stmt)).scalars().all())

    async def resolve_escalation(self, escalation_id: int, resolved: bool = True) -> Escalation | None:
        esc = await self.session.get(Escalation, escalation_id)
        if esc:
            esc.resolved = resolved
            await self.session.flush()
        return esc

    # ─── RATINGS (Exact gamification formula parity) ──────────────────

    async def save_rating(
        self, session_id: str, *, stars: int, comment: str | None = None, lang: str = "en"
    ) -> tuple[int, str]:
        stars = max(1, min(5, int(stars)))
        points = stars * 10 + (10 if (comment and comment.strip()) else 0)
        if points >= 90:
            badge = "Diamond Ally 💎"
        elif points >= 60:
            badge = "Gold Voice 🥇"
        elif points >= 30:
            badge = "Silver Chat 🥈"
        else:
            badge = "Rising Star 🥉"

        stmt = select(Rating).where(Rating.session_id == session_id)
        existing = (await self.session.execute(stmt)).scalar_one_or_none()
        if existing:
            existing.stars = stars
            existing.comment = comment
            existing.points = points
            existing.badge = badge
            existing.lang = lang or "en"
        else:
            self.session.add(
                Rating(
                    session_id=session_id,
                    stars=stars,
                    comment=comment,
                    points=points,
                    badge=badge,
                    lang=lang or "en",
                    created_at=utcnow(),
                )
            )

        conv = await self.session.get(Conversation, session_id)
        if conv:
            conv.rating = stars
            conv.summary = (
                f'User rated {stars}/5 stars with comment: "{comment}"'
                if comment
                else f"User rated {stars}/5 stars."
            )
            conv.ended_at = utcnow()
        await self.session.flush()
        return points, badge

    async def list_ratings(self) -> list[Rating]:
        stmt = select(Rating).order_by(desc(Rating.created_at))
        return list((await self.session.execute(stmt)).scalars().all())

    # ─── LEADS, INQUIRIES, PRICING & EMAIL OUTBOX ─────────────────────

    async def save_lead(
        self,
        conversation_id: str,
        *,
        contact: str,
        preferred_service: str | None = None,
        business_type: str | None = None,
        company_size: str | None = None,
        urgency_level: str = "normal",
    ) -> Lead:
        lead = Lead(
            conversation_id=conversation_id,
            contact=contact,
            preferred_service=preferred_service,
            business_type=business_type,
            company_size=company_size,
            urgency_level=urgency_level,
            created_at=utcnow(),
        )
        self.session.add(lead)
        await self.session.flush()
        return lead

    async def save_service_inquiry(
        self,
        conversation_id: str,
        *,
        service_type: str,
        user_contact: str | None = None,
        business_type: str | None = None,
        details: str | None = None,
    ) -> ServiceInquiry:
        inq = ServiceInquiry(
            conversation_id=conversation_id,
            user_contact=user_contact,
            service_type=service_type,
            business_type=business_type,
            details=details,
            created_at=utcnow(),
        )
        self.session.add(inq)
        await self.session.flush()
        return inq

    async def save_pricing_request(
        self,
        conversation_id: str,
        *,
        service_type: str = "inquiry",
        price_range_provided: str | None = None,
        user_budget: str | None = None,
    ) -> PricingRequest:
        pr = PricingRequest(
            conversation_id=conversation_id,
            service_type=service_type,
            price_range_provided=price_range_provided,
            user_budget=user_budget,
            created_at=utcnow(),
        )
        self.session.add(pr)
        await self.session.flush()
        return pr

    async def log_email(
        self,
        *,
        email_type: str,
        subject: str,
        body: str,
        recipient: str,
        status: str = "pending",
        error: str | None = None,
    ) -> EmailLog:
        row = EmailLog(
            type=email_type,
            subject=subject,
            body=body,
            recipient=recipient,
            status=status,
            error=error,
            created_at=utcnow(),
        )
        self.session.add(row)
        await self.session.flush()
        return row

    # ─── ANALYTICS & CONTACTS (100% Dashboard API Contract Parity) ────

    async def get_session_stats(self) -> dict[str, Any]:
        chats = int((await self.session.execute(select(func.count(Conversation.id)))).scalar() or 0)
        messages = int((await self.session.execute(select(func.count(Message.id)))).scalar() or 0)
        orders = int((await self.session.execute(select(func.count(Order.id)))).scalar() or 0)
        escalations = int((await self.session.execute(select(func.count(Escalation.id)))).scalar() or 0)
        avg_rating_raw = (await self.session.execute(select(func.avg(Rating.stars)))).scalar()
        avg_rating = round(float(avg_rating_raw), 1) if avg_rating_raw is not None else 0
        conversion_rate = f"{(orders / chats) * 100:.1f}" if chats > 0 else "0"
        return {
            "chats": chats,
            "messages": messages,
            "orders": orders,
            "escalations": escalations,
            "avgRating": avg_rating,
            "conversionRate": conversion_rate,
        }

    async def get_top_questions(self, limit: int = 10) -> list[dict[str, Any]]:
        stmt = (
            select(Message.content, Message.lang, func.count(Message.id).label("freq"))
            .where(Message.sender == "user")
            .group_by(Message.content, Message.lang)
            .order_by(desc("freq"))
            .limit(limit)
        )
        rows = (await self.session.execute(stmt)).all()
        return [{"content": r[0], "lang": r[1] or "en", "freq": int(r[2])} for r in rows]

    async def get_contacts(self) -> list[dict[str, Any]]:
        contact_map: dict[str, dict[str, Any]] = {}

        orders = (
            await self.session.execute(
                select(Order).where(Order.contact.is_not(None)).order_by(desc(Order.created_at))
            )
        ).scalars().all()
        for o in orders:
            if o.contact and o.conversation_id not in contact_map:
                contact_map[o.conversation_id] = {
                    "session_id": o.conversation_id,
                    "contact": o.contact,
                    "source": "order",
                    "service": o.service or "-",
                    "lang": o.lang or "en",
                    "created_at": o.created_at.isoformat() if o.created_at else "",
                }

        leads = (await self.session.execute(select(Lead).order_by(desc(Lead.created_at)))).scalars().all()
        for lead in leads:
            if lead.contact and lead.conversation_id not in contact_map:
                contact_map[lead.conversation_id] = {
                    "session_id": lead.conversation_id,
                    "contact": lead.contact,
                    "source": "consultation",
                    "service": lead.preferred_service or "-",
                    "lang": "en",
                    "created_at": lead.created_at.isoformat() if lead.created_at else "",
                }

        return sorted(contact_map.values(), key=lambda x: x["created_at"], reverse=True)

    async def get_advanced_analytics(self) -> dict[str, Any]:
        """Exact 23-key JSON contract consumed by dashboard/js/dashboard.js."""
        convs = (await self.session.execute(select(Conversation))).scalars().all()
        msgs = (await self.session.execute(select(Message))).scalars().all()
        orders = (await self.session.execute(select(Order))).scalars().all()
        escs = (await self.session.execute(select(Escalation))).scalars().all()
        ratings = (await self.session.execute(select(Rating))).scalars().all()

        lang_dist = dict(Counter((c.language or "en") for c in convs))
        intent_dist = dict(Counter((c.main_intent or "other") for c in convs))
        emotion_dist = dict(Counter((m.emotion or "neutral") for m in msgs if m.sender == "user"))
        service_dist = dict(Counter((o.service or "Unknown") for o in orders))
        order_status_dist = dict(Counter((o.status or "new") for o in orders))
        channel_dist = dict(Counter((o.channel or "web") for o in orders))
        esc_lang_dist = dict(Counter((e.lang or "en") for e in escs))
        msg_intent_dist = dict(Counter((m.intent or "question") for m in msgs if m.sender == "user"))

        total_conv = len(convs)
        total_esc = len(escs)
        resolved_esc = sum(1 for e in escs if e.resolved)
        esc_resolution_rate = f"{(resolved_esc / total_esc) * 100:.1f}" if total_esc > 0 else "0"
        success_conv = sum(1 for c in convs if c.success)
        bot_success_rate = f"{(success_conv / total_conv) * 100:.1f}" if total_conv > 0 else "0"
        converted_conv = sum(1 for c in convs if c.converted_to_order)
        conversion_rate = f"{(converted_conv / total_conv) * 100:.1f}" if total_conv > 0 else "0"
        total_conv_msgs = sum((c.total_messages or 0) for c in convs)
        avg_msgs_per_conv = f"{total_conv_msgs / total_conv:.1f}" if total_conv > 0 else "0"

        rating_dist = {1: 0, 2: 0, 3: 0, 4: 0, 5: 0}
        badge_dist: Counter[str] = Counter()
        for r in ratings:
            if 1 <= (r.stars or 0) <= 5:
                rating_dist[r.stars] += 1
            if r.badge:
                badge_dist[r.badge] += 1

        kb_scores = [m.kb_score for m in msgs if (m.kb_score or 0) > 0]
        avg_kb_score = f"{sum(kb_scores) / len(kb_scores):.2f}" if kb_scores else "0"

        today = datetime.now(timezone.utc).date()
        days = [(today - timedelta(days=i)).isoformat() for i in range(29, -1, -1)]
        chats_by_day = {d: 0 for d in days}
        orders_by_day = {d: 0 for d in days}
        msgs_by_day = {d: 0 for d in days}

        for c in convs:
            if c.created_at:
                d = c.created_at.date().isoformat()
                if d in chats_by_day:
                    chats_by_day[d] += 1
        for o in orders:
            if o.created_at:
                d = o.created_at.date().isoformat()
                if d in orders_by_day:
                    orders_by_day[d] += 1
        for m in msgs:
            if m.created_at:
                d = m.created_at.date().isoformat()
                if d in msgs_by_day:
                    msgs_by_day[d] += 1

        return {
            "langDist": lang_dist,
            "intentDist": intent_dist,
            "emotionDist": emotion_dist,
            "serviceDist": service_dist,
            "orderStatusDist": order_status_dist,
            "channelDist": channel_dist,
            "escResolutionRate": esc_resolution_rate,
            "botSuccessRate": bot_success_rate,
            "conversionRate": conversion_rate,
            "avgMsgsPerConv": avg_msgs_per_conv,
            "ratingDist": rating_dist,
            "badgeDist": dict(badge_dist),
            "chatsByDay": chats_by_day,
            "ordersByDay": orders_by_day,
            "msgsByDay": msgs_by_day,
            "escLangDist": esc_lang_dist,
            "msgIntentDist": msg_intent_dist,
            "avgKbScore": avg_kb_score,
            "totalConv": total_conv,
            "totalMsgs": len(msgs),
            "totalOrders": len(orders),
            "totalEsc": total_esc,
            "totalRatings": len(ratings),
        }
