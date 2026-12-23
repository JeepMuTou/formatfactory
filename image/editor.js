(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const { t } = window.StudioI18n;
  const Bridge = window.ImageStudioBridge;

  // DOM
  const edDropzone = $("edDropzone");
  const edFileInput = $("edFileInput");
  const edShell = $("edShell");
  const edOpenNewBtn = $("edOpenNewBtn");
  const edMetaText = $("edMetaText");
  const edSelectionBadge = $("edSelectionBadge");

  const edCropControls = $("edCropControls");
  const edRetouchControls = $("edRetouchControls");
  const edCropStage = $("edCropStage");
  const edCropImg = $("edCropImg");
  const edRetouchStage = $("edRetouchStage");
  const edRetouchCanvas = $("edRetouchCanvas");

  const edRotLeftBtn = $("edRotLeftBtn");
  const edRotRightBtn = $("edRotRightBtn");
  const edFlipHBtn = $("edFlipHBtn");
  const edFlipVBtn = $("edFlipVBtn");
  const edFineRotate = $("edFineRotate");
  const edFineRotateVal = $("edFineRotateVal");
  const edZoomInBtn = $("edZoomInBtn");
  const edZoomOutBtn = $("edZoomOutBtn");
  const edResetCropBtn = $("edResetCropBtn");
  const edApplyCropBtn = $("edApplyCropBtn");

  const edBright = $("edBright");
  const edBrightVal = $("edBrightVal");
  const edContrast = $("edContrast");
  const edContrastVal = $("edContrastVal");
  const edSat = $("edSat");
  const edSatVal = $("edSatVal");
  const edBlur = $("edBlur");
  const edBlurVal = $("edBlurVal");
  const edDrawColor = $("edDrawColor");
  const edDrawSize = $("edDrawSize");
  const edDrawSizeVal = $("edDrawSizeVal");
  const edUndoBtn = $("edUndoBtn");
  const edClearMarksBtn = $("edClearMarksBtn");
  const edWmText = $("edWmText");
  const edWmPos = $("edWmPos");
  const edWmColor = $("edWmColor");
  const edWmSize = $("edWmSize");
  const edWmAlpha = $("edWmAlpha");
  const edWmAlphaVal = $("edWmAlphaVal");
  const edResetRetouchBtn = $("edResetRetouchBtn");

  const edExportFormat = $("edExportFormat");
  const edExportQuality = $("edExportQuality");
  const edDownloadBtn = $("edDownloadBtn");
  const edSendToConvertBtn = $("edSendToConvertBtn");

  // State
  let sourceFile = null;
  let sourceUrl = null;
  let cropper = null;
  let activeStage = "crop"; // "crop" | "retouch"
  let currentRotation = 0;
  let scaleX = 1;
  let scaleY = 1;
  let lastCropDims = { w: 0, h: 0 };

  // Retouch state
  let baseCanvas = null; // Cropped/rotated base pixels
  let activeFilter = "none";
  let activeDrawTool = "none"; // "none" | "brush" | "rect" | "mosaic"
  let marks = []; // [{ type: 'brush', color, size, points: [[x,y]...] } | { type: 'rect', color, size, x,y,w,h } | { type: 'mosaic', size, x,y,w,h }]
  let activeMark = null;

  const FILTER_PRESETS = {
    none: "",
    bw: "grayscale(100%) contrast(110%)",
    vintage: "sepia(65%) contrast(95%) brightness(105%)",
    warm: "sepia(25%) saturate(135%) brightness(104%)",
    cool: "hue-rotate(190deg) saturate(85%) brightness(103%)",
    vivid: "saturate(155%) contrast(112%)",
    invert: "invert(100%)",
  };

  function destroyCropper() {
    if (cropper) {
      cropper.destroy();
      cropper = null;
    }
  }

  function refreshBadges() {
    if (!sourceFile) return;
    edMetaText.textContent = `${sourceFile.name} · ${Bridge.formatBytes(sourceFile.size)}`;
    if (activeStage === "crop") {
      edSelectionBadge.textContent = t("edCropSelBadge", { w: lastCropDims.w, h: lastCropDims.h });
    } else if (baseCanvas) {
      edSelectionBadge.textContent = t("edRetouchSizeBadge", { w: baseCanvas.width, h: baseCanvas.height });
    }
  }

  function setStage(stage) {
    if (stage === "retouch" && !baseCanvas) {
      if (!captureCropIntoBase()) return;
    }
    activeStage = stage;
    document.querySelectorAll(".ed-stage-btn").forEach((b) => b.classList.toggle("active", b.dataset.stage === stage));
    edCropControls.hidden = stage !== "crop";
    edRetouchControls.hidden = stage !== "retouch";
    edCropStage.hidden = stage !== "crop";
    edRetouchStage.hidden = stage !== "retouch";
    if (stage === "retouch") {
      renderRetouchCanvas();
    } else if (cropper) {
      // Ensure cropper recalculates container size after becoming visible
      requestAnimationFrame(() => cropper && cropper.resize());
    }
    refreshBadges();
  }

  function initCropperOnCurrentImage() {
    destroyCropper();
    currentRotation = 0;
    scaleX = 1;
    scaleY = 1;
    edFineRotate.value = "0";
    edFineRotateVal.textContent = "0°";

    if (typeof window.Cropper === "undefined") return;
    cropper = new window.Cropper(edCropImg, {
      viewMode: 1,
      dragMode: "move",
      autoCropArea: 0.9,
      responsive: true,
      background: false,
      movable: true,
      rotatable: true,
      scalable: true,
      zoomable: true,
      crop(ev) {
        lastCropDims = {
          w: Math.max(1, Math.round(ev.detail.width)),
          h: Math.max(1, Math.round(ev.detail.height)),
        };
        refreshBadges();
      },
    });
  }

  function loadFileIntoEditor(file) {
    if (!file) return;
    if (sourceUrl) URL.revokeObjectURL(sourceUrl);
    sourceFile = file;
    sourceUrl = URL.createObjectURL(file);
    baseCanvas = null;
    marks = [];
    activeMark = null;
    resetRetouchSettings(false);

    edDropzone.hidden = true;
    edShell.hidden = false;
    edApplyCropBtn.disabled = false;
    edDownloadBtn.disabled = false;
    edSendToConvertBtn.disabled = false;

    setStage("crop");
    edCropImg.onload = () => {
      initCropperOnCurrentImage();
      refreshBadges();
    };
    edCropImg.src = sourceUrl;
  }

  function captureCropIntoBase() {
    if (!cropper) return false;
    const cropped = cropper.getCroppedCanvas({
      imageSmoothingEnabled: true,
      imageSmoothingQuality: "high",
    });
    if (!cropped || !cropped.width || !cropped.height) return false;
    baseCanvas = cropped;
    marks = [];
    activeMark = null;
    syncMarkButtons();
    return true;
  }

  // --- Retouch & Annotation Rendering ---
  function buildFilterString() {
    const parts = [];
    const preset = FILTER_PRESETS[activeFilter] || "";
    if (preset) parts.push(preset);
    const br = parseInt(edBright.value, 10);
    const co = parseInt(edContrast.value, 10);
    const sa = parseInt(edSat.value, 10);
    const bl = parseFloat(edBlur.value);
    if (br !== 100) parts.push(`brightness(${br}%)`);
    if (co !== 100) parts.push(`contrast(${co}%)`);
    if (sa !== 100) parts.push(`saturate(${sa}%)`);
    if (bl > 0) parts.push(`blur(${bl}px)`);
    return parts.length ? parts.join(" ") : "none";
  }

  function applyMosaicRect(ctx, x, y, w, h, blockSize) {
    const cw = ctx.canvas.width;
    const ch = ctx.canvas.height;
    const rx = Math.max(0, Math.floor(Math.min(x, x + w)));
    const ry = Math.max(0, Math.floor(Math.min(y, y + h)));
    const rw = Math.min(cw - rx, Math.abs(Math.round(w)));
    const rh = Math.min(ch - ry, Math.abs(Math.round(h)));
    if (rw < 2 || rh < 2) return;

    const imgData = ctx.getImageData(rx, ry, rw, rh);
    const data = imgData.data;
    const bs = Math.max(6, Math.round(blockSize));

    for (let by = 0; by < rh; by += bs) {
      for (let bx = 0; bx < rw; bx += bs) {
        const bw = Math.min(bs, rw - bx);
        const bh = Math.min(bs, rh - by);
        let r = 0, g = 0, b = 0, a = 0, count = 0;
        for (let py = by; py < by + bh; py++) {
          for (let px = bx; px < bx + bw; px++) {
            const idx = (py * rw + px) * 4;
            r += data[idx];
            g += data[idx + 1];
            b += data[idx + 2];
            a += data[idx + 3];
            count++;
          }
        }
        r = Math.round(r / count);
        g = Math.round(g / count);
        b = Math.round(b / count);
        a = Math.round(a / count);
        for (let py = by; py < by + bh; py++) {
          for (let px = bx; px < bx + bw; px++) {
            const idx = (py * rw + px) * 4;
            data[idx] = r;
            data[idx + 1] = g;
            data[idx + 2] = b;
            data[idx + 3] = a;
          }
        }
      }
    }
    ctx.putImageData(imgData, rx, ry);
  }

  function drawMark(ctx, m) {
    if (m.type === "brush") {
      if (!m.points || m.points.length < 2) return;
      ctx.save();
      ctx.strokeStyle = m.color;
      ctx.lineWidth = m.size;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(m.points[0][0], m.points[0][1]);
      for (let i = 1; i < m.points.length; i++) ctx.lineTo(m.points[i][0], m.points[i][1]);
      ctx.stroke();
      ctx.restore();
    } else if (m.type === "rect") {
      ctx.save();
      ctx.strokeStyle = m.color;
      ctx.lineWidth = Math.max(2, Math.round(m.size * 0.7));
      ctx.strokeRect(m.x, m.y, m.w, m.h);
      ctx.restore();
    } else if (m.type === "mosaic") {
      applyMosaicRect(ctx, m.x, m.y, m.w, m.h, Math.max(8, m.size * 1.4));
    }
  }

  function drawWatermark(ctx, w, h) {
    const text = (edWmText.value || "").trim();
    if (!text) return;
    const fontSize = Math.max(12, parseInt(edWmSize.value, 10) || 32);
    const alpha = Math.max(0.05, Math.min(1, (parseInt(edWmAlpha.value, 10) || 55) / 100));
    const color = edWmColor.value || "#ffffff";
    const pos = edWmPos.value;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.font = `700 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", sans-serif`;
    ctx.shadowColor = "rgba(0,0,0,0.45)";
    ctx.shadowBlur = Math.max(2, fontSize * 0.12);

    const pad = Math.max(16, Math.round(fontSize * 0.8));
    if (pos === "tile") {
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const textW = ctx.measureText(text).width;
      const stepX = Math.max(160, textW + fontSize * 3);
      const stepY = Math.max(110, fontSize * 4);
      ctx.translate(w / 2, h / 2);
      ctx.rotate(-Math.PI / 6);
      const span = Math.hypot(w, h);
      for (let y = -span; y <= span; y += stepY) {
        for (let x = -span; x <= span; x += stepX) {
          ctx.fillText(text, x, y);
        }
      }
    } else if (pos === "center") {
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(text, w / 2, h / 2);
    } else if (pos === "tl") {
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText(text, pad, pad);
    } else if (pos === "tr") {
      ctx.textAlign = "right";
      ctx.textBaseline = "top";
      ctx.fillText(text, w - pad, pad);
    } else if (pos === "bl") {
      ctx.textAlign = "left";
      ctx.textBaseline = "bottom";
      ctx.fillText(text, pad, h - pad);
    } else {
      ctx.textAlign = "right";
      ctx.textBaseline = "bottom";
      ctx.fillText(text, w - pad, h - pad);
    }
    ctx.restore();
  }

  function renderRetouchCanvas(targetCanvas = edRetouchCanvas) {
    if (!baseCanvas) return;
    targetCanvas.width = baseCanvas.width;
    targetCanvas.height = baseCanvas.height;
    const ctx = targetCanvas.getContext("2d", { willReadFrequently: true });
    ctx.clearRect(0, 0, targetCanvas.width, targetCanvas.height);

    ctx.save();
    ctx.filter = buildFilterString();
    ctx.drawImage(baseCanvas, 0, 0);
    ctx.restore();

    for (const m of marks) drawMark(ctx, m);
    if (activeMark) drawMark(ctx, activeMark);

    drawWatermark(ctx, targetCanvas.width, targetCanvas.height);
  }

  function syncMarkButtons() {
    edUndoBtn.disabled = marks.length === 0;
    edClearMarksBtn.disabled = marks.length === 0;
    edRetouchCanvas.style.cursor = activeDrawTool === "none" ? "default" : "crosshair";
  }

  function resetRetouchSettings(shouldRender = true) {
    activeFilter = "none";
    document.querySelectorAll(".filter-chip").forEach((c) => c.classList.toggle("active", c.dataset.filter === "none"));
    edBright.value = "100"; edBrightVal.textContent = "100%";
    edContrast.value = "100"; edContrastVal.textContent = "100%";
    edSat.value = "100"; edSatVal.textContent = "100%";
    edBlur.value = "0"; edBlurVal.textContent = "0px";
    edWmText.value = "";
    edWmPos.value = "br";
    edWmColor.value = "#ffffff";
    edWmSize.value = "32";
    edWmAlpha.value = "55"; edWmAlphaVal.textContent = "55%";
    if (shouldRender) renderRetouchCanvas();
  }

  // Pointer drawing on retouch canvas
  function getCanvasCoords(ev) {
    const rect = edRetouchCanvas.getBoundingClientRect();
    const sx = edRetouchCanvas.width / rect.width;
    const sy = edRetouchCanvas.height / rect.height;
    return [(ev.clientX - rect.left) * sx, (ev.clientY - rect.top) * sy];
  }

  edRetouchCanvas.addEventListener("pointerdown", (ev) => {
    if (activeDrawTool === "none" || !baseCanvas) return;
    ev.preventDefault();
    edRetouchCanvas.setPointerCapture(ev.pointerId);
    const [x, y] = getCanvasCoords(ev);
    const size = parseInt(edDrawSize.value, 10) || 8;
    const color = edDrawColor.value || "#ef4444";

    if (activeDrawTool === "brush") {
      activeMark = { type: "brush", color, size, points: [[x, y], [x + 0.1, y + 0.1]] };
    } else if (activeDrawTool === "rect") {
      activeMark = { type: "rect", color, size, x, y, w: 0, h: 0 };
    } else if (activeDrawTool === "mosaic") {
      activeMark = { type: "mosaic", size, x, y, w: 0, h: 0 };
    }
    renderRetouchCanvas();
  });

  edRetouchCanvas.addEventListener("pointermove", (ev) => {
    if (!activeMark) return;
    const [x, y] = getCanvasCoords(ev);
    if (activeMark.type === "brush") {
      activeMark.points.push([x, y]);
    } else {
      activeMark.w = x - activeMark.x;
      activeMark.h = y - activeMark.y;
    }
    renderRetouchCanvas();
  });

  function finishMark() {
    if (!activeMark) return;
    const valid = activeMark.type === "brush"
      ? activeMark.points.length >= 2
      : (Math.abs(activeMark.w) > 3 && Math.abs(activeMark.h) > 3);
    if (valid) marks.push(activeMark);
    activeMark = null;
    syncMarkButtons();
    renderRetouchCanvas();
  }
  edRetouchCanvas.addEventListener("pointerup", finishMark);
  edRetouchCanvas.addEventListener("pointercancel", finishMark);

  // --- Export ---
  async function buildFinalBlob() {
    if (!sourceFile) return null;
    if (activeStage === "crop") {
      if (!captureCropIntoBase()) return null;
    }
    const outCanvas = document.createElement("canvas");
    renderRetouchCanvas(outCanvas);

    const mime = edExportFormat.value;
    const q = Math.max(0.1, Math.min(1, (parseInt(edExportQuality.value, 10) || 92) / 100));

    // If exporting JPEG, composite onto white background first so transparent areas don't turn black
    let finalCanvas = outCanvas;
    if (mime === "image/jpeg") {
      finalCanvas = document.createElement("canvas");
      finalCanvas.width = outCanvas.width;
      finalCanvas.height = outCanvas.height;
      const fctx = finalCanvas.getContext("2d");
      fctx.fillStyle = "#ffffff";
      fctx.fillRect(0, 0, finalCanvas.width, finalCanvas.height);
      fctx.drawImage(outCanvas, 0, 0);
    }

    const blob = await Bridge.canvasToBlob(finalCanvas, mime, q);
    const ext = mime === "image/jpeg" ? "jpg" : (mime === "image/webp" ? "webp" : "png");
    const filename = `${Bridge.stripExt(sourceFile.name)}_edited.${ext}`;
    return { blob, filename, w: finalCanvas.width, h: finalCanvas.height };
  }

  // --- Event Listeners ---
  document.querySelectorAll(".ed-stage-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!sourceFile) return;
      setStage(btn.dataset.stage);
    });
  });

  document.querySelectorAll(".ratio-chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      document.querySelectorAll(".ratio-chip").forEach((c) => c.classList.remove("active"));
      chip.classList.add("active");
      if (cropper) {
        const val = chip.dataset.ratio === "NaN" ? NaN : parseFloat(chip.dataset.ratio);
        cropper.setAspectRatio(val);
      }
    });
  });

  function setRotation(deg) {
    let norm = ((deg + 180) % 360 + 360) % 360 - 180;
    if (norm === -180 && deg > 0) norm = 180;
    currentRotation = Math.round(norm);
    edFineRotate.value = String(currentRotation);
    edFineRotateVal.textContent = `${currentRotation}°`;
    if (cropper) cropper.rotateTo(currentRotation);
  }

  edRotLeftBtn.addEventListener("click", () => setRotation(currentRotation - 90));
  edRotRightBtn.addEventListener("click", () => setRotation(currentRotation + 90));
  edFineRotate.addEventListener("input", () => {
    currentRotation = parseInt(edFineRotate.value, 10) || 0;
    edFineRotateVal.textContent = `${currentRotation}°`;
    if (cropper) cropper.rotateTo(currentRotation);
  });
  edFlipHBtn.addEventListener("click", () => {
    scaleX = -scaleX;
    if (cropper) cropper.scaleX(scaleX);
  });
  edFlipVBtn.addEventListener("click", () => {
    scaleY = -scaleY;
    if (cropper) cropper.scaleY(scaleY);
  });
  edZoomInBtn.addEventListener("click", () => cropper && cropper.zoom(0.15));
  edZoomOutBtn.addEventListener("click", () => cropper && cropper.zoom(-0.15));
  edResetCropBtn.addEventListener("click", () => {
    if (!cropper) return;
    cropper.reset();
    currentRotation = 0;
    scaleX = 1;
    scaleY = 1;
    edFineRotate.value = "0";
    edFineRotateVal.textContent = "0°";
  });

  edApplyCropBtn.addEventListener("click", () => {
    if (!captureCropIntoBase()) return;
    setStage("retouch");
    Bridge.showToast(t("toastCropApplied", { w: baseCanvas.width, h: baseCanvas.height }));
  });

  document.querySelectorAll(".filter-chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      document.querySelectorAll(".filter-chip").forEach((c) => c.classList.remove("active"));
      chip.classList.add("active");
      activeFilter = chip.dataset.filter;
      renderRetouchCanvas();
    });
  });

  [
    [edBright, edBrightVal, "%"],
    [edContrast, edContrastVal, "%"],
    [edSat, edSatVal, "%"],
    [edBlur, edBlurVal, "px"],
    [edWmAlpha, edWmAlphaVal, "%"],
  ].forEach(([el, badge, unit]) => {
    el.addEventListener("input", () => {
      badge.textContent = `${el.value}${unit}`;
      renderRetouchCanvas();
    });
  });

  [edWmText, edWmPos, edWmColor, edWmSize].forEach((el) => {
    el.addEventListener("input", () => renderRetouchCanvas());
    el.addEventListener("change", () => renderRetouchCanvas());
  });

  document.querySelectorAll(".draw-tool-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".draw-tool-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      activeDrawTool = btn.dataset.tool;
      syncMarkButtons();
    });
  });
  edDrawSize.addEventListener("input", () => { edDrawSizeVal.textContent = `${edDrawSize.value}px`; });
  edUndoBtn.addEventListener("click", () => {
    marks.pop();
    syncMarkButtons();
    renderRetouchCanvas();
  });
  edClearMarksBtn.addEventListener("click", () => {
    marks = [];
    syncMarkButtons();
    renderRetouchCanvas();
  });
  edResetRetouchBtn.addEventListener("click", () => resetRetouchSettings(true));

  edDownloadBtn.addEventListener("click", async () => {
    const res = await buildFinalBlob();
    if (!res) return;
    Bridge.downloadBlob(res.blob, res.filename);
    Bridge.showToast(t("toastEditorExported", { w: res.w, h: res.h, size: Bridge.formatBytes(res.blob.size) }));
  });

  edSendToConvertBtn.addEventListener("click", async () => {
    const res = await buildFinalBlob();
    if (!res) return;
    const f = new File([res.blob], res.filename, { type: res.blob.type });
    await Bridge.addFilesToBatch([f]);
    Bridge.showToast(t("toastSentToQueue"));
  });

  // Dropzone & file input
  edDropzone.addEventListener("click", () => edFileInput.click());
  edOpenNewBtn.addEventListener("click", () => edFileInput.click());
  edDropzone.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); edFileInput.click(); }
  });
  edFileInput.addEventListener("change", () => {
    if (edFileInput.files.length) loadFileIntoEditor(edFileInput.files[0]);
    edFileInput.value = "";
  });
  ["dragenter", "dragover"].forEach((ev) => {
    edDropzone.addEventListener(ev, (e) => { e.preventDefault(); edDropzone.classList.add("drag-over"); });
  });
  ["dragleave", "drop"].forEach((ev) => {
    edDropzone.addEventListener(ev, (e) => { e.preventDefault(); edDropzone.classList.remove("drag-over"); });
  });
  edDropzone.addEventListener("drop", (e) => {
    if (e.dataTransfer && e.dataTransfer.files.length) loadFileIntoEditor(e.dataTransfer.files[0]);
  });

  // Bridge from Batch tab -> Editor tab
  Bridge.openInEditor = (file) => {
    Bridge.switchTab("editor");
    loadFileIntoEditor(file);
  };

  window.addEventListener("studio-tab-change", (e) => {
    if (e.detail && e.detail.tab === "editor" && activeStage === "crop" && cropper) {
      requestAnimationFrame(() => cropper && cropper.resize());
    }
  });

  window.StudioI18n.onChange(() => refreshBadges());
})();
