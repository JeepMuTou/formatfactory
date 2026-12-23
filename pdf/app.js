(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const { t } = window.StudioI18n;

  if (typeof window.pdfjsLib !== "undefined" && !globalThis.pdfjsWorker) {
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = "./libs/pdf.worker.min.js";
  }

  let qpdfWasmLoadPromise = null;
  function ensureQpdfWasmData() {
    if (window.__QPDF_WASM_B64__) return Promise.resolve(window.__QPDF_WASM_B64__);
    if (!qpdfWasmLoadPromise) {
      qpdfWasmLoadPromise = new Promise((resolve, reject) => {
        const s = document.createElement("script");
        s.src = "./libs/qpdf.wasm.js";
        s.async = true;
        s.onload = () => resolve(window.__QPDF_WASM_B64__);
        s.onerror = () => reject(new Error(t("errNoQpdfData")));
        document.head.appendChild(s);
      });
    }
    return qpdfWasmLoadPromise;
  }

  function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes < 0) return "-";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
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

  let toastTimer = null;
  function showToast(msg) {
    const el = $("toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
  }

  function parsePageRange(input, totalPages) {
    const trimmed = (input || "").trim();
    if (!trimmed) return Array.from({ length: totalPages }, (_, i) => i + 1);
    const set = new Set();
    const parts = trimmed.split(/[,，\s]+/).filter(Boolean);
    for (const part of parts) {
      const m = part.match(/^(\d+)-(\d+)$/);
      if (m) {
        let a = Math.max(1, parseInt(m[1], 10));
        let b = Math.min(totalPages, parseInt(m[2], 10));
        if (a > b) [a, b] = [b, a];
        for (let p = a; p <= b; p++) set.add(p);
      } else if (/^\d+$/.test(part)) {
        const p = parseInt(part, 10);
        if (p >= 1 && p <= totalPages) set.add(p);
      }
    }
    const arr = Array.from(set).sort((a, b) => a - b);
    if (!arr.length) throw new Error(t("errRangeInvalid", { total: totalPages }));
    return arr;
  }

  function bindDropzone(zoneEl, inputEl, onFiles) {
    zoneEl.addEventListener("click", () => inputEl.click());
    zoneEl.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); inputEl.click(); }
    });
    inputEl.addEventListener("change", () => {
      if (inputEl.files.length) onFiles(inputEl.files);
      inputEl.value = "";
    });
    ["dragenter", "dragover"].forEach((ev) => {
      zoneEl.addEventListener(ev, (e) => { e.preventDefault(); zoneEl.classList.add("drag-over"); });
    });
    ["dragleave", "drop"].forEach((ev) => {
      zoneEl.addEventListener(ev, (e) => { e.preventDefault(); zoneEl.classList.remove("drag-over"); });
    });
    zoneEl.addEventListener("drop", (e) => {
      if (e.dataTransfer && e.dataTransfer.files.length) onFiles(e.dataTransfer.files);
    });
  }

  let currentTheme = "dark";
  function applyTheme(theme) {
    currentTheme = theme;
    document.documentElement.setAttribute("data-theme", theme);
    $("themeBtn").textContent = theme === "dark" ? t("themeLight") : t("themeDark");
    try { localStorage.setItem("ff_studio_theme", theme); } catch {}
  }

  function initShell() {
    let saved = "dark";
    try { saved = localStorage.getItem("ff_studio_theme") || "dark"; } catch {}
    applyTheme(saved);
    $("themeBtn").addEventListener("click", () => applyTheme(currentTheme === "dark" ? "light" : "dark"));
    $("langBtn").addEventListener("click", () => window.StudioI18n.toggle());

    document.querySelectorAll(".tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = btn.dataset.tab;
        document.querySelectorAll(".tab-btn").forEach((b) => b.classList.toggle("active", b === btn));
        document.querySelectorAll(".tab-pane").forEach((p) => p.classList.toggle("active", p.id === `pane-${target}`));
      });
    });
  }

  async function loadPdfJsDoc(uint8Bytes) {
    if (typeof window.pdfjsLib === "undefined") throw new Error(t("errNoPdfJs"));
    return window.pdfjsLib.getDocument({ data: uint8Bytes.slice() }).promise;
  }

  async function renderPdfPageToCanvas(pdfDoc, pageNum, scale, grayscale = false) {
    const page = await pdfDoc.getPage(pageNum);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    const ctx = canvas.getContext("2d", { willReadFrequently: grayscale });
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport }).promise;

    if (grayscale) {
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const d = imgData.data;
      for (let i = 0; i < d.length; i += 4) {
        const g = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
        d[i] = d[i + 1] = d[i + 2] = g;
      }
      ctx.putImageData(imgData, 0, 0);
    }
    return { canvas, origWidthPt: page.getViewport({ scale: 1 }).width, origHeightPt: page.getViewport({ scale: 1 }).height };
  }

  function canvasToBlob(canvas, mime, quality) {
    return new Promise((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error(t("errExportMime", { mime })))), mime, quality);
    });
  }

  async function compressLosslessPdf(inputBytes) {
    if (typeof window.Module === "function") {
      try {
        const b64 = await ensureQpdfWasmData();
        const wasmDataUri = "data:application/octet-stream;base64," + b64;
        const qpdf = await window.Module({
          locateFile: (path) => (path.endsWith(".wasm") ? wasmDataUri : `./libs/${path}`),
          noInitialRun: true,
          print: () => {},
          printErr: () => {},
        });
        qpdf.FS.writeFile("/in.pdf", inputBytes);
        try {
          qpdf.callMain([
            "--stream-data=compress",
            "--recompress-flate",
            "--compression-level=9",
            "--object-streams=generate",
            "--linearize",
            "/in.pdf",
            "/out.pdf",
          ]);
        } catch (exitObj) {
          if (exitObj && typeof exitObj.status === "number" && exitObj.status !== 0 && exitObj.status !== 3) {
            throw exitObj;
          }
        }
        const outBytes = qpdf.FS.readFile("/out.pdf");
        if (outBytes && outBytes.length > 100) {
          return { bytes: new Uint8Array(outBytes), engineKey: "engineQpdf" };
        }
      } catch (err) {
        console.warn("QPDF lossless failed, falling back to pdf-lib:", err);
      }
    }

    const doc = await window.PDFLib.PDFDocument.load(inputBytes, { ignoreEncryption: true });
    const outBytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });
    return { bytes: outBytes, engineKey: "enginePdfLib" };
  }

  async function compressRasterPdf(inputBytes, dpi, qualityPct, grayscale, onPageProgress) {
    const pdfDoc = await loadPdfJsDoc(inputBytes);
    const outDoc = await window.PDFLib.PDFDocument.create();
    const scale = dpi / 72;
    const total = pdfDoc.numPages;

    for (let i = 1; i <= total; i++) {
      const { canvas, origWidthPt, origHeightPt } = await renderPdfPageToCanvas(pdfDoc, i, scale, grayscale);
      const jpgBlob = await canvasToBlob(canvas, "image/jpeg", qualityPct / 100);
      const jpgBytes = new Uint8Array(await jpgBlob.arrayBuffer());
      const embedded = await outDoc.embedJpg(jpgBytes);
      const page = outDoc.addPage([origWidthPt, origHeightPt]);
      page.drawImage(embedded, { x: 0, y: 0, width: origWidthPt, height: origHeightPt });
      if (onPageProgress) onPageProgress(i, total);
    }

    await pdfDoc.destroy();
    const outBytes = await outDoc.save({ useObjectStreams: true });
    return { bytes: outBytes, pages: total };
  }

  function renderNoteSpec(spec) {
    if (!spec) return "";
    if (spec.kind === "engine") return t(spec.engineKey);
    if (spec.kind === "reached") return t("engineReached", { engine: t(spec.engineKey) });
    if (spec.kind === "raster") {
      return t("noteRaster", { dpi: spec.dpi, q: spec.q, gray: spec.gray ? t("noteGraySuffix") : "" });
    }
    if (spec.kind === "targetReached") return t("noteTargetReached", { dpi: spec.dpi, q: spec.q });
    return "";
  }

  // =========================================================================
  // TAB 1: COMPRESS PDF
  // =========================================================================
  const compressStrategy = $("compressStrategy");
  const compressHint = $("compressHint");
  const rasterOptions = $("rasterOptions");
  const targetOptions = $("targetOptions");
  const compressDpi = $("compressDpi");
  const compressQuality = $("compressQuality");
  const compressQualityVal = $("compressQualityVal");
  const compressGrayscale = $("compressGrayscale");
  const pdfTargetMB = $("pdfTargetMB");
  const targetGrayscale = $("targetGrayscale");
  const runCompressBtn = $("runCompressBtn");
  const zipCompressBtn = $("zipCompressBtn");
  const clearCompressBtn = $("clearCompressBtn");
  const compressStats = $("compressStats");
  const compressList = $("compressList");
  const compressEmpty = $("compressEmpty");

  let compressItems = [];
  let cNextId = 1;
  let cBusy = false;

  const COMPRESS_HINT_KEYS = {
    lossless: "cHintLossless",
    raster: "cHintRaster",
    target: "cHintTarget",
  };

  function syncCompressUI() {
    const mode = compressStrategy.value;
    compressHint.textContent = t(COMPRESS_HINT_KEYS[mode]);
    rasterOptions.hidden = mode !== "raster";
    targetOptions.hidden = mode !== "target";
  }

  compressStrategy.addEventListener("change", syncCompressUI);
  compressQuality.addEventListener("input", () => { compressQualityVal.textContent = `${compressQuality.value}%`; });
  document.querySelectorAll(".chip[data-pdfmb]").forEach((btn) => {
    btn.addEventListener("click", () => { pdfTargetMB.value = btn.dataset.pdfmb; });
  });

  function updateCompressStats() {
    const has = compressItems.length > 0;
    compressStats.hidden = !has;
    compressEmpty.hidden = has;
    runCompressBtn.disabled = !has || cBusy;

    const done = compressItems.filter((i) => i.status === "done" && i.outBlob);
    zipCompressBtn.disabled = !done.length;
    if (!has) return;

    const origSum = compressItems.reduce((a, b) => a + b.file.size, 0);
    $("cStatCount").textContent = `${done.length} / ${compressItems.length}`;
    $("cStatOrig").textContent = formatBytes(origSum);
    if (done.length) {
      const outSum = done.reduce((a, b) => a + b.outBlob.size, 0);
      const doneOrig = done.reduce((a, b) => a + b.file.size, 0);
      const saved = doneOrig - outSum;
      const pct = doneOrig > 0 ? ((saved / doneOrig) * 100).toFixed(1) : "0";
      $("cStatOut").textContent = formatBytes(outSum);
      $("cStatSaved").textContent = saved >= 0 ? `-${formatBytes(saved)} (${pct}%)` : `+${formatBytes(-saved)}`;
    } else {
      $("cStatOut").textContent = "-";
      $("cStatSaved").textContent = "-";
    }
  }

  function renderCompressList() {
    compressList.querySelectorAll(".item-card").forEach((n) => n.remove());
    for (const it of compressItems) {
      const card = document.createElement("div");
      card.className = "item-card";

      const left = document.createElement("div");
      left.className = "item-card-left";
      left.innerHTML = `<div class="mini-thumb">PDF</div>`;

      const info = document.createElement("div");
      info.className = "item-info";
      const titleEl = document.createElement("div");
      titleEl.className = "item-title";
      titleEl.textContent = it.file.name;
      info.appendChild(titleEl);

      const meta = document.createElement("div");
      meta.className = "item-meta";
      meta.appendChild(Object.assign(document.createElement("span"), {
        textContent: `${formatBytes(it.file.size)}${it.pages ? " · " + t("pagesUnit", { n: it.pages }) : ""}`,
      }));

      if (it.status === "processing") {
        const b = document.createElement("span");
        b.className = "pill-sm pill-warn";
        b.id = `cp-${it.id}`;
        b.textContent = it.statusText || t("statusReading");
        meta.appendChild(b);
      } else if (it.status === "done" && it.outBlob) {
        meta.appendChild(Object.assign(document.createElement("span"), {
          textContent: `→ ${formatBytes(it.outBlob.size)} (${renderNoteSpec(it.noteSpec)})`,
        }));
        const diff = it.file.size - it.outBlob.size;
        const pct = it.file.size > 0 ? ((diff / it.file.size) * 100).toFixed(1) : "0";
        const b = document.createElement("span");
        b.className = diff >= 0 ? "pill-sm pill-ok" : "pill-sm pill-warn";
        b.textContent = diff >= 0 ? t("savedPct", { pct }) : t("grownPct", { pct: Math.abs(pct) });
        meta.appendChild(b);
      } else if (it.status === "error") {
        const b = document.createElement("span");
        b.className = "pill-sm pill-err";
        b.textContent = it.error;
        meta.appendChild(b);
      } else {
        meta.appendChild(Object.assign(document.createElement("span"), { className: "pill-sm", textContent: t("statusPending") }));
      }

      info.appendChild(meta);
      left.appendChild(info);

      const actions = document.createElement("div");
      actions.className = "item-actions";
      if (it.status === "done" && it.outBlob) {
        const dl = document.createElement("button");
        dl.type = "button";
        dl.className = "btn-secondary btn-xs";
        dl.textContent = t("btnDownloadPdf");
        dl.addEventListener("click", () => downloadBlob(it.outBlob, it.outName));
        actions.appendChild(dl);
      }
      const del = document.createElement("button");
      del.type = "button";
      del.className = "btn-ghost btn-xs";
      del.textContent = t("btnRemove");
      del.addEventListener("click", () => {
        compressItems = compressItems.filter((x) => x.id !== it.id);
        renderCompressList();
        updateCompressStats();
      });
      actions.appendChild(del);

      card.append(left, actions);
      compressList.appendChild(card);
    }
  }

  async function compressOneItem(item) {
    item.status = "processing";
    item.statusText = t("statusReading");
    item.error = null;
    renderCompressList();

    try {
      const rawBytes = new Uint8Array(await item.file.arrayBuffer());
      const mode = compressStrategy.value;
      const setStatus = (txt) => {
        item.statusText = txt;
        const el = document.getElementById(`cp-${item.id}`);
        if (el) el.textContent = txt;
      };

      let resultBytes = null;
      let noteSpec = null;

      if (mode === "lossless") {
        setStatus(t("statusQpdf"));
        const res = await compressLosslessPdf(rawBytes);
        resultBytes = res.bytes;
        noteSpec = { kind: "engine", engineKey: res.engineKey };
      } else if (mode === "raster") {
        const dpi = parseInt(compressDpi.value, 10) || 120;
        const q = parseInt(compressQuality.value, 10) || 72;
        const gray = compressGrayscale.checked;
        const res = await compressRasterPdf(rawBytes, dpi, q, gray, (cur, tot) => {
          item.pages = tot;
          setStatus(t("statusRasterPage", { cur, tot }));
        });
        resultBytes = res.bytes;
        noteSpec = { kind: "raster", dpi, q, gray };
      } else {
        const targetBytes = Math.max(50 * 1024, (parseFloat(pdfTargetMB.value) || 2) * 1024 * 1024);
        const allowGray = targetGrayscale.checked;
        setStatus(t("statusTryLossless"));
        const lossless = await compressLosslessPdf(rawBytes);
        if (lossless.bytes.length <= targetBytes) {
          resultBytes = lossless.bytes;
          noteSpec = { kind: "reached", engineKey: lossless.engineKey };
        } else {
          const presets = [
            { dpi: 150, q: 78, gray: false },
            { dpi: 120, q: 68, gray: false },
            { dpi: 96, q: 58, gray: false },
            { dpi: 80, q: 46, gray: allowGray },
            { dpi: 72, q: 32, gray: allowGray },
          ];
          let best = lossless.bytes;
          let bestSpec = { kind: "engine", engineKey: lossless.engineKey };
          for (const p of presets) {
            setStatus(t("statusTryPreset", { dpi: p.dpi, q: p.q }));
            const r = await compressRasterPdf(rawBytes, p.dpi, p.q, p.gray, (cur, tot) => {
              item.pages = tot;
              setStatus(t("statusTryPresetPage", { dpi: p.dpi, cur, tot }));
            });
            if (r.bytes.length < best.length) {
              best = r.bytes;
              bestSpec = { kind: "raster", dpi: p.dpi, q: p.q, gray: p.gray };
            }
            if (r.bytes.length <= targetBytes) {
              best = r.bytes;
              bestSpec = { kind: "targetReached", dpi: p.dpi, q: p.q };
              break;
            }
          }
          resultBytes = best;
          noteSpec = bestSpec;
        }
      }

      item.outBlob = new Blob([resultBytes], { type: "application/pdf" });
      item.outName = `${stripExt(item.file.name)}_compressed.pdf`;
      item.noteSpec = noteSpec;
      item.status = "done";
    } catch (err) {
      item.status = "error";
      item.error = err.message || String(err);
    }
    renderCompressList();
    updateCompressStats();
  }

  bindDropzone($("compressDrop"), $("compressInput"), (fileList) => {
    const pdfs = Array.from(fileList).filter((f) => f.type === "application/pdf" || /\.pdf$/i.test(f.name));
    if (!pdfs.length) return showToast(t("toastSelectPdf"));
    for (const file of pdfs) {
      compressItems.push({ id: cNextId++, file, status: "pending", pages: 0, outBlob: null, outName: null, noteSpec: null, error: null });
    }
    renderCompressList();
    updateCompressStats();
  });

  runCompressBtn.addEventListener("click", async () => {
    if (cBusy || !compressItems.length) return;
    cBusy = true;
    runCompressBtn.disabled = true;
    runCompressBtn.textContent = t("cRunningBtn");
    try {
      for (const it of compressItems) await compressOneItem(it);
      showToast(t("toastCompressDone"));
    } finally {
      cBusy = false;
      runCompressBtn.textContent = t("cRunBtn");
      updateCompressStats();
    }
  });

  clearCompressBtn.addEventListener("click", () => {
    compressItems = [];
    renderCompressList();
    updateCompressStats();
  });

  zipCompressBtn.addEventListener("click", async () => {
    const done = compressItems.filter((i) => i.status === "done" && i.outBlob);
    if (!done.length) return;
    const zip = new window.JSZip();
    for (const it of done) zip.file(it.outName, it.outBlob);
    const blob = await zip.generateAsync({ type: "blob" });
    downloadBlob(blob, `compressed_pdfs_${Date.now()}.zip`);
    showToast(t("toastZipPdfs", { count: done.length }));
  });

  // =========================================================================
  // TAB 2: PDF TO WORD (.docx)
  // =========================================================================
  const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  const p2wMode = $("p2wMode");
  const p2wHint = $("p2wHint");
  const p2wEditableOpts = $("p2wEditableOpts");
  const p2wImageOpts = $("p2wImageOpts");
  const p2wHeadersFooters = $("p2wHeadersFooters");
  const p2wPageBreaks = $("p2wPageBreaks");
  const p2wKeepImages = $("p2wKeepImages");
  const p2wImagesRow = $("p2wImagesRow");
  const p2wDehyphenate = $("p2wDehyphenate");
  const p2wPassword = $("p2wPassword");
  const p2wDpi = $("p2wDpi");
  const p2wJpgQuality = $("p2wJpgQuality");
  const p2wJpgQualityVal = $("p2wJpgQualityVal");
  const p2wRange = $("p2wRange");
  const runP2wBtn = $("runP2wBtn");
  const zipP2wBtn = $("zipP2wBtn");
  const clearP2wBtn = $("clearP2wBtn");
  const p2wStats = $("p2wStats");
  const p2wList = $("p2wList");
  const p2wEmpty = $("p2wEmpty");

  let p2wItems = [];
  let p2wNextId = 1;
  let p2wBusy = false;

  const P2W_HINT_KEYS = {
    layout: "p2wHintLayout",
    plain: "p2wHintPlain",
    image: "p2wHintImage",
  };

  function syncP2wUI() {
    const mode = p2wMode.value;
    p2wHint.textContent = t(P2W_HINT_KEYS[mode]);
    p2wEditableOpts.hidden = mode === "image";
    p2wImageOpts.hidden = mode !== "image";
    p2wImagesRow.hidden = mode !== "layout";
  }

  p2wMode.addEventListener("change", syncP2wUI);
  p2wJpgQuality.addEventListener("input", () => { p2wJpgQualityVal.textContent = `${p2wJpgQuality.value}%`; });

  // Pure JS OOXML builder for exact-visual-fidelity Image-to-DOCX (scanned / complex layout PDFs)
  async function convertPdfToImageDocx(rawBytes, dpi, qualityPct, rangeStr, onStatus) {
    const pdfDoc = await loadPdfJsDoc(rawBytes);
    const total = pdfDoc.numPages;
    const pages = parsePageRange(rangeStr, total);
    const scale = dpi / 72;

    const zip = new window.JSZip();
    const relsEntries = [];
    const bodyParts = [];

    for (let i = 0; i < pages.length; i++) {
      const pNum = pages[i];
      if (onStatus) onStatus(t("p2wRenderingPage", { cur: i + 1, tot: pages.length }));
      const { canvas, origWidthPt, origHeightPt } = await renderPdfPageToCanvas(pdfDoc, pNum, scale, false);
      const jpgBlob = await canvasToBlob(canvas, "image/jpeg", qualityPct / 100);
      const jpgBytes = new Uint8Array(await jpgBlob.arrayBuffer());

      const rId = `rId${i + 1}`;
      const mediaName = `page_${i + 1}.jpg`;
      zip.file(`word/media/${mediaName}`, jpgBytes);
      relsEntries.push(
        `<Relationship Id="${rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${mediaName}"/>`
      );

      const wTwips = Math.max(1440, Math.round(origWidthPt * 20));
      const hTwips = Math.max(1440, Math.round(origHeightPt * 20));
      const cx = Math.max(914400, Math.round(origWidthPt * 12700));
      const cy = Math.max(914400, Math.round(origHeightPt * 12700));
      const orientAttr = wTwips > hTwips ? ' w:orient="landscape"' : "";
      const sectXml = `<w:sectPr><w:pgSz w:w="${wTwips}" w:h="${hTwips}"${orientAttr}/><w:pgMar w:top="0" w:right="0" w:bottom="0" w:left="0" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr>`;
      const isLast = i === pages.length - 1;

      const drawingXml =
        `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0">` +
        `<wp:extent cx="${cx}" cy="${cy}"/><wp:effectExtent l="0" t="0" r="0" b="0"/>` +
        `<wp:docPr id="${i + 1}" name="Page ${pNum}"/>` +
        `<wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr>` +
        `<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">` +
        `<a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">` +
        `<pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">` +
        `<pic:nvPicPr><pic:cNvPr id="${i + 1}" name="${mediaName}"/><pic:cNvPicPr/></pic:nvPicPr>` +
        `<pic:blipFill><a:blip r:embed="${rId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>` +
        `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>` +
        `</pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;

      if (isLast) {
        bodyParts.push(`<w:p><w:pPr><w:spacing w:before="0" w:after="0"/></w:pPr>${drawingXml}</w:p>${sectXml}`);
      } else {
        bodyParts.push(`<w:p><w:pPr><w:spacing w:before="0" w:after="0"/>${sectXml}</w:pPr>${drawingXml}</w:p>`);
      }
    }

    await pdfDoc.destroy();
    if (onStatus) onStatus(t("p2wPackingDocx"));

    zip.file(
      "[Content_Types].xml",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
      `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
      `<Default Extension="xml" ContentType="application/xml"/>` +
      `<Default Extension="jpg" ContentType="image/jpeg"/>` +
      `<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>` +
      `</Types>`
    );
    zip.file(
      "_rels/.rels",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>` +
      `</Relationships>`
    );
    zip.file(
      "word/_rels/document.xml.rels",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${relsEntries.join("")}</Relationships>`
    );
    zip.file(
      "word/document.xml",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" ` +
      `xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ` +
      `xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing">` +
      `<w:body>${bodyParts.join("")}</w:body></w:document>`
    );

    const blob = await zip.generateAsync({ type: "blob", mimeType: DOCX_MIME });
    return { blob, pages: pages.length, dpi };
  }

  function formatP2wError(err) {
    const code = err && err.code;
    if (code === "no-text") return { text: t("p2wErrNoText"), suggestImageMode: true };
    if (code === "password") return { text: t("p2wErrPassword"), suggestImageMode: false };
    if (code === "wrong-password") return { text: t("p2wErrWrongPassword"), suggestImageMode: false };
    if (code === "range") return { text: t("p2wErrRange"), suggestImageMode: false };
    return { text: (err && err.message) || String(err), suggestImageMode: false };
  }

  function updateP2wStats() {
    const has = p2wItems.length > 0;
    p2wStats.hidden = !has;
    p2wEmpty.hidden = has;
    runP2wBtn.disabled = !has || p2wBusy;

    const done = p2wItems.filter((i) => i.status === "done" && i.outBlob);
    zipP2wBtn.disabled = !done.length;
    if (!has) return;

    const origSum = p2wItems.reduce((a, b) => a + b.file.size, 0);
    $("wStatCount").textContent = `${done.length} / ${p2wItems.length}`;
    $("wStatOrig").textContent = formatBytes(origSum);
    if (done.length) {
      const outSum = done.reduce((a, b) => a + b.outBlob.size, 0);
      $("wStatOut").textContent = formatBytes(outSum);
    } else {
      $("wStatOut").textContent = "-";
    }
  }

  function renderP2wList() {
    p2wList.querySelectorAll(".word-card").forEach((n) => n.remove());
    for (const it of p2wItems) {
      const card = document.createElement("div");
      card.className = "word-card";

      const top = document.createElement("div");
      top.className = "word-card-top";

      const left = document.createElement("div");
      left.className = "item-card-left";
      left.innerHTML = `<div class="mini-thumb docx-badge">DOCX</div>`;

      const info = document.createElement("div");
      info.className = "item-info";
      const titleEl = document.createElement("div");
      titleEl.className = "item-title";
      titleEl.textContent = it.outName ? `${it.file.name}  →  ${it.outName}` : it.file.name;
      info.appendChild(titleEl);

      const meta = document.createElement("div");
      meta.className = "item-meta";
      meta.appendChild(Object.assign(document.createElement("span"), { textContent: formatBytes(it.file.size) }));

      if (it.status === "processing") {
        const b = document.createElement("span");
        b.className = "pill-sm pill-warn";
        b.id = `wp-${it.id}`;
        b.textContent = it.statusText || t("statusReading");
        meta.appendChild(b);
      } else if (it.status === "done" && it.outBlob) {
        meta.appendChild(Object.assign(document.createElement("span"), { textContent: `→ ${formatBytes(it.outBlob.size)}` }));
        const b = document.createElement("span");
        b.className = "pill-sm pill-ok";
        if (it.statsKind === "editable" && it.report) {
          b.textContent = t("p2wStatsTpl", {
            pages: it.report.pages || 0,
            words: it.report.words || 0,
            tables: it.report.tables || 0,
            images: it.report.images || 0,
          });
        } else if (it.statsKind === "image") {
          b.textContent = t("p2wImgStatsTpl", { pages: it.imgPages || 0, dpi: it.imgDpi || 150 });
        }
        meta.appendChild(b);
      } else if (it.status === "error") {
        const b = document.createElement("span");
        b.className = "pill-sm pill-err";
        b.textContent = it.error;
        meta.appendChild(b);
      } else {
        meta.appendChild(Object.assign(document.createElement("span"), { className: "pill-sm", textContent: t("p2wPending") }));
      }

      info.appendChild(meta);
      left.appendChild(info);

      const actions = document.createElement("div");
      actions.className = "item-actions";
      if (it.status === "done" && it.outBlob) {
        const dl = document.createElement("button");
        dl.type = "button";
        dl.className = "btn-secondary btn-xs";
        dl.textContent = t("p2wBtnDownload");
        dl.addEventListener("click", () => downloadBlob(it.outBlob, it.outName));
        actions.appendChild(dl);
      }
      if (it.status === "error" && it.suggestImageMode) {
        const sw = document.createElement("button");
        sw.type = "button";
        sw.className = "btn-secondary btn-xs";
        sw.textContent = t("p2wBtnSwitchImg");
        sw.addEventListener("click", async () => {
          p2wMode.value = "image";
          syncP2wUI();
          if (!p2wBusy) {
            p2wBusy = true;
            updateP2wStats();
            try { await convertOnePdfToWord(it); } finally { p2wBusy = false; updateP2wStats(); }
          }
        });
        actions.appendChild(sw);
      }
      const del = document.createElement("button");
      del.type = "button";
      del.className = "btn-ghost btn-xs";
      del.textContent = t("btnRemove");
      del.addEventListener("click", () => {
        p2wItems = p2wItems.filter((x) => x.id !== it.id);
        renderP2wList();
        updateP2wStats();
      });
      actions.appendChild(del);

      top.append(left, actions);
      card.appendChild(top);

      if (it.status === "done" && it.previewText && it.previewText.trim()) {
        const det = document.createElement("details");
        det.className = "word-preview";
        const sum = document.createElement("summary");
        sum.textContent = t("p2wPreviewSummary", { chars: it.previewText.trim().length });
        const pre = document.createElement("pre");
        pre.textContent = it.previewText.trim().slice(0, 3000);
        det.append(sum, pre);
        card.appendChild(det);
      }

      p2wList.appendChild(card);
    }
  }

  async function convertOnePdfToWord(item) {
    item.status = "processing";
    item.statusText = t("statusReading");
    item.error = null;
    item.suggestImageMode = false;
    item.previewText = "";
    renderP2wList();

    const setStatus = (txt) => {
      item.statusText = txt;
      const el = document.getElementById(`wp-${item.id}`);
      if (el) el.textContent = txt;
    };

    try {
      const rawBytes = new Uint8Array(await item.file.arrayBuffer());
      const mode = p2wMode.value;
      const rangeStr = (p2wRange.value || "").trim();

      if (mode === "image") {
        const dpi = parseInt(p2wDpi.value, 10) || 150;
        const q = parseInt(p2wJpgQuality.value, 10) || 86;
        const res = await convertPdfToImageDocx(rawBytes, dpi, q, rangeStr, setStatus);
        item.outBlob = res.blob;
        item.outName = `${stripExt(item.file.name)}.docx`;
        item.statsKind = "image";
        item.imgPages = res.pages;
        item.imgDpi = res.dpi;
        item.status = "done";
      } else {
        if (typeof window.PdfToDocxBrowser === "undefined" || !window.PdfToDocxBrowser.pdfToDocx) {
          throw new Error(t("p2wErrNoEngine"));
        }
        const opts = {
          mode,
          images: mode === "layout" ? p2wKeepImages.checked : false,
          headersFooters: p2wHeadersFooters.value,
          pageBreaks: p2wPageBreaks.value,
          dehyphenate: p2wDehyphenate.checked,
          application: "FormatFactory Static Studio",
          onProgress: async (done, total) => {
            setStatus(t("p2wConvertingPage", { cur: done, tot: total }));
            await new Promise((r) => setTimeout(r, 0));
          },
        };
        if (rangeStr) opts.pages = rangeStr;
        if (p2wPassword.value) opts.password = p2wPassword.value;

        const res = await window.PdfToDocxBrowser.pdfToDocx(rawBytes, opts);
        item.outBlob = new Blob([res.docx], { type: window.PdfToDocxBrowser.DOCX_MIME_TYPE || DOCX_MIME });
        item.outName = `${stripExt(item.file.name)}.docx`;
        item.statsKind = "editable";
        item.report = res.report;
        item.previewText = res.text || "";
        item.status = "done";
      }
    } catch (err) {
      const info = formatP2wError(err);
      item.status = "error";
      item.error = info.text;
      item.suggestImageMode = info.suggestImageMode;
    }

    renderP2wList();
    updateP2wStats();
  }

  bindDropzone($("p2wDrop"), $("p2wInput"), (fileList) => {
    const pdfs = Array.from(fileList).filter((f) => f.type === "application/pdf" || /\.pdf$/i.test(f.name));
    if (!pdfs.length) return showToast(t("toastSelectPdf"));
    for (const file of pdfs) {
      p2wItems.push({
        id: p2wNextId++,
        file,
        status: "pending",
        outBlob: null,
        outName: null,
        statsKind: null,
        report: null,
        previewText: "",
        error: null,
        suggestImageMode: false,
      });
    }
    renderP2wList();
    updateP2wStats();
  });

  runP2wBtn.addEventListener("click", async () => {
    if (p2wBusy || !p2wItems.length) return;
    p2wBusy = true;
    runP2wBtn.disabled = true;
    runP2wBtn.textContent = t("p2wRunningBtn");
    try {
      for (const it of p2wItems) await convertOnePdfToWord(it);
      const ok = p2wItems.filter((i) => i.status === "done").length;
      showToast(t("toastP2wDone", { ok, total: p2wItems.length }));
    } finally {
      p2wBusy = false;
      runP2wBtn.textContent = t("p2wRunBtn");
      updateP2wStats();
    }
  });

  clearP2wBtn.addEventListener("click", () => {
    p2wItems = [];
    renderP2wList();
    updateP2wStats();
  });

  zipP2wBtn.addEventListener("click", async () => {
    const done = p2wItems.filter((i) => i.status === "done" && i.outBlob);
    if (!done.length) return;
    const zip = new window.JSZip();
    const used = new Set();
    for (const it of done) {
      let name = it.outName;
      let idx = 1;
      while (used.has(name)) name = `${stripExt(it.outName)}_${idx++}.docx`;
      used.add(name);
      zip.file(name, it.outBlob);
    }
    const blob = await zip.generateAsync({ type: "blob" });
    downloadBlob(blob, `converted_word_docs_${Date.now()}.zip`);
    showToast(t("toastZipDocx", { count: done.length }));
  });

  // =========================================================================
  // TAB 2: PDF TO IMAGES
  // =========================================================================
  const p2iFormat = $("p2iFormat");
  const p2iQualityField = $("p2iQualityField");
  const p2iQuality = $("p2iQuality");
  const p2iQualityVal = $("p2iQualityVal");
  const p2iScale = $("p2iScale");
  const p2iRange = $("p2iRange");
  const p2iDocInfo = $("p2iDocInfo");
  const runP2iBtn = $("runP2iBtn");
  const zipP2iBtn = $("zipP2iBtn");
  const p2iProgressCard = $("p2iProgressCard");
  const p2iProgressText = $("p2iProgressText");
  const p2iProgressPct = $("p2iProgressPct");
  const p2iProgressFill = $("p2iProgressFill");
  const p2iGallery = $("p2iGallery");

  let p2iFile = null;
  let p2iTotalPages = 0;
  let p2iResults = [];
  let p2iLastExt = "";

  function refreshP2iDocInfo() {
    if (p2iFile && p2iTotalPages > 0) {
      p2iDocInfo.textContent = t("p2iDocLoaded", { name: p2iFile.name, pages: p2iTotalPages, size: formatBytes(p2iFile.size) });
    } else {
      p2iDocInfo.textContent = t("p2iNoDoc");
    }
  }

  function renderP2iGallery() {
    p2iGallery.innerHTML = "";
    for (const r of p2iResults) {
      const card = document.createElement("div");
      card.className = "page-card";
      const img = document.createElement("img");
      img.src = r.url;
      img.alt = r.filename;
      const foot = document.createElement("div");
      foot.className = "page-card-foot";
      foot.innerHTML = `<span>P.${r.page} · ${formatBytes(r.blob.size)}</span>`;
      const dlBtn = document.createElement("button");
      dlBtn.type = "button";
      dlBtn.className = "btn-secondary btn-xs";
      dlBtn.textContent = t("btnDownload");
      dlBtn.addEventListener("click", () => downloadBlob(r.blob, r.filename));
      foot.appendChild(dlBtn);
      card.append(img, foot);
      p2iGallery.appendChild(card);
    }
    if (p2iResults.length && p2iLastExt) {
      p2iProgressText.textContent = t("p2iDoneBanner", { count: p2iResults.length, ext: p2iLastExt.toUpperCase() });
    }
  }

  p2iFormat.addEventListener("change", () => { p2iQualityField.hidden = p2iFormat.value === "image/png"; });
  p2iQuality.addEventListener("input", () => { p2iQualityVal.textContent = `${p2iQuality.value}%`; });

  bindDropzone($("p2iDrop"), $("p2iInput"), async (fileList) => {
    const file = Array.from(fileList)[0];
    if (!file) return;
    p2iFile = file;
    p2iResults.forEach((r) => URL.revokeObjectURL(r.url));
    p2iResults = [];
    p2iGallery.innerHTML = "";
    zipP2iBtn.disabled = true;

    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const doc = await loadPdfJsDoc(bytes);
      p2iTotalPages = doc.numPages;
      await doc.destroy();
      refreshP2iDocInfo();
      runP2iBtn.disabled = false;
      showToast(t("toastDocLoaded", { pages: p2iTotalPages }));
    } catch (err) {
      p2iTotalPages = 0;
      p2iDocInfo.textContent = t("p2iParseFail", { err: err.message || err });
      runP2iBtn.disabled = true;
    }
  });

  runP2iBtn.addEventListener("click", async () => {
    if (!p2iFile || !p2iTotalPages) return;
    let pages;
    try {
      pages = parsePageRange(p2iRange.value, p2iTotalPages);
    } catch (e) {
      return showToast(e.message);
    }

    runP2iBtn.disabled = true;
    zipP2iBtn.disabled = true;
    p2iResults.forEach((r) => URL.revokeObjectURL(r.url));
    p2iResults = [];
    p2iGallery.innerHTML = "";
    p2iProgressCard.hidden = false;
    p2iProgressText.textContent = t("p2iPrep");

    const mime = p2iFormat.value;
    const ext = mime === "image/png" ? "png" : (mime === "image/webp" ? "webp" : "jpg");
    p2iLastExt = ext;
    const quality = (parseInt(p2iQuality.value, 10) || 88) / 100;
    const scale = parseFloat(p2iScale.value) || 2;
    const baseName = stripExt(p2iFile.name);

    try {
      const bytes = new Uint8Array(await p2iFile.arrayBuffer());
      const doc = await loadPdfJsDoc(bytes);

      for (let idx = 0; idx < pages.length; idx++) {
        const pNum = pages[idx];
        const pct = Math.round(((idx + 1) / pages.length) * 100);
        p2iProgressText.textContent = t("p2iRendering", { page: pNum, cur: idx + 1, tot: pages.length });
        p2iProgressPct.textContent = `${pct}%`;
        p2iProgressFill.style.width = `${pct}%`;

        const { canvas } = await renderPdfPageToCanvas(doc, pNum, scale, false);
        const blob = await canvasToBlob(canvas, mime, quality);
        const url = URL.createObjectURL(blob);
        const filename = `${baseName}_page_${String(pNum).padStart(3, "0")}.${ext}`;
        p2iResults.push({ page: pNum, blob, url, filename });
        renderP2iGallery();
      }

      await doc.destroy();
      p2iProgressText.textContent = t("p2iDoneBanner", { count: p2iResults.length, ext: ext.toUpperCase() });
      zipP2iBtn.disabled = !p2iResults.length;
      showToast(t("toastP2iDone", { count: p2iResults.length }));
    } catch (err) {
      showToast(t("toastP2iFail", { err: err.message || err }));
    } finally {
      runP2iBtn.disabled = false;
    }
  });

  zipP2iBtn.addEventListener("click", async () => {
    if (!p2iResults.length) return;
    const zip = new window.JSZip();
    for (const r of p2iResults) zip.file(r.filename, r.blob);
    const blob = await zip.generateAsync({ type: "blob" });
    downloadBlob(blob, `${stripExt(p2iFile.name)}_pages.zip`);
    showToast(t("toastZipImgs", { count: p2iResults.length }));
  });

  // =========================================================================
  // TAB 3: IMAGES TO PDF
  // =========================================================================
  const i2pPageSize = $("i2pPageSize");
  const i2pMargin = $("i2pMargin");
  const i2pQuality = $("i2pQuality");
  const i2pQualityVal = $("i2pQualityVal");
  const i2pFilename = $("i2pFilename");
  const runI2pBtn = $("runI2pBtn");
  const clearI2pBtn = $("clearI2pBtn");
  const i2pList = $("i2pList");
  const i2pEmpty = $("i2pEmpty");
  const i2pResult = $("i2pResult");

  let i2pItems = [];
  let i2pNextId = 1;
  let i2pLastResult = null;

  i2pQuality.addEventListener("input", () => { i2pQualityVal.textContent = `${i2pQuality.value}%`; });

  function renderI2pList() {
    i2pList.querySelectorAll(".item-card").forEach((n) => n.remove());
    i2pEmpty.hidden = i2pItems.length > 0;
    runI2pBtn.disabled = i2pItems.length === 0;

    i2pItems.forEach((it, idx) => {
      const card = document.createElement("div");
      card.className = "item-card";

      const left = document.createElement("div");
      left.className = "item-card-left";
      left.innerHTML = `<div class="mini-thumb"><img src="${it.url}" alt="" /></div>`;
      const info = document.createElement("div");
      info.className = "item-info";
      info.innerHTML = `<div class="item-title">#${idx + 1} · ${it.file.name}</div><div class="item-meta"><span>${it.w}×${it.h} · ${formatBytes(it.file.size)}</span></div>`;
      left.appendChild(info);

      const actions = document.createElement("div");
      actions.className = "item-actions";
      const up = document.createElement("button");
      up.type = "button"; up.className = "btn-icon btn-xs"; up.textContent = "↑"; up.disabled = idx === 0;
      up.addEventListener("click", () => {
        [i2pItems[idx - 1], i2pItems[idx]] = [i2pItems[idx], i2pItems[idx - 1]];
        renderI2pList();
      });
      const down = document.createElement("button");
      down.type = "button"; down.className = "btn-icon btn-xs"; down.textContent = "↓"; down.disabled = idx === i2pItems.length - 1;
      down.addEventListener("click", () => {
        [i2pItems[idx + 1], i2pItems[idx]] = [i2pItems[idx], i2pItems[idx + 1]];
        renderI2pList();
      });
      const del = document.createElement("button");
      del.type = "button"; del.className = "btn-ghost btn-xs"; del.textContent = t("btnRemove");
      del.addEventListener("click", () => {
        URL.revokeObjectURL(it.url);
        i2pItems = i2pItems.filter((x) => x.id !== it.id);
        renderI2pList();
      });
      actions.append(up, down, del);
      card.append(left, actions);
      i2pList.appendChild(card);
    });

    if (i2pLastResult) {
      i2pResult.textContent = t("i2pResultTpl", i2pLastResult);
    }
  }

  bindDropzone($("i2pDrop"), $("i2pInput"), async (fileList) => {
    const imgs = Array.from(fileList).filter((f) => f.type.startsWith("image/"));
    if (!imgs.length) return showToast(t("toastSelectImg"));
    for (const file of imgs) {
      const url = URL.createObjectURL(file);
      const dims = await new Promise((res) => {
        const im = new Image();
        im.onload = () => res({ w: im.naturalWidth, h: im.naturalHeight, img: im });
        im.onerror = () => res(null);
        im.src = url;
      });
      if (dims) i2pItems.push({ id: i2pNextId++, file, url, w: dims.w, h: dims.h, img: dims.img });
      else URL.revokeObjectURL(url);
    }
    renderI2pList();
  });

  clearI2pBtn.addEventListener("click", () => {
    i2pItems.forEach((x) => URL.revokeObjectURL(x.url));
    i2pItems = [];
    i2pLastResult = null;
    i2pResult.hidden = true;
    renderI2pList();
  });

  runI2pBtn.addEventListener("click", async () => {
    if (!i2pItems.length) return;
    runI2pBtn.disabled = true;
    runI2pBtn.textContent = t("i2pRunningBtn");
    i2pResult.hidden = true;

    try {
      const pdfDoc = await window.PDFLib.PDFDocument.create();
      const pageMode = i2pPageSize.value;
      const margin = parseInt(i2pMargin.value, 10) || 0;
      const qPct = parseInt(i2pQuality.value, 10) || 88;

      for (const it of i2pItems) {
        let embedded;
        const canvas = document.createElement("canvas");
        canvas.width = it.w;
        canvas.height = it.h;
        const ctx = canvas.getContext("2d");

        if (qPct >= 100 && it.file.type === "image/png") {
          const bytes = new Uint8Array(await it.file.arrayBuffer());
          embedded = await pdfDoc.embedPng(bytes);
        } else {
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, it.w, it.h);
          ctx.drawImage(it.img, 0, 0, it.w, it.h);
          const blob = await canvasToBlob(canvas, "image/jpeg", qPct / 100);
          embedded = await pdfDoc.embedJpg(new Uint8Array(await blob.arrayBuffer()));
        }

        let pw, ph;
        if (pageMode === "fit") { pw = it.w * 0.75 + margin * 2; ph = it.h * 0.75 + margin * 2; }
        else if (pageMode === "a4_p") { pw = 595.28; ph = 841.89; }
        else if (pageMode === "a4_l") { pw = 841.89; ph = 595.28; }
        else { pw = 612; ph = 792; }

        const page = pdfDoc.addPage([pw, ph]);
        const availW = Math.max(10, pw - margin * 2);
        const availH = Math.max(10, ph - margin * 2);
        const ratio = Math.min(availW / it.w, availH / it.h);
        const drawW = it.w * ratio;
        const drawH = it.h * ratio;
        page.drawImage(embedded, { x: (pw - drawW) / 2, y: (ph - drawH) / 2, width: drawW, height: drawH });
      }

      const outBytes = await pdfDoc.save({ useObjectStreams: true });
      const blob = new Blob([outBytes], { type: "application/pdf" });
      let fname = (i2pFilename.value || "images_merged.pdf").trim();
      if (!/\.pdf$/i.test(fname)) fname += ".pdf";

      downloadBlob(blob, fname);
      i2pLastResult = { name: fname, pages: i2pItems.length, size: formatBytes(blob.size) };
      i2pResult.hidden = false;
      i2pResult.textContent = t("i2pResultTpl", i2pLastResult);
      showToast(t("toastI2pDone"));
    } catch (err) {
      showToast(t("toastI2pFail", { err: err.message || err }));
    } finally {
      runI2pBtn.textContent = t("i2pRunBtn");
      runI2pBtn.disabled = !i2pItems.length;
    }
  });

  // =========================================================================
  // TAB 4: MERGE & SPLIT PDF
  // =========================================================================
  const mergeList = $("mergeList");
  const mergeEmpty = $("mergeEmpty");
  const mergeFilename = $("mergeFilename");
  const runMergeBtn = $("runMergeBtn");
  const clearMergeBtn = $("clearMergeBtn");

  let mergeItems = [];
  let mNextId = 1;

  function renderMergeList() {
    mergeList.querySelectorAll(".item-card").forEach((n) => n.remove());
    mergeEmpty.hidden = mergeItems.length > 0;
    runMergeBtn.disabled = mergeItems.length < 2;

    mergeItems.forEach((it, idx) => {
      const card = document.createElement("div");
      card.className = "item-card";
      card.innerHTML = `<div class="item-card-left"><div class="mini-thumb">#${idx + 1}</div><div class="item-info"><div class="item-title">${it.file.name}</div><div class="item-meta"><span>${t("pagesUnit", { n: it.pages })} · ${formatBytes(it.file.size)}</span></div></div></div>`;
      const actions = document.createElement("div");
      actions.className = "item-actions";
      const up = document.createElement("button");
      up.type = "button"; up.className = "btn-icon btn-xs"; up.textContent = "↑"; up.disabled = idx === 0;
      up.addEventListener("click", () => {
        [mergeItems[idx - 1], mergeItems[idx]] = [mergeItems[idx], mergeItems[idx - 1]];
        renderMergeList();
      });
      const down = document.createElement("button");
      down.type = "button"; down.className = "btn-icon btn-xs"; down.textContent = "↓"; down.disabled = idx === mergeItems.length - 1;
      down.addEventListener("click", () => {
        [mergeItems[idx + 1], mergeItems[idx]] = [mergeItems[idx], mergeItems[idx + 1]];
        renderMergeList();
      });
      const del = document.createElement("button");
      del.type = "button"; del.className = "btn-ghost btn-xs"; del.textContent = t("btnRemove");
      del.addEventListener("click", () => {
        mergeItems = mergeItems.filter((x) => x.id !== it.id);
        renderMergeList();
      });
      actions.append(up, down, del);
      card.appendChild(actions);
      mergeList.appendChild(card);
    });
  }

  bindDropzone($("mergeDrop"), $("mergeInput"), async (fileList) => {
    const pdfs = Array.from(fileList).filter((f) => f.type === "application/pdf" || /\.pdf$/i.test(f.name));
    for (const file of pdfs) {
      try {
        const doc = await window.PDFLib.PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true });
        mergeItems.push({ id: mNextId++, file, pages: doc.getPageCount() });
      } catch {
        showToast(t("toastReadFail", { name: file.name }));
      }
    }
    renderMergeList();
  });

  clearMergeBtn.addEventListener("click", () => { mergeItems = []; renderMergeList(); });

  runMergeBtn.addEventListener("click", async () => {
    if (mergeItems.length < 2) return;
    runMergeBtn.disabled = true;
    runMergeBtn.textContent = t("mRunningBtn");
    try {
      const merged = await window.PDFLib.PDFDocument.create();
      for (const it of mergeItems) {
        const src = await window.PDFLib.PDFDocument.load(await it.file.arrayBuffer(), { ignoreEncryption: true });
        const copied = await merged.copyPages(src, src.getPageIndices());
        copied.forEach((p) => merged.addPage(p));
      }
      const bytes = await merged.save({ useObjectStreams: true });
      let fname = (mergeFilename.value || "merged_document.pdf").trim();
      if (!/\.pdf$/i.test(fname)) fname += ".pdf";
      downloadBlob(new Blob([bytes], { type: "application/pdf" }), fname);
      showToast(t("toastMergeDone", { pages: merged.getPageCount(), size: formatBytes(bytes.length) }));
    } catch (err) {
      showToast(t("toastMergeFail", { err: err.message || err }));
    } finally {
      runMergeBtn.textContent = t("mRunBtn");
      runMergeBtn.disabled = mergeItems.length < 2;
    }
  });

  // Split
  const splitFileInfo = $("splitFileInfo");
  const splitMode = $("splitMode");
  const splitRange = $("splitRange");
  const runSplitBtn = $("runSplitBtn");
  const splitResult = $("splitResult");

  let splitFile = null;
  let splitTotalPages = 0;
  let splitLastResult = null;

  function refreshSplitInfo() {
    if (splitFile && splitTotalPages > 0) {
      splitFileInfo.textContent = t("p2iDocLoaded", { name: splitFile.name, pages: splitTotalPages, size: formatBytes(splitFile.size) });
    } else {
      splitFileInfo.textContent = t("sDropDefaultInfo");
    }
    if (splitLastResult) {
      splitResult.textContent = t(splitLastResult.key, splitLastResult.vars);
    }
  }

  bindDropzone($("splitDrop"), $("splitInput"), async (fileList) => {
    const file = Array.from(fileList)[0];
    if (!file) return;
    try {
      const doc = await window.PDFLib.PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true });
      splitFile = file;
      splitTotalPages = doc.getPageCount();
      splitLastResult = null;
      refreshSplitInfo();
      runSplitBtn.disabled = false;
      splitResult.hidden = true;
    } catch (err) {
      showToast(t("toastReadPdfFail", { err: err.message || err }));
    }
  });

  runSplitBtn.addEventListener("click", async () => {
    if (!splitFile || !splitTotalPages) return;
    let pages;
    try {
      pages = parsePageRange(splitRange.value, splitTotalPages);
    } catch (e) {
      return showToast(e.message);
    }

    runSplitBtn.disabled = true;
    runSplitBtn.textContent = t("sRunningBtn");
    try {
      const src = await window.PDFLib.PDFDocument.load(await splitFile.arrayBuffer(), { ignoreEncryption: true });
      const base = stripExt(splitFile.name);

      if (splitMode.value === "extract") {
        const out = await window.PDFLib.PDFDocument.create();
        const copied = await out.copyPages(src, pages.map((p) => p - 1));
        copied.forEach((p) => out.addPage(p));
        const bytes = await out.save({ useObjectStreams: true });
        const fname = `${base}_extracted.pdf`;
        downloadBlob(new Blob([bytes], { type: "application/pdf" }), fname);
        splitLastResult = { key: "sResultExtract", vars: { count: pages.length, name: fname, size: formatBytes(bytes.length) } };
      } else {
        const zip = new window.JSZip();
        for (const p of pages) {
          const single = await window.PDFLib.PDFDocument.create();
          const [cp] = await single.copyPages(src, [p - 1]);
          single.addPage(cp);
          const bytes = await single.save({ useObjectStreams: true });
          zip.file(`${base}_page_${String(p).padStart(3, "0")}.pdf`, bytes);
        }
        const zipBlob = await zip.generateAsync({ type: "blob" });
        downloadBlob(zipBlob, `${base}_split_pages.zip`);
        splitLastResult = { key: "sResultBurst", vars: { count: pages.length, size: formatBytes(zipBlob.size) } };
      }
      splitResult.hidden = false;
      refreshSplitInfo();
      showToast(t("toastSplitDone"));
    } catch (err) {
      showToast(t("toastSplitFail", { err: err.message || err }));
    } finally {
      runSplitBtn.textContent = t("sRunBtn");
      runSplitBtn.disabled = false;
    }
  });

  window.StudioI18n.onChange(() => {
    applyTheme(currentTheme);
    syncCompressUI();
    renderCompressList();
    updateCompressStats();
    syncP2wUI();
    renderP2wList();
    updateP2wStats();
    refreshP2iDocInfo();
    renderP2iGallery();
    renderI2pList();
    renderMergeList();
    refreshSplitInfo();
  });

  // Init
  window.StudioI18n.applyDOM();
  initShell();
  syncCompressUI();
  syncP2wUI();
  refreshP2iDocInfo();
  refreshSplitInfo();
})();
