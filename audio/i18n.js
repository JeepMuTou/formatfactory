(() => {
  "use strict";

  const MESSAGES = {
    zh: {
      pageTitle: "音频格式转换与压缩 — FormatFactory Static Studio",
      backHome: "← 首页",
      backHomeTitle: "返回总工具箱",
      title: "音频格式转换与压缩",
      subtitle: "支持 MP3 / WAV / OGG / AAC / FLAC / Opus 互转、视频提音、目标大小压缩与波形试听",
      engineStandby: "FFmpeg.wasm 待命（首次转换自动加载）",
      engineLoading: "正在加载本地离线 FFmpeg.wasm...",
      engineReady: "FFmpeg.wasm 已就绪",
      engineWebAudioReady: "Web Audio 引擎就绪",
      themeLight: "浅色",
      themeDark: "深色",
      langToggle: "EN",
      panelTitle: "音频参数配置",
      resetBtn: "重置",
      engineLabel: "处理引擎",
      engFfmpeg: "FFmpeg.wasm 全能引擎（支持全部格式与视频提音）",
      engWebAudio: "Web Audio + lamejs 极速引擎（瞬时启动，MP3 / WAV）",
      outputFormatLabel: "输出格式",
      fmtMp3: "MP3（通用高兼容）",
      fmtWav: "WAV（无损 PCM 16-bit）",
      fmtOgg: "OGG Vorbis（开源高压缩）",
      fmtM4a: "M4A / AAC（苹果与移动设备推荐）",
      fmtFlac: "FLAC（无损压缩）",
      fmtOpus: "Opus（语音/播客极致压缩）",
      hintMp3: "MP3 兼容性最好，128~192 kbps 即可获得良好听感与较小体积。",
      hintWav: "WAV 为 16-bit 未压缩 PCM 无损音频，体积较大，适合编辑母带。",
      hintOgg: "OGG Vorbis 开源无专利，同码率下音质通常优于 MP3。",
      hintM4a: "AAC (M4A) 是 iOS/macOS 与现代流媒体主力格式，压缩效率优秀。",
      hintFlac: "FLAC 为无损音频压缩格式，保留 100% 原始音质且比 WAV 省约 40%~50% 空间。",
      hintOpus: "Opus 压缩率极高，48~96 kbps 即可提供清晰语音与音乐表现。",
      compressModeLabel: "压缩方式",
      modeBitrate: "按目标码率",
      modeTarget: "按目标体积 (MB)",
      bitrateLabel: "音频码率（Bitrate）",
      br48: "48 kbps（语音超小体积）",
      br64: "64 kbps（播客/有声书）",
      br96: "96 kbps（轻量压缩）",
      br128: "128 kbps（均衡推荐）",
      br192: "192 kbps（较高音质）",
      br256: "256 kbps（高音质）",
      br320: "320 kbps（极高音质）",
      targetMBLabel: "目标文件大小 (MB)",
      targetMBHint: "自动按时长反算码率",
      sampleRateLabel: "采样率",
      srOrig: "保持原始",
      sr16: "16 kHz（语音）",
      sr22: "22.05 kHz",
      sr44: "44.1 kHz（CD）",
      sr48: "48 kHz（影音）",
      channelsLabel: "声道",
      chOrig: "保持原始",
      chMono: "单声道（省体积）",
      chStereo: "立体声",
      volumeLabel: "音量增益",
      loudnormLabel: "启用响度均衡（FFmpeg loudnorm）",
      trimLabel: "片段裁剪（秒，留空保留全程）",
      trimStartPlaceholder: "开始秒数，如 0",
      trimEndPlaceholder: "结束秒数，如 30",
      convertAll: "开始批量转换 / 压缩",
      convertingAll: "转换处理中...",
      downloadZip: "打包下载全部 (.zip)",
      packingZip: "正在打包 ZIP...",
      dropAria: "点击或拖拽上传音频或视频文件",
      dropTitle: "拖拽音频（或视频提取音轨）到此处，或点击选择文件",
      dropDesc: "支持批量处理 MP3、WAV、FLAC、OGG、M4A/AAC、Opus、WebM 及 MP4/MOV/MKV 视频提音",
      statProgress: "文件进度",
      statOrig: "原始总大小",
      statOut: "输出总大小",
      statSaved: "累计节省",
      clearAll: "清空列表",
      emptyState: "添加音频文件后可查看波形与时长，点击左侧「开始批量转换 / 压缩」即可本地离线处理。",
      logSummary: "运行日志（FFmpeg / 编码详情）",
      logWaiting: "等待任务启动...",
      durationPrefix: "时长 {dur}",
      monoText: "单声道",
      channelsText: "{n}声道",
      convertingPct: "转换中 {pct}%",
      savedPct: "节省 {pct}%",
      grownPct: "增大 {pct}%",
      statusPending: "待转换",
      btnDownloadAudio: "下载音频",
      btnRedo: "重转",
      btnConvert: "转换",
      btnRemove: "移除",
      playerOrig: "原始音频 · {size}",
      playerOut: "转换后 ({ext}) · {size}",
      toastBatchDone: "批量处理结束：成功 {ok} / {total}",
      toastReset: "音频参数已重置",
      toastZipDone: "已打包下载 {count} 个音频文件",
      errNoFfmpeg: "未加载本地 ffmpeg-static.js",
      errNoLame: "未加载 lame.min.js",
      errWebAudioFmt: "Web Audio 极速引擎仅支持 MP3 / WAV，请切换为 FFmpeg.wasm 引擎。",
      errFfmpegExit: "FFmpeg 转码失败 (退出码 {code})，请展开下方日志查看详情",
      logInitStart: "[System] 正在初始化纯静态离线 FFmpeg.wasm 核心...",
      logInitDone: "[System] FFmpeg.wasm 离线核心初始化完成",
    },
    en: {
      pageTitle: "Audio Converter & Compressor — FormatFactory Static Studio",
      backHome: "← Home",
      backHomeTitle: "Back to Studio Home",
      title: "Audio Converter & Compressor",
      subtitle: "MP3 / WAV / OGG / AAC / FLAC / Opus conversion, video audio extraction, target MB & waveform",
      engineStandby: "FFmpeg.wasm Ready (Loads on Demand)",
      engineLoading: "Loading Offline FFmpeg.wasm...",
      engineReady: "FFmpeg.wasm Loaded",
      engineWebAudioReady: "Web Audio Engine Ready",
      themeLight: "Light",
      themeDark: "Dark",
      langToggle: "中文",
      panelTitle: "Audio Settings",
      resetBtn: "Reset",
      engineLabel: "Processing Engine",
      engFfmpeg: "FFmpeg.wasm Full Engine (All Formats & Video Extract)",
      engWebAudio: "Web Audio + lamejs Fast Engine (Instant, MP3 / WAV)",
      outputFormatLabel: "Output Format",
      fmtMp3: "MP3 (Universal Compatibility)",
      fmtWav: "WAV (Lossless 16-bit PCM)",
      fmtOgg: "OGG Vorbis (Open & Compact)",
      fmtM4a: "M4A / AAC (Apple & Mobile Recommended)",
      fmtFlac: "FLAC (Lossless Compression)",
      fmtOpus: "Opus (Ultra-Compact Voice / Podcast)",
      hintMp3: "Universal compatibility. 128–192 kbps balances great listening quality and compact size.",
      hintWav: "Uncompressed 16-bit lossless PCM audio, larger file size, ideal for mastering/editing.",
      hintOgg: "Royalty-free OGG Vorbis with strong quality per bitrate.",
      hintM4a: "AAC (M4A) is widely used across Apple and streaming devices with high efficiency.",
      hintFlac: "Lossless compression preserving 100% original audio while saving ~40–50% vs WAV.",
      hintOpus: "Extremely efficient modern codec — 48–96 kbps sounds crisp for voice and music.",
      compressModeLabel: "Compression Mode",
      modeBitrate: "By Bitrate",
      modeTarget: "Target Size (MB)",
      bitrateLabel: "Audio Bitrate",
      br48: "48 kbps (Ultra-Small Voice)",
      br64: "64 kbps (Podcast / Audiobook)",
      br96: "96 kbps (Compact)",
      br128: "128 kbps (Balanced Recommended)",
      br192: "192 kbps (High Quality)",
      br256: "256 kbps (Very High Quality)",
      br320: "320 kbps (Maximum Quality)",
      targetMBLabel: "Target File Size (MB)",
      targetMBHint: "Auto-calculates bitrate by duration",
      sampleRateLabel: "Sample Rate",
      srOrig: "Keep Original",
      sr16: "16 kHz (Voice)",
      sr22: "22.05 kHz",
      sr44: "44.1 kHz (CD)",
      sr48: "48 kHz (Media)",
      channelsLabel: "Channels",
      chOrig: "Keep Original",
      chMono: "Mono (Smaller Size)",
      chStereo: "Stereo",
      volumeLabel: "Volume Gain",
      loudnormLabel: "Enable Loudness Normalization (FFmpeg loudnorm)",
      trimLabel: "Trim Clip (seconds, blank keeps full length)",
      trimStartPlaceholder: "Start sec, e.g. 0",
      trimEndPlaceholder: "End sec, e.g. 30",
      convertAll: "Convert / Compress All",
      convertingAll: "Converting...",
      downloadZip: "Download All (.zip)",
      packingZip: "Packing ZIP...",
      dropAria: "Click or drag audio/video files to upload",
      dropTitle: "Drag & drop audio (or video to extract audio) here, or click to browse",
      dropDesc: "Batch supports MP3, WAV, FLAC, OGG, M4A/AAC, Opus, WebM, plus MP4/MOV/MKV audio extraction",
      statProgress: "Progress",
      statOrig: "Original Total",
      statOut: "Output Total",
      statSaved: "Total Saved",
      clearAll: "Clear All",
      emptyState: "Add audio files to inspect waveforms & duration, then click Convert / Compress All.",
      logSummary: "Execution Log (FFmpeg / Encoder Details)",
      logWaiting: "Waiting for conversion job...",
      durationPrefix: "Dur {dur}",
      monoText: "Mono",
      channelsText: "{n}ch",
      convertingPct: "Converting {pct}%",
      savedPct: "Saved {pct}%",
      grownPct: "+{pct}%",
      statusPending: "Pending",
      btnDownloadAudio: "Download",
      btnRedo: "Redo",
      btnConvert: "Convert",
      btnRemove: "Remove",
      playerOrig: "Original Audio · {size}",
      playerOut: "Converted ({ext}) · {size}",
      toastBatchDone: "Finished: {ok} / {total} succeeded",
      toastReset: "Audio settings reset to defaults",
      toastZipDone: "Downloaded ZIP with {count} audio file(s)",
      errNoFfmpeg: "Local ffmpeg-static.js not loaded",
      errNoLame: "Local lame.min.js not loaded",
      errWebAudioFmt: "Web Audio fast engine supports MP3 / WAV only. Switch to FFmpeg.wasm for other formats.",
      errFfmpegExit: "FFmpeg conversion failed (exit code {code}). Expand the log below for details.",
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
