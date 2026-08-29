'use strict';

/**
 * emotion.js - Multilingual emotion/sentiment detection.
 * Returns {label, intensity, empathyPrefix} where empathyPrefix is a short
 * prefix the bot can prepend to its reply to show it "understands" the tone.
 */

const emotionPatterns = {
  // English
  en: {
    angry: ['angry', 'terrible', 'worst', 'useless', 'ridiculous', 'scam', 'hate', 'garbage', 'waste', 'fed up', ' pissed', 'annoying', 'frustrated'],
    happy: ['thanks', 'thank you', 'great', 'awesome', 'amazing', 'love', 'nice', 'good', 'perfect', 'beautiful', 'super', 'cool', 'fantastic'],
    urgent: ['urgent', 'asap', 'immediately', 'now', 'quick', 'rush', 'emergency'],
    sad: ['sad', 'sorry', 'apologize', 'unfortunate', 'issue', 'problem', 'disappointed'],
  },
  // Arabic (fos7a + dialects via normalized keywords)
  ar: {
    angry: ['زعلان', 'غاضب', 'سيء', 'تعبت', 'مقيت', 'حرام', 'خرب', 'م frustrating', 'م annoying'],
    happy: ['شكراً', 'ممتاز', 'رائع', 'حب', 'بخير', 'سعادت', 'great', 'thank you'],
    urgent: ['عاجل', 'سرعان', 'ضرورة', 'فوراً', 'الآن'],
    sad: ['سوء', 'مشكلة', 'آسف', 'أعذار'],
  },
  // Lebanese dialect normalized Arabizi/LB keywords
  'ar-LB': {
    angry: ['za3lan', 'mch mnee7', 'khara', 'wazze', '7assen', 'baddak', 'shoufi', 'leish', '7assenak'],
    happy: ['shukran', 'mabsoot', 'mabsoota', '7alew', '7aleweh', 'yallaah', 'tayeeb'],
    urgent: ['halla', 'bedde halla', 'yalli sari', 'asu'],
  },
  // Khaleeji dialect normalized
  'ar-KH': {
    angry: ['za3lan', '7assen', 'mabi', 'shlonk', 'mushkila'],
    happy: ['shukran', 'zain', 'kthir', 'mabsoot'],
    urgent: ['halli', 'sari', 'mafi time'],
  },
  // French
  fr: {
    angry: ['énervé', 'colérique', 'fâché', 'agaçant', 'horrible', 'nul', 'décevant'],
    happy: ['merci', 'super', 'gentil', 'content', 'heureux', 'formidable', 'top'],
    urgent: ['urgent', 'vite', 'aussitôt', 'impératif'],
    sad: ['désolé', 'désolée', 'dommage', 'problème'],
  },
  // German
  de: {
    angry: ['ärgerlich', 'schlecht', 'schrecklich', 'wütend', 'boese', 'mist', 'verstimmt'],
    happy: ['danke', 'toll', 'gut', 'freut mich', 'schön', 'super', 'klasse'],
    urgent: ['dringend', 'sofort', 'augenblicklich'],
    sad: ['leid', 'schade', 'problem', 'un Glück'],
  },
};

const emotionScores = (textLower, lang) => {
  const patterns = emotionPatterns[lang] || emotionPatterns.en;
  let bestLabel = 'neutral';
  let bestScore = 0;
  let totalMatched = 0;

  for (const [label, keywords] of Object.entries(patterns)) {
    let score = 0;
    for (const kw of keywords) {
      // Use word boundary matching to avoid false positives (e.g. "now" matching inside "know")
      const regex = new RegExp(`(?:^|\\s|[^a-zA-Z])${kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:$|\\s|[^a-zA-Z])`, 'i');
      if (regex.test(textLower)) {
        score += 1;
        totalMatched++;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestLabel = label;
    }
  }

  // If nothing matched strongly, default neutral
  if (bestScore < 1) bestLabel = 'neutral';

  // Intensity: ratio of matched keywords to total words (approximate)
  const wordCount = textLower.split(/\s+/).filter(w => w.length > 1).length || 1;
  const intensity = Math.min(1, (bestScore / wordCount) * 10);

  // Empathy prefix per label+lang
  const empathy = {
    en: { angry: 'I\'m sorry to hear that ', happy: 'Great! ', urgent: 'I understand this is urgent. ', sad: 'I\'m sorry you\'re dealing with this. ' },
    ar: { angry: 'أنا آسف لسماع ذلك ', happy: 'رائع! ', urgent: 'أنا أفهم أن هذا عاجل. ', sad: 'أنا آسف أنك تتعامل مع هذا. ' },
    'ar-LB': { angry: 'أنا حزين لسمعك كذا ', happy: 'مبسوطة! ', urgent: 'أنا بفهم إنو عاجل. ', sad: 'أنا آسف إنتو بتلاقو كذا. ' },
    'ar-KH': { angry: 'أنا حزين للإنزعاج ', happy: 'زين! ', urgent: 'أنا بفهم إنو عاجل. ', sad: 'أنا آسف إنتو بتواجهو كذا. ' },
    fr: { angry: 'Désolé d\'entendre cela ', happy: 'Super! ', urgent: 'Je comprends que c\'est urgent. ', sad: 'Désolé que vous traversiez cela. ' },
    de: { angry: 'Es tut mir leid zu hören ', happy: 'Super! ', urgent: 'Ich verstehe, dass dies dringend ist. ', sad: 'Es tut mir leid, dass Sie das durchmachen. ' },
  }[lang] || { angry: '', happy: '', urgent: '', sad: '' };

  return { label: bestLabel, intensity: parseFloat(intensity.toFixed(2)), empathyPrefix: empathy[bestLabel] || empathy.neutral || '' };
};

module.exports = { emotionScores };