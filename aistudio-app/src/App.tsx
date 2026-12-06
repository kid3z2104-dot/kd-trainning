import { useEffect, useMemo, useRef, useState } from "react";
import {
  DEFAULT_DRIVE_LINKS,
  STUDIO_PRESETS,
  type CharacterBible,
  type FaceItem,
  type StudioGeneration,
  type ViewName,
} from "./types";
import {
  autoPickTopReferences,
  buildLoraZipBlob,
  ingestFiles,
  markDuplicates,
  triggerBrowserDownload,
} from "./utils/imageTools";

const VIEW_META: Record<ViewName, { title: string; subtitle: string }> = {
  overview: {
    title: "Overview & Pipeline",
    subtitle:
      "Import face photos/ZIP, score with Gemini 4 Hydrogen, lock Character Bible, generate Nano Banana 2.1 portraits & export LoRA.",
  },
  dataset: {
    title: "Face Dataset Curation",
    subtitle:
      "Import photos, folders, videos, or your pre-converted Drive ZIP. Pin up to 14 face references and refine LoRA captions.",
  },
  bible: {
    title: "Character Bible",
    subtitle:
      "Structured identity blueprint synthesized by Gemini 4 Hydrogen and injected automatically into Studio prompts.",
  },
  studio: {
    title: "Character Studio",
    subtitle:
      "Generate turnaround sheets, expression grids, and editorial portraits using Nano Banana 2.1 multi-reference fusion.",
  },
  export: {
    title: "LoRA & Google Colab Export",
    subtitle:
      "Download a captioned LoRA training ZIP + ready-to-run FLUX.1-dev / SDXL Colab notebook for your Drive output/ folder.",
  },
};

const INITIAL_BIBLE: CharacterBible = {
  characterName: "KD",
  triggerWord: "kdchar",
  summary: "",
  ageRange: "",
  faceStructure: "",
  eyes: "",
  hair: "",
  skinTone: "",
  distinctiveFeatures: "",
  styleVibe: "",
  consistencyPrompt: "",
  negativeTraits:
    "distorted face, altered identity, plastic skin, extra limbs, blurry face",
  updatedAt: null,
};

