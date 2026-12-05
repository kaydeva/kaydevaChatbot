"""Universal All-Language Pronunciation & Misspelling Engine (EN, AR, AR-LB, AR-KH, FR, DE + Arabizi).

Silently normalizes phonetic pronunciations, texting slang, keyboard typos, and misspellings
into clean canonical terms BEFORE intent routing, user profiling, coreference resolution,
and Qdrant hybrid retrieval — while preserving the original text for logging and LLM tone.

Three-layer matching for every language:
1. Language-aware shorthand & phonetic slang dictionary (hlw -> hello, hw -> how, cmt -> comment, wi -> wie, gets -> gehts, etc.)
2. Universal Phonetic Pronunciation Key (Metaphone/Soundex-inspired):
   - EN/FR/DE: collapses sound equivalents (ph->f, ay/ey/ai/ei->i, ou/oo->u, ck/qu/q->k, sch/sh/ch->sh, etc.)
     so ANY phonetic spelling works automatically (websayt/wbsayt -> website, farmasy -> pharmacy,
     restrant/restorant -> restaurant, boulanjerie -> boulangerie, apothecke -> apotheke, mobeel -> mobile).
   - Arabic: orthographic & phonetic normalization (أ/إ/آ/ا, ة/ه, ى/ي, proclitic prefixes ل/ب/و/ال/لل/بال/وال,
     plus phonetic confusions غ/ع, ض/ظ, س/ص, ت/ط, ق/ك).
3. Damerau-Levenshtein fuzzy distance (catches transpositions, missing/extra/swapped characters).
"""

from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass, field

from rapidfuzz.distance import DamerauLevenshtein

from app.services.nlp.arabizi import ARABIZI_VARIANT_CLUSTERS, analyze_arabizi

