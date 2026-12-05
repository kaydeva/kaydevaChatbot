"""Pytest configuration: forces offline local-RAG mode so automated tests stay deterministic and spend zero API quota."""

from __future__ import annotations

import os

os.environ["LLM_ENABLED"] = "false"
os.environ["HF_HUB_DISABLE_XET"] = "1"
