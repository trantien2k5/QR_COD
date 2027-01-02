/* iOS Dynamic-style floating banner / toast với nút hành động linh hoạt (Hoàn tác / Chạy ngay) */

import { $ } from "../core/utils.js";

let toastTimer = null;
let lastAction = null;

export function initToast() {
  const actionBtn = $("toastUndo");
  if (!actionBtn) return;
  actionBtn.addEventListener("click", () => {
    if (typeof lastAction === "function") {
      const fn = lastAction;
      lastAction = null;
      hideToast();
      fn();
    }
  });
}

export function showToast(msg, actionFn = null, actionLabel = "Hoàn tác") {
  const toast = $("toast");
  const textEl = $("toastText");
  const actionBtn = $("toastUndo");
  if (!toast || !textEl || !actionBtn) return;

  textEl.textContent = msg;
  lastAction = actionFn;
  actionBtn.textContent = actionLabel;
  actionBtn.classList.toggle("hidden", typeof actionFn !== "function");
  toast.classList.remove("hidden");

  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    hideToast();
    lastAction = null;
  }, actionFn ? 5200 : 2600);
}

export function hideToast() {
  const toast = $("toast");
  if (toast) toast.classList.add("hidden");
}
