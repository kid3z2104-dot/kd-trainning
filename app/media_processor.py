"""Media preprocessing: HEIC/PNG/JPG conversion, MOV/GIF frame extraction, deduplication."""

from __future__ import annotations

import hashlib
import subprocess
from pathlib import Path
from typing import Any, Callable

import imagehash
import pillow_heif
from PIL import Image, ImageOps

from app.config import settings

pillow_heif.register_heif_opener()

IMAGE_EXTENSIONS = {".heic", ".heif", ".jpg", ".jpeg", ".png", ".webp", ".bmp", ".tiff"}
VIDEO_EXTENSIONS = {".mov", ".mp4", ".m4v", ".avi", ".mkv"}
GIF_EXTENSIONS = {".gif"}


def _sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(65536), b""):
            digest.update(chunk)
    return digest.hexdigest()


def _save_normalized_image(img: Image.Image, stem: str) -> dict[str, Any]:
    """Normalize image orientation, color space, max resolution, thumbnail, and perceptual hash."""
    img = ImageOps.exif_transpose(img)
    if img.mode != "RGB":
        img = img.convert("RGB")

    # Cap max edge at 2048px while preserving aspect ratio
    max_edge = 2048
    w, h = img.size
    if max(w, h) > max_edge:
        scale = max_edge / max(w, h)
        img = img.resize((int(w * scale), int(h * scale)), Image.Resampling.LANCZOS)

    processed_name = f"{stem}.jpg"
    processed_path = settings.processed_dir / processed_name
    img.save(processed_path, format="JPEG", quality=93, optimize=True)

    thumb = img.copy()
    thumb.thumbnail((440, 440), Image.Resampling.LANCZOS)
    thumb_name = f"{stem}.jpg"
    thumb_path = settings.thumbs_dir / thumb_name
    thumb.save(thumb_path, format="JPEG", quality=82, optimize=True)

    phash = str(imagehash.phash(img))
    return {
        "processed_file": processed_name,
        "thumb_file": thumb_name,
        "width": img.size[0],
        "height": img.size[1],
        "phash": phash,
    }


def _extract_video_frames(video_path: Path, stem: str, max_frames: int = 3) -> list[dict[str, Any]]:
    """Extract evenly spaced frames from a MOV/MP4 video using ffmpeg."""
    probe = subprocess.run(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            str(video_path),
        ],
        capture_output=True,
        text=True,
        timeout=30,
    )
    try:
        duration = float(probe.stdout.strip())
    except ValueError:
        duration = 2.0

    timestamps = (
        [max(0.1, duration * frac) for frac in (0.2, 0.5, 0.8)][:max_frames]
        if duration > 0.6
        else [0.0]
    )
    results: list[dict[str, Any]] = []
    for idx, ts in enumerate(timestamps, start=1):
        frame_tmp = settings.workspace_dir / f"_tmp_{stem}_f{idx}.jpg"
        cmd = [
            "ffmpeg",
            "-y",
            "-ss",
            f"{ts:.2f}",
            "-i",
            str(video_path),
            "-frames:v",
            "1",
            "-q:v",
            "2",
            str(frame_tmp),
        ]
        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=60)
        if proc.returncode == 0 and frame_tmp.exists():
            try:
                with Image.open(frame_tmp) as img:
                    meta = _save_normalized_image(img, f"{stem}_f{idx}")
                meta["frame_index"] = idx
                meta["timestamp_s"] = round(ts, 2)
                results.append(meta)
            finally:
                frame_tmp.unlink(missing_ok=True)
    return results


