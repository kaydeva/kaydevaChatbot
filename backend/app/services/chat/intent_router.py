"""Multilingual + Arabizi + Context-Aware Intent Router."""

from __future__ import annotations

import re
from typing import Any

from app.services.consultation.catalogs import BUSINESS_KEYWORDS, PROBLEM_KEYWORDS
from app.services.nlp.arabizi import analyze_arabizi, expand_arabizi_for_retrieval

PRICING_RE = re.compile(
    r"pric|cost|budget|rates|how much|quote|estimate|expensive|affordable|cheap|"
    r"prix|coût|cout|combien|tarif|tarifs|devis|estimation|cher|"
    r"preis|preise|kosten|kostet|wie viel|wieviel|angebot|teuer|"
    r"غالي|رخيص|سعر|أسعار|تكلفة|ميزانية|بكم|قديه|قديش|شقد|كم حقها|شو السعر|كام|sa3ar|as3ar|2adeh|2adesh",
    re.I,
)

THANK_YOU_RE = re.compile(
    r"\b(?:thank(?:s|\s*you)?|thx|tysm|tyvm|appreciate\s+it|merci(?:\s+beaucoup|\s+bien)?|danke(?:\s+sch[öo]n)?|vielen\s+dank)\b|"
    r"shukran|jazak|يعطيك العافية|شكراً|شكرا|يسلمو|مشكور",
    re.I,
)

GREETING_WORDS = [
    "hi", "hello", "hey", "salam", "ahla", "hola", "bonjour", "salut", "hallo", "halo",
    "marhaba", "ahlan", "sba7", "coucou", "hej",
    "مرحبا", "مرحباً", "مرحب", "مرحبتين", "مراحب",
    "سلام", "سلامات", "السلام عليكم", "سلام عليكم", "وعليكم السلام",
    "هاي", "هلو", "أهلا", "اهلا", "أهلاً", "اهلاً", "أهلين", "اهلين",
    "هلا", "يا هلا", "ياهلا", "حياك", "حياكم", "صباح الخير", "مساء الخير",
]

HOW_ARE_YOU_RE = re.compile(
    r"how\s+(?:are\s+you|r\s+u|u\s+doing|'s\s+it\s+going|do\s+you\s+do)|what'?s\s+up|how\s+are\s+things|"
    r"كيفك|كيف\s*حالك|شلونك|kifak|kifek|shlonak|keefak|keefek|"
    r"comment\s+(?:allez[\s-]vous|vas[\s-]tu|[cç]a\s+va)|[cç]a\s+va|"
    r"wie\s+geht'?s?",
    re.I,
)

POSITIVE_RESPONSE_RE = re.compile(
    r"\b(?:good|great|fine|well|awesome|amazing|fantastic|perfect|nice|cool|super|excellent|all\s+good|im\s+good|not\s+bad|bien|très\s+bien|gut|sehr\s+gut|toll)\b|"
    r"ممتاز|بخير|تمام|كويس|ماشي|حلو|زين|منيح|الحمد\s*لله|mneeh|mnih",
    re.I,
)

NEGATIVE_RESPONSE_RE = re.compile(
    r"\b(?:bad|terrible|awful|not\s+(?:good|great|fine)|horrible|stressed|tired|sad|upset|worst|mal|pas\s+bien|fatigué|schlecht|nicht\s+gut|müde|traurig)\b|"
    r"مش كويس|تعبان|زعلان|مو حلو|سيء|mch mnih|za3lan",
    re.I,
)

CONTACT_KATHY_RE = re.compile(
    r"\b(?:talk|speak|chat|connect|reach|contact|message|email|call)\s+(?:to\s+|with\s+)?(?:kathy|kawthar)\b|"
    r"\b(?:kathy|kawthar)(?:'s)?\s+(?:number|phone|email|whatsapp|instagram|contact)\b|"
    r"\b(?:book|schedule|arrange)\s+(?:a\s+)?(?:call|consultation|meeting)\b|"
    r"التواصل\s+مع\s+(?:كاتي|كوثر|كاثي)|حجز\s*موعد|حجز\s*مكالمة|contacter\s+kathy|kathy\s+kontaktieren",
    re.I,
)

