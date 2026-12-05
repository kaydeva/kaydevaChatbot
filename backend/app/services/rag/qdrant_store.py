"""Qdrant vector store client supporting both Server/Cloud URL and Embedded Local Mode."""

from __future__ import annotations

import atexit
import logging
import os
from functools import lru_cache
from typing import Any

from qdrant_client import QdrantClient
from qdrant_client.models import (
    Distance,
    FieldCondition,
    Filter,
    Fusion,
    FusionQuery,
    MatchAny,
    MatchValue,
    Modifier,
    PayloadSchemaType,
    PointStruct,
    Prefetch,
    SparseVector,
    SparseVectorParams,
    VectorParams,
)

from app.core.config import get_settings
from app.services.rag.chunker import KnowledgeChunk

logger = logging.getLogger(__name__)


class KaydevaQdrantStore:
    def __init__(
        self,
        collection_name: str,
        url: str = "",
        api_key: str = "",
        local_path: str = "",
    ) -> None:
        self.collection_name = collection_name
        self.is_remote = bool(url.strip())
        if self.is_remote:
            logger.info("Connecting to remote Qdrant server: %s", url)
            self.client = QdrantClient(url=url.strip(), api_key=api_key.strip() or None, timeout=30.0)
        else:
            path = local_path or "./data/qdrant_local"
            os.makedirs(path, exist_ok=True)
            logger.info("Using Qdrant embedded local storage at: %s", path)
            self.client = QdrantClient(path=path)
            atexit.register(self._safe_close)

    def _safe_close(self) -> None:
        try:
            self.client.close()
        except Exception:
            pass

    def ensure_collection(self, dense_dim: int, recreate: bool = False) -> None:
        exists = self.client.collection_exists(self.collection_name)
        if exists and recreate:
            self.client.delete_collection(self.collection_name)
            exists = False

        if not exists:
            self.client.create_collection(
                collection_name=self.collection_name,
                vectors_config={
                    "dense": VectorParams(size=dense_dim, distance=Distance.COSINE),
                },
                sparse_vectors_config={
                    "sparse": SparseVectorParams(modifier=Modifier.IDF),
                },
            )
            if self.is_remote:
                for field_name, schema_type in [
                    ("lang", PayloadSchemaType.KEYWORD),
                    ("category", PayloadSchemaType.KEYWORD),
                    ("topic", PayloadSchemaType.KEYWORD),
                    ("service_types", PayloadSchemaType.KEYWORD),
                    ("verticals", PayloadSchemaType.KEYWORD),
                    ("active", PayloadSchemaType.BOOL),
                ]:
                    try:
                        self.client.create_payload_index(
                            collection_name=self.collection_name,
                            field_name=field_name,
                            field_schema=schema_type,
                        )
                    except Exception as exc:
                        logger.debug("Payload index %s skipped: %s", field_name, exc)

    def upsert_chunks(
        self,
        chunks: list[KnowledgeChunk],
        dense_vectors: list[list[float]],
        sparse_vectors: list[SparseVector],
        batch_size: int = 64,
    ) -> int:
        points: list[PointStruct] = []
        for chunk, d_vec, s_vec in zip(chunks, dense_vectors, sparse_vectors):
            points.append(
                PointStruct(
                    id=chunk.point_id,
                    vector={"dense": d_vec, "sparse": s_vec},
                    payload={
                        "doc_id": chunk.doc_id,
                        "source": chunk.source,
                        "category": chunk.category,
                        "topic": chunk.topic,
                        "lang": chunk.lang,
                        "chunk_index": chunk.chunk_index,
                        "content": chunk.content,
                        "service_types": chunk.service_types,
                        "verticals": chunk.verticals,
                        "company_sizes": chunk.company_sizes,
                        "price_range": chunk.price_range,
                        "tags": chunk.tags,
                        "canonical_en_summary": chunk.canonical_en_summary,
                        "content_hash": chunk.content_hash,
                        "active": True,
                    },
                )
            )

        for i in range(0, len(points), batch_size):
            self.client.upsert(
                collection_name=self.collection_name,
                points=points[i : i + batch_size],
                wait=True,
            )
        return len(points)

    def hybrid_search(
        self,
        dense_vector: list[float],
        sparse_vector: SparseVector,
        *,
        limit: int = 12,
        langs: list[str] | None = None,
        service_types: list[str] | None = None,
        exclude_categories: list[str] | None = None,
    ) -> list[dict[str, Any]]:
        if not self.client.collection_exists(self.collection_name):
            return []

        must: list[FieldCondition] = [FieldCondition(key="active", match=MatchValue(value=True))]
        must_not: list[FieldCondition] = []

        if langs:
            must.append(FieldCondition(key="lang", match=MatchAny(any=langs)))
        if service_types:
            must.append(FieldCondition(key="service_types", match=MatchAny(any=service_types)))
        if exclude_categories:
            must_not.append(FieldCondition(key="category", match=MatchAny(any=exclude_categories)))

        q_filter = Filter(must=must, must_not=must_not or None)

        # Native Qdrant Hybrid Search (Dense Cosine + Sparse BM25 fused with Reciprocal Rank Fusion)
        response = self.client.query_points(
            collection_name=self.collection_name,
            prefetch=[
                Prefetch(query=dense_vector, using="dense", filter=q_filter, limit=max(limit * 2, 20)),
                Prefetch(query=sparse_vector, using="sparse", filter=q_filter, limit=max(limit * 2, 20)),
            ],
            query=FusionQuery(fusion=Fusion.RRF),
            limit=limit,
            with_payload=True,
        )

        # Also fetch raw dense cosine scores so we have calibrated semantic similarity alongside RRF
        dense_res = self.client.query_points(
            collection_name=self.collection_name,
            query=dense_vector,
            using="dense",
            query_filter=q_filter,
            limit=max(limit * 2, 20),
            with_payload=False,
        )
        cosine_by_id = {str(pt.id): float(pt.score) for pt in dense_res.points}

        results: list[dict[str, Any]] = []
        for pt in response.points:
            pid = str(pt.id)
            payload = dict(pt.payload or {})
            results.append(
                {
                    "point_id": pid,
                    "rrf_score": float(pt.score),
                    "dense_score": cosine_by_id.get(pid, 0.0),
                    **payload,
                }
            )
        return results

    def collection_stats(self) -> dict[str, Any]:
        if not self.client.collection_exists(self.collection_name):
            return {"exists": False, "points_count": 0, "collection": self.collection_name}
        info = self.client.get_collection(self.collection_name)
        return {
            "exists": True,
            "collection": self.collection_name,
            "points_count": int(info.points_count or 0),
            "mode": "remote" if self.is_remote else "embedded_local",
        }


@lru_cache(maxsize=1)
def get_qdrant_store() -> KaydevaQdrantStore:
    settings = get_settings()
    return KaydevaQdrantStore(
        collection_name=settings.qdrant_collection,
        url=settings.qdrant_url,
        api_key=settings.qdrant_api_key,
        local_path=settings.qdrant_local_path,
    )
