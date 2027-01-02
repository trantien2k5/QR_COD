/* Main Entry Point — QR COD v4.2 (Single-Screen Minimalist · 34 Banks VietQR · APK Download) */

import { getBankTheme, getPaymentAppInfo } from "./config/constants.js";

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
  createScratchCanvas,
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
import { renderSettingsSheet } from "./ui/renderViews.js";
import {
  openBankPickerSheet,
  renderBankPickerList,
  openDetailSheet,
  openIssueSheet,
  renderConfirmReturnSheet,
} from "./ui/renderModals.js";

let confirmDebounceTimer = null;
let autoNextRaf = null;
let dragCounter = 0;
let cancelImportRequested = false;
let isImporting = false;
let syncReloading = false;
let dirtyFromOtherTab = false;
let lastReturnHandledAt = 0;
const syncChannel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("qr_cod_bidv_sync") : null;

function notifyOtherTabs() {
  try {
    if (syncChannel) syncChannel.postMessage({ type: "sync", at: Date.now() });
  } catch (_) {}
}

async function syncFromDBIfNeeded() {
  if (!dirtyFromOtherTab || isImporting || syncReloading) return;
  dirtyFromOtherTab = false;
  syncReloading = true;
  try {
    await reloadStateFromDB();
    applyBankAccent(state.meta.paymentApp);
    applyTheme(state.meta.theme);
    renderAll();
  } catch (_) {
  } finally {
    syncReloading = false;
  }
}

/* -------------------- Inject Crisp SVG Icons -------------------- */
function mountIcons() {
  const map = {
    iconBankChevron: icons.chevronDown(13),
    iconConfirmBankChevron: icons.chevronDown(12),
    iconNavApk: icons.download(14),
    iconSettingsApk: icons.download(18),
    iconHeaderSettings: icons.tabSettings(20),
    iconFolderHero: icons.folder(19),
    iconChangeFolder: icons.refresh(18),
    iconUploadHero: icons.uploadPhoto(18),
    iconPasteBtn: icons.paste(17),
    iconSortChevron: icons.chevronDown(14),
    iconSetSortChevron: icons.chevronDown(14),
    iconFailedBanner: icons.warning(18),
    iconFailedChevron: icons.chevronRight(16),
    iconSearchOrders: icons.search(16),
    iconSearchBanks: icons.search(16),
    btnClearSearch: icons.close(10),
    btnClearBankSearch: icons.close(10),
    iconEmptyQr: icons.qr(30),
    btnCloseBankPicker: icons.close(14),
    btnCloseSettings: icons.close(14),
    btnClosePaste: icons.close(14),
    btnCloseDetail: icons.close(14),
    btnCloseIssueModal: icons.close(14),
    chevBank: icons.chevronRight(15),
    chevOpt: icons.chevronRight(15),
    chevBackup: icons.chevronRight(15),
    chevRestore: icons.chevronRight(15),
    iconDropOverlay: icons.uploadPhoto(30),
  };
  for (const [id, svg] of Object.entries(map)) {
    const node = $(id);
    if (node) node.innerHTML = svg;
  }
}

/* -------------------- Dynamic Bank Accent -------------------- */
function applyBankAccent(appId) {
  const theme = getBankTheme(appId);
  const root = document.documentElement;
  root.style.setProperty("--ios-teal", theme.accent);
  root.style.setProperty("--ios-teal-soft", theme.soft);
  root.style.setProperty("--hero-gradient", theme.gradient);
  root.style.setProperty("--hero-shadow", theme.shadow);
}

async function selectPaymentBank(appObj) {
  if (!appObj) return;
  state.meta.paymentApp = appObj.id;
  applyBankAccent(appObj.id);
  await saveMeta();
  notifyOtherTabs();
  closeSheet($("bankPickerModal"));
  renderAll();
  if (state.meta.awaitingId && !$("confirmReturnModal").classList.contains("hidden")) {
    showConfirmReturnIfNeeded();
  }
  const note = appObj.autofill ? "tự điền" : "mở app";
  showToast(`Đã đổi sang ${appObj.name} (${note})`);
}

