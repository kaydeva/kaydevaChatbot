'use strict';

const { detectLang, arabiziTransliterate } = require('./i18n');
const { emotionScores } = require('./emotion');
const { searchKB, getRelevantKBContext, smartFallbackAnswer, KB_THRESHOLDS } = require('./rag');
const { generateSmartAnswer, llmPreliminaryAnswer, configured: llmConfigured } = require('./llm');
const { executeThinkingEngine, analyzeAndAnswerQuery, isPricingQuery, consultationEngine } = require('./analyzer');
const { sendEmail, buildOrderEmailBody, buildEscalationEmailBody, buildConsultationEmailBody } = require('./mail');
const db = require('./db');

// ---- Constants ----
const OWNER_EMAIL = process.env.OWNER_EMAIL || 'kaydeva.godigital@gmail.com';

// ---- Intent detection regexes (multilingual + Arabizi) ----
const ORDER_ACTIONS = ['order', 'hire', 'want', 'need', 'build', 'make', 'create', 'price quote', 'get', 'buy', 'طلب', 'بدي', 'ابي', 'أريد', 'نطلب', 'bde', 'baddi', 'beddi', 'badde'];
const ORDER_SERVICE_WORDS = [
  'website', 'site', 'dashboard', 'app', 'application', 'landing', 'shop', 'store',
  'ui', 'ux', 'design', 'web', 'ecommerce', 'portal', 'platform',
  'ai agent', 'chatbot', 'chat bot', 'bot', 'agent', 'virtual assistant',
  'crm', 'erp',
  // Arabic
  'موقع', 'تطبيق', 'لوحة', 'داشبورد', 'متجر', 'ويب', 'خدمة', 'بناء',
  'ذكاء', 'شات بوت', 'روبوت', 'سي آر إم', 'إي آر بي',
];
const CREATIVITY_WORDS = [
  'idea', 'creative', 'innovative', 'cinematic', 'storytelling', 'أفكار', 'اقتراح',
  'فكرة', 'creativity', 'design', 'concept', 'new', 'unique', 'afkar', 'fikra',
];
const GREETING_WORDS = [
  'hi', 'hello', 'hey', 'salam', 'ahla', 'hola', 'bonjour', 'hallo',
  'marhaba', 'ahlan', 'sba7', 'kifah', 'shlonak', 'shloki', 'coucou', 'hej',
  'مرحبا', 'مرحباً', 'مرحب', 'مرحبتين', 'مراحب',
  'سلام', 'سلامات', 'السلام عليكم', 'سلام عليكم', 'وعليكم السلام',
  'هاي', 'هلو', 'أهلا', 'اهلا', 'أهلاً', 'اهلاً', 'أهلين', 'اهلين',
  'هلا', 'يا هلا', 'ياهلا', 'حياك', 'حياكم',
  'صباح الخير', 'مساء الخير', 'يسعد صباحك', 'يسعد مساك', 'يسعد مساكم', 'يسعد أوقاتك', 'يسعد اوقاتك'
];

const THANK_YOU_PATTERNS = [
  /\b(?:thank(?:s|\s*you)?|thx|tysm|tyvm|tq|thanks\s*a\s*lot|thank\s+you\s+so\s+much|many\s+thanks|appreciate\s+it|tysm)\b/i,
  /\b(?:merci|merci\s+beaucoup|merci\s+bien|remercie)\b/i,
  /\b(?:danke|danke\s+schon|vielen\s+danke|bedanke)\b/i,
  /shukran|jazak|jazakallah|يعطيك العافية|الله يعطيك|thank/i,
  /yzalni|yzalmni|y3tik|y3tini|barak/i,
];

// ---- Services list for mood-change / redirect responses ----
const SERVICES_LIST = {
  en: '\n\nLet me change your mood! 🎨 Here\'s what we can build for you:\n\n🌐 **Website** — Custom sites, portfolios, e-commerce\n📊 **Dashboard** — Real-time analytics & control panels\n📱 **Mobile App** — iOS & Android native apps\n🎓 **Graduation Project** — Full-stack academic projects\n🎨 **UI/UX Design** — Wireframes & polished interfaces\n⚡ **Automation** — Workflow & email automation\n🤖 **AI Agent** — Smart chatbots & virtual assistants\n📇 **CRM System** — Customer relationship management\n🏭 **ERP System** — Enterprise resource planning\n\nPick one and let\'s get started! 🚀',
  ar: '\n\nخلنا نحول مزاجك! 🎨 هذا اللي نقدر نبنيلك:\n\n🌐 **موقع إلكتروني** — مواقع مخصصة، بورتفوليوهات، متاجر\n📊 **لوحة تحكم** — بيانات حية وتحليلات\n📱 **تطبيق موبايل** — تطبيقات iOS و Android\n🎓 **مشروع تخرج** — مشاريع أكاديمية كاملة\n🎨 **تصميم UI/UX** — واجهات احترافية\n⚡ **أتمتة** — أتمتة سير العمل والإيميلات\n🤖 **شات بوت** — بوتات ذكية ومساعدات افتراضية\n📇 **نظام CRM** — إدارة علاقات العملاء\n🏭 **نظام ERP** — تخطيط موارد المؤسسات\n\nاختار واحد وخلنا نبدأ! 🚀',
  'ar-LB': '\n\nيللا نحول مزاجك! 🎨 هيدا اللي نقدر نبنيلك:\n\n🌐 **موقع** — مواقع مخصصة، بورتفوليوهات، متاجر\n📊 **داشبورد** — بيانات حية وتحليلات\n📱 **تطبيق موبايل** — تطبيقات iOS و Android\n🎓 **مشروع تخرج** — مشاريع أكاديمية كاملة\n🎨 **تصميم UI/UX** — واجهات احترافية\n⚡ **أتمتة** — أتمتة شغل وإيميلات\n🤖 **شات بوت** — بوتات ذكية ومساعدات افتراضية\n📇 **سيستم CRM** — إدارة زباين\n🏭 **سيستم ERP** — إدارة شركات\n\nاختار واحد ويللا نبدأ! 🚀',
  'ar-KH': '\n\nخلنا نغير مزاجك! 🎨 هذا اللي نقدر نبنيلك:\n\n🌐 **موقع** — مواقع مخصصة، بورتفوليوهات، متاجر\n📊 **لوحة تحكم** — بيانات حية وتحليلات\n📱 **تطبيق موبايل** — تطبيقات iOS و Android\n🎓 **مشروع تخرج** — مشاريع أكاديمية كاملة\n🎨 **تصميم UI/UX** — واجهات احترافية\n⚡ **أتمتة** — أتمتة شغل وإيميلات\n🤖 **شات بوت** — بوتات ذكية ومساعدات افتراضية\n📇 **نظام CRM** — إدارة العملاء\n🏭 **نظام ERP** — إدارة المؤسسات\n\nاختار واحد وخلنا نبدأ! 🚀',
  fr: '\n\nChangeons d\'ambiance ! 🎨 Voici ce que nous pouvons créer pour vous :\n\n🌐 **Site Web** — Sites sur mesure, portfolios, e-commerce\n📊 **Tableau de bord** — Analyses en temps réel\n📱 **App Mobile** — Applications iOS & Android\n🎓 **Projet de fin d\'études** — Projets académiques complets\n🎨 **Design UI/UX** — Wireframes & interfaces polies\n⚡ **Automatisation** — Flux de travail & e-mails\n🤖 **Agent IA** — Chatbots intelligents & assistants virtuels\n📇 **Système CRM** — Gestion de la relation client\n🏭 **Système ERP** — Planification des ressources entreprise\n\nChoisissez un service et commençons ! 🚀',
  de: '\n\nLassen Sie uns Ihre Stimmung verbessern! 🎨 Hier ist, was wir für Sie bauen können:\n\n🌐 **Website** — Individuelle Seiten, Portfolios, E-Commerce\n📊 **Dashboard** — Echtzeit-Analysen & Kontrollpanel\n📱 **Mobile App** — iOS & Android Native Apps\n🎓 **Abschlussprojekt** — Vollständige akademische Projekte\n🎨 **UI/UX Design** — Wireframes & polierte Oberflächen\n⚡ **Automatisierung** — Workflow & E-Mail-Automatisierung\n🤖 **KI-Assistent** — Intelligente Chatbots & virtuelle Assistenten\n📇 **CRM-System** — Kundenverwaltung\n🏭 **ERP-System** — Unternehmensressourcenplanung\n\nWählen Sie einen Service und legen wir los! 🚀',
};

// ---- Greeting intelligence: normalize repeated chars, strip "bot" suffix ----
const normalizeGreeting = (text) => {
  let t = text.toLowerCase().trim();
  t = t.replace(/\bbot\b/gi, '').trim();
  // Collapse repeated chars: hiii -> hi, helloo -> hello, heyyyyy -> hey
  t = t.replace(/(.)\1+/g, '$1');
  return t;
};

