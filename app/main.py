"""FastAPI server for KD Character Studio."""

from __future__ import annotations

import io
import uuid
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from PIL import Image
from pydantic import BaseModel, Field

from app import drive_service, gemini_service, lora_exporter, media_processor
from app.config import settings
from app.jobs import jobs
from app.state import store, utc_now

app = FastAPI(title="KD Character Studio", version="0.1.0")

STATIC_DIR = settings.repo_root / "static"
STATIC_DIR.mkdir(parents=True, exist_ok=True)
settings.ensure_dirs()

app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")
app.mount("/media/processed", StaticFiles(directory=str(settings.processed_dir)), name="processed")
app.mount("/media/thumbs", StaticFiles(directory=str(settings.thumbs_dir)), name="thumbs")
app.mount("/media/outputs", StaticFiles(directory=str(settings.outputs_dir)), name="outputs")


class ProjectUpdate(BaseModel):
    character_name: str | None = None
    trigger_word: str | None = None
    drive_root_folder_id: str | None = None
    drive_face_folder_id: str | None = None
    drive_output_folder_id: str | None = None


class ItemUpdate(BaseModel):
    caption: str | None = None
    usability: str | None = None
    notes: str | None = None
    selected_for_reference: bool | None = None
    selected_for_lora: bool | None = None


class BibleUpdate(BaseModel):
    character_name: str | None = None
    trigger_word: str | None = None
    summary: str | None = None
    age_range: str | None = None
    face_structure: str | None = None
    eyes: str | None = None
    hair: str | None = None
    skin_tone: str | None = None
    distinctive_features: str | None = None
    style_vibe: str | None = None
    consistency_prompt: str | None = None
    negative_traits: str | None = None


class GenerateRequest(BaseModel):
    prompt: str = Field(..., min_length=4)
    preset: str = "custom"
    aspect_ratio: str = "3:4"
    image_size: str = "1K"
    model: str = "gemini-nano-banana-2.1"
    reference_ids: list[str] | None = None
    upload_to_drive: bool = True


class ExportLoraRequest(BaseModel):
    trainer: str = "flux"  # flux | sdxl
    resolution: int = 1024
    steps: int = 1000
    trigger_word: str | None = None
    upload_to_drive: bool = True


@app.get("/")
def serve_index() -> FileResponse:
    return FileResponse(STATIC_DIR / "index.html")


@app.get("/api/health")
def health() -> dict[str, Any]:
    return {"ok": True, "service": "kd-character-studio"}


@app.get("/api/status")
def get_status() -> dict[str, Any]:
    project = store.get_project()
    items = store.get_items()
    unique_items = [it for it in items if not it.get("is_duplicate")]
    scored_items = [it for it in unique_items if it.get("quality_score") is not None]
    ref_items = [it for it in items if it.get("selected_for_reference")]
    lora_items = [it for it in unique_items if it.get("selected_for_lora") and it.get("usability") != "reject"]
    drive_auth = drive_service.check_auth()
    bible = store.get_character_bible()
    state = store.get_all()

    return {
        "drive_connected": drive_auth["connected"],
        "gemini_configured": gemini_service.is_configured(),
        "project": project,
        "counts": {
            "total_frames": len(items),
            "unique_frames": len(unique_items),
            "duplicates": len(items) - len(unique_items),
            "analyzed": len(scored_items),
            "selected_references": len(ref_items),
            "lora_ready": len(lora_items),
            "generations": len(state["generations"]),
            "exports": len(state["exports"]),
        },
        "bible_ready": bool(bible.get("summary") or bible.get("consistency_prompt")),
        "models": {
            "vision": settings.gemini_vision_model,
            "image": settings.gemini_image_model,
        },
        "active_jobs": [j for j in jobs.list_jobs() if j["status"] in ("queued", "running")],
    }


@app.get("/api/state")
def get_state() -> dict[str, Any]:
    return store.get_all()


