#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
APP_DIR="$REPO_ROOT/aistudio-app"
OUT_DIR="$REPO_ROOT/workspace/exports"
OUT_ZIP="$OUT_DIR/kd-character-studio-aistudio.zip"

mkdir -p "$OUT_DIR"
rm -f "$OUT_ZIP"

python3 - "$APP_DIR" "$OUT_ZIP" <<'PY'
import sys, zipfile
from pathlib import Path

app_dir = Path(sys.argv[1])
out_zip = Path(sys.argv[2])
skip_dirs = {"node_modules", "dist", ".git"}
skip_files = {".env", ".env.local", ".DS_Store"}

count = 0
with zipfile.ZipFile(out_zip, "w", compression=zipfile.ZIP_DEFLATED) as zf:
    for path in sorted(app_dir.rglob("*")):
        if path.is_dir():
            continue
        rel = path.relative_to(app_dir)
        if any(part in skip_dirs for part in rel.parts) or path.name in skip_files:
            continue
        zf.write(path, arcname=str(rel))
        count += 1

print(f"Packaged {count} files -> {out_zip} ({out_zip.stat().st_size} bytes)")
PY
