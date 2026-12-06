const VIEW_META = {
  overview: {
    title: "Overview & Pipeline",
    subtitle: "Kd porrtrait training — Sync face photos, lock character identity, generate assets & export LoRA pack.",
  },
  dataset: {
    title: "Face Dataset Curation",
    subtitle: "Review converted HEIC/JPG/PNG/MOV frames, pin up to 14 face references, and refine LoRA captions.",
  },
  bible: {
    title: "Character Bible",
    subtitle: "Structured identity blueprint synthesized by Gemini 4 Hydrogen for multi-shot continuity.",
  },
  studio: {
    title: "Character Studio",
    subtitle: "Generate turnaround sheets, expression grids, and custom scenes with Nano Banana 2.1 multi-reference fusion.",
  },
  export: {
    title: "LoRA Export & Drive Output",
    subtitle: "Build captioned training archives + Google Colab GPU notebooks synced directly to Drive output/.",
  },
};

const appState = {
  view: "overview",
  status: null,
  data: null,
  presets: [],
  activePreset: "turnaround_sheet",
  activeJobId: null,
  pollTimer: null,
};

async function api(path, options = {}) {
  const res = await fetch(path, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options,
  });
  if (!res.ok) {
    let detail = res.statusText;
    try {
      const err = await res.json();
      detail = err.detail || JSON.stringify(err);
    } catch {
      // keep statusText
    }
    throw new Error(detail);
  }
  return res.json();
}

function toast(msg) {
  const region = document.getElementById("toast-region");
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = msg;
  region.appendChild(el);
  setTimeout(() => el.remove(), 3600);
}

function setView(viewName) {
  appState.view = viewName;
  document.querySelectorAll(".view").forEach((el) => {
    el.classList.toggle("is-active", el.id === `view-${viewName}`);
  });
  document.querySelectorAll(".nav-btn").forEach((btn) => {
    const active = btn.dataset.view === viewName;
    btn.classList.toggle("is-active", active);
    if (active) {
      btn.setAttribute("aria-current", "page");
    } else {
      btn.removeAttribute("aria-current");
    }
  });
  const meta = VIEW_META[viewName] || VIEW_META.overview;
  document.getElementById("page-title").textContent = meta.title;
  document.getElementById("page-subtitle").textContent = meta.subtitle;

  if (viewName === "export") {
    loadDriveOutputFolder();
  }
}

async function refreshAll() {
  const [status, data, jobs] = await Promise.all([
    api("/api/status"),
    api("/api/state"),
    api("/api/jobs"),
  ]);
  appState.status = status;
  appState.data = data;

  renderStatus(status);
  renderProjectForm(data.project);
  renderJobs(jobs);
  renderDataset();
  renderBible(data.character_bible);
  renderStudio();
  renderExportsHistory(data.exports || []);

  const running = jobs.find((j) => j.status === "running" || j.status === "queued");
  if (running) {
    trackJob(running.id);
  }
}

function renderStatus(status) {
  const dotDrive = document.getElementById("dot-drive");
  dotDrive.className = `status-dot ${status.drive_connected ? "is-ok" : "is-bad"}`;
  document.getElementById("txt-drive").textContent = status.drive_connected ? "Connected" : "Offline";

  const dotGemini = document.getElementById("dot-gemini");
  dotGemini.className = `status-dot ${status.gemini_configured ? "is-ok" : "is-bad"}`;
  document.getElementById("txt-gemini").textContent = status.gemini_configured ? "Ready" : "Missing Key";

  const c = status.counts;
  document.getElementById("m-unique").textContent = c.unique_frames;
  document.getElementById("m-dups").textContent = `${c.duplicates} duplicates filtered`;
  document.getElementById("m-analyzed").textContent = c.analyzed;
  document.getElementById("m-refs").textContent = `${c.selected_references} / 14`;
  document.getElementById("m-lora").textContent = c.lora_ready;
  document.getElementById("m-gens").textContent = `${c.generations} studio outputs`;

  document.getElementById("nav-count-dataset").textContent = c.unique_frames;
  document.getElementById("nav-count-gens").textContent = c.generations;
  document.getElementById("trigger-pill").textContent = `trigger: ${status.project.trigger_word}`;
  document.getElementById("studio-ref-count").textContent = `${c.selected_references} / 14 refs pinned`;

  document.getElementById("link-drive-face").href =
    `https://drive.google.com/drive/folders/${status.project.drive_face_folder_id}`;
  document.getElementById("link-drive-output").href =
    `https://drive.google.com/drive/folders/${status.project.drive_output_folder_id}`;
}

