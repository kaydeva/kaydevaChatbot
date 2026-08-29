'use strict';

const kb = require('../data/kb.json');

// Normalize text for matching: lower, strip diacritics for Arabic, simple tokenization
const normalizeForMatch = (text, lang) => {
  if (!text) return '';
  let t = text + '';
  if (lang && lang.startsWith('ar')) {
    // strip arabic diacritics + normalize similar chars
    t = t.normalize('NFD').replace(/[\u064B-\u0652]/g, '').replace(/\u0670/g, '');
    t = t.replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/أ/g, 'ا').replace(/إ/g, 'ا').replace(/ٱ/g, 'ا');
    t = t.toLowerCase();
  } else {
    t = t.toLowerCase();
    t = t.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); // combining marks
  }
  return t;
};

// Tokenize: split on whitespace + punctuation, keep arabic/alphanum sequences
const tokenize = (text) => (text || '').match(/[a-zA-Z0-9\u0600-\u06FF]+/g) || [];

/** Score a user query against a single KB entry.
 *  Returns a numeric score (0 to 1+). Higher = better match.
 */
const scoreEntry = (entry, queryNorm, lang) => {
  let score = 0;
  const { tags = [], topic = '', answer = {} } = entry;

  const tagSet = new Set(tags.map(t => normalizeForMatch(t, lang)));
  const queryTokens = tokenize(queryNorm);

  // Token-level tag matching: only match whole tokens
  for (const tok of queryTokens) {
    if (tagSet.has(tok)) {
      // For very short tags (≤2 chars like "hi", "yo"), require the query to be short too
      // to avoid matching "hi" from "high" when the query is a long technical sentence
      if (tok.length <= 2 && queryTokens.length > 4) continue;
      score += 1.5;
    }
  }

  // Boost for tag phrase matches — use word-boundary regex to prevent substring false positives
  for (const tag of tags) {
    const tagNorm = normalizeForMatch(tag.replace(/_/g, ' '), lang);
    if (!tagNorm) continue;
    // For short tags (≤3 chars), require word-boundary match to prevent "hi" matching "high"
    if (tagNorm.length <= 3) {
      const boundaryRegex = new RegExp(`(?:^|\\s|[^a-zA-Z0-9\\u0600-\\u06FF])${tagNorm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:$|\\s|[^a-zA-Z0-9\\u0600-\\u06FF])`, 'i');
      if (boundaryRegex.test(` ${queryNorm} `)) score += 3.0;
    } else {
      if (queryNorm.includes(tagNorm)) score += 3.0;
    }
  }

  // Topic word overlap
  const topicNorm = normalizeForMatch(topic, lang);
  for (const tok of queryTokens) {
    if (topicNorm.includes(tok) || tok.includes(topicNorm)) score += 0.8;
  }

  // Overlap with answer text
  const ansText = normalizeForMatch(answer[lang] || answer.en || '', lang);
  for (const tok of queryTokens) {
    if (tok.length > 2 && ansText.includes(tok)) score += 0.3;
  }

  // Normalize by query length: divide by sqrt(number of tokens)
  const qLen = queryTokens.length || 1;
  return qLen > 0 ? score / Math.sqrt(qLen) : 0;
};

/** Retrieve the best KB answer for a user query.
 *  Returns { entry, score, answerMap } where answerMap = entry.answer[lang] if available.
 */
const searchKB = (query, lang) => {
  if (!query || query.length < 3) return { entry: null, score: 0, answerMap: {} };

  const queryNorm = normalizeForMatch(query, lang);
  let bestEntry = null;
  let bestScore = 0;

  for (const entry of kb.entries) {
    const s = scoreEntry(entry, queryNorm, lang);
    if (s > bestScore) {
      bestScore = s;
      bestEntry = entry;
    }
  }

  const answerMap = bestEntry ? { ...bestEntry.answer } : {};
  return { entry: bestEntry, score: bestScore, answerMap };
};

/** Get formatted background context from KB entries for LLM prompt augmentation. */
const getRelevantKBContext = (query, lang, limit = 4) => {
  const queryNorm = normalizeForMatch(query, lang);
  const scored = kb.entries.map(entry => ({
    entry,
    score: scoreEntry(entry, queryNorm, lang)
  })).sort((a, b) => b.score - a.score);

  const top = scored.slice(0, limit);
  return top.map(item => {
    const ans = item.entry.answer[lang] || item.entry.answer.en || Object.values(item.entry.answer)[0];
    return `[Topic: ${item.entry.topic}] Tags: ${item.entry.tags.join(', ')}\nContent: ${ans}`;
  }).join('\n\n');
};

