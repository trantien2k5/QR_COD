/* IndexedDB Storage Engine — lưu trữ dung lượng lớn, không bị giới hạn 5MB như localStorage */

import { DB_NAME, DB_VERSION, LEGACY_STORAGE_KEYS } from "../config/constants.js";

let dbPromise = null;
let fallbackMode = false;

function openIDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) {
      reject(new Error("Trình duyệt không hỗ trợ IndexedDB"));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains("items")) {
        const itemsStore = db.createObjectStore("items", { keyPath: "id" });
        itemsStore.createIndex("status", "status", { unique: false });
        itemsStore.createIndex("createdAt", "createdAt", { unique: false });
        itemsStore.createIndex("orderSeq", "orderSeq", { unique: false });
      }
      if (!db.objectStoreNames.contains("scanLog")) {
        const logStore = db.createObjectStore("scanLog", { keyPath: "id" });
        logStore.createIndex("at", "at", { unique: false });
        logStore.createIndex("outcome", "outcome", { unique: false });
      }
      if (!db.objectStoreNames.contains("meta")) {
        db.createObjectStore("meta", { keyPath: "key" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("Không mở được IndexedDB"));
  });
  return dbPromise;
}

function txDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error("Giao dịch DB bị hủy"));
  });
}

function reqPromise(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function initDatabase() {
  try {
    await openIDB();
    fallbackMode = false;
    await requestPersistentStorage();
    return { engine: "IndexedDB", ok: true };
  } catch (err) {
    console.warn("IndexedDB không khả dụng, fallback sang bộ nhớ tạm:", err);
    fallbackMode = true;
    return { engine: "Memory", ok: false, error: err?.message || "" };
  }
}

export function isUsingIndexedDB() {
  return !fallbackMode;
}

export async function requestPersistentStorage() {
  try {
    if (navigator.storage && typeof navigator.storage.persist === "function") {
      const already = await navigator.storage.persisted();
      if (already) return true;
      return await navigator.storage.persist();
    }
  } catch (_) {}
  return false;
}

export async function getStorageEstimate() {
  const result = {
    engine: fallbackMode ? "Bộ nhớ tạm" : "IndexedDB",
    usage: 0,
    quota: 0,
    persisted: false,
    supported: false,
  };
  try {
    if (navigator.storage && typeof navigator.storage.estimate === "function") {
      const est = await navigator.storage.estimate();
      result.usage = est.usage || 0;
      result.quota = est.quota || 0;
      result.supported = true;
    }
    if (navigator.storage && typeof navigator.storage.persisted === "function") {
      result.persisted = await navigator.storage.persisted();
    }
  } catch (_) {}
  return result;
}

/* -------------------- Items CRUD -------------------- */

export async function getAllItems() {
  if (fallbackMode) return [];
  const db = await openIDB();
  const tx = db.transaction("items", "readonly");
  const rows = await reqPromise(tx.objectStore("items").getAll());
  return (rows || []).sort((a, b) => {
    const sa = Number.isFinite(a.orderSeq) ? a.orderSeq : a.createdAt || 0;
    const sb = Number.isFinite(b.orderSeq) ? b.orderSeq : b.createdAt || 0;
    return sa - sb;
  });
}

export async function putItem(item) {
  if (fallbackMode) return;
  const db = await openIDB();
  const tx = db.transaction("items", "readwrite");
  tx.objectStore("items").put(item);
  await txDone(tx);
}

export async function putItems(list) {
  if (fallbackMode || !list || list.length === 0) return;
  const db = await openIDB();
  const tx = db.transaction("items", "readwrite");
  const store = tx.objectStore("items");
  for (const item of list) store.put(item);
  await txDone(tx);
}

export async function replaceAllItems(list) {
  if (fallbackMode) return;
  const db = await openIDB();
  const tx = db.transaction("items", "readwrite");
  const store = tx.objectStore("items");
  store.clear();
  for (const item of list || []) store.put(item);
  await txDone(tx);
}

export async function deleteItemsByIds(ids) {
  if (fallbackMode || !ids || ids.length === 0) return;
  const db = await openIDB();
  const tx = db.transaction("items", "readwrite");
  const store = tx.objectStore("items");
  for (const id of ids) store.delete(id);
  await txDone(tx);
}

export async function clearItemsStore() {
  if (fallbackMode) return;
  const db = await openIDB();
  const tx = db.transaction("items", "readwrite");
  tx.objectStore("items").clear();
  await txDone(tx);
}

/* -------------------- ScanLog CRUD (không giới hạn 1000 dòng) -------------------- */

export async function getAllScanLog() {
  if (fallbackMode) return [];
  const db = await openIDB();
  const tx = db.transaction("scanLog", "readonly");
  const rows = await reqPromise(tx.objectStore("scanLog").getAll());
  return (rows || []).sort((a, b) => (b.at || 0) - (a.at || 0));
}

export async function putScanLogEntry(entry) {
  if (fallbackMode) return;
  const db = await openIDB();
  const tx = db.transaction("scanLog", "readwrite");
  tx.objectStore("scanLog").put(entry);
  await txDone(tx);
}

export async function putScanLogEntries(entries) {
  if (fallbackMode || !entries || entries.length === 0) return;
  const db = await openIDB();
  const tx = db.transaction("scanLog", "readwrite");
  const store = tx.objectStore("scanLog");
  for (const e of entries) store.put(e);
  await txDone(tx);
}

export async function replaceAllScanLog(entries) {
  if (fallbackMode) return;
  const db = await openIDB();
  const tx = db.transaction("scanLog", "readwrite");
  const store = tx.objectStore("scanLog");
  store.clear();
  for (const e of entries || []) store.put(e);
  await txDone(tx);
}

export async function clearScanLogStore() {
  if (fallbackMode) return;
  const db = await openIDB();
  const tx = db.transaction("scanLog", "readwrite");
  tx.objectStore("scanLog").clear();
  await txDone(tx);
}

/* -------------------- Meta KV Store -------------------- */

export async function getMetaValue(key) {
  if (fallbackMode) return undefined;
  const db = await openIDB();
  const tx = db.transaction("meta", "readonly");
  const row = await reqPromise(tx.objectStore("meta").get(key));
  return row ? row.value : undefined;
}

export async function setMetaValue(key, value) {
  if (fallbackMode) return;
  const db = await openIDB();
  const tx = db.transaction("meta", "readwrite");
  tx.objectStore("meta").put({ key, value });
  await txDone(tx);
}

export async function clearAllStores() {
  if (fallbackMode) return;
  const db = await openIDB();
  const tx = db.transaction(["items", "scanLog", "meta"], "readwrite");
  tx.objectStore("items").clear();
  tx.objectStore("scanLog").clear();
  await txDone(tx);
}

/* -------------------- Dọn tối ưu bộ nhớ & chống tràn -------------------- */

export const MAX_SCAN_LOG_KEEP = 5000;
export const SHARE_CACHE_NAME = "qr-cod-share-tmp-v1";

export async function pruneScanLogToLimit(maxKeep = MAX_SCAN_LOG_KEEP) {
  if (fallbackMode) return 0;
  const all = await getAllScanLog();
  if (all.length <= maxKeep) return 0;
  const toDelete = all.slice(maxKeep);
  const db = await openIDB();
  const tx = db.transaction("scanLog", "readwrite");
  const store = tx.objectStore("scanLog");
  for (const row of toDelete) store.delete(row.id);
  await txDone(tx);
  return toDelete.length;
}

export async function clearShareTempCache() {
  try {
    if (!("caches" in window)) return 0;
    const has = await caches.has(SHARE_CACHE_NAME);
    if (!has) return 0;
    const cache = await caches.open(SHARE_CACHE_NAME);
    const keys = await cache.keys();
    await caches.delete(SHARE_CACHE_NAME);
    return keys.length;
  } catch (_) {
    return 0;
  }
}

export async function consumeSharedFilesFromCache() {
  try {
    if (!("caches" in window)) return [];
    const has = await caches.has(SHARE_CACHE_NAME);
    if (!has) return [];
    const cache = await caches.open(SHARE_CACHE_NAME);
    const keys = await cache.keys();
    const files = [];
    for (const req of keys) {
      const resp = await cache.match(req);
      if (!resp) continue;
      const blob = await resp.blob();
      const rawName = resp.headers.get("X-File-Name") || "shared.jpg";
      let name = "shared.jpg";
      try { name = decodeURIComponent(rawName); } catch (_) {}
      files.push(new File([blob], name, { type: blob.type || "image/jpeg", lastModified: Date.now() }));
    }
    // Dọn sạch ngay sau khi đọc vào RAM -> 0 byte rác!
    await caches.delete(SHARE_CACHE_NAME);
    return files;
  } catch (_) {
    return [];
  }
}

/* -------------------- Lưu / Đọc DirectoryHandle (nhớ thư mục QR 1 chạm) -------------------- */

export async function saveDirHandle(handle) {
  await setMetaValue("savedDirHandle", handle || null);
}

export async function loadDirHandle() {
  return await getMetaValue("savedDirHandle");
}

/* -------------------- Kiểm tra chi tiết bộ nhớ đang lưu gì -------------------- */

function approxJsonBytes(obj) {
  try {
    return new Blob([JSON.stringify(obj ?? null)]).size;
  } catch (_) {
    return 0;
  }
}

export async function getDetailedStorageBreakdown(stateRef) {
  const est = await getStorageEstimate();
  let shareTmpCount = 0;
  try {
    if ("caches" in window && (await caches.has(SHARE_CACHE_NAME))) {
      const c = await caches.open(SHARE_CACHE_NAME);
      shareTmpCount = (await c.keys()).length;
    }
  } catch (_) {}

  const dirHandle = await loadDirHandle().catch(() => null);
  const banksCache = await getMetaValue("banksCache").catch(() => null);

  return {
    estimate: est,
    itemsCount: stateRef.items.length,
    itemsBytes: approxJsonBytes(stateRef.items),
    logCount: stateRef.scanLog.length,
    logBytes: approxJsonBytes(stateRef.scanLog),
    fileKeysCount: stateRef.meta.importedFileKeys ? Object.keys(stateRef.meta.importedFileKeys).length : 0,
    fileKeysBytes: approxJsonBytes(stateRef.meta.importedFileKeys || {}),
    failedCount: Array.isArray(stateRef.meta.failedFiles) ? stateRef.meta.failedFiles.length : 0,
    failedBytes: approxJsonBytes(stateRef.meta.failedFiles || []),
    banksCount: banksCache && typeof banksCache === "object" ? Object.keys(banksCache).length : 0,
    banksBytes: approxJsonBytes(banksCache || {}),
    shareTmpCount,
    savedDirName: dirHandle && dirHandle.name ? dirHandle.name : "",
  };
}

/* -------------------- Tự động migrate từ localStorage v1/v2 -------------------- */

export async function migrateFromLocalStorageIfNeeded(normalizeItemFn) {
  if (fallbackMode) return { migrated: false, items: 0, logs: 0 };
  try {
    const already = await getMetaValue("migratedFromLocalStorage");
    if (already) return { migrated: false, items: 0, logs: 0 };

    const rawItems = localStorage.getItem(LEGACY_STORAGE_KEYS.items);
    const rawMeta = localStorage.getItem(LEGACY_STORAGE_KEYS.meta);
    const rawBanks = localStorage.getItem(LEGACY_STORAGE_KEYS.banks);

    let migratedItems = 0;
    let migratedLogs = 0;

    if (rawItems) {
      const parsed = JSON.parse(rawItems);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const normalized = parsed.map((it, idx) => ({
          ...normalizeItemFn(it),
          orderSeq: idx + 1,
        }));
        await putItems(normalized);
        migratedItems = normalized.length;
      }
    }

    if (rawMeta) {
      const parsedMeta = JSON.parse(rawMeta);
      if (parsedMeta && typeof parsedMeta === "object") {
        if (Array.isArray(parsedMeta.scanLog) && parsedMeta.scanLog.length > 0) {
          await replaceAllScanLog(parsedMeta.scanLog);
          migratedLogs = parsedMeta.scanLog.length;
        }
        const { scanLog, ...restMeta } = parsedMeta;
        await setMetaValue("appMeta", restMeta);
      }
    }

    if (rawBanks) {
      const parsedBanks = JSON.parse(rawBanks);
      if (parsedBanks && typeof parsedBanks === "object") {
        await setMetaValue("banksCache", parsedBanks);
      }
    }

    await setMetaValue("migratedFromLocalStorage", true);
    try {
      localStorage.setItem(LEGACY_STORAGE_KEYS.migratedFlag, "1");
    } catch (_) {}

    return { migrated: migratedItems > 0 || migratedLogs > 0, items: migratedItems, logs: migratedLogs };
  } catch (err) {
    console.warn("Lỗi migrate localStorage -> IndexedDB:", err);
    return { migrated: false, items: 0, logs: 0 };
  }
}
