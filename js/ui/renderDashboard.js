/* Render Hero Wallet Card, Loop Control Panel, Failed Banner & Floating Active Bar */

import { getPaymentAppInfo } from "../config/constants.js";
import { state, getStats, getOrderedPending } from "../core/state.js";
import { $, formatDuration, formatVND } from "../core/utils.js";
import { icons } from "./icons.js";

export function renderDashboard() {
  const s = getStats();
  const orderedPending = getOrderedPending();

  // Wallet Hero Card (tối giản — ẩn hết số 0 thừa khi chưa có đơn)
  $("heroPendingAmount").textContent = formatVND(s.pendingAmount);

  const countPill = $("heroPendingCount");
  const speedEl = $("heroSpeedPill");
  const statsWrap = $("heroStatsWrap");

  if (s.totalCount === 0) {
    countPill.classList.add("hidden");
    speedEl.classList.add("hidden");
    statsWrap.classList.add("hidden");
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
  }

  // Nav live loop indicator
  const navStatus = $("navLoopStatus");
  if (navStatus) navStatus.classList.toggle("hidden", !state.meta.loopActive);

  // Tab bar badge (pending + issue count on Orders tab, issue count on Report tab)
  const issueBadge = $("tabReportBadge");
  if (issueBadge) {
    issueBadge.textContent = s.issueCount;
    issueBadge.classList.toggle("hidden", s.issueCount === 0);
  }
  const segIssueBadge = $("segIssueBadge");
  if (segIssueBadge) {
    segIssueBadge.textContent = s.issueCount;
    segIssueBadge.classList.toggle("zero", s.issueCount === 0);
  }

  // Nút quét lại nhanh thư mục đã nhớ
  const savedDirBar = $("savedDirBar");
  if (savedDirBar) {
    if (state.savedDirName) {
      $("savedDirNameText").textContent = state.savedDirName;
      savedDirBar.classList.remove("hidden");
    } else {
      savedDirBar.classList.add("hidden");
    }
  }

  // Failed uploaded files banner
  const failedBanner = $("failedFilesBanner");
  if (state.meta.failedFiles.length > 0) {
    $("failedFilesCount").textContent = state.meta.failedFiles.length;
    failedBanner.classList.remove("hidden");
  } else {
    failedBanner.classList.add("hidden");
  }

  // Loop panel
  const bankInfo = getPaymentAppInfo(state.meta.paymentApp);
  const loopCard = $("loopCard");
  const loopHint = $("loopHintText");
  if (orderedPending.length > 0) {
    loopCard.classList.remove("hidden");
    const btnStart = $("btnStartLoop");
    btnStart.innerHTML = `${icons.play(15)}<span>${
      state.meta.loopActive
        ? `Tiếp tục (${orderedPending.length} đơn)`
        : `Bắt đầu thanh toán (${orderedPending.length} đơn)`
    }</span>`;
    $("loopBankSelect").value = bankInfo.id;
    $("autoNextToggle").checked = Boolean(state.meta.autoNextEnabled);
    $("sortSelect").value = state.meta.sortMode;
    loopHint.classList.toggle("hidden", !state.meta.autoNextEnabled);
    loopHint.textContent = `Đang bật tự động chuyển đơn sau 3 giây khi quay lại từ ${bankInfo.shortName}.`;
  } else {
    loopCard.classList.add("hidden");
    loopHint.classList.add("hidden");
  }

  // Floating active bar (chỉ hiện trên tab Đơn COD khi còn đơn chờ)
  const floatBar = $("floatingLoopBar");
  const showFloat = orderedPending.length > 0 && state.ui.activeTab === "orders";
  if (showFloat) {
    const next = orderedPending[0];
    const nextIdx = state.items.findIndex((x) => x.id === next.id) + 1;
    $("floatLoopLabel").textContent = state.meta.loopActive
      ? `Vòng lặp · Còn ${orderedPending.length} đơn`
      : `Tiếp theo · ${orderedPending.length} đơn chờ`;
    $("floatLoopDetail").textContent = `#${nextIdx} · ${formatVND(next.amount)} · ${next.bankName}`;
    $("btnPayNext").textContent = `Mở ${bankInfo.shortName} →`;
    floatBar.classList.remove("hidden");
  } else {
    floatBar.classList.add("hidden");
  }
}
