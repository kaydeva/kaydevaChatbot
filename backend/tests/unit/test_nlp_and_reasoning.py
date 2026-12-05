"""Unit tests for Multilingual/Arabizi NLP, Emotion, Typo, Profiler, Inference & Coreference."""

from __future__ import annotations

from app.services.consultation.engine import run_consultation_engine
from app.services.nlp.arabizi import (
    analyze_arabizi,
    arabizi_phonetic_skeleton,
    arabizi_skeleton,
    arabizi_transliterate,
    expand_arabizi_for_retrieval,
)
from app.services.nlp.emotion import analyze_emotion
from app.services.nlp.language import detect_lang
from app.services.nlp.spell_corrector import (
    arabic_phonetic_key,
    correct_and_normalize_input,
    latin_phonetic_key,
)
from app.services.nlp.typo import detect_typos
from app.services.reasoning.discourse import resolve_discourse_and_references
from app.services.reasoning.inference import infer_implied_needs
from app.services.reasoning.memory import default_discourse, default_profile
from app.services.reasoning.profiler import update_profile_from_message


def test_multilingual_and_arabizi_detection():
    assert detect_lang("I own a pharmacy with 5 employees").lang == "en"
    assert detect_lang("I own a pharmacy with 5 employees").arabizi is False
    assert detect_lang("ما هي أسعار أنظمة CRM؟").lang == "ar"
    assert detect_lang("شو الخدمات اللي بتقدموها؟").lang == "ar-LB"
    assert detect_lang("شلونك أبي أطلب موقع").lang == "ar-KH"
    assert detect_lang("Bonjour, combien coûte un site web ?").lang == "fr"
    assert detect_lang("Hallo, ich möchte eine Website bestellen").lang == "de"

    lb_arabizi = detect_lang("kam sa3ar l crm 3andkon?")
    assert lb_arabizi.arabizi is True
    assert lb_arabizi.lang == "ar-LB"
    assert "price" in expand_arabizi_for_retrieval("kam sa3ar l crm")

    pure_latin = detect_lang("kifak")
    assert pure_latin.arabizi is True
    assert pure_latin.lang == "ar-LB"
    assert arabizi_transliterate("مرحبا") == "Mar7aba"


def test_arabizi_skeleton_variants_and_mixed_detection():
    # Rule 1: All messy spelling variants collapse to the same consonant skeleton
    assert arabizi_skeleton("kifak") == arabizi_skeleton("kefak") == arabizi_skeleton("keefak") == arabizi_skeleton("kifac") == "kfk"
    assert arabizi_skeleton("chou") == arabizi_skeleton("shu") == arabizi_skeleton("shoo") == "sh"
    assert arabizi_skeleton("mch") == arabizi_skeleton("mish") == "msh"
    assert arabizi_skeleton("so8al") == arabizi_skeleton("so2al") == arabizi_skeleton("so'al")

    # Variant clusters map messy input -> canonical tags
    a1 = analyze_arabizi("Keefac? Chou as3ar el CRM hl2?")
    assert "intent_howareyou" in a1.canonical_tags
    assert "token_what" in a1.canonical_tags
    assert "token_price" in a1.canonical_tags
    assert "token_now" in a1.canonical_tags

    a2 = analyze_arabizi("slm baddé website lal saydaliye, mch ghalye")
    assert "intent_greeting" in a2.canonical_tags
    assert "token_want" in a2.canonical_tags
    assert "token_not" in a2.canonical_tags

    # Mixed Arabizi + English/French sentences MUST be detected as Arabizi (ar-LB)
    for sample in [
        "kifak baddi website lal saydaliye",
        "chou as3ar el CRM?",
        "sava baddé dashboard lal mat3am",
        "slm 3andi 5 mowazafin b saydalye",
        "so8al 3an el ERP",
        "habibi 2adeh el mobile app?",
    ]:
        ld = detect_lang(sample)
        assert ld.arabizi is True, f"Failed Arabizi detection on: {sample} -> {ld}"
        assert ld.lang == "ar-LB"


