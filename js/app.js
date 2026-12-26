/* Main Entry Point — QR COD -> BIDV v3 (iOS 18 UI · IndexedDB · Image Upload Only) */

import { PAYMENT_APPS, getPaymentAppInfo } from "./config/constants.js";
import {
  saveDirHandle,
  loadDirHandle,
  consumeSharedFilesFromCache,
  pruneScanLogToLimit,
  MAX_SCAN_LOG_KEEP,
} from "./core/db.js";
import {
  state,
  loadInitialState,
  reloadStateFromDB,
  refreshStorageEstimate,
  optimizeBrowserMemory,
  saveMeta,
  saveItem,
  saveItems,
  deleteItemsByIds,
  deleteSingleItem,
  restoreDeletedItem,
  addScanLogEntry,
  buildScanLogRecord,
  flushBatchToDB,
  clearScanLog,
  resetAllData,
  isDuplicateFast,
  registerDedupeKey,
  hasImportedFile,
  markFileImported,
  recordFailedFile,
  getOrderedPending,
} from "./core/state.js";
import { $, feedbackBeep, formatVND } from "./core/utils.js";
import { syncWakeLock } from "./core/wakeLock.js";
import { parseVietQR, buildBidvDeeplink, refreshBanksIfOnline } from "./domain/vietqr.js";
import {
  decodeQRFromImageFile,
  extractFilesFromDataTransfer,
  releaseDecodeCanvas,
} from "./domain/qrDecoder.js";
import { exportOrdersCSV, exportScanLogCSV, backupJSON, restoreJSONFile } from "./domain/exporter.js";
import { icons } from "./ui/icons.js";
import { initToast, showToast } from "./ui/toast.js";
import {
  openSheet,
  closeSheet,
  enableSwipeToDismiss,
  showActionSheet,
  refreshAllSegmentedIndicators,
} from "./ui/sheets.js";
import { renderDashboard } from "./ui/renderDashboard.js";
import { renderOrders } from "./ui/renderOrders.js";
import { renderScanLogView, renderSummaryView, renderSettingsView } from "./ui/renderViews.js";
import {
  openDetailSheet,
  openIssueSheet,
  renderConfirmReturnSheet,
  openStorageInspectorSheet,
} from "./ui/renderModals.js";

let confirmDebounceTimer = null;
let autoNextRaf = null;
let launchTimer = null;
let launchHideTimer = null;
let dragCounter = 0;
let cancelImportRequested = false;
let isImporting = false;
let syncReloading = false;
const syncChannel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("qr_cod_bidv_sync") : null;

function notifyOtherTabs() {
  try {
    if (syncChannel) syncChannel.postMessage({ type: "sync", at: Date.now() });
  } catch (_) {}
}

async function syncFromDBIfIdle() {
  if (isImporting || syncReloading) return;
  syncReloading = true;
  try {
    await reloadStateFromDB();
    applyTheme(state.meta.theme);
    renderAll();
  } catch (_) {
  } finally {
    syncReloading = false;
  }
}

function resetConfirmSheetMode() {
  $("confirmMainContent").classList.remove("hidden");
  $("confirmSheetActions").classList.remove("hidden");
  $("confirmLaunchingState").classList.add("hidden");
}

function hideLaunchingOverlay() {
  if (launchTimer) {
    clearTimeout(launchTimer);
    launchTimer = null;
  }
  if (launchHideTimer) {
    clearTimeout(launchHideTimer);
    launchHideTimer = null;
  }
  resetConfirmSheetMode();
}

function showLaunchingInSheet({ title, detail, sub }) {
  const bankInfo = getPaymentAppInfo(state.meta.paymentApp);
  if (launchTimer) {
    clearTimeout(launchTimer);
    launchTimer = null;
  }
  if (launchHideTimer) {
    clearTimeout(launchHideTimer);
    launchHideTimer = null;
  }
  $("confirmHeading").textContent = title || `Đang mở ${bankInfo.shortName}`;
  $("confirmMeta").textContent = sub || `Chuyển sang ${bankInfo.name}…`;
  $("launchingTitle").textContent = title || `Đang mở ${bankInfo.shortName}`;
  $("launchingDetail").textContent = detail || "";
  $("launchingSub").textContent = sub || `Đang chuyển sang ${bankInfo.name}…`;

  $("confirmMainContent").classList.add("hidden");
  $("confirmSheetActions").classList.add("hidden");
  $("confirmLaunchingState").classList.remove("hidden");

  openSheet($("confirmReturnModal"));
  // Tự reset nếu người dùng bấm hủy mở app trên hệ điều hành
  launchHideTimer = setTimeout(() => {
    launchHideTimer = null;
    resetConfirmSheetMode();
    showConfirmReturnIfNeeded();
  }, 4500);
}

/* -------------------- Inject Crisp SVG Icons -------------------- */
function mountIcons() {
  const map = {
    iconNavAdd: icons.plus(19),
    iconFolderHero: icons.folder(20),
    iconSavedDir: icons.folder(17),
    iconSavedDirChevron: icons.chevronRight(16),
    iconUploadHero: icons.uploadPhoto(18),
    iconPasteBtn: icons.paste(18),
    iconSetInspect: icons.database(16),
    iconSetOptimize: icons.bolt(16),
    chevInspect: icons.chevronRight(15),
    btnCloseStorageInspector: icons.close(14),
    iconFailedBanner: icons.warning(18),
    iconFailedChevron: icons.chevronRight(16),
    iconSortChevron: icons.chevronDown(14),
    iconSearchOrders: icons.search(16),
    iconSearchLog: icons.search(16),
    btnClearSearch: icons.close(10),
    btnClearLogSearch: icons.close(10),
    iconEmptyQr: icons.qr(30),
    iconEmptyLog: icons.tabLog(28),
    iconEmptyReport: icons.tabReport(28),
    iconTabOrders: icons.tabOrders(23),
    iconTabLog: icons.tabLog(23),
    iconTabReport: icons.tabReport(23),
    iconTabSettings: icons.tabSettings(23),
    iconSetBank: icons.bank(16),
    iconSetBankChevron: icons.chevronDown(14),
    iconLoopBankChevron: icons.chevronDown(14),
    iconConfirmBankChevron: icons.chevronDown(13),
    iconSetBolt: icons.bolt(16),
    iconSetSort: icons.refresh(16),
    iconSetSortChevron: icons.chevronDown(14),
    iconSetCsv: icons.fileText(16),
    iconSetLogCsv: icons.tabLog(16),
    iconSetBackup: icons.download(16),
    iconSetRestore: icons.upload(16),
    iconSetClearFail: icons.warning(16),
    iconSetClearDone: icons.checkCircle(16),
    iconSetClearAll: icons.trash(16),
    chev1: icons.chevronRight(15),
    chev2: icons.chevronRight(15),
    chev3: icons.chevronRight(15),
    chev4: icons.chevronRight(15),
    btnClosePaste: icons.close(14),
    btnCloseDetail: icons.close(14),
    btnCloseIssueModal: icons.close(14),
    iconDropOverlay: icons.uploadPhoto(30),
  };
  for (const [id, svg] of Object.entries(map)) {
    const node = $(id);
    if (node) node.innerHTML = svg;
  }
}

