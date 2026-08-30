'use strict';

/**
 * i18n.js - Language detection, Arabic dialect classification (Lebanese/Khaleeji),
 * Arabizi normalization, and 6-language translation dictionary.
 * Languages: en, ar (fos7a), ar-LB, ar-KH, fr, de.
 */

const AR_ESC = /[\u0600-\u06FF]/; // Arabic script range

// Lebanese dialect keyword lists (norm, diacritics stripped)
const LB_KEYWORDS = [
  'shu', 'chou', 'kif', 'keef', 'ktir', 'kteer', 'baddi', 'beddi', 'badde',
  'hek', 'hayda', 'hayde', 'mnee7', 'mneeh', 'yalla', 'leish', 'lesh',
  'eh', 'ahla', 'kifak', 'kifik', 'shu fi', 'shu hadaf', 'tayeib', 'mabsoot', 'mabsoota',
  'law', 'malak', 'inti', 'anti', 'bnat', 'ekher', 'kil', 'kell',
  'شو', 'كيف', 'بدي', 'عم', 'هيك', 'هيدا', 'هيدي', 'حكي', 'حكيني', 'قديه', 'قديش', 'كتير', 'يللا',
];

// Khaleeji dialect keyword lists
const KH_KEYWORDS = [
  'abghi', 'abi', 'abbi', 'wain', 'wayn', 'shlon', 'shlonik', 'shlonak',
  'zain', 'kther', 'kthir', 'mo', 'mafi', 'tabe', 'taban',
  'widdi', 'batbe', 'kaif hal', 'shloki', 'أبي', 'شلونك', 'زين', 'وايد', 'مافي', 'شنو', 'شلون', 'وين', 'حياك', 'يا هلا', 'كم', 'حقها',
];

// Arabic root normalizer: strip diacritics, normalize similar chars
const stripDiacritics = (str) =>
  str.normalize('NFD').replace(/[\u064B-\u0652]/g, '').replace(/\u0670/g, '');

// Arabic script normalizer: normalize Alif variations, Ta Marbuta -> Ha, etc.
const normalizeArabic = (str) => {
  if (!str) return '';
  return str
    .normalize('NFD')
    .replace(/[\u064B-\u0652]/g, '') // kill diacritics
    .replace(/\u0625/g, '') // Alif qasra
    .replace(/\u0623/g, '') // Alif mamduda
    .replace(/\u0622/g, '') // Alif maksura? actually keep
    .replace(/\u0624/g, '') // Ta Marbuta -> Ha
    .replace(/\u0627/g, 'ا') // normalize Alif to baseline
    .replace(/\u0629/g, 'ه') // Persian hamza
    .replace(/ة/g, 'ه') // Ta Marbuta -> Ha
    .replace(/ى/g, 'ي') // Alif with hamza below -> Ya
    .trim().toLowerCase();
};

// Arabizi digit map: latin letters + digits that represent Arabic phonemes
// 3 = ع, 7 = ح, 2 = ء, 5 = خ, 9 = ق, 8 = غ
const ARABIZI_MAP = {
  '3': 'a', '7': 'h', '2': "'", '5': 'kh', '9': 'q', '8': 'gh',
};

// Normalize Arabizi text: transliterate digits to letters, lower, remove non-alpha
const normalizeArabizi = (text) => {
  if (!text) return '';
  let out = text.normalize('NFD').toLowerCase();
  // replace digits with mapped letters
  for (const [d, r] of Object.entries(ARABIZI_MAP)) {
    out = out.replace(new RegExp(d, 'g'), r);
  }
  // keep arabic letters and latin letters, remove digits except those mapped already
  out = out.replace(/[^a-z\u0600-\u06FF\s]/g, ' ');
  return out.trim();
};

/**
 * detectLang(text) -> {lang, dialect, arabizi, norm}
 * lang: 'en' | 'ar' | 'ar-LB' | 'ar-KH' | 'fr' | 'de'
 * dialect: 'fos7a' | 'LB' | 'KH' | null
 * arabizi: boolean
 */
