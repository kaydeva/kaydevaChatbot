'use strict';

const kb = require('../data/kb.json');
const { normalizeForMatch, tokenize, scoreEntry } = require('./rag');

// Mandatory 44 Wide-Range Capabilities & Feature Systems Mapping
const CAPABILITY_RESPONSES = {
  // Specific Feature Systems
  pos_system: {
    en: "Yes! I build custom POS (Point of Sale) systems featuring real-time inventory tracking, barcode/receipt integration, sales reporting, payment processing, and multi-branch management.",
    ar: "نعم! أبني أنظمة نقاط البيع (POS) المخصصة التي تتبع المخزون في الوقت الحقيقي، طباعة الفواتير، تقارير المبيعات، وإدارة الفروع المتعددة.",
    'ar-LB': "إيه بنعمل سيستم نقاط بيع POS كامل مع طباعة فواتير وتتبع بضاعة وتقارير مبيعات.",
    'ar-KH': "نعم نبني أنظمة نقاط بيع POS متكاملة مع طباعة الفواتير وتتبع المخزون وتقارير المبيعات.",
    fr: "Oui ! Je crée des systèmes de point de vente (POS) personnalisés avec suivi d'inventaire en temps réel, intégration code-barres/reçu, rapports de ventes et gestion multi-succursales.",
    de: "Ja! Ich entwickle individuelle POS-Systeme mit Echtzeit-Inventarverfolgung, Barcode-/Belegintegration, Verkaufsberichten, Zahlungsabwicklung und Filialverwaltung."
  },
  erp_system: {
    en: "Yes! I build custom ERP systems designed to integrate your company's core operations including inventory, HR, payroll, accounting, sales pipelines, and automated reporting.",
    ar: "نعم! أبني أنظمة تخطيط الموارد (ERP) المخصصة لربط جميع عمليات الشركة مثل المخزون، الموارد البشرية، الرواتب، والمبيعات في منصة واحدة.",
    'ar-LB': "إيه بنعمل سيستم ERP مخصص ليربط الموظفين والمبيعات والمخزون والمحاسبة ببعض.",
    'ar-KH': "نعم نبني أنظمة ERP مخصصة لربط عمليات الشركة كاملة في منصة واحدة.",
    fr: "Oui ! Je crée des systèmes ERP personnalisés pour intégrer les opérations principales de votre entreprise : inventaire, RH, paie, comptabilité, pipelines de vente et rapports automatisés.",
    de: "Ja! Ich entwickle individuelle ERP-Systeme zur Integration der Kerngeschäftsprozesse Ihres Unternehmens einschließlich Inventar, HR, Lohnbuchhaltung, Buchhaltung, Vertriebspipelines und automatisierter Berichterstattung."
  },
  financial_dashboard: {
    en: "Yes! I create custom financial dashboards featuring real-time revenue tracking, expense breakdowns, profit margin charts, automated invoice management, and currency conversion.",
    ar: "نعم! أصمم لوحات تحكم مالية مخصصة تتبع الإيرادات والمصروفات، الرسوم البيانية للأرباح، وإدارة الفواتير التلقائية.",
    'ar-LB': "إيه بنعمل داشبوردات مالية بتتابع الأرباح والمصاريف وتقارير الفواتير لحظة بلحظة.",
    'ar-KH': "نعم نصمم لوحات تحكم مالية لمتابعة الإيرادات والمصروفات والتقارير المباشرة.",
    fr: "Oui ! Je crée des tableaux de bord financiers personnalisés avec suivi des revenus en temps réel, décomptes des dépenses, graphiques de marges bénéficiaires et gestion automatisée des factures.",
    de: "Ja! Ich erstelle individuelle Finanz-Dashboards mit Echtzeit-Umsatzverfolgung, Ausgabenübersichten, Gewinnspannendiagrammen und automatisierter Rechnungsverwaltung."
  },
  trading_dashboard: {
    en: "Yes! I build custom trading dashboards with live crypto/stock WebSocket feeds, technical indicator charts (TradingView integration), order execution logs, and portfolio tracking.",
    ar: "نعم! أبني لوحات تحكم تداول مخصصة مع بث مباشر للأسعار عبر WebSockets، رسم بياني تفاعلي، ومتابعة المحفظة الاستثمارية.",
    'ar-LB': "إيه بنعمل داشبوردات تداول مع أسعار حيّة للعملات والأسهم وتخطيط تفاعلي للـ Charts.",
    'ar-KH': "نعم نبني لوحات تداول متكاملة مع عرض أسعار حية ورسوم بيانية تفاعلية.",
    fr: "Oui ! Je crée des tableaux de bord de trading personnalisés avec flux WebSocket en direct pour crypto/actions, graphiques d'indicateurs techniques (intégration TradingView) et suivi de portefeuille.",
    de: "Ja! Ich entwickle individuelle Handels-Dashboards mit Live-Crypto-/Aktien-WebSocket-Feeds, technischen Indikator-Diagrammen (TradingView-Integration) und Portfolioverfolgung."
  },
  ai_trading_bot: {
    en: "Yes! I build custom AI trading bots that connect to exchange APIs (Binance, Coinbase, Alpaca), analyze live indicators, execute algorithmic strategies, and trigger automated risk alerts.",
    ar: "نعم! أبني روبوتات تداول بالذكاء الاصطناعي ترتبط بالمنصات العالمية لتنفيذ استراتيجيات التداول الخوارزمية وتنبيهات المخاطر التلقائية.",
    'ar-LB': "إيه بنعمل AI Trading Bots بترتبط بـ Binance و Coinbase لتعمل تداول أوتوماتيكي واستراتيجيات ذكية.",
    'ar-KH': "نعم نبني بوتات تداول بالذكاء الاصطناعي ترتبط بأسواق التداول لتنفيذ الاستراتيجيات التلقائية.",
    fr: "Oui ! Je crée des robots de trading alimentés par l'IA qui se connectent aux API d'échange (Binance, Coinbase, Alpaca), analysent les indicateurs en direct et exécutent des stratégies algorithmiques.",
    de: "Ja! Ich entwickle individuelle KI-Trading-Bots, die sich mit Börsen-APIs (Binance, Coinbase, Alpaca) verbinden, Live-Indikatoren analysieren und algorithmische Strategien ausführen."
  },
  whatsapp_integration: {
    en: "Yes! I build systems that connect directly to the WhatsApp Business API for automated customer messaging, order confirmations, interactive chat flows, and broadcast notifications.",
    ar: "نعم! أبني أنظمة ترتبط بالكامل مع واتساب (WhatsApp Business API) لإرسال الإشعارات التلقائية، تأكيد الطلبات، وتفاعلات الشات الأوتوماتيكية.",
    'ar-LB': "إيه بنربط السيستم تبعك بـ WhatsApp لإرسال رسائل وتأكيد طلبات أوتوماتيك.",
    'ar-KH': "نعم نربط نظامك بالواتساب لإرسال الإشعارات وتأكيد الطلبات تلقائياً.",
    fr: "Oui ! Je crée des systèmes connectés directement à l'API WhatsApp Business pour la messagerie automatisée, les confirmations de commande, les flux de chat interactifs et les notifications.",
    de: "Ja! Ich entwickle Systeme, die direkt mit der WhatsApp Business API verbunden sind, für automatisierte Kundenkommunikation, Bestellbestätigungen, interaktive Chat-Flows und Broadcast-Benachrichtigungen."
  },
  telegram_integration: {
    en: "Yes! I build systems and bots that connect to Telegram APIs for automated channel broadcasts, custom admin control bots, and instant notifications.",
    ar: "نعم! أبني أنظمة وبوتات ترتبط بـ Telegram لإرسال التنبيهات المباشرة وإدارة القنوات والمجموعات أوتوماتيكياً.",
    'ar-LB': "إيه بنعمل بوتات وسيستم ببيربط ع Telegram للتنبيهات المباشرة والرسائل التلقائية.",
    'ar-KH': "نعم نبني أنظمة وبوتات ترتبط بالتيليجرام لإرسال التنبيهات التلقائية.",
    fr: "Oui ! Je crée des systèmes et des bots connectés aux API Telegram pour la diffusion automatisée sur des canaux, des bots de contrôle d'administration et des notifications instantanées.",
    de: "Ja! Ich entwickle Systeme und Bots, die sich mit Telegram-APIs verbinden, für automatisierte Kanalübertragungen, Admin-Bots und sofortige Benachrichtigungen."
  },
  payment_gateway_integration: {
    en: "Yes! I integrate secure online payment gateways including Stripe, PayPal, Tap, HyperPay, Checkout.com, and local bank payment processors.",
    ar: "نعم! أدمج بوابات الدفع الإلكتروني الآمنة مثل Stripe و PayPal و Tap و HyperPay والدفع البنكي المباشر.",
    'ar-LB': "إيه بندمج بوابات دفع آمنة مثل Stripe, PayPal, Tap وغيرها بالموقع أو التطبيق.",
    'ar-KH': "نعم ندمج بوابات الدفع الإلكتروني الآمنة مثل Stripe و Tap و PayPal.",
    fr: "Oui ! J'intègre des passerelles de paiement en ligne sécurisées telles que Stripe, PayPal, Tap, HyperPay, Checkout.com et des processeurs bancaires locaux.",
    de: "Ja! Ich integriere sichere Online-Zahlungsgateways einschließlich Stripe, PayPal, Tap, HyperPay, Checkout.com und lokale Bankprozessoren."
  },
  automated_emails: {
    en: "Yes! I build automated email dispatch systems (SendGrid, Mailgun, AWS SES) for transactional emails, order receipts, user onboarding, and drip marketing.",
    ar: "نعم! أبني أنظمة إيميلات تلقائية لإرسال فواتير الطلبات، رسائل الترحيب، والتنبيهات الدورية بكفاءة عالية.",
    'ar-LB': "إيه بنعمل سيستم إيميلات أوتوماتيك لإرسال الفواتير والإشعارات للزبائن.",
    'ar-KH': "نعم نبني أنظمة إيميلات تلقائية لإرسال الفواتير وتأكيد الطلبات.",
    fr: "Oui ! Je crée des systèmes d'envoi d'e-mails automatisés (SendGrid, Mailgun, AWS SES) pour les e-mails transactionnels, reçus de commande et séquences marketing.",
    de: "Ja! Ich entwickle automatisierte E-Mail-Systeme (SendGrid, Mailgun, AWS SES) für transaktionale E-Mails, Bestellbestätigungen und Drip-Marketing."
  },

  // Management Systems
  management_system: {
    en: "Yes! I build custom management systems tailored to your exact operational requirements (Employees, Inventory, Clients, Sales, Tasks, Projects, Finances, or Analytics). All systems feature role-based access, real-time data syncing, and exportable reports.",
    ar: "نعم! أبني أنظمة إدارة مخصصة تناسب احتياجات عملك (الموظفين، المخزون، العملاء، المبيعات، المهام، المشاريع، المالية، أو التحليلات) مع صلاحيات المستخدمين والتقارير المباشرة.",
    'ar-LB': "إيه بنعمل أنظمة إدارة مخصصة لشغلك (موظفين، بضائع، زباين، مبيعات، مشاريع، أو مالية) بدقة عالية.",
    'ar-KH': "نعم نبني أنظمة إدارة مخصصة بالكامل لشركتك لمتابعة العمليات والموظفين والمبيعات.",
    fr: "Oui ! Je crée des systèmes de gestion sur mesure adaptés à vos besoins opérationnels (Employés, Inventaire, Clients, Ventes, Tâches, Projets, Finances ou Analyses).",
    de: "Ja! Ich entwickle individuelle Verwaltungssysteme nach Ihren genauen betrieblichen Anforderungen (Mitarbeiter, Inventar, Kunden, Vertrieb, Aufgaben, Finanzen)."
  },

  // AI Capability Questions
  ai_capabilities: {
    en: "Yes! I build custom AI-powered systems that analyze data, generate automated reports, predict trends, detect anomalies, classify documents, summarize text, detect sentiment, generate content, and automate sales & customer support.",
    ar: "نعم! أبني أنظمة ذكاء اصطناعي مخصصة تقوم بتحليل البيانات، إنشاء التقارير التلقائية، التنبؤ بالاتجاهات، كشف الأخطاء، تصنيف النصوص، تحليل المشاعر، وأتمتة خدمة العملاء والمبيعات.",
    'ar-LB': "إيه بنعمل أنظمة AI متطورة بتحلل داتا، بتكتب تقارير أوتوماتيك، بتتوقع Trend، وبتعمل أوتوميشن للمبيعات وخدمة الزباين.",
    'ar-KH': "نعم نبني أنظمة ذكاء اصطناعي مخصصة لتحليل البيانات وتوليد التقارير التلقائية وأتمتة المبيعات والخدمة.",
    fr: "Oui ! Je crée des systèmes alimentés par l'IA qui analysent les données, génèrent des rapports automatisés, prédisent les tendances, résument les textes et automatisent le support client.",
    de: "Ja! Ich entwickle KI-gestützte Systeme zur Datenanalyse, automatischen Berichterstellung, Trendvorhersage, Textzusammenfassung und Support-Automatisierung."
  }
};

const PRICING_REGEX = /pric|cost|budget|rates|how much|quote|estimate|expensive|affordable|cheap|prix|coût|cout|combien|tarif|tarifs|devis|estimation|cher|preis|preise|kosten|kostet|wie viel|wieviel|angebot|teuer|غالي|رخيص|سعر|أسعار|تكلفة|ميزانية|بكم|قديه|قديش|شقد|كم حقها|شو السعر|بدي اعرف السعر|كام|قديه تكلف|شغله غالية|بدي سعر|shu l price|kif l as3ar|kam sa3ar|priceee/;

function isPricingQuery(norm, text) {
  const rawLower = (text || '').toLowerCase();
  return PRICING_REGEX.test(norm) || PRICING_REGEX.test(rawLower);
}

