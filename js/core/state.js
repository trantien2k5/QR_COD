/* State quản lý dữ liệu tập trung, đồng bộ với IndexedDB */

import { BUILTIN_BANKS, DEFAULT_META } from "../config/constants.js";
import * as db from "./db.js";
import { itemSignature } from "./utils.js";

export const state = {
  bankMap: { ...BUILTIN_BANKS },
  items: [],
  scanLog: [],
  meta: { ...DEFAULT_META },
  ui: {
    activeTab: "orders", // orders | log | summary | settings
    currentFilter: "pending", // pending | issue | done | all
    currentLogFilter: "all", // all | added | duplicate | failed
    searchQuery: "",
    logSearchQuery: "",
    visibleLimit: 80,
    activeDetailId: null,
    activeIssueItemId: null,
    selectedConfirmReason: null,
    selectedModalReason: null,
    confirmDeferredByCopy: false,
    nextOrderSeq: 1,
  },
  storage: {
    engine: "IndexedDB",
    usage: 0,
    quota: 0,
    persisted: false,
    supported: false,
  },
  savedDirName: "",
};

// O(1) duplicate lookup indexes
const rawIndex = new Set();
const sigIndex = new Set();

export function rebuildDedupeIndexes() {
  rawIndex.clear();
  sigIndex.clear();
  for (const it of state.items) {
    if (it.raw) rawIndex.add(it.raw);
    sigIndex.add(itemSignature(it));
  }
}

export function registerDedupeKey(item) {
  if (item.raw) rawIndex.add(item.raw);
  sigIndex.add(itemSignature(item));
}

export function isDuplicateFast(parsedItem) {
  if (parsedItem.raw && rawIndex.has(parsedItem.raw)) return true;
  return sigIndex.has(itemSignature(parsedItem));
}

export function getFileFingerprint(file) {
  return `${file.name}|${file.size}|${file.lastModified || 0}`;
}

export function hasImportedFile(file) {
  const map = state.meta.importedFileKeys;
  if (!map || typeof map !== "object") return false;
  return Boolean(map[getFileFingerprint(file)]);
}

export function markFileImported(file, itemId) {
  if (!state.meta.importedFileKeys || typeof state.meta.importedFileKeys !== "object") {
    state.meta.importedFileKeys = {};
  }
  state.meta.importedFileKeys[getFileFingerprint(file)] = itemId;
}

function unmarkFileKeysForIds(idSet) {
  const map = state.meta.importedFileKeys;
  if (!map || typeof map !== "object") return;
  for (const [k, v] of Object.entries(map)) {
    if (idSet.has(v)) delete map[k];
  }
}

export function normalizeItem(it, fallbackSeq = null) {
  const status = it.status ? it.status : it.done ? "done" : "pending";
  return {
    ...it,
    status,
    done: status === "done",
    issueReason: it.issueReason || "",
    issueNote: it.issueNote || "",
    attempts: Number(it.attempts) || 0,
    scanCount: Math.max(1, Number(it.scanCount) || 1),
    lastScannedAt: it.lastScannedAt || it.createdAt || Date.now(),
    sourceFile: it.sourceFile || "",
    lastAttemptAt: it.lastAttemptAt || null,
    paidAt: it.paidAt || null,
    orderSeq: Number.isFinite(it.orderSeq) ? it.orderSeq : fallbackSeq,
  };
}

export async function loadInitialState() {
  await db.initDatabase();
  const mig = await db.migrateFromLocalStorageIfNeeded(normalizeItem);

  const [cachedBanks, savedMeta, savedItems, savedLog, storageEst] = await Promise.all([
    db.getMetaValue("banksCache"),
    db.getMetaValue("appMeta"),
    db.getAllItems(),
    db.getAllScanLog(),
    db.getStorageEstimate(),
  ]);

  if (cachedBanks && typeof cachedBanks === "object") {
    state.bankMap = { ...BUILTIN_BANKS };
    for (const [bin, info] of Object.entries(cachedBanks)) {
      state.bankMap[bin] = {
        ...(BUILTIN_BANKS[bin] || {}),
        ...info,
      };
    }
  }

  if (savedMeta && typeof savedMeta === "object") {
    state.meta = {
      ...DEFAULT_META,
      ...savedMeta,
      failedFiles: Array.isArray(savedMeta.failedFiles) ? savedMeta.failedFiles : [],
      importedFileKeys:
        savedMeta.importedFileKeys && typeof savedMeta.importedFileKeys === "object"
          ? savedMeta.importedFileKeys
          : {},
    };
  }

  state.items = Array.isArray(savedItems)
    ? savedItems.map((it, idx) => normalizeItem(it, idx + 1))
    : [];
  rebuildDedupeIndexes();

  let maxSeq = 0;
  for (const it of state.items) {
    if (Number.isFinite(it.orderSeq) && it.orderSeq > maxSeq) maxSeq = it.orderSeq;
  }
  state.ui.nextOrderSeq = maxSeq + 1;

  state.scanLog = Array.isArray(savedLog) ? savedLog : [];
  state.storage = storageEst;

  // Tải tên thư mục QR đã nhớ (nếu có)
  try {
    const dirHandle = await db.loadDirHandle();
    state.savedDirName = dirHandle && dirHandle.name ? dirHandle.name : "";
  } catch (_) {
    state.savedDirName = "";
  }

  return mig;
}

