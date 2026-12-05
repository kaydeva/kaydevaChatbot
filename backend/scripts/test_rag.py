"""Interactive CLI to inspect local Qdrant Hybrid Search + Reranker results."""

from __future__ import annotations

import argparse
import json

from app.services.nlp.language import detect_lang
from app.services.rag.retriever import ContextualRAGRetriever


def main() -> None:
    parser = argparse.ArgumentParser(description="Test Kaydeva local Qdrant RAG pipeline")
    parser.add_argument("--query", required=True, help="User query text")
    parser.add_argument("--lang", default="", help="Override detected language")
    parser.add_argument("--service", default="", help="Simulate active order service context")
    parser.add_argument("--vertical", default="", help="Simulate profile vertical (e.g. pharmacy)")
    parser.add_argument("--top-k", type=int, default=4)
    args = parser.parse_args()

    ld = detect_lang(args.query)
    lang = args.lang or ld.lang
    retriever = ContextualRAGRetriever()
    res = retriever.retrieve_sync(
        args.query,
        lang=lang,
        arabizi=ld.arabizi,
        active_service=args.service or None,
        profile_verticals=[args.vertical] if args.vertical else None,
        top_k=args.top_k,
    )
    output = {
        "detected": {"lang": lang, "dialect": ld.dialect, "arabizi": ld.arabizi},
        "confidence": res.confidence,
        "top_score": res.top_score,
        "queries_used": res.queries_used,
        "results": [
            {
                "doc_id": c["doc_id"],
                "category": c["category"],
                "lang": c["lang"],
                "rerank_score": c["rerank_score"],
                "dense_score": round(c["dense_score"], 4),
                "price_range": c.get("price_range", ""),
                "preview": c["content"][:220],
            }
            for c in res.chunks
        ],
    }
    print(json.dumps(output, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
