import JSZip from "jszip";
import type { CharacterBible, FaceItem } from "../types";

const IMAGE_RE = /\.(jpe?g|png|webp|gif|bmp)$/i;
const VIDEO_RE = /\.(mp4|mov|webm|m4v)$/i;

function computeDHash(source: HTMLImageElement | HTMLCanvasElement): string {
  const canvas = document.createElement("canvas");
  canvas.width = 9;
  canvas.height = 8;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(source, 0, 0, 9, 8);
  const { data } = ctx.getImageData(0, 0, 9, 8);
  let bits = "";
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const i1 = (y * 9 + x) * 4;
      const i2 = (y * 9 + x + 1) * 4;
      const l1 = data[i1] * 0.299 + data[i1 + 1] * 0.587 + data[i1 + 2] * 0.114;
      const l2 = data[i2] * 0.299 + data[i2 + 1] * 0.587 + data[i2 + 2] * 0.114;
      bits += l1 > l2 ? "1" : "0";
    }
  }
  return bits;
}

export function hammingDistance(a: string, b: string): number {
  if (a.length !== b.length) return 64;
  let dist = 0;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) dist++;
  }
  return dist;
}

function renderScaled(
  source: HTMLImageElement | HTMLVideoElement,
  srcW: number,
  srcH: number,
  maxEdge: number,
  quality: number
): { dataUrl: string; width: number; height: number; canvas: HTMLCanvasElement } {
  const scale = Math.min(1, maxEdge / Math.max(srcW, srcH));
  const width = Math.max(1, Math.round(srcW * scale));
  const height = Math.max(1, Math.round(srcH * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(source, 0, 0, width, height);
  return {
    dataUrl: canvas.toDataURL("image/jpeg", quality),
    width,
    height,
    canvas,
  };
}

async function decodeImageBlob(
  blob: Blob,
  name: string,
  sourceType: FaceItem["sourceType"]
): Promise<FaceItem> {
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`Browser could not decode ${name}`));
      el.src = url;
    });

    const full = renderScaled(img, img.naturalWidth, img.naturalHeight, 1024, 0.9);
    const thumb = renderScaled(img, img.naturalWidth, img.naturalHeight, 420, 0.8);
    const dhash = computeDHash(thumb.canvas);
    const ext = name.split(".").pop()?.toUpperCase() || "JPG";

    return {
      id: `f_${crypto.randomUUID().slice(0, 10)}`,
      name,
      sourceType,
      originalExt: ext,
      width: full.width,
      height: full.height,
      dataUrl: full.dataUrl,
      base64: full.dataUrl.split(",")[1] || "",
      thumbUrl: thumb.dataUrl,
      dhash,
      isDuplicate: false,
      duplicateOf: null,
      qualityScore: null,
      angle: "unknown",
      lighting: "unknown",
      expression: "",
      usability: "pending",
      caption: "",
      notes: "",
      selectedForReference: false,
      selectedForLora: true,
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function extractVideoFrames(file: File): Promise<FaceItem[]> {
  const url = URL.createObjectURL(file);
  const items: FaceItem[] = [];
  try {
    const video = document.createElement("video");
    video.src = url;
    video.muted = true;
    video.playsInline = true;
    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error(`Could not read video ${file.name}`));
    });
    const dur = Number.isFinite(video.duration) && video.duration > 0.5 ? video.duration : 1;
    const fractions = [0.2, 0.5, 0.8];
    for (let i = 0; i < fractions.length; i++) {
      const ts = dur * fractions[i];
      await new Promise<void>((resolve) => {
        video.onseeked = () => resolve();
        video.currentTime = ts;
      });
      const full = renderScaled(video, video.videoWidth, video.videoHeight, 1024, 0.9);
      const thumb = renderScaled(video, video.videoWidth, video.videoHeight, 420, 0.8);
      const dhash = computeDHash(thumb.canvas);
      items.push({
        id: `v_${crypto.randomUUID().slice(0, 10)}`,
        name: `${file.name} (frame ${i + 1} @ ${ts.toFixed(1)}s)`,
        sourceType: "video_frame",
        originalExt: file.name.split(".").pop()?.toUpperCase() || "MOV",
        width: full.width,
        height: full.height,
        dataUrl: full.dataUrl,
        base64: full.dataUrl.split(",")[1] || "",
        thumbUrl: thumb.dataUrl,
        dhash,
        isDuplicate: false,
        duplicateOf: null,
        qualityScore: null,
        angle: "unknown",
        lighting: "unknown",
        expression: "",
        usability: "pending",
        caption: "",
        notes: "",
        selectedForReference: false,
        selectedForLora: true,
      });
    }
  } finally {
    URL.revokeObjectURL(url);
  }
  return items;
}

