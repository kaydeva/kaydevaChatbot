"""Persistent 9-Service Guided Order Collection FSM (100% parity with src/bot.js)."""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Any

from app.services.chat.intent_router import detect_order_service_type
from app.services.chat.templates import pick_lang
from app.services.consultation.catalogs import get_service_name

ORDER_STEPS = {
    "idle": "idle",
    "asking_title": "asking_title",
    "asking_desc": "asking_desc",
    "asking_budget": "asking_budget",
    "asking_type": "asking_type",  # graduation extra budget step
    "asking_deadline": "asking_deadline",
    "confirming": "confirming",
    "done": "done",
}

WEBSITE_TYPES = {
    "ecommerce": ["ecommerce", "e-commerce", "shop", "store", "متجر", "محل", "online store"],
    "portfolio": ["portfolio", "بورتفوليو", "personal site"],
    "business": ["business", "company", "أعمال", "شركة"],
    "blog": ["blog", "مدونة", "news"],
    "landing": ["landing", "page", "هبوط", "صفحة هبوط"],
    "education": ["education", "school", "academy", "أكاديمية", "تعليم"],
    "saas": ["saas", "platform", "منصة"],
}

QUESTION_RE = re.compile(
    r"[?؟]|^(?:what|how|why|when|where|who|which|can|do|does|is|are|could|would|"
    r"ماذا|كيف|لماذا|متى|أين|من|هل|كم|شو|ليش|وين|"
    r"quelle|quel|comment|pourquoi|combien|est-ce|peut|"
    r"was|wie|warum|wo|wer|welche|kann)\b",
    re.I,
)


def looks_like_question(text: str) -> bool:
    t = (text or "").strip()
    return bool(t and QUESTION_RE.search(t))


def detect_website_subtype(text: str) -> str | None:
    lower = (text or "").lower()
    for wtype, kws in WEBSITE_TYPES.items():
        if any(kw in lower for kw in kws):
            return wtype
    return None