function handleOpenBankPicker() {
  openBankPickerSheet(selectPaymentBank);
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

/* -------------------- Render -------------------- */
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

function renderAll(updateSegmented = false) {
  renderDashboard();
  renderOrdersOnly();
  if (!$("settingsModal").classList.contains("hidden")) {
    renderSettingsSheet();
  }
  if (updateSegmented) {
    requestAnimationFrame(refreshAllSegmentedIndicators);
  }
}

/* -------------------- Add Raw QR (O(1) Dedupe) -------------------- */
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

/* -------------------- Batch Import: O(1) dedupe + Web Worker + Batched IndexedDB -------------------- */
async function handleImageFiles(files) {
  if (isImporting) {
    showToast("Đang đọc đợt ảnh trước…");
    return;
  }
  const list = Array.from(files || []).filter(
    (f) => f && (f.type.startsWith("image/") || /\.(jpe?g|png|webp|bmp|gif|heic|heif)$/i.test(f.name))
  );
  if (list.length === 0) {
    showToast("Không thấy file ảnh nào.");
    return;
  }

  isImporting = true;
  cancelImportRequested = false;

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
      ? `${doneCount}/${list.length} · ${added} mới · ${dups} trùng · ${failed} lỗi`
      : `Hoàn tất · ${added} mới · ${dups} trùng · ${failed} lỗi`;
  };

  const flushBuffers = async () => {
    if (newItemsBuf.length === 0 && newLogsBuf.length === 0) return;
    const itemsChunk = newItemsBuf;
    const logsChunk = newLogsBuf;
    newItemsBuf = [];
    newLogsBuf = [];
    await flushBatchToDB(itemsChunk, logsChunk);
  };

  // Xử lý song song 4 ảnh cùng lúc (tối ưu tốc độ gấp 3-4 lần cho 55+ ảnh J&T)
  const CONCURRENCY = Math.min(4, list.length);
  const scratchCanvases = Array.from({ length: CONCURRENCY }, () => createScratchCanvas());
  let cursor = 0;

  const processOneFile = async (f, workerCanvas) => {
    if (hasImportedFile(f)) {
      dups++;
      doneCount++;
      paintProgress(false, f.name);
      return;
    }

    try {
      const rawList = await decodeQRFromImageFile(f, workerCanvas);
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

    doneCount++;
    if (newItemsBuf.length + newLogsBuf.length >= 25) {
      await flushBuffers();
    }
    paintProgress(false, f.name);
  };

  await Promise.all(
    scratchCanvases.map(async (workerCanvas) => {
      while (!cancelImportRequested) {
        const idx = cursor++;
        if (idx >= list.length) break;
        await processOneFile(list[idx], workerCanvas);
      }
      releaseDecodeCanvas(workerCanvas);
    })
  );

  paintProgress(true, "");
  await flushBuffers();
  if (state.scanLog.length > MAX_SCAN_LOG_KEEP) {
    await pruneScanLogToLimit(MAX_SCAN_LOG_KEEP);
    state.scanLog.length = MAX_SCAN_LOG_KEEP;
  }
  await saveMeta();
  await refreshStorageEstimate();
  releaseDecodeCanvas(canvas);
  notifyOtherTabs();
  renderAll(true);

  $("imageInput").value = "";
  const folderEl = $("folderInput");
  if (folderEl) folderEl.value = "";

  const wasCancelled = cancelImportRequested;
  cancelImportRequested = false;
  isImporting = false;

  setTimeout(() => {
    progressCard.classList.add("hidden");
    progressFill.style.transform = "scaleX(0)";
  }, 420);

  feedbackBeep(added > 0);
  const msg = wasCancelled
    ? `Đã dừng: ${added} mới · ${dups} trùng · ${failed} lỗi`
    : `${added} mới · ${dups} trùng · ${failed} lỗi`;

  // 1-tap chạy ngay sau khi nạp xong có đơn mới
  if (added > 0) {
    showToast(msg, () => startOrContinueLoop(), "Chạy ngay");
  } else {
    showToast(msg);
  }
}

/* -------------------- Smart Remembered QR Folder -------------------- */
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
      state.savedDirName = handle.name || "Kho ảnh";
      renderDashboard();
      const files = await readImagesFromDirHandle(handle);
      await handleImageFiles(files);
    } catch (err) {
      if (err && err.name === "AbortError") return;
      $("folderInput").click();
    }
    return;
  }
  $("folderInput").click();
}