export default function App() {
  const [view, setView] = useState<ViewName>("overview");
  const [geminiReady, setGeminiReady] = useState<boolean | null>(null);
  const [items, setItems] = useState<FaceItem[]>([]);
  const [bible, setBible] = useState<CharacterBible>(INITIAL_BIBLE);
  const [generations, setGenerations] = useState<StudioGeneration[]>([]);

  const [busy, setBusy] = useState<{ title: string; msg: string; pct: number } | null>(null);
  const [toasts, setToasts] = useState<Array<{ id: string; text: string }>>([]);

  // Dataset filters
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("unique");
  const [angleFilter, setAngleFilter] = useState("all");
  const [isDragging, setIsDragging] = useState(false);

  // Inspector dialog
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [inspectedId, setInspectedId] = useState<string | null>(null);

  // Studio controls
  const [activePreset, setActivePreset] = useState(STUDIO_PRESETS[0].id);
  const [prompt, setPrompt] = useState(STUDIO_PRESETS[0].prompt);
  const [aspectRatio, setAspectRatio] = useState(STUDIO_PRESETS[0].aspectRatio);
  const [imageSize, setImageSize] = useState("1K");
  const [imageModel, setImageModel] = useState("gemini-nano-banana-2.1");

  // LoRA export controls
  const [trainer, setTrainer] = useState<"flux" | "sdxl">("flux");
  const [resolution, setResolution] = useState(1024);
  const [steps, setSteps] = useState(1000);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);

  const notify = (text: string) => {
    const id = crypto.randomUUID();
    setToasts((prev) => [...prev, { id, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3800);
  };

  useEffect(() => {
    fetch("/api/health")
      .then((r) => r.json())
      .then((d) => setGeminiReady(Boolean(d.geminiConfigured)))
      .catch(() => setGeminiReady(false));
  }, []);

  // Safari fallback for <dialog closedby="any">
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || "closedBy" in HTMLDialogElement.prototype) return;
    const handler = (event: MouseEvent) => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      const inside =
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width;
      if (!inside) dialog.close();
    };
    dialog.addEventListener("click", handler);
    return () => dialog.removeEventListener("click", handler);
  }, []);

  const stats = useMemo(() => {
    const unique = items.filter((it) => !it.isDuplicate);
    const analyzed = unique.filter((it) => it.qualityScore !== null);
    const pinned = items.filter((it) => it.selectedForReference);
    const loraReady = unique.filter((it) => it.selectedForLora && it.usability !== "reject");
    return {
      total: items.length,
      unique: unique.length,
      duplicates: items.length - unique.length,
      analyzed: analyzed.length,
      pinned: pinned.length,
      loraReady: loraReady.length,
    };
  }, [items]);

  const pinnedItems = useMemo(
    () => items.filter((it) => it.selectedForReference),
    [items]
  );

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((it) => {
      if (statusFilter === "unique" && it.isDuplicate) return false;
      if (statusFilter === "pinned" && !it.selectedForReference) return false;
      if (statusFilter === "duplicates" && !it.isDuplicate) return false;
      if (["keep", "review", "reject"].includes(statusFilter) && it.usability !== statusFilter)
        return false;
      if (angleFilter !== "all" && it.angle !== angleFilter) return false;
      if (q) {
        const hay = `${it.name} ${it.angle} ${it.caption} ${it.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, search, statusFilter, angleFilter]);

  const inspectedItem = useMemo(
    () => items.find((it) => it.id === inspectedId) || null,
    [items, inspectedId]
  );

  const handleImportFiles = async (fileList: FileList | File[]) => {
    if (!fileList.length) return;
    setBusy({ title: "Importing Face Media", msg: "Reading files...", pct: 15 });
    try {
      const { items: imported, skipped } = await ingestFiles(fileList, (msg) =>
        setBusy({ title: "Importing Face Media", msg, pct: 55 })
      );
      setItems((prev) => {
        const merged = markDuplicates([...prev, ...imported]);
        if (!merged.some((x) => x.selectedForReference)) {
          let count = 0;
          return merged.map((x) => {
            if (!x.isDuplicate && count < 8) {
              count++;
              return { ...x, selectedForReference: true };
            }
            return x;
          });
        }
        return merged;
      });
      notify(
        `Imported ${imported.length} frames.${skipped.length ? ` Skipped ${skipped.length} unsupported file(s).` : ""}`
      );
      if (imported.length > 0 && view === "overview") {
        setView("dataset");
      }
    } catch (err) {
      notify(`Import failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setBusy(null);
    }
  };

  const handleAnalyzeAll = async () => {
    const targets = items.filter((it) => !it.isDuplicate && it.qualityScore === null);
    const toProcess = targets.length ? targets : items.filter((it) => !it.isDuplicate);
    if (!toProcess.length) {
      notify("Import face photos or your Drive ZIP first.");
      return;
    }

    setBusy({ title: "AI Quality Scoring & Captioning", msg: "Starting Gemini 4 Hydrogen...", pct: 8 });
    try {
      const analysisMap = new Map<string, Partial<FaceItem>>();
      const batchSize = 6;
      for (let i = 0; i < toProcess.length; i += batchSize) {
        const batch = toProcess.slice(i, i + batchSize);
        const pct = 10 + Math.round(((i + batch.length) / toProcess.length) * 65);
        setBusy({
          title: "AI Quality Scoring & Captioning",
          msg: `Analyzing images ${i + 1}-${i + batch.length} of ${toProcess.length} with Gemini 4 Hydrogen...`,
          pct,
        });

        const res = await fetch("/api/analyze-batch", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            triggerWord: bible.triggerWord,
            characterName: bible.characterName,
            items: batch.map((b) => ({
              id: b.id,
              name: b.name,
              base64: b.base64,
              mimeType: "image/jpeg",
            })),
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Analysis failed");
        for (const entry of data.analyses || []) {
          analysisMap.set(entry.id, {
            qualityScore: entry.qualityScore,
            angle: entry.angle,
            lighting: entry.lighting,
            expression: entry.expression,
            usability: entry.usability,
            caption: entry.caption,
            notes: entry.notes,
            selectedForLora: entry.usability !== "reject",
          });
        }
      }

      const updatedItems = items.map((it) =>
        analysisMap.has(it.id) ? { ...it, ...analysisMap.get(it.id)! } : it
      );
      const topIds = autoPickTopReferences(updatedItems, 12);
      const finalItems = updatedItems.map((it) => ({
        ...it,
        selectedForReference: topIds.has(it.id),
      }));
      setItems(finalItems);

      setBusy({
        title: "Synthesizing Character Bible",
        msg: `Building Character Bible from ${topIds.size} diverse face references...`,
        pct: 88,
      });
      const refs = finalItems.filter((it) => topIds.has(it.id));
      await synthesizeBibleFrom(refs);
      notify(`Analysis complete: ${toProcess.length} frames scored & Character Bible ready.`);
    } catch (err) {
      notify(`Analysis error: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setBusy(null);
    }
  };

  const synthesizeBibleFrom = async (refs: FaceItem[]) => {
    if (!refs.length) {
      notify("Pin at least 1 reference image first.");
      return;
    }
    const res = await fetch("/api/synthesize-bible", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        triggerWord: bible.triggerWord,
        characterName: bible.characterName,
        items: refs.slice(0, 10).map((r) => ({
          id: r.id,
          name: r.name,
          base64: r.base64,
          mimeType: "image/jpeg",
        })),
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Character Bible synthesis failed");
    setBible((prev) => ({ ...prev, ...data }));
  };

  const handleResynthBible = async () => {
    const refs = pinnedItems.length ? pinnedItems : items.filter((i) => !i.isDuplicate).slice(0, 8);
    setBusy({ title: "Synthesizing Character Bible", msg: `Using ${refs.length} references...`, pct: 45 });
    try {
      await synthesizeBibleFrom(refs);
      notify("Character Bible updated with Gemini 4 Hydrogen.");
    } catch (err) {
      notify(`Bible error: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setBusy(null);
    }
  };

  const togglePin = (id: string) => {
    setItems((prev) => {
      const target = prev.find((x) => x.id === id);
      if (!target) return prev;
      if (!target.selectedForReference && prev.filter((x) => x.selectedForReference).length >= 14) {
        notify("Maximum 14 face references supported by Nano Banana 2.1.");
        return prev;
      }
      return prev.map((x) =>
        x.id === id ? { ...x, selectedForReference: !x.selectedForReference } : x
      );
    });
  };

  const handleAutoPick = () => {
    const topIds = autoPickTopReferences(items, 12);
    setItems((prev) => prev.map((it) => ({ ...it, selectedForReference: topIds.has(it.id) })));
    notify(`Pinned top ${topIds.size} diverse face references.`);
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pinnedItems.length) {
      notify("Pin 1-14 face references in Face Dataset before generating.");
      return;
    }
    setBusy({
      title: `Generating with ${imageModel}`,
      msg: `Fusing ${pinnedItems.length} face references (${aspectRatio} · ${imageSize})...`,
      pct: 40,
    });
    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt,
          aspectRatio,
          imageSize,
          model: imageModel,
          bible,
          references: pinnedItems.slice(0, 14).map((r) => ({
            id: r.id,
            name: r.name,
            base64: r.base64,
            mimeType: "image/jpeg",
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Image generation failed");

      const id = crypto.randomUUID().slice(0, 8);
      const gen: StudioGeneration = {
        id,
        preset: activePreset,
        prompt,
        model: imageModel,
        aspectRatio,
        imageSize,
        referenceCount: data.referenceCount || pinnedItems.length,
        dataUrl: `data:${data.mimeType};base64,${data.base64}`,
        filename: `${bible.triggerWord}_${activePreset}_${id}.png`,
        createdAt: new Date().toISOString(),
      };
      setGenerations((prev) => [gen, ...prev]);
      notify(`Generated ${gen.filename}!`);
    } catch (err) {
      notify(`Generation failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setBusy(null);
    }
  };

  const handleExportLora = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stats.unique) {
      notify("Import face images before exporting LoRA dataset.");
      return;
    }
    setBusy({ title: "Packaging LoRA Dataset & Colab", msg: "Building captioned ZIP archive...", pct: 35 });
    try {
      const { blob, filename, count } = await buildLoraZipBlob(items, bible, bible.triggerWord);
      triggerBrowserDownload(blob, filename);

      setBusy({ title: "Packaging LoRA Dataset & Colab", msg: "Generating Colab .ipynb...", pct: 80 });
      const nbRes = await fetch("/api/colab-notebook", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          characterName: bible.characterName,
          triggerWord: bible.triggerWord,
          datasetZipName: filename,
          trainer,
          resolution,
          steps,
        }),
      });
      const notebook = await nbRes.json();
      const nbBlob = new Blob([JSON.stringify(notebook, null, 2)], {
        type: "application/x-ipynb+json",
      });
      const safeTrigger = bible.triggerWord.replace(/[^a-zA-Z0-9_-]/g, "") || "kdchar";
      triggerBrowserDownload(nbBlob, `train_${safeTrigger}_${trainer}_lora.ipynb`);

      notify(`Exported ${count} captioned images (.zip) + Google Colab notebook (.ipynb)!`);
    } catch (err) {
      notify(`Export failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setBusy(null);
    }
  };

  const openInspector = (id: string) => {
    setInspectedId(id);
    requestAnimationFrame(() => dialogRef.current?.showModal());
  };

  const updateItem = (id: string, patch: Partial<FaceItem>) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  };

  return (
    <div className="app-shell">
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/*,video/*,.zip"
        hidden
        onChange={(e) => {
          if (e.target.files) handleImportFiles(e.target.files);
          e.target.value = "";
        }}
      />
      <input
        ref={folderInputRef}
        type="file"
        multiple
        hidden
        {...({ webkitdirectory: "", directory: "" } as Record<string, string>)}
        onChange={(e) => {
          if (e.target.files) handleImportFiles(e.target.files);
          e.target.value = "";
        }}
      />

      <aside className="sidebar" aria-label="Studio navigation">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">KD</span>
          <div>
            <p className="brand-title">KD Character Studio</p>
            <p className="brand-sub">AI Studio &middot; Gemini &middot; LoRA</p>
          </div>
        </div>

        <nav className="nav-menu" aria-label="Workspace views">
          {(
            [
              ["overview", "01", "Overview & Pipeline", null],
              ["dataset", "02", "Face Dataset", stats.unique],
              ["bible", "03", "Character Bible", null],
              ["studio", "04", "Character Studio", generations.length],
              ["export", "05", "LoRA & Colab", null],
            ] as const
          ).map(([key, idx, label, count]) => (
            <button
              key={key}
              type="button"
              className={`nav-btn ${view === key ? "is-active" : ""}`}
              aria-current={view === key ? "page" : undefined}
              onClick={() => setView(key)}
            >
              <span className="nav-index">{idx}</span>
              <span>{label}</span>
              {count !== null && <span className="nav-badge">{count}</span>}
            </button>
          ))}
        </nav>

        <section className="sidebar-status" aria-label="Environment connections">
          <h2 className="eyebrow">Runtime Status</h2>
          <ul className="status-list">
            <li>
              <span className={`status-dot ${geminiReady ? "is-ok" : "is-bad"}`} aria-hidden="true" />
              <span>Gemini API</span>
              <span className="status-val">
                {geminiReady === null ? "Checking..." : geminiReady ? "Ready" : "Set Secret"}
              </span>
            </li>
            <li>
              <span className="status-dot is-ok" aria-hidden="true" />
              <span>AI Studio Runtime</span>
              <span className="status-val">Node + Vite</span>
            </li>
          </ul>
          <div className="folder-links">
            <a
              href={`https://drive.google.com/drive/folders/${DEFAULT_DRIVE_LINKS.faceId}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              Open Drive face/
            </a>
            <a
              href={`https://drive.google.com/drive/folders/${DEFAULT_DRIVE_LINKS.outputId}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              Open Drive output/
            </a>
          </div>
        </section>
      </aside>

      <div className="workspace-column">
        <header className="topbar">
          <div>
            <h1>{VIEW_META[view].title}</h1>
            <p className="topbar-sub">{VIEW_META[view].subtitle}</p>
          </div>
          <div className="topbar-actions">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => fileInputRef.current?.click()}
            >
              Import Photos / ZIP
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={Boolean(busy) || stats.unique === 0}
              onClick={handleAnalyzeAll}
            >
              Run AI Analysis
            </button>
          </div>
        </header>

        {busy && (
          <section className="job-banner" aria-live="polite">
            <div className="job-banner-head">
              <strong>{busy.title}</strong>
              <span className="mono">{busy.pct}%</span>
            </div>
            <progress value={busy.pct} max={100} />
            <p className="muted mono">{busy.msg}</p>
          </section>
        )}

        <main className="main-content">
          {view === "overview" && (
            <>
              <div className="metrics-strip">
                <article className="metric-card">
                  <p className="eyebrow">Unique Face Frames</p>
                  <p className="metric-value">{stats.unique}</p>
                  <p className="metric-note">{stats.duplicates} duplicates filtered</p>
                </article>
                <article className="metric-card">
                  <p className="eyebrow">AI Scored &amp; Captioned</p>
                  <p className="metric-value">{stats.analyzed}</p>
                  <p className="metric-note">Gemini 4 Hydrogen</p>
                </article>
                <article className="metric-card">
                  <p className="eyebrow">Pinned Face Refs</p>
                  <p className="metric-value">{stats.pinned} / 14</p>
                  <p className="metric-note">Nano Banana 2.1 fusion</p>
                </article>
                <article className="metric-card">
                  <p className="eyebrow">LoRA Ready Images</p>
                  <p className="metric-value">{stats.loraReady}</p>
                  <p className="metric-note">{generations.length} studio outputs</p>
                </article>
              </div>

              <div className="two-col">
                <article className="panel">
                  <div className="panel-head">
                    <h2>4-Step Training Workflow</h2>
                    <span className="mono tag">trigger: {bible.triggerWord}</span>
                  </div>
                  <ol className="pipeline-steps">
                    <li className="step-row">
                      <span className="step-num">1</span>
                      <div className="step-body">
                        <h3>Import Face Photos, Folder, or Drive ZIP</h3>
                        <p>
                          Drop your <code>kdchar_flux_lora_dataset_*.zip</code> from Drive{" "}
                          <code>output/</code> or select a local face folder. Deduplicates automatically.
                        </p>
                      </div>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => fileInputRef.current?.click()}
                      >
                        Import
                      </button>
                    </li>
                    <li className="step-row">
                      <span className="step-num">2</span>
                      <div className="step-body">
                        <h3>AI Quality Score, Caption &amp; Character Bible</h3>
                        <p>
                          Gemini 4 Hydrogen scores face clarity, tags head angles, writes LoRA captions,
                          pins the top 12 diverse refs, and writes the Character Bible.
                        </p>
                      </div>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        disabled={Boolean(busy) || stats.unique === 0}
                        onClick={handleAnalyzeAll}
                      >
                        Analyze
                      </button>
                    </li>
                    <li className="step-row">
                      <span className="step-num">3</span>
                      <div className="step-body">
                        <h3>Generate Consistent Character Assets</h3>
                        <p>
                          Create 4-angle turnarounds, 6-expression grids, and custom scenes with Nano
                          Banana 2.1 multi-reference identity lock.
                        </p>
                      </div>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => setView("studio")}
                      >
                        Open Studio
                      </button>
                    </li>
                    <li className="step-row">
                      <span className="step-num">4</span>
                      <div className="step-body">
                        <h3>Export Captioned LoRA ZIP &amp; Colab Notebook</h3>
                        <p>
                          Download a ready-to-train FLUX.1-dev or SDXL dataset archive + Colab GPU
                          notebook to upload into your Drive <code>output/</code> folder.
                        </p>
                      </div>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => setView("export")}
                      >
                        Export Pack
                      </button>
                    </li>
                  </ol>
                </article>

                <article className="panel">
                  <div className="panel-head">
                    <h2>Character Identity Settings</h2>
                  </div>
                  <div className="form-stack">
                    <div className="field-row">
                      <label htmlFor="cfg-name">Character Name</label>
                      <input
                        id="cfg-name"
                        type="text"
                        value={bible.characterName}
                        onChange={(e) =>
                          setBible((prev) => ({ ...prev, characterName: e.target.value }))
                        }
                      />
                    </div>
                    <div className="field-row">
                      <label htmlFor="cfg-trigger">LoRA Trigger Word</label>
                      <input
                        id="cfg-trigger"
                        type="text"
                        className="mono"
                        value={bible.triggerWord}
                        onChange={(e) =>
                          setBible((prev) => ({ ...prev, triggerWord: e.target.value }))
                        }
                      />
                    </div>
                    <div
                      className={`dropzone ${isDragging ? "is-over" : ""}`}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setIsDragging(true);
                      }}
                      onDragLeave={() => setIsDragging(false)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setIsDragging(false);
                        if (e.dataTransfer.files.length) handleImportFiles(e.dataTransfer.files);
                      }}
                    >
                      <p className="eyebrow">Quick Drop Zone</p>
                      <p className="muted">
                        Drag &amp; drop JPG/PNG/WebP photos, MP4/MOV clips, or your Drive dataset{" "}
                        <code>.zip</code> right here
                      </p>
                      <div className="toolbar-actions">
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => fileInputRef.current?.click()}
                        >
                          Choose Files / ZIP
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => folderInputRef.current?.click()}
                        >
                          Choose Face Folder
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              </div>
            </>
          )}

          {view === "dataset" && (
            <>
              <div className="toolbar">
                <search>
                  <form className="filter-bar" onSubmit={(e) => e.preventDefault()}>
                    <label className="sr-only" htmlFor="filter-q">
                      Search frames
                    </label>
                    <input
                      id="filter-q"
                      type="search"
                      placeholder="Search filename, angle, caption..."
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                    />
                    <select
                      aria-label="Filter by status"
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                    >
                      <option value="unique">Unique frames only</option>
                      <option value="pinned">Pinned face refs</option>
                      <option value="keep">Usability: Keep</option>
                      <option value="review">Usability: Review</option>
                      <option value="reject">Usability: Reject</option>
                      <option value="duplicates">Duplicates only</option>
                      <option value="all">All frames</option>
                    </select>
                    <select
                      aria-label="Filter by angle"
                      value={angleFilter}
                      onChange={(e) => setAngleFilter(e.target.value)}
                    >
                      <option value="all">All angles</option>
                      <option value="front">Front</option>
                      <option value="three-quarter">Three-quarter</option>
                      <option value="profile">Profile</option>
                      <option value="other">Other</option>
                    </select>
                  </form>
                </search>
                <div className="toolbar-actions">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => folderInputRef.current?.click()}
                  >
                    Add Folder
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={!stats.unique}
                    onClick={handleAutoPick}
                  >
                    Auto-Pick Top 12
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={Boolean(busy) || !stats.unique}
                    onClick={handleAnalyzeAll}
                  >
                    AI Score &amp; Caption
                  </button>
                </div>
              </div>

              {filteredItems.length === 0 ? (
                <div className="panel">
                  <p className="muted">
                    {items.length
                      ? "No frames match your filters."
                      : "No face photos imported yet. Click 'Import Photos / ZIP' or drop your Drive dataset ZIP."}
                  </p>
                </div>
              ) : (
                <div className="contact-sheet">
                  {filteredItems.map((it) => {
                    const scoreClass =
                      it.qualityScore == null
                        ? ""
                        : it.qualityScore >= 75
                          ? "score-high"
                          : it.qualityScore >= 55
                            ? "score-mid"
                            : "score-low";
                    return (
                      <article
                        key={it.id}
                        className={`frame-card ${it.selectedForReference ? "is-pinned" : ""} ${
                          it.isDuplicate ? "is-duplicate" : ""
                        }`}
                      >
                        <div
                          className="frame-thumb-wrap"
                          onClick={() => openInspector(it.id)}
                        >
                          <img
                            src={it.thumbUrl}
                            alt={it.name}
                            width={420}
                            height={525}
                            loading="lazy"
                          />
                          <div className="frame-badges">
                            <span className="badge">
                              {it.isDuplicate ? "DUP" : it.originalExt}
                            </span>
                            <span className={`badge ${scoreClass}`}>
                              {it.qualityScore ?? it.usability}
                            </span>
                          </div>
                        </div>
                        <div className="frame-body">
                          <p className="frame-name">{it.name}</p>
                          <p className="mono muted">
                            {it.angle} &middot; {it.width}x{it.height}
                          </p>
                          <p className="frame-caption">
                            {it.caption || it.notes || "Awaiting AI captioning"}
                          </p>
                          <div className="frame-actions">
                            <button
                              type="button"
                              className={`btn btn-sm ${
                                it.selectedForReference ? "btn-primary" : "btn-secondary"
                              }`}
                              onClick={() => togglePin(it.id)}
                            >
                              {it.selectedForReference ? "Pinned Ref" : "Pin Ref"}
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm btn-secondary"
                              onClick={() => openInspector(it.id)}
                            >
                              Inspect
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {view === "bible" && (
            <article className="panel">
              <div className="panel-head">
                <div>
                  <h2>Character Identity Bible</h2>
                  <p className="muted">
                    Synthesized from your pinned face references and injected into Nano Banana 2.1 prompts.
                  </p>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={Boolean(busy) || stats.unique === 0}
                  onClick={handleResynthBible}
                >
                  Re-Synthesize with Gemini
                </button>
              </div>
              <div className="bible-grid">
                <div className="field-row span-2">
                  <label htmlFor="b-summary">Executive Character Summary</label>
                  <textarea
                    id="b-summary"
                    rows={3}
                    value={bible.summary}
                    onChange={(e) => setBible((p) => ({ ...p, summary: e.target.value }))}
                  />
                </div>
                <div className="field-row">
                  <label htmlFor="b-age">Apparent Age Range</label>
                  <input
                    id="b-age"
                    type="text"
                    value={bible.ageRange}
                    onChange={(e) => setBible((p) => ({ ...p, ageRange: e.target.value }))}
                  />
                </div>
                <div className="field-row">
                  <label htmlFor="b-skin">Skin Tone &amp; Texture</label>
                  <input
                    id="b-skin"
                    type="text"
                    value={bible.skinTone}
                    onChange={(e) => setBible((p) => ({ ...p, skinTone: e.target.value }))}
                  />
                </div>
                <div className="field-row">
                  <label htmlFor="b-face">Face Structure &amp; Jawline</label>
                  <textarea
                    id="b-face"
                    rows={2}
                    value={bible.faceStructure}
                    onChange={(e) => setBible((p) => ({ ...p, faceStructure: e.target.value }))}
                  />
                </div>
                <div className="field-row">
                  <label htmlFor="b-eyes">Eyes &amp; Eyebrows</label>
                  <textarea
                    id="b-eyes"
                    rows={2}
                    value={bible.eyes}
                    onChange={(e) => setBible((p) => ({ ...p, eyes: e.target.value }))}
                  />
                </div>
                <div className="field-row">
                  <label htmlFor="b-hair">Hair Style &amp; Color</label>
                  <textarea
                    id="b-hair"
                    rows={2}
                    value={bible.hair}
                    onChange={(e) => setBible((p) => ({ ...p, hair: e.target.value }))}
                  />
                </div>
                <div className="field-row">
                  <label htmlFor="b-feat">Distinctive Features</label>
                  <textarea
                    id="b-feat"
                    rows={2}
                    value={bible.distinctiveFeatures}
                    onChange={(e) =>
                      setBible((p) => ({ ...p, distinctiveFeatures: e.target.value }))
                    }
                  />
                </div>
                <div className="field-row span-2">
                  <label htmlFor="b-anchor">Identity Consistency Prompt Anchor</label>
                  <textarea
                    id="b-anchor"
                    rows={3}
                    value={bible.consistencyPrompt}
                    onChange={(e) =>
                      setBible((p) => ({ ...p, consistencyPrompt: e.target.value }))
                    }
                  />
                </div>
                <div className="field-row span-2">
                  <label htmlFor="b-neg">Negative Traits (Avoid)</label>
                  <input
                    id="b-neg"
                    type="text"
                    value={bible.negativeTraits}
                    onChange={(e) => setBible((p) => ({ ...p, negativeTraits: e.target.value }))}
                  />
                </div>
              </div>
            </article>
          )}

          {view === "studio" && (
            <div className="studio-layout">
              <article className="panel">
                <div className="panel-head">
                  <h2>Nano Banana 2.1 Studio</h2>
                  <span className="mono tag">{pinnedItems.length} / 14 refs</span>
                </div>

                <div className="preset-chips">
                  {STUDIO_PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      className={`chip ${activePreset === p.id ? "is-active" : ""}`}
                      onClick={() => {
                        setActivePreset(p.id);
                        setPrompt(p.prompt);
                        setAspectRatio(p.aspectRatio);
                      }}
                    >
                      {p.name}
                    </button>
                  ))}
                </div>

                <form className="form-stack" onSubmit={handleGenerate}>
                  <div className="field-row">
                    <label htmlFor="st-prompt">Scene &amp; Pose Directive</label>
                    <textarea
                      id="st-prompt"
                      rows={5}
                      required
                      value={prompt}
                      onChange={(e) => setPrompt(e.target.value)}
                    />
                  </div>
                  <div className="inline-grid-3">
                    <div className="field-row">
                      <label htmlFor="st-model">Model</label>
                      <select
                        id="st-model"
                        value={imageModel}
                        onChange={(e) => setImageModel(e.target.value)}
                      >
                        <option value="gemini-nano-banana-2.1">Nano Banana 2.1</option>
                        <option value="gemini-3-pro-image">Nano Banana Pro</option>
                      </select>
                    </div>
                    <div className="field-row">
                      <label htmlFor="st-aspect">Aspect Ratio</label>
                      <select
                        id="st-aspect"
                        value={aspectRatio}
                        onChange={(e) => setAspectRatio(e.target.value)}
                      >
                        <option value="3:4">3:4 Portrait</option>
                        <option value="1:1">1:1 Square</option>
                        <option value="4:5">4:5 Editorial</option>
                        <option value="3:2">3:2 Contact Sheet</option>
                        <option value="16:9">16:9 Turnaround</option>
                        <option value="9:16">9:16 Vertical</option>
                      </select>
                    </div>
                    <div className="field-row">
                      <label htmlFor="st-size">Resolution</label>
                      <select
                        id="st-size"
                        value={imageSize}
                        onChange={(e) => setImageSize(e.target.value)}
                      >
                        <option value="1K">1K (Fast)</option>
                        <option value="2K">2K (High)</option>
                        <option value="4K">4K (Ultra)</option>
                      </select>
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="btn btn-primary btn-block"
                    disabled={Boolean(busy) || pinnedItems.length === 0}
                  >
                    Generate Consistent Portrait
                  </button>
                </form>

                <div>
                  <p className="eyebrow">Active Reference Pack</p>
                  {pinnedItems.length === 0 ? (
                    <p className="muted">Pin 1-14 face frames in Face Dataset first.</p>
                  ) : (
                    <div className="pinned-strip" style={{ marginBlockStart: "0.45rem" }}>
                      {pinnedItems.map((it) => (
                        <img
                          key={it.id}
                          src={it.thumbUrl}
                          alt={it.name}
                          width={64}
                          height={64}
                        />
                      ))}
                    </div>
                  )}
                </div>
              </article>

              <article className="panel">
                <div className="panel-head">
                  <h2>Generated Character Gallery</h2>
                  <span className="muted">{generations.length} assets</span>
                </div>
                {generations.length === 0 ? (
                  <p className="muted">
                    No generated portraits yet. Pick a preset on the left and click Generate.
                  </p>
                ) : (
                  <div className="output-gallery">
                    {generations.map((g) => (
                      <article key={g.id} className="gen-card">
                        <a href={g.dataUrl} download={g.filename}>
                          <img src={g.dataUrl} alt={g.preset} width={480} height={640} />
                        </a>
                        <div className="gen-card-body">
                          <p className="mono muted">
                            {g.preset} &middot; {g.aspectRatio} &middot; {g.imageSize} &middot;{" "}
                            {g.referenceCount} refs
                          </p>
                          <p className="frame-caption">{g.prompt}</p>
                          <div className="gen-footer">
                            <a href={g.dataUrl} download={g.filename}>
                              Download PNG
                            </a>
                            <button
                              type="button"
                              className="btn btn-sm btn-secondary"
                              onClick={() =>
                                setGenerations((prev) => prev.filter((x) => x.id !== g.id))
                              }
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </article>
            </div>
          )}

          {view === "export" && (
            <div className="two-col">
              <article className="panel">
                <div className="panel-head">
                  <h2>Export LoRA Dataset &amp; Colab Trainer</h2>
                </div>
                <p className="muted">
                  Packages <strong>{stats.loraReady}</strong> curated training frames with{" "}
                  <code>.txt</code> captions, <code>metadata.jsonl</code>, and{" "}
                  <code>character_bible.json</code> into a ZIP plus a ready-to-run Google Colab GPU
                  notebook.
                </p>
                <form className="form-stack" onSubmit={handleExportLora}>
                  <div className="inline-grid-3">
                    <div className="field-row">
                      <label htmlFor="ex-trainer">Base Model</label>
                      <select
                        id="ex-trainer"
                        value={trainer}
                        onChange={(e) =>
                          setTrainer(e.target.value === "sdxl" ? "sdxl" : "flux")
                        }
                      >
                        <option value="flux">FLUX.1-dev (ai-toolkit)</option>
                        <option value="sdxl">SDXL 1.0 (ai-toolkit)</option>
                      </select>
                    </div>
                    <div className="field-row">
                      <label htmlFor="ex-res">Resolution</label>
                      <select
                        id="ex-res"
                        value={resolution}
                        onChange={(e) => setResolution(Number(e.target.value))}
                      >
                        <option value={1024}>1024px</option>
                        <option value={768}>768px</option>
                        <option value={512}>512px</option>
                      </select>
                    </div>
                    <div className="field-row">
                      <label htmlFor="ex-steps">Steps</label>
                      <input
                        id="ex-steps"
                        type="number"
                        min={200}
                        max={5000}
                        step={100}
                        value={steps}
                        onChange={(e) => setSteps(Number(e.target.value))}
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={Boolean(busy) || stats.unique === 0}
                  >
                    Download LoRA ZIP + Colab Notebook
                  </button>
                </form>
              </article>

              <article className="panel">
                <div className="panel-head">
                  <h2>Google Drive Folders</h2>
                </div>
                <p className="muted">
                  Upload exported ZIPs, Colab notebooks, and generated PNGs directly into your{" "}
                  <code>Kd porrtrait training/output/</code> folder, or enable Google Drive in AI
                  Studio Build&apos;s Integrations sidebar for live OAuth Drive sync.
                </p>
                <div className="form-stack">
                  <a
                    className="btn btn-secondary"
                    href={`https://drive.google.com/drive/folders/${DEFAULT_DRIVE_LINKS.faceId}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Open Drive face/ ({DEFAULT_DRIVE_LINKS.faceId.slice(0, 10)}...)
                  </a>
                  <a
                    className="btn btn-primary"
                    href={`https://drive.google.com/drive/folders/${DEFAULT_DRIVE_LINKS.outputId}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Open Drive output/ ({DEFAULT_DRIVE_LINKS.outputId.slice(0, 10)}...)
                  </a>
                </div>
              </article>
            </div>
          )}
        </main>
      </div>

      <dialog
        ref={dialogRef}
        id="inspector-dialog"
        {...({ closedby: "any" } as Record<string, string>)}
        aria-labelledby="inspector-title"
      >
        {inspectedItem && (
          <div className="dialog-shell">
            <div className="dialog-head">
              <h2 id="inspector-title">{inspectedItem.name}</h2>
              <form method="dialog">
                <button type="submit" className="btn btn-secondary">
                  Close
                </button>
              </form>
            </div>
            <div className="dialog-body">
              <figure className="dialog-figure">
                <img src={inspectedItem.dataUrl} alt={inspectedItem.name} />
                <figcaption className="mono muted" style={{ marginBlockStart: "0.5rem" }}>
                  {inspectedItem.originalExt} &middot; {inspectedItem.width}x{inspectedItem.height}{" "}
                  &middot; angle: {inspectedItem.angle} &middot; score:{" "}
                  {inspectedItem.qualityScore ?? "n/a"}
                </figcaption>
              </figure>
              <div className="form-stack">
                <div className="field-row">
                  <label htmlFor="insp-use">Usability</label>
                  <select
                    id="insp-use"
                    value={inspectedItem.usability}
                    onChange={(e) =>
                      updateItem(inspectedItem.id, {
                        usability: e.target.value as FaceItem["usability"],
                      })
                    }
                  >
                    <option value="keep">Keep</option>
                    <option value="review">Review</option>
                    <option value="reject">Reject</option>
                    <option value="pending">Pending</option>
                  </select>
                </div>
                <label className="checkbox-row">
                  <input
                    type="checkbox"
                    checked={inspectedItem.selectedForReference}
                    onChange={() => togglePin(inspectedItem.id)}
                  />
                  <span>Pin as Gemini Reference (max 14)</span>
                </label>
                <label className="checkbox-row">
                  <input
                    type="checkbox"
                    checked={inspectedItem.selectedForLora}
                    onChange={(e) =>
                      updateItem(inspectedItem.id, { selectedForLora: e.target.checked })
                    }
                  />
                  <span>Include in LoRA Training Export</span>
                </label>
                <div className="field-row">
                  <label htmlFor="insp-cap">LoRA Caption</label>
                  <textarea
                    id="insp-cap"
                    rows={4}
                    value={inspectedItem.caption}
                    onChange={(e) => updateItem(inspectedItem.id, { caption: e.target.value })}
                  />
                </div>
                <div className="field-row">
                  <label htmlFor="insp-notes">Notes</label>
                  <input
                    id="insp-notes"
                    type="text"
                    value={inspectedItem.notes}
                    onChange={(e) => updateItem(inspectedItem.id, { notes: e.target.value })}
                  />
                </div>
              </div>
            </div>
          </div>
        )}
      </dialog>

      <div className="toast-region" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className="toast">
            {t.text}
          </div>
        ))}
      </div>
    </div>
  );
}