@app.patch("/api/project")
def update_project(body: ProjectUpdate) -> dict[str, Any]:
    updates = {k: v for k, v in body.model_dump().items() if v is not None}
    project = store.update_project(updates)
    if "character_name" in updates or "trigger_word" in updates:
        bible_updates = {k: updates[k] for k in ("character_name", "trigger_word") if k in updates}
        store.update_character_bible(bible_updates)
    return project


@app.get("/api/drive/output")
def list_drive_output() -> dict[str, Any]:
    project = store.get_project()
    output_folder = drive_service.ensure_output_folder(
        project["drive_root_folder_id"], project.get("drive_output_folder_id")
    )
    if output_folder["id"] != project.get("drive_output_folder_id"):
        store.update_project({"drive_output_folder_id": output_folder["id"]})
    files = drive_service.list_folder(output_folder["id"], max_items=100)
    enriched = [
        {
            **f,
            "url": f"https://drive.google.com/file/d/{f['id']}/view"
            if f.get("mimeType") != "application/vnd.google-apps.folder"
            else f"https://drive.google.com/drive/folders/{f['id']}",
        }
        for f in files
    ]
    return {"folder": output_folder, "files": enriched}


@app.post("/api/drive/sync")
def sync_drive_face() -> dict[str, Any]:
    """Sync all media from Google Drive `face/`, convert HEIC/MOV/GIF, and deduplicate."""

    def task(update: Any) -> dict[str, Any]:
        project = store.get_project()
        face_id = project["drive_face_folder_id"]
        root_id = project["drive_root_folder_id"]

        update("Verifying Google Drive output/ folder...", 2, 100)
        output_folder = drive_service.ensure_output_folder(root_id, project.get("drive_output_folder_id"))
        store.update_project({"drive_output_folder_id": output_folder["id"]})

        update(f"Listing files in Drive face/ folder ({face_id})...", 5, 100)
        drive_files = drive_service.list_folder(face_id, max_items=250)
        media_files = [
            f
            for f in drive_files
            if f.get("mimeType") != "application/vnd.google-apps.folder"
        ]
        total = max(len(media_files), 1)
        update(f"Found {len(media_files)} files in Drive face/. Starting download & conversion...", 8, 100)

        existing_by_id = {it["id"]: it for it in store.get_items()}
        all_items: list[dict[str, Any]] = []
        skipped: list[str] = []

        for idx, df in enumerate(media_files, start=1):
            fid = df["id"]
            name = df["name"]
            ext = Path(name).suffix.lower()
            pct = 8 + int((idx / total) * 84)

            if ext not in (
                media_processor.IMAGE_EXTENSIONS
                | media_processor.VIDEO_EXTENSIONS
                | media_processor.GIF_EXTENSIONS
            ):
                skipped.append(name)
                continue

            raw_target = settings.raw_dir / f"{fid[:12]}{ext}"
            if not raw_target.exists():
                update(f"[{idx}/{len(media_files)}] Downloading {name}...", pct, 100)
                drive_service.download_file(fid, raw_target)
            else:
                update(f"[{idx}/{len(media_files)}] Processing cached {name}...", pct, 100)

            try:
                produced = media_processor.process_raw_file(raw_target, fid, name, existing_by_id)
                all_items.extend(produced)
            except Exception as exc:
                update(f"Warning: could not process {name}: {exc}", pct, 100)
                skipped.append(f"{name} ({exc})")

        update("Running perceptual hash deduplication...", 95, 100)
        deduped, dup_count = media_processor.mark_duplicates(all_items, log=lambda m: update(m, 97, 100))

        # Auto-select initial references if none selected yet
        if not any(it.get("selected_for_reference") for it in deduped):
            for it in [x for x in deduped if not x["is_duplicate"]][:8]:
                it["selected_for_reference"] = True

        store.set_items(deduped)
        store.update_project({"last_synced_at": utc_now()})
        update(
            f"Sync complete: {len(deduped)} frames ({len(deduped) - dup_count} unique, {dup_count} duplicates).",
            100,
            100,
        )
        return {
            "drive_files": len(media_files),
            "total_frames": len(deduped),
            "unique_frames": len(deduped) - dup_count,
            "duplicates": dup_count,
            "skipped": skipped,
            "output_folder": output_folder,
        }

    return jobs.start_job("drive_sync", "Sync & Preprocess Drive face/", task)


