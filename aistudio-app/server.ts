import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GoogleGenAI } from "@google/genai";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const VISION_MODEL = process.env.GEMINI_VISION_MODEL || "gemini-4-hydrogen";
const IMAGE_MODEL = process.env.GEMINI_IMAGE_MODEL || "gemini-nano-banana-2.1";

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY || process.env.API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured in server secrets.");
  }
  return new GoogleGenAI({ apiKey });
}

interface ImageInputPayload {
  id: string;
  name: string;
  base64: string;
  mimeType: string;
}

function buildColabNotebookJson(params: {
  characterName: string;
  triggerWord: string;
  datasetZipName: string;
  trainer: "flux" | "sdxl";
  resolution: number;
  steps: number;
}) {
  const safeTrigger =
    params.triggerWord.replace(/[^a-zA-Z0-9_-]/g, "") || "kdchar";
  const baseModel =
    params.trainer === "flux"
      ? "black-forest-labs/FLUX.1-dev"
      : "stabilityai/stable-diffusion-xl-base-1.0";

  return {
    nbformat: 4,
    nbformat_minor: 5,
    metadata: {
      kernelspec: {
        display_name: "Python 3",
        language: "python",
        name: "python3",
      },
      language_info: { name: "python", version: "3.11" },
      accelerator: "GPU",
    },
    cells: [
      {
        cell_type: "markdown",
        metadata: {},
        source: [
          `# KD Character Studio — ${params.characterName} (${safeTrigger}) LoRA Training\n`,
          "\n",
          `- **Base Model**: \`${baseModel}\`\n`,
          `- **Trigger Word**: \`${safeTrigger}\`\n`,
          `- **Resolution**: \`${params.resolution}px\`\n`,
          `- **Training Steps**: \`${params.steps}\`\n`,
          `- **Dataset ZIP**: \`${params.datasetZipName}\` (place inside Google Drive \`Kd porrtrait training/output/\`)\n`,
          "\n",
          "> Select **Runtime -> Change runtime type -> GPU (L4/A100 for FLUX, T4/L4 for SDXL)** before running.\n",
        ],
      },
      {
        cell_type: "code",
        execution_count: null,
        metadata: {},
        outputs: [],
        source: [
          "# 1. Mount Google Drive & verify GPU\n",
          "from google.colab import drive\n",
          "drive.mount('/content/drive')\n",
          "!nvidia-smi\n",
        ],
      },
      {
        cell_type: "code",
        execution_count: null,
        metadata: {},
        outputs: [],
        source: [
          "# 2. Extract dataset ZIP from Drive output/\n",
          "import os, glob, zipfile\n",
          "DRIVE_OUTPUT_DIR = '/content/drive/MyDrive/Kd porrtrait training/output'\n",
          `DATASET_ZIP = os.path.join(DRIVE_OUTPUT_DIR, '${params.datasetZipName}')\n`,
          "if not os.path.exists(DATASET_ZIP):\n",
          "    matches = sorted(glob.glob('/content/drive/MyDrive/**/output/*lora_dataset*.zip', recursive=True))\n",
          "    assert matches, f'Dataset zip not found at {DATASET_ZIP}'\n",
          "    DATASET_ZIP = matches[-1]\n",
          "DATASET_DIR = '/content/dataset'\n",
          "os.makedirs(DATASET_DIR, exist_ok=True)\n",
          "with zipfile.ZipFile(DATASET_ZIP, 'r') as zf:\n",
          "    zf.extractall(DATASET_DIR)\n",
          "print('Extracted images:', len(glob.glob(f'{DATASET_DIR}/*.jpg')))\n",
        ],
      },
      {
        cell_type: "code",
        execution_count: null,
        metadata: {},
        outputs: [],
        source: [
          "# 3. Install Ostris ai-toolkit & set Hugging Face token\n",
          "import os\n",
          "from getpass import getpass\n",
          "if not os.path.exists('/content/ai-toolkit'):\n",
          "    !git clone https://github.com/ostris/ai-toolkit.git /content/ai-toolkit\n",
          "    !cd /content/ai-toolkit && git submodule update --init --recursive\n",
          "    !pip install -q -r /content/ai-toolkit/requirements.txt\n",
          "if not os.environ.get('HF_TOKEN'):\n",
          "    os.environ['HF_TOKEN'] = getpass('Hugging Face Token (required for FLUX.1-dev): ')\n",
        ],
      },
      {
        cell_type: "code",
        execution_count: null,
        metadata: {},
        outputs: [],
        source: [
          "# 4. Generate training YAML & run LoRA training\n",
          "import yaml, shutil, os, glob\n",
          `TRIGGER = '${safeTrigger}'\n`,
          `MODEL_NAME = '${baseModel}'\n`,
          `STEPS = ${params.steps}\n`,
          `RES = ${params.resolution}\n`,
          "config = {\n",
          "  'job': 'extension',\n",
          "  'config': {\n",
          "    'name': f'{TRIGGER}_lora',\n",
          "    'process': [{\n",
          "      'type': 'sd_trainer',\n",
          "      'training_folder': '/content/lora_output',\n",
          "      'device': 'cuda:0',\n",
          "      'trigger_word': TRIGGER,\n",
          "      'network': {'type': 'lora', 'linear': 16, 'linear_alpha': 16},\n",
          "      'save': {'dtype': 'float16', 'save_every': 250, 'max_step_saves_to_keep': 4},\n",
          "      'datasets': [{'folder_path': '/content/dataset', 'caption_ext': 'txt', 'caption_dropout_rate': 0.05, 'resolution': [512, 768, RES]}],\n",
          "      'train': {'batch_size': 1, 'steps': STEPS, 'train_unet': True, 'gradient_checkpointing': True, 'noise_scheduler': 'flowmatch' if 'FLUX' in MODEL_NAME else 'ddpm', 'optimizer': 'adamw8bit', 'lr': 1e-4, 'dtype': 'bf16'},\n",
          "      'model': {'name_or_path': MODEL_NAME, 'is_flux': 'FLUX' in MODEL_NAME, 'quantize': 'FLUX' in MODEL_NAME},\n",
          "      'sample': {'sampler': 'flowmatch' if 'FLUX' in MODEL_NAME else 'ddpm', 'sample_every': 250, 'width': 1024, 'height': 1024, 'prompts': [f'{TRIGGER}, studio editorial portrait, 85mm lens'], 'seed': 42, 'guidance_scale': 3.5, 'sample_steps': 24},\n",
          "    }]\n",
          "  }\n",
          "}\n",
          "with open('/content/train_config.yaml', 'w') as f:\n",
          "    yaml.safe_dump(config, f, sort_keys=False)\n",
          "!python3 /content/ai-toolkit/run.py /content/train_config.yaml\n",
          "os.makedirs(DRIVE_OUTPUT_DIR, exist_ok=True)\n",
          "for w in sorted(glob.glob('/content/lora_output/**/*.safetensors', recursive=True)):\n",
          "    shutil.copy2(w, os.path.join(DRIVE_OUTPUT_DIR, os.path.basename(w)))\n",
          "    print('Saved LoRA weight to Drive:', os.path.basename(w))\n",
        ],
      },
    ],
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "60mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      service: "kd-character-studio-aistudio",
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY || process.env.API_KEY),
      models: {
        vision: VISION_MODEL,
        image: IMAGE_MODEL,
      },
    });
  });

  app.post("/api/analyze-batch", async (req, res) => {
    try {
      const { items, triggerWord = "kdchar", characterName = "KD" } = req.body as {
        items: ImageInputPayload[];
        triggerWord?: string;
        characterName?: string;
      };
      if (!Array.isArray(items) || items.length === 0) {
        res.status(400).json({ error: "No images provided for analysis." });
        return;
      }

      const ai = getGeminiClient();
      const inputBlocks: Array<Record<string, unknown>> = [
        {
          type: "text",
          text:
            `You are a senior AI character dataset curator evaluating reference photos for character '${characterName}' (LoRA trigger word: '${triggerWord}').\n` +
            "For EACH image below, return an object in `analyses` matching its exact `id`:\n" +
            "- `qualityScore`: integer 0-100 rating face sharpness, lighting, unobstructed view, and identity consistency value.\n" +
            "- `angle`: one of front, three-quarter, profile, back, other.\n" +
            "- `lighting`: one of studio, natural, low-light, harsh, mixed.\n" +
            "- `expression`: short phrase (e.g. 'calm neutral gaze', 'warm smile').\n" +
            "- `usability`: 'keep' (>=70 clear face), 'review' (45-69 or stylized), 'reject' (<45 blurry/occluded).\n" +
            `- \`caption\`: concise LoRA training caption starting with '${triggerWord}, ' describing framing, pose, expression, outfit, lighting, background (omit permanent facial traits).\n` +
            "- `notes`: 1-sentence curator note.",
        },
      ];

      for (const item of items.slice(0, 6)) {
        inputBlocks.push({
          type: "text",
          text: `Image ID: ${item.id} | File: ${item.name}`,
        });
        inputBlocks.push({
          type: "image",
          data: item.base64,
          mime_type: item.mimeType || "image/jpeg",
        });
      }

      const interaction = await ai.interactions.create({
        model: VISION_MODEL,
        input: inputBlocks as never,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              analyses: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    id: { type: "string" },
                    qualityScore: { type: "integer" },
                    angle: {
                      type: "string",
                      enum: ["front", "three-quarter", "profile", "back", "other"],
                    },
                    lighting: {
                      type: "string",
                      enum: ["studio", "natural", "low-light", "harsh", "mixed"],
                    },
                    expression: { type: "string" },
                    usability: { type: "string", enum: ["keep", "review", "reject"] },
                    caption: { type: "string" },
                    notes: { type: "string" },
                  },
                  required: [
                    "id",
                    "qualityScore",
                    "angle",
                    "lighting",
                    "expression",
                    "usability",
                    "caption",
                    "notes",
                  ],
                },
              },
            },
            required: ["analyses"],
          },
        } as never,
      });

      const parsed = JSON.parse(interaction.output_text || '{"analyses":[]}');
      res.json(parsed);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      res.status(500).json({ error: message });
    }
  });

  app.post("/api/synthesize-bible", async (req, res) => {
    try {
      const { items, triggerWord = "kdchar", characterName = "KD" } = req.body as {
        items: ImageInputPayload[];
        triggerWord?: string;
        characterName?: string;
      };
      if (!Array.isArray(items) || items.length === 0) {
        res.status(400).json({ error: "Select at least 1 reference image first." });
        return;
      }

      const ai = getGeminiClient();
      const chosen = items.slice(0, 10);
      const inputBlocks: Array<Record<string, unknown>> = [
        {
          type: "text",
          text:
            `Analyze these ${chosen.length} curated reference portraits of character '${characterName}' (trigger word: '${triggerWord}') and synthesize a production-ready Character Bible.\n` +
            "Focus strictly on consistent, observable visual traits across the photos. Write `consistencyPrompt` as a compact 2-3 sentence reusable identity anchor for multi-reference image generation.",
        },
      ];

      for (const item of chosen) {
        inputBlocks.push({
          type: "image",
          data: item.base64,
          mime_type: item.mimeType || "image/jpeg",
        });
      }

      const interaction = await ai.interactions.create({
        model: VISION_MODEL,
        input: inputBlocks as never,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              summary: { type: "string" },
              ageRange: { type: "string" },
              faceStructure: { type: "string" },
              eyes: { type: "string" },
              hair: { type: "string" },
              skinTone: { type: "string" },
              distinctiveFeatures: { type: "string" },
              styleVibe: { type: "string" },
              consistencyPrompt: { type: "string" },
              negativeTraits: { type: "string" },
            },
            required: [
              "summary",
              "ageRange",
              "faceStructure",
              "eyes",
              "hair",
              "skinTone",
              "distinctiveFeatures",
              "styleVibe",
              "consistencyPrompt",
              "negativeTraits",
            ],
          },
        } as never,
      });

      const bible = JSON.parse(interaction.output_text || "{}");
      res.json({
        characterName,
        triggerWord,
        ...bible,
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      res.status(500).json({ error: message });
    }
  });

  app.post("/api/generate", async (req, res) => {
    try {
      const {
        prompt,
        references,
        bible,
        aspectRatio = "3:4",
        imageSize = "1K",
        model = IMAGE_MODEL,
      } = req.body as {
        prompt: string;
        references: ImageInputPayload[];
        bible?: {
          characterName?: string;
          consistencyPrompt?: string;
          summary?: string;
          negativeTraits?: string;
        };
        aspectRatio?: string;
        imageSize?: string;
        model?: string;
      };

      if (!prompt || !Array.isArray(references) || references.length === 0) {
        res.status(400).json({ error: "Prompt and at least 1 reference image are required." });
        return;
      }

      const ai = getGeminiClient();
      const refs = references.slice(0, 14);
      const charName = bible?.characterName || "KD";
      const anchor = bible?.consistencyPrompt || bible?.summary || "";
      const negative = bible?.negativeTraits || "";

      const promptParts = [
        `Subject Identity Lock (${charName}): Preserve the EXACT facial identity, bone structure, eyes, nose, lips, skin tone, and likeness of the person shown across all ${refs.length} reference photographs.`,
      ];
      if (anchor) promptParts.push(`Character visual traits: ${anchor}`);
      promptParts.push(`Scene & composition directive: ${prompt}`);
      if (negative) promptParts.push(`Avoid: ${negative}`);

      const inputBlocks: Array<Record<string, unknown>> = [
        { type: "text", text: promptParts.join("\n\n") },
        ...refs.map((r) => ({
          type: "image",
          data: r.base64,
          mime_type: r.mimeType || "image/jpeg",
        })),
      ];

      const interaction = await ai.interactions.create({
        model,
        input: inputBlocks as never,
        response_format: {
          type: "image",
          mime_type: "image/png",
          aspect_ratio: aspectRatio,
          image_size: imageSize,
        } as never,
      });

      const outImg = interaction.output_image;
      if (!outImg?.data) {
        res.status(502).json({
          error: `Model ${model} returned no image. Text: ${interaction.output_text || "none"}`,
        });
        return;
      }

      res.json({
        base64: outImg.data,
        mimeType: outImg.mime_type || "image/png",
        model,
        aspectRatio,
        imageSize,
        referenceCount: refs.length,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      res.status(500).json({ error: message });
    }
  });

  app.post("/api/colab-notebook", (req, res) => {
    const {
      characterName = "KD",
      triggerWord = "kdchar",
      datasetZipName = "kdchar_flux_lora_dataset.zip",
      trainer = "flux",
      resolution = 1024,
      steps = 1000,
    } = req.body || {};
    const notebook = buildColabNotebookJson({
      characterName,
      triggerWord,
      datasetZipName,
      trainer: trainer === "sdxl" ? "sdxl" : "flux",
      resolution: Number(resolution) || 1024,
      steps: Number(steps) || 1000,
    });
    res.json(notebook);
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.use((_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`KD Character Studio listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start KD Character Studio server:", err);
  process.exit(1);
});
