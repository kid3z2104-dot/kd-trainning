#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT"

# 1. Install required system multimedia libraries (ffmpeg + libheif) idempotently
MISSING_PKGS=()
command -v ffmpeg >/dev/null 2>&1 || MISSING_PKGS+=(ffmpeg)
dpkg -s libheif1 >/dev/null 2>&1 || MISSING_PKGS+=(libheif1)

if [ "${#MISSING_PKGS[@]}" -gt 0 ]; then
  echo "[setup] Installing system packages: ${MISSING_PKGS[*]}"
  sudo DEBIAN_FRONTEND=noninteractive apt-get update -qq
  sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq "${MISSING_PKGS[@]}"
fi

# 2. Create Python virtual environment and install project dependencies
if command -v uv >/dev/null 2>&1; then
  uv venv --allow-existing "$REPO_ROOT/.venv"
  uv pip install --python "$REPO_ROOT/.venv/bin/python" -e "$REPO_ROOT"
else
  [ -d "$REPO_ROOT/.venv" ] || python3 -m venv "$REPO_ROOT/.venv"
  "$REPO_ROOT/.venv/bin/pip" install --quiet --upgrade pip
  "$REPO_ROOT/.venv/bin/pip" install --quiet -e "$REPO_ROOT"
fi

# 3. Ensure local workspace directories exist
mkdir -p "$REPO_ROOT/workspace/raw" \
         "$REPO_ROOT/workspace/processed" \
         "$REPO_ROOT/workspace/thumbs" \
         "$REPO_ROOT/workspace/outputs" \
         "$REPO_ROOT/workspace/exports"

# 4. Persist .venv/bin in ~/.bashrc for non-interactive shells
if [ -f "$HOME/.bashrc" ]; then
  sed -i '/case \$- in/,/esac/d' "$HOME/.bashrc" 2>/dev/null || true
  EXPORT_LINE="export PATH=\"$REPO_ROOT/.venv/bin:\$PATH\""
  grep -qxF "$EXPORT_LINE" "$HOME/.bashrc" || echo "$EXPORT_LINE" >> "$HOME/.bashrc"
fi

# 5. Smoke-test core imports and binaries
"$REPO_ROOT/.venv/bin/python" -c "
import google.genai as genai
import pillow_heif
import fastapi
import imagehash
pillow_heif.register_heif_opener()
print(f'[setup] Verified google-genai {genai.__version__}, pillow-heif, fastapi, imagehash')
"
ffmpeg -version | head -n 1

if command -v gdrive >/dev/null 2>&1; then
  echo "[setup] gdrive CLI detected: $(command -v gdrive)"
fi

echo "[setup] KD Character Studio environment is ready."
