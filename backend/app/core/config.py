"""Application configuration loaded via pydantic-settings."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

REPO_ROOT = Path(__file__).resolve().parents[3]
BACKEND_ROOT = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(BACKEND_ROOT / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Server
    app_env: str = "local"
    port: int = 9876
    log_level: str = "INFO"
    cors_origins: str = "*"

    # Database (PostgreSQL primary; SQLite async supported for zero-install local testing)
    database_url: str = Field(
        default=f"sqlite+aiosqlite:///{(REPO_ROOT / 'data' / 'kaydeva_local.db').as_posix()}"
    )

    # Qdrant Vector Store (Server URL or Embedded Local Path)
    qdrant_url: str = ""
    qdrant_api_key: str = ""
    qdrant_local_path: str = str(REPO_ROOT / "data" / "qdrant_local")
    qdrant_collection: str = "kaydeva_kb_v1"

    # Local Multilingual Embeddings & Reranking (Zero Paid APIs)
    embedding_model: str = "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"
    sparse_model: str = "Qdrant/bm25"
    reranker_enabled: bool = True
    reranker_model: str = "Xenova/ms-marco-MiniLM-L-6-v2"
    fastembed_cache_path: str = str(BACKEND_ROOT / ".cache" / "fastembed")

    # Optional Free/Paid LLM Cascade Plug-In (auto-falls back to local Qdrant RAG when off or quota ends!)
    llm_enabled: bool = False
    gemini_api_key: str = ""
    gemini_models: str = "gemini-flash-lite-latest,gemini-3.1-flash-lite"
    groq_api_key: str = ""
    groq_models: str = "openai/gpt-oss-120b,openai/gpt-oss-20b"
    openai_api_key: str = ""
    openai_base_url: str = "https://api.openai.com/v1"
    kaydeva_model: str = "gpt-4o-mini"
    llm_timeout_seconds: float = 12.0

    # Admin Auth
    dashboard_password: str = ""
    session_secret_key: str = "kaydeva-change-me-in-production-session-secret"
    dashboard_token: str = ""

    # Owner & SMTP Notifications
    owner_email: str = "kaydeva.godigital@gmail.com"
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_pass: str = ""
    mail_from: str = "Kaydeva Bot <bot@kaydeva.com>"

    # Webhooks
    messenger_verify_token: str = ""

    # Paths
    public_dir: str = str(REPO_ROOT / "public")
    dashboard_dir: str = str(REPO_ROOT / "dashboard")
    data_dir: str = str(REPO_ROOT / "data")
    corpus_dir: str = str(REPO_ROOT / "data" / "knowledge_corpus")

    @property
    def cors_origin_list(self) -> list[str]:
        raw = self.cors_origins.strip()
        if not raw or raw == "*":
            return ["*"]
        return [o.strip() for o in raw.split(",") if o.strip()]

    @property
    def is_postgres(self) -> bool:
        return self.database_url.startswith("postgresql")

    @property
    def async_database_url(self) -> str:
        from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

        url = self.database_url.strip()
        if url.startswith("postgres://"):
            url = "postgresql+asyncpg://" + url[len("postgres://") :]
        elif url.startswith("postgresql://"):
            url = "postgresql+asyncpg://" + url[len("postgresql://") :]

        # asyncpg does not accept libpq query params like sslmode/channel_binding in the URL
        if url.startswith("postgresql+asyncpg://") and "?" in url:
            parts = urlsplit(url)
            filtered = [
                (k, v)
                for k, v in parse_qsl(parts.query, keep_blank_values=True)
                if k.lower() not in {"sslmode", "channel_binding"}
            ]
            url = urlunsplit((parts.scheme, parts.netloc, parts.path, urlencode(filtered), parts.fragment))
        return url

    @property
    def postgres_requires_ssl(self) -> bool:
        raw = self.database_url.strip().lower()
        return "sslmode=require" in raw or "supabase.co" in raw or "neon.tech" in raw


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
