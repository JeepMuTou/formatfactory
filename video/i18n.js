(() => {
  "use strict";

  const MESSAGES = {
    zh: {
      pageTitle: "视频格式转换与压缩 — FormatFactory Static Studio",
      backHome: "← 首页",
      backHomeTitle: "返回总工具箱",
      title: "视频格式转换与压缩",
      subtitle: "基于本地 FFmpeg.wasm：MP4 / WebM / MOV / MKV / 高画质 GIF 互转、CRF 画质与目标大小 (MB) 压缩",
      engineStandby: "FFmpeg.wasm 待命",
      engineLoading: "正在加载本地离线 FFmpeg.wasm...",
      engineReady: "FFmpeg.wasm 已就绪",
      engineAborted: "FFmpeg.wasm 已中止，随时可重启",
      themeLight: "浅色",
      themeDark: "深色",
      langToggle: "EN",
      panelTitle: "转码与压缩参数",
      resetBtn: "重置",
      outputFormatLabel: "输出格式",
      fmtMp4: "MP4（H.264 + AAC，通用推荐）",
      fmtWebm: "WebM（VP8 + Opus，网页快速编码）",
      fmtMov: "MOV（QuickTime H.264）",
      fmtMkv: "MKV（Matroska H.264）",
      fmtGif: "GIF（调色板优化高画质动图）",
      fmtRemux: "无损换封装 → MP4（极速拷贝流，不重编码）",
      hintMp4: "MP4 (H.264 + AAC + faststart) 兼容所有主流浏览器与手机设备。",
      hintWebm: "WebM (VP8 + Opus) 在单线程 WASM 下编码更快，适合网页内嵌播放。",
      hintMov: "QuickTime MOV 容器（H.264 + AAC），适合 macOS / 剪辑工作流。",
      hintMkv: "Matroska MKV 容器（H.264 + AAC），支持现代播放器与多轨道封装。",
      hintGif: "采用调色板生成优化（palettegen + paletteuse），建议配合 480p 与 10~15 fps。",
      hintRemux: "直接拷贝原音视频流（-c copy），毫秒级完成换封装，不改变画质与体积。",
      compressModeLabel: "体积控制模式",
      modeCrf: "画质优先 (CRF)",
      modeTarget: "目标大小 (MB)",
      crfLabel: "恒定画质 CRF（越大体积越小）",
      crf20: "高画质 20",
      crf26: "均衡 26",
      crf30: "高压缩 30",
      crf35: "极致小体积 35",
      targetMBLabel: "目标文件体积 (MB)",
      targetMBHint: "自动按时长计算视频码率",
      presetLabel: "编码速度预设（WASM 推荐快速）",
      presetUltrafast: "Ultrafast（最快速度）",
      presetVeryfast: "Veryfast（速度与压缩率均衡）",
      presetFast: "Fast（更高压缩率，稍慢）",
      resLabel: "分辨率缩放",
      resOrig: "保持原分辨率",
      res1920: "最大宽 1920 (1080p)",
      res1280: "最大宽 1280 (720p)",
      res854: "最大宽 854 (480p)",
      res640: "最大宽 640 (360p)",
      res480: "最大宽 480 (GIF 推荐)",
      resCustom: "自定义最大宽度",
      fpsLabel: "帧率 (FPS)",
      fpsOrig: "保持原帧率",
      fps15: "15 fps（轻量）",
      fps10: "10 fps（GIF 推荐）",
      customWidthLabel: "自定义最大宽度 (px，高度自动按偶数等比缩放)",
      audioModeLabel: "音频轨处理",
      aud128: "标准压缩音频 (128 kbps)",
      aud64: "轻量压缩音频 (64 kbps，更省空间)",
      audCopy: "直接拷贝原音轨（不重编码）",
      audMute: "静音（移除全部音轨）",
      trimLabel: "时间裁剪（秒，留空保留完整视频）",
      trimStartPlaceholder: "开始秒数，如 0",
      trimEndPlaceholder: "结束秒数，如 10",
      convertAll: "开始批量转码 / 压缩",
      convertingAll: "视频转码中...",
      abortBtn: "中止当前转码",
      downloadZip: "打包下载全部 (.zip)",
      packingZip: "正在打包 ZIP...",
      dropAria: "点击或拖拽上传视频",
      dropTitle: "拖拽视频文件到此处，或点击选择",
      dropDesc: "支持 MP4、WebM、MOV、MKV、AVI、FLV、GIF 等格式，全部在浏览器本地完成离线转码",
      statProgress: "任务进度",
      statOrig: "原始总大小",
      statOut: "处理后总大小",
      statSaved: "累计节省",
      clearAll: "清空列表",
      emptyState: "添加视频后将自动读取分辨率与时长。建议优先处理中小体积视频（浏览器单线程 WASM 内存上限约 2GB）。",
      logSummary: "FFmpeg 转码实时日志",
      logWaiting: "等待视频任务启动...",
      durationPrefix: "时长 {dur}",
      transcodingPct: "转码中 {pct}%",
      savedPct: "节省 {pct}%",
      grownPct: "增大 {pct}%",
      statusPending: "待处理",
      btnDownloadFile: "下载文件",
      btnRedo: "重转",
      btnConvert: "转换",
      btnRemove: "移除",
      previewOrig: "原视频 · {size}",
      previewOut: "输出 ({ext}) · {size}",
      noteRemux: "无损流拷贝",
      noteGif: "GIF {fps}fps 调色板优化",
      noteTarget: "目标 {mb}MB (~{kbps}k)",
      noteCrf: "CRF {crf}",
      toastDone: "视频处理完成：成功 {ok} / {total}",
      toastReset: "视频参数已重置",
      toastAborted: "已中止当前转码任务",
      toastZipDone: "已打包下载 {count} 个视频",
      errNoFfmpeg: "未加载本地 ffmpeg-static.js",
      errAborted: "已由用户中止",
      errFfmpegExit: "FFmpeg 转码失败 (退出码 {code})，请查看日志",
      logInitStart: "[System] 正在初始化纯静态离线 FFmpeg.wasm 核心...",
      logInitDone: "[System] FFmpeg.wasm 离线核心初始化完成",
    },
    en: {
      pageTitle: "Video Converter & Compressor — FormatFactory Static Studio",
      backHome: "← Home",
      backHomeTitle: "Back to Studio Home",
      title: "Video Converter & Compressor",
      subtitle: "Local FFmpeg.wasm: MP4 / WebM / MOV / MKV / Palette GIF, CRF & Target Size (MB) compression",
      engineStandby: "FFmpeg.wasm Ready",
      engineLoading: "Loading Offline FFmpeg.wasm...",
      engineReady: "FFmpeg.wasm Loaded",
      engineAborted: "FFmpeg.wasm Stopped (Ready to Restart)",
      themeLight: "Light",
      themeDark: "Dark",
      langToggle: "中文",
      panelTitle: "Transcode & Compress",
      resetBtn: "Reset",
      outputFormatLabel: "Output Format",
      fmtMp4: "MP4 (H.264 + AAC, Universal)",
      fmtWebm: "WebM (VP8 + Opus, Fast Web)",
      fmtMov: "MOV (QuickTime H.264)",
      fmtMkv: "MKV (Matroska H.264)",
      fmtGif: "GIF (Palette-Optimized Animation)",
      fmtRemux: "Lossless Remux → MP4 (Stream Copy, Instant)",
      hintMp4: "MP4 (H.264 + AAC + faststart) plays smoothly across all browsers and mobile devices.",
      hintWebm: "WebM (VP8 + Opus) encodes faster in single-threaded WASM for web playback.",
      hintMov: "QuickTime MOV container (H.264 + AAC) suited for macOS and editing workflows.",
      hintMkv: "Matroska MKV container (H.264 + AAC) for modern desktop players.",
      hintGif: "Uses palettegen + paletteuse for crisp colors. Recommended with 480p and 10–15 fps.",
      hintRemux: "Copies existing audio/video streams (-c copy) instantaneously with zero quality loss.",
      compressModeLabel: "Size Control Mode",
      modeCrf: "Quality (CRF)",
      modeTarget: "Target Size (MB)",
      crfLabel: "Constant Quality CRF (Higher = Smaller)",
      crf20: "High 20",
      crf26: "Balanced 26",
      crf30: "Compact 30",
      crf35: "Tiny 35",
      targetMBLabel: "Target File Size (MB)",
      targetMBHint: "Auto-calculates video bitrate by duration",
      presetLabel: "Encoder Speed Preset (Fast Recommended)",
      presetUltrafast: "Ultrafast (Fastest)",
      presetVeryfast: "Veryfast (Balanced)",
      presetFast: "Fast (Higher Compression, Slower)",
      resLabel: "Resolution",
      resOrig: "Keep Original",
      res1920: "Max Width 1920 (1080p)",
      res1280: "Max Width 1280 (720p)",
      res854: "Max Width 854 (480p)",
      res640: "Max Width 640 (360p)",
      res480: "Max Width 480 (GIF Ideal)",
      resCustom: "Custom Max Width",
      fpsLabel: "Frame Rate (FPS)",
      fpsOrig: "Keep Original",
      fps15: "15 fps (Compact)",
      fps10: "10 fps (GIF Ideal)",
      customWidthLabel: "Custom Max Width (px, even height auto-scaled)",
      audioModeLabel: "Audio Track",
      aud128: "Standard Audio (128 kbps)",
      aud64: "Compact Audio (64 kbps)",
      audCopy: "Stream Copy Original Audio",
      audMute: "Mute (Strip Audio Track)",
      trimLabel: "Trim Video (seconds, blank keeps full length)",
      trimStartPlaceholder: "Start sec, e.g. 0",
      trimEndPlaceholder: "End sec, e.g. 10",
      convertAll: "Convert / Compress All",
      convertingAll: "Transcoding...",
      abortBtn: "Abort Transcode",
      downloadZip: "Download All (.zip)",
      packingZip: "Packing ZIP...",
      dropAria: "Click or drag video files to upload",
      dropTitle: "Drag & drop videos here, or click to browse",
      dropDesc: "Supports MP4, WebM, MOV, MKV, AVI, FLV, GIF — transcoded 100% locally in your browser",
      statProgress: "Progress",
      statOrig: "Original Total",
      statOut: "Output Total",
      statSaved: "Total Saved",
      clearAll: "Clear All",
      emptyState: "Add videos to inspect resolution and duration. Best suited for small to medium clips (browser WASM memory limit ~2 GB).",
      logSummary: "FFmpeg Live Transcode Log",
      logWaiting: "Waiting for video job...",
      durationPrefix: "Dur {dur}",
      transcodingPct: "Encoding {pct}%",
      savedPct: "Saved {pct}%",
      grownPct: "+{pct}%",
      statusPending: "Pending",
      btnDownloadFile: "Download",
      btnRedo: "Redo",
      btnConvert: "Convert",
      btnRemove: "Remove",
      previewOrig: "Original · {size}",
      previewOut: "Output ({ext}) · {size}",
      noteRemux: "Lossless Copy",
      noteGif: "GIF {fps}fps Palette",
      noteTarget: "Target {mb}MB (~{kbps}k)",
      noteCrf: "CRF {crf}",
      toastDone: "Video finished: {ok} / {total} succeeded",
      toastReset: "Video settings reset to defaults",
      toastAborted: "Current transcode aborted",
      toastZipDone: "Downloaded ZIP with {count} video(s)",
      errNoFfmpeg: "Local ffmpeg-static.js not loaded",
      errAborted: "Aborted by user",
      errFfmpegExit: "FFmpeg transcode failed (exit code {code}). Check log below.",
      logInitStart: "[System] Initializing pure-static offline FFmpeg.wasm core...",
      logInitDone: "[System] Offline FFmpeg.wasm core ready",
    },
  };

  function detectLang() {
    const qp = new URLSearchParams(location.search).get("lang");
    if (qp === "zh" || qp === "en") return qp;
    try {
      const saved = localStorage.getItem("ff_studio_lang");
      if (saved === "zh" || saved === "en") return saved;
    } catch {}
    const sys = (navigator.languages && navigator.languages[0]) || navigator.language || navigator.userLanguage || "en";
    return /^zh\b/i.test(sys) ? "zh" : "en";
  }

  let currentLang = detectLang();
  const listeners = [];

  function t(key, vars) {
    const table = MESSAGES[currentLang] || MESSAGES.en;
    let str = table[key] !== undefined ? table[key] : (MESSAGES.en[key] || key);
    if (vars) {
      for (const k of Object.keys(vars)) {
        str = str.replace(new RegExp(`\\{${k}\\}`, "g"), String(vars[k]));
      }
    }
    return str;
  }

  function applyDOM() {
    document.documentElement.setAttribute("lang", currentLang === "zh" ? "zh-CN" : "en");
    document.title = t("pageTitle");
    document.querySelectorAll("[data-i18n]").forEach((el) => {
      el.textContent = t(el.getAttribute("data-i18n"));
    });
    document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
      el.setAttribute("placeholder", t(el.getAttribute("data-i18n-placeholder")));
    });
    document.querySelectorAll("[data-i18n-title]").forEach((el) => {
      el.setAttribute("title", t(el.getAttribute("data-i18n-title")));
    });
    document.querySelectorAll("[data-i18n-aria]").forEach((el) => {
      el.setAttribute("aria-label", t(el.getAttribute("data-i18n-aria")));
    });
  }

  function setLang(lang, persist = true) {
    if (lang !== "zh" && lang !== "en") return;
    currentLang = lang;
    if (persist) {
      try { localStorage.setItem("ff_studio_lang", lang); } catch {}
    }
    applyDOM();
    listeners.forEach((fn) => fn(lang));
  }

  window.StudioI18n = {
    t,
    getLang: () => currentLang,
    setLang,
    toggle: () => setLang(currentLang === "zh" ? "en" : "zh", true),
    applyDOM,
    onChange: (fn) => listeners.push(fn),
  };
})();
