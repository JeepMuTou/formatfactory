(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const { t } = window.StudioI18n;

  const dropzone = $("dropzone");
  const fileInput = $("fileInput");
  const fileListEl = $("fileList");
  const emptyState = $("emptyState");
  const statsBar = $("statsBar");
  const statCount = $("statCount");
  const statOrig = $("statOrig");
  const statOut = $("statOut");
  const statSaved = $("statSaved");
  const logOutput = $("logOutput");
  const engineStatusBadge = $("engineStatusBadge");
  const engineStatusText = $("engineStatusText");

  const outputFormat = $("outputFormat");
  const formatHint = $("formatHint");
  const compressModeField = $("compressModeField");
  const crfField = $("crfField");
  const crfRange = $("crfRange");
  const crfValue = $("crfValue");
  const targetSizeField = $("targetSizeField");
  const targetMBEl = $("targetMB");
  const presetField = $("presetField");
  const presetSelect = $("presetSelect");
  const resFpsGrid = $("resFpsGrid");
  const resolutionSelect = $("resolutionSelect");
  const customWidthField = $("customWidthField");
  const customWidthEl = $("customWidth");
  const fpsSelect = $("fpsSelect");
  const audioModeField = $("audioModeField");
  const audioModeSelect = $("audioModeSelect");
  const trimStartEl = $("trimStart");
  const trimEndEl = $("trimEnd");

  const convertAllBtn = $("convertAllBtn");
  const abortBtn = $("abortBtn");
  const downloadZipBtn = $("downloadZipBtn");
  const clearAllBtn = $("clearAllBtn");
  const resetBtn = $("resetBtn");
  const themeBtn = $("themeBtn");
  const langBtn = $("langBtn");
  const toastEl = $("toast");

  let compressMode = "crf";
  let items = [];
  let nextId = 1;
  let isProcessing = false;
  let aborted = false;
  let ffmpegInstance = null;
  let ffmpegReady = false;
  let engineState = "standby"; // standby | loading | ready | aborted
  let activeItem = null;
  let logLines = [];
  let currentTheme = "dark";

  const FORMAT_META = {
    mp4: { ext: "mp4", mime: "video/mp4", hintKey: "hintMp4" },
    webm_vp8: { ext: "webm", mime: "video/webm", hintKey: "hintWebm" },
    mov: { ext: "mov", mime: "video/quicktime", hintKey: "hintMov" },
    mkv: { ext: "mkv", mime: "video/x-matroska", hintKey: "hintMkv" },
    gif: { ext: "gif", mime: "image/gif", hintKey: "hintGif" },
    remux_mp4: { ext: "mp4", mime: "video/mp4", hintKey: "hintRemux" },
  };

  function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes < 0) return "-";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  function formatDuration(sec) {
    if (!Number.isFinite(sec) || sec <= 0) return "--:--";
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  function stripExt(name) {
    const idx = name.lastIndexOf(".");
    return idx > 0 ? name.slice(0, idx) : name;
  }

  function getExt(name) {
    const idx = name.lastIndexOf(".");
    return idx > 0 ? name.slice(idx + 1).toLowerCase().replace(/[^a-z0-9]/g, "") : "mp4";
  }

  let toastTimer = null;
  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2600);
  }

  function appendLog(line) {
    logLines.push(line);
    if (logLines.length > 300) logLines = logLines.slice(-300);
    logOutput.textContent = logLines.join("\n");
    logOutput.scrollTop = logOutput.scrollHeight;
  }

  function refreshEngineStatusBadge() {
    engineStatusBadge.classList.remove("ready", "loading");
    if (engineState === "loading") {
      engineStatusBadge.classList.add("loading");
      engineStatusText.textContent = t("engineLoading");
    } else if (engineState === "ready") {
      engineStatusBadge.classList.add("ready");
      engineStatusText.textContent = t("engineReady");
    } else if (engineState === "aborted") {
      engineStatusText.textContent = t("engineAborted");
    } else {
      engineStatusText.textContent = t("engineStandby");
    }
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  function applyTheme(theme) {
    currentTheme = theme;
    document.documentElement.setAttribute("data-theme", theme);
    themeBtn.textContent = theme === "dark" ? t("themeLight") : t("themeDark");
    try { localStorage.setItem("ff_studio_theme", theme); } catch {}
  }

  function initTheme() {
    let saved = "dark";
    try { saved = localStorage.getItem("ff_studio_theme") || "dark"; } catch {}
    applyTheme(saved);
    themeBtn.addEventListener("click", () => applyTheme(currentTheme === "dark" ? "light" : "dark"));
  }

  function probeVideoMeta(url) {
    return new Promise((resolve) => {
      const v = document.createElement("video");
      v.preload = "metadata";
      v.muted = true;
      v.onloadedmetadata = () => {
        resolve({
          duration: Number.isFinite(v.duration) ? v.duration : 0,
          width: v.videoWidth || 0,
          height: v.videoHeight || 0,
        });
        v.src = "";
      };
      v.onerror = () => resolve({ duration: 0, width: 0, height: 0 });
      v.src = url;
    });
  }

  async function ensureFFmpeg() {
    if (ffmpegReady && ffmpegInstance) return ffmpegInstance;
    if (typeof window.FFmpegStatic === "undefined" || !window.FFmpegStatic.FFmpeg) {
      throw new Error(t("errNoFfmpeg"));
    }
    engineState = "loading";
    refreshEngineStatusBadge();
    appendLog(t("logInitStart"));
    const ff = new window.FFmpegStatic.FFmpeg();
    ff.on("log", ({ message }) => { if (message) appendLog(message); });
    ff.on("progress", ({ progress }) => {
      if (activeItem && Number.isFinite(progress)) {
        activeItem.progress = Math.max(0, Math.min(99, Math.round(progress * 100)));
        updateCardProgress(activeItem);
      }
    });
    await ff.load({ baseDir: "./libs/ffmpeg/" });
    ffmpegInstance = ff;
    ffmpegReady = true;
    engineState = "ready";
    refreshEngineStatusBadge();
    appendLog(t("logInitDone"));
    return ff;
  }

  function resetFFmpegAfterAbort() {
    if (ffmpegInstance) {
      try { ffmpegInstance.terminate(); } catch {}
    }
    ffmpegInstance = null;
    ffmpegReady = false;
    engineState = "aborted";
    refreshEngineStatusBadge();
  }

  function getScaleFilter() {
    const sel = resolutionSelect.value;
    if (sel === "orig") return null;
    const targetW = sel === "custom"
      ? Math.max(120, parseInt(customWidthEl.value, 10) || 960)
      : parseInt(sel, 10);
    return `scale='min(${targetW},iw)':-2`;
  }

  function buildArgs(item, inName, outName) {
    const fmt = outputFormat.value;
    const trimStart = trimStartEl.value !== "" ? Math.max(0, parseFloat(trimStartEl.value)) : null;
    const trimEnd = trimEndEl.value !== "" ? Math.max(0, parseFloat(trimEndEl.value)) : null;

    const args = [];
    if (trimStart !== null && trimStart > 0) args.push("-ss", String(trimStart));
    args.push("-i", inName);
    if (trimEnd !== null && trimEnd > (trimStart || 0)) {
      args.push("-t", String(trimEnd - (trimStart || 0)));
    }

    if (fmt === "remux_mp4") {
      args.push("-c", "copy", "-movflags", "+faststart", "-y", outName);
      return { args, noteSpec: { key: "noteRemux" } };
    }

    if (fmt === "gif") {
      const fps = fpsSelect.value === "orig" ? 12 : parseInt(fpsSelect.value, 10);
      const scaleExpr = getScaleFilter() || "scale='min(480,iw)':-2";
      const vf = `fps=${fps},${scaleExpr}:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse`;
      args.push("-vf", vf, "-loop", "0", "-y", outName);
      return { args, noteSpec: { key: "noteGif", vars: { fps } } };
    }

    const vfParts = [];
    const scaleExpr = getScaleFilter();
    vfParts.push(scaleExpr || "scale=trunc(iw/2)*2:trunc(ih/2)*2");
    if (fpsSelect.value !== "orig") vfParts.push(`fps=${parseInt(fpsSelect.value, 10)}`);
    if (vfParts.length) args.push("-vf", vfParts.join(","));

    const audioMode = audioModeSelect.value;
    const audioKbps = audioMode === "mute" ? 0 : (audioMode === "64" ? 64 : 128);
    let noteSpec = null;

    const isWebM = fmt === "webm_vp8";
    if (isWebM) {
      args.push("-c:v", "libvpx", "-deadline", "realtime", "-cpu-used", "5");
    } else {
      args.push("-c:v", "libx264", "-preset", presetSelect.value, "-pix_fmt", "yuv420p");
    }

    if (compressMode === "target") {
      const targetMB = Math.max(0.3, parseFloat(targetMBEl.value) || 8);
      const effDur = (trimEnd && trimEnd > (trimStart || 0))
        ? (trimEnd - (trimStart || 0))
        : (item.duration > 0 ? Math.max(1, item.duration - (trimStart || 0)) : 30);
      const totalKbps = Math.floor((targetMB * 8192 * 0.92) / effDur);
      const videoKbps = Math.max(120, totalKbps - audioKbps);
      args.push(
        "-b:v", `${videoKbps}k`,
        "-maxrate", `${Math.round(videoKbps * 1.25)}k`,
        "-bufsize", `${Math.round(videoKbps * 2)}k`
      );
      noteSpec = { key: "noteTarget", vars: { mb: targetMB, kbps: videoKbps } };
    } else {
      const crf = parseInt(crfRange.value, 10) || 26;
      if (isWebM) args.push("-crf", String(Math.min(50, crf + 4)), "-b:v", "0");
      else args.push("-crf", String(crf));
      noteSpec = { key: "noteCrf", vars: { crf } };
    }

    if (audioMode === "mute") args.push("-an");
    else if (audioMode === "copy" && !isWebM) args.push("-c:a", "copy");
    else if (isWebM) args.push("-c:a", "libopus", "-b:a", `${audioKbps || 96}k`);
    else args.push("-c:a", "aac", "-b:a", `${audioKbps || 128}k`);

    if (fmt === "mp4" || fmt === "mov") args.push("-movflags", "+faststart");
    args.push("-y", outName);
    return { args, noteSpec };
  }

  async function processItem(item) {
    activeItem = item;
    item.status = "processing";
    item.progress = 0;
    item.error = null;
    renderList();

    try {
      const ff = await ensureFFmpeg();
      const fmt = outputFormat.value;
      const meta = FORMAT_META[fmt];
      const inName = `vin_${item.id}.${getExt(item.file.name)}`;
      const outName = `vout_${item.id}.${meta.ext}`;

      const bytes = new Uint8Array(await item.file.arrayBuffer());
      await ff.writeFile(inName, bytes);

      const { args, noteSpec } = buildArgs(item, inName, outName);
      item.noteSpec = noteSpec;
      appendLog(`[Exec] ffmpeg ${args.join(" ")}`);

      const ret = await ff.exec(args);
      if (aborted) throw new Error(t("errAborted"));
      if (ret !== 0) {
        try { await ff.deleteFile(inName); } catch {}
        throw new Error(t("errFfmpegExit", { code: ret }));
      }

      const outData = await ff.readFile(outName);
      try { await ff.deleteFile(inName); } catch {}
      try { await ff.deleteFile(outName); } catch {}

      const blob = new Blob([outData.buffer], { type: meta.mime });
      if (item.outUrl) URL.revokeObjectURL(item.outUrl);
      item.outBlob = blob;
      item.outUrl = URL.createObjectURL(blob);
      item.outExt = meta.ext;
      item.outName = `${stripExt(item.file.name)}.${meta.ext}`;
      item.progress = 100;
      item.status = "done";
    } catch (err) {
      item.status = aborted ? "pending" : "error";
      item.error = aborted ? null : (err.message || String(err));
      appendLog(`[Error] ${item.file.name}: ${err.message || err}`);
    } finally {
      activeItem = null;
      renderList();
      updateStats();
    }
  }

  async function processAll() {
    if (isProcessing || !items.length) return;
    isProcessing = true;
    aborted = false;
    convertAllBtn.disabled = true;
    convertAllBtn.textContent = t("convertingAll");
    abortBtn.hidden = false;
    try {
      for (const item of items) {
        if (aborted) break;
        await processItem(item);
      }
      if (!aborted) {
        const ok = items.filter((i) => i.status === "done").length;
        showToast(t("toastDone", { ok, total: items.length }));
      }
    } finally {
      isProcessing = false;
      abortBtn.hidden = true;
      convertAllBtn.disabled = !items.length;
      convertAllBtn.textContent = t("convertAll");
      updateStats();
    }
  }

  async function addFiles(fileList) {
    const files = Array.from(fileList);
    if (!files.length) return;
    for (const file of files) {
      const url = URL.createObjectURL(file);
      const item = {
        id: nextId++,
        file,
        origUrl: url,
        duration: 0,
        width: 0,
        height: 0,
        status: "pending",
        progress: 0,
        outBlob: null,
        outUrl: null,
        outName: null,
        outExt: null,
        noteSpec: null,
        error: null,
      };
      items.push(item);
      renderList();
      updateStats();

      probeVideoMeta(url).then((m) => {
        item.duration = m.duration;
        item.width = m.width;
        item.height = m.height;
        renderList();
      });
    }
  }

  function removeItem(id) {
    const idx = items.findIndex((i) => i.id === id);
    if (idx === -1) return;
    const [rem] = items.splice(idx, 1);
    if (rem.origUrl) URL.revokeObjectURL(rem.origUrl);
    if (rem.outUrl) URL.revokeObjectURL(rem.outUrl);
    renderList();
    updateStats();
  }

  function clearAll() {
    for (const it of items) {
      if (it.origUrl) URL.revokeObjectURL(it.origUrl);
      if (it.outUrl) URL.revokeObjectURL(it.outUrl);
    }
    items = [];
    renderList();
    updateStats();
  }

  function updateCardProgress(item) {
    const fill = document.getElementById(`vprog-${item.id}`);
    const pct = document.getElementById(`vpct-${item.id}`);
    if (fill) fill.style.width = `${item.progress}%`;
    if (pct) pct.textContent = t("transcodingPct", { pct: item.progress });
  }

  function updateStats() {
    const has = items.length > 0;
    statsBar.hidden = !has;
    emptyState.hidden = has;
    convertAllBtn.disabled = !has || isProcessing;

    const done = items.filter((i) => i.status === "done" && i.outBlob);
    downloadZipBtn.disabled = !done.length || typeof window.JSZip === "undefined";
    if (!has) return;

    const origSum = items.reduce((a, b) => a + b.file.size, 0);
    statCount.textContent = `${done.length} / ${items.length}`;
    statOrig.textContent = formatBytes(origSum);

    if (done.length) {
      const outSum = done.reduce((a, b) => a + b.outBlob.size, 0);
      const doneOrig = done.reduce((a, b) => a + b.file.size, 0);
      const saved = doneOrig - outSum;
      const pct = doneOrig > 0 ? ((saved / doneOrig) * 100).toFixed(1) : "0";
      statOut.textContent = formatBytes(outSum);
      statSaved.textContent = saved >= 0 ? `-${formatBytes(saved)} (${pct}%)` : `+${formatBytes(-saved)}`;
    } else {
      statOut.textContent = "-";
      statSaved.textContent = "-";
    }
  }

  function renderList() {
    fileListEl.querySelectorAll(".video-card").forEach((n) => n.remove());

    for (const item of items) {
      const card = document.createElement("div");
      card.className = "video-card";

      const head = document.createElement("div");
      head.className = "card-head";

      const info = document.createElement("div");
      const title = document.createElement("div");
      title.className = "file-title";
      title.textContent = item.outName ? `${item.file.name}  →  ${item.outName}` : item.file.name;

      const meta = document.createElement("div");
      meta.className = "file-meta";
      const parts = [formatBytes(item.file.size)];
      if (item.width && item.height) parts.push(`${item.width}×${item.height}`);
      if (item.duration > 0) parts.push(t("durationPrefix", { dur: formatDuration(item.duration) }));
      meta.appendChild(Object.assign(document.createElement("span"), { textContent: parts.join(" · ") }));

      if (item.status === "processing") {
        const badge = document.createElement("span");
        badge.className = "pill-sm pill-warn";
        badge.id = `vpct-${item.id}`;
        badge.textContent = t("transcodingPct", { pct: item.progress });
        meta.appendChild(badge);
      } else if (item.status === "done" && item.outBlob) {
        const outSpan = document.createElement("span");
        const modeNote = item.noteSpec ? t(item.noteSpec.key, item.noteSpec.vars) : "";
        outSpan.textContent = `→ ${formatBytes(item.outBlob.size)}${modeNote ? " · " + modeNote : ""}`;
        meta.appendChild(outSpan);

        const diff = item.file.size - item.outBlob.size;
        const pct = item.file.size > 0 ? ((diff / item.file.size) * 100).toFixed(1) : "0";
        const badge = document.createElement("span");
        badge.className = diff >= 0 ? "pill-sm pill-ok" : "pill-sm pill-warn";
        badge.textContent = diff >= 0 ? t("savedPct", { pct }) : t("grownPct", { pct: Math.abs(pct) });
        meta.appendChild(badge);
      } else if (item.status === "error") {
        const badge = document.createElement("span");
        badge.className = "pill-sm pill-err";
        badge.textContent = item.error;
        meta.appendChild(badge);
      } else {
        const badge = document.createElement("span");
        badge.className = "pill-sm";
        badge.textContent = t("statusPending");
        meta.appendChild(badge);
      }

      info.appendChild(title);
      info.appendChild(meta);

      const actions = document.createElement("div");
      actions.className = "card-actions";
      if (item.status === "done" && item.outBlob) {
        const dlBtn = document.createElement("button");
        dlBtn.type = "button";
        dlBtn.className = "btn-secondary btn-xs";
        dlBtn.textContent = t("btnDownloadFile");
        dlBtn.addEventListener("click", () => downloadBlob(item.outBlob, item.outName));
        actions.appendChild(dlBtn);
      }
      const runOneBtn = document.createElement("button");
      runOneBtn.type = "button";
      runOneBtn.className = "btn-icon btn-xs";
      runOneBtn.textContent = item.status === "done" ? t("btnRedo") : t("btnConvert");
      runOneBtn.disabled = isProcessing;
      runOneBtn.addEventListener("click", async () => {
        if (isProcessing) return;
        isProcessing = true;
        aborted = false;
        convertAllBtn.disabled = true;
        abortBtn.hidden = false;
        try { await processItem(item); } finally {
          isProcessing = false;
          abortBtn.hidden = true;
          convertAllBtn.disabled = !items.length;
        }
      });
      actions.appendChild(runOneBtn);

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "btn-ghost btn-xs";
      delBtn.textContent = t("btnRemove");
      delBtn.addEventListener("click", () => removeItem(item.id));
      actions.appendChild(delBtn);

      head.appendChild(info);
      head.appendChild(actions);
      card.appendChild(head);

      if (item.status === "processing") {
        const track = document.createElement("div");
        track.className = "progress-track";
        const fill = document.createElement("div");
        fill.className = "progress-fill";
        fill.id = `vprog-${item.id}`;
        fill.style.width = `${item.progress}%`;
        track.appendChild(fill);
        card.appendChild(track);
      }

      const previews = document.createElement("div");
      previews.className = "preview-grid";

      const p1 = document.createElement("div");
      p1.className = "preview-box";
      const sp1 = document.createElement("span");
      sp1.textContent = t("previewOrig", { size: formatBytes(item.file.size) });
      p1.appendChild(sp1);
      if (item.file.type === "image/gif") {
        const im = document.createElement("img");
        im.src = item.origUrl;
        p1.appendChild(im);
      } else {
        const v1 = document.createElement("video");
        v1.controls = true;
        v1.preload = "metadata";
        v1.src = item.origUrl;
        p1.appendChild(v1);
      }
      previews.appendChild(p1);

      if (item.status === "done" && item.outUrl) {
        const p2 = document.createElement("div");
        p2.className = "preview-box";
        const sp2 = document.createElement("span");
        sp2.textContent = t("previewOut", { ext: item.outExt.toUpperCase(), size: formatBytes(item.outBlob.size) });
        p2.appendChild(sp2);
        if (item.outExt === "gif") {
          const im2 = document.createElement("img");
          im2.src = item.outUrl;
          p2.appendChild(im2);
        } else {
          const v2 = document.createElement("video");
          v2.controls = true;
          v2.preload = "metadata";
          v2.src = item.outUrl;
          p2.appendChild(v2);
        }
        previews.appendChild(p2);
      }

      card.appendChild(previews);
      fileListEl.appendChild(card);
    }
  }

  function syncUI() {
    const fmt = outputFormat.value;
    formatHint.textContent = t(FORMAT_META[fmt].hintKey);
    const isRemux = fmt === "remux_mp4";
    const isGif = fmt === "gif";
    const isWebM = fmt === "webm_vp8";

    compressModeField.hidden = isRemux || isGif;
    crfField.hidden = isRemux || isGif || compressMode !== "crf";
    targetSizeField.hidden = isRemux || isGif || compressMode !== "target";
    presetField.hidden = isRemux || isGif || isWebM;
    resFpsGrid.hidden = isRemux;
    customWidthField.hidden = isRemux || resolutionSelect.value !== "custom";
    audioModeField.hidden = isRemux || isGif;
    refreshEngineStatusBadge();
  }

  outputFormat.addEventListener("change", syncUI);
  resolutionSelect.addEventListener("change", syncUI);
  crfRange.addEventListener("input", () => { crfValue.textContent = crfRange.value; });

  document.querySelectorAll(".seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".seg-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      compressMode = btn.dataset.mode;
      syncUI();
    });
  });
  document.querySelectorAll(".chip[data-crf]").forEach((btn) => {
    btn.addEventListener("click", () => {
      crfRange.value = btn.dataset.crf;
      crfValue.textContent = btn.dataset.crf;
    });
  });
  document.querySelectorAll(".chip[data-mb]").forEach((btn) => {
    btn.addEventListener("click", () => { targetMBEl.value = btn.dataset.mb; });
  });

  resetBtn.addEventListener("click", () => {
    outputFormat.value = "mp4";
    compressMode = "crf";
    document.querySelectorAll(".seg-btn").forEach((b) => b.classList.toggle("active", b.dataset.mode === "crf"));
    crfRange.value = "26";
    crfValue.textContent = "26";
    targetMBEl.value = "8";
    presetSelect.value = "veryfast";
    resolutionSelect.value = "orig";
    fpsSelect.value = "orig";
    audioModeSelect.value = "128";
    trimStartEl.value = "";
    trimEndEl.value = "";
    syncUI();
    showToast(t("toastReset"));
  });

  abortBtn.addEventListener("click", () => {
    aborted = true;
    resetFFmpegAfterAbort();
    showToast(t("toastAborted"));
  });

  dropzone.addEventListener("click", () => fileInput.click());
  dropzone.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fileInput.click(); }
  });
  fileInput.addEventListener("change", () => {
    if (fileInput.files.length) addFiles(fileInput.files);
    fileInput.value = "";
  });
  ["dragenter", "dragover"].forEach((ev) => {
    dropzone.addEventListener(ev, (e) => { e.preventDefault(); dropzone.classList.add("drag-over"); });
  });
  ["dragleave", "drop"].forEach((ev) => {
    dropzone.addEventListener(ev, (e) => { e.preventDefault(); dropzone.classList.remove("drag-over"); });
  });
  dropzone.addEventListener("drop", (e) => {
    if (e.dataTransfer && e.dataTransfer.files.length) addFiles(e.dataTransfer.files);
  });

  convertAllBtn.addEventListener("click", processAll);
  clearAllBtn.addEventListener("click", clearAll);

  downloadZipBtn.addEventListener("click", async () => {
    const done = items.filter((i) => i.status === "done" && i.outBlob);
    if (!done.length || typeof window.JSZip === "undefined") return;
    downloadZipBtn.disabled = true;
    downloadZipBtn.textContent = t("packingZip");
    try {
      const zip = new window.JSZip();
      const used = new Set();
      for (const it of done) {
        let name = it.outName;
        let idx = 1;
        while (used.has(name)) name = `${stripExt(it.outName)}_${idx++}.${it.outExt}`;
        used.add(name);
        zip.file(name, it.outBlob);
      }
      const blob = await zip.generateAsync({ type: "blob" });
      downloadBlob(blob, `converted_videos_${Date.now()}.zip`);
      showToast(t("toastZipDone", { count: done.length }));
    } finally {
      downloadZipBtn.textContent = t("downloadZip");
      updateStats();
    }
  });

  langBtn.addEventListener("click", () => window.StudioI18n.toggle());
  window.StudioI18n.onChange(() => {
    applyTheme(currentTheme);
    if (logLines.length === 0) logOutput.textContent = t("logWaiting");
    syncUI();
    renderList();
    updateStats();
  });

  window.StudioI18n.applyDOM();
  initTheme();
  syncUI();
})();
