"""Multilingual language & Arabic dialect detection (EN, AR, AR-LB, AR-KH, FR, DE + Arabizi).

Upgraded with two-rule Arabizi awareness so mixed Lebanese/Gulf Arabizi + English/French
tech sentences (e.g. 'kifak baddi website lal saydaliye', 'chou as3ar el CRM') are accurately
detected as Arabizi instead of falling back to English or French!
"""

from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass

from app.services.nlp.arabizi import analyze_arabizi

AR_RE = re.compile(r"[\u0600-\u06FF]")
DIACRITICS_RE = re.compile(r"[\u064B-\u0652\u0670]")

SUPPORTED_LANGS = ("en", "ar", "ar-LB", "ar-KH", "fr", "de")

LB_ARABIC_KEYWORDS = [
    "شو", "كيف", "بدي", "عم", "هيك", "هيدا", "هيدي", "حكي", "حكيني", "قديه", "قديش", "كتير", "يللا", "هلأ", "ليش",
]
KH_ARABIC_KEYWORDS = [
    "أبي", "ابي", "شلونك", "شلون", "زين", "وايد", "مافي", "شنو", "وين", "حياك", "يا هلا", "حقها", "وش",
]

EN_WORDS_STRONG = [
    "the", "and", "for", "with", "that", "this", "what", "where", "when", "which", "would", "could",
    "should", "shood", "have", "has", "are", "our", "your", "their", "they", "them", "can", "does",
    "doz", "don't", "doesn't", "want", "need", "build", "bild", "keep", "cost", "kost", "how",
    "much", "mutch", "about", "clients", "patients", "employees", "please", "thanks", "hello",
    "tell", "suggest", "recommend", "solution", "agency", "system", "sistem", "business", "biznis",
    "losing", "track", "custom", "roughly", "advance", "forgetting", "appointments", "reminders",
    "filter", "apartments", "sales", "where", "plus", "messages", "mesages", "wat", "yoos",
]

FR_WORDS_LONG = [
    "bonjour", "bonsoir", "salut", "coucou", "merci", "combien", "kombien", "tarif", "tarifs", "quoi",
    "comment", "svp", "veux", "voudrais", "voudrai", "voulez", "aimerais", "cherche", "créer", "creer", "construire",
    "développer", "developper", "besoin", "intéressé", "interesse", "projet", "tableau",
    "semaine", "moderne", "épuré", "epure", "personnel", "formidable", "boutique", "boutik", "devis",
    "pharmacie", "clinique", "entreprise", "recommandez", "conseillez", "conseyez", "système", "employés", "employes",
    "boulangerie", "patisserie", "pâtisserie", "commander", "proposez", "beaucoup", "clientes", "derniere", "dernière",
    "solution", "solusion", "digitale", "paiement", "payman", "vetements", "vêtements", "veteman", "coûte", "coute", "koute",
    "internete", "annulent", "anulent", "bujet", "beauté", "beaute", "bote",
    # Common FR phonetic & texting typos so misspelled French is still detected as French!
    "bjr", "bsr", "slt", "cmt", "veu", "comander", "pharmaci", "boulangeri", "boulanjerie",
    "recomandez", "servises", "servise",
]
FR_WORDS_SHORT = [
    "oui", "non", "je", "tu", "il", "elle", "nous", "vous", "pour", "dans", "avec", "mon", "ma", "un", "une",
    "très", "tres", "prix", "bord", "mois", "jour", "euros", "euro", "quel", "quelle", "kel", "ca", "ça", "va", "est", "les", "des",
]

DE_WORDS_LONG = [
    "hallo", "halo", "guten", "morgen", "abend", "danke", "vielen", "möchten", "mochten", "möchte", "mochte",
    "erstellen", "entwickeln", "gestalten", "bauen", "machen", "brauche", "brauhe", "benötige", "benotige",
    "dienstleistung", "dienstleistungen", "projekt", "wochen", "monat", "kosten", "kostet",
    "preise", "angebot", "webseite", "webseit", "anwendung", "apotheke", "apoteke", "apothecke", "empfehlen",
    "empfelen", "mitarbeiter", "mitarbeitern", "mitarbaitern", "unternehmen", "lösung", "losung", "welche", "welches", "bestellen",
    "bestelen", "zahnklinik", "zahnklink", "klinik", "gehts", "gets", "geets",
    "geschaeft", "geschäft", "gesheft", "buchung", "buhung", "erinnerung", "erinerung",
    "kleine", "klaine", "nutzen", "verlieren", "uberblik", "überblick", "ablaufdaten", "fuhre", "führe",
]
DE_WORDS_SHORT = [
    "ich", "du", "er", "sie", "es", "wir", "ihr", "uns", "gut", "ja", "nein", "preis", "sein",
    "für", "fur", "mit", "von", "auf", "ein", "eine", "einen", "mein", "meine", "bitte", "danke",
    "das", "die", "der", "den", "dem", "des", "und", "oder", "aber", "auch", "noch",
    "schon", "nicht", "sehr", "ganz", "nur", "hier", "dort", "was", "wie", "wi", "fil", "viel", "wo", "wer", "wann", "warum",
]


