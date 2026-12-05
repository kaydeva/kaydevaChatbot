"""Discourse Tracking, Topic Shift Detection & Multilingual Coreference Resolution.

Resolves references like:
- "that system", "this option", "it", "the previous option"
- "the first option", "the second one", "#1", "أول خيار", "التاني", "le premier", "die erste"
- "what about the CRM?", "how much?", "how long does it take?"
without forcing the user to repeat previous context.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Any

from app.services.consultation.catalogs import SERVICE_CATALOG, get_business_name, get_service_name

ORDINAL_PATTERNS: list[tuple[int, re.Pattern[str]]] = [
    (0, re.compile(r"\b(?:first|1st|#1|option\s*1|number\s*1|premier|première|erste|ersten|awal\s*(?:5iyar|khiyar|wa7ad|wahad)|el\s*awal|l\s*awal)\b|الأول|أول\s*(?:خيار|واحد|اقتراح|سيستم|نظام)", re.I)),
    (1, re.compile(r"\b(?:second|2nd|#2|option\s*2|number\s*2|deuxième|second|zweite|zweiten|tani\s*(?:5iyar|khiyar|wa7ad|wahad)|el\s*tani|l\s*tani)\b|الثاني|التاني|تاني\s*(?:خيار|واحد|اقتراح)", re.I)),
    (2, re.compile(r"\b(?:third|3rd|#3|option\s*3|number\s*3|troisième|dritte|dritten|talet\s*(?:5iyar|khiyar|wa7ad|wahad)|el\s*talet)\b|الثالث|التالت|تالت\s*(?:خيار|واحد)", re.I)),
    (-1, re.compile(r"\b(?:last\s+(?:one|option)|previous\s+(?:one|option)|dernier|letzte|a5ir\s*(?:5iyar|wa7ad))\b|الأخير|الخيار\s*السابق", re.I)),
]

ANAPHORA_RE = re.compile(
    r"\b(?:that\s+(?:system|one|option|service|solution|tool|platform)|this\s+(?:system|one|option|service)|about\s+it|for\s+it|does\s+it|how\s+much\s+is\s+it|the\s+previous\s+option|ce\s+système|cette\s+option|dieses\s+system|diese\s+option|heda\s+(?:el\s+|l\s+)?(?:system|5iyar|khiyar)|hayda\s+(?:el\s+|l\s+)?(?:system|5iyar|khiyar)|hal\s+(?:system|5iyar|khiyar|5edme))\b|هيدا\s*(?:السيستم|النظام|الخيار)|هذا\s*(?:النظام|الخيار)|هالخدمة|عنها|عنه",
    re.I,
)

TOPIC_SHIFT_RE = re.compile(
    r"\b(?:by\s+the\s+way|btw|actually|instead|forget\s+that|what\s+about|how\s+about|switch\s+to|rather|et\s+pour|par\s+ailleurs|übrigens|was\s+ist\s+mit|shu\s+3an|chou\s+3an|tayeb\s+shu\s+3an)\b|بالنسبة\s*لـ|طيب\s*شو\s*عن|وش\s*عن|وبالنسبة",
    re.I,
)

SHORT_FOLLOWUP_PRICING_RE = re.compile(
    r"^\s*(?:how\s+much\??|what(?:'s|\s+is)\s+the\s+price\??|price\??|cost\??|and\s+(?:the\s+)?price\??|et\s+le\s+prix\s*\??|combien\s*\??|wie\s+viel\s*\??|was\s+kostet\s+das\s*\??|2adeh\s*(?:btkallef|bikallef|se3ro)?\??|2adesh\??|kam\s*(?:se3ro|btkallef)?\??|قديه\s*بكلف\s*[؟?]?|كم\s*السعر\s*[؟?]?|بكم\s*[؟?]?|قديش\s*[؟?]?)\s*$",
    re.I,
)

SHORT_FOLLOWUP_TIMELINE_RE = re.compile(
    r"^\s*(?:how\s+long(?:\s+does\s+it\s+take)?\??|timeline\??|duration\??|combien\s+de\s+temps\s*\??|wie\s+lange\s*\??|كم\s*(?:وقت|مدة|يوم)\s*[؟?]?|قديه\s*بياخد\s*وقت\s*[؟?]?)\s*$",
    re.I,
)

SERVICE_MENTION_KEYWORDS: dict[str, list[str]] = {
    "crm": ["crm", "سي آر إم", "إدارة عملاء", "إدارة الزباين"],
    "erp": ["erp", "إي آر بي", "تخطيط موارد", "إدارة موارد"],
    "pos_system": ["pos", "point of sale", "نقاط بيع", "كاشير"],
    "dashboard": ["dashboard", "داشبورد", "لوحة تحكم", "tableau de bord"],
    "ecommerce": ["ecommerce", "e-commerce", "online store", "متجر إلكتروني", "متجر أونلاين", "boutique en ligne"],
    "website": ["website", "landing page", "موقع", "صفحة هبوط", "site web", "webseite"],
    "mobile_app": ["mobile app", "ios", "android", "تطبيق موبايل", "تطبيق جوال", "application mobile"],
    "automation": ["automation", "whatsapp", "workflow", "أتمتة", "أوتوميشن", "automatisation", "automatisierung"],
    "ai_agent": ["ai agent", "chatbot", "شات بوت", "وكيل ذكاء", "agent ia", "ki-assistent"],
    "booking_system": ["booking", "appointment", "reservation", "حجز مواعيد", "نظام حجز", "réservation", "buchung"],
    "payment_gateway": ["payment gateway", "stripe", "paypal", "tap", "بوابة دفع"],
    "ui_ux": ["ui/ux", "ui ux", "figma", "wireframe", "تصميم واجهة"],
    "graduation": ["graduation", "thesis", "مشروع تخرج", "جامعة"],
}


@dataclass
class ResolvedDiscourse:
    resolved_query: str
    referenced_service: str | None = None
    referenced_recommendation: dict[str, Any] | None = None
    is_followup_reference: bool = False
    is_topic_shift: bool = False
    is_short_pricing_followup: bool = False
    is_short_timeline_followup: bool = False
    explicitly_mentioned_service: str | None = None


def detect_mentioned_service(text: str) -> str | None:
    lower = (text or "").lower()
    best_svc = None
    best_len = 0
    for svc_id, kws in SERVICE_MENTION_KEYWORDS.items():
        for kw in kws:
            if kw in lower and len(kw) > best_len:
                best_len = len(kw)
                best_svc = svc_id
    return best_svc


def resolve_discourse_and_references(
    text: str,
    profile: dict[str, Any],
    discourse: dict[str, Any],
    lang: str = "en",
) -> ResolvedDiscourse:
    """Resolve ordinals, pronouns, shorthand follow-ups, and topic shifts using session memory."""
    out = ResolvedDiscourse(resolved_query=text.strip())
    last_recs: list[dict[str, Any]] = discourse.get("last_recommendations") or []
    active_entity: str | None = discourse.get("active_entity")
    mentioned_services: list[str] = discourse.get("mentioned_services") or []
    biz_types: list[str] = profile.get("business_types") or []
    employees = profile.get("employees")

    # Detect explicit service mention in this turn (e.g. "what about the CRM?")
    explicit_svc = detect_mentioned_service(text)
    out.explicitly_mentioned_service = explicit_svc

    # Topic shift detection
    if TOPIC_SHIFT_RE.search(text):
        out.is_topic_shift = True
        if explicit_svc and explicit_svc != active_entity:
            out.referenced_service = explicit_svc
            out.is_followup_reference = True

    # 1. Ordinal reference resolution ("the first option", "the second one", "#1", "الأول")
    if last_recs and not explicit_svc:
        for idx, pat in ORDINAL_PATTERNS:
            if pat.search(text):
                if -len(last_recs) <= idx < len(last_recs):
                    rec = last_recs[idx]
                    out.referenced_recommendation = rec
                    out.referenced_service = rec.get("service")
                    out.is_followup_reference = True
                    break

    # 2. Anaphoric reference ("that system", "this option", "it", "هيدا السيستم")
    if not out.referenced_service and ANAPHORA_RE.search(text):
        target = active_entity or (last_recs[0]["service"] if last_recs else None) or (mentioned_services[-1] if mentioned_services else None)
        if target:
            out.referenced_service = target
            out.is_followup_reference = True

    # 3. Shorthand follow-ups ("how much?", "how long?")
    if SHORT_FOLLOWUP_PRICING_RE.match(text):
        out.is_short_pricing_followup = True
        out.referenced_service = out.referenced_service or explicit_svc or active_entity or (last_recs[0]["service"] if last_recs else None)
        out.is_followup_reference = bool(out.referenced_service)

    if SHORT_FOLLOWUP_TIMELINE_RE.match(text):
        out.is_short_timeline_followup = True
        out.referenced_service = out.referenced_service or explicit_svc or active_entity or (last_recs[0]["service"] if last_recs else None)
        out.is_followup_reference = bool(out.referenced_service)

    # 4. Explicit "what about the CRM?" with existing business profile
    if explicit_svc and not out.referenced_service:
        out.referenced_service = explicit_svc

    # Build self-contained rewritten query for Qdrant retrieval
    context_bits: list[str] = []
    if out.referenced_service and out.referenced_service in SERVICE_CATALOG:
        svc_en = get_service_name(out.referenced_service, "en")
        context_bits.append(svc_en)
    if biz_types:
        context_bits.append(get_business_name(biz_types[0], "en"))
    if employees:
        context_bits.append(f"{employees} employees")

    if out.is_short_pricing_followup and out.referenced_service:
        out.resolved_query = f"pricing cost estimate for {' '.join(context_bits)}"
    elif out.is_short_timeline_followup and out.referenced_service:
        out.resolved_query = f"timeline duration how long for {' '.join(context_bits)}"
    elif out.is_followup_reference and context_bits:
        out.resolved_query = f"{text} ({' — '.join(context_bits)})"
    elif context_bits and re.search(r"\b(?:recommend|suggest|what\s+system|best\s+solution|which\s+one|شو\s+بتنصح|ماذا\s+تقترح|recommandez|empfehlen)\b", text, re.I):
        out.resolved_query = f"recommended digital system for {' '.join(context_bits)}: {text}"

    # Update discourse state
    discourse["turn_count"] = int(discourse.get("turn_count") or 0) + 1
    discourse["topic_shifted"] = out.is_topic_shift
    if out.referenced_service:
        discourse["active_entity"] = out.referenced_service
        if out.referenced_service not in mentioned_services:
            mentioned_services.append(out.referenced_service)
            discourse["mentioned_services"] = mentioned_services[-10:]

    return out