/** SMART PRICING ANALYSIS ENGINE (Steps 1, 2, 3, 4, 5) */
function smartPricingEngine(norm, text, lang) {
  const langKey = (['en', 'ar', 'ar-LB', 'ar-KH', 'fr', 'de'].includes(lang)) ? lang : 'en';

  let category = 'general_pricing';
  if (norm.match(/landing|simple|website|starter|موقع|صفحة هبوط|site|landing|webseite/)) category = 'landing_page';
  else if (norm.match(/automation|automate|أتمتة|أوتوميشن|automatisation|automatisierung/)) category = 'automation_tool';
  else if (norm.match(/ai agent|agent|وكيل|ذكاء|bot|ki-assistent/)) category = 'ai_agent';
  else if (norm.match(/dashboard|داشبورد|لوحة|tableau de bord/)) category = 'dashboard';
  else if (norm.match(/mobile|app|ios|android|تطبيق|موبايل|anwendung/)) category = 'mobile_app';
  else if (norm.match(/ecommerce|e-commerce|store|shop|متجر|boutique|online-shop/)) category = 'ecommerce';
  else if (norm.match(/crm|customer relationship|إدارة عملاء|علاقة العملاء|سي آر إم|gestion clients|kundenverwaltung/)) category = 'crm_system';
  else if (norm.match(/erp|enterprise resource|تخطيط موارد|إدارة موارد|نظام موارد|planification/)) category = 'erp_system';
  else if (norm.match(/system|full solution|أنظمة|نظام|solution/)) category = 'full_system';

  const pricingAnswers = {
    general_pricing: {
      en: "Simple landing pages start from $250–$400 depending on UI/UX complexity, while full custom solutions (dashboards, web apps, automation tools, AI agents, e-commerce) start from $1500+. All pricing is tailored and flexible based on your exact requirements.\n\nAnd don't worry — these are just rough estimates! The final pricing will depend entirely on your discussion with Kathy. I'm just here to help you gather your ideas before you talk to her!",
      ar: "تبدأ أسعار صفحات الهبوط البسيطة من $250–$400 بحسب تعقيد التصميم، بينما تبدأ الأنظمة الكاملة (مثل لوحات التحكم، تطبيقات الويب، أدوات الأتمتة، وكلاء الذكاء الاصطناعي والمتاجر) من $1500+. التسعير مخصص ومريح بناءً على احتياجاتك.\n\nولاتخاف! هيدا تقدير تقريبي بس — السعر النهائي بيعتمد على نقاشك مع Kathy. أنا هون بس لأساعدك تجمع أفكارك قبل ما تحكي معها!",
      'ar-LB': "صفحات الهبوط البسيطة بتبلش بين 250$ و 400$ حسب الديزاين، والأنظمة الكاملة (داشبورد، أوتوميشن، AI، تطبيقات مخصصة) بتبلش من 1500$+. السعر بيتفصّل ع قياس مشروعك.\n\nولاتخاف! هيدا تقدير تقريبي بس — السعر النهائي بيعتمد على نقاشك مع Kathy. أنا هون بس لأساعدك تجمع أفكارك قبل ما تحكي معها!",
      'ar-KH': "صفحات الهبوط البسيطة تبدأ من $250–$400 حسب تعقيد التصميم، بينما الأنظمة الكاملة (لوحات التحكم، الأتمتة، تطبيقات الذكاء الاصطناعي) تبدأ من $1500+. التسعير مخصص ومناسب لمشروعك.\n\nولاتخاف! هذي تقدير تقريبي بس — السعر النهائي بيعتمد على نقاشك مع Kathy. أنا هون بس لأساعدك تجمع أفكارك قبل ما تحكي معها!",
      fr: "Les pages d'atterrissage simples coûtent entre 250 $ et 400 $, tandis que les solutions complètes (tableaux de bord, applications web, automatisation, agents IA) commencent à partir de 1 500 $.\n\nEt ne vous inquiétez pas — ce ne sont que des estimations approximatives ! Le prix final dépendra entièrement de votre discussion avec Kathy. Je suis là juste pour vous aider à rassembler vos idées avant de lui parler !",
      de: "Einfache Landingpages kosten zwischen 250 $ und 400 $, während maßgeschneiderte Komplettlösungen (Dashboards, Web-Apps, Automatisierung, KI-Agenten) ab 1.500 $ beginnen.\n\nKeine Sorge — das sind nur grobe Schätzungen! Der endgültige Preis hängt von Ihrem Gespräch mit Kathy ab. Ich bin nur hier, um Ihnen bei der Sammlung Ihrer Ideen zu helfen, bevor Sie mit ihr sprechen!"
    },
    landing_page: {
      en: "Simple landing pages and starter websites usually cost between $250 and $400 depending on the UI/UX complexity, animations, and features.\n\nAnd don't worry — these are just rough estimates! The final pricing will depend entirely on your discussion with Kathy. I'm just here to help you gather your ideas before you talk to her!",
      ar: "تتراوح تكلفة صفحات الهبوط والمواقع البسيطة عادةً بين $250 و $400 بناءً على تعقيد التصميم والتفاعلات والميزات المطلوبة.\n\nولاتخاف! هيدا تقدير تقريبي بس — السعر النهائي بيعتمد على نقاشك مع Kathy. أنا هون بس لأساعدك تجمع أفكارك قبل ما تحكي معها!",
      'ar-LB': "صفحات الهبوط والمواقع البسيطة تكلافتها عادةً بين 250$ و 400$ حسب الديزاين والـ Features.\n\nولاتخاف! هيدا تقدير تقريبي بس — السعر النهائي بيعتمد على نقاشك مع Kathy. أنا هون بس لأساعدك تجمع أفكارك قبل ما تحكي معها!",
      'ar-KH': "تكلفة صفحات الهبوط والمواقع البسيطة تكون عادة بين $250 و $400 حسب تعقيد التصميم.\n\nولاتخاف! هذي تقدير تقريبي بس — السعر النهائي بيعتمد على نقاشك مع Kathy. أنا هون بس لأساعدك تجمع أفكارك قبل ما تحكي معها!",
      fr: "Les pages d'atterrissage simples et sites vitrines coûtent habituellement entre 250 $ et 400 $ selon la complexité UI/UX et les fonctionnalités.\n\nNe vous inquiétez pas — ce sont des estimations approximatives ! Le prix final dépendra de votre discussion avec Kathy.",
      de: "Einfache Landingpages und Einsteiger-Websites kosten in der Regel zwischen 250 $ und 400 $ je nach UI/UX-Komplexität und Funktionen.\n\nKeine Sorge — das sind nur grobe Schätzungen! Der endgültige Preis hängt von Ihrem Gespräch mit Kathy ab."
    },
    full_system: {
      en: "Full custom solutions, web applications, and complete digital platforms start from around $1500+, with final pricing tailored to your exact requirements and scope.\n\nAnd don't worry — these are just rough estimates! The final pricing will depend entirely on your discussion with Kathy. I'm just here to help you gather your ideas before you talk to her!",
      ar: "تبدأ الأنظمة الرقمية الكاملة وتطبيقات الويب المخصصة من حوالي $1500+، مع تعديل السعر النهائي حسب الميزات النطاق المطلوب.\n\nولاتخاف! هيدا تقدير تقريبي بس — السعر النهائي بيعتمد على نقاشك مع Kathy. أنا هون بس لأساعدك تجمع أفكارك قبل ما تحكي معها!",
      'ar-LB': "الأنظمة الكاملة والمنصات الرقمية بتبلش من 1500$+. السعر بيتحدد حسب متطلباتك بالضبط.\n\nولاتخاف! هيدا تقدير تقريبي بس — السعر النهائي بيعتمد على نقاشك مع Kathy.",
      'ar-KH': "الأنظمة الرقمية المتكاملة تبدأ من $1500+ حسب نطاق المشروع والمتطلبات.\n\nولاتخاف! هذي تقدير تقريبي بس — السعر النهائي بيعتمد على نقاشك مع Kathy.",
      fr: "Les solutions complètes sur mesure et plateformes numériques commencent à partir de 1 500 $+.\n\nNe vous inquiétez pas — ce sont des estimations ! Le prix final dépendra de votre discussion avec Kathy.",
      de: "Vollständige maßgeschneiderte Lösungen und digitale Plattformen beginnen ab ca. 1.500 $+.\n\nKeine Sorge — das sind nur grobe Schätzungen! Der endgültige Preis hängt von Ihrem Gespräch mit Kathy ab."
    },
    automation_tool: {
      en: "Automation tools depend on what you want to automate. Simple workflows start around $250–$400, while advanced AI-driven enterprise automation systems start from $1500+.\n\nAnd don't worry — these are just rough estimates! The final pricing will depend entirely on your discussion with Kathy. I'm just here to help you gather your ideas before you talk to her!",
      ar: "تكلفة أدوات الأتمتة تعتمد على ما تريد أتمتته؛ حيث تبدأ مسارات العمل البسيطة من $250–$400، بينما تبدأ أنظمة الأتمتة المتقدمة بالذكاء الاصطناعي من $1500+.\n\nولاتخاف! هيدا تقدير تقريبي بس — السعر النهائي بيعتمد على نقاشك مع Kathy. أنا هون بس لأساعدك تجمع أفكارك قبل ما تحكي معها!",
      'ar-LB': "أدوات الأتمتة البسيطة بتبلش من 250$-400$، والأوتوميشن المتقدم من 1500$+.\n\nولاتخاف! هيدا تقدير تقريبي بس — السعر النهائي بيعتمد على نقاشك مع Kathy.",
      'ar-KH': "أدوات الأتمتة البسيطة تبدأ من $250–$400، والأتمتة المتقدمة من $1500+.\n\nولاتخاف! هذي تقدير تقريبي بس — السعر النهائي بيعتمد على نقاشك مع Kathy.",
      fr: "Les outils d'automatisation simples commencent entre 250 $ et 400 $, tandis que les systèmes d'automatisation d'entreprise avancés commencent à 1 500 $+.\n\nNe vous inquiétez pas — ce sont des estimations ! Le prix final dépendra de votre discussion avec Kathy.",
      de: "Einfache Automatisierungs-Workflows beginnen bei ca. 250 $–400 $, während fortgeschrittene KI-Automatisierungssysteme ab 1.500 $+ beginnen.\n\nKeine Sorge — das sind nur grobe Schätzungen! Der endgültige Preis hängt von Ihrem Gespräch mit Kathy ab."
    },
    ai_agent: {
      en: "AI agents depend on their intelligence level, reasoning workflows, and API integrations. Task automation bots start around $400–$800, while autonomous AI agents with RAG vector search start from $1500+.\n\nAnd don't worry — these are just rough estimates! The final pricing will depend entirely on your discussion with Kathy. I'm just here to help you gather your ideas before you talk to her!",
      ar: "تعتمد تكلفة وكلاء الذكاء الاصطناعي على مستوى الذكاء والمكاملات البرمجية؛ حيث تبدأ البوتات البسيطة من $400–$800، بينما تبدأ أنظمة الذكاء الاصطناعي المستقلة من $1500+.\n\nولاتخاف! هيدا تقدير تقريبي بس — السعر النهائي بيعتمد على نقاشك مع Kathy. أنا هون بس لأساعدك تجمع أفكارك قبل ما تحكي معها!",
      'ar-LB': "البوتات البسيطة بتبلش من 400$-800$، وشات بوتات AI المتقدمة مع RAG من 1500$+.\n\nولاتخاف! هيدا تقدير تقريبي بس — السعر النهائي بيعتمد على نقاشك مع Kathy.",
      'ar-KH': "شات بوتات الذكاء الاصطناعي البسيطة تبدأ من $400–$800، والأنظمة المتقدمة من $1500+.\n\nولاتخاف! هذي تقدير تقريبي بس — السعر النهائي بيعتمد على نقاشك مع Kathy.",
      fr: "Les bots IA simples coûtent entre 400 $ et 800 $, tandis que les agents IA autonomes avancés avec recherche vectorielle RAG commencent à 1 500 $+.\n\nNe vous inquiétez pas — ce sont des estimations ! Le prix final dépendra de votre discussion avec Kathy.",
      de: "Einfache Aufgaben-Bots beginnen bei ca. 400 $–800 $, während autonome KI-Assistenten mit RAG-Vektorsuche ab 1.500 $+ beginnen.\n\nKeine Sorge — das sind nur grobe Schätzungen! Der endgültige Preis hängt von Ihrem Gespräch mit Kathy ab."
    },
    dashboard: {
      en: "Dashboard pricing depends on the number of pages, custom charts, real-time analytics widgets, and database integrations. Starter admin panels range $800–$1500, while full multi-role enterprise platforms start from $1500+.\n\nAnd don't worry — these are just rough estimates! The final pricing will depend entirely on your discussion with Kathy. I'm just here to help you gather your ideas before you talk to her!",
      ar: "تعتمد أسعار لوحات التحكم على عدد الصفحات والرسوم البيانية والمكاملات؛ حيث تبدأ اللوحات الأساسية من $800–$1500، بينما تبدأ الأنظمة المتكاملة متعددة الأدوار من $1500+.\n\nولاتخاف! هيدا تقدير تقريبي بس — السعر النهائي بيعتمد على نقاشك مع Kathy. أنا هون بس لأساعدك تجمع أفكارك قبل ما تحكي معها!",
      'ar-LB': "داشبوردات الإدارة البسيطة بين 800$ و 1500$، والمنصات التفاعلية الكاملة من 1500$+.\n\nولاتخاف! هيدا تقدير تقريبي بس — السعر النهائي بيعتمد على نقاشك مع Kathy.",
      'ar-KH': "لوحات التحكم الأساسية تتراوح بين $800–$1500، والمنصات المتكاملة تبدأ من $1500+.\n\nولاتخاف! هذي تقدير تقريبي بس — السعر النهائي بيعتمد على نقاشك مع Kathy.",
      fr: "Les tableaux de bord simples coûtent entre 800 $ et 1 500 $, tandis que les plateformes d'entreprise multi-rôles commencent à 1 500 $+.\n\nNe vous inquiétez pas — ce sont des estimations ! Le prix final dépendra de votre discussion avec Kathy.",
      de: "Einsteiger-Adminpanels liegen zwischen 800 $ und 1.500 $, während vollständige Enterprise-Plattformen ab 1.500 $+ beginnen.\n\nKeine Sorge — das sind nur grobe Schätzungen! Der endgültige Preis hängt von Ihrem Gespräch mit Kathy ab."
    },
    mobile_app: {
      en: "Mobile app pricing depends on screen count, native device features, and backend requirements. Streamlined MVP mobile apps start from $1500–$3500, while multi-feature cross-platform iOS & Android apps range from $3500–$5000+.\n\nAnd don't worry — these are just rough estimates! The final pricing will depend entirely on your discussion with Kathy. I'm just here to help you gather your ideas before you talk to her!",
      ar: "تعتمد أسعار تطبيقات الموبايل على عدد الشاشات والميزات وتكامل السيرفر؛ حيث تبدأ تطبيقات الـ MVP الميسورة من $1500–$3500، بينما تبدأ الحلول الشاملة لـ iOS و Android من $3500–$5000+.\n\nولاتخاف! هيدا تقدير تقريبي بس — السعر النهائي بيعتمد على نقاشك مع Kathy. أنا هون بس لأساعدك تجمع أفكارك قبل ما تحكي معها!",
      'ar-LB': "تطبيقات الموبايل MVP بتبلش من 1500$-3500$، والتطبيقات الكاملة لـ iOS و Android من 3500$-5000$+.\n\nولاتخاف! هيدا تقدير تقريبي بس — السعر النهائي بيعتمد على نقاشك مع Kathy.",
      'ar-KH': "تطبيقات الجوال البسيطة تبدأ من $1500–$3500، والتطبيقات الشاملة لـ iOS و Android تتراوح بين $3500–$5000+.\n\nولاتخاف! هذي تقدير تقريبي بس — السعر النهائي بيعتمد على نقاشك مع Kathy.",
      fr: "Les applications mobiles MVP commencent entre 1 500 $ et 3 500 $, tandis que les applications complètes iOS et Android vont de 3 500 $ à 5 000 $+.\n\nNe vous inquiétez pas — ce sont des estimations ! Le prix final dépendra de votre discussion avec Kathy.",
      de: "Schlanke MVP-Mobile-Apps beginnen ab 1.500 $–3.500 $, während vollständige plattformübergreifende iOS & Android Apps zwischen 3.500 $ und 5.000 $+ liegen.\n\nKeine Sorge — das sind nur grobe Schätzungen! Der endgültige Preis hängt von Ihrem Gespräch mit Kathy ab."
    },
    ecommerce: {
      en: "E-commerce store pricing depends on product catalog size, custom UI, payment gateway integrations, and inventory control. Starter stores range $600–$1500, while full custom marketplaces start from $1500+.\n\nAnd don't worry — these are just rough estimates! The final pricing will depend entirely on your discussion with Kathy. I'm just here to help you gather your ideas before you talk to her!",
      ar: "تعتمد أسعار المتاجر الإلكترونية على كتالوج المنتجات وبوابات الدفع وإدارة المخزون؛ حيث تبدأ المتاجر الأساسية من $600–$1500، بينما تبدأ المنصات المخصصة من $1500+.\n\nولاتخاف! هيدا تقدير تقريبي بس — السعر النهائي بيعتمد على نقاشك مع Kathy. أنا هون بس لأساعدك تجمع أفكارك قبل ما تحكي معها!",
      'ar-LB': "المتاجر الإلكترونية البسيطة بين 600$ و 1500$، والمنصات المخصصة الكاملة من 1500$+.\n\nولاتخاف! هيدا تقدير تقريبي بس — السعر النهائي بيعتمد على نقاشك مع Kathy.",
      'ar-KH': "المتاجر الإلكترونية البسيطة تتراوح بين $600–$1500، والمنصات المخصصة تبدأ من $1500+.\n\nولاتخاف! هذي تقدير تقريبي بس — السعر النهائي بيعتمد على نقاشك مع Kathy.",
      fr: "Les boutiques e-commerce simples coûtent entre 600 $ et 1 500 $, tandis que les places de marché sur mesure commencent à 1 500 $+.\n\nNe vous inquiétez pas — ce sont des estimations ! Le prix final dépendra de votre discussion avec Kathy.",
      de: "Einsteiger-E-Commerce-Shops liegen zwischen 600 $ und 1.500 $, während maßgeschneiderte Marktplätze ab 1.500 $+ beginnen.\n\nKeine Sorge — das sind nur grobe Schätzungen! Der endgültige Preis hängt von Ihrem Gespräch mit Kathy ab."
    },
    crm_system: {
      en: "CRM system pricing depends on the number of users, custom modules, integrations (email, WhatsApp, payment gateways), and automation workflows. Starter CRM systems range $800–$2,000, while full enterprise CRM platforms with advanced analytics start from $2,000–$5,000+.\n\nAnd don't worry — these are just rough estimates! The final pricing will depend entirely on your discussion with Kathy. I'm just here to help you gather your ideas before you talk to her!",
      ar: "تعتمد أسعار أنظمة CRM على عدد المستخدمين والوحدات المخصصة والمكاملات (إيميل، واتساب، بوابات دفع) وأتمتة سير العمل. تبدأ أنظمة CRM الأساسية من $800–$2,000، بينما تبدأ المنصات المتكاملة مع تحليلات متقدمة من $2,000–$5,000+.\n\nولاتخاف! هيدا تقدير تقريبي بس — السعر النهائي بيعتمد على نقاشك مع Kathy. أنا هون بس لأساعدك تجمع أفكارك قبل ما تحكي معها!",
      'ar-LB': "أسعار سيستم CRM بتتبع على عدد المستخدمين والوحدات والتكاملات (إيميل، واتساب، بوابات دفع). البوابات البسيطة من 800$ لـ 2000$، والمنصات المتكاملة من 2000$ لـ 5000$+.\n\nولاتخاف! هيدا تقدير تقريبي بس — السعر النهائي بيعتمد على نقاشك مع Kathy. أنا هون بس لأساعدك تجمع أفكارك قبل ما تحكي معها!",
      'ar-KH': "أسعار نظام CRM تعتمد على عدد المستخدمين والوحدات والتكاملات. تبدأ من $800–$2,000 للمبتدئين، ومن $2,000–$5,000+ للمنصات المتكاملة.\n\nولاتخاف! هذي تقدير تقريبي بس — السعر النهائي بيعتمد على نقاشك مع Kathy. أنا هون بس لأساعدك تجمع أفكارك قبل ما تحكي معها!",
      fr: "Le tarif d'un système CRM dépend du nombre d'utilisateurs, des modules personnalisés, des intégrations (e-mail, WhatsApp, passerelles de paiement) et des flux de travail automatisés. Les CRM de démarrage coûtent entre 800 $ et 2 000 $, tandis que les plateformes CRM complètes commencent à 2 000 $–5 000 $+.\n\nEt ne vous inquiétez pas — ce ne sont que des estimations ! Le prix final dépendra de votre discussion avec Kathy.",
      de: "CRM-Systempreise hängen von der Anzahl der Benutzer, benutzerdefinierten Modulen, Integrationen (E-Mail, WhatsApp, Zahlungsgateways) und Automatisierungsworkflows ab. Einfache CRM-Systeme kosten zwischen 800 $ und 2.000 $, während vollständige Enterprise-CRM-Plattformen ab 2.000 $–5.000 $+ beginnen.\n\nKeine Sorge — das sind nur grobe Schätzungen! Der endgültige Preis hängt von Ihrem Gespräch mit Kathy ab."
    },
    erp_system: {
      en: "ERP system pricing depends on the modules you need (inventory, HR, accounting, sales, manufacturing), number of users, and integration complexity. Starter ERP systems range $2,000–$5,000, while full-scale enterprise ERP platforms with custom modules start from $5,000–$15,000+.\n\nAnd don't worry — these are just rough estimates! The final pricing will depend entirely on your discussion with Kathy. I'm just here to help you gather your ideas before you talk to her!",
      ar: "تعتمد أسعار أنظمة ERP على الوحدات المطلوبة (المخزون، الموارد البشرية، المحاسبة، المبيعات، التصنيع)، عدد المستخدمين، وتعقيد التكامل. تبدأ أنظمة ERP الأساسية من $2,000–$5,000، بينما تبدأ المنصات الكاملة من $5,000–$15,000+.\n\nولاتخاف! هيدا تقدير تقريبي بس — السعر النهائي بيعتمد على نقاشك مع Kathy. أنا هون بس لأساعدك تجمع أفكارك قبل ما تحكي معها!",
      'ar-LB': "أسعار سيستم ERP بتتبع على الوحدات يلي بدك ياها (بضائع، موظفين، محاسبة، مبيعات)، عدد المستخدمين، وتعقيد التكامل. البوابات البسيطة من 2000$ لـ 5000$، والمنصات الكاملة من 5000$ لـ 15000$+.\n\nولاتخاف! هيدا تقدير تقريبي بس — السعر النهائي بيعتمد على نقاشك مع Kathy. أنا هون بس لأساعدك تجمع أفكارك قبل ما تحكي معها!",
      'ar-KH': "أسعار نظام ERP تعتمد على الوحدات المطلوبة وعدد المستخدمين وتعقيد التكامل. تبدأ من $2,000–$5,000 للمبتدئين، ومن $5,000–$15,000+ للمنصات الكاملة.\n\nولاتخاف! هذي تقدير تقريبي بس — السعر النهائي بيعتمد على نقاشك مع Kathy. أنا هون بس لأساعدك تجمع أفكارك قبل ما تحكي معها!",
      fr: "Le tarif d'un système ERP dépend des modules souhaités (inventaire, RH, comptabilité, ventes), du nombre d'utilisateurs et de la complexité d'intégration. Les ERP de démarrage coûtent entre 2 000 $ et 5 000 $, tandis que les plateformes complètes commencent à 5 000 $–15 000 $+.\n\nEt ne vous inquiétez pas — ce ne sont que des estimations ! Le prix final dépendra de votre discussion avec Kathy.",
      de: "ERP-Systempreise hängen von den benötigten Modulen (Inventar, HR, Buchhaltung, Vertrieb), der Benutzeranzahl und der Integrationskomplexität ab. Einfache ERP-Systeme kosten zwischen 2.000 $ und 5.000 $, während vollständige ERP-Plattformen ab 5.000 $–15.000 $+ beginnen.\n\nKeine Sorge — das sind nur grobe Schätzungen! Der endgültige Preis hängt von Ihrem Gespräch mit Kathy ab."
    }
  };

  const ansObj = pricingAnswers[category] || pricingAnswers.general_pricing;
  return ansObj[langKey] || ansObj.en || Object.values(ansObj)[0];
}

