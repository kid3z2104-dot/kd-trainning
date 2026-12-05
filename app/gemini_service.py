"""Gemini API services: face quality scoring, auto-captioning, Character Bible, Nano Banana 2.1 generation."""

from __future__ import annotations

import base64
import io
import json
import os
from pathlib import Path
from typing import Any, Callable

from google import genai
from PIL import Image

from app.config import settings

STUDIO_PRESETS: list[dict[str, str]] = [
    {
        "id": "turnaround_sheet",
        "name": "4-Angle Character Turnaround",
        "aspect_ratio": "16:9",
        "prompt": (
            "Professional character reference turnaround sheet showing the exact same person from "
            "four clean angles side-by-side: front-facing neutral portrait, left three-quarter view, "
            "right three-quarter view, and clean side profile. Consistent neutral studio backdrop, "
            "soft diffused 5600K studio lighting, crisp editorial photography, wearing a simple matte "
            "charcoal crewneck t-shirt, identical facial features, hair, and proportions across all four panels."
        ),
    },
    {
        "id": "expression_grid",
        "name": "6-Expression Contact Sheet",
        "aspect_ratio": "3:2",
        "prompt": (
            "Clean 3x2 studio expression reference contact sheet of the exact same person: "
            "(1) calm neutral gaze, (2) warm genuine smile, (3) subtle confident smirk, "
            "(4) thoughtful focused look, (5) candid joyful laugh, (6) intense cinematic look. "
            "Matching soft grey seamless studio background, 85mm portrait lens, consistent skin texture and hairstyle."
        ),
    },
    {
        "id": "editorial_portrait",
        "name": "Editorial Studio Portrait",
        "aspect_ratio": "3:4",
        "prompt": (
            "High-end editorial portrait photograph of this exact person shot on medium-format camera "
            "with an 85mm f/2 lens. Soft Rembrandt window lighting, warm neutral plaster backdrop, "
            "natural skin texture with fine detail, tailored minimalist dark blazer over a crisp tee, "
            "authentic gaze directly into camera, magazine cover quality."
        ),
    },
    {
        "id": "golden_hour_lifestyle",
        "name": "Golden Hour Street Style",
        "aspect_ratio": "4:5",
        "prompt": (
            "Candid natural lifestyle portrait of this exact person standing on a sunlit city boulevard "
            "during golden hour. Soft warm rim light catching the hair, shallow depth of field with "
            "creamy urban bokeh, relaxed posture, contemporary smart-casual streetwear, 50mm film photography aesthetic."
        ),
    },
    {
        "id": "cinematic_frame",
        "name": "Cinematic Film Still",
        "aspect_ratio": "16:9",
        "prompt": (
            "Anamorphic 35mm cinematic film still featuring this exact person seated by a rain-dappled "
            "cafe window at dusk. Warm tungsten interior light contrasting with cool twilight blue outside, "
            "subtle film grain, expressive natural lighting, movie production still."
        ),
    },
]


def _resolve_api_key() -> str | None:
    return os.getenv("GOOGLE_API_KEY") or os.getenv("GEMINI_API_KEY")


def is_configured() -> bool:
    return bool(_resolve_api_key())


def _get_client() -> genai.Client:
    api_key = _resolve_api_key()
    if not api_key:
        raise RuntimeError("GOOGLE_API_KEY or GEMINI_API_KEY is not set in the environment.")
    return genai.Client(api_key=api_key)


def _encode_image_for_api(path: Path, max_edge: int = 1024, quality: int = 88) -> tuple[str, str]:
    with Image.open(path) as img:
        if img.mode != "RGB":
            img = img.convert("RGB")
        w, h = img.size
        if max(w, h) > max_edge:
            scale = max_edge / max(w, h)
            img = img.resize((int(w * scale), int(h * scale)), Image.Resampling.LANCZOS)
        buf = io.BytesIO()
        img.save(buf, format="JPEG", quality=quality, optimize=True)
        return base64.b64encode(buf.getvalue()).decode("utf-8"), "image/jpeg"