# Comprehensive domain + conversational vocabulary across EN, FR, DE, AR
DOMAIN_VOCAB_BY_LANG: dict[str, list[str]] = {
    "en": [
        # Core services & tech
        "website", "websites", "ecommerce", "portfolio", "landing", "dashboard", "dashboards", "analytics", "management",
        "mobile", "android", "application", "applications", "graduation", "university", "college", "thesis",
        "design", "prototype", "figma", "wireframe", "automation", "workflow", "workflows", "integration", "integrations",
        "chatbot", "chatbots", "assistant", "whatsapp", "telegram", "email", "emails", "message", "messages", "notification", "notifications",
        "payment", "payments", "gateway", "stripe", "paypal", "inventory", "barcode", "booking", "bookings",
        "appointment", "appointments", "reminder", "reminders", "subscription", "platform", "system", "systems",
        "software", "solution", "solutions", "digital", "modern", "internet",
        # Pricing, greetings & intents
        "hello", "thanks", "please", "price", "pricing", "budget", "quote", "estimate", "cost", "costs",
        "expensive", "affordable", "cheap", "order", "orders", "build", "create", "develop", "manage",
        "recommend", "recommendation", "recommendations", "suggest", "suggestion", "services", "service",
        "contact", "kathy", "kaydeva", "schedule", "timeline", "duration", "support",
        "question", "questions", "details", "features", "option", "options", "first", "second", "third", "previous",
        "consult", "consultation", "advice", "should", "would", "could", "much", "does", "what", "which",
        # Industries & profile signals
        "pharmacy", "pharmacist", "clinic", "dental", "dentist", "doctors", "patients", "hospital", "medical",
        "restaurant", "restaurants", "bakery", "patisserie", "coffee", "estate", "property", "apartments", "broker",
        "lawyer", "attorney", "logistics", "shipping", "delivery", "courier", "warehouse",
        "school", "academy", "students", "fitness", "beauty", "salon", "barber", "startup",
        "retail", "boutique", "clothing", "fashion", "accounting", "accountant", "financial",
        "fintech", "trading", "employee", "employees", "workers", "staff", "branch", "branches",
        "manual", "manually", "spreadsheet", "spreadsheets", "excel", "paper", "customer", "customers", "client", "clients",
        "urgent", "urgently", "problem", "problems", "challenge", "business", "company", "project", "projects",
    ],
    "fr": [
        "bonjour", "bonsoir", "salut", "merci", "comment", "combien", "tarif", "tarifs", "devis", "prix", "coûte", "coute",
        "budget", "site", "website", "internet", "boutique", "ecommerce", "tableau", "dashboard", "application",
        "mobile", "automatisation", "whatsapp", "chatbot", "agent", "systeme", "système", "solution", "solutions",
        "recommandez", "recommander", "conseillez", "conseiller", "conseil", "commander", "creer", "créer", "construire",
        "developper", "développer", "voudrais", "services", "service", "pharmacie", "clinique", "hopital",
        "hôpital", "restaurant", "boulangerie", "patisserie", "pâtisserie", "immobilier", "vêtements", "vetements",
        "avocat", "cabinet", "logistique", "livraison", "ecole", "école", "universite",
        "université", "sport", "beaute", "beauté", "salon", "comptable", "comptabilite",
        "comptabilité", "finance", "paiement", "employes", "employés", "employées", "clients", "clientes", "stock", "inventaire",
        "reservation", "réservation", "facturation", "annulent", "projet", "entreprise", "magasin", "digitale", "beaucoup",
    ],
    "de": [
        "hallo", "danke", "bitte", "gehts", "brauche", "kosten", "kostet", "preis", "preise", "angebot", "budget",
        "website", "webseite", "shop", "dashboard", "anwendung", "mobile", "automatisierung",
        "whatsapp", "chatbot", "assistent", "system", "empfehlen", "empfehlung", "beratung",
        "bestellen", "erstellen", "entwickeln", "bauen", "dienstleistung", "dienstleistungen",
        "apotheke", "klinik", "zahnklinik", "krankenhaus", "restaurant", "baeckerei", "bäckerei",
        "konditorei", "immobilien", "kanzlei", "anwalt", "logistik", "lieferung", "schule",
        "universitaet", "universität", "fitnessstudio", "friseur", "buchhaltung", "steuerberatung",
        "finanzdienstleistungen", "mitarbeiter", "mitarbeitern", "kunden", "lager", "bestand", "buchung",
        "erinnerung", "erinnerungen", "ablaufdaten", "überblick", "kleine", "führe",
        "rechnung", "projekt", "unternehmen", "geschaeft", "geschäft", "loesung", "lösung", "viel",
    ],
    "ar": [
        "موقع", "الكتروني", "إلكتروني", "متجر", "لوحة", "تحكم", "داشبورد", "تطبيق", "موبايل",
        "جوال", "أتمتة", "اتمتة", "واتساب", "شات", "بوت", "ذكاء", "اصطناعي", "نظام", "سيستم",
        "سعر", "أسعار", "اسعار", "تكلفة", "ميزانية", "طلب", "أطلب", "اريد", "أريد", "خدمات",
        "صيدلية", "عيادة", "مستشفى", "مطعم", "مخبز", "حلويات", "كافيه", "عقارات", "محاماة",
        "محامي", "شحن", "توصيل", "لوجستيات", "مدرسة", "أكاديمية", "جامعة", "تخرج", "مشروع",
        "صالون", "تجميل", "محاسبة", "مالية", "تداول", "مخزون", "بضاعة", "موظفين", "عملاء",
        "زباين", "فواتير", "حجز", "مواعيد", "تقارير", "إكسل", "ورقي", "يدوي", "توصية", "تقترح",
        "تنصح", "الأول", "الثاني", "الثالث", "استشارة", "تواصل", "كاثي",
    ],
}

