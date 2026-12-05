"""Multilingual-safe semantic chunking for Kaydeva knowledge corpus."""

from __future__ import annotations

import hashlib
import re
import uuid
from dataclasses import dataclass, field
from typing import Any

MAX_ATOMIC_CHARS = 1600
TARGET_CHUNK_CHARS = 1200
OVERLAP_CHARS = 180


@dataclass
class KnowledgeChunk:
    point_id: str
    doc_id: str
    source: str
    category: str
    topic: str
    lang: str
    chunk_index: int
    content: str
    embed_text: str
    content_hash: str
    service_types: list[str] = field(default_factory=list)
    verticals: list[str] = field(default_factory=list)
    company_sizes: list[str] = field(default_factory=list)
    price_range: str = ""
    tags: list[str] = field(default_factory=list)
    canonical_en_summary: str = ""


def _deterministic_point_id(doc_id: str, lang: str, chunk_index: int) -> str:
    return str(uuid.uuid5(uuid.NAMESPACE_URL, f"kaydeva://{doc_id}/{lang}/{chunk_index}"))


def _split_long_text(text: str, target_chars: int = TARGET_CHUNK_CHARS, overlap: int = OVERLAP_CHARS) -> list[str]:
    text = text.strip()
    if len(text) <= MAX_ATOMIC_CHARS:
        return [text]

    # Split on paragraphs first, then Arabic/Latin sentence boundaries
    paragraphs = [p.strip() for p in re.split(r"\n\s*\n", text) if p.strip()]
    units: list[str] = []
    for p in paragraphs:
        if len(p) <= target_chars:
            units.append(p)
        else:
            sents = [s.strip() for s in re.split(r"(?<=[.!?؟])\s+", p) if s.strip()]
            units.extend(sents)

    chunks: list[str] = []
    current = ""
    for unit in units:
        if not current:
            current = unit
        elif len(current) + len(unit) + 1 <= target_chars:
            current = f"{current} {unit}"
        else:
            chunks.append(current)
            tail = current[-overlap:] if overlap > 0 and len(current) > overlap else ""
            current = f"{tail} {unit}".strip()
    if current:
        chunks.append(current)
    return chunks or [text]


def build_chunks_from_document(doc: dict[str, Any]) -> list[KnowledgeChunk]:
    """Convert a canonical corpus document into contextualized multilingual Qdrant chunks."""
    doc_id = doc["doc_id"]
    source = doc.get("source", "corpus")
    category = doc.get("category", "faq")
    topic = doc.get("topic", doc_id)
    service_types = list(doc.get("service_types") or [])
    verticals = list(doc.get("verticals") or [])
    company_sizes = list(doc.get("company_sizes") or [])
    price_range = str(doc.get("price_range") or "")
    tags = list(doc.get("tags") or [])
    content_map: dict[str, str] = doc.get("content") or {}

    canonical_en = (content_map.get("en") or "").strip()
    canonical_en_summary = canonical_en[:320]

    chunks: list[KnowledgeChunk] = []
    for lang, raw_text in content_map.items():
        text = (raw_text or "").strip()
        if not text:
            continue

        pieces = _split_long_text(text)
        header_parts = [
            f"Category: {category}",
            f"Topic: {topic}",
            f"Language: {lang}",
        ]
        if service_types:
            header_parts.append(f"Services: {', '.join(service_types)}")
        if verticals:
            header_parts.append(f"Industries: {', '.join(verticals)}")
        if price_range:
            header_parts.append(f"Price: {price_range}")
        header = "[" + " | ".join(header_parts) + "]"
        tag_line = f"Keywords: {', '.join(tags[:18])}" if tags else ""

        for idx, piece in enumerate(pieces):
            embed_parts = [header]
            if tag_line:
                embed_parts.append(tag_line)
            embed_parts.append(piece)
            # Attach concise English anchor for non-English chunks so cross-lingual & Arabizi queries match cleanly
            if lang != "en" and canonical_en_summary:
                embed_parts.append(f"Reference (EN): {canonical_en_summary}")
            embed_text = "\n".join(embed_parts)

            content_hash = hashlib.sha256(embed_text.encode("utf-8")).hexdigest()
            chunks.append(
                KnowledgeChunk(
                    point_id=_deterministic_point_id(doc_id, lang, idx),
                    doc_id=doc_id,
                    source=source,
                    category=category,
                    topic=topic,
                    lang=lang,
                    chunk_index=idx,
                    content=piece,
                    embed_text=embed_text,
                    content_hash=content_hash,
                    service_types=service_types,
                    verticals=verticals,
                    company_sizes=company_sizes,
                    price_range=price_range,
                    tags=tags,
                    canonical_en_summary=canonical_en_summary,
                )
            )
    return chunks
