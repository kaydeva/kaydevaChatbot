"""Two-Stage Local Reranker: Optional ONNX Cross-Encoder + Context/Profile Metadata Booster."""

from __future__ import annotations

import logging
import math
import os
import re
from functools import lru_cache
from typing import Any

os.environ.setdefault("HF_HUB_DISABLE_XET", "1")

from app.core.config import get_settings

logger = logging.getLogger(__name__)


def _sigmoid(x: float) -> float:
    return 1.0 / (1.0 + math.exp(-max(-20.0, min(20.0, x))))


class HybridContextReranker:
    """Combines optional local cross-encoder scoring with profile/service/locale boosting."""

    def __init__(self, enabled: bool, model_name: str, cache_dir: str) -> None:
        self.enabled = enabled
        self.model_name = model_name
        self.cache_dir = cache_dir
        self._cross_encoder: Any = None
        self._cross_encoder_failed = False

    def _get_cross_encoder(self) -> Any:
        if not self.enabled or self._cross_encoder_failed:
            return None
        if self._cross_encoder is None:
            try:
                from fastembed.rerank.cross_encoder import TextCrossEncoder

                os.makedirs(self.cache_dir, exist_ok=True)
                logger.info("Loading local cross-encoder reranker: %s", self.model_name)
                self._cross_encoder = TextCrossEncoder(
                    model_name=self.model_name,
                    cache_dir=self.cache_dir,
                )
            except Exception as exc:
                logger.warning("Cross-encoder unavailable (%s); falling back to hybrid+metadata reranker", exc)
                self._cross_encoder_failed = True
                return None
        return self._cross_encoder

    def rerank(
        self,
        query: str,
        candidates: list[dict[str, Any]],
        *,
        target_lang: str = "en",
        active_service: str | None = None,
        profile_verticals: list[str] | None = None,
        profile_services: list[str] | None = None,
        intent: str | None = None,
        top_k: int = 5,
    ) -> list[dict[str, Any]]:
        if not candidates:
            return []

        # Stage A: Optional local ONNX cross-encoder scoring
        ce = self._get_cross_encoder()
        ce_scores: list[float] | None = None
        if ce is not None:
            try:
                docs = [
                    f"{c.get('topic', '')} | {', '.join(c.get('tags') or [])[:120]} | {c.get('content', '')[:500]}"
                    for c in candidates
                ]
                raw_scores = list(ce.rerank(query, docs))
                ce_scores = [_sigmoid(float(s)) for s in raw_scores]
            except Exception as exc:
                logger.warning("Cross-encoder rerank failed: %s", exc)
                ce_scores = None

        query_tokens = set(re.findall(r"[a-zA-Z0-9\u0600-\u06FF]{2,}", query.lower()))
        vert_set = set(profile_verticals or [])
        svc_set = set(profile_services or [])

        scored: list[dict[str, Any]] = []
        for idx, cand in enumerate(candidates):
            dense = float(cand.get("dense_score", 0.0))
            rrf = float(cand.get("rrf_score", 0.0))
            rrf_norm = min(1.0, rrf * 1.4)

            # Base relevance blends dense cosine, RRF fusion, and cross-encoder (if loaded)
            if ce_scores is not None:
                base = 0.45 * ce_scores[idx] + 0.35 * dense + 0.20 * rrf_norm
            else:
                base = 0.65 * dense + 0.35 * rrf_norm

            # Stage B: Context-aware domain metadata boosting
            boost = 0.0
            cand_services = set(cand.get("service_types") or [])
            cand_verticals = set(cand.get("verticals") or [])
            cand_tags = {str(t).lower() for t in (cand.get("tags") or [])}
            cand_cat = str(cand.get("category") or "")
            cand_lang = str(cand.get("lang") or "en")

            # Service-specific boost during active order flow or service follow-up
            if active_service and active_service in cand_services:
                boost += 0.16
                # Prefer focused service docs over broad multi-service overview docs during deep dives
                if len(cand_services) <= 2:
                    boost += 0.10

            # User profile vertical & recommended service alignment
            if vert_set and (vert_set & cand_verticals):
                boost += 0.14
            if svc_set and (svc_set & cand_services):
                boost += 0.08

            # Pricing intent boost
            if intent == "pricing" and cand_cat == "pricing":
                boost += 0.14

            # Exact tag overlap boost (acronyms like CRM, ERP, POS, MVP, WhatsApp)
            tag_hits = len(query_tokens & cand_tags)
            if tag_hits > 0:
                boost += min(0.12, tag_hits * 0.04)

            # Preferred language boost (strong preference for native ar-LATN house-style chunks on Arabizi queries)
            if target_lang == "ar-LATN" and cand_lang == "ar-LATN":
                boost += 0.24
            elif cand_lang == target_lang:
                boost += 0.06
            elif target_lang.startswith("ar") and cand_lang.startswith("ar"):
                boost += 0.03

            # Penalize casual/greeting chunks on real domain questions
            if cand_cat == "conversational_faq" and intent not in ("greeting", "casual", "howareyou"):
                boost -= 0.25

            raw_score = max(0.0, base + boost)
            final_score = round(min(1.0, raw_score), 4)
            enriched = dict(cand)
            enriched["rerank_score"] = final_score
            enriched["_sort_score"] = raw_score
            enriched["_lang_match"] = 1 if cand_lang == target_lang else 0
            if ce_scores is not None:
                enriched["cross_encoder_score"] = round(ce_scores[idx], 4)
            scored.append(enriched)

        scored.sort(key=lambda x: (x["_sort_score"], x["_lang_match"]), reverse=True)

        # Deduplicate by doc_id keeping the highest-scoring (preferring target_lang on near-tie)
        deduped: list[dict[str, Any]] = []
        seen_docs: set[str] = set()
        for item in scored:
            did = str(item.get("doc_id") or item.get("point_id"))
            if did in seen_docs:
                continue
            seen_docs.add(did)
            item.pop("_sort_score", None)
            item.pop("_lang_match", None)
            deduped.append(item)
            if len(deduped) >= top_k:
                break

        return deduped


@lru_cache(maxsize=1)
def get_reranker() -> HybridContextReranker:
    settings = get_settings()
    return HybridContextReranker(
        enabled=settings.reranker_enabled,
        model_name=settings.reranker_model,
        cache_dir=settings.fastembed_cache_path,
    )
