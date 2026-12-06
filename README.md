# KD Character Studio (`kd-trainning`)

Hybrid character training and consistency studio wired directly to Google Drive (`Kd porrtrait training`), Gemini 4 Hydrogen, Gemini Nano Banana 2.1, and Google Colab LoRA export.

## Features

1. **Google Drive `face/` Sync & Media Preprocessing**
   - Syncs photos and videos from Google Drive `face/` (`1llLk2nY7DiklyGfVgTTlUZEbxTr7pV1G`).
   - Converts `.HEIC`/`.HEIF`, `.PNG`, `.JPG`, `.JPEG`, `.GIF`, and extracts crisp keyframes from `.MOV`/`.MP4` via `pillow-heif` and `ffmpeg`.
   - Automatically flags exact and near-identical duplicates using SHA-256 + perceptual hashing (`imagehash`).
2. **AI Quality Scoring, Auto-Captioning & Character Bible**
   - Uses `gemini-4-hydrogen` (Interactions API) to score every unique frame (`0–100`), classify head angle (`front`, `three-quarter`, `profile`), tag lighting/expression, and write LoRA captions prefixed with your trigger word.
   - Auto-pins up to 12 diverse multi-angle reference portraits and synthesizes an editable **Character Bible**.
3. **Character Studio (Multi-Reference Consistent Generation)**
   - Generates consistent 4-angle turnaround sheets, 6-expression grids, editorial portraits, and custom scenes using `gemini-nano-banana-2.1` (or `gemini-3-pro-image`) with up to 14 pinned face references.
   - Uploads generated PNGs straight to your Google Drive `output/` folder (`1jQy9I6nw6fvetknR_L2OmwrUUF4tXBnG`).
4. **LoRA Dataset ZIP + Google Colab Trainer Export**
   - Packages curated images + matching `.txt` captions + `metadata.jsonl` + `character_bible.json` into a ZIP archive.
   - Generates a ready-to-run FLUX.1-dev or SDXL Google Colab notebook (`.ipynb`) pre-pointed at `Kd porrtrait training/output/` and uploads both artifacts directly to Drive `output/`.

## Quick Start

```bash
# 1. Run idempotent environment setup (also configured in .agents/environment.json)
bash scripts/setup.sh

# 2. Launch the dashboard
.venv/bin/uvicorn app.main:app --host 0.0.0.0 --port 8000
```

## Configuration

Copy `.env.example` to `.env` if you want to customize folder IDs or defaults:

- `GEMINI_API_KEY`: Gemini API key (used by `google-genai` SDK).
- `DRIVE_ROOT_FOLDER_ID`: `1inPbVnMJR-ixEKDTfbJ3xm9F16CyWfkH` (`Kd porrtrait training`)
- `DRIVE_FACE_FOLDER_ID`: `1llLk2nY7DiklyGfVgTTlUZEbxTr7pV1G` (`face/`)
- `DRIVE_OUTPUT_FOLDER_ID`: `1jQy9I6nw6fvetknR_L2OmwrUUF4tXBnG` (`output/`)

## Google AI Studio Build Package (`aistudio-app/`)

A standalone **Node.js (Express) + Vite + React + TypeScript + `@google/genai`** package built for **Google AI Studio Build Mode** lives in [`aistudio-app/`](aistudio-app/) and is also published at the root of the **`aistudio-build`** branch for one-click **Import from GitHub** inside Google AI Studio (`https://aistudio.google.com/apps`).

