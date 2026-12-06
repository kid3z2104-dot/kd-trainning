#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR"

echo "=========================================="
echo "  KD Character Studio - Installer (Unix)  "
echo "=========================================="

if ! command -v python3 >/dev/null 2>&1; then
  echo "[ERROR] python3 not found. Please install Python 3.11+ first."
  exit 1
fi

if [ ! -f ".env" ] && [ -f ".env.example" ]; then
  cp .env.example .env
  echo "[INFO] Created .env from .env.example (edit .env to set GEMINI_API_KEY / GOOGLE_API_KEY)."
fi

if command -v uv >/dev/null 2>&1; then
  uv venv --allow-existing .venv
  uv pip install --python .venv/bin/python -e .
else
  [ -d ".venv" ] || python3 -m venv .venv
  .venv/bin/python -m pip install --upgrade pip --quiet
  .venv/bin/python -m pip install -e . --quiet
fi

mkdir -p workspace/raw workspace/processed workspace/thumbs workspace/outputs workspace/exports

echo ""
echo "[OK] Installation complete!"
echo "[OK] Starting KD Character Studio Dashboard at http://127.0.0.1:8000"
echo "     Press Ctrl+C to stop."
echo ""

(sleep 2 && (command -v xdg-open >/dev/null 2>&1 && xdg-open http://127.0.0.1:8000 || command -v open >/dev/null 2>&1 && open http://127.0.0.1:8000 || true)) &

exec .venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8000