@app.post("/api/dataset/analyze")
def analyze_dataset(force: bool = False) -> dict[str, Any]:
    """Analyze unique dataset frames with Gemini 4 Hydrogen, auto-caption, pick best refs & Character Bible."""
    if not gemini_service.is_configured():
        raise HTTPException(status_code=400, detail="GEMINI_API_KEY is not configured.")

    def task(update: Any) -> dict[str, Any]:
        project = store.get_project()
        items = store.get_items()
        if not items:
            raise RuntimeError("No synced images found. Run Drive Sync first.")

        targets = [
            it
            for it in items
            if not it.get("is_duplicate") and (force or it.get("quality_score") is None)
        ]
        if targets:
            update(f"Scoring & captioning {len(targets)} unique images via Gemini 4 Hydrogen...", 10, 100)
            analyses = gemini_service.analyze_face_batch(
                targets,
                trigger_word=project["trigger_word"],
                character_name=project["character_name"],
                log=lambda m: update(m, 45, 100),
            )
            for it in items:
                if it["id"] in analyses:
                    entry = analyses[it["id"]]
                    it["quality_score"] = entry["quality_score"]
                    it["angle"] = entry["angle"]
                    it["lighting"] = entry["lighting"]
                    it["expression"] = entry["expression"]
                    it["usability"] = entry["usability"]
                    it["caption"] = entry["caption"]
                    it["notes"] = entry["notes"]
                    it["selected_for_lora"] = entry["usability"] != "reject"

        update("Selecting optimal diverse multi-angle reference pack (up to 12 images)...", 75, 100)
        best_ids = set(gemini_service.auto_select_best_references(items, max_refs=12))
        for it in items:
            it["selected_for_reference"] = it["id"] in best_ids
        store.set_items(items)

        update("Synthesizing Character Bible from curated reference portraits...", 85, 100)
        ref_items = [it for it in items if it["id"] in best_ids]
        bible = gemini_service.synthesize_character_bible(
            ref_items,
            trigger_word=project["trigger_word"],
            character_name=project["character_name"],
        )
        store.update_character_bible(bible)
        store.update_project({"last_analyzed_at": utc_now()})
        update(f"Analysis complete! {len(best_ids)} prime references pinned & Character Bible ready.", 100, 100)
        return {"analyzed": len(targets), "selected_references": len(best_ids), "bible": bible}

    return jobs.start_job("analyze", "AI Quality Scoring, Captioning & Character Bible", task)


@app.post("/api/dataset/auto-select")
def auto_select_references(max_refs: int = 12) -> dict[str, Any]:
    items = store.get_items()
    best_ids = set(gemini_service.auto_select_best_references(items, max_refs=min(max_refs, 14)))
    for it in items:
        it["selected_for_reference"] = it["id"] in best_ids
    store.set_items(items)
    return {"selected_ids": sorted(best_ids), "count": len(best_ids)}


@app.patch("/api/dataset/items/{item_id}")
def patch_dataset_item(item_id: str, body: ItemUpdate) -> dict[str, Any]:
    updates = {k: v for k, v in body.model_dump().items() if v is not None}
    try:
        updated = store.update_item(item_id, updates)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    if not updated:
        raise HTTPException(status_code=404, detail="Item not found")
    return updated


@app.put("/api/bible")
def save_bible(body: BibleUpdate) -> dict[str, Any]:
    updates = {k: v for k, v in body.model_dump().items() if v is not None}
    return store.update_character_bible(updates)


@app.post("/api/bible/synthesize")
def resynthesize_bible() -> dict[str, Any]:
    if not gemini_service.is_configured():
        raise HTTPException(status_code=400, detail="GEMINI_API_KEY is not configured.")

    def task(update: Any) -> dict[str, Any]:
        project = store.get_project()
        items = store.get_items()
        refs = [it for it in items if it.get("selected_for_reference")]
        if not refs:
            refs = [it for it in items if not it.get("is_duplicate")][:8]
        update(f"Synthesizing Character Bible from {len(refs)} pinned references...", 30, 100)
        bible = gemini_service.synthesize_character_bible(
            refs,
            trigger_word=project["trigger_word"],
            character_name=project["character_name"],
        )
        saved = store.update_character_bible(bible)
        update("Character Bible updated.", 100, 100)
        return saved

    return jobs.start_job("bible", "Synthesize Character Bible", task)


