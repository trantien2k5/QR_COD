/* Render nội dung gọn trong Settings & Report Sheet (đa ngân hàng + tải APK) */

import { APK_VERSION, PAYMENT_APPS, getPaymentAppInfo } from "../config/constants.js";
import { state, getStats } from "../core/state.js";
import { $, bankInitials, formatBytes, formatDuration, formatVND, makeEl } from "../core/utils.js";

export function renderSettingsSheet() {
  const s = getStats();
  const app = getPaymentAppInfo(state.meta.paymentApp);

  $("sumDoneText").textContent = formatVND(s.doneAmount);
  $("sumIssueText").textContent = formatVND(s.issueAmount);
  $("sumPendingText").textContent = formatVND(s.pendingAmount);
  $("sumTotalText").textContent = formatVND(s.totalAmount);

  const sessionInfo = $("summarySessionInfo");
  if (state.meta.loopStartedAt && state.meta.loopCompletedInSession > 0) {
    const elapsed = Date.now() - state.meta.loopStartedAt;
    const avgSec = Math.max(1, Math.round(elapsed / state.meta.loopCompletedInSession / 1000));
    sessionInfo.textContent = `Phiên này: ${state.meta.loopCompletedInSession} đơn · ~${avgSec}s/đơn · ${formatDuration(elapsed)}`;
    sessionInfo.classList.remove("hidden");
  } else {
    sessionInfo.classList.add("hidden");
  }

  // APK subtitle
  const apkSub = $("settingsApkSubtitle");
  if (apkSub) apkSub.textContent = `QR COD v${APK_VERSION} · Đầy đủ ${PAYMENT_APPS.length} ngân hàng`;

  // Current selected bank row
  const bankDot = $("settingsBankDot");
  if (bankDot) {
    bankDot.textContent = bankInitials(app.shortName);
    bankDot.style.background = app.color || "#006B68";
  }
  const bankName = $("settingsBankName");
  if (bankName) {
    bankName.textContent = `${app.name} · ${app.autofill ? "Tự điền" : "Mở app"}`;
  }
  const autoOpenTitle = $("settingsAutoOpenTitle");
  if (autoOpenTitle) autoOpenTitle.textContent = `Tự mở ${app.shortName} khi chuyển đơn`;

  // Failed files
  const failedSection = $("summaryFailedSection");
  const failedList = $("summaryFailedList");
  failedList.innerHTML = "";
  if (state.meta.failedFiles.length > 0) {
    failedSection.classList.remove("hidden");
    for (const f of state.meta.failedFiles) {
      const row = makeEl("div", "ios-row");
      const body = makeEl("div", "ios-row-body");
      body.appendChild(makeEl("div", "ios-row-title semibold text-truncate", f.name));
      const tries = f.attempts > 1 ? ` · thử ${f.attempts} lần` : "";
      body.appendChild(makeEl("div", "ios-row-subtitle", `${f.reason}${tries}`));
      row.appendChild(body);
      failedList.appendChild(row);
    }
  } else {
    failedSection.classList.add("hidden");
  }

  // Automation toggles & sort
  $("settingsAutoNext").checked = Boolean(state.meta.autoNextEnabled);
  $("settingsAutoOpen").checked = state.meta.autoOpenBank !== false;
  $("settingsSortSelect").value = state.meta.sortMode;

  // Theme segmented
  document.querySelectorAll("[data-theme-pick]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.themePick === (state.meta.theme || "auto"));
  });

  // Storage summary
  const st = state.storage;
  if (st.supported && st.quota > 0) {
    $("storageUsageText").textContent = `${formatBytes(st.usage)} / ${formatBytes(st.quota)}`;
  } else {
    $("storageUsageText").textContent = "Lưu cục bộ (IndexedDB)";
  }
  $("storageMetaSummary").textContent = `${state.items.length} đơn · ${state.scanLog.length} log`;

  // Remembered folder row
  const forgetBtn = $("btnForgetSavedDir");
  if (state.savedDirName) {
    forgetBtn.classList.remove("hidden");
    $("savedDirSettingName").textContent = state.savedDirName;
  } else {
    forgetBtn.classList.add("hidden");
  }
}