async function smartFolderButtonClick() {
  if (state.savedDirName && typeof window.showDirectoryPicker === "function") {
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
        showToast("Cần cấp quyền đọc kho ảnh.");
        return;
      }
      const files = await readImagesFromDirHandle(handle);
      await handleImageFiles(files);
      return;
    } catch (_) {
      await pickAndRememberFolder();
      return;
    }
  }
  await pickAndRememberFolder();
}

/* -------------------- Storage Optimize -------------------- */
async function runOptimizeMemory() {
  const res = await optimizeBrowserMemory();
  renderAll();
  const total = res.prunedLogs + res.prunedKeys + res.prunedCache;
  showToast(
    total > 0
      ? `Đã dọn ${res.prunedLogs} log · ${res.prunedKeys} mục rác · ${res.prunedCache} cache`
      : "Bộ nhớ đã gọn sạch!"
  );
}

/* -------------------- Delete & Status -------------------- */
async function handleDeleteSingleItem(id, displayIdx) {
  const snapshot = await deleteSingleItem(id);
  if (!snapshot) return;
  await refreshStorageEstimate();
  notifyOtherTabs();
  renderAll();
  showToast(
    `Đã xóa #${displayIdx}`,
    async () => {
      await restoreDeletedItem(snapshot);
      await refreshStorageEstimate();
      notifyOtherTabs();
      renderAll();
    },
    "Hoàn tác"
  );
}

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
    const label =
      newStatus === "done"
        ? "Đã xong"
        : newStatus === "issue"
          ? "Đã đánh dấu lỗi"
          : "Đã về chờ";
    showToast(
      label,
      async () => {
        Object.assign(it, prev);
        await saveItem(it);
        notifyOtherTabs();
        renderAll();
      },
      "Hoàn tác"
    );
  }
}

async function confirmUndoDone(it, index) {
  const pick = await showActionSheet({
    title: `Mở lại đơn #${index}?`,
    message: `${it.bankName} · ${formatVND(it.amount)} đã nộp.`,
    actions: [{ label: "Mở lại về Chờ", value: "undo", destructive: true }],
  });
  if (pick === "undo") await setItemStatus(it.id, "pending");
}

/* -------------------- Instant Closed-Loop BIDV Flow -------------------- */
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
  textEl.textContent = "Tự chốt sau 3s…";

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
      textEl.textContent = `Tự chốt sau ${remainSec}s…`;
    }

    if (elapsed >= totalMs) {
      cancelAutoNextCountdown();
      const id = state.meta.awaitingId;
      const doneIdx = state.items.findIndex((x) => x.id === id) + 1;
      await setItemStatus(id, "done", "", "", true);
      state.meta.loopCompletedInSession++;
      await saveMeta();
      advanceLoopOrFinish(doneIdx > 0 ? `Xong #${doneIdx}` : "Đã xong");
      return;
    }
    autoNextRaf = requestAnimationFrame(frame);
  };
  autoNextRaf = requestAnimationFrame(frame);
}

function startOrContinueLoop() {
  const pending = getOrderedPending();
  if (pending.length === 0) {
    openSettingsModal();
    return;
  }
  if (!state.meta.loopActive) {
    state.meta.loopActive = true;
    state.meta.loopStartedAt = Date.now();
    state.meta.loopCompletedInSession = 0;
  }
  syncWakeLock(true);
  // Mở ngay lập tức trong cùng user gesture!
  openBidvForItem(pending[0].id, true);
}

