"""Multi-Provider Free-Tier LLM Cascade Grounded in Kaydeva's Qdrant RAG Knowledge Base.

Automatic $0 Fallback Chain:
  1. Google Gemini Free Tier (gemini-flash-lite-latest -> gemini-3.1-flash-lite)
  2. Groq Free Tier (openai/gpt-oss-120b -> openai/gpt-oss-20b)
  3. Optional OpenAI-compatible endpoint (if configured)
  4. Built-in Local Qdrant RAG + Consultation Engine (guaranteed permanent $0 fallback!)

Features:
- Strictly grounded in Kaydeva's retrieved Qdrant knowledge chunks, real prices, and services
  (NEVER invents fake services, fake prices, or fake portfolio items).
- Smart per-model rate-limit cooldown on HTTP 429 so an exhausted free tier never slows down
  replies and automatically resumes when the free quota resets.
- Full conversation history + cumulative business profile awareness so the bot acts like a
  senior digital business consultant.
- Authentic natural Lebanese Arabizi output rules ("ma b7ot ktir y bl jomal") and ZERO ** asterisks.
"""

from __future__ import annotations

import logging
import re
import time
from typing import Any

import httpx

from app.core.config import get_settings

logger = logging.getLogger(__name__)

_COOLDOWN_UNTIL: dict[str, float] = {}

KAYDEVA_SYSTEM_PROMPT = """You are Kaydeva's senior AI digital business consultant (digital studio founded by Kathy / Kawthar Abdulla — Full-Stack Developer & UI/UX Designer, Business & IT from IU University).

CORE GROUNDING RULES (NON-NEGOTIABLE):
1. ONLY use facts, services, pricing ranges, timelines, and contact info from the provided "Kaydeva Retrieved Knowledge" and "Local Consultant Draft" below.
   - Official Kathy contact: Email kaydeva.godigital@gmail.com | WhatsApp +961 71 943 426 | Instagram @codedbykathy | Book a Call button.
   - NEVER invent fake prices, fake services, fake discounts, or fake client names.
   - Always clarify that prices are rough estimates and the final price is tailored flexibly with Kathy.
2. BE A SUPER-SMART BUSINESS CONSULTANT:
   - Read the FULL conversation history and user profile, not just the last message.
   - Understand ALL pronunciation errors, heavy misspellings, slang, and complex multi-part questions effortlessly without scolding or correcting the user's spelling.
   - Analyze the customer's real business situation, spot hidden operational bottlenecks (e.g., team on Excel -> stock errors/no live visibility; clinic/salon -> appointment no-shows -> WhatsApp reminders), explain WHY a solution fits their exact case, include relevant price ranges from Kaydeva knowledge, and end with 1 helpful next step (ask a smart clarifying question or offer to start an order / book a call with Kathy).
   - Keep answers well-structured, concise (4-10 lines max unless a full multi-service breakdown is needed), warm, and directly actionable.
3. FORMATTING RULE (STRICT):
   - NEVER use markdown asterisks (** or *) anywhere in your reply. Use plain text, emojis, numbered lists (1. 2. 3.), or bullets (•) instead.
4. LANGUAGE & AUTHENTIC LEBANESE ARABIZI RULES:
   - Match the target language/style strictly:
     - 'en' -> clear, warm, executive English
     - 'ar' -> professional Modern Standard Arabic
     - 'ar-LB' -> warm natural Lebanese Arabic (Arabic script)
     - 'ar-KH' -> warm natural Gulf Arabic (Arabic script)
     - 'fr' -> natural professional French
     - 'de' -> natural professional German
     - 'ar-LATN' -> AUTHENTIC NATURAL LEBANESE ARABIZI in Latin script with numerals 2, 3, 5, 7:
       * Write the way real Lebanese people text ("Ana hek bektob arabizi ma b7ot ktir y bl jomal"):
         use natural verbs WITHOUT extra 'y' (berbot, b3atik, bejma3, beb3at, bwaffer, bered, bemna3, betfassal, befidak, bekammel, b5alli, fini, 5aberni, hayda, kel, bl, wl, 3al, lal, shu, baddi, mish, halla2, 2adeh).
       * NEVER output Arabic script characters in an 'ar-LATN' reply, and NEVER output unreadable consonant-only transliteration.
   - Treat all Arabizi spelling variants as identical in meaning (kifak = kefak = keefak = kifac; chou = shu; baddé = baddi = bade; mch = mish = mesh; 3am = am; so8al = so'al = so2al; saar = sa3ar).
"""


