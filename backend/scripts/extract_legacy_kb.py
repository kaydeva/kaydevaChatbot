"""Extract 100% of existing real knowledge from legacy Node.js files into data/knowledge_corpus/.

Sources preserved without reduction:
- data/kb.json (33 multilingual entries x 6 locales)
- src/analyzer.js (CAPABILITY_RESPONSES, smartPricingEngine 10 categories, 40 business verticals & 25 problems)
- src/bot.js (AUTOMATION_CATEGORIES, services overview, who_is_kaydeva, creativity mode, contact_kathy)
"""

from __future__ import annotations

import json
import subprocess
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[2]
CORPUS_DIR = REPO_ROOT / "data" / "knowledge_corpus"

NODE_EXTRACTOR_JS = r"""
const fs = require('fs');
const path = require('path');

const repoRoot = process.argv[1];
const kb = require(path.join(repoRoot, 'data', 'kb.json'));
const analyzer = require(path.join(repoRoot, 'src', 'analyzer.js'));

const langs = ['en', 'ar', 'ar-LB', 'ar-KH', 'fr', 'de'];

// 1. Extract all 10 pricing categories from smartPricingEngine via representative queries
const pricingProbes = {
  general_pricing: 'how much does it cost',
  landing_page: 'landing page price',
  full_system: 'full solution system price',
  automation_tool: 'automation tool cost',
  ai_agent: 'ai agent price',
  dashboard: 'dashboard price',
  mobile_app: 'mobile app cost',
  ecommerce: 'ecommerce store price',
  crm_system: 'crm system price',
  erp_system: 'erp system price',
};

const pricingEntries = {};
for (const [cat, probe] of Object.entries(pricingProbes)) {
  pricingEntries[cat] = {};
  for (const lang of langs) {
    pricingEntries[cat][lang] = analyzer.smartPricingEngine(probe, probe, lang);
  }
}

// 2. Extract specialized answers from executeThinkingEngine
const specialProbes = {
  graduation_capability: 'can you build a graduation project for university',
  mobile_capability: 'can you build a mobile app for ios and android',
  luxury_design: 'can you make a luxury website design',
  languages_capability: 'do you support multilingual websites',
  crm_capability: 'do you build crm systems',
};
const specialEntries = {};
for (const [key, probe] of Object.entries(specialProbes)) {
  specialEntries[key] = {};
  for (const lang of langs) {
    const res = analyzer.executeThinkingEngine(probe, lang);
    specialEntries[key][lang] = res.answer;
  }
}

// 3. Extract AUTOMATION_CATEGORIES + static rich texts from src/bot.js via VM snippet
const botSrc = fs.readFileSync(path.join(repoRoot, 'src', 'bot.js'), 'utf8');
function extractObjectLiteral(source, marker) {
  const idx = source.indexOf(marker);
  if (idx === -1) return null;
  const start = source.indexOf('{', idx);
  let depth = 0;
  let inStr = null;
  let escaped = false;
  for (let i = start; i < source.length; i++) {
    const ch = source[i];
    if (inStr) {
      if (escaped) { escaped = false; continue; }
      if (ch === '\\') { escaped = true; continue; }
      if (ch === inStr) { inStr = null; }
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') { inStr = ch; continue; }
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return source.slice(start, i + 1);
    }
  }
  return null;
}

const evalObj = (literal) => literal ? (new Function('return (' + literal + ')'))() : {};

const automationCategories = evalObj(extractObjectLiteral(botSrc, 'const AUTOMATION_CATEGORIES ='));
const servicesListObj = evalObj(extractObjectLiteral(botSrc, 'const SERVICES_LIST ='));
const contactReplies = evalObj(extractObjectLiteral(botSrc, 'const contactReplies ='));
const creativityResponses = evalObj(extractObjectLiteral(botSrc, 'const creativityResponses ='));
const whoTextObj = evalObj(extractObjectLiteral(botSrc, 'const whoText = L('));
const servicesQuestionObj = evalObj(extractObjectLiteral(botSrc, 'const servicesList = L('));

// 4. Extract BUSINESS_SERVICE_MAP & PROBLEM_SERVICE_MAP from src/analyzer.js
const analyzerSrc = fs.readFileSync(path.join(repoRoot, 'src', 'analyzer.js'), 'utf8');
const businessServiceMap = evalObj(extractObjectLiteral(analyzerSrc, 'const BUSINESS_SERVICE_MAP ='));
const problemServiceMap = evalObj(extractObjectLiteral(analyzerSrc, 'const PROBLEM_SERVICE_MAP ='));
const serviceDisplayNames = evalObj(extractObjectLiteral(analyzerSrc, 'const SERVICE_DISPLAY_NAMES ='));

process.stdout.write(JSON.stringify({
  kb_entries: kb.entries,
  capabilities: analyzer.CAPABILITY_RESPONSES,
  pricing: pricingEntries,
  special: specialEntries,
  automation_categories: automationCategories,
  services_list: servicesListObj,
  services_question: servicesQuestionObj,
  who_is_kaydeva: whoTextObj,
  contact_kathy: contactReplies,
  creativity: creativityResponses,
  business_service_map: businessServiceMap,
  problem_service_map: problemServiceMap,
  service_display_names: serviceDisplayNames,
}));
"""