function populateBankSelects() {
  const autoFillApps = PAYMENT_APPS.filter((a) => a.autofill);
  const otherApps = PAYMENT_APPS.filter((a) => !a.autofill);
  const selectIds = ["loopBankSelect", "settingsBankSelect", "confirmBankSelect"];

  for (const id of selectIds) {
    const sel = $(id);
    if (!sel) continue;
    sel.innerHTML = "";

    const grpAuto = document.createElement("optgroup");
    grpAuto.label = "Tự điền thông tin";
    for (const app of autoFillApps) {
      const opt = document.createElement("option");
      opt.value = app.id;
      opt.textContent = id === "confirmBankSelect" ? app.shortName : `${app.shortName} · tự điền`;
      grpAuto.appendChild(opt);
    }

    const grpOther = document.createElement("optgroup");
    grpOther.label = "Ngân hàng khác";
    for (const app of otherApps) {
      const opt = document.createElement("option");
      opt.value = app.id;
      opt.textContent = app.shortName;
      grpOther.appendChild(opt);
    }

    sel.append(grpAuto, grpOther);
    sel.value = state.meta.paymentApp || "bidv";
  }
}

/* -------------------- Theme (Auto / Light / Dark) -------------------- */
function applyTheme(theme) {
  const mode = theme || "auto";
  if (mode === "light" || mode === "dark") {
    document.documentElement.setAttribute("data-theme", mode);
  } else {
    document.documentElement.removeAttribute("data-theme");
  }

  const isDark =
    mode === "dark" ||
    (mode === "auto" && window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
  const metaColor = $("metaThemeColor");
  if (metaColor) metaColor.setAttribute("content", isDark ? "#000000" : "#f2f2f7");
  document
    .querySelector('meta[name="apple-mobile-web-app-status-bar-style"]')
    ?.setAttribute("content", isDark ? "black-translucent" : "default");
}

/* -------------------- Full Render -------------------- */
function renderOrdersOnly() {
  renderOrders({
    onOpenBidv: openBidvForItem,
    onOpenDetail: openDetailSheet,
    onSetStatus: setItemStatus,
    onOpenIssue: openIssueSheet,
    onConfirmUndoDone: confirmUndoDone,
    onDeleteItem: handleDeleteSingleItem,
  });
}

function renderAll() {
  renderDashboard();
  renderOrdersOnly();
  renderScanLogView();
  renderSummaryView();
  renderSettingsView();

  requestAnimationFrame(refreshAllSegmentedIndicators);
}

/* -------------------- Tab Navigation -------------------- */
function switchTab(tabName) {
  state.ui.activeTab = tabName;
  document.querySelectorAll(".ios-tab").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tab === tabName);
  });
  document.querySelectorAll(".tab-view").forEach((sec) => {
    sec.classList.toggle("active", sec.id === `view-${tabName}`);
  });

  const activeView = $(`view-${tabName}`);
  const title = (activeView && activeView.dataset.title) || "Đơn COD";
  $("navInlineTitle").textContent = title;
  $("btnNavExport").classList.toggle("hidden", tabName !== "summary" && tabName !== "orders");

  if (tabName === "settings") {
    refreshStorageEstimate().then(() => renderSettingsView());
  }

  renderDashboard();
  window.scrollTo({ top: 0, behavior: "instant" });
  requestAnimationFrame(refreshAllSegmentedIndicators);
}

/* -------------------- Add Raw QR (O(1) Dedupe — bỏ qua trùng hẳn) -------------------- */
async function addRawQR(raw, sourceFile = "", sourceType = "Ảnh") {
  const parsed = parseVietQR(raw, sourceFile);
  if (!parsed.ok) {
    await addScanLogEntry({
      source: sourceType,
      fileName: sourceFile,
      outcome: "invalid",
      detail: parsed.error,
      rawSnippet: raw,
    });
    return { status: "invalid", message: parsed.error };
  }

  if (isDuplicateFast(parsed.data)) {
    return { status: "duplicate" };
  }

  state.items.push(parsed.data);
  registerDedupeKey(parsed.data);
  await saveItem(parsed.data);

  const newIdx = state.items.length;
  await addScanLogEntry({
    source: sourceType,
    fileName: sourceFile,
    outcome: "added",
    detail: `Đơn #${newIdx} · ${parsed.data.bankName} · ${formatVND(parsed.data.amount)}`,
    linkedItemId: parsed.data.id,
  });
  return { status: "added", item: parsed.data, index: newIdx };
}