export async function ingestFiles(
  fileList: FileList | File[],
  onProgress?: (msg: string) => void
): Promise<{ items: FaceItem[]; skipped: string[] }> {
  const files = Array.from(fileList);
  const items: FaceItem[] = [];
  const skipped: string[] = [];

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    onProgress?.(`Processing ${i + 1}/${files.length}: ${file.name}`);
    const lower = file.name.toLowerCase();

    if (lower.endsWith(".zip")) {
      try {
        const zip = await JSZip.loadAsync(file);
        const entries = Object.values(zip.files).filter(
          (entry) => !entry.dir && IMAGE_RE.test(entry.name) && !entry.name.startsWith("__MACOSX")
        );
        for (const entry of entries) {
          try {
            const blob = await entry.async("blob");
            const baseName = entry.name.split("/").pop() || entry.name;
            const decoded = await decodeImageBlob(blob, baseName, "zip_image");
            // Check matching .txt caption inside zip if present
            const txtKey = entry.name.replace(/\.[^.]+$/, ".txt");
            if (zip.files[txtKey]) {
              decoded.caption = (await zip.files[txtKey].async("string")).trim();
            }
            items.push(decoded);
          } catch {
            skipped.push(entry.name);
          }
        }
      } catch {
        skipped.push(file.name);
      }
      continue;
    }

    if (IMAGE_RE.test(lower)) {
      try {
        items.push(await decodeImageBlob(file, file.name, "image"));
      } catch {
        skipped.push(file.name);
      }
    } else if (VIDEO_RE.test(lower)) {
      try {
        const frames = await extractVideoFrames(file);
        items.push(...frames);
      } catch {
        skipped.push(file.name);
      }
    } else if (lower.endsWith(".heic") || lower.endsWith(".heif")) {
      skipped.push(`${file.name} (HEIC — import pre-converted ZIP from Drive output/ or convert to JPG)`);
    } else {
      skipped.push(file.name);
    }
  }

  return { items, skipped };
}

export function markDuplicates(items: FaceItem[], threshold = 6): FaceItem[] {
  const kept: Array<{ id: string; dhash: string }> = [];
  return items.map((it) => {
    const match = kept.find((k) => hammingDistance(k.dhash, it.dhash) <= threshold);
    if (match) {
      return {
        ...it,
        isDuplicate: true,
        duplicateOf: match.id,
        selectedForReference: false,
        selectedForLora: false,
      };
    }
    kept.push({ id: it.id, dhash: it.dhash });
    return { ...it, isDuplicate: false, duplicateOf: null };
  });
}

export function autoPickTopReferences(items: FaceItem[], maxRefs = 12): Set<string> {
  let eligible = items.filter(
    (it) => !it.isDuplicate && it.usability !== "reject" && (it.qualityScore ?? 60) >= 55
  );
  if (!eligible.length) {
    eligible = items.filter((it) => !it.isDuplicate);
  }
  eligible.sort((a, b) => (b.qualityScore ?? 0) - (a.qualityScore ?? 0));

  const quotas: Array<[FaceItem["angle"], number]> = [
    ["front", 5],
    ["three-quarter", 5],
    ["profile", 2],
  ];
  const picked = new Set<string>();

  for (const [angle, quota] of quotas) {
    let count = 0;
    for (const it of eligible) {
      if (picked.size >= maxRefs || count >= quota) break;
      if (!picked.has(it.id) && it.angle === angle) {
        picked.add(it.id);
        count++;
      }
    }
  }

  for (const it of eligible) {
    if (picked.size >= maxRefs) break;
    picked.add(it.id);
  }
  return picked;
}

export async function buildLoraZipBlob(
  items: FaceItem[],
  bible: CharacterBible,
  triggerWord: string
): Promise<{ blob: Blob; filename: string; count: number }> {
  const selected = items.filter(
    (it) => !it.isDuplicate && it.selectedForLora && it.usability !== "reject"
  );
  const targets = selected.length ? selected : items.filter((it) => !it.isDuplicate);
  const safeTrigger = triggerWord.replace(/[^a-zA-Z0-9_-]/g, "") || "kdchar";

  const zip = new JSZip();
  const metadataLines: string[] = [];

  targets.forEach((item, idx) => {
    const num = String(idx + 1).padStart(4, "0");
    const imgName = `${num}_${safeTrigger}.jpg`;
    const txtName = `${num}_${safeTrigger}.txt`;

    zip.file(imgName, item.base64, { base64: true });
    let caption = item.caption.trim();
    if (!caption) {
      caption = `${safeTrigger}, ${item.angle} portrait photo, ${item.lighting} lighting, sharp focus`;
    } else if (!caption.toLowerCase().startsWith(safeTrigger.toLowerCase())) {
      caption = `${safeTrigger}, ${caption}`;
    }
    zip.file(txtName, `${caption}\n`);
    metadataLines.push(JSON.stringify({ file_name: imgName, text: caption }));
  });

  zip.file("metadata.jsonl", `${metadataLines.join("\n")}\n`);
  zip.file("character_bible.json", JSON.stringify(bible, null, 2));

  const blob = await zip.generateAsync({ type: "blob" });
  const stamp = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14);
  return {
    blob,
    filename: `${safeTrigger}_lora_dataset_${stamp}.zip`,
    count: targets.length,
  };
}

export function triggerBrowserDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
