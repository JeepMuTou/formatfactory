# FormatFactory Local Studio

纯静态、离线运行、中英双语的浏览器本地多媒体转换与压缩工具箱。  
Pure-static, 100% offline, bilingual (中文 / English) browser-based media conversion, compression & editing suite.

- **零后台服务 / Zero Backend Server**: 无需安装 Node/Python 或启动任何本地服务器，直接双击根目录或任意子目录下的 `index.html`（`file://` 协议）即可运行，也可直接部署至 GitHub Pages 等任意静态托管。
- **100% 本地隐私处理 / 100% Client-Side Privacy**: 所有媒体转码、压缩、编辑与文档转换均在浏览器本地完成，文件不会上传至任何远程服务器。
- **自动双语切换 / Bilingual UI (Auto-Detect + Manual Toggle)**: 启动时自动识别系统语言（中文 / English），支持右上角一键切换并跨页面持久化记忆。
- **按格式独立分目录 / Standalone Per-Format Folders**: `image/`、`audio/`、`video/`、`pdf/` 四个子工程完全自包含，内置所需离线依赖库，可按需单独复制或部署。

---

## 包含的四个工程 / Included Projects

| 目录 / Folder | 工具 / Tool | 核心功能 / Key Features | 内置离线引擎 / Bundled Engines |
| :--- | :--- | :--- | :--- |
| [`./image/`](./image/index.html) | **图片转换、压缩与剪辑**<br>Image Converter, Compressor & Editor | 批量格式互转（JPG / PNG / WebP / AVIF）、PNG 调色板量化压缩、目标体积（KB）自动压缩、分屏画质对比、Cropper.js 裁切/旋转/翻转、滤镜调色、马赛克/文字水印、长图与宫格拼接 | Cropper.js, Canvas, UPNG.js, pako, JSZip |
| [`./audio/`](./audio/index.html) | **音频转换与压缩**<br>Audio Converter & Compressor | 多格式互转（MP3 / WAV / OGG / AAC / M4A / FLAC / Opus）、视频提取音轨、码率/采样率/声道调节、目标体积（MB）压缩、片段裁剪、波形可视化与前后试听 | FFmpeg.wasm (Blob Worker), Web Audio API, lamejs, JSZip |
| [`./video/`](./video/index.html) | **视频转换与压缩**<br>Video Converter & Compressor | 本地离线转码（MP4 / WebM / MOV / MKV / 高质量调色板 GIF）、CRF 画质控制、目标体积（MB）自动计算码率压缩、分辨率/帧率缩放、时间区间裁剪、转换前后视频对比 | FFmpeg.wasm (Blob Worker), JSZip |
| [`./pdf/`](./pdf/index.html) | **PDF 转换与压缩**<br>PDF Converter & Compressor | 无损结构压缩（QPDF）、可控 DPI/画质与目标体积（MB）强力压缩、PDF 转 Word（`.docx`，含可编辑文本提取模式与高保真排版模式）、PDF ⇄ 图片批量互转、PDF 合并与按页拆分 | qpdf.wasm, pdf-to-docx-browser, pdf-lib, pdf.js, JSZip |

---

## 目录结构 / Directory Structure

```text
formatfactory/
├── index.html          # 工具箱统一导航首页 / Unified portal page
├── image/              # 图片转换、压缩、剪辑与拼接 / Image tool (standalone)
├── audio/              # 音频转换、压缩与视频提音 / Audio tool (standalone)
├── video/              # 视频转码、压缩与 GIF 导出 / Video tool (standalone)
└── pdf/                # PDF 压缩、转 Word、转图片与合并拆分 / PDF tool (standalone)
```

---

## 快速使用 / Quick Start

1. **本地离线使用 / Offline Local Usage**
   - 克隆或下载本仓库 ZIP 并解压。
   - 直接双击打开 [`index.html`](./index.html)，或直接双击任意子文件夹（`image/`、`audio/`、`video/`、`pdf/`）中的 `index.html`。
   - 建议使用现代 Chromium 浏览器（Chrome / Edge）或 Firefox。

2. **静态站点托管 / Static Hosting**
   - 直接将仓库根目录或任意单个子文件夹部署到 GitHub Pages、Cloudflare Pages、Netlify、Vercel 或 Nginx 即可访问。

---

## 开源致谢 / Open-Source Credits

本工具箱集成了多项优秀的开源项目：
- [FFmpeg.wasm](https://github.com/ffmpegwasm/ffmpeg.wasm) · [lamejs](https://github.com/zhuker/lamejs)
- [Cropper.js](https://github.com/fengyuanchen/cropperjs) · [UPNG.js](https://github.com/photopea/UPNG.js) · [pako](https://github.com/nodeca/pako)
- [qpdf](https://github.com/qpdf/qpdf) (WebAssembly) · [pdf-to-docx-browser](https://github.com/nickolas-m/pdf-to-docx-browser) · [pdf-lib](https://github.com/Hopding/pdf-lib) · [PDF.js](https://github.com/mozilla/pdf.js) · [JSZip](https://github.com/Stuk/jszip)