HELP_ME_THINK_RE = re.compile(
    r"\b(?:help\s+me\s+(?:think|figure\s+out|decide|choose|organize|clarify|brainstorm)|"
    r"i\s+(?:don'?t\s+know|am\s+not\s+sure|have\s+no\s+idea)\s+(?:what|which|how)|"
    r"i'?m\s+(?:lost|confused|stuck|unsure))\b|"
    r"ما\s+بعرف\s+(?:شو|كيف)|ساعدني\s+(?:افهم|افكر|اختار)|mch\s+3aref|aide[\s-]moi\s+à\s+réfléchir|ich\s+weiß\s+nicht\s+was",
    re.I,
)

RECOMMENDATION_RE = re.compile(
    r"\b(?:what\s+(?:system|solution|service|software|tool|stack|digital\s+solution|do\s+you)\s+(?:do\s+you\s+)?(?:recommend|suggest)|"
    r"recommend(?:ation)?s?\s+(?:for\s+me|for\s+us|a\s+system|something)?|"
    r"what\s+(?:system|solution)?\s*(?:should|do)\s+(?:i|we)\s+(?:build|use|get|start\s+with)|which\s+system\s+(?:fits|is\s+best)|"
    r"que\s+(?:recommandez|conseillez)[\s-]vous|quelle?\s+(?:syst[èe]me|solution\s+digitale|solution)\s+.*(?:conseillez|recommandez)|vous\s+me\s+(?:conseillez|recommandez)|"
    r"was\s+empfehlen\s+sie|welches\s+system|welche\s+l[öo]sung\s+empfehlen)\b|"
    r"شو\s+(?:بتنصح|السيستم\s+المناسب|أحسن\s+حل|احسن\s+نظام|أحسن\s+نظام|الحل\s+المناسب)|ماذا\s+(?:تقترح|تنصح)|وش\s+تنصح|أفضل\s+نظام|احسن\s+نظام",
    re.I,
)

RATING_RE = re.compile(
    r"^\s*([1-5])\s*(?:[/\s]*5)?\s*(?:★|stars?|نجمة|نجم|نجوم|etoile|étoile|sterne)\b(?:\s+(.*))?$",
    re.I,
)

ORDER_SERVICE_TYPES: dict[str, list[str]] = {
    "ui_ux": ["ui/ux", "ui ux", "ui design", "ux design", "wireframe", "prototype", "figma", "تصميم واجهة"],
    "graduation": ["graduation project", "graduation", "final year", "thesis", "مشروع تخرج", "تخرج", "projet de fin", "abschlussprojekt"],
    "dashboard": ["dashboard", "control panel", "admin panel", "داشبورد", "لوحة تحكم", "tableau de bord"],
    "website": ["website", "landing page", "ecommerce", "e-commerce", "online store", "portfolio site", "site web", "site", "webseite", "موقع", "متجر", "mawqi3", "maw2e3", "mawke3", "mawqe3", "maw2a3"],
    "mobile_app": ["mobile app", "mobile application", "ios app", "android app", "تطبيق موبايل", "تطبيق جوال", "application mobile", "tatbi2", "tatbiq"],
    "automation": ["automation", "automate", "workflow automation", "أتمتة", "أوتوميشن", "automatisation", "automatisierung"],
    "ai_agent": ["ai agent", "ai chatbot", "chatbot", "virtual assistant", "شات بوت", "وكيل ذكاء", "agent ia", "ki-assistent"],
    "crm": ["crm", "customer relationship", "client management", "إدارة عملاء", "سي آر إم", "gestion clients"],
    "erp": ["erp", "enterprise resource", "resource planning", "تخطيط الموارد", "إدارة موارد", "نظام موارد"],
}

ORDER_EXPLICIT_KWS = [
    "order a", "order website", "order dashboard", "order app", "order crm", "order erp",
    "hire you", "i want to order", "i need to order", "place an order", "start an order",
    "طلب موقع", "طلب تطبيق", "أريد طلب", "بدي أطلب", "أبي أطلب", "commander un", "bestellen",
]

_ARABIZI_TAG_TO_ORDER_SERVICE = {
    "service_website": "website",
    "service_ecommerce": "website",
    "service_dashboard": "dashboard",
    "service_mobile_app": "mobile_app",
    "service_crm": "crm",
    "service_erp": "erp",
    "service_automation": "automation",
    "service_ai_agent": "ai_agent",
    "service_graduation": "graduation",
}


