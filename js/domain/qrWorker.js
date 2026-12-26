/* Web Worker giải mã QR ngoài luồng giao diện (main thread luôn mượt 60fps) */

const JSQR_CDN = "https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.min.js";
let loaded = false;

function ensureJsQR() {
  if (loaded && self.jsQR) return;
  importScripts(JSQR_CDN);
  loaded = Boolean(self.jsQR);
}

self.onmessage = (event) => {
  const { id, buffer, width, height, enhanceContrast, attemptBoth } = event.data;
  try {
    ensureJsQR();
    const data = new Uint8ClampedArray(buffer);
    if (enhanceContrast) {
      for (let p = 0; p < data.length; p += 4) {
        const gray = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
        const v = gray < 150 ? Math.max(0, gray * 0.5) : Math.min(255, 220 + (gray - 150) * 0.35);
        data[p] = data[p + 1] = data[p + 2] = v;
      }
    }
    const result = self.jsQR(data, width, height, {
      inversionAttempts: attemptBoth ? "attemptBoth" : "dontInvert",
    });
    self.postMessage({ id, ok: true, data: result && result.data ? [result.data] : [] });
  } catch (err) {
    self.postMessage({ id, ok: false, error: err && err.message ? err.message : "Worker decode failed" });
  }
};
