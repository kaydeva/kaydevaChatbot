"""Forward-chaining Implied-Need Inference Engine ('reading between the lines').

Analyzes the cumulative session profile across turns to infer unstated business
needs, architectural recommendations, and consulting insights.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any


@dataclass
class InferenceOutcome:
    implied_needs: list[str] = field(default_factory=list)
    boosted_services: dict[str, float] = field(default_factory=dict)
    consulting_notes: dict[str, list[str]] = field(default_factory=dict)  # lang -> notes
    recommend_mvp: bool = False


def infer_implied_needs(profile: dict[str, Any], lang: str = "en") -> InferenceOutcome:
    outcome = InferenceOutcome()
    biz_types = set(profile.get("business_types") or [])
    pains = set(profile.get("pain_points") or [])
    tools = set(profile.get("current_tools") or [])
    goals = set(profile.get("goals") or [])
    employees = profile.get("employees")
    size_tier = profile.get("company_size_tier")
    budget_usd = profile.get("budget_usd")
    urgency = profile.get("urgency", "normal")

    def _add_service_boost(svc: str, weight: float) -> None:
        outcome.boosted_services[svc] = outcome.boosted_services.get(svc, 0.0) + weight

    def _add_note(translations: dict[str, str]) -> None:
        text = translations.get(lang) or translations["en"]
        outcome.consulting_notes.setdefault(lang, []).append(text)

    # Rule 1: Pharmacy / retail / restaurant with >=3 employees -> multi-user POS + live stock + role access
    if (biz_types & {"pharmacy", "retail_store", "clothing_store", "restaurant", "cafe", "bakery"}) and (
        (employees is not None and employees >= 3) or size_tier in ("small", "medium", "enterprise")
    ):
        outcome.implied_needs.extend(["multi_user_role_permissions", "real_time_inventory_sync", "cashier_reconciliation"])
        _add_service_boost("pos_system", 2.5)
        _add_service_boost("dashboard", 2.0)
        if "pharmacy" in biz_types:
            outcome.implied_needs.extend(["batch_expiry_alerts", "chronic_refill_reminders"])
            _add_service_boost("crm", 1.5)
            _add_note(
                {
                    "en": f"With {employees or 'multiple'} staff in a pharmacy, shared live stock & batch/expiry alerts prevent costly expired-medicine losses and cashier mismatches.",
                    "ar": f"مع وجود {employees or 'عدة'} موظفين في صيدلية، نظام المخزون اللحظي وتنبيهات تواريخ الانتهاء يمنع خسائر انتهاء الصلاحية وتضارب الكاشير.",
                    "ar-LB": f"مع وجود {employees or 'عدة'} موظفين بصيدلية، سيستم مخزون لحظي وتنبيهات تواريخ الانتهاء بيمنع خسائر الأدوية المنتهية وبيرتب الشغل بين الكل.",
                    "ar-KH": f"مع وجود {employees or 'عدة'} موظفين في صيدلية، نظام المخزون وتنبيهات الصلاحية يمنع الخسائر ويوحّد العمل.",
                    "ar-LATN": f"Ma3 {employees or 'kaza'} mowazafin b saydaliye, live stock & expiry alerts bemna3o 5asayer l adwiye l mentehye w beratebo l shoghol ben l kel.",
                    "fr": f"Avec {employees or 'plusieurs'} employés en pharmacie, un stock partagé en temps réel avec alertes de péremption évite les pertes coûteuses.",
                    "de": f"Bei {employees or 'mehreren'} Mitarbeitern in einer Apotheke verhindern Echtzeit-Bestand und Verfallsdatum-Alarme teure Verluste.",
                }
            )

    # Rule 2: Manual / Paper / Excel + team >= 2 -> cloud DB migration + workflow automation
    if (tools & {"excel", "paper", "nothing"}) or ("manual_processes" in pains):
        outcome.implied_needs.extend(["excel_to_cloud_migration", "automated_daily_reporting"])
        _add_service_boost("dashboard", 1.8)
        _add_service_boost("automation", 1.8)
        if employees is not None and employees >= 2:
            outcome.implied_needs.append("multi_user_access_control")
            _add_note(
                {
                    "en": "Moving your team off paper/Excel into a shared cloud dashboard eliminates version conflicts and saves hours of manual end-of-day tallying.",
                    "ar": "الانتقال من الورق أو إكسل إلى لوحة سحابية مشتركة يلغي تضارب الملفات ويوفر ساعات الجرد اليومي.",
                    "ar-LB": "النقلة من الورق والإكسل لداشبورد مشترك بتمنع الأخطاء وبتوفر ساعات جرد يومياً.",
                    "ar-KH": "التحول من الورق والإكسل للوحة سحابية موحدة يمنع الأخطاء ويوفر وقت الفريق.",
                    "ar-LATN": "L na2le mn l wara2 wl Excel la shared cloud dashboard btemna3 l a5ta2 w btwaffer se3at jard kel yom.",
                    "fr": "Quitter le papier/Excel pour un tableau de bord cloud partagé supprime les erreurs et fait gagner des heures chaque semaine.",
                    "de": "Der Umstieg von Papier/Excel auf ein gemeinsames Cloud-Dashboard verhindert Fehler und spart jede Woche Stunden.",
                }
            )

    # Rule 3: Medium / Enterprise team (>=12 employees) -> ERP readiness & department unification
    if (employees is not None and employees >= 12) or size_tier in ("medium", "enterprise"):
        outcome.implied_needs.extend(["department_unification", "hr_payroll_tracking", "executive_kpi_visibility"])
        _add_service_boost("erp", 2.8)
        _add_service_boost("dashboard", 1.8)
        _add_note(
            {
                "en": f"At {employees or '15+'} employees, disconnected tools create costly silos—a modular ERP or multi-role Dashboard keeps operations, staff, and finance aligned.",
                "ar": f"عند وجود {employees or '15+'} موظفاً، الأنظمة المتفرقة تسبب بطءاً؛ لذلك يوصى بنظام ERP مرن أو لوحة إدارة متعددة الصلاحيات.",
                "ar-LB": f"مع {employees or '15+'} موظف، الشغل على أدوات متفرقة بضيع وقت؛ نظام ERP مرحلي أو داشبورد متعدد الصلاحيات بيربط كل الأقسام.",
                "ar-KH": f"مع {employees or '15+'} موظف، نظام ERP مرن أو لوحة تحكم شاملة يوحّد الأقسام والتقارير.",
                "ar-LATN": f"Ma3 {employees or '15+'} mowazafin, l adawat l mfarra2a bdayye3 wa2et; modular ERP aw multi-role Dashboard berbot kel l a2sam sawa.",
                "fr": f"À partir de {employees or '15+'} employés, un ERP modulaire ou un tableau de bord multi-rôles élimine les silos entre services.",
                "de": f"Ab {employees or '15+'} Mitarbeitern verhindert ein modulares ERP oder Multi-Rollen-Dashboard teure Datensilos.",
            }
        )

    # Rule 4: Appointment-heavy verticals -> Online Booking + WhatsApp reminders
    if biz_types & {"clinic", "beauty_salon", "gym", "law_firm", "automotive", "consulting"}:
        outcome.implied_needs.extend(["self_service_booking", "automated_whatsapp_reminders"])
        _add_service_boost("booking_system", 2.0)
        _add_service_boost("automation", 1.5)
        _add_service_boost("crm", 1.5)

    # Rule 5: Lead-heavy verticals (Real Estate, E-commerce, SaaS, Schools) -> CRM + AI Agent
    if biz_types & {"real_estate", "ecommerce", "saas", "university"} or ("more_clients" in goals):
        outcome.implied_needs.extend(["24_7_lead_capture", "automated_follow_up_pipeline"])
        _add_service_boost("crm", 1.6)
        _add_service_boost("ai_agent", 1.3)
        _add_service_boost("website", 1.2)

    # Rule 6: Tight budget (< $600) with high ambition -> Phased MVP recommendation
    if budget_usd is not None and budget_usd < 600:
        outcome.recommend_mvp = True
        outcome.implied_needs.append("phased_mvp_delivery")
        _add_service_boost("website", 2.0)
        _add_service_boost("ui_ux", 1.2)
        _add_note(
            {
                "en": f"With a starting budget around {profile.get('budget_raw')}, we recommend a smart Phase-1 MVP (e.g., high-converting landing page or focused automation at $250–$400) built cleanly so Phase 2 modules plug straight in later.",
                "ar": f"مع ميزانية مبدئية حول {profile.get('budget_raw')}، ننصح ببدء مرحلة أولى ذكية (MVP) مثل صفحة هبوط أو أتمتة مركزة ($250–$400) قابلة للتوسع لاحقاً.",
                "ar-LB": f"مع ميزانية مبدئية حول {profile.get('budget_raw')}، مننصح نبلش بـ MVP ذكي ($250–$400) ونبني عليه المرحلة التانية بس يكبر الشغل.",
                "ar-KH": f"مع ميزانية حول {profile.get('budget_raw')}، الأفضل نبدأ بـ MVP عملي ($250–$400) ثم نتوسع مرحلياً.",
                "ar-LATN": f"Ma3 starting budget 7awale {profile.get('budget_raw')}, bansa7ak nballesh b Phase-1 MVP zaki ($250–$400) w nezid Phase 2 modules bas yekbar el shoghol.",
                "fr": f"Avec un budget initial autour de {profile.get('budget_raw')}, nous conseillons un MVP Phase 1 (250 $–400 $) évolutif pour ajouter la suite sans tout refaire.",
                "de": f"Bei einem Startbudget um {profile.get('budget_raw')} empfehlen wir ein schlankes Phase-1-MVP (250 $–400 $), das später nahtlos erweitert werden kann.",
            }
        )

    # Rule 7: Urgent timeline -> Prioritize rapid launch
    if urgency == "high":
        outcome.implied_needs.append("rapid_mvp_turnaround")
        _add_note(
            {
                "en": "Since your timeline is urgent, we can launch the core workflow in days as a focused MVP and roll out secondary features right after.",
                "ar": "بما أن موعدك عاجل، يمكننا إطلاق الوظائف الأساسية بسرعة كـ MVP خلال أيام ثم استكمال الإضافات.",
                "ar-LB": "بما إنك مستعجل، فينا نطلق الأساسيات بسرعة خلال أيام ونكمل الإضافات مباشرة بعدها.",
                "ar-KH": "بما إن الوقت ضيق، نطلق النسخة الأساسية السريعة أولاً ثم نضيف الباقي.",
                "ar-LATN": "Bima ennak mesta3jel, finna nballesh bil core MVP b kam yom w nkammel ba2i el features dighri ba3da.",
                "fr": "Vu l'urgence, nous pouvons livrer le cœur du système rapidement en MVP puis ajouter les modules secondaires.",
                "de": "Da Ihr Zeitplan dringend ist, starten wir mit dem wichtigsten Kern-MVP und rollen Zusatzfunktionen direkt danach aus.",
            }
        )

    # Deduplicate implied_needs and sync back to profile
    outcome.implied_needs = list(dict.fromkeys(outcome.implied_needs))
    profile["implied_needs"] = list(dict.fromkeys((profile.get("implied_needs") or []) + outcome.implied_needs))
    return outcome