const detectLang = (text) => {
  if (!text) return { lang: 'en', dialect: null, arabizi: false, norm: '' };

  const lower = text.normalize ? text.normalize('NFD').toLowerCase() : (text + '').toLowerCase();

  // Detect Arabic script presence
  const hasArabic = AR_ESC.test(lower);

  // Detect Arabizi: contains latin letters mixed with digits or common Arabizi patterns
  const arabiziPattern = /[a-zA-Z0-9]{2,}/;
  const hasLatin = arabiziPattern.test(lower);

  // French detection: common French words (avoid loanwords shared with EN/DE)
  const frWordsLong = ['bonjour', 'salut', 'coucou', 'bonsoir', 'merci', 'combien', 'tarif', 'tarifs', 'quoi', 'comment', 'svp', 'veux', 'voulez', 'aimerais', 'cherche', 'créer', 'creer', 'construire', 'développer', 'developper', 'besoin', 'intéressé', 'interesse', 'projet', 'tableau', 'semaine', 'moderne', 'épuré', 'epure', 'personnel', 'formidable', 'boutique', 'application', 'devis'];
  const frWordsShort = ['oui', 'non', 'je', 'tu', 'il', 'elle', 'nous', 'vous', 'pour', 'dans', 'avec', 'très', 'tres', 'super', 'bien', 'top', 'prix', 'bord', 'mois', 'jour', 'euros', 'euro'];
  const frScoreLong = frWordsLong.filter(w => lower.includes(w)).length;
  const frScoreShort = frWordsShort.filter(w => new RegExp(`\\b${w}\\b`).test(lower)).length;
  const frScore = frScoreLong + frScoreShort;

  // German detection: common German words (use word-boundary for short words to avoid false substring matches)
  const deWordsLong = ['hallo', 'guten', 'morgen', 'abend', 'danke', 'vielen', 'möchten', 'mochten', 'erstellen', 'entwickeln', 'gestalten', 'bauen', 'machen', 'brauche', 'benötige', 'benotige', 'dienstleistung', 'projekt', 'wochen', 'monat', 'kosten', 'kostet', 'preise', 'angebot', 'was', 'wie', 'wo', 'wer', 'wann', 'warum', 'webseite', 'anwendung'];
  const deWordsShort = ['ich', 'du', 'er', 'sie', 'es', 'wir', 'ihr', 'gut', 'ja', 'nein', 'preis', 'sein', 'für', 'fur', 'mit', 'von', 'auf', 'ein', 'eine', 'einen', 'bitte', 'danke', 'das', 'die', 'der', 'den', 'dem', 'des', 'und', 'oder', 'aber', 'auch', 'noch', 'schon', 'nicht', 'sehr', 'ganz', 'nur', 'hier', 'dort'];
  const deScoreLong = deWordsLong.filter(w => lower.includes(w)).length;
  const deScoreShort = deWordsShort.filter(w => new RegExp(`\\b${w}\\b`).test(lower)).length;
  const deScore = deScoreLong + deScoreShort;

  // For short messages, lower threshold to 1 match
  const shortMsg = lower.split(/\s+/).length <= 6;
  if (frScore >= 2 || (shortMsg && frScore >= 1 && frScore > deScore)) return { lang: 'fr', dialect: null, arabizi: false, norm: normalizeArabic ? normalizeArabic(lower) : lower };

  if (deScore >= 2 || (shortMsg && deScore >= 1 && deScore > frScore)) return { lang: 'de', dialect: null, arabizi: false, norm: normalizeArabic ? normalizeArabic(lower) : lower };

  // Arabizi detection: digits must be EMBEDDED within words (e.g. "3am", "7aki", "kifak5")
  // Standalone numbers (e.g. "1500", "2 weeks") should NOT trigger Arabizi
  const hasLatinLetters = /[a-z]/.test(lower);
  const arabiziDigits = lower.split('').filter(ch => '372598'.includes(ch)).length;
  // Check if digits are embedded within latin words (not standalone numbers)
  const embeddedArabizi = /\b[a-z]*[372598][a-z]+\b|\b[a-z]+[372598][a-z]*\b/.test(lower);
  const looksArabizi = hasLatinLetters && arabiziDigits >= 1 && embeddedArabizi;

  if (looksArabizi) {
    // Arabizi mode: normalize and classify dialect based on norm keywords
    const norm = normalizeArabizi(lower);
    const lbHits = LB_KEYWORDS.filter(k => norm.includes(k)).length;
    const khHits = KH_KEYWORDS.filter(k => norm.includes(k)).length;
    if (lbHits > khHits) {
      return { lang: 'ar-LB', dialect: 'LB', arabizi: true, norm };
    } else if (khHits > lbHits) {
      return { lang: 'ar-KH', dialect: 'KH', arabizi: true, norm };
    } else {
      // default to Lebanese if unclear, since Lebanese has most common Arabizi words
      return { lang: 'ar-LB', dialect: 'LB', arabizi: true, norm };
    }
  }

  if (hasArabic) {
    // Arabic script: normalize and classify dialect
    const norm = normalizeArabic(lower);
    const lbHits = LB_KEYWORDS.filter(k => norm.includes(k)).length;
    const khHits = KH_KEYWORDS.filter(k => norm.includes(k)).length;
    if (lbHits > khHits) {
      return { lang: 'ar-LB', dialect: 'LB', arabizi: false, norm };
    } else if (khHits > lbHits) {
      return { lang: 'ar-KH', dialect: 'KH', arabizi: false, norm };
    } else {
      // default to MSA/fos7a if no strong dialect signals
      return { lang: 'ar', dialect: 'fos7a', arabizi: false, norm };
    }
  }

  // Check for pure Latin keywords that are Arabic/Lebanese (no digits, no Arabic script)
  // Use flexible matching so "kifak", "kefak", "kefk", "kfk" all match
  // Set arabizi: true since user is writing Arabic in Latin script
  // BUT: skip common English words that happen to match (e.g. "hello" → "ahla")
  const COMMON_EN_WORDS = new Set(['hello', 'hey', 'hi', 'hii', 'hiii', 'helloo', 'hellooo', 'heyy', 'heyyy', 'heyyyy', 'yes', 'no', 'ok', 'bye', 'good', 'nice', 'fine', 'well', 'love', 'cool', 'super', 'great', 'awesome', 'help', 'what', 'when', 'where', 'how', 'who', 'why', 'can', 'you', 'the', 'and', 'for', 'not', 'but', 'with', 'this', 'that', 'from', 'have', 'make', 'like', 'want', 'need', 'know', 'think', 'right', 'sure', 'thing', 'time', 'day', 'way', 'new', 'old', 'big', 'little', 'first', 'last', 'long', 'great', 'high', 'small', 'large', 'next', 'early', 'young', 'important', 'few', 'public', 'bad', 'same', 'able']);
  const hasEnglishWord = lower.split(/\s+/).some(w => COMMON_EN_WORDS.has(w));
  // Match single-word keywords (exact or prefix) AND multi-word keywords (exact match)
  const pureLatinLbHits = LB_KEYWORDS.filter(k => {
    if (!/^[a-z]+$/.test(k)) {
      // Multi-word keyword: exact match only (e.g. "shu fi", "shu hadaf")
      return k === lower;
    }
    if (COMMON_EN_WORDS.has(k)) return false;
    return arabiziWordMatch(lower, k);
  }).length;
  const pureLatinKhHits = KH_KEYWORDS.filter(k => {
    if (!/^[a-z]+$/.test(k)) {
      return k === lower;
    }
    if (COMMON_EN_WORDS.has(k)) return false;
    return arabiziWordMatch(lower, k);
  }).length;
  if (pureLatinLbHits >= 1 && pureLatinLbHits > pureLatinKhHits && !hasEnglishWord) {
    return { lang: 'ar-LB', dialect: 'LB', arabizi: true, norm: lower };
  }
  if (pureLatinKhHits >= 1 && pureLatinKhHits > pureLatinLbHits && !hasEnglishWord) {
    return { lang: 'ar-KH', dialect: 'KH', arabizi: true, norm: lower };
  }

  // English fallback
  return { lang: 'en', dialect: null, arabizi: false, norm: lower };
};

