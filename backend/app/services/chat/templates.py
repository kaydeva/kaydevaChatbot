"""Multilingual (EN, AR, AR-LB, AR-KH, FR, DE + Native House-Style Arabizi 'ar-LATN') templates."""

from __future__ import annotations

MULTILINGUAL_SUGGESTIONS: dict[str, list[dict[str, str]]] = {
    "en": [
        {"label": "What services do you offer?", "value": "what services do you offer"},
        {"label": "I want to order a website", "value": "i want to order a website"},
        {"label": "I want to order a dashboard", "value": "i want to order a dashboard"},
        {"label": "I want to build an AI agent", "value": "i want to build an ai agent"},
        {"label": "I want to order a CRM", "value": "i want to order a crm"},
        {"label": "Who is Kaydeva?", "value": "who is kaydeva"},
    ],
    "ar": [
        {"label": "ما هي الخدمات التي تقدمونها؟", "value": "ما هي الخدمات التي تقدمونها؟"},
        {"label": "أريد طلب موقع إلكتروني", "value": "أريد طلب موقع إلكتروني"},
        {"label": "أريد طلب لوحة تحكم", "value": "أريد طلب لوحة تحكم"},
        {"label": "أريد بناء شات بوت ذكي", "value": "أريد بناء شات بوت ذكي"},
        {"label": "أريد طلب نظام CRM", "value": "أريد طلب نظام CRM"},
        {"label": "من هي Kaydeva؟", "value": "من هي Kaydeva؟"},
    ],
    "ar-LB": [
        {"label": "شو الخدمات اللي بتقدموها؟", "value": "شو الخدمات اللي بتقدموها؟"},
        {"label": "بدي أطلب موقع", "value": "بدي أطلب موقع"},
        {"label": "بدي أطلب داشبورد", "value": "بدي أطلب داشبورد"},
        {"label": "بدي أبني شات بوت", "value": "بدي أبني شات بوت"},
        {"label": "بدي أطلب سيستم CRM", "value": "بدي أطلب سيستم CRM"},
        {"label": "مين هي Kaydeva؟", "value": "مين هي Kaydeva؟"},
    ],
    "ar-KH": [
        {"label": "شنو الخدمات اللي تقدمونها؟", "value": "شنو الخدمات اللي تقدمونها؟"},
        {"label": "أبي أطلب موقع", "value": "أبي أطلب موقع"},
        {"label": "أبي أطلب لوحة تحكم", "value": "أبي أطلب لوحة تحكم"},
        {"label": "أبي أبني شات بوت", "value": "أبي أبني شات بوت"},
        {"label": "أبي أطلب نظام CRM", "value": "أبي أطلب نظام CRM"},
        {"label": "منو Kaydeva؟", "value": "منو Kaydeva؟"},
    ],
    "ar-LATN": [
        {"label": "Shu l 5adamat li bt2admo?", "value": "shu l 5adamat li bt2admo"},
        {"label": "Baddi website", "value": "baddi website"},
        {"label": "2adeh as3ar l CRM?", "value": "2adeh as3ar l crm"},
        {"label": "Baddi dashboard", "value": "baddi dashboard"},
        {"label": "Baddi AI chatbot", "value": "baddi ai chatbot"},
        {"label": "Min Kaydeva?", "value": "min kaydeva"},
    ],
    "fr": [
        {"label": "Quels services proposez-vous ?", "value": "Quels services proposez-vous ?"},
        {"label": "Je veux commander un site web", "value": "Je veux commander un site web"},
        {"label": "Je veux commander un tableau de bord", "value": "Je veux commander un tableau de bord"},
        {"label": "Je veux créer un agent IA", "value": "Je veux créer un agent IA"},
        {"label": "Je veux commander un CRM", "value": "Je veux commander un CRM"},
        {"label": "Qui est Kaydeva ?", "value": "Qui est Kaydeva ?"},
    ],
    "de": [
        {"label": "Welche Dienstleistungen bieten Sie an?", "value": "Welche Dienstleistungen bieten Sie an?"},
        {"label": "Ich möchte eine Website bestellen", "value": "Ich möchte eine Website bestellen"},
        {"label": "Ich möchte ein Dashboard bestellen", "value": "Ich möchte ein Dashboard bestellen"},
        {"label": "Ich möchte einen KI-Assistenten erstellen", "value": "Ich möchte einen KI-Assistenten erstellen"},
        {"label": "Ich möchte ein CRM-System bestellen", "value": "Ich möchte ein CRM-System bestellen"},
        {"label": "Wer ist Kaydeva?", "value": "Wer ist Kaydeva?"},
    ],
}


