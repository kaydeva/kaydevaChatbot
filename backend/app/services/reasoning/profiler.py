"""Dynamic User Profiler — incrementally extracts business facts across turns."""

from __future__ import annotations

import re
from typing import Any

from app.services.consultation.catalogs import BUSINESS_KEYWORDS, PROBLEM_KEYWORDS
from app.services.nlp.arabizi import expand_arabizi_for_retrieval
from app.services.nlp.language import normalize_for_match

TEAM_SIZE_PATTERNS = [
    re.compile(r"\b(?:team|staff|employees?|workers?|people|doctors?|pharmacists?|stylists?|drivers?|agents?|nurses?)\s*(?:of\s*)?(\d{1,5})\b", re.I),
    re.compile(r"\b(\d{1,5})\s*(?:employees?|staff|workers?|team\s*members?|people|doctors?|pharmacists?|stylists?|drivers?|agents?|nurses?|branches?|mowazafin|mwazafin|mowazfin|mwazfin|3ommal|shabeb)\b", re.I),
    re.compile(r"(?:عندي|لدينا|فريق\s*من|حوالي|3andi|andi|3andna)\s*(\d{1,5})\s*(?:موظف|موظفين|عامل|عمال|أشخاص|طبيب|أطباء|صيدلي|mowazafin|mwazafin|employees?|staff)", re.I),
    re.compile(r"\b(\d{1,5})\s*(?:employés?|personnes?|salariés?|mitarbeiter|angestellte)\b", re.I),
]

SOLO_PATTERNS = re.compile(
    r"\b(?:just\s+me|solo|only\s+me|by\s+myself|one\s+person|freelancer|i\s+work\s+alone)\b|لوحدي|لحالي|فردي|seul|alleine",
    re.I,
)

BUDGET_RE = re.compile(
    r"(?:\$|€|usd|eur|dollars?|euros?)\s*([0-9][0-9,]{1,6})|([0-9][0-9,]{1,6})\s*(?:\$|€|usd|eur|dollars?|euros?|دولار|يورو)",
    re.I,
)

DEADLINE_RE = re.compile(
    r"\b(?:in\s+\d+\s+(?:days?|weeks?|months?)|asap|urgent|next\s+(?:week|month)|this\s+(?:week|month)|by\s+[A-Z][a-z]+)\b|خلال\s+\S+\s+(?:أيام|أسابيع|أشهر)|بأسرع\s+وقت|عاجل",
    re.I,
)

TOOLS_KEYWORDS = {
    "excel": ["excel", "spreadsheet", "google sheets", "sheets", "إكسل", "اكسل", "tableur"],
    "paper": ["paper", "notebook", "notebooks", "handwritten", "by hand", "ورق", "ورقي", "دفتر", "دفاتر", "papier"],
    "whatsapp": ["whatsapp", "واتساب", "واتس"],
    "instagram": ["instagram", "insta", "dm", "dms", "إنستغرام", "انستغرام"],
    "wordpress": ["wordpress", "wix", "shopify", "woocommerce"],
    "nothing": ["no system", "nothing", "no software", "ما عندي سيستم", "بدون نظام"],
}

HIGH_TECH_KEYWORDS = [
    "api", "rest api", "webhook", "websocket", "postgresql", "database", "saas", "multi-tenant",
    "rag", "vector", "microservices", "stripe", "oauth", "erp", "bi", "algorithmic", "binance",
]
LOW_TECH_KEYWORDS = [
    "paper", "notebook", "not technical", "non-technical", "don't know tech", "confused", "no idea",
    "ورقي", "دفاتر", "مش تقني", "ما بفهم بالتكنولوجيا", "ما بعرف شو بدي",
]

GOAL_PATTERNS: dict[str, list[str]] = {
    "more_clients": ["more clients", "more customers", "increase sales", "get leads", "grow sales", "marketing", "زباين أكثر", "زيادة المبيعات", "عملاء جدد", "plus de clients", "mehr kunden"],
    "internal_control": ["control", "track", "organize", "manage", "monitor", "inventory", "visibility", "تحكم", "تنظيم", "إدارة", "مراقبة", "مخزون", "contrôle", "kontrolle"],
    "automation": ["save time", "automate", "stop manual", "faster", "reduce work", "أتمتة", "توفير وقت", "أسرع", "automatiser", "zeit sparen"],
    "scale_business": ["scale", "expand", "open branches", "grow my business", "توسع", "تكبير", "فروع", "développer", "wachsen"],
    "launch_mvp": ["mvp", "launch", "validate", "start small", "prototype", "نبلش بسيط", "إطلاق", "lancer", "starten"],
}


def _classify_size_tier(employees: int | None) -> str | None:
    if employees is None:
        return None
    if employees <= 1:
        return "solo"
    if employees <= 10:
        return "small"
    if employees <= 50:
        return "medium"
    return "enterprise"


def _classify_budget_tier(amount: int | None) -> str | None:
    if amount is None:
        return None
    if amount < 600:
        return "low"
    if amount <= 2000:
        return "mid"
    return "high"


def _merge_unique(existing: list[str], additions: list[str]) -> list[str]:
    merged = list(existing)
    for item in additions:
        if item and item not in merged:
            merged.append(item)
    return merged


def update_profile_from_message(
    profile: dict[str, Any],
    text: str,
    lang: str,
    arabizi: bool = False,
) -> dict[str, Any]:
    """Extract facts from the latest user turn and merge into the cumulative session profile."""
    if not text:
        return profile

    search_text = expand_arabizi_for_retrieval(text) if arabizi else text
    norm = normalize_for_match(search_text, lang)
    lower = search_text.lower()

    profile["preferred_lang"] = lang
    if arabizi:
        profile["arabizi_mode"] = True

    # 1. Business verticals (match exact/whole-phrase to avoid substring noise)
    detected_biz: list[str] = []
    for biz_id, keywords in BUSINESS_KEYWORDS.items():
        for kw in keywords:
            kw_clean = kw.strip().lower()
            if not kw_clean:
                continue
            if re.search(r"[\u0600-\u06FF]", kw_clean):
                if kw_clean in lower or normalize_for_match(kw_clean, "ar") in norm:
                    detected_biz.append(biz_id)
                    break
            else:
                if re.search(rf"\b{re.escape(kw_clean)}\b", lower):
                    detected_biz.append(biz_id)
                    break
    if detected_biz:
        profile["business_types"] = _merge_unique(profile.get("business_types", []), detected_biz)

    # 2. Company size / employee count
    for pat in TEAM_SIZE_PATTERNS:
        m = pat.search(text)
        if m:
            count = int(m.group(1))
            if 1 <= count <= 50000:
                profile["employees"] = count
                profile["company_size_tier"] = _classify_size_tier(count)
                break
    if profile.get("employees") is None and SOLO_PATTERNS.search(text):
        profile["employees"] = 1
        profile["company_size_tier"] = "solo"

    # 3. Pain points
    detected_problems: list[str] = []
    for prob_id, keywords in PROBLEM_KEYWORDS.items():
        for kw in keywords:
            kw_clean = kw.strip().lower()
            if re.search(r"[\u0600-\u06FF]", kw_clean):
                if kw_clean in lower or normalize_for_match(kw_clean, "ar") in norm:
                    detected_problems.append(prob_id)
                    break
            elif re.search(rf"\b{re.escape(kw_clean)}\b", lower):
                detected_problems.append(prob_id)
                break
    if detected_problems:
        profile["pain_points"] = _merge_unique(profile.get("pain_points", []), detected_problems)

    # 4. Goals
    detected_goals: list[str] = []
    for goal_id, kws in GOAL_PATTERNS.items():
        if any(k in lower for k in kws):
            detected_goals.append(goal_id)
    if detected_goals:
        profile["goals"] = _merge_unique(profile.get("goals", []), detected_goals)

    # 5. Current tools
    detected_tools: list[str] = []
    for tool_id, kws in TOOLS_KEYWORDS.items():
        if any(k in lower for k in kws):
            detected_tools.append(tool_id)
    if detected_tools:
        profile["current_tools"] = _merge_unique(profile.get("current_tools", []), detected_tools)

    # 6. Technical maturity
    if any(k in lower for k in HIGH_TECH_KEYWORDS):
        profile["technical_maturity"] = "high"
    elif any(k in lower for k in LOW_TECH_KEYWORDS):
        if profile.get("technical_maturity") != "high":
            profile["technical_maturity"] = "low"
    elif detected_tools and profile.get("technical_maturity") == "unknown":
        profile["technical_maturity"] = "low" if ("paper" in detected_tools or "nothing" in detected_tools) else "medium"

    # 7. Budget extraction
    bm = BUDGET_RE.search(text)
    if bm:
        raw_num = (bm.group(1) or bm.group(2) or "").replace(",", "")
        if raw_num.isdigit():
            val = int(raw_num)
            profile["budget_raw"] = bm.group(0).strip()
            profile["budget_usd"] = val
            profile["budget_tier"] = _classify_budget_tier(val)

    # 8. Deadline & urgency
    dm = DEADLINE_RE.search(text)
    if dm:
        profile["deadline"] = dm.group(0).strip()
        if re.search(r"asap|urgent|days|عاجل|بسرعة|فوراً", dm.group(0), re.I):
            profile["urgency"] = "high"

    # 9. Business name & location
    name_m = re.search(
        r"(?:my\s+(?:business|company|shop|brand|startup|pharmacy|restaurant|clinic|salon)\s+(?:is\s+|called\s+|named\s+))[\"']?([A-Z][A-Za-z0-9\s&-]{2,35})[\"']?",
        text,
    )
    if name_m:
        profile["business_name"] = name_m.group(1).strip()

    loc_m = re.search(r"\b(?:in|based in|located in|from)\s+(?:the\s+)?([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)\b", text)
    if loc_m and loc_m.group(1).lower() not in {"my", "the", "a", "this"}:
        profile["location"] = loc_m.group(1).strip()

    return profile