@dataclass(frozen=True)
class LangDetection:
    lang: str  # 'en' | 'ar' | 'ar-LB' | 'ar-KH' | 'fr' | 'de'
    dialect: str | None  # 'fos7a' | 'LB' | 'KH' | None
    arabizi: bool
    norm: str


def normalize_arabic(text: str) -> str:
    if not text:
        return ""
    t = unicodedata.normalize("NFD", text)
    t = DIACRITICS_RE.sub("", t)
    t = t.replace("أ", "ا").replace("إ", "ا").replace("آ", "ا").replace("ٱ", "ا")
    t = t.replace("ة", "ه").replace("ى", "ي")
    return t.strip().lower()


def normalize_for_match(text: str, lang: str = "en") -> str:
    if not text:
        return ""
    if lang.startswith("ar"):
        return normalize_arabic(text)
    t = unicodedata.normalize("NFD", text.lower())
    return re.sub(r"[\u0300-\u036f]", "", t)


def detect_lang(text: str) -> LangDetection:
    if not text or not text.strip():
        return LangDetection(lang="en", dialect=None, arabizi=False, norm="")

    raw_lower = text.lower()
    lower_nfd = unicodedata.normalize("NFD", raw_lower)
    has_arabic = bool(AR_RE.search(raw_lower))

    # 1. Arabic Script Detection + Dialect Classification
    if has_arabic:
        norm = normalize_arabic(text)
        lb_hits = sum(1 for k in LB_ARABIC_KEYWORDS if normalize_arabic(k) in norm)
        kh_hits = sum(1 for k in KH_ARABIC_KEYWORDS if normalize_arabic(k) in norm)
        if lb_hits > kh_hits:
            return LangDetection(lang="ar-LB", dialect="LB", arabizi=False, norm=norm)
        if kh_hits > lb_hits:
            return LangDetection(lang="ar-KH", dialect="KH", arabizi=False, norm=norm)
        return LangDetection(lang="ar", dialect="fos7a", arabizi=False, norm=norm)

    # 2. Score Arabizi BEFORE French/German so Lebanese Arabizi with French spellings
    # ("chou baddé", "sava kifak", "mch 3aref", "merci baddi website") stays Arabizi!
    arabizi_info = analyze_arabizi(text)

    # Score English, French & German explicitly so rich EN/FR/DE sentences NEVER get hijacked into Arabizi!
    en_score = sum(1 for w in EN_WORDS_STRONG if re.search(rf"\b{re.escape(w)}\b", raw_lower))

    fr_long = sum(1 for w in FR_WORDS_LONG if re.search(rf"\b{re.escape(w)}\b", raw_lower) or re.search(rf"\b{re.escape(w)}\b", lower_nfd))
    fr_short = sum(1 for w in FR_WORDS_SHORT if re.search(rf"\b{re.escape(w)}\b", raw_lower))
    fr_score = fr_long * 2 + fr_short

    de_long = sum(1 for w in DE_WORDS_LONG if re.search(rf"\b{re.escape(w)}\b", raw_lower) or re.search(rf"\b{re.escape(w)}\b", lower_nfd))
    de_short = sum(1 for w in DE_WORDS_SHORT if re.search(rf"\b{re.escape(w)}\b", raw_lower))
    de_score = de_long * 2 + de_short

    has_arabizi_numeral = bool(re.search(r"\b(?:[a-z]+[235789][a-z]*|[a-z]*[235789][a-z]{2,})\b", raw_lower))

    # If strong Arabizi signals exist, classify as Arabizi — UNLESS it's clearly a pure EN/FR/DE sentence without Arabizi numerals!
    if arabizi_info.is_arabizi:
        other_lang_dominant = (
            not has_arabizi_numeral
            and arabizi_info.hit_count <= 1
            and (en_score >= 3 or fr_score >= 3 or de_score >= 3)
        )
        if not other_lang_dominant:
            dialect = arabizi_info.dialect or "LB"
            lang_code = "ar-KH" if dialect == "KH" else "ar-LB"
            return LangDetection(
                lang=lang_code,
                dialect=dialect,
                arabizi=True,
                norm=arabizi_info.semantic_expansion.lower(),
            )

    # 3. French & German classification
    short_msg = len(raw_lower.split()) <= 6
    if fr_score >= 3 and fr_score >= de_score:
        return LangDetection(lang="fr", dialect=None, arabizi=False, norm=normalize_for_match(text, "fr"))
    if short_msg and fr_score >= 2 and fr_score > de_score:
        return LangDetection(lang="fr", dialect=None, arabizi=False, norm=normalize_for_match(text, "fr"))

    if de_score >= 3 and de_score > fr_score:
        return LangDetection(lang="de", dialect=None, arabizi=False, norm=normalize_for_match(text, "de"))
    if short_msg and de_score >= 2 and de_score > fr_score:
        return LangDetection(lang="de", dialect=None, arabizi=False, norm=normalize_for_match(text, "de"))

    return LangDetection(lang="en", dialect=None, arabizi=False, norm=normalize_for_match(text, "en"))