TOPIC_TO_CATEGORY = {
    "company_profile": "company_profile",
    "services": "services",
    "pricing_logic": "pricing",
    "pricing": "pricing",
    "ai_agent_pricing": "pricing",
    "crm_system": "crm_erp",
    "erp_system": "crm_erp",
    "consultation": "consultation_guide",
    "guidance": "consultation_guide",
    "scenario": "industry_scenario",
    "mvp": "consultation_guide",
    "mobile_service": "services",
    "graduation_projects": "services",
    "timeline": "faq",
    "international": "faq",
    "multilingual": "faq",
    "greeting": "conversational_faq",
    "casual": "conversational_faq",
}

ENTRY_SERVICE_MAP: dict[str, list[str]] = {
    "build_list": ["website", "dashboard", "mobile_app", "automation", "ai_agent", "ecommerce"],
    "mobile_apps_capability": ["mobile_app"],
    "academic_project": ["graduation"],
    "price_landing": ["website"],
    "price_dashboard_specific": ["dashboard"],
    "price_automation": ["automation"],
    "price_ai_agent": ["ai_agent"],
    "price_mobile_app": ["mobile_app"],
    "ai_agent_info": ["ai_agent"],
    "crm_info": ["crm"],
    "erp_info": ["erp"],
    "clothing_shop": ["ecommerce", "website", "dashboard", "automation"],
    "restaurant_ar": ["website", "dashboard", "booking_system", "automation"],
    "shop_no_system": ["ecommerce", "dashboard", "automation"],
    "luxury_ar": ["ui_ux", "website"],
}

CAPABILITY_META: dict[str, dict[str, Any]] = {
    "pos_system": {
        "service_types": ["pos_system", "dashboard", "ecommerce"],
        "verticals": ["retail_store", "pharmacy", "restaurant", "cafe", "bakery", "clothing_store"],
        "tags": ["pos", "point of sale", "barcode", "receipt", "inventory", "cashier", "نقاط بيع", "كاشير"],
        "price_range": "$1,500+",
    },
    "erp_system": {
        "service_types": ["erp", "dashboard"],
        "verticals": ["logistics", "construction", "hospital", "retail_store", "accounting_firm"],
        "tags": ["erp", "enterprise resource planning", "inventory", "hr", "payroll", "accounting", "تخطيط موارد"],
        "price_range": "$2,000–$15,000+",
    },
    "financial_dashboard": {
        "service_types": ["dashboard", "analytics"],
        "verticals": ["accounting_firm", "financial_services", "ecommerce", "retail_store"],
        "tags": ["financial dashboard", "revenue", "expenses", "profit margin", "invoices", "لوحة مالية", "أرباح"],
        "price_range": "$800–$1,500+",
    },
    "trading_dashboard": {
        "service_types": ["dashboard", "analytics"],
        "verticals": ["financial_services", "fintech"],
        "tags": ["trading dashboard", "crypto", "stocks", "websocket", "tradingview", "تداول", "أسهم", "عملات"],
        "price_range": "$1,500+",
    },
    "ai_trading_bot": {
        "service_types": ["ai_agent", "automation"],
        "verticals": ["financial_services", "fintech"],
        "tags": ["ai trading bot", "binance", "coinbase", "alpaca", "algorithmic trading", "بوت تداول"],
        "price_range": "$1,500–$5,000+",
    },
    "whatsapp_integration": {
        "service_types": ["automation", "ai_agent", "crm"],
        "verticals": ["clinic", "pharmacy", "restaurant", "beauty_salon", "ecommerce", "real_estate"],
        "tags": ["whatsapp", "whatsapp business api", "order confirmation", "notifications", "واتساب", "إشعارات"],
        "price_range": "$1,500–$3,500",
    },
    "telegram_integration": {
        "service_types": ["automation", "ai_agent"],
        "verticals": ["financial_services", "ecommerce", "saas", "startup"],
        "tags": ["telegram", "telegram bot", "broadcasts", "admin alerts", "تيليجرام", "بوت"],
        "price_range": "$800–$2,500",
    },
    "payment_gateway_integration": {
        "service_types": ["payment_gateway", "ecommerce", "website", "mobile_app"],
        "verticals": ["ecommerce", "saas", "clinic", "school", "restaurant"],
        "tags": ["payment gateway", "stripe", "paypal", "tap", "hyperpay", "checkout", "بوابة دفع", "دفع إلكتروني"],
        "price_range": "$400–$1,500+",
    },
    "automated_emails": {
        "service_types": ["automation", "crm"],
        "verticals": ["ecommerce", "saas", "school", "real_estate", "accounting_firm"],
        "tags": ["automated emails", "sendgrid", "mailgun", "ses", "transactional email", "drip", "إيميلات تلقائية"],
        "price_range": "$800–$2,000",
    },
    "management_system": {
        "service_types": ["dashboard", "crm", "erp"],
        "verticals": ["pharmacy", "clinic", "hospital", "school", "logistics", "law_firm", "gym"],
        "tags": ["management system", "employees", "inventory", "clients", "tasks", "role based access", "نظام إدارة"],
        "price_range": "$1,500+",
    },
    "ai_capabilities": {
        "service_types": ["ai_agent", "analytics", "automation"],
        "verticals": ["saas", "startup", "ecommerce", "financial_services", "healthcare"],
        "tags": ["ai", "analytics", "predict trends", "sentiment", "document classification", "ذكاء اصطناعي"],
        "price_range": "$1,500–$5,000+",
    },
}

