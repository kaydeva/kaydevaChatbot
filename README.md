# Kaydeva AI Consultant Chatbot (v2.0 — FastAPI + Qdrant Hybrid RAG)

Production-grade multilingual AI digital consultant chatbot for [Kaydeva](https://kaydeva-godigital.com) digital studio (founded by Kathy / Kawthar Abdulla).

Migrated from Node.js keyword lookup to a true **Python FastAPI + PostgreSQL + Qdrant Hybrid RAG** architecture with a **5-tier \$0-cost LLM Cascade (Gemini → Groq → Automatic Local RAG Fallback)** while preserving 100% backward compatibility with the live portfolio chat embed and admin dashboard.

---

## Key Capabilities

- **True Qdrant Hybrid RAG Pipeline**
  - **120 curated knowledge documents / 630 localized chunks** covering Kaydeva's services, pricing, CRM/ERP, automation, AI agents, portfolio, FAQs, cross-selling playbooks, and **19+ dedicated industry scenarios** (pharmacies, clinics, hospitals, restaurants, cafes, bakeries, real estate, law firms, logistics, schools, universities, gyms, beauty salons, e-commerce, retail, startups, SaaS, accounting, financial services).
  - **Dense multilingual embeddings** (`sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2`) + **BM25 sparse vectors** (`Qdrant/bm25`) fused with Reciprocal Rank Fusion (RRF) and context/profile metadata reranking.
- **5-Tier \$0-Cost LLM Cascade with Automatic Failover**
  1. Google Gemini (`gemini-flash-lite-latest`)
  2. Google Gemini (`gemini-3.1-flash-lite`)
  3. Groq (`openai/gpt-oss-120b`)
  4. Groq (`openai/gpt-oss-20b`)
  5. **Built-in Local Qdrant RAG + Consultation Engine** — if any free tier hits rate/quota limits (`HTTP 429`), the backend cools that tier down and seamlessly cascades to the next tier or resumes on the local model with zero downtime and \$0 spend.
  - Strictly grounded in retrieved Kaydeva knowledge and real pricing ranges, with clean plain-text formatting (zero `**` markdown asterisks).
- **6 Languages + Authentic Natural Lebanese Arabizi + Pronunciation/Typo Engine**
  - Supports **English, Standard Arabic, Lebanese Arabic, Gulf Arabic, Natural Lebanese Arabizi (`ar-LATN`), French, and German**.
  - Universal phonetic pronunciation keys (`latin_phonetic_key`, `arabic_phonetic_key`), consonant & numeral-insensitive Arabizi phrase skeletons (`kifak` = `kefak` = `keefak` = `kifac`; `chou` = `shu`; `mch 3aref` = `mesh aref` = `ma baaref`), and Damerau-Levenshtein fuzzy matching.
- **Persistent Multi-Turn Memory & 6-Factor Consultation Engine**
  - Remembers business vertical, team size, pain points, current tools (e.g., paper/Excel/WhatsApp), budget, urgency, and coreference (`"the first option"`, `"what about the CRM?"`, `"how much?"`) across turns in PostgreSQL (or SQLite locally).
- **Full Legacy Feature Parity**
  - 9-service guided order collection FSM with mid-order RAG Q&A, lead generation, smart escalation to Kathy, gamified star ratings & badges, SMTP/outbox email alerts, WhatsApp/Messenger webhooks, and protected Admin Analytics Dashboard (`/dashboard` & `/admin`).

---

## Architecture

```text
kaydeva-chatbot/
├── railway.toml                   # Railway Dockerfile + /api/health zero-downtime deploy config
├── docker-compose.yml             # Optional local PostgreSQL + Qdrant + FastAPI stack
├── backend/
│   ├── Dockerfile                 # Production Python 3.12 container (pre-warms ONNX + Qdrant index)
│   ├── pyproject.toml             # FastAPI, Pydantic v2, SQLAlchemy 2.0, Qdrant, FastEmbed, Alembic
│   ├── .env.local.example         # Clean environment variable template (no secrets)
│   ├── alembic/                   # Async database schema migrations
│   ├── scripts/
│   │   ├── extract_legacy_kb.py   # Legacy knowledge extraction utility
│   │   ├── ingest_qdrant.py       # Hybrid dense + sparse Qdrant corpus ingestion CLI
│   │   ├── preflight_boot.py      # Production boot check (migrations + Qdrant self-heal)
│   │   └── test_rag.py            # Local interactive RAG retrieval test CLI
│   ├── tests/
│   │   ├── unit/                  # NLP, phonetic/Arabizi, profiler, inference, 429 cascade tests
│   │   ├── rag_eval/              # 19-query multilingual Recall@4 retrieval benchmark
│   │   └── integration/           # Full FastAPI multi-turn, order FSM, rating & analytics tests
│   └── app/
│       ├── main.py                # FastAPI entrypoint, CORS, static UI, global error safety net
│       ├── core/                  # Settings (pydantic-settings) & admin session security
│       ├── db/                    # Async SQLAlchemy models, SSL-safe Postgres/SQLite session & repo
│       ├── schemas/               # Backward-compatible Pydantic API contracts
│       ├── api/routes/            # /api/health, /api/chat, /api/orders, /api/analytics/*, webhooks
│       └── services/
│           ├── nlp/               # Language/dialect, Arabizi skeletons, phonetic spell corrector, emotion
│           ├── rag/               # Chunker, FastEmbed dense+BM25, Qdrant store, reranker, retriever
│           ├── reasoning/         # Persistent memory, profiler, implied-need inference, discourse
│           ├── consultation/      # 6-factor recommendation engine, 15 services, cross-sell graph
│           ├── llm/               # 5-tier $0 Gemini -> Groq -> Local RAG cascade
│           ├── chat/              # Intent router, 9-service order FSM, composer, orchestrator
│           └── notifications/     # Async SMTP & DB email outbox
├── data/
│   └── knowledge_corpus/          # 120 canonical JSON knowledge documents (legacy + expanded + Arabizi)
├── public/                        # Existing glassmorphism Chat UI & embeddable widget (unchanged)
└── dashboard/                     # Existing protected Admin Analytics Dashboard (unchanged)
```

---

## Local Development & Testing

### 1. Create Environment & Install Dependencies (Python 3.12)

```powershell
cd backend
uv venv .venv --python 3.12
uv pip install --python .\.venv\Scripts\python.exe -e ".[dev]"
```

### 2. Configure Local `.env`

```powershell
Copy-Item .env.local.example .env
# Optional: set LLM_ENABLED=true and add free GEMINI_API_KEY / GROQ_API_KEY
```

### 3. Migrate Database & Ingest Qdrant Locally

```powershell
$env:HF_HUB_DISABLE_XET="1"
.\.venv\Scripts\alembic.exe upgrade head
.\.venv\Scripts\python.exe -m scripts.ingest_qdrant --recreate
```

### 4. Run Backend Locally

```powershell
$env:HF_HUB_DISABLE_XET="1"
.\.venv\Scripts\uvicorn.exe app.main:app --reload --port 3000
```

- **Chat UI:** `http://localhost:3000/`
- **Admin Dashboard:** `http://localhost:3000/dashboard` (or `/admin`)
- **Health Check:** `http://localhost:3000/api/health`

### 5. Run Full Automated Test Suite

```powershell
$env:HF_HUB_DISABLE_XET="1"
.\.venv\Scripts\pytest.exe -v
```

---

## Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `PORT` | Auto on Railway | HTTP listen port (default `8080` in Docker / `3000` locally) |
| `DATABASE_URL` | Prod recommended | PostgreSQL URL (`postgresql+asyncpg://...` or `postgres://...`; falls back to SQLite locally) |
| `QDRANT_URL` | Optional | Remote Qdrant Server / Qdrant Cloud URL (leave empty to use embedded local Qdrant on disk) |
| `QDRANT_API_KEY` | Optional | API key for Qdrant Cloud (if `QDRANT_URL` is set) |
| `QDRANT_COLLECTION` | No | Vector collection name (default `kaydeva_kb_v1`) |
| `RERANKER_ENABLED` | No | Set `false` for fast, lightweight Railway RAM usage (hybrid + metadata reranker stays active) |
| `HF_HUB_DISABLE_XET` | Recommended | Set `1` for reliable ONNX model downloads |
| `LLM_ENABLED` | No | `true` to enable free Gemini → Groq cascade; `false` for 100% offline local Qdrant RAG |
| `GEMINI_API_KEY` | Optional | Free Google AI Studio key (Tier 1 & 2) |
| `GEMINI_MODELS` | No | Comma-separated Gemini models (default `gemini-flash-lite-latest,gemini-3.1-flash-lite`) |
| `GROQ_API_KEY` | Optional | Free Groq API key (Tier 3 & 4) |
| `GROQ_MODELS` | No | Comma-separated Groq models (default `openai/gpt-oss-120b,openai/gpt-oss-20b`) |
| `DASHBOARD_PASSWORD` | Recommended | Password for `/dashboard` admin login |
| `SESSION_SECRET_KEY` | Recommended | Long random signing secret for admin cookies |
| `OWNER_EMAIL` | No | Notification target email (`kaydeva.godigital@gmail.com`) |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` / `MAIL_FROM` | Optional | SMTP settings for order/consultation/escalation alerts |
| `CORS_ORIGINS` | No | Allowed origins for embedded portfolio widget (default `*`) |

---

## Railway Production Deployment

1. Push to `main` — [railway.toml](railway.toml) automatically builds [backend/Dockerfile](backend/Dockerfile) and validates `GET /api/health` before routing live traffic (zero-downtime cutover).
2. Add your Railway PostgreSQL plugin (or Supabase PostgreSQL `DATABASE_URL`) and set your environment variables in Railway (`LLM_ENABLED=true`, `GEMINI_API_KEY`, `GROQ_API_KEY`, `DASHBOARD_PASSWORD`, `SESSION_SECRET_KEY`, `RERANKER_ENABLED=false`, `HF_HUB_DISABLE_XET=1`, optional `SMTP_*` and `QDRANT_URL`).
3. Keep your existing custom domain attached to the Railway service — all `/api/*`, `/dashboard`, and `/` portfolio embed endpoints remain 100% backward-compatible.

---

## License

MIT
