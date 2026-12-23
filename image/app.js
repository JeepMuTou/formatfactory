(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const { t } = window.StudioI18n;

  // Elements
  const dropzone = $("dropzone");
  const fileInput = $("fileInput");
  const fileListEl = $("fileList");
  const emptyState = $("emptyState");
  const statsBar = $("statsBar");
  const statCount = $("statCount");
  const statOrig = $("statOrig");
  const statOut = $("statOut");
  const statSaved = $("statSaved");

  const outputFormatEl = $("outputFormat");
  const formatHintEl = $("formatHint");
  const bgColorField = $("bgColorField");
  const bgColorEl = $("bgColor");
  const bgColorHexEl = $("bgColorHex");
  const icoSizeField = $("icoSizeField");
  const icoSizeEl = $("icoSize");
  const compressModeField = $("compressModeField");
  const qualityField = $("qualityField");
  const qualityRange = $("qualityRange");
  const qualityValue = $("qualityValue");
  const targetSizeField = $("targetSizeField");
  const targetKBEl = $("targetKB");
  const allowDownscaleEl = $("allowDownscale");
  const resizeModeEl = $("resizeMode");
  const scaleField = $("scaleField");
  const scaleRange = $("scaleRange");
  const scaleValue = $("scaleValue");
  const dimField = $("dimField");
  const widthInput = $("widthInput");
  const heightInput = $("heightInput");
  const lockAspectEl = $("lockAspect");
  const aspectLockRow = $("aspectLockRow");
  const rotateSelect = $("rotateSelect");

  const processAllBtn = $("processAllBtn");
  const downloadZipBtn = $("downloadZipBtn");
  const clearAllBtn = $("clearAllBtn");
  const resetSettingsBtn = $("resetSettingsBtn");
  const themeBtn = $("themeBtn");
  const langBtn = $("langBtn");
  const toastEl = $("toast");

  // Compare modal elements
  const compareModal = $("compareModal");
  const compareTitle = $("compareTitle");
  const compareMeta = $("compareMeta");
  const compareBeforeImg = $("compareBeforeImg");
  const compareAfterImg = $("compareAfterImg");
  const compareBeforeWrap = $("compareBeforeWrap");
  const compareHandle = $("compareHandle");
  const compareFrame = $("compareFrame");
  const compareSlider = $("compareSlider");
  const tagBefore = $("tagBefore");
  const tagAfter = $("tagAfter");
  const compareDownloadBtn = $("compareDownloadBtn");
  const closeCompareBtn = $("closeCompareBtn");

  // State
  let compressMode = "quality";
  let avifSupported = false;
  let items = [];
  let nextId = 1;
  let activeCompareItem = null;
  let isProcessing = false;
  let currentTheme = "dark";

  const FORMAT_EXT = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/avif": "avif",
    "image/bmp": "bmp",
    "image/x-icon": "ico",
  };

  const FORMAT_HINT_KEYS = {
    auto: "hintAuto",
    "image/webp": "hintWebp",
    "image/jpeg": "hintJpeg",
    "image/png": "hintPng",
    "image/avif": "hintAvif",
    "image/bmp": "hintBmp",
    "image/x-icon": "hintIco",
  };

  function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes < 0) return "-";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  let toastTimer = null;
  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2600);
  }

  function stripExt(name) {
    const idx = name.lastIndexOf(".");
    return idx > 0 ? name.slice(0, idx) : name;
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

  function probeAvifSupport() {
    const c = document.createElement("canvas");
    c.width = 4;
    c.height = 4;
    return new Promise((resolve) => {
      try {
        c.toBlob((blob) => resolve(Boolean(blob && blob.type === "image/avif")), "image/avif", 0.7);
      } catch {
        resolve(false);
      }
    });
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

  function encodeBMP(imageData) {
    const { width, height, data } = imageData;
    const rowStride = Math.floor((width * 3 + 3) / 4) * 4;
    const pixelArraySize = rowStride * height;
    const fileSize = 54 + pixelArraySize;
    const buffer = new ArrayBuffer(fileSize);
    const view = new DataView(buffer);

    view.setUint8(0, 0x42);
    view.setUint8(1, 0x4d);
    view.setUint32(2, fileSize, true);
    view.setUint32(10, 54, true);

    view.setUint32(14, 40, true);
    view.setInt32(18, width, true);
    view.setInt32(22, height, true);
    view.setUint16(26, 1, true);
    view.setUint16(28, 24, true);
    view.setUint32(34, pixelArraySize, true);

    const bytes = new Uint8Array(buffer);
    for (let y = 0; y < height; y++) {
      const dstRow = 54 + (height - 1 - y) * rowStride;
      const srcRow = y * width * 4;
      for (let x = 0; x < width; x++) {
        const s = srcRow + x * 4;
        const d = dstRow + x * 3;
        bytes[d] = data[s + 2];
        bytes[d + 1] = data[s + 1];
        bytes[d + 2] = data[s];
      }
    }
    return new Blob([buffer], { type: "image/bmp" });
  }

  async function encodeICO(canvas) {
    const pngBlob = await canvasToBlob(canvas, "image/png", 1);
    const pngBytes = new Uint8Array(await pngBlob.arrayBuffer());
    const w = canvas.width >= 256 ? 0 : canvas.width;
    const h = canvas.height >= 256 ? 0 : canvas.height;
    const totalLen = 6 + 16 + pngBytes.length;
    const buf = new ArrayBuffer(totalLen);
    const view = new DataView(buf);

    view.setUint16(0, 0, true);
    view.setUint16(2, 1, true);
    view.setUint16(4, 1, true);

    view.setUint8(6, w);
    view.setUint8(7, h);
    view.setUint8(8, 0);
    view.setUint8(9, 0);
    view.setUint16(10, 1, true);
    view.setUint16(12, 32, true);
    view.setUint32(14, pngBytes.length, true);
    view.setUint32(18, 22, true);

    new Uint8Array(buf, 22).set(pngBytes);
    return new Blob([buf], { type: "image/x-icon" });
  }

  function canvasToBlob(canvas, mime, quality) {
    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (!blob) return reject(new Error(t("errExportMime", { mime })));
        resolve(blob);
      }, mime, quality);
    });
  }

  async function encodePNG(canvas, qualityPct) {
    if (typeof window.UPNG !== "undefined" && qualityPct < 100) {
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const cnum = Math.max(16, Math.min(256, Math.round(16 + (qualityPct / 99) * 240)));
      const buf = window.UPNG.encode([imgData.data.buffer], canvas.width, canvas.height, cnum);
      return new Blob([buf], { type: "image/png" });
    }
    if (typeof window.UPNG !== "undefined") {
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const buf = window.UPNG.encode([imgData.data.buffer], canvas.width, canvas.height, 0);
      return new Blob([buf], { type: "image/png" });
    }
    return canvasToBlob(canvas, "image/png", 1);
  }

  function loadImageFromFile(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const w = img.naturalWidth || img.width || 800;
        const h = img.naturalHeight || img.height || 600;
        resolve({ img, url, width: w, height: h });
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error(t("errDecode")));
      };
      img.src = url;
    });
  }

  function resolveTargetMime(origType) {
    const sel = outputFormatEl.value;
    if (sel !== "auto") {
      if (sel === "image/avif" && !avifSupported) return "image/webp";
      return sel;
    }
    if (origType === "image/jpeg" || origType === "image/jpg") return "image/jpeg";
    if (origType === "image/webp") return "image/webp";
    if (origType === "image/avif" && avifSupported) return "image/avif";
    if (origType === "image/png") return "image/png";
    return "image/webp";
  }

  function computeDimensions(srcW, srcH, targetMime, extraScale = 1) {
    const rot = parseInt(rotateSelect.value, 10) || 0;
    const baseW = rot === 90 || rot === 270 ? srcH : srcW;
    const baseH = rot === 90 || rot === 270 ? srcW : srcH;

    if (targetMime === "image/x-icon") {
      const s = parseInt(icoSizeEl.value, 10) || 256;
      return { w: s, h: s, rot, fitContain: true };
    }

    let w = baseW;
    let h = baseH;
    const mode = resizeModeEl.value;

    if (mode === "scale") {
      const ratio = (parseInt(scaleRange.value, 10) || 100) / 100;
      w = Math.max(1, Math.round(baseW * ratio));
      h = Math.max(1, Math.round(baseH * ratio));
    } else if (mode === "max") {
      const maxW = parseInt(widthInput.value, 10) || Infinity;
      const maxH = parseInt(heightInput.value, 10) || Infinity;
      const ratio = Math.min(1, maxW / baseW, maxH / baseH);
      w = Math.max(1, Math.round(baseW * ratio));
      h = Math.max(1, Math.round(baseH * ratio));
    } else if (mode === "exact") {
      const reqW = parseInt(widthInput.value, 10);
      const reqH = parseInt(heightInput.value, 10);
      if (lockAspectEl.checked) {
        if (reqW && reqH) {
          const ratio = Math.min(reqW / baseW, reqH / baseH);
          w = Math.max(1, Math.round(baseW * ratio));
          h = Math.max(1, Math.round(baseH * ratio));
        } else if (reqW) {
          w = reqW;
          h = Math.max(1, Math.round((baseH * reqW) / baseW));
        } else if (reqH) {
          h = reqH;
          w = Math.max(1, Math.round((baseW * reqH) / baseH));
        }
      } else {
        w = reqW || baseW;
        h = reqH || baseH;
      }
    }

    if (extraScale < 1) {
      w = Math.max(16, Math.round(w * extraScale));
      h = Math.max(16, Math.round(h * extraScale));
    }
    return { w, h, rot, fitContain: false };
  }

  function renderToCanvas(img, dims, targetMime) {
    const canvas = document.createElement("canvas");
    canvas.width = dims.w;
    canvas.height = dims.h;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    if (targetMime === "image/jpeg" || targetMime === "image/bmp") {
      ctx.fillStyle = bgColorEl.value || "#ffffff";
      ctx.fillRect(0, 0, dims.w, dims.h);
    }

    ctx.save();
    ctx.translate(dims.w / 2, dims.h / 2);
    ctx.rotate((dims.rot * Math.PI) / 180);

    let drawW = dims.rot === 90 || dims.rot === 270 ? dims.h : dims.w;
    let drawH = dims.rot === 90 || dims.rot === 270 ? dims.w : dims.h;

    if (dims.fitContain) {
      const ratio = Math.min(drawW / img.naturalWidth, drawH / img.naturalHeight);
      drawW = img.naturalWidth * ratio;
      drawH = img.naturalHeight * ratio;
    }

    ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();
    return canvas;
  }

  async function encodeCanvas(canvas, mime, qualityPct) {
    if (mime === "image/bmp") {
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      return encodeBMP(ctx.getImageData(0, 0, canvas.width, canvas.height));
    }
    if (mime === "image/x-icon") return encodeICO(canvas);
    if (mime === "image/png") return encodePNG(canvas, qualityPct);
    return canvasToBlob(canvas, mime, qualityPct / 100);
  }

  async function processItem(item) {
    item.status = "processing";
    item.error = null;
    renderList();

    try {
      const targetMime = resolveTargetMime(item.file.type);
      const isLosslessFixed = targetMime === "image/bmp" || targetMime === "image/x-icon";
      let finalBlob = null;
      let finalDims = null;
      let usedQuality = parseInt(qualityRange.value, 10) || 80;

      if (compressMode === "target" && !isLosslessFixed) {
        const targetBytes = Math.max(5 * 1024, (parseFloat(targetKBEl.value) || 200) * 1024);
        let scale = 1.0;
        let bestBlob = null;
        let bestDims = null;
        let bestQ = 80;

        for (let scaleTry = 0; scaleTry < (allowDownscaleEl.checked ? 6 : 1); scaleTry++) {
          const dims = computeDimensions(item.origW, item.origH, targetMime, scale);
          const canvas = renderToCanvas(item.imgEl, dims, targetMime);

          const hiBlob = await encodeCanvas(canvas, targetMime, 96);
          if (hiBlob.size <= targetBytes) {
            bestBlob = hiBlob;
            bestDims = dims;
            bestQ = 96;
            break;
          }

          let lo = 8;
          let hi = 95;
          let candidate = null;
          let candQ = lo;
          for (let step = 0; step < 7; step++) {
            const mid = Math.round((lo + hi) / 2);
            const b = await encodeCanvas(canvas, targetMime, mid);
            if (b.size <= targetBytes) {
              candidate = b;
              candQ = mid;
              lo = mid + 1;
            } else {
              hi = mid - 1;
            }
          }

          if (candidate) {
            bestBlob = candidate;
            bestDims = dims;
            bestQ = candQ;
            break;
          } else {
            const minBlob = await encodeCanvas(canvas, targetMime, 8);
            bestBlob = minBlob;
            bestDims = dims;
            bestQ = 8;
            if (!allowDownscaleEl.checked) break;
            const ratio = Math.sqrt(targetBytes / Math.max(minBlob.size, 1));
            scale *= Math.max(0.5, Math.min(0.85, ratio * 0.95));
          }
        }

        finalBlob = bestBlob;
        finalDims = bestDims;
        usedQuality = bestQ;
      } else {
        finalDims = computeDimensions(item.origW, item.origH, targetMime, 1);
        const canvas = renderToCanvas(item.imgEl, finalDims, targetMime);
        finalBlob = await encodeCanvas(canvas, targetMime, usedQuality);
      }

      if (item.outUrl) URL.revokeObjectURL(item.outUrl);
      item.outBlob = finalBlob;
      item.outUrl = URL.createObjectURL(finalBlob);
      item.outMime = targetMime;
      item.outW = finalDims.w;
      item.outH = finalDims.h;
      item.outQuality = usedQuality;
      item.outName = `${stripExt(item.file.name)}.${FORMAT_EXT[targetMime] || "bin"}`;
      item.status = "done";
    } catch (err) {
      item.status = "error";
      item.error = err.message || String(err);
    }

    renderList();
    updateStats();
  }

  async function processAll() {
    if (isProcessing || !items.length) return;
    isProcessing = true;
    processAllBtn.disabled = true;
    processAllBtn.textContent = t("processingBtn");
    try {
      for (const item of items) await processItem(item);
      showToast(t("toastDoneAll", { count: items.length }));
    } finally {
      isProcessing = false;
      processAllBtn.disabled = !items.length;
      processAllBtn.textContent = t("processAll");
      updateStats();
    }
  }

  async function addFiles(fileList) {
    const files = Array.from(fileList).filter((f) => f.type.startsWith("image/") || /\.(png|jpe?g|webp|avif|gif|bmp|svg|ico)$/i.test(f.name));
    if (!files.length) {
      showToast(t("toastNoImages"));
      return;
    }

    const newlyAdded = [];
    for (const file of files) {
      try {
        const loaded = await loadImageFromFile(file);
        const item = {
          id: nextId++,
          file,
          imgEl: loaded.img,
          origUrl: loaded.url,
          origW: loaded.width,
          origH: loaded.height,
          status: "pending",
          outBlob: null,
          outUrl: null,
          outMime: null,
          outW: null,
          outH: null,
          outName: null,
          outQuality: null,
          error: null,
        };
        items.push(item);
        newlyAdded.push(item);
      } catch {
        showToast(t("toastSkipDecode", { name: file.name }));
      }
    }

    renderList();
    updateStats();

    if (newlyAdded.length && !isProcessing) {
      isProcessing = true;
      processAllBtn.disabled = true;
      processAllBtn.textContent = t("processingBtn");
      try {
        for (const it of newlyAdded) await processItem(it);
      } finally {
        isProcessing = false;
        processAllBtn.disabled = !items.length;
        processAllBtn.textContent = t("processAll");
        updateStats();
      }
    }
  }

  function removeItem(id) {
    const idx = items.findIndex((x) => x.id === id);
    if (idx === -1) return;
    const [removed] = items.splice(idx, 1);
    if (removed.origUrl) URL.revokeObjectURL(removed.origUrl);
    if (removed.outUrl) URL.revokeObjectURL(removed.outUrl);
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

  function updateStats() {
    const hasItems = items.length > 0;
    statsBar.hidden = !hasItems;
    emptyState.hidden = hasItems;
    processAllBtn.disabled = !hasItems || isProcessing;

    const doneItems = items.filter((i) => i.status === "done" && i.outBlob);
    downloadZipBtn.disabled = !doneItems.length || typeof window.JSZip === "undefined";

    if (!hasItems) return;
    const origSum = items.reduce((a, b) => a + b.file.size, 0);
    statCount.textContent = `${doneItems.length} / ${items.length}`;
    statOrig.textContent = formatBytes(origSum);

    if (doneItems.length) {
      const outSum = doneItems.reduce((a, b) => a + b.outBlob.size, 0);
      const doneOrigSum = doneItems.reduce((a, b) => a + b.file.size, 0);
      const saved = doneOrigSum - outSum;
      const pct = doneOrigSum > 0 ? ((saved / doneOrigSum) * 100).toFixed(1) : "0.0";
      statOut.textContent = formatBytes(outSum);
      statSaved.textContent = saved >= 0 ? `-${formatBytes(saved)} (${pct}%)` : `+${formatBytes(-saved)}`;
    } else {
      statOut.textContent = "-";
      statSaved.textContent = "-";
    }
  }

  function renderList() {
    fileListEl.querySelectorAll(".file-card").forEach((n) => n.remove());

    for (const item of items) {
      const card = document.createElement("div");
      card.className = "file-card";

      const thumb = document.createElement("div");
      thumb.className = "thumb";
      thumb.title = t("thumbTitle");
      const img = document.createElement("img");
      img.src = item.outUrl || item.origUrl;
      img.alt = item.file.name;
      thumb.appendChild(img);
      if (item.status === "done") thumb.addEventListener("click", () => openCompare(item));

      const info = document.createElement("div");
      info.className = "file-info";

      const title = document.createElement("div");
      title.className = "file-name";
      title.textContent = item.outName ? `${item.file.name}  →  ${item.outName}` : item.file.name;

      const meta = document.createElement("div");
      meta.className = "file-meta";

      const origSpan = document.createElement("span");
      origSpan.textContent = `${item.origW}×${item.origH} · ${formatBytes(item.file.size)}`;
      meta.appendChild(origSpan);

      if (item.status === "processing") {
        const badge = document.createElement("span");
        badge.className = "pill-sm pill-warn";
        badge.textContent = t("statusProcessing");
        meta.appendChild(badge);
      } else if (item.status === "done" && item.outBlob) {
        const arrow = document.createElement("span");
        arrow.textContent = `→ ${item.outW}×${item.outH} · ${formatBytes(item.outBlob.size)}`;
        meta.appendChild(arrow);

        const diff = item.file.size - item.outBlob.size;
        const pct = item.file.size > 0 ? ((diff / item.file.size) * 100).toFixed(1) : "0";
        const badge = document.createElement("span");
        badge.className = diff >= 0 ? "pill-sm pill-ok" : "pill-sm pill-warn";
        badge.textContent = diff >= 0 ? t("savedPct", { pct }) : t("grownPct", { pct: Math.abs(pct) });
        meta.appendChild(badge);
      } else if (item.status === "error") {
        const badge = document.createElement("span");
        badge.className = "pill-sm pill-err";
        badge.textContent = item.error || t("statusFailed");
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
      actions.className = "file-actions";

      if (item.status === "done" && item.outBlob) {
        const cmpBtn = document.createElement("button");
        cmpBtn.type = "button";
        cmpBtn.className = "btn-icon btn-xs";
        cmpBtn.textContent = t("btnCompare");
        cmpBtn.addEventListener("click", () => openCompare(item));
        actions.appendChild(cmpBtn);

        const dlBtn = document.createElement("button");
        dlBtn.type = "button";
        dlBtn.className = "btn-secondary btn-xs";
        dlBtn.textContent = t("btnDownload");
        dlBtn.addEventListener("click", () => downloadBlob(item.outBlob, item.outName));
        actions.appendChild(dlBtn);
      }

      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "btn-ghost btn-xs";
      editBtn.textContent = t("btnEditInStudio");
      editBtn.addEventListener("click", () => {
        if (window.ImageStudioBridge && window.ImageStudioBridge.openInEditor) {
          window.ImageStudioBridge.openInEditor(item.file);
        }
      });
      actions.appendChild(editBtn);

      const reBtn = document.createElement("button");
      reBtn.type = "button";
      reBtn.className = "btn-ghost btn-xs";
      reBtn.textContent = t("btnReconvert");
      reBtn.addEventListener("click", () => processItem(item));
      actions.appendChild(reBtn);

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "btn-ghost btn-xs";
      delBtn.textContent = t("btnRemove");
      delBtn.addEventListener("click", () => removeItem(item.id));
      actions.appendChild(delBtn);

      card.appendChild(thumb);
      card.appendChild(info);
      card.appendChild(actions);
      fileListEl.appendChild(card);
    }
  }

  function setSplitPosition(pct) {
    const clamped = Math.max(0, Math.min(100, pct));
    compareBeforeWrap.style.width = `${clamped}%`;
    compareHandle.style.left = `${clamped}%`;
    compareSlider.value = String(Math.round(clamped));
  }

  function updateCompareTexts(item) {
    if (!item || !item.outBlob) return;
    compareTitle.textContent = `${item.file.name} → ${item.outName}`;
    const diff = item.file.size - item.outBlob.size;
    const pct = item.file.size > 0 ? ((diff / item.file.size) * 100).toFixed(1) : "0";
    const delta = diff >= 0 ? t("savedPct", { pct }) : t("grownPct", { pct: Math.abs(pct) });
    compareMeta.textContent = t("compareMetaTpl", {
      ow: item.origW,
      oh: item.origH,
      osize: formatBytes(item.file.size),
      nw: item.outW,
      nh: item.outH,
      nsize: formatBytes(item.outBlob.size),
      delta,
    });
    tagBefore.textContent = `${t("tagOrig")} · ${formatBytes(item.file.size)}`;
    tagAfter.textContent = `${(FORMAT_EXT[item.outMime] || "").toUpperCase()} · ${formatBytes(item.outBlob.size)}`;
  }

  function openCompare(item) {
    if (!item || !item.outUrl) return;
    activeCompareItem = item;
    updateCompareTexts(item);

    compareBeforeImg.src = item.origUrl;
    compareAfterImg.src = item.outUrl;
    compareModal.hidden = false;

    const syncWidth = () => {
      compareBeforeImg.style.width = `${compareAfterImg.clientWidth}px`;
      compareBeforeImg.style.height = `${compareAfterImg.clientHeight}px`;
    };
    compareAfterImg.onload = syncWidth;
    requestAnimationFrame(syncWidth);
    setSplitPosition(50);
  }

  function closeCompare() {
    compareModal.hidden = true;
    activeCompareItem = null;
  }

  let draggingSplit = false;
  compareFrame.addEventListener("pointerdown", (e) => {
    draggingSplit = true;
    compareFrame.setPointerCapture(e.pointerId);
    const rect = compareFrame.getBoundingClientRect();
    setSplitPosition(((e.clientX - rect.left) / rect.width) * 100);
  });
  compareFrame.addEventListener("pointermove", (e) => {
    if (!draggingSplit) return;
    const rect = compareFrame.getBoundingClientRect();
    setSplitPosition(((e.clientX - rect.left) / rect.width) * 100);
  });
  compareFrame.addEventListener("pointerup", () => { draggingSplit = false; });
  compareSlider.addEventListener("input", (e) => setSplitPosition(parseFloat(e.target.value)));
  closeCompareBtn.addEventListener("click", closeCompare);
  compareModal.addEventListener("click", (e) => { if (e.target === compareModal) closeCompare(); });
  compareDownloadBtn.addEventListener("click", () => {
    if (activeCompareItem && activeCompareItem.outBlob) {
      downloadBlob(activeCompareItem.outBlob, activeCompareItem.outName);
    }
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !compareModal.hidden) closeCompare();
  });

  function syncAvifOptionText() {
    const avifOpt = $("avifOption");
    if (avifOpt) {
      avifOpt.textContent = avifSupported ? t("fmtAvif") : t("fmtAvifUnsupported");
    }
  }

  function syncSettingsUI() {
    const fmt = outputFormatEl.value;
    const hKey = FORMAT_HINT_KEYS[fmt];
    formatHintEl.textContent = hKey ? t(hKey) : "";
    bgColorField.hidden = !(fmt === "image/jpeg" || fmt === "image/bmp");
    icoSizeField.hidden = fmt !== "image/x-icon";

    const fixedLossless = fmt === "image/bmp" || fmt === "image/x-icon";
    compressModeField.hidden = fixedLossless;
    qualityField.hidden = fixedLossless || compressMode !== "quality";
    targetSizeField.hidden = fixedLossless || compressMode !== "target";

    const rMode = resizeModeEl.value;
    scaleField.hidden = rMode !== "scale";
    dimField.hidden = !(rMode === "max" || rMode === "exact");
    aspectLockRow.hidden = rMode !== "exact";
  }

  outputFormatEl.addEventListener("change", syncSettingsUI);
  resizeModeEl.addEventListener("change", syncSettingsUI);

  bgColorEl.addEventListener("input", () => { bgColorHexEl.value = bgColorEl.value; });
  bgColorHexEl.addEventListener("input", () => {
    if (/^#[0-9a-fA-F]{6}$/.test(bgColorHexEl.value)) bgColorEl.value = bgColorHexEl.value;
  });

  qualityRange.addEventListener("input", () => { qualityValue.textContent = `${qualityRange.value}%`; });
  scaleRange.addEventListener("input", () => { scaleValue.textContent = `${scaleRange.value}%`; });

  document.querySelectorAll(".seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".seg-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      compressMode = btn.dataset.mode;
      syncSettingsUI();
    });
  });

  document.querySelectorAll(".chip[data-q]").forEach((btn) => {
    btn.addEventListener("click", () => {
      qualityRange.value = btn.dataset.q;
      qualityValue.textContent = `${btn.dataset.q}%`;
    });
  });

  document.querySelectorAll(".chip[data-kb]").forEach((btn) => {
    btn.addEventListener("click", () => { targetKBEl.value = btn.dataset.kb; });
  });

  resetSettingsBtn.addEventListener("click", () => {
    outputFormatEl.value = "image/webp";
    compressMode = "quality";
    document.querySelectorAll(".seg-btn").forEach((b) => b.classList.toggle("active", b.dataset.mode === "quality"));
    qualityRange.value = "80";
    qualityValue.textContent = "80%";
    targetKBEl.value = "200";
    allowDownscaleEl.checked = true;
    resizeModeEl.value = "none";
    scaleRange.value = "50";
    scaleValue.textContent = "50%";
    widthInput.value = "1920";
    heightInput.value = "1080";
    lockAspectEl.checked = true;
    rotateSelect.value = "0";
    bgColorEl.value = "#ffffff";
    bgColorHexEl.value = "#ffffff";
    syncSettingsUI();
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

  document.addEventListener("paste", (e) => {
    const pastedFiles = [];
    if (e.clipboardData && e.clipboardData.items) {
      for (const it of e.clipboardData.items) {
        if (it.kind === "file" && it.type.startsWith("image/")) {
          const f = it.getAsFile();
          if (f) pastedFiles.push(f);
        }
      }
    }
    if (pastedFiles.length) addFiles(pastedFiles);
  });

  processAllBtn.addEventListener("click", processAll);
  clearAllBtn.addEventListener("click", clearAll);

  downloadZipBtn.addEventListener("click", async () => {
    const doneItems = items.filter((i) => i.status === "done" && i.outBlob);
    if (!doneItems.length || typeof window.JSZip === "undefined") return;
    downloadZipBtn.disabled = true;
    downloadZipBtn.textContent = t("packingZip");
    try {
      const zip = new window.JSZip();
      const usedNames = new Set();
      for (const it of doneItems) {
        let name = it.outName;
        let idx = 1;
        while (usedNames.has(name)) {
          const ext = FORMAT_EXT[it.outMime] || "bin";
          name = `${stripExt(it.outName)}_${idx++}.${ext}`;
        }
        usedNames.add(name);
        zip.file(name, it.outBlob);
      }
      const zipBlob = await zip.generateAsync({ type: "blob" });
      downloadBlob(zipBlob, `converted_images_${Date.now()}.zip`);
      showToast(t("toastZipDone", { count: doneItems.length }));
    } finally {
      downloadZipBtn.textContent = t("downloadZip");
      updateStats();
    }
  });

  function switchTab(tabName) {
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === tabName));
    document.querySelectorAll(".tab-pane").forEach((p) => p.classList.toggle("active", p.id === `pane-${tabName}`));
    window.dispatchEvent(new CustomEvent("studio-tab-change", { detail: { tab: tabName } }));
  }

  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });

  window.ImageStudioBridge = {
    switchTab,
    addFilesToBatch: (files) => {
      switchTab("convert");
      return addFiles(files);
    },
    openInEditor: null,
    showToast,
    downloadBlob,
    formatBytes,
    stripExt,
    canvasToBlob,
  };

  langBtn.addEventListener("click", () => window.StudioI18n.toggle());
  window.StudioI18n.onChange(() => {
    applyTheme(currentTheme);
    syncAvifOptionText();
    syncSettingsUI();
    renderList();
    updateStats();
    if (activeCompareItem) updateCompareTexts(activeCompareItem);
  });

  (async function init() {
    window.StudioI18n.applyDOM();
    initTheme();
    syncSettingsUI();
    avifSupported = await probeAvifSupport();
    syncAvifOptionText();
  })();
})();