def order_start_message(service_type: str, lang: str) -> str:
    svc = get_service_name(service_type, lang) if service_type != "unknown" else None
    if service_type == "graduation":
        return pick_lang(
            {
                "en": "Exciting! 🎓 We'll make your graduation project shine — clean code, documentation report, and presentation-ready slides.\n\nTell me: What's your project title or topic?",
                "ar": "رائع! 🎓 سنجعل مشروع تخرجك مميزاً بكود نظيف وتقرير وعرض باوربوينت جاهز.\n\nأخبرني: ما عنوان أو موضوع مشروعك؟",
                "ar-LB": "مميز! 🎓 رح نخلي مشروع تخرجك يلمع بكود نظيف وتقرير وباوربوينت.\n\nخبرني: شو عنوان أو موضوع مشروعك؟",
                "ar-KH": "ممتاز! 🎓 ننفذ لك مشروع تخرج مميز مع الكود والتقرير والباوربوينت.\n\nوش عنوان أو موضوع المشروع؟",
                "ar-LATN": "Momtaz! 🎓 Ra7 ne3malak **Graduation Project** momayyaz ma3 clean code, report, w PPT ready lal presentation.\n\n5abbirni: shu 3onwan aw mawdou3 mashrou3ak?",
                "fr": "Super ! 🎓 Faisons briller votre projet de fin d'études (code propre, rapport, présentation).\n\nQuel est le titre ou le sujet de votre projet ?",
                "de": "Aufregend! 🎓 Wir machen Ihr Abschlussprojekt perfekt (sauberer Code, Bericht, Präsentation).\n\nWie lautet der Titel oder das Thema?",
            },
            lang,
        )
    if service_type == "unknown":
        return pick_lang(
            {
                "en": "Awesome! 🚀 Let's build something extraordinary together. Which service are you interested in? (Website, Dashboard, POS System, Mobile App, CRM, ERP, Automation, AI Agent, UI/UX Design, or Graduation Project)",
                "ar": "رائع! 🚀 أي خدمة تود طلبها؟ (موقع إلكتروني، لوحة تحكم، نظام POS، تطبيق موبايل، CRM، ERP، أتمتة، شات بوت ذكي، تصميم UI/UX، أو مشروع تخرج)",
                "ar-LB": "ع راسي! 🚀 أي خدمة بدك تطلبها؟ (موقع، داشبورد، POS، تطبيق موبايل، CRM، ERP، أتمتة، شات بوت، UI/UX، أو مشروع تخرج)",
                "ar-KH": "ممتاز! 🚀 أي خدمة تحب تبدأ فيها؟ (موقع، لوحة تحكم، POS، تطبيق، CRM، ERP، أتمتة، شات بوت، UI/UX، أو مشروع تخرج)",
                "ar-LATN": "3a rasi! 🚀 Ayya 5edme baddak totlob? (Website, Dashboard, POS, Mobile App, CRM, ERP, Automation, AI Agent, UI/UX, aw Graduation Project)",
                "fr": "Super ! 🚀 Quel service souhaitez-vous commander ? (Site Web, Tableau de bord, POS, App Mobile, CRM, ERP, Automatisation, Agent IA, UI/UX, Projet de fin d'études)",
                "de": "Großartig! 🚀 Welchen Service möchten Sie bestellen? (Website, Dashboard, POS, Mobile App, CRM, ERP, Automatisierung, KI-Assistent, UI/UX oder Abschlussprojekt)",
            },
            lang,
        )
    return pick_lang(
        {
            "en": f"Great choice! 🚀 Let's build your **{svc}**.\n\nFirst, what's the name or main purpose of your {svc}?",
            "ar": f"اختيار ممتاز! 🚀 لنبدأ في بناء **{svc}** الخاص بك.\n\nأولاً، ما اسم أو الهدف الرئيسي من هذا المشروع؟",
            "ar-LB": f"اختيار حلو! 🚀 يللا نبني **{svc}** إلك.\n\nأول شي، شو اسم أو هدف الـ {svc}؟",
            "ar-KH": f"اختيار ممتاز! 🚀 خلنا نبدأ بـ **{svc}**.\n\nوش اسم أو الهدف الرئيسي للمشروع؟",
            "ar-LATN": f"E5tiyar 7elo ktir! 🚀 Yalla nebni **{svc}** la shoghlak.\n\nAwal shi, shu esem aw hadaf el {svc}?",
            "fr": f"Excellent choix ! 🚀 Créons votre **{svc}**.\n\nQuel est le nom ou l'objectif principal de votre projet ?",
            "de": f"Tolle Wahl! 🚀 Lassen Sie uns Ihr **{svc}** umsetzen.\n\nWie lautet der Name oder Hauptzweck Ihres Projekts?",
        },
        lang,
    )


