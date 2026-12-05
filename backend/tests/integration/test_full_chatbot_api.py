"""End-to-end integration tests for FastAPI endpoints, multi-turn memory, orders, ratings & analytics."""

from __future__ import annotations

import uuid

import pytest
from httpx import ASGITransport, AsyncClient

from app.db.session import init_db
from app.main import app


@pytest.fixture(scope="module")
async def client():
    await init_db()
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as ac:
        yield ac


async def test_health_and_suggestions(client: AsyncClient):
    resp = await client.get("/api/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    assert data["db"] == "ok"
    assert data["llm_enabled"] is False
    assert data["qdrant"]["points_count"] >= 500

    sug = await client.get("/api/suggestions?lang=ar-LB")
    assert sug.status_code == 200
    assert len(sug.json()["suggestions"]) >= 4


async def test_multi_turn_pharmacy_memory_and_coreference(client: AsyncClient):
    """Verifies the exact multi-turn context-aware reasoning scenario without any paid LLM."""
    sid = f"test_pharmacy_{uuid.uuid4().hex[:8]}"

    # Turn 1: User introduces pharmacy
    r1 = await client.post("/api/chat", json={"sessionId": sid, "text": "I own a pharmacy."})
    assert r1.status_code == 200
    t1 = r1.json()["replies"][0]["text"]
    assert "pharmacy" in t1.lower()

    # Turn 2: User adds team size (without repeating "pharmacy")
    r2 = await client.post("/api/chat", json={"sessionId": sid, "text": "I have 5 employees."})
    assert r2.status_code == 200
    t2 = r2.json()["replies"][0]["text"]
    assert "pharmacy" in t2.lower()
    assert "5" in t2

    # Turn 3: User asks for recommendation (must combine pharmacy + 5 employees)
    r3 = await client.post("/api/chat", json={"sessionId": sid, "text": "What system do you recommend?"})
    assert r3.status_code == 200
    t3 = r3.json()["replies"][0]["text"]
    assert "pharmacy" in t3.lower()
    assert "5" in t3
    assert "pos" in t3.lower() or "inventory" in t3.lower()

    # Turn 4: Ordinal reference resolution ("the first option")
    r4 = await client.post("/api/chat", json={"sessionId": sid, "text": "Tell me more about the first option"})
    assert r4.status_code == 200
    t4 = r4.json()["replies"][0]["text"]
    assert "pos" in t4.lower() or "inventory" in t4.lower()
    assert "pharmacy" in t4.lower()

    # Turn 5: Topic pivot ("What about the CRM?") retaining pharmacy context
    r5 = await client.post("/api/chat", json={"sessionId": sid, "text": "What about the CRM?"})
    assert r5.status_code == 200
    t5 = r5.json()["replies"][0]["text"]
    assert "crm" in t5.lower()
    assert "pharmacy" in t5.lower()

    # Turn 6: Shorthand follow-up ("How much?") bound to active entity CRM
    r6 = await client.post("/api/chat", json={"sessionId": sid, "text": "How much?"})
    assert r6.status_code == 200
    t6 = r6.json()["replies"][0]["text"]
    assert "$800" in t6 or "$2,000" in t6


async def test_multilingual_and_arabizi_end_to_end(client: AsyncClient):
    cases = [
        ("ما هي أسعار أنظمة ERP؟", "ar", "$2,000"),
        ("kam sa3ar l crm 3andkon?", "ar-LB", "800"),
        ("Quels services proposez-vous pour une boulangerie ?", "fr", "boulanger"),
        ("Welche Lösung empfehlen Sie für eine Zahnklinik?", "de", "klinik"),
    ]
    for query, expected_lang, expected_token in cases:
        sid = f"test_ml_{uuid.uuid4().hex[:8]}"
        resp = await client.post("/api/chat", json={"sessionId": sid, "text": query})
        assert resp.status_code == 200
        body = resp.json()
        assert body["lang"] == expected_lang
        full_text = " ".join(r.get("text") or "" for r in body["replies"]).lower()
        assert expected_token.lower() in full_text, f"Query '{query}' returned: {full_text}"


async def test_order_workflow_with_mid_order_rag_qa_and_persistence(client: AsyncClient):
    sid = f"test_order_{uuid.uuid4().hex[:8]}"

    # Start website order
    r1 = await client.post("/api/chat", json={"sessionId": sid, "text": "I want to order a website"})
    assert r1.status_code == 200
    assert r1.json()["flowReset"] is False

    # Ask a question mid-order -> Qdrant answers and re-prompts the step!
    r_mid = await client.post("/api/chat", json={"sessionId": sid, "text": "How long does a website take?"})
    assert r_mid.status_code == 200
    mid_text = r_mid.json()["replies"][0]["text"].lower()
    assert "days" in mid_text or "weeks" in mid_text
    assert "back to your order" in mid_text

    # Complete all steps
    await client.post("/api/chat", json={"sessionId": sid, "text": "Lumina Luxury Bakery Store"})
    await client.post("/api/chat", json={"sessionId": sid, "text": "$1200 with online cake customization"})
    await client.post("/api/chat", json={"sessionId": sid, "text": "in 3 weeks"})
    r_done = await client.post("/api/chat", json={"sessionId": sid, "text": "owner@luminabakery.com"})
    assert r_done.status_code == 200
    assert r_done.json().get("finished") is True
    assert "Lumina Luxury Bakery Store" in r_done.json()["replies"][0]["text"]

    # Verify order persisted in /api/orders
    orders_resp = await client.get("/api/orders")
    assert orders_resp.status_code == 200
    assert any(o["contact"] == "owner@luminabakery.com" for o in orders_resp.json()["orders"])


async def test_rating_camel_and_snake_case_and_analytics_contract(client: AsyncClient):
    sid = f"test_rate_{uuid.uuid4().hex[:8]}"
    # Live public/js/app.js sends camelCase sessionId!
    r = await client.post(
        "/api/rating",
        json={"sessionId": sid, "stars": 5, "comment": "Super smart consultation!", "lang": "en"},
    )
    assert r.status_code == 200
    body = r.json()
    assert body["success"] is True
    assert body["points"] == 60
    assert "Gold Voice" in body["badge"]

    # Verify exact 23-key advanced analytics contract
    adv = await client.get("/api/analytics/advanced")
    assert adv.status_code == 200
    adv_data = adv.json()
    expected_keys = {
        "langDist", "intentDist", "emotionDist", "serviceDist", "orderStatusDist", "channelDist",
        "escResolutionRate", "botSuccessRate", "conversionRate", "avgMsgsPerConv", "ratingDist",
        "badgeDist", "chatsByDay", "ordersByDay", "msgsByDay", "escLangDist", "msgIntentDist",
        "avgKbScore", "totalConv", "totalMsgs", "totalOrders", "totalEsc", "totalRatings",
    }
    assert expected_keys.issubset(set(adv_data.keys()))
    assert adv_data["totalRatings"] >= 1


async def test_whatsapp_webhook_and_static_ui(client: AsyncClient):
    wa = await client.post(
        "/api/channels/whatsapp",
        data={"From": "+96170000000", "Body": "What services do you offer?"},
    )
    assert wa.status_code == 200
    assert wa.json()["type"] == "whatsapp"

    ui = await client.get("/")
    assert ui.status_code == 200
    assert "Kaydeva" in ui.text


async def test_natural_house_style_arabizi_multi_turn_conversation(client: AsyncClient):
    """Verifies clean, readable house-style Arabizi across messy user spelling variants."""
    import re

    arabic_script_re = re.compile(r"[\u0600-\u06FF]")
    sid = f"test_arabizi_nat_{uuid.uuid4().hex[:8]}"

    # Turn 1: Messy French-style / repeated greeting ("Keefac? Chou 3andkon?")
    r1 = await client.post("/api/chat", json={"sessionId": sid, "text": "Keefac?"})
    assert r1.status_code == 200
    t1 = r1.json()["replies"][0]["text"]
    assert r1.json()["lang"] == "ar-LB"
    assert "**" not in t1
    assert not arabic_script_re.search(t1), f"Arabic script leaked in Arabizi reply: {t1}"
    assert "mr7btyn" not in t1.lower() and "fy" not in t1.lower().split()
    assert any(tok in t1.lower() for tok in ("ahla", "hamdellah", "kifak", "tamam", "kaydeva"))

    # Turn 2: Pharmacy + 5 employees in messy Arabizi
    r2 = await client.post("/api/chat", json={"sessionId": sid, "text": "3andi saydalye w 5 mowazafin"})
    assert r2.status_code == 200
    t2 = r2.json()["replies"][0]["text"]
    assert not arabic_script_re.search(t2), f"Arabic script leaked in Arabizi reply: {t2}"
    assert "saydaliye" in t2.lower() or "pharmacy" in t2.lower()

    # Turn 3: Ask for recommendation ("chou btensa7ni?")
    r3 = await client.post("/api/chat", json={"sessionId": sid, "text": "chou btensa7ni?"})
    assert r3.status_code == 200
    t3 = r3.json()["replies"][0]["text"]
    assert not arabic_script_re.search(t3), f"Arabic script leaked in Arabizi reply: {t3}"
    assert "pos" in t3.lower() or "inventory" in t3.lower()
    assert "5" in t3

    # Turn 4: Ordinal follow-up ("5abbirni aktar 3an awal 5iyar")
    r4 = await client.post("/api/chat", json={"sessionId": sid, "text": "5abbirni aktar 3an awal 5iyar"})
    assert r4.status_code == 200
    t4 = r4.json()["replies"][0]["text"]
    assert not arabic_script_re.search(t4), f"Arabic script leaked in Arabizi reply: {t4}"
    assert "pos" in t4.lower() or "inventory" in t4.lower()

    # Turn 5: Topic pivot + shorthand pricing ("shu 3an el CRM?" -> "2adeh?")
    r5 = await client.post("/api/chat", json={"sessionId": sid, "text": "shu 3an el CRM?"})
    assert r5.status_code == 200
    t5 = r5.json()["replies"][0]["text"]
    assert not arabic_script_re.search(t5), f"Arabic script leaked in Arabizi reply: {t5}"
    assert "crm" in t5.lower()

    r6 = await client.post("/api/chat", json={"sessionId": sid, "text": "2adeh?"})
    assert r6.status_code == 200
    t6 = r6.json()["replies"][0]["text"]
    assert not arabic_script_re.search(t6), f"Arabic script leaked in Arabizi reply: {t6}"
    assert "$800" in t6 or "$2,000" in t6


async def test_all_language_misspelling_end_to_end(client: AsyncClient):
    """Verifies misspelled queries across EN, AR, FR, DE, and Arabizi are understood end-to-end."""
    cases = [
        ("i own a farmacy with 5 emploees what systm do u recomend?", "en", ["pos", "inventory", "pharmacy"]),
        ("كم سغر نظام الـ CRM عندكم؟", "ar", ["$800", "$2,000", "crm"]),
        ("bjr quels servises pour une boulanjerie?", "fr", ["boulanger", "e-commerce", "boutique", "site"]),
        ("hallo welche losung fur eine apoteke?", "de", ["apotheke", "pos", "lager", "dashboard"]),
        ("chou as3ar el dashbord w el wbsite?", "ar-LB", ["$800", "$250", "dashboard", "website"]),
    ]
    for query, expected_lang, any_tokens in cases:
        sid = f"test_typo_{uuid.uuid4().hex[:8]}"
        resp = await client.post("/api/chat", json={"sessionId": sid, "text": query})
        assert resp.status_code == 200
        body = resp.json()
        assert body["lang"] == expected_lang, f"Lang mismatch for '{query}': got {body['lang']}"
        full_text = " ".join(r.get("text") or "" for r in body["replies"]).lower()
        assert "**" not in full_text, f"Found markdown asterisks in reply: {full_text}"
        assert any(tok in full_text for tok in any_tokens), f"Query '{query}' returned: {full_text}"


async def test_complex_multi_word_sentences_and_pronunciation_errors(client: AsyncClient):
    """Verifies complex multi-clause inquiries and heavy pronunciation errors across all languages."""
    cases = [
        (
            "Hi, I have a small bakery with 4 employees and we are losing track of custom cake orders on WhatsApp, can you tell me what system we should build and roughly how much it costs? Thanks in advance!",
            "en",
            ["bakery", "4 employees"],
        ),
        (
            "Hello I run a dental clinic with 3 doctors and patients keep forgetting appointments, what digital solution do you suggest and can we add WhatsApp reminders?",
            "en",
            ["clinic", "crm", "booking", "whatsapp"],
        ),
        (
            "du u bild an otomation sistem for watsap mesages",
            "en",
            ["whatsapp", "automation", "messaging"],
        ),
        (
            "Ana 3andi ma7al tyeb w 4 mowazafin w 3am neshteghel 3al wara2 w excel w baddi a3ref shu a7san system la nazzem l mabi3at w 2adeh btkallef",
            "ar-LB",
            ["4 mowazafin", "excel", "dashboard", "pos"],
        ),
        (
            "Bonjour j ai un salon de bote avec 6 emploees et beaucoup de clientes anulent a la derniere minute, kel solusion digitale vous me conseyez et kel est le bujet?",
            "fr",
            ["salon", "réservation"],
        ),
        (
            "ich brauhe eine webseit fur mein gesheft mit online buhung und watsap erinerung wi fil kostet das?",
            "de",
            ["250", "website", "landing"],
        ),
        (
            "مرحبا عندي صيدليه فيها 5 موضفين ولسا بنشتغل عالورق والاكسل، شو احسن نضام تنصحني فيه وكم تكلفت الموقع معاه؟ شكرا مسبقا",
            "ar-LB",
            ["صيدلية", "pos", "داشبورد"],
        ),
    ]
    for query, expected_lang, any_tokens in cases:
        sid = f"test_cpx_{uuid.uuid4().hex[:8]}"
        resp = await client.post("/api/chat", json={"sessionId": sid, "text": query})
        assert resp.status_code == 200
        body = resp.json()
        assert body["lang"] == expected_lang, f"Lang mismatch for '{query}': got {body['lang']}"
        full_text = " ".join(r.get("text") or "" for r in body["replies"]).lower()
        assert "**" not in full_text
        assert any(tok in full_text for tok in any_tokens), f"Query '{query}' returned: {full_text}"