@app.get("/api/studio/presets")
def get_studio_presets() -> list[dict[str, str]]:
    return gemini_service.STUDIO_PRESETS


@app.post("/api/studio/generate")
def generate_studio_asset(body: GenerateRequest) -> dict[str, Any]:
    if not gemini_service.is_configured():
        raise HTTPException(status_code=400, detail="GEMINI_API_KEY is not configured.")

    def task(update: Any) -> dict[str, Any]:
        items = store.get_items()
        bible = store.get_character_bible()
        project = store.get_project()

        if body.reference_ids:
            ref_set = set(body.reference_ids)
            refs = [it for it in items if it["id"] in ref_set]
        else:
            refs = [it for it in items if it.get("selected_for_reference")]
        if not refs:
            raise RuntimeError("No reference images selected. Pin 1-14 images in Face Dataset first.")

        update(
            f"Generating {body.aspect_ratio} ({body.image_size}) asset with {body.model} using {len(refs)} face references...",
            25,
            100,
        )
        png_bytes = gemini_service.generate_character_image(
            prompt=body.prompt,
            reference_items=refs,
            bible=bible,
            aspect_ratio=body.aspect_ratio,
            image_size=body.image_size,
            model=body.model,
        )

        gen_id = uuid.uuid4().hex[:10]
        safe_preset = "".join(c for c in body.preset if c.isalnum() or c in ("_", "-")) or "custom"
        filename = f"{project['trigger_word']}_{safe_preset}_{gen_id}.png"
        out_path = settings.outputs_dir / filename
        out_path.write_bytes(png_bytes)

        thumb_name = f"thumb_{gen_id}.jpg"
        with Image.open(io.BytesIO(png_bytes)) as img:
            if img.mode != "RGB":
                img = img.convert("RGB")
            img.thumbnail((640, 640), Image.Resampling.LANCZOS)
            img.save(settings.outputs_dir / thumb_name, format="JPEG", quality=86, optimize=True)

        drive_file_id = None
        drive_url = None
        if body.upload_to_drive:
            update("Uploading generated image to Google Drive output/ folder...", 80, 100)
            output_folder = drive_service.ensure_output_folder(
                project["drive_root_folder_id"], project.get("drive_output_folder_id")
            )
            uploaded = drive_service.upload_file(out_path, output_folder["id"], mime_type="image/png")
            drive_file_id = uploaded["id"]
            drive_url = uploaded["url"]

        record = {
            "id": gen_id,
            "preset": body.preset,
            "prompt": body.prompt,
            "model": body.model,
            "aspect_ratio": body.aspect_ratio,
            "image_size": body.image_size,
            "reference_ids": [r["id"] for r in refs[:14]],
            "filename": filename,
            "thumb_filename": thumb_name,
            "drive_file_id": drive_file_id,
            "drive_url": drive_url,
            "created_at": utc_now(),
        }
        store.add_generation(record)
        update(f"Generation complete: {filename}", 100, 100)
        return record

    return jobs.start_job("generate", f"Generate Studio Asset ({body.preset})", task)


@app.post("/api/studio/generations/{gen_id}/upload")
def upload_generation_to_drive(gen_id: str) -> dict[str, Any]:
    state = store.get_all()
    gen = next((g for g in state["generations"] if g["id"] == gen_id), None)
    if not gen:
        raise HTTPException(status_code=404, detail="Generation not found")

    out_path = settings.outputs_dir / gen["filename"]
    if not out_path.exists():
        raise HTTPException(status_code=404, detail="Generated file missing on disk")

    project = store.get_project()
    output_folder = drive_service.ensure_output_folder(
        project["drive_root_folder_id"], project.get("drive_output_folder_id")
    )
    uploaded = drive_service.upload_file(out_path, output_folder["id"], mime_type="image/png")
    updated = store.update_generation(
        gen_id, {"drive_file_id": uploaded["id"], "drive_url": uploaded["url"]}
    )
    return updated or gen


