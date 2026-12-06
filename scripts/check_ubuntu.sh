#!/usr/bin/env bash
set -euo pipefail
echo "Non-mutating prerequisite report"
if [[ -r /etc/os-release ]]; then
  . /etc/os-release
  echo "OS: $PRETTY_NAME"
else
  echo "OS information unavailable"
fi
for command_name in git node npm docker python3; do
  if command -v "$command_name" >/dev/null 2>&1; then
    "$command_name" --version
  else
    echo "$command_name: not installed"
  fi
done
if command -v docker >/dev/null 2>&1; then
  docker compose version || true
fi
echo "No packages installed; no secrets read; no paid AI calls made."
