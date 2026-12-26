/* iOS Dynamic-style floating banner / toast với nút Hoàn tác */

import { $ } from "../core/utils.js";

let toastTimer = null;
let lastUndo = null;

export function initToast() {
  const undoBtn = $("toastUndo");
  if (!undoBtn) return;
  undoBtn.addEventListener("click", () => {
    if (typeof lastUndo === "function") {
      const fn = lastUndo;
      lastUndo = null;
      hideToast();
      fn();
    }
  });
}

export function showToast(msg, undoFn = null) {
  const toast = $("toast");
  const textEl = $("toastText");
  const undoBtn = $("toastUndo");
  if (!toast || !textEl || !undoBtn) return;

  textEl.textContent = msg;
  lastUndo = undoFn;
  undoBtn.classList.toggle("hidden", typeof undoFn !== "function");
  toast.classList.remove("hidden");

  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    hideToast();
    lastUndo = null;
  }, undoFn ? 4800 : 2800);
}

export function hideToast() {
  const toast = $("toast");
  if (toast) toast.classList.add("hidden");
}
