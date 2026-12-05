"""Configuration and workspace paths for KD Character Studio."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

REPO_ROOT = Path(__file__).resolve().parent.parent
load_dotenv(REPO_ROOT / ".env")


@dataclass(frozen=True)
class Settings:
    repo_root: Path = REPO_ROOT
    workspace_dir: Path = REPO_ROOT / "workspace"
    raw_dir: Path = REPO_ROOT / "workspace" / "raw"
    processed_dir: Path = REPO_ROOT / "workspace" / "processed"
    thumbs_dir: Path = REPO_ROOT / "workspace" / "thumbs"
    outputs_dir: Path = REPO_ROOT / "workspace" / "outputs"
    exports_dir: Path = REPO_ROOT / "workspace" / "exports"
    state_file: Path = REPO_ROOT / "workspace" / "state.json"

    drive_root_folder_id: str = os.getenv(
        "DRIVE_ROOT_FOLDER_ID", "1inPbVnMJR-ixEKDTfbJ3xm9F16CyWfkH"
    )
    drive_face_folder_id: str = os.getenv(
        "DRIVE_FACE_FOLDER_ID", "1llLk2nY7DiklyGfVgTTlUZEbxTr7pV1G"
    )
    drive_output_folder_id: str = os.getenv(
        "DRIVE_OUTPUT_FOLDER_ID", "1jQy9I6nw6fvetknR_L2OmwrUUF4tXBnG"
    )

    character_name: str = os.getenv("CHARACTER_NAME", "KD")
    trigger_word: str = os.getenv("TRIGGER_WORD", "kdchar")

    gemini_vision_model: str = os.getenv("GEMINI_VISION_MODEL", "gemini-4-hydrogen")
    gemini_image_model: str = os.getenv("GEMINI_IMAGE_MODEL", "gemini-nano-banana-2.1")

    host: str = os.getenv("HOST", "0.0.0.0")
    port: int = int(os.getenv("PORT", "8000"))

    def ensure_dirs(self) -> None:
        for path in (
            self.workspace_dir,
            self.raw_dir,
            self.processed_dir,
            self.thumbs_dir,
            self.outputs_dir,
            self.exports_dir,
        ):
            path.mkdir(parents=True, exist_ok=True)


settings = Settings()
settings.ensure_dirs()
