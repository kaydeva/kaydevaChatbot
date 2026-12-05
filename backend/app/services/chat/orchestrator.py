"""Unified Conversational Orchestrator — NLP, All-Language Spell Correction, Native House-Style Arabizi,
Persistent Memory, Reasoning, Qdrant Hybrid RAG, Order FSM & Consultation.
"""

from __future__ import annotations

import re
from datetime import datetime, timezone
from typing import Any

from fastapi import BackgroundTasks
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.db.repositories.store import KaydevaRepository
from app.services.chat.composer import compose_rag_consultant_answer
from app.services.chat.intent_router import (
    HELP_ME_THINK_RE,
    RATING_RE,
    THANK_YOU_RE,
    detect_intent,
    detect_order_service_type,
    is_negative_response,
    is_positive_response,
    is_pricing_query,
)
from app.services.chat.order_flow import (
    advance_order_flow,
    detect_website_subtype,
    format_order_confirmation,
    looks_like_question,
    order_start_message,
    order_step_reprompt,
)
from app.services.chat.templates import (
    CONTACT_KATHY_REPLIES,
    CREATIVITY_REPLIES,
    GREETING_HOWAREYOU_REPLIES,
    GREETING_REPLIES,
    HELP_ME_THINK_REPLIES,
    HOWAREYOU_REPLIES,
    SERVICES_OVERVIEW,
    THANKYOU_REPLIES,
    WHO_IS_KAYDEVA,
    get_suggestions,
    pick_lang,
)
from app.services.consultation.catalogs import get_service_name
from app.services.consultation.engine import run_consultation_engine
from app.services.llm.optional_provider import OptionalLLMProvider
from app.services.nlp.arabizi import arabizi_transliterate
from app.services.nlp.emotion import analyze_emotion
from app.services.nlp.language import detect_lang
from app.services.nlp.spell_corrector import correct_and_normalize_input
from app.services.nlp.typo import TypoCorrection, format_typo_prompt
from app.services.notifications.mailer import (
    build_consultation_email_body,
    build_escalation_email_body,
    build_order_email_body,
    dispatch_email_and_log,
)
from app.services.rag.retriever import ContextualRAGRetriever
from app.services.reasoning.discourse import resolve_discourse_and_references
from app.services.reasoning.gap_handler import generate_smart_gap_followup
from app.services.reasoning.memory import default_fsm
from app.services.reasoning.profiler import update_profile_from_message

_ARABIC_CHAR_RE = re.compile(r"[\u0600-\u06FF]")


