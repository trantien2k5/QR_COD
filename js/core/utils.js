/* Tiện ích dùng chung: format tiền, ngày giờ, DOM, clipboard, âm thanh/rung, tải file */

let audioCtx = null;

export const $ = (id) => document.getElementById(id);

export function formatVND(amount) {
  return (Number(amount) || 0).toLocaleString("vi-VN") + " đ";
}

export function formatBytes(bytes) {
  const b = Number(bytes) || 0;
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  if (b < 1024 * 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(1)} MB`;
  return `${(b / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function formatDuration(ms) {
  const totalSec = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function formatTime(ts) {
  if (!ts) return "";
  return new Date(ts).toLocaleTimeString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function formatDateTime(ts) {
  if (!ts) return "";
  return new Date(ts).toLocaleString("vi-VN");
}

export function makeEl(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
}

export function makeHtmlEl(tag, className, html) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (html) node.innerHTML = html;
  return node;
}

export function feedbackBeep(isSuccess = true) {
  try {
    if (navigator.vibrate) navigator.vibrate(isSuccess ? 35 : [35, 35, 35]);
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === "suspended") audioCtx.resume();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = isSuccess ? "sine" : "triangle";
    osc.frequency.value = isSuccess ? 880 : 310;
    gain.gain.value = 0.06;
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + (isSuccess ? 0.08 : 0.13));
  } catch (_) {}
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(String(text));
    return true;
  } catch (_) {
    try {
      const ta = document.createElement("textarea");
      ta.value = String(text);
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
      return true;
    } catch (__) {
      return false;
    }
  }
}

export function downloadFile(content, filename, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1200);
}

export function csvEscape(v) {
  return `"${String(v ?? "").replace(/"/g, '""')}"`;
}

export function itemSignature(d) {
  return `${d.bin}|${d.account}|${d.amount}|${d.memo}`;
}

export function bankInitials(name) {
  const clean = String(name || "?")
    .replace(/[^a-zA-Z0-9\s]/g, "")
    .trim();
  if (!clean) return "QR";
  const words = clean.split(/\s+/);
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  return clean.slice(0, 3).toUpperCase();
}

export function getBankColor(bin, bankMap) {
  if (bankMap && bankMap[bin] && bankMap[bin].color) return bankMap[bin].color;
  // Deterministic refined palette fallback
  const palette = ["#007AFF", "#006B68", "#5856D6", "#AF52DE", "#34C759", "#FF9500", "#FF2D55", "#32ADE6"];
  let hash = 0;
  const s = String(bin || "");
  for (let i = 0; i < s.length; i++) hash = ((hash << 5) - hash) + s.charCodeAt(i);
  return palette[Math.abs(hash) % palette.length];
}