// ─── Arabizi Transliteration: Arabic script → Latin + digits ───────────
// Converts Arabic text to Arabizi so bot replies match the user's script
const ARABIZI_TO_LATIN = {
  '\u0627': 'a',   // ا alef
  '\u0628': 'b',   // ب
  '\u062A': 't',   // ت
  '\u062B': 'th',  // ث
  '\u062C': 'j',   // ج
  '\u062D': '7',   // ح
  '\u062E': '5',   // خ
  '\u062F': 'd',   // د
  '\u0630': 'th',  // ذ
  '\u0631': 'r',   // ر
  '\u0632': 'z',   // ز
  '\u0633': 's',   // س
  '\u0634': 'sh',  // ش
  '\u0635': 's',   // ص
  '\u0636': 'd',   // ض
  '\u0637': 't',   // ط
  '\u0638': 'z',   // ظ
  '\u0639': '3',   // ع
  '\u063A': '8',   // غ
  '\u0641': 'f',   // ف
  '\u0642': '9',   // ق
  '\u0643': 'k',   // ك
  '\u0644': 'l',   // ل
  '\u0645': 'm',   // م
  '\u0646': 'n',   // ن
  '\u0647': 'h',   // ه
  '\u0648': 'w',   // و
  '\u064A': 'y',   // ي
  '\u0629': 'a',   // ة (ta marbuta → a)
  '\u0621': '2',   // ء (hamza → 2)
  '\u0623': 'a',   // أ (alef with hamza → a)
  '\u0625': 'i',   // إ (alef with hamza below → i)
  '\u0622': 'a',   // آ (alef madda → a)
  '\u0624': '2',   // ؤ (waw with hamza → 2)
  '\u0626': '2',   // ئ (ya with hamza → 2)
  '\u0649': 'a',   // ى (alef maqsura → a)
};