export async function optimizeBrowserMemory() {
  // 1. Cắt nhật ký quá 5.000 dòng để chống phình DB
  const prunedLogs = await db.pruneScanLogToLimit(db.MAX_SCAN_LOG_KEEP);
  if (prunedLogs > 0) {
    state.scanLog.length = Math.min(state.scanLog.length, db.MAX_SCAN_LOG_KEEP);
  }

  // 2. Dọn fingerprint file mồ côi (giữ lại đúng file của bill còn tồn tại)
  const validIds = new Set(state.items.map((it) => it.id));
  const map = state.meta.importedFileKeys;
  let prunedKeys = 0;
  if (map && typeof map === "object") {
    for (const [k, v] of Object.entries(map)) {
      if (v !== "dup" && !validIds.has(v)) {
        delete map[k];
        prunedKeys++;
      } else if (v === "dup" && validIds.size === 0) {
        delete map[k];
        prunedKeys++;
      }
    }
    if (prunedKeys > 0) await saveMeta();
  }

  // 3. Dọn cache tạm Share Target (nếu sót lại)
  const prunedCache = await db.clearShareTempCache();

  await refreshStorageEstimate();
  return { prunedLogs, prunedKeys, prunedCache };
}

export async function refreshStorageEstimate() {
  state.storage = await db.getStorageEstimate();
  return state.storage;
}

/* Đồng bộ lại state mới nhất từ IndexedDB (dùng khi quay lại tab cũ / đa tab) */
export async function reloadStateFromDB() {
  const [savedMeta, savedItems, savedLog] = await Promise.all([
    db.getMetaValue("appMeta"),
    db.getAllItems(),
    db.getAllScanLog(),
  ]);

  if (savedMeta && typeof savedMeta === "object") {
    state.meta = {
      ...DEFAULT_META,
      ...savedMeta,
      failedFiles: Array.isArray(savedMeta.failedFiles) ? savedMeta.failedFiles : [],
      importedFileKeys:
        savedMeta.importedFileKeys && typeof savedMeta.importedFileKeys === "object"
          ? savedMeta.importedFileKeys
          : {},
    };
  }

  state.items = Array.isArray(savedItems)
    ? savedItems.map((it, idx) => normalizeItem(it, idx + 1))
    : [];
  rebuildDedupeIndexes();

  let maxSeq = 0;
  for (const it of state.items) {
    if (Number.isFinite(it.orderSeq) && it.orderSeq > maxSeq) maxSeq = it.orderSeq;
  }
  state.ui.nextOrderSeq = maxSeq + 1;
  state.scanLog = Array.isArray(savedLog) ? savedLog : [];
}

export async function saveMeta() {
  await db.setMetaValue("appMeta", state.meta);
}

export async function saveItem(item) {
  await db.putItem(item);
}

export async function saveItems(list) {
  await db.putItems(list);
}

export async function replaceItems(list) {
  state.items = list;
  rebuildDedupeIndexes();
  let maxSeq = 0;
  for (const it of state.items) {
    if (Number.isFinite(it.orderSeq) && it.orderSeq > maxSeq) maxSeq = it.orderSeq;
  }
  state.ui.nextOrderSeq = maxSeq + 1;
  await db.replaceAllItems(state.items);
}

export async function deleteItemsByIds(ids) {
  if (!ids || ids.length === 0) return;
  const idSet = new Set(ids);
  state.items = state.items.filter((it) => !idSet.has(it.id));
  rebuildDedupeIndexes();
  unmarkFileKeysForIds(idSet);
  if (state.meta.awaitingId && idSet.has(state.meta.awaitingId)) {
    state.meta.awaitingId = null;
  }
  await Promise.all([db.deleteItemsByIds(ids), saveMeta()]);
}

export async function deleteSingleItem(id) {
  const idx = state.items.findIndex((it) => it.id === id);
  if (idx < 0) return null;
  const removed = state.items.splice(idx, 1)[0];
  rebuildDedupeIndexes();

  // Giữ lại fingerprint bị xóa để hoàn tác khôi phục lại được
  const removedFileKeys = [];
  const map = state.meta.importedFileKeys;
  if (map && typeof map === "object") {
    for (const [k, v] of Object.entries(map)) {
      if (v === id) {
        removedFileKeys.push(k);
        delete map[k];
      }
    }
  }

  const hadAwaiting = state.meta.awaitingId === id;
  if (hadAwaiting) state.meta.awaitingId = null;
  await Promise.all([db.deleteItemsByIds([id]), saveMeta()]);
  return { item: removed, index: idx, hadAwaiting, removedFileKeys };
}