def _extract_gif_frames(gif_path: Path, stem: str, max_frames: int = 2) -> list[dict[str, Any]]:
    results: list[dict[str, Any]] = []
    with Image.open(gif_path) as img:
        n_frames = getattr(img, "n_frames", 1)
        indices = sorted({0, n_frames // 2})[:max_frames] if n_frames > 1 else [0]
        for idx_num, frame_idx in enumerate(indices, start=1):
            img.seek(frame_idx)
            meta = _save_normalized_image(img.convert("RGB"), f"{stem}_g{idx_num}")
            meta["frame_index"] = frame_idx
            results.append(meta)
    return results


def process_raw_file(
    raw_path: Path,
    drive_file_id: str,
    source_name: str,
    existing_by_id: dict[str, dict[str, Any]],
) -> list[dict[str, Any]]:
    """Convert a single downloaded raw file into 1+ normalized dataset items."""
    ext = raw_path.suffix.lower()
    sha256 = _sha256_file(raw_path)
    safe_stem = f"{drive_file_id[:12]}"
    created_items: list[dict[str, Any]] = []

    if ext in IMAGE_EXTENSIONS:
        item_id = f"img_{safe_stem}"
        with Image.open(raw_path) as img:
            meta = _save_normalized_image(img, item_id)
        item = _merge_item(
            item_id=item_id,
            drive_file_id=drive_file_id,
            source_name=source_name,
            source_type="image",
            original_ext=ext.lstrip(".").upper(),
            sha256=sha256,
            meta=meta,
            existing=existing_by_id.get(item_id),
        )
        created_items.append(item)

    elif ext in VIDEO_EXTENSIONS:
        frames = _extract_video_frames(raw_path, f"vid_{safe_stem}", max_frames=3)
        for frame_meta in frames:
            item_id = f"vid_{safe_stem}_f{frame_meta['frame_index']}"
            item = _merge_item(
                item_id=item_id,
                drive_file_id=drive_file_id,
                source_name=f"{source_name} (frame {frame_meta['frame_index']} @ {frame_meta['timestamp_s']}s)",
                source_type="video_frame",
                original_ext=ext.lstrip(".").upper(),
                sha256=f"{sha256}_f{frame_meta['frame_index']}",
                meta=frame_meta,
                existing=existing_by_id.get(item_id),
            )
            created_items.append(item)

    elif ext in GIF_EXTENSIONS:
        frames = _extract_gif_frames(raw_path, f"gif_{safe_stem}", max_frames=2)
        for idx, frame_meta in enumerate(frames, start=1):
            item_id = f"gif_{safe_stem}_g{idx}"
            item = _merge_item(
                item_id=item_id,
                drive_file_id=drive_file_id,
                source_name=f"{source_name} (frame {frame_meta['frame_index']})",
                source_type="gif_frame",
                original_ext="GIF",
                sha256=f"{sha256}_g{idx}",
                meta=frame_meta,
                existing=existing_by_id.get(item_id),
            )
            created_items.append(item)

    return created_items


def _merge_item(
    *,
    item_id: str,
    drive_file_id: str,
    source_name: str,
    source_type: str,
    original_ext: str,
    sha256: str,
    meta: dict[str, Any],
    existing: dict[str, Any] | None,
) -> dict[str, Any]:
    prev = existing or {}
    return {
        "id": item_id,
        "drive_file_id": drive_file_id,
        "source_name": source_name,
        "source_type": source_type,
        "original_ext": original_ext,
        "processed_file": meta["processed_file"],
        "thumb_file": meta["thumb_file"],
        "width": meta["width"],
        "height": meta["height"],
        "sha256": sha256,
        "phash": meta["phash"],
        "is_duplicate": False,
        "duplicate_of": None,
        "quality_score": prev.get("quality_score"),
        "angle": prev.get("angle", "unknown"),
        "lighting": prev.get("lighting", "unknown"),
        "expression": prev.get("expression", ""),
        "usability": prev.get("usability", "pending"),
        "caption": prev.get("caption", ""),
        "notes": prev.get("notes", ""),
        "selected_for_reference": prev.get("selected_for_reference", False),
        "selected_for_lora": prev.get("selected_for_lora", True),
    }


def mark_duplicates(
    items: list[dict[str, Any]],
    phash_threshold: int = 6,
    log: Callable[[str], None] | None = None,
) -> tuple[list[dict[str, Any]], int]:
    """Flag exact SHA256 duplicates and near-identical perceptual hash duplicates."""
    seen_sha: dict[str, str] = {}
    kept_phashes: list[tuple[str, imagehash.ImageHash]] = []
    dup_count = 0

    for item in items:
        item["is_duplicate"] = False
        item["duplicate_of"] = None

        sha = item["sha256"]
        if sha in seen_sha:
            item["is_duplicate"] = True
            item["duplicate_of"] = seen_sha[sha]
            item["selected_for_lora"] = False
            item["selected_for_reference"] = False
            dup_count += 1
            continue

        cur_hash = imagehash.hex_to_hash(item["phash"])
        matched_id: str | None = None
        for prev_id, prev_hash in kept_phashes:
            if (cur_hash - prev_hash) <= phash_threshold:
                matched_id = prev_id
                break

        if matched_id:
            item["is_duplicate"] = True
            item["duplicate_of"] = matched_id
            item["selected_for_lora"] = False
            item["selected_for_reference"] = False
            dup_count += 1
        else:
            seen_sha[sha] = item["id"]
            kept_phashes.append((item["id"], cur_hash))

    if log:
        log(f"Deduplication complete: {len(items) - dup_count} unique frames, {dup_count} duplicates flagged.")
    return items, dup_count
