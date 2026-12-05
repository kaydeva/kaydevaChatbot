"""Advanced Multi-Query Contextual Qdrant Retriever (Hybrid Search + 2-Stage Reranking)."""

from __future__ import annotations

import asyncio
from dataclasses import dataclass, field
from typing import Any

from app.services.nlp.arabizi import expand_arabizi_for_retrieval
from app.services.rag.embedder import LocalHybridEmbedder, get_embedder
from app.services.rag.qdrant_store import KaydevaQdrantStore, get_qdrant_store
from app.services.rag.reranker import HybridContextReranker, get_reranker


@dataclass
class RetrievalResult:
    chunks: list[dict[str, Any]] = field(default_factory=list)
    top_score: float = 0.0
    queries_used: list[str] = field(default_factory=list)
    confidence: str = "low"  # "high" | "medium" | "low"


class ContextualRAGRetriever:
    def __init__(
        self,
        embedder: LocalHybridEmbedder | None = None,
        store: KaydevaQdrantStore | None = None,
        reranker: HybridContextReranker | None = None,
    ) -> None:
        self.embedder = embedder or get_embedder()
        self.store = store or get_qdrant_store()
        self.reranker = reranker or get_reranker()

    def build_multi_queries(
        self,
        query: str,
        *,
        resolved_query: str | None = None,
        arabizi: bool = False,
        profile_verticals: list[str] | None = None,
        profile_services: list[str] | None = None,
        company_size_tier: str | None = None,
        active_service: str | None = None,
        intent: str | None = None,
    ) -> list[str]:
        """Generate 1–3 targeted retrieval queries incorporating conversation context."""
        queries: list[str] = []
        primary = (resolved_query or query).strip()
        if arabizi:
            primary = expand_arabizi_for_retrieval(primary)
        if primary:
            queries.append(primary)

        # Profile-enriched contextual query (e.g. "pharmacy small pos_system dashboard")
        context_terms: list[str] = []
        if profile_verticals:
            context_terms.extend(v.replace("_", " ") for v in profile_verticals[:2])
        if company_size_tier:
            context_terms.append(f"{company_size_tier} business")
        if active_service:
            context_terms.append(active_service.replace("_", " "))
        elif profile_services:
            context_terms.extend(s.replace("_", " ") for s in profile_services[:2])
        if intent == "pricing":
            context_terms.append("pricing cost estimate")

        if context_terms:
            contextual_q = f"{' '.join(context_terms)} {query}".strip()
            if contextual_q.lower() != primary.lower():
                queries.append(contextual_q)

        # If query differs meaningfully from resolved_query, include raw original as 3rd recall net
        if resolved_query and resolved_query.strip().lower() != query.strip().lower():
            raw_q = expand_arabizi_for_retrieval(query) if arabizi else query.strip()
            if raw_q and raw_q not in queries:
                queries.append(raw_q)

        return queries[:3]

    def retrieve_sync(
        self,
        query: str,
        *,
        lang: str = "en",
        arabizi: bool = False,
        resolved_query: str | None = None,
        active_service: str | None = None,
        profile_verticals: list[str] | None = None,
        profile_services: list[str] | None = None,
        company_size_tier: str | None = None,
        intent: str | None = None,
        top_k: int = 4,
    ) -> RetrievalResult:
        queries = self.build_multi_queries(
            query,
            resolved_query=resolved_query,
            arabizi=arabizi,
            profile_verticals=profile_verticals,
            profile_services=profile_services,
            company_size_tier=company_size_tier,
            active_service=active_service,
            intent=intent,
        )
        if not queries:
            return RetrievalResult()

        if arabizi or lang == "ar-LATN":
            preferred_langs = ["ar-LATN", "en"]
            rerank_target_lang = "ar-LATN"
        else:
            preferred_langs = list(dict.fromkeys([lang, "en"] + (["ar"] if lang.startswith("ar-") else [])))
            rerank_target_lang = lang
        exclude_cats = ["conversational_faq"] if intent not in ("greeting", "casual", "howareyou") else None

        merged_by_pid: dict[str, dict[str, Any]] = {}

        def _run_pass(q_text: str, filter_langs: list[str] | None, filter_services: list[str] | None) -> None:
            d_vec = self.embedder.embed_query_dense(q_text)
            s_vec = self.embedder.embed_query_sparse(q_text)
            hits = self.store.hybrid_search(
                d_vec,
                s_vec,
                limit=10,
                langs=filter_langs,
                service_types=filter_services,
                exclude_categories=exclude_cats,
            )
            for h in hits:
                pid = h["point_id"]
                if pid not in merged_by_pid or h["dense_score"] > merged_by_pid[pid]["dense_score"]:
                    merged_by_pid[pid] = h

        # Pass 1: Service-scoped retrieval when inside an active order flow
        if active_service and active_service != "unknown":
            _run_pass(queries[0], preferred_langs, [active_service])

        # Pass 2: Multi-query hybrid search across preferred locale + English anchor
        for q in queries:
            _run_pass(q, preferred_langs, None)

        # Pass 3: Cross-lingual fallback if top dense score is weak (e.g. mixed French/Arabizi/English)
        max_dense = max((c.get("dense_score", 0.0) for c in merged_by_pid.values()), default=0.0)
        if max_dense < 0.45:
            _run_pass(queries[0], None, None)

        candidates = list(merged_by_pid.values())
        reranked = self.reranker.rerank(
            queries[0],
            candidates,
            target_lang=rerank_target_lang,
            active_service=active_service if active_service != "unknown" else None,
            profile_verticals=profile_verticals,
            profile_services=profile_services,
            intent=intent,
            top_k=top_k,
        )

        top_score = float(reranked[0]["rerank_score"]) if reranked else 0.0
        if top_score >= 0.62:
            confidence = "high"
        elif top_score >= 0.42:
            confidence = "medium"
        else:
            confidence = "low"

        return RetrievalResult(
            chunks=reranked,
            top_score=top_score,
            queries_used=queries,
            confidence=confidence,
        )

    async def retrieve(self, *args: Any, **kwargs: Any) -> RetrievalResult:
        return await asyncio.to_thread(self.retrieve_sync, *args, **kwargs)