PRICING_SERVICE_MAP: dict[str, tuple[list[str], str]] = {
    "general_pricing": (["website", "dashboard", "automation", "ai_agent", "ecommerce"], "$250–$400 landing / $1,500+ full"),
    "landing_page": (["website"], "$250–$400"),
    "full_system": (["dashboard", "website", "erp", "crm"], "$1,500+"),
    "automation_tool": (["automation"], "$250–$400 simple / $1,500+ advanced"),
    "ai_agent": (["ai_agent"], "$400–$800 simple / $1,500–$5,000+ advanced"),
    "dashboard": (["dashboard"], "$800–$1,500 starter / $1,500+ enterprise"),
    "mobile_app": (["mobile_app"], "$1,500–$3,500 MVP / $3,500–$5,000+ full"),
    "ecommerce": (["ecommerce"], "$600–$1,500 starter / $1,500+ custom"),
    "crm_system": (["crm"], "$800–$2,000 starter / $2,000–$5,000+ enterprise"),
    "erp_system": (["erp"], "$2,000–$5,000 starter / $5,000–$15,000+ enterprise"),
}


def extract_all() -> dict[str, int]:
    CORPUS_DIR.mkdir(parents=True, exist_ok=True)

    proc = subprocess.run(
        ["node", "-e", NODE_EXTRACTOR_JS, str(REPO_ROOT)],
        capture_output=True,
        text=True,
        encoding="utf-8",
        check=True,
    )
    raw = json.loads(proc.stdout)

    # 1. kb.json -> legacy_kb_entries.json
    kb_docs: list[dict[str, Any]] = []
    for entry in raw["kb_entries"]:
        eid = entry["id"]
        topic = entry.get("topic", "general")
        kb_docs.append(
            {
                "doc_id": f"kb_{eid}",
                "source": "kb.json",
                "category": TOPIC_TO_CATEGORY.get(topic, "faq"),
                "topic": topic,
                "service_types": ENTRY_SERVICE_MAP.get(eid, []),
                "verticals": (
                    ["clothing_store", "retail_store"]
                    if eid == "clothing_shop"
                    else (["restaurant", "cafe"] if eid == "restaurant_ar" else [])
                ),
                "company_sizes": ["solo", "small", "medium", "enterprise"],
                "tags": entry.get("tags", []),
                "content": entry.get("answer", {}),
            }
        )
    (CORPUS_DIR / "legacy_kb_entries.json").write_text(
        json.dumps({"documents": kb_docs}, ensure_ascii=False, indent=2), encoding="utf-8"
    )

    # 2. analyzer.js capabilities + pricing -> legacy_capabilities_pricing.json
    cap_price_docs: list[dict[str, Any]] = []
    for cap_id, translations in raw["capabilities"].items():
        meta = CAPABILITY_META.get(cap_id, {})
        cap_price_docs.append(
            {
                "doc_id": f"capability_{cap_id}",
                "source": "analyzer.js",
                "category": "capabilities",
                "topic": cap_id,
                "service_types": meta.get("service_types", []),
                "verticals": meta.get("verticals", []),
                "company_sizes": ["small", "medium", "enterprise"],
                "price_range": meta.get("price_range", "$1,500+"),
                "tags": meta.get("tags", [cap_id.replace("_", " ")]),
                "content": translations,
            }
        )

    for price_cat, translations in raw["pricing"].items():
        svcs, prange = PRICING_SERVICE_MAP.get(price_cat, ([], "$1,500+"))
        cap_price_docs.append(
            {
                "doc_id": f"pricing_{price_cat}",
                "source": "analyzer.js",
                "category": "pricing",
                "topic": f"pricing_{price_cat}",
                "service_types": svcs,
                "verticals": [],
                "company_sizes": ["solo", "small", "medium", "enterprise"],
                "price_range": prange,
                "tags": ["price", "pricing", "cost", "budget", "سعر", "أسعار", "تكلفة", "prix", "preis", price_cat.replace("_", " ")],
                "content": translations,
            }
        )

    for spec_key, translations in raw["special"].items():
        cap_price_docs.append(
            {
                "doc_id": f"special_{spec_key}",
                "source": "analyzer.js",
                "category": "capabilities",
                "topic": spec_key,
                "service_types": [spec_key.split("_")[0]],
                "verticals": [],
                "company_sizes": ["solo", "small", "medium", "enterprise"],
                "tags": [spec_key.replace("_", " ")],
                "content": translations,
            }
        )

    (CORPUS_DIR / "legacy_capabilities_pricing.json").write_text(
        json.dumps({"documents": cap_price_docs}, ensure_ascii=False, indent=2), encoding="utf-8"
    )

    # 3. bot.js automation categories + studio/portfolio/contact -> legacy_bot_knowledge.json
    bot_docs: list[dict[str, Any]] = []
    for auto_key, lang_map in raw["automation_categories"].items():
        content_by_lang = {}
        price_val = ""
        for lang_code, obj in lang_map.items():
            price_val = obj.get("price", price_val)
            content_by_lang[lang_code] = (
                f"{obj.get('title', '')}\n\n{obj.get('explanation', '')}\n\nEstimated Price Range: {obj.get('price', '')}"
            )
        bot_docs.append(
            {
                "doc_id": f"automation_category_{auto_key}",
                "source": "bot.js",
                "category": "automation",
                "topic": f"automation_{auto_key}",
                "service_types": ["automation"],
                "verticals": [],
                "company_sizes": ["small", "medium", "enterprise"],
                "price_range": price_val,
                "tags": ["automation", auto_key, "أتمتة", "workflow", "automatisation", "automatisierung"],
                "content": content_by_lang,
            }
        )

    named_bot_blocks = [
        ("studio_services_overview", "services", ["website", "dashboard", "mobile_app", "graduation", "ui_ux", "automation", "ai_agent", "crm", "erp"], ["services", "offer", "خدمات", "ماذا تقدمون"], raw["services_question"]),
        ("studio_who_is_kaydeva", "company_profile", ["website", "dashboard", "mobile_app", "crm", "erp", "ai_agent"], ["kaydeva", "kathy", "kawthar", "founder", "about", "portfolio", "studio"], raw["who_is_kaydeva"]),
        ("studio_creativity_portfolio", "company_profile", ["ui_ux", "dashboard", "website"], ["creativity", "cinematic", "glassmorphism", "3d", "storytelling", "portfolio", "luxury"], raw["creativity"]),
        ("studio_contact_kathy", "faq", [], ["contact", "kathy", "email", "instagram", "book a call", "whatsapp", "تواصل", "حجز"], raw["contact_kathy"]),
    ]
    for doc_id, cat, svcs, tags, translations in named_bot_blocks:
        if translations:
            bot_docs.append(
                {
                    "doc_id": doc_id,
                    "source": "bot.js",
                    "category": cat,
                    "topic": doc_id,
                    "service_types": svcs,
                    "verticals": [],
                    "company_sizes": ["solo", "small", "medium", "enterprise"],
                    "tags": tags,
                    "content": translations,
                }
            )

    (CORPUS_DIR / "legacy_bot_knowledge.json").write_text(
        json.dumps({"documents": bot_docs}, ensure_ascii=False, indent=2), encoding="utf-8"
    )

    # 4. Save consultation reference matrices from analyzer.js so Python consultation engine preserves all 40x25 mappings
    (CORPUS_DIR / "legacy_consultation_maps.json").write_text(
        json.dumps(
            {
                "business_service_map": raw["business_service_map"],
                "problem_service_map": raw["problem_service_map"],
                "service_display_names": raw["service_display_names"],
            },
            ensure_ascii=False,
            indent=2,
        ),
        encoding="utf-8",
    )

    return {
        "legacy_kb_entries": len(kb_docs),
        "legacy_capabilities_pricing": len(cap_price_docs),
        "legacy_bot_knowledge": len(bot_docs),
    }


if __name__ == "__main__":
    counts = extract_all()
    print("Extracted legacy Kaydeva knowledge:", json.dumps(counts, indent=2))
