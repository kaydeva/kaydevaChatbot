"""Multilingual emotion / sentiment detection (EN, AR, AR-LB, AR-KH, ar-LATN Arabizi, FR, DE)."""

from __future__ import annotations

import re
from dataclasses import dataclass

EMOTION_PATTERNS: dict[str, dict[str, list[str]]] = {
    "en": {
        "angry": ["angry", "terrible", "worst", "useless", "ridiculous", "scam", "hate", "garbage", "waste", "fed up", "pissed", "annoying", "frustrated"],
        "happy": ["thanks", "thank you", "great", "awesome", "amazing", "love", "nice", "good", "perfect", "beautiful", "super", "cool", "fantastic"],
        "urgent": ["urgent", "asap", "immediately", "now", "quick", "rush", "emergency"],
        "sad": ["sad", "sorry", "apologize", "unfortunate", "issue", "problem", "disappointed"],
    },
    "ar": {
        "angry": ["زعلان", "غاضب", "سيء", "تعبت", "مقيت", "حرام", "خرب"],
        "happy": ["شكراً", "شكرا", "ممتاز", "رائع", "حب", "بخير", "سعادة", "great", "thank you"],
        "urgent": ["عاجل", "سرعان", "ضرورة", "فوراً", "فورا", "الآن", "بسرعة"],
        "sad": ["سوء", "مشكلة", "آسف", "أعذار"],
    },
    "ar-LB": {
        "angry": ["za3lan", "mch mnee7", "mish mni7", "ta3ban", "زعلان", "غاضب", "سيء", "تعبان"],
        "happy": ["shukran", "choukran", "mersi", "yeslamo", "mabsoot", "mabsoota", "7elo", "mni7", "tayeb", "حلو", "ممتاز", "يسلمو"],
        "urgent": ["halla", "halla2", "hl2", "dighri", "bser3a", "asap", "urgent", "عاجل", "بسرعة", "هلأ"],
        "sad": ["mushkile", "mishkle", "daye3", "مشكلة", "آسف", "ضايع"],
    },
    "ar-KH": {
        "angry": ["za3lan", "mabi", "زعلان", "غاضب", "سيء"],
        "happy": ["shukran", "zain", "kthir", "mabsoot", "زين", "مشكور", "ممتاز"],
        "urgent": ["sari", "mafi time", "عاجل", "بسرعة", "فوراً"],
        "sad": ["mushkila", "مشكلة", "آسف"],
    },
    "fr": {
        "angry": ["énervé", "colérique", "fâché", "agaçant", "horrible", "nul", "décevant"],
        "happy": ["merci", "super", "gentil", "content", "heureux", "formidable", "top"],
        "urgent": ["urgent", "vite", "aussitôt", "impératif"],
        "sad": ["désolé", "désolée", "dommage", "problème"],
    },
    "de": {
        "angry": ["ärgerlich", "schlecht", "schrecklich", "wütend", "boese", "mist", "verstimmt"],
        "happy": ["danke", "toll", "gut", "freut mich", "schön", "super", "klasse"],
        "urgent": ["dringend", "sofort", "augenblicklich"],
        "sad": ["leid", "schade", "problem"],
    },
}

EMPATHY_PREFIXES: dict[str, dict[str, str]] = {
    "en": {
        "angry": "I'm sorry to hear that — let's solve this directly. ",
        "happy": "Great! ",
        "urgent": "I understand this is urgent. ",
        "sad": "I'm sorry you're dealing with this. ",
    },
    "ar": {
        "angry": "أنا آسف لسماع ذلك — دعنا نحل الموضوع مباشرة. ",
        "happy": "رائع! ",
        "urgent": "أفهم أن هذا عاجل. ",
        "sad": "أنا آسف أنك تواجه هذه المشكلة. ",
    },
    "ar-LB": {
        "angry": "آسف تسمع هيك — خلينا نحلها دغري. ",
        "happy": "مبسوطة! ",
        "urgent": "بفهم إنو الموضوع عاجل. ",
        "sad": "آسف إنك عم تمر بهالمشكلة. ",
    },
    "ar-KH": {
        "angry": "السموحة على الإزعاج — خلنا نحلها فوراً. ",
        "happy": "زين! ",
        "urgent": "أفهم إن الموضوع عاجل. ",
        "sad": "آسف إنك تواجه هالمشكلة. ",
    },
    "ar-LATN": {
        "angry": "Asef esma3 hek — 5allina n7ella dighri. ",
        "happy": "7elo ktir! ",
        "urgent": "Befham inno el mawdou3 mosta3jel. ",
        "sad": "Asef innak 3am tmor b hal mushkile. ",
    },
    "fr": {
        "angry": "Désolé d'entendre cela — réglons cela directement. ",
        "happy": "Super ! ",
        "urgent": "Je comprends que c'est urgent. ",
        "sad": "Désolé que vous traversiez cela. ",
    },
    "de": {
        "angry": "Es tut mir leid das zu hören — lassen Sie uns das direkt lösen. ",
        "happy": "Super! ",
        "urgent": "Ich verstehe, dass dies dringend ist. ",
        "sad": "Es tut mir leid, dass Sie damit zu kämpfen haben. ",
    },
}


@dataclass(frozen=True)
class EmotionResult:
    label: str
    intensity: float
    empathy_prefix: str


def analyze_emotion(text: str, lang: str = "en", arabizi: bool = False) -> EmotionResult:
    lower = (text or "").lower()
    patterns = EMOTION_PATTERNS.get(lang, EMOTION_PATTERNS["en"])
    best_label = "neutral"
    best_score = 0

    for label, keywords in patterns.items():
        score = 0
        for kw in keywords:
            pat = rf"(?:^|\s|[^a-zA-Z\u0600-\u06FF]){re.escape(kw)}(?:$|\s|[^a-zA-Z\u0600-\u06FF])"
            if re.search(pat, lower, re.IGNORECASE):
                score += 1
        if score > best_score:
            best_score = score
            best_label = label

    if best_score < 1:
        best_label = "neutral"

    words = [w for w in lower.split() if len(w) > 1]
    word_count = len(words) or 1
    intensity = round(min(1.0, (best_score / word_count) * 10), 2)
    empathy_key = "ar-LATN" if arabizi else lang
    empathy = EMPATHY_PREFIXES.get(empathy_key, EMPATHY_PREFIXES["en"]).get(best_label, "")
    return EmotionResult(label=best_label, intensity=intensity, empathy_prefix=empathy)