/* -------------------- Batch Import: O(1) dedupe + Web Worker + Batched IndexedDB (60fps) -------------------- */
async function handleImageFiles(files) {
  if (isImporting) {
    showToast("Đang xử lý đợt ảnh trước, vui lòng chờ hoặc bấm Dừng.");
    return;
  }
  const list = Array.from(files || []).filter(
    (f) => f && (f.type.startsWith("image/") || /\.(jpe?g|png|webp|bmp|gif|heic|heif)$/i.test(f.name))
  );
  if (list.length === 0) {
    showToast("Không tìm thấy file ảnh nào trong lựa chọn.");
    return;
  }

  isImporting = true;
  cancelImportRequested = false;
  if (state.ui.activeTab !== "orders") switchTab("orders");

  const progressCard = $("importProgress");
  const progressText = $("importProgressText");
  const progressPct = $("importProgressPct");
  const progressFill = $("importProgressFill");
  const canvas = $("decodeCanvas");

  progressCard.classList.remove("hidden");
  progressFill.style.transform = "scaleX(0)";
  progressPct.textContent = "0%";

  let added = 0;
  let dups = 0;
  let failed = 0;
  let doneCount = 0;
  let lastPaint = 0;
  let newItemsBuf = [];
  let newLogsBuf = [];

  const paintProgress = (force = false, name = "") => {
    const now = performance.now();
    if (!force && now - lastPaint < 90) return;
    lastPaint = now;
    const ratio = list.length > 0 ? doneCount / list.length : 0;
    progressFill.style.transform = `scaleX(${Math.min(1, ratio).toFixed(4)})`;
    progressPct.textContent = `${Math.round(ratio * 100)}%`;
    progressText.textContent = name
      ? `${doneCount}/${list.length} · ${added} mới · ${dups} bỏ qua · ${failed} lỗi`
      : `Đang hoàn tất… ${added} mới · ${dups} bỏ qua · ${failed} lỗi`;
  };

  const flushBuffers = async () => {
    if (newItemsBuf.length === 0 && newLogsBuf.length === 0) return;
    const itemsChunk = newItemsBuf;
    const logsChunk = newLogsBuf;
    newItemsBuf = [];
    newLogsBuf = [];
    await flushBatchToDB(itemsChunk, logsChunk);
    renderDashboard();
  };

  let sliceStart = performance.now();

  for (let i = 0; i < list.length; i++) {
    if (cancelImportRequested) break;
    const f = list[i];
    doneCount = i + 1;

    // Skip tức thì file đã nạp (0.01ms, không cần decode ảnh!)
    if (hasImportedFile(f)) {
      dups++;
      paintProgress(false, f.name);
      continue;
    }

    try {
      const rawList = await decodeQRFromImageFile(f, canvas);
      if (rawList.length === 0) {
        failed++;
        recordFailedFile(f.name, "Không thấy mã QR");
        const logRec = buildScanLogRecord({
          source: "Ảnh",
          fileName: f.name,
          outcome: "unreadable",
          detail: "Không đọc được mã QR trong ảnh",
        });
        state.scanLog.unshift(logRec);
        newLogsBuf.push(logRec);
      } else {
        let anyOk = false;
        let lastErr = "Mã không hợp lệ";
        for (const raw of rawList) {
          const parsed = parseVietQR(raw, f.name);
          if (!parsed.ok) {
            lastErr = parsed.error;
            continue;
          }
          // O(1) duplicate check: bỏ qua hẳn, không ghi trùng vào danh sách/DB
          if (isDuplicateFast(parsed.data)) {
            dups++;
            markFileImported(f, "dup");
            anyOk = true;
            continue;
          }
          state.items.push(parsed.data);
          registerDedupeKey(parsed.data);
          markFileImported(f, parsed.data.id);
          newItemsBuf.push(parsed.data);
          const newIdx = state.items.length;
          const logRec = buildScanLogRecord({
            source: "Ảnh",
            fileName: f.name,
            outcome: "added",
            detail: `Đơn #${newIdx} · ${parsed.data.bankName} · ${formatVND(parsed.data.amount)}`,
            linkedItemId: parsed.data.id,
          });
          state.scanLog.unshift(logRec);
          newLogsBuf.push(logRec);
          added++;
          anyOk = true;
        }
        if (!anyOk) {
          failed++;
          recordFailedFile(f.name, lastErr);
          const logRec = buildScanLogRecord({
            source: "Ảnh",
            fileName: f.name,
            outcome: "invalid",
            detail: lastErr,
          });
          state.scanLog.unshift(logRec);
          newLogsBuf.push(logRec);
        }
      }
    } catch (_) {
      failed++;
      recordFailedFile(f.name, "Lỗi mở ảnh");
      const logRec = buildScanLogRecord({
        source: "Ảnh",
        fileName: f.name,
        outcome: "error",
        detail: "Không mở được file ảnh",
      });
      state.scanLog.unshift(logRec);
      newLogsBuf.push(logRec);
    }

    // Batch flush mỗi 25 bản ghi mới -> nhanh gấp 10-30 lần ghi từng cái
    if (newItemsBuf.length + newLogsBuf.length >= 25) {
      await flushBuffers();
    }

    paintProgress(false, f.name);
    // Nhường luồng khi công việc chạm ~6ms (nằm gọn trong ngân sách 8.33ms của màn hình 120Hz)
    if (performance.now() - sliceStart >= 6) {
      await new Promise((r) => requestAnimationFrame(r));
      sliceStart = performance.now();
    }
  }

  paintProgress(true, "");
  await flushBuffers();
  // Tự cắt log quá 5.000 dòng để chống tràn bộ nhớ trình duyệt
  if (state.scanLog.length > MAX_SCAN_LOG_KEEP) {
    await pruneScanLogToLimit(MAX_SCAN_LOG_KEEP);
    state.scanLog.length = MAX_SCAN_LOG_KEEP;
  }
  await saveMeta();
  await refreshStorageEstimate();
  // Giải phóng RAM của canvas giải mã ngay sau khi xong lô ảnh
  releaseDecodeCanvas(canvas);
  notifyOtherTabs();
  renderAll();

  $("imageInput").value = "";
  $("imageInputNav").value = "";
  const folderEl = $("folderInput");
  if (folderEl) folderEl.value = "";

  const wasCancelled = cancelImportRequested;
  cancelImportRequested = false;
  isImporting = false;

  setTimeout(() => {
    progressCard.classList.add("hidden");
    progressFill.style.transform = "scaleX(0)";
  }, 550);

  feedbackBeep(added > 0);
  const summary = `${added} mới · ${dups} trùng (bỏ qua) · ${failed} lỗi`;
  showToast(wasCancelled ? `Đã dừng (${doneCount}/${list.length}): ${summary}` : `Xong ${list.length} ảnh: ${summary}`);
}

/* -------------------- Nhớ thư mục QR 1 chạm (File System Access API) -------------------- */
async function readImagesFromDirHandle(dirHandle) {
  const files = [];
  const walk = async (handle) => {
    for await (const entry of handle.values()) {
      if (entry.kind === "file") {
        const f = await entry.getFile();
        if (f && (f.type.startsWith("image/") || /\.(jpe?g|png|webp|bmp|gif|heic|heif)$/i.test(f.name))) {
          files.push(f);
        }
      } else if (entry.kind === "directory") {
        await walk(entry);
      }
    }
  };
  await walk(dirHandle);
  return files;
}

async function pickAndRememberFolder() {
  if (typeof window.showDirectoryPicker === "function") {
    try {
      const handle = await window.showDirectoryPicker({ mode: "read" });
      await saveDirHandle(handle);
      state.savedDirName = handle.name || "Thư mục QR";
      renderDashboard();
      const files = await readImagesFromDirHandle(handle);
      await handleImageFiles(files);
    } catch (err) {
      if (err && err.name === "AbortError") return;
      // Fallback sang input webkitdirectory nếu trình duyệt chặn
      $("folderInput").click();
    }
    return;
  }
  $("folderInput").click();
}

async function rescanRememberedFolder() {
  if (typeof window.showDirectoryPicker !== "function") {
    $("folderInput").click();
    return;
  }
  try {
    const handle = await loadDirHandle();
    if (!handle) {
      await pickAndRememberFolder();
      return;
    }
    let perm = await handle.queryPermission({ mode: "read" });
    if (perm !== "granted") {
      perm = await handle.requestPermission({ mode: "read" });
    }
    if (perm !== "granted") {
      showToast("Cần cấp quyền đọc lại thư mục.");
      return;
    }
    const files = await readImagesFromDirHandle(handle);
    await handleImageFiles(files);
  } catch (_) {
    await pickAndRememberFolder();
  }
}

