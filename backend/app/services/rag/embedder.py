"""100% Free Local Multilingual Dense + Sparse BM25 Embedding Engine (fastembed ONNX)."""

from __future__ import annotations

import logging
import os
from functools import lru_cache
from typing import Sequence

os.environ.setdefault("HF_HUB_DISABLE_XET", "1")

from fastembed import SparseTextEmbedding, TextEmbedding
from qdrant_client.models import SparseVector

from app.core.config import get_settings

logger = logging.getLogger(__name__)


class LocalHybridEmbedder:
    """Generates both multilingual dense vectors and BM25 sparse vectors locally on CPU."""

    def __init__(self, dense_model_name: str, sparse_model_name: str, cache_dir: str) -> None:
        os.makedirs(cache_dir, exist_ok=True)
        self.dense_model_name = dense_model_name
        self.sparse_model_name = sparse_model_name
        self.cache_dir = cache_dir
        self._dense_model: TextEmbedding | None = None
        self._sparse_model: SparseTextEmbedding | None = None
        self._dense_dim: int | None = None

    @property
    def dense_model(self) -> TextEmbedding:
        if self._dense_model is None:
            logger.info("Loading local dense embedding model: %s", self.dense_model_name)
            self._dense_model = TextEmbedding(
                model_name=self.dense_model_name,
                cache_dir=self.cache_dir,
            )
        return self._dense_model

    @property
    def sparse_model(self) -> SparseTextEmbedding:
        if self._sparse_model is None:
            logger.info("Loading local sparse BM25 model: %s", self.sparse_model_name)
            self._sparse_model = SparseTextEmbedding(
                model_name=self.sparse_model_name,
                cache_dir=self.cache_dir,
            )
        return self._sparse_model

    @property
    def dense_dim(self) -> int:
        if self._dense_dim is None:
            sample = next(iter(self.dense_model.embed(["dimension probe"])))
            self._dense_dim = len(sample)
        return self._dense_dim

    def _format_e5(self, texts: Sequence[str], is_query: bool) -> list[str]:
        if "e5" in self.dense_model_name.lower():
            prefix = "query: " if is_query else "passage: "
            return [f"{prefix}{t}" for t in texts]
        return list(texts)

    def embed_documents_dense(self, texts: Sequence[str]) -> list[list[float]]:
        formatted = self._format_e5(texts, is_query=False)
        return [vec.tolist() for vec in self.dense_model.embed(formatted)]

    def embed_query_dense(self, text: str) -> list[float]:
        formatted = self._format_e5([text], is_query=True)
        return next(iter(self.dense_model.embed(formatted))).tolist()

    def embed_documents_sparse(self, texts: Sequence[str]) -> list[SparseVector]:
        out: list[SparseVector] = []
        for sp in self.sparse_model.embed(list(texts)):
            out.append(SparseVector(indices=sp.indices.tolist(), values=sp.values.tolist()))
        return out

    def embed_query_sparse(self, text: str) -> SparseVector:
        sp = next(iter(self.sparse_model.query_embed(text)))
        return SparseVector(indices=sp.indices.tolist(), values=sp.values.tolist())


@lru_cache(maxsize=1)
def get_embedder() -> LocalHybridEmbedder:
    settings = get_settings()
    return LocalHybridEmbedder(
        dense_model_name=settings.embedding_model,
        sparse_model_name=settings.sparse_model,
        cache_dir=settings.fastembed_cache_path,
    )