def order_step_reprompt(step: str, service_type: str, lang: str) -> str:
    svc = get_service_name(service_type, lang) if service_type != "unknown" else "project"
    mapping = {
        "asking_title": {
            "en": f"\n\nNow back to your order — what's the name or purpose of your {svc}?",
            "ar": f"\n\nنعود لطلبك — ما اسم أو هدف {svc}؟",
            "ar-LB": f"\n\nنرجع لطلبك — شو اسم أو هدف الـ {svc}؟",
            "ar-KH": f"\n\nنرجع لطلبك — وش اسم أو هدف الـ {svc}؟",
            "ar-LATN": f"\n\nNerja3 la talabak — shu esem aw hadaf el {svc}?",
            "fr": f"\n\nRevenons à votre commande — quel est le nom ou l'objectif de votre {svc} ?",
            "de": f"\n\nZurück zu Ihrer Bestellung — wie lautet der Name oder Zweck für Ihr {svc}?",
        },
        "asking_desc": {
            "en": f"\n\nLet's continue — what details or field/features do you need for your {svc}?",
            "ar": f"\n\nلنكمل — ما التفاصيل أو التخصص/الميزات المطلوبة لـ {svc}؟",
            "ar-LB": f"\n\nيللا نكمل — شو التفاصيل أو الميزات يلي بدك ياها لـ {svc}؟",
            "ar-KH": f"\n\nنكمل طلبك — وش التفاصيل أو الميزات المطلوبة؟",
            "ar-LATN": f"\n\nYalla nkammel — shu el tafasil aw el features li baddak yaha la {svc}?",
            "fr": f"\n\nContinuons — quels détails ou fonctionnalités souhaitez-vous pour votre {svc} ?",
            "de": f"\n\nLassen Sie uns fortfahren — welche Details oder Funktionen benötigen Sie?",
        },
        "asking_budget": {
            "en": f"\n\nBack to your order — what's your estimated budget for this {svc}? (or say \"flexible\")",
            "ar": f"\n\nنعود لطلبك — ما الميزانية التقديرية لـ {svc}؟ (أو اكتب «مرنة»)",
            "ar-LB": f"\n\nنرجع للطلب — قديه الميزانية التقريبية لـ {svc}؟ (أو اكتب «مرنة»)",
            "ar-KH": f"\n\nنرجع للطلب — كم الميزانية المتوقعة لـ {svc}؟",
            "ar-LATN": f"\n\nNerja3 la talabak — 2adeh el budget el ta2ribiye la {svc}? (aw ektob \"flexible\")",
            "fr": f"\n\nRevenons à votre commande — quel est votre budget estimé ? (ou « flexible »)",
            "de": f"\n\nZurück zur Bestellung — wie hoch ist Ihr geschätztes Budget? (oder „flexibel“)",
        },
        "asking_type": {
            "en": "\n\nBack to your graduation project — what is your estimated budget? (e.g., $500, $1,000, or \"flexible\")",
            "ar": "\n\nنعود لمشروع التخرج — ما الميزانية التقديرية؟",
            "ar-LB": "\n\nنرجع لمشروع التخرج — قديه الميزانية التقريبية؟",
            "ar-KH": "\n\nنرجع لمشروع التخرج — كم الميزانية المتوقعة؟",
            "ar-LATN": "\n\nNerja3 la mashrou3 el ta5aroj — 2adeh el budget el ta2ribiye?",
            "fr": "\n\nRevenons à votre projet — quel est votre budget estimé ?",
            "de": "\n\nZurück zu Ihrem Abschlussprojekt — wie hoch ist Ihr geschätztes Budget?",
        },
        "asking_deadline": {
            "en": f"\n\nAlmost done! When do you need your {svc} completed?",
            "ar": f"\n\nتقريباً انتهينا! متى تحتاج تسليم {svc}؟",
            "ar-LB": f"\n\nخلصنا تقريباً! أيمتى بدك {svc} يكون جاهز؟",
            "ar-KH": f"\n\nتقريباً خلصنا! متى تحتاج التسليم؟",
            "ar-LATN": f"\n\n5allasna ta2riban! Emta baddak el {svc} ykoun jehez?",
            "fr": f"\n\nPresque terminé ! Pour quand avez-vous besoin de votre {svc} ?",
            "de": f"\n\nFast fertig! Bis wann benötigen Sie Ihr {svc}?",
        },
        "confirming": {
            "en": "\n\nFinal step — please share your contact info (email / phone / WhatsApp) so Kathy can follow up, or type \"skip\".",
            "ar": "\n\nالخطوة الأخيرة — شاركنا بريدك أو رقم الواتساب لتتواصل معك Kathy، أو اكتب «تخطي».",
            "ar-LB": "\n\nآخر خطوة — اترك إيميلك أو رقم الواتساب لتحكيك Kathy، أو اكتب \"skip\".",
            "ar-KH": "\n\nآخر خطوة — شاركنا الإيميل أو الواتساب لتتواصل وياك Kathy، أو اكتب «تخطي».",
            "ar-LATN": "\n\nA5ir 5atwe — etrok email-ak aw ra2em WhatsApp la te7kik Kathy, aw ektob \"skip\".",
            "fr": "\n\nDernière étape — laissez vos coordonnées (e-mail / WhatsApp) pour Kathy, ou tapez « skip ».",
            "de": "\n\nLetzter Schritt — hinterlassen Sie Ihre Kontaktdaten (E-Mail / WhatsApp) für Kathy oder tippen Sie „skip“.",
        },
    }
    return pick_lang(mapping.get(step, mapping["asking_title"]), lang)


@dataclass
class OrderStepOutcome:
    reply_text: str | None
    finished: bool