def get_suggestions(lang: str) -> list[dict[str, str]]:
    return MULTILINGUAL_SUGGESTIONS.get(lang, MULTILINGUAL_SUGGESTIONS["en"])


def pick_lang(translations: dict[str, str], lang: str) -> str:
    return translations.get(lang) or translations.get("en") or ""


GREETING_REPLIES = {
    "en": "Hello! 👋 Welcome to Kaydeva digital studio. I'm Kathy's AI consultant — tell me about your business, idea, or project, and I'll help you find the exact digital solution!",
    "ar": "مرحباً بك! 👋 أهلاً بك في استوديو Kaydeva للتطوير الرقمي. أنا المستشار الذكي لـ Kathy — أخبرني عن عملك أو فكرتك وسأساعدك في اختيار الحل الرقمي الأنسب!",
    "ar-LB": "أهلا وسهلا! 👋 مرحبتين فيك باستوديو Kaydeva. أنا المستشار الذكي لـ Kathy — خبرني عن شغلك أو فكرتك وخلينا نلاقي أحسن حل رقمي إلك!",
    "ar-KH": "يا هلا ومرحبا! 👋 حياك الله في استوديو Kaydeva. أنا مستشار Kathy الذكي — عطني فكرة عن نشاطك أو مشروعك ونساعدك تختار الأنسب!",
    "ar-LATN": "Ahla w sahla! 👋 Mar7aba fik b Kaydeva. Ana l smart consultant taba3 Kathy — 5aberni 3an shoghlak aw fekret mashrou3ak, w bsa3dak tle2i a7san 7al!",
    "fr": "Bonjour ! 👋 Bienvenue chez Kaydeva. Je suis l'assistant consultant de Kathy — parlez-moi de votre activité ou de votre projet !",
    "de": "Hallo! 👋 Willkommen bei Kaydeva. Ich bin Kathys digitaler Berater — erzählen Sie mir von Ihrem Unternehmen oder Ihrer Idee!",
}

GREETING_HOWAREYOU_REPLIES = {
    "en": "Hello! 👋 Welcome to Kaydeva digital studio. I'm doing great — designing smart digital systems all day! 😄 How are you doing, and how can I help with your business or project today?",
    "ar": "مرحباً بك! 👋 أنا بخير ومستعد دائماً لتصميم حلول رقمية ذكية! 😄 كيف حالك، وكيف يمكنني مساعدتك في مشروعك اليوم؟",
    "ar-LB": "أهلا وسهلا! 👋 الحمدلله منيح وعم نجهز حلول رقمية للمشاريع! 😄 إنت كيفك، وشو بتحب نساعدك اليوم؟",
    "ar-KH": "يا هلا ومرحبا! 👋 الحمدلله بخير وجاهز لمشروعك! 😄 إنت شلونك، وكيف أقدر أساعدك اليوم؟",
    "ar-LATN": "Ahla! 👋 Hamdellah mni7 w 3am jehhez digital systems kel l nhar 😄 Kifak enta? Kif fini sa3dak l yom — website, dashboard, POS, CRM, aw fekret mashrou3?",
    "fr": "Bonjour ! 👋 Je vais super bien, toujours prêt à concevoir des systèmes numériques ! 😄 Et vous, comment allez-vous ?",
    "de": "Hallo! 👋 Mir geht's super — immer bereit, smarte digitale Systeme zu planen! 😄 Wie geht es Ihnen?",
}