def detect_order_service_type(text: str) -> str:
    lower = (text or "").lower()
    best_type = "unknown"
    best_len = 0
    for svc_type, kws in ORDER_SERVICE_TYPES.items():
        for kw in kws:
            if re.search(rf"(?:^|\W){re.escape(kw)}(?:$|\W)", lower) and len(kw) > best_len:
                best_len = len(kw)
                best_type = svc_type
    if best_type == "unknown":
        az = analyze_arabizi(text or "")
        for tag in az.canonical_tags:
            if tag in _ARABIZI_TAG_TO_ORDER_SERVICE:
                return _ARABIZI_TAG_TO_ORDER_SERVICE[tag]
    return best_type


def is_pricing_query(text: str, arabizi: bool = False) -> bool:
    candidate = expand_arabizi_for_retrieval(text) if arabizi else text
    return bool(PRICING_RE.search(candidate or ""))


def is_positive_response(text: str) -> bool:
    return bool(POSITIVE_RESPONSE_RE.search(text or ""))


def is_negative_response(text: str) -> bool:
    return bool(NEGATIVE_RESPONSE_RE.search(text or ""))


def _normalize_greeting(text: str) -> str:
    t = (text or "").lower().strip()
    t = re.sub(r"\bbot\b", "", t, flags=re.I).strip()
    return re.sub(r"(.)\1+", r"\1", t)


