"""Basic smoke tests for KD Character Studio backend modules."""

from __future__ import annotations

import json
import zipfile
from pathlib import Path

from fastapi.testclient import TestClient
from PIL import Image

from app import lora_exporter, media_processor
from app.main import app


def test_health_and_presets() -> None:
    client = TestClient(app)
    resp = client.get("/api/health")
    assert resp.status_code == 200
    assert resp.json()["ok"] is True

    presets = client.get("/api/studio/presets")
    assert presets.status_code == 200
    assert len(presets.json()) >= 4


def test_deduplication_and_lora_export(tmp_path: Path, monkeypatch) -> None:
    from app.config import Settings

    test_settings = Settings(
        workspace_dir=tmp_path,
        raw_dir=tmp_path / "raw",
        processed_dir=tmp_path / "processed",
        thumbs_dir=tmp_path / "thumbs",
        outputs_dir=tmp_path / "outputs",
        exports_dir=tmp_path / "exports",
        state_file=tmp_path / "state.json",
    )
    test_settings.ensure_dirs()
    monkeypatch.setattr(media_processor, "settings", test_settings)
    monkeypatch.setattr(lora_exporter, "settings", test_settings)

    # Create two identical images and one distinct image
    img1 = tmp_path / "a.png"
    img2 = tmp_path / "b.png"
    img3 = tmp_path / "c.png"
    Image.new("RGB", (512, 512), (200, 120, 80)).save(img1)
    Image.new("RGB", (512, 512), (200, 120, 80)).save(img2)
    # Distinct checkerboard pattern so phash differs
    distinct = Image.new("RGB", (512, 512), (20, 40, 200))
    for x in range(0, 512, 64):
        for y in range(0, 512, 64):
            if ((x // 64) + (y // 64)) % 2 == 0:
                distinct.paste((240, 240, 240), (x, y, x + 64, y + 64))
    distinct.save(img3)

    items = []
    items.extend(media_processor.process_raw_file(img1, "file_aaaa11111111", "a.png", {}))
    items.extend(media_processor.process_raw_file(img2, "file_bbbb22222222", "b.png", {}))
    items.extend(media_processor.process_raw_file(img3, "file_cccc33333333", "c.png", {}))

    deduped, dup_count = media_processor.mark_duplicates(items)
    assert dup_count == 1
    assert sum(1 for it in deduped if not it["is_duplicate"]) == 2

    zip_path, count = lora_exporter.build_lora_dataset_zip(
        items=deduped,
        bible={"character_name": "KD", "trigger_word": "kdchar"},
        trigger_word="kdchar",
        resolution=512,
        trainer="flux",
    )
    assert count == 2
    assert zip_path.exists()
    with zipfile.ZipFile(zip_path) as zf:
        names = set(zf.namelist())
        assert "metadata.jsonl" in names
        assert "character_bible.json" in names
        assert "0001_kdchar.jpg" in names
        assert "0001_kdchar.txt" in names

    nb_path = lora_exporter.generate_colab_notebook(
        character_name="KD",
        trigger_word="kdchar",
        dataset_zip_name=zip_path.name,
        trainer="flux",
    )
    nb_data = json.loads(nb_path.read_text(encoding="utf-8"))
    assert nb_data["nbformat"] == 4
    assert len(nb_data["cells"]) >= 5
