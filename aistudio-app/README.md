# KD Character Studio — Google AI Studio Build Edition

Full-stack **Node.js (Express) + Vite + React + TypeScript + `@google/genai`** edition packaged specifically for **Google AI Studio Build Mode** (`https://aistudio.google.com/apps`).

## Deploy / Run on Google AI Studio Build

### Option A — Import directly from GitHub (Recommended)
1. Open **Google AI Studio** -> **Build** (`https://aistudio.google.com/apps`).
2. Click the **Add files (`+`)** button -> **Import from GitHub**.
3. Select repository **`kid3z2104-dot/kd-trainning`** and branch **`aistudio-build`** (this branch places the AI Studio Build app at the repository root).
4. Google AI Studio automatically configures `GEMINI_API_KEY` as a server-side secret and starts `npm run dev` on port `3000`.

### Option B — Upload ZIP Package
1. Download `kd-character-studio-aistudio.zip` from your Google Drive `Kd porrtrait training/output/` folder.
2. Upload/import the ZIP into Google AI Studio Build.

### Optional: Live Google Drive Sync inside AI Studio
In AI Studio Build Mode, open the **Integrations** sidebar and enable **Google Drive**, or simply drop your pre-converted `kdchar_flux_lora_dataset_*.zip` from Drive `output/` into the app's Quick Drop Zone.

## Local Development

```bash
npm install
export GEMINI_API_KEY="your-key"
npm run dev
```