/** Step 1: Semantic Understanding & Intent Extraction */
function extractSemanticContext(text, lang) {
  const norm = normalizeForMatch(text, lang);
  const tokens = tokenize(norm);

  let intent = 'inquiry';
  if (isPricingQuery(norm, text)) intent = 'pricing';
  else if (norm.match(/can you|do you|are you able|هل تقدر|فيك|تقدر|أقدر|pouvez-vous|pouvez vous|können sie|konnen sie/)) intent = 'capability';
  else if (norm.match(/order|hire|build me|بدي أطلب|أريد طلب|طلب|commander|bestellen/)) intent = 'order';

  return { norm, tokens, intent };
}

/** Execute Thinking Engine (Step 1 -> Step 2 -> Step 3 -> Step 4 -> Step 5) */
function executeThinkingEngine(text, lang) {
  const semantic = extractSemanticContext(text, lang);
  const norm = semantic.norm;
  const langKey = (['en', 'ar', 'ar-LB', 'ar-KH', 'fr', 'de'].includes(lang)) ? lang : 'en';
  const displayLang = langKey.startsWith('ar') ? 'ar' : (langKey === 'fr' ? 'fr' : (langKey === 'de' ? 'de' : 'en'));

  // Reasoning summary record
  const reasoningSummary = {
    user_input: text,
    detected_lang: lang,
    semantic_intent: semantic.intent,
    logic_chain: []
  };

  // CHECK 1: SMART PRICING ENGINE (Handles ALL pricing queries direct/indirect/slang/general)
  if (semantic.intent === 'pricing') {
    reasoningSummary.logic_chain.push('Activated Smart Pricing Analysis Engine');
    const pricingAnswer = smartPricingEngine(norm, text, lang);
    return { answer: pricingAnswer, decision: 'ANSWER', reasoningSummary };
  }

  // Check 2: Specific Feature & Systems Questions (Section 6)
  // Priority: More specific patterns FIRST to avoid false positives

  // Graduation / Academic projects
  if (norm.match(/graduation|university|college|academic|تخرج|جامعة|مشاريع تخرج|مشروع تخرج|grad proj|projet de fin|abschlussprojekt/)) {
    reasoningSummary.logic_chain.push('Matched graduation/academic project request');
    const gradAnswers = {
      en: "Yes — I build full graduation projects with clean code, documentation, reports, and presentation-ready slides. Unique PPT presentations are also available. What subject is your project for?",
      ar: "إيه، بننفّذ مشاريع جامعة كاملة مع كود مرتب، تقرير، وباوربوينت جاهز للعرض. وبنحرص يكون المشروع مميز مش مكرر. مشروعك بأي تخصص؟",
      'ar-LB': "إيه، بننفّذ مشاريع جامعة كاملة مع كود مرتب، تقرير، وباوربوينت جاهز للعرض. وبنحرص يكون المشروع مميز مش مكرر. مشروعك بأي تخصص؟",
      'ar-KH': "إيه ننفيذ مشاريع جامعة كاملة مع كود مرتب وتقرير وباوربوينت جاهز. ونحرص يكون مميز. مشروعك بأي تخصص؟",
      fr: "Oui — je réalise des projets de fin d'études complets avec code propre, documentation, rapports et présentations. De quoi s'agit votre projet ?",
      de: "Ja — ich erstelle Abschlussarbeiten mit sauberem Code, Dokumentation, Berichten und Präsentationen. Worum geht es in Ihrem Projekt?",
    };
    return { answer: gradAnswers[langKey] || gradAnswers.en, decision: 'ANSWER', reasoningSummary };
  }

  // Mobile apps
  if (norm.match(/mobile app|ios|android|تطبيق موبايل|تطبيق جوال|آيفون|اندرويد|app iphone|phone app|mobile application|application mobile|mobile anwendung/)) {
    reasoningSummary.logic_chain.push('Matched mobile app capability request');
    const mobileAnswers = {
      en: "Yes! I create iOS and Android applications with smooth UI, clean structure, and real-world functionality. Whether it's a simple MVP or a full-featured app, I tailor it to your needs. What kind of app do you have in mind?",
      ar: "أي! بعمل تطبيقات iOS و Android بواجهة سلسة، هيكل نظيف، ووظائف حقيقية. سواء MVP بسيط أو تطبيق كامل، بخصّصه حسب متطلباتك. شو نوع التطبيق يلي بدك ياها؟",
      'ar-LB': "إيه! بعمل تطبيقات iOS و Android بواجهة سلسة، هيكل نظيف، ووظائف حقيقية. سواء MVP بسيط أو تطبيق كامل، بخصّصه حسب رغبتك. شو بدك بالتطبيق؟",
      'ar-KH': "إيه! نبني تطبيقات iOS و Android بواجهة سلسة وهيكل نظيف ووظائف حقيقية. نخصصها حسب متطلباتك. شو نوع التطبيق؟",
      fr: "Oui ! Je crée des applications iOS et Android avec une interface fluide, une structure propre et des fonctionnalités réelles. Quel type d'application avez-vous en tête ?",
      de: "Ja! Ich erstelle iOS- und Android-Anwendungen mit flüssigem UI, sauberer Struktur und realer Funktionalität. Welche Art von App haben Sie sich vorgestellt?",
    };
    return { answer: mobileAnswers[langKey] || mobileAnswers.en, decision: 'ANSWER', reasoningSummary };
  }

  // Luxury / fun personality queries
  if (norm.match(/richer|luxury|ceo|millionaire|فخم|فخامة| أغنى|ثري|يبد_ إني|يبين إني|يشبه إني|حلو كتير|مرتب كتير|luxe|luxuriös/)) {
    reasoningSummary.logic_chain.push('Matched luxury/fun personality request');
    const luxuryAnswers = {
      en: "Deal 😄 We specialize in rich-looking, luxury UI. We can absolutely make your brand look like it owns the room — clean UI, luxury colors, smooth animations, glassmorphism, and that premium feel. Tell me your project idea and let's make it happen!",
      ar: "تمام! 😄 نحن متخصصين في الواجهات الفخمة والفاخرة. نقدر نعمل البراند تبعك يشبه يملك الغرفة — واجهة نظيفة، ألوان فخمة، أنيميشن ناعمة، وشعور بالفخامة. خبرني عن فكرتك ونبدأ!",
      'ar-LB': "ylla! 😄 نحنا متخصصين بالديزاينات الفخمة والفاخرة. فينا نعمل شغلك يبان أغنى شوي — ألوان فخمة، أنيميشن ناعمة، وستايل premium. خبرني عن فكرتك ونبلّش!",
      'ar-KH': "تمام! 😄 نحن متخصصين بالواجهات الفخمة. نقدر نعمل البراند تاعك يبان فخم — ألوان فاخرة وأنيميشن ناعمة. أعطنا فكرتك ونبدأ!",
      fr: "Deal 😄 Nous sommes spécialisés dans les interfaces luxueuses. Nous pouvons absolument faire paraître votre marque comme si elle possédait la pièce — UI propre, couleurs luxueuses, animations fluides et un côté premium. Partagez votre idée !",
      de: "Deal 😄 Wir sind auf luxuriöses UI spezialisiert. Wir können Ihr Branding absolut so gestalten, dass es den Raum beherrscht — sauberes UI, Luxusfarben, sanfte Animationen und ein Premium-Gefühl. Erzählen Sie uns Ihre Idee!",
    };
    return { answer: luxuryAnswers[langKey] || luxuryAnswers.en, decision: 'ANSWER', reasoningSummary };
  }

  // Language / multilingual support
  if (norm.match(/language|lingo|tongue|لغة|لغات|عربي|انجليزي|فرنسي|الماني|arabic|english|french|german|multilingual|bilingual|langue|sprache/)) {
    reasoningSummary.logic_chain.push('Matched language/multilingual support question');
    const langAnswers = {
      en: "Yes! I offer full support in Arabic, English, French, and German depending on your preference. I can also work with بالمزج languages (Arabizi) and adapt to your dialect — fos7a, Lebanese, or Khaleeji.",
      ar: "إيه! فينا نحكي عربي، إنجليزي، فرنسي، وألماني. كمان بنشتغل بالعربي بالمزج مع الإنجليزي (عربيزي) وبنتكيّف مع لهجتك — فصحى، لبناني، أو خليجي.",
      'ar-LB': "إيه! فينا نحكي عربي، إنجليزي، فرنسي، وألماني. كمان بنشتغل بلغة مختلطة (عربيزي) وبنتكيّف مع لهجتك — فصحى أو لبناني.",
      'ar-KH': "إيه! نحكي عربي وإنجليزي وفرنسي وألماني. نشتغل بالعربيزي وبنتكيّف مع لهجتك — فصحى أو خليجي.",
      fr: "Oui ! J'offre un support complet en arabe, anglais, français et allemand selon vos préférences. Je peux aussi travailler avec des langues mixtes (Arabizi).",
      de: "Ja! Ich unterstütze Arabisch, Englisch, Französisch und Deutsch je nach Ihrer Präferenz. Ich kann auch mit gemischten Sprachen (Arabizi) arbeiten.",
    };
    return { answer: langAnswers[langKey] || langAnswers.en, decision: 'ANSWER', reasoningSummary };
  }

  if (norm.match(/pos|point of sale|نقاط بيع|فواتير/)) {
    reasoningSummary.logic_chain.push('Matched POS system capability request');
    return { answer: CAPABILITY_RESPONSES.pos_system[langKey] || CAPABILITY_RESPONSES.pos_system.en, decision: 'ANSWER', reasoningSummary };
  }
  if (norm.match(/erp|enterprise resource|تخطيط موارد|إدارة موارد|نظام موارد/)) {
    reasoningSummary.logic_chain.push('Matched ERP system capability request');
    return { answer: CAPABILITY_RESPONSES.erp_system[langKey] || CAPABILITY_RESPONSES.erp_system.en, decision: 'ANSWER', reasoningSummary };
  }
  if (norm.match(/crm|customer relationship|إدارة عملاء|علاقة العملاء|سي آر إم|gestion clients|kundenverwaltung/)) {
    reasoningSummary.logic_chain.push('Matched CRM system capability request');
    const crmAnswer = {
      en: "Yes! I build custom CRM (Customer Relationship Management) systems that help you manage leads, track customer interactions, automate follow-ups, manage sales pipelines, and generate reports — all in one place.",
      ar: "نعم! أبني أنظمة CRM (إدارة علاقات العملاء) المخصصة التي تساعدك على إدارة العملاء المحتملين، وتتبع التفاعلات، وأتمتة المتابعة، وإدارة أنابيب المبيعات، وتوليد التقارير — كلها في مكان واحد.",
      'ar-LB': "إيه بنعمل سيستم CRM مخصص يساعدك تتابع الزباين، تدير المبيعات، تعمل متابعة أوتوماتيك، وتطلع تقارير — كلها بمكان واحد.",
      'ar-KH': "نعم نبني أنظمة CRM مخصصة تساعدك على إدارة العملاء المحتملين وتتبع التفاعلات وأتمتة المتابعة — كلها في مكان واحد.",
      fr: "Oui ! Je crée des systèmes CRM personnalisés qui vous aident à gérer les prospects, suivre les interactions clients, automatiser le suivi et gérer le pipeline de ventes — tout au même endroit.",
      de: "Ja! Ich erstelle individuelle CRM-Systeme, die Ihnen helfen, Leads zu verwalten, Kundeninteraktionen zu verfolgen, Follow-ups zu automatisieren und Verkaufspipelines zu steuern — alles an einem Ort."
    };
    return { answer: crmAnswer[langKey] || crmAnswer.en, decision: 'ANSWER', reasoningSummary };
  }
  if (norm.match(/financial|finance|مالي|مالية|مصاريف|financier/)) {
    reasoningSummary.logic_chain.push('Matched financial dashboard capability request');
    return { answer: CAPABILITY_RESPONSES.financial_dashboard[langKey] || CAPABILITY_RESPONSES.financial_dashboard.en, decision: 'ANSWER', reasoningSummary };
  }
  if (norm.match(/trading dashboard|tradingview|أسهم|تداول لوحة/)) {
    reasoningSummary.logic_chain.push('Matched trading dashboard capability request');
    return { answer: CAPABILITY_RESPONSES.trading_dashboard[langKey] || CAPABILITY_RESPONSES.trading_dashboard.en, decision: 'ANSWER', reasoningSummary };
  }
  if (norm.match(/trading bot|binance|crypto bot|بوت تداول/)) {
    reasoningSummary.logic_chain.push('Matched AI trading bot capability request');
    return { answer: CAPABILITY_RESPONSES.ai_trading_bot[langKey] || CAPABILITY_RESPONSES.ai_trading_bot.en, decision: 'ANSWER', reasoningSummary };
  }
  if (norm.match(/whatsapp|واتساب|واتس/)) {
    reasoningSummary.logic_chain.push('Matched WhatsApp integration capability request');
    return { answer: CAPABILITY_RESPONSES.whatsapp_integration[langKey] || CAPABILITY_RESPONSES.whatsapp_integration.en, decision: 'ANSWER', reasoningSummary };
  }
  if (norm.match(/telegram|تيليجرام/)) {
    reasoningSummary.logic_chain.push('Matched Telegram integration capability request');
    return { answer: CAPABILITY_RESPONSES.telegram_integration[langKey] || CAPABILITY_RESPONSES.telegram_integration.en, decision: 'ANSWER', reasoningSummary };
  }
  if (norm.match(/payment|payment gateway|stripe|paypal|بوابة دفع|دفع|paiement/)) {
    reasoningSummary.logic_chain.push('Matched payment gateway capability request');
    return { answer: CAPABILITY_RESPONSES.payment_gateway_integration[langKey] || CAPABILITY_RESPONSES.payment_gateway_integration.en, decision: 'ANSWER', reasoningSummary };
  }
  if (norm.match(/automated email|auto.*email|إيميل.*أوتوماتيك|بريد.*تلقائي|email.*auto/)) {
    reasoningSummary.logic_chain.push('Matched automated email capability request');
    return { answer: CAPABILITY_RESPONSES.automated_emails[langKey] || CAPABILITY_RESPONSES.automated_emails.en, decision: 'ANSWER', reasoningSummary };
  }
  // Management: use word boundaries to avoid matching "graduation projects" or "trading projects"
  if (norm.match(/\bmanage(?:s|ment)?\b|\binventory\b|\bemployee[s]?\b|\bclient[s]?\b|\bsales\b|\btasks?\b|\bfinances?\b|\banalytics?\b|\bمخزون\b|\bموظفين\b|\bعملاء\b|\bمبيعات\b|\bمهام\b/)) {
    reasoningSummary.logic_chain.push('Matched general management system capability request');
    return { answer: CAPABILITY_RESPONSES.management_system[langKey] || CAPABILITY_RESPONSES.management_system.en, decision: 'ANSWER', reasoningSummary };
  }
  if (norm.match(/predict|anomaly|anomalies|summarize|sentiment|generate.*report|تنبؤ|تحليل البيانات|إنشاء تقارير|تلخيص/)) {
    reasoningSummary.logic_chain.push('Matched AI advanced capability request');
    return { answer: CAPABILITY_RESPONSES.ai_capabilities[langKey] || CAPABILITY_RESPONSES.ai_capabilities.en, decision: 'ANSWER', reasoningSummary };
  }

  // Check 3: KB Knowledge Search (Step 3)
  const kbScored = kb.entries.map(entry => ({
    entry,
    score: scoreEntry(entry, norm, lang)
  })).sort((a, b) => b.score - a.score);

  // Smart relevance validation: high score alone isn't enough.
  // We check what fraction of the user's *substantive* query keywords actually appear
  // in the KB entry's tags or topic. This prevents generic KB entries (like "services
  // list" or "timeline") from matching unrelated technical questions (like "WebRTC
  // audio room" or "SEO for dental clinic").
  const topCandidate = kbScored[0];
  let topMatch = null;
  if (topCandidate && topCandidate.score >= 0.28) {
    const candidateEntry = topCandidate.entry;
    const candidateTags = new Set((candidateEntry.tags || []).map(t => t.toLowerCase()));
    const candidateTopicWords = new Set((candidateEntry.topic || '').toLowerCase().split(/[_\s]+/));
    const candidateAllText = [
      ...(candidateEntry.tags || []),
      candidateEntry.topic || '',
      ...(candidateEntry.keywords || [])
    ].join(' ').toLowerCase();
    const queryTokens = norm.match(/[a-zA-Z0-9\u0600-\u06FF]+/g) || [];

    // Broad stopwords: common words that inflate scores without carrying topical meaning
    const STOPWORDS = new Set([
      'what','does','that','this','with','from','have','your','will','they','them','been',
      'more','when','which','about','would','could','should','into','just','than','then',
      'also','very','some','only','over','such','take','like','make','each','much','want',
      'need','help','come','know','give','tell','well','find','here','there','where','were',
      'many','most','other','after','before','still','these','those','every','both','same',
      'back','even','because','being','while','their','through','during','between','under',
      'against','down','might','shall','must','order','build','system','offer','services',
      'service','time','real','high','custom','full','long','good','best','work','site',
      'how','can','you','for','the','are','was','all','but','not','use','has','had','its',
      'any','our','who','get','may','new','now','way','day','too','did','see','own','say',
      'two','let','put','set','try','ask','run','pay','buy','got'
    ]);
    const substantiveTokens = queryTokens.filter(t => t.length > 3 && !STOPWORDS.has(t));

    if (substantiveTokens.length === 0) {
      // Short/generic query — trust the score if it's high enough
      if (topCandidate.score >= 1.0) {
        topMatch = candidateEntry;
      }
    } else {
      // Count how many substantive tokens are covered by the KB entry (using exact word match, not substring)
      const matchedCount = substantiveTokens.filter(tok =>
        candidateTags.has(tok) ||
        [...candidateTags].some(tag => tag === tok || (tag.length > 4 && tag.includes(tok)) || (tok.length > 4 && tok.includes(tag))) ||
        candidateTopicWords.has(tok)
      ).length;

      const overlapRatio = matchedCount / substantiveTokens.length;

      // Require at least 40% of substantive tokens to overlap with KB entry
      if (overlapRatio >= 0.4) {
        topMatch = candidateEntry;
      }
    }
  }

  if (topMatch) {
    reasoningSummary.logic_chain.push(`Matched KB topic: ${topMatch.topic}`);
    const ansText = topMatch.answer[langKey] || topMatch.answer.en || Object.values(topMatch.answer)[0];
    return { answer: ansText, decision: 'ANSWER', reasoningSummary };
  }

  // Check 4: Decision - Can be answered logically ➔ ANSWER IT (Section 4 & 7)
  // Direct studio profile inquiry
  if (norm.match(/kaydeva|who are you|about your company|من أنتم|عن الشركة|qui etes vous|wer seid ihr/)) {
    reasoningSummary.logic_chain.push('Direct studio inquiry');
    const studioAns = {
      en: "Kaydeva is a digital development studio founded by Kathy (Kawthar Abdulla), a Freelance Full-Stack Developer with a Business & IT degree from IU University. We build modern custom websites, business apps, dashboards, and digital solutions for clients worldwide.",
      ar: "Kaydeva هو استوديو للتطوير الرقمي أسسته كوثر عبد الله (Kathy)، مطوّرة مواقع وتطبيقات حاصلة على درجة بكالوريوس في إدارة الأعمال وتقنية المعلومات من جامعة IU. نبني مواقع حديثة، تطبيقات أعمال، ولوحات تحكم مخصصة.",
      'ar-LB': "Kaydeva هو استوديو رقمي أسسته كاثي (كوثر عبد الله)، مطوّرة ومصممة UI/UX. بنعمل مواقع حديثة، تطبيقات أعمال، داشبوردات، وحلول رقمية مخصصة من الصفر.",
      'ar-KH': "Kaydeva هو استوديو رقمي متخصص أسسته كوثر عبد الله (Kathy). نبني مواقع حديثة، تطبيقات أعمال، لوحات تحكم، وحلول برمجية متكاملة.",
      fr: "Kaydeva est un studio de développement numérique fondé par Kathy (Kawthar Abdulla), développeuse full-stack indépendante diplômée en commerce & informatique de l'Université IU. Nous créons des sites sur mesure, des applications métier et des tableaux de bord.",
      de: "Kaydeva ist ein Studio für digitale Entwicklung, gegründet von Kathy (Kawthar Abdulla), einer freiberuflichen Full-Stack-Entwicklerin mit einem Abschluss in Business & IT der IU Universität. Wir bauen individuelle Websites, Business-Apps und Dashboards."
    };
    return { answer: studioAns[langKey] || studioAns.en, decision: 'ANSWER', reasoningSummary };
  }

  // Check 5: SMART INFERENCE & LOGICAL CONSULTANT ENGINE
  // Never say "I don't know" or output unrelated KB text.
  // Analyze context, provide smart guidance, and flag for Kathy for deeper follow-up.
  reasoningSummary.logic_chain.push('Synthesized smart contextual consultant response & escalated to Kathy');

  // Detect technical keywords from query to contextualize answer
  const isWebOrUI = /web|site|frontend|design|ui|ux|موقع|تصميم|واجهة/i.test(text);
  const isAppOrMobile = /app|mobile|ios|android|تطبيق|جوال/i.test(text);
  const isDataOrDashboard = /data|dashboard|analytics|chart|لوحة|بيانات|تحليل/i.test(text);
  const isAutomationOrAI = /bot|ai|auto|smart|agent|ذكاء|أتمتة|بوت/i.test(text);

  let focusHint = {
    en: "custom software architecture",
    ar: "البنية البرمجية المخصصة",
    'ar-LB': "البرمجة والتطوير المخصص",
    'ar-KH': "الحلول البرمجية المخصصة",
    fr: "architecture logicielle sur mesure",
    de: "maßgeschneiderte Softwarearchitektur"
  };

  if (isWebOrUI) {
    focusHint = { en: "custom web & UI/UX engineering", ar: "تطوير المواقع وتصميم الواجهات", 'ar-LB': "تصميم المواقع والواجهات", 'ar-KH': "تطوير المواقع والواجهات", fr: "développement web et design UI/UX", de: "Webentwicklung und UI/UX-Design" };
  } else if (isAppOrMobile) {
    focusHint = { en: "mobile app development", ar: "تطوير تطبيقات الجوال", 'ar-LB': "برمجة تطبيقات الموبايل", 'ar-KH': "تطوير تطبيقات الموبايل", fr: "développement d'applications mobiles", de: "Entwicklung mobiler Apps" };
  } else if (isDataOrDashboard) {
    focusHint = { en: "real-time dashboards and analytics", ar: "لوحات التحكم وتحليلات البيانات الحية", 'ar-LB': "الداشبوردات وتحليل البيانات", 'ar-KH': "لوحات التحكم وتحليل البيانات", fr: "tableaux de bord et analyses de données", de: "Dashboards und Datenanalyse" };
  } else if (isAutomationOrAI) {
    focusHint = { en: "AI agents and workflow automation", ar: "وكلاء الذكاء الاصطناعي والأتمتة الذكية", 'ar-LB': "شات بوتات وأتمتة الشغل", 'ar-KH': "أنظمة الذكاء الاصطناعي والأتمتة", fr: "agents IA et automatisation des flux", de: "KI-Agenten und Workflow-Automatisierung" };
  }

  const focus = focusHint[langKey] || focusHint.en;

  const smartLogicalAnswer = {
    en: `Regarding your inquiry about **${text.trim()}**:\n\nKaydeva specializes in tailored engineering for ${focus}. We build robust, scalable solutions tailored to your exact workflow — with simple landing pages starting from **$250–$400** and comprehensive full-stack systems, custom dashboards, mobile apps, or AI integrations starting from **$1500+**.\n\nTo ensure your requirements are thoroughly addressed, I have logged this specific technical request for **Kathy (Kawthar)** to review and provide deeper architectural recommendations! What are the most critical features or timeline you have in mind?`,
    ar: `بخصوص استفسارك حول **${text.trim()}**:\n\nاستوديو Kaydeva متخصص في تنفيذ ${focus}. نبني حلولاً برمجية متكاملة مصممة خصيصاً لاحتياجاتك — حيث تبدأ صفحات الهبوط من **$250–$400**، والأنظمة المخصصة ولوحات التحكم وتطبيقات الجوال وحلول الذكاء الاصطناعي من **$1500+**.\n\nلضمان دراسة متطلباتك بأعلى دقة، قمت بتوجيه هذا الطلب الفني إلى **Kathy (كوثر)** لتقديم دعم تقني واستشارة متعمقة! ما هي الميزات الأساسية أو الموعد النهائي الذي تخطط له؟`,
    'ar-LB': `بالنسبة لسؤالك عن **${text.trim()}**:\n\nنحنا في Kaydeva متخصصين بـ ${focus}. بنبني أنظمة وحلول مخصصة من الصفر — صفحات الهبوط بتبلش من **250$-400$**، والأنظمة الكاملة والداشبوردات وتطبيقات الموبايل والـ AI بتبلش من **1500$+**.\n\nولحتى تاخد التفاصيل التقنية بدقة، حوّلت طلبك لـ **Kathy** لتراجع التفاصيل وتقدملك الدعم الكامل! شو أهم المميزات أو الوقت يلي بدك تخلص فيه المشروع؟`,
    'ar-KH': `بخصوص استفسارك عن **${text.trim()}**:\n\nاستوديو Kaydeva متخصص في ${focus}. ننفذ حلول وأنظمة مخصصة حسب احتياجك — صفحات الهبوط تبدأ من **$250–$400**، والأنظمة الكاملة وتطبيقات الجوال والذكاء الاصطناعي تبدأ من **$1500+**.\n\nوللتأكد من تلبية طلبك بدقة، تم تسجيل هذا الطلب وتوجيهه إلى **Kathy** لتقديم الدعم الفني والاستشارة المتكاملة! ما هي الميزات الأهم عندك أو جدولك الزمني؟`,
    fr: `Concernant votre demande sur **${text.trim()}** :\n\nKaydeva est spécialisé dans ${focus}. Nous concevons des solutions sur mesure — les pages vitrines débutent entre **250 $ et 400 $**, et les systèmes complets, tableaux de bord, applications mobiles ou agents IA commencent à partir de **1 500 $+**.\n\nPour vous garantir une réponse détaillée, votre demande a été transmise à **Kathy** pour un accompagnement technique approfondi ! Quelles sont les fonctionnalités clés que vous souhaitez inclure ?`,
    de: `Bezüglich Ihrer Anfrage zu **${text.trim()}**:\n\nKaydeva ist spezialisiert auf ${focus}. Wir entwickeln maßgeschneiderte Lösungen — einfache Landingpages ab **250 $–400 $** und umfassende Full-Stack-Systeme, Dashboards, Mobile Apps oder KI-Lösungen ab **1.500 $+**.\n\nUm sicherzustellen, dass Ihre Anforderungen optimal erfüllt werden, habe ich diese Anfrage an **Kathy** weitergeleitet für eine detaillierte technische Beratung! Welche Hauptfunktionen haben Sie im Sinn?`
  };

  return {
    answer: smartLogicalAnswer[langKey] || smartLogicalAnswer.en,
    decision: 'ESCALATE',
    reasoningSummary
  };
}

/** Main export interface */
function analyzeAndAnswerQuery(text, lang) {
  const result = executeThinkingEngine(text, lang);
  return result.answer;
}

// ---- Consultation Engine: Business Analysis + Service Mapping ----

const BUSINESS_KEYWORDS = {
  clothing_store: ['clothing', 'clothes', 'fashion', 'boutique', 'apparel', 'garment', 'wear', 'shirt', 'dress', 'pants', 'shoes', 'accessories', 'tailor', 'sewing', 'ملابس', 'أزياء', 'بوتيك', 'ملابس رجالي', 'ملابس حريمي', 'ملابس أطفال', 'خياطة', 'thro', 'ths', 'thobe', 'abaya', ' hijab', 'ملابس', 'lbse', 'thalobe', 'clothing store', 'fashion store', 'clothing shop', 'boutique store', 'lace', 'vintage', 'thrift', 'second hand', 'ملابس مستعملة', 'ملابس ثانية', 'vêtements', 'mode', 'boutique', 'tailleur', 'couture', 'magasin de vêtements', 'kleidung', 'geschäft', 'schneiderei', 'bekleidungsgeschäft'],
  restaurant: ['restaurant', 'cafe', 'coffee', 'food', 'dining', 'kitchen', 'bistro', 'bakery', 'pizza', 'burger', 'sushi', 'grill', 'steakhouse', 'bar', 'pub', 'catering', 'meal', 'dish', 'menu', 'مطعم', 'مطاعم', 'كافيه', 'مقهى', 'مطبخ', 'طعام', 'أكل', 'أكلة', 'مأكولات', 'حلويات', 'كوفي', 'بيكري', 'macl', 'maclame', 'mat3am', 'resto', 'cafe', 'food shop', 'koshk', 'café', 'cuisine', 'pâtisserie', 'traiteur', 'küche', 'bäckerei', 'konditorei', 'gastronomie'],
  clinic: ['clinic', 'doctor', 'medical', 'health', 'hospital', 'dental', 'pharmacy', 'dermatology', 'cosmetic', 'wellness', 'therapy', 'psychology', 'lab', 'radiology', 'surgery', 'عيادة', 'عيادة طبية', 'طبيب', 'دكتور', 'مستشفى', 'صيدلية', 'صحة', 'طب', 'أسنان', 'جلدية', 'تجميل', 'معاينة', 'marad', 'tabib', 'mustashfa', 'saydaliya', 'seha', 'clinique', 'médecin', 'hôpital', 'dentiste', 'pharmacie', 'santé', 'thérapie', 'laboratoire', 'klinik', 'arzt', 'krankenhaus', 'zahnarzt', 'apotheke', 'gesundheit', 'therapie'],
  real_estate: ['real estate', 'property', 'rent', 'apartment', 'villa', 'house', 'realty', 'broker', 'listing', 'tenant', 'landlord', 'mortgage', 'عقارات', 'عقار', 'شقة', 'فيلا', 'إيجار', 'تأجير', 'بيت', 'منزل', 'عمارة', 'عققير', '3a2arat', '3a2ar', 'aqarat', 'sh2a', 'ijar', 'iskyaa', 'immobilier', 'propriété', 'location', 'appartement', 'maison', 'agent immobilier', 'hypothek', 'immobilien', 'eigentum', 'miete', 'wohnung', 'haus', 'makler'],
  school: ['school', 'academy', 'education', 'tutor', 'training', 'course', 'learning', 'university', 'college', 'student', 'teacher', 'classroom', 'curriculum', 'certificate', 'workshop', 'مدرسة', 'أكاديمية', 'تعليم', 'دورة', 'تدريب', 'طالب', 'طالب علم', 'معلم', 'فصل', 'madrsa', 'akademya', 'ta3lem', 'dawra', 'tadrib', 'école', 'académie', 'formation', 'cours', 'étudiant', 'enseignant', 'atelier', 'schule', 'akademie', 'bildung', 'kurs', 'schüler', 'lehrer', 'werkstatt'],
  gym: ['gym', 'fitness', 'sport', 'workout', 'training', 'exercise', 'bodybuilding', 'yoga', 'pilates', 'crossfit', 'personal trainer', 'membership', 'جيم', 'رياضة', 'لياقة', 'صالة', 'تمارين', 'تقوية', 'jim', 'riyada', 'ryada', 'salat riyadia', 'salle de sport', 'musculation', 'entraînement', 'fitnessstudio', 'turnen', 'krafttraining'],
  ecommerce_store: ['online store', 'shop online', 'ecommerce store', 'products online', 'sell online', 'online shop', 'catalog', 'catalogue', 'سوق', 'متجر', 'منتجات', 'كتالوج', 'متجر إلكتروني', 'متجر أونلاين', 'سوق إلكتروني', 'بيع أونلاين', 'eshop', 'eshopify', 'boutique en ligne', 'magasin en ligne', 'catalogue', 'produits', 'online-shop', 'katalog', 'produkte'],
  startup: ['startup', 'saas', 'platform', 'app idea', 'tech startup', 'new business', 'small business idea', 'ناشئ', 'ناشئة', 'منصة', 'فكرة تطبيق', 'فكرة بزنس', 'بزنس جديد', 'ستارت أب', 'startup idea', 'new startup', 'tech company', 'startup', 'plateforme', 'idée d\'application', 'nouvelle entreprise', 'startup', 'plattform', 'app-idee', 'neues geschäft'],
  freelancer: ['freelancer', 'self-employed', 'freelance', 'independent', 'consultant', 'consulting', 'freelancing', 'مستقل', 'فريلانسر', 'حرة', 'مستشارة', 'استشارات', 'freelance work', 'freelance projects', 'indépendant', 'freelance', 'freiberuflich', 'berater', 'selbstständig'],
  law_firm: ['lawyer', 'attorney', 'legal', 'law office', 'law firm', 'litigation', 'court', 'judge', 'advocate', 'solicitor', 'barrister', 'محامي', 'مكتب محاماة', 'قانوني', 'قانون', 'محكمة', 'قاضي', 'محاماة', 'mo7ami', 'mo7ammat', 'qanun', 'm7kme', 'avocat', 'cabinet juridique', 'juridique', 'tribunal', 'juge', 'anwalt', 'kanzlei', 'recht', 'gericht', 'richter'],
  photographer: ['photographer', 'studio', 'photo', 'photography', 'camera', 'portrait', 'wedding photographer', 'event photographer', 'product photography', 'مصور', 'ستوديو', 'تصوير', 'كاميرا', 'صورة', 'ستوديو تصوير', 'motwer', 'stodio', 'tasweer', 'photographe', 'studio photo', 'portrait', 'photograf', 'fotograf', 'porträt'],
  beauty: ['beauty', 'salon', 'spa', 'hair', 'cosmetics', 'makeup', 'nail', 'nails', 'barber', 'skincare', 'waxing', 'laser', 'nails salon', 'hair salon', 'beauty center', 'صالون', 'جمال', 'ميكب', 'شعر', 'تجميل', 'أظافر', 'حلاقة', 'حلقة', 'jamal', 'maykap', 'sha3r', 'salon de beauté', 'beauté', 'coiffure', 'esthétique', 'manucure', 'barbier', 'beauty-salon', 'friseur', 'kosmetik', 'nagelpflege', 'bartpflege'],
  travel: ['travel', 'tourism', 'hotel', 'booking', 'trip', 'vacation', 'resort', 'flight', 'airline', 'tour guide', 'itinerary', 'sightseeing', 'سياحة', 'سفر', 'فندق', 'حجز', 'رحلة', 'seyaha', 'safar', 'fnd9', 'hajz', 'rihla', 'voyage', 'tourisme', 'hôtel', 'réservation', 'vol', 'guide touristique', 'reise', 'tourismus', 'hotel', 'buchung', 'flug', 'reiseführer'],
  nonprofit: ['nonprofit', 'charity', 'association', 'ngo', 'volunteer', 'foundation', 'community', 'cause', 'donation', 'جمعية', 'منظمة', 'خيرية', 'تطوع', 'جمعية خيرية', 'جمعية أهلية', 'jam3ya', 'namoza', 'khayrya', 'association', 'charité', 'bénévole', 'fondation', 'gemeinnützig', 'wohltätigkeit', 'verband', 'stiftung'],
  agriculture: ['agriculture', 'farm', 'crop', 'livestock', 'harvest', 'irrigation', 'poultry', 'cattle', 'dairy', 'organic farming', 'greenhouse', 'زراعة', 'مزرعة', 'محصول', 'ماشية', 'رعي', 'دواجن', 'zira3a', 'mazra3a', 'hasil', 'agriculture', 'ferme', 'récolte', 'élevage', 'irrigation', 'bete', 'ernte', 'vieh', 'bewässerung'],
  construction: ['construction', 'contractor', 'building', 'renovation', 'architect', 'engineering', 'infrastructure', 'concrete', 'steel', 'plumbing', 'electrical', 'مقاولات', 'بناء', 'شركة مقاولات', 'هندسة', 'misaha', 'muqawil', 'bina', 'entrepreneur', 'bâtiment', 'rénovation', 'architecte', 'ingénierie', 'Bau', 'Unternehmer', 'Gebäude', 'Renovierung', 'Architekt', 'Ingenieur'],
  automotive: ['automotive', 'car', 'garage', 'workshop', 'mechanic', 'repair', 'auto parts', 'tire', 'car wash', 'detailing', 'used cars', 'car dealer', 'سيارات', 'ورشة', 'ميكانيكي', 'إصلاح', 'قطع غيار', 'غسيل سيارات', 'سيارات مستعملة', 'sayarat', 'warsha', 'mkaneki', 'automobile', 'atelier', 'mécanicien', 'pièces auto', 'lavage auto', 'automobil', 'werkstatt', 'mechaniker', 'autoteile', 'autowaschanlage'],
  content_creator: ['podcast', 'content', 'youtube', 'influencer', 'vlog', 'blog', 'social media', 'tiktok', 'instagram', 'creator', 'streaming', 'بودكاست', 'محتوى', 'يوتيوب', 'إنفلوانسر', 'يوتيوبر', 'بودكاستر', 'بودكاست', 'tasweer', 'youtube', 'tiktok', 'instagram', 'créateur de contenu', 'podcasteur', 'réseaux sociaux', 'youtubeur', 'inhalte', 'podcast', 'youtuber', 'soziale medien', 'content-creator'],
  consulting: ['consulting', 'advisor', 'consultant', 'strategy', 'business consulting', 'management consulting', 'business advice', 'استشارات', ' مستشار', 'استشارة', 'استشاري', 'استشارات أعمال', 'moshawara', 'mushawir', 'istisharat', 'conseil', 'consultant', 'stratégie', 'beratung', 'berater', 'strategie', 'unternehmensberatung'],
  logistics: ['logistics', 'shipping', 'delivery', 'courier', 'freight', 'supply chain', 'warehouse', 'distribution', 'fulfillment', 'last mile', 'شحن', 'لوجستيات', 'توصيل', 'شحن بضائع', 'توزيع', 'مستودع', 'logistics', 'livraison', 'expédition', 'chaîne d\'approvisionnement', 'entrepôt', 'logistik', 'lieferung', 'versand', 'lager', 'verteilung'],
  ecommerce_general: ['ecommerce', 'e-commerce', 'e commerce', 'online shop', 'online business', 'dropshipping', 'retail', 'wholesale', 'تجارة إلكترونية', 'متجر إلكتروني', 'ecommerce', 'eshop', 'commerce en ligne', 'vente en ligne', 'grosshandel', 'einzelhandel', 'online-handel'],
  education_platform: ['online course', 'e-learning', 'elearning', 'lms', 'learning platform', 'tutoring platform', 'online academy', 'course platform', 'online learning', 'e course', 'دورات أونلاين', 'منصة تعليمية', 'أكاديمية أونلاين', 'تعلم أونلاين', 'دورة أونلاين', 'plateforme éducative', 'cours en ligne', 'formation en ligne', 'e-learning plattform', 'online-kurs', 'lernplattform', 'bildung online'],
  event_management: ['event', 'events', 'wedding', 'conference', 'seminar', 'workshop', 'party planning', 'event planning', 'venue', 'banquet', 'gala', 'exhibition', 'fair', 'فعالية', 'فعاليات', 'مؤتمر', 'حفل', 'خطوبة', 'زفاف', 'اتفاق', ' Organisation', 'événement', 'mariage', 'conférence', 'séminaire', 'atelier', 'veranstaltung', 'hochzeit', 'konferenz', 'seminar', 'workshop'],
  health_tech: ['telemedicine', 'telehealth', 'health app', 'wellness app', 'mental health app', 'fitness tracker', 'health tracking', 'wellness platform', 'طب عن بُعد', 'تطبيق صحي', 'صحة نفسية', 'تتبع صحي', 'تطبيق لياقة', 'télémédicine', 'santé numérique', 'application santé', 'bien-être', 'telemedizin', 'gesundheits-app', 'wellness-app', 'fitness-tracker'],
  fintech: ['payment gateway', 'fintech', 'digital payment', 'mobile payment', 'wallet app', 'insurtech', 'insurtech platform', 'lending platform', 'bnpl', 'buy now pay later', 'بوابة دفع', 'تقنية مالية', 'محفظة رقمية', 'دفع إلكتروني', 'تأمين رقمي', 'loan app', 'paylater', 'paiement', 'fintech', 'assurance', 'porte-monnaie', 'zahlung', 'finanztechnik', 'versicherung', 'digitalbezahung'],
  subscription_box: ['subscription box', 'monthly box', 'curated box', 'mystery box', 'recurring delivery', 'box subscription', 'monthly subscription', 'صندوق اشتراك', 'توصيل شهري', 'اشتراك شهري', 'caisse abonnement', 'livraison récurrente', 'box d\'abonnement', 'abonnementsbox', 'monatliche box', 'abo-box'],
  coworking: ['coworking', 'shared office', 'shared space', 'flex desk', 'hot desk', 'office rental', 'co-working', 'workspace', 'مكتب مشترك', 'مساحة عمل مشتركة', 'مكتب مشترك', 'espace de coworking', 'bureau partagé', 'espace de travail', 'coworking', 'geteiltes büro', 'arbeitsplatz', 'büro mieten'],
  media_production: ['video production', 'film production', 'animation studio', 'motion graphics', 'podcast production', 'media agency', 'post production', 'editing studio', 'إنتاج فيديو', 'مونتاج', 'أنيميشن', 'استوديو', 'إنتاج', 'production vidéo', 'animation', 'studio', 'montage', 'videoproduktion', 'animationsstudio', 'medienproduktion'],
  saas: ['saas', 'software as a service', 'cloud software', 'web app', 'microservice', 'api platform', 'saas product', 'saas platform', 'برمجيات سحابية', 'منصة saas', 'تطبيق ويب', 'logiciel saas', 'plateforme saas', 'cloud-software', 'web-app', 'saas-plattform', 'saas-produkt'],
  real_estate_platform: ['property listing', 'real estate platform', 'property management', 'rental platform', 'booking system for properties', 'property portal', 'lease management', 'منصة عقارات', 'إدارة عقارات', 'حجز عقارات', 'portail immobilier', 'gestion locative', 'plateforme immobilière', 'immobilienplattform', 'objektverwaltung', 'mietverwaltung'],
  food_delivery: ['food delivery', 'meal delivery', 'cloud kitchen', 'ghost kitchen', 'dark kitchen', 'meal kit', 'food ordering', 'delivery app', 'توصيل أكل', 'مطبخ سحابي', 'توصيل وجبات', 'تطبيق توصيل', 'livraison de repas', 'cuisine fantôme', 'livraison alimentaire', 'lieferdienst', 'ghost kitchen', 'essenslieferung', 'liefer-app'],
  personal_brand: ['personal brand', 'influencer brand', 'thought leadership', 'public speaking', 'author', 'speaker', 'personal branding', 'براند شخصي', 'مؤثر', 'حضور رقمي', 'بناء براند', ' marque personnelle', 'influenceur', 'personal branding', 'persönliche marke', 'meinungsführer', 'redner'],
  marketplace: ['marketplace', 'multi-vendor', 'two-sided platform', 'aggregator', 'directory platform', 'listing platform', 'vendor marketplace', 'سوق إلكتروني', 'منصة بيع', 'multi vendor', 'marketplace', 'multi-vendeurs', 'place de marché', 'annuaire', 'marktplattform', 'multi-vendor', 'verzeichnis'],
  iot_hardware: ['iot', 'smart home', 'smart device', 'sensor', 'wearable', 'hardware product', 'embedded system', 'iot platform', 'أجهزة ذكية', 'إنترنت الأشياء', 'حسّاسات', 'أجهزة wearable', 'objet connecté', 'domotique', 'capteur', 'iot', 'smart home', 'sensor', 'wearable', 'hardware'],
  online_community: ['online community', 'membership site', 'community platform', 'forum', 'membership platform', 'online group', 'community building', 'مجتمع أونلاين', 'منصة عضوية', 'منتدى', ' communauté en ligne', 'plateforme membership', 'forum', 'online-gemeinschaft', 'mitgliedschaft', 'community-plattform'],
  print_on_demand: ['print on demand', 'pod', 'custom merchandise', 'merch store', 'branded products', 'custom printing', 'طباعة عند الطلب', 'منتجات مطبوعة', 'merchandise', 'impression à la demande', 'produits personnalisés', 'print-on-demand', 'personalisierte produkte'],
  nonprofit_platform: ['donation platform', 'fundraising', 'charity platform', 'donor management', 'crowdfunding', 'grant management', 'منصة تبرعات', 'تجمع تبرعات', 'إدارة مانحين', 'plateforme de dons', 'collecte de fonds', 'spendenplattform', 'spendenverwaltung', 'fundraising-plattform'],
  booking_service: ['booking service', 'appointment scheduling', 'reservation system', 'online booking', 'calendar management', 'scheduling tool', 'حجز مواعيد', 'نظام حجز', 'إدارة مواعيد', 'prise de rendez-vous', 'système de réservation', 'terminplanung', 'buchungssystem', 'kalenderverwaltung'],
  analytics_platform: ['analytics platform', 'data platform', 'business intelligence', 'data visualization', 'reporting tool', 'kpi dashboard', 'منصة تحليلات', 'ذكاء أعمال', ' تصور بيانات', 'plateforme analytique', 'business intelligence', 'analyseplattform', 'datenplattform', 'geschäftsintelligenz'],
  social_platform: ['social platform', 'social network', 'community app', 'social app', 'dating app', 'networking platform', 'منصة تواصل اجتماعي', 'شبكة اجتماعية', 'تطبيق تواصل', 'réseau social', 'plateforme sociale', 'soziales netzwerk', 'socialplattform'],
};

const PROBLEM_KEYWORDS = {
  manual_processes: ['manually', 'manual', 'paper', 'excel', 'spreadsheet', 'pen', 'notebook', 'paperwork', 'handwritten', 'manual entry', 'by hand', 'optically', 'optically scan', 'odoii', 'yadoii', 'odoi', 'yadawi', 'ورقة', 'إكسل', 'اكسل', 'جداول', 'يدوي', ' يدوياً', ' يدوية', 'yadawi', 'يدوياً', 'ورقي', 'paperwork', 'manuel', 'tableur', 'papier', 'manuellement', 'handbuch', 'manuell', 'tabelle', 'papier'],
  no_online_presence: ['no website', 'no online', 'offline', 'no web presence', 'don\'t have a website', 'need a website', 'want a website', 'looking for a website', 'missing online', 'need online', 'ما عندي موقع', 'ما فيي أونلاين', 'بدون موقع', 'بدون موقع إلكتروني', 'حاب أعمل موقع', 'بدي موقع', 'أريد موقع', 'need web', 'need site', 'need online presence', 'ma 3ndi mawqi3', 'badé mawqi3', 'pas de site', 'pas en ligne', 'hors ligne', 'ohne Website', 'keine Website', 'nicht online'],
  no_data_insights: ['no reports', 'no data', 'don\'t know numbers', 'don\'t track', 'no analytics', 'no visibility', 'blind', 'flying blind', 'no dashboard', 'ما عندي بيانات', 'ما بعرف أرقامي', 'ما عندي تقارير', 'ما بعرف مبيعاتي', 'ما عندي داشبورد', 'لا أعرف أعمالي', 'ma 3ndi data', 'ma ba3raf a2radi', 'pas de données', 'pas de rapports', 'keine Daten', 'keine Berichte', 'kein Dashboard'],
  inefficiency: ['slow', 'wasting time', 'takes too long', 'inefficient', 'bottleneck', 'delay', 'hold up', 'stuck', 'dragging', 'time consuming', 'بطيء', 'ضايع وقتي', 'بياخد وقت', 'بطيئ', 'تاخر', 'بطيء', 'ta2khhor', 'ba7s w2t', 'lent', 'inefficace', 'perte de temps', 'lange dauert', 'langsam', 'ineffizient', 'zeitverschwendung'],
  no_mobile: ['no mobile app', 'need an app', 'want an app', 'mobile app', 'app for my business', 'need app', 'want app', 'تطبيق موبايل', 'أبغي تطبيق', 'أريد تطبيق', 'بدي تطبيق', 'تطبيق جوال', 'need mobile', 'badé app', 'application mobile', 'app mobile', 'mobile-app', 'app für', 'mobile app'],
  losing_customers: ['losing customers', 'clients leaving', 'customers going', 'losing sales', 'dropping', 'churn', 'customers not coming back', 'lost clients', 'زباين بيفوتوا', 'زباين ضايعة', 'زباين مشيت', 'خسرت زباين', 'ضاعفت زباين', 'zabayn day3in', 'zabayn rif3in', 'perte de clients', 'clients partent', 'verliere Kunden', 'kunden verlieren', 'Kundenverlust'],
  payment_issues: ['payment', 'invoice', 'billing', 'receipt', 'collecting money', 'getting paid', 'payment collection', 'فاتورة', 'دفع', 'فوترة', 'محاسبة', 'قبض', 'fatoura', 'daf3', 'paiement', 'facturation', 'facture', 'comptabilité', ' Zahlung', 'rechnung', 'buchhaltung', 'fakturierung'],
  scaling: ['growing', 'scaling', 'expand', 'bigger', 'need to grow', 'need to expand', 'too many clients', 'too many orders', 'overwhelmed', 'expanding', 'كبر', 'توسع', ' أكبر', 'تنامى', 'اتكبر', 'توسّع', 'ktir zbayn', 'kber', 'croissance', 'expansion', 'grandir', 'Wachstum', 'Expansion', 'vergrößern'],
  disorganization: ['messy', 'chaotic', 'disorganized', 'scattered', 'all over the place', 'no system', 'no structure', 'confused', 'cluttered', 'فوضى', 'مش منظّم', 'كل شي مخلط', '.diffused', 'foada', 'fawda', 'désorganisé', 'chaotique', 'désordre', 'unorganisiert', 'chaotisch', 'unordentlich'],
  communication: ['communication', 'follow up', 'reminders', 'remind', 'notification', 'missed calls', 'lost messages', 'no follow up', 'متابع', 'تواصل', 'تذكيرات', 'إشعارات', 'مكالمات ضائعة', 'رسائل ضائعة', 'mutawasal', 'ta2khir', 'suivi', 'communication', 'relance', 'Kommunikation', 'Nachverfolgung', 'Benachrichtigung'],
  inventory: ['inventory', 'stock', 'warehouse', 'running out', 'out of stock', 'overstock', 'stock management', 'inventory tracking', 'مخزون', 'بضاعة', 'مستودع', 'نفدت', 'مخزون وافي', 'makhzoun', 'bdo3a', 'mstod3', 'inventaire', 'stock', 'entrepôt', 'gestion des stocks', 'bestand', 'lager', 'lagerverwaltung', 'vorrat'],
  employee_management: ['employees', 'staff', 'team management', 'human resources', 'hr', 'payroll', 'attendance', 'shifts', 'scheduling', 'موظفين', 'موظف', 'إدارة فريق', 'رواتب', 'حضور', 'workforce', 'team management', 'employés', 'personnel', 'gestion d\'équipe', 'ressources humaines', 'paie', 'présentation', 'horaire', 'mitarbeiter', 'personal', 'teamführung', 'personalwesen', 'gehalt', 'anwesenheit', 'schichtplanung'],
  customer_tracking: ['customers', 'clients', 'crm', 'tracking', 'client management', 'lead management', 'follow up leads', 'sales pipeline', 'متابعة عملاء', 'إدارة عملاء', 'zabayn', 'clients management', 'lead tracking', 'clients', 'suivi clients', 'gestion de la relation client', 'prospection', 'kunden', 'kundenverwaltung', 'lead-verfolgung', 'verkaufspipeline'],
  data_migration: ['migrate', 'migration', 'transfer data', 'move data', 'switch system', 'change platform', 'migrating from', 'moving from', 'ترحيل بيانات', 'نقل نظام', 'تغيير منصة', 'نقل البيانات', 'transfert de données', 'migration', 'changement de plateforme', 'datenmigration', 'systemwechsel', 'plattformwechsel'],
  system_integration: ['integrate', 'integration', 'connect systems', 'api integration', 'sync', 'interoperability', 'link systems', 'integrated system', 'ربط أنظمة', 'تكامل', 'مزامنة', 'ربط البيانات', 'intégration', 'synchronisation', 'interopérabilité', 'integration', 'schnittstelle', 'systemverknüpfung'],
  brand_identity: ['branding', 'brand identity', 'logo', 'visual identity', 'brand guidelines', 'rebrand', 'branding design', 'brand strategy', 'هوية بصرية', 'لوقو', 'براندينج', 'تصميم هوية', 'stratégie de marque', 'identité visuelle', 'logo', 'rebranding', 'markenidentität', 'logo-design', 'markenstrategie'],
  customer_retention: ['retention', 'churn', 'repeat customers', 'loyalty', 'customer satisfaction', 'win back', 'customer loyalty', 'retention rate', 'الاحتفاظ بالزبائن', 'رضا العملاء', 'ولاء', 'loss of customers', 'rétention', 'fidélisation', 'satisfaction client', 'kundenbindung', 'kundenzufriedenheit', 'kundenverlust'],
  market_positioning: ['positioning', 'differentiator', 'competitive advantage', 'niche', 'market fit', 'unique selling', 'usp', 'positioning strategy', 'تموضع السوق', 'تميّز', 'ميزة تنافسية', 'sector niche', 'positionnement', 'avantage concurrentiel', 'différenciation', 'marktpositionierung', 'wettbewerbsvorteil', 'nische'],
  content_strategy: ['content marketing', 'seo', 'search engine optimization', 'social media marketing', 'blog strategy', 'content calendar', 'organic traffic', 'digital marketing', 'تسويق محتوى', 'سيو', 'تسويق رقمي', 'تواصل اجتماعي', 'marketing de contenu', 'référencement', 'seo', 'marketing digital', 'content-marketing', 'seo', 'digitales marketing'],
  team_management: ['team management', 'project management', 'task management', 'collaboration', 'remote team', 'project tracking', 'task tracking', 'إدارة فريق', 'إدارة مشاريع', 'تعاون', 'تتبع مشاريع', 'gestion d\'équipe', 'gestion de projet', 'collaboration', 'teammanagement', 'projektmanagement', 'aufgabenverwaltung'],
  legal_compliance: ['compliance', 'regulations', 'legal requirements', 'gdpr', 'data privacy', 'terms and conditions', 'privacy policy', 'regulatory', 'امتثال', 'لوائح', 'خصوصية بيانات', '合规', 'conformité', 'réglementation', 'protection des données', 'compliance', 'datenschutz', 'vorschriften'],
  monetization: ['monetize', 'revenue stream', 'pricing model', 'subscription model', 'freemium', 'affiliate', 'ads revenue', 'monetization strategy', 'تدبير أرباح', 'نموذج دخل', 'اشتراك', 'stratégie de monétisation', 'modèle de revenus', 'monetarisierung', 'einnahmemodell', 'preismodell'],
  user_experience: ['ux', 'user experience', 'usability', 'accessibility', 'user friendly', 'intuitive design', 'ui ux', 'responsive design', 'تجربة مستخدم', 'سهولة استخدام', 'تصميم واجهة', 'expérience utilisateur', 'ergonomie', 'convivialité', 'benutzerfreundlichkeit', 'usability', 'barrierefreiheit'],
  analytics_reporting: ['analytics', 'reporting', 'data visualization', 'business intelligence', 'kpi', 'metrics', 'real-time reporting', 'dashboard reporting', 'تحليلات', 'تقارير', 'ذكاء أعمال', 'kpis', 'analytiques', 'reporting', 'visualisation de données', 'analytik', 'berichterstattung', 'geschäftsintelligenz'],
  automation_workflows: ['automate', 'workflow', 'automation', 'zapier', 'n8n', 'trigger', 'cron job', 'scheduled task', 'automated process', 'أتمتة', 'سير عمل', 'مؤقت', 'أتمتة عمليات', 'automatisation', 'flux de travail', 'workflow', 'automatisierung', 'workflow', 'zeitplanung'],
};

const BUSINESS_SERVICE_MAP = {
  clothing_store: ['website', 'ecommerce', 'dashboard', 'crm', 'automation'],
  restaurant: ['website', 'mobile_app', 'dashboard', 'automation', 'crm'],
  clinic: ['website', 'dashboard', 'mobile_app', 'automation', 'crm'],
  real_estate: ['website', 'dashboard', 'crm', 'automation'],
  school: ['website', 'dashboard', 'mobile_app', 'automation', 'crm'],
  gym: ['website', 'mobile_app', 'dashboard', 'crm', 'automation'],
  ecommerce_store: ['ecommerce', 'dashboard', 'crm', 'automation', 'mobile_app'],
  startup: ['website', 'mobile_app', 'dashboard', 'ai_agent', 'automation'],
  freelancer: ['website', 'dashboard', 'crm', 'automation'],
  law_firm: ['website', 'dashboard', 'crm', 'automation'],
  photographer: ['website', 'portfolio', 'crm', 'automation'],
  travel: ['website', 'mobile_app', 'booking_system', 'crm', 'automation'],
  beauty: ['website', 'booking_system', 'crm', 'mobile_app', 'automation'],
  nonprofit: ['website', 'dashboard', 'crm', 'automation'],
  agriculture: ['dashboard', 'website', 'automation', 'crm'],
  construction: ['dashboard', 'website', 'crm', 'automation'],
  automotive: ['website', 'dashboard', 'crm', 'automation', 'mobile_app'],
  content_creator: ['website', 'mobile_app', 'ai_agent', 'automation'],
  consulting: ['website', 'dashboard', 'crm', 'automation'],
  logistics: ['dashboard', 'website', 'mobile_app', 'crm', 'automation'],
  ecommerce_general: ['ecommerce', 'dashboard', 'crm', 'automation'],
  education_platform: ['website', 'mobile_app', 'dashboard', 'ai_agent', 'automation'],
  event_management: ['website', 'booking_system', 'crm', 'mobile_app', 'automation'],
  health_tech: ['mobile_app', 'website', 'dashboard', 'ai_agent', 'automation'],
  fintech: ['mobile_app', 'dashboard', 'payment_gateway', 'ai_agent', 'automation'],
  subscription_box: ['website', 'ecommerce', 'dashboard', 'crm', 'automation'],
  coworking: ['website', 'booking_system', 'dashboard', 'crm', 'automation'],
  media_production: ['website', 'portfolio', 'crm', 'ai_agent', 'automation'],
  saas: ['website', 'mobile_app', 'dashboard', 'ai_agent', 'automation'],
  real_estate_platform: ['website', 'mobile_app', 'booking_system', 'dashboard', 'crm'],
  food_delivery: ['mobile_app', 'website', 'dashboard', 'booking_system', 'automation'],
  personal_brand: ['website', 'portfolio', 'ai_agent', 'crm', 'automation'],
  marketplace: ['ecommerce', 'website', 'dashboard', 'crm', 'mobile_app'],
  iot_hardware: ['mobile_app', 'dashboard', 'website', 'ai_agent', 'automation'],
  online_community: ['website', 'mobile_app', 'ai_agent', 'crm', 'automation'],
  print_on_demand: ['ecommerce', 'website', 'dashboard', 'automation', 'crm'],
  nonprofit_platform: ['website', 'dashboard', 'crm', 'ai_agent', 'automation'],
  booking_service: ['website', 'booking_system', 'mobile_app', 'crm', 'automation'],
  analytics_platform: ['dashboard', 'analytics', 'website', 'ai_agent', 'automation'],
  social_platform: ['mobile_app', 'website', 'ai_agent', 'crm', 'automation'],
};

const PROBLEM_SERVICE_MAP = {
  manual_processes: ['automation', 'dashboard', 'crm', 'erp'],
  no_online_presence: ['website', 'ecommerce', 'mobile_app'],
  no_data_insights: ['dashboard', 'analytics', 'erp'],
  inefficiency: ['automation', 'dashboard', 'ai_agent'],
  no_mobile: ['mobile_app'],
  losing_customers: ['crm', 'automation', 'website', 'ecommerce'],
  payment_issues: ['payment_gateway', 'automation', 'dashboard'],
  scaling: ['dashboard', 'erp', 'automation', 'crm'],
  disorganization: ['dashboard', 'crm', 'erp', 'automation'],
  communication: ['crm', 'automation', 'ai_agent'],
  inventory: ['dashboard', 'erp', 'crm', 'automation'],
  employee_management: ['dashboard', 'erp', 'crm'],
  customer_tracking: ['crm', 'dashboard', 'automation'],
  data_migration: ['automation', 'dashboard', 'erp', 'crm'],
  system_integration: ['automation', 'ai_agent', 'dashboard', 'erp'],
  brand_identity: ['website', 'mobile_app', 'portfolio', 'ecommerce'],
  customer_retention: ['crm', 'automation', 'ai_agent', 'dashboard'],
  market_positioning: ['website', 'ai_agent', 'dashboard', 'crm'],
  content_strategy: ['website', 'ai_agent', 'automation', 'mobile_app'],
  team_management: ['dashboard', 'automation', 'crm', 'erp'],
  legal_compliance: ['dashboard', 'automation', 'crm', 'erp'],
  monetization: ['ecommerce', 'payment_gateway', 'dashboard', 'ai_agent'],
  user_experience: ['website', 'mobile_app', 'ui_ux', 'portfolio'],
  analytics_reporting: ['dashboard', 'analytics', 'erp', 'automation'],
  automation_workflows: ['automation', 'ai_agent', 'dashboard', 'crm'],
};

const SERVICE_DISPLAY_NAMES = {
  website: { en: 'Website', ar: 'موقع إلكتروني', 'ar-LB': 'موقع', 'ar-KH': 'موقع', fr: 'Site Web', de: 'Website' },
  ecommerce: { en: 'E-Commerce Store', ar: 'متجر إلكتروني', 'ar-LB': 'متجر إلكتروني', 'ar-KH': 'متجر إلكتروني', fr: 'Boutique E-Commerce', de: 'E-Commerce-Shop' },
  dashboard: { en: 'Dashboard', ar: 'لوحة تحكم', 'ar-LB': 'داشبورد', 'ar-KH': 'لوحة تحكم', fr: 'Tableau de Bord', de: 'Dashboard' },
  mobile_app: { en: 'Mobile App', ar: 'تطبيق موبايل', 'ar-LB': 'تطبيق موبايل', 'ar-KH': 'تطبيق موبايل', fr: 'Application Mobile', de: 'Mobile App' },
  automation: { en: 'Automation System', ar: 'نظام أتمتة', 'ar-LB': 'نظام أتمتة', 'ar-KH': 'نظام أتمتة', fr: 'Système d\'Automatisation', de: 'Automatisierungssystem' },
  ai_agent: { en: 'AI Agent', ar: 'شات بوت ذكي', 'ar-LB': 'شات بوت', 'ar-KH': 'شات بوت', fr: 'Agent IA', de: 'KI-Assistent' },
  crm: { en: 'CRM System', ar: 'نظام إدارة العملاء', 'ar-LB': 'سيستم CRM', 'ar-KH': 'نظام إدارة العملاء', fr: 'Système CRM', de: 'CRM-System' },
  erp: { en: 'ERP System', ar: 'نظام إدارة المؤسسات', 'ar-LB': 'سيستم ERP', 'ar-KH': 'نظام إدارة المؤسسات', fr: 'Système ERP', de: 'ERP-System' },
  analytics: { en: 'Analytics Dashboard', ar: 'لوحة تحليلات', 'ar-LB': 'داشبورد تحليلات', 'ar-KH': 'لوحة تحليلات', fr: 'Dashboard Analytique', de: 'Analyse-Dashboard' },
  booking_system: { en: 'Booking System', ar: 'نظام حجز', 'ar-LB': 'سيستم حجز', 'ar-KH': 'نظام حجز', fr: 'Système de Réservation', de: 'Buchungssystem' },
  payment_gateway: { en: 'Payment Integration', ar: 'بوابة دفع', 'ar-LB': 'بوابة دفع', 'ar-KH': 'بوابة دفع', fr: 'Passerelle de Paiement', de: 'Zahlungsintegration' },
  portfolio: { en: 'Portfolio Website', ar: 'موقع بورتفوليو', 'ar-LB': 'بورتفوليو', 'ar-KH': 'بورتفوليو', fr: 'Site Portfolio', de: 'Portfolio-Website' },
  ui_ux: { en: 'UI/UX Design', ar: 'تصميم واجهة', 'ar-LB': 'تصميم UI/UX', 'ar-KH': 'تصميم واجهة', fr: 'Design UI/UX', de: 'UI/UX Design' },
};