/* -------------------- Dọn tối ưu bộ nhớ -------------------- */
async function runOptimizeMemory() {
  const res = await optimizeBrowserMemory();
  renderAll();
  const total = res.prunedLogs + res.prunedKeys + res.prunedCache;
  if (total > 0) {
    showToast(`Đã dọn: ${res.prunedLogs} log cũ · ${res.prunedKeys} mục rác · ${res.prunedCache} cache tạm`);
  } else {
    showToast("Bộ nhớ đang rất sạch và tối ưu!");
  }
}

/* -------------------- Delete Single Bill (with Undo) -------------------- */
async function handleDeleteSingleItem(id, displayIdx) {
  const snapshot = await deleteSingleItem(id);
  if (!snapshot) return;
  await refreshStorageEstimate();
  notifyOtherTabs();
  renderAll();
  showToast(`Đã xóa bill #${displayIdx}`, async () => {
    await restoreDeletedItem(snapshot);
    await refreshStorageEstimate();
    notifyOtherTabs();
    renderAll();
  });
}

/* -------------------- Item Status & Undo -------------------- */
async function setItemStatus(id, newStatus, issueReason = "", issueNote = "", silentToast = false) {
  const it = state.items.find((x) => x.id === id);
  if (!it) return;

  const prev = {
    status: it.status,
    done: it.done,
    issueReason: it.issueReason,
    issueNote: it.issueNote,
    paidAt: it.paidAt,
  };

  it.status = newStatus;
  it.done = newStatus === "done";
  if (newStatus === "done") {
    it.paidAt = Date.now();
    it.issueReason = "";
    it.issueNote = "";
  } else if (newStatus === "issue") {
    it.issueReason = issueReason || "Khác";
    it.issueNote = issueNote || "";
    it.paidAt = null;
  } else {
    it.issueReason = "";
    it.issueNote = "";
    it.paidAt = null;
  }

  if (state.meta.awaitingId === id && newStatus !== "pending") {
    state.meta.awaitingId = null;
    await saveMeta();
  }

  await saveItem(it);
  notifyOtherTabs();
  renderAll();

  if (!silentToast) {
    const label = newStatus === "done"
      ? "Đã đánh dấu Đã nộp"
      : newStatus === "issue"
        ? "Đã chuyển vào Cần xử lý"
        : "Đã đưa về Chờ nộp";
    showToast(label, async () => {
      Object.assign(it, prev);
      await saveItem(it);
      notifyOtherTabs();
      renderAll();
    });
  }
}

async function confirmUndoDone(it, index) {
  const pick = await showActionSheet({
    title: `Mở lại đơn #${index}?`,
    message: `Đơn ${it.bankName} · ${formatVND(it.amount)} đã được đánh dấu Đã nộp. Mở lại có thể gây chuyển nhầm lần 2.`,
    actions: [{ label: "Mở lại về Chờ nộp", value: "undo", destructive: true }],
  });
  if (pick === "undo") {
    await setItemStatus(it.id, "pending");
  }
}

/* -------------------- Closed-Loop BIDV Flow (120Hz rAF countdown) -------------------- */
function cancelAutoNextCountdown() {
  if (autoNextRaf) {
    cancelAnimationFrame(autoNextRaf);
    autoNextRaf = null;
  }
  $("autoCountdownWrap").classList.add("hidden");
  $("autoCountdownBar").style.transform = "scaleX(1)";
}

function startAutoNextCountdown() {
  cancelAutoNextCountdown();
  if (!state.meta.loopActive || !state.meta.autoNextEnabled || !state.meta.awaitingId) return;

  const totalMs = 3000;
  const started = performance.now();
  const wrap = $("autoCountdownWrap");
  const bar = $("autoCountdownBar");
  const textEl = $("autoCountdownText");
  let lastSec = 3;

  wrap.classList.remove("hidden");
  bar.style.transform = "scaleX(1)";
  textEl.textContent = "Tự chốt Đã nộp sau 3s…";

  const frame = async (now) => {
    if (!state.meta.awaitingId || $("confirmReturnModal").classList.contains("hidden")) {
      cancelAutoNextCountdown();
      return;
    }
    const elapsed = now - started;
    const ratio = Math.max(0, 1 - elapsed / totalMs);
    bar.style.transform = `scaleX(${ratio.toFixed(4)})`;

    const remainSec = Math.ceil(Math.max(0, totalMs - elapsed) / 1000);
    if (remainSec > 0 && remainSec !== lastSec) {
      lastSec = remainSec;
      textEl.textContent = `Tự chốt Đã nộp sau ${remainSec}s…`;
    }

    if (elapsed >= totalMs) {
      cancelAutoNextCountdown();
      const id = state.meta.awaitingId;
      const doneIdx = state.items.findIndex((x) => x.id === id) + 1;
      await setItemStatus(id, "done", "", "", true);
      state.meta.loopCompletedInSession++;
      await saveMeta();
      advanceLoopOrFinish(doneIdx > 0 ? `Đã nộp #${doneIdx}` : "Đã nộp");
      return;
    }
    autoNextRaf = requestAnimationFrame(frame);
  };
  autoNextRaf = requestAnimationFrame(frame);
}

async function startOrContinueLoop() {
  const pending = getOrderedPending();
  if (pending.length === 0) {
    switchTab("summary");
    return;
  }
  if (!state.meta.loopActive) {
    state.meta.loopActive = true;
    state.meta.loopStartedAt = Date.now();
    state.meta.loopCompletedInSession = 0;
    await saveMeta();
  }
  syncWakeLock(state.meta.loopActive);
  openBidvForItem(pending[0].id, true);
}

async function advanceLoopOrFinish(completedLabel = "", forceOpenBank = null) {
  const pending = getOrderedPending();
  if (pending.length === 0) {
    hideLaunchingOverlay();
    closeSheet($("confirmReturnModal"));
    state.meta.loopActive = false;
    state.meta.awaitingId = null;
    state.meta.awaitingOpened = false;
    await saveMeta();
    syncWakeLock(false);
    notifyOtherTabs();
    renderAll();
    switchTab("summary");
    showToast(completedLabel ? `${completedLabel} · Đã xong hết!` : "Đã xử lý hết hàng đợi Chờ nộp!");
    return;
  }

  const shouldOpen = forceOpenBank !== null ? forceOpenBank : state.meta.autoOpenBank !== false;
  if (shouldOpen) {
    openBidvForItem(pending[0].id, true, completedLabel);
  } else {
    // Bỏ tick "Tự mở app" -> sang đơn mới NGAY TRONG SHEET, nút Đã chuyển đổi thành Mở <Bank>!
    const next = pending[0];
    state.meta.awaitingId = next.id;
    state.meta.awaitingOpened = false;
    state.meta.loopActive = true;
    await saveMeta();
    notifyOtherTabs();
    renderAll();
    showConfirmReturnIfNeeded();
    if (completedLabel) showToast(`${completedLabel} · Đã sang đơn tiếp`);
  }
}

