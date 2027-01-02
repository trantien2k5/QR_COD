/* Giải mã QR song song tốc độ cao: Native BarcodeDetector -> Pool Web Worker jsQR (zero-copy) */

import { JSQR_CDN } from "../config/constants.js";

const WORKER_POOL_SIZE = Math.min(4, Math.max(2, (typeof navigator !== "undefined" && navigator.hardwareConcurrency) || 2));

let barcodeDetector = null;
let jsQrLoadPromise = null;
let workerPool = [];
let workerRr = 0;
let workerFailed = false;
let workerReqId = 0;
const pendingWorkerReqs = new Map();

function ensureBarcodeDetector() {
  if (barcodeDetector) return barcodeDetector;
  if ("BarcodeDetector" in window) {
    try {
      barcodeDetector = new BarcodeDetector({ formats: ["qr_code"] });
      return barcodeDetector;
    } catch (_) {}
  }
  return null;
}

function failAllWorkers() {
  workerFailed = true;
  for (const [, entry] of pendingWorkerReqs) {
    entry.reject(new Error("Worker crashed"));
  }
  pendingWorkerReqs.clear();
  for (const w of workerPool) {
    try {
      w.terminate();
    } catch (_) {}
  }
  workerPool = [];
}

function getWorker() {
  if (workerFailed || typeof Worker === "undefined") return null;
  if (workerPool.length === 0) {
    try {
      const workerUrl = new URL("./qrWorker.js", import.meta.url);
      for (let i = 0; i < WORKER_POOL_SIZE; i++) {
        const w = new Worker(workerUrl);
        w.onmessage = (event) => {
          const { id, ok, data, error } = event.data;
          const entry = pendingWorkerReqs.get(id);
          if (!entry) return;
          pendingWorkerReqs.delete(id);
          if (ok) entry.resolve(data);
          else entry.reject(new Error(error || "Worker error"));
        };
        w.onerror = () => failAllWorkers();
        workerPool.push(w);
      }
    } catch (_) {
      workerFailed = true;
      return null;
    }
  }
  const picked = workerPool[workerRr % workerPool.length];
  workerRr = (workerRr + 1) % workerPool.length;
  return picked;
}

function loadJsQRMainThread() {
  if (window.jsQR) return Promise.resolve(window.jsQR);
  if (jsQrLoadPromise) return jsQrLoadPromise;
  jsQrLoadPromise = new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = JSQR_CDN;
    s.async = true;
    s.onload = () => (window.jsQR ? resolve(window.jsQR) : reject(new Error("jsQR missing")));
    s.onerror = () => {
      jsQrLoadPromise = null;
      reject(new Error("Không tải được bộ giải mã QR"));
    };
    document.head.appendChild(s);
  });
  return jsQrLoadPromise;
}

function extractRegionImageData(canvas, bitmap, sx, sy, sw, sh, maxDim) {
  const scale = Math.min(1, maxDim / Math.max(sw, sh));
  const cw = Math.max(1, Math.round(sw * scale));
  const ch = Math.max(1, Math.round(sh * scale));
  if (canvas.width !== cw) canvas.width = cw;
  if (canvas.height !== ch) canvas.height = ch;

  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, cw, ch);
  return ctx.getImageData(0, 0, cw, ch);
}

async function decodeRegion(canvas, bitmap, sx, sy, sw, sh, maxDim, enhanceContrast = false, attemptBoth = false) {
  const imgData = extractRegionImageData(canvas, bitmap, sx, sy, sw, sh, maxDim);
  const w = getWorker();

  if (w) {
    try {
      const id = ++workerReqId;
      const buffer = imgData.data.buffer;
      return await new Promise((resolve, reject) => {
        pendingWorkerReqs.set(id, { resolve, reject });
        w.postMessage(
          { id, buffer, width: imgData.width, height: imgData.height, enhanceContrast, attemptBoth },
          [buffer]
        );
      });
    } catch (_) {
      failAllWorkers();
    }
  }

  const jsQR = await loadJsQRMainThread();
  const data = imgData.data;
  if (enhanceContrast) {
    for (let p = 0; p < data.length; p += 4) {
      const gray = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
      const v = gray < 150 ? Math.max(0, gray * 0.5) : Math.min(255, 220 + (gray - 150) * 0.35);
      data[p] = data[p + 1] = data[p + 2] = v;
    }
  }
  const result = jsQR(data, imgData.width, imgData.height, {
    inversionAttempts: attemptBoth ? "attemptBoth" : "dontInvert",
  });
  return result && result.data ? [result.data] : [];
}