export async function restoreDeletedItem({ item, index, hadAwaiting, removedFileKeys }) {
  if (!item) return;
  const insertAt = Math.min(Math.max(0, index), state.items.length);
  state.items.splice(insertAt, 0, item);
  registerDedupeKey(item);
  if (Array.isArray(removedFileKeys) && removedFileKeys.length > 0) {
    if (!state.meta.importedFileKeys) state.meta.importedFileKeys = {};
    for (const k of removedFileKeys) state.meta.importedFileKeys[k] = item.id;
  }
  if (hadAwaiting) state.meta.awaitingId = item.id;
  await Promise.all([db.putItem(item), saveMeta()]);
}

export async function saveBanksCache(freshMap) {
  await db.setMetaValue("banksCache", freshMap);
}

export async function addScanLogEntry(entry) {
  const record = buildScanLogRecord(entry);
  state.scanLog.unshift(record);
  await db.putScanLogEntry(record);
  return record;
}

export function buildScanLogRecord(entry) {
  return {
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    at: Date.now(),
    source: entry.source || "Ảnh",
    fileName: entry.fileName || "",
    outcome: entry.outcome, // added | duplicate | unreadable | invalid | error
    detail: entry.detail || "",
    rawSnippet: entry.rawSnippet ? String(entry.rawSnippet).slice(0, 120) : "",
    linkedItemId: entry.linkedItemId || null,
  };
}

export async function flushBatchToDB(newItems, newLogEntries) {
  const tasks = [];
  if (newItems && newItems.length > 0) tasks.push(db.putItems(newItems));
  if (newLogEntries && newLogEntries.length > 0) tasks.push(db.putScanLogEntries(newLogEntries));
  if (tasks.length > 0) await Promise.all(tasks);
}

export async function replaceScanLog(entries) {
  state.scanLog = entries;
  await db.replaceAllScanLog(entries);
}

export async function clearScanLog() {
  state.scanLog = [];
  await db.clearScanLogStore();
}

export async function resetAllData() {
  state.items = [];
  state.scanLog = [];
  rebuildDedupeIndexes();
  state.meta = {
    ...DEFAULT_META,
    importedFileKeys: {},
    theme: state.meta.theme,
    sortMode: state.meta.sortMode,
    autoNextEnabled: state.meta.autoNextEnabled,
  };
  state.ui.nextOrderSeq = 1;
  state.ui.visibleLimit = 80;
  await db.clearAllStores();
  await saveMeta();
}

export function findDuplicateIndex(parsedItem) {
  const sig = itemSignature(parsedItem);
  return state.items.findIndex((it) => it.raw === parsedItem.raw || itemSignature(it) === sig);
}

export function recordFailedFile(name, reason) {
  const existing = state.meta.failedFiles.find((f) => f.name === name);
  if (existing) {
    existing.reason = reason;
    existing.attempts = (Number(existing.attempts) || 1) + 1;
    existing.at = Date.now();
  } else {
    state.meta.failedFiles.push({ name, reason, attempts: 1, at: Date.now() });
  }
}

export function getStats() {
  let pendingCount = 0;
  let pendingAmount = 0;
  let issueCount = 0;
  let issueAmount = 0;
  let doneCount = 0;
  let doneAmount = 0;

  for (const it of state.items) {
    const amt = it.amount || 0;
    if (it.status === "done") {
      doneCount++;
      doneAmount += amt;
    } else if (it.status === "issue") {
      issueCount++;
      issueAmount += amt;
    } else {
      pendingCount++;
      pendingAmount += amt;
    }
  }

  return {
    pendingCount,
    pendingAmount,
    issueCount,
    issueAmount,
    doneCount,
    doneAmount,
    totalCount: state.items.length,
    totalAmount: pendingAmount + issueAmount + doneAmount,
  };
}

export function getScanLogCounts() {
  let added = 0;
  let duplicate = 0;
  let failed = 0;
  for (const entry of state.scanLog) {
    if (entry.outcome === "added") added++;
    else if (entry.outcome === "duplicate") duplicate++;
    else failed++;
  }
  return { total: state.scanLog.length, added, duplicate, failed };
}

export function getOrderedPending() {
  const list = state.items.filter((it) => it.status === "pending");
  if (state.meta.sortMode === "asc") {
    return [...list].sort((a, b) => (a.amount || 0) - (b.amount || 0));
  }
  if (state.meta.sortMode === "desc") {
    return [...list].sort((a, b) => (b.amount || 0) - (a.amount || 0));
  }
  return list;
}

export function getFilteredEntries() {
  const q = state.ui.searchQuery.trim().toLowerCase();
  let entries = state.items.map((it, idx) => ({ it, index: idx + 1 }));

  if (state.meta.sortMode === "asc") {
    entries.sort((a, b) => (a.it.amount || 0) - (b.it.amount || 0));
  } else if (state.meta.sortMode === "desc") {
    entries.sort((a, b) => (b.it.amount || 0) - (a.it.amount || 0));
  }

  return entries.filter(({ it }) => {
    if (state.ui.currentFilter !== "all" && it.status !== state.ui.currentFilter) return false;
    if (!q) return true;
    const hay = `${it.bankName} ${it.bankCode} ${it.bin} ${it.account} ${it.amount} ${it.memo} ${it.beneficiary} ${it.sourceFile} ${it.issueReason} ${it.issueNote}`.toLowerCase();
    return hay.includes(q);
  });
}
