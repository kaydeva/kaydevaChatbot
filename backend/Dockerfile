FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    HF_HUB_DISABLE_XET=1 \
    RERANKER_ENABLED=false \
    FASTEMBED_CACHE_PATH=/app/.cache/fastembed \
    APP_ENV=production

WORKDIR /app

# System dependencies for asyncpg / onnxruntime
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    libgomp1 \
    curl \
    && rm -rf /var/lib/apt/lists/*

# Copy backend source and install dependencies cleanly
COPY backend /app/backend
RUN pip install --upgrade pip && pip install --no-cache-dir /app/backend

# Copy knowledge corpus and existing live frontends (unchanged embed contract)
COPY data/knowledge_corpus /app/data/knowledge_corpus
COPY public /app/public
COPY dashboard /app/dashboard

WORKDIR /app/backend

# Pre-warm local multilingual ONNX dense + BM25 sparse models AND pre-build embedded Qdrant index
# so Railway cold starts finish in seconds with all 120 docs / 630 chunks ready out-of-the-box.
RUN python -m scripts.ingest_qdrant --recreate

EXPOSE 8080

CMD ["sh", "-c", "python -m scripts.preflight_boot && exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8080} --workers 1"]
