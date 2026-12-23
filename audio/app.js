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

  const engineSelect = $("engineSelect");
  const outputFormat = $("outputFormat");
  const formatHint = $("formatHint");
  const compressModeField = $("compressModeField");
  const bitrateField = $("bitrateField");
  const bitrateSelect = $("bitrateSelect");
  const targetSizeField = $("targetSizeField");
  const targetMBEl = $("targetMB");
  const sampleRateSelect = $("sampleRateSelect");
  const channelsSelect = $("channelsSelect");
  const volumeRange = $("volumeRange");
  const volumeValue = $("volumeValue");
  const loudnormCheck = $("loudnormCheck");
  const loudnormRow = $("loudnormRow");
  const trimStartEl = $("trimStart");
  const trimEndEl = $("trimEnd");

  const convertAllBtn = $("convertAllBtn");
  const downloadZipBtn = $("downloadZipBtn");
  const clearAllBtn = $("clearAllBtn");
  const resetBtn = $("resetBtn");
  const themeBtn = $("themeBtn");
  const langBtn = $("langBtn");
  const toastEl = $("toast");

  let compressMode = "bitrate";
  let items = [];
  let nextId = 1;
  let isProcessing = false;
  let ffmpegInstance = null;
  let ffmpegReady = false;
  let activeItem = null;
  let logLines = [];
  let currentTheme = "dark";
  let engineLoading = false;

  const FORMAT_INFO = {
    mp3: { ext: "mp3", mime: "audio/mpeg", lossy: true, hintKey: "hintMp3" },
    wav: { ext: "wav", mime: "audio/wav", lossy: false, hintKey: "hintWav" },
    ogg: { ext: "ogg", mime: "audio/ogg", lossy: true, hintKey: "hintOgg" },
    m4a: { ext: "m4a", mime: "audio/mp4", lossy: true, hintKey: "hintM4a" },
    flac: { ext: "flac", mime: "audio/flac", lossy: false, hintKey: "hintFlac" },
    opus: { ext: "opus", mime: "audio/ogg", lossy: true, hintKey: "hintOpus" },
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
    return idx > 0 ? name.slice(idx + 1).toLowerCase().replace(/[^a-z0-9]/g, "") : "bin";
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
    if (logLines.length > 250) logLines = logLines.slice(-250);
    logOutput.textContent = logLines.join("\n");
    logOutput.scrollTop = logOutput.scrollHeight;
  }

  function setEngineStatus(state, text) {
    engineStatusBadge.classList.remove("ready", "loading");
    if (state) engineStatusBadge.classList.add(state);
    engineStatusText.textContent = text;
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

  async function probeAudioMetadata(file, url) {
    const meta = { duration: 0, sampleRate: 0, channels: 0, peaks: null };

    await new Promise((resolve) => {
      const el = document.createElement(file.type.startsWith("video/") ? "video" : "audio");
      el.preload = "metadata";
      el.onloadedmetadata = () => {
        if (Number.isFinite(el.duration) && el.duration > 0) meta.duration = el.duration;
        el.src = "";
        resolve();
      };
      el.onerror = () => resolve();
      el.src = url;
    });

    if (!file.type.startsWith("video/") && file.size <= 40 * 1024 * 1024) {
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          const buf = await file.arrayBuffer();
          const decoded = await ctx.decodeAudioData(buf);
          meta.duration = decoded.duration || meta.duration;
          meta.sampleRate = decoded.sampleRate;
          meta.channels = decoded.numberOfChannels;
          const chData = decoded.getChannelData(0);
          const buckets = 140;
          const step = Math.max(1, Math.floor(chData.length / buckets));
          const peaks = new Float32Array(buckets);
          for (let i = 0; i < buckets; i++) {
            let maxVal = 0;
            const start = i * step;
            const end = Math.min(chData.length, start + step);
            for (let j = start; j < end; j++) {
              const v = Math.abs(chData[j]);
              if (v > maxVal) maxVal = v;
            }
            peaks[i] = maxVal;
          }
          meta.peaks = peaks;
          await ctx.close();
        }
      } catch {}
    }
    return meta;
  }

  function drawWaveform(canvas, peaks) {
    if (!canvas || !peaks) return;
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(240, Math.round(rect.width * dpr));
    const h = Math.max(54, Math.round(rect.height * dpr));
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, w, h);

    const barW = w / peaks.length;
    const mid = h / 2;
    ctx.fillStyle = "#8b5cf6";
    for (let i = 0; i < peaks.length; i++) {
      const amp = Math.max(0.06, peaks[i]) * (h * 0.84);
      const x = i * barW + 1;
      const bw = Math.max(1.5, barW - 2);
      ctx.fillRect(x, mid - amp / 2, bw, amp);
    }
  }

  async function ensureFFmpeg() {
    if (ffmpegReady && ffmpegInstance) return ffmpegInstance;
    if (typeof window.FFmpegStatic === "undefined" || !window.FFmpegStatic.FFmpeg) {
      throw new Error(t("errNoFfmpeg"));
    }
    engineLoading = true;
    setEngineStatus("loading", t("engineLoading"));
    appendLog(t("logInitStart"));
    try {
      const ff = new window.FFmpegStatic.FFmpeg();
      ff.on("log", ({ message }) => { if (message) appendLog(message); });
      ff.on("progress", ({ progress }) => {
        if (activeItem && Number.isFinite(progress)) {
          activeItem.progress = Math.max(0, Math.min(100, Math.round(progress * 100)));
          updateCardProgress(activeItem);
        }
      });
      await ff.load({ baseDir: "./libs/ffmpeg/" });
      ffmpegInstance = ff;
      ffmpegReady = true;
      setEngineStatus("ready", t("engineReady"));
      appendLog(t("logInitDone"));
      return ff;
    } finally {
      engineLoading = false;
    }
  }

  function encodeWav16(audioBuffer) {
    const numCh = audioBuffer.numberOfChannels;
    const sampleRate = audioBuffer.sampleRate;
    const numFrames = audioBuffer.length;
    const blockAlign = numCh * 2;
    const dataSize = numFrames * blockAlign;
    const buffer = new ArrayBuffer(44 + dataSize);
    const view = new DataView(buffer);

    const writeStr = (off, s) => { for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i)); };
    writeStr(0, "RIFF");
    view.setUint32(4, 36 + dataSize, true);
    writeStr(8, "WAVE");
    writeStr(12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, numCh, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * blockAlign, true);
    view.setUint16(32, blockAlign, true);
    view.setUint16(34, 16, true);
    writeStr(36, "data");
    view.setUint32(40, dataSize, true);

    const channels = [];
    for (let c = 0; c < numCh; c++) channels.push(audioBuffer.getChannelData(c));
    let offset = 44;
    for (let i = 0; i < numFrames; i++) {
      for (let c = 0; c < numCh; c++) {
        const s = Math.max(-1, Math.min(1, channels[c][i]));
        view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
        offset += 2;
      }
    }
    return new Blob([buffer], { type: "audio/wav" });
  }

  function floatTo16BitPCM(floatArr) {
    const out = new Int16Array(floatArr.length);
    for (let i = 0; i < floatArr.length; i++) {
      const s = Math.max(-1, Math.min(1, floatArr[i]));
      out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return out;
  }

  async function encodeMp3Lame(audioBuffer, kbps, onProgress) {
    if (typeof window.lamejs === "undefined") throw new Error(t("errNoLame"));
    const numCh = Math.min(2, audioBuffer.numberOfChannels);
    const sampleRate = audioBuffer.sampleRate;
    const encoder = new window.lamejs.Mp3Encoder(numCh, sampleRate, kbps);
    const left = floatTo16BitPCM(audioBuffer.getChannelData(0));
    const right = numCh > 1 ? floatTo16BitPCM(audioBuffer.getChannelData(1)) : null;

    const blockSize = 1152 * 16;
    const chunks = [];
    for (let i = 0; i < left.length; i += blockSize) {
      const lChunk = left.subarray(i, i + blockSize);
      const rChunk = right ? right.subarray(i, i + blockSize) : undefined;
      const buf = numCh > 1 ? encoder.encodeBuffer(lChunk, rChunk) : encoder.encodeBuffer(lChunk);
      if (buf.length > 0) chunks.push(new Uint8Array(buf));
      if (onProgress) onProgress(Math.min(99, Math.round((i / left.length) * 100)));
      if ((i / blockSize) % 12 === 0) await new Promise((r) => setTimeout(r, 0));
    }
    const end = encoder.flush();
    if (end.length > 0) chunks.push(new Uint8Array(end));
    if (onProgress) onProgress(100);
    return new Blob(chunks, { type: "audio/mpeg" });
  }

  async function convertWithWebAudio(item, cfg) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const ctx = new AudioCtx();
    const raw = await item.file.arrayBuffer();
    const decoded = await ctx.decodeAudioData(raw);
    await ctx.close();

    const startSec = Math.max(0, cfg.trimStart || 0);
    const endSec = cfg.trimEnd && cfg.trimEnd > startSec ? Math.min(decoded.duration, cfg.trimEnd) : decoded.duration;
    const dur = Math.max(0.05, endSec - startSec);

    const outSr = cfg.sampleRate === "orig" ? decoded.sampleRate : parseInt(cfg.sampleRate, 10);
    const outCh = cfg.channels === "orig" ? Math.min(2, decoded.numberOfChannels) : parseInt(cfg.channels, 10);

    const offline = new OfflineAudioContext(outCh, Math.ceil(dur * outSr), outSr);
    const src = offline.createBufferSource();
    src.buffer = decoded;
    const gainNode = offline.createGain();
    gainNode.gain.value = Math.pow(10, cfg.volumeDb / 20);
    src.connect(gainNode);
    gainNode.connect(offline.destination);
    src.start(0, startSec, dur);
    const rendered = await offline.startRendering();

    if (cfg.fmt === "wav") {
      item.progress = 100;
      updateCardProgress(item);
      return encodeWav16(rendered);
    }
    if (cfg.fmt === "mp3") {
      return encodeMp3Lame(rendered, cfg.kbps, (pct) => {
        item.progress = pct;
        updateCardProgress(item);
      });
    }
    throw new Error(t("errWebAudioFmt"));
  }

  async function convertWithFFmpeg(item, cfg) {
    const ff = await ensureFFmpeg();
    const inExt = getExt(item.file.name);
    const inName = `in_${item.id}.${inExt}`;
    const outExt = FORMAT_INFO[cfg.fmt].ext;
    const outName = `out_${item.id}.${outExt}`;

    const rawBytes = new Uint8Array(await item.file.arrayBuffer());
    await ff.writeFile(inName, rawBytes);

    const args = [];
    if (cfg.trimStart !== null && cfg.trimStart > 0) args.push("-ss", String(cfg.trimStart));
    args.push("-i", inName);
    if (cfg.trimEnd !== null && cfg.trimEnd > (cfg.trimStart || 0)) {
      args.push("-t", String(cfg.trimEnd - (cfg.trimStart || 0)));
    }
    args.push("-vn");

    const filters = [];
    if (cfg.loudnorm) filters.push("loudnorm=I=-16:TP=-1.5:LRA=11");
    else if (cfg.volumeDb !== 0) filters.push(`volume=${cfg.volumeDb}dB`);
    if (filters.length) args.push("-af", filters.join(","));

    if (cfg.sampleRate !== "orig") args.push("-ar", String(cfg.sampleRate));
    if (cfg.channels !== "orig") args.push("-ac", String(cfg.channels));

    switch (cfg.fmt) {
      case "mp3": args.push("-c:a", "libmp3lame", "-b:a", `${cfg.kbps}k`); break;
      case "wav": args.push("-c:a", "pcm_s16le"); break;
      case "ogg": args.push("-c:a", "libvorbis", "-b:a", `${cfg.kbps}k`); break;
      case "m4a": args.push("-c:a", "aac", "-b:a", `${cfg.kbps}k`); break;
      case "flac": args.push("-c:a", "flac"); break;
      case "opus": args.push("-c:a", "libopus", "-b:a", `${cfg.kbps}k`); break;
    }

    args.push("-y", outName);
    appendLog(`[Exec] ffmpeg ${args.join(" ")}`);

    const ret = await ff.exec(args);
    if (ret !== 0) {
      try { await ff.deleteFile(inName); } catch {}
      throw new Error(t("errFfmpegExit", { code: ret }));
    }

    const outData = await ff.readFile(outName);
    try { await ff.deleteFile(inName); } catch {}
    try { await ff.deleteFile(outName); } catch {}

    item.progress = 100;
    updateCardProgress(item);
    return new Blob([outData.buffer], { type: FORMAT_INFO[cfg.fmt].mime });
  }

  function buildConfigForItem(item) {
    const fmt = outputFormat.value;
    const trimStart = trimStartEl.value !== "" ? Math.max(0, parseFloat(trimStartEl.value)) : null;
    const trimEnd = trimEndEl.value !== "" ? Math.max(0, parseFloat(trimEndEl.value)) : null;

    let kbps = parseInt(bitrateSelect.value, 10) || 128;
    if (compressMode === "target" && FORMAT_INFO[fmt].lossy) {
      const targetMB = Math.max(0.05, parseFloat(targetMBEl.value) || 2);
      const effDur = (trimEnd && trimEnd > (trimStart || 0))
        ? (trimEnd - (trimStart || 0))
        : (item.duration > 0 ? Math.max(1, item.duration - (trimStart || 0)) : 180);
      const calc = Math.floor((targetMB * 8192 * 0.96) / effDur);
      kbps = Math.max(32, Math.min(320, calc));
    }

    return {
      engine: engineSelect.value,
      fmt,
      kbps,
      sampleRate: sampleRateSelect.value,
      channels: channelsSelect.value,
      volumeDb: parseInt(volumeRange.value, 10) || 0,
      loudnorm: loudnormCheck.checked,
      trimStart,
      trimEnd,
    };
  }

  async function processItem(item) {
    activeItem = item;
    item.status = "processing";
    item.progress = 0;
    item.error = null;
    renderList();

    try {
      const cfg = buildConfigForItem(item);
      item.usedKbps = FORMAT_INFO[cfg.fmt].lossy ? cfg.kbps : null;
      const blob = cfg.engine === "webaudio"
        ? await convertWithWebAudio(item, cfg)
        : await convertWithFFmpeg(item, cfg);

      if (item.outUrl) URL.revokeObjectURL(item.outUrl);
      item.outBlob = blob;
      item.outUrl = URL.createObjectURL(blob);
      item.outExt = FORMAT_INFO[cfg.fmt].ext;
      item.outName = `${stripExt(item.file.name)}.${item.outExt}`;
      item.status = "done";
    } catch (err) {
      item.status = "error";
      item.error = err.message || String(err);
      appendLog(`[Error] ${item.file.name}: ${item.error}`);
    } finally {
      activeItem = null;
      renderList();
      updateStats();
    }
  }

  async function processAll() {
    if (isProcessing || !items.length) return;
    isProcessing = true;
    convertAllBtn.disabled = true;
    convertAllBtn.textContent = t("convertingAll");
    try {
      for (const item of items) await processItem(item);
      const ok = items.filter((i) => i.status === "done").length;
      showToast(t("toastBatchDone", { ok, total: items.length }));
    } finally {
      isProcessing = false;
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
        sampleRate: 0,
        channels: 0,
        peaks: null,
        status: "pending",
        progress: 0,
        outBlob: null,
        outUrl: null,
        outName: null,
        outExt: null,
        usedKbps: null,
        error: null,
      };
      items.push(item);
      renderList();
      updateStats();

      probeAudioMetadata(file, url).then((meta) => {
        item.duration = meta.duration;
        item.sampleRate = meta.sampleRate;
        item.channels = meta.channels;
        item.peaks = meta.peaks;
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
    const fill = document.getElementById(`prog-${item.id}`);
    const pctText = document.getElementById(`pct-${item.id}`);
    if (fill) fill.style.width = `${item.progress}%`;
    if (pctText) pctText.textContent = t("convertingPct", { pct: item.progress });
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
    fileListEl.querySelectorAll(".audio-card").forEach((n) => n.remove());

    for (const item of items) {
      const card = document.createElement("div");
      card.className = "audio-card";

      const head = document.createElement("div");
      head.className = "card-head";

      const info = document.createElement("div");
      const title = document.createElement("div");
      title.className = "file-title";
      title.textContent = item.outName ? `${item.file.name}  →  ${item.outName}` : item.file.name;

      const meta = document.createElement("div");
      meta.className = "file-meta";
      const parts = [formatBytes(item.file.size)];
      if (item.duration > 0) parts.push(t("durationPrefix", { dur: formatDuration(item.duration) }));
      if (item.sampleRate > 0) parts.push(`${(item.sampleRate / 1000).toFixed(1)}kHz`);
      if (item.channels > 0) parts.push(item.channels === 1 ? t("monoText") : t("channelsText", { n: item.channels }));
      meta.appendChild(Object.assign(document.createElement("span"), { textContent: parts.join(" · ") }));

      if (item.status === "processing") {
        const badge = document.createElement("span");
        badge.className = "pill-sm pill-warn";
        badge.id = `pct-${item.id}`;
        badge.textContent = t("convertingPct", { pct: item.progress });
        meta.appendChild(badge);
      } else if (item.status === "done" && item.outBlob) {
        const outSpan = document.createElement("span");
        const kbpsInfo = item.usedKbps ? ` (${item.usedKbps}k)` : "";
        outSpan.textContent = `→ ${formatBytes(item.outBlob.size)}${kbpsInfo}`;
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
        dlBtn.textContent = t("btnDownloadAudio");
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
        convertAllBtn.disabled = true;
        try { await processItem(item); } finally {
          isProcessing = false;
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

      if (item.peaks) {
        const waveWrap = document.createElement("div");
        waveWrap.className = "wave-wrap";
        const canvas = document.createElement("canvas");
        waveWrap.appendChild(canvas);
        card.appendChild(waveWrap);
        requestAnimationFrame(() => drawWaveform(canvas, item.peaks));
      }

      if (item.status === "processing") {
        const track = document.createElement("div");
        track.className = "progress-track";
        const fill = document.createElement("div");
        fill.className = "progress-fill";
        fill.id = `prog-${item.id}`;
        fill.style.width = `${item.progress}%`;
        track.appendChild(fill);
        card.appendChild(track);
      }

      const players = document.createElement("div");
      players.className = "players-grid";
      if (!item.file.type.startsWith("video/")) {
        const pOrig = document.createElement("div");
        pOrig.className = "player-box";
        const sp1 = document.createElement("span");
        sp1.textContent = t("playerOrig", { size: formatBytes(item.file.size) });
        const a1 = document.createElement("audio");
        a1.controls = true;
        a1.src = item.origUrl;
        pOrig.append(sp1, a1);
        players.appendChild(pOrig);
      }
      if (item.status === "done" && item.outUrl) {
        const pOut = document.createElement("div");
        pOut.className = "player-box";
        const sp2 = document.createElement("span");
        sp2.textContent = t("playerOut", { ext: item.outExt.toUpperCase(), size: formatBytes(item.outBlob.size) });
        const a2 = document.createElement("audio");
        a2.controls = true;
        a2.src = item.outUrl;
        pOut.append(sp2, a2);
        players.appendChild(pOut);
      }
      if (players.children.length) card.appendChild(players);

      fileListEl.appendChild(card);
    }
  }

  function syncUI() {
    const engine = engineSelect.value;
    const isWebAudio = engine === "webaudio";
    Array.from(outputFormat.options).forEach((opt) => {
      opt.disabled = isWebAudio && opt.value !== "mp3" && opt.value !== "wav";
    });
    if (isWebAudio && outputFormat.value !== "mp3" && outputFormat.value !== "wav") {
      outputFormat.value = "mp3";
    }
    loudnormRow.hidden = isWebAudio;

    const info = FORMAT_INFO[outputFormat.value];
    formatHint.textContent = t(info.hintKey);
    compressModeField.hidden = !info.lossy;
    bitrateField.hidden = !info.lossy || compressMode !== "bitrate";
    targetSizeField.hidden = !info.lossy || compressMode !== "target";

    if (engineLoading) {
      setEngineStatus("loading", t("engineLoading"));
    } else if (isWebAudio) {
      setEngineStatus("ready", t("engineWebAudioReady"));
    } else if (ffmpegReady) {
      setEngineStatus("ready", t("engineReady"));
    } else {
      setEngineStatus("", t("engineStandby"));
    }
  }

  engineSelect.addEventListener("change", syncUI);
  outputFormat.addEventListener("change", syncUI);
  volumeRange.addEventListener("input", () => {
    const v = parseInt(volumeRange.value, 10);
    volumeValue.textContent = `${v > 0 ? "+" : ""}${v} dB`;
  });

  document.querySelectorAll(".seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".seg-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      compressMode = btn.dataset.mode;
      syncUI();
    });
  });
  document.querySelectorAll(".chip[data-mb]").forEach((btn) => {
    btn.addEventListener("click", () => { targetMBEl.value = btn.dataset.mb; });
  });

  resetBtn.addEventListener("click", () => {
    outputFormat.value = "mp3";
    compressMode = "bitrate";
    document.querySelectorAll(".seg-btn").forEach((b) => b.classList.toggle("active", b.dataset.mode === "bitrate"));
    bitrateSelect.value = "128";
    targetMBEl.value = "2";
    sampleRateSelect.value = "orig";
    channelsSelect.value = "orig";
    volumeRange.value = "0";
    volumeValue.textContent = "0 dB";
    loudnormCheck.checked = false;
    trimStartEl.value = "";
    trimEndEl.value = "";
    syncUI();
    showToast(t("toastReset"));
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
      downloadBlob(blob, `converted_audio_${Date.now()}.zip`);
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
