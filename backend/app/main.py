"""Kaydeva AI Chatbot FastAPI Entrypoint — Backward-Compatible API + Static UI + Protected Dashboard."""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles

from app.api.routes.all_routes import router as api_router
from app.core.config import get_settings
from app.core.security import is_admin_authenticated
from app.db.session import init_db

logging.basicConfig(level=logging.INFO, format="%(asctime)s | %(levelname)s | %(name)s | %(message)s")
logger = logging.getLogger("kaydeva")


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    await init_db()
    logger.info("Kaydeva Python RAG Backend started (env=%s, port=%s)", settings.app_env, settings.port)
    logger.info("LLM-Free Local Hybrid RAG Mode (LLM_ENABLED=%s)", settings.llm_enabled)
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title="Kaydeva Multilingual AI Consultant Chatbot",
        version="2.0.0",
        description="Production FastAPI + PostgreSQL + Qdrant Local Hybrid RAG backend preserving 100% legacy API compatibility.",
        lifespan=lifespan,
    )

    # CORS matching existing live portfolio popup embeds
    origins = settings.cors_origin_list
    app.add_middleware(
        CORSMiddleware,
        allow_origins=origins,
        allow_credentials=(origins != ["*"]),
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type", "Authorization"],
    )

    # Global production error safety net (never leak raw tracebacks or crash the live portfolio popup)
    @app.exception_handler(Exception)
    async def unhandled_exception_handler(request: Request, exc: Exception):
        logger.exception("Unhandled error on %s %s: %s", request.method, request.url.path, exc)
        if request.url.path == "/api/chat":
            return JSONResponse(
                status_code=200,
                content={
                    "replies": [
                        {
                            "type": "text",
                            "text": "I hit a quick hiccup processing that message — please try sending it once more, or reach Kathy directly on WhatsApp (+961 71 943 426) or kaydeva.godigital@gmail.com!",
                        }
                    ],
                    "lang": "en",
                    "flowReset": False,
                },
            )
        return JSONResponse(status_code=500, content={"error": "Internal server error"})

    # Mount /api/* routes
    app.include_router(api_router)

    public_dir = Path(settings.public_dir)
    dashboard_dir = Path(settings.dashboard_dir)

    # Alias /admin -> /dashboard for convenience
    @app.get("/admin", include_in_schema=False)
    @app.get("/admin/", include_in_schema=False)
    async def redirect_admin():
        return RedirectResponse(url="/dashboard")

    # Protected Admin Dashboard routes (/dashboard, /dashboard/login.html, /dashboard/js/*, /dashboard/css/*)
    @app.get("/dashboard", include_in_schema=False)
    @app.get("/dashboard/", include_in_schema=False)
    async def serve_dashboard_root(request: Request):
        if not is_admin_authenticated(request):
            login_file = dashboard_dir / "login.html"
            if login_file.exists():
                return FileResponse(login_file)
            return RedirectResponse(url="/dashboard/login.html")
        idx_file = dashboard_dir / "index.html"
        if not idx_file.exists():
            raise HTTPException(status_code=404, detail="Dashboard not found")
        return FileResponse(idx_file)

    @app.get("/dashboard/login.html", include_in_schema=False)
    async def serve_dashboard_login():
        login_file = dashboard_dir / "login.html"
        if not login_file.exists():
            raise HTTPException(status_code=404, detail="Login page not found")
        return FileResponse(login_file)

    if dashboard_dir.exists():
        for sub in ("css", "js"):
            sub_dir = dashboard_dir / sub
            if sub_dir.exists():
                app.mount(f"/dashboard/{sub}", StaticFiles(directory=str(sub_dir)), name=f"dashboard_{sub}")

    # Serve existing Chat UI static files (public/) identically to legacy server.js
    if public_dir.exists():
        app.mount("/", StaticFiles(directory=str(public_dir), html=True), name="public")

    return app


app = create_app()
