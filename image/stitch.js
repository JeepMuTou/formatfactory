(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const { t } = window.StudioI18n;
  const Bridge = window.ImageStudioBridge;

  // DOM
  const stDropzone = $("stDropzone");
  const stFileInput = $("stFileInput");
  const stList = $("stList");
  const stEmpty = $("stEmpty");
  const stClearBtn = $("stClearBtn");
  const stPreviewPanel = $("stPreviewPanel");
  const stPreviewCanvas = $("stPreviewCanvas");
  const stOutputDimBadge = $("stOutputDimBadge");

  const stLayoutMode = $("stLayoutMode");
  const stAlignField = $("stAlignField");
  const stAlignStrategy = $("stAlignStrategy");
  const stCustomDimField = $("stCustomDimField");
  const stCustomDim = $("stCustomDim");
  const stGridOpts = $("stGridOpts");
  const stCols = $("stCols");
  const stCellRatio = $("stCellRatio");
  const stCellSize = $("stCellSize");
  const stGridFit = $("stGridFit");

  const stGap = $("stGap");
  const stGapVal = $("stGapVal");
  const stPadding = $("stPadding");
  const stPaddingVal = $("stPaddingVal");
  const stRadius = $("stRadius");
  const stRadiusVal = $("stRadiusVal");
  const stBgColor = $("stBgColor");
  const stTransparentBg = $("stTransparentBg");
  const stFormat = $("stFormat");
  const stQuality = $("stQuality");
  const stDownloadBtn = $("stDownloadBtn");
  const stSendToConvertBtn = $("stSendToConvertBtn");

  // State
  let stItems = [];
  let stNextId = 1;
  let lastDims = { w: 0, h: 0 };

  function syncStitchUI() {
    const mode = stLayoutMode.value;
    const isGrid = mode === "grid";
    stAlignField.hidden = isGrid;
    stCustomDimField.hidden = isGrid || stAlignStrategy.value !== "custom";
    stGridOpts.hidden = !isGrid;
  }

  function roundedRectPath(ctx, x, y, w, h, r) {
    const rad = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  function drawRoundedImage(ctx, img, x, y, w, h, radius, fitMode = "stretch") {
    ctx.save();
    roundedRectPath(ctx, x, y, w, h, radius);
    ctx.clip();

    if (fitMode === "cover") {
      const srcRatio = img.naturalWidth / img.naturalHeight;
      const dstRatio = w / h;
      let sx = 0, sy = 0, sw = img.naturalWidth, sh = img.naturalHeight;
      if (srcRatio > dstRatio) {
        sw = img.naturalHeight * dstRatio;
        sx = (img.naturalWidth - sw) / 2;
      } else {
        sh = img.naturalWidth / dstRatio;
        sy = (img.naturalHeight - sh) / 2;
      }
      ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
    } else if (fitMode === "contain") {
      const ratio = Math.min(w / img.naturalWidth, h / img.naturalHeight);
      const dw = img.naturalWidth * ratio;
      const dh = img.naturalHeight * ratio;
      ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
    } else {
      ctx.drawImage(img, x, y, w, h);
    }
    ctx.restore();
  }

  function renderStitchToCanvas(canvas) {
    if (!stItems.length) {
      stPreviewPanel.hidden = true;
      stDownloadBtn.disabled = true;
      stSendToConvertBtn.disabled = true;
      return null;
    }

    const mode = stLayoutMode.value;
    const gap = parseInt(stGap.value, 10) || 0;
    const pad = parseInt(stPadding.value, 10) || 0;
    const radius = parseInt(stRadius.value, 10) || 0;
    const fmt = stFormat.value;
    const transparent = stTransparentBg.checked && fmt !== "image/jpeg";
    const bgColor = stBgColor.value || "#ffffff";

    let totalW = 0;
    let totalH = 0;
    const placements = [];

    if (mode === "vertical") {
      const strat = stAlignStrategy.value;
      let baseW = Math.max(...stItems.map((i) => i.w));
      if (strat === "min") baseW = Math.min(...stItems.map((i) => i.w));
      else if (strat === "first") baseW = stItems[0].w;
      else if (strat === "custom") baseW = Math.max(100, parseInt(stCustomDim.value, 10) || 1080);

      let curY = pad;
      for (const it of stItems) {
        const h = Math.max(1, Math.round((it.h * baseW) / it.w));
        placements.push({ img: it.img, x: pad, y: curY, w: baseW, h, fit: "stretch" });
        curY += h + gap;
      }
      totalW = baseW + pad * 2;
      totalH = Math.max(1, curY - gap + pad);
    } else if (mode === "horizontal") {
      const strat = stAlignStrategy.value;
      let baseH = Math.max(...stItems.map((i) => i.h));
      if (strat === "min") baseH = Math.min(...stItems.map((i) => i.h));
      else if (strat === "first") baseH = stItems[0].h;
      else if (strat === "custom") baseH = Math.max(100, parseInt(stCustomDim.value, 10) || 1080);

      let curX = pad;
      for (const it of stItems) {
        const w = Math.max(1, Math.round((it.w * baseH) / it.h));
        placements.push({ img: it.img, x: curX, y: pad, w, h: baseH, fit: "stretch" });
        curX += w + gap;
      }
      totalW = Math.max(1, curX - gap + pad);
      totalH = baseH + pad * 2;
    } else {
      const cols = Math.max(1, parseInt(stCols.value, 10) || 2);
      const ratio = parseFloat(stCellRatio.value) || 1;
      const cellW = Math.max(120, parseInt(stCellSize.value, 10) || 600);
      const cellH = Math.max(120, Math.round(cellW / ratio));
      const fit = stGridFit.value;
      const rows = Math.ceil(stItems.length / cols);

      stItems.forEach((it, idx) => {
        const c = idx % cols;
        const r = Math.floor(idx / cols);
        const x = pad + c * (cellW + gap);
        const y = pad + r * (cellH + gap);
        placements.push({ img: it.img, x, y, w: cellW, h: cellH, fit });
      });
      totalW = pad * 2 + cols * cellW + Math.max(0, cols - 1) * gap;
      totalH = pad * 2 + rows * cellH + Math.max(0, rows - 1) * gap;
    }

    // Clamp safely to avoid exceeding browser maximum canvas dimensions
    const MAX_SIDE = 12000;
    let scale = 1;
    if (totalW > MAX_SIDE || totalH > MAX_SIDE) {
      scale = Math.min(MAX_SIDE / totalW, MAX_SIDE / totalH);
    }

    const outW = Math.max(1, Math.round(totalW * scale));
    const outH = Math.max(1, Math.round(totalH * scale));
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    ctx.clearRect(0, 0, outW, outH);
    if (!transparent) {
      ctx.fillStyle = bgColor;
      ctx.fillRect(0, 0, outW, outH);
    }

    for (const p of placements) {
      drawRoundedImage(
        ctx,
        p.img,
        p.x * scale,
        p.y * scale,
        p.w * scale,
        p.h * scale,
        radius * scale,
        p.fit
      );
    }

    lastDims = { w: outW, h: outH };
    stPreviewPanel.hidden = false;
    stDownloadBtn.disabled = false;
    stSendToConvertBtn.disabled = false;
    stOutputDimBadge.textContent = t("stOutDimTpl", { w: outW, h: outH, n: stItems.length });
    return { w: outW, h: outH };
  }

  function renderStitchList() {
    stList.querySelectorAll(".stitch-item").forEach((n) => n.remove());
    stEmpty.hidden = stItems.length > 0;

    stItems.forEach((it, idx) => {
      const row = document.createElement("div");
      row.className = "stitch-item";

      const left = document.createElement("div");
      left.className = "stitch-item-left";
      left.innerHTML = `<div class="stitch-thumb"><img src="${it.url}" alt="" /></div>`;
      const info = document.createElement("div");
      info.className = "file-info";
      info.innerHTML = `<div class="file-name">#${idx + 1} · ${it.file.name}</div><div class="file-meta"><span>${it.w}×${it.h} · ${Bridge.formatBytes(it.file.size)}</span></div>`;
      left.appendChild(info);

      const actions = document.createElement("div");
      actions.className = "file-actions";
      const up = document.createElement("button");
      up.type = "button"; up.className = "btn-icon btn-xs"; up.textContent = "↑"; up.disabled = idx === 0;
      up.addEventListener("click", () => {
        [stItems[idx - 1], stItems[idx]] = [stItems[idx], stItems[idx - 1]];
        renderStitchList();
        renderStitchToCanvas(stPreviewCanvas);
      });
      const down = document.createElement("button");
      down.type = "button"; down.className = "btn-icon btn-xs"; down.textContent = "↓"; down.disabled = idx === stItems.length - 1;
      down.addEventListener("click", () => {
        [stItems[idx + 1], stItems[idx]] = [stItems[idx], stItems[idx + 1]];
        renderStitchList();
        renderStitchToCanvas(stPreviewCanvas);
      });
      const del = document.createElement("button");
      del.type = "button"; del.className = "btn-ghost btn-xs"; del.textContent = t("btnRemove");
      del.addEventListener("click", () => {
        URL.revokeObjectURL(it.url);
        stItems = stItems.filter((x) => x.id !== it.id);
        renderStitchList();
        renderStitchToCanvas(stPreviewCanvas);
      });
      actions.append(up, down, del);
      row.append(left, actions);
      stList.appendChild(row);
    });
  }

  async function addStitchFiles(fileList) {
    const files = Array.from(fileList).filter((f) => f.type.startsWith("image/"));
    if (!files.length) return Bridge.showToast(t("toastNoImages"));
    for (const file of files) {
      const url = URL.createObjectURL(file);
      const img = await new Promise((res) => {
        const im = new Image();
        im.onload = () => res(im);
        im.onerror = () => res(null);
        im.src = url;
      });
      if (img) {
        stItems.push({ id: stNextId++, file, url, img, w: img.naturalWidth, h: img.naturalHeight });
      } else {
        URL.revokeObjectURL(url);
      }
    }
    renderStitchList();
    renderStitchToCanvas(stPreviewCanvas);
  }

  async function exportStitchBlob() {
    if (!stItems.length) return null;
    const dims = renderStitchToCanvas(stPreviewCanvas);
    if (!dims) return null;
    const mime = stFormat.value;
    const q = Math.max(0.1, Math.min(1, (parseInt(stQuality.value, 10) || 90) / 100));
    const blob = await Bridge.canvasToBlob(stPreviewCanvas, mime, q);
    const ext = mime === "image/jpeg" ? "jpg" : (mime === "image/webp" ? "webp" : "png");
    const filename = `stitched_${stLayoutMode.value}_${Date.now()}.${ext}`;
    return { blob, filename, w: dims.w, h: dims.h };
  }

  // Events
  stLayoutMode.addEventListener("change", () => { syncStitchUI(); renderStitchToCanvas(stPreviewCanvas); });
  stAlignStrategy.addEventListener("change", () => { syncStitchUI(); renderStitchToCanvas(stPreviewCanvas); });

  [
    [stGap, stGapVal],
    [stPadding, stPaddingVal],
    [stRadius, stRadiusVal],
  ].forEach(([el, badge]) => {
    el.addEventListener("input", () => {
      badge.textContent = `${el.value} px`;
      renderStitchToCanvas(stPreviewCanvas);
    });
  });

  [stCustomDim, stCols, stCellRatio, stCellSize, stGridFit, stBgColor, stTransparentBg, stFormat].forEach((el) => {
    el.addEventListener("input", () => renderStitchToCanvas(stPreviewCanvas));
    el.addEventListener("change", () => renderStitchToCanvas(stPreviewCanvas));
  });

  stClearBtn.addEventListener("click", () => {
    stItems.forEach((x) => URL.revokeObjectURL(x.url));
    stItems = [];
    renderStitchList();
    renderStitchToCanvas(stPreviewCanvas);
  });

  stDownloadBtn.addEventListener("click", async () => {
    const res = await exportStitchBlob();
    if (!res) return;
    Bridge.downloadBlob(res.blob, res.filename);
    Bridge.showToast(t("toastStitchExported", { w: res.w, h: res.h, size: Bridge.formatBytes(res.blob.size) }));
  });

  stSendToConvertBtn.addEventListener("click", async () => {
    const res = await exportStitchBlob();
    if (!res) return;
    const f = new File([res.blob], res.filename, { type: res.blob.type });
    await Bridge.addFilesToBatch([f]);
    Bridge.showToast(t("toastSentToQueue"));
  });

  stDropzone.addEventListener("click", () => stFileInput.click());
  stDropzone.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); stFileInput.click(); }
  });
  stFileInput.addEventListener("change", () => {
    if (stFileInput.files.length) addStitchFiles(stFileInput.files);
    stFileInput.value = "";
  });
  ["dragenter", "dragover"].forEach((ev) => {
    stDropzone.addEventListener(ev, (e) => { e.preventDefault(); stDropzone.classList.add("drag-over"); });
  });
  ["dragleave", "drop"].forEach((ev) => {
    stDropzone.addEventListener(ev, (e) => { e.preventDefault(); stDropzone.classList.remove("drag-over"); });
  });
  stDropzone.addEventListener("drop", (e) => {
    if (e.dataTransfer && e.dataTransfer.files.length) addStitchFiles(e.dataTransfer.files);
  });

  window.StudioI18n.onChange(() => {
    renderStitchList();
    if (stItems.length) {
      stOutputDimBadge.textContent = t("stOutDimTpl", { w: lastDims.w, h: lastDims.h, n: stItems.length });
    }
  });

  syncStitchUI();
})();
