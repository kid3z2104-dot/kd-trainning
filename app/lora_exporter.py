"""LoRA training dataset packager and Google Colab notebook generator."""

from __future__ import annotations

import json
import zipfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from PIL import Image, ImageOps

from app.config import settings


def _prepare_training_image(src_path: Path, dst_path: Path, target_size: int) -> None:
    """Resize image cleanly for LoRA training while preserving aspect ratio (bucket-friendly)."""
    with Image.open(src_path) as img:
        img = ImageOps.exif_transpose(img)
        if img.mode != "RGB":
            img = img.convert("RGB")
        w, h = img.size
        scale = target_size / max(w, h)
        if scale < 1.0:
            new_w = max(64, (int(w * scale) // 16) * 16)
            new_h = max(64, (int(h * scale) // 16) * 16)
            img = img.resize((new_w, new_h), Image.Resampling.LANCZOS)
        img.save(dst_path, format="JPEG", quality=95, optimize=True)


def build_lora_dataset_zip(
    *,
    items: list[dict[str, Any]],
    bible: dict[str, Any],
    trigger_word: str,
    resolution: int = 1024,
    trainer: str = "flux",
) -> tuple[Path, int]:
    """Export selected dataset items into a captioned ZIP ready for FLUX / SDXL LoRA training."""
    selected = [
        it
        for it in items
        if it.get("selected_for_lora") and not it.get("is_duplicate") and it.get("usability") != "reject"
    ]
    if not selected:
        selected = [it for it in items if not it.get("is_duplicate")]
    if not selected:
        raise ValueError("No dataset images available to export.")

    ts = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    safe_trigger = "".join(c for c in trigger_word if c.isalnum() or c in ("_", "-")) or "kdchar"
    export_dir = settings.exports_dir / f"{safe_trigger}_{trainer}_dataset_{ts}"
    export_dir.mkdir(parents=True, exist_ok=True)

    metadata_lines: list[str] = []
    exported_count = 0

    for idx, item in enumerate(selected, start=1):
        src = settings.processed_dir / item["processed_file"]
        if not src.exists():
            continue
        img_filename = f"{idx:04d}_{safe_trigger}.jpg"
        txt_filename = f"{idx:04d}_{safe_trigger}.txt"
        _prepare_training_image(src, export_dir / img_filename, resolution)

        caption = (item.get("caption") or "").strip()
        if not caption:
            angle = item.get("angle", "portrait")
            lighting = item.get("lighting", "natural")
            caption = f"{safe_trigger}, {angle} portrait photo, {lighting} lighting, sharp focus"
        elif not caption.lower().startswith(safe_trigger.lower()):
            caption = f"{safe_trigger}, {caption}"

        (export_dir / txt_filename).write_text(caption + "\n", encoding="utf-8")
        metadata_lines.append(json.dumps({"file_name": img_filename, "text": caption}, ensure_ascii=False))
        exported_count += 1

    (export_dir / "metadata.jsonl").write_text("\n".join(metadata_lines) + "\n", encoding="utf-8")
    (export_dir / "character_bible.json").write_text(
        json.dumps(bible, indent=2, ensure_ascii=False), encoding="utf-8"
    )

    zip_path = settings.exports_dir / f"{safe_trigger}_{trainer}_lora_dataset_{ts}.zip"
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for file_path in sorted(export_dir.iterdir()):
            zf.write(file_path, arcname=file_path.name)

    return zip_path, exported_count


def generate_colab_notebook(
    *,
    character_name: str,
    trigger_word: str,
    dataset_zip_name: str,
    trainer: str = "flux",
    resolution: int = 1024,
    steps: int = 1000,
) -> Path:
    """Create a Google Colab .ipynb notebook configured for Drive `Kd porrtrait training/output`."""
    ts = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    safe_trigger = "".join(c for c in trigger_word if c.isalnum() or c in ("_", "-")) or "kdchar"
    notebook_path = settings.exports_dir / f"train_{safe_trigger}_{trainer}_lora_{ts}.ipynb"

    base_model = (
        "black-forest-labs/FLUX.1-dev"
        if trainer == "flux"
        else "stabilityai/stable-diffusion-xl-base-1.0"
    )

    cells = [
        {
            "cell_type": "markdown",
            "metadata": {},
            "source": [
                f"# KD Character Studio — {character_name} ({safe_trigger}) LoRA Training\n",
                "\n",
                f"- **Base Model**: `{base_model}`\n",
                f"- **Trigger Word**: `{safe_trigger}`\n",
                f"- **Resolution**: `{resolution}px`\n",
                f"- **Training Steps**: `{steps}`\n",
                f"- **Dataset Archive**: `{dataset_zip_name}` (stored in Google Drive `Kd porrtrait training/output/`)\n",
                "\n",
                "> Switch Colab runtime to **GPU (L4 or A100 recommended for FLUX, T4/L4 for SDXL)** before running.\n",
            ],
        },
        {
            "cell_type": "code",
            "execution_count": None,
            "metadata": {},
            "outputs": [],
            "source": [
                "# 1. Mount Google Drive & verify GPU\n",
                "from google.colab import drive\n",
                "drive.mount('/content/drive')\n",
                "!nvidia-smi\n",
            ],
        },
        {
            "cell_type": "code",
            "execution_count": None,
            "metadata": {},
            "outputs": [],
            "source": [
                "# 2. Locate and extract dataset from Google Drive `Kd porrtrait training/output`\n",
                "import os, glob, zipfile\n",
                "\n",
                "DRIVE_OUTPUT_DIR = '/content/drive/MyDrive/Kd porrtrait training/output'\n",
                f"DATASET_ZIP = os.path.join(DRIVE_OUTPUT_DIR, '{dataset_zip_name}')\n",
                "if not os.path.exists(DATASET_ZIP):\n",
                "    matches = sorted(glob.glob('/content/drive/MyDrive/**/output/*lora_dataset*.zip', recursive=True))\n",
                "    assert matches, f'Dataset zip not found at {DATASET_ZIP}'\n",
                "    DATASET_ZIP = matches[-1]\n",
                "\n",
                "DATASET_DIR = '/content/dataset'\n",
                "os.makedirs(DATASET_DIR, exist_ok=True)\n",
                "with zipfile.ZipFile(DATASET_ZIP, 'r') as zf:\n",
                "    zf.extractall(DATASET_DIR)\n",
                "\n",
                "imgs = sorted(glob.glob(f'{DATASET_DIR}/*.jpg'))\n",
                "print(f'Extracted {len(imgs)} training images from {DATASET_ZIP}')\n",
            ],
        },
        {
            "cell_type": "code",
            "execution_count": None,
            "metadata": {},
            "outputs": [],
            "source": [
                "# 3. Install Ostris ai-toolkit & authenticate Hugging Face\n",
                "import os\n",
                "from getpass import getpass\n",
                "\n",
                "if not os.path.exists('/content/ai-toolkit'):\n",
                "    !git clone https://github.com/ostris/ai-toolkit.git /content/ai-toolkit\n",
                "    !cd /content/ai-toolkit && git submodule update --init --recursive\n",
                "    !pip install -q -r /content/ai-toolkit/requirements.txt\n",
                "\n",
                "if not os.environ.get('HF_TOKEN'):\n",
                "    os.environ['HF_TOKEN'] = getpass('Enter Hugging Face Token (needed for FLUX.1-dev): ')\n",
            ],
        },
        {
            "cell_type": "code",
            "execution_count": None,
            "metadata": {},
            "outputs": [],
            "source": [
                "# 4. Write LoRA training configuration YAML\n",
                "import yaml\n",
                "\n",
                f"TRIGGER = '{safe_trigger}'\n",
                f"MODEL_NAME = '{base_model}'\n",
                f"STEPS = {steps}\n",
                f"RES = {resolution}\n",
                "OUT_DIR = '/content/lora_output'\n",
                "\n",
                "config = {\n",
                "    'job': 'extension',\n",
                "    'config': {\n",
                "        'name': f'{TRIGGER}_lora',\n",
                "        'process': [\n",
                "            {\n",
                "                'type': 'sd_trainer',\n",
                "                'training_folder': OUT_DIR,\n",
                "                'device': 'cuda:0',\n",
                "                'trigger_word': TRIGGER,\n",
                "                'network': {'type': 'lora', 'linear': 16, 'linear_alpha': 16},\n",
                "                'save': {'dtype': 'float16', 'save_every': 250, 'max_step_saves_to_keep': 4},\n",
                "                'datasets': [\n",
                "                    {\n",
                "                        'folder_path': '/content/dataset',\n",
                "                        'caption_ext': 'txt',\n",
                "                        'caption_dropout_rate': 0.05,\n",
                "                        'shuffle_tokens': False,\n",
                "                        'cache_latents_to_disk': True,\n",
                "                        'resolution': [512, 768, RES],\n",
                "                    }\n",
                "                ],\n",
                "                'train': {\n",
                "                    'batch_size': 1,\n",
                "                    'steps': STEPS,\n",
                "                    'gradient_accumulation_steps': 1,\n",
                "                    'train_unet': True,\n",
                "                    'train_text_encoder': False,\n",
                "                    'gradient_checkpointing': True,\n",
                "                    'noise_scheduler': 'flowmatch' if 'FLUX' in MODEL_NAME else 'ddpm',\n",
                "                    'optimizer': 'adamw8bit',\n",
                "                    'lr': 1e-4,\n",
                "                    'dtype': 'bf16',\n",
                "                },\n",
                "                'model': {\n",
                "                    'name_or_path': MODEL_NAME,\n",
                "                    'is_flux': 'FLUX' in MODEL_NAME,\n",
                "                    'quantize': 'FLUX' in MODEL_NAME,\n",
                "                },\n",
                "                'sample': {\n",
                "                    'sampler': 'flowmatch' if 'FLUX' in MODEL_NAME else 'ddpm',\n",
                "                    'sample_every': 250,\n",
                "                    'width': 1024,\n",
                "                    'height': 1024,\n",
                "                    'prompts': [\n",
                "                        f'{TRIGGER}, studio portrait photograph, soft directional light, 85mm lens',\n",
                "                        f'{TRIGGER}, three-quarter candid portrait outdoors during golden hour',\n",
                "                    ],\n",
                "                    'seed': 42,\n",
                "                    'guidance_scale': 3.5,\n",
                "                    'sample_steps': 24,\n",
                "                },\n",
                "            }\n",
                "        ],\n",
                "    },\n",
                "}\n",
                "\n",
                "with open('/content/train_config.yaml', 'w') as f:\n",
                "    yaml.safe_dump(config, f, sort_keys=False)\n",
                "print('Saved /content/train_config.yaml')\n",
            ],
        },
        {
            "cell_type": "code",
            "execution_count": None,
            "metadata": {},
            "outputs": [],
            "source": [
                "# 5. Run LoRA training and copy final weights to Google Drive output/\n",
                "!python3 /content/ai-toolkit/run.py /content/train_config.yaml\n",
                "\n",
                "import shutil, os, glob\n",
                "weights = sorted(glob.glob('/content/lora_output/**/*.safetensors', recursive=True))\n",
                "os.makedirs(DRIVE_OUTPUT_DIR, exist_ok=True)\n",
                "for w in weights:\n",
                "    dest = os.path.join(DRIVE_OUTPUT_DIR, os.path.basename(w))\n",
                "    shutil.copy2(w, dest)\n",
                "    print('Saved LoRA weight to Drive:', dest)\n",
            ],
        },
    ]

    nb = {
        "nbformat": 4,
        "nbformat_minor": 5,
        "metadata": {
            "kernelspec": {"display_name": "Python 3", "language": "python", "name": "python3"},
            "language_info": {"name": "python", "version": "3.11"},
            "accelerator": "GPU",
        },
        "cells": cells,
    }
    notebook_path.write_text(json.dumps(nb, indent=2), encoding="utf-8")
    return notebook_path
