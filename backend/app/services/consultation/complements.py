"""Complementary service cross-sell & upsell recommendation graph."""

from __future__ import annotations

COMPLEMENTARY_GRAPH: dict[str, list[tuple[str, dict[str, str]]]] = {
    "pos_system": [
        (
            "dashboard",
            {
                "en": "a Live Sales & Expiry Analytics Dashboard so you can track margins and low-stock alerts from your phone",
                "ar": "لوحة تحكم لحظية للمبيعات والأرباح لمتابعة الأداء وتنبيهات المخزون من هاتفك",
                "ar-LB": "داشبورد أرباح ومبيعات لحظي لتتابع الأرقام وتنبيهات البضاعة من تليفونك",
                "ar-KH": "لوحة تحكم لحظية للمبيعات والمخزون تتابعها من جوالك",
                "ar-LATN": "Live Sales & Stock Dashboard la ttebe3 el arbah w tanbihat el bdo3a men telephone-ak",
                "fr": "un Tableau de Bord Analytique en direct pour suivre marges et ruptures depuis votre téléphone",
                "de": "ein Live-Analyse-Dashboard, um Margen und Bestandsalarme jederzeit mobil im Blick zu behalten",
            },
        ),
        (
            "automation",
            {
                "en": "WhatsApp Automation for order/refill reminders and automated daily closing summaries",
                "ar": "أتمتة واتساب لتذكيرات العملاء وملخصات الإغلاق اليومي التلقائية",
                "ar-LB": "أتمتة واتساب لتذكير الزباين وإرسال ملخصات يومية أوتوماتيك",
                "ar-KH": "أتمتة واتساب لتذكيرات العملاء وملخصات المبيعات اليومية",
                "ar-LATN": "WhatsApp Automation la reminders lal zabayn w daily closing reports automatically",
                "fr": "l'Automatisation WhatsApp pour les rappels clients et résumés quotidiens",
                "de": "WhatsApp-Automatisierung für Kundenerinnerungen und tägliche Abschlussberichte",
            },
        ),
    ],
    "website": [
        (
            "crm",
            {
                "en": "a Lightweight CRM + WhatsApp Auto-Reply so every website inquiry is tracked and followed up automatically",
                "ar": "نظام CRM خفيف مع رد واتساب تلقائي لحفظ كل استفسار من الموقع ومتابعته فوراً",
                "ar-LB": "سيستم CRM خفيف مع رد أوتوماتيك عالواتساب لحتى ما يضيع ولا زبون من الموقع",
                "ar-KH": "نظام CRM ورد واتساب فوري لمتابعة كل عميل يتواصل عبر الموقع",
                "ar-LATN": "CRM 5afif ma3 WhatsApp auto-reply la ma ydi3 wala zboun men el website",
                "fr": "un CRM léger + réponse WhatsApp automatique pour ne perdre aucun prospect du site",
                "de": "ein schlankes CRM + WhatsApp-Auto-Reply, damit keine Website-Anfrage verloren geht",
            },
        ),
        (
            "ai_agent",
            {
                "en": "a 24/7 Multilingual AI Assistant embedded on your site to answer FAQs and capture leads while you sleep",
                "ar": "مساعد ذكي 24/7 على الموقع للرد على الأسئلة الشائعة وتأهيل العملاء تلقائياً",
                "ar-LB": "شات بوت ذكي 24/7 ع موقعك بيرد عالزباين وبجمعلك طلبات حتى وإنت نايم",
                "ar-KH": "وكيل ذكاء اصطناعي 24/7 على موقعك للرد الفوري وجمع الطلبات",
                "ar-LATN": "24/7 Multilingual AI Chatbot 3a el website taba3ak byred 3al zabayn w byejma3 leads automatically",
                "fr": "un Agent IA multilingue 24/7 sur votre site pour qualifier vos leads automatiquement",
                "de": "einen mehrsprachigen 24/7-KI-Assistenten auf Ihrer Website zur automatischen Lead-Erfassung",
            },
        ),
    ],
    "ecommerce": [
        (
            "dashboard",
            {
                "en": "an Order, SKU Margin & Inventory Dashboard synced live with your store",
                "ar": "لوحة تحكم للطلبات والمخزون وهامش الربح متزامنة لحظياً مع متجرك",
                "ar-LB": "داشبورد للطلبات والمخزون والأرباح مربوط دغري بمتجرك",
                "ar-KH": "لوحة تحكم طلبات ومخزون وأرباح مرتبطة بمتجرك لحظياً",
                "ar-LATN": "Order, Stock & Profit Dashboard marbout live b online store taba3ak",
                "fr": "un Tableau de Bord commandes, stocks et marges synchronisé en direct",
                "de": "ein Bestell-, Bestands- und Margen-Dashboard in Echtzeit",
            },
        ),
        (
            "automation",
            {
                "en": "WhatsApp & Email Order Confirmation and Abandoned-Cart Recovery Automation",
                "ar": "أتمتة تأكيد الطلبات واستعادة السلات المتروكة عبر واتساب والإيميل",
                "ar-LB": "أتمتة تأكيد الطلبات ومتابعة السلات المتروكة عبر واتساب",
                "ar-KH": "أتمتة تأكيد الطلبات عبر الواتساب والإيميل",
                "ar-LATN": "WhatsApp & Email Order Confirmations w abandoned-cart follow-ups automatically",
                "fr": "l'Automatisation WhatsApp/E-mail des confirmations et paniers abandonnés",
                "de": "WhatsApp- & E-Mail-Automatisierung für Bestellbestätigungen und Warenkorbabbrüche",
            },
        ),
    ],
    "crm": [
        (
            "automation",
            {
                "en": "Automated WhatsApp/Email Follow-Up Sequences so leads stay warm without manual chasing",
                "ar": "أتمتة رسائل المتابعة عبر واتساب والإيميل للحفاظ على تفاعل العملاء تلقائياً",
                "ar-LB": "أتمتة متابعة الـ Leads عبر واتساب والإيميل بلا شغل يدوي",
                "ar-KH": "أتمتة متابعة العملاء عبر الواتساب والإيميل تلقائياً",
                "ar-LATN": "Automated WhatsApp & Email Follow-Ups la yeb2o el leads warm bala shoghol yadawi",
                "fr": "des séquences de relance WhatsApp/E-mail automatisées",
                "de": "automatische WhatsApp-/E-Mail-Follow-up-Sequenzen für warme Leads",
            },
        ),
    ],
    "dashboard": [
        (
            "automation",
            {
                "en": "Scheduled Report Automation that delivers weekly KPI PDFs and instant alerts straight to your email/WhatsApp",
                "ar": "أتمتة التقارير لإرسال ملخصات KPI وتنبيهات فورية مباشرة لإيميلك أو واتساب",
                "ar-LB": "أتمتة تقارير بتبعتلك ملخص الأرقام وتنبيهات فورية عالإيميل أو الواتساب",
                "ar-KH": "أتمتة إرسال تقارير الأداء والتنبيهات الفورية عبر البريد والواتساب",
                "ar-LATN": "Scheduled Report Automation bteb3atlak KPI summaries w instant alerts dighri 3al email aw WhatsApp",
                "fr": "l'Automatisation des rapports PDF hebdomadaires et alertes en temps réel",
                "de": "automatische Wochenberichte und Echtzeit-Alarme per E-Mail/WhatsApp",
            },
        ),
    ],
    "booking_system": [
        (
            "automation",
            {
                "en": "24-hour WhatsApp/SMS Appointment Reminders that typically cut no-shows by up to 60%",
                "ar": "تذكيرات مواعيد تلقائية قبل 24 ساعة عبر واتساب لتقليل الغيابات بنسبة تصل إلى 60%",
                "ar-LB": "تذكيرات مواعيد أوتوماتيك قبل 24 ساعة عالواتساب لتخفيف الإلغاءات",
                "ar-KH": "تذكيرات مواعيد عبر الواتساب قبل 24 ساعة لتقليل الغياب",
                "ar-LATN": "24h WhatsApp Appointment Reminders li bte5affef el no-shows la 7ad 60%",
                "fr": "des rappels WhatsApp/SMS 24h avant pour réduire les absences jusqu'à 60 %",
                "de": "automatische 24h-WhatsApp-/SMS-Erinnerungen gegen Terminausfälle",
            },
        ),
    ],
    "mobile_app": [
        (
            "dashboard",
            {
                "en": "a Web Admin Dashboard to manage users, push notifications, orders, and analytics in real time",
                "ar": "لوحة تحكم ويب لإدارة المستخدمين والإشعارات والطلبات والتحليلات لحظياً",
                "ar-LB": "داشبورد إدارة عالويب للتحكم بالمستخدمين والإشعارات والطلبات لحظياً",
                "ar-KH": "لوحة إدارة ويب للتحكم بالتطبيق والإشعارات والتحليلات",
                "ar-LATN": "Web Admin Dashboard la tedir el users, push notifications, orders, wel analytics live",
                "fr": "un Tableau de Bord Admin Web pour gérer utilisateurs, notifications push et commandes",
                "de": "ein Web-Admin-Dashboard für Nutzerverwaltung, Push-Nachrichten und Analysen",
            },
        ),
    ],
    "erp": [
        (
            "ai_agent",
            {
                "en": "an Internal AI Reporting & Customer Support Agent connected to your live ERP data",
                "ar": "وكيل ذكاء اصطناعي داخلي للاستعلام الفوري عن البيانات ودعم العملاء",
                "ar-LB": "وكيل AI مربوط ببيانات الـ ERP للتقارير الفورية ودعم الزباين",
                "ar-KH": "مساعد ذكاء اصطناعي مرتبط بالـ ERP للاستعلام الفوري",
                "ar-LATN": "AI Agent marbout b live ERP data la ta2arir fawriye w customer support 24/7",
                "fr": "un Agent IA connecté à votre ERP pour le support client et le reporting instantané",
                "de": "einen mit Ihrem ERP verbundenen KI-Assistenten für Support & Ad-hoc-Auswertungen",
            },
        ),
    ],
}


def get_complementary_suggestion(primary_service: str, already_recommended: set[str], lang: str = "en") -> tuple[str, str] | None:
    """Return (complement_service_id, localized_reason) not already in the top recommendations."""
    candidates = COMPLEMENTARY_GRAPH.get(primary_service, [])
    for svc_id, reason_map in candidates:
        if svc_id not in already_recommended:
            return svc_id, reason_map.get(lang) or reason_map["en"]
    # Fallback: pick first complement even if listed, as an upsell synergy note
    if candidates:
        svc_id, reason_map = candidates[0]
        return svc_id, reason_map.get(lang) or reason_map["en"]
    return None
