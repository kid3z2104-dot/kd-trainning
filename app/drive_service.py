"""Google Drive integration via the pre-authenticated `gdrive` CLI."""

from __future__ import annotations

import json
import re
import subprocess
from pathlib import Path
from typing import Any


class DriveError(RuntimeError):
    """Raised when a gdrive CLI command fails."""


def _run_gdrive(args: list[str], timeout: int = 120) -> str:
    cmd = ["gdrive", *args]
    proc = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout)
    if proc.returncode != 0:
        detail = (proc.stderr or proc.stdout).strip()
        raise DriveError(f"gdrive {' '.join(args)} failed: {detail}")
    return (proc.stdout or proc.stderr).strip()


def check_auth() -> dict[str, Any]:
    try:
        proc = subprocess.run(
            ["gdrive", "auth", "status"], capture_output=True, text=True, timeout=20
        )
        combined = f"{proc.stdout}\n{proc.stderr}".strip()
        logged_in = proc.returncode == 0 and "Logged in" in combined
        return {"connected": logged_in, "raw": combined}
    except Exception as exc:
        return {"connected": False, "raw": str(exc)}


def get_folder_info(folder_id: str) -> dict[str, Any]:
    out = _run_gdrive(["readonly", "info", folder_id, "--json"], timeout=30)
    try:
        return json.loads(out)
    except json.JSONDecodeError:
        info: dict[str, Any] = {"id": folder_id}
        for line in out.splitlines():
            if ":" in line:
                k, v = line.split(":", 1)
                info[k.strip().lower()] = v.strip()
        return info


def list_folder(folder_id: str, max_items: int = 200) -> list[dict[str, Any]]:
    args = ["readonly", "ls", folder_id, "--json"]
    if max_items > 0:
        args.extend(["--max", str(max_items)])
    out = _run_gdrive(args, timeout=60)
    if not out:
        return []
    parsed = json.loads(out)
    return parsed if isinstance(parsed, list) else []


def ensure_output_folder(root_folder_id: str, known_output_id: str | None = None) -> dict[str, str]:
    """Return existing `output` folder under root_folder_id, or create it."""
    if known_output_id:
        try:
            info = get_folder_info(known_output_id)
            if info.get("id") and not info.get("trashed"):
                return {
                    "id": info["id"],
                    "name": info.get("name", "output"),
                    "url": f"https://drive.google.com/drive/folders/{info['id']}",
                }
        except Exception:
            pass

    children = list_folder(root_folder_id, max_items=100)
    for child in children:
        if (
            child.get("mimeType") == "application/vnd.google-apps.folder"
            and child.get("name", "").strip().lower() == "output"
        ):
            fid = child["id"]
            return {
                "id": fid,
                "name": child["name"],
                "url": f"https://drive.google.com/drive/folders/{fid}",
            }

    out = _run_gdrive(["mutate", "mkdir", "output", "--parent", root_folder_id, "--json"], timeout=30)
    fid = _extract_id(out)
    return {
        "id": fid,
        "name": "output",
        "url": f"https://drive.google.com/drive/folders/{fid}",
    }


def download_file(file_id: str, out_path: Path) -> Path:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    _run_gdrive(["readonly", "download", file_id, "--out", str(out_path)], timeout=180)
    return out_path


def upload_file(local_path: Path, parent_id: str, mime_type: str | None = None) -> dict[str, str]:
    args = ["mutate", "upload", str(local_path), "--parent", parent_id, "--json"]
    if mime_type:
        args.extend(["--mime-type", mime_type])
    out = _run_gdrive(args, timeout=180)
    fid = _extract_id(out)
    return {
        "id": fid,
        "name": local_path.name,
        "url": f"https://drive.google.com/file/d/{fid}/view",
    }


def _extract_id(output: str) -> str:
    try:
        data = json.loads(output)
        if isinstance(data, dict) and data.get("id"):
            return str(data["id"])
    except json.JSONDecodeError:
        pass
    match = re.search(r"ID:\s*([A-Za-z0-9_-]+)", output)
    if match:
        return match.group(1)
    raise DriveError(f"Could not parse Drive file ID from output: {output}")