// ---- "How are you?" patterns (multilingual) ----
const HOW_ARE_YOU_PATTERNS = [
  /how\s+(?:are\s+you|r\s+u|u\s+doing|'s\s+it\s+going|do\s+you\s+do)/i,
  /what'?s\s+up/i,
  /how\s+are\s+things/i,
  /how['"]?\s*going/i,
  /\u0643\u064A\u0641\u0643|\u0643\u064A\u0641\u0647\u0648\u0643|\u0643\u064A\u0641\u062D\u0627\u0644\u0643|\u0634\u0644\u0648\u0646\u0643|\u0634\u0644\u0648\u0646\u0647\u0648\u0643|\u0643\u064A\u0641\u062D\u0627\u0644\u0643/i,
  /kifak|kifek|shlonak|shlonak|keefak|keefek/i,
  /comment\s+allez[\s-]vous|\u00E7a\s+va|how\s+do\s+you\s+do/i,
  /wie\s+geht[\s']*es\s+ihnen|wie\s+geht[\s']*es/i,
];

// ---- Positive / Negative response patterns ----
const POSITIVE_RESPONSE_PATTERNS = [
  /\b(?:good|great|fine|well|awesome|amazing|fantastic|perfect|nice|cool|super|excellent|wonderful|all\s+good|im\s+good|doing\s+good|pretty\s+good|not\s+bad|cant\s+complain)\b/i,
  /ممتاز|بخير|تمام|كويس|ماشي|حلو|زين|مbol|أحس|isce|tl3|منيح|الحمدلله|الحمد\s*لله|مneh|mneeh|mnih|الحمد لله/i,
  /\b(?:bien|super|très\s+bien|formidable|top|merci)\b/i,
  /\b(?:gut|sehr\s+gut|toll|prima|super|klasse)\b/i,
];
const NEGATIVE_RESPONSE_PATTERNS = [
  /\b(?:bad|terrible|awful|not\s+(?:good|great|fine|so\s+good)|horrible|stressed|tired|exhausted|annoyed|frustrated|sad|depressed|sick|upset|worst)\b/i,
  /مش كويس|تعبان|زعلان|مو حلو|سيء|mana mnih|mch mnih|za3lan|z3al/i,
  /\b(?:mal|pas\s+bien|mouvais|nul|terrible|horrible|fatigué)\b/i,
  /\b(?:schlecht|nicht\s+gut|schrecklich|müde|krank|traurig)\b/i,
];
const CONTACT_KATHY_PATTERNS = [
  /\b(?:talk|speak|chat|connect|reach|contact|get\s+in\s+touch|message)\s+(?:out\s+)?(?:to\s+|with\s+)?(?:kathy|kawthar|cat(?:hy)?)\b/i,
  /\b(?:how\s+(?:can\s+)?(?:i\s+)?(?:reach|contact|talk|speak|get\s+in\s+touch|message)\s+(?:kathy|kawthar|cat(?:hy)?)?)\b/i,
  /\bhow\s+to\s+(?:reach|contact|talk|speak|message)(?:\s+out)?\s+(?:to\s+)?(?:kathy|kawthar|cat(?:hy)?)\b/i,
  /\b(?:where|how)\s+(?:is|can\s+i\s+(?:find|reach|contact))\s+(?:kathy|kawthar|cat(?:hy)?)\b/i,
  /\b(?:kathy|kawthar|cat(?:hy)?)\s*['']?\s*(?:s\s+)?(?:number|phone|email|whatsapp|instagram|contact|info)\b/i,
  /\b(?:give\s+me|send\s+me|share|what(?:'s|\s+is))\s+(?:kathy|kawthar|cat(?:hy)?)\s*['']?\s*(?:s\s+)?(?:number|phone|email|whatsapp|instagram|contact|info)\b/i,
  /\b(?:اريد|بدي|ابي|احب)\s+(?:التواصل|الكلام|المحادثة)\s+(?:مع|لدى|لـ?)?\s*(?:كاتي|كوثر|كاثي)\b/i,
  /\b(?:تواصل|كلمني|حكيني)\s+(?:مع|لدى|لـ?)?\s*(?:كاتي|كوثر|كاثي)\b/i,
  /\b(?:شلون\s+(?:بilledk|ابلّغ|łoconnection)\s*(?:كاتي|كوثر|كاثي)?)\b/i,
  /\b(?:comment\s+(?:contacter|joindre|parler\s+à))\s+(?:kathy|kawthar)\b/i,
  /\b(?:wie\s+(?:kann\s+)?(?:ich\s+)?(?:kathy|kawthar)\s+(?:erreichen|kontaktieren|ansprechen))\b/i,
  /\b(?:book|booking|schedule|set\s+up|arrange)\s+(?:a\s+)?(?:call|consultation|meeting|session)\b/i,
  /\b(?:how\s+(?:can\s+)?(?:i\s+)?(?:book|schedule|arrange)\s+(?:a\s+)?(?:call|consultation|meeting|session))\b/i,
  /\b(?:where|how)\s+(?:can\s+i\s+)?(?:book|schedule)\b/i,
  /\b(?:حجز|موعد|مكالمة)\b/i,
  /\b(?:baddi|bde)\s+(?:hajz|帐簿|حجز)\b/i,
  /\b(?:comment\s+(?:réserver|prendre\s+un\s+rendez-vous))\b/i,
  /\b(?:wie\s+(?:kann\s+)?(?:ich\s+)?(?:buchen|vereinbaren))\b/i,
];
const HELP_ME_THINK_PATTERNS = [
  /\b(?:help\s+me\s+(?:gather|collect|organize|figure\s+out|think|clarify|sort\s+out|find)\s+(?:my\s+)?(?:thoughts?|ideas?|brainstorm))\b/i,
  /\b(?:i\s+(?:don'?t\s+know|am?\s+not\s+sure|have\s+no\s+idea)\s+(?:what|which|how)\s+(?:i\s+)?(?:need|want|should|must))\b/i,
  /\b(?:find\s+(?:me\s+)?(?:a\s+)?(?:smart|good|better|best|right|perfect)\s+(?:solution|idea|approach|strategy|way))\b/i,
  /\b(?:i'?m\s+(?:lost|confused|stuck|overwhelmed|undecided|uncertain)\s+(?:about|on|with|regarding)?)\b/i,
  /\b(?:can\s+you\s+help\s+me\s+(?:think|figure|decide|choose|pick|find|understand))\b/i,
  /\b(?:what\s+(?:do|should|can)\s+(?:i|we)\s+(?:do|need|use|go\s+with|choose))\b/i,
  /\b(?:بدي\s+(?:حكي|فكر|اساعدني\s+افهم|افتكر))\b/i,
  /\b(?:ما\s+بعرف\s+(?:شو|ليش|كيف)\s+(?:بدي|لازم|apor))\b/i,
  /\b(?:ساعدني\s+(?:افهم|افكر|اختار|أحصل\s+على))\b/i,
  /\b(?:حاب\s+(?:فكر|احكي|اساعدك\s+تفهم))\b/i,
  /\b(?:mch\s+(?:3aref|3arfe)\s+(?:shu|sho))\b/i,
  /\b(?:baddi\s+haki|baddi\s+faker|3am\s+think)\b/i,
  /\b(?:aide[\s-]moi\s+(?:à\s+)?(?:réfléchir|penser|comprendre|trouver|organiser))\b/i,
  /\b(?:je\s+(?:ne\s+)?(?:sais|sais\s+pas)\s+(?:pas\s+)?(?:ce\s+qu|quelle|quel|comment))\b/i,
  /\b(?:helf\s+mir\s+(?:beim\s+)?(?:denken|nachdenken|überlegen|finden|verstehen))\b/i,
  /\b(?:ich\s+(?:weiß|weiss)\s+nicht\s+(?:was|wie|welche|welcher|welches))\b/i,
  /\b(?:ich\s+bin\s+(?:verloren|überfordert|verwirrt|unsicher))\b/i,
];
const RATING_PATTERN = /^\s*([1-5])\s*(?:[\/\s]*5)?\s*(★|stars?|نجمة|نجم|نجوم|etoile|sterne)\b(?:\s+(.*))?$/i;
const MULTILINGUAL_SUGGESTIONS = {
  en: [
    { label: 'What services do you offer?', value: 'what services do you offer' },
    { label: 'I want to order a website', value: 'i want to order a website' },
    { label: 'I want to order a dashboard', value: 'i want to order a dashboard' },
    { label: 'I want to build an AI agent', value: 'i want to build an ai agent' },
    { label: 'I want to order a CRM', value: 'i want to order a crm' },
    { label: 'Who is Kaydeva?', value: 'who is kaydeva' },
  ],
  ar: [
    { label: 'ما هي الخدمات التي تقدمونها؟', value: 'ما هي الخدمات التي تقدمونها؟' },
    { label: 'أريد طلب موقع إلكتروني', value: 'أريد طلب موقع إلكتروني' },
    { label: 'أريد طلب لوحة تحكم', value: 'أريد طلب لوحة تحكم' },
    { label: 'أريد بناء شات بوت ذكي', value: 'أريد بناء شات بوت ذكي' },
    { label: 'أريد طلب نظام CRM', value: 'أريد طلب نظام CRM' },
    { label: 'من هي Kaydeva؟', value: 'من هي Kaydeva؟' },
  ],
  'ar-LB': [
    { label: 'شو الخدمات اللي بتقدموها؟', value: 'شو الخدمات اللي بتقدموها؟' },
    { label: 'بدي أطلب موقع', value: 'بدي أطلب موقع' },
    { label: 'بدي أطلب داشبورد', value: 'بدي أطلب داشبورد' },
    { label: 'بدي أبني شات بوت', value: 'بدي أبني شات بوت' },
    { label: 'بدي أطلب سيستم CRM', value: 'بدي أطلب سيستم CRM' },
    { label: 'مين هي Kaydeva؟', value: 'مين هي Kaydeva؟' },
  ],
  'ar-KH': [
    { label: 'شنو الخدمات اللي تقدمونها؟', value: 'شنو الخدمات اللي تقدمونها؟' },
    { label: 'أبي أطلب موقع', value: 'أبي أطلب موقع' },
    { label: 'أبي أطلب لوحة تحكم', value: 'أبي أطلب لوحة تحكم' },
    { label: 'أبي أبني شات بوت', value: 'أبي أبني شات بوت' },
    { label: 'أبي أطلب نظام CRM', value: 'أبي أطلب نظام CRM' },
    { label: 'منو Kaydeva؟', value: 'منو Kaydeva؟' },
  ],
  fr: [
    { label: 'Quels services proposez-vous ?', value: 'Quels services proposez-vous ?' },
    { label: 'Je veux commander un site web', value: 'Je veux commander un site web' },
    { label: 'Je veux commander un tableau de bord', value: 'Je veux commander un tableau de bord' },
    { label: 'Je veux créer un agent IA', value: 'Je veux créer un agent IA' },
    { label: 'Je veux commander un CRM', value: 'Je veux commander un CRM' },
    { label: 'Qui est Kaydeva ?', value: 'Qui est Kaydeva ?' },
  ],
  de: [
    { label: 'Welche Dienstleistungen bieten Sie an?', value: 'Welche Dienstleistungen bieten Sie an?' },
    { label: 'Ich möchte eine Website bestellen', value: 'Ich möchte eine Website bestellen' },
    { label: 'Ich möchte ein Dashboard bestellen', value: 'Ich möchte ein Dashboard bestellen' },
    { label: 'Ich möchte einen KI-Assistenten erstellen', value: 'Ich möchte einen KI-Assistenten erstellen' },
    { label: 'Ich möchte ein CRM-System bestellen', value: 'Ich möchte ein CRM-System bestellen' },
    { label: 'Wer ist Kaydeva?', value: 'Wer ist Kaydeva?' },
  ],
};

const getPredefinedQuestions = (lang) => {
  return MULTILINGUAL_SUGGESTIONS[lang] || MULTILINGUAL_SUGGESTIONS.en;
};

// ---- Helper: advance order flow state ----
const ORDER_FLOW = {
  idle: 'idle',
  askingType: 'asking_type',
  askingTitle: 'asking_title',
  askingDesc: 'asking_desc',
  askingBudget: 'asking_budget',
  askingDeadline: 'asking_deadline',
  confirming: 'confirming',
  done: 'done',
};

const SERVICE_TYPES = {
  ui_ux: {
    keywords: ['ui/ux', 'ui ux', 'ui design', 'ux design', 'wireframe', 'prototype', 'تصميم', 'واجهة', 'تصميم واجهة'],
    en: 'UI/UX Design',
    ar: 'تصميم UI/UX',
    'ar-LB': 'تصميم UI/UX',
    'ar-KH': 'تصميم UI/UX',
    fr: 'Design UI/UX',
    de: 'UI/UX Design',
  },
  graduation: {
    keywords: ['graduation project', 'graduation', 'final year', 'thesis', 'تخرج', 'مشروع تخرج', 'projet de fin', 'abschlussprojekt', 'takhrug', 'tgerruj'],
    en: 'Graduation Project',
    ar: 'مشروع تخرج',
    'ar-LB': 'مشروع تخرج',
    'ar-KH': 'مشروع تخرج',
    fr: 'Projet de fin d\'études',
    de: 'Abschlussprojekt',
  },
  dashboard: {
    keywords: ['dashboard', 'control panel', 'admin panel', 'داشبورد', 'لوحة تحكم', 'لوحة', 'tableau de bord'],
    en: 'Custom Dashboard',
    ar: 'لوحة تحكم',
    'ar-LB': 'داشبورد',
    'ar-KH': 'لوحة تحكم',
    fr: 'Tableau de Bord',
    de: 'Dashboard',
  },
  website: {
    keywords: ['website', 'landing page', 'ecommerce', 'e-commerce', 'online store', 'portfolio site', 'business site', 'personal site', 'blog', 'site', 'landing', 'shop', 'موقع', 'موقعي', 'مواقع'],
    en: 'Website',
    ar: 'موقع إلكتروني',
    'ar-LB': 'موقع',
    'ar-KH': 'موقع',
    fr: 'Site Web',
    de: 'Website',
  },
  mobile_app: {
    keywords: ['mobile app', 'mobile application', 'ios app', 'android app', 'تطبيق موبايل', 'تطبيق', 'app mobile', 'mobile anwendung', 'app'],
    en: 'Mobile App',
    ar: 'تطبيق موبايل',
    'ar-LB': 'تطبيق موبايل',
    'ar-KH': 'تطبيق موبايل',
    fr: 'Application Mobile',
    de: 'Mobile App',
  },
  automation: {
    keywords: ['automation', 'automate', 'automate workflow', 'أتمتة', 'أوتوميشن'],
    en: 'Automation System',
    ar: 'نظام أتمتة',
    'ar-LB': 'نظام أتمتة',
    'ar-KH': 'نظام أتمتة',
    fr: 'Système d\'Automatisation',
    de: 'Automatisierungssystem',
  },
  ai_agent: {
    keywords: ['ai agent', 'ai chatbot', 'chatbot', 'ai bot', 'artificial intelligence agent', 'virtual assistant', 'chat bot', 'agent ai', 'agent ia', 'ذكاء اصطناعي', 'شات بوت', 'روبوت', 'agent conversationnel', 'ki-assistent', 'chatbot-ki'],
    en: 'AI Agent',
    ar: 'وكيل ذكاء اصطناعي',
    'ar-LB': 'شات بوت',
    'ar-KH': 'شات بوت',
    fr: 'Agent IA',
    de: 'KI-Assistent',
  },
  crm: {
    keywords: ['crm', 'customer relationship', 'client management', 'relationship management', 'إدارة عملاء', 'علاقة العملاء', 'سي آر إم', 'crm sistem', 'gestion clients', 'client tracking', 'lead management'],
    en: 'CRM System',
    ar: 'نظام إدارة علاقات العملاء',
    'ar-LB': 'سيستم CRM',
    'ar-KH': 'نظام إدارة العملاء',
    fr: 'Système CRM',
    de: 'CRM-System',
  },
  erp: {
    keywords: ['erp', 'enterprise resource', 'resource planning', 'نظام موارد', 'تخطيط الموارد', 'إدارة موارد', 'erp system', 'erp sistem', 'planification'],
    en: 'ERP System',
    ar: 'نظام تخطيط موارد المؤسسات',
    'ar-LB': 'سيستم ERP',
    'ar-KH': 'نظام إدارة المؤسسات',
    fr: 'Système ERP',
    de: 'ERP-System',
  },
};

// Detect service type — prioritize longer/more specific keyword matches
const detectServiceType = (text) => {
  const lower = text.toLowerCase();
  let bestMatch = 'unknown';
  let bestLen = 0;
  for (const [type, config] of Object.entries(SERVICE_TYPES)) {
    for (const kw of config.keywords) {
      if (lower.includes(kw) && kw.length > bestLen) {
        bestLen = kw.length;
        bestMatch = type;
      }
    }
  }
  return bestMatch;
};

// ---- Fuzzy matching helper (typo tolerance) ----
const levenshtein = (a, b) => {
  const m = a.length, n = b.length;
  const d = Array.from({ length: m + 1 }, (_, i) => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) d[i][0] = i;
  for (let j = 0; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++)
    for (let j = 1; j <= n; j++)
      d[i][j] = Math.min(
        d[i - 1][j] + 1,
        d[i][j - 1] + 1,
        d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
  return d[m][n];
};

const fuzzyIncludes = (text, keyword, maxDist) => {
  const t = text.toLowerCase(), k = keyword.toLowerCase();
  if (t.includes(k)) return true;
  if (maxDist === undefined) maxDist = k.length <= 5 ? 1 : 2;
  for (let i = 0; i <= t.length - k.length; i++) {
    if (levenshtein(t.substring(i, i + k.length), k) <= maxDist) return true;
  }
  return false;
};

// ---- Typo detection: find misspelled words close to known keywords ----
const KNOWN_KEYWORDS_BY_LANG = {
  en: ['website', 'website', 'ecommerce', 'portfolio', 'blog', 'landing', 'saas', 'platform', 'school', 'academy',
    'dashboard', 'crm', 'erp', 'trading', 'analytics', 'management', 'reports',
    'mobile', 'app', 'ios', 'android', 'application',
    'graduation', 'project', 'thesis', 'university', 'college',
    'design', 'ui', 'ux', 'interface', 'prototype', 'figma', 'wireframe',
    'automation', 'workflow', 'integration', 'api', 'bot', 'chatbot',
    'whatsapp', 'telegram', 'email', 'notification',
    'price', 'pricing', 'cost', 'budget', 'quote', 'estimate',
    'help', 'support', 'contact', 'kathy', 'question', 'info',
    'thank', 'hello', 'hi', 'hey', 'bye', 'goodbye', 'yes', 'no', 'skip',
    'customer', 'service', 'business', 'company', 'studio', 'kaydeva'],
  ar: ['موقع', 'لوحة', 'تحكم', 'تطبيق', 'مشروع', 'تخرج', 'تصميم', 'أتمتة', ' automate'],
  'ar-LB': ['موديل', 'موديل', 'لوحة', 'تحكم', 'تطبيق', 'بورتفوليو', 'متجر'],
  'ar-KH': ['موقع', 'لوحة', 'تحكم', 'تطبيق', 'مشروع'],
  fr: ['site', 'tableau', 'bord', 'application', 'projet', 'design', 'automatisation', 'devis', 'tarif', 'prix', 'budget', 'contact', 'aide', 'merci', 'bonjour', 'salut', 'revoir', 'oui', 'non', 'passer', 'service', 'client', 'entreprise', 'société', 'mobile', 'boutique', 'catalogue', 'portfolio', 'école', 'académie', 'formation', 'diplôme', 'réseau', 'whatsapp', 'telegram', 'email', 'notification', 'chatbot', 'intégration', 'api', 'workflow', 'gestion', 'rapport', 'analytics', 'prototype', 'figma', 'wireframe'],
  de: ['website', 'webseite', 'dashboard', 'anwendung', 'app', 'projekt', 'design', 'automatisierung', 'angebot', 'preis', 'budget', 'kontakt', 'hilfe', 'danke', 'hallo', 'tschüss', 'ja', 'nein', 'überspringen', 'service', 'kunde', 'unternehmen', 'firma', 'mobile', 'shop', 'katalog', 'portfolio', 'schule', 'akademie', 'bildung', 'diplom', 'netzwerk', 'whatsapp', 'telegram', 'email', 'benachrichtigung', 'chatbot', 'integration', 'api', 'workflow', 'verwaltung', 'bericht', 'prototyp', 'figma'],
};

const detectTypos = (text, lang) => {
  const words = text.toLowerCase().split(/[\s,;.!?]+/).filter(w => w.length >= 4);
  if (words.length === 0) return [];

  const corrections = [];
  const langKeys = KNOWN_KEYWORDS_BY_LANG[lang] || KNOWN_KEYWORDS_BY_LANG.en;

  for (const word of words) {
    for (const keyword of langKeys) {
      if (word === keyword) break;
      const kLen = keyword.length;
      const maxDist = kLen <= 5 ? 1 : 2;
      if (levenshtein(word, keyword) <= maxDist) {
        corrections.push({ typed: word, correct: keyword });
        break;
      }
    }
  }
  return corrections;
};

// ---- Website type keywords for smart detection from title ----
const WEBSITE_TYPE_KEYWORDS = {
  ecommerce: ['ecommerce', 'e-commerce', 'e commerce', 'shop', 'store', 'متجر', 'محل', 'online store', 'clinic', 'clinic booking', 'حجوزات', 'مواعيد'],
  portfolio: ['portfolio', 'بورتفوليو', 'personal site', 'موقعي الشخصي'],
  business: ['business', 'company', 'أعمال', 'شركة', 'شركات', '.corp'],
  blog: ['blog', 'مدونة', 'news'],
  landing: ['landing', 'page', 'هبوط', 'صفحة هبوط'],
  education: ['education', 'school', 'academy', 'education platform', 'أكاديمية', 'تعليم', 'school platform', 'education site', 'academy platform', 'school website'],
  saas: ['saas', 'platform', 'منصة'],
};

const detectWebsiteTypeFromTitle = (titleLower) => {
  for (const [type, keywords] of Object.entries(WEBSITE_TYPE_KEYWORDS)) {
    for (const kw of keywords) {
      if (fuzzyIncludes(titleLower, kw)) return type;
    }
  }
  return null;
};

const orderStates = new Map(); // sessionId -> { step, serviceType, collected: {...} }
const serviceContexts = new Map(); // sessionId -> { serviceType, since: timestamp }
const consultationStates = new Map(); // sessionId -> { analysis, step, contact }

const getOrderState = (sessionId) => {
  if (!orderStates.has(sessionId)) {
    orderStates.set(sessionId, { step: ORDER_FLOW.idle, serviceType: 'unknown', collected: {}, lang: null });
  }
  return orderStates.get(sessionId);
};

const resetOrderState = (sessionId) => {
  orderStates.set(sessionId, { step: ORDER_FLOW.idle, serviceType: 'unknown', collected: {}, lang: null });
};

// ---- Detect if user is asking a question (vs answering a step) ----
const QUESTION_PATTERNS = [
  /\?/,
  /^(?:what|how|why|when|where|who|which|can|do|does|is|are|could|would|should|will|shall)\b/i,
  /^(?:ماذا|كيف|لماذا|متى|أين|من|أي|هل|كم|شو|كيف|ليش|وين|مَن|ايش|aking|ilke)\b/i,
  /^(?:quelle|quel|comment|pourquoi|où|quand|qui|est-ce|peut|doit|faut)\b/i,
  /^(?:was|wie|warum|wo|wer|welche|kann|ist|sind|soll|werden|muss)\b/i,
];
const QUESTION_WORDS = ['?', 'how', 'what', 'why', 'when', 'where', 'who', 'which', 'can you', 'do you', 'does it', 'is it', 'are there', 'could you', 'would you'];

const looksLikeQuestion = (text) => {
  const t = text.trim();
  if (!t) return false;
  return QUESTION_PATTERNS.some(p => p.test(t)) || /[?؟]/.test(t);
};

/**
 * advanceOrderFlow: given current step, service type, and user text, move forward or ask next.
 * Returns { replies: [...], finished: boolean }.
 */
const advanceOrderFlow = (state, text, lang) => {
  const { step, collected, serviceType } = state;
  const replies = [];
  const cleanText = text.trim();

  const L = (translations) => translations[lang] || translations.en;

  switch (step) {

    // ---- Service-type-specific title/name question ----
    case ORDER_FLOW.askingTitle: {
      collected.title = cleanText || SERVICE_TYPES[serviceType]?.[lang] || 'Custom Service';

      if (serviceType === 'graduation') {
        state.step = ORDER_FLOW.askingDesc;
        state.collected = collected;
        replies.push({
          type: 'text', text: L({
            en: `Great! Your graduation project: "${collected.title}". What is your field of study / department? (e.g., Computer Science, Information Technology, Engineering)`,
            ar: `ممتاز! مشروع تخرجك: "${collected.title}". ما هو تخصصك / قسمك؟ (مثلاً: هندسة الحاسب، تكنولوجيا المعلومات، هندسة)`,
            'ar-LB': `حلو! مشروع تخرجك: "${collected.title}". شو تخصصك / قسمك؟ (مثلاً: هندسة حاسب، تكنولوجيا معلومات)`,
            'ar-KH': `تمام! مشروع تخرجك: "${collected.title}". شو تخصصك / قسمك؟ (مثلاً: هندسة حاسب، تكنولوجيا معلومات)`,
            fr: `Super ! Votre projet de fin d'études : "${collected.title}". Quelle est votre spécialité / département ? (ex : Informatique, Génie)`,
            de: `Super! Ihr Abschlussprojekt: "${collected.title}". Was ist Ihr Fachbereich / Ihre Abteilung? (z.B. Informatik, Ingenieurwesen)`,
          })
        });
        return { replies, finished: false };
      }

      if (serviceType === 'website') {
        collected.desc = cleanText;
        state.step = ORDER_FLOW.askingBudget;
        state.collected = collected;
        const detectedType = collected.websiteType || detectWebsiteTypeFromTitle(collected.title.toLowerCase());
        if (detectedType) {
          collected.websiteType = detectedType;
          replies.push({
            type: 'text', text: L({
              en: `Awesome! A ${detectedType} website: "${collected.title}". How many pages/sections do you need? (e.g., Home, About, Services, Contact)\n\nWhat is your estimated budget for this project? (e.g., $250, $1,500, or "flexible")`,
              ar: `رائع! موقع ${detectedType}: "${collected.title}". كم صفحة/قسم مطلوب؟ (مثلاً: الرئيسية، عنّا، الخدمات، التواصل)\n\nما هي الميزانية التقديرية لهذا المشروع؟ (مثلاً: $250، $1,500، أو "مرنة")`,
              'ar-LB': `ع راسي! موقع ${detectedType}: "${collected.title}". كم صفحة/قسم بدك ياها؟ (مثلاً: الرئيسية، عنّا، الخدمات، التواصل)\n\nقديه الميزانية التقديرية للمشروع؟ (مثلاً: $250، $1,500، أو "قابل للنقاش")`,
              'ar-KH': `ممتاز! موقع ${detectedType}: "${collected.title}". كم صفحة/قسم مطلوب؟ (مثلاً: الرئيسية، عنا، الخدمات، التواصل)\n\nكم الميزانية المتوقعة للمشروع؟ (مثلاً: $250، $1,500، أو "مرنة")`,
              fr: `Super ! Un site ${detectedType} : "${collected.title}". Combien de pages/sections souhaitez-vous ? (ex : Accueil, À propos, Services, Contact)\n\nQuel est votre budget estimé pour ce projet ? (ex : 250 €, 1 500 €, ou "flexible")`,
              de: `Großartig! Eine ${detectedType}-Website: "${collected.title}". Wie viele Seiten/Bereiche benötigen Sie? (z.B. Startseite, Über uns, Leistungen, Kontakt)\n\nWie hoch ist Ihr geschätztes Budget für dieses Projekt? (z.B. 250 €, 1.500 € oder "flexibel")`,
            })
          });
        } else {
          replies.push({
            type: 'text', text: L({
              en: `Awesome! A website: "${collected.title}". What type of website is this? (e.g., Portfolio, Business, E-commerce, Blog, Landing Page) And what pages/sections do you need?\n\nWhat is your estimated budget for this project? (e.g., $250, $1,500, or "flexible")`,
              ar: `رائع! موقع: "${collected.title}". ما نوع الموقع؟ (مثلاً: بورتفوليو، أعمال، متجر إلكتروني، مدونة، صفحة هبوط) وايش الصفحات/الأقسام المطلوبة؟\n\nما هي الميزانية التقديرية لهذا المشروع؟ (مثلاً: $250، $1,500، أو "مرنة")`,
              'ar-LB': `ع راسي! موقع: "${collected.title}". شو نوع الموقع؟ (مثلاً: بورتفوليو، أعمال، متجر، مدونة، لاندنغ) وشو الصفحات يلي بدك ياها؟\n\nقديه الميزانية التقديرية للمشروع؟ (مثلاً: $250، $1,500، أو "قابل للنقاش")`,
              'ar-KH': `ممتاز! موقع: "${collected.title}". شو نوع الموقع؟ (مثلاً: بورتفوليو، أعمال، متجر، مدونة، لاندنغ) وشو الصفحات المطلوبة؟\n\nكم الميزانية المتوقعة للمشروع؟ (مثلاً: $250، $1,500، أو "مرنة")`,
              fr: `Super ! Un site web : "${collected.title}". Quel type de site ? (ex : Portfolio, Professionnel, E-commerce, Blog, Landing Page) Et quelles pages/sections souhaitez-vous ?\n\nQuel est votre budget estimé pour ce projet ? (ex : 250 €, 1 500 €, ou "flexible")`,
              de: `Großartig! Eine Website: "${collected.title}". Welche Art von Website? (z.B. Portfolio, Business, E-Commerce, Blog, Landing Page) Und welche Seiten/Bereiche benötigen Sie?\n\nWie hoch ist Ihr geschätztes Budget für dieses Projekt? (z.B. 250 €, 1.500 € oder "flexibel")`,
            })
          });
        }
        return { replies, finished: false };
      }

      if (serviceType === 'mobile_app') {
        collected.desc = cleanText;
        state.step = ORDER_FLOW.askingBudget;
        state.collected = collected;
        replies.push({
          type: 'text', text: L({
            en: `Let's build your app: "${collected.title}". Which platform? (iOS, Android, or both) And what are the main features you need?\n\nWhat is your estimated budget for this project? (e.g., $1,500, $5,000, or "flexible")`,
            ar: `خلنا نبني تطبيقك: "${collected.title}". أي منصة؟ (iOS، Android، أو كلاهما) وايش الميزات الرئيسية المطلوبة؟\n\nما هي الميزانية التقديرية لهذا المشروع؟ (مثلاً: $1,500، $5,000، أو "مرنة")`,
            'ar-LB': `يللا نبني تطبيقك: "${collected.title}". أي منصة؟ (iOS، Android، أو الاتنين) وشو الميزات يلي بدك ياها؟\n\nقديه الميزانية التقديرية للمشروع؟ (مثلاً: $1,500 أو "قابل للنقاش")`,
            'ar-KH': `خلنا نبني تطبيقك: "${collected.title}". أي منصة؟ (iOS، Android، أو الاتنين) وشو الميزات الرئيسية المطلوبة؟\n\nكم الميزانية المتوقعة للمشروع؟ (مثلاً: $1,500، $5,000، أو "مرنة")`,
            fr: `Créons votre appli : "${collected.title}". Quelle plateforme ? (iOS, Android, ou les deux) Et quelles sont les fonctionnalités principales souhaitées ?\n\nQuel est votre budget estimé pour ce projet ? (ex : 1 500 €, 5 000 €, ou "flexible")`,
            de: `Lassen Sie uns Ihre App bauen: "${collected.title}". Welche Plattform? (iOS, Android oder beide) Und welche Hauptfunktionen benötigen Sie?\n\nWie hoch ist Ihr geschätztes Budget für dieses Projekt? (z.B. 1.500 €, 5.000 € oder "flexibel")`,
          })
        });
        return { replies, finished: false };
      }

      if (serviceType === 'dashboard') {
        collected.desc = cleanText;
        state.step = ORDER_FLOW.askingBudget;
        state.collected = collected;
        replies.push({
          type: 'text', text: L({
            en: `Let's build your dashboard: "${collected.title}". What data will it display? (e.g., sales, users, analytics) And what features do you need? (charts, real-time, user roles, etc.)\n\nWhat is your estimated budget for this project? (e.g., $800, $3,000, or "flexible")`,
            ar: `خلنا نبني داشبوردك: "${collected.title}". شو البيانات ي تعرض؟ (مثلاً: مبيعات، مستخدمين، تحليلات) وايش الميزات المطلوبة؟ (رسوم بيانية، لحظية، أدوار مستخدمين، إلخ)\n\nما هي الميزانية التقديرية لهذا المشروع؟ (مثلاً: $800، $3,000، أو "مرنة")`,
            'ar-LB': `يللا نبني الداشبورد: "${collected.title}". شو الداتا ي تعرض؟ (مثلاً: مبيعات، مستخدمين، تحليلات) وشو الميزات يلي بدك ياها؟ (charts، real-time، أدوار)\n\nقديه الميزانية التقديرية للمشروع؟ (مثلاً: $800، $3,000، أو "قابل للنقاش")`,
            'ar-KH': `خلنا نبني لوحة التحكم: "${collected.title}". شو البيانات تعرض؟ (مثلاً: مبيعات، مستخدمين، تحليلات) وشو الميزات المطلوبة؟ (رسوم بيانية، لحظية، أدوار)\n\nكم الميزانية المتوقعة للمشروع؟ (مثلاً: $800، $3,000، أو "مرنة")`,
            fr: `Créons votre tableau de bord : "${collected.title}". Quelles données affichera-t-il ? (ex : ventes, utilisateurs, analytics) Et quelles fonctionnalités souhaitez-vous ? (graphiques, temps réel, rôles, etc.)\n\nQuel est votre budget estimé pour ce projet ? (ex : 800 €, 3 000 €, ou "flexible")`,
            de: `Lassen Sie uns Ihr Dashboard bauen: "${collected.title}". Welche Daten werden angezeigt? (z.B. Verkauf, Benutzer, Analysen) Und welche Funktionen benötigen Sie? (Diagramme, Echtzeit, Benutzerrollen usw.)\n\nWie hoch ist Ihr geschätztes Budget für dieses Projekt? (z.B. 800 €, 3.000 € oder "flexibel")`,
          })
        });
        return { replies, finished: false };
      }

      if (serviceType === 'crm') {
        collected.desc = cleanText;
        state.step = ORDER_FLOW.askingBudget;
        state.collected = collected;
        replies.push({
          type: 'text', text: L({
            en: `Excellent! Your CRM system: "${collected.title}". What will it manage? (e.g., customer contacts, sales pipeline, lead tracking, follow-ups, support tickets) And what features do you need? (dashboards, automation, reports, integrations)\n\nWhat is your estimated budget for this project? (e.g., $800, $5,000, or "flexible")`,
            ar: `ممتاز! نظام CRM: "${collected.title}". شو رح يديير؟ (مثلاً: جهات اتصال العملاء، أنابيب المبيعات، تتبع العملاء المحتملين، المتابعة، تذاكر الدعم) وايش الميزات المطلوبة؟ (داشبوردات، أتمتة، تقارير، تكاملات)\n\nما هي الميزانية التقديرية لهذا المشروع؟ (مثلاً: $800، $5,000، أو "مرنة")`,
            'ar-LB': `حلو! سيستم CRM: "${collected.title}". شو رح يدير؟ (مثلاً: زباين، leads، متابعة، تذاكر دعم) وشو الميزات يلي بدك ياها؟ (داشبوردات، أوتوميشن، تقارير)\n\nقديه الميزانية التقديرية للمشروع؟ (مثلاً: $800، $5,000، أو "قابل للنقاش")`,
            'ar-KH': `ممتاز! نظام CRM: "${collected.title}". شو رح يدير؟ (مثلاً: جهات اتصال، مبيعات، متابعة) وشو الميزات المطلوبة؟ (لوحة تحكم، أتمتة، تقارير)\n\nكم الميزانية المتوقعة للمشروع؟ (مثلاً: $800، $5,000، أو "مرنة")`,
            fr: `Excellent ! Votre système CRM : "${collected.title}". Que va-t-il gérer ? (ex : contacts clients, pipeline de ventes, suivi de leads, relances) Et quelles fonctionnalités souhaitez-vous ? (tableaux de bord, automatisation, rapports)\n\nQuel est votre budget estimé pour ce projet ? (ex : 800 €, 5 000 €, ou "flexible")`,
            de: `Ausgezeichnet! Ihr CRM-System: "${collected.title}". Was wird es verwalten? (z.B. Kundenkontakte, Verkaufspipeline, Lead-Verfolgung) Und welche Funktionen benötigen Sie? (Dashboards, Automatisierung, Berichte)\n\nWie hoch ist Ihr geschätztes Budget für dieses Projekt? (z.B. 800 €, 5.000 € oder "flexibel")`,
          })
        });
        return { replies, finished: false };
      }

      if (serviceType === 'erp') {
        collected.desc = cleanText;
        state.step = ORDER_FLOW.askingBudget;
        state.collected = collected;
        replies.push({
          type: 'text', text: L({
            en: `Great choice! Your ERP system: "${collected.title}". What modules do you need? (e.g., inventory, HR, payroll, accounting, sales, manufacturing, reporting) And how many users/employees will use it?\n\nWhat is your estimated budget for this project? (e.g., $2,000, $15,000, or "flexible")`,
            ar: `اختيار ممتاز! نظام ERP: "${collected.title}". شو الوحدات المطلوبة؟ (مثلاً: مخزون، موارد بشرية، رواتب، محاسبة، مبيعات، تقارير) وكم عدد المستخدمين/الموظفين؟\n\nما هي الميزانية التقديرية لهذا المشروع؟ (مثلاً: $2,000، $15,000، أو "مرنة")`,
            'ar-LB': `منيح! سيستم ERP: "${collected.title}". شو الوحدات يلي بدك ياها؟ (مثلاً: بضائع، موظفين، رواتب، محاسبة، مبيعات) وكم عدد المستخدمين؟\n\nقديه الميزانية التقديرية للمشروع؟ (مثلاً: $2,000، $15,000، أو "قابل للنقاش")`,
            'ar-KH': `ممتاز! نظام ERP: "${collected.title}". شو الوحدات المطلوبة؟ (مثلاً: مخزون، موارد بشرية، محاسبة، مبيعات) وكم عدد المستخدمين؟\n\nكم الميزانية المتوقعة للمشروع؟ (مثلاً: $2,000، $15,000، أو "مرنة")`,
            fr: `Excellent choix ! Votre système ERP : "${collected.title}". Quels modules souhaitez-vous ? (ex : inventaire, RH, paie, comptabilité, ventes) Et combien d'utilisateurs l'utiliseront ?\n\nQuel est votre budget estimé pour ce projet ? (ex : 2 000 €, 15 000 €, ou "flexible")`,
            de: `Kluge Wahl! Ihr ERP-System: "${collected.title}". Welche Module benötigen Sie? (z.B. Inventar, HR, Lohnbuchhaltung, Buchhaltung) Und wie viele Benutzer werden es nutzen?\n\nWie hoch ist Ihr geschätztes Budget für dieses Projekt? (z.B. 2.000 €, 15.000 € oder "flexibel")`,
          })
        });
        return { replies, finished: false };
      }

      if (serviceType === 'ui_ux') {
        collected.desc = cleanText;
        state.step = ORDER_FLOW.askingBudget;
        state.collected = collected;
        replies.push({
          type: 'text', text: L({
            en: `Let's create your design: "${collected.title}". What are you designing? (e.g., Website, Mobile App, SaaS Platform) Any style references or preferences? (colors, mood, competitors)\n\nWhat is your estimated budget for this project? (e.g., $250, $2,000, or "flexible")`,
            ar: `خلنا نصمم تصميمك: "${collected.title}". شو اليوي تصمم؟ (مثلاً: موقع، تطبيق، منصة SaaS) عندك مراجع أسلوب أو تفضيلات؟ (ألوان، أجواء، منافسين)\n\nما هي الميزانية التقديرية لهذا المشروع؟ (مثلاً: $250، $2,000، أو "مرنة")`,
            'ar-LB': `يللا نعمل التصميم: "${collected.title}". شو بدك تصمم؟ (مثلاً: موقع، تطبيق، منصة)عندك مراجع أو تفضيلات؟ (ألوان، أجواء، منافسين)\n\nقديه الميزانية التقديرية للمشروع؟ (مثلاً: $250، $2,000، أو "قابل للنقاش")`,
            'ar-KH': `خلنا نصمم: "${collected.title}". شو بدك تصمم؟ (مثلاً: موقع، تطبيق، منصة)عندك مراجع أو تفضيلات؟\n\nكم الميزانية المتوقعة للمشروع؟ (مثلاً: $250، $2,000، أو "مرنة")`,
            fr: `Créons votre design : "${collected.title}". Que concevez-vous ? (ex : Site Web, App, Plateforme SaaS) Des références ou préférences de style ? (couleurs, ambiance, concurrents)\n\nQuel est votre budget estimé pour ce projet ? (ex : 250 €, 2 000 €, ou "flexible")`,
            de: `Erstellen wir Ihr Design: "${collected.title}". Was gestalten Sie? (z.B. Website, Mobile App, SaaS-Plattform) Stilreferenzen oder Präferenzen? (Farben, Stimmung, Wettbewerber)\n\nWie hoch ist Ihr geschätztes Budget für dieses Projekt? (z.B. 250 €, 2.000 € oder "flexibel")`,
          })
        });
        return { replies, finished: false };
      }

      if (serviceType === 'automation') {
        collected.desc = cleanText;
        state.step = ORDER_FLOW.askingBudget;
        state.collected = collected;
        replies.push({
          type: 'text', text: L({
            en: `Let's automate: "${collected.title}". What process do you want to automate? (e.g., order processing, emails, reports, messaging) And what systems does it need to connect with?\n\nWhat is your estimated budget for this project? (e.g., $250, $3,000, or "flexible")`,
            ar: `خلنا نؤتمت: "${collected.title}". شو العملية يلي بدك أوتومتها؟ (مثلاً: معالجة طلبات، إيميلات، تقارير، رسائل) وايش الأنظمة يلي لازم تتصل فيها؟\n\nما هي الميزانية التقديرية لهذا المشروع؟ (مثلاً: $250، $3,000، أو "مرنة")`,
            'ar-LB': `يللا نؤتمت: "${collected.title}". شو العملية يلي بدك أوتومتها؟ وشو الأنظمة يلي لازم تتصل فيها؟\n\nقديه الميزانية التقديرية للمشروع؟ (مثلاً: $250، $3,000، أو "قابل للنقاش")`,
            'ar-KH': `خلنا نؤتمت: "${collected.title}". شو العملية يلي بدك أوتومتها؟ وشو الأنظمة يلي لازم تتصل فيها؟\n\nكم الميزانية المتوقعة للمشروع؟ (مثلاً: $250، $3,000، أو "مرنة")`,
            fr: `Automatisons : "${collected.title}". Quel processus voulez-vous automatiser ? (ex : traitement de commandes, e-mails, rapports) Et avec quels systèmes doit-il se connecter ?\n\nQuel est votre budget estimé pour ce projet ? (ex : 250 €, 3 000 €, ou "flexible")`,
            de: `Automatisieren wir: "${collected.title}". Welchen Prozess möchten Sie automatisieren? (z.B. Auftragsverarbeitung, E-Mails, Berichte) Und mit welchen Systemen soll er verbunden werden?\n\nWie hoch ist Ihr geschätztes Budget für dieses Projekt? (z.B. 250 €, 3.000 € oder "flexibel")`,
          })
        });
        return { replies, finished: false };
      }

      if (serviceType === 'ai_agent') {
        collected.desc = cleanText;
        state.step = ORDER_FLOW.askingBudget;
        state.collected = collected;
        replies.push({
          type: 'text', text: L({
            en: `Excellent! Your AI agent: "${collected.title}". What should this agent do? (e.g., customer support, sales assistant, lead qualification, FAQ bot, internal tools) And what platforms should it run on? (website, WhatsApp, Telegram, Slack, etc.)\n\nWhat is your estimated budget for this project? (e.g., $400, $5,000, or "flexible")`,
            ar: `ممتاز! وكيل الذكاء الاصطناعي: "${collected.title}". شو لازم يسوي هالوكيل؟ (مثلاً: دعم عملاء، مساعد مبيعات، تأهيلleads، بوت أسئلة شائعة، أدوات داخلية) وعلى أي منصات يشتغل؟ (موقع، واتساب، تيليجرام، سلاك، إلخ)\n\nما هي الميزانية التقديرية لهذا المشروع؟ (مثلاً: $400، $5,000، أو "مرنة")`,
            'ar-LB': `حلو! شات بوت: "${collected.title}". شو لازم يسوي هالبوت؟ (مثلاً: دعم زباين، مساعد مبيعات، بوت أسئلة شائعة) وعلى أي منصات يشتغل؟ (موقع، واتساب، تيليجرام، سلاك)\n\nقديه الميزانية التقديرية للمشروع؟ (مثلاً: $400، $5,000، أو "قابل للنقاش")`,
            'ar-KH': `ممتاز! شات بوت: "${collected.title}". شو لازم يسوي هالبوت؟ (مثلاً: دعم زباين، مساعد مبيعات، بوت أسئلة شائعة) وعلى أي منصات يشتغل؟\n\nكم الميزانية المتوقعة للمشروع؟ (مثلاً: $400، $5,000، أو "مرنة")`,
            fr: `Excellent ! Votre agent IA : "${collected.title}". Que doit faire cet agent ? (ex : support client, assistant commercial, qualification de leads, bot FAQ) Et sur quelles plateformes ? (site web, WhatsApp, Telegram, Slack, etc.)\n\nQuel est votre budget estimé pour ce projet ? (ex : 400 €, 5 000 €, ou "flexible")`,
            de: `Ausgezeichnet! Ihr KI-Assistent: "${collected.title}". Was soll dieser Assistent tun? (z.B. Kundensupport, Verkaufsassistent, Lead-Qualifikation, FAQ-Bot) Und auf welchen Plattformen? (Website, WhatsApp, Telegram, Slack usw.)\n\nWie hoch ist Ihr geschätztes Budget für dieses Projekt? (z.B. 400 €, 5.000 € oder "flexibel")`,
          })
        });
        return { replies, finished: false };
      }

      // Default / unknown service type
      state.step = ORDER_FLOW.askingDesc;
      state.collected = collected;
      replies.push({
        type: 'text', text: L({
          en: `Got it: "${collected.title}". Please provide a short description or features you need for this project.`,
          ar: `ممتاز: "${collected.title}". يرجى تزويدنا بوصف قصير أو الميزات المطلوبة لهذا المشروع.`,
          'ar-LB': `ع راسي: "${collected.title}". ياريت توصفلنا شو التفاصيل أو الخصائص يلي بدك ياها.`,
          'ar-KH': `تسلم: "${collected.title}". يا ليت توضح لنا الوصف والتفاصيل المحددة للمشروع.`,
          fr: `Bien reçu : "${collected.title}". Veuillez fournir une courte description ou les fonctionnalités souhaitées.`,
          de: `Verstanden: "${collected.title}". Bitte geben Sie eine kurze Beschreibung oder gewünschte Funktionen an.`,
        })
      });
      return { replies, finished: false };
    }

    // ---- Description (service-specific) ----
    case ORDER_FLOW.askingDesc: {
      collected.desc = cleanText;

      if (serviceType === 'graduation') {
        state.step = ORDER_FLOW.askingBudget;
        state.collected = collected;
        replies.push({
          type: 'text', text: L({
            en: 'Noted! What are the technical requirements? (e.g., programming languages, frameworks, tools) And do you have any specific features or pages you need?',
            ar: 'تمام! ما هي المتطلبات التقنية؟ (مثلاً: لغات البرمجة، الأطر البرمجية، الأدوات) هل عندك ميزات أو صفحات محددة مطلوبة؟',
            'ar-LB': 'منيح! شو المتطلبات التقنية؟ (مثلاً: لغات برمجة، فريم ورك، أدوات) وعندك ميزات أو صفحات محددة مطلوبة؟',
            'ar-KH': 'تمام! شو المتطلبات التقنية؟ وشو الميزات أو الصفحات المطلوبة؟',
            fr: 'Noté ! Quelles sont les exigences techniques ? (ex : langages, frameworks, outils) Et avez-vous des fonctionnalités ou pages spécifiques ?',
            de: 'Notiert! Was sind die technischen Anforderungen? (z.B. Programmiersprachen, Frameworks, Tools) Und haben Sie spezifische Funktionen oder Seiten?',
          })
        });
        return { replies, finished: false };
      }

      if (serviceType === 'website') {
        state.step = ORDER_FLOW.askingBudget;
        state.collected = collected;
        replies.push({
          type: 'text', text: L({
            en: 'Perfect! Do you have any design preferences? (colors, style, competitor sites you like) Or should we create a custom design for you?',
            ar: 'ممتاز! هل عندك تفضيلات تصميم؟ (ألوان، أسلوب، مواقع منافسين تعجبك) أو نعمل لك تصميم مخصص من الصفر؟',
            'ar-LB': 'حلو! عندك تفضيلات ديزاين؟ (ألوان، ستايل، مواقع منافسين عجباك) أو نعملك ديزاين مخصص من الصفر؟',
            'ar-KH': 'تمام! عندك تفضيلات ديزاين؟ أو نعملك تصميم مخصص من الصفر؟',
            fr: 'Parfait ! Avez-vous des préférences de design ? (couleurs, style, sites concurrents que vous aimez) Ou devons-nous créer un design sur mesure ?',
            de: 'Perfekt! Haben Sie Designpräferenzen? (Farben, Stil, Wettbewerber-Seiten) Oder sollen wir ein individuelles Design erstellen?',
          })
        });
        return { replies, finished: false };
      }

      if (serviceType === 'mobile_app') {
        state.step = ORDER_FLOW.askingBudget;
        state.collected = collected;
        replies.push({
          type: 'text', text: L({
            en: 'Got it! Do you have any design references or app styles you like? (e.g., clean & minimal, dark mode, colorful) Or should we design from scratch?',
            ar: 'فهمت! عندك مراجع تصميم أو ستايل تطبيقاتعجبك؟ (مثلاً: بسيط ونظيف، وضع داكن، ملون) أو نصمم من الصفر؟',
            'ar-LB': 'فهمت! عندك مراجع ديزاين أو ستايل تطبيقات عجبك؟ أو نصمم من الصفر؟',
            'ar-KH': 'فهمت! عندك مراجع ديزاين أو ستايل تطبيقات عجبك؟ أو نصمم من الصفر؟',
            fr: 'Compris ! Avez-vous des références de design ou des styles d\'apps que vous aimez ? Ou devons-nous concevoir from scratch ?',
            de: 'Verstanden! Haben Sie Design-Referenzen oder App-Stile, die Ihnen gefallen? Oder sollen wir from scratch gestalten?',
          })
        });
        return { replies, finished: false };
      }

      if (serviceType === 'dashboard') {
        state.step = ORDER_FLOW.askingBudget;
        state.collected = collected;
        replies.push({
          type: 'text', text: L({
            en: 'Great! Will this dashboard connect to an existing database/API, or do we build everything from scratch? Any design style preferences? (dark mode, glassmorphism, minimal)',
            ar: 'ممتاز! هل الداشبورد يتصل بقاعدة بيانات أو API موجودة، أو نبني كل شي من الصفر؟ عندك تفضيلات أسلوب تصميم؟ (وضع داكن، Glassmorphism، بسيط)',
            'ar-LB': 'حلو! الداشبورد رح يتصل بداتابيز أو API موجود، أو نبني كل شي من الصفر؟ عندك تفضيلات ستايل؟ (داكن، Glassmorphism، بسيط)',
            'ar-KH': 'تمام! الداشبورد يتصل بداتابيز أو API موجود، أو نبني كل شي من الصفر؟ عندك تفضيلات ستايل؟',
            fr: 'Super ! Ce tableau de bord se connectera-t-il à une base de données/API existante, ou construisons-nous tout from scratch ? Préférences de style ? (mode sombre, glassmorphism, minimal)',
            de: 'Super! Wird sich dieses Dashboard mit einer bestehenden Datenbank/API verbinden, oder bauen wir alles from scratch? Stilpräferenzen? (Dark Mode, Glassmorphism, Minimal)',
          })
        });
        return { replies, finished: false };
      }

      if (serviceType === 'crm') {
        state.step = ORDER_FLOW.askingBudget;
        state.collected = collected;
        replies.push({
          type: 'text', text: L({
            en: 'Got it! Should the CRM integrate with other tools? (e.g., email, WhatsApp, payment gateway, website forms, accounting software) Any design preferences? (modern, minimal, detailed)',
            ar: 'فهمت! هل CRM يحتاج يتصل بأدوات أخرى؟ (مثلاً: إيميل، واتساب، بوابة دفع، نماذج موقع، برنامج محاسبة) عندك تفضيلات تصميم؟ (عصري، بسيط، مفصل)',
            'ar-LB': 'فهمت! الـ CRM لازم يتصل بأدوات ثانية؟ (إيميل، واتساب، بوابة دفع، محاسبة) عندك تفضيلات ديزاين؟ (عصري، بسيط)',
            'ar-KH': 'فهمت! يحتاج CRM يتصل بأدوات ثانية؟ (إيميل، واتساب، بوابة دفع) عندك تفضيلات تصميم؟',
            fr: 'Compris ! Le CRM doit-il s\'intégrer à d\'autres outils ? (e-mail, WhatsApp, passerelle de paiement, formulaires web, comptabilité) Préférences de design ?',
            de: 'Verstanden! Soll sich das CRM mit anderen Tools integrieren? (E-Mail, WhatsApp, Zahlungsgateway, Webformulare, Buchhaltung) Designpräferenzen?',
          })
        });
        return { replies, finished: false };
      }

      if (serviceType === 'erp') {
        state.step = ORDER_FLOW.askingBudget;
        state.collected = collected;
        replies.push({
          type: 'text', text: L({
            en: 'Noted! Does the ERP need to connect to existing systems? (e.g., accounting software, POS, payment gateways, warehouse systems, APIs) And what reporting/analytics do you need?',
            ar: 'تمام! هل ERP يحتاج يتصل بأنظمة موجودة؟ (مثلاً: برنامج محاسبة، نقاط بيع، بوابات دفع، أنظمة مستودع) وايش التقارير/التحليلات المطلوبة؟',
            'ar-LB': 'منيح! الـ ERP لازم يتصل بأنظمة موجودة؟ (محاسبة، POS، بوابات دفع، مستودع) وشو التقارير يلي بدك ياها؟',
            'ar-KH': 'تمام! يحتاج ERP يتصل بأنظمة موجودة؟ (محاسبة، نقاط بيع، دفع) وشو التقارير المطلوبة؟',
            fr: 'Noté ! L\'ERP doit-il se connecter à des systèmes existants ? (logiciel comptable, POS, passerelles de paiement) Et quels rapports/analyses souhaitez-vous ?',
            de: 'Notiert! Soll sich das ERP mit bestehenden Systemen verbinden? (Buchhaltungssoftware, POS, Zahlungsgateways) Und welche Berichte/Analysen benötigen Sie?',
          })
        });
        return { replies, finished: false };
      }

      if (serviceType === 'ai_agent') {
        state.step = ORDER_FLOW.askingBudget;
        state.collected = collected;
        replies.push({
          type: 'text', text: L({
            en: `Got it! Your AI agent "${collected.title}" will ${cleanText}.\n\nWhat is your estimated budget for this project? (e.g., $1,500, $3,000, or "flexible")`,
            ar: `تمام! وكيل الذكاء الاصطناعي "${collected.title}" رح ${cleanText}.\n\nما هي الميزانية التقديرية لهذا المشروع؟ (مثلاً: $1,500، $3,000، أو "مرنة")`,
            'ar-LB': `تمام! الشات بوت "${collected.title}" رح ${cleanText}.\n\nقديه الميزانية التقريبية للمشروع؟ (مثلاً: $1,500 أو "قابل للنقاش")`,
            'ar-KH': `تمام! شات بوت "${collected.title}" رح ${cleanText}.\n\nكم الميزانية المتوقعة للمشروع؟ (مثلاً: $1,500، $3,000، أو "مرنة")`,
            fr: `Compris ! Votre agent IA "${collected.title}" va ${cleanText}.\n\nQuel est votre budget estimé pour ce projet ? (ex : 1 500 €, 3 000 €, ou "flexible")`,
            de: `Verstanden! Ihr KI-Assistent "${collected.title}" wird ${cleanText}.\n\nWie hoch ist Ihr geschätztes Budget für dieses Projekt? (z.B. 1.500 €, 3.000 € oder "flexibel")`,
          })
        });
        return { replies, finished: false };
      }

      // Default description step
      collected.desc = cleanText;
      state.step = ORDER_FLOW.askingBudget;
      state.collected = collected;
      replies.push({
        type: 'text', text: L({
          en: 'What is your estimated budget for this project? (e.g., $1,500, $5,000, or "flexible")',
          ar: 'ما هي الميزانية التقديرية لهذا المشروع؟ (مثلاً: $1,500، $5,000، أو "مرنة")',
          'ar-LB': 'قديه الميزانية التقديرية للمشروع؟ (مثلاً: $1,500 أو "قابل للنقاش")',
          'ar-KH': 'كم الميزانية المتوقعة للمشروع؟ (مثلاً: $1,500، $5,000، أو "مرنة")',
          fr: 'Quel est votre budget estimé pour ce projet ? (ex: 1 500 €, 5 000 €, ou "flexible")',
          de: 'Wie hoch ist Ihr geschätztes Budget für dieses Projekt? (z.B. 1.500 €, 5.000 € oder "flexibel")',
        })
      });
      return { replies, finished: false };
    }

    // ---- Budget ----
    case ORDER_FLOW.askingBudget: {
      collected.budget = cleanText;

      if (serviceType === 'graduation') {
        collected.techReqs = cleanText;
        collected.desc = [collected.desc, cleanText].filter(Boolean).join(', ');
        state.step = ORDER_FLOW.askingType;
        state.collected = collected;
        replies.push({
          type: 'text', text: L({
            en: 'Got it! What are your technical requirements? (e.g., programming languages, frameworks, tools) And do you have any specific features or pages you need?\n\nWhat is your estimated budget for this project? (e.g., $1,500, $5,000, or "flexible")',
            ar: 'تمام! ما هي المتطلبات التقنية؟ (مثلاً: لغات البرمجة، الأطر البرمجية، الأدوات) هل عندك ميزات أو صفحات محددة مطلوبة؟\n\nما هي الميزانية التقديرية لهذا المشروع؟ (مثلاً: $1,500، $5,000، أو "مرنة")',
            'ar-LB': 'منيح! شو المتطلبات التقنية؟ (مثلاً: لغات برمجة، فريم ورك، أدوات) وعندك ميزات أو صفحات محددة مطلوبة؟\n\nقديه الميزانية التقديرية للمشروع؟ (مثلاً: $1,500 أو "قابل للنقاش")',
            'ar-KH': 'تمام! شو المتطلبات التقنية؟ وشو الميزات أو الصفحات المطلوبة؟\n\nكم الميزانية المتوقعة للمشروع؟ (مثلاً: $1,500، $5,000، أو "مرنة")',
            fr: 'Noté ! Quelles sont les exigences techniques ? (ex : langages, frameworks, outils) Et avez-vous des fonctionnalités ou pages spécifiques ?\n\nQuel est votre budget estimé pour ce projet ? (ex : 1 500 €, 5 000 €, ou "flexible")',
            de: 'Notiert! Was sind die technischen Anforderungen? (z.B. Programmiersprachen, Frameworks, Tools) Und haben Sie spezifische Funktionen oder Seiten?\n\nWie hoch ist Ihr geschätztes Budget für dieses Projekt? (z.B. 1.500 €, 5.000 € oder "flexibel")',
          })
        });
        return { replies, finished: false };
      }

      // Default budget step
      state.step = ORDER_FLOW.askingDeadline;
      state.collected = collected;
      replies.push({
        type: 'text', text: L({
          en: 'When do you need this completed? (e.g., "in 2 weeks", "end of next month", or "ASAP")',
          ar: 'ما هو الموعد النهائي المطلوب؟ (مثلاً: "خلال أسبوعين"، "نهاية الشهر القادم"، أو "عاجل")',
          'ar-LB': 'أيمتى بدك المشروع يكون جاهز؟ (مثلاً: "بعد جمعتين"، أو "بأسرع وقت")',
          'ar-KH': 'متى تحتاج ينتهي المشروع؟ (مثلاً: "خلال أسبوعين"، أو "في أسرع وقت")',
          fr: 'Pour quand avez-vous besoin de ce projet ? (ex: "dans 2 semaines", "fin du mois")',
          de: 'Bis wann benötigen Sie das Projekt? (z.B. "in 2 Wochen", "Ende nächsten Monats")',
        })
      });
      return { replies, finished: false };
    }

    // ---- Budget (graduation only via askingType) ----
    case ORDER_FLOW.askingType: {
      if (serviceType === 'graduation') {
        collected.budget = cleanText;
        collected.desc = [collected.desc, collected.techReqs, cleanText].filter(Boolean).join(', ');
        state.step = ORDER_FLOW.askingDeadline;
        state.collected = collected;
        replies.push({
          type: 'text', text: L({
            en: 'When is your graduation deadline / submission date? (e.g., "in 3 weeks", "June 15", "ASAP")',
            ar: 'متى موعد التسليم / نهائي التخرج؟ (مثلاً: "خلال 3 أسابيع"، "15 يونيو"، "عاجل")',
            'ar-LB': 'أيمتى موعد التسليم / نهائي التخرج؟ (مثلاً: "بعد 3 أسابيع"، "15حزيران"، "بأسرع وقت")',
            'ar-KH': 'متى موعد التسليم / نهائي التخرج؟ (مثلاً: "خلال 3 أسابيع"، "15 يونيو")',
            fr: 'Quelle est votre date limite de remise / de soutenance ? (ex : "dans 3 semaines", "15 juin", "ASAP")',
            de: 'Wann ist Ihre Abgabefrist / Prüfungsfrist? (z.B. "in 3 Wochen", "15. Juni", "dringend")',
          })
        });
        return { replies, finished: false };
      }
      return { replies: [], finished: false };
    }

    // ---- Deadline ----
    case ORDER_FLOW.askingDeadline: {
      collected.deadline = cleanText;
      state.step = ORDER_FLOW.confirming;
      state.collected = collected;
      replies.push({
        type: 'text', text: L({
          en: 'Almost done! Please share your contact info (email / phone number / WhatsApp) so Kathy can follow up with you. Or type "skip".',
          ar: 'قاربنا على الانتهاء! يرجى مشاركة معلومات التواصل (البريد / رقم الهاتف / واتساب) للتواصل معك مباشرة. أو اكتب "تخطي".',
          'ar-LB': 'خلصنا تقريباً! ياريت تترك إيميلك أو رقم الـ WhatsApp ليواصل معك الكادر. أو اكتب "skip".',
          'ar-KH': 'تقريباً خلصنا! يا ليت تترك ايميلك أو رقم الواتساب عشان نتواصل وياك. أو اكتب "تخطي".',
          fr: 'Presque terminé ! Veuillez laisser vos coordonnées (email / téléphone / WhatsApp) pour le suivi. Ou tapez "skip".',
          de: 'Fast fertig! Bitte hinterlassen Sie Ihre Kontaktdaten (E-Mail / Telefon / WhatsApp) für die Kontaktaufnahme. Oder tippen Sie "skip".',
        })
      });
      return { replies, finished: false };
    }

    case ORDER_FLOW.confirming:
      if (cleanText.toLowerCase() !== 'skip') {
        collected.contact = cleanText;
      }
      state.step = ORDER_FLOW.done;
      state.collected = collected;
      return { replies, finished: true };

    default:
      return { replies: [], finished: false };
  }
};

// ---- Core: handleMessage processes a user message ----

const handleMessage = async ({ sessionId, channel = 'web', text = '', lang: langHint }) => {
  const session = await db.getSession(sessionId);
  const langDetect = detectLang(text);
  const detectedLang = langDetect.lang;
  const dialect = langDetect.dialect;
  const arabizi = langDetect.arabizi;

  // Auto-detect language on every message (no lock)
  const lang = detectedLang || langHint || 'en';

  await db.incrementMessages(sessionId);
  const emotion = emotionScores(text.toLowerCase(), lang);
  await db.addMessage(sessionId, {
    role: 'user',
    content: text,
    lang,
    emotion: emotion.label,
    intent: null,
    kb_score: 0,
    escalated: 0,
  });

  const replies = [];
  let L = (translations) => translations[lang] || translations.en;
  const orderState = getOrderState(sessionId);

  // Arabizi transliteration: if user writes in Arabizi, reply in Arabizi too
  const T = (text, forceArabizi) => (forceArabizi || arabizi) ? arabiziTransliterate(text) : text;

  // Post-process replies: transliterate all text if arabizi mode
  const finalizeReplies = (result, forceArabizi) => {
    if ((forceArabizi || arabizi) && result.replies) {
      for (const r of result.replies) {
        if (r.text) r.text = T(r.text, forceArabizi);
        if (r.suggestions && Array.isArray(r.suggestions)) r.suggestions = r.suggestions.map(s => typeof s === 'string' ? T(s, forceArabizi) : s);
      }
    }
    return result;
  };

  // 1. Mid-Order Flow continuation
  if (orderState.step !== ORDER_FLOW.idle) {
    // If user is switching to a new intent (consultation, help me think, etc.), reset order state and fall through
    const lowerForReset = text.toLowerCase();
    const isSwitchingIntent = HELP_ME_THINK_PATTERNS.some(p => p.test(text)) ||
      /\b(?:talk|speak|chat|connect|reach|contact|book|schedule)\s+(?:to\s+|with\s+)?(?:kathy|kawthar)\b/i.test(lowerForReset) ||
      /\b(?:help\s+me\s+(?:gather|collect|organize|figure|think|clarify|find))\b/i.test(lowerForReset) ||
      THANK_YOU_PATTERNS.some(p => p.test(text));
    if (isSwitchingIntent) {
      resetOrderState(sessionId);
    } else {

    if (!orderState.lang && detectedLang) orderState.lang = detectedLang;
    const orderLang = orderState.lang || lang;
    L = (translations) => translations[orderLang] || translations.en;

    // Check if user is asking a question instead of answering the current step
    if (looksLikeQuestion(text)) {
      const ctx = serviceContexts.get(sessionId);
      const activeService = ctx?.serviceType || orderState.serviceType || 'unknown';
      const serviceName = SERVICE_TYPES[activeService]?.[orderLang] || SERVICE_TYPES[activeService]?.en || activeService;

      const kbContext = getRelevantKBContext(text, orderLang);
      const history = await db.getMessages(sessionId, 6) || [];
      let answer = '';
      if (llmConfigured) {
        const serviceHint = `[Service context: ${serviceName}. The user is currently in an order flow for ${serviceName}. Answer their question about this service specifically.]`;
        answer = await generateSmartAnswer(orderLang, `${serviceHint} ${text}`, kbContext, history);
      }
      if (!answer) {
        const engineResult = executeThinkingEngine(text, orderLang);
        answer = engineResult.answer;
      }
      if (!answer) {
        answer = smartFallbackAnswer(text, orderLang, kbContext);
      }

      const stepPrompts = {
        [ORDER_FLOW.askingTitle]: L({
          en: `\n\nNow, let's continue — what's the name or purpose of your ${serviceName}?`,
          ar: `\n\nخلنا نكمل — شو اسم أو غرض ${serviceName} يلي بدك ياه؟`,
          'ar-LB': `\n\nيللا نكمّل — شو اسم أو غرض ${serviceName} يلي بدك ياه؟`,
          'ar-KH': `\n\nخلنا نكمّل — شو اسم أو غرض ${serviceName} يلي بدك ياه؟`,
          fr: `\n\nContinuons — quel est le nom ou l'objectif de votre ${serviceName} ?`,
          de: `\n\nLassen Sie uns fortfahren — Wie lautet der Name oder Zweck Ihrer ${serviceName}?`,
        }),
        [ORDER_FLOW.askingDesc]: L({
          en: `\n\nLet's continue — can you describe what you need for your ${serviceName}?`,
          ar: `\n\nخلنا نكمل — وصف لنا شو محتاج لـ ${serviceName}؟`,
          'ar-LB': `\n\nيللا نكمّل — وصفلنا شو محتاج لـ ${serviceName}؟`,
          'ar-KH': `\n\nخلنا نكمّل — وصف لنا شو تحتاج لـ ${serviceName}؟`,
          fr: `\n\nContinuons — pouvez-vous décrire ce dont vous avez besoin pour votre ${serviceName} ?`,
          de: `\n\nLassen Sie uns fortfahren — Beschreiben Sie, was Sie für Ihre ${serviceName} benötigen.`,
        }),
        [ORDER_FLOW.askingBudget]: L({
          en: `\n\nBack to your order — what are the technical requirements for this ${serviceName}?`,
          ar: `\n\nنرجع للطلب — ما هي المتطلبات التقنية لهذا الـ ${serviceName}؟`,
          'ar-LB': `\n\nنرجع عالطلب — شو المتطلبات التقنية لـ ${serviceName}؟`,
          'ar-KH': `\n\nنرجع للطلب — شو المتطلبات التقنية لـ ${serviceName}؟`,
          fr: `\n\nRevenons à votre commande — quelles sont les exigences techniques pour ce ${serviceName} ?`,
          de: `\n\nZurück zur Bestellung — Was sind die technischen Anforderungen für diese ${serviceName}?`,
        }),
        [ORDER_FLOW.askingType]: L({
          en: `\n\nBack to your order — what's your estimated budget for this ${serviceName}?`,
          ar: `\n\nنرجع للطلب — ما الميزانية التقديرية لهذا الـ ${serviceName}؟`,
          'ar-LB': `\n\nنرجع عالطلب — قديه الميزانية التقريبية لـ ${serviceName}؟`,
          'ar-KH': `\n\nنرجع للطلب — كم الميزانية المتوقعة لـ ${serviceName}؟`,
          fr: `\n\nRevenons à votre commande — quel est votre budget estimé pour ce ${serviceName} ?`,
          de: `\n\nZurück zur Bestellung — Wie hoch ist Ihr geschätztes Budget für diese ${serviceName}?`,
        }),
        [ORDER_FLOW.askingDeadline]: L({
          en: `\n\nAlmost done! When do you need your ${serviceName} completed?`,
          ar: `\n\nتقريباً خلصنا! متى تحتاج ${serviceName} ينتهي؟`,
          'ar-LB': `\n\nخلصنا تقريباً! أيمتى بدك ${serviceName} يكون جاهز؟`,
          'ar-KH': `\n\nتقريباً خلصنا! متى تحتاج ${serviceName} ينتهي؟`,
          fr: `\n\nPresque terminé ! Quand avez-vous besoin que votre ${serviceName} soit terminé ?`,
          de: `\n\nFast fertig! Bis wann benötigen Sie Ihre ${serviceName}?`,
        }),
        [ORDER_FLOW.confirming]: L({
          en: `\n\nLet's finalize — please share your contact info (email/phone/WhatsApp) so Kathy can reach you.`,
          ar: `\n\nخلنا ننهي — شاركنا معلومات التواصل عشان Kathy تتواصل معك.`,
          'ar-LB': `\n\nخلصنا — شاركنا بيانات التواصل ليكث Kathy يتواصل معك.`,
          'ar-KH': `\n\nخلنا ننهي — شاركنا بيانات التواصل عشان Kathy يتواصل معك.`,
          fr: `\n\nFinalisons — partagez vos coordonnées pour que Kathy puisse vous contacter.`,
          de: `\n\nLassen Sie uns abschließen — teilen Sie Ihre Kontaktdaten mit, damit Kathy Sie erreichen kann.`,
        }),
      };
      const followUp = stepPrompts[orderState.step] || '';
      const fullAnswer = `${answer}${followUp}`;
      replies.push({ type: 'text', text: fullAnswer });
      await db.addMessage(sessionId, { role: 'bot', content: fullAnswer, lang: orderLang, emotion: emotion.label, intent: 'answer_in_order_flow', kb_score: 1, escalated: 0 });
      return finalizeReplies({ replies, lang: orderLang, flowReset: false }, orderLang === 'ar-LB' || orderLang === 'ar-KH');
    }

    // Check if user is mentioning a different service type mid-order → redirect
    const cleanInput = text.trim();
    const lower = cleanInput.toLowerCase();
    const hasOrderIntent = /\b(?:want|need|looking\s+for|interested\s+in|build|make|create|order|hire|get|buy|أريد|بدي|ابي|حاب|أبي)\b/i.test(lower) || /(?:bde|baddi|beddi|badde)/i.test(lower);
    let detectedNewService = null;
    if (hasOrderIntent) {
      for (const [serviceType, serviceInfo] of Object.entries(SERVICE_TYPES)) {
        if (serviceType === orderState.serviceType) continue;
        if (serviceInfo.keywords.some(kw => lower.includes(kw))) {
          detectedNewService = serviceType;
          break;
        }
      }
    }
    if (detectedNewService) {
      const serviceName = SERVICE_TYPES[detectedNewService]?.[orderLang] || SERVICE_TYPES[detectedNewService]?.en || detectedNewService;
      const currentServiceName = SERVICE_TYPES[orderState.serviceType]?.[orderLang] || SERVICE_TYPES[orderState.serviceType]?.en || orderState.serviceType;
      const switchMsg = L({
        en: `No problem! I'll switch you from ${currentServiceName} to **${serviceName}**. Let's start fresh! 🚀\n\nWhat's the name or purpose of your ${serviceName}?`,
        ar: `ما في مشكلة! رح أنتقل من ${currentServiceName} إلى **${serviceName}**.خلنا نبدأ من جديد! 🚀\n\nشو اسم أو غرض ${serviceName} يلي بدك ياه؟`,
        'ar-LB': `لا مشكلة! رح ننتقل من ${currentServiceName} لـ **${serviceName}**.يللا نبدأ من جديد! 🚀\n\nشو اسم أو غرض ${serviceName} يلي بدك ياه؟`,
        'ar-KH': `ما في مشكلة! رح ننتقل من ${currentServiceName} إلى **${serviceName}**.خلنا نبدأ من جديد! 🚀\n\nشو اسم أو غرض ${serviceName} يلي بدك ياه؟`,
        fr: `Pas de problème ! Je vous transfère de ${currentServiceName} à **${serviceName}**. Recommencent à zéro ! 🚀\n\nQuel est le nom ou l'objectif de votre ${serviceName} ?`,
        de: `Kein Problem! Wir wechseln von ${currentServiceName} zu **${serviceName}**. Fangen wir neu an! 🚀\n\nWie lautet der Name oder Zweck Ihrer ${serviceName}?`,
      });
      // Reset order to the new service
      orderState.step = ORDER_FLOW.askingTitle;
      orderState.serviceType = detectedNewService;
      orderState.lang = orderLang;
      orderState.collected = {};
      if (detectedNewService === 'website') {
        const initialType = detectWebsiteTypeFromTitle(text.toLowerCase());
        if (initialType) orderState.collected.websiteType = initialType;
      }
      serviceContexts.set(sessionId, { serviceType: detectedNewService, since: Date.now() });
      replies.push({ type: 'text', text: switchMsg });
      await db.addMessage(sessionId, { role: 'bot', content: switchMsg, lang: orderLang, emotion: 'happy', intent: 'order_switch_service', kb_score: 1, escalated: 0 });
      return finalizeReplies({ replies, lang: orderLang, flowReset: false }, orderLang === 'ar-LB' || orderLang === 'ar-KH');
    }

    const result = advanceOrderFlow(orderState, text, orderLang);
    if (result.replies && result.replies.length > 0) {
      result.replies.forEach(r => replies.push(r));
    }
    if (result.finished) {
      const order = orderState.collected;
      const newOrder = await db.createOrder(sessionId, {
        service_title: order.title,
        description: order.desc,
        budget: order.budget,
        deadline: order.deadline,
        contact: order.contact,
        lang: orderLang,
        channel,
      });

      const emailBody = buildOrderEmailBody(newOrder);
      await sendEmail({
        type: 'new_order',
        subject: `New Order Received: ${order.title}`,
        body: emailBody,
        recipient: OWNER_EMAIL,
      });

      const isGraduation = orderState.serviceType === 'graduation';
      const fieldLine = isGraduation && order.desc ? `\n• Field of Study: ${order.desc}` : '';
      const techLine = isGraduation && order.techReqs ? `\n• Technical Requirements: ${order.techReqs}` : '';
      const budgetLine = isGraduation ? (order.budget ? `\n• Budget: ${order.budget}` : '') : `\n• Budget: ${order.budget}`;
      const detailsLine = isGraduation ? '' : `\n• Details: ${order.desc}`;
      const deadlineLabel = isGraduation ? `\n• Submission Deadline: ${order.deadline}` : `\n• Timeline: ${order.deadline}`;

      const confirmResponses = {
        en: `🎉 Order Successfully Submitted!\n\n📋 Summary:\n• Service: ${order.title}${detailsLine}${fieldLine}${techLine}${budgetLine}${deadlineLabel}${order.contact ? `\n• Contact: ${order.contact}` : ''}\n\nKathy will review your requirements and reach out to you shortly!`,
        ar: `🎉 تم تسجيل طلبك بنجاح!\n\n📋 المُلخص:\n• الخدمة: ${order.title}${detailsLine}${fieldLine}${techLine}${budgetLine}${deadlineLabel}${order.contact ? `\n• طريقة التواصل: ${order.contact}` : ''}\n\nسيقوم فريقنا بقيادة Kathy بمراجعة الطلب والتواصل معك قريباً!`,
        'ar-LB': `🎉 سجلنا طلبك بنجاح!\n\n📋 المُلخص:\n• الخدمة: ${order.title}${detailsLine}${fieldLine}${techLine}${budgetLine}${deadlineLabel}${order.contact ? `\n• التواصل: ${order.contact}` : ''}\n\nKathy والفريق رح يراجعو الطلب ويحكوك بأقرب وقت!`,
        'ar-KH': `🎉 تم تسجيل طلبك بنجاح!\n\n📋 الملخص:\n• الخدمة: ${order.title}${detailsLine}${fieldLine}${techLine}${budgetLine}${deadlineLabel}${order.contact ? `\n• للتواصل: ${order.contact}` : ''}\n\nKathy والفريق بيتواصلون وياك قريب!`,
        fr: `🎉 Commande enregistrée avec succès !\n\n📋 Résumé :\n• Service : ${order.title}${detailsLine}${fieldLine}${techLine}${budgetLine}${deadlineLabel}${order.contact ? `\n• Contact : ${order.contact}` : ''}\n\nNotre équipe va examiner votre demande et Kathy vous recontactera sous peu !`,
        de: `🎉 Bestellung erfolgreich übermittelt!\n\n📋 Zusammenfassung:\n• Service: ${order.title}${detailsLine}${fieldLine}${techLine}${budgetLine}${deadlineLabel}${order.contact ? `\n• Kontakt: ${order.contact}` : ''}\n\nUnser Team wird Ihr Anliegen prüfen und Kathy wird sich in Kürze bei Ihnen melden!`,
      };
      const confirmText = confirmResponses[orderLang] || confirmResponses.en;
      replies.push({ type: 'text', text: confirmText });
      replies.push({ type: 'suggestions', text: 'What next?', suggestions: getPredefinedQuestions(orderLang) });
      resetOrderState(sessionId);
      await db.addMessage(sessionId, { role: 'bot', content: confirmText, lang: orderLang, emotion: 'happy', intent: 'order_confirmed', kb_score: 1, escalated: 0 });
    }
    const forceArabizi = orderLang === 'ar-LB' || orderLang === 'ar-KH';
    return finalizeReplies({ replies, lang: orderLang, flowReset: true, finished: result.finished }, forceArabizi);
    } // end else (order flow)
  }

  // 2. Check rating submission
  const ratingMatch = text.match(RATING_PATTERN);
  if (ratingMatch) {
    const stars = parseInt(ratingMatch[1], 10);
    const comment = ratingMatch[2] || undefined;
    const ratingResult = await db.saveRating(sessionId, { stars, comment, lang });
    const ratingResponses = {
      en: `${emotion.empathyPrefix}Thank you for your ⭐ ${stars}/5 rating! ${ratingResult.badge ? `You earned the "${ratingResult.badge}" badge!` : ''}\nYour feedback means a lot to us!`,
      ar: `${emotion.empathyPrefix}شكراً جزيلاً لتقييمك ⭐ ${stars}/5! ${ratingResult.badge ? `لقد حصلت على وسام "${ratingResult.badge}"!` : ''}\nرأيك يساعدنا دائماً على التحسين.`,
      'ar-LB': `${emotion.empathyPrefix}يسلمو كتير ع تقييمك ⭐ ${stars}/5! ${ratingResult.badge ? `أخذت باج "${ratingResult.badge}"!` : ''}\nملاحظاتك بتهمنا كتير.`,
      'ar-KH': `${emotion.empathyPrefix}مشكور وايد على التقييم ⭐ ${stars}/5! ${ratingResult.badge ? `حصلت على شارة "${ratingResult.badge}"!` : ''}\nملاحظاتك تهمنا وايد.`,
      fr: `${emotion.empathyPrefix}Merci pour votre note de ⭐ ${stars}/5 ! ${ratingResult.badge ? `Vous avez gagné le badge "${ratingResult.badge}" !` : ''}`,
      de: `${emotion.empathyPrefix}Vielen Dank für Ihre Bewertung ⭐ ${stars}/5! ${ratingResult.badge ? `Sie haben das Abzeichen "${ratingResult.badge}" erhalten!` : ''}`,
    };
    const replyMsg = ratingResponses[lang] || ratingResponses.en;
    replies.push({ type: 'text', text: replyMsg });
    await db.addMessage(sessionId, { role: 'bot', content: replyMsg, lang, emotion: 'happy', intent: 'rating', kb_score: 1, escalated: 0 });
    return finalizeReplies({ replies, lang, flowReset: true });
  }

  // 2. Intent Detection
  const intent = detectIntent(text, lang, dialect, arabizi);

  // 2a. Typo detection — show corrections but still process original intent
  const typoCorrections = detectTypos(text, lang);
  if (typoCorrections.length > 0) {
    const typoMsg = {
      en: `📝 Did you mean: **${typoCorrections.map(c => c.correct).join(', ')}**?`,
      ar: `📝 قصدك: **${typoCorrections.map(c => c.correct).join('، ')}**؟`,
      'ar-LB': `📝 قصدك: **${typoCorrections.map(c => c.correct).join('، ')}**؟`,
      'ar-KH': `📝 قصدك: **${typoCorrections.map(c => c.correct).join('، ')}**؟`,
      fr: `📝 Vouliez-vous dire : **${typoCorrections.map(c => c.correct).join(', ')}** ?`,
      de: `📝 Meinten Sie: **${typoCorrections.map(c => c.correct).join(', ')}**?`,
    };
    replies.push({ type: 'text', text: typoMsg[lang] || typoMsg.en });
  }

  // 2c. Check if user is in a consultation multi-turn flow
  const pendingConsultation = consultationStates.get(sessionId);

  // Multi-turn: user answered clarifying questions — combine messages and analyze
  if (pendingConsultation && pendingConsultation.step === 'collecting_details') {
    const prevMessages = pendingConsultation.collectedMessages || [];
    prevMessages.push(text);
    const combinedText = prevMessages.join(' ');

    // Re-analyze with combined context
    const analysis = consultationEngine(combinedText, lang);

    // Now transition to collecting_contact
    consultationStates.set(sessionId, { analysis, step: 'collecting_contact', originalMessage: combinedText });

    // Send early notification to Kathy — analysis is ready, contact not yet collected
    const earlyEmailBody = buildConsultationEmailBody({
      originalMessage: combinedText,
      businessTypes: analysis.businessTypes,
      problems: analysis.problems,
      services: analysis.services,
      serviceNames: analysis.serviceNames,
      contact: null,
      lang,
      channel,
      created_at: new Date().toISOString(),
      analysisText: analysis.analysis,
      phase: 'analysis',
    });
    sendEmail({
      type: 'consultation',
      subject: `📋 New Consultation: ${(analysis.serviceNames || analysis.services || ['General'])[0] || 'General'} — ${(analysis.businessTypes || ['Unknown'])[0] || 'User Idea'}`,
      body: earlyEmailBody,
      recipient: OWNER_EMAIL,
    }).catch(err => console.error('[Consultation Early Email Error]', err));

    const consultIntroReplies = {
      en: `I love where this is going! 🔥 Here's what I found after analyzing your idea:`,
      ar: `فكرة رائعة! 🔥 هذا يلي لقيته بعد ما حللت فكرتك:`,
      'ar-LB': `فكرة كتير حلوة! 🔥 هيدا يلي لقيته بعد ما حللت فكرتك:`,
      'ar-KH': `فكرة رائعة! 🔥 هذا يلي لقيته بعد ما حللت فكرتك:`,
      fr: `J'adore où cela mène ! 🔥 Voici ce que j'ai trouvé après avoir analysé votre idée :`,
      de: `Ich liebe, wohin das führt! 🔥 Hier ist, was ich gefunden habe, nachdem ich Ihre Idee analysiert habe:`,
    };
    const introText = consultIntroReplies[lang] || consultIntroReplies.en;

    const consultContactReplies = {
      en: `\n\nWant to bring this to life? Share your contact info (email / phone / WhatsApp) and Kathy will personally help you build this. Or type "skip" to keep exploring with me!`,
      ar: `\n\nبدك تحوّل هال idea لحقيقة؟ شاركنا بيانات التواصل (إيميل / رقم / واتساب) وKathy رح تساعدك تبنيه شخصياً. أو اكتب "خطي" لتكمل تستكشف معي!`,
      'ar-LB': `\n\nبدك تحوّل هالفكرة لحقيقة؟ شاركنا بيانات التواصل (إيميل / رقم / واتساب) وKathy رح تساعدك تبنيه شخصياً. أو اكتب "skip" لتكمل تستكشف معي!`,
      'ar-KH': `\n\nبدك تحوّل هالفكرة لحقيقة؟ شاركنا بيانات التواصل (ايميل / رقم / واتساب) وKathy بتساعدك تبنيه شخصياً. أو اكتب "تخطي" لتكمل تستكشف معي!`,
      fr: `\n\nVous voulez donner vie à cette idée ? Partagez vos coordonnées et Kathy vous aidera personnellement à la construire. Ou tapez "skip" pour continuer à explorer avec moi !`,
      de: `\n\nMöchten Sie diese Idee Realität werden lassen? Teilen Sie Ihre Kontaktdaten und Kathy wird Ihnen persönlich beim Bau helfen. Oder tippen Sie "skip", um weiter mit mir zu erkunden!`,
    };
    const contactText = consultContactReplies[lang] || consultContactReplies.en;

    const fullConsultMsg = `${introText}\n\n${analysis.analysis}${contactText}`;
    replies.push({ type: 'text', text: fullConsultMsg });
    await db.addMessage(sessionId, { role: 'bot', content: fullConsultMsg, lang, emotion: 'helpful', intent: 'consultation', kb_score: 1, escalated: 0 });
    return finalizeReplies({ replies, lang, flowReset: true });
  }

  if (pendingConsultation && pendingConsultation.step === 'collecting_contact') {
    consultationStates.delete(sessionId);
    const contactInfo = text.trim().toLowerCase() === 'skip' ? null : text.trim();

    const analysis = pendingConsultation.analysis;
    const businessLabel = analysis.businessTypes[0] || 'General';
    const serviceLabels = analysis.serviceNames.join(', ') || analysis.services.join(', ');

    // Save consultation to DB & Supabase
    try {
      await db.addMessage(sessionId, {
        role: 'user',
        content: `Consultation request: ${text}`,
        lang,
        emotion: emotion.label,
        intent: 'consultation_contact',
        kb_score: 1,
        escalated: 0,
      });

      const supabase = require('./supabase');
      const ts = new Date().toISOString();
      supabase.saveServiceInquiry({
        user_id: sessionId,
        user_contact: contactInfo || null,
        service_type: serviceLabels || 'consultation',
        business_type: businessLabel !== 'General' ? businessLabel : null,
        details: pendingConsultation.originalMessage || '',
        timestamp: ts
      }).catch(e => console.warn('[Supabase Sync Warn]', e.message));

      if (contactInfo) {
        supabase.saveLead({
          user_id: sessionId,
          contact: contactInfo,
          preferred_service: serviceLabels || 'consultation',
          urgency_level: 'normal',
          timestamp: ts
        }).catch(e => console.warn('[Supabase Sync Warn]', e.message));
      }

      supabase.saveConversation({
        conversation_id: sessionId,
        user_id: sessionId,
        main_intent: 'consultation',
        success: true,
        summary: `Consultation completed for ${businessLabel} (${serviceLabels}). Contact: ${contactInfo || 'Not provided'}.`,
        timestamp: ts
      }).catch(e => console.warn('[Supabase Sync Warn]', e.message));
    } catch (e) {
      console.error('[Consultation DB Error]', e);
    }

    // Send email to Kathy — contact collected, full consultation ready
    const contactEmailBody = buildConsultationEmailBody({
      originalMessage: pendingConsultation.originalMessage,
      businessTypes: analysis.businessTypes,
      problems: analysis.problems,
      services: analysis.services,
      serviceNames: analysis.serviceNames,
      contact: contactInfo,
      lang,
      channel,
      created_at: new Date().toISOString(),
      analysisText: analysis.analysis,
      phase: 'contact',
    });
    sendEmail({
      type: 'consultation',
      subject: `📋 Consultation Contact: ${businessLabel} — ${serviceLabels.substring(0, 50)}`,
      body: contactEmailBody,
      recipient: OWNER_EMAIL,
    }).catch(err => console.error('[Consultation Email Error]', err));

    const consultConfirmReplies = {
      en: contactInfo
        ? `Thank you! Your consultation has been saved and Kathy will reach out to you shortly at **${contactInfo}**. 💛\n\nIn the meantime, feel free to ask me anything about our services, pricing, or capabilities!`
        : `No problem! Your consultation has been saved. Kathy will review your request and get in touch. 💛\n\nYou can also reach Kathy directly:\n📧 kaydeva.godigital@gmail.com\n💬 WhatsApp: +961 71 943 426\n\nFeel free to keep chatting with me!`,
      ar: contactInfo
        ? `شكراً! تم حفظ طلب الاستشارة وسنتواصل معك قريباً على **${contactInfo}**. 💛\n\nفي هالوقت، تقدر تسألني عن أي شيعنا الخدمات！`
        : `لا مشكلة! تم حفظ طلب الاستشارة. ستراجعه Kathy وتتواصل معك. 💛\n\nتقدر تتواصل مع Kathy مباشرة:\n📧 kaydeva.godigital@gmail.com\n💬 واتساب: +961 71 943 426\n\nتقدر تكمل معي!`,
      'ar-LB': contactInfo
        ? `يسلمو! تم حفظ طلب الاستشارة ورح تواصل معك Kathy على **${contactInfo}**. 💛\n\nيللا بدها أي شي عن الخدمات أو الأسعار أسألني!`
        : `لا مشكلة! تم حفظ طلب الاستشارة. رح تراجعه Kathy وتتواصل معك. 💛\n\nتقدر تتواصل مع Kathy مباشرة:\n📧 kaydeva.godigital@gmail.com\n💬 واتساب: +961 71 943 426\n\nتقدر تكمل معي!`,
      'ar-KH': contactInfo
        ? `مشكور! تم حفظ طلب الاستشارة ونتواصل وياك على **${contactInfo}**. 💛\n\nفي هالوقت، أسألني عن أي شي عن الخدمات أو الأسعار!`
        : `ما في مشكلة! تم حفظ طلب الاستشارة. Kathy تراجعه وتتواصل وياك. 💛\n\nتقدر تتواصل مع Kathy مباشرة:\n📧 kaydeva.godigital@gmail.com\n💬 واتساب: +961 71 943 426\n\nتقدر تكمل معي!`,
      fr: contactInfo
        ? `Merci ! Votre consultation a été enregistrée et Kathy vous contactera sous peu au **${contactInfo}**. 💛\n\nEn attendant, n'hésitez pas à me poser des questions sur nos services !`
        : `Pas de problème ! Votre consultation a été enregistrée. Kathy examinera votre demande et vous contactera. 💛\n\nVous pouvez aussi contacter Kathy directement :\n📧 kaydeva.godigital@gmail.com\n💬 WhatsApp : +961 71 943 426\n\nN'hésitez pas à continuer à discuter avec moi !`,
      de: contactInfo
        ? `Vielen Dank! Ihre Beratung wurde gespeichert und Kathy wird sich in Kürze bei Ihnen melden unter **${contactInfo}**. 💛\n\nIn der Zwischenzeit können Sie mir gerne Fragen zu unseren Services stellen!`
        : `Kein Problem! Ihre Beratung wurde gespeichert. Kathy wird Ihre Anfrage prüfen und sich bei Ihnen melden. 💛\n\nSie können Kathy auch direkt erreichen:\n📧 kaydeva.godigital@gmail.com\n💬 WhatsApp: +961 71 943 426\n\nFühlen Sie sich frei, weiter mit mir zu chatten!`,
    };
    const confirmText = consultConfirmReplies[lang] || consultConfirmReplies.en;
    replies.push({ type: 'text', text: confirmText });
    replies.push({ type: 'suggestions', text: 'What next?', suggestions: getPredefinedQuestions(lang) });
    await db.addMessage(sessionId, { role: 'bot', content: confirmText, lang, emotion: 'happy', intent: 'consultation_confirmed', kb_score: 1, escalated: 0 });
    return finalizeReplies({ replies, lang, flowReset: true });
  }

  // 2b. Check if user is responding to "how are you" question
  const pendingHowAreYou = howAreYouState.get(sessionId);
  if (pendingHowAreYou) {
    // Check negative FIRST (before positive) so "not good" doesn't match "good"
    if (isNegativeResponse(text)) {
      howAreYouState.delete(sessionId);
      const negativeReplies = {
        en: `I'm sorry to hear that. 😔 I hope I can make your day a bit better!${SERVICES_LIST.en}`,
        ar: `أعتذر عن ذلك. 😔 أتمنى أقدر أحسّن يومك!${SERVICES_LIST.ar}`,
        'ar-LB': `آسف ع هيك. 😔 يا ريت أقدر أخلي يومك أحلى!${SERVICES_LIST['ar-LB']}`,
        'ar-KH': `السموحه ع هالخبر. 😔 يا ليت أقدر أساعدك وأفضل يومك!${SERVICES_LIST['ar-KH']}`,
        fr: `Je suis désolé d'entendre cela. 😔 J'espère pouvoir améliorer votre journée !${SERVICES_LIST.fr}`,
        de: `Das tut mir leid. 😔 Ich hoffe, ich kann Ihren Tag ein wenig besser machen!${SERVICES_LIST.de}`,
      };
      const responseText = negativeReplies[lang] || negativeReplies.en;
      replies.push({ type: 'text', text: responseText });
      await db.addMessage(sessionId, { role: 'bot', content: responseText, lang, emotion: 'empathetic', intent: 'howareyou_response', kb_score: 1, escalated: 0 });
      return finalizeReplies({ replies, lang, flowReset: true });
    }
    if (isPositiveResponse(text)) {
      howAreYouState.delete(sessionId);
      const positiveReplies = {
        en: `Awesome, love that energy! 😊${SERVICES_LIST.en}`,
        ar: `يسعدني سماع ذلك! 😊${SERVICES_LIST.ar}`,
        'ar-LB': `حلو كتير! 😊${SERVICES_LIST['ar-LB']}`,
        'ar-KH': `أحسن خبر! 😊${SERVICES_LIST['ar-KH']}`,
        fr: `Super d'entendre ça ! 😊${SERVICES_LIST.fr}`,
        de: `Schön zu hören! 😊${SERVICES_LIST.de}`,
      };
      const responseText = positiveReplies[lang] || positiveReplies.en;
      replies.push({ type: 'text', text: responseText });
      await db.addMessage(sessionId, { role: 'bot', content: responseText, lang, emotion: 'happy', intent: 'howareyou_response', kb_score: 1, escalated: 0 });
      return finalizeReplies({ replies, lang, flowReset: true });
    }
  }

  // 3. Process Intent
  if (intent === 'greeting_howareyou') {
    // Combined greeting + how are you: answer both
    howAreYouState.set(sessionId, true);
    const combinedReplies = {
      en: "Hello! 👋 Welcome to Kaydeva digital studio. I'm Kathy's AI assistant — I'm doing great, designing digital brains for projects all day! 😄 How can I help you build your website, dashboard, or mobile app today?",
      ar: 'مرحباً بك! 👋 أهلاً بك في استوديو Kaydeva. أنا المساعد الذكي لـ Kathy — أنا بخير، عم أشتغل على تصميم حلول رقمية للمشاريع طول اليوم! 😄 كيف يمكنني مساعدتك اليوم في بناء موقعك أو لوحة التحكم أو تطبيقك؟',
      'ar-LB': 'أهلا وسهلا! 👋 مرحبتين بك في استوديو Kaydeva. أنا المساعد الذكي لـ Kathy — الحمدلله منيح، عم اشتغل ع حلول رقمية للمشاريع طول اليوم! 😄 شو بتحب نساعدك اليوم؟',
      'ar-KH': 'يا هلا ومرحبا! 👋 حياك الله في استوديو Kaydeva. أنا مساعد Kathy الذكي — الحمدلله بخير، اشتغلت حلول رقمية للمشاريع طول اليوم! 😄 كيف أقدر أساعدك اليوم في مشروعك الرقمي؟',
      fr: "Bonjour ! 👋 Bienvenue chez Kaydeva. Je suis l'assistant IA de Kathy — je vais super, je crée des cerveaux numériques pour des projets toute la journée ! 😄 Comment puis-je vous aider pour votre site web ou application ?",
      de: 'Hallo! 👋 Willkommen bei Kaydeva. Ich bin Kathys KI-Assistent — mir geht\'s super, ich baue digitale Gehirne für Projekte den ganzen Tag! 😄 Wie kann ich Ihnen heute bei Ihrer Website oder App helfen?',
    };
    const greetText = combinedReplies[lang] || combinedReplies.en;
    replies.push({ type: 'text', text: greetText });
    replies.push({ type: 'suggestions', text: 'Quick questions', suggestions: getPredefinedQuestions(lang) });
    await db.addMessage(sessionId, { role: 'bot', content: greetText, lang, emotion: 'happy', intent: 'greeting_howareyou', kb_score: 1, escalated: 0 });
    return finalizeReplies({ replies, lang, suggestions: getPredefinedQuestions(lang), flowReset: true });
  }

  if (intent === 'greeting') {
    const greetings = {
      en: `Hello! 👋 Welcome to Kaydeva digital studio. I'm Kathy's AI assistant. How can I help you build your website, dashboard, or mobile app today?`,
      ar: `مرحباً بك! 👋 أهلاً بك في استوديو Kaydeva للتطوير الرقمي. أنا المساعد الذكي لـ Kathy. كيف يمكنني مساعدتك اليوم في بناء موقعك أو لوحة التحكم أو تطبيقك؟`,
      'ar-LB': `أهلا وسهلا! 👋 مرحبتين بك في استوديو Kaydeva. أنا المساعد الذكي لـ Kathy. شو بتحب نساعدك اليوم؟ موقع، لوحة تحكم، أو تطبيق؟`,
      'ar-KH': `يا هلا ومرحبا! 👋 حياك الله في استوديو Kaydeva. أنا مساعد Kathy الذكي. كيف اقدر أساعدك اليوم في مشروعك الرقمي؟`,
      fr: `Bonjour ! 👋 Bienvenue chez Kaydeva. Je suis l'assistant IA de Kathy. Comment puis-je vous aider pour votre site web, tableau de bord ou application mobile ?`,
      de: `Hallo! 👋 Willkommen bei Kaydeva. Ich bin Kathys KI-Assistent. Wie kann ich Ihnen heute bei Ihrer Website, Ihrem Dashboard oder Ihrer App helfen?`,
    };
    const greetText = greetings[lang] || greetings.en;
    replies.push({ type: 'text', text: greetText });
    replies.push({ type: 'suggestions', text: 'Quick questions', suggestions: getPredefinedQuestions(lang) });
    await db.addMessage(sessionId, { role: 'bot', content: greetText, lang, emotion: 'happy', intent: 'greeting', kb_score: 1, escalated: 0 });
    return finalizeReplies({ replies, lang, suggestions: getPredefinedQuestions(lang), flowReset: true });
  }

  if (intent === 'howareyou') {
    howAreYouState.set(sessionId, true);
    const howAreYouReplies = {
      en: "Hey! 😊 I'm doing great — just designing digital brains for projects all day! 😄 How about you, how's your day going?",
      ar: 'أهلا! 😊 أنا بخير — عم أشتغل على تصميم حلول رقمية للمشاريع طول اليوم! 😄 إنت كيفك، كيف يومك ماشي؟',
      'ar-LB': 'أهلا! 😊 الحمدلله منيح — عم اشتغل ع حلول رقمية للمشاريع طول اليوم! 😄 إنت كيفك، كيف يومك ماشي؟',
      'ar-KH': 'هلا! 😊 الحمدلله بخير — اشتغلت حلول رقمية للمشاريع طول اليوم! 😄 إنت كيفك، كيف يومك؟',
      fr: "Salut ! 😊 Je vais super — je crée des cerveaux numériques pour des projets toute la journée ! 😄 Et vous, comment se passe votre journée ?",
      de: 'Hey! 😊 Mir geht\'s super — ich baue digitale Gehirne für Projekte den ganzen Tag! 😄 Wie läuft Ihr Tag so?',
    };
    const replyText = howAreYouReplies[lang] || howAreYouReplies.en;
    replies.push({ type: 'text', text: replyText });
    await db.addMessage(sessionId, { role: 'bot', content: replyText, lang, emotion: 'happy', intent: 'howareyou', kb_score: 1, escalated: 0 });
    return finalizeReplies({ replies, lang, flowReset: true });
  }

  if (intent === 'thankyou') {
    const thankYouReplies = {
      en: `You're most welcome! 🙏 That's what I'm here for. Whenever you need anything — websites, dashboards, apps, or just a chat — I'm right here! 💛`,
      ar: `العفو! 🙏 هذا واجبي. أي وقت تحتاج أي شي — مواقع، داشبوردات، تطبيقات، أو حتى محادثة — أنا هنا! 💛`,
      'ar-LB': `العفو! 🙏 هيدا شغلي. أي وقت بدك أي شي — مواقع، داشبوردات، تطبيقات، أو حتى سوالف — أنا هون! 💛`,
      'ar-KH': `العفو! 🙏 هذا واجبي. أي وقت تحتاج أي شي — مواقع، داشبوردات، تطبيقات، أو حتى كلام — أنا هنا! 💛`,
      fr: `De rien ! 🙏 C'est ce que je fais. Quand vous avez besoin de quoi que ce soit — sites, tableaux de bord, apps, ou juste discuter — je suis là ! 💛`,
      de: `Gern geschehen! 🙏 Das ist, wofür ich da bin. Immer wenn Sie etwas brauchen — Websites, Dashboards, Apps, oder einfach nur plaudern — bin ich für Sie da! 💛`,
    };
    const replyText = thankYouReplies[lang] || thankYouReplies.en;
    replies.push({ type: 'text', text: replyText });
    replies.push({ type: 'suggestions', text: 'What next?', suggestions: getPredefinedQuestions(lang) });
    await db.addMessage(sessionId, { role: 'bot', content: replyText, lang, emotion: 'happy', intent: 'thankyou', kb_score: 1, escalated: 0 });
    return finalizeReplies({ replies, lang, flowReset: true });
  }

  if (intent === 'contact_kathy') {
    const contactReplies = {
      en: "Great question! 💛 Here's how you can reach Kathy:\n\n📞 **Book a Call** — Simply tap on \"Book a Call\" and send your booking to Kathy. She'll get back to you as soon as possible!\n\n📧 **Email**: kaydeva.godigital@gmail.com\n📸 **Instagram DM**: @codedbykathy\n\nAll of Kathy's connection links can be found in the **Link Tab** on her profile. Feel free to reach out — she'd love to hear from you! 💛",
      ar: "سؤال ممتاز! 💛 إليك طريقة التواصل مع Kathy:\n\n📞 **حجز مكالمة** — ببساطة اضغط على \"Book a Call\" وأرسل حجزك لـ Kathy. ستعود إليك في أقرب وقت ممكن!\n\n📧 **البريد الإلكتروني**: kaydeva.godigital@gmail.com\n📸 **رسالة إنستغرام**: @codedbykathy\n\nجميع روابط التواصل مع Kathy متاحة في **تاب الروابط** على حسابها. لا تتردد في التواصل — ستكون سعيدة بالسماع منك! 💛",
      'ar-LB': "سؤال منيح! 💛 هيك بتقدر تتواصل مع Kathy:\n\n📞 **Book a Call** — اضغط على \"Book a Call\" وبعث حجزك لـ Kathy. رح ترد عليك على طول!\n\n📧 **إيميل**: kaydeva.godigital@gmail.com\n📸 **إنستغرام**: @codedbykathy\n\nكل روابط التواصل مع Kathy موجودة بـ **تاب الروابط** بحسابها. يللا تواصل — رح تفرح فيك! 💛",
      'ar-KH': "سؤال ممتاز! 💛 هذي طريقة التواصل مع Kathy:\n\n📞 **Book a Call** — اضغط على \"Book a Call\" وأرسل حجزك لـ Kathy. بترد عليك على طول!\n\n📧 **ايميل**: kaydeva.godigital@gmail.com\n📸 **انستغرام**: @codedbykathy\n\nكل روابط التواصل مع Kathy موجودة بـ **تاب الروابط** بحسابها. لا تتردد — بتحب تسمع منك! 💛",
      fr: "Excellente question ! 💛 Voici comment contacter Kathy :\n\n📞 **Réserver un appel** — Cliquez simplement sur \"Book a Call\" et envoyez votre réservation à Kathy. Elle vous répondra dès que possible !\n\n📧 **E-mail** : kaydeva.godigital@gmail.com\n📸 **Instagram DM** : @codedbykathy\n\nTous les liens de contact de Kathy se trouvent dans l'**onglet Links** de son profil. N'hésitez pas à la contacter — elle sera ravie d'avoir de vos nouvelles ! 💛",
      de: "Tolle Frage! 💛 So erreichen Sie Kathy:\n\n📞 **Termin buchen** — Klicken Sie einfach auf \"Book a Call\" und senden Sie Ihre Buchung an Kathy. Sie wird sich so schnell wie möglich bei Ihnen melden!\n\n📧 **E-Mail**: kaydeva.godigital@gmail.com\n📸 **Instagram DM**: @codedbykathy\n\nAlle Kontaktdienste von Kathy finden Sie im **Link-Tab** auf ihrem Profil. Zögern Sie nicht, Kathy zu kontaktieren — sie freut sich, von Ihnen zu hören! 💛",
    };
    const contactText = contactReplies[lang] || contactReplies.en;
    replies.push({ type: 'text', text: contactText });
    await db.addMessage(sessionId, { role: 'bot', content: contactText, lang, emotion: 'happy', intent: 'contact_kathy', kb_score: 1, escalated: 0 });
    return finalizeReplies({ replies, lang, flowReset: true });
  }

  if (intent === 'order') {
    const serviceType = detectServiceType(text);

    const serviceResponses = {
      website: L({
        en: "Great choice! 🌐 We build stunning, modern websites — from sleek portfolios to powerful e-commerce stores. Let's make yours stand out!\n\nTell me: What's the name or purpose of your website?",
        ar: "اختيار ممتاز! 🌐 نبني مواقع إلكترونية مذهلة وعصرية — من البورتفوليوهات الأنيقة إلى المتاجر الإلكترونية القوية. خلنا موقعك يبرز!\n\nأخبرني: ما اسم أو غرض موقعك؟",
        'ar-LB': "اختيار منيح! 🌐 بنعمل مواقع حلوة وعصرية — من بورتفوليوهات كتيّرة لمتجرات إلكترونية قوية. يللا نعمل موقعك يبرز!\n\nأخبرني: شو اسم أو غرض موقعك؟",
        'ar-KH': "اختيار ممتاز! 🌐 نبني مواقع حلوة وعصرية — من بورتفوليوهات أنيقة لمتجرات قوية. خلنا موقعك يبرز!\n\nأخبرني: شو اسم أو غرض موقعك؟",
        fr: "Excellent choix ! 🌐 Nous créons des sites web magnifiques et modernes — des portfolios élégants aux boutiques e-commerce puissantes. Faisons ressortir le vôtre !\n\nDites-moi : Quel est le nom ou l'objectif de votre site ?",
        de: "Großartige Wahl! 🌐 Wir erstellen beeindruckende, moderne Websites — von schlanken Portfolios bis hin zu leistungsstarken E-Commerce-Shops. Lassen Sie Ihre Website glänzen!\n\nSagen Sie mir: Wie lautet der Name oder Zweck Ihrer Website?",
      }),
      graduation: L({
        en: "Exciting! 🎓 We'll make your graduation project shine — with clean code, professional design, and impressive functionality. Let's get you that top grade!\n\nTell me: What's your project title or topic?",
        ar: "مثير! 🎓 رح نجعل مشروع تخرجك يلمع — ببرمجة نظيفة، تصميم احترادي، ووظائف مبهرة. خلنا نوصلك لأعلى درجة!\n\nأخبرني: ما عنوان أو موضوع مشروعك؟",
        'ar-LB': "مميز! 🎓 رح نعمل مشروع تخرجك يلعم — ببرمجة نظيفة، ديزاين احترافي، ووظائف تاخذ العقل. يللا نوصلك لأعلى علامة!\n\nأخبرني: شو عنوان أو موضوع مشروعك؟",
        'ar-KH': "مثير! 🎓 رح نجعل مشروع تخرجك يلمع — ببرمجة نظيفة، تصميم احترافي، ووظائف مبهرة. خلنا نوصلك لأعلى علامة!\n\nأخبرني: شو عنوان أو موضوع مشروعك؟",
        fr: "Excitant ! 🎓 Nous ferons briller votre projet de fin d'études — avec un code propre, un design professionnel et des fonctionnalités impressionnantes. Aidons-vous à obtenir la meilleure note !\n\nDites-moi : Quel est le titre ou le sujet de votre projet ?",
        de: "Aufregend! 🎓 Wir lassen Ihr Abschlussprojekt glänzen — mit sauberem Code, professionellem Design und beeindruckender Funktionalität. Holen Sie sich die Bestnote!\n\nSagen Sie mir: Wie lautet der Titel oder das Thema Ihres Projekts?",
      }),
      mobile_app: L({
        en: "Let's build your app! 📱 We create smooth, native-feeling mobile apps for iOS and Android with beautiful UI and solid performance.\n\nTell me: What's the name/purpose of your app?",
        ar: "خلنا نبني تطبيقك! 📱 نبني تطبيقات موبايل سلسة بأداء native لنظامي iOS وAndroid بواجهة جميلة وأداء ممتاز.\n\nأخبرني: ما اسم أو غرض تطبيقك؟",
        'ar-LB': "يللا نبني تطبيقك! 📱 بنعمل تطبيقات موبايل سلسة بتحس فيها لـ iOS و Android بواجهة حلوة وأداء ممتاز.\n\nأخبرني: شو اسم أو غرض تطبيقك؟",
        'ar-KH': "خلنا نبني تطبيقك! 📱 نبني تطبيقات موبايل سلسة بتحس فيها لـ iOS و Android بواجهة حلوة وأداء ممتاز.\n\nأخبرني: شو اسم أو غرض تطبيقك؟",
        fr: "Créons votre appli ! 📱 Nous développons des applications mobiles fluides et naturelles pour iOS et Android avec une belle interface et de hautes performances.\n\nDites-moi : Quel est le nom/l'objectif de votre appli ?",
        de: "Lassen Sie uns Ihre App bauen! 📱 Wir erstellen flüssige, nativ wirkende Mobile Apps für iOS und Android mit schöner UI und solider Leistung.\n\nSagen Sie mir: Wie lautet der Name/Zweck Ihrer App?",
      }),
      dashboard: L({
        en: "Let's build your custom dashboard! 📊 We create powerful, visually stunning dashboards with real-time data, interactive charts, and glassmorphic design.\n\nTell me: What's the name/purpose of your dashboard?",
        ar: "خلنا نبني داشبوردك المخصص! 📊 نبني لوحات تحكم قوية وجميلة مع بيانات لحظية، رسوم بيانية تفاعلية، وتصميم glassmorphic.\n\nأخبرني: ما اسم أو غرض الداشبورد؟",
        'ar-LB': "يللا نبني داشبوردك! 📊 بنعمل داشبوردات قوية وحلوة مع داتا real-time، رسوم بيانية تفاعلية، وديزاين glassmorphic.\n\nأخبرني: شو اسم أو غرض الداشبورد؟",
        'ar-KH': "خلنا نبني داشبوردك! 📊 نبني لوحات تحكم قوية وجميلة مع بيانات لحظية، رسوم بيانية تفاعلية، وتصميم glassmorphic.\n\nأخبرني: شو اسم أو غرض الداشبورد؟",
        fr: "Créons votre tableau de bord sur mesure ! 📊 Nous concevons des tableaux de bord puissants et visuellement impressionnants avec des données en temps réel, des graphiques interactifs et un design glassmorphism.\n\nDites-moi : Quel est le nom/l'objectif de votre tableau de bord ?",
        de: "Lassen Sie uns Ihr individuelles Dashboard bauen! 📊 Wir erstellen leistungsstarke, visuell beeindruckende Dashboards mit Echtzeit-Daten, interaktiven Diagrammen und Glassmorphism-Design.\n\nSagen Sie mir: Wie lautet der Name/Zweck Ihres Dashboards?",
      }),
      ui_ux: L({
        en: "Beautiful! 🎨 We craft intuitive, eye-catching UI/UX designs that users love. From wireframes to polished prototypes.\n\nTell me: What are you designing? (Website, App, Platform)",
        ar: "جميل! 🎨 نصمم واجهات UI/UX بديعة وجذابة يحبها المستخدمون. من الأسلاك التخطيطية إلى النماذج الأولية المُحكمة.\n\nأخبرني: ماذا تصمم؟ (موقع، تطبيق، منصة)",
        'ar-LB': "حلو! 🎨 نعمل تصاميم UI/UX حلوة وجذابة بيحبها المستخدمين. من wireframes لـ prototypes احترافية.\n\nأخبرني: شو بدك تصمم؟ (موقع، تطبيق، منصة)",
        'ar-KH': "جميل! 🎨 نصمم واجهات UI/UX بديعة وجذابة يحبها المستخدمون. من الأسلاك التخطيطية إلى النماذج الأولية.\n\nأخبرني: شو بدك تصمم؟ (موقع، تطبيق، منصة)",
        fr: "Superbe ! 🎨 Nous créons des designs UI/UX intuitifs et attrayants que les utilisateurs adorent. Du wireframe au prototype finalisé.\n\nDites-moi : Que concevez-vous ? (Site, App, Plateforme)",
        de: "Wunderschön! 🎨 Wir gestalten intuitive, augenfällige UI/UX-Designs, die Benutzer lieben. Vom Wireframe bis zum fertigen Prototyp.\n\nSagen Sie mir: Was gestalten Sie? (Website, App, Plattform)",
      }),
      automation: L({
        en: "Smart move! ⚡ We build automation systems that save you hours — from email sequences to full workflow automation.\n\nTell me: What process do you want to automate?",
        ar: "خطوة ذكية! ⚡ نبني أنظمة أتمتة توفر عليك ساعات — من سلاسل الإيميلات إلى أتمتة سير العمل الكاملة.\n\nأخبرني: ما العملية التي تريد أوتومتها؟",
        'ar-LB': "خطوة منيحة! ⚡ بنعمل أنظمة أتمتة بتوف عليك ساعات — من سلاسل الإيميلات لأتمتة الشغل الكاملة.\n\nأخبرني: شو العملية يلي بدك أوتومتها؟",
        'ar-KH': "خطوة ذكية! ⚡ نبني أنظمة أتمتة توفر عليك ساعات — من سلاسل الإيميلات إلى أتمتة سير العمل الكاملة.\n\nأخبرني: شو العملية يلي بدك أوتومتها؟",
        fr: "Bonne décision ! ⚡ Nous créons des systèmes d'automatisation qui vous font gagner des heures — des séquences d'e-mails à l'automatisation complète des flux de travail.\n\nDites-moi : Quel processus voulez-vous automatiser ?",
        de: "Kluge Entscheidung! 🏗️ Wir bauen Automatisierungssysteme, die Ihnen Stunden ersparen — von E-Mail-Sequenzen bis hin zur vollständigen Workflow-Automatisierung.\n\nSagen Sie mir: Welchen Prozess möchten Sie automatisieren?",
      }),
      ai_agent: L({
        en: "Brilliant idea! 🤖 We build intelligent AI agents — chatbots, virtual assistants, and conversational AI that handle customer support, sales, lead qualification, and more.\n\nTell me: What should this AI agent do? And what's its name or purpose?",
        ar: "فكرة رائعة! 🤖 نبني وكلاء ذكاء اصطناعي ذكيين — شات بوتات، مساعدات افتراضية، وذكاء اصطناعي تواصلي يتعامل مع دعم العملاء، المبيعات، تأهيل العملاء المحتملين والمزيد.\n\nأخبرني: شو لازم يسوي هالوكيل؟ وشو اسم أو غرضه؟",
        'ar-LB': "فكرة حلوة! 🤖 بنعمل شات بوتات ذكية ومساعدات افتراضية — بتساعد بالدعم والبيع والمزيد.\n\nأخبرني: شو لازم يسوي هالبوت؟ وشو اسمه؟",
        'ar-KH': "فكرة رائعة! 🤖 نبني شات بوتات ذكية ومساعدات افتراضية — بتساعد بالدعم والبيع والمزيد.\n\nأخبرني: شو لازم يسوي هالبوت؟ وشو اسمه؟",
        fr: "Excellente idée ! 🤖 Nous créons des agents IA intelligents — chatbots, assistants virtuels et IA conversationnelle pour le support client, les ventes, la qualification de leads et plus encore.\n\nDites-moi : Que doit faire cet agent IA ? Et quel est son nom ou son objectif ?",
        de: "Brillante Idee! 🤖 Wir entwickeln intelligente KI-Assistenten — Chatbots, virtuelle Assistenten und Conversational AI für Kundensupport, Vertrieb, Lead-Qualifikation und mehr.\n\nSagen Sie mir: Was soll dieser KI-Assistent tun? Und wie lautet sein Name oder Zweck?",
      }),
      crm: L({
        en: "Excellent choice! 📇 We build powerful CRM systems to manage your customer relationships, track leads, automate follow-ups, and boost sales.\n\nTell me: What's the name/purpose of your CRM?",
        ar: "اختيار ممتاز! 📇 نبني أنظمة CRM قوية لإدارة علاقات عملائك، وتتبع العملاء المحتملين، وأتمتة المتابعة، وتعزيز المبيعات.\n\nأخبرني: ما اسم أو غرض نظام CRM؟",
        'ar-LB': "اختيار منيح! 📇 بنعمل سيستم CRM قوي لمتابعة الزباين والـ Leads والأوتوميشن.\n\nأخبرني: شو اسم أو غرض الـ CRM؟",
        'ar-KH': "اختيار ممتاز! 📇 نبني أنظمة CRM قوية لإدارة عملائك وتتبع العملاء المحتملين.\n\nأخبرني: شو اسم أو غرض نظام CRM؟",
        fr: "Excellent choix ! 📇 Nous créons des systèmes CRM puissants pour gérer vos relations clients, suivre les prospects et automatiser le suivi.\n\nDites-moi : Quel est le nom/l'objectif de votre CRM ?",
        de: "Großartige Wahl! 📇 Wir erstellen leistungsstarke CRM-Systeme zur Kundenverwaltung, Lead-Verfolgung und Automatisierung.\n\nSagen Sie mir: Wie lautet der Name/Zweck Ihres CRM?",
      }),
      erp: L({
        en: "Great decision! 🏭 We build comprehensive ERP systems that integrate your entire business — inventory, HR, payroll, accounting, sales, and reporting — all in one platform.\n\nTell me: What's the name/purpose of your ERP system?",
        ar: "قرار ذكي! 🏭 نبني أنظمة ERP شاملة تربط جميع عمليات شركتك — المخزون، الموارد البشرية، الرواتب، المحاسبة، المبيعات — في منصة واحدة.\n\nأخبرني: ما اسم أو غرض نظام ERP؟",
        'ar-LB': "قرار منيح! 🏭 بنعمل سيستم ERP شامل يربط كل شغلك — بضائع، موظفين، محاسبة، مبيعات — بمنصة وحدة.\n\nأخبرني: شو اسم أو غرض الـ ERP؟",
        'ar-KH': "قرار ممتاز! 🏭 نبني أنظمة ERP شاملة تربط عمليات شركتك كاملة في منصة واحدة.\n\nأخبرني: شو اسم أو غرض نظام ERP؟",
        fr: "Bonne décision ! 🏭 Nous créons des systèmes ERP complets qui intègrent toutes vos opérations — inventaire, RH, paie, comptabilité, ventes — dans une seule plateforme.\n\nDites-moi : Quel est le nom/l'objectif de votre ERP ?",
        de: "Kluge Entscheidung! 🏨 Wir erstellen umfassende ERP-Systeme, die Ihr gesamtes Geschäft integrieren — Inventar, HR, Lohnbuchhaltung, Buchhaltung, Vertrieb — auf einer Plattform.\n\nSagen Sie mir: Wie lautet der Name/Zweck Ihres ERP-Systems?",
      }),
      unknown: L({
        en: "Awesome! Let's build something extraordinary together. 🚀 Which service are you interested in? (Website, Graduation Project, Mobile App, Dashboard, UI/UX Design, Automation, AI Agent, CRM, ERP)",
        ar: "رائع جداً! يسعدنا العمل على مشروعك. 🚀 أي خدمة تهتم بها؟ (موقع إلكتروني، مشروع تخرج، تطبيق موبايل، لوحة تحكم، تصميم UI/UX، أتمتة، شات بوت، CRM، ERP)",
        'ar-LB': "ع راسي! يللا لنبني شي مميز سوى. 🚀 أي خدمة بدك فيها؟ (موقع، مشروع تخرج، تطبيق، داشبورد، تصميم UI/UX، أتمتة، شات بوت، CRM، ERP)",
        'ar-KH': "ممتاز جداً! حياك ونبدأ في مشروعك. 🚀 أي خدمة تحب فيها؟ (موقع، مشروع تخرج، تطبيق، لوحة تحكم، تصميم UI/UX، أتمتة، شات بوت، CRM، ERP)",
        fr: "Super ! Créons quelque chose d'extraordinaire ensemble. 🚀 Quel service vous intéresse ? (Site Web, Projet de fin d'études, App mobile, Tableau de bord, Design UI/UX, Automatisation, Agent IA, CRM, ERP)",
        de: "Großartig! Lassen Sie uns etwas Außergewöhnliches schaffen. 🚀 Welchen Service möchten Sie? (Website, Abschlussprojekt, Mobile App, Dashboard, UI/UX Design, Automatisierung, KI-Assistent, CRM, ERP)",
      }),
    };

    const orderStartMsg = serviceResponses[serviceType] || serviceResponses.unknown;
    replies.push({ type: 'text', text: orderStartMsg });
    orderState.step = ORDER_FLOW.askingTitle;
    orderState.serviceType = serviceType;
    orderState.lang = lang;
    orderState.collected = {};
    if (serviceType === 'website') {
      const initialType = detectWebsiteTypeFromTitle(text.toLowerCase());
      if (initialType) orderState.collected.websiteType = initialType;
    }
    serviceContexts.set(sessionId, { serviceType, since: Date.now() });
    await db.addMessage(sessionId, { role: 'bot', content: orderStartMsg, lang, emotion: 'happy', intent: 'order_start', kb_score: 1, escalated: 0 });
    return finalizeReplies({ replies, lang, flowReset: true });
  }

  if (intent === 'creativity') {
    const creativityResponses = {
      en: `💡 **Creativity Mode Activated!**\nAt Kaydeva, we create high-impact digital experiences:\n\n• **Cinematic Dashboards**: Dark-mode glassmorphism with real-time dynamic data widgets.\n• **Scroll-Based Storytelling**: Interactive web pages that react to scroll with fluid 3D elements.\n• **AI Personalization**: Intelligent UI that adapts to user behavior & sentiment.\n• **Micro-Animations**: Smooth interactions using state-of-the-art web technology.\n\nTell us your project concept and we'll craft a custom innovation proposal for you!`,
      ar: `💡 **تم تفعيل وضع الإبداع!**\nفي Kaydeva نبني تجارب رقمية فائقة التميز:\n\n• **لوحات تحكم سينمائية**: تصميم Glassmorphic داكن مع أدوات تفاعلية في الوقت الحقيقي.\n• **سرد القصص بالتمرير**: صفحات ويب تتفاعل بسلاسة مع التمرير وتأثيرات ثلاثية الأبعاد.\n• **تخصيص بالذكاء الاصطناعي**: واجهات تتكيف مع سلوك وتفاعل الزائر.\n• **تفاعلات دقيقة**: حركات فائقة النعومة بأحدث تقنيات الويب.\n\nشاركنا فكرتك وسنصيغ لك مقترحاً مبتكراً فريداً!`,
      'ar-LB': `💡 **وضع الإبداع شغال!**\nبـ Kaydeva بنعمل ديزاينات تاخد العقل:\n\n• **داشبوردات سينمائية**: أشكال Glassmorphism داكنة مع تفاعلات حية.\n• **Storytelling بالتمرير**: مواقع بتتفاعل بسلاسة مع الـ Scroll.\n• **ذكاء اصطناعي ذكي**: واجهة بتفهم وتتأقلم مع المستخدم.\n\nخبرنا عن فكرتك وبنبتكرلك أحلى سيناريو!`,
      'ar-KH': `💡 **تم تفعيل وضع الإبداع!**\nفي Kaydeva نقدم لك حلول رقمية مبتكرة جداً:\n\n• **لوحات تحكم سينمائية**: تصاميم داكنة راقية مع بيانات تفاعلية.\n• **سرد القصص بالتمرير**: صفحات تتفاعل مع حركة المستخدم.\n• **تخصيص بالذكاء الاصطناعي**: واجهات ذكية تتأقلم مع الزائر.\n\nأعطنا فكرتك ونجهز لك مقترح مبتكر وخرافي!`,
      fr: `💡 **Mode Créativité Activé !**\nChez Kaydeva, nous créons des expériences numériques captivantes :\n\n• **Tableaux de bord cinématiques** : Glassmorphism sombre avec widgets dynamiques.\n• **Narration interactive** : Pages web réagissant au défilement avec éléments 3D.\n• **Personnalisation par IA** : Interface adaptée au comportement de l'utilisateur.\n\nPartagez votre idée et nous créerons une proposition sur mesure !`,
      de: `💡 **Kreativitätsmodus Aktiviert!**\nBei Kaydeva schaffen wir digitale Erlebnisse mit hohem Impact:\n\n• **Cinematic Dashboards**: Dark-Mode Glassmorphism mit Echtzeit-Widgets.\n• **Scroll-basiertes Storytelling**: Interaktive Webseiten mit 3D-Elementen.\n• **KI-Personalisierung**: Intelligente UI, die sich an das Verhalten anpasst.\n\nErzählen Sie uns Ihre Idee und wir erstellen ein maßgeschneidertes Konzept!`,
    };
    const creativeMsg = creativityResponses[lang] || creativityResponses.en;
    replies.push({ type: 'text', text: creativeMsg });
    await db.addMessage(sessionId, { role: 'bot', content: creativeMsg, lang, emotion: 'creative', intent: 'creativity', kb_score: 1, escalated: 0 });
    return finalizeReplies({ replies, lang, flowReset: true });
  }

  if (intent === 'consultation') {
    const analysis = consultationEngine(text, lang);
    consultationStates.set(sessionId, { analysis, step: 'collecting_contact', originalMessage: text });

    // Send early notification to Kathy — analysis is ready, contact not yet collected
    const earlyEmailBody = buildConsultationEmailBody({
      originalMessage: text,
      businessTypes: analysis.businessTypes,
      problems: analysis.problems,
      services: analysis.services,
      serviceNames: analysis.serviceNames,
      contact: null,
      lang,
      channel,
      created_at: new Date().toISOString(),
      analysisText: analysis.analysis,
      phase: 'analysis',
    });
    sendEmail({
      type: 'consultation',
      subject: `📋 New Consultation: ${(analysis.serviceNames || analysis.services || ['General'])[0] || 'General'} — ${(analysis.businessTypes || ['Unknown'])[0] || 'User Idea'}`,
      body: earlyEmailBody,
      recipient: OWNER_EMAIL,
    }).catch(err => console.error('[Consultation Early Email Error]', err));

    const consultIntroReplies = {
      en: `I'd love to help you figure this out! 💡`,
      ar: `يسعدني أساعدك تفهم هالموضوع! 💡`,
      'ar-LB': `مساعدك كتير تفهم هالقصة! 💡`,
      'ar-KH': `يسعدني أساعدك تفهم هالموضوع! 💡`,
      fr: `J'adorerais vous aider à y voir plus clair ! 💡`,
      de: `Ich helfe Ihnen gerne, das besser zu verstehen! 💡`,
    };
    const introText = consultIntroReplies[lang] || consultIntroReplies.en;

    const consultContactReplies = {
      en: `\n\nWould you like to share your contact info (email / phone / WhatsApp) so Kathy can discuss this with you in detail? Or type "skip" to continue chatting with me.`,
      ar: `\n\nهل تريد مشاركة بيانات التواصل (البريد / رقم الهاتف / واتساب) لكي تستطيع Kathy مناقشة هذا معك بالتفاصيل؟ أو اكتب "تخطي" لتكمل معي.`,
      'ar-LB': `\n\nبدك تترك بيانات التواصل (إيميل / رقم / واتساب) لحتى Kathy تحكي معك بالتفاصيل؟ أو اكتب "skip" لتكمل معي.`,
      'ar-KH': `\n\nبدك تترك بيانات التواصل (ايميل / رقم / واتساب) عشان Kathy تناقشك بالتفاصيل؟ أو اكتب "تخطي" لتكمل معي.`,
      fr: `\n\nSouhaitez-vous partager vos coordonnées (email / téléphone / WhatsApp) pour que Kathy puisse en discuter avec vous en détail ? Ou tapez "skip".`,
      de: `\n\nMöchten Sie Ihre Kontaktdaten teilen (E-Mail / Telefon / WhatsApp), damit Kathy dies im Detail mit Ihnen besprechen kann? Oder tippen Sie "skip".`,
    };
    const contactText = consultContactReplies[lang] || consultContactReplies.en;

    const fullConsultMsg = `${introText}\n\n${analysis.analysis}${contactText}`;
    replies.push({ type: 'text', text: fullConsultMsg });
    await db.addMessage(sessionId, { role: 'bot', content: fullConsultMsg, lang, emotion: 'helpful', intent: 'consultation', kb_score: 1, escalated: 0 });
    return finalizeReplies({ replies, lang, flowReset: true });
  }

  if (intent === 'help_me_think') {
    // Store the user's message and enter multi-turn consultation flow
    consultationStates.set(sessionId, { analysis: null, step: 'collecting_details', originalMessage: text, collectedMessages: [text], lang });

    const thinkReplies = {
      en: `That's exactly what I'm here for! 💡 Think of me as your digital strategy partner — I'll help you shape your idea into a real solution.\n\nAt Kaydeva, we build **websites, dashboards, mobile apps, AI agents, CRM systems, ERP systems, and automation** — all customized to fit your business.\n\nNow tell me about **your idea** 🚀\n• What's your business or project about?\n• What problem are you trying to solve?\n• What would success look like for you?\n\nJust share whatever's on your mind — even if it's just a rough thought. I'll analyze it and recommend the perfect digital solution for you!`,
      ar: `هذا بالضبط اللي أنا هنا عشانه! 💡 فكّر فيّ شريكك الاستراتيجي الرقمي — رح أساعدك تشكّل فكرتك لحل حقيقي.\n\nفي Kaydeva نبني **مواقع، داشبوردات، تطبيقات موبايل، وكلاء ذكاء اصطناعي، أنظمة CRM، ERP، وأتمتة** — كلها مخصصة لتناسب بزنسك.\n\nالحين أخبرني عن **فكرتك** 🚀\n• شو بزنسك أو مشروعك عن شو؟\n• شو المشكلة يلي تحاول تحلها؟\n• شو النجاح يعني لك؟\n\nشاركني أي شي يخطر في بالك — حتى لو فكرة بسيطة. رح أحللها وأقترحلك الحل الرقمي المثالي!`,
      'ar-LB': `هيدا بالضبط يلي أنا هون عشانه! 💡 فكّر فيّ شريكك الاستراتيجي الرقمي — رح أساعدك تشكّل فكرتك لحل حقيقي.\n\nبـ Kaydeva بنعمل **مواقع، داشبوردات، تطبيقات موبايل، شات بوتات ذكية، سيستم CRM، ERP، وأتمتة** — كلها مخصصة لبزنسك.\n\nيللا أخبرني عن **فكرتك** 🚀\n• شو بزنسك أو مشروعك؟\n• شو المشكلة يلي تحاول تحلها؟\n• شو النجاح يعني لك؟\n\nشاركني أي شي يخطر في بالك — حتى لو فكرة بسيطة. رح أحللها وأقترحلك الحل الرقمي المثالي!`,
      'ar-KH': `هذا بالضبط اللي أنا هنا عشانه! 💡 فكّر فيّ شريكك الاستراتيجي الرقمي — بساعدك تشكّل فكرتك لحل حقيقي.\n\nبـ Kaydeva نبني **مواقع، داشبوردات، تطبيقات موبايل، شات بوتات ذكية، نظام CRM، ERP، وأتمتة** — كلها مخصصة لبزنسك.\n\nالحين أخبرني عن **فكرتك** 🚀\n• شو بزنسك أو مشروعك؟\n• شو المشكلة يلي تحاول تحلها؟\n• شو النجاح يعني لك؟\n\nشاركني أي شي يخطر في بالك — حتى لو فكرة بسيطة. رح أحللها وأقترحلك الحل الرقمي المثالي!`,
      fr: `C'est exactement pour ça que je suis là ! 💡 Considérez-moi votre partenaire en stratégie digitale — je vous aiderai à transformer votre idée en une vraie solution.\n\nChez Kaydeva, nous créons des **sites web, tableaux de bord, applications mobiles, agents IA, systèmes CRM, ERP et automatisation** — tout est personnalisé pour votre activité.\n\nParlez-moi de **votre idée** 🚀\n• Quel est votre business ou projet ?\n• Quel problème essayez-vous de résoudre ?\nà quoi ressemblerait le succès pour vous ?\n\nPartagez ce qui vous passe par la tête — même si c'est juste une idée vague. Je l'analyserai et vous recommanderai la solution digitale parfaite !`,
      de: `Genau dafür bin ich hier! 💡 Betrachten Sie mich als Ihren digitalen Strategiepartner — ich helfe Ihnen, Ihre Idee in eine echte Lösung zu verwandeln.\n\nBei Kaydeva bauen wir **Websites, Dashboards, Mobile Apps, KI-Assistenten, CRM-Systeme, ERP-Systeme und Automatisierung** — alles maßgeschneidert für Ihr Geschäft.\n\nErzählen Sie mir von **Ihrer Idee** 🚀\n• Worum geht es in Ihrem Geschäft oder Projekt?\n• Welches Problem versuchen Sie zu lösen?\n• Was würde Erfolg für Sie bedeuten?\n\nTeilen Sie mir mit, was Ihnen durch den Kopf geht — auch wenn es nur ein grober Gedanke ist. Ich analysiere es und empfehle Ihnen die perfekte digitale Lösung!`,
    };
    const thinkText = thinkReplies[lang] || thinkReplies.en;
    replies.push({ type: 'text', text: thinkText });
    await db.addMessage(sessionId, { role: 'bot', content: thinkText, lang, emotion: 'helpful', intent: 'help_me_think', kb_score: 1, escalated: 0 });
    return finalizeReplies({ replies, lang, flowReset: true });
  }

  if (intent === 'services_question') {
    const ctx = serviceContexts.get(sessionId);
    const activeService = ctx?.serviceType;
    const servicesList = L({
      en: `We offer a wide range of digital services at Kaydeva:\n\n🌐 **Website** — Custom websites, portfolios, e-commerce, landing pages\n📊 **Dashboard** — Real-time dashboards with charts, analytics & glassmorphism UI\n📱 **Mobile App** — iOS & Android apps with native-feel performance\n🎓 **Graduation Project** — Full-stack academic projects with clean code & pro design\n🎨 **UI/UX Design** — Wireframes, prototypes, and polished interfaces\n⚡ **Automation** — Workflow automation, email sequences, report generation\n🤖 **AI Agent** — Smart chatbots, virtual assistants & conversational AI\n📇 **CRM System** — Customer relationship management & lead tracking\n🏭 **ERP System** — Enterprise resource planning, inventory, HR, accounting\n\nWhich service interests you? I can help you place an order right away!`,
      ar: `نقدم مجموعة واسعة من الخدمات الرقمية في Kaydeva:\n\n🌐 **موقع إلكتروني** — مواقع مخصصة، بورتفوليوهات، متاجر إلكترونية، صفحات هبوط\n📊 **لوحة تحكم** — لوحات تحكم بيانات حية مع رسوم بيانية وتصميم glassmorphic\n📱 **تطبيق موبايل** — تطبيقات iOS و Android بأداء احترافي\n🎓 **مشروع تخرج** — مشاريع أكاديمية كاملة ببرمجة نظيفة وتصميم احترافي\n🎨 **تصميم UI/UX** — wireframes ونماذج أولية وواجهات مُحكمة\n⚡ **أتمتة** — أتمتة سير العمل، سلاسل إيميلات، توليد تقارير\n🤖 **شات بوت** — بوتات ذكية ومساعدات افتراضية وذكاء اصطناعي تواصلي\n📇 **نظام CRM** — إدارة علاقات العملاء وتتبع العملاء المحتملين\n🏭 **نظام ERP** — تخطيط موارد المؤسسات، المخزون، الموارد البشرية، المحاسبة\n\nأي خدمة تهمك؟ أقدر أساعدك بالطلب مباشرة!`,
      'ar-LB': `بنقدم خدمات رقمية كتير في Kaydeva:\n\n🌐 **موقع إلكتروني** — مواقع مخصصة، بورتفوليوهات، متاجر، صفحات هبوط\n📊 **داشبورد** — داشبوردات بيانات حية مع رسوم بيانية وديزاين glassmorphic\n📱 **تطبيق موبايل** — تطبيقات iOS و Android بتحس فيها natural\n🎓 **مشروع تخرج** — مشاريع أكاديمية كاملة ببرمجة نظيفة وديزاين احترافي\n🎨 **تصميم UI/UX** — wireframes ونماذج أولية وواجهات حلوة\n⚡ **أتمتة** — أتمتة شغل، سلاسل إيميلات، تقارير\n🤖 **شات بوت** — بوتات ذكية ومساعدات افتراضية\n📇 **سيستم CRM** — إدارة زباين ومتابعة leads\n🏭 **سيستم ERP** — إدارة شركات وبضائع وموظفين ومحاسبة\n\nشو يلي بدك فيه؟ بقدر أساعدك بالطلب الحين!`,
      'ar-KH': `نقدم خدمات رقمية وايد في Kaydeva:\n\n🌐 **موقع إلكتروني** — مواقع مخصصة، بورتفوليوهات، متاجر، صفحات هبوط\n📊 **لوحة تحكم** — لوحات تحكم بيانات حية مع رسوم بيانية وتصميم glassmorphic\n📱 **تطبيق موبايل** — تطبيقات iOS و Android بأداء ممتاز\n🎓 **مشروع تخرج** — مشاريع أكاديمية كاملة ببرمجة نظيفة وتصميم احترافي\n🎨 **تصميم UI/UX** — wireframes ونماذج أولية وواجهات حلوة\n⚡ **أتمتة** — أتمتة شغل، سلاسل إيميلات، تقارير\n🤖 **شات بوت** — بوتات ذكية ومساعدات افتراضية\n📇 **نظام CRM** — إدارة العملاء ومتابعة العملاء المحتملين\n🏭 **نظام ERP** — إدارة المؤسسات، المخزون، الموظفين، المحاسبة\n\nأي خدمة تهمك؟ أقدر أساعدك بالطلب الحين!`,
      fr: `Nous offrons une large gamme de services numériques chez Kaydeva :\n\n🌐 **Site Web** — Sites personnalisés, portfolios, e-commerce, landing pages\n📊 **Tableau de bord** — Tableaux de bord en temps réel avec graphiques et design glassmorphism\n📱 **App Mobile** — Applications iOS et Android avec performance native\n🎓 **Projet de fin d'études** — Projets académiques complets avec code propre et design pro\n🎨 **Design UI/UX** — Wireframes, prototypes et interfaces polies\n⚡ **Automatisation** — Automatisation de flux de travail, séquences d'e-mails, génération de rapports\n🤖 **Agent IA** — Chatbots intelligents, assistants virtuels & IA conversationnelle\n📇 **Système CRM** — Gestion de la relation client et suivi des prospects\n🏭 **Système ERP** — Planification des ressources entreprise, inventaire, RH, comptabilité\n\nQuel service vous intéresse ? Je peux vous aider à passer commande !`,
      de: `Wir bieten eine breite Palette an Digitaldienstleistungen bei Kaydeva:\n\n🌐 **Website** — Individuelle Webseiten, Portfolios, E-Commerce, Landing Pages\n📊 **Dashboard** — Echtzeit-Dashboards mit Diagrammen und Glassmorphism-Design\n📱 **Mobile App** — iOS & Android Apps mit nativer Leistung\n🎓 **Abschlussprojekt** — Vollständige akademische Projekte mit sauberem Code und professionellem Design\n🎨 **UI/UX Design** — Wireframes, Prototypen und polierte Oberflächen\n⚡ **Automatisierung** — Workflow-Automatisierung, E-Mail-Sequenzen, Berichterstellung\n🤖 **KI-Assistent** — Intelligente Chatbots, virtuelle Assistenten & Konversations-KI\n📇 **CRM-System** — Kundenverwaltung & Lead-Verfolgung\n🏭 **ERP-System** — Unternehmensressourcenplanung, Inventar, HR, Buchhaltung\n\nWelcher Service interessiert ich? Ich kann Ihnen sofort bei der Bestellung helfen!`,
    });
    replies.push({ type: 'text', text: servicesList });
    replies.push({ type: 'suggestions', text: 'Pick a service', suggestions: getPredefinedQuestions(lang) });
    await db.addMessage(sessionId, { role: 'bot', content: servicesList, lang, emotion: 'happy', intent: 'services_question', kb_score: 1, escalated: 0 });
    return finalizeReplies({ replies, lang, flowReset: true });
  }

  if (intent === 'who_is_kaydeva') {
    const whoText = L({
      en: `**Kaydeva** is a specialized digital studio founded by **Kathy (Kawthar)** — a passionate full-stack developer and UI/UX designer.\n\n🚀 **What we do:**\n• Custom Websites & E-Commerce\n• Real-time Dashboards & Analytics\n• Mobile Apps (iOS & Android)\n• Graduation Projects\n• UI/UX Design & Prototyping\n• Workflow Automation\n• AI Agents & Smart Chatbots\n• CRM Systems (Customer Relationship Management)\n• ERP Systems (Enterprise Resource Planning)\n\n💡 **Our philosophy:** We don't just build digital products — we craft memorable experiences with cinematic design, glassmorphism, and cutting-edge technology.\n\nReady to start your project? Just tell me what you need!`,
      ar: `**Kaydeva** هو استوديو رقمي متخصص أسسته **Kathy (كوثر)** — مبرمجة Full-stack ومصممة UI/UX شغوفة.\n\n🚀 **شو بنشغل به:**\n• مواقع إلكترونية ومتاجر مخصصة\n• لوحات تحكم وتحليلات بيانات لحظية\n• تطبيقات موبايل (iOS و Android)\n• مشاريع تخرج\n• تصميم UI/UX ونماذج أولية\n• أتمتة سير العمل\n• شات بوتات ذكية ووكلاء ذكاء اصطناعي\n• أنظمة CRM (إدارة علاقات العملاء)\n• أنظمة ERP (تخطيط موارد المؤسسات)\n\n💡 **فلسفتنا:** ما بنشتري منتجات رقمية بس — بل بنشكل تجارب لا تُنسى بتصميم سينمائي، glassmorphism، وأحدث التقنيات.\n\nهل جاهز تبدأ مشروعك؟ أخبرني شو محتاج!`,
      'ar-LB': `**Kaydeva** هو استوديو رقمي متخصص أسسته **Kathy (كوثر)** — مبرمجة ومصممة UI/UX شغوفة.\n\n🚀 **شو بشتغلوا فيه:**\n• مواقع إلكترونية ومتاجر مخصصة\n• داشبوردات وتحليلات بيانات حية\n• تطبيقات موبايل (iOS و Android)\n• مشاريع تخرج\n• تصميم UI/UX ونماذج أولية\n• أتمتة شغل\n• شات بوتات ذكية ووكلاء ذكاء اصطناعي\n• سيستم CRM (إدارة زباين)\n• سيستم ERP (إدارة شركات)\n\n💡 **فلسفتنا:** ما بنبيع منتجات بس — بل بنعمل تجارب تاخذ العقل بديزاين سينمائي، glassmorphism، وأحدث التقنيات.\n\nهلّق جاهز تبدا مشروعك؟ قلّي شو محتاج!`,
      'ar-KH': `**Kaydeva** هو استوديو رقمي متخصص أسسته **Kathy (كوثر)** — مبرمجة ومصممة UI/UX شغوفة.\n\n🚀 **شو يشتغلون فيه:**\n• مواقع إلكترونية ومتاجر مخصصة\n• لوحات تحكم وتحليلات بيانات حية\n• تطبيقات موبايل (iOS و Android)\n• مشاريع تخرج\n• تصميم UI/UX ونماذج أولية\n• أتمتة شغل\n• شات بوتات ذكية ووكلاء ذكاء اصطناعي\n• نظام CRM (إدارة العملاء)\n• نظام ERP (إدارة المؤسسات)\n\n💡 **فلسفتنا:** ما نبيع منتجات بس — بل نسوي تجارب تاخذ العقل بديزاين سينمائي، glassmorphism، وأحدث التقنيات.\n\nهلّق جاهز تبدا مشروعك؟ قلنا شو تحتاج!`,
      fr: `**Kaydeva** est un studio numérique spécialisé fondé par **Kathy (Kawthar)** — une développeuse full-stack et designer UI/UX passionnée.\n\n🚀 **Ce que nous faisons :**\n• Sites Web & E-Commerce sur mesure\n• Tableaux de bord & Analyses en temps réel\n• Applications Mobiles (iOS & Android)\n• Projets de fin d'études\n• Design UI/UX & Prototypage\n• Automatisation des flux de travail\n• Agents IA & Chatbots intelligents\n• Systèmes CRM (Gestion de la Relation Client)\n• Systèmes ERP (Planification des Ressources Entreprise)\n\n💡 **Notre philosophie :** Nous ne créons pas seulement des produits numériques — nous façonnons des expériences mémorables avec un design cinématique, du glassmorphism et des technologies de pointe.\n\nPrêt à démarrer votre projet ? Dites-moi ce dont vous avez besoin !`,
      de: `**Kaydeva** ist ein spezialisiertes digitales Studio, gegründet von **Kathy (Kawthar)** — eine leidenschaftliche Full-Stack-Entwicklerin und UI/UX-Designerin.\n\n🚀 **Was wir machen:**\n• Individuelle Webseiten & E-Commerce\n• Echtzeit-Dashboards & Analysen\n• Mobile Apps (iOS & Android)\n• Abschlussprojekte\n• UI/UX Design & Prototyping\n• Workflow-Automatisierung\n• KI-Assistenten & Intelligente Chatbots\n• CRM-Systeme (Kundenverwaltung)\n• ERP-Systeme (Unternehmensressourcenplanung)\n\n💡 **Unsere Philosophie:** Wir bauen nicht nur digitale Produkte — wir gestalten unvergessliche Erlebnisse mit cinematischem Design, Glassmorphism und modernster Technologie.\n\nBereit, Ihr Projekt zu starten? Sagen Sie mir, was Sie brauchen!`,
    });
    replies.push({ type: 'text', text: whoText });
    replies.push({ type: 'suggestions', text: 'What next?', suggestions: getPredefinedQuestions(lang) });
    await db.addMessage(sessionId, { role: 'bot', content: whoText, lang, emotion: 'happy', intent: 'who_is_kaydeva', kb_score: 1, escalated: 0 });
    return finalizeReplies({ replies, lang, flowReset: true });
  }

  // 3b. Automation Category Follow-Up
  const AUTOMATION_CATEGORIES = {
    orders: {
      en: {
        title: '📦 Order Automation',
        explanation: 'We build a complete order processing system that automatically receives orders, sends instant confirmations to customers, updates your inventory in real-time, notifies your team, and generates order summaries — all without manual work.',
        price: '$1,500 – $3,000',
      },
      ar: {
        title: '📦 أتمتة الطلبات',
        explanation: 'بنبني سيستم معالجة طلبات كامل يستقبل الطلبات أوتوماتيكياً، يرسل تأكيدات فورية للزبائن، يحدث المخزون لحظة بلحظة، يبلّغ فريقك، وينتج ملخصات طلبات — كلها بدون تدخل يدوي.',
        price: '$1,500 – $3,000',
      },
      'ar-LB': {
        title: '📦 أتمتة الطلبات',
        explanation: 'بنعمل سيستم معالجة طلبات كامل بيشتغل أوتوماتيك — بياخذ الطلبات، بيبعت تأكيد للزبون، بحدث البضاعة، بيخبر الفريق، وبنطلعلك ملخص — كلها بدون ما تعمل شي.',
        price: '$1,500 – $3,000',
      },
      'ar-KH': {
        title: '📦 أتمتة الطلبات',
        explanation: 'نبني نظام معالجة طلبات متكامل يستقبل الطلبات تلقائياً، يرسل تأكيدات للزبائن، يحدث المخزون، يبلّغ الفريق، ويصدر تقارير — كل هذا بدون تدخل يدوي.',
        price: '$1,500 – $3,000',
      },
      fr: {
        title: '📦 Automatisation des commandes',
        explanation: 'Nous créons un système complet de traitement des commandes qui reçoit automatiquement les commandes, envoie des confirmations instantanées, met à jour l\'inventaire en temps réel, notifie votre équipe et génère des résumés — tout sans travail manuel.',
        price: '1 500 $ – 3 000 $',
      },
      de: {
        title: '📦 Auftrags-Automatisierung',
        explanation: 'Wir bauen ein vollständiges Auftragsverarbeitungssystem, das Aufträge automatisch entgegennimmt, sofortige Bestätigungen sendet, Ihren Bestand in Echtzeit aktualisiert, Ihr Team benachrichtigt und Auftragszusammenfassungen erstellt — alles ohne manuelle Arbeit.',
        price: '1.500 $ – 3.000 $',
      },
    },
    emails: {
      en: {
        title: '📧 Email Automation',
        explanation: 'We create automated email systems that handle welcome sequences for new subscribers, transactional emails (receipts, confirmations), follow-up campaigns, re-engagement flows, and marketing drips — all triggered by user actions or schedules.',
        price: '$800 – $2,000',
      },
      ar: {
        title: '📧 أتمتة الإيميلات',
        explanation: 'بنبني أنظمة إيميلات أوتوماتيكية تتولى ترحيب المشتركين الجدد، الإيميلات التعاملية (إيصالات، تأكيدات)، حملات المتابعة، رسائل إعادة التفعيل، وسلسلة التسويق — كلها مبنية على أحداث المستخدم أو جداول زمنية.',
        price: '$800 – $2,000',
      },
      'ar-LB': {
        title: '📧 أتمتة الإيميلات',
        explanation: 'بنعمل سيستم إيميلات أوتوماتيك — بيرحب بالمشتركين الجدد، بيبعت إيصالات وتأكيدات، بيعمل متابعة للزباين، ورسائل تسويقية — كلها تلقائية حسب أحداث المستخدم.',
        price: '$800 – $2,000',
      },
      'ar-KH': {
        title: '📧 أتمتة الإيميلات',
        explanation: 'نبني أنظمة إيميلات تلقائية تتولى ترحيب المشتررين، الإيميلات التعاملية، حملات المتابعة، ورسائل التسويق — كلها مبنية على أحداث المستخدم أو جداول زمنية.',
        price: '$800 – $2,000',
      },
      fr: {
        title: '📧 Automatisation des e-mails',
        explanation: 'Nous créons des systèmes d\'e-mails automatisés qui gèrent les séquences de bienvenue, les e-mails transactionnels (reçus, confirmations), les campagnes de suivi, les messages de réengagement et les campagnes marketing — le tout déclenché par les actions utilisateur.',
        price: '800 $ – 2 000 $',
      },
      de: {
        title: '📧 E-Mail-Automatisierung',
        explanation: 'Wir erstellen automatisierte E-Mail-Systeme für Begrüßungsreihen, transaktionale E-Mails (Quittungen, Bestätigungen), Follow-up-Kampagnen, Re-Engagement-Flows und Marketing-Drip-Sequenzen — alles basierend auf Benutzeraktionen oder Zeitplänen.',
        price: '800 $ – 2.000 $',
      },
    },
    reports: {
      en: {
        title: '📊 Report Automation',
        explanation: 'We build report automation systems that pull data from your databases, APIs, or spreadsheets, generate visual reports with charts and analytics, schedule automatic delivery via email or dashboard, and send alerts when key metrics change — so you always stay informed without lifting a finger.',
        price: '$1,500 – $2,500',
      },
      ar: {
        title: '📊 أتمتة التقارير',
        explanation: 'بنبني سيستم تقارير أوتوماتيكية يسحب البيانات من قواعد البيانات أو الـ APIs أو الجداول، وينتج تقارير بصرية مع رسوم بيانية وتحليلات، ويرسلها تلقائياً عبر الإيميل أو الداشبورد، ويبعت تنبيهات когда المؤشرات تتغير — باش تبقى على علم بدون ما تعمل شي.',
        price: '$1,500 – $2,500',
      },
      'ar-LB': {
        title: '📊 أتمتة التقارير',
        explanation: 'بنعمل سيستم تقارير أوتوماتيك بيسحب البيانات من الداتابيز أو الـ APIs، بيعمل تقارير مرئية مع charts وتحليلات، بيبعتها أوتوماتيكياً بالإيميل أو الداشبورد، وبنبلّغك لما يتغير شي مهم — كلها بدون ما تفتح شي.',
        price: '$1,500 – $2,500',
      },
      'ar-KH': {
        title: '📊 أتمتة التقارير',
        explanation: 'نبني أنظمة تقارير تلقائية تسحب البيانات من قواعد البيانات أو واجهات البرمجة، وتنتج تقارير بصرية مع رسوم بيانية، وترسلها تلقائياً عبر البريد أو لوحة التحكم، وتنبهك عند تغير المؤشرات الرئيسية.',
        price: '$1,500 – $2,500',
      },
      fr: {
        title: '📊 Automatisation des rapports',
        explanation: 'Nous créons des systèmes de rapports automatisés qui extraient des données de vos bases de données ou APIs, génèrent des rapports visuels avec graphiques et analyses, planifient la livraison automatique par e-mail ou tableau de bord, et envoient des alertes lorsque les indicateurs clés changent.',
        price: '1 500 $ – 2 500 $',
      },
      de: {
        title: '📊 Berichts-Automatisierung',
        explanation: 'Wir bauen Berichtsautomatisierungssysteme, die Daten aus Ihren Datenbanken oder APIs abrufen, visuelle Berichte mit Diagrammen und Analysen erstellen, die automatische Zustellung per E-Mail oder Dashboard planen und Alarme senden, wenn sich wichtige Kennzahlen ändern.',
        price: '1.500 $ – 2.500 $',
      },
    },
    messages: {
      en: {
        title: '💬 Messaging Automation',
        explanation: 'We build automated messaging systems across WhatsApp, SMS, Telegram, and social platforms — including instant order confirmations, appointment reminders, promotional broadcasts, auto-replies to FAQs, and two-way conversational flows — all connected to your business system.',
        price: '$1,500 – $3,500',
      },
      ar: {
        title: '💬 أتمتة الرسائل',
        explanation: 'بنبني أنظمة رسائل أوتوماتيكية عبر واتساب، SMS، تيليجرام، ومنصات التواصل — تشمل تأكيدات الطلبات الفورية، تذكيرات المواعيد، البث الترويجي، الردود التلقائية على الأسئلة الشائعة، وتدفقات المحادثة الثنائية — كلها متصلة بنظام شغلك.',
        price: '$1,500 – $3,500',
      },
      'ar-LB': {
        title: '💬 أتمتة الرسائل',
        explanation: 'بنعمل سيستم رسائل أوتوماتيك عالواتساب، SMS، تيليجرام، وسوشيال — بيشمل تأكيدات طلبات فورية، تذكيرات مواعيد، بث ترويجي، ردود تلقائية عالأسئلة الشائعة، ومحادثات ثنائية — كلها مربوطة بشغلك.',
        price: '$1,500 – $3,500',
      },
      'ar-KH': {
        title: '💬 أتمتة الرسائل',
        explanation: 'نبني أنظمة رسائل تلقائية عبر الواتساب، SMS، التيليجرام، ومنصات التواصل — تشمل تأكيدات الطلبات الفورية، تذكيرات المواعيد، البث الترويجي، الردود التلقائية، ومحادثات ثنائية — كلها متصلة بنظامك.',
        price: '$1,500 – $3,500',
      },
      fr: {
        title: '💬 Automatisation des messages',
        explanation: 'Nous créons des systèmes de messagerie automatisés via WhatsApp, SMS, Telegram et les réseaux sociaux — confirmations de commande instantanées, rappels de rendez-vous, diffusions promotionnelles, réponses automatiques aux FAQ et flux conversationnels bidirectionnels — le tout connecté à votre système métier.',
        price: '1 500 $ – 3 500 $',
      },
      de: {
        title: '💬 Messaging-Automatisierung',
        explanation: 'Wir erstellen automatisierte Nachrichtensysteme über WhatsApp, SMS, Telegram und soziale Plattformen — inklusive sofortiger Auftragsbestätigungen, Terminerinnerungen, werblichen Sendungen, auto-Antworten auf FAQs und bidirektionaler Gesprächsabläufe — alles mit Ihrem Business-System verbunden.',
        price: '1.500 $ – 3.500 $',
      },
    },
  };

  const AUTOMATION_KATHY_NOTE = {
    en: '\n\n📌 *Please note: This is an estimated price range. I will forward your demand to Kathy and she\'ll get in touch with you to confirm the final details. Have a nice day!*',
    ar: '\n\n📌 *ملاحظة: هذا تقدير سعري تقريبي. سأحوّل طلبك إلى Kathy وستتواصل معك لتأكيد التفاصيل النهائية. أتمنى لك يوماً سعيداً!*',
    'ar-LB': '\n\n📌 *ملاحظة: هيدا تقدير سعري تقريبي. رح أحوّل طلبك لـ Kathy وحكتلك لتأكيد التفاصيل. يوم سعيد!*',
    'ar-KH': '\n\n📌 *ملاحظة: هذا تقدير سعري تقريبي. رح أحوّل طلبك لـ Kathy وبيتواصل وياك لتأكيد التفاصيل. يوم سعيد!*',
    fr: '\n\n📌 *Remarque : Ceci est une estimation tarifaire. Je vais transmettre votre demande à Kathy qui vous contactera pour confirmer les détails. Passez une bonne journée !*',
    de: '\n\n📌 *Hinweis: Dies ist ein geschätzter Preisrahmen. Ich werde Ihre Anfrage an Kathy weiterleiten, die sich bei Ihnen meldet, um die Details zu bestätigen. Einen schönen Tag noch!*',
  };

  // Check if this is an automation category follow-up
  const history = await db.getMessages(sessionId, 6) || [];
  const lastBotMsg = history.length > 0 ? [...history].reverse().find(m => m.role === 'bot') : null;
  const isAutomationFollowUp = lastBotMsg && /automat|أتمتة|أوتوميشن/i.test(lastBotMsg.content);
  const lower = text.trim().toLowerCase();

  const AUTOMATION_KEYWORDS_MAP = {
    orders: ['orders', 'order', 'طلبات', 'طلب', 'أوامر'],
    emails: ['emails', 'email', 'mail', 'إيميلات', 'إيميل', 'بريد'],
    reports: ['reports', 'report', 'analytics', 'تقارير', 'تقرير', 'تحليلات'],
    messages: ['messages', 'message', 'whatsapp', 'sms', 'telegram', 'رسائل', 'رسالة', 'واتساب'],
  };

  if (isAutomationFollowUp) {
    for (const [cat, keywords] of Object.entries(AUTOMATION_KEYWORDS_MAP)) {
      if (keywords.some(kw => lower === kw || lower.includes(kw))) {
        const catData = AUTOMATION_CATEGORIES[cat][lang] || AUTOMATION_CATEGORIES[cat].en;
        const kathyNote = AUTOMATION_KATHY_NOTE[lang] || AUTOMATION_KATHY_NOTE.en;
        const autoReply = `${catData.title}\n\n${catData.explanation}\n\n💰 **Estimated Price Range: ${catData.price}**${kathyNote}`;
        replies.push({ type: 'text', text: autoReply });
        replies.push({ type: 'suggestions', text: 'What next?', suggestions: getPredefinedQuestions(lang) });
        await db.addMessage(sessionId, { role: 'bot', content: autoReply, lang, emotion: 'happy', intent: 'automation_category', kb_score: 1, escalated: 0 });
        return finalizeReplies({ replies, lang, flowReset: true });
      }
    }
  }

  // 4. Smart Question Answering (RAG + 5-Step Thinking Engine)
  const kbResult = searchKB(text, lang);
  const kbContext = getRelevantKBContext(text, lang);

  let finalAnswer = '';
  let shouldEscalate = false;

  // Primary: Use LLM with Thinking Engine prompt if configured
  if (llmConfigured) {
    const aiAnswer = await generateSmartAnswer(lang, text, kbContext, history);
    if (aiAnswer) {
      finalAnswer = aiAnswer;
    }
  }

  // Native 5-Step Thinking Engine Execution
  if (!finalAnswer) {
    const engineResult = executeThinkingEngine(text, lang);
    finalAnswer = engineResult.answer;
    if (engineResult.decision === 'ESCALATE') {
      shouldEscalate = true;
    }
  }

  if (emotion.empathyPrefix && !finalAnswer.startsWith(emotion.empathyPrefix)) {
    finalAnswer = `${emotion.empathyPrefix}${finalAnswer}`;
  }

  // Section 4 Rule: Escalate ONLY when answering is impossible
  if (shouldEscalate) {
    const followUpMap = {
      en: "I'd be happy to help but Kathy will handle this better. Your inquiry has been redirected to our team and we'll get back to you as soon as possible. You can continue chatting with me — I can help with service info, pricing, or general questions!",
      ar: "يسعدني أساعدك لكن Kathy رح تتعامل مع هالموضوع أحسن. تم تحويل استفسارك لفريقنا وبنرد عليك بأقرب وقت. تقدر تكمل معي — بقدر أساعدك بمعلومات الخدمات، الأسعار، أو أي سؤال عام!",
      'ar-LB': "بحب أساعدك بس Kathy رح تتعامل مع هالموضوع بشكل أفضل. حوّلنا استفسارك لفريقنا وبنرد عليك بأسرع وقت. فيك تكفي حكي معي — بقدر أساعدك بمعلومات الخدمات، الأسعار، أو أي سؤال عام!",
      'ar-KH': "يسعدني أساعدك لكن Kathy بتتعامل مع هالموضوع أحسن. تم تحويل استفسارك لفريقنا وبنرد عليك بأقرب وقت. تقدر تكمل معي — بقدر أساعدك بالخدمات أو الأسعار أو أي سؤال!",
      fr: "J'aimerais beaucoup vous aider mais Kathy s'en occupera mieux. Votre demande a été redirigée vers notre équipe et nous vous repondrons dès que possible. Vous pouvez continuer à discuter avec moi — je peux vous aider avec les infos services, les tarifs ou les questions générales !",
      de: "Ich würde Ihnen gerne helfen, aber Kathy wird das besser handhaben. Ihre Anfrage wurde an unser Team weitergeleitet und wir melden uns so schnell wie möglich bei Ihnen. Sie können weiter mit mir chatten — ich kann Ihnen bei Service-Infos, Preisen oder allgemeinen Fragen helfen!",
    };
    const followUpNote = followUpMap[lang] || followUpMap.en;
    finalAnswer = `${finalAnswer}\n\n📌 "${followUpNote}"`;

    try {
      await db.createEscalation(sessionId, {
        question: text,
        preliminary_answer: finalAnswer,
        category: 'unresolved_question',
        lang,
        channel,
      });
      const escEmailBody = buildEscalationEmailBody({
        question: text,
        preliminary_answer: finalAnswer,
        lang,
        channel,
        created_at: new Date().toISOString(),
      });
      sendEmail({
        type: 'escalated_question',
        subject: `[Escalation] Human Review Request (${lang})`,
        body: escEmailBody,
        recipient: OWNER_EMAIL,
      }).catch(err => console.error('[Email Error]', err));
    } catch (e) {
      console.error('[Escalation Log Error]', e);
    }
  }

  // Supabase Pricing Request sync
  if (isPricingQuery(text.toLowerCase(), text)) {
    try {
      const supabase = require('./supabase');
      const priceMatch = finalAnswer.match(/\$[\d,]+(?:\s*–\s*\$[\d,]+|\+)?/i);
      const budgetMatch = text.match(/\$[\d,]+|\b\d+\s*(?:usd|dollars?|\$)\b/i);
      supabase.savePricingRequest({
        user_id: sessionId,
        service_type: 'inquiry',
        price_range_you_provided: priceMatch ? priceMatch[0] : 'General Pricing Guidance Provided',
        user_budget: budgetMatch ? budgetMatch[0] : null,
        timestamp: new Date().toISOString()
      }).catch(e => console.warn('[Supabase Sync Warn]', e.message));
    } catch (_) {}
  }

  replies.push({ type: 'text', text: finalAnswer });
  replies.push({ type: 'suggestions', text: 'More questions', suggestions: getPredefinedQuestions(lang) });

  await db.addMessage(sessionId, {
    role: 'bot',
    content: finalAnswer,
    lang,
    emotion: emotion.label,
    intent: 'answer',
    kb_score: kbResult.score,
    escalated: shouldEscalate ? 1 : 0,
  });

  return finalizeReplies({ replies, lang, flowReset: true });
};

// ---- Intent detection ----
const HOW_ARE_YOU_STATE_KEY = 'how_are_you_pending';
const howAreYouState = new Map(); // sessionId -> boolean

const detectIntent = (text, lang, dialect, arabizi) => {
  const normalized = normalizeGreeting(text);
  const lower = text.toLowerCase();

  // If text contains pricing intent in ANY form (direct, indirect, slang, dialect), route to pricing/question processing
  if (isPricingQuery(lower, text)) {
    return 'pricing';
  }

  // Thank you detection — handle early so it doesn't get swallowed by other intents
  if (THANK_YOU_PATTERNS.some(p => p.test(text))) return 'thankyou';

  // Capability questions ("do you build X", "can you build X") → answer as question, NOT order
  const isCapabilityQuestion = /^(?:do you|can you|are you able|could you|would you)\s+(?:build|make|create|develop|design|do|offer|provide)\b/i.test(text.trim());
  if (isCapabilityQuestion) return 'question';

  // Helper to match greetings across English, Arabizi, and Arabic script
  const checkGreeting = (w) => {
    if (/[\u0600-\u06FF]/.test(w) || w.includes(' ')) {
      return text.includes(w) || lower.includes(w) || normalized.includes(w);
    }
    const regex = new RegExp(`(?:^|\\s)${w}(?:$|\\s|[!.,?])`, 'i');
    return regex.test(normalized) || regex.test(lower) || normalized.startsWith(w);
  };

  // Mixed message detection: "hi how are you", "hello what's up", "مرحبا كيفك"
  const hasGreeting = GREETING_WORDS.some(checkGreeting);
  const hasHowAreYou = HOW_ARE_YOU_PATTERNS.some(p => p.test(text));

  if (hasGreeting && hasHowAreYou) return 'greeting_howareyou';
  if (hasHowAreYou) return 'howareyou';

  // Exact word boundary greeting matching to avoid false positives
  const isGreetingWord = GREETING_WORDS.some(checkGreeting);
  if (isGreetingWord && normalized.length < 35) return 'greeting';

  // Contact Kathy intent
  if (CONTACT_KATHY_PATTERNS.some(p => p.test(text))) return 'contact_kathy';

  const orderExplicitKeywords = ['order a', 'order website', 'order dashboard', 'order app', 'order something', 'hire you', 'price quote', 'i want to order', 'i need to order', 'طلب موقع', 'طلب تطبيق', 'أريد طلب', 'بدي أطلب', 'نطلب موقع', 'ابي نطلب'];
  const hasExplicitOrder = orderExplicitKeywords.some(w => lower.includes(w));
  const hasOrderAction = ['order', 'hire', 'quote', 'طلب'].some(w => lower.includes(w));
  const hasServiceWord = ORDER_SERVICE_WORDS.some(w => lower.includes(w));
  // Broader: "I want to build X", "I need a dashboard", "build me a website", "create an app"
  const hasIntentVerb = /\b(?:want|need(?:s)?|looking\s+for|interested\s+in|thinking\s+about|veux|voulez|besoin|recherche|intéressé|ich\s+möchte|ich\s+will|benötige|suche|mochte|benotige)\b/i.test(lower) || /(?:بدي|ابي|أريد|حاب|حابة|bde|baddi|beddi|badde)/i.test(lower);
  const hasActionVerb = /\b(?:build|make|create|develop|design|get|buy|order|build\s+me|make\s+me|create\s+me|créer|construire|développer|faire|fabriquer|erstellen|bauen|entwickeln|gestalten|machen)\b/i.test(lower);
  // Also check if any service type keyword matches (e.g., "graduation project")
  const detectedService = detectServiceType(text);
  const hasServiceType = detectedService !== 'unknown';

  if (hasExplicitOrder || (hasOrderAction && hasServiceWord) || (hasIntentVerb && hasServiceWord) || (hasActionVerb && hasServiceWord) || (hasIntentVerb && hasServiceType) || (hasActionVerb && hasServiceType)) {
    return 'order';
  }

  if (CREATIVITY_WORDS.some(w => lower.includes(w))) return 'creativity';

  // Specific service/offering question
  if (/\b(?:what|which|quelle|welche)\s+(?:services?|offer|do you)\b/i.test(lower)) return 'services_question';
  if (/ماذا\s+(?:تقيمون|تقدمون|تعملون)/i.test(lower)) return 'services_question';
  if (/\b(?:what|quelle|welche)\s+(?:do you|bietet|offrez)\b/i.test(lower)) return 'services_question';
  if (/services?\s+(?:do you|offer|provide)/i.test(lower)) return 'services_question';
  // Who is Kaydeva
  if (/\b(?:who\s+is|qui\s+est|wer\s+ist)\s+kaydeva\b/i.test(lower)) return 'who_is_kaydeva';
  if (/من\s+هي\s+kaydeva/i.test(lower)) return 'who_is_kaydeva';
  if (/شو\s+هي\s+kaydeva/i.test(lower)) return 'who_is_kaydeva';

  // Consultation intent: user describes a business situation with problems/needs/ideas (conservative)
  const CONSULTATION_PROBLEM_EN = /\b(?:struggling|problem|challenge|issue|difficult|frustrated|stuck|overwhelmed|confused|don't know|not sure|losing|no idea|need help|missing|lack|struggle|frustrated|overwhelmed|confused|need advice|need guidance|worried|concerned|lost|manage|management|inefficient|slow|wasting time|takes too long|no system|no structure|messy|chaotic|disorganized|scattered|no online|no website|offline|no data|no reports|no analytics|manual|paper|spreadsheet|running out|out of stock|no follow|missed|lost messages|billing|invoice|payment|stock|warehouse|employees|staff|payroll|attendance|customers|clients|tracking|crm|leads)\b/i;
  const CONSULTATION_PROBLEM_AR = /مشكلة|بضيع|ضائع|ما بعرف|عندي مشكلة|mحتاج مساعدة|mحتاج مساعدة|خسرت|ضايع|manage|management|care|tracking|inventory|employee|staff|payroll|attendance|بطيء|تاخر|بطيئ|ورقي|يدوي|إكسل|اكسل|بدون نظام|فوضى|مش منظم|ما عندي موقع|ما فيي أونلاين|بدون موقع|ما عندي بيانات|ما بعرف أرقامي|ما عندي تقارير|نفدت|بضاعة|فاتورة|فوترة|محاسبة|مخزون|موظفين|رواتب|حضور|متابعة عملاء|إدارة عملاء/i;
  const CONSULTATION_PROBLEM_WORDS_FR = ['problème', 'défi', 'difficile', 'frustré', 'perdu', 'désorganisé', 'chaotique', 'lent', 'inefficace', 'manque', 'conseil', 'inquiet', 'pas de site', 'pas en ligne', 'hors ligne', 'manuel', 'papier', 'tableur', 'suivi', 'perte de clients', 'facturation', 'paiement', 'facture', 'stock', 'entrepôt', 'employés', 'personnel', 'paie', 'clients', 'crm', 'prospection'];
  const CONSULTATION_PROBLEM_WORDS_DE = ['problem', 'herausforderung', 'schwierig', 'frustriert', 'verloren', 'unorganisiert', 'chaotisch', 'langsam', 'ineffizient', 'kundenverlust', 'verliere', 'mangelnd', 'keine website', 'keine online', 'offline', 'manuell', 'papier', 'verfolgung', 'rechnung', 'zahlung', 'fakturierung', 'bestand', 'lager', 'mitarbeiter', 'personal', 'gehalt', 'kunden', 'kundenverwaltung', 'lead'];
  const CONSULTATION_IDEA_WORDS = /\b(?:i have an idea|i want to build|i want to create|i'm thinking about|thinking of|planning to|considering|would like to build|would like to create|looking to build|looking to create|want to start|starting a|launching)\b/i;
  const CONSULTATION_IDEA_AR = /عندي فكرة|حاب أعمل|بدي أسوي|أريد أسوي|فكرت أسوي|ba3mel|baddi asawwi|عندي بزنس|عم فكر/i;
  const CONSULTATION_IDEA_WORDS_FR = ['j\'ai une idée', 'je veux créer', 'je veux construire', 'je pense à', 'envisager', 'prévoir de', 'aimerais créer', 'aimerais construire', 'lancer'];
  const CONSULTATION_IDEA_WORDS_DE = ['ich habe eine Idee', 'ich möchte erstellen', 'ich möchte bauen', 'ich denke über', 'plane zu', 'würde gerne', 'starten'];
  const CONSULTATION_GROWTH_WORDS = /\b(?:grow|growth|expand|scaling|need to grow|need to expand|improve|upgrade|better|modernize|digital|transform|go digital|going online|become online)\b/i;
  const CONSULTATION_GROWTH_AR = /أكبر|توسع|تنامى|أحسن|تحسن|رقمي|أونلاين|أتحوّل|go digital/i;
  const CONSULTATION_GROWTH_WORDS_FR = ['croissance', 'expansion', 's\'améliorer', 'améliorer', 'moderniser', 'numérique', 'digitaliser', 'en ligne'];
  const CONSULTATION_GROWTH_WORDS_DE = ['Wachstum', 'Expansion', 'verbessern', 'modernisieren', 'digital', 'online werden'];

  const hasHelpMeThink = HELP_ME_THINK_PATTERNS.some(p => p.test(text));
  const hasConsultationProblem = CONSULTATION_PROBLEM_EN.test(text) || CONSULTATION_PROBLEM_AR.test(text) || CONSULTATION_PROBLEM_WORDS_FR.some(w => lower.includes(w)) || CONSULTATION_PROBLEM_WORDS_DE.some(w => lower.includes(w));
  const hasConsultationIdea = CONSULTATION_IDEA_WORDS.test(text) || CONSULTATION_IDEA_AR.test(text) || CONSULTATION_IDEA_WORDS_FR.some(w => lower.includes(w)) || CONSULTATION_IDEA_WORDS_DE.some(w => lower.includes(w));
  const hasConsultationGrowth = CONSULTATION_GROWTH_WORDS.test(text) || CONSULTATION_GROWTH_AR.test(text) || CONSULTATION_GROWTH_WORDS_FR.some(w => lower.includes(w)) || CONSULTATION_GROWTH_WORDS_DE.some(w => lower.includes(w));
  // Use includes() for Arabic business keywords since \b doesn't work with Arabic text
  const BUSINESS_CONTEXT_EN = /\b(?:business|shop|store|company|restaurant|clinic|school|gym|office|studio|freelance|startup|brand|salon|fitness|salon de beauté|fitnessstudio|property|real estate|lawyer|attorney|legal|photographer|travel|tourism|hotel|nonprofit|charity|association|ngo|agriculture|farm|construction|contractor|automotive|car|garage|podcast|content|youtube|influencer|consulting|advisor|logistics|shipping|delivery|ecommerce|retail)\b/i;
  const BUSINESS_CONTEXT_AR = /بزنس|محل|شركة|مطعم|عيادة|مدرسة|مكتب|ستارت أب|براند|ba2ale|shaghel|mashaghel|مقاولات|cafe|cafeteria|salon|gym|clinic|office|firm|academy|travel|logistics|beauty|farm|garage|studio|photographer|boutique|store shop/i;
  const BUSINESS_CONTEXT_WORDS_FR = ['entreprise', 'magasin', 'boutique', 'restaurant', 'clinique', 'école', 'salon', 'bureau', 'studio', 'freelance', 'startup', 'marque'];
  const BUSINESS_CONTEXT_WORDS_DE = ['unternehmen', 'geschäft', 'laden', 'restaurant', 'klinik', 'schule', 'studio', 'büro', 'freelance', 'startup', 'marke', 'fitnessstudio', 'salon'];
  const hasBusinessContext = BUSINESS_CONTEXT_EN.test(text) || BUSINESS_CONTEXT_AR.test(text) || BUSINESS_CONTEXT_WORDS_FR.some(w => lower.includes(w)) || BUSINESS_CONTEXT_WORDS_DE.some(w => lower.includes(w));
  const isLongMessage = text.trim().split(/\s+/).length >= 8;

  // Conservative trigger: needs BOTH business context AND (problem OR idea OR growth) OR clear idea+problem
  const shouldConsult = (hasBusinessContext && (hasConsultationProblem || hasConsultationIdea || hasConsultationGrowth)) ||
    (hasConsultationIdea && hasConsultationProblem && isLongMessage) ||
    (hasConsultationIdea && hasConsultationGrowth && isLongMessage) ||
    (hasConsultationProblem && hasConsultationGrowth);

  // "Help me think" intent — user is confused and wants guidance, always triggers consultation
  if (hasHelpMeThink) return 'help_me_think';

  if (shouldConsult) return 'consultation';

  return 'question';
};

const isPositiveResponse = (text) => POSITIVE_RESPONSE_PATTERNS.some(p => p.test(text));
const isNegativeResponse = (text) => NEGATIVE_RESPONSE_PATTERNS.some(p => p.test(text));

module.exports = { handleMessage, detectIntent, advanceOrderFlow, ORDER_FLOW, detectServiceType };