def analyze_face_batch(
    items: list[dict[str, Any]],
    trigger_word: str,
    character_name: str,
    log: Callable[[str], None] | None = None,
) -> dict[str, dict[str, Any]]:
    """Use Gemini 4 Hydrogen to score face usability, tag angle/lighting, and write LoRA captions."""
    client = _get_client()
    results: dict[str, dict[str, Any]] = {}
    batch_size = 6

    schema = {
        "type": "object",
        "properties": {
            "analyses": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {
                        "id": {"type": "string"},
                        "quality_score": {"type": "integer"},
                        "angle": {
                            "type": "string",
                            "enum": ["front", "three-quarter", "profile", "back", "other"],
                        },
                        "lighting": {
                            "type": "string",
                            "enum": ["studio", "natural", "low-light", "harsh", "mixed"],
                        },
                        "expression": {"type": "string"},
                        "usability": {"type": "string", "enum": ["keep", "review", "reject"]},
                        "caption": {"type": "string"},
                        "notes": {"type": "string"},
                    },
                    "required": [
                        "id",
                        "quality_score",
                        "angle",
                        "lighting",
                        "expression",
                        "usability",
                        "caption",
                        "notes",
                    ],
                },
            }
        },
        "required": ["analyses"],
    }

    for start in range(0, len(items), batch_size):
        batch = items[start : start + batch_size]
        if log:
            log(f"Analyzing images {start + 1}-{start + len(batch)} of {len(items)} with {settings.gemini_vision_model}...")

        content: list[dict[str, Any]] = [
            {
                "type": "text",
                "text": (
                    f"You are a senior AI character dataset curator evaluating reference photos for "
                    f"character '{character_name}' (LoRA trigger word: '{trigger_word}').\n"
                    "For EACH image below, return an entry in `analyses` matching its exact `id`:\n"
                    "- `quality_score`: 0-100 rating of face clarity, focus sharpness, lighting, unobstructed facial features, and identity consistency value.\n"
                    "- `angle`: head/face camera angle (front, three-quarter, profile, back, other).\n"
                    "- `lighting`: studio, natural, low-light, harsh, or mixed.\n"
                    "- `expression`: short phrase (e.g. 'neutral gaze', 'warm smile').\n"
                    "- `usability`: 'keep' (score >= 70, clear face), 'review' (45-69 or partial occlusion/stylized render), 'reject' (< 45, blurry, no clear face, or heavy obstruction).\n"
                    f"- `caption`: concise, accurate LoRA training caption starting with '{trigger_word}, ' describing framing, pose, expression, clothing, lighting, and background (do NOT describe permanent facial identity traits that the trigger word should learn).\n"
                    "- `notes`: brief 1-sentence curator note (e.g. 'Crisp front portrait, ideal primary ref' or '3D render style, exclude from photoreal LoRA')."
                ),
            }
        ]

        for item in batch:
            img_path = settings.processed_dir / item["processed_file"]
            if not img_path.exists():
                continue
            b64, mime = _encode_image_for_api(img_path, max_edge=768, quality=84)
            content.append({"type": "text", "text": f"Image ID: {item['id']} | File: {item['source_name']}"})
            content.append({"type": "image", "data": b64, "mime_type": mime})

        interaction = client.interactions.create(
            model=settings.gemini_vision_model,
            input=content,
            response_format={
                "type": "text",
                "mime_type": "application/json",
                "schema": schema,
            },
        )
        raw_text = interaction.output_text or "{}"
        parsed = json.loads(raw_text)
        for entry in parsed.get("analyses", []):
            item_id = entry.get("id")
            if item_id:
                results[item_id] = entry

    return results


def auto_select_best_references(items: list[dict[str, Any]], max_refs: int = 12) -> list[str]:
    """Select up to `max_refs` diverse, high-scoring non-duplicate face references across angles."""
    eligible = [
        it
        for it in items
        if not it.get("is_duplicate")
        and it.get("usability") != "reject"
        and (it.get("quality_score") or 0) >= 55
    ]
    if not eligible:
        eligible = [it for it in items if not it.get("is_duplicate")]

    eligible.sort(key=lambda x: (x.get("quality_score") or 0), reverse=True)

    # Prioritize angle diversity: front (up to 5), three-quarter (up to 5), profile (up to 2)
    quotas = {"front": 5, "three-quarter": 5, "profile": 2}
    picked: list[str] = []
    picked_set: set[str] = set()

    for angle, quota in quotas.items():
        count = 0
        for it in eligible:
            if it["id"] in picked_set:
                continue
            if it.get("angle") == angle:
                picked.append(it["id"])
                picked_set.add(it["id"])
                count += 1
                if count >= quota or len(picked) >= max_refs:
                    break
        if len(picked) >= max_refs:
            break

    for it in eligible:
        if len(picked) >= max_refs:
            break
        if it["id"] not in picked_set:
            picked.append(it["id"])
            picked_set.add(it["id"])

    return picked


