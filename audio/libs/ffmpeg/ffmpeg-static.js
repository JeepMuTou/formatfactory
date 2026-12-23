(() => {
  "use strict";

  const loadedScripts = new Map();
  let cachedWasmBytes = null;

  function loadScriptOnce(src) {
    if (loadedScripts.has(src)) return loadedScripts.get(src);
    const p = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = src;
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error(`加载本地脚本失败: ${src}`));
      document.head.appendChild(s);
    });
    loadedScripts.set(src, p);
    return p;
  }

  function decodeBase64Chunks(chunks) {
    let totalLen = 0;
    for (let i = 0; i < chunks.length; i++) {
      const c = chunks[i];
      let pad = 0;
      if (c.endsWith("==")) pad = 2;
      else if (c.endsWith("=")) pad = 1;
      totalLen += (c.length * 3) / 4 - pad;
    }
    const out = new Uint8Array(totalLen);
    let offset = 0;
    for (let i = 0; i < chunks.length; i++) {
      const bin = atob(chunks[i]);
      const n = bin.length;
      for (let j = 0; j < n; j++) out[offset++] = bin.charCodeAt(j);
    }
    return out;
  }

  const WASM_PART_COUNT = 5;

  async function ensureCoreAssets(baseDir) {
    if (!window.__FFMPEG_CORE_SRC__) {
      await loadScriptOnce(`${baseDir}ffmpeg-core.src.js`);
    }
    if (!cachedWasmBytes) {
      let chunks = window.__FFMPEG_WASM_B64_CHUNKS__;
      if (!chunks) {
        window.__FFMPEG_WASM_B64_PARTS__ = {};
        const partTasks = [];
        for (let i = 1; i <= WASM_PART_COUNT; i++) {
          partTasks.push(loadScriptOnce(`${baseDir}ffmpeg-core.wasm.part${i}.js`));
        }
        await Promise.all(partTasks);
        chunks = [];
        for (let i = 0; i < WASM_PART_COUNT; i++) {
          const part = window.__FFMPEG_WASM_B64_PARTS__[i];
          if (!part) throw new Error(`加载本地 FFmpeg 分片失败: part${i + 1}`);
          for (let j = 0; j < part.length; j++) chunks.push(part[j]);
        }
        window.__FFMPEG_WASM_B64_PARTS__ = null;
      }
      cachedWasmBytes = decodeBase64Chunks(chunks);
      // Free large base64 string array after decoding to save memory
      window.__FFMPEG_WASM_B64_CHUNKS__ = null;
    }
    return {
      coreSrc: window.__FFMPEG_CORE_SRC__,
      wasmBytes: cachedWasmBytes,
    };
  }

  const WORKER_BRIDGE_TAIL = `
;(function(){
  let core = null;
  self.onmessage = async function(ev) {
    const msg = ev.data || {};
    const id = msg.id, type = msg.type, data = msg.data;
    try {
      if (type === "LOAD") {
        core = await createFFmpegCore({ wasmBinary: new Uint8Array(data.wasmBuffer) });
        core.setLogger(function(m){ self.postMessage({ type: "LOG", data: m }); });
        core.setProgress(function(p){ self.postMessage({ type: "PROGRESS", data: p }); });
        self.postMessage({ id, type, data: true });
        return;
      }
      if (!core) throw new Error("FFmpeg 核心未初始化");
      if (type === "WRITE_FILE") {
        core.FS.writeFile(data.path, new Uint8Array(data.buffer));
        self.postMessage({ id, type, data: true });
      } else if (type === "EXEC") {
        core.exec.apply(core, data.args);
        const ret = core.ret;
        core.reset();
        self.postMessage({ id, type, data: ret });
      } else if (type === "READ_FILE") {
        const view = core.FS.readFile(data.path);
        const copy = view.slice();
        self.postMessage({ id, type, data: copy }, [copy.buffer]);
      } else if (type === "DELETE_FILE") {
        core.FS.unlink(data.path);
        self.postMessage({ id, type, data: true });
      } else {
        throw new Error("未知 Worker 指令: " + type);
      }
    } catch (err) {
      self.postMessage({ id, type: "ERROR", data: String(err && err.message ? err.message : err) });
    }
  };
})();
`;

  class StaticFFmpeg {
    constructor() {
      this._worker = null;
      this._workerUrl = null;
      this._directCore = null;
      this._seq = 1;
      this._pending = new Map();
      this._logListeners = [];
      this._progressListeners = [];
      this.loaded = false;
    }

    on(event, fn) {
      if (event === "log") this._logListeners.push(fn);
      else if (event === "progress") this._progressListeners.push(fn);
    }

    _callWorker(type, data, transfer = []) {
      return new Promise((resolve, reject) => {
        const id = this._seq++;
        this._pending.set(id, { resolve, reject });
        this._worker.postMessage({ id, type, data }, transfer);
      });
    }

    async load(opts = {}) {
      const baseDir = opts.baseDir || "./libs/ffmpeg/";
      const { coreSrc, wasmBytes } = await ensureCoreAssets(baseDir);

      // Try non-blocking Blob Worker first (works on file:// in Chromium/Edge/Firefox AND http(s)://)
      try {
        const blob = new Blob([coreSrc, "\n", WORKER_BRIDGE_TAIL], { type: "application/javascript" });
        this._workerUrl = URL.createObjectURL(blob);
        this._worker = new Worker(this._workerUrl);
        this._worker.onmessage = (ev) => {
          const { id, type, data } = ev.data || {};
          if (type === "LOG") {
            this._logListeners.forEach((fn) => fn(data));
            return;
          }
          if (type === "PROGRESS") {
            this._progressListeners.forEach((fn) => fn(data));
            return;
          }
          const entry = this._pending.get(id);
          if (!entry) return;
          this._pending.delete(id);
          if (type === "ERROR") entry.reject(new Error(data));
          else entry.resolve(data);
        };
        this._worker.onerror = (err) => {
          const msg = err && err.message ? err.message : "Worker 运行异常";
          for (const [, entry] of this._pending) entry.reject(new Error(msg));
          this._pending.clear();
        };

        const wasmCopy = wasmBytes.slice();
        await this._callWorker("LOAD", { wasmBuffer: wasmCopy.buffer }, [wasmCopy.buffer]);
        this.loaded = true;
        return true;
      } catch (workerErr) {
        // Fallback: run directly on main thread if a strict browser blocks Blob Workers under file://
        if (this._worker) {
          try { this._worker.terminate(); } catch {}
          this._worker = null;
        }
        if (this._workerUrl) {
          URL.revokeObjectURL(this._workerUrl);
          this._workerUrl = null;
        }
        const factory = new Function(`${coreSrc}\nreturn createFFmpegCore;`)();
        const core = await factory({ wasmBinary: wasmBytes.slice() });
        core.setLogger((m) => this._logListeners.forEach((fn) => fn(m)));
        core.setProgress((p) => this._progressListeners.forEach((fn) => fn(p)));
        this._directCore = core;
        this.loaded = true;
        return true;
      }
    }

    async writeFile(path, uint8) {
      if (this._directCore) {
        this._directCore.FS.writeFile(path, uint8);
        return true;
      }
      const copy = uint8.slice();
      return this._callWorker("WRITE_FILE", { path, buffer: copy.buffer }, [copy.buffer]);
    }

    async exec(args) {
      if (this._directCore) {
        this._directCore.exec(...args);
        const ret = this._directCore.ret;
        this._directCore.reset();
        return ret;
      }
      return this._callWorker("EXEC", { args });
    }

    async readFile(path) {
      if (this._directCore) {
        return this._directCore.FS.readFile(path).slice();
      }
      return this._callWorker("READ_FILE", { path });
    }

    async deleteFile(path) {
      if (this._directCore) {
        this._directCore.FS.unlink(path);
        return true;
      }
      return this._callWorker("DELETE_FILE", { path });
    }

    terminate() {
      for (const [, entry] of this._pending) {
        entry.reject(new Error("任务已中止"));
      }
      this._pending.clear();
      if (this._worker) {
        this._worker.terminate();
        this._worker = null;
      }
      if (this._workerUrl) {
        URL.revokeObjectURL(this._workerUrl);
        this._workerUrl = null;
      }
      this._directCore = null;
      this.loaded = false;
    }
  }

  window.FFmpegStatic = { FFmpeg: StaticFFmpeg };
})();