async function pauseLoop() {
  hideLaunchingOverlay();
  cancelAutoNextCountdown();
  state.meta.loopActive = false;
  state.meta.awaitingId = null;
  state.meta.awaitingOpened = false;
  state.ui.confirmDeferredByCopy = false;
  await saveMeta();
  syncWakeLock(false);
  closeSheet($("confirmReturnModal"));
  notifyOtherTabs();
  renderAll();
  showToast("Đã tạm dừng (tiến độ đã lưu).");
}

async function openBidvForItem(id, keepLoop = false, prevCompletedTitle = "") {
  const idx = state.items.findIndex((x) => x.id === id);
  if (idx < 0) return;
  const it = state.items[idx];
  const bankInfo = getPaymentAppInfo(state.meta.paymentApp);

  if (keepLoop) {
    state.meta.loopActive = true;
    if (!state.meta.loopStartedAt) state.meta.loopStartedAt = Date.now();
  }

  const url = buildBidvDeeplink(it);
  it.attempts = (it.attempts || 0) + 1;
  it.lastAttemptAt = Date.now();
  state.meta.awaitingId = it.id;
  state.meta.awaitingOpened = true;
  state.ui.confirmDeferredByCopy = false;

  await Promise.all([saveItem(it), saveMeta()]);
  notifyOtherTabs();
  renderAll();

  if (!url) {
    hideLaunchingOverlay();
    openDetailSheet(id);
    showToast(`Chưa có liên kết cho ${it.bankName} — hãy chép tay.`);
    return;
  }

  // Hiển thị rõ trạng thái hệ thống đang làm gì NGAY TRONG CÙNG 1 SHEET (không chồng 2 màn hình)
  const amtText = it.amount > 0 ? formatVND(it.amount) : "Tự nhập tiền";
  showLaunchingInSheet({
    title: prevCompletedTitle ? `${prevCompletedTitle} · Mở đơn tiếp` : `Đang mở đơn #${idx + 1}`,
    detail: `#${idx + 1} · ${it.bankName} · ${amtText}`,
    sub: `Đang chuyển sang ${bankInfo.name}…`,
  });

  // Đợi nhịp ngắn để mắt người kịp đọc trạng thái rồi bắn thẳng deeplink
  launchTimer = setTimeout(() => {
    launchTimer = null;
    window.location.href = url;
  }, prevCompletedTitle ? 420 : 220);
}

function showConfirmReturnIfNeeded() {
  if (state.ui.confirmDeferredByCopy) return;
  if (!state.meta.awaitingId) return;
  if (!$("detailModal").classList.contains("hidden")) return;
  if (!$("issueModal").classList.contains("hidden")) return;

  const idx = state.items.findIndex((x) => x.id === state.meta.awaitingId);
  if (idx < 0 || state.items[idx].status === "done") {
    state.meta.awaitingId = null;
    saveMeta();
    return;
  }

  resetConfirmSheetMode();
  renderConfirmReturnSheet(state.items[idx], idx, startAutoNextCountdown, cancelAutoNextCountdown);
}

function scheduleConfirmCheck() {
  clearTimeout(confirmDebounceTimer);
  confirmDebounceTimer = setTimeout(showConfirmReturnIfNeeded, 160);
}

