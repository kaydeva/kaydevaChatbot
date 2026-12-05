"""Intelligent Knowledge-Gap & Discovery Follow-Up Handler (with native ar-LATN Arabizi)."""

from __future__ import annotations

from typing import Any

from app.services.consultation.catalogs import get_business_name


def generate_smart_gap_followup(profile: dict[str, Any], lang: str = "en") -> str:
    """Ask targeted clarifying questions only for what is still unknown in profile."""
    biz_types: list[str] = profile.get("business_types") or []
    employees = profile.get("employees")
    pains: list[str] = profile.get("pain_points") or []
    goals: list[str] = profile.get("goals") or []
    budget = profile.get("budget_raw")

    biz_label = get_business_name(biz_types[0], lang) if biz_types else None

    # Case A: We know business type + employees, only missing main pain/goal or budget
    if biz_label and employees:
        if not pains and not goals:
            return {
                "en": f"Got it — a **{biz_label}** with **{employees} employees**! To recommend the exact right setup, what's your biggest daily challenge right now (e.g., inventory/stock tracking, customer follow-ups, online orders, or daily reports)? Or would you like me to recommend the best system right away?",
                "ar": f"ممتاز — **{biz_label}** بفريق من **{employees} موظفين**! لأرشح لك الحل الأدق، ما أكبر تحدٍ يومي تواجهه حالياً (مثل المخزون، متابعة العملاء، الطلبات أونلاين، أو التقارير)؟ أو تحب أقترح عليك أفضل نظام مباشرة؟",
                "ar-LB": f"حلو كتير — **{biz_label}** مع **{employees} موظفين**! لحتى أقترحلك أنسب سيستم، شو أكتر شي عم يتعبك يومياً (البضاعة والمخزون، متابعة الزباين، الطلبات أونلاين، أو التقارير)؟ أو بدك أرشحلك الحل الأفضل دغري؟",
                "ar-KH": f"ممتاز — **{biz_label}** مع **{employees} موظفين**! عشان أرشح لك أنسب نظام، وش أكبر تحدي يومي عندك (المخزون، متابعة العملاء، الطلبات أونلاين، أو التقارير)؟",
                "ar-LATN": f"7elo ktir — {biz_label} ma3 {employees} mowazafin! La a3tik adak tawsiye, shu aktar shi 3am yeta3bak bl shoghol (l makhzoun, motaba3et l zabayen, online orders, aw daily reports)? Aw baddak a2tare7lak a7san system dighri?",
                "fr": f"Noté — **{biz_label}** avec **{employees} employés** ! Pour vous recommander la solution exacte, quel est votre plus grand défi quotidien (stocks, suivi clients, commandes en ligne ou rapports) ?",
                "de": f"Verstanden — **{biz_label}** mit **{employees} Mitarbeitern**! Was ist aktuell Ihre größte tägliche Herausforderung (Lagerbestand, Kundenbetreuung, Online-Bestellungen oder Berichte)?",
            }.get(lang, "")

    # Case B: We know business type, missing team size & main challenge
    if biz_label and not employees:
        return {
            "en": f"Awesome — running a **{biz_label}** gives us clear opportunities to streamline and grow! To tailor the exact recommendation:\n• Roughly how many people are on your team?\n• What's your biggest priority right now — getting more clients, organizing operations/inventory, or automating manual work?",
            "ar": f"رائع — إدارة **{biz_label}** تفتح فرصاً ممتازة للنمو والتنظيم! لتخصيص أفضل توصية لك:\n• كم عدد أفراد فريقك تقريباً؟\n• ما أولويتك الحالية — جذب عملاء أكثر، تنظيم العمليات والمخزون، أم أتمتة العمل اليدوي؟",
            "ar-LB": f"حلو كتير — شغل **{biz_label}** فيه فرص قوية للتطوير! لحتى فصّلك أحسن حل:\n• كم موظف عندك تقريباً؟\n• شو أولويتك هلأ — زباين أكتر، تنظيم البضاعة والشغل، أو أتمتة الشغل اليدوي؟",
            "ar-KH": f"ممتاز — نشاط **{biz_label}** له حلول رقمية قوية! عشان أخصص لك التوصية:\n• كم عدد الموظفين عندك تقريباً؟\n• وش أولويتك حالياً — عملاء أكثر، تنظيم المخزون والعمليات، أو أتمتة الشغل؟",
            "ar-LATN": f"7elo ktir — {biz_label} fi foras 2awiye la yettawar! La fassellak a7san 7al:\n• Kam mowazaf 3andak ta2riban?\n• Shu awlawiytak halla2 — zabayen aktar, tanzim l makhzoun wl shoghol, aw automation la twafer wa2et?",
            "fr": f"Super — gérer une activité de **{biz_label}** offre de belles opportunités ! Pour personnaliser ma recommandation :\n• Combien de personnes composent votre équipe ?\n• Quelle est votre priorité : plus de clients, mieux organiser vos opérations/stocks, ou automatiser le travail manuel ?",
            "de": f"Klasse — für ein **{biz_label}** gibt es starke digitale Lösungen! Für eine maßgeschneiderte Empfehlung:\n• Wie groß ist Ihr Team ungefähr?\n• Was ist Ihre Hauptpriorität — mehr Kunden, bessere Bestands-/Betriebskontrolle oder Automatisierung?",
        }.get(lang, "")

    # Case C: We know team size, missing business type
    if employees and not biz_label:
        return {
            "en": f"Thanks — noted that you have a team of **{employees}**. What type of business or industry are you in, and what's the main process you'd like to improve?",
            "ar": f"شكراً — تم تسجيل فريق من **{employees} موظفين**. ما نوع نشاطك التجاري، وما العملية الأساسية التي ترغب بتطويرها؟",
            "ar-LB": f"تمام — عندك **{employees} موظفين**. شو نوع شغلك أو مجالك، وشو أكتر شي حاب تحسّنه؟",
            "ar-KH": f"تمام — عندك **{employees} موظفين**. وش مجال شغلك، وشو العملية اللي حاب تطورها؟",
            "ar-LATN": f"Tamam — 3andak **{employees} mowazafin**. Shu no3 shoghlak aw majalak, w shu aktar shi 7abeb t7assno?",
            "fr": f"Merci — noté pour votre équipe de **{employees} personnes**. Quel est votre secteur d'activité et quel processus souhaitez-vous améliorer en priorité ?",
            "de": f"Danke — **{employees} Mitarbeiter** sind notiert. In welcher Branche sind Sie tätig und welchen Ablauf möchten Sie zuerst verbessern?",
        }.get(lang, "")

    # Case D: Totally fresh/ambiguous query -> concise 2-question guided discovery
    budget_hint = f" (budget noted: {budget})" if budget else ""
    return {
        "en": f"I'd love to point you to the exact right solution{budget_hint}! So I don't guess blindly, could you share:\n1. What type of business or project is this for?\n2. Are you looking to attract more clients (Website/E-commerce), gain internal control (Dashboard/POS/CRM/ERP), or save time (Automation/AI Agent)?",
        "ar": "يسعدني توجيهك للحل الأدق! حتى أساعدك بدقة، شاركني:\n1. ما نوع مشروعك أو نشاطك التجاري؟\n2. هل هدفك الأساسي جذب عملاء أكثر (موقع/متجر)، تنظيم العمل (داشبورد/CRM/ERP)، أم توفير الوقت (أتمتة/ذكاء اصطناعي)؟",
        "ar-LB": "بحب ساعدك توصل لأحسن حل! لحتى ما أحزر، خبرني:\n1. شو نوع شغلك أو فكرة مشروعك؟\n2. شو هدفك الأساسي — زباين أكتر (موقع/متجر)، تنظيم الشغل (داشبورد/CRM/ERP)، أو توفير وقت (أتمتة/AI)؟",
        "ar-KH": "يسعدني أساعدك توصل للحل الأنسب! عطني فكرة سريعة:\n1. وش نوع نشاطك أو مشروعك؟\n2. هل هدفك عملاء أكثر (موقع/متجر)، تنظيم داخلي (لوحة تحكم/CRM/ERP)، أو توفير وقت (أتمتة/AI)؟",
        "ar-LATN": "B7eb sa3dak tewsal la a7san 7al! La ma e7zar 3al fadi, 5aberni:\n1. Shu no3 shoghlak aw fekret mashrou3ak?\n2. Shu hadafak l asasi — zabayen aktar (Website/E-Commerce), tanzim l shoghol (Dashboard/POS/CRM/ERP), aw tawfir wa2et (Automation/AI Agent)?",
        "fr": "Je serais ravi de vous orienter vers la solution idéale ! Pouvez-vous me préciser :\n1. Quel est votre type d'entreprise ou de projet ?\n2. Cherchez-vous plus de clients (Site/E-commerce), plus de contrôle interne (Dashboard/CRM/ERP) ou gagner du temps (Automatisation/IA) ?",
        "de": "Ich helfe Ihnen sehr gerne zur passenden Lösung! Verraten Sie mir kurz:\n1. Für welche Art von Unternehmen oder Projekt suchen Sie eine Lösung?\n2. Geht es um mehr Kunden (Website/Shop), interne Kontrolle (Dashboard/CRM/ERP) oder Zeitersparnis (Automatisierung/KI)?",
    }.get(lang, "")