def test_all_language_misspelling_normalizer():
    # English misspellings
    en_norm = correct_and_normalize_input("i wnt to ordr a wbsite for my farmacy with 5 emploees", "en")
    assert "want" in en_norm.corrected_text
    assert "order" in en_norm.corrected_text
    assert "website" in en_norm.corrected_text
    assert "pharmacy" in en_norm.corrected_text
    assert "employees" in en_norm.corrected_text

    # Arabic misspellings
    ar_norm = correct_and_normalize_input("كم سغر موقغ لصيدليه فيها 5 موضفين", "ar")
    assert "سعر" in ar_norm.corrected_text
    assert "موقع" in ar_norm.corrected_text
    assert "صيدلية" in ar_norm.corrected_text
    assert "موظفين" in ar_norm.corrected_text

    # French misspellings
    fr_norm = correct_and_normalize_input("bjr je veu comander un sit web pour ma pharmaci", "fr")
    assert "bonjour" in fr_norm.corrected_text
    assert "veux" in fr_norm.corrected_text
    assert "commander" in fr_norm.corrected_text
    assert "pharmacie" in fr_norm.corrected_text

    # German misspellings
    de_norm = correct_and_normalize_input("ich mochte eine webseit fur meine apoteke bestelen", "de")
    assert "möchte" in de_norm.corrected_text
    assert "webseite" in de_norm.corrected_text or "website" in de_norm.corrected_text
    assert "apotheke" in de_norm.corrected_text
    assert "bestellen" in de_norm.corrected_text

    # Arabizi misspellings (preserves Arabizi words + corrects tech terms)
    az_norm = correct_and_normalize_input("keefac baddé dashbord lal saydalye", "ar-LB", arabizi=True)
    assert "dashboard" in az_norm.corrected_text
    assert "saydalye" in az_norm.corrected_text or "saydaliye" in az_norm.corrected_text


def test_universal_phonetic_pronunciation_matching_all_languages():
    # Phonetic keys unify arbitrary pronunciations without hardcoding every typo
    assert latin_phonetic_key("websayt") == latin_phonetic_key("wbsayt") == latin_phonetic_key("website")
    assert latin_phonetic_key("farmasy") == latin_phonetic_key("farmacy") == latin_phonetic_key("pharmacy")
    assert latin_phonetic_key("restrant") == latin_phonetic_key("restorant") == latin_phonetic_key("restaurant")
    assert latin_phonetic_key("apothecke") == latin_phonetic_key("apoteke") == latin_phonetic_key("apotheke")
    assert latin_phonetic_key("boulanjerie") == latin_phonetic_key("boulangerie")
    assert arabic_phonetic_key("مطغم") == arabic_phonetic_key("مطعم")
    assert arabic_phonetic_key("موضفين") == arabic_phonetic_key("موظفين")

    # Numeral-insensitive Arabizi phonetic phrase skeletons
    assert arabizi_phonetic_skeleton("mch 3aref") == arabizi_phonetic_skeleton("mesh aref") == arabizi_phonetic_skeleton("mish 3rf")
    assert arabizi_phonetic_skeleton("ma ba3ref") == arabizi_phonetic_skeleton("ma baaref")
    assert arabizi_phonetic_skeleton("chou 3andkon") == arabizi_phonetic_skeleton("shu andkon")
    assert arabizi_phonetic_skeleton("cho btaamlo") == arabizi_phonetic_skeleton("shoo bt3mlo")

    # Misspelled EN/FR/DE greetings must stay in their own language (no Arabizi hijack!)
    assert detect_lang("hlw how r u").lang == "en"
    assert detect_lang("salut ca va").lang == "fr"
    assert detect_lang("bonjour cmt ca va").lang == "fr"
    assert detect_lang("halo wi gets").lang == "de"
    assert detect_lang("how mch for a wbsayt").lang == "en"
    assert detect_lang("i ned a mobil ap for my restrant").lang == "en"

    # All kifak / kefak variants collapse identically to Arabizi how_are_you
    for variant in ("kifak", "kefak", "keefak", "kifac", "kefek", "kifik", "kiffak", "kefk", "kyfak"):
        ld = detect_lang(variant)
        assert ld.arabizi is True and ld.lang == "ar-LB"
        assert "intent_howareyou" in analyze_arabizi(variant).canonical_tags


async def test_free_llm_cascade_falls_back_to_groq_then_local_on_429(monkeypatch):
    """Verifies Gemini 429 -> Groq -> automatic resume on built-in local Qdrant RAG draft."""
    from types import SimpleNamespace

    from app.services.llm import optional_provider as op

    op._COOLDOWN_UNTIL.clear()
    fake_settings = SimpleNamespace(
        llm_enabled=True,
        gemini_api_key="gem_test",
        gemini_models="gemini-flash-lite-latest",
        groq_api_key="groq_test",
        groq_models="openai/gpt-oss-120b",
        openai_api_key="",
        openai_base_url="https://api.openai.com/v1",
        kaydeva_model="gpt-4o-mini",
        llm_timeout_seconds=5.0,
    )
    monkeypatch.setattr(op, "get_settings", lambda: fake_settings)

    provider = op.OptionalLLMProvider()
    calls: list[str] = []

    async def fake_gemini(**kwargs):
        calls.append("gemini")
        return None, 429  # simulate Gemini free tier hit!

    async def fake_groq(**kwargs):
        calls.append("groq")
        return "**Groq** grounded reply ($800-$1,500)", 200

    monkeypatch.setattr(provider, "_call_gemini", fake_gemini)
    monkeypatch.setattr(provider, "_call_openai_compat", fake_groq)

    # 1. Gemini hits 429 -> seamlessly switches to Groq and strips ** asterisks
    out1 = await provider.optional_polish(
        user_query="test", draft_answer="LOCAL_DRAFT", lang="en", retrieved_chunks=[], profile={}
    )
    assert out1 == "Groq grounded reply ($800-$1,500)"
    assert "**" not in out1
    assert calls == ["gemini", "groq"]

    # 2. Now simulate Groq ALSO hitting 429 -> seamlessly resumes on LOCAL_DRAFT!
    async def fake_groq_429(**kwargs):
        calls.append("groq_429")
        return None, 429

    monkeypatch.setattr(provider, "_call_openai_compat", fake_groq_429)
    out2 = await provider.optional_polish(
        user_query="test2", draft_answer="LOCAL_DRAFT", lang="en", retrieved_chunks=[], profile={}
    )
    assert out2 == "LOCAL_DRAFT"
    op._COOLDOWN_UNTIL.clear()


def test_emotion_and_typo_detection():
    angry = analyze_emotion("This is terrible and frustrating!", "en")
    assert angry.label == "angry"
    assert angry.empathy_prefix != ""

    urgent = analyze_emotion("Need this urgently ASAP", "en")
    assert urgent.label == "urgent"

    typos = detect_typos("I need a websit and dashbord", "en")
    corrected = {t.correct for t in typos}
    assert "website" in corrected
    assert "dashboard" in corrected

    # Valid domain words must not trigger false-positive typos
    assert detect_typos("I own a pharmacy with 5 employees", "en") == []


def test_cumulative_profiler_and_implied_need_inference():
    profile = default_profile()
    update_profile_from_message(profile, "I own a pharmacy.", "en")
    update_profile_from_message(profile, "I have 5 employees and we still track stock on Excel.", "en")

    assert "pharmacy" in profile["business_types"]
    assert profile["employees"] == 5
    assert profile["company_size_tier"] == "small"
    assert "excel" in profile["current_tools"]

    inf = infer_implied_needs(profile, "en")
    assert "batch_expiry_alerts" in inf.implied_needs
    assert "excel_to_cloud_migration" in inf.implied_needs
    assert inf.boosted_services["pos_system"] > 0

    consult = run_consultation_engine(profile, "en")
    assert not consult.needs_more_info
    assert consult.recommendations[0].service == "pos_system"
    assert consult.complementary is not None


def test_low_budget_triggers_mvp_reasoning():
    profile = default_profile()
    update_profile_from_message(profile, "I have a startup idea and my budget is $400", "en")
    inf = infer_implied_needs(profile, "en")
    assert inf.recommend_mvp is True
    assert "phased_mvp_delivery" in inf.implied_needs


def test_coreference_ordinal_and_shorthand_resolution():
    profile = default_profile()
    update_profile_from_message(profile, "I own a pharmacy with 5 employees.", "en")
    discourse = default_discourse()
    discourse["last_recommendations"] = [
        {"rank": 1, "service": "pos_system", "label": "POS & Inventory", "price_range": "$1,500–$3,500"},
        {"rank": 2, "service": "dashboard", "label": "Analytics Dashboard", "price_range": "$800–$2,500+"},
        {"rank": 3, "service": "crm", "label": "Custom CRM", "price_range": "$800–$2,500+"},
    ]

    r1 = resolve_discourse_and_references("Tell me more about the first option", profile, discourse, "en")
    assert r1.is_followup_reference is True
    assert r1.referenced_service == "pos_system"

    r2 = resolve_discourse_and_references("What about the CRM?", profile, discourse, "en")
    assert r2.is_topic_shift is True
    assert r2.referenced_service == "crm"

    r3 = resolve_discourse_and_references("How much?", profile, discourse, "en")
    assert r3.is_short_pricing_followup is True
    assert r3.referenced_service == "crm"
    assert "pricing" in r3.resolved_query.lower()