HOWAREYOU_REPLIES = {
    "en": "Hey! 😊 I'm doing great — designing digital brains for projects all day! 😄 How's your day going?",
    "ar": "أهلاً! 😊 أنا بخير — أعمل على تصميم حلول رقمية ذكية للمشاريع! 😄 كيف يومك؟",
    "ar-LB": "أهلا! 😊 الحمدلله منيح — عم اشتغل ع حلول رقمية للمشاريع! 😄 إنت كيف يومك ماشي؟",
    "ar-KH": "هلا! 😊 الحمدلله بخير! 😄 إنت شلونك وكيف يومك؟",
    "ar-LATN": "Ahla! 😊 Mni7 hamdellah — 3am sammem digital systems kel l nhar 😄 Kifak enta w kif yawmak meshi?",
    "fr": "Salut ! 😊 Je vais super bien ! 😄 Et vous, comment se passe votre journée ?",
    "de": "Hey! 😊 Mir geht's super! 😄 Wie läuft Ihr Tag so?",
}

THANKYOU_REPLIES = {
    "en": "You're most welcome! 🙏 Whenever you need anything — websites, dashboards, POS, CRM/ERP, mobile apps, or strategy advice — I'm right here! 💛",
    "ar": "العفو! 🙏 في أي وقت تحتاج مواقع، لوحات تحكم، تطبيقات، CRM/ERP، أو استشارة — أنا هنا دائماً! 💛",
    "ar-LB": "العفو! 🙏 بأي وقت بدك مواقع، داشبورد، تطبيق، CRM/ERP، أو استشارة — أنا هون! 💛",
    "ar-KH": "العفو! 🙏 بأي وقت تحتاج أي حل رقمي أو استشارة — حاضرين! 💛",
    "ar-LATN": "Walaw, ahla w sahla! 🙏 B ayya wa2et bte7taj shi — website, dashboard, POS, CRM/ERP, mobile app, aw estishara — ana hon la sa3dak! 💛",
    "fr": "De rien ! 🙏 Quand vous avez besoin d'un site, tableau de bord, CRM/ERP ou conseil — je suis là ! 💛",
    "de": "Gern geschehen! 🙏 Wann immer Sie Websites, Dashboards, CRM/ERP oder Beratung brauchen — ich bin da! 💛",
}

CONTACT_KATHY_REPLIES = {
    "en": "Great question! 💛 Here's how you can reach Kathy:\n\n📞 Book a Call — Tap on \"Book a Call\" to schedule directly with Kathy.\n📧 Email: kaydeva.godigital@gmail.com\n💬 WhatsApp: +961 71 943 426\n📸 Instagram DM: @codedbykathy\n\nShe'd love to hear about your project! 💛",
    "ar": "سؤال ممتاز! 💛 إليك طرق التواصل المباشر مع Kathy:\n\n📞 حجز مكالمة — اضغط على \"Book a Call\" لتحديد موعد مباشر.\n📧 البريد الإلكتروني: kaydeva.godigital@gmail.com\n💬 واتساب: +961 71 943 426\n📸 إنستغرام: @codedbykathy\n\nتسعد دائماً بسماع فكرة مشروعك! 💛",
    "ar-LB": "سؤال حلو! 💛 هيك بتتواصل مع Kathy دغري:\n\n📞 Book a Call — احجز مكالمة مباشرة.\n📧 إيميل: kaydeva.godigital@gmail.com\n💬 واتساب: +961 71 943 426\n📸 إنستغرام: @codedbykathy\n\nرح تفرح تسمع عن مشروعك! 💛",
    "ar-KH": "سؤال ممتاز! 💛 هذي طرق التواصل مع Kathy:\n\n📞 Book a Call — احجز مكالمة مباشرة.\n📧 ايميل: kaydeva.godigital@gmail.com\n💬 واتساب: +961 71 943 426\n📸 انستغرام: @codedbykathy 💛",
    "ar-LATN": "So2al 7elo! 💛 Hek fik tetwasal ma3 Kathy dighri:\n\n📞 Book a Call — e7jez call mobashara ma3 Kathy\n📧 Email: kaydeva.godigital@gmail.com\n💬 WhatsApp: +961 71 943 426\n📸 Instagram: @codedbykathy\n\nRa7 tefra7 tesma3 3an mashrou3ak! 💛",
    "fr": "Excellente question ! 💛 Voici comment contacter Kathy :\n\n📞 Book a Call — Réservez un appel directement.\n📧 E-mail : kaydeva.godigital@gmail.com\n💬 WhatsApp : +961 71 943 426\n📸 Instagram : @codedbykathy 💛",
    "de": "Tolle Frage! 💛 So erreichen Sie Kathy direkt:\n\n📞 Book a Call — Direkt einen Termin buchen.\n📧 E-Mail: kaydeva.godigital@gmail.com\n💬 WhatsApp: +961 71 943 426\n📸 Instagram: @codedbykathy 💛",
}