const arabiziTransliterate = (text) => {
  if (!text) return '';
  let out = '';
  for (const ch of text) {
    if (ARABIZI_TO_LATIN[ch]) {
      out += ARABIZI_TO_LATIN[ch];
    } else if (/[\u0600-\u06FF]/.test(ch)) {
      // Unknown Arabic char → skip (don't transliterate unknowns)
      continue;
    } else {
      out += ch; // Keep Latin, digits, punctuation, spaces as-is
    }
  }
  // Clean up double letters: "sh" is fine, but "thh" → "th"
  out = out.replace(/(.)\1{2,}/g, '$1$1');
  return out;
};

// ─── Flexible Arabizi keyword matching ─────────────────────────────────
// Normalizes Arabizi input so variations like "kifak", "kefak", "kefk", "kfk" all match
const normalizeArabiziInput = (text) => {
  if (!text) return '';
  let t = text.toLowerCase().trim();
  // Remove vowels for fuzzy matching: "kifak" → "kfk", "kefak" → "kfk"
  t = t.replace(/[aeiou]/g, '');
  // Normalize common consonant clusters
  t = t.replace(/sh/g, 'x');   // sh → x (avoid stripping 'h' from 'sh')
  t = t.replace(/kh/g, '5');   // kh → 5
  t = t.replace(/th/g, '0');   // th → 0
  t = t.replace(/gh/g, '8');   // gh → 8
  // Remove duplicate consecutive chars: "ktiir" → "ktir"
  t = t.replace(/(.)\1+/g, '$1');
  return t;
};

// Check if a user word matches an Arabizi keyword (flexible)
const arabiziWordMatch = (userWord, keyword) => {
  const nw = normalizeArabiziInput(userWord);
  const nk = normalizeArabiziInput(keyword);
  // Exact match after normalization
  if (nw === nk) return true;
  // Prefix match for short keywords (e.g. "kf" matches "kfk", "kt" matches "ktir")
  if (nk.length >= 2 && nw.length >= 2 && nw.startsWith(nk)) return true;
  if (nk.length >= 2 && nw.length >= 2 && nk.startsWith(nw)) return true;
  return false;
};

// Levenshtein distance (needed for fuzzy matching)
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

module.exports = { detectLang, normalizeArabizi, normalizeArabic, arabiziTransliterate, arabiziWordMatch, normalizeArabiziInput, LB_KEYWORDS, KH_KEYWORDS, ARABIZI_MAP };

/** Arabic dialect translation overrides (per-dialect responses for key messages)
 * The bot main i18n dict uses 'ar' as base; dialect-specific overrides applied at runtime.
 */