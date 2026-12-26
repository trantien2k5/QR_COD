/* Render Tab 2 (Nhật ký), Tab 3 (Báo cáo đối soát với Ring Chart SVG), Tab 4 (Cài đặt & Bộ nhớ IndexedDB) */

import { state, getScanLogCounts, getStats } from "../core/state.js";
import { $, formatBytes, formatDuration, formatTime, formatVND, makeEl } from "../core/utils.js";

/* -------------------- Tab 2: Nhật ký nạp mã -------------------- */
export function renderScanLogView() {
  const lc = getScanLogCounts();
  const controlsWrap = $("logControlsWrap");
  const groupWrap = $("scanLogGroupWrap");
  const emptyWrap = $("scanLogEmpty");
  const container = $("scanLogList");
  const hint = $("logTruncateHint");

  // Khi chưa có lịch sử -> ẩn toàn bộ 4 ô 0, bộ lọc, tìm kiếm & nút rỗng
  if (state.scanLog.length === 0) {
    controlsWrap.classList.add("hidden");
    groupWrap.classList.add("hidden");
    hint.classList.add("hidden");
    emptyWrap.classList.remove("hidden");
    return;
  }

  controlsWrap.classList.remove("hidden");
  $("logStatTotal").textContent = lc.total;
  $("logStatAdded").textContent = lc.added;
  $("logStatDup").textContent = lc.duplicate;
  $("logStatFail").textContent = lc.failed;

  const q = state.ui.logSearchQuery.trim().toLowerCase();
  const entries = state.scanLog.filter((e) => {
    if (state.ui.currentLogFilter === "added" && e.outcome !== "added") return false;
    if (state.ui.currentLogFilter === "duplicate" && e.outcome !== "duplicate") return false;
    if (state.ui.currentLogFilter === "failed" && (e.outcome === "added" || e.outcome === "duplicate")) return false;
    if (!q) return true;
    return `${e.fileName} ${e.source} ${e.detail} ${e.rawSnippet}`.toLowerCase().includes(q);
  });

  container.innerHTML = "";

  if (entries.length === 0) {
    groupWrap.classList.add("hidden");
    hint.classList.add("hidden");
    emptyWrap.classList.remove("hidden");
    return;
  }

  groupWrap.classList.remove("hidden");
  emptyWrap.classList.add("hidden");

  const outcomeMap = {
    added: { cls: "green", label: "Mới" },
    duplicate: { cls: "orange", label: "Trùng" },
    unreadable: { cls: "red", label: "Không đọc được" },
    invalid: { cls: "red", label: "Mã lỗi" },
    error: { cls: "red", label: "Lỗi ảnh" },
  };

  // Hiển thị tối đa 300 dòng mới nhất để cuộn mượt
  const visible = entries.slice(0, 300);
  const frag = document.createDocumentFragment();
  for (const entry of visible) {
    const info = outcomeMap[entry.outcome] || outcomeMap.error;
    const row = makeEl("div", "log-item");
    const top = makeEl("div", "log-item-top");
    const badges = makeEl("div", "log-item-badges");
    badges.appendChild(makeEl("span", `ios-badge ${info.cls}`, info.label));
    if (entry.fileName && entry.fileName !== entry.source) {
      badges.appendChild(makeEl("span", "muted-sm text-truncate", entry.fileName));
    }
    top.append(badges, makeEl("span", "log-time", formatTime(entry.at)));
    row.appendChild(top);
    if (entry.detail) row.appendChild(makeEl("div", "log-detail", entry.detail));
    frag.appendChild(row);
  }
  container.appendChild(frag);

  if (entries.length > 300) {
    hint.textContent = `Đang hiển thị 300/${entries.length} dòng mới nhất. Khi xuất CSV sẽ xuất đủ toàn bộ.`;
    hint.classList.remove("hidden");
  } else {
    hint.classList.add("hidden");
  }
}

/* -------------------- Tab 3: Báo cáo đối soát ca -------------------- */
export function renderSummaryView() {
  const s = getStats();
  const total = s.totalCount;
  const processed = s.doneCount + s.issueCount;
  const pct = total > 0 ? Math.round((processed / total) * 100) : 0;

  const emptyEl = $("summaryEmpty");
  const contentWrap = $("summaryContentWrap");
  const hasFailed = state.meta.failedFiles.length > 0;

  if (total === 0) {
    emptyEl.classList.toggle("hidden", hasFailed);
    contentWrap.classList.add("hidden");
  } else {
    emptyEl.classList.add("hidden");
    contentWrap.classList.remove("hidden");

    // SVG Ring Chart — ẩn hẳn arc khi bằng 0 để KHÔNG bị chấm tròn thừa ở 12 giờ!
    const radius = 48;
    const circ = 2 * Math.PI * radius;
    const doneLen = (s.doneCount / total) * circ;
    const issueLen = (s.issueCount / total) * circ;

    const doneArc = $("ringDoneArc");
    const issueArc = $("ringIssueArc");
    if (s.doneCount > 0) {
      doneArc.style.display = "";
      doneArc.setAttribute("stroke-dasharray", `${doneLen} ${circ}`);
    } else {
      doneArc.style.display = "none";
    }
    if (s.issueCount > 0) {
      issueArc.style.display = "";
      issueArc.setAttribute("stroke-dasharray", `${issueLen} ${circ}`);
      issueArc.setAttribute("stroke-dashoffset", `${-doneLen}`);
    } else {
      issueArc.style.display = "none";
    }

    $("ringPctText").textContent = `${pct}%`;
    $("ringSubText").textContent = `${processed}/${total} đơn`;

    $("sumDoneText").textContent = formatVND(s.doneAmount);
    $("sumIssueText").textContent = formatVND(s.issueAmount);
    $("sumPendingText").textContent = formatVND(s.pendingAmount);
    $("sumTotalText").textContent = formatVND(s.totalAmount);

    const sessionInfo = $("summarySessionInfo");
    if (state.meta.loopStartedAt && state.meta.loopCompletedInSession > 0) {
      const elapsed = Date.now() - state.meta.loopStartedAt;
      const avgSec = Math.max(1, Math.round(elapsed / state.meta.loopCompletedInSession / 1000));
      sessionInfo.textContent = `Phiên này: ${state.meta.loopCompletedInSession} đơn · ~${avgSec}s/đơn · ${formatDuration(elapsed)}.`;
      sessionInfo.classList.remove("hidden");
    } else {
      sessionInfo.classList.add("hidden");
    }
  }

  // Issues list
  const issues = state.items.filter((it) => it.status === "issue");
  const issueSection = $("summaryIssuesSection");
  const issueList = $("summaryIssuesList");
  const retryAllBtn = $("btnRetryAllIssues");
  const actionGrid = $("summaryActionGrid");
  issueList.innerHTML = "";
  if (issues.length > 0) {
    issueSection.classList.remove("hidden");
    retryAllBtn.classList.remove("hidden");
    actionGrid.classList.add("has-two");
    for (const it of issues) {
      const idx = state.items.indexOf(it) + 1;
      const row = makeEl("div", "ios-row");
      const body = makeEl("div", "ios-row-body report-row-wrap");
      body.appendChild(makeEl("div", "ios-row-title semibold", `#${idx} · ${it.bankName}`));
      body.appendChild(
        makeEl(
          "div",
          "ios-row-subtitle",
          `${it.issueReason}${it.issueNote ? " — " + it.issueNote : ""}${it.sourceFile ? " · " + it.sourceFile : ""}`
        )
      );
      row.append(body, makeEl("div", "report-row-amt", formatVND(it.amount)));
      issueList.appendChild(row);
    }
  } else {
    issueSection.classList.add("hidden");
    retryAllBtn.classList.add("hidden");
    actionGrid.classList.remove("has-two");
  }

  // Failed files list
  const failedSection = $("summaryFailedSection");
  const failedList = $("summaryFailedList");
  failedList.innerHTML = "";
  if (hasFailed) {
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
}

/* -------------------- Tab 4: Cài đặt & Bộ nhớ -------------------- */
export function renderSettingsView() {
  const st = state.storage;
  $("storageEngineBadge").textContent = "Đã bảo vệ";
  $("storageEngineBadge").className = "ios-badge green";

  if (st.supported && st.quota > 0) {
    const pct = Math.min(100, (st.usage / st.quota) * 100);
    $("storageUsageText").textContent = `Đã dùng ${formatBytes(st.usage)} / ${formatBytes(st.quota)}`;
    $("storageBarFill").style.width = `${Math.max(1.5, pct)}%`;
  } else {
    $("storageUsageText").textContent = "Tự động mở rộng theo bộ nhớ máy";
    $("storageBarFill").style.width = "4%";
  }

  $("storageItemsCount").textContent = state.items.length;
  $("storageLogsCount").textContent = state.scanLog.length;
  $("storageFailedCount").textContent = state.meta.failedFiles.length;

  $("settingsAutoNext").checked = Boolean(state.meta.autoNextEnabled);
  $("settingsSortSelect").value = state.meta.sortMode;
  const bankSel = $("settingsBankSelect");
  if (bankSel) bankSel.value = state.meta.paymentApp || "bidv";

  document.querySelectorAll("[data-theme-pick]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.themePick === (state.meta.theme || "auto"));
  });
}
