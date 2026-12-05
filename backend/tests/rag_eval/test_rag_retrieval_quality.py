"""RAG Retrieval Quality Evaluation Benchmark across 6 Languages, Arabizi & 19+ Industries."""

from __future__ import annotations

import pytest

from app.services.nlp.language import detect_lang
from app.services.rag.retriever import ContextualRAGRetriever


@pytest.mark.parametrize(
    ("query", "expected_doc_substrings"),
    [
        ("Who founded Kaydeva and what is her background?", ["who_kaydeva", "studio_who_is_kaydeva"]),
        ("How much does a landing page cost?", ["price_landing", "pricing_landing_page", "service_guide_website"]),
        ("Do you build custom CRM systems and how much?", ["crm_info", "pricing_crm_system", "service_guide_crm"]),
        ("Do you build ERP platforms with HR and accounting?", ["erp_info", "pricing_erp_system", "service_guide_erp", "capability_erp_system"]),
        ("What digital system do you recommend for a pharmacy?", ["industry_pharmacy", "capability_pos_system"]),
        ("Solutions for a bakery with custom cake pre-orders", ["industry_bakery"]),
        ("Real estate agency lead qualification and property portal", ["industry_real_estate"]),
        ("Law firm case management and court deadlines", ["industry_law_firm"]),
        ("Logistics company shipment tracking and driver app", ["industry_logistics"]),
        ("Accounting firm tax deadlines and client document portal", ["industry_accounting_firm"]),
        ("Beauty salon online booking and WhatsApp reminders", ["industry_beauty_salon"]),
        ("Can you integrate Stripe, Tap, and HyperPay payment gateways?", ["capability_payment_gateway_integration"]),
        ("AI trading bot with Binance and TradingView dashboard", ["capability_ai_trading_bot", "capability_trading_dashboard", "industry_financial_services"]),
        ("kam sa3ar l crm 3andkon?", ["arabizi_crm_info", "crm_info", "pricing_crm_system", "service_guide_crm"]),
        ("chou as3ar el websites b kaydeva?", ["arabizi_pricing_landing_website", "arabizi_pricing_general"]),
        ("3andi saydaliye w baddi pos w makhzoun", ["arabizi_industry_pharmacy", "arabizi_pos_inventory"]),
        ("ما هي الحلول الرقمية المناسبة لمستشفى متعدد الأقسام؟", ["industry_hospital", "erp_info"]),
        ("Solutions digitales pour une clinique dentaire", ["industry_clinic"]),
        ("Was kostet eine mobile App für iOS und Android?", ["price_mobile_app", "pricing_mobile_app", "service_guide_mobile_app"]),
    ],
)
def test_rag_recall_at_4(query: str, expected_doc_substrings: list[str]):
    ld = detect_lang(query)
    retriever = ContextualRAGRetriever()
    res = retriever.retrieve_sync(query, lang=ld.lang, arabizi=ld.arabizi, top_k=4)
    returned_ids = [c["doc_id"] for c in res.chunks]
    assert any(
        any(exp in rid for exp in expected_doc_substrings) for rid in returned_ids
    ), f"Expected one of {expected_doc_substrings} in top-4 {returned_ids} for query: {query}"