# Language-specific shorthand / texting slang / short phonetic maps (for 1-5 char abbreviations)
SHORTHAND_BY_LANG: dict[str, dict[str, str]] = {
    "en": {
        "hlw": "hello", "helo": "hello", "hlo": "hello", "hii": "hi", "hw": "how",
        "u": "you", "ur": "your", "r": "are", "du": "do", "wat": "what", "doz": "does",
        "wnt": "want", "nd": "need", "ned": "need", "yoos": "use", "shood": "should",
        "ap": "app", "ordr": "order", "mch": "much", "mutch": "much", "kost": "cost",
        "bild": "build", "biznis": "business", "mobayl": "mobile", "otomation": "automation",
        "watsap": "whatsapp", "mesages": "messages", "pls": "please", "plz": "please",
        "thx": "thanks", "ty": "thanks", "prc": "price", "pric": "price", "cst": "cost",
        "wbsit": "website", "wbsite": "website", "websit": "website", "websayt": "website", "wbsayt": "website",
        "dashbord": "dashboard", "dashbrd": "dashboard", "systm": "system", "sistem": "system",
        "farmacy": "pharmacy", "farmasy": "pharmacy", "restrant": "restaurant", "restorant": "restaurant",
        "crms": "crm", "erps": "erp", "poss": "pos",
    },
    "fr": {
        "bjr": "bonjour", "bsr": "bonsoir", "slt": "salut", "cc": "coucou", "cmt": "comment",
        "cv": "ça va", "veu": "veux", "voudrai": "voudrais", "sit": "site", "kel": "quel",
        "svp": "s'il vous plaît", "mrc": "merci", "bcp": "beaucoup", "comander": "commander",
        "pharmaci": "pharmacie", "boulanjerie": "boulangerie", "boulangeri": "boulangerie",
        "restorant": "restaurant", "servises": "services", "servise": "service",
        "systeme": "système", "recomandez": "recommandez", "conseyez": "conseillez",
        "solusion": "solution", "bujet": "budget", "bote": "beauté", "anulent": "annulent",
        "boutik": "boutique", "veteman": "vêtements", "payman": "paiement", "koute": "coûte",
        "kombien": "combien", "internete": "internet",
    },
    "de": {
        "halo": "hallo", "wi": "wie", "fil": "viel", "gets": "gehts", "geets": "gehts", "fur": "für",
        "mochte": "möchte", "brauhe": "brauche", "webseit": "webseite", "apoteke": "apotheke",
        "apothecke": "apotheke", "bestelen": "bestellen", "empfelen": "empfehlen",
        "losung": "lösung", "restorant": "restaurant", "mitarbeite": "mitarbeiter",
        "mitarbaitern": "mitarbeitern", "zahnklink": "zahnklinik", "gesheft": "geschäft",
        "buhung": "buchung", "watsap": "whatsapp", "erinerung": "erinnerung",
        "klaine": "kleine", "uberblik": "überblick", "fuhre": "führe",
    },
    "ar": {
        "موقغ": "موقع", "موقئ": "موقع", "سغر": "سعر", "نضام": "نظام", "موضفين": "موظفين", "موضف": "موظف",
        "صيدليه": "صيدلية", "عياده": "عيادة", "عيادت": "عيادة", "مطغم": "مطعم", "مخبس": "مخبز", "تطيق": "تطبيق",
        "دشبورد": "داشبورد", "اسغار": "أسعار", "تكلفه": "تكلفة", "تكلفت": "تكلفة", "خدنات": "خدمات",
        "خزمات": "خدمات", "وتساب": "واتساب", "مخسون": "مخزون", "زبايم": "زباين",
        "عملا": "عملاء", "استشاره": "استشارة",
    },
}

# Tech typos that should ALSO be corrected inside mixed Arabizi sentences
ARABIZI_TECH_TYPOS: dict[str, str] = {
    "sit": "site", "wbsit": "website", "wbsite": "website", "websit": "website", "websayt": "website", "wbsayt": "website",
    "dashbord": "dashboard", "dashbrd": "dashboard", "dashbaord": "dashboard",
    "mobil": "mobile", "mobeel": "mobile", "ecomerce": "ecommerce", "automtion": "automation",
    "chatbt": "chatbot", "systm": "system", "sistem": "system", "restorant": "restaurant", "restrant": "restaurant",
}