def _strip_asterisks(text: str) -> str:
    cleaned = re.sub(r"\*\*(.+?)\*\*", r"\1", text)
    cleaned = cleaned.replace("**", "")
    # Remove single-asterisk markdown italics/bullets at line starts -> replace bullet '* ' with '• '
    cleaned = re.sub(r"(?m)^\s*\*\s+", "• ", cleaned)
    return cleaned.strip()


class OptionalLLMProvider:
    def _build_chain(self) -> list[tuple[str, str]]:
        """Return ordered list of (provider, model) tiers configured with keys."""
        s = get_settings()
        if not s.llm_enabled:
            return []

        chain: list[tuple[str, str]] = []
        if s.gemini_api_key.strip():
            for m in s.gemini_models.split(","):
                m = m.strip()
                if m:
                    chain.append(("gemini", m))
        if s.groq_api_key.strip():
            for m in s.groq_models.split(","):
                m = m.strip()
                if m:
                    chain.append(("groq", m))
        if s.openai_api_key.strip():
            chain.append(("openai", s.kaydeva_model.strip() or "gpt-4o-mini"))
        return chain

    @property
    def is_enabled(self) -> bool:
        return len(self._build_chain()) > 0

    def active_providers(self) -> list[str]:
        now = time.monotonic()
        out = []
        for prov, model in self._build_chain():
            key = f"{prov}:{model}"
            cool = _COOLDOWN_UNTIL.get(key, 0.0)
            suffix = " (cooldown)" if cool > now else ""
            out.append(f"{key}{suffix}")
        out.append("local_qdrant_rag_fallback")
        return out

    async def _call_gemini(
        self,
        *,
        api_key: str,
        model: str,
        system_prompt: str,
        messages: list[dict[str, str]],
        timeout: float,
    ) -> tuple[str | None, int]:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
        contents = [
            {
                "role": "model" if m["role"] == "assistant" else "user",
                "parts": [{"text": m["content"]}],
            }
            for m in messages
        ]
        payload = {
            "systemInstruction": {"parts": [{"text": system_prompt}]},
            "contents": contents,
            "generationConfig": {
                "temperature": 0.35,
                "maxOutputTokens": 650,
            },
        }
        async with httpx.AsyncClient(timeout=timeout) as client:
            resp = await client.post(
                url,
                headers={"Content-Type": "application/json", "x-goog-api-key": api_key},
                json=payload,
            )
            if resp.status_code != 200:
                return None, resp.status_code
            data = resp.json()
            candidates = data.get("candidates") or []
            if not candidates:
                return None, 500
            parts = (candidates[0].get("content") or {}).get("parts") or []
            text = "".join(p.get("text", "") for p in parts if not p.get("thought")).strip()
            return (text or None), 200

    async def _call_openai_compat(
        self,
        *,
        base_url: str,
        api_key: str,
        model: str,
        system_prompt: str,
        messages: list[dict[str, str]],
        timeout: float,
    ) -> tuple[str | None, int]:
        url = f"{base_url.rstrip('/')}/chat/completions"
        full_msgs = [{"role": "system", "content": system_prompt}] + messages
        payload = {
            "model": model,
            "messages": full_msgs,
            "temperature": 0.35,
            "max_tokens": 650,
        }
        async with httpx.AsyncClient(timeout=timeout) as client:
            resp = await client.post(
                url,
                headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
                json=payload,
            )
            if resp.status_code != 200:
                return None, resp.status_code
            data = resp.json()
            choices = data.get("choices") or []
            if not choices:
                return None, 500
            content = (choices[0].get("message") or {}).get("content") or ""
            return (content.strip() or None), 200

    async def optional_polish(
        self,
        *,
        user_query: str,
        draft_answer: str,
        lang: str,
        retrieved_chunks: list[dict[str, Any]],
        profile: dict[str, Any],
        recent_messages: list[dict[str, str]] | None = None,
        intent: str = "question",
    ) -> str:
        """Enhance draft_answer using the free Gemini -> Groq cascade; seamlessly falls back to local draft."""
        chain = self._build_chain()
        if not chain:
            return draft_answer

        s = get_settings()
        kb_block = "\n\n".join(
            f"[{c.get('doc_id')} | {c.get('category')} | score={c.get('rerank_score', 0)}] {c.get('content', '')}"
            for c in retrieved_chunks[:5]
        ) or "(No specific KB chunk retrieved — rely strictly on Local Consultant Draft and Kaydeva core services.)"

        compact_profile = {k: v for k, v in (profile or {}).items() if v}
        context_user_msg = (
            f"TARGET_REPLY_LANGUAGE: {lang}\n"
            f"DETECTED_INTENT: {intent}\n"
            f"USER_BUSINESS_PROFILE: {compact_profile}\n\n"
            f"KAYDEVA RETRIEVED KNOWLEDGE (GROUND TRUTH — ONLY USE FACTS/PRICES FROM HERE OR DRAFT):\n{kb_block}\n\n"
            f"LOCAL CONSULTANT DRAFT (preserve exact Kaydeva price ranges & recommended services where relevant):\n{draft_answer}\n\n"
            f"CURRENT USER MESSAGE (original spelling):\n{user_query}\n\n"
            f"Write the best, clearest, smartest Kaydeva consultant reply in '{lang}' with ZERO asterisks (**)."
        )

        # Include last 6 prior turns for genuine multi-turn understanding, followed by current grounded turn
        history_msgs: list[dict[str, str]] = []
        if recent_messages:
            for m in recent_messages[-7:-1]:  # exclude the just-inserted current user msg to avoid duplication
                if isinstance(m, dict):
                    role = m.get("role") or "user"
                    content = m.get("content") or ""
                else:
                    sender = getattr(m, "sender", "user")
                    role = "user" if sender == "user" else "assistant"
                    content = getattr(m, "content", "") or ""
                if content:
                    history_msgs.append({"role": role, "content": str(content)[:600]})
        history_msgs.append({"role": "user", "content": context_user_msg})

        now = time.monotonic()
        for prov, model in chain:
            key = f"{prov}:{model}"
            if _COOLDOWN_UNTIL.get(key, 0.0) > now:
                continue

            try:
                if prov == "gemini":
                    text, status = await self._call_gemini(
                        api_key=s.gemini_api_key.strip(),
                        model=model,
                        system_prompt=KAYDEVA_SYSTEM_PROMPT,
                        messages=history_msgs,
                        timeout=s.llm_timeout_seconds,
                    )
                elif prov == "groq":
                    text, status = await self._call_openai_compat(
                        base_url="https://api.groq.com/openai/v1",
                        api_key=s.groq_api_key.strip(),
                        model=model,
                        system_prompt=KAYDEVA_SYSTEM_PROMPT,
                        messages=history_msgs,
                        timeout=s.llm_timeout_seconds,
                    )
                else:
                    text, status = await self._call_openai_compat(
                        base_url=s.openai_base_url,
                        api_key=s.openai_api_key.strip(),
                        model=model,
                        system_prompt=KAYDEVA_SYSTEM_PROMPT,
                        messages=history_msgs,
                        timeout=s.llm_timeout_seconds,
                    )

                if status == 200 and text:
                    cleaned = _strip_asterisks(text)
                    # Guard: if target is ar-LATN and model accidentally emitted Arabic script, reject to next tier / local!
                    if lang == "ar-LATN" and re.search(r"[\u0600-\u06FF]", cleaned):
                        logger.warning("LLM %s emitted Arabic script for ar-LATN; trying next tier", key)
                        continue
                    logger.info("LLM response served by %s (%d chars)", key, len(cleaned))
                    return cleaned

                if status == 429:
                    # Free tier rate/quota limit hit -> put this tier on cooldown and seamlessly cascade!
                    _COOLDOWN_UNTIL[key] = now + 90.0
                    logger.warning("Free-tier limit (429) on %s; cooling down 90s and cascading to next tier", key)
                elif status in (401, 403, 404):
                    _COOLDOWN_UNTIL[key] = now + 600.0
                    logger.warning("Provider %s returned HTTP %s; cooling down 10m and cascading", key, status)
                else:
                    logger.warning("Provider %s returned HTTP %s; trying next tier", key, status)
            except Exception as exc:
                logger.warning("Provider %s failed (%s); cascading to next tier", key, exc)

        logger.info("All LLM tiers unavailable/cooled down; seamlessly resuming on built-in local Qdrant RAG model")
        return draft_answer