def synthesize_character_bible(
    ref_items: list[dict[str, Any]],
    trigger_word: str,
    character_name: str,
) -> dict[str, Any]:
    """Build a structured Character Bible from the top reference portraits using Gemini 4 Hydrogen."""
    client = _get_client()
    chosen = ref_items[:10]
    if not chosen:
        raise ValueError("No reference images available to synthesize Character Bible.")

    schema = {
        "type": "object",
        "properties": {
            "summary": {"type": "string"},
            "age_range": {"type": "string"},
            "face_structure": {"type": "string"},
            "eyes": {"type": "string"},
            "hair": {"type": "string"},
            "skin_tone": {"type": "string"},
            "distinctive_features": {"type": "string"},
            "style_vibe": {"type": "string"},
            "consistency_prompt": {"type": "string"},
            "negative_traits": {"type": "string"},
        },
        "required": [
            "summary",
            "age_range",
            "face_structure",
            "eyes",
            "hair",
            "skin_tone",
            "distinctive_features",
            "style_vibe",
            "consistency_prompt",
            "negative_traits",
        ],
    }

    content: list[dict[str, Any]] = [
        {
            "type": "text",
            "text": (
                f"Analyze these {len(chosen)} curated reference portraits of character '{character_name}' "
                f"(trigger word: '{trigger_word}') and synthesize a precise, production-ready Character Bible.\n"
                "Focus strictly on consistent, observable visual traits across the photos so an image "
                "generation model can reproduce the exact same likeness reliably.\n"
                "For `consistency_prompt`, write a compact 2-3 sentence reusable visual anchor description "
                "that pairs seamlessly with multi-image reference fusion."
            ),
        }
    ]
    for item in chosen:
        path = settings.processed_dir / item["processed_file"]
        if path.exists():
            b64, mime = _encode_image_for_api(path, max_edge=896, quality=86)
            content.append({"type": "image", "data": b64, "mime_type": mime})

    interaction = client.interactions.create(
        model=settings.gemini_vision_model,
        input=content,
        response_format={
            "type": "text",
            "mime_type": "application/json",
            "schema": schema,
        },
    )
    bible = json.loads(interaction.output_text or "{}")
    bible["character_name"] = character_name
    bible["trigger_word"] = trigger_word
    return bible


def generate_character_image(
    *,
    prompt: str,
    reference_items: list[dict[str, Any]],
    bible: dict[str, Any],
    aspect_ratio: str = "3:4",
    image_size: str = "1K",
    model: str | None = None,
) -> bytes:
    """Generate a consistent character image via Nano Banana 2.1 / Nano Banana Pro with up to 14 refs."""
    client = _get_client()
    chosen_model = model or settings.gemini_image_model
    refs = reference_items[:14]
    if not refs:
        raise ValueError("Select at least 1 reference image before generating.")

    bible_anchor = bible.get("consistency_prompt") or bible.get("summary") or ""
    negative = bible.get("negative_traits") or ""
    char_name = bible.get("character_name") or settings.character_name

    full_prompt_parts = [
        f"Subject Identity Lock ({char_name}): Keep the EXACT facial identity, bone structure, eyes, nose, lips, skin tone, and likeness of the person shown across all {len(refs)} reference photographs.",
    ]
    if bible_anchor:
        full_prompt_parts.append(f"Character visual traits: {bible_anchor}")
    full_prompt_parts.append(f"Scene & composition directive: {prompt}")
    if negative:
        full_prompt_parts.append(f"Avoid: {negative}")

    content: list[dict[str, Any]] = [{"type": "text", "text": "\n\n".join(full_prompt_parts)}]
    for item in refs:
        path = settings.processed_dir / item["processed_file"]
        if path.exists():
            b64, mime = _encode_image_for_api(path, max_edge=1024, quality=90)
            content.append({"type": "image", "data": b64, "mime_type": mime})

    interaction = client.interactions.create(
        model=chosen_model,
        input=content,
        response_format={
            "type": "image",
            "mime_type": "image/png",
            "aspect_ratio": aspect_ratio,
            "image_size": image_size,
        },
    )
    if not interaction.output_image or not interaction.output_image.data:
        raise RuntimeError(
            f"Model {chosen_model} did not return an image. Text output: {interaction.output_text}"
        )
    return base64.b64decode(interaction.output_image.data)