async function advanceLoopOrFinish(completedLabel = "") {
  const pending = getOrderedPending();
  if (pending.length === 0) {
    closeSheet($("confirmReturnModal"));
    state.meta.loopActive = false;
    state.meta.awaitingId = null;
    state.meta.awaitingOpened = false;
    await saveMeta();
    syncWakeLock(false);
    notifyOtherTabs();
    renderAll();
    feedbackBeep(true);
    showToast(completedLabel ? `${completedLabel} · Đã xong hết ca!` : "Đã xong hết đơn chờ!");
    return;
  }

  if (state.meta.autoOpenBank !== false) {
    openBidvForItem(pending[0].id, true);
  } else {
    const next = pending[0];
    state.meta.awaitingId = next.id;
    state.meta.awaitingOpened = false;
    state.meta.loopActive = true;
    await saveMeta();
    notifyOtherTabs();
    renderAll();
    showConfirmReturnIfNeeded();
  }
}

async function pauseLoop() {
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
}

function openBidvForItem(id, keepLoop = false) {
  const idx = state.items.findIndex((x) => x.id === id);
  if (idx < 0) return;
  const it = state.items[idx];

  if (keepLoop) {
    state.meta.loopActive = true;
    if (!state.meta.loopStartedAt) state.meta.loopStartedAt = Date.now();
  }

  const url = buildBidvDeeplink(it);
  if (!url) {
    openDetailSheet(id);
    showToast(`Chưa có liên kết ${it.bankName} — chạm để chép tay.`);
    return;
  }

  // Cập nhật state & giao diện ĐỒNG BỘ trước khi nhảy app để giữ trọn user gesture & zero delay!
  it.attempts = (it.attempts || 0) + 1;
  it.lastAttemptAt = Date.now();
  state.meta.awaitingId = it.id;
  state.meta.awaitingOpened = true;
  state.ui.confirmDeferredByCopy = false;

  // Lưu IndexedDB bất đồng bộ song song (không chặn mở app ngân hàng)
  Promise.all([saveItem(it), saveMeta()])
    .then(() => notifyOtherTabs())
    .catch(() => {});

  renderAll();
  renderConfirmReturnSheet(it, idx, startAutoNextCountdown, cancelAutoNextCountdown);

  // Mở thẳng app ngân hàng đã chọn ngay lập tức (không delay!)
  window.location.href = url;
}

function showConfirmReturnIfNeeded() {
  if (state.ui.confirmDeferredByCopy) return;
  if (!state.meta.awaitingId) return;
  if (!$("detailModal").classList.contains("hidden")) return;
  if (!$("issueModal").classList.contains("hidden")) return;
  if (!$("settingsModal").classList.contains("hidden")) return;
  if (!$("bankPickerModal").classList.contains("hidden")) return;

  const idx = state.items.findIndex((x) => x.id === state.meta.awaitingId);
  if (idx < 0 || state.items[idx].status === "done") {
    state.meta.awaitingId = null;
    saveMeta();
    return;
  }

  renderConfirmReturnSheet(state.items[idx], idx, startAutoNextCountdown, cancelAutoNextCountdown);
}

function scheduleConfirmCheck() {
  clearTimeout(confirmDebounceTimer);
  confirmDebounceTimer = setTimeout(showConfirmReturnIfNeeded, 120);
}

function openSettingsModal() {
  refreshStorageEstimate().then(() => renderSettingsSheet());
  renderSettingsSheet();
  openSheet($("settingsModal"));
  requestAnimationFrame(refreshAllSegmentedIndicators);
}