def advance_order_flow(order_state: dict[str, Any], text: str, lang: str) -> OrderStepOutcome:
    step = order_state.get("step", "idle")
    service_type = order_state.get("service_type", "unknown")
    collected: dict[str, Any] = order_state.setdefault("collected", {})
    clean = (text or "").strip()

    if step == "asking_title":
        # If user hadn't specified service type yet, detect it here
        if service_type == "unknown":
            detected = detect_order_service_type(clean)
            if detected != "unknown":
                order_state["service_type"] = detected
                service_type = detected
        collected["title"] = clean or get_service_name(service_type, lang)

        if service_type == "graduation":
            order_state["step"] = "asking_desc"
            return OrderStepOutcome(
                reply_text=pick_lang(
                    {
                        "en": f'Great! Your graduation project: "{collected["title"]}". What is your field of study / department? (e.g., Computer Science, IT, Engineering)',
                        "ar": f'ممتاز! مشروع تخرجك: "{collected["title"]}". ما هو تخصصك / قسمك؟ (مثلاً: علوم الحاسوب، تكنولوجيا المعلومات، هندسة)',
                        "ar-LB": f'حلو! مشروع تخرجك: "{collected["title"]}". شو تخصصك أو قسمك؟',
                        "ar-KH": f'تمام! مشروعك: "{collected["title"]}". وش تخصصك الدراسي؟',
                        "ar-LATN": f'7elo! Mashrou3 ta5arojak: "{collected["title"]}". Shu ta5assosak aw major taba3ak? (masalan CS, IT, Engineering)',
                        "fr": f'Super ! Votre projet : "{collected["title"]}". Quelle est votre filière / spécialité ?',
                        "de": f'Super! Ihr Abschlussprojekt: "{collected["title"]}". Was ist Ihr Fachbereich?',
                    },
                    lang,
                ),
                finished=False,
            )

        collected["desc"] = clean
        if service_type == "website":
            wtype = collected.get("websiteType") or detect_website_subtype(clean)
            if wtype:
                collected["websiteType"] = wtype
        order_state["step"] = "asking_budget"

        svc_label = get_service_name(service_type, lang)
        budget_example = "$250–$1,500" if service_type in ("website", "ui_ux") else "$800–$5,000"
        return OrderStepOutcome(
            reply_text=pick_lang(
                {
                    "en": f'Awesome! Your {svc_label}: "{collected["title"]}". What key features or pages do you need, and what is your estimated budget? (e.g., {budget_example}, or "flexible")',
                    "ar": f'رائع! {svc_label}: "{collected["title"]}". ما الميزات الرئيسية المطلوبة وما هي الميزانية التقديرية؟ (مثلاً: {budget_example} أو «مرنة»)',
                    "ar-LB": f'حلو كتير! {svc_label}: "{collected["title"]}". شو الميزات الأساسية المطلوبة وقديه الميزانية التقريبية؟ (مثلاً: {budget_example} أو «مرنة»)',
                    "ar-KH": f'ممتاز! {svc_label}: "{collected["title"]}". وش الميزات المطلوبة وكم الميزانية المتوقعة؟ ({budget_example} أو «مرنة»)',
                    "ar-LATN": f'7elo ktir! {svc_label}: "{collected["title"]}". Shu el features el asasiye li baddak yaha, w 2adeh el budget ta2riban? (masalan {budget_example} aw "flexible")',
                    "fr": f'Super ! Votre {svc_label} : "{collected["title"]}". Quelles fonctionnalités principales et quel budget estimé ? (ex. {budget_example} ou « flexible »)',
                    "de": f'Klasse! Ihr {svc_label}: "{collected["title"]}". Welche Hauptfunktionen benötigen Sie und wie hoch ist Ihr geschätztes Budget? (z. B. {budget_example} oder „flexibel“)',
                },
                lang,
            ),
            finished=False,
        )

    if step == "asking_desc":
        # Graduation field of study -> ask technical requirements next
        collected["desc"] = clean
        order_state["step"] = "asking_budget"
        return OrderStepOutcome(
            reply_text=pick_lang(
                {
                    "en": "Got it! What are your technical requirements (programming languages, frameworks, database, or specific features)?",
                    "ar": "ممتاز! ما هي المتطلبات التقنية المطلوبة (لغات البرمجة، الأطر، قواعد البيانات، أو ميزات محددة)؟",
                    "ar-LB": "تمام! شو المتطلبات التقنية المطلوبة (لغات برمجة، فريمورك، أو ميزات محددة)؟",
                    "ar-KH": "تمام! وش المتطلبات التقنية أو الميزات المطلوبة في المشروع؟",
                    "ar-LATN": "Tamam! Shu el technical requirements el matloube (programming languages, framework, database, aw features mo7addade)?",
                    "fr": "Noté ! Quelles sont vos exigences techniques (langages, frameworks, fonctionnalités) ?",
                    "de": "Notiert! Was sind Ihre technischen Anforderungen (Sprachen, Frameworks, Funktionen)?",
                },
                lang,
            ),
            finished=False,
        )

    if step == "asking_budget":
        if service_type == "graduation":
            collected["techReqs"] = clean
            order_state["step"] = "asking_type"
            return OrderStepOutcome(
                reply_text=pick_lang(
                    {
                        "en": 'Noted! What is your estimated budget for this graduation project? (e.g., $400–$1,000 or "flexible")',
                        "ar": "تم! ما هي الميزانية التقديرية لمشروع التخرج؟ (مثلاً: $400–$1,000 أو «مرنة»)",
                        "ar-LB": "منيح! قديه الميزانية التقريبية لمشروع التخرج؟ (مثلاً: $400–$1,000 أو «مرنة»)",
                        "ar-KH": "تمام! كم الميزانية المتوقعة لمشروع التخرج؟ ($400–$1,000 أو «مرنة»)",
                        "ar-LATN": 'Mni7! 2adeh el budget el ta2ribiye la mashrou3 el ta5aroj? (masalan $400–$1,000 aw "flexible")',
                        "fr": "Noté ! Quel est votre budget estimé pour ce projet ? (ex. 400 $–1 000 $ ou « flexible »)",
                        "de": "Notiert! Wie hoch ist Ihr geschätztes Budget? (z. B. 400 $–1.000 $ oder „flexibel“)",
                    },
                    lang,
                ),
                finished=False,
            )

        collected["budget"] = clean
        if clean and clean != collected.get("desc"):
            collected["desc"] = f"{collected.get('desc', '')} | Details/Budget: {clean}".strip(" |")
        order_state["step"] = "asking_deadline"
        return OrderStepOutcome(
            reply_text=pick_lang(
                {
                    "en": 'When do you need this completed? (e.g., "in 2 weeks", "end of next month", or "ASAP")',
                    "ar": 'ما هو الموعد النهائي المطلوب؟ (مثلاً: «خلال أسبوعين»، «نهاية الشهر»، أو «عاجل»)',
                    "ar-LB": 'أيمتى بدك المشروع يكون جاهز؟ (مثلاً: «بعد جمعتين» أو «بأسرع وقت»)',
                    "ar-KH": 'متى تحتاج ينتهي المشروع؟ (مثلاً: «خلال أسبوعين» أو «بأسرع وقت»)',
                    "ar-LATN": 'Emta baddak el mashrou3 ykoun jehez? (masalan "ba3ed jem3ten", "a5ir el shaher", aw "ASAP")',
                    "fr": 'Pour quand avez-vous besoin de ce projet ? (ex. « dans 2 semaines », « fin du mois »)',
                    "de": 'Bis wann benötigen Sie das Projekt? (z. B. „in 2 Wochen“, „Ende nächsten Monats“)',
                },
                lang,
            ),
            finished=False,
        )

    if step == "asking_type":
        collected["budget"] = clean
        order_state["step"] = "asking_deadline"
        return OrderStepOutcome(
            reply_text=pick_lang(
                {
                    "en": 'When is your graduation submission deadline? (e.g., "in 3 weeks", "June 15", "ASAP")',
                    "ar": "متى موعد تسليم / مناقشة مشروع التخرج؟",
                    "ar-LB": "أيمتى موعد تسليم مشروع التخرج؟",
                    "ar-KH": "متى موعد تسليم مشروع التخرج؟",
                    "ar-LATN": 'Emta maw3ed taslim aw muna2ashet mashrou3 el ta5aroj? (masalan "ba3ed 3 asabi3" aw "ASAP")',
                    "fr": "Quelle est votre date limite de soutenance / remise ?",
                    "de": "Wann ist Ihre Abgabefrist für das Abschlussprojekt?",
                },
                lang,
            ),
            finished=False,
        )

    if step == "asking_deadline":
        collected["deadline"] = clean
        order_state["step"] = "confirming"
        return OrderStepOutcome(
            reply_text=pick_lang(
                {
                    "en": 'Almost done! Please share your contact info (email / phone / WhatsApp) so Kathy can follow up with you — or type "skip".',
                    "ar": "قاربنا على الانتهاء! يرجى مشاركة معلومات التواصل (البريد / الهاتف / واتساب) لتتواصل معك Kathy مباشرة — أو اكتب «تخطي».",
                    "ar-LB": 'خلصنا تقريباً! اترك إيميلك أو رقم الواتساب لتحكيك Kathy — أو اكتب "skip".',
                    "ar-KH": "تقريباً خلصنا! اترك إيميلك أو رقم الواتساب عشان تتواصل وياك Kathy — أو اكتب «تخطي».",
                    "ar-LATN": '5allasna ta2riban! Etrok email-ak aw ra2em WhatsApp la te7kik Kathy dighri — aw ektob "skip".',
                    "fr": 'Presque terminé ! Laissez vos coordonnées (e-mail / téléphone / WhatsApp) pour Kathy — ou tapez « skip ».',
                    "de": 'Fast fertig! Bitte teilen Sie Ihre Kontaktdaten (E-Mail / Telefon / WhatsApp) für Kathy mit — oder tippen Sie „skip“.',
                },
                lang,
            ),
            finished=False,
        )

    if step == "confirming":
        if clean.lower() not in ("skip", "تخطي", "خطي"):
            collected["contact"] = clean
        order_state["step"] = "done"
        return OrderStepOutcome(reply_text=None, finished=True)

    return OrderStepOutcome(reply_text=None, finished=False)


