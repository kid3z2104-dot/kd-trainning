#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
OUT_DIR="$REPO_ROOT/workspace/exports"
OUT_ZIP="$OUT_DIR/KD-Character-Studio-Install-Pack.zip"

mkdir -p "$OUT_DIR"
rm -f "$OUT_ZIP"

python3 - "$REPO_ROOT" "$OUT_ZIP" <<'PY'
import sys, zipfile
from pathlib import Path

repo_root = Path(sys.argv[1])
out_zip = Path(sys.argv[2])

skip_dirs = {
    ".git",
    ".venv",
    "venv",
    "__pycache__",
    ".pytest_cache",
    "node_modules",
    "dist",
    "workspace",
    ".vite",
}
skip_files = {".env", ".env.local", ".DS_Store"}

count = 0
with zipfile.ZipFile(out_zip, "w", compression=zipfile.ZIP_DEFLATED) as zf:
    for path in sorted(repo_root.rglob("*")):
        if path.is_dir():
            continue
        rel = path.relative_to(repo_root)
        if any(part in skip_dirs for part in rel.parts) or path.name in skip_files:
            continue
        if path.suffix in {".pyc", ".pyo", ".log"} or any(p.endswith(".egg-info") for p in rel.parts):
            continue
        zf.write(path, arcname=f"KD-Character-Studio/{rel}")
        count += 1

print(f"Packaged {count} files -> {out_zip} ({out_zip.stat().st_size} bytes)")
PY