function renderProjectForm(project) {
  document.getElementById("cfg-char-name").value = project.character_name || "";
  document.getElementById("cfg-trigger").value = project.trigger_word || "";
  document.getElementById("cfg-root-id").value = project.drive_root_folder_id || "";
  document.getElementById("cfg-face-id").value = project.drive_face_folder_id || "";
  document.getElementById("cfg-output-id").value = project.drive_output_folder_id || "";
}

function renderJobs(jobs) {
  const list = document.getElementById("job-history-list");
  list.replaceChildren();
  if (!jobs.length) {
    const li = document.createElement("li");
    li.className = "muted";
    li.textContent = "No background jobs run yet.";
    list.appendChild(li);
    return;
  }
  for (const job of jobs.slice(0, 6)) {
    const li = document.createElement("li");
    const left = document.createElement("div");
    const title = document.createElement("strong");
    title.textContent = job.title;
    const msg = document.createElement("div");
    msg.className = "muted";
    msg.textContent = job.message || job.status;
    left.append(title, msg);

    const badge = document.createElement("span");
    badge.className = "mono tag";
    badge.textContent = job.status;
    li.append(left, badge);
    list.appendChild(li);
  }
}

function trackJob(jobId) {
  appState.activeJobId = jobId;
  if (appState.pollTimer) clearInterval(appState.pollTimer);

  const poll = async () => {
    try {
      const job = await api(`/api/jobs/${jobId}`);
      const banner = document.getElementById("job-banner");
      banner.hidden = false;
      document.getElementById("job-banner-title").textContent = job.title;
      document.getElementById("job-banner-pct").textContent = `${job.progress}%`;
      document.getElementById("job-banner-progress").value = job.progress;
      document.getElementById("job-banner-msg").textContent = job.message || "";

      if (job.status === "completed" || job.status === "failed") {
        clearInterval(appState.pollTimer);
        appState.pollTimer = null;
        if (job.status === "completed") {
          toast(`Completed: ${job.title}`);
        } else {
          toast(`Job failed: ${job.error || job.message}`);
        }
        await refreshAll();
        if (appState.view === "export") {
          loadDriveOutputFolder();
        }
        setTimeout(() => {
          if (!appState.pollTimer) banner.hidden = true;
        }, 4500);
      }
    } catch {
      clearInterval(appState.pollTimer);
      appState.pollTimer = null;
    }
  };

  poll();
  appState.pollTimer = setInterval(poll, 1600);
}