def detect_intent(
    text: str,
    *,
    lang: str = "en",
    arabizi: bool = False,
    profile: dict[str, Any] | None = None,
    has_followup_reference: bool = False,
    is_short_pricing: bool = False,
) -> str:
    raw = (text or "").strip()
    az = analyze_arabizi(raw) if arabizi else None
    az_tags = set(az.canonical_tags) if az else set()
    expanded = expand_arabizi_for_retrieval(raw) if arabizi else raw
    lower = expanded.lower()
    normalized = _normalize_greeting(raw)
    word_count = len(raw.split())

    # Pre-compute rich business/consultation signals so complex multi-word sentences are NEVER hijacked by pricing/thanks!
    has_biz_kw = any(
        (kw in lower if re.search(r"[\u0600-\u06FF]", kw) else bool(re.search(rf"\b{re.escape(kw.strip())}\b", lower)))
        for kws in BUSINESS_KEYWORDS.values()
        for kw in kws
    )
    has_prob_kw = any(
        (kw in lower if re.search(r"[\u0600-\u06FF]", kw) else bool(re.search(rf"\b{re.escape(kw.strip())}\b", lower)))
        for kws in PROBLEM_KEYWORDS.values()
        for kw in kws
    )
    has_team_statement = bool(
        "slot_employees" in az_tags
        or re.search(r"\b\d{1,4}\s*(?:employees?|staff|workers?|doctors?|people|mowazafin|mwazafin|موظف|موظفين|employ[ée]e?s?|mitarbeitern?)\b", lower)
    )
    has_recommend_ask = bool("intent_recommend" in az_tags or RECOMMENDATION_RE.search(lower))
    has_pricing_signal = bool(is_short_pricing or "token_price" in az_tags or PRICING_RE.search(lower))

    # 1. Complex multi-word consultation / recommendation takes priority over pricing/thanks!
    #    (Consultation engine already includes tailored price ranges + implied needs + add-ons!)
    if has_recommend_ask and not is_short_pricing:
        return "recommendation_request"
    if has_biz_kw and (has_prob_kw or (has_team_statement and word_count >= 10)):
        return "consultation"

    # 2. Pricing (explicit, Arabizi variant tag, or shorthand follow-up like "how much?" / "2adeh?")
    if has_pricing_signal:
        return "pricing"

    # 3. Thank you (ONLY short standalone gratitude, never hijacking a complex multi-word inquiry!)
    if ("intent_thankyou" in az_tags or THANK_YOU_RE.search(raw)) and word_count <= 6 and not has_biz_kw:
        return "thankyou"

    # 4. Capability questions ("do you build X?", "can you build X?") -> Qdrant RAG Q&A
    if re.match(r"^(?:do you|can you|are you able|could you|would you|هل تقدر|فيك تعمل|fik ta3mel|bt2dar|pouvez[\s-]vous|können sie)\b", lower):
        return "question"

    # 5. Greeting / How are you (supports keefak, kifac, sava, slm, mar7aba, etc.!)
    def _check_greet(w: str) -> bool:
        if re.search(r"[\u0600-\u06FF]", w) or " " in w:
            return w in raw or w in lower or w in normalized
        return bool(re.search(rf"(?:^|\s){re.escape(w)}(?:$|\s|[!.,?])", normalized))

    has_greeting = ("intent_greeting" in az_tags) or any(_check_greet(w) for w in GREETING_WORDS)
    has_howareyou = ("intent_howareyou" in az_tags) or bool(HOW_ARE_YOU_RE.search(raw))
    has_other_substance = bool(
        az_tags & {"token_want", "intent_order", "intent_services", "service_website", "service_dashboard", "service_crm", "service_erp", "service_mobile_app", "service_pos", "service_ai_agent", "vertical_pharmacy", "vertical_clinic", "vertical_restaurant"}
    )
    if has_greeting and has_howareyou and not has_other_substance:
        return "greeting_howareyou"
    if has_howareyou and not has_other_substance:
        return "howareyou"
    if has_greeting and len(normalized) < 35 and not has_followup_reference and not has_other_substance:
        return "greeting"
    # Bare standalone "chou?" / "shu?" / "shooo?" -> friendly Arabizi welcome instead of random RAG hit
    if az_tags == {"token_what"} and len(raw.split()) <= 2 and not has_followup_reference:
        return "greeting"

    # 6. Contact Kathy
    if "intent_contact_kathy" in az_tags or CONTACT_KATHY_RE.search(raw):
        return "contact_kathy"

    # 7. Explicit order intent (skip if user is asking about a previous recommendation reference)
    if not has_followup_reference:
        has_explicit_order = any(k in lower for k in ORDER_EXPLICIT_KWS)
        has_intent_verb = bool(
            "token_want" in az_tags
            or re.search(
                r"\b(?:want\s+to\s+(?:order|build|create|make|buy)|need\s+to\s+(?:order|build)|"
                r"order\s+(?:a|an|my)|hire|je\s+veux\s+(?:commander|créer)|ich\s+möchte\s+.*(?:bestellen|erstellen))\b|"
                r"(?:بدي|أريد|أبي)\s+(?:أطلب|أبني|أعمل|موقع|تطبيق|داشبورد|سيستم|شات بوت)",
                lower,
            )
        )
        svc_type = detect_order_service_type(expanded)
        if has_explicit_order or (has_intent_verb and svc_type != "unknown" and "token_what" not in az_tags):
            return "order"

    # 8. Services & Who is Kaydeva fast paths
    if (
        "intent_services" in az_tags
        or re.search(
            r"\b(?:what|which|quelle|welche)\s+(?:services?|do\s+you\s+offer|offrez|bieten)\b|"
            r"ماذا\s+(?:تقدم|تقدمون|تعملون)|شو\s+الخدمات|شنو\s+الخدمات",
            lower,
        )
    ):
        return "services_question"

    if re.search(r"\b(?:who\s+is|qui\s+est|wer\s+ist|min|meen|shu)\s+(?:hiye\s+|huwe\s+)?kaydeva\b|(?:من|مين|منو|شو)\s+هي\s+(?:kaydeva|كيديفا)", lower):
        return "who_is_kaydeva"

    # 9. Help me think
    if "intent_help_think" in az_tags or HELP_ME_THINK_RE.search(raw):
        return "help_me_think"

    # 10. Creativity mode
    if re.search(r"\b(?:creativity\s+mode|cinematic|storytelling|creative\s+ideas?)\b|أفكار\s+إبداعية", lower):
        return "creativity"

    # 11. Short incremental business profile statement (e.g. "I own a pharmacy." / "I have 5 employees.")
    is_short_statement = word_count <= 7 and "?" not in raw and "؟" not in raw

    # Short fact-sharing turns ("I own a pharmacy." / "I have 5 employees.") -> conversational profile discovery!
    if is_short_statement and not has_followup_reference and ((has_biz_kw and not has_prob_kw) or (has_team_statement and not has_prob_kw)):
        return "profile_update"

    # Full business problem + context -> consultation
    if (has_biz_kw and has_prob_kw) or (has_prob_kw and profile and profile.get("business_types") and not has_followup_reference):
        return "consultation"

    return "question"
