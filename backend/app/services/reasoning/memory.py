"""Structured Persistent Conversation Memory (Profile + Discourse + FSM) stored in PostgreSQL."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any


def default_profile() -> dict[str, Any]:
    return {
        "business_name": None,
        "business_types": [],
        "employees": None,
        "company_size_tier": None,  # "solo" | "small" | "medium" | "enterprise"
        "location": None,
        "current_tools": [],
        "technical_maturity": "unknown",  # "low" | "medium" | "high" | "unknown"
        "pain_points": [],
        "goals": [],
        "budget_raw": None,
        "budget_usd": None,
        "budget_tier": None,  # "low" (<600) | "mid" (600-2000) | "high" (>2000)
        "deadline": None,
        "urgency": "normal",  # "normal" | "high"
        "implied_needs": [],
        "preferred_lang": "en",
        "arabizi_mode": False,
    }


def default_discourse() -> dict[str, Any]:
    return {
        "active_topic": None,
        "topic_history": [],
        "active_entity": None,
        "mentioned_services": [],
        "last_recommendations": [],  # [{rank, service, label, price_range, reason}]
        "last_bot_prompt_type": None,
        "turn_count": 0,
        "topic_shifted": False,
        "clarification_count": 0,
    }


def default_fsm() -> dict[str, Any]:
    return {
        "order": {
            "step": "idle",
            "service_type": "unknown",
            "lang": None,
            "collected": {},
        },
        "consultation": {
            "step": "idle",  # "idle" | "collecting_details" | "collecting_contact"
            "original_message": None,
            "collected_messages": [],
            "analysis": None,
        },
        "service_context": None,  # {"service_type": "...", "since": iso}
        "how_are_you_pending": False,
    }


@dataclass
class SessionMemory:
    conversation_id: str
    profile: dict[str, Any] = field(default_factory=default_profile)
    discourse: dict[str, Any] = field(default_factory=default_discourse)
    fsm: dict[str, Any] = field(default_factory=default_fsm)

    @classmethod
    def from_dicts(
        cls,
        conversation_id: str,
        profile_json: dict[str, Any] | None,
        discourse_json: dict[str, Any] | None,
        fsm_json: dict[str, Any] | None,
    ) -> SessionMemory:
        p = default_profile()
        if profile_json:
            p.update(profile_json)
        d = default_discourse()
        if discourse_json:
            d.update(discourse_json)
        f = default_fsm()
        if fsm_json:
            for key in ("order", "consultation"):
                if isinstance(fsm_json.get(key), dict):
                    f[key].update(fsm_json[key])
            if "service_context" in fsm_json:
                f["service_context"] = fsm_json["service_context"]
            if "how_are_you_pending" in fsm_json:
                f["how_are_you_pending"] = bool(fsm_json["how_are_you_pending"])
        return cls(conversation_id=conversation_id, profile=p, discourse=d, fsm=f)

    def has_business_profile(self) -> bool:
        return bool(
            self.profile.get("business_types")
            or self.profile.get("employees")
            or self.profile.get("pain_points")
            or self.profile.get("goals")
        )

    def missing_discovery_slots(self) -> list[str]:
        missing: list[str] = []
        if not self.profile.get("business_types"):
            missing.append("business_type")
        if not self.profile.get("employees") and not self.profile.get("company_size_tier"):
            missing.append("company_size")
        if not self.profile.get("pain_points") and not self.profile.get("goals"):
            missing.append("pain_or_goal")
        if not self.profile.get("budget_raw"):
            missing.append("budget")
        return missing