SERVICES_OVERVIEW = {
    "en": "We offer a full suite of custom digital solutions at Kaydeva:\n\n🌐 Website — Luxury websites, landing pages ($250–$400), e-commerce stores ($600–$1,500+)\n📊 Dashboard & Analytics — Real-time KPI & financial dashboards ($800–$1,500+)\n🏪 POS & Inventory Systems — Retail, pharmacy, and restaurant operations ($1,500+)\n📱 Mobile App — iOS & Android apps ($1,500–$5,000+)\n📇 CRM System — Lead tracking, pipelines & follow-ups ($800–$5,000+)\n🏭 ERP System — Inventory, HR, payroll & accounting ($2,000–$15,000+)\n⚡ Automation — WhatsApp, email, order & report workflows ($250–$3,500+)\n🤖 AI Agent — Multilingual RAG chatbots & assistants ($1,500–$5,000+)\n🎨 UI/UX Design & 🎓 Graduation Projects ($400–$1,000+)\n\nTell me about your business or pick a service and let's tailor it for you!",
    "ar": "نقدم في Kaydeva منظومة متكاملة من الحلول الرقمية المخصصة:\n\n🌐 مواقع إلكترونية ومتاجر — صفحات هبوط ($250–$400) ومتاجر إلكترونية ($600–$1,500+)\n📊 لوحات تحكم وتحليلات — بيانات لحظية وتقارير مالية ($800–$1,500+)\n🏪 أنظمة POS ومخزون — للصيدليات والمتاجر والمطاعم ($1,500+)\n📱 تطبيقات موبايل — iOS و Android ($1,500–$5,000+)\n📇 أنظمة CRM — إدارة العملاء والمبيعات ($800–$5,000+)\n🏭 أنظمة ERP — المخزون والموارد البشرية والمحاسبة ($2,000–$15,000+)\n⚡ الأتمتة — واتساب وإيميل وطلبات وتقارير ($250–$3,500+)\n🤖 وكلاء الذكاء الاصطناعي — شات بوتات ذكية ($1,500–$5,000+)\n🎨 تصميم UI/UX و🎓 مشاريع تخرج ($400–$1,000+)\n\nأخبرني عن نشاطك أو اختر خدمة لنبدأ فوراً!",
    "ar-LB": "بـ Kaydeva بنبني كل الحلول الرقمية المخصصة:\n\n🌐 مواقع ومتاجر أونلاين ($250–$400 صفحات هبوط / $600+ متاجر)\n📊 داشبوردات وتحليلات لحظية ($800–$1,500+)\n🏪 سيستم POS ومخزون للصيدليات والمحلات والمطاعم ($1,500+)\n📱 تطبيقات موبايل iOS & Android ($1,500–$5,000+)\n📇 سيستم CRM ($800–$5,000+) و🏭 سيستم ERP ($2,000–$15,000+)\n⚡ أتمتة واتساب وإيميل وتقارير ($250–$3,500+)\n🤖 شات بوت AI ($1,500–$5,000+) • 🎨 UI/UX • 🎓 مشاريع تخرج\n\nخبرني عن شغلك أو اختار خدمة لنبلّش!",
    "ar-KH": "نقدم في Kaydeva حلولاً رقمية متكاملة:\n\n🌐 مواقع ومتاجر إلكترونية • 📊 لوحات تحكم • 🏪 أنظمة POS ومخزون • 📱 تطبيقات جوال • 📇 CRM • 🏭 ERP • ⚡ أتمتة واتساب وتقارير • 🤖 وكلاء AI • 🎨 UI/UX • 🎓 مشاريع تخرج.\n\nأخبرني عن نشاطك لنرشح لك الأنسب!",
    "ar-LATN": "B Kaydeva bnebni kel l custom digital solutions:\n\n🌐 Websites & E-Commerce — landing pages ($250–$400), online stores ($600–$1,500+)\n📊 Dashboards & Analytics — live sales, KPIs & finance ($800–$1,500+)\n🏪 POS & Inventory Systems — lal saydaliyat, ma7allat, w mata3em ($1,500+)\n📱 Mobile Apps — iOS & Android ($1,500–$5,000+)\n📇 CRM Systems — zabayen, leads & follow-ups ($800–$5,000+)\n🏭 ERP Systems — inventory, HR, payroll & accounting ($2,000–$15,000+)\n⚡ Automation — WhatsApp, email, orders & reports ($250–$3,500+)\n🤖 AI Agents & Chatbots ($1,500–$5,000+) • 🎨 UI/UX Design • 🎓 Graduation Projects ($400–$1,000+)\n\n5aberni 3an shoghlak aw na22i 5edme la nballesh!",
    "fr": "Chez Kaydeva, nous créons des solutions numériques sur mesure :\n\n🌐 Sites Web & E-Commerce (250 $–1 500 $+) • 📊 Tableaux de bord (800 $–1 500 $+) • 🏪 Systèmes POS & Stocks • 📱 Apps Mobiles • 📇 CRM • 🏭 ERP • ⚡ Automatisation WhatsApp/E-mail • 🤖 Agents IA • 🎨 UI/UX • 🎓 Projets de fin d'études.\n\nParlez-moi de votre activité !",
    "de": "Bei Kaydeva entwickeln wir maßgeschneiderte digitale Lösungen:\n\n🌐 Websites & E-Commerce (250 $–1.500 $+) • 📊 Dashboards (800 $–1.500 $+) • 🏪 POS & Lager • 📱 Mobile Apps • 📇 CRM • 🏭 ERP • ⚡ Automatisierung • 🤖 KI-Assistenten • 🎨 UI/UX • 🎓 Abschlussprojekte.\n\nErzählen Sie mir von Ihrem Projekt!",
}

