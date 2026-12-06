#!/usr/bin/env python3
"""Verify tracked handoff files after cloning; does not run the application."""
from pathlib import Path
import json
root = Path(__file__).resolve().parents[1]
manifest = json.loads((root / "BUNDLE_MANIFEST.json").read_text(encoding="utf-8"))
for entry in manifest["files"]:
    candidate = (root / entry["path"]).resolve()
    if root not in candidate.parents:
        raise SystemExit("Unsafe path in manifest")
    raw = candidate.read_bytes()
    if len(raw) != entry["bytes"]:
        raise SystemExit("Size mismatch: " + entry["path"])
    import zlib
    if format(zlib.crc32(raw) & 0xffffffff, "08x") != entry["crc32"]:
        raise SystemExit("CRC mismatch: " + entry["path"])
    raw.decode("utf-8")
    if entry["path"].endswith(".json"):
        json.loads(raw)
    if entry["path"].startswith(".agents/rules/"):
        text = raw.decode("utf-8")
        if not text.startswith("---\ntrigger: model_decision\n"):
            raise SystemExit("Invalid rule frontmatter")
print("Verified", len(manifest["files"]), "manifested UTF-8 files.")
print("This does not verify a running Ubuntu app or a live provider integration.")
