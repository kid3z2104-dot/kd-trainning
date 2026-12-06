"""Thread-safe JSON persistence for KD Character Studio project state."""

from __future__ import annotations

import json
import threading
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from app.config import settings


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _default_state() -> dict[str, Any]:
    return {
        "project": {
            "character_name": settings.character_name,
            "trigger_word": settings.trigger_word,
            "drive_root_folder_id": settings.drive_root_folder_id,
            "drive_face_folder_id": settings.drive_face_folder_id,
            "drive_output_folder_id": settings.drive_output_folder_id,
            "last_synced_at": None,
            "last_analyzed_at": None,
        },
        "items": [],
        "character_bible": {
            "character_name": settings.character_name,
            "trigger_word": settings.trigger_word,
            "summary": "",
            "age_range": "",
            "face_structure": "",
            "eyes": "",
            "hair": "",
            "skin_tone": "",
            "distinctive_features": "",
            "style_vibe": "",
            "consistency_prompt": "",
            "negative_traits": "distorted face, altered identity, plastic skin, extra limbs, blurry face",
            "updated_at": None,
        },
        "generations": [],
        "exports": [],
    }


class StateStore:
    def __init__(self, path: Path) -> None:
        self._path = path
        self._lock = threading.RLock()
        self._state: dict[str, Any] = self._load()

    def _load(self) -> dict[str, Any]:
        if self._path.exists():
            try:
                data = json.loads(self._path.read_text(encoding="utf-8"))
                base = _default_state()
                for key in base:
                    if key not in data:
                        data[key] = base[key]
                for key, val in base["project"].items():
                    data["project"].setdefault(key, val)
                for key, val in base["character_bible"].items():
                    data["character_bible"].setdefault(key, val)
                return data
            except Exception:
                pass
        return _default_state()

    def _save(self) -> None:
        self._path.parent.mkdir(parents=True, exist_ok=True)
        tmp = self._path.with_suffix(".tmp")
        tmp.write_text(json.dumps(self._state, indent=2, ensure_ascii=False), encoding="utf-8")
        tmp.replace(self._path)

    def get_all(self) -> dict[str, Any]:
        with self._lock:
            return json.loads(json.dumps(self._state))

    def get_project(self) -> dict[str, Any]:
        with self._lock:
            return dict(self._state["project"])

    def update_project(self, updates: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            self._state["project"].update(updates)
            self._save()
            return dict(self._state["project"])

    def get_items(self) -> list[dict[str, Any]]:
        with self._lock:
            return json.loads(json.dumps(self._state["items"]))

    def set_items(self, items: list[dict[str, Any]]) -> None:
        with self._lock:
            self._state["items"] = items
            self._save()

    def update_item(self, item_id: str, updates: dict[str, Any]) -> dict[str, Any] | None:
        with self._lock:
            if updates.get("selected_for_reference") is True:
                selected_count = sum(
                    1
                    for it in self._state["items"]
                    if it.get("selected_for_reference") and it["id"] != item_id
                )
                if selected_count >= 14:
                    raise ValueError("Maximum 14 reference images allowed for Nano Banana 2.1.")
            for item in self._state["items"]:
                if item["id"] == item_id:
                    item.update(updates)
                    self._save()
                    return dict(item)
            return None

    def get_character_bible(self) -> dict[str, Any]:
        with self._lock:
            return dict(self._state["character_bible"])

    def update_character_bible(self, updates: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            self._state["character_bible"].update(updates)
            self._state["character_bible"]["updated_at"] = utc_now()
            if "character_name" in updates:
                self._state["project"]["character_name"] = updates["character_name"]
            if "trigger_word" in updates:
                self._state["project"]["trigger_word"] = updates["trigger_word"]
            self._save()
            return dict(self._state["character_bible"])

    def add_generation(self, record: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            self._state["generations"].insert(0, record)
            self._save()
            return dict(record)

    def update_generation(self, gen_id: str, updates: dict[str, Any]) -> dict[str, Any] | None:
        with self._lock:
            for gen in self._state["generations"]:
                if gen["id"] == gen_id:
                    gen.update(updates)
                    self._save()
                    return dict(gen)
            return None

    def delete_generation(self, gen_id: str) -> bool:
        with self._lock:
            before = len(self._state["generations"])
            self._state["generations"] = [g for g in self._state["generations"] if g["id"] != gen_id]
            if len(self._state["generations"]) != before:
                self._save()
                return True
            return False

    def add_export(self, record: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            self._state["exports"].insert(0, record)
            self._save()
            return dict(record)


store = StateStore(settings.state_file)