export async function decodeQRFromImageFile(file, canvas) {
  const det = ensureBarcodeDetector();
  const bitmap = await createImageBitmap(file);
  try {
    // Lớp 1: Native BarcodeDetector (tăng tốc phần cứng, không copy pixel qua canvas)
    if (det) {
      try {
        const codes = await det.detect(bitmap);
        if (codes && codes.length > 0 && codes[0].rawValue) {
          return codes.map((c) => c.rawValue).filter(Boolean);
        }
      } catch (_) {}
    }

    const w = bitmap.width;
    const h = bitmap.height;

    // Lớp 2 (Fast-path ảnh J&T Express 990x1833): cắt đúng vùng QR nửa trên ở 640px
    if (h > w * 1.25) {
      const sx = Math.round(w * 0.06);
      const sy = Math.round(h * 0.07);
      const sw = Math.round(w * 0.88);
      const sh = Math.round(h * 0.45);
      let fast = await decodeRegion(canvas, bitmap, sx, sy, sw, sh, 640, false, false);
      if (fast.length > 0) return fast;

      fast = await decodeRegion(canvas, bitmap, sx, sy, sw, sh, 960, true, true);
      if (fast.length > 0) return fast;

      fast = await decodeRegion(canvas, bitmap, 0, Math.round(h * 0.04), w, Math.round(h * 0.60), 1000, false, false);
      if (fast.length > 0) return fast;
    }

    // Lớp 3: Toàn ảnh độ phân giải cao
    const full = await decodeRegion(canvas, bitmap, 0, 0, w, h, 1280, false, false);
    if (full.length > 0) return full;

    // Lớp 4: Tăng tương phản toàn ảnh
    return await decodeRegion(canvas, bitmap, 0, 0, w, h, 1280, true, true);
  } finally {
    if (bitmap && typeof bitmap.close === "function") bitmap.close();
  }
}

export function createScratchCanvas() {
  if (typeof OffscreenCanvas !== "undefined") {
    return new OffscreenCanvas(1, 1);
  }
  return document.createElement("canvas");
}

export function releaseDecodeCanvas(canvas) {
  if (!canvas) return;
  canvas.width = 0;
  canvas.height = 0;
}

/* Đệ quy lấy toàn bộ file ảnh từ DataTransfer (hỗ trợ kéo thả cả thư mục trên desktop) */
export async function extractFilesFromDataTransfer(dataTransfer) {
  const items = Array.from(dataTransfer?.items || []);
  const files = [];

  const readEntry = (entry) =>
    new Promise((resolve) => {
      if (!entry) return resolve();
      if (entry.isFile) {
        entry.file(
          (file) => {
            files.push(file);
            resolve();
          },
          () => resolve()
        );
      } else if (entry.isDirectory) {
        const reader = entry.createReader();
        const readBatch = () => {
          reader.readEntries(
            async (entries) => {
              if (!entries || entries.length === 0) return resolve();
              for (const e of entries) await readEntry(e);
              readBatch();
            },
            () => resolve()
          );
        };
        readBatch();
      } else {
        resolve();
      }
    });

  const hasEntries = items.some((it) => typeof it.webkitGetAsEntry === "function");
  if (hasEntries) {
    for (const it of items) {
      const entry = it.webkitGetAsEntry && it.webkitGetAsEntry();
      if (entry) await readEntry(entry);
    }
    return files;
  }

  return Array.from(dataTransfer?.files || []);
}
