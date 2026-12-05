"""Local Evidence-Grounded Multilingual Consultant Response Composer (Zero Paid LLM).

Synthesizes natural, context-aware answers combining:
- Qdrant Hybrid + Reranked knowledge chunks
- Persistent user profile (business type, employees, tools, budget, goals)
- Discourse & coreference resolution ("the first option", "that system", "what about the CRM?")
- Implied-need reasoning notes & complementary cross-sell pairings
- Emotion empathy prefixes & knowledge-gap clarifying questions
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from app.services.chat.templates import ESCALATION_NOTES, pick_lang
from app.services.consultation.catalogs import SERVICE_CATALOG, get_business_name, get_service_name, get_service_why
from app.services.consultation.complements import get_complementary_suggestion
from app.services.rag.retriever import RetrievalResult
from app.services.reasoning.discourse import ResolvedDiscourse
from app.services.reasoning.gap_handler import generate_smart_gap_followup
from app.services.reasoning.inference import infer_implied_needs


@dataclass
class ComposedAnswer:
    text: str
    should_escalate: bool = False
    kb_score: float = 0.0
    sources: list[dict[str, Any]] | None = None


def _select_best_chunk_for_lang(chunks: list[dict[str, Any]], lang: str) -> dict[str, Any] | None:
    if not chunks:
        return None
    # Prefer top chunk if it already matches lang or is significantly higher scored
    top = chunks[0]
    if top.get("lang") == lang:
        return top
    tol = 0.25 if lang == "ar-LATN" else 0.12
    for c in chunks[:4]:
        if c.get("lang") == lang and c["rerank_score"] >= 0.45 and (top["rerank_score"] - c["rerank_score"]) <= tol:
            return c
    return top


def compose_rag_consultant_answer(
    *,
    user_query: str,
    lang: str,
    intent: str,
    retrieval: RetrievalResult,
    profile: dict[str, Any],
    discourse: dict[str, Any],
    resolved: ResolvedDiscourse,
    empathy_prefix: str = "",
) -> ComposedAnswer:
    chunks = retrieval.chunks
    top_score = retrieval.top_score
    sources = [
        {"doc_id": c.get("doc_id"), "category": c.get("category"), "score": c.get("rerank_score")}
        for c in chunks[:4]
    ]

    biz_types: list[str] = profile.get("business_types") or []
    employees = profile.get("employees")
    biz_label = get_business_name(biz_types[0], lang) if biz_types else None
    ref_service = resolved.referenced_service

    # 1. Coreference / Follow-Up Deep Dive ("Tell me more about the first option" / "What about the CRM?")
    if resolved.is_followup_reference and ref_service and ref_service in SERVICE_CATALOG:
        svc_name = get_service_name(ref_service, lang)
        svc_price = SERVICE_CATALOG[ref_service]["price_range"]
        svc_why = get_service_why(ref_service, lang)

        # Pick best Qdrant chunk specifically matching this referenced service
        matched_chunk = next(
            (c for c in chunks if ref_service in (c.get("service_types") or [])),
            _select_best_chunk_for_lang(chunks, lang),
        )
        evidence_text = matched_chunk["content"] if matched_chunk else ""

        ctx_tail = ""
        if biz_label and employees:
            ctx_tail = pick_lang(
                {
                    "en": f"For your **{biz_label}** ({employees} employees), **{svc_name}** directly helps because it {svc_why}.",
                    "ar": f"بالنسبة لنشاط **{biz_label}** ({employees} موظفين)، **{svc_name}** مناسب جداً لأنه {svc_why}.",
                    "ar-LB": f"لـ **{biz_label}** ({employees} موظفين)، **{svc_name}** بيفيدك كتير لأنه {svc_why}.",
                    "ar-KH": f"لنشاط **{biz_label}** ({employees} موظفين)، **{svc_name}** خيار ممتاز لأنه {svc_why}.",
                    "ar-LATN": f"La {biz_label} ({employees} mowazafin), {svc_name} befidak ktir la2enno {svc_why}.",
                    "fr": f"Pour votre **{biz_label}** ({employees} employés), **{svc_name}** est idéal car il {svc_why}.",
                    "de": f"Für Ihr **{biz_label}** ({employees} Mitarbeiter) passt **{svc_name}** ideal, da es {svc_why}.",
                },
                lang,
            )
        elif biz_label:
            ctx_tail = pick_lang(
                {
                    "en": f"For your **{biz_label}**, **{svc_name}** is a strong fit because it {svc_why}.",
                    "ar": f"لنشاط **{biz_label}**، **{svc_name}** مناسب لأنه {svc_why}.",
                    "ar-LB": f"لـ **{biz_label}**، **{svc_name}** خيار ممتاز لأنه {svc_why}.",
                    "ar-KH": f"لنشاط **{biz_label}**، **{svc_name}** مناسب لأنه {svc_why}.",
                    "ar-LATN": f"La **{biz_label}**, **{svc_name}** 5iyar momtaz la2enno {svc_why}.",
                    "fr": f"Pour votre **{biz_label}**, **{svc_name}** convient parfaitement car il {svc_why}.",
                    "de": f"Für Ihr **{biz_label}** passt **{svc_name}** ideal, da es {svc_why}.",
                },
                lang,
            )

        if resolved.is_short_pricing_followup:
            header = pick_lang(
                {
                    "en": f"💰 **{svc_name} — Estimated Pricing:** {svc_price} (final price tailored flexibly with Kathy).",
                    "ar": f"💰 **{svc_name} — السعر التقديري:** {svc_price} (السعر النهائي يُحدَّد بمرونة مع Kathy).",
                    "ar-LB": f"💰 **{svc_name} — السعر التقريبي:** {svc_price} (والسعر النهائي بيتفصل مع Kathy).",
                    "ar-KH": f"💰 **{svc_name} — السعر التقديري:** {svc_price} (السعر النهائي مع Kathy).",
                    "ar-LATN": f"💰 {svc_name} — Se3er Ta2riban: {svc_price} (l se3er l neha2i betfassal ma3 Kathy).",
                    "fr": f"💰 **{svc_name} — Estimation :** {svc_price} (tarif final ajusté avec Kathy).",
                    "de": f"💰 **{svc_name} — Richtpreis:** {svc_price} (Endpreis wird flexibel mit Kathy abgestimmt).",
                },
                lang,
            )
        else:
            header = f"📌 **{svc_name}** ({svc_price})"

        comp = get_complementary_suggestion(ref_service, {ref_service}, lang)
        parts = [header]
        if ctx_tail:
            parts.append(ctx_tail)
        if evidence_text:
            parts.append(evidence_text)
        if comp:
            _, comp_reason = comp
            parts.append(
                pick_lang(
                    {
                        "en": f"💡 **Complementary idea:** Many clients pair this with {comp_reason}.",
                        "ar": f"💡 **فكرة مكملة:** كثير من العملاء يدمجون معها {comp_reason}.",
                        "ar-LB": f"💡 **فكرة مكملة:** كتير عملاء بيدمجوا معها {comp_reason}.",
                        "ar-KH": f"💡 **إضافة مكملة:** كثير من العملاء يضيفون معها {comp_reason}.",
                        "ar-LATN": f"💡 Fekra mokammile: Ktir zabayen bedmejo ma3a {comp_reason}.",
                        "fr": f"💡 **Complément recommandé :** beaucoup de clients associent cela à {comp_reason}.",
                        "de": f"💡 **Passende Ergänzung:** Viele Kunden kombinieren dies mit {comp_reason}.",
                    },
                    lang,
                )
            )
        parts.append(
            pick_lang(
                {
                    "en": f"Would you like to start a quick order for **{svc_name}**, or compare it with another option?",
                    "ar": f"هل تود البدء في طلب **{svc_name}** الآن أم مقارنته بخيار آخر؟",
                    "ar-LB": f"تحب نبلّش بطلب **{svc_name}** هلأ أو نقارنه بخيار تاني؟",
                    "ar-KH": f"تحب نبدأ بطلب **{svc_name}** الحين أو نقارنه بخيار ثاني؟",
                    "ar-LATN": f"Baddak nballesh b talab **{svc_name}** halla2 aw n2arino b 5iyar tani?",
                    "fr": f"Souhaitez-vous démarrer une commande pour **{svc_name}** ou comparer avec une autre option ?",
                    "de": f"Möchten Sie direkt eine Bestellung für **{svc_name}** starten oder mit einer anderen Option vergleichen?",
                },
                lang,
            )
        )
        body = "\n\n".join(parts)
        return ComposedAnswer(
            text=f"{empathy_prefix}{body}" if empathy_prefix and not body.startswith(empathy_prefix) else body,
            should_escalate=False,
            kb_score=max(top_score, 0.78),
            sources=sources,
        )

    # 2. High or Medium Confidence Qdrant Grounded Answer
    primary_chunk = _select_best_chunk_for_lang(chunks, lang)
    if primary_chunk and top_score >= 0.42:
        parts = [primary_chunk["content"]]

        # Add complementary secondary chunk if distinct topic and strongly relevant
        if len(chunks) > 1 and chunks[1]["rerank_score"] >= 0.56 and chunks[1]["topic"] != primary_chunk["topic"]:
            sec = chunks[1]
            if sec["content"][:80] != primary_chunk["content"][:80]:
                add_label = pick_lang(
                    {
                        "en": "**Related insight:**",
                        "ar": "**معلومة إضافية مفيدة:**",
                        "ar-LB": "**كمان معلومة مفيدة:**",
                        "ar-KH": "**معلومة إضافية:**",
                        "ar-LATN": "**Kaman ma3loume mofide:**",
                        "fr": "**À noter également :**",
                        "de": "**Zusätzlicher Hinweis:**",
                    },
                    lang,
                )
                parts.append(f"{add_label} {sec['content']}")

        # Contextualize with inferred notes if user has an active business profile
        if biz_types:
            inf = infer_implied_needs(profile, lang)
            notes = inf.consulting_notes.get(lang) or []
            if notes:
                parts.append(f"🧠 {notes[0]}")

        # Proactive complementary service nudge for service/capability/pricing inquiries
        primary_svcs = primary_chunk.get("service_types") or []
        if primary_svcs and intent in ("pricing", "question") and primary_chunk.get("category") in ("services", "pricing", "crm_erp", "capabilities", "automation"):
            comp = get_complementary_suggestion(primary_svcs[0], set(primary_svcs), lang)
            if comp:
                _, comp_reason = comp
                parts.append(
                    pick_lang(
                        {
                            "en": f"💡 **Pro tip:** Pairing this with {comp_reason} usually gives the fastest ROI.",
                            "ar": f"💡 **نصيحة احترافية:** دمج هذا الحل مع {comp_reason} يحقق عادةً أسرع عائد استثمار.",
                            "ar-LB": f"💡 **نصيحة:** دمج هالحل مع {comp_reason} بيعطيك أفضل نتيجة وأسرع عائد.",
                            "ar-KH": f"💡 **نصيحة:** ربط هذا الحل مع {comp_reason} يعطي أفضل عائد.",
                            "ar-LATN": f"💡 **Pro tip:** Damj hal 7al ma3 {comp_reason} bya3tik a7san natije w asra3 ROI.",
                            "fr": f"💡 **Conseil :** combiner cela avec {comp_reason} offre généralement le meilleur retour sur investissement.",
                            "de": f"💡 **Tipp:** Die Kombination mit {comp_reason} liefert meist den schnellsten ROI.",
                        },
                        lang,
                    )
                )

        # Smart context-aware closing question
        if not biz_types and intent == "pricing":
            parts.append(
                pick_lang(
                    {
                        "en": "Tell me a bit about your business or what features you have in mind, and I'll narrow down the exact range for you!",
                        "ar": "أخبرني قليلاً عن نشاطك أو الميزات التي تتخيلها وسأحدد لك التقدير الأدق!",
                        "ar-LB": "خبرني شوي عن شغلك أو الميزات يلي ببالك لحتى قرّبلك السعر أكتر!",
                        "ar-KH": "عطني فكرة عن نشاطك أو الميزات المطلوبة وأحدد لك التقدير الأدق!",
                        "ar-LATN": "5abbirni shway 3an shoghlak aw el features li b belak la 2arreb el se3er aktar!",
                        "fr": "Parlez-moi de votre activité ou des fonctionnalités souhaitées pour affiner cette estimation !",
                        "de": "Erzählen Sie mir kurz von Ihrem Projekt oder gewünschten Funktionen, damit ich die Schätzung verfeinern kann!",
                    },
                    lang,
                )
            )

        body = "\n\n".join(parts)
        return ComposedAnswer(
            text=f"{empathy_prefix}{body}" if empathy_prefix and not body.startswith(empathy_prefix) else body,
            should_escalate=False,
            kb_score=top_score,
            sources=sources,
        )

    # 3. Knowledge Gap Handling — Ask intelligent targeted follow-up FIRST; escalate only if truly out-of-scope or repeated gap
    clarifications = int(discourse.get("clarification_count") or 0)
    if top_score < 0.25 and clarifications >= 1:
        esc_note = pick_lang(ESCALATION_NOTES, lang)
        prelim = primary_chunk["content"] if primary_chunk else generate_smart_gap_followup(profile, lang)
        full = f"{empathy_prefix}{prelim}\n\n📌 {esc_note}"
        return ComposedAnswer(text=full, should_escalate=True, kb_score=top_score, sources=sources)

    discourse["clarification_count"] = clarifications + 1
    gap_reply = generate_smart_gap_followup(profile, lang)
    if primary_chunk and top_score >= 0.30:
        gap_reply = f"{primary_chunk['content']}\n\n{gap_reply}"

    return ComposedAnswer(
        text=f"{empathy_prefix}{gap_reply}" if empathy_prefix and not gap_reply.startswith(empathy_prefix) else gap_reply,
        should_escalate=False,
        kb_score=top_score,
        sources=sources,
    )