// ---- Extract specific details from user text for personalized analysis ----
function extractDetails(text) {
  const details = { name: null, location: null, teamSize: null, goals: [], currentTools: [], painPoints: [], timeline: null };

  const nameMatch = text.match(/(?:my (?:business|company|shop|brand|startup|project|restaurant|clinic|academy|studio) (?:is |called |named ))["']?([A-Z][^"',.\n]{2,40})["']?/i);
  if (nameMatch) details.name = nameMatch[1].trim();

  const locationMatch = text.match(/(?:in|based in|located in|from)\s+(?:the\s+)?([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/);
  if (locationMatch) details.location = locationMatch[1].trim();

  const teamMatch = text.match(/(?:team|staff|employees?|workers?)\s+(?:of\s+)?(\d{1,4})|(?:\d{1,4})\s+(?:team|staff|employees?|workers?)/i);
  if (teamMatch) details.teamSize = parseInt(teamMatch[1] || teamMatch[0]);

  const goalPatterns = /(?:i want to|i need to|my goal is|i'm trying to|i aim to|looking to|hoping to|plan to|want to)\s+([^.;!\n]{5,80})/gi;
  let goalMatch;
  while ((goalMatch = goalPatterns.exec(text)) !== null) {
    details.goals.push(goalMatch[1].trim());
  }

  const toolPatterns = /(?:using|use|have|with|via)\s+(excel|google sheets?|whatsapp|wordpress|shopify|wix|salesforce|hubspot|quickbooks?|trello|notion|airtable|slack|stripe|paypal|instagram|facebook|csv|paper|pen)/gi;
  let toolMatch;
  while ((toolMatch = toolPatterns.exec(text)) !== null) {
    details.currentTools.push(toolMatch[1].trim());
  }

  const painPatterns = /(?:problem|issue|struggle|challenge|frustrat|stuck|confus|losing|wasting|slow|messy|chaotic|disorganized|no system|no structure|don't know|not sure|overwhelmed|need help|lack|missing)\s+[^.;!\n]{5,60}/gi;
  let painMatch;
  while ((painMatch = painPatterns.exec(text)) !== null) {
    details.painPoints.push(painMatch[0].trim());
  }

  const timelineMatch = text.match(/(?:by|within|in|before|deadline)\s+(next\s+(?:month|week|quarter|year)|\d+\s+(?:days?|weeks?|months?)|asap|end of (?:month|year|quarter))/i);
  if (timelineMatch) details.timeline = timelineMatch[0].trim();

  return details;
}

// ---- Generate clarifying questions for short messages ----
function generateClarifyingQuestions(langKey) {
  const questions = {
    en: "I'd love to help you find the right digital solution! 💡\n\nTo give you the best recommendation, could you tell me a bit more?\n\n1. **What type of business or project do you have?** (e.g., restaurant, online store, clinic, startup...)\n2. **What's your biggest challenge right now?** (e.g., losing customers, manual processes, no website...)\n3. **What would you like to achieve?** (e.g., more sales, better organization, go online...)\n\nThe more you share, the better I can tailor my recommendations for you!",
    ar: "يسعدني أساعدك تلاقي الحل الرقمي المناسب! 💡\n\nعشان أعطيك أفضل توصية، ممكن تحكيلي شوي عن حالك؟\n\n1. **شو نوع البزنس أو المشروع يلي عندك؟** (مطعم، متجر إلكتروني، عيادة، ستارت أب...)\n2. **شو أكبر تحدّيواجهك هلّق؟** (خسارة زباين، شغل يدوي، ما في موقع...)\n3. **شو حاب تحققه؟** (مبيعات أكثر، تنظيم أحسن، تواجد أونلاين...)\n\nكل ما شاركتني أكثر، قدرت أساعدك بشكل أدق!",
    'ar-LB': "مساعدك تلاقي الحل الرقمي المناسب! 💡\n\nعشان أعطيك أحسن توصية، ممكن تحكيلي شوي عن حالك؟\n\n1. **شو نوع البزنس يلي عندك؟** (مطعم، متجر، عيادة، ستارت أب...)\n2. **شو أكبر تحدّيواجهك هلّق؟** (خسارة زباين، شغل يدوي، ما في موقع...)\n3. **شو حاب تحققه؟** (مبيعات أكثر، تنظيم أحسن، تواجد أونلاين...)\n\nكل ما شاركتني أكثر، قدرت أساعدك!",
    'ar-KH': "أساعدك تلاقي الحل الرقمي المناسب! 💡\n\nعشان أعطيك أفضل توصية، ممكن تحكيلي شي عن حالك؟\n\n1. **شو نوع البزنس يلي عندك؟** (مطعم، متجر، عيادة، ستارت أب...)\n2. **شو أكبر تحدّيواجهك؟** (خسارة زباين، شغل يدوي، ما في موقع...)\n3. **شو تبي تحققه؟** (مبيعات أكثر، تنظيم أحسن، تواجد أونلاين...)\n\nكل ما شاركتني أكثر، أقدر أساعدك!",
    fr: "J'adorerais vous aider à trouver la bonne solution numérique ! 💡\n\nPour vous donner la meilleure recommandation, pourriez-vous m'en dire un peu plus ?\n\n1. **Quel type d'entreprise ou de projet avez-vous ?** (restaurant, boutique en ligne, clinique, startup...)\n2. **Quel est votre plus grand défi en ce moment ?** (perte de clients, processus manuels, pas de site...)\n3. **Que souhaitez-vous accomplir ?** (plus de ventes, meilleure organisation, présence en ligne...)\n\nPlus vous partagez, mieux je peux personnaliser mes recommandations !",
    de: "Ich helfe Ihnen gerne, die richtige digitale Lösung zu finden! 💡\n\nUm Ihnen die beste Empfehlung zu geben, könnten Sie mir etwas mehr erzählen?\n\n1. **Was für ein Unternehmen oder Projekt haben Sie?** (Restaurant, Online-Shop, Klinik, Startup...)\n2. **Was ist Ihre größte Herausforderung gerade?** (Kundenverlust, manuelle Prozesse, keine Website...)\n\n3. **Was möchten Sie erreichen?** (mehr Umsatz, bessere Organisation, online werden...)\n\nJe mehr Sie teilen, desto besser kann ich meine Empfehlungen anpassen!",
  };
  return questions[langKey] || questions.en;
}

// ---- Generate detailed analysis for long messages ----
function generateDetailedAnalysis(details, bizNames, probNames, svcs, text, langKey) {
  const hasDetails = details.name || details.location || details.teamSize || details.goals.length > 0 || details.currentTools.length > 0;

  const templates = {
    en: () => {
      let msg = "I've analyzed your description carefully. Here's what I understand:\n\n";
      if (details.name || bizNames.length > 0) {
        msg += `🏢 **Your Business**: ${details.name ? details.name + ' — ' : ''}${bizNames[0] || 'Digital Business'}`;
        if (bizNames.length > 1) msg += ` (also: ${bizNames.slice(1).join(', ')})`;
        if (details.location) msg += ` | 📍 ${details.location}`;
        if (details.teamSize) msg += ` | 👥 Team of ${details.teamSize}`;
        msg += '\n';
      }
      if (details.goals.length > 0) {
        msg += `🎯 **Your Goals**:\n`;
        details.goals.slice(0, 3).forEach(g => { msg += `   • ${g.charAt(0).toUpperCase() + g.slice(1)}\n`; });
      }
      if (details.currentTools.length > 0) {
        msg += `🔧 **Current Tools**: ${details.currentTools.join(', ')}\n`;
      }
      if (probNames.length > 0) {
        msg += `⚠️ **Key Challenges**: ${probNames.join(', ')}\n`;
      }
      if (details.timeline) {
        msg += `⏰ **Timeline**: ${details.timeline}\n`;
      }
      msg += `\n---\n\n**Recommended Digital Roadmap:**\n\n`;
      svcs.forEach((s, i) => {
        const reasons = {
          'Website': 'Your online storefront — the first impression for potential customers',
          'E-Commerce Store': 'Sell your products/services online and reach a wider audience',
          'Dashboard': 'Real-time visibility into your numbers, performance, and key metrics',
          'Mobile App': 'Be in your customers\' pocket — direct engagement and loyalty',
          'Automation System': 'Eliminate repetitive tasks and save hours every week',
          'AI Agent': '24/7 intelligent assistant to handle customer inquiries instantly',
          'CRM System': 'Track every customer interaction and never lose a lead again',
          'ERP System': 'Unified system to manage inventory, finances, and operations',
          'Analytics Dashboard': 'Data-driven decisions with visual reports and KPIs',
          'Booking System': 'Let customers book appointments/services online, 24/7',
          'Payment Integration': 'Accept payments online — fast, secure, and seamless',
          'Portfolio Website': 'Showcase your work and attract premium clients',
          'UI/UX Design': 'Beautiful, intuitive interfaces your users will love',
        };
        const reason = reasons[s] || 'Tailored to your specific needs';
        msg += `${i + 1}. **${s}** — ${reason}\n`;
      });
      msg += `\nThis combination is specifically designed for your situation. ${details.name ? details.name + ' will ' : 'Your business will '}benefit from streamlined operations, better customer experience, and scalable growth.\n\nWould you like to discuss this with Kathy? She can give you a detailed, tailored quote.`;
      return msg;
    },
    ar: () => {
      let msg = "حلّلت وصفك بعناية. هذا يلي فهمته:\n\n";
      if (details.name || bizNames.length > 0) {
        msg += `🏢 **بزنسك**: ${details.name ? details.name + ' — ' : ''}${bizNames[0] || 'بزنس رقمي'}`;
        if (bizNames.length > 1) msg += ` (مرتبط أيضاً بـ ${bizNames.slice(1).join(', ')})`;
        if (details.location) msg += ` | 📍 ${details.location}`;
        if (details.teamSize) msg += ` | 👥 فريق من ${details.teamSize}`;
        msg += '\n';
      }
      if (details.goals.length > 0) {
        msg += `🎯 **أهدافك**:\n`;
        details.goals.slice(0, 3).forEach(g => { msg += `   • ${g}\n`; });
      }
      if (details.currentTools.length > 0) {
        msg += `🔧 **الأدوات الحالية**: ${details.currentTools.join(', ')}\n`;
      }
      if (probNames.length > 0) {
        msg += `⚠️ **التحديات الرئيسية**: ${probNames.join(', ')}\n`;
      }
      msg += `\n---\n\n**خطة الحلول الرقمية المقترحة:**\n\n`;
      svcs.forEach((s, i) => { msg += `${i + 1}. **${s}**\n`; });
      msg += `\nهذا المزيج مصمم خصيصاً لحالتك. رح يساعدك تحسّن عملياتك وتوفّر وقتك وتنمّي بزنسك.\n\nتحب تناقش هالموضوع مع Kathy؟ تعطيك عرض سعر مفصّل ومناسب لحالتك.`;
      return msg;
    },
    'ar-LB': () => {
      let msg = "حلّلت وصفك بعناية. هيدا يلي فهمته:\n\n";
      if (details.name || bizNames.length > 0) {
        msg += `🏢 **بزنسك**: ${details.name ? details.name + ' — ' : ''}${bizNames[0] || 'بزنس رقمي'}`;
        if (bizNames.length > 1) msg += ` (مرتبط كمان بـ ${bizNames.slice(1).join(', ')})`;
        if (details.location) msg += ` | 📍 ${details.location}`;
        if (details.teamSize) msg += ` | 👥 فريق من ${details.teamSize}`;
        msg += '\n';
      }
      if (details.goals.length > 0) {
        msg += `🎯 **أهدافك**:\n`;
        details.goals.slice(0, 3).forEach(g => { msg += `   • ${g}\n`; });
      }
      if (details.currentTools.length > 0) {
        msg += `🔧 **الأدوات يلي بتستعملها**: ${details.currentTools.join(', ')}\n`;
      }
      if (probNames.length > 0) {
        msg += `⚠️ **التحديات الرئيسية**: ${probNames.join(', ')}\n`;
      }
      msg += `\n---\n\n**خطّة الحلول الرقمية المقترحة:**\n\n`;
      svcs.forEach((s, i) => { msg += `${i + 1}. **${s}**\n`; });
      msg += `\nهالمزيج مصمم خصيصاً لحالتك. رح يساعدك تحسّن شغلك وتوفّر وقتك وتنمّي بزنسك.\n\nبدك تناقش هالموضوع مع Kathy؟ تعطيك عرض سعر مفصّل ومناسب لحالتك.`;
      return msg;
    },
    'ar-KH': () => {
      let msg = "حلّلت وصفك بعناية. هذا يلي فهمته:\n\n";
      if (details.name || bizNames.length > 0) {
        msg += `🏢 **بزنسك**: ${details.name ? details.name + ' — ' : ''}${bizNames[0] || 'بزنس رقمي'}`;
        if (bizNames.length > 1) msg += ` (مرتبط بعد بـ ${bizNames.slice(1).join(', ')})`;
        if (details.location) msg += ` | 📍 ${details.location}`;
        if (details.teamSize) msg += ` | 👥 فريق من ${details.teamSize}`;
        msg += '\n';
      }
      if (details.goals.length > 0) {
        msg += `🎯 **أهدافك**:\n`;
        details.goals.slice(0, 3).forEach(g => { msg += `   • ${g}\n`; });
      }
      if (details.currentTools.length > 0) {
        msg += `🔧 **الأدوات الحالية**: ${details.currentTools.join(', ')}\n`;
      }
      if (probNames.length > 0) {
        msg += `⚠️ **التحديات الرئيسية**: ${probNames.join(', ')}\n`;
      }
      msg += `\n---\n\n**خطّة الحلول الرقمية المقترحة:**\n\n`;
      svcs.forEach((s, i) => { msg += `${i + 1}. **${s}**\n`; });
      msg += `\nهالمزيج مصمم خصيصاً لحالتك. بيساعدك تحسّن شغلك وتوفّر وقتك وتنمّي شغلك.\n\nتبي تناقش هالموضوع مع Kathy؟ تعطيك عرض سعر مفصّل.`;
      return msg;
    },
    fr: () => {
      let msg = "J'ai analysé votre description en détail. Voici ce que j'ai compris :\n\n";
      if (details.name || bizNames.length > 0) {
        msg += `🏢 **Votre Entreprise** : ${details.name ? details.name + ' — ' : ''}${bizNames[0] || 'Entreprise Numérique'}`;
        if (details.location) msg += ` | 📍 ${details.location}`;
        if (details.teamSize) msg += ` | 👥 Équipe de ${details.teamSize}`;
        msg += '\n';
      }
      if (details.goals.length > 0) {
        msg += `🎯 **Vos Objectifs** :\n`;
        details.goals.slice(0, 3).forEach(g => { msg += `   • ${g}\n`; });
      }
      if (probNames.length > 0) {
        msg += `⚠️ **Défis Principaux** : ${probNames.join(', ')}\n`;
      }
      msg += `\n---\n\n**Feuille de Route Numérique Recommandée :**\n\n`;
      svcs.forEach((s, i) => { msg += `${i + 1}. **${s}**\n`; });
      msg += `\nCette combinaison est spécialement conçue pour votre situation.\n\nSouhaitez-en discuter avec Kathy ? Elle pourra vous fournir un devis détaillé et personnalisé.`;
      return msg;
    },
    de: () => {
      let msg = "Ich habe Ihre Beschreibung sorgfältig analysiert. Hier ist mein Verständnis:\n\n";
      if (details.name || bizNames.length > 0) {
        msg += `🏢 **Ihr Unternehmen**: ${details.name ? details.name + ' — ' : ''}${bizNames[0] || 'Digitales Unternehmen'}`;
        if (details.location) msg += ` | 📍 ${details.location}`;
        if (details.teamSize) msg += ` | 👥 Team von ${details.teamSize}`;
        msg += '\n';
      }
      if (details.goals.length > 0) {
        msg += `🎯 **Ihre Ziele**:\n`;
        details.goals.slice(0, 3).forEach(g => { msg += `   • ${g}\n`; });
      }
      if (probNames.length > 0) {
        msg += `⚠️ **Herausforderungen**: ${probNames.join(', ')}\n`;
      }
      msg += `\n---\n\n**Empfohlener Digitaler Fahrplan:**\n\n`;
      svcs.forEach((s, i) => { msg += `${i + 1}. **${s}**\n`; });
      msg += `\nDiese Kombination ist speziell auf Ihre Situation zugeschnitten.\n\nMöchten Sie dies mit Kathy besprechen? Sie kann Ihnen ein detailliertes, maßgeschneidertes Angebot erstellen.`;
      return msg;
    },
  };

  return (templates[langKey] || templates.en)();
}

function consultationEngine(text, lang) {
  const lower = (text || '').toLowerCase();
  const langKey = (['en', 'ar', 'ar-LB', 'ar-KH', 'fr', 'de'].includes(lang)) ? lang : 'en';
  const wordCount = (text || '').trim().split(/\s+/).filter(w => w.length > 0).length;
  const isLongMessage = wordCount >= 20;

  const detectedBusinesses = [];
  for (const [type, keywords] of Object.entries(BUSINESS_KEYWORDS)) {
    for (const kw of keywords) {
      if (lower.includes(kw.toLowerCase())) {
        if (!detectedBusinesses.includes(type)) detectedBusinesses.push(type);
        break;
      }
    }
  }

  const detectedProblems = [];
  for (const [problem, keywords] of Object.entries(PROBLEM_KEYWORDS)) {
    for (const kw of keywords) {
      if (lower.includes(kw.toLowerCase())) {
        if (!detectedProblems.includes(problem)) detectedProblems.push(problem);
        break;
      }
    }
  }

  const suggestedServices = new Set();
  detectedBusinesses.forEach(biz => {
    (BUSINESS_SERVICE_MAP[biz] || []).forEach(s => suggestedServices.add(s));
  });
  detectedProblems.forEach(prob => {
    (PROBLEM_SERVICE_MAP[prob] || []).forEach(s => suggestedServices.add(s));
  });

  const serviceList = [...suggestedServices].map(s => SERVICE_DISPLAY_NAMES[s]?.[langKey] || SERVICE_DISPLAY_NAMES[s]?.en || s);

  const businessNames = detectedBusinesses.map(b => {
    const nameMap = {
      clothing_store: { en: 'Clothing/Fashion Store', ar: 'متجر ملابس/أزياء', 'ar-LB': 'متجر ملابس', 'ar-KH': 'متجر ملابس', fr: 'Boutique de Mode', de: 'Modegeschäft' },
      restaurant: { en: 'Restaurant/Cafe', ar: 'مطعم/كافيه', 'ar-LB': 'مطعم/كافيه', 'ar-KH': 'مطعم/كافيه', fr: 'Restaurant/Café', de: 'Restaurant/Café' },
      clinic: { en: 'Medical Clinic/Healthcare', ar: 'عيادة/رعاية صحية', 'ar-LB': 'عيادة', 'ar-KH': 'عيادة', fr: 'Clinique/Médical', de: 'Klinik/Gesundheitswesen' },
      real_estate: { en: 'Real Estate Business', ar: 'شركة عقارات', 'ar-LB': 'عقارات', 'ar-KH': 'عقارات', fr: 'Immobilier', de: 'Immobilien' },
      school: { en: 'School/Academy/Education', ar: 'مدرسة/أكاديمية', 'ar-LB': 'مدرسة/أكاديمية', 'ar-KH': 'مدرسة/أكاديمية', fr: 'École/Académie', de: 'Schule/Akademie' },
      gym: { en: 'Gym/Fitness Center', ar: 'صالة رياضية', 'ar-LB': 'صالة رياضة', 'ar-KH': 'صالة رياضة', fr: 'Salle de Sport', de: 'Fitnessstudio' },
      ecommerce_store: { en: 'Online Store', ar: 'متجر إلكتروني', 'ar-LB': 'متجر إلكتروني', 'ar-KH': 'متجر إلكتروني', fr: 'Boutique en Ligne', de: 'Online-Shop' },
      startup: { en: 'Startup/Tech Business', ar: 'شركة ناشئة', 'ar-LB': 'ستارت أب', 'ar-KH': 'شركة ناشئة', fr: 'Startup', de: 'Startup' },
      freelancer: { en: 'Freelancer/Self-Employed', ar: 'مستقل/فريلانسر', 'ar-LB': 'فريلانسر', 'ar-KH': 'فريلانسر', fr: 'Freelance', de: 'Freelancer' },
      law_firm: { en: 'Law Firm/Legal Practice', ar: 'مكتب محاماة', 'ar-LB': 'مكتب محاماة', 'ar-KH': 'مكتب محاماة', fr: 'Cabinet d\'Avocat', de: 'Anwaltskanzlei' },
      photographer: { en: 'Photography Studio', ar: 'ستوديو تصوير', 'ar-LB': 'ستوديو تصوير', 'ar-KH': 'ستوديو تصوير', fr: 'Studio Photo', de: 'Fotostudio' },
      travel: { en: 'Travel/Tourism Business', ar: 'شركة سياحة', 'ar-LB': 'سياحة', 'ar-KH': 'سياحة', fr: 'Tourisme/Voyage', de: 'Reise/Tourismus' },
      beauty: { en: 'Beauty Salon/Spa', ar: 'صالون جمال', 'ar-LB': 'صالون جمال', 'ar-KH': 'صالون جمال', fr: 'Salon de Beauté', de: 'Beauty-Salon' },
      nonprofit: { en: 'Nonprofit/Charity Organization', ar: 'جمعية خيرية', 'ar-LB': 'جمعية خيرية', 'ar-KH': 'جمعية خيرية', fr: 'Association/ONG', de: 'Gemeinnützige Organisation' },
      agriculture: { en: 'Agriculture/Farm Business', ar: 'زراعة/مزرعة', 'ar-LB': 'زراعة', 'ar-KH': 'زراعة', fr: 'Agriculture/Ferme', de: 'Landwirtschaft/Betrieb' },
      construction: { en: 'Construction/Contracting Company', ar: 'شركة مقاولات', 'ar-LB': 'مقاولات', 'ar-KH': 'مقاولات', fr: 'Construction/Entreprise', de: 'Bauunternehmen' },
      automotive: { en: 'Automotive/Car Business', ar: 'نشاط متعلق بالسيارات', 'ar-LB': 'سيارات', 'ar-KH': 'سيارات', fr: 'Automobile', de: 'Automobil' },
      content_creator: { en: 'Content Creator/Podcaster', ar: 'صانع محتوى/بودكاستر', 'ar-LB': 'بودكاستر', 'ar-KH': 'صانع محتوى', fr: 'Créateur de Contenu', de: 'Content-Creator' },
      consulting: { en: 'Consulting/Advisory Business', ar: 'استشارات أعمال', 'ar-LB': 'استشارات', 'ar-KH': 'استشارات', fr: 'Conseil/Consulting', de: 'Unternehmensberatung' },
      logistics: { en: 'Logistics/Shipping/Delivery', ar: 'لوجستيات/شحن/توصيل', 'ar-LB': 'لوجستيات', 'ar-KH': 'لوجستيات', fr: 'Logistique/Livraison', de: 'Logistik/Versand' },
      ecommerce_general: { en: 'E-Commerce Business', ar: 'تجارة إلكترونية', 'ar-LB': 'تجارة إلكترونية', 'ar-KH': 'تجارة إلكترونية', fr: 'E-Commerce', de: 'E-Commerce' },
      education_platform: { en: 'Education/Learning Platform', ar: 'منصة تعليمية', 'ar-LB': 'منصة تعليمية', 'ar-KH': 'منصة تعليمية', fr: 'Plateforme Éducative', de: 'Bildungsplattform' },
      event_management: { en: 'Event Management', ar: 'إدارة فعاليات', 'ar-LB': 'تنظيم فعاليات', 'ar-KH': 'إدارة فعاليات', fr: 'Gestion d\'Événements', de: 'Veranstaltungsmanagement' },
      health_tech: { en: 'Health Tech / Telemedicine', ar: 'تقنية صحية / طب عن بُعد', 'ar-LB': 'طب أونلاين', 'ar-KH': 'تقنية صحية', fr: 'Health Tech / Télémédicine', de: 'Gesundheitstechnologie' },
      fintech: { en: 'Fintech / Digital Payments', ar: 'تقنية مالية / دفع رقمي', 'ar-LB': 'تقنية مالية', 'ar-KH': 'تقنية مالية', fr: 'Fintech / Paiement Numérique', de: 'Finanztechnologie' },
      subscription_box: { en: 'Subscription Box Service', ar: 'خدمة صندوق اشتراك', 'ar-LB': 'صندوق اشتراك', 'ar-KH': 'صندوق اشتراك', fr: 'Service Box d\'Abonnement', de: 'Abo-Box-Service' },
      coworking: { en: 'Coworking / Shared Space', ar: 'مساحة عمل مشتركة', 'ar-LB': 'مكتب مشترك', 'ar-KH': 'مساحة مشتركة', fr: 'Espace de Coworking', de: 'Coworking-Space' },
      media_production: { en: 'Media / Video Production', ar: 'إنتاج إعلامي / فيديو', 'ar-LB': 'إنتاج', 'ar-KH': 'إنتاج إعلامي', fr: 'Production Média/Vidéo', de: 'Medien-/Videoproduktion' },
      saas: { en: 'SaaS / Cloud Software', ar: 'برمجيات سحابية SaaS', 'ar-LB': 'SaaS', 'ar-KH': 'برمجيات سحابية', fr: 'SaaS / Logiciel Cloud', de: 'SaaS / Cloud-Software' },
      real_estate_platform: { en: 'Real Estate Platform', ar: 'منصة عقارات', 'ar-LB': 'منصة عقارات', 'ar-KH': 'منصة عقارات', fr: 'Plateforme Immobilière', de: 'Immobilienplattform' },
      food_delivery: { en: 'Food Delivery / Cloud Kitchen', ar: 'توصيل أكل / مطبخ سحابي', 'ar-LB': 'توصيل أكل', 'ar-KH': 'توصيل أكل', fr: 'Livraison de Repas', de: 'Essenslieferung' },
      personal_brand: { en: 'Personal Brand / Influencer', ar: 'براند شخصي / مؤثر', 'ar-LB': 'براند شخصي', 'ar-KH': 'براند شخصي', fr: 'Marque Personnelle', de: 'Persönliche Marke' },
      marketplace: { en: 'Marketplace / Multi-Vendor Platform', ar: 'سوق إلكتروني', 'ar-LB': 'marketplace', 'ar-KH': 'سوق إلكتروني', fr: 'Place de Marché', de: 'Marktplattform' },
      iot_hardware: { en: 'IoT / Smart Devices', ar: 'أجهزة ذكية / إنترنت الأشياء', 'ar-LB': 'أجهزة ذكية', 'ar-KH': 'أجهزة ذكية', fr: 'IoT / Objets Connectés', de: 'IoT / Smart Devices' },
      online_community: { en: 'Online Community / Membership', ar: 'مجتمع أونلاين / عضوية', 'ar-LB': 'مجتمع أونلاين', 'ar-KH': 'مجتمع أونلاين', fr: 'Communauté en Ligne', de: 'Online-Gemeinschaft' },
      print_on_demand: { en: 'Print on Demand', ar: 'طباعة عند الطلب', 'ar-LB': 'طباعة عند الطلب', 'ar-KH': 'طباعة عند الطلب', fr: 'Impression à la Demande', de: 'Print-on-Demand' },
      nonprofit_platform: { en: 'Nonprofit / Donation Platform', ar: 'منصة تبرعات / جمعية', 'ar-LB': 'جمعية خيرية', 'ar-KH': 'جمعية خيرية', fr: 'Plateforme de Dons', de: 'Spendenplattform' },
      booking_service: { en: 'Booking / Appointment Service', ar: 'خدمة حجز مواعيد', 'ar-LB': 'حجز مواعيد', 'ar-KH': 'حجز مواعيد', fr: 'Service de Réservation', de: 'Buchungsservice' },
      analytics_platform: { en: 'Analytics / BI Platform', ar: 'منصة تحليلات / ذكاء أعمال', 'ar-LB': 'تحليلات', 'ar-KH': 'تحليلات', fr: 'Plateforme Analytique', de: 'Analyseplattform' },
      social_platform: { en: 'Social Platform / Network', ar: 'منصة تواصل اجتماعي', 'ar-LB': 'سوشيال ميديا', 'ar-KH': 'منصة تواصل', fr: 'Plateforme Sociale', de: 'Soziale Plattform' },
    };
    return nameMap[b]?.[langKey] || nameMap[b]?.en || b;
  });

  const problemNames = detectedProblems.map(p => {
    const nameMap = {
      manual_processes: { en: 'Manual Processes', ar: 'عمليات يدوية', 'ar-LB': 'شغل يدوي', 'ar-KH': 'عمليات يدوية', fr: 'Processus Manuels', de: 'Manuelle Prozesse' },
      no_online_presence: { en: 'No Online Presence', ar: 'غياب الحضور الإلكتروني', 'ar-LB': 'ما في موقع', 'ar-KH': 'ما في حضور أونلاين', fr: 'Pas de Présence en Ligne', de: 'Keine Online-Präsenz' },
      no_data_insights: { en: 'No Data/Reports', ar: 'غياب البيانات والتقارير', 'ar-LB': 'ما في تقارير', 'ar-KH': 'ما في بيانات', fr: 'Pas de Données/Rapports', de: 'Keine Daten/Berichte' },
      inefficiency: { en: 'Slow/Inefficient Processes', ar: 'عمليات بطيئة', 'ar-LB': 'شغل بطيء', 'ar-KH': 'عمليات بطيئة', fr: 'Processus Lents', de: 'Langsame Prozesse' },
      no_mobile: { en: 'Needs Mobile App', ar: 'يحتاج تطبيق موبايل', 'ar-LB': 'بدو تطبيق', 'ar-KH': 'يحتاج تطبيق', fr: 'Besoin d\'App Mobile', de: 'Benötigt Mobile App' },
      losing_customers: { en: 'Losing Customers', ar: 'خسارة عملاء', 'ar-LB': 'زباين ضايعين', 'ar-KH': 'خسارة عملاء', fr: 'Perte de Clients', de: 'Kundenverlust' },
      payment_issues: { en: 'Payment/Billing Issues', ar: 'مشاكل الدفع والفواتير', 'ar-LB': 'مشاكل دفع', 'ar-KH': 'مشاكل دفع', fr: 'Problèmes de Paiement', de: 'Zahlungsprobleme' },
      scaling: { en: 'Growing/Scaling Business', ar: 'نمو وتوسع', 'ar-LB': 'نمو', 'ar-KH': 'نمو', fr: 'Croissance/Expansion', de: 'Wachstum/Skalierung' },
      disorganization: { en: 'Disorganized Operations', ar: 'عمليات غير منظمة', 'ar-LB': 'فوضى', 'ar-KH': 'عمليات غير منظمة', fr: 'Opérations Désorganisées', de: 'Unorganisierte Abläufe' },
      communication: { en: 'Communication/Follow-up Gaps', ar: 'فجوات التواصل والمتابعة', 'ar-LB': 'مشاكل تواصل', 'ar-KH': 'فجوات تواصل', fr: 'Problèmes de Communication', de: 'Kommunikationslücken' },
      inventory: { en: 'Inventory Management Issues', ar: 'مشاكل إدارة المخزون', 'ar-LB': 'مشاكل بضاعة', 'ar-KH': 'مشاكل مخزون', fr: 'Gestion d\'Inventaire', de: 'Bestandsprobleme' },
      employee_management: { en: 'Employee/Staff Management', ar: 'إدارة الموظفين', 'ar-LB': 'إدارة موظفين', 'ar-KH': 'إدارة موظفين', fr: 'Gestion du Personnel', de: 'Mitarbeiterverwaltung' },
      customer_tracking: { en: 'Customer Tracking/CRM Needs', ar: 'تتبع العملاء', 'ar-LB': 'متابعة زباين', 'ar-KH': 'متابعة عملاء', fr: 'Suivi Clients', de: 'Kundenverfolgung' },
      data_migration: { en: 'Data Migration', ar: 'ترحيل بيانات', 'ar-LB': 'نقل بيانات', 'ar-KH': 'ترحيل بيانات', fr: 'Migration de Données', de: 'Datenmigration' },
      system_integration: { en: 'System Integration', ar: 'تكامل الأنظمة', 'ar-LB': 'ربط أنظمة', 'ar-KH': 'تكامل الأنظمة', fr: 'Intégration Système', de: 'Systemintegration' },
      brand_identity: { en: 'Brand Identity', ar: 'هوية بصرية', 'ar-LB': 'هوية بصرية', 'ar-KH': 'هوية بصرية', fr: 'Identité Visuelle', de: 'Markenidentität' },
      customer_retention: { en: 'Customer Retention', ar: 'الاحتفاظ بالزبائن', 'ar-LB': 'احتفاظ بالزباين', 'ar-KH': 'احتفاظ بالعملاء', fr: 'Rétention Clients', de: 'Kundenbindung' },
      market_positioning: { en: 'Market Positioning', ar: 'تموضع السوق', 'ar-LB': 'تموضع السوق', 'ar-KH': 'تموضع السوق', fr: 'Positionnement Marché', de: 'Marktpositionierung' },
      content_strategy: { en: 'Content & Digital Marketing', ar: 'تسويق محتوى ورقمي', 'ar-LB': 'content marketing', 'ar-KH': 'تسويق رقمي', fr: 'Content & Marketing Digital', de: 'Content & Digitales Marketing' },
      team_management: { en: 'Team/Project Management', ar: 'إدارة فريق ومشاريع', 'ar-LB': 'إدارة شغل', 'ar-KH': 'إدارة فريق', fr: 'Gestion d\'Équipe/Projet', de: 'Team-/Projektmanagement' },
      legal_compliance: { en: 'Legal/Compliance', ar: 'امتثال وقانوني', 'ar-LB': 'قانوني', 'ar-KH': 'امتثال', fr: 'Juridique/Conformité', de: 'Compliance/Rechtlich' },
      monetization: { en: 'Monetization Strategy', ar: 'استراتيجية تحقيق أرباح', 'ar-LB': 'ربح من البزنس', 'ar-KH': 'استراتيجية أرباح', fr: 'Stratégie de Monétisation', de: 'Monetarisierungsstrategie' },
      user_experience: { en: 'User Experience (UX)', ar: 'تجربة مستخدم', 'ar-LB': 'تجربة مستخدم', 'ar-KH': 'تجربة مستخدم', fr: 'Expérience Utilisateur', de: 'Benutzerfreundlichkeit' },
      analytics_reporting: { en: 'Analytics & Reporting', ar: 'تحليلات وتقارير', 'ar-LB': 'تحليلات', 'ar-KH': 'تحليلات وتقارير', fr: 'Analytiques & Reporting', de: 'Analytik & Berichterstattung' },
      automation_workflows: { en: 'Workflow Automation', ar: 'أتمتة سير العمل', 'ar-LB': 'أتمتة شغل', 'ar-KH': 'أتمتة شغل', fr: 'Automatisation de Flux', de: 'Workflow-Automatisierung' },
    };
    return nameMap[p]?.[langKey] || nameMap[p]?.en || p;
  });

  // Extract specific details from long messages
  const details = extractDetails(text);

  // For short messages with no detection, ask clarifying questions
  if (!isLongMessage && detectedBusinesses.length === 0 && detectedProblems.length === 0) {
    return {
      businessTypes: [],
      problems: [],
      services: [],
      serviceNames: [],
      analysis: generateClarifyingQuestions(langKey),
      priority: 'medium',
      needsMoreInfo: true,
    };
  }

  // For long messages, generate detailed personalized analysis
  if (isLongMessage) {
    return {
      businessTypes: detectedBusinesses,
      problems: detectedProblems,
      services: [...suggestedServices],
      serviceNames: serviceList,
      analysis: generateDetailedAnalysis(details, businessNames, problemNames, serviceList, text, langKey),
      priority: detectedProblems.length > 0 ? 'high' : 'medium',
      needsMoreInfo: false,
    };
  }

  // Short message with some detection — use original template
  const analysisReplies = {
    en: (biz, probs, svcs) => {
      let msg = '';
      if (biz.length > 0) msg += `I can see you're running a **${biz[0]}** business`;
      if (biz.length > 1) msg += ` (also related to ${biz.slice(1).join(', ')})`;
      msg += '. ';
      if (probs.length > 0) {
        msg += `I noticed you may be facing challenges with **${probs[0]}**`;
        if (probs.length > 1) msg += ` and **${probs.slice(1).join('**, **')}**`;
        msg += '. ';
      }
      msg += '\n\nBased on this, here\'s what I\'d recommend:\n\n';
      svcs.forEach((s, i) => { msg += `${i + 1}. ${s}\n`; });
      msg += '\nThese solutions will help streamline your operations, improve customer experience, and grow your business.';
      return msg;
    },
    ar: (biz, probs, svcs) => {
      let msg = '';
      if (biz.length > 0) msg += `أرى أنك تدير نشاط **${biz[0]}**`;
      if (biz.length > 1) msg += ` (مرتبط أيضاً بـ ${biz.slice(1).join(', ')})`;
      msg += '. ';
      if (probs.length > 0) {
        msg += `لاحظت أنك قد تواجه تحديات مع **${probs[0]}**`;
        if (probs.length > 1) msg += ` و **${probs.slice(1).join('** و **')}**`;
        msg += '. ';
      }
      msg += '\n\nبناءً على ذلك، إليك ما أنصح به:\n\n';
      svcs.forEach((s, i) => { msg += `${i + 1}. ${s}\n`; });
      msg += '\nهذه الحلول ستساعدك على تحسين عملياتك وتجربة عملائك ونمو أعمالك.';
      return msg;
    },
    'ar-LB': (biz, probs, svcs) => {
      let msg = '';
      if (biz.length > 0) msg += `شووف إنت بتدير نشاط **${biz[0]}**`;
      if (biz.length > 1) msg += ` (مرتبط كمان بـ ${biz.slice(1).join(', ')})`;
      msg += '. ';
      if (probs.length > 0) {
        msg += `لاحظيت إنه ممكن تواجه تحديات مع **${probs[0]}**`;
        if (probs.length > 1) msg += ` و **${probs.slice(1).join('** و **')}**`;
        msg += '. ';
      }
      msg += '\n\nبناءً على هيك، هيدا يلي برشحلك:\n\n';
      svcs.forEach((s, i) => { msg += `${i + 1}. ${s}\n`; });
      msg += '\nهالحلول رح تساعدك تحسن شغلك وتجربة الزباين وتنمي بزنسك.';
      return msg;
    },
    'ar-KH': (biz, probs, svcs) => {
      let msg = '';
      if (biz.length > 0) msg += `أشوف إنك تدير نشاط **${biz[0]}**`;
      if (biz.length > 1) msg += ` (مرتبط بعد بـ ${biz.slice(1).join(', ')})`;
      msg += '. ';
      if (probs.length > 0) {
        msg += `لاحظيت إنك ممكن تواجه تحديات مع **${probs[0]}**`;
        if (probs.length > 1) msg += ` و **${probs.slice(1).join('** و **')}**`;
        msg += '. ';
      }
      msg += '\n\nبناءً على كذا، هذا يلي أقترحه:\n\n';
      svcs.forEach((s, i) => { msg += `${i + 1}. ${s}\n`; });
      msg += '\nهالحلول بتساعدك تحسن شغلك وتجربة الزباين وتنمي شغلك.';
      return msg;
    },
    fr: (biz, probs, svcs) => {
      let msg = '';
      if (biz.length > 0) msg += `Je vois que vous gérez une activité de **${biz[0]}**`;
      if (biz.length > 1) msg += ` (également lié à ${biz.slice(1).join(', ')})`;
      msg += '. ';
      if (probs.length > 0) {
        msg += `J'ai remarqué que vous pourriez rencontrer des défis avec **${probs[0]}**`;
        if (probs.length > 1) msg += ` et **${probs.slice(1).join('**, **')}**`;
        msg += '. ';
      }
      msg += '\n\nEn se basant sur cela, voici mes recommandations :\n\n';
      svcs.forEach((s, i) => { msg += `${i + 1}. ${s}\n`; });
      msg += '\nCes solutions vous aideront à rationaliser vos opérations, améliorer l\'expérience client et développer votre activité.';
      return msg;
    },
    de: (biz, probs, svcs) => {
      let msg = '';
      if (biz.length > 0) msg += `Ich sehe, dass Sie ein **${biz[0]}**-Geschäft führen`;
      if (biz.length > 1) msg += ` (auch verbunden mit ${biz.slice(1).join(', ')})`;
      msg += '. ';
      if (probs.length > 0) {
        msg += `Ich habe bemerkt, dass Sie möglicherweise Herausforderungen mit **${probs[0]}** haben`;
        if (probs.length > 1) msg += ` und **${probs.slice(1).join('**, **')}**`;
        msg += '. ';
      }
      msg += '\n\nBasierend darauf empfehle ich:\n\n';
      svcs.forEach((s, i) => { msg += `${i + 1}. ${s}\n`; });
      msg += '\nDiese Lösungen helfen Ihnen, Ihre Abläufe zu optimieren, das Kundenerlebnis zu verbessern und Ihr Geschäft auszubauen.';
      return msg;
    },
  };

  const formatter = analysisReplies[langKey] || analysisReplies.en;
  const analysisText = formatter(businessNames, problemNames, serviceList);

  return {
    businessTypes: detectedBusinesses,
    problems: detectedProblems,
    services: [...suggestedServices],
    serviceNames: serviceList,
    analysis: analysisText,
    priority: detectedProblems.length > 0 ? 'high' : 'medium',
    needsMoreInfo: false,
  };
}

module.exports = { extractSemanticContext, executeThinkingEngine, analyzeAndAnswerQuery, isPricingQuery, smartPricingEngine, CAPABILITY_RESPONSES, consultationEngine };