function renderDataset() {
  const grid = document.getElementById("dataset-grid");
  grid.replaceChildren();
  const items = appState.data?.items || [];
  const q = document.getElementById("filter-search").value.trim().toLowerCase();
  const statusFilter = document.getElementById("filter-status").value;
  const angleFilter = document.getElementById("filter-angle").value;

  const filtered = items.filter((it) => {
    if (statusFilter === "unique" && it.is_duplicate) return false;
    if (statusFilter === "pinned" && !it.selected_for_reference) return false;
    if (statusFilter === "duplicates" && !it.is_duplicate) return false;
    if (["keep", "review", "reject"].includes(statusFilter) && it.usability !== statusFilter) return false;
    if (angleFilter !== "all" && it.angle !== angleFilter) return false;
    if (q) {
      const hay = `${it.source_name} ${it.angle} ${it.caption} ${it.notes}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if (!filtered.length) {
    const empty = document.createElement("p");
    empty.className = "muted";
    empty.textContent = items.length
      ? "No frames match the current filters."
      : "No synced images yet. Click 'Sync Drive face/' to download and convert your face folder.";
    grid.appendChild(empty);
    return;
  }

  for (const it of filtered) {
    const card = document.createElement("article");
    card.className = "frame-card";
    if (it.selected_for_reference) card.classList.add("is-pinned");
    if (it.is_duplicate) card.classList.add("is-duplicate");

    const thumbWrap = document.createElement("div");
    thumbWrap.className = "frame-thumb-wrap";
    thumbWrap.dataset.inspectId = it.id;

    const img = document.createElement("img");
    img.src = `/media/thumbs/${encodeURIComponent(it.thumb_file)}`;
    img.alt = it.source_name;
    img.width = 440;
    img.height = 550;
    img.loading = "lazy";

    const badges = document.createElement("div");
    badges.className = "frame-badges";

    const extBadge = document.createElement("span");
    extBadge.className = "badge";
    extBadge.textContent = it.is_duplicate ? "DUP" : it.original_ext;

    const scoreBadge = document.createElement("span");
    scoreBadge.className = "badge";
    if (it.quality_score != null) {
      scoreBadge.textContent = `${it.quality_score}`;
      if (it.quality_score >= 75) scoreBadge.classList.add("score-high");
      else if (it.quality_score >= 55) scoreBadge.classList.add("score-mid");
      else scoreBadge.classList.add("score-low");
    } else {
      scoreBadge.textContent = it.usability;
    }

    badges.append(extBadge, scoreBadge);
    thumbWrap.append(img, badges);

    const body = document.createElement("div");
    body.className = "frame-body";

    const name = document.createElement("p");
    name.className = "frame-name";
    name.textContent = it.source_name;

    const meta = document.createElement("div");
    meta.className = "frame-meta mono";
    meta.textContent = `${it.angle} · ${it.width}x${it.height}`;

    const cap = document.createElement("p");
    cap.className = "frame-caption";
    cap.textContent = it.caption || it.notes || "Awaiting AI captioning";

    const actions = document.createElement("div");
    actions.className = "frame-actions";

    const pinBtn = document.createElement("button");
    pinBtn.type = "button";
    pinBtn.className = `btn btn-sm ${it.selected_for_reference ? "btn-primary" : "btn-secondary"}`;
    pinBtn.textContent = it.selected_for_reference ? "Pinned Ref" : "Pin Ref";
    pinBtn.dataset.toggleRef = it.id;

    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "btn btn-sm btn-secondary";
    editBtn.textContent = "Inspect";
    editBtn.dataset.inspectId = it.id;

    actions.append(pinBtn, editBtn);
    body.append(name, meta, cap, actions);
    card.append(thumbWrap, body);
    grid.appendChild(card);
  }
}

function openInspector(itemId) {
  const item = (appState.data?.items || []).find((x) => x.id === itemId);
  if (!item) return;

  document.getElementById("inspector-title").textContent = item.source_name;
  document.getElementById("insp-id").value = item.id;
  document.getElementById("insp-img").src = `/media/processed/${encodeURIComponent(item.processed_file)}`;
  document.getElementById("insp-img").alt = item.source_name;
  document.getElementById("insp-meta").textContent =
    `${item.original_ext} · ${item.width}x${item.height} · angle: ${item.angle} · score: ${item.quality_score ?? "n/a"} · ${item.is_duplicate ? "DUPLICATE" : "unique"}`;
  document.getElementById("insp-usability").value = item.usability || "pending";
  document.getElementById("insp-ref").checked = Boolean(item.selected_for_reference);
  document.getElementById("insp-lora").checked = Boolean(item.selected_for_lora);
  document.getElementById("insp-caption").value = item.caption || "";
  document.getElementById("insp-notes").value = item.notes || "";
  document.getElementById("insp-feedback").textContent = "";

  document.getElementById("inspector-dialog").showModal();
}

function renderBible(bible) {
  if (!bible) return;
  document.getElementById("b-summary").value = bible.summary || "";
  document.getElementById("b-age").value = bible.age_range || "";
  document.getElementById("b-skin").value = bible.skin_tone || "";
  document.getElementById("b-face").value = bible.face_structure || "";
  document.getElementById("b-eyes").value = bible.eyes || "";
  document.getElementById("b-hair").value = bible.hair || "";
  document.getElementById("b-features").value = bible.distinctive_features || "";
  document.getElementById("b-style").value = bible.style_vibe || "";
  document.getElementById("b-consistency").value = bible.consistency_prompt || "";
  document.getElementById("b-negative").value = bible.negative_traits || "";
}

function renderPresets() {
  const wrap = document.getElementById("preset-chips");
  wrap.replaceChildren();
  for (const preset of appState.presets) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `chip ${preset.id === appState.activePreset ? "is-active" : ""}`;
    btn.textContent = preset.name;
    btn.dataset.presetId = preset.id;
    wrap.appendChild(btn);
  }
}

function applyPreset(presetId) {
  const preset = appState.presets.find((p) => p.id === presetId);
  if (!preset) return;
  appState.activePreset = preset.id;
  document.getElementById("st-prompt").value = preset.prompt;
  document.getElementById("st-aspect").value = preset.aspect_ratio;
  renderPresets();
}

function renderStudio() {
  const strip = document.getElementById("studio-pinned-strip");
  strip.replaceChildren();
  const pinned = (appState.data?.items || []).filter((it) => it.selected_for_reference);
  if (!pinned.length) {
    const p = document.createElement("p");
    p.className = "muted";
    p.textContent = "Pin up to 14 face frames in Face Dataset first.";
    strip.appendChild(p);
  } else {
    for (const it of pinned) {
      const img = document.createElement("img");
      img.src = `/media/thumbs/${encodeURIComponent(it.thumb_file)}`;
      img.alt = it.source_name;
      img.width = 64;
      img.height = 64;
      img.loading = "lazy";
      strip.appendChild(img);
    }
  }

  const gallery = document.getElementById("studio-gallery");
  gallery.replaceChildren();
  const gens = appState.data?.generations || [];
  document.getElementById("gallery-count-label").textContent = `${gens.length} assets`;

  if (!gens.length) {
    const p = document.createElement("p");
    p.className = "muted";
    p.textContent = "No generated character assets yet. Pick a preset on the left and click Generate.";
    gallery.appendChild(p);
    return;
  }

  for (const g of gens) {
    const card = document.createElement("article");
    card.className = "gen-card";

    const link = document.createElement("a");
    link.href = `/media/outputs/${encodeURIComponent(g.filename)}`;
    link.target = "_blank";
    link.rel = "noopener";

    const img = document.createElement("img");
    img.src = `/media/outputs/${encodeURIComponent(g.thumb_filename || g.filename)}`;
    img.alt = `${g.preset} generated portrait`;
    img.width = 480;
    img.height = 640;
    img.loading = "lazy";
    link.appendChild(img);

    const body = document.createElement("div");
    body.className = "gen-card-body";

    const head = document.createElement("div");
    head.className = "mono muted";
    head.textContent = `${g.preset} · ${g.aspect_ratio} · ${g.image_size} · ${g.reference_ids?.length || 0} refs`;

    const prompt = document.createElement("p");
    prompt.className = "gen-prompt";
    prompt.textContent = g.prompt;

    const footer = document.createElement("div");
    footer.className = "gen-footer";

    if (g.drive_url) {
      const dLink = document.createElement("a");
      dLink.href = g.drive_url;
      dLink.target = "_blank";
      dLink.rel = "noopener";
      dLink.textContent = "View in Drive output/";
      footer.appendChild(dLink);
    } else {
      const upBtn = document.createElement("button");
      upBtn.type = "button";
      upBtn.className = "btn btn-sm btn-secondary";
      upBtn.textContent = "Upload to Drive";
      upBtn.dataset.uploadGen = g.id;
      footer.appendChild(upBtn);
    }

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "btn btn-sm btn-secondary";
    delBtn.textContent = "Delete";
    delBtn.dataset.deleteGen = g.id;
    footer.appendChild(delBtn);

    body.append(head, prompt, footer);
    card.append(link, body);
    gallery.appendChild(card);
  }
}

function renderExportsHistory(exportsList) {
  const list = document.getElementById("exports-history");
  list.replaceChildren();
  if (!exportsList.length) {
    const li = document.createElement("li");
    li.className = "muted";
    li.textContent = "No LoRA bundles exported yet.";
    list.appendChild(li);
    return;
  }
  for (const ex of exportsList) {
    const li = document.createElement("li");
    const info = document.createElement("div");
    const title = document.createElement("strong");
    title.textContent = `${ex.trainer.toUpperCase()} (${ex.image_count} imgs · ${ex.resolution}px · ${ex.trigger_word})`;
    const sub = document.createElement("div");
    sub.className = "mono muted";
    sub.textContent = ex.zip_filename;
    info.append(title, sub);

    const links = document.createElement("div");
    links.className = "toolbar-actions";
    if (ex.drive_notebook_url) {
      const a = document.createElement("a");
      a.href = ex.drive_notebook_url;
      a.target = "_blank";
      a.rel = "noopener";
      a.textContent = "Colab in Drive";
      links.appendChild(a);
    }
    if (ex.drive_zip_url) {
      const a = document.createElement("a");
      a.href = ex.drive_zip_url;
      a.target = "_blank";
      a.rel = "noopener";
      a.textContent = "ZIP in Drive";
      links.appendChild(a);
    }
    const dl = document.createElement("a");
    dl.href = `/api/exports/${encodeURIComponent(ex.zip_filename)}`;
    dl.textContent = "Download ZIP";
    links.appendChild(dl);

    li.append(info, links);
    list.appendChild(li);
  }
}

async function loadDriveOutputFolder() {
  const metaEl = document.getElementById("drive-output-meta");
  const listEl = document.getElementById("drive-output-list");
  metaEl.textContent = "Refreshing Google Drive output/ folder...";
  try {
    const res = await api("/api/drive/output");
    metaEl.innerHTML = "";
    const span = document.createElement("span");
    span.textContent = `Folder "${res.folder.name}" (${res.files.length} items) — `;
    const link = document.createElement("a");
    link.href = res.folder.url;
    link.target = "_blank";
    link.rel = "noopener";
    link.textContent = "Open in Google Drive";
    metaEl.append(span, link);

    listEl.replaceChildren();
    if (!res.files.length) {
      const li = document.createElement("li");
      li.className = "muted";
      li.textContent = "Drive output/ folder is empty. Generate a portrait or export a LoRA pack to populate it.";
      listEl.appendChild(li);
      return;
    }

    for (const f of res.files) {
      const li = document.createElement("li");
      const left = document.createElement("div");
      const name = document.createElement("strong");
      name.textContent = f.name;
      const mime = document.createElement("div");
      mime.className = "mono muted";
      mime.textContent = f.mimeType || "";
      left.append(name, mime);

      const a = document.createElement("a");
      a.href = f.url;
      a.target = "_blank";
      a.rel = "noopener";
      a.textContent = "Open";

      li.append(left, a);
      listEl.appendChild(li);
    }
  } catch (err) {
    metaEl.textContent = `Could not load Drive output/: ${err.message}`;
  }
}

async function triggerSync() {
  try {
    const job = await api("/api/drive/sync", { method: "POST" });
    toast("Started Drive face/ sync...");
    trackJob(job.id);
  } catch (err) {
    toast(`Sync error: ${err.message}`);
  }
}

async function triggerAnalyze() {
  try {
    const job = await api("/api/dataset/analyze", { method: "POST" });
    toast("Started Gemini 4 Hydrogen dataset analysis...");
    trackJob(job.id);
  } catch (err) {
    toast(`Analysis error: ${err.message}`);
  }
}

function setupDialogFallback() {
  const dialog = document.getElementById("inspector-dialog");
  if (!("closedBy" in HTMLDialogElement.prototype)) {
    dialog.addEventListener("click", (event) => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      const inside =
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width;
      if (!inside) dialog.close();
    });
  }
}

function bindEvents() {
  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.addEventListener("click", () => setView(btn.dataset.view));
  });

  document.querySelectorAll("[data-jump]").forEach((btn) => {
    btn.addEventListener("click", () => setView(btn.dataset.jump));
  });

  document.getElementById("btn-top-sync").addEventListener("click", triggerSync);
  document.getElementById("btn-step-sync").addEventListener("click", triggerSync);
  document.getElementById("btn-top-analyze").addEventListener("click", triggerAnalyze);
  document.getElementById("btn-step-analyze").addEventListener("click", triggerAnalyze);
  document.getElementById("btn-dataset-analyze").addEventListener("click", triggerAnalyze);

  document.getElementById("btn-auto-pick").addEventListener("click", async () => {
    try {
      const res = await api("/api/dataset/auto-select", { method: "POST" });
      toast(`Pinned top ${res.count} diverse face references.`);
      await refreshAll();
    } catch (err) {
      toast(`Auto-pick error: ${err.message}`);
    }
  });

  document.getElementById("project-config-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const payload = Object.fromEntries(new FormData(form).entries());
    try {
      await api("/api/project", { method: "PATCH", body: JSON.stringify(payload) });
      document.getElementById("cfg-saved-msg").textContent = "Saved";
      await refreshAll();
    } catch (err) {
      toast(`Save error: ${err.message}`);
    }
  });

  ["filter-search", "filter-status", "filter-angle"].forEach((id) => {
    document.getElementById(id).addEventListener("input", renderDataset);
    document.getElementById(id).addEventListener("change", renderDataset);
  });

  document.getElementById("dataset-grid").addEventListener("click", async (e) => {
    const toggleBtn = e.target.closest("[data-toggle-ref]");
    if (toggleBtn) {
      const id = toggleBtn.dataset.toggleRef;
      const item = (appState.data?.items || []).find((x) => x.id === id);
      if (!item) return;
      try {
        await api(`/api/dataset/items/${id}`, {
          method: "PATCH",
          body: JSON.stringify({ selected_for_reference: !item.selected_for_reference }),
        });
        await refreshAll();
      } catch (err) {
        toast(err.message);
      }
      return;
    }

    const inspectEl = e.target.closest("[data-inspect-id]");
    if (inspectEl) {
      openInspector(inspectEl.dataset.inspectId);
    }
  });

  document.getElementById("inspector-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const id = document.getElementById("insp-id").value;
    try {
      await api(`/api/dataset/items/${id}`, {
        method: "PATCH",
        body: JSON.stringify({
          usability: document.getElementById("insp-usability").value,
          selected_for_reference: document.getElementById("insp-ref").checked,
          selected_for_lora: document.getElementById("insp-lora").checked,
          caption: document.getElementById("insp-caption").value,
          notes: document.getElementById("insp-notes").value,
        }),
      });
      document.getElementById("insp-feedback").textContent = "Saved";
      await refreshAll();
    } catch (err) {
      toast(err.message);
    }
  });

  document.getElementById("bible-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const payload = Object.fromEntries(new FormData(e.currentTarget).entries());
    try {
      await api("/api/bible", { method: "PUT", body: JSON.stringify(payload) });
      document.getElementById("bible-saved-msg").textContent = "Saved";
      toast("Character Bible saved.");
      await refreshAll();
    } catch (err) {
      toast(err.message);
    }
  });

  document.getElementById("btn-bible-resynth").addEventListener("click", async () => {
    try {
      const job = await api("/api/bible/synthesize", { method: "POST" });
      toast("Re-synthesizing Character Bible...");
      trackJob(job.id);
    } catch (err) {
      toast(err.message);
    }
  });

  document.getElementById("preset-chips").addEventListener("click", (e) => {
    const chip = e.target.closest("[data-preset-id]");
    if (chip) applyPreset(chip.dataset.presetId);
  });

  document.getElementById("studio-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const job = await api("/api/studio/generate", {
        method: "POST",
        body: JSON.stringify({
          preset: appState.activePreset,
          prompt: document.getElementById("st-prompt").value.trim(),
          model: document.getElementById("st-model").value,
          aspect_ratio: document.getElementById("st-aspect").value,
          image_size: document.getElementById("st-size").value,
          upload_to_drive: document.getElementById("st-upload-drive").checked,
        }),
      });
      toast("Generating consistent character asset...");
      trackJob(job.id);
    } catch (err) {
      toast(`Generation error: ${err.message}`);
    }
  });

  document.getElementById("studio-gallery").addEventListener("click", async (e) => {
    const upBtn = e.target.closest("[data-upload-gen]");
    if (upBtn) {
      upBtn.disabled = true;
      try {
        await api(`/api/studio/generations/${upBtn.dataset.uploadGen}/upload`, { method: "POST" });
        toast("Uploaded to Google Drive output/.");
        await refreshAll();
      } catch (err) {
        toast(err.message);
      } finally {
        upBtn.disabled = false;
      }
      return;
    }

    const delBtn = e.target.closest("[data-delete-gen]");
    if (delBtn) {
      try {
        await api(`/api/studio/generations/${delBtn.dataset.deleteGen}`, { method: "DELETE" });
        toast("Deleted local generation.");
        await refreshAll();
      } catch (err) {
        toast(err.message);
      }
    }
  });

  document.getElementById("export-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const job = await api("/api/export/lora", {
        method: "POST",
        body: JSON.stringify({
          trainer: document.getElementById("ex-trainer").value,
          resolution: Number(document.getElementById("ex-res").value),
          steps: Number(document.getElementById("ex-steps").value),
          upload_to_drive: document.getElementById("ex-upload-drive").checked,
        }),
      });
      toast("Building LoRA dataset ZIP + Colab notebook...");
      trackJob(job.id);
    } catch (err) {
      toast(`Export error: ${err.message}`);
    }
  });

  document.getElementById("btn-refresh-drive-output").addEventListener("click", loadDriveOutputFolder);
}

async function init() {
  setupDialogFallback();
  bindEvents();
  appState.presets = await api("/api/studio/presets");
  renderPresets();
  if (appState.presets.length) {
    applyPreset(appState.presets[0].id);
  }
  await refreshAll();
}

init().catch((err) => toast(`Init error: ${err.message}`));
