"""Production preflight bootstrap run before Uvicorn starts on Railway/Docker.

1. Applies Alembic migrations safely (falls back to SQLAlchemy create_all if DB already has legacy tables).
2. Verifies Qdrant collection 'kaydeva_kb_v1' is populated; auto-ingests all 120 docs / 630 chunks if empty.
"""

from __future__ import annotations

import asyncio
import logging
import subprocess
import sys

from app.db.session import init_db
from app.services.rag.ingestion import ingest_corpus_to_qdrant
from app.services.rag.qdrant_store import get_qdrant_store

logging.basicConfig(level=logging.INFO, format="%(asctime)s | %(levelname)s | preflight | %(message)s")
logger = logging.getLogger("preflight")


async def run_preflight() -> None:
    # 1. Database schema readiness (Alembic + safe create_all fallback)
    try:
        res = subprocess.run([sys.executable, "-m", "alembic", "upgrade", "head"], capture_output=True, text=True, timeout=60)
        if res.returncode == 0:
            logger.info("Alembic migrations up to date.")
        else:
            logger.warning("Alembic upgrade returned %s (%s); ensuring tables via init_db()", res.returncode, (res.stderr or res.stdout)[-300:])
            await init_db()
    except Exception as exc:
        logger.warning("Alembic check skipped (%s); ensuring tables via init_db()", exc)
        await init_db()

    # 2. Qdrant vector collection readiness (auto-ingest if empty on cold cloud boot)
    try:
        store = get_qdrant_store()
        stats = store.collection_stats()
        points = int(stats.get("points_count") or 0)
        if points == 0:
            logger.info("Qdrant collection empty on startup — auto-ingesting Kaydeva knowledge corpus...")
            summary = ingest_corpus_to_qdrant(recreate=True)
            logger.info("Auto-ingestion complete: %s docs / %s chunks", summary.get("documents"), summary.get("chunks_upserted"))
        else:
            logger.info("Qdrant ready: collection=%s points=%d mode=%s", stats.get("collection"), points, stats.get("mode"))
    except Exception as exc:
        logger.exception("Qdrant preflight check failed: %s", exc)
        raise


if __name__ == "__main__":
    asyncio.run(run_preflight())