/** Synthesize a smart offline response when LLM key is absent or offline. */
const smartFallbackAnswer = (query, lang) => {
  const queryNorm = normalizeForMatch(query, lang);
  const scored = kb.entries.map(entry => ({
    entry,
    score: scoreEntry(entry, queryNorm, lang)
  })).sort((a, b) => b.score - a.score);

  const topEntry = scored[0] && scored[0].score > 0.15 ? scored[0].entry : null;
  const secondEntry = scored[1] && scored[1].score > 0.15 ? scored[1].entry : null;

  const langKey = (['en', 'ar', 'ar-LB', 'ar-KH', 'fr', 'de'].includes(lang)) ? lang : 'en';

  if (topEntry) {
    const topAns = topEntry.answer[langKey] || topEntry.answer.en;
    if (secondEntry) {
      const secondAns = secondEntry.answer[langKey] || secondEntry.answer.en;
      const combined = {
        en: `${topAns}\n\nAdditionally regarding your inquiry: ${secondAns}`,
        ar: `${topAns}\n\nإضافة إلى ذلك فيما يتعلق باستفسارك: ${secondAns}`,
        'ar-LB': `${topAns}\n\nوكمان بالنسبة لسؤالك: ${secondAns}`,
        'ar-KH': `${topAns}\n\nوبالإضافة لشغلك واستفسارك: ${secondAns}`,
        fr: `${topAns}\n\nDe plus concernant votre demande : ${secondAns}`,
        de: `${topAns}\n\nZusätzlich zu Ihrer Anfrage: ${secondAns}`,
      };
      return combined[langKey] || combined.en;
    }
    return topAns;
  }

  // General studio fallback answer when no specific KB match at all
  const studioOverview = {
    en: "Kaydeva is a specialized digital development studio led by Kathy (Kawthar Abdulla). We craft custom web applications, high-performance dashboards, mobile apps (iOS/Android), and intuitive UI/UX design. Even for complex tech requirements, we customize every solution from scratch to match your exact business goals.",
    ar: "استوديو Kaydeva متخصص في التطوير الرقمي والبرمجة المخصصة بقيادة كوثر عبد الله (Kathy). نبني تطبيقات الويب، لوحات التحكم التحليلية، تطبيقات الموبايل (iOS/Android)، وتصاميم UI/UX. نبتكر حلولاً برمجية مخصصة تناسب أهدافك بدقة.",
    'ar-LB': "استوديو Kaydeva مختص بالتطوير الرقمي والبرمجة بقيادة كاثي (كوثر عبد الله). بنعمل مواقع، داشبوردات تفاعلية، تطبيقات موبايل، وتصاميم UI/UX. شو ما كانت فكرتك بنصممها وبنبنيها من الصفر حسب طلبك.",
    'ar-KH': "استوديو Kaydeva متخصص في التطوير البرمجي والرقمي بقيادة كاثي (كوثر عبد الله). نقدم حلول متكاملة للمواقع، لوحات التحكم، تطبيقات الجوال وتصاميم UI/UX المخصصة بالكامل لمشروعك.",
    fr: "Kaydeva est un studio de développement numérique dirigé par Kathy (Kawthar Abdulla). Nous créons des applications web sur mesure, des tableaux de bord analytiques, des applications mobiles et des designs UI/UX adaptés à vos besoins.",
    de: "Kaydeva ist ein Studio für digitale Entwicklung unter der Leitung von Kathy (Kawthar Abdulla). Wir entwickeln maßgeschneiderte Webanwendungen, Dashboards, Mobile Apps und UI/UX-Designs nach Ihren Anforderungen.",
  };

  return studioOverview[langKey] || studioOverview.en;
};

/** Friendly threshold logic. */
const KB_THRESHOLDS = { en: 0.28, ar: 0.25, 'ar-LB': 0.22, 'ar-KH': 0.22, fr: 0.27, de: 0.27 };

module.exports = { searchKB, scoreEntry, normalizeForMatch, tokenize, getRelevantKBContext, smartFallbackAnswer, KB_THRESHOLDS };