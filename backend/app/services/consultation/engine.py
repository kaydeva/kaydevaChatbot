"""Extended 6-Factor Consultation & Personalized Service Recommendation Engine.

Combines:
1. Business vertical (40+ legacy + 19 deep industry scenarios)
2. Operational pain points (25+ problems)
3. Company size / employee count tier
4. Stated business goals
5. Budget tier & MVP fit
6. Cumulative conversation history + implied needs + complementary cross-sell graph
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

from app.services.consultation.catalogs import (
    BUSINESS_SERVICE_MAP,
    PROBLEM_SERVICE_MAP,
    SERVICE_CATALOG,
    get_business_name,
    get_service_name,
    get_service_why,
)
from app.services.consultation.complements import get_complementary_suggestion
from app.services.reasoning.inference import InferenceOutcome, infer_implied_needs


@dataclass
class RankedServiceRec:
    rank: int
    service: str
    label: str
    price_range: str
    reason: str
    score: float


@dataclass
class ConsultationResult:
    business_types: list[str]
    problems: list[str]
    recommendations: list[RankedServiceRec]
    complementary: tuple[str, str] | None
    consulting_notes: list[str]
    analysis_text: str
    priority: str = "medium"
    needs_more_info: bool = False
    services: list[str] = field(default_factory=list)
    service_names: list[str] = field(default_factory=list)


def run_consultation_engine(
    profile: dict[str, Any],
    lang: str = "en",
    *,
    retrieved_industry_snippet: str | None = None,
) -> ConsultationResult:
    """Compute ranked personalized recommendations from the full cumulative user profile."""
    biz_types: list[str] = list(profile.get("business_types") or [])
    pains: list[str] = list(profile.get("pain_points") or [])
    goals: list[str] = list(profile.get("goals") or [])
    employees: int | None = profile.get("employees")
    size_tier: str | None = profile.get("company_size_tier")
    budget_usd: int | None = profile.get("budget_usd")
    current_tools: list[str] = list(profile.get("current_tools") or [])

    inference: InferenceOutcome = infer_implied_needs(profile, lang)

    # 6-factor weighted scoring across Kaydeva services
    scores: dict[str, float] = {}

    def _add(svc: str, pts: float) -> None:
        if svc in SERVICE_CATALOG:
            scores[svc] = scores.get(svc, 0.0) + pts

    # Factor 1: Business vertical fit (ranked priority within vertical)
    for biz in biz_types:
        mapped = BUSINESS_SERVICE_MAP.get(biz, ["website", "dashboard", "crm", "automation"])
        for idx, svc in enumerate(mapped):
            _add(svc, 5.5 if idx == 0 else max(1.0, 3.8 - idx * 0.7))

    # Factor 2: Pain-point fit
    for prob in pains:
        for idx, svc in enumerate(PROBLEM_SERVICE_MAP.get(prob, [])):
            _add(svc, max(0.8, 3.0 - idx * 0.5))

    # Factor 3: Company size tier fit
    if size_tier == "solo":
        _add("website", 1.8)
        _add("booking_system", 1.0)
        _add("crm", 0.8)
    elif size_tier == "small":
        _add("dashboard", 1.8)
        _add("crm", 1.4)
        _add("automation", 1.3)
        if set(biz_types) & {"pharmacy", "retail_store", "clothing_store", "restaurant", "cafe", "bakery"}:
            _add("pos_system", 2.2)
    elif size_tier == "medium":
        _add("dashboard", 2.0)
        _add("erp", 2.0)
        _add("crm", 1.6)
        _add("automation", 1.5)
    elif size_tier == "enterprise":
        _add("erp", 3.5)
        _add("dashboard", 2.2)
        _add("ai_agent", 1.5)

    # Factor 4: Goals fit
    goal_map = {
        "more_clients": ["website", "ecommerce", "crm", "ai_agent"],
        "internal_control": ["dashboard", "pos_system", "erp", "crm"],
        "automation": ["automation", "ai_agent", "dashboard"],
        "scale_business": ["erp", "dashboard", "ecommerce", "mobile_app"],
        "launch_mvp": ["website", "ui_ux", "mobile_app"],
    }
    for g in goals:
        for idx, svc in enumerate(goal_map.get(g, [])):
            _add(svc, max(0.8, 2.2 - idx * 0.4))

    # Factor 5: Implied needs boost
    for svc, boost in inference.boosted_services.items():
        _add(svc, boost)

    # Factor 6: Budget alignment (gently favor affordable entry points when budget is low)
    if budget_usd is not None:
        for svc in list(scores.keys()):
            min_b = SERVICE_CATALOG[svc]["min_budget"]
            if budget_usd < 600:
                if min_b <= 500:
                    scores[svc] += 1.6
                elif min_b >= 1500:
                    scores[svc] -= 0.8
            elif budget_usd >= 3000 and min_b >= 1500:
                scores[svc] += 0.6

    # Default sensible recommendations if profile has minimal hints
    if not scores:
        return ConsultationResult(
            business_types=biz_types,
            problems=pains,
            recommendations=[],
            complementary=None,
            consulting_notes=[],
            analysis_text="",
            priority="medium",
            needs_more_info=True,
        )

    ranked_ids = [s for s, _ in sorted(scores.items(), key=lambda kv: kv[1], reverse=True)][:3]
    recommendations: list[RankedServiceRec] = []
    for i, svc_id in enumerate(ranked_ids, start=1):
        meta = SERVICE_CATALOG[svc_id]
        recommendations.append(
            RankedServiceRec(
                rank=i,
                service=svc_id,
                label=get_service_name(svc_id, lang),
                price_range=meta["price_range"],
                reason=get_service_why(svc_id, lang),
                score=round(scores[svc_id], 2),
            )
        )

    # Complementary cross-sell / upsell suggestion
    complementary = get_complementary_suggestion(ranked_ids[0], set(ranked_ids), lang)
    notes = inference.consulting_notes.get(lang, [])

    analysis_text = _format_personalized_analysis(
        lang=lang,
        biz_types=biz_types,
        employees=employees,
        current_tools=current_tools,
        budget_raw=profile.get("budget_raw"),
        recommendations=recommendations,
        complementary=complementary,
        notes=notes,
        retrieved_industry_snippet=retrieved_industry_snippet,
    )

    return ConsultationResult(
        business_types=biz_types,
        problems=pains,
        recommendations=recommendations,
        complementary=complementary,
        consulting_notes=notes,
        analysis_text=analysis_text,
        priority="high" if (pains or employees) else "medium",
        needs_more_info=False,
        services=[r.service for r in recommendations],
        service_names=[r.label for r in recommendations],
    )


def _format_personalized_analysis(
    *,
    lang: str,
    biz_types: list[str],
    employees: int | None,
    current_tools: list[str],
    budget_raw: str | None,
    recommendations: list[RankedServiceRec],
    complementary: tuple[str, str] | None,
    notes: list[str],
    retrieved_industry_snippet: str | None,
) -> str:
    biz_label = get_business_name(biz_types[0], lang) if biz_types else None

    # Context summary header reflecting remembered conversation facts
    if lang == "ar":
        ctx_parts = []
        if biz_label:
            ctx_parts.append(f"نشاطك في مجال **{biz_label}**")
        if employees:
            ctx_parts.append(f"فريق من **{employees} موظفين**")
        if current_tools:
            ctx_parts.append(f"الأدوات الحالية: {', '.join(current_tools)}")
        if budget_raw:
            ctx_parts.append(f"الميزانية: {budget_raw}")
        header = f"بناءً على كل التفاصيل التي شاركتها ({' • '.join(ctx_parts)})، إليك أفضل حلول أنصح بها:" if ctx_parts else "بناءً على احتياجاتك، إليك ما أنصح به:"
        comp_prefix = "💡 **إضافة مكملة مقترحة:** يمكنك تعزيز هذا الحل بـ "
        footer = "ملاحظة: هذه الأسعار تقديرية فقط — السعر النهائي يُحدَّد بمرونة مع Kathy. أخبرني أي خيار يهمك (مثلاً: «الخيار الأول» أو اسم النظام) لأشرح تفاصيله أو أبدأ طلبك!"
    elif lang == "ar-LB":
        ctx_parts = []
        if biz_label:
            ctx_parts.append(f"شغلك بمجال **{biz_label}**")
        if employees:
            ctx_parts.append(f"عندك **{employees} موظفين**")
        if budget_raw:
            ctx_parts.append(f"الميزانية: {budget_raw}")
        header = f"بناءً ع كل شي خبرتني ياه ({' • '.join(ctx_parts)})، هيدا أنسب حل برشحلك ياه:" if ctx_parts else "بناءً ع شغلك، هيدا يلي برشحلك ياه:"
        comp_prefix = "💡 **إضافة بتكمل الشغل:** فيك تضيف كمان "
        footer = "ملاحظة: الأسعار تقريبية والسعر النهائي بيتفصل مع Kathy. قلّي أي خيار عجبك (مثلاً «أول خيار» أو «الـ CRM») لأعطيك تفاصيل أكتر أو نبلّش بالطلب!"
    elif lang == "ar-KH":
        ctx_parts = []
        if biz_label:
            ctx_parts.append(f"نشاط **{biz_label}**")
        if employees:
            ctx_parts.append(f"**{employees} موظفين**")
        header = f"بناءً على تفاصيلك ({' • '.join(ctx_parts)})، هذي أفضل الحلول المقترحة:" if ctx_parts else "بناءً على احتياجاتك، هذي التوصيات:"
        comp_prefix = "💡 **إضافة مكملة:** أنصحك تضيف معها "
        footer = "الأسعار تقديرية والسعر النهائي مع Kathy. أخبرني أي خيار يهمك (مثل «الخيار الأول») للتفاصيل أو بدء الطلب!"
    elif lang == "ar-LATN":
        ctx_parts = []
        if biz_label:
            ctx_parts.append(f"{biz_label}")
        if employees:
            ctx_parts.append(f"{employees} mowazafin")
        if current_tools:
            ctx_parts.append(f"3am teshteghel 3al {', '.join(current_tools)}")
        if budget_raw:
            ctx_parts.append(f"budget {budget_raw}")
        header = f"7asab kel shi 5abartni yah ({' • '.join(ctx_parts)}), hayda a7san system bansa7ak fi:" if ctx_parts else "7asab talabak, hayda a7san system bansa7ak fi:"
        comp_prefix = "💡 Smart Add-On (bekammel l shoghol): Fik tdef ma3o "
        footer = 'Hayde as3ar ta2riban bas — l se3er l neha2i betfassal ma3 Kathy. Es2alni 3an ayya 5iyar (masalan "awal 5iyar" aw "shu 3an l CRM?") aw 2elli "baddi otlob" la nballesh!'
    elif lang == "fr":
        ctx_parts = []
        if biz_label:
            ctx_parts.append(f"**{biz_label}**")
        if employees:
            ctx_parts.append(f"**{employees} employés**")
        if budget_raw:
            ctx_parts.append(f"budget {budget_raw}")
        header = f"Compte tenu de votre contexte ({' • '.join(ctx_parts)}), voici mes recommandations personnalisées :" if ctx_parts else "Voici mes recommandations personnalisées :"
        comp_prefix = "💡 **Complément stratégique :** vous pouvez associer "
        footer = "Ces estimations sont indicatives — Kathy ajustera le tarif final avec vous. Demandez-moi des détails sur n'importe quelle option (ex. « la première option ») !"
    elif lang == "de":
        ctx_parts = []
        if biz_label:
            ctx_parts.append(f"**{biz_label}**")
        if employees:
            ctx_parts.append(f"**{employees} Mitarbeiter**")
        if budget_raw:
            ctx_parts.append(f"Budget {budget_raw}")
        header = f"Basierend auf Ihrem gesamten Kontext ({' • '.join(ctx_parts)}) empfehle ich Ihnen folgende Lösung:" if ctx_parts else "Basierend auf Ihren Angaben empfehle ich:"
        comp_prefix = "💡 **Sinnvolle Ergänzung:** ideal kombinierbar mit "
        footer = "Alle Preise sind Richtwerte — Kathy stimmt das endgültige Angebot flexibel mit Ihnen ab. Fragen Sie mich gerne nach Details (z. B. „die erste Option“)!"
    else:
        ctx_parts = []
        if biz_label:
            ctx_parts.append(f"**{biz_label}**")
        if employees:
            ctx_parts.append(f"**{employees} employees**")
        if current_tools:
            ctx_parts.append(f"currently using {', '.join(current_tools)}")
        if budget_raw:
            ctx_parts.append(f"budget {budget_raw}")
        header = f"Based on everything you shared ({' • '.join(ctx_parts)}), here is the tailored system stack I recommend:" if ctx_parts else "Based on your needs, here is the tailored system stack I recommend:"
        comp_prefix = "💡 **Smart Complementary Add-On:** Pair this with "
        footer = "These are rough estimates — final pricing is tailored flexibly with Kathy. Ask me about any option (e.g., \"tell me more about the first option\" or \"what about the CRM?\") or say \"I want to order\" to get started!"

    lines = [header, ""]
    for rec in recommendations:
        lines.append(f"{rec.rank}. **{rec.label}** ({rec.price_range}) — {rec.reason}.")

    if notes:
        lines.append("")
        for n in notes[:2]:
            lines.append(f"🧠 {n}")

    if complementary:
        _, comp_text = complementary
        lines.append("")
        lines.append(f"{comp_prefix}{comp_text}.")

    lines.append("")
    lines.append(footer)
    return "\n".join(lines)
