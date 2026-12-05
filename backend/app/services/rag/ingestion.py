"""Knowledge corpus ingestion pipeline: load canonical JSON files -> chunk -> embed -> upsert Qdrant."""

from __future__ import annotations

import json
import logging
from pathlib import Path
from typing import Any

from app.core.config import get_settings
from app.services.rag.chunker import KnowledgeChunk, build_chunks_from_document
from app.services.rag.embedder import LocalHybridEmbedder, get_embedder
from app.services.rag.qdrant_store import KaydevaQdrantStore, get_qdrant_store

logger = logging.getLogger(__name__)

# Files in data/knowledge_corpus that contain non-document metadata maps (skipped by vector ingestion)
NON_DOCUMENT_FILES = {"legacy_consultation_maps.json"}


def load_corpus_documents(corpus_dir: Path) -> list[dict[str, Any]]:
    docs: list[dict[str, Any]] = []
    if not corpus_dir.exists():
        raise FileNotFoundError(f"Knowledge corpus directory not found: {corpus_dir}")

    for path in sorted(corpus_dir.glob("*.json")):
        if path.name in NON_DOCUMENT_FILES:
            continue
        payload = json.loads(path.read_text(encoding="utf-8"))
        file_docs = payload.get("documents") or []
        for d in file_docs:
            d.setdefault("source_file", path.name)
            docs.append(d)
    return docs


def ingest_corpus_to_qdrant(
    *,
    corpus_dir: Path | None = None,
    recreate: bool = False,
    embedder: LocalHybridEmbedder | None = None,
    store: KaydevaQdrantStore | None = None,
) -> dict[str, Any]:
    settings = get_settings()
    target_dir = corpus_dir or Path(settings.corpus_dir)
    emb = embedder or get_embedder()
    qstore = store or get_qdrant_store()

    docs = load_corpus_documents(target_dir)
    all_chunks: list[KnowledgeChunk] = []
    for doc in docs:
        all_chunks.extend(build_chunks_from_document(doc))

    if not all_chunks:
        return {"documents": 0, "chunks": 0, "collection": qstore.collection_name}

    logger.info(
        "Ingesting %d canonical documents (%d localized chunks) into Qdrant collection '%s'...",
        len(docs),
        len(all_chunks),
        qstore.collection_name,
    )

    qstore.ensure_collection(dense_dim=emb.dense_dim, recreate=recreate)

    embed_texts = [c.embed_text for c in all_chunks]
    dense_vecs = emb.embed_documents_dense(embed_texts)
    sparse_vecs = emb.embed_documents_sparse(embed_texts)

    upserted = qstore.upsert_chunks(all_chunks, dense_vecs, sparse_vecs)
    stats = qstore.collection_stats()

    categories: dict[str, int] = {}
    for d in docs:
        cat = d.get("category", "other")
        categories[cat] = categories.get(cat, 0) + 1

    return {
        "documents": len(docs),
        "chunks_upserted": upserted,
        "categories": categories,
        "qdrant": stats,
        "embedding_model": emb.dense_model_name,
        "sparse_model": emb.sparse_model_name,
    }