@app.delete("/api/studio/generations/{gen_id}")
def delete_generation(gen_id: str) -> dict[str, Any]:
    state = store.get_all()
    gen = next((g for g in state["generations"] if g["id"] == gen_id), None)
    if not gen:
        raise HTTPException(status_code=404, detail="Generation not found")
    (settings.outputs_dir / gen["filename"]).unlink(missing_ok=True)
    if gen.get("thumb_filename"):
        (settings.outputs_dir / gen["thumb_filename"]).unlink(missing_ok=True)
    store.delete_generation(gen_id)
    return {"deleted": gen_id}


@app.post("/api/export/lora")
def export_lora_bundle(body: ExportLoraRequest) -> dict[str, Any]:
    """Package captioned LoRA training ZIP + Colab notebook and optionally upload to Drive output/."""

    def task(update: Any) -> dict[str, Any]:
        project = store.get_project()
        items = store.get_items()
        bible = store.get_character_bible()
        trigger = body.trigger_word or project["trigger_word"]

        update(f"Packaging {body.trainer.upper()} LoRA dataset at {body.resolution}px...", 25, 100)
        zip_path, count = lora_exporter.build_lora_dataset_zip(
            items=items,
            bible=bible,
            trigger_word=trigger,
            resolution=body.resolution,
            trainer=body.trainer,
        )

        update(f"Generating Google Colab notebook for {count} captioned images...", 55, 100)
        nb_path = lora_exporter.generate_colab_notebook(
            character_name=project["character_name"],
            trigger_word=trigger,
            dataset_zip_name=zip_path.name,
            trainer=body.trainer,
            resolution=body.resolution,
            steps=body.steps,
        )

        drive_zip = None
        drive_nb = None
        if body.upload_to_drive:
            output_folder = drive_service.ensure_output_folder(
                project["drive_root_folder_id"], project.get("drive_output_folder_id")
            )
            update(f"Uploading {zip_path.name} to Google Drive output/...", 72, 100)
            drive_zip = drive_service.upload_file(zip_path, output_folder["id"], mime_type="application/zip")
            update(f"Uploading {nb_path.name} to Google Drive output/...", 90, 100)
            drive_nb = drive_service.upload_file(
                nb_path,
                output_folder["id"],
                mime_type="application/vnd.google.colaboratory",
            )

        record = {
            "id": uuid.uuid4().hex[:10],
            "trainer": body.trainer,
            "resolution": body.resolution,
            "steps": body.steps,
            "trigger_word": trigger,
            "image_count": count,
            "zip_filename": zip_path.name,
            "notebook_filename": nb_path.name,
            "drive_zip_id": drive_zip["id"] if drive_zip else None,
            "drive_zip_url": drive_zip["url"] if drive_zip else None,
            "drive_notebook_id": drive_nb["id"] if drive_nb else None,
            "drive_notebook_url": drive_nb["url"] if drive_nb else None,
            "created_at": utc_now(),
        }
        store.add_export(record)
        update(f"LoRA export complete ({count} images + Colab notebook).", 100, 100)
        return record

    return jobs.start_job("export_lora", f"Export {body.trainer.upper()} LoRA Pack & Colab Notebook", task)


@app.get("/api/exports/{filename}")
def download_export(filename: str) -> FileResponse:
    safe_name = Path(filename).name
    target = settings.exports_dir / safe_name
    if not target.exists():
        raise HTTPException(status_code=404, detail="Export file not found")
    return FileResponse(target, filename=safe_name)


@app.get("/api/jobs")
def list_jobs() -> list[dict[str, Any]]:
    return jobs.list_jobs()


@app.get("/api/jobs/{job_id}")
def get_job(job_id: str) -> dict[str, Any]:
    job = jobs.get_job(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    return job
