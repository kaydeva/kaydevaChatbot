# Kaydeva Python RAG Backend — Local Setup, Ingestion & Testing Guide

Run and verify the entire Python + FastAPI + PostgreSQL + Qdrant hybrid RAG system on `localhost` before deploying to Railway. **Zero OpenAI / GPT / paid API keys required.**

---

## 1. Prerequisites

- Python `3.11` – `3.13` (recommended: `3.12` via `uv`)
- Node.js `>=20` (only needed if re-running `extract_legacy_kb.py`)
- Optional: Docker Desktop (for local PostgreSQL 16 + Qdrant Server via `docker-compose.yml`). Without Docker, the app works out-of-the-box using **Qdrant Embedded Local Mode** + SQLite/PostgreSQL!

---

## 2. Option A — Full Local PostgreSQL + Qdrant via Docker Compose (Production Parity)

```powershell
# From repo root:
docker compose up -d postgres qdrant
docker compose ps
```

Then in `backend/.env`:
```env
DATABASE_URL=postgresql+asyncpg://kaydeva:kaydeva_local_password@localhost:5432/kaydeva
QDRANT_URL=http://localhost:6333
QDRANT_LOCAL_PATH=
```

## 2. Option B — Zero-Docker Instant Local Mode (Windows Native)

Use `backend/.env.local.example` directly (defaults to Qdrant Embedded Local Mode at `../data/qdrant_local` and local SQLite DB at `../data/kaydeva_local.db`, or point `DATABASE_URL` at any PostgreSQL / Supabase Postgres URI).

---

## 3. Install, Migrate & Ingest Knowledge Base Locally

```powershell
cd backend
uv venv .venv --python 3.12
uv pip install --python .venv\Scripts\python.exe -e ".[dev]"

Copy-Item .env.local.example .env

# Run database migrations (strictly additive & Supabase-compatible)
.\.venv\Scripts\alembic.exe upgrade head

# (Optional) Re-extract legacy knowledge from kb.json, analyzer.js, bot.js
.\.venv\Scripts\python.exe -m scripts.extract_legacy_kb

# Ingest all 102 preserved + expanded documents (612 multilingual chunks) into Qdrant
.\.venv\Scripts\python.exe -m scripts.ingest_qdrant --recreate
```

---

## 4. Run the Backend Locally (`localhost:9876`)

```powershell
cd backend
.\.venv\Scripts\uvicorn.exe app.main:app --reload --host 0.0.0.0 --port 9876
```

Verify in your browser:
- **Chat UI (identical to production)**: `http://localhost:9876/`
- **Admin Dashboard**: `http://localhost:9876/dashboard` (password from `DASHBOARD_PASSWORD` in `.env`)
- **Health Check**: `http://localhost:9876/api/health`
- **Interactive OpenAPI Docs**: `http://localhost:9876/docs`

---

## 5. Test the RAG Pipeline & Full Suite Locally

```powershell
cd backend

# Inspect Qdrant Hybrid Search + Reranker directly
.\.venv\Scripts\python.exe -m scripts.test_rag --query "I own a pharmacy with 5 employees, what system do you recommend?"
.\.venv\Scripts\python.exe -m scripts.test_rag --query "kam sa3ar l crm 3andkon?" --lang ar-LB

# Run all unit, integration, multi-turn memory, order FSM & RAG eval tests
.\.venv\Scripts\pytest.exe -v
```

---

## 6. Safe Cutover to Production (Only After Local Tests Pass 100%)

1. Deploy `backend/Dockerfile` as a **new Railway staging service** pointed at your PostgreSQL (`DATABASE_URL`) and Qdrant Cloud (`QDRANT_URL` + `QDRANT_API_KEY`).
2. Run `python -m scripts.ingest_qdrant --recreate` once against Qdrant Cloud.
3. Verify `https://<staging>.up.railway.app/api/health` and test chat/orders/ratings against staging.
4. Attach your existing production custom domain to the Python Railway service (keeping the legacy Node.js service paused/warm for 48 hours for `<60s` rollback). Zero portfolio embed changes required!