/* -------------------- Events -------------------- */
function bindEvents() {
  // Collapsing iOS Navbar scroll effect (threshold-gated + rAF -> gần như 0 CPU ở 120Hz)
  const navbar = $("iosNavbar");
  let navScrolled = window.scrollY > 28;
  let scrollRaf = null;
  navbar.classList.toggle("is-scrolled", navScrolled);
  window.addEventListener(
    "scroll",
    () => {
      if (scrollRaf) return;
      scrollRaf = requestAnimationFrame(() => {
        scrollRaf = null;
        const next = window.scrollY > 28;
        if (next !== navScrolled) {
          navScrolled = next;
          navbar.classList.toggle("is-scrolled", next);
        }
      });
    },
    { passive: true }
  );

  // Resize keeps segmented pills aligned
  window.addEventListener("resize", () => {
    refreshAllSegmentedIndicators();
  });

  // Tab bar navigation
  document.querySelectorAll(".ios-tab").forEach((tab) => {
    tab.addEventListener("click", () => switchTab(tab.dataset.tab));
  });

  // Folder & Image uploads (remembered folder 1-tap + multi-image + nav quick button)
  $("btnSmartFolder").addEventListener("click", pickAndRememberFolder);
  $("savedDirBar").addEventListener("click", rescanRememberedFolder);
  $("folderInput").addEventListener("change", (e) => handleImageFiles(e.target.files));
  $("imageInput").addEventListener("change", (e) => handleImageFiles(e.target.files));
  $("imageInputNav").addEventListener("change", (e) => handleImageFiles(e.target.files));
  $("btnCancelImport").addEventListener("click", () => {
    cancelImportRequested = true;
  });

  // Dán trực tiếp ẢNH QR từ Clipboard (Ctrl+V trên PC hoặc Paste trên mobile)
  window.addEventListener("paste", (e) => {
    const target = e.target;
    if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
    const items = Array.from(e.clipboardData?.items || []);
    const imgFiles = items
      .filter((it) => it.kind === "file" && it.type.startsWith("image/"))
      .map((it) => it.getAsFile())
      .filter(Boolean);
    if (imgFiles.length > 0) {
      e.preventDefault();
      handleImageFiles(imgFiles);
    }
  });

  // Drag & Drop support on desktop (hỗ trợ kéo thả cả THƯ MỤC ảnh!)
  const dropOverlay = $("dropOverlay");
  window.addEventListener("dragenter", (e) => {
    if (!e.dataTransfer || !Array.from(e.dataTransfer.types || []).includes("Files")) return;
    e.preventDefault();
    dragCounter++;
    dropOverlay.classList.remove("hidden");
  });
  window.addEventListener("dragover", (e) => {
    e.preventDefault();
  });
  window.addEventListener("dragleave", () => {
    dragCounter = Math.max(0, dragCounter - 1);
    if (dragCounter === 0) dropOverlay.classList.add("hidden");
  });
  window.addEventListener("drop", async (e) => {
    e.preventDefault();
    dragCounter = 0;
    dropOverlay.classList.add("hidden");
    const files = await extractFilesFromDataTransfer(e.dataTransfer);
    if (files.length > 0) {
      handleImageFiles(files);
    }
  });

  // Paste VietQR Sheet
  $("btnOpenPaste").addEventListener("click", () => {
    $("pasteTextarea").value = "";
    openSheet($("pasteModal"));
    setTimeout(() => $("pasteTextarea").focus(), 180);
  });
  $("btnClosePaste").addEventListener("click", () => closeSheet($("pasteModal")));
  $("btnSubmitPaste").addEventListener("click", async () => {
    const lines = $("pasteTextarea").value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    if (lines.length === 0) return;
    let added = 0;
    let dups = 0;
    let bad = 0;
    for (const line of lines) {
      const res = await addRawQR(line, "Dán tay", "Dán");
      if (res.status === "added") added++;
      else if (res.status === "duplicate") dups++;
      else bad++;
    }
    await refreshStorageEstimate();
    closeSheet($("pasteModal"));
    renderAll();
    feedbackBeep(added > 0);
    showToast(`Thêm ${added} mới · ${dups} trùng · ${bad} lỗi`);
  });

  // Loop controls & sync settings
  const handleAutoNextToggle = async (checked) => {
    state.meta.autoNextEnabled = Boolean(checked);
    await saveMeta();
    renderDashboard();
    renderSettingsView();
    if (checked) {
      showToast("Đã bật Tự động tiếp sau 3 giây");
    } else {
      cancelAutoNextCountdown();
      showToast("Đã tắt Tự động tiếp — xác nhận 1 chạm an toàn");
    }
  };
  $("autoNextToggle").addEventListener("change", (e) => handleAutoNextToggle(e.target.checked));
  $("settingsAutoNext").addEventListener("change", (e) => handleAutoNextToggle(e.target.checked));

  const handleSortChange = async (value) => {
    state.meta.sortMode = value;
    await saveMeta();
    notifyOtherTabs();
    renderAll();
  };
  $("sortSelect").addEventListener("change", (e) => handleSortChange(e.target.value));
  $("settingsSortSelect").addEventListener("change", (e) => handleSortChange(e.target.value));

  // Chọn đa ngân hàng (đồng bộ cả 3 vị trí: Loop Card, Cài đặt, Confirm Sheet)
  const handlePaymentAppChange = async (appId) => {
    state.meta.paymentApp = appId;
    const info = getPaymentAppInfo(appId);
    ["loopBankSelect", "settingsBankSelect", "confirmBankSelect"].forEach((id) => {
      const sel = $(id);
      if (sel) sel.value = info.id;
    });
    await saveMeta();
    notifyOtherTabs();
    renderAll();
    if (!$("confirmReturnModal").classList.contains("hidden") && state.meta.awaitingId) {
      showConfirmReturnIfNeeded();
    }
    showToast(`Đã chọn app thanh toán: ${info.name}`);
  };
  $("loopBankSelect").addEventListener("change", (e) => handlePaymentAppChange(e.target.value));
  $("settingsBankSelect").addEventListener("change", (e) => handlePaymentAppChange(e.target.value));
  $("confirmBankSelect").addEventListener("change", (e) => handlePaymentAppChange(e.target.value));

  // Dấu tick "Tự mở app ngân hàng khi chuyển đơn" ngay trên nút Đã chuyển
  $("chkAutoOpenBank").addEventListener("change", async (e) => {
    state.meta.autoOpenBank = e.target.checked;
    await saveMeta();
    notifyOtherTabs();
    if (state.meta.awaitingId) showConfirmReturnIfNeeded();
  });

  $("btnStartLoop").addEventListener("click", startOrContinueLoop);
  $("btnPayNext").addEventListener("click", startOrContinueLoop);
  $("failedFilesBanner").addEventListener("click", () => switchTab("summary"));

  // Orders segmented filter
  document.querySelectorAll("#ordersSegmented .ios-seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#ordersSegmented .ios-seg-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.ui.currentFilter = btn.dataset.filter;
      state.ui.visibleLimit = 80;
      renderAll();
    });
  });

  // Orders search
  const searchInput = $("searchInput");
  const clearSearchBtn = $("btnClearSearch");
  searchInput.addEventListener("input", (e) => {
    state.ui.searchQuery = e.target.value;
    state.ui.visibleLimit = 80;
    clearSearchBtn.classList.toggle("hidden", !e.target.value);
    renderOrdersOnly();
  });
  clearSearchBtn.addEventListener("click", () => {
    searchInput.value = "";
    state.ui.searchQuery = "";
    clearSearchBtn.classList.add("hidden");
    renderOrdersOnly();
  });

  // Quick bulk delete right above order list
  $("btnQuickDeleteAll").addEventListener("click", async () => {
    if (state.items.length === 0) return;
    const doneIds = state.items.filter((it) => it.status === "done").map((it) => it.id);
    const actions = [];
    if (doneIds.length > 0) {
      actions.push({ label: `Xóa ${doneIds.length} bill ĐÃ nộp`, value: "done" });
    }
    actions.push({ label: `Xóa TẤT CẢ (${state.items.length} bill)`, value: "all", destructive: true });

    const pick = await showActionSheet({
      title: "Xóa bill đã nhập",
      message: "Chọn nhóm bill bạn muốn xóa khỏi danh sách.",
      actions,
    });
    if (pick === "done") {
      await deleteItemsByIds(doneIds);
      await refreshStorageEstimate();
      notifyOtherTabs();
      renderAll();
      showToast(`Đã xóa ${doneIds.length} bill đã nộp`);
    } else if (pick === "all") {
      await resetAllData();
      syncWakeLock(false);
      await refreshStorageEstimate();
      notifyOtherTabs();
      renderAll();
      showToast("Đã xóa toàn bộ danh sách");
    }
  });

  // Log segmented filter & search
  document.querySelectorAll("#logSegmented .ios-seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#logSegmented .ios-seg-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.ui.currentLogFilter = btn.dataset.logFilter;
      renderScanLogView();
      requestAnimationFrame(refreshAllSegmentedIndicators);
    });
  });
  const logSearch = $("logSearchInput");
  const clearLogSearch = $("btnClearLogSearch");
  logSearch.addEventListener("input", (e) => {
    state.ui.logSearchQuery = e.target.value;
    clearLogSearch.classList.toggle("hidden", !e.target.value);
    renderScanLogView();
  });
  clearLogSearch.addEventListener("click", () => {
    logSearch.value = "";
    state.ui.logSearchQuery = "";
    clearLogSearch.classList.add("hidden");
    renderScanLogView();
  });

  // Export & Backup
  const doExportOrders = () => {
    const r = exportOrdersCSV();
    showToast(r.message);
  };
  const doExportLog = () => {
    const r = exportScanLogCSV();
    showToast(r.message);
  };
  $("btnNavExport").addEventListener("click", doExportOrders);
  $("btnSummaryExport").addEventListener("click", doExportOrders);
  $("btnSettingsExportCsv").addEventListener("click", doExportOrders);
  $("btnExportScanLog").addEventListener("click", doExportLog);
  $("btnSettingsExportLog").addEventListener("click", doExportLog);
  $("btnBackupJson").addEventListener("click", () => {
    const r = backupJSON();
    showToast(r.message);
  });
  $("restoreJsonInput").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const r = await restoreJSONFile(file);
    e.target.value = "";
    await refreshStorageEstimate();
    notifyOtherTabs();
    renderAll();
    showToast(r.message);
  });

  // Retry all issues
  $("btnRetryAllIssues").addEventListener("click", async () => {
    const changed = [];
    for (const it of state.items) {
      if (it.status === "issue") {
        it.status = "pending";
        it.done = false;
        changed.push(it);
      }
    }
    if (changed.length > 0) {
      await saveItems(changed);
      renderAll();
      showToast(`Đã đưa ${changed.length} đơn lỗi về Chờ nộp`);
    }
  });

  // Theme selector
  document.querySelectorAll("[data-theme-pick]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      state.meta.theme = btn.dataset.themePick;
      applyTheme(state.meta.theme);
      await saveMeta();
      renderSettingsView();
      requestAnimationFrame(refreshAllSegmentedIndicators);
    });
  });

  // Storage Inspector & Memory Optimization
  $("btnInspectStorage").addEventListener("click", openStorageInspectorSheet);
  $("btnCloseStorageInspector").addEventListener("click", () => closeSheet($("storageInspectorModal")));
  $("btnOptimizeStorage").addEventListener("click", runOptimizeMemory);
  $("btnInspectorOptimize").addEventListener("click", async () => {
    await runOptimizeMemory();
    await openStorageInspectorSheet();
  });
  $("btnForgetSavedDir").addEventListener("click", async () => {
    await saveDirHandle(null);
    state.savedDirName = "";
    renderDashboard();
    await openStorageInspectorSheet();
    showToast("Đã quên thư mục đã nhớ");
  });

  // Cleanup buttons (with native iOS Action Sheet)
  $("btnClearScanLog").addEventListener("click", async () => {
    if (state.scanLog.length === 0) return;
    const pick = await showActionSheet({
      title: "Xóa toàn bộ nhật ký?",
      message: `Sẽ xóa ${state.scanLog.length} dòng nhật ký.`,
      actions: [{ label: "Xóa nhật ký", value: "yes", destructive: true }],
    });
    if (pick === "yes") {
      await clearScanLog();
      await refreshStorageEstimate();
      renderAll();
      showToast("Đã xóa nhật ký");
    }
  });

  $("btnClearFailedFiles").addEventListener("click", async () => {
    if (state.meta.failedFiles.length === 0) {
      showToast("Không có danh sách ảnh lỗi");
      return;
    }
    state.meta.failedFiles = [];
    await saveMeta();
    renderAll();
    showToast("Đã xóa danh sách ảnh đọc lỗi");
  });

  $("btnClearDone").addEventListener("click", async () => {
    const doneIds = state.items.filter((it) => it.status === "done").map((it) => it.id);
    if (doneIds.length === 0) {
      showToast("Chưa có đơn đã nộp nào");
      return;
    }
    const pick = await showActionSheet({
      title: `Xóa ${doneIds.length} đơn ĐÃ nộp?`,
      message: "Các đơn chờ nộp và cần xử lý vẫn được giữ nguyên.",
      actions: [{ label: `Xóa ${doneIds.length} đơn đã nộp`, value: "yes", destructive: true }],
    });
    if (pick === "yes") {
      await deleteItemsByIds(doneIds);
      await refreshStorageEstimate();
      renderAll();
      showToast(`Đã xóa ${doneIds.length} đơn đã nộp`);
    }
  });

  $("btnClearAll").addEventListener("click", async () => {
    if (state.items.length === 0 && state.scanLog.length === 0 && state.meta.failedFiles.length === 0) {
      showToast("Chưa có dữ liệu để xóa");
      return;
    }
    const pick = await showActionSheet({
      title: "Kết thúc ca & xóa tất cả?",
      message: `Toàn bộ ${state.items.length} đơn và ${state.scanLog.length} dòng nhật ký sẽ bị xóa sạch.`,
      actions: [{ label: "Xóa TẤT CẢ dữ liệu", value: "yes", destructive: true }],
    });
    if (pick === "yes") {
      await resetAllData();
      syncWakeLock(false);
      await refreshStorageEstimate();
      renderAll();
      switchTab("orders");
      showToast("Đã xóa sạch, sẵn sàng ca mới");
    }
  });

  // Detail modal
  const afterCloseDeferred = () => {
    if (state.ui.confirmDeferredByCopy && state.meta.awaitingId) {
      state.ui.confirmDeferredByCopy = false;
      showConfirmReturnIfNeeded();
    }
  };
  $("btnCloseDetail").addEventListener("click", () => closeSheet($("detailModal"), afterCloseDeferred));
  $("detailOpenBidv").addEventListener("click", () => {
    if (!state.ui.activeDetailId) return;
    closeSheet($("detailModal"));
    openBidvForItem(state.ui.activeDetailId, state.meta.loopActive);
  });
  $("detailToggleDone").addEventListener("click", async () => {
    if (!state.ui.activeDetailId) return;
    const it = state.items.find((x) => x.id === state.ui.activeDetailId);
    if (!it) return;
    const wasLoop = state.meta.loopActive && state.meta.awaitingId === it.id;
    closeSheet($("detailModal"));
    if (it.status === "done") {
      await setItemStatus(it.id, "pending");
    } else {
      await setItemStatus(it.id, "done", "", "", wasLoop);
      if (wasLoop) {
        state.meta.loopCompletedInSession++;
        await saveMeta();
        state.ui.confirmDeferredByCopy = false;
        advanceLoopOrFinish();
      }
    }
  });
  $("detailMarkIssue").addEventListener("click", () => {
    if (!state.ui.activeDetailId) return;
    const targetId = state.ui.activeDetailId;
    closeSheet($("detailModal"), () => openIssueSheet(targetId));
  });
  $("detailDelete").addEventListener("click", () => {
    if (!state.ui.activeDetailId) return;
    const targetId = state.ui.activeDetailId;
    const idx = state.items.findIndex((x) => x.id === targetId) + 1;
    state.ui.confirmDeferredByCopy = false;
    closeSheet($("detailModal"), () => handleDeleteSingleItem(targetId, idx));
  });

  // Issue modal
  $("btnCloseIssueModal").addEventListener("click", () => closeSheet($("issueModal"), afterCloseDeferred));
  $("btnIssueModalSave").addEventListener("click", async () => {
    if (!state.ui.activeIssueItemId) return;
    const id = state.ui.activeIssueItemId;
    const wasLoop = state.meta.loopActive && state.meta.awaitingId === id;
    await setItemStatus(id, "issue", state.ui.selectedModalReason, $("issueModalNote").value.trim(), wasLoop);
    closeSheet($("issueModal"));
    state.ui.confirmDeferredByCopy = false;
    if (wasLoop) advanceLoopOrFinish();
  });

  // Confirm return modal (closed-loop)
  $("btnConfirmPause").addEventListener("click", pauseLoop);
  $("btnCancelAutoNext").addEventListener("click", () => {
    cancelAutoNextCountdown();
    showToast("Đã hủy đếm ngược — hãy tự chọn Xong hoặc Báo lỗi");
  });
  const markCurrentDoneAndAdvance = async () => {
    cancelAutoNextCountdown();
    if (!state.meta.awaitingId) {
      closeSheet($("confirmReturnModal"));
      return;
    }
    const id = state.meta.awaitingId;
    const doneIdx = state.items.findIndex((x) => x.id === id) + 1;
    await setItemStatus(id, "done", "", "", true);
    if (state.meta.loopActive) {
      state.meta.loopCompletedInSession++;
      await saveMeta();
      advanceLoopOrFinish(doneIdx > 0 ? `Đã nộp #${doneIdx}` : "Đã nộp");
    } else {
      closeSheet($("confirmReturnModal"));
      showToast(doneIdx > 0 ? `Đã chốt đơn #${doneIdx}!` : "Đã đánh dấu hoàn tất!");
    }
  };

  $("btnConfirmPaidNext").addEventListener("click", async () => {
    // Khi đã bỏ tick & đang ở chế độ Sẵn sàng mở -> nút phải là "Mở <Bank>"
    if (state.meta.awaitingOpened === false && state.meta.awaitingId) {
      cancelAutoNextCountdown();
      openBidvForItem(state.meta.awaitingId, state.meta.loopActive);
      return;
    }
    await markCurrentDoneAndAdvance();
  });
  $("btnConfirmRetry").addEventListener("click", async () => {
    // Khi ở chế độ Sẵn sàng mở -> nút trái là "Đã chuyển" (cho phép bỏ qua đánh dấu xong ngay)
    if (state.meta.awaitingOpened === false) {
      await markCurrentDoneAndAdvance();
      return;
    }
    cancelAutoNextCountdown();
    if (state.meta.awaitingId) openBidvForItem(state.meta.awaitingId, state.meta.loopActive);
  });
  $("btnToggleIssueBox").addEventListener("click", () => {
    cancelAutoNextCountdown();
    const box = $("confirmIssueBox");
    box.classList.toggle("hidden");
    if (!box.classList.contains("hidden")) {
      box.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  });
  $("btnQuickSkipConfirm").addEventListener("click", async () => {
    cancelAutoNextCountdown();
    if (!state.meta.awaitingId) return;
    const id = state.meta.awaitingId;
    const skipIdx = state.items.findIndex((x) => x.id === id) + 1;
    const reason = state.ui.selectedConfirmReason || "Lỗi / bỏ qua";
    await setItemStatus(id, "issue", reason, $("issueNoteInput").value.trim(), true);
    if (state.meta.loopActive) {
      advanceLoopOrFinish(skipIdx > 0 ? `Đã bỏ qua #${skipIdx}` : "Đã bỏ qua");
    } else {
      closeSheet($("confirmReturnModal"));
      showToast(skipIdx > 0 ? `Đã bỏ qua đơn #${skipIdx}` : "Đã đưa đơn vào Cần xử lý");
    }
  });
  $("btnSaveIssuePause").addEventListener("click", async () => {
    cancelAutoNextCountdown();
    if (state.meta.awaitingId) {
      const reason = state.ui.selectedConfirmReason || "Lỗi / bỏ qua";
      await setItemStatus(state.meta.awaitingId, "issue", reason, $("issueNoteInput").value.trim(), true);
    }
    pauseLoop();
  });

  // Backdrop tap & swipe-down dismiss for regular sheets
  [$("pasteModal"), $("issueModal"), $("detailModal"), $("storageInspectorModal")].forEach((m) => {
    m.addEventListener("click", (e) => {
      if (e.target === m) {
        closeSheet(m, m === $("detailModal") || m === $("issueModal") ? afterCloseDeferred : undefined);
      }
    });
    enableSwipeToDismiss(m, m === $("detailModal") || m === $("issueModal") ? afterCloseDeferred : undefined);
  });

  // Auto return detection (BIDV -> App) + đồng bộ dữ liệu đa tab từ IndexedDB
  if (syncChannel) {
    syncChannel.onmessage = () => {
      syncFromDBIfIdle();
    };
  }
  const onReturnToTab = async () => {
    hideLaunchingOverlay();
    await syncFromDBIfIdle();
    syncWakeLock(state.meta.loopActive);
    scheduleConfirmCheck();
  };
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      onReturnToTab();
    } else {
      cancelAutoNextCountdown();
    }
  });
  window.addEventListener("focus", () => {
    onReturnToTab();
  });
  window.addEventListener("pageshow", () => {
    onReturnToTab();
  });

  // Listen to OS dark mode changes when theme === auto
  if (window.matchMedia) {
    window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
      if ((state.meta.theme || "auto") === "auto") applyTheme("auto");
    });
  }
}