def format_order_confirmation(order_state: dict[str, Any], lang: str) -> str:
    c = order_state.get("collected") or {}
    is_grad = order_state.get("service_type") == "graduation"
    title = c.get("title") or get_service_name(order_state.get("service_type", "unknown"), lang)
    details_line = f"\n• Field of Study: {c.get('desc')}" if is_grad and c.get("desc") else (f"\n• Details: {c.get('desc')}" if c.get("desc") else "")
    tech_line = f"\n• Technical Requirements: {c.get('techReqs')}" if is_grad and c.get("techReqs") else ""
    budget_line = f"\n• Budget: {c.get('budget')}" if c.get("budget") else ""
    deadline_line = f"\n• Timeline: {c.get('deadline')}" if c.get("deadline") else ""
    contact_line = f"\n• Contact: {c.get('contact')}" if c.get("contact") else ""

    return pick_lang(
        {
            "en": f"🎉 Order Successfully Submitted!\n\n📋 Summary:\n• Service: {title}{details_line}{tech_line}{budget_line}{deadline_line}{contact_line}\n\nKathy will review your requirements and reach out to you shortly!",
            "ar": f"🎉 تم تسجيل طلبك بنجاح!\n\n📋 المُلخص:\n• الخدمة: {title}{details_line}{tech_line}{budget_line}{deadline_line}{contact_line}\n\nستقوم Kathy بمراجعة طلبك والتواصل معك قريباً!",
            "ar-LB": f"🎉 سجلنا طلبك بنجاح!\n\n📋 المُلخص:\n• الخدمة: {title}{details_line}{tech_line}{budget_line}{deadline_line}{contact_line}\n\nKathy رح تراجع طلبك وتحكيك بأقرب وقت!",
            "ar-KH": f"🎉 تم تسجيل طلبك بنجاح!\n\n📋 الملخص:\n• الخدمة: {title}{details_line}{tech_line}{budget_line}{deadline_line}{contact_line}\n\nKathy بتراجع طلبك وتتواصل وياك قريباً!",
            "ar-LATN": f"🎉 Sajjalna talabak b naja7!\n\n📋 Summary:\n• Service: {title}{details_line}{tech_line}{budget_line}{deadline_line}{contact_line}\n\nKathy ra7 traje3 talabak w te7kik b a2rab wa2et!",
            "fr": f"🎉 Commande enregistrée avec succès !\n\n📋 Résumé :\n• Service : {title}{details_line}{tech_line}{budget_line}{deadline_line}{contact_line}\n\nKathy examinera votre demande et vous recontactera sous peu !",
            "de": f"🎉 Bestellung erfolgreich übermittelt!\n\n📋 Zusammenfassung:\n• Service: {title}{details_line}{tech_line}{budget_line}{deadline_line}{contact_line}\n\nKathy prüft Ihre Anforderungen und meldet sich in Kürze!",
        },
        lang,
    )
