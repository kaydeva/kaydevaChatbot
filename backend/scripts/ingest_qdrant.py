"""CLI tool to extract legacy KB (optional) and ingest full Kaydeva corpus into Qdrant."""

from __future__ import annotations

import argparse
import json
import logging

from app.services.rag.ingestion import ingest_corpus_to_qdrant
from scripts.extract_legacy_kb import extract_all

logging.basicConfig(level=logging.INFO, format="%(levelname)s | %(message)s")


def main() -> None:
    parser = argparse.ArgumentParser(description="Ingest Kaydeva knowledge corpus into Qdrant")
    parser.add_argument("--extract", action="store_true", help="Re-extract legacy Node.js KB before ingesting")
    parser.add_argument("--recreate", action="store_true", help="Recreate Qdrant collection from scratch")
    args = parser.parse_args()

    if args.extract:
        extracted = extract_all()
        print("Legacy extraction:", json.dumps(extracted, indent=2))

    summary = ingest_corpus_to_qdrant(recreate=args.recreate)
    print(json.dumps(summary, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
