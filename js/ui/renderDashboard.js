/* Render Single-Screen Dashboard: Dynamic Multi-Bank Hero Card, Smart Folder CTA, Auto Strip & Bottom Dock */

import { getPaymentAppInfo } from "../config/constants.js";
import { state, getStats, getOrderedPending } from "../core/state.js";
import { $, formatDuration, formatVND } from "../core/utils.js";
import { icons } from "./icons.js";

export function renderDashboard() {
  const s = getStats();
  const orderedPending = getOrderedPending();
  const app = getPaymentAppInfo(state.meta.paymentApp);

  // Header bank switcher pill
  const bankLabelEl = $("btnPickBankLabel");
  if (bankLabelEl) bankLabelEl.textContent = app.shortName;

  // Header status pill & CSV button
  const navStatus = $("navLoopStatus");
  if (navStatus) navStatus.classList.toggle("hidden", !state.meta.loopActive);
  const btnNavExport = $("btnNavExport");
  if (btnNavExport) btnNavExport.classList.toggle("hidden", s.totalCount === 0);

  // Hero Wallet Card (dynamic bank label)
  const heroBankLabel = $("heroBankLabel");
  if (heroBankLabel) heroBankLabel.textContent = `Cần nộp qua ${app.shortName}`;
  $("heroPendingAmount").textContent = formatVND(s.pendingAmount);

  const countPill = $("heroPendingCount");
  const speedEl = $("heroSpeedPill");
  const statsWrap = $("heroStatsWrap");
  const btnStart = $("btnStartLoop");

  if (s.totalCount === 0) {
    countPill.classList.add("hidden");
    speedEl.classList.add("hidden");
    statsWrap.classList.add("hidden");
    btnStart.classList.add("hidden");
  } else {
    statsWrap.classList.remove("hidden");
    countPill.textContent = `${s.pendingCount} chờ`;
    countPill.classList.toggle("hidden", s.pendingCount === 0);

    const processed = s.doneCount + s.issueCount;
    const pctDone = (s.doneCount / s.totalCount) * 100;
    const pctIssue = (s.issueCount / s.totalCount) * 100;
    $("heroProgressDone").style.width = `${pctDone}%`;
    $("heroProgressIssue").style.width = `${pctIssue}%`;
    $("heroProgressText").textContent = `${processed}/${s.totalCount} đã xử lý`;
    $("heroProgressPct").textContent = `${Math.round(pctDone + pctIssue)}%`;

    $("heroDoneVal").textContent = s.doneCount;
    $("heroIssueVal").textContent = s.issueCount;
    $("heroTotalVal").textContent = s.totalCount;

    if (state.meta.loopStartedAt && state.meta.loopCompletedInSession > 0 && s.pendingCount > 0) {
      const avgMs = (Date.now() - state.meta.loopStartedAt) / state.meta.loopCompletedInSession;
      const etaMs = avgMs * s.pendingCount;
      speedEl.textContent = `Còn ~${formatDuration(etaMs)}`;
      speedEl.classList.remove("hidden");
    } else if (state.meta.loopActive) {
      speedEl.textContent = "Đang chạy";
      speedEl.classList.remove("hidden");
    } else {
      speedEl.classList.add("hidden");
    }

    if (orderedPending.length > 0) {
      btnStart.classList.remove("hidden");
      btnStart.innerHTML = `${icons.play(15)}<span>${
        state.meta.loopActive
          ? `Tiếp tục (${app.shortName}) · ${orderedPending.length} đơn`
          : `Bắt đầu chuyển (${app.shortName}) · ${orderedPending.length} đơn`
      }</span>`;
    } else {
      btnStart.classList.add("hidden");
    }
  }

  // Smart Folder Import Button (1-tap rescan if remembered)
  const folderLabel = $("smartFolderLabel");
  const btnChangeFolder = $("btnChangeFolder");
  if (state.savedDirName) {
    const shortName = state.savedDirName.length > 14 ? `${state.savedDirName.slice(0, 12)}…` : state.savedDirName;
    folderLabel.textContent = `Quét "${shortName}"`;
    btnChangeFolder.classList.remove("hidden");
  } else {
    folderLabel.textContent = "Chọn kho ảnh";
    btnChangeFolder.classList.add("hidden");
  }

  // 1-row Auto Strip
  const autoStrip = $("autoStrip");
  if (orderedPending.length > 0) {
    autoStrip.classList.remove("hidden");
    $("autoNextToggle").checked = Boolean(state.meta.autoNextEnabled);
    $("sortSelect").value = state.meta.sortMode;
  } else {
    autoStrip.classList.add("hidden");
  }

  // Filter badges
  const setBadge = (id, count) => {
    const el = $(id);
    if (!el) return;
    el.textContent = count;
    el.classList.toggle("zero", count === 0);
  };
  setBadge("segPendingBadge", s.pendingCount);
  setBadge("segIssueBadge", s.issueCount);
  setBadge("segDoneBadge", s.doneCount);

  // Failed files banner
  const failedBanner = $("failedFilesBanner");
  if (state.meta.failedFiles.length > 0) {
    $("failedFilesCount").textContent = state.meta.failedFiles.length;
    failedBanner.classList.remove("hidden");
  } else {
    failedBanner.classList.add("hidden");
  }

  // Bottom sticky dock (1-hand thumb operation)
  const floatBar = $("floatingLoopBar");
  if (orderedPending.length > 0) {
    const next = orderedPending[0];
    const nextIdx = state.items.findIndex((x) => x.id === next.id) + 1;
    $("floatLoopLabel").textContent = state.meta.loopActive
      ? `Tự động · Còn ${orderedPending.length}`
      : `Kế tiếp · Còn ${orderedPending.length}`;
    $("floatLoopDetail").textContent = `#${nextIdx} · ${formatVND(next.amount)} · ${next.bankName}`;
    $("btnPayNext").textContent = `Mở ${app.shortName} →`;
    floatBar.classList.remove("hidden");
  } else {
    floatBar.classList.add("hidden");
  }
}