/* -------------------- Events -------------------- */
function bindEvents() {
  window.addEventListener("resize", () => refreshAllSegmentedIndicators());

  // Header actions
  $("btnPickBank").addEventListener("click", handleOpenBankPicker);
  $("btnConfirmPickBank").addEventListener("click", handleOpenBankPicker);
  $("settingsPickBankBtn").addEventListener("click", handleOpenBankPicker);
  $("btnCloseBankPicker").addEventListener("click", () => closeSheet($("bankPickerModal")));
  $("btnNavApk").addEventListener("click", () => showToast("Đang tải QR-COD.apk về máy…"));
  $("btnSettingsDownloadApk").addEventListener("click", () => showToast("Đang tải QR-COD.apk về máy…"));

  // Bank picker search
  const bankSearchInput = $("bankSearchInput");
  const clearBankSearchBtn = $("btnClearBankSearch");
  bankSearchInput.addEventListener("input", (e) => {
    const val = e.target.value;
    clearBankSearchBtn.classList.toggle("hidden", !val);
    renderBankPickerList(val, selectPaymentBank);
  });
  clearBankSearchBtn.addEventListener("click", () => {
    bankSearchInput.value = "";
    clearBankSearchBtn.classList.add("hidden");
    renderBankPickerList("", selectPaymentBank);
    bankSearchInput.focus();
  });

  $("btnOpenSettings").addEventListener("click", openSettingsModal);
  $("btnCloseSettings").addEventListener("click", () => closeSheet($("settingsModal")));
  $("btnNavExport").addEventListener("click", () => showToast(exportOrdersCSV().message));

  // Folder & Image imports
  $("btnSmartFolder").addEventListener("click", smartFolderButtonClick);
  $("btnChangeFolder").addEventListener("click", pickAndRememberFolder);
  $("folderInput").addEventListener("change", (e) => handleImageFiles(e.target.files));
  $("imageInput").addEventListener("change", (e) => handleImageFiles(e.target.files));
  $("btnCancelImport").addEventListener("click", () => {
    cancelImportRequested = true;
  });

  // Global Ctrl+V / Paste image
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

  // Drag & Drop folder/images
  const dropOverlay = $("dropOverlay");
  window.addEventListener("dragenter", (e) => {
    if (!e.dataTransfer || !Array.from(e.dataTransfer.types || []).includes("Files")) return;
    e.preventDefault();
    dragCounter++;
    dropOverlay.classList.remove("hidden");
  });
  window.addEventListener("dragover", (e) => e.preventDefault());
  window.addEventListener("dragleave", () => {
    dragCounter = Math.max(0, dragCounter - 1);
    if (dragCounter === 0) dropOverlay.classList.add("hidden");
  });
  window.addEventListener("drop", async (e) => {
    e.preventDefault();
    dragCounter = 0;
    dropOverlay.classList.add("hidden");
    const files = await extractFilesFromDataTransfer(e.dataTransfer);
    if (files.length > 0) handleImageFiles(files);
  });

  // Paste text VietQR
  $("btnOpenPaste").addEventListener("click", () => {
    $("pasteTextarea").value = "";
    openSheet($("pasteModal"));
    setTimeout(() => $("pasteTextarea").focus(), 160);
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
    if (added > 0) {
      showToast(`Thêm ${added} mới · ${dups} trùng · ${bad} lỗi`, () => startOrContinueLoop(), "Chạy ngay");
    } else {
      showToast(`${dups} trùng · ${bad} lỗi`);
    }
  });

  // Start / Continue loop
  $("btnStartLoop").addEventListener("click", startOrContinueLoop);
  $("btnPayNext").addEventListener("click", startOrContinueLoop);
  $("failedFilesBanner").addEventListener("click", openSettingsModal);

  // Auto-next 3s toggle (synced across main strip & settings)
  const handleAutoNextToggle = async (checked) => {
    state.meta.autoNextEnabled = Boolean(checked);
    await saveMeta();
    notifyOtherTabs();
    renderAll();
    if (!checked) cancelAutoNextCountdown();
    showToast(checked ? "Bật tự chốt sau 3s" : "Đã tắt tự chốt 3s");
  };
  $("autoNextToggle").addEventListener("change", (e) => handleAutoNextToggle(e.target.checked));
  $("settingsAutoNext").addEventListener("change", (e) => handleAutoNextToggle(e.target.checked));

  // Auto-open next BIDV toggle (synced across confirm sheet & settings)
  const handleAutoOpenToggle = async (checked) => {
    state.meta.autoOpenBank = Boolean(checked);
    await saveMeta();
    notifyOtherTabs();
    renderSettingsSheet();
    if (state.meta.awaitingId && !$("confirmReturnModal").classList.contains("hidden")) {
      showConfirmReturnIfNeeded();
    }
  };
  $("chkAutoOpenBank").addEventListener("change", (e) => handleAutoOpenToggle(e.target.checked));
  $("settingsAutoOpen").addEventListener("change", (e) => handleAutoOpenToggle(e.target.checked));

  // Sort mode
  const handleSortChange = async (value) => {
    state.meta.sortMode = value;
    await saveMeta();
    notifyOtherTabs();
    renderAll();
  };
  $("sortSelect").addEventListener("change", (e) => handleSortChange(e.target.value));
  $("settingsSortSelect").addEventListener("change", (e) => handleSortChange(e.target.value));

  // Filter segmented control (Chờ / Lỗi / Xong)
  document.querySelectorAll("#ordersSegmented .ios-seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#ordersSegmented .ios-seg-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.ui.currentFilter = btn.dataset.filter;
      state.ui.visibleLimit = 80;
      renderAll(true);
    });
  });

  // Search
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

  // Retry all issues
  $("btnRetryAllIssuesInline").addEventListener("click", async () => {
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
      notifyOtherTabs();
      renderAll();
      showToast(`Đã đưa ${changed.length} đơn lỗi về Chờ`);
    }
  });

  // Bulk delete
  $("btnQuickDeleteAll").addEventListener("click", async () => {
    if (state.items.length === 0) return;
    const doneIds = state.items.filter((it) => it.status === "done").map((it) => it.id);
    const actions = [];
    if (doneIds.length > 0) {
      actions.push({ label: `Xóa ${doneIds.length} đơn đã nộp`, value: "done" });
    }
    actions.push({ label: `Xóa TẤT CẢ (${state.items.length} đơn)`, value: "all", destructive: true });

    const pick = await showActionSheet({
      title: "Xóa bớt đơn",
      message: "Chọn nhóm đơn muốn xóa.",
      actions,
    });
    if (pick === "done") {
      await deleteItemsByIds(doneIds);
      await refreshStorageEstimate();
      notifyOtherTabs();
      renderAll();
      showToast(`Đã xóa ${doneIds.length} đơn đã nộp`);
    } else if (pick === "all") {
      await resetAllData();
      syncWakeLock(false);
      await refreshStorageEstimate();
      notifyOtherTabs();
      renderAll();
      showToast("Đã xóa sạch danh sách");
    }
  });

  // Settings Sheet actions
  $("btnSummaryExport").addEventListener("click", () => showToast(exportOrdersCSV().message));
  $("btnSettingsExportLog").addEventListener("click", () => showToast(exportScanLogCSV().message));
  $("btnBackupJson").addEventListener("click", () => showToast(backupJSON().message));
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

  $("btnOptimizeStorage").addEventListener("click", runOptimizeMemory);
  $("btnForgetSavedDir").addEventListener("click", async () => {
    await saveDirHandle(null);
    state.savedDirName = "";
    renderAll();
    showToast("Đã quên kho ảnh");
  });

  $("btnClearFailedFiles").addEventListener("click", async () => {
    state.meta.failedFiles = [];
    await saveMeta();
    renderAll();
    showToast("Đã xóa danh sách ảnh lỗi");
  });

  $("btnClearDone").addEventListener("click", async () => {
    const doneIds = state.items.filter((it) => it.status === "done").map((it) => it.id);
    if (doneIds.length === 0) {
      showToast("Chưa có đơn đã nộp");
      return;
    }
    const pick = await showActionSheet({
      title: `Xóa ${doneIds.length} đơn đã nộp?`,
      message: "Đơn chờ và lỗi vẫn giữ nguyên.",
      actions: [{ label: `Xóa ${doneIds.length} đơn`, value: "yes", destructive: true }],
    });
    if (pick === "yes") {
      await deleteItemsByIds(doneIds);
      await refreshStorageEstimate();
      notifyOtherTabs();
      renderAll();
      showToast(`Đã xóa ${doneIds.length} đơn`);
    }
  });

  $("btnClearAll").addEventListener("click", async () => {
    if (state.items.length === 0 && state.scanLog.length === 0 && state.meta.failedFiles.length === 0) {
      showToast("Chưa có dữ liệu");
      return;
    }
    const pick = await showActionSheet({
      title: "Kết thúc ca & xóa tất cả?",
      message: `Xóa sạch ${state.items.length} đơn và nhật ký.`,
      actions: [{ label: "Xóa TẤT CẢ", value: "yes", destructive: true }],
    });
    if (pick === "yes") {
      await resetAllData();
      syncWakeLock(false);
      await refreshStorageEstimate();
      notifyOtherTabs();
      closeSheet($("settingsModal"));
      renderAll();
      showToast("Sẵn sàng ca mới");
    }
  });

  // Theme selector
  document.querySelectorAll("[data-theme-pick]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      state.meta.theme = btn.dataset.themePick;
      applyTheme(state.meta.theme);
      await saveMeta();
      renderSettingsSheet();
      requestAnimationFrame(refreshAllSegmentedIndicators);
    });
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
    const id = state.ui.activeDetailId;
    $("detailModal").classList.add("hidden");
    openBidvForItem(id, state.meta.loopActive);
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

  // Confirm return sheet (closed-loop BIDV)
  $("btnConfirmPause").addEventListener("click", pauseLoop);
  $("btnCancelAutoNext").addEventListener("click", () => {
    cancelAutoNextCountdown();
    showToast("Đã hủy đếm ngược");
  });

  const markCurrentDoneAndAdvance = () => {
    cancelAutoNextCountdown();
    if (!state.meta.awaitingId) {
      closeSheet($("confirmReturnModal"));
      return;
    }
    const id = state.meta.awaitingId;
    const it = state.items.find((x) => x.id === id);
    const doneIdx = state.items.findIndex((x) => x.id === id) + 1;
    if (!it) {
      closeSheet($("confirmReturnModal"));
      return;
    }

    // Cập nhật đồng bộ ngay trong memory để mở BIDV đơn tiếp KHÔNG mất user gesture!
    it.status = "done";
    it.done = true;
    it.paidAt = Date.now();
    it.issueReason = "";
    it.issueNote = "";
    state.meta.awaitingId = null;

    if (state.meta.loopActive) {
      state.meta.loopCompletedInSession++;
      const nextPending = getOrderedPending();
      if (nextPending.length > 0 && state.meta.autoOpenBank !== false) {
        saveItem(it).catch(() => {});
        openBidvForItem(nextPending[0].id, true);
        return;
      }
      Promise.all([saveItem(it), saveMeta()])
        .then(() => notifyOtherTabs())
        .catch(() => {});
      advanceLoopOrFinish(doneIdx > 0 ? `Xong #${doneIdx}` : "Đã xong");
    } else {
      Promise.all([saveItem(it), saveMeta()])
        .then(() => notifyOtherTabs())
        .catch(() => {});
      renderAll();
      closeSheet($("confirmReturnModal"));
      showToast(doneIdx > 0 ? `Đã xong #${doneIdx}` : "Đã nộp!");
    }
  };

  $("btnConfirmPaidNext").addEventListener("click", () => {
    if (state.meta.awaitingOpened === false && state.meta.awaitingId) {
      cancelAutoNextCountdown();
      openBidvForItem(state.meta.awaitingId, state.meta.loopActive);
      return;
    }
    markCurrentDoneAndAdvance();
  });

  $("btnConfirmRetry").addEventListener("click", () => {
    if (state.meta.awaitingOpened === false) {
      markCurrentDoneAndAdvance();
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

  $("btnQuickSkipConfirm").addEventListener("click", () => {
    cancelAutoNextCountdown();
    if (!state.meta.awaitingId) return;
    const id = state.meta.awaitingId;
    const it = state.items.find((x) => x.id === id);
    const skipIdx = state.items.findIndex((x) => x.id === id) + 1;
    if (!it) return;

    it.status = "issue";
    it.done = false;
    it.issueReason = state.ui.selectedConfirmReason || "Lỗi / bỏ qua";
    it.issueNote = $("issueNoteInput").value.trim();
    it.paidAt = null;
    state.meta.awaitingId = null;

    if (state.meta.loopActive) {
      const nextPending = getOrderedPending();
      if (nextPending.length > 0 && state.meta.autoOpenBank !== false) {
        saveItem(it).catch(() => {});
        openBidvForItem(nextPending[0].id, true);
        return;
      }
      Promise.all([saveItem(it), saveMeta()])
        .then(() => notifyOtherTabs())
        .catch(() => {});
      advanceLoopOrFinish(skipIdx > 0 ? `Bỏ qua #${skipIdx}` : "Đã bỏ qua");
    } else {
      Promise.all([saveItem(it), saveMeta()])
        .then(() => notifyOtherTabs())
        .catch(() => {});
      renderAll();
      closeSheet($("confirmReturnModal"));
      showToast(skipIdx > 0 ? `Đã bỏ qua #${skipIdx}` : "Đã lưu lỗi");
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

  // Backdrop tap & swipe-down dismiss
  [$("bankPickerModal"), $("settingsModal"), $("pasteModal"), $("issueModal"), $("detailModal")].forEach((m) => {
    m.addEventListener("click", (e) => {
      if (e.target === m) {
        closeSheet(m, m === $("detailModal") || m === $("issueModal") ? afterCloseDeferred : undefined);
      }
    });
    enableSwipeToDismiss(m, m === $("detailModal") || m === $("issueModal") ? afterCloseDeferred : undefined);
  });

  // Cross-tab sync + BIDV return detection (coalesced, zero redundant DB reads)
  if (syncChannel) {
    syncChannel.onmessage = () => {
      dirtyFromOtherTab = true;
      if (document.visibilityState === "visible") syncFromDBIfNeeded();
    };
  }
  const onReturnToTab = async () => {
    const now = Date.now();
    if (now - lastReturnHandledAt < 250) return;
    lastReturnHandledAt = now;
    await syncFromDBIfNeeded();
    syncWakeLock(state.meta.loopActive);
    scheduleConfirmCheck();
  };
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") onReturnToTab();
    else cancelAutoNextCountdown();
  });
  window.addEventListener("focus", () => onReturnToTab());
  window.addEventListener("pageshow", () => onReturnToTab());

  if (window.matchMedia) {
    window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
      if ((state.meta.theme || "auto") === "auto") applyTheme("auto");
    });
  }
}

/* -------------------- Bootstrap -------------------- */
async function bootstrap() {
  mountIcons();
  initToast();
  bindEvents();

  const mig = await loadInitialState();
  const activeApp = getPaymentAppInfo(state.meta.paymentApp);
  state.meta.paymentApp = activeApp.id;
  applyBankAccent(activeApp.id);
  applyTheme(state.meta.theme);
  renderAll(true);

  if (mig && mig.migrated) {
    showToast(`Đã khôi phục ${mig.items} đơn cũ`);
  }

  refreshBanksIfOnline(() => renderAll());

  if ("serviceWorker" in navigator) {
    const isSecure =
      window.location.protocol === "https:" || ["localhost", "127.0.0.1"].includes(window.location.hostname);
    if (isSecure) {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    }
  }

  if (window.location.search.includes("shared=")) {
    try {
      window.history.replaceState({}, "", window.location.pathname);
    } catch (_) {}
    const sharedFiles = await consumeSharedFilesFromCache();
    if (sharedFiles.length > 0) await handleImageFiles(sharedFiles);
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