/* -------------------- Bootstrap -------------------- */
async function bootstrap() {
  mountIcons();
  populateBankSelects();
  initToast();
  bindEvents();

  const mig = await loadInitialState();
  populateBankSelects();
  applyTheme(state.meta.theme);
  renderAll();

  if (mig && mig.migrated) {
    showToast(`Đã khôi phục ${mig.items} đơn cũ`);
  }

  refreshBanksIfOnline(() => renderAll());

  // Đăng ký Service Worker tối giản (hỗ trợ Chia sẻ trực tiếp ảnh trên Android PWA)
  if ("serviceWorker" in navigator) {
    const isSecure = window.location.protocol === "https:" || ["localhost", "127.0.0.1"].includes(window.location.hostname);
    if (isSecure) {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    }
  }

  // Nếu mở từ menu Chia sẻ Android (?shared=N) -> đọc ảnh tạm, giải mã & xóa cache ngay!
  if (window.location.search.includes("shared=")) {
    try {
      window.history.replaceState({}, "", window.location.pathname);
    } catch (_) {}
    const sharedFiles = await consumeSharedFilesFromCache();
    if (sharedFiles.length > 0) {
      await handleImageFiles(sharedFiles);
    }
  }

  if (window.location.search.includes("returned=1")) {
    try {
      window.history.replaceState({}, "", window.location.pathname);
    } catch (_) {}
  }

  if (state.meta.awaitingId) {
    scheduleConfirmCheck();
  }
}

bootstrap();