# Valid everyday words that must NEVER be overwritten by fuzzy/phonetic matching
PROTECTED_COMMON_WORDS: set[str] = {
    "have", "that", "this", "with", "from", "what", "when", "where", "which", "would", "could",
    "should", "about", "there", "their", "they", "them", "been", "were", "will", "your", "more",
    "some", "also", "just", "very", "much", "many", "want", "need", "like", "know", "make", "work",
    "tell", "please", "thanks", "good", "great", "fine", "store", "shop", "cafe", "hotel", "salon",
    "real", "firm", "orders", "stock", "sales", "help", "best", "info", "give", "show", "start",
    "only", "still", "using", "track", "grow", "small", "large", "fast", "soon", "here", "does",
    "custom", "doesn", "didn", "isn", "aren", "wasn", "weren", "wouldn", "couldn", "shouldn", "don", "won",
    "pour", "avec", "dans", "vous", "nous", "mais", "plus", "très", "bien", "quel", "quelle", "mon", "ma", "mes", "un", "une",
    "für", "eine", "einen", "einem", "einer", "oder", "aber", "auch", "noch", "mein", "meine",
    "sind", "haben", "wird", "kann", "ihre", "ihren", "ihrem", "sehr", "mehr", "gibt", "nicht", "wie", "ein", "gut",
    "على", "من", "في", "إلى", "عن", "مع", "هذا", "هذه", "التي", "الذي", "كيف", "ماذا", "لماذا", "بدي", "عندي",
}


def latin_phonetic_key(word: str) -> str:
    """Universal phonetic pronunciation key for EN / FR / DE (Metaphone-inspired):
    Maps different phonetic spellings of the SAME pronunciation to the SAME key:
      - websayt / wbsayt / websit / webseit / website -> wbst
      - farmasy / farmacy / pharmacie / pharmacy -> frms
      - restrant / restorant / restaurant -> rstrnt
      - boulanjerie / bolangerie / boulangerie -> blnjr
      - apothecke / apoteke / apotheke -> aptk
      - dashboord / dashbord / dashboard -> dshbrd
      - mobeel / mobil / mobile -> mbl
    """
    if not word:
        return ""
    w = unicodedata.normalize("NFD", word.lower().strip())
    w = re.sub(r"[\u0300-\u036f]", "", w)
    w = w.replace("ß", "s")
    if not re.fullmatch(r"[a-z]+", w):
        return ""

    # Sound-equivalent substitutions
    w = w.replace("ph", "f")
    w = w.replace("sch", "sh")
    w = w.replace("tch", "sh")
    w = w.replace("ch", "sh")
    w = w.replace("ck", "k")
    w = w.replace("qu", "k")
    w = w.replace("q", "k")
    w = w.replace("gh", "")
    w = w.replace("th", "t")
    w = w.replace("wh", "w")
    w = w.replace("kn", "n")
    w = w.replace("wr", "r")
    w = w.replace("dg", "j")
    w = w.replace("ge", "je")
    w = w.replace("gi", "ji")
    w = re.sub(r"c(?=[eiy])", "s", w)
    w = w.replace("c", "k")
    w = w.replace("z", "s")
    w = w.replace("x", "ks")
    # Collapse repeated letters BEFORE vowel stripping
    w = re.sub(r"(.)\1+", r"\1", w)
    # Remove silent trailing e/s only on longer words
    if len(w) > 4 and w.endswith("e"):
        w = w[:-1]
    # Keep first character (even if vowel), strip internal vowels + semivowel y/h
    head = w[0]
    tail = re.sub(r"[aeiouyh]", "", w[1:])
    key = re.sub(r"(.)\1+", r"\1", head + tail)
    return key


def arabic_phonetic_key(word: str) -> str:
    """Orthographic + phonetic key for Arabic words (unifies hamza, taa marbouta/ta, phonetic lookalikes)."""
    if not word:
        return ""
    w = re.sub(r"[\u064B-\u0652\u0670\u0640]", "", word)
    if len(w) >= 4 and w.endswith("ت"):
        w = w[:-1] + "ه"  # تكلفت -> تكلفه == تكلفة, عيادت -> عياده == عيادة
    for src, dst in (
        ("أ", "ا"), ("إ", "ا"), ("آ", "ا"), ("ٱ", "ا"),
        ("ة", "ه"), ("ى", "ي"),
        ("غ", "ع"), ("ض", "ظ"), ("ص", "س"), ("ط", "ت"), ("ذ", "ز"),
    ):
        w = w.replace(src, dst)
    return re.sub(r"(.)\1+", r"\1", w)