WHO_IS_KAYDEVA = {
    "en": "Kaydeva is a specialized digital development studio founded by Kathy (Kawthar Abdulla) — a Full-Stack Developer & UI/UX Designer with a Business & IT degree from IU University.\n\nWe craft custom websites, real-time dashboards, POS/inventory platforms, CRM & ERP systems, mobile apps, workflow automation, and AI agents with luxury modern branding and clean architecture. We work internationally in English, Arabic (MSA/Lebanese/Khaleeji), French, and German.",
    "ar": "Kaydeva هو استوديو رقمي متخصص أسّسته Kathy (كوثر عبد الله) — مطورة Full-Stack ومصممة UI/UX بشهادة Business & IT من جامعة IU.\n\nنبني مواقع فخمة، لوحات تحكم لحظية، أنظمة POS ومخزون، أنظمة CRM وERP، تطبيقات موبايل، أتمتة، ووكلاء ذكاء اصطناعي بهوية عصرية وهندسة نظيفة لعملاء من جميع أنحاء العالم.",
    "ar-LB": "Kaydeva هو ستوديو رقمي أسّسته Kathy (كوثر عبد الله) — Full-Stack Developer ومصممة UI/UX بشهادة Business & IT من جامعة IU.\n\nمنبني مواقع فخمة، داشبوردات، سيستمات POS وCRM وERP، تطبيقات موبايل، أتمتة، وAI agents بهوية راقية وكود نظيف عالمياً.",
    "ar-KH": "Kaydeva استوديو رقمي متخصص أسسته Kathy (كوثر عبد الله) بخبرة Full-Stack وBusiness & IT من جامعة IU، لتطوير المواقع ولوحات التحكم وأنظمة CRM/ERP والتطبيقات والأتمتة ووكلاء الذكاء الاصطناعي.",
    "ar-LATN": "Kaydeva huwe digital studio assasto Kathy (Kawthar Abdulla) — Full-Stack Developer w UI/UX Designer ma3 shehedet Business & IT men IU University.\n\nBnebni websites fa5me, live dashboards, POS & inventory, CRM & ERP, mobile apps, automation, w AI agents b branding ra2i w clean code la zabayen men kel l 3alam!",
    "fr": "Kaydeva est un studio numérique fondé par Kathy (Kawthar Abdulla), développeuse Full-Stack & designer UI/UX diplômée en Business & IT (IU University). Nous concevons sites web, tableaux de bord, POS, CRM/ERP, apps mobiles, automatisations et agents IA sur mesure.",
    "de": "Kaydeva ist ein spezialisiertes Digitalstudio, gegründet von Kathy (Kawthar Abdulla) — Full-Stack-Entwicklerin & UI/UX-Designerin mit Business-&-IT-Abschluss der IU Universität. Wir bauen maßgeschneiderte Websites, Dashboards, POS-, CRM-/ERP-Systeme, Mobile Apps, Automatisierung und KI-Assistenten.",
}

CREATIVITY_REPLIES = {
    "en": "💡 Creativity Mode Activated!\nAt Kaydeva, we craft high-impact digital experiences:\n• Cinematic Dashboards: Dark-mode glassmorphism with real-time dynamic widgets.\n• Scroll-Based Storytelling: Interactive web pages with fluid 3D micro-animations.\n• Intelligent Personalization: Adaptive UX & multilingual AI assistants.\n\nShare your concept and we'll craft a tailored innovation blueprint!",
    "ar": "💡 تم تفعيل وضع الإبداع!\nفي Kaydeva نبني تجارب رقمية استثنائية:\n• لوحات تحكم سينمائية: تصميم Glassmorphism داكن مع بيانات لحظية.\n• سرد قصصي تفاعلي: صفحات ويب بحركات دقيقة وتأثيرات عصرية.\n• تخصيص ذكي: واجهات تتكيف مع المستخدم ومساعدات ذكاء اصطناعي.\n\nشاركنا فكرتك لنصمم لك مقترحاً مبتكراً!",
    "ar-LB": "💡 وضع الإبداع شغال!\nبـ Kaydeva بنعمل تجارب رقمية تاخد العقل: داشبوردات Glassmorphism، مواقع Storytelling تفاعلية، وتخصيص ذكي بالـ AI. خبرنا عن فكرتك!",
    "ar-KH": "💡 تم تفعيل وضع الإبداع!\nنصمم لوحات تحكم سينمائية ومواقع تفاعلية وتجارب ذكاء اصطناعي فريدة. شاركنا فكرتك!",
    "ar-LATN": "💡 Creativity Mode Shaghghal!\nB Kaydeva bnebni digital experiences bta5od l 3a2el:\n• Cinematic Dashboards b dark glassmorphism w live widgets\n• Interactive Storytelling Websites ma3 smooth 3D animations\n• Smart AI Personalization w multilingual assistants\n\n5aberni 3an fekretak la nsamemlak shi momayyaz!",
    "fr": "💡 Mode Créativité Activé !\nTableaux de bord cinématiques Glassmorphism, storytelling interactif et personnalisation IA. Partagez votre idée !",
    "de": "💡 Kreativitätsmodus Aktiviert!\nCinematic Glassmorphism-Dashboards, interaktives Storytelling und intelligente KI-Erlebnisse. Erzählen Sie uns Ihre Idee!",
}

HELP_ME_THINK_REPLIES = {
    "en": "That's exactly what I'm here for! 💡 Think of me as your digital strategy partner.\n\nTell me about your idea or business 🚀\n• What type of business or project is it?\n• Roughly how big is your team?\n• What's your biggest daily challenge or goal?\n\nShare whatever's on your mind — even a rough thought — and I'll analyze it and recommend the right digital solution!",
    "ar": "هذا بالضبط دوري! 💡 فكّر فيّ كشريكك الاستراتيجي الرقمي.\n\nأخبرني عن عملك أو فكرتك 🚀\n• ما نوع النشاط أو المشروع؟\n• كم عدد أفراد الفريق تقريباً؟\n• ما أكبر تحدٍ يومي أو هدف تريد تحقيقه؟\n\nشاركني أي تفاصيل ولو بسيطة، وسأحللها وأرشح لك الحل الأنسب!",
    "ar-LB": "هيدا بالضبط شغلي! 💡 خبرني عن شغلك أو فكرتك 🚀\n• شو نوع الشغل أو المشروع؟\n• كم شخص معك بالفريق؟\n• شو أكتر شي عم يتعبك يومياً أو شو هدفك؟\n\nخبرني شو ببالك ورح حللها وأقترحلك أحسن حل رقمي!",
    "ar-KH": "هذا بالضبط اللي أنا هنا عشانه! 💡 خبرني عن نشاطك أو فكرتك 🚀\n• وش نوع النشاط؟\n• كم عدد الفريق؟\n• وش أكبر تحدي تواجهه؟\n\nشاركني التفاصيل وأرشح لك الحل الأنسب!",
    "ar-LATN": "Wala yhemmak — hayda bel zabt shoghli! 💡 5aberni 3an shoghlak aw fekretak 🚀\n• Shu no3 l business aw l mashrou3?\n• Kam mowazaf 3andak ta2riban?\n• Shu aktar shi 3am yeta3bak bl shoghol aw shu hadafak?\n\nE7ki shu b belak 7atta law l fekra ba3da mish wad7a, w ana b7allela w bansa7ak b a7san 7al!",
    "fr": "C'est exactement pour cela que je suis là ! 💡 Parlez-moi de votre activité ou idée 🚀\n• Quel est votre secteur ?\n• Quelle est la taille de votre équipe ?\n• Quel est votre plus grand défi quotidien ?",
    "de": "Genau dafür bin ich da! 💡 Erzählen Sie mir von Ihrem Geschäft oder Ihrer Idee 🚀\n• Was für ein Unternehmen führen Sie?\n• Wie groß ist Ihr Team?\n• Was ist Ihre größte tägliche Herausforderung?",
}

ESCALATION_NOTES = {
    "en": "I've forwarded your inquiry directly to Kathy so she can review the exact details and follow up with you personally. You can also keep chatting with me anytime about services, pricing, or project planning!",
    "ar": "قمت بتحويل استفسارك مباشرة إلى Kathy لتراجعه بدقة وتتواصل معك شخصياً. يمكنك الاستمرار في الحديث معي في أي وقت حول الخدمات والأسعار!",
    "ar-LB": "حوّلت استفسارك دغري لـ Kathy لتراجعه وتحكيك شخصياً بأقرب وقت. فيك تكمل حكي معي بأي وقت عن الخدمات والأسعار!",
    "ar-KH": "تم تحويل استفسارك مباشرة إلى Kathy للتواصل معك قريباً. وتقدر تكمل معي بأي وقت عن الخدمات والأسعار!",
    "ar-LATN": "7awwalet talabak dighri la Kathy la traje3 l tafasil w te7kik sha5siyan b asra3 wa2et! W fik tkammel 7aki ma3i b ayya wa2et 3an l 5adamat wl as3ar.",
    "fr": "J'ai transmis votre demande directement à Kathy afin qu'elle l'examine personnellement et vous réponde rapidement. Vous pouvez continuer à discuter avec moi !",
    "de": "Ich habe Ihre Anfrage direkt an Kathy weitergeleitet, damit sie die Details persönlich prüft und sich bei Ihnen meldet. Sie können jederzeit weiter mit mir chatten!",
}