class ChatOrchestrator:
    def __init__(
        self,
        retriever: ContextualRAGRetriever | None = None,
        optional_llm: OptionalLLMProvider | None = None,
    ) -> None:
        self.retriever = retriever or ContextualRAGRetriever()
        self.optional_llm = optional_llm or OptionalLLMProvider()

    async def handle_message(
        self,
        db: AsyncSession,
        *,
        session_id: str,
        text: str,
        channel: str = "web",
        lang_hint: str | None = None,
        background_tasks: BackgroundTasks | None = None,
    ) -> dict[str, Any]:
        settings = get_settings()
        repo = KaydevaRepository(db)

        # 1. Language, Dialect, Arabizi & All-Language Misspelling Pre-Processing
        ld = detect_lang(text)
        lang = ld.lang or lang_hint or "en"
        dialect = ld.dialect
        arabizi = ld.arabizi
        reply_lang = "ar-LATN" if arabizi else lang

        # Silently normalize misspellings in ALL languages BEFORE profiling/intent/RAG!
        spell_res = correct_and_normalize_input(text, lang=lang, arabizi=arabizi)
        clean_text = spell_res.corrected_text
        emotion = analyze_emotion(clean_text, lang, arabizi=arabizi)

        # 2. Load Persistent Conversation Memory (Profile + Discourse + FSM) from PostgreSQL
        await repo.get_or_create_conversation(session_id, channel=channel, lang=lang)
        memory = await repo.load_memory(session_id)

        # Extract & merge cumulative facts from the spell-corrected user message
        update_profile_from_message(memory.profile, clean_text, lang, arabizi=arabizi)

        # Persist original user message for full auditability
        await repo.add_message(
            session_id,
            sender="user",
            content=text,
            lang=lang,
            dialect=dialect,
            arabizi=arabizi,
            emotion=emotion.label,
            emotion_intensity=emotion.intensity,
            intent="pending",
            channel=channel,
        )
        recent_messages = await repo.get_recent_messages(session_id, limit=8)

        replies: list[dict[str, Any]] = []

        def _schedule_email(email_type: str, subject: str, body: str) -> None:
            if background_tasks is not None:
                background_tasks.add_task(
                    dispatch_email_and_log,
                    email_type=email_type,
                    subject=subject,
                    body=body,
                    recipient=settings.owner_email,
                )

        def _finalize(payload: dict[str, Any]) -> dict[str, Any]:
            if payload.get("replies"):
                for r in payload["replies"]:
                    if r.get("text"):
                        # Only apply emergency Arabizi fallback if unexpected Arabic script ever appears in an Arabizi reply
                        if arabizi and _ARABIC_CHAR_RE.search(r["text"]):
                            r["text"] = arabizi_transliterate(r["text"])
                        # Remove all markdown bold asterisks (**) from answers for clean chat display
                        r["text"] = re.sub(r"\*\*(.+?)\*\*", r"\1", r["text"]).replace("**", "")
            return payload

        async def _finish(
            *,
            reply_text: str,
            intent_name: str,
            reply_emotion: str = "happy",
            kb_score: float = 1.0,
            rag_sources: list[dict[str, Any]] | None = None,
            escalated: bool = False,
            include_suggestions: bool = False,
            flow_reset: bool = True,
            finished: bool | None = None,
            out_lang: str | None = None,
            out_reply_lang: str | None = None,
        ) -> dict[str, Any]:
            final_lang = out_lang or lang
            sugg_lang = out_reply_lang or reply_lang
            replies.append({"type": "text", "text": reply_text})
            if include_suggestions:
                replies.append({"type": "suggestions", "text": "What next?", "suggestions": get_suggestions(sugg_lang)})

            await repo.add_message(
                session_id,
                sender="agent",
                content=reply_text,
                lang=final_lang,
                dialect=dialect,
                arabizi=arabizi,
                emotion=reply_emotion,
                intent=intent_name,
                kb_score=kb_score,
                rag_sources=rag_sources,
                escalated=escalated,
                channel=channel,
            )
            await repo.save_memory(memory)
            await db.commit()

            resp: dict[str, Any] = {"replies": replies, "lang": final_lang, "flowReset": flow_reset}
            if finished is not None:
                resp["finished"] = finished
            return _finalize(resp)

        # ─── 3. ACTIVE ORDER FLOW CONTINUATION (PostgreSQL-Persisted FSM) ───
        order_state = memory.fsm["order"]
        if order_state.get("step", "idle") != "idle":
            switching_away = bool(
                HELP_ME_THINK_RE.search(clean_text)
                or THANK_YOU_RE.search(clean_text)
                or re.search(r"\b(?:cancel\s+order|stop\s+order|contact\s+kathy|talk\s+to\s+kathy)\b", clean_text, re.I)
            )
            if switching_away:
                memory.fsm["order"] = default_fsm()["order"]
            else:
                order_lang = order_state.get("lang") or lang
                order_reply_lang = order_state.get("reply_lang") or ("ar-LATN" if arabizi else order_lang)
                active_svc = order_state.get("service_type") or "unknown"

                # Mid-order question interception -> Service-Specific Qdrant Retrieval!
                if looks_like_question(clean_text):
                    retrieval = await self.retriever.retrieve(
                        clean_text,
                        lang=order_reply_lang,
                        arabizi=(order_reply_lang == "ar-LATN"),
                        active_service=active_svc,
                        profile_verticals=memory.profile.get("business_types"),
                        company_size_tier=memory.profile.get("company_size_tier"),
                        intent="pricing" if is_pricing_query(clean_text, arabizi) else "question",
                    )
                    resolved = resolve_discourse_and_references(clean_text, memory.profile, memory.discourse, order_reply_lang)
                    composed = compose_rag_consultant_answer(
                        user_query=clean_text,
                        lang=order_reply_lang,
                        intent="question",
                        retrieval=retrieval,
                        profile=memory.profile,
                        discourse=memory.discourse,
                        resolved=resolved,
                        empathy_prefix=emotion.empathy_prefix,
                    )
                    reprompt = order_step_reprompt(order_state["step"], active_svc, order_reply_lang)
                    return await _finish(
                        reply_text=f"{composed.text}{reprompt}",
                        intent_name="answer_in_order_flow",
                        reply_emotion=emotion.label,
                        kb_score=composed.kb_score,
                        rag_sources=composed.sources,
                        flow_reset=False,
                        out_lang=order_lang,
                        out_reply_lang=order_reply_lang,
                    )

                # Mid-order service switching
                has_switch_verb = bool(
                    re.search(r"\b(?:want|need|switch\s+to|order|build|instead|baddi|bade|badde|أريد|بدي|أبي)\b", clean_text, re.I)
                )
                detected_new = detect_order_service_type(clean_text) if has_switch_verb else "unknown"
                if detected_new != "unknown" and detected_new != active_svc:
                    old_name = get_service_name(active_svc, order_reply_lang)
                    new_name = get_service_name(detected_new, order_reply_lang)
                    order_state["step"] = "asking_title"
                    order_state["service_type"] = detected_new
                    order_state["collected"] = {}
                    if detected_new == "website":
                        wtype = detect_website_subtype(clean_text)
                        if wtype:
                            order_state["collected"]["websiteType"] = wtype
                    memory.fsm["service_context"] = {
                        "service_type": detected_new,
                        "since": datetime.now(timezone.utc).isoformat(),
                    }
                    switch_text = pick_lang(
                        {
                            "en": f"No problem! I'll switch you from {old_name} to **{new_name}**. 🚀\n\nWhat's the name or main purpose of your {new_name}?",
                            "ar": f"لا مشكلة! انتقلنا من {old_name} إلى **{new_name}**. 🚀\n\nما اسم أو غرض {new_name}؟",
                            "ar-LB": f"ولا يهمك! حولنا من {old_name} لـ **{new_name}**. 🚀\n\nشو اسم أو هدف الـ {new_name}؟",
                            "ar-KH": f"ما في مشكلة! انتقلنا من {old_name} إلى **{new_name}**. 🚀\n\nوش اسم أو هدف المشروع؟",
                            "ar-LATN": f"Wala yhemmak! 7awwalna men {old_name} la **{new_name}**. 🚀\n\nShu esem aw hadaf el {new_name}?",
                            "fr": f"Pas de souci ! Passons de {old_name} à **{new_name}**. 🚀\n\nQuel est le nom ou l'objectif de votre {new_name} ?",
                            "de": f"Kein Problem! Wir wechseln von {old_name} zu **{new_name}**. 🚀\n\nWie lautet der Name oder Zweck Ihres {new_name}?",
                        },
                        order_reply_lang,
                    )
                    return await _finish(
                        reply_text=switch_text,
                        intent_name="order_switch_service",
                        flow_reset=False,
                        out_lang=order_lang,
                        out_reply_lang=order_reply_lang,
                    )

                step_outcome = advance_order_flow(order_state, text, order_reply_lang)
                if step_outcome.finished:
                    c = order_state.get("collected") or {}
                    order_row = await repo.create_order(
                        session_id,
                        service_title=c.get("title") or get_service_name(active_svc, order_reply_lang),
                        description=c.get("desc") or "",
                        budget=c.get("budget"),
                        deadline=c.get("deadline"),
                        contact=c.get("contact"),
                        lang=order_lang,
                        channel=channel,
                    )
                    if c.get("contact"):
                        await repo.save_lead(
                            session_id,
                            contact=c["contact"],
                            preferred_service=order_row.service,
                            business_type=(memory.profile.get("business_types") or [None])[0],
                            company_size=str(memory.profile.get("employees") or memory.profile.get("company_size_tier") or ""),
                            urgency_level=memory.profile.get("urgency", "normal"),
                        )
                    _schedule_email(
                        "new_order",
                        f"New Order Received: {order_row.service}",
                        build_order_email_body(
                            {
                                "service_title": order_row.service,
                                "description": order_row.description,
                                "budget": order_row.budget,
                                "deadline": order_row.deadline,
                                "contact": order_row.contact,
                                "lang": order_lang,
                                "channel": channel,
                                "status": order_row.status,
                                "created_at": order_row.created_at.isoformat(),
                            }
                        ),
                    )
                    confirm_text = format_order_confirmation(order_state, order_reply_lang)
                    memory.fsm["order"] = default_fsm()["order"]
                    return await _finish(
                        reply_text=confirm_text,
                        intent_name="order_confirmed",
                        include_suggestions=True,
                        flow_reset=True,
                        finished=True,
                        out_lang=order_lang,
                        out_reply_lang=order_reply_lang,
                    )

                return await _finish(
                    reply_text=step_outcome.reply_text or "",
                    intent_name="order_step",
                    flow_reset=False,
                    finished=False,
                    out_lang=order_lang,
                    out_reply_lang=order_reply_lang,
                )

        # ─── 4. INLINE STAR RATING ───────────────────────────────────
        rating_match = RATING_RE.match(text)
        if rating_match:
            stars = int(rating_match.group(1))
            comment = rating_match.group(2).strip() if rating_match.group(2) else None
            _, badge = await repo.save_rating(session_id, stars=stars, comment=comment, lang=lang)
            rating_reply = pick_lang(
                {
                    "en": f'{emotion.empathy_prefix}Thank you for your ⭐ {stars}/5 rating! You earned the "{badge}" badge!\nYour feedback means a lot to us!',
                    "ar": f'{emotion.empathy_prefix}شكراً جزيلاً لتقييمك ⭐ {stars}/5! حصلت على وسام "{badge}"!',
                    "ar-LB": f'{emotion.empathy_prefix}يسلمو كتير ع تقييمك ⭐ {stars}/5! أخذت باج "{badge}"!',
                    "ar-KH": f'{emotion.empathy_prefix}مشكور وايد على التقييم ⭐ {stars}/5! حصلت على شارة "{badge}"!',
                    "ar-LATN": f'{emotion.empathy_prefix}Shukran ktir 3a ta2yimak ⭐ {stars}/5! Rbe7et badge "{badge}"! Rayak byhemna ktir 💛',
                    "fr": f'{emotion.empathy_prefix}Merci pour votre note ⭐ {stars}/5 ! Badge obtenu : "{badge}" !',
                    "de": f'{emotion.empathy_prefix}Vielen Dank für Ihre Bewertung ⭐ {stars}/5! Abzeichen: "{badge}"!',
                },
                reply_lang,
            )
            return await _finish(reply_text=rating_reply, intent_name="rating")

        # ─── 5. NON-BLOCKING TYPO HINT (shown in local-only mode; LLM handles typos natively without extra bubble!) ───
        if not self.optional_llm.is_enabled:
            surfaced_typos = [
                TypoCorrection(typed=o, correct=c)
                for o, c in spell_res.corrections
                if len(o) >= 4 and o.lower() != c.lower()
            ]
            if surfaced_typos:
                replies.append({"type": "text", "text": format_typo_prompt(surfaced_typos, lang, arabizi=arabizi)})

        # ─── 6. ACTIVE CONSULTATION MULTI-TURN CONTINUATION ──────────
        consult_state = memory.fsm["consultation"]
        if consult_state.get("step") == "collecting_details":
            msgs = list(consult_state.get("collected_messages") or [])
            msgs.append(clean_text)
            combined = " ".join(msgs)
            consult_res = run_consultation_engine(memory.profile, reply_lang)
            if consult_res.needs_more_info:
                consult_state["collected_messages"] = msgs
                return await _finish(
                    reply_text=generate_smart_gap_followup(memory.profile, reply_lang),
                    intent_name="consultation_discovery",
                    flow_reset=False,
                )

            memory.discourse["last_recommendations"] = [
                {"rank": r.rank, "service": r.service, "label": r.label, "price_range": r.price_range}
                for r in consult_res.recommendations
            ]
            if consult_res.recommendations:
                memory.discourse["active_entity"] = consult_res.recommendations[0].service
            consult_state["step"] = "collecting_contact"
            consult_state["original_message"] = combined
            consult_state["analysis"] = {
                "business_types": consult_res.business_types,
                "problems": consult_res.problems,
                "services": consult_res.services,
                "service_names": consult_res.service_names,
                "analysis_text": consult_res.analysis_text,
            }
            _schedule_email(
                "consultation",
                f"📋 New Consultation: {(consult_res.service_names or ['General'])[0]}",
                build_consultation_email_body(
                    {
                        "original_message": combined,
                        "business_types": consult_res.business_types,
                        "employees": memory.profile.get("employees"),
                        "problems": consult_res.problems,
                        "service_names": consult_res.service_names,
                        "contact": None,
                        "lang": lang,
                        "channel": channel,
                        "analysis_text": consult_res.analysis_text,
                        "phase": "analysis",
                    }
                ),
            )
            contact_ask = pick_lang(
                {
                    "en": '\n\nWant Kathy to personally help you build this? Share your contact info (email / phone / WhatsApp) — or type "skip" to keep exploring with me!',
                    "ar": "\n\nهل تود أن تساعدك Kathy شخصياً في التنفيذ؟ شاركنا الإيميل أو الواتساب — أو اكتب «تخطي» لنكمل الاستكشاف معاً!",
                    "ar-LB": '\n\nبدك Kathy تحكيك شخصياً لننفذ هالشي؟ اترك إيميلك أو الواتساب — أو اكتب "skip" لنكمل سوا!',
                    "ar-KH": "\n\nتحب تتواصل معك Kathy للتنفيذ؟ اترك الإيميل أو الواتساب — أو اكتب «تخطي»!",
                    "ar-LATN": '\n\nBaddak Kathy te7kik sha5siyan la nenaffez hal mashrou3? Etrok email-ak aw ra2em WhatsApp — aw ektob "skip" la nkammel sawa!',
                    "fr": '\n\nVoulez-vous que Kathy vous accompagne personnellement ? Partagez vos coordonnées — ou tapez « skip » !',
                    "de": '\n\nMöchten Sie, dass Kathy Sie persönlich unterstützt? Teilen Sie Ihre Kontaktdaten — oder tippen Sie „skip“!',
                },
                reply_lang,
            )
            return await _finish(
                reply_text=f"{consult_res.analysis_text}{contact_ask}",
                intent_name="consultation",
                reply_emotion="helpful",
            )

        if consult_state.get("step") == "collecting_contact":
            cleaned = text.strip()
            is_skip = cleaned.lower() in ("skip", "تخطي", "خطي")
            looks_like_contact = bool("@" in cleaned or re.search(r"\+?\d[\d\s\-]{6,}", cleaned))
            if is_skip or looks_like_contact:
                contact_val = None if is_skip else cleaned
                saved_analysis = consult_state.get("analysis") or {}
                biz_label = (saved_analysis.get("business_types") or ["General"])[0]
                svc_labels = ", ".join(saved_analysis.get("service_names") or saved_analysis.get("services") or ["consultation"])
                await repo.save_service_inquiry(
                    session_id,
                    user_contact=contact_val,
                    service_type=svc_labels,
                    business_type=biz_label if biz_label != "General" else None,
                    details=consult_state.get("original_message") or "",
                )
                if contact_val:
                    await repo.save_lead(
                        session_id,
                        contact=contact_val,
                        preferred_service=svc_labels,
                        business_type=biz_label,
                        company_size=str(memory.profile.get("employees") or ""),
                        urgency_level=memory.profile.get("urgency", "normal"),
                    )
                _schedule_email(
                    "consultation",
                    f"📋 Consultation Contact: {biz_label} — {svc_labels[:50]}",
                    build_consultation_email_body(
                        {
                            "original_message": consult_state.get("original_message") or "",
                            "business_types": saved_analysis.get("business_types") or [],
                            "employees": memory.profile.get("employees"),
                            "problems": saved_analysis.get("problems") or [],
                            "service_names": saved_analysis.get("service_names") or [],
                            "contact": contact_val,
                            "lang": lang,
                            "channel": channel,
                            "analysis_text": saved_analysis.get("analysis_text") or "",
                            "phase": "contact",
                        }
                    ),
                )
                memory.fsm["consultation"] = default_fsm()["consultation"]
                confirm_msg = (
                    pick_lang(
                        {
                            "en": f"Thank you! Your consultation is saved and Kathy will reach out shortly at **{contact_val}**. 💛 Feel free to keep asking me anything!",
                            "ar": f"شكراً! تم حفظ استشارتك وستتواصل معك Kathy قريباً على **{contact_val}**. 💛 يمكنك الاستمرار بالسؤال عن أي شيء!",
                            "ar-LB": f"يسلمو! حفظنا الاستشارة ورح تحكيك Kathy قريباً على **{contact_val}**. 💛 فيك تكمل تسألني أي شي!",
                            "ar-KH": f"مشكور! تم حفظ استشارتك وبتتواصل معك Kathy على **{contact_val}**. 💛",
                            "ar-LATN": f"Shukran! Sajjalna el estishara w Kathy ra7 te7kik 2ariban 3a **{contact_val}**. 💛 Fik tkammel tes2alni ayya shi!",
                            "fr": f"Merci ! Votre consultation est enregistrée et Kathy vous contactera au **{contact_val}**. 💛",
                            "de": f"Vielen Dank! Ihre Beratung wurde gespeichert und Kathy meldet sich unter **{contact_val}**. 💛",
                        },
                        reply_lang,
                    )
                    if contact_val
                    else pick_lang(
                        {
                            "en": "No problem! Your consultation is saved — feel free to keep exploring options with me or reach Kathy anytime at kaydeva.godigital@gmail.com / WhatsApp +961 71 943 426. 💛",
                            "ar": "لا مشكلة! تم حفظ الاستشارة — يمكنك الاستمرار بالاستكشاف معي أو التواصل مع Kathy في أي وقت عبر kaydeva.godigital@gmail.com. 💛",
                            "ar-LB": "ولا يهمك! حفظنا الاستشارة — فيك تكمل تستكشف معي أو تحكي Kathy على kaydeva.godigital@gmail.com. 💛",
                            "ar-KH": "ما في مشكلة! تم حفظ الاستشارة وتقدر تكمل معي بأي وقت. 💛",
                            "ar-LATN": "Wala yhemmak! Sajjalna el estishara — fik tkammel ta7ki ma3i aw tetwasal ma3 Kathy 3a kaydeva.godigital@gmail.com / WhatsApp +961 71 943 426. 💛",
                            "fr": "Pas de problème ! Votre consultation est enregistrée — continuons à explorer ensemble ! 💛",
                            "de": "Kein Problem! Ihre Beratung ist gespeichert — lassen Sie uns gerne weiter erkunden! 💛",
                        },
                        reply_lang,
                    )
                )
                return await _finish(
                    reply_text=confirm_msg,
                    intent_name="consultation_confirmed",
                    include_suggestions=True,
                )
            else:
                memory.fsm["consultation"]["step"] = "idle"

        # ─── 7. HOW-ARE-YOU PENDING FOLLOW-UP ────────────────────────
        if memory.fsm.get("how_are_you_pending"):
            if is_negative_response(clean_text):
                memory.fsm["how_are_you_pending"] = False
                return await _finish(
                    reply_text=pick_lang(
                        {
                            "en": f"I'm sorry to hear that. 😔 Let's brighten your day by building something exciting!\n\n{SERVICES_OVERVIEW['en']}",
                            "ar": f"آسف لسماع ذلك. 😔 لنحسّن يومك ببناء مشروع رائع!\n\n{SERVICES_OVERVIEW['ar']}",
                            "ar-LB": f"آسف تسمع هيك. 😔 يللا نحسّن المزاج!\n\n{SERVICES_OVERVIEW['ar-LB']}",
                            "ar-KH": f"السموحة على هالخبر. 😔 خلنا نغير مزاجك!\n\n{SERVICES_OVERVIEW['ar-KH']}",
                            "ar-LATN": f"Asef esma3 hek 😔 Yalla n8ayyer el mood w nebni shi 7elo!\n\n{SERVICES_OVERVIEW['ar-LATN']}",
                            "fr": f"Désolé d'entendre cela. 😔 Changeons d'ambiance !\n\n{SERVICES_OVERVIEW['fr']}",
                            "de": f"Das tut mir leid. 😔 Lassen Sie uns Ihre Stimmung aufhellen!\n\n{SERVICES_OVERVIEW['de']}",
                        },
                        reply_lang,
                    ),
                    intent_name="howareyou_response",
                    reply_emotion="empathetic",
                )
            if is_positive_response(clean_text):
                memory.fsm["how_are_you_pending"] = False
                return await _finish(
                    reply_text=pick_lang(
                        {
                            "en": f"Awesome, love that energy! 😊\n\n{SERVICES_OVERVIEW['en']}",
                            "ar": f"رائع! يسعدني سماع ذلك 😊\n\n{SERVICES_OVERVIEW['ar']}",
                            "ar-LB": f"حلو كتير! 😊\n\n{SERVICES_OVERVIEW['ar-LB']}",
                            "ar-KH": f"أحسن خبر! 😊\n\n{SERVICES_OVERVIEW['ar-KH']}",
                            "ar-LATN": f"7elo ktir, nchallah dayman mni7! 😊\n\n{SERVICES_OVERVIEW['ar-LATN']}",
                            "fr": f"Super d'entendre ça ! 😊\n\n{SERVICES_OVERVIEW['fr']}",
                            "de": f"Schön zu hören! 😊\n\n{SERVICES_OVERVIEW['de']}",
                        },
                        reply_lang,
                    ),
                    intent_name="howareyou_response",
                )

        # ─── 8. COREFERENCE RESOLUTION & INTENT CLASSIFICATION ───────
        resolved = resolve_discourse_and_references(clean_text, memory.profile, memory.discourse, reply_lang)
        intent = detect_intent(
            clean_text,
            lang=lang,
            arabizi=arabizi,
            profile=memory.profile,
            has_followup_reference=resolved.is_followup_reference,
            is_short_pricing=resolved.is_short_pricing_followup,
        )

        # Fast-path conversational intents (all with native house-style ar-LATN!)
        if intent == "greeting_howareyou":
            memory.fsm["how_are_you_pending"] = True
            return await _finish(reply_text=pick_lang(GREETING_HOWAREYOU_REPLIES, reply_lang), intent_name=intent, include_suggestions=True)
        if intent == "greeting":
            return await _finish(reply_text=pick_lang(GREETING_REPLIES, reply_lang), intent_name=intent, include_suggestions=True)
        if intent == "howareyou":
            memory.fsm["how_are_you_pending"] = True
            return await _finish(reply_text=pick_lang(HOWAREYOU_REPLIES, reply_lang), intent_name=intent)
        if intent == "thankyou":
            return await _finish(reply_text=pick_lang(THANKYOU_REPLIES, reply_lang), intent_name=intent, include_suggestions=True)
        if intent == "contact_kathy":
            return await _finish(reply_text=pick_lang(CONTACT_KATHY_REPLIES, reply_lang), intent_name=intent)
        if intent == "services_question":
            return await _finish(reply_text=pick_lang(SERVICES_OVERVIEW, reply_lang), intent_name=intent, include_suggestions=True)
        if intent == "who_is_kaydeva":
            return await _finish(reply_text=pick_lang(WHO_IS_KAYDEVA, reply_lang), intent_name=intent, include_suggestions=True)
        if intent == "creativity":
            return await _finish(reply_text=pick_lang(CREATIVITY_REPLIES, reply_lang), intent_name=intent, reply_emotion="creative")
        if intent == "help_me_think":
            memory.fsm["consultation"] = {
                "step": "collecting_details",
                "original_message": text,
                "collected_messages": [clean_text],
                "analysis": None,
            }
            return await _finish(reply_text=pick_lang(HELP_ME_THINK_REPLIES, reply_lang), intent_name=intent, reply_emotion="helpful")

        # Order flow start
        if intent == "order":
            svc_type = detect_order_service_type(clean_text)
            if svc_type == "unknown" and resolved.referenced_service:
                svc_type = resolved.referenced_service
            memory.fsm["order"] = {
                "step": "asking_title",
                "service_type": svc_type,
                "lang": lang,
                "reply_lang": reply_lang,
                "collected": {},
            }
            if svc_type == "website":
                wtype = detect_website_subtype(clean_text)
                if wtype:
                    memory.fsm["order"]["collected"]["websiteType"] = wtype
            memory.fsm["service_context"] = {
                "service_type": svc_type,
                "since": datetime.now(timezone.utc).isoformat(),
            }
            return await _finish(
                reply_text=order_start_message(svc_type, reply_lang),
                intent_name="order_start",
                flow_reset=False,
            )

        # Incremental Business Profile Discovery
        if intent == "profile_update":
            gap_draft = generate_smart_gap_followup(memory.profile, reply_lang)
            gap_reply = await self.optional_llm.optional_polish(
                user_query=text,
                draft_answer=gap_draft,
                lang=reply_lang,
                retrieved_chunks=[],
                profile=memory.profile,
                recent_messages=recent_messages,
                intent="profile_discovery",
            )
            return await _finish(
                reply_text=gap_reply,
                intent_name="profile_discovery",
                reply_emotion="helpful",
                kb_score=0.9,
            )

        # Recommendation Request OR Full Consultation
        if intent in ("recommendation_request", "consultation"):
            retrieval = await self.retriever.retrieve(
                resolved.resolved_query,
                lang=reply_lang,
                arabizi=arabizi,
                resolved_query=resolved.resolved_query,
                profile_verticals=memory.profile.get("business_types"),
                company_size_tier=memory.profile.get("company_size_tier"),
                intent="consultation",
                top_k=3,
            )
            consult_res = run_consultation_engine(
                memory.profile,
                reply_lang,
                retrieved_industry_snippet=retrieval.chunks[0]["content"] if retrieval.chunks else None,
            )
            if consult_res.needs_more_info:
                return await _finish(
                    reply_text=generate_smart_gap_followup(memory.profile, reply_lang),
                    intent_name="consultation_discovery",
                    reply_emotion="helpful",
                    kb_score=0.75,
                )

            memory.discourse["active_topic"] = "service_recommendation"
            memory.discourse["last_recommendations"] = [
                {
                    "rank": r.rank,
                    "service": r.service,
                    "label": r.label,
                    "price_range": r.price_range,
                    "reason": r.reason,
                }
                for r in consult_res.recommendations
            ]
            if consult_res.recommendations:
                memory.discourse["active_entity"] = consult_res.recommendations[0].service

            if intent == "consultation":
                memory.fsm["consultation"] = {
                    "step": "collecting_contact",
                    "original_message": text,
                    "collected_messages": [clean_text],
                    "analysis": {
                        "business_types": consult_res.business_types,
                        "problems": consult_res.problems,
                        "services": consult_res.services,
                        "service_names": consult_res.service_names,
                        "analysis_text": consult_res.analysis_text,
                    },
                }
                _schedule_email(
                    "consultation",
                    f"📋 New Consultation: {(consult_res.service_names or ['General'])[0]}",
                    build_consultation_email_body(
                        {
                            "original_message": text,
                            "business_types": consult_res.business_types,
                            "employees": memory.profile.get("employees"),
                            "problems": consult_res.problems,
                            "service_names": consult_res.service_names,
                            "contact": None,
                            "lang": lang,
                            "channel": channel,
                            "analysis_text": consult_res.analysis_text,
                            "phase": "analysis",
                        }
                    ),
                )

            final_text = await self.optional_llm.optional_polish(
                user_query=text,
                draft_answer=consult_res.analysis_text,
                lang=reply_lang,
                retrieved_chunks=retrieval.chunks,
                profile=memory.profile,
                recent_messages=recent_messages,
                intent=intent,
            )
            if emotion.empathy_prefix and not final_text.startswith(emotion.empathy_prefix):
                final_text = f"{emotion.empathy_prefix}{final_text}"

            return await _finish(
                reply_text=final_text,
                intent_name="consultation" if intent == "consultation" else "recommendation",
                reply_emotion="helpful",
                kb_score=max(retrieval.top_score, 0.88),
                rag_sources=[
                    {"doc_id": c.get("doc_id"), "score": c.get("rerank_score")} for c in retrieval.chunks[:3]
                ],
                include_suggestions=True,
            )

        # ─── 9. TRUE PRODUCTION LOCAL QDRANT RAG + CONTEXTUAL COMPOSER ───
        explicit_svc = detect_order_service_type(clean_text)
        target_active_service = resolved.referenced_service or (explicit_svc if explicit_svc != "unknown" else None)
        retrieval = await self.retriever.retrieve(
            clean_text,
            lang=reply_lang,
            arabizi=arabizi,
            resolved_query=resolved.resolved_query,
            active_service=target_active_service,
            profile_verticals=memory.profile.get("business_types"),
            profile_services=[r["service"] for r in (memory.discourse.get("last_recommendations") or [])],
            company_size_tier=memory.profile.get("company_size_tier"),
            intent=intent,
            top_k=4,
        )

        composed = compose_rag_consultant_answer(
            user_query=clean_text,
            lang=reply_lang,
            intent=intent,
            retrieval=retrieval,
            profile=memory.profile,
            discourse=memory.discourse,
            resolved=resolved,
            empathy_prefix=emotion.empathy_prefix,
        )

        answer_text = await self.optional_llm.optional_polish(
            user_query=text,
            draft_answer=composed.text,
            lang=reply_lang,
            retrieved_chunks=retrieval.chunks,
            profile=memory.profile,
            recent_messages=recent_messages,
            intent=intent,
        )

        if composed.should_escalate:
            await repo.create_escalation(
                session_id,
                question=text,
                preliminary_answer=answer_text,
                reason="unresolved_question",
                lang=lang,
                channel=channel,
            )
            _schedule_email(
                "escalated_question",
                f"[Escalation] Human Review Request ({lang})",
                build_escalation_email_body(
                    {
                        "question": text,
                        "preliminary_answer": answer_text,
                        "lang": lang,
                        "channel": channel,
                        "created_at": datetime.now(timezone.utc).isoformat(),
                    }
                ),
            )

        if intent == "pricing" or is_pricing_query(clean_text, arabizi):
            pm = re.search(r"\$[\d,]+(?:\s*[–-]\s*\$[\d,]+|\+)?", answer_text)
            await repo.save_pricing_request(
                session_id,
                service_type=resolved.referenced_service or "inquiry",
                price_range_provided=pm.group(0) if pm else "General Pricing Guidance Provided",
                user_budget=memory.profile.get("budget_raw"),
            )

        return await _finish(
            reply_text=answer_text,
            intent_name=intent,
            reply_emotion=emotion.label,
            kb_score=composed.kb_score,
            rag_sources=composed.sources,
            escalated=composed.should_escalate,
            include_suggestions=True,
        )