# Pre-build phonetic indices per language for O(1) pronunciation lookup
_LATIN_PHONETIC_INDEX: dict[str, dict[str, list[str]]] = {}
_ARABIC_PHONETIC_INDEX: dict[str, list[str]] = {}


def _build_phonetic_indices() -> None:
    for lang_key in ("en", "fr", "de"):
        idx: dict[str, list[str]] = {}
        for word in DOMAIN_VOCAB_BY_LANG[lang_key]:
            pk = latin_phonetic_key(word)
            if len(pk) >= 3:
                idx.setdefault(pk, []).append(word)
        _LATIN_PHONETIC_INDEX[lang_key] = idx

    for word in DOMAIN_VOCAB_BY_LANG["ar"]:
        apk = arabic_phonetic_key(word)
        if len(apk) >= 3:
            _ARABIC_PHONETIC_INDEX.setdefault(apk, []).append(word)


_build_phonetic_indices()


@dataclass
class SpellCorrectionResult:
    original_text: str
    corrected_text: str
    corrections: list[tuple[str, str]] = field(default_factory=list)
    arabizi_tags: list[str] = field(default_factory=list)


def correct_and_normalize_input(text: str, lang: str = "en", arabizi: bool = False) -> SpellCorrectionResult:
    """Correct pronunciations & misspellings across EN, AR, FR, DE, and Arabizi before NLU/RAG."""
    if not text or not text.strip():
        return SpellCorrectionResult(original_text=text, corrected_text=text)

    base_lang = "ar" if lang.startswith("ar") and not arabizi else (lang if lang in DOMAIN_VOCAB_BY_LANG else "en")
    vocab = DOMAIN_VOCAB_BY_LANG.get(base_lang, DOMAIN_VOCAB_BY_LANG["en"])
    if arabizi:
        vocab = list(dict.fromkeys(DOMAIN_VOCAB_BY_LANG["en"] + DOMAIN_VOCAB_BY_LANG["fr"]))
    vocab_set = set(vocab)
    short_map = ARABIZI_TECH_TYPOS if arabizi else SHORTHAND_BY_LANG.get(base_lang, SHORTHAND_BY_LANG["en"])
    phon_index = _LATIN_PHONETIC_INDEX.get(base_lang, _LATIN_PHONETIC_INDEX["en"])

    corrections: list[tuple[str, str]] = []
    seen_pairs: set[tuple[str, str]] = set()

    arabizi_tokens_lower: set[str] = set()
    if arabizi:
        for _tag, _gloss, variants in ARABIZI_VARIANT_CLUSTERS.values():
            for v in variants:
                if " " not in v:
                    arabizi_tokens_lower.add(v.lower())

    def _record(orig: str, target: str) -> str:
        if target != orig.lower():
            pair = (orig, target)
            if pair not in seen_pairs:
                seen_pairs.add(pair)
                corrections.append(pair)
        return target

    def _replace_word(match: re.Match[str]) -> str:
        word = match.group(0)
        low = word.lower()

        # Skip already-valid vocab, valid plurals of vocab words, protected everyday words, or Arabizi numeral words
        if low in vocab_set or low in PROTECTED_COMMON_WORDS:
            return word
        if len(low) >= 5 and (
            (low.endswith("s") and low[:-1] in vocab_set)
            or (low.endswith("es") and low[:-2] in vocab_set)
            or (low.endswith("en") and low[:-2] in vocab_set)
        ):
            return word
        if arabizi and re.search(r"[235789]", low):
            return word

        # Stage 1: Fast language-specific shorthand & slang map (handles 1-5 char abbreviations too!)
        if low in short_map:
            return _record(word, short_map[low])

        # Preserve genuine Arabizi words without distorting them into English/French words
        if arabizi and low in arabizi_tokens_lower:
            return word

        if len(low) < 4:
            return word

        is_ar_word = bool(re.fullmatch(r"[\u0600-\u06FF]+", low))
        is_lat_word = bool(re.fullmatch(r"[a-zA-ZÀ-ÿ]+", low))
        if not (is_ar_word or is_lat_word):
            return word

        # Stage 2A: Arabic proclitic-aware phonetic + fuzzy matching
        if is_ar_word:
            ar_prefix = ""
            stem = low
            for pref in ("وال", "بال", "لل", "ال", "ل", "ب", "و", "ف"):
                if low.startswith(pref) and len(low) - len(pref) >= 4:
                    cand_stem = low[len(pref):]
                    if cand_stem in vocab_set:
                        return word
                    if cand_stem in short_map:
                        return _record(word, pref + short_map[cand_stem])
                    ar_prefix, stem = pref, cand_stem
                    break

            for pref, probe in ([(ar_prefix, stem), ("", low)] if ar_prefix else [("", low)]):
                # Phonetic key match first (catches مطغم->مطعم, سغر->سعر, صيدليه->صيدلية, موضفين->موظفين!)
                apk = arabic_phonetic_key(probe)
                if apk in _ARABIC_PHONETIC_INDEX:
                    cands = _ARABIC_PHONETIC_INDEX[apk]
                    best_p = min(cands, key=lambda c: DamerauLevenshtein.distance(probe, c))
                    if DamerauLevenshtein.distance(probe, best_p) <= 2:
                        return _record(word, pref + best_p)

                best_cand: str | None = None
                best_dist = 99
                for cand in vocab:
                    if abs(len(probe) - len(cand)) > 2:
                        continue
                    if len(probe) <= 5 and probe[0] != cand[0]:
                        continue
                    max_dist = 1 if len(cand) <= 6 else 2
                    dist = DamerauLevenshtein.distance(probe, cand)
                    if 0 < dist <= max_dist and dist < best_dist:
                        best_dist = dist
                        best_cand = pref + cand
                if best_cand:
                    return _record(word, best_cand)
            return word

        # Stage 2B: Latin (EN/FR/DE/Arabizi-tech) Universal Phonetic Pronunciation Key Match (incl. 3-char keys & stem suffixes)
        pk = latin_phonetic_key(low)
        pk_probes = [pk]
        if len(low) >= 6 and low.endswith(("s", "n")):
            pk_probes.append(latin_phonetic_key(low[:-1]))
        for probe_pk in pk_probes:
            if len(probe_pk) >= 3:
                p_cands = phon_index.get(probe_pk)
                if not p_cands and arabizi:
                    p_cands = _LATIN_PHONETIC_INDEX["en"].get(probe_pk) or _LATIN_PHONETIC_INDEX["fr"].get(probe_pk)
                if p_cands:
                    best_p = min(p_cands, key=lambda c: DamerauLevenshtein.distance(low, c))
                    max_d = 2 if len(probe_pk) == 3 else 3
                    if DamerauLevenshtein.distance(low, best_p) <= max_d:
                        return _record(word, best_p)

        # Stage 3: Damerau-Levenshtein Fuzzy Match (handles transpositions, typos, swapped keys)
        best_cand = None
        best_dist = 99
        for cand in vocab:
            if abs(len(low) - len(cand)) > 2:
                continue
            if len(low) <= 5 and low[0] != cand[0]:
                continue
            max_dist = 1 if len(cand) <= 6 else 2
            dist = DamerauLevenshtein.distance(low, cand)
            if 0 < dist <= max_dist and dist < best_dist:
                best_dist = dist
                best_cand = cand

        if best_cand:
            return _record(word, best_cand)
        return word

    corrected = re.sub(r"[a-zA-ZÀ-ÿ0-9\u0600-\u06FF]+", _replace_word, text)
    arabizi_info = analyze_arabizi(corrected) if arabizi else None

    return SpellCorrectionResult(
        original_text=text,
        corrected_text=corrected,
        corrections=corrections,
        arabizi_tags=arabizi_info.canonical_tags if arabizi_info else [],
    )
