"""Multilingual typo suggestion wrapper powered by the All-Language Spell Corrector."""

from __future__ import annotations

from dataclasses import dataclass

from app.services.nlp.spell_corrector import correct_and_normalize_input


@dataclass(frozen=True)
class TypoCorrection:
    typed: str
    correct: str


def detect_typos(text: str, lang: str = "en", arabizi: bool = False) -> list[TypoCorrection]:
    res = correct_and_normalize_input(text, lang=lang, arabizi=arabizi)
    # Only surface meaningful spelling corrections (len >= 4) as UI hints; silent fixes still apply!
    return [
        TypoCorrection(typed=orig, correct=corr)
        for orig, corr in res.corrections
        if len(orig) >= 4 and orig.lower() != corr.lower()
    ]


def format_typo_prompt(corrections: list[TypoCorrection], lang: str, arabizi: bool = False) -> str:
    joined_en = ", ".join(c.correct for c in corrections)
    joined_ar = "، ".join(c.correct for c in corrections)
    if arabizi:
        return f"📝 2asdak: **{joined_en}**?"
    templates = {
        "en": f"📝 Did you mean: **{joined_en}**?",
        "ar": f"📝 قصدك: **{joined_ar}**؟",
        "ar-LB": f"📝 قصدك: **{joined_ar}**؟",
        "ar-KH": f"📝 قصدك: **{joined_ar}**؟",
        "fr": f"📝 Vouliez-vous dire : **{joined_en}** ?",
        "de": f"📝 Meinten Sie: **{joined_en}**?",
    }
    return templates.get(lang, templates["en"])
