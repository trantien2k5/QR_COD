/* Controller cho iOS Modal Sheets (animation mượt, swipe-down đóng sheet) & Action Sheet */

import { $, makeEl } from "../core/utils.js";

export function openSheet(modalEl) {
  if (!modalEl) return;
  modalEl.classList.remove("is-closing");
  modalEl.classList.remove("hidden");
  const sheet = modalEl.querySelector(".ios-sheet");
  if (sheet) sheet.style.transform = "";
}

export function closeSheet(modalEl, onClosed) {
  if (!modalEl || modalEl.classList.contains("hidden")) return;
  modalEl.classList.add("is-closing");
  setTimeout(() => {
    modalEl.classList.add("hidden");
    modalEl.classList.remove("is-closing");
    const sheet = modalEl.querySelector(".ios-sheet");
    if (sheet) sheet.style.transform = "";
    if (typeof onClosed === "function") onClosed();
  }, 220);
}

export function enableSwipeToDismiss(modalEl, onDismiss) {
  if (!modalEl) return;
  const sheet = modalEl.querySelector(".ios-sheet");
  const grabber = modalEl.querySelector(".ios-sheet-grabber");
  const header = modalEl.querySelector(".ios-sheet-header");
  if (!sheet) return;

  let startY = 0;
  let currentY = 0;
  let dragging = false;
  let dragRaf = null;

  const applyDragTransform = () => {
    dragRaf = null;
    if (!dragging) return;
    sheet.style.transform = `translate3d(0, ${currentY}px, 0)`;
  };

  const onTouchStart = (e) => {
    if (e.touches.length !== 1) return;
    dragging = true;
    startY = e.touches[0].clientY;
    currentY = 0;
    sheet.style.transition = "none";
  };

  const onTouchMove = (e) => {
    if (!dragging) return;
    const dy = e.touches[0].clientY - startY;
    if (dy > 0) {
      currentY = dy;
      if (!dragRaf) dragRaf = requestAnimationFrame(applyDragTransform);
    }
  };

  const onTouchEnd = () => {
    if (!dragging) return;
    dragging = false;
    if (dragRaf) {
      cancelAnimationFrame(dragRaf);
      dragRaf = null;
    }
    sheet.style.transition = "";
    if (currentY > 110) {
      closeSheet(modalEl, onDismiss);
    } else {
      sheet.style.transform = "";
    }
    currentY = 0;
  };

  [grabber, header].forEach((zone) => {
    if (!zone) return;
    zone.addEventListener("touchstart", onTouchStart, { passive: true });
    zone.addEventListener("touchmove", onTouchMove, { passive: true });
    zone.addEventListener("touchend", onTouchEnd);
    zone.addEventListener("touchcancel", onTouchEnd);
  });
}

/* Genuine iOS Action Sheet thay thế confirm() của trình duyệt */
export function showActionSheet({ title, message, actions }) {
  return new Promise((resolve) => {
    const backdrop = $("actionSheet");
    const group = $("actionSheetGroup");
    const cancelBtn = $("actionSheetCancel");
    if (!backdrop || !group || !cancelBtn) {
      resolve(null);
      return;
    }

    group.innerHTML = "";
    if (title || message) {
      const hdr = makeEl("div", "ios-action-header");
      if (title) hdr.appendChild(makeEl("div", "ios-action-title", title));
      if (message) hdr.appendChild(makeEl("div", "ios-action-message", message));
      group.appendChild(hdr);
    }

    const done = (value) => {
      backdrop.classList.add("hidden");
      resolve(value);
    };

    for (const act of actions || []) {
      const btn = makeEl(
        "button",
        `ios-action-btn${act.destructive ? " destructive" : ""}`,
        act.label
      );
      btn.type = "button";
      btn.addEventListener("click", () => done(act.value));
      group.appendChild(btn);
    }

    cancelBtn.onclick = () => done(null);
    backdrop.onclick = (e) => {
      if (e.target === backdrop) done(null);
    };
    backdrop.classList.remove("hidden");
  });
}

/* Sliding indicator cho iOS Segmented Control */
export function updateSegmentedIndicator(container) {
  if (!container) return;
  const indicator = container.querySelector(".ios-seg-indicator");
  const buttons = Array.from(container.querySelectorAll(".ios-seg-btn"));
  const activeIdx = buttons.findIndex((b) => b.classList.contains("active"));
  if (!indicator || activeIdx < 0 || buttons.length === 0) return;

  const activeBtn = buttons[activeIdx];
  const width = activeBtn.offsetWidth;
  if (width === 0) return;
  indicator.style.width = `${width}px`;
  indicator.style.transform = `translateX(${activeBtn.offsetLeft - 2.5}px)`;
}

export function refreshAllSegmentedIndicators() {
  document.querySelectorAll(".ios-segmented").forEach(updateSegmentedIndicator);
}
