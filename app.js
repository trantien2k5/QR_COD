/* QR COD -> BIDV v2 | Vòng lặp khép kín, xử lý lỗi phát sinh, báo cáo đối soát ca */
(() => {
  "use strict";

  const STORAGE_KEY = "qr_cod_bidv_items_v1";
  const META_KEY = "qr_cod_bidv_meta_v2";
  const BANKS_CACHE_KEY = "qr_cod_vietqr_banks_v1";
  const JSQR_CDN = "https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.min.js";

  const ISSUE_REASONS = [
    "VA hết hạn / đã đóng",
    "BIDV không tự điền",
    "Sai số tiền / thông tin",
    "Hết tiền / vượt hạn mức",
    "Lỗi mạng / bảo trì",
    "Khác",
  ];

  // Danh sách ngân hàng VN phổ biến (BIN -> mã VietQR + tên ngắn)
  const BUILTIN_BANKS = {
    "970415": { code: "icb", shortName: "VietinBank" },
    "970436": { code: "vcb", shortName: "Vietcombank" },
    "970418": { code: "bidv", shortName: "BIDV" },
    "970405": { code: "vba", shortName: "Agribank" },
    "970448": { code: "ocb", shortName: "OCB" },
    "970422": { code: "mb", shortName: "MBBank" },
    "970407": { code: "tcb", shortName: "Techcombank" },
    "970416": { code: "acb", shortName: "ACB" },
    "970432": { code: "vpb", shortName: "VPBank" },
    "970423": { code: "tpb", shortName: "TPBank" },
    "970403": { code: "stb", shortName: "Sacombank" },
    "970437": { code: "hdb", shortName: "HDBank" },
    "970454": { code: "vccb", shortName: "VietCapitalBank" },
    "970429": { code: "scb", shortName: "SCB" },
    "970441": { code: "vib", shortName: "VIB" },
    "970443": { code: "shb", shortName: "SHB" },
    "970431": { code: "eib", shortName: "Eximbank" },
    "970426": { code: "msb", shortName: "MSB" },
    "546034": { code: "cake", shortName: "CAKE" },
    "546035": { code: "ubank", shortName: "Ubank" },
    "963388": { code: "timo", shortName: "Timo" },
    "970449": { code: "lpb", shortName: "LPBank" },
    "970440": { code: "seab", shortName: "SeABank" },
    "970425": { code: "abb", shortName: "ABBANK" },
    "970409": { code: "bab", shortName: "BacABank" },
    "970428": { code: "nab", shortName: "NamABank" },
    "970412": { code: "pvcb", shortName: "PVcomBank" },
    "970419": { code: "ncb", shortName: "NCB" },
    "970424": { code: "shbvn", shortName: "ShinhanBank" },
    "970430": { code: "pgb", shortName: "PGBank" },
    "970433": { code: "vietbank", shortName: "VietBank" },
    "970438": { code: "bvb", shortName: "BaoVietBank" },
    "970427": { code: "vab", shortName: "VietABank" },
    "970452": { code: "klb", shortName: "KienLongBank" },
    "970400": { code: "sgicb", shortName: "SaigonBank" },
    "970406": { code: "dob", shortName: "DongABank" },
    "970408": { code: "gpb", shortName: "GPBank" },
    "970414": { code: "oceanbank", shortName: "OceanBank" },
    "970434": { code: "ivb", shortName: "IndovinaBank" },
    "970439": { code: "pbvn", shortName: "PublicBank" },
    "970457": { code: "wvn", shortName: "Woori" },
    "970458": { code: "uob", shortName: "UOB" },
    "970442": { code: "hlb", shortName: "HongLeong" },
    "970410": { code: "scvn", shortName: "StandardChartered" },
    "458761": { code: "hsbc", shortName: "HSBC" },
    "422589": { code: "cimb", shortName: "CIMB" },
    "668888": { code: "kbank", shortName: "KBank" },
    "971005": { code: "vtlMoney", shortName: "ViettelMoney" },
    "971011": { code: "vnptMoney", shortName: "VNPTMoney" },
  };

  const MAX_SCAN_LOG = 1000;

  let bankMap = { ...BUILTIN_BANKS };
  let items = [];
  let meta = {
    loopActive: false,
    awaitingId: null,
    loopStartedAt: null,
    loopCompletedInSession: 0,
    autoNextEnabled: false,
    sortMode: "order",
    failedFiles: [], // [{ name, reason, attempts, at }]
    scanLog: [], // [{ id, at, source, fileName, outcome, detail, rawSnippet, linkedItemId }]
  };

  let currentFilter = "pending";
  let currentLogFilter = "all";
  let searchQuery = "";
  let activeDetailId = null;
  let activeIssueItemId = null;
  let selectedConfirmReason = ISSUE_REASONS[0];
  let selectedModalReason = ISSUE_REASONS[0];
  let lastUndo = null;
  let confirmDeferredByCopy = false;
  let confirmDebounceTimer = null;
  let autoNextTimer = null;
  let autoNextTickTimer = null;
  let wakeLock = null;

  // Scanner state
  let scannerStream = null;
  let scannerRaf = null;
  let scannerActive = false;
  let scanFacingMode = "environment";
  let scanSessionNew = 0;
  let lastSeenRaw = "";
  let lastSeenAt = 0;
  let barcodeDetector = null;
  let jsQrLoadPromise = null;
  let torchOn = false;
  let audioCtx = null;

  const $ = (id) => document.getElementById(id);

  const el = {
    pendingCount: $("pendingCount"),
    pendingAmount: $("pendingAmount"),
    issueCount: $("issueCount"),
    issueAmount: $("issueAmount"),
    doneCount: $("doneCount"),
    doneAmount: $("doneAmount"),
    totalCount: $("totalCount"),
    totalAmount: $("totalAmount"),
    tabIssueBadge: $("tabIssueBadge"),
    shiftProgressWrap: $("shiftProgressWrap"),
    shiftProgressText: $("shiftProgressText"),
    shiftSpeedText: $("shiftSpeedText"),
    shiftProgressDone: $("shiftProgressDone"),
    shiftProgressIssue: $("shiftProgressIssue"),
    failedFilesBanner: $("failedFilesBanner"),
    failedFilesCount: $("failedFilesCount"),
    scanLogBar: $("scanLogBar"),
    scanLogTotal: $("scanLogTotal"),
    scanLogBreakdown: $("scanLogBreakdown"),
    scanLogModal: $("scanLogModal"),
    scanLogStatsLine: $("scanLogStatsLine"),
    scanLogList: $("scanLogList"),
    btnCloseScanLog: $("btnCloseScanLog"),
    btnExportScanLog: $("btnExportScanLog"),
    btnClearScanLog: $("btnClearScanLog"),
    btnOpenScanLogFromMenu: $("btnOpenScanLogFromMenu"),
    loopPanel: $("loopPanel"),
    btnStartLoop: $("btnStartLoop"),
    autoNextToggle: $("autoNextToggle"),
    loopHintText: $("loopHintText"),
    sortSelect: $("sortSelect"),
    qrList: $("qrList"),
    emptyState: $("emptyState"),
    searchInput: $("searchInput"),
    nextBar: $("nextBar"),
    nextBarLabel: $("nextBarLabel"),
    nextBarDetail: $("nextBarDetail"),
    btnPayNext: $("btnPayNext"),
    btnOpenScanner: $("btnOpenScanner"),
    imageInput: $("imageInput"),
    btnOpenPaste: $("btnOpenPaste"),
    btnOpenSummary: $("btnOpenSummary"),
    btnExport: $("btnExport"),
    btnClearMenu: $("btnClearMenu"),
    importProgress: $("importProgress"),
    importProgressText: $("importProgressText"),
    importProgressFill: $("importProgressFill"),
    scannerModal: $("scannerModal"),
    scannerVideo: $("scannerVideo"),
    btnCloseScanner: $("btnCloseScanner"),
    btnToggleTorch: $("btnToggleTorch"),
    btnSwitchCamera: $("btnSwitchCamera"),
    scanSessionCount: $("scanSessionCount"),
    scanFeedback: $("scanFeedback"),
    scannerEngine: $("scannerEngine"),
    pasteModal: $("pasteModal"),
    pasteTextarea: $("pasteTextarea"),
    btnClosePaste: $("btnClosePaste"),
    btnSubmitPaste: $("btnSubmitPaste"),
    detailModal: $("detailModal"),
    detailTitle: $("detailTitle"),
    detailBody: $("detailBody"),
    btnCloseDetail: $("btnCloseDetail"),
    detailOpenBidv: $("detailOpenBidv"),
    detailToggleDone: $("detailToggleDone"),
    detailMarkIssue: $("detailMarkIssue"),
    confirmReturnModal: $("confirmReturnModal"),
    confirmHeading: $("confirmHeading"),
    confirmMeta: $("confirmMeta"),
    confirmReturnInfo: $("confirmReturnInfo"),
    btnConfirmPause: $("btnConfirmPause"),
    autoCountdownWrap: $("autoCountdownWrap"),
    autoCountdownText: $("autoCountdownText"),
    autoCountdownBar: $("autoCountdownBar"),
    btnCancelAutoNext: $("btnCancelAutoNext"),
    btnConfirmPaidNext: $("btnConfirmPaidNext"),
    btnConfirmRetry: $("btnConfirmRetry"),
    btnToggleIssueBox: $("btnToggleIssueBox"),
    confirmIssueBox: $("confirmIssueBox"),
    issueChips: $("issueChips"),
    issueNoteInput: $("issueNoteInput"),
    btnSaveIssueNext: $("btnSaveIssueNext"),
    btnSaveIssuePause: $("btnSaveIssuePause"),
    btnConfirmCopy: $("btnConfirmCopy"),
    issueModal: $("issueModal"),
    issueModalTitle: $("issueModalTitle"),
    issueModalChips: $("issueModalChips"),
    issueModalNote: $("issueModalNote"),
    btnCloseIssueModal: $("btnCloseIssueModal"),
    btnIssueModalSave: $("btnIssueModalSave"),
    summaryModal: $("summaryModal"),
    summaryBody: $("summaryBody"),
    btnCloseSummary: $("btnCloseSummary"),
    btnRetryAllIssues: $("btnRetryAllIssues"),
    btnSummaryExport: $("btnSummaryExport"),
    btnSummaryClose2: $("btnSummaryClose2"),
    clearModal: $("clearModal"),
    btnCloseClear: $("btnCloseClear"),
    btnBackupJson: $("btnBackupJson"),
    restoreJsonInput: $("restoreJsonInput"),
    btnClearFailedFiles: $("btnClearFailedFiles"),
    btnClearDone: $("btnClearDone"),
    btnClearAll: $("btnClearAll"),
    toast: $("toast"),
    toastText: $("toastText"),
    toastUndo: $("toastUndo"),
    decodeCanvas: $("decodeCanvas"),
  };

  /* -------------------- VietQR / EMVCo Parser -------------------- */

  function parseTLV(str) {
    const map = {};
    let i = 0;
    while (i + 4 <= str.length) {
      const tag = str.slice(i, i + 2);
      const lenStr = str.slice(i + 2, i + 4);
      if (!/^\d{2}$/.test(lenStr)) break;
      const len = parseInt(lenStr, 10);
      const valueStart = i + 4;
      const valueEnd = valueStart + len;
      if (valueEnd > str.length) break;
      map[tag] = str.slice(valueStart, valueEnd);
      i = valueEnd;
    }
    return map;
  }

  function crc16Ccitt(str) {
    let crc = 0xffff;
    for (let i = 0; i < str.length; i++) {
      crc ^= str.charCodeAt(i) << 8;
      for (let j = 0; j < 8; j++) {
        crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
      }
    }
    return crc.toString(16).toUpperCase().padStart(4, "0");
  }

  function lookupBank(bin) {
    return bankMap[bin] || { code: "", shortName: bin ? `BIN ${bin}` : "Không rõ" };
  }

  function parseVietQR(rawInput, sourceFile = "") {
    const raw = (rawInput || "").trim();
    if (!raw.startsWith("000201")) {
      return { ok: false, error: "Không phải chuỗi VietQR/EMVCo (000201...)." };
    }

    let crcValid = true;
    const crcIdx = raw.lastIndexOf("6304");
    if (crcIdx >= 0 && crcIdx + 8 === raw.length) {
      const expected = raw.slice(crcIdx + 4).toUpperCase();
      const computed = crc16Ccitt(raw.slice(0, crcIdx + 4));
      crcValid = expected === computed;
    }

    const top = parseTLV(raw);

    let napasData = null;
    const merchantTags = ["38", ...Object.keys(top).filter((t) => Number(t) >= 26 && Number(t) <= 51 && t !== "38")];
    for (const tag of merchantTags) {
      if (!top[tag]) continue;
      const sub = parseTLV(top[tag]);
      const guid = (sub["00"] || "").toUpperCase();
      if (guid === "A000000727" || tag === "38") {
        napasData = sub;
        break;
      }
    }

    if (!napasData || !napasData["01"]) {
      return { ok: false, error: "Thiếu thông tin tài khoản VietQR/NAPAS." };
    }

    const ben = parseTLV(napasData["01"]);
    const bin = (ben["00"] || "").trim();
    const account = (ben["01"] || "").trim();
    const serviceCode = (napasData["02"] || "").trim();

    if (!bin || !account) {
      return { ok: false, error: "Thiếu mã ngân hàng hoặc STK." };
    }

    let amount = 0;
    if (top["54"]) {
      const parsed = Math.round(parseFloat(top["54"]));
      if (Number.isFinite(parsed) && parsed > 0) amount = parsed;
    }

    const beneficiary = (top["59"] || "").trim();
    let memo = "";
    if (top["62"]) {
      const add = parseTLV(top["62"]);
      memo = (add["08"] || add["05"] || add["01"] || "").trim();
    }

    const bank = lookupBank(bin);
    return {
      ok: true,
      data: {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        raw,
        bin,
        bankCode: bank.code,
        bankName: bank.shortName,
        account,
        serviceCode,
        amount,
        beneficiary,
        memo,
        crcValid,
        status: "pending", // pending | done | issue
        issueReason: "",
        issueNote: "",
        attempts: 0,
        scanCount: 1,
        lastScannedAt: Date.now(),
        sourceFile: sourceFile || "",
        createdAt: Date.now(),
        lastAttemptAt: null,
        paidAt: null,
      },
    };
  }

  function getReturnUrl() {
    // dl.vietqr.io bắt buộc phải có tham số `url` hợp lệ để kích hoạt trang autofill (HTTP 200),
    // nếu thiếu `url` hoặc dùng `localhost` thì nó chỉ 302 mở app BIDV trống không!
    const origin = window.location.origin;
    if (!origin || origin === "null" || origin.startsWith("file:")) {
      return "https://dl.vietqr.io/";
    }
    const base = window.location.hostname === "localhost"
      ? origin.replace("://localhost", "://127.0.0.1")
      : origin;
    return `${base}/?returned=1`;
  }

  function buildBidvDeeplink(item) {
    const bank = lookupBank(item.bin);
    const code = (item.bankCode || bank.code || "").toLowerCase();
    if (!code) return null;

    // Giữ nguyên ký tự @ trong ba=STK@bank, mã hóa khoảng trắng thành %20, và luôn truyền `url`
    const qs = [
      `app=bidv`,
      `ba=${encodeURIComponent(item.account)}@${encodeURIComponent(code)}`,
      ...(item.amount > 0 ? [`am=${encodeURIComponent(String(item.amount))}`] : []),
      ...(item.memo ? [`tn=${encodeURIComponent(item.memo)}`] : []),
      ...(item.beneficiary ? [`bn=${encodeURIComponent(item.beneficiary)}`] : []),
      `url=${encodeURIComponent(getReturnUrl())}`,
    ].join("&");
    return `https://dl.vietqr.io/pay?${qs}`;
  }

  /* -------------------- Lưu trữ & Migrate v1 -> v2 -------------------- */

  function normalizeItem(it) {
    const status = it.status
      ? it.status
      : it.done
        ? "done"
        : "pending";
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
    };
  }

  function loadBanksCache() {
    try {
      const cached = JSON.parse(localStorage.getItem(BANKS_CACHE_KEY) || "null");
      if (cached && typeof cached === "object") {
        bankMap = { ...BUILTIN_BANKS, ...cached };
      }
    } catch (_) {}
  }

  async function refreshBanksIfOnline() {
    if (!navigator.onLine) return;
    try {
      const res = await fetch("https://api.vietqr.io/v2/banks", { cache: "default" });
      if (!res.ok) return;
      const json = await res.json();
      if (!Array.isArray(json.data)) return;
      const fresh = {};
      for (const b of json.data) {
        if (b && b.bin && b.code) {
          fresh[String(b.bin)] = {
            code: String(b.code).toLowerCase(),
            shortName: b.shortName || b.name || String(b.code),
          };
        }
      }
      bankMap = { ...BUILTIN_BANKS, ...fresh };
      localStorage.setItem(BANKS_CACHE_KEY, JSON.stringify(fresh));
      let updated = false;
      for (const it of items) {
        const info = bankMap[it.bin];
        if (info && (!it.bankCode || it.bankName.startsWith("BIN "))) {
          it.bankCode = info.code;
          it.bankName = info.shortName;
          updated = true;
        }
      }
      if (updated) {
        saveAll();
        render();
      }
    } catch (_) {}
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) items = parsed.map(normalizeItem);
      }
    } catch (_) {
      items = [];
    }
    try {
      const rawMeta = localStorage.getItem(META_KEY);
      if (rawMeta) {
        const parsed = JSON.parse(rawMeta);
        if (parsed && typeof parsed === "object") {
          meta = {
            loopActive: Boolean(parsed.loopActive),
            awaitingId: parsed.awaitingId || null,
            loopStartedAt: parsed.loopStartedAt || null,
            loopCompletedInSession: Number(parsed.loopCompletedInSession) || 0,
            autoNextEnabled: Boolean(parsed.autoNextEnabled),
            sortMode: parsed.sortMode || "order",
            failedFiles: Array.isArray(parsed.failedFiles) ? parsed.failedFiles : [],
            scanLog: Array.isArray(parsed.scanLog) ? parsed.scanLog : [],
          };
        }
      }
    } catch (_) {}
    el.sortSelect.value = meta.sortMode;
    el.autoNextToggle.checked = meta.autoNextEnabled;
  }

  function saveAll() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
      localStorage.setItem(META_KEY, JSON.stringify(meta));
    } catch (_) {
      showToast("Bộ nhớ máy đầy! Hãy xuất CSV/JSON rồi dọn đơn cũ.");
    }
  }

  /* -------------------- Wake Lock (giữ sáng màn hình trong vòng lặp) -------------------- */

  async function syncWakeLock() {
    try {
      if (meta.loopActive && "wakeLock" in navigator && document.visibilityState === "visible") {
        if (!wakeLock) {
          wakeLock = await navigator.wakeLock.request("screen");
          wakeLock.addEventListener("release", () => { wakeLock = null; });
        }
      } else if (wakeLock) {
        await wakeLock.release();
        wakeLock = null;
      }
    } catch (_) {}
  }

  /* -------------------- Tiện ích -------------------- */

  function formatVND(amount) {
    return (Number(amount) || 0).toLocaleString("vi-VN") + " đ";
  }

  function formatDuration(ms) {
    const totalSec = Math.max(0, Math.round(ms / 1000));
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  function makeEl(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  let toastTimer = null;
  function showToast(msg, undoFn = null) {
    el.toastText.textContent = msg;
    lastUndo = undoFn;
    if (undoFn) {
      el.toastUndo.classList.remove("hidden");
    } else {
      el.toastUndo.classList.add("hidden");
    }
    el.toast.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.toast.classList.add("hidden");
      lastUndo = null;
    }, undoFn ? 4800 : 2800);
  }

  function feedbackBeep(isSuccess = true) {
    try {
      if (navigator.vibrate) navigator.vibrate(isSuccess ? 60 : [40, 40, 40]);
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === "suspended") audioCtx.resume();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = isSuccess ? "sine" : "triangle";
      osc.frequency.value = isSuccess ? 980 : 320;
      gain.gain.value = 0.08;
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + (isSuccess ? 0.09 : 0.14));
    } catch (_) {}
  }

  function itemSignature(d) {
    return `${d.bin}|${d.account}|${d.amount}|${d.memo}`;
  }

  function recordScanLog({ source, fileName, outcome, detail, rawSnippet = "", linkedItemId = null }) {
    meta.scanLog.unshift({
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      at: Date.now(),
      source: source || "Khác",
      fileName: fileName || "",
      outcome, // added | duplicate | unreadable | invalid | error
      detail: detail || "",
      rawSnippet: rawSnippet ? String(rawSnippet).slice(0, 80) : "",
      linkedItemId,
    });
    if (meta.scanLog.length > MAX_SCAN_LOG) {
      meta.scanLog.length = MAX_SCAN_LOG;
    }
  }

  function recordFailedFile(name, reason) {
    const existing = meta.failedFiles.find((f) => f.name === name);
    if (existing) {
      existing.reason = reason;
      existing.attempts = (Number(existing.attempts) || 1) + 1;
      existing.at = Date.now();
    } else {
      meta.failedFiles.push({ name, reason, attempts: 1, at: Date.now() });
    }
  }

  function getScanLogCounts() {
    let added = 0, duplicate = 0, failed = 0;
    for (const entry of meta.scanLog) {
      if (entry.outcome === "added") added++;
      else if (entry.outcome === "duplicate") duplicate++;
      else failed++;
    }
    return { total: meta.scanLog.length, added, duplicate, failed };
  }

  function addRawQR(raw, sourceFile = "", sourceType = "Khác") {
    const parsed = parseVietQR(raw, sourceFile);
    if (!parsed.ok) {
      recordScanLog({
        source: sourceType,
        fileName: sourceFile,
        outcome: "invalid",
        detail: parsed.error,
        rawSnippet: raw,
      });
      saveAll();
      render();
      return { status: "invalid", message: parsed.error };
    }

    const sig = itemSignature(parsed.data);
    const dupIdx = items.findIndex((it) => it.raw === parsed.data.raw || itemSignature(it) === sig);
    if (dupIdx >= 0) {
      const dup = items[dupIdx];
      dup.scanCount = (Number(dup.scanCount) || 1) + 1;
      dup.lastScannedAt = Date.now();
      const statusTxt = dup.status === "done" ? "đã nộp" : dup.status === "issue" ? "cần xử lý" : "chờ nộp";
      recordScanLog({
        source: sourceType,
        fileName: sourceFile,
        outcome: "duplicate",
        detail: `Trùng đơn #${dupIdx + 1} (${statusTxt}) · ${dup.bankName} · ${formatVND(dup.amount)} · Lần quét #${dup.scanCount}`,
        linkedItemId: dup.id,
      });
      saveAll();
      render();
      return { status: "duplicate", item: dup, index: dupIdx + 1 };
    }

    items.push(parsed.data);
    const newIdx = items.length;
    recordScanLog({
      source: sourceType,
      fileName: sourceFile,
      outcome: "added",
      detail: `Đơn #${newIdx} · ${parsed.data.bankName} · ${formatVND(parsed.data.amount)} · STK ${parsed.data.account}`,
      linkedItemId: parsed.data.id,
    });
    saveAll();
    render();
    return { status: "added", item: parsed.data, index: newIdx };
  }

  async function copyText(text, label) {
    try {
      await navigator.clipboard.writeText(text);
      showToast(`Đã chép ${label}`);
    } catch (_) {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
      showToast(`Đã chép ${label}`);
    }
  }

  /* -------------------- Sắp xếp & Lọc -------------------- */

  function getOrderedPending() {
    const list = items.filter((it) => it.status === "pending");
    if (meta.sortMode === "asc") {
      return [...list].sort((a, b) => (a.amount || 0) - (b.amount || 0));
    }
    if (meta.sortMode === "desc") {
      return [...list].sort((a, b) => (b.amount || 0) - (a.amount || 0));
    }
    return list;
  }

  function getFilteredEntries() {
    const q = searchQuery.trim().toLowerCase();
    let entries = items.map((it, idx) => ({ it, index: idx + 1 }));

    if (meta.sortMode === "asc") {
      entries.sort((a, b) => (a.it.amount || 0) - (b.it.amount || 0));
    } else if (meta.sortMode === "desc") {
      entries.sort((a, b) => (b.it.amount || 0) - (a.it.amount || 0));
    }

    return entries.filter(({ it }) => {
      if (currentFilter !== "all" && it.status !== currentFilter) return false;
      if (!q) return true;
      const hay = `${it.bankName} ${it.bankCode} ${it.bin} ${it.account} ${it.amount} ${it.memo} ${it.beneficiary} ${it.sourceFile} ${it.issueReason} ${it.issueNote}`.toLowerCase();
      return hay.includes(q);
    });
  }

  function getStats() {
    let pendingCount = 0, pendingAmount = 0;
    let issueCount = 0, issueAmount = 0;
    let doneCount = 0, doneAmount = 0;
    for (const it of items) {
      const amt = it.amount || 0;
      if (it.status === "done") { doneCount++; doneAmount += amt; }
      else if (it.status === "issue") { issueCount++; issueAmount += amt; }
      else { pendingCount++; pendingAmount += amt; }
    }
    return {
      pendingCount, pendingAmount,
      issueCount, issueAmount,
      doneCount, doneAmount,
      totalCount: items.length,
      totalAmount: pendingAmount + issueAmount + doneAmount,
    };
  }

  /* -------------------- Render UI -------------------- */

  function render() {
    const s = getStats();
    el.pendingCount.textContent = s.pendingCount;
    el.pendingAmount.textContent = formatVND(s.pendingAmount);
    el.issueCount.textContent = s.issueCount;
    el.issueAmount.textContent = formatVND(s.issueAmount);
    el.tabIssueBadge.textContent = s.issueCount;
    el.doneCount.textContent = s.doneCount;
    el.doneAmount.textContent = formatVND(s.doneAmount);
    el.totalCount.textContent = s.totalCount;
    el.totalAmount.textContent = formatVND(s.totalAmount);

    // Thanh tiến độ ca
    if (s.totalCount > 0) {
      el.shiftProgressWrap.classList.remove("hidden");
      const processed = s.doneCount + s.issueCount;
      const pctDone = (s.doneCount / s.totalCount) * 100;
      const pctIssue = (s.issueCount / s.totalCount) * 100;
      el.shiftProgressDone.style.width = `${pctDone}%`;
      el.shiftProgressIssue.style.width = `${pctIssue}%`;
      el.shiftProgressText.textContent = `Tiến độ: ${processed}/${s.totalCount} đơn (${Math.round(pctDone + pctIssue)}%)`;

      if (meta.loopStartedAt && meta.loopCompletedInSession > 0 && s.pendingCount > 0) {
        const avgMs = (Date.now() - meta.loopStartedAt) / meta.loopCompletedInSession;
        const etaMs = avgMs * s.pendingCount;
        el.shiftSpeedText.textContent = `~${Math.max(1, Math.round(avgMs / 1000))}s/đơn · Còn ~${formatDuration(etaMs)}`;
      } else {
        el.shiftSpeedText.textContent = "";
      }
    } else {
      el.shiftProgressWrap.classList.add("hidden");
    }

    // Cảnh báo ảnh lỗi
    if (meta.failedFiles.length > 0) {
      el.failedFilesCount.textContent = meta.failedFiles.length;
      el.failedFilesBanner.classList.remove("hidden");
    } else {
      el.failedFilesBanner.classList.add("hidden");
    }

    // Thanh nhật ký quét (luôn hiện khi đã từng quét ít nhất 1 lượt)
    const lc = getScanLogCounts();
    if (lc.total > 0) {
      el.scanLogTotal.textContent = lc.total;
      el.scanLogBreakdown.textContent = `${lc.added} mới · ${lc.duplicate} trùng · ${lc.failed} lỗi`;
      el.scanLogBar.classList.remove("hidden");
    } else {
      el.scanLogBar.classList.add("hidden");
    }

    // Khối điều khiển vòng lặp
    const orderedPending = getOrderedPending();
    if (orderedPending.length > 0) {
      el.loopPanel.classList.remove("hidden");
      el.btnStartLoop.textContent = meta.loopActive
        ? `▶ Tiếp tục vòng lặp (${orderedPending.length} đơn)`
        : `▶ Bắt đầu vòng lặp (${orderedPending.length} đơn)`;
      el.autoNextToggle.checked = Boolean(meta.autoNextEnabled);
      el.loopHintText.textContent = meta.autoNextEnabled
        ? "Đang bật Tự động tiếp: quay lại từ BIDV sẽ đếm 3 giây rồi tự chốt Đã nộp & mở đơn kế. Bấm Lỗi / Bỏ qua hoặc Hủy đếm ngược ngay nếu giao dịch lỗi!"
        : "Mỗi lần quay lại từ BIDV (nút Back hoặc \"Quay lại App trước\"), app tự bật bảng xác nhận 1 chạm để chuyển tiếp — hoặc bỏ qua lỗi không kẹt vòng lặp.";
    } else {
      el.loopPanel.classList.add("hidden");
    }

    // Thanh cố định ở đáy
    if (orderedPending.length > 0) {
      const next = orderedPending[0];
      const nextIdx = items.findIndex((x) => x.id === next.id) + 1;
      el.nextBarLabel.textContent = meta.loopActive
        ? `Đang chạy vòng lặp · Còn ${orderedPending.length} đơn`
        : `Đơn tiếp theo (${orderedPending.length} chờ)`;
      el.nextBarDetail.textContent = `#${nextIdx} · ${formatVND(next.amount)} · ${next.bankName}`;
      el.nextBar.classList.remove("hidden");
    } else {
      el.nextBar.classList.add("hidden");
    }

    // Danh sách thẻ
    const filtered = getFilteredEntries();
    el.qrList.innerHTML = "";

    if (items.length === 0) {
      el.emptyState.classList.remove("hidden");
      return;
    }
    el.emptyState.classList.add("hidden");

    if (filtered.length === 0) {
      const msg = makeEl("div", "empty-state");
      msg.appendChild(makeEl("p", "", "Không có đơn nào trong mục này."));
      el.qrList.appendChild(msg);
      return;
    }

    const nextItemId = orderedPending.length > 0 ? orderedPending[0].id : null;

    for (const { it, index } of filtered) {
      const card = makeEl(
        "article",
        `qr-card${it.status === "done" ? " is-done" : ""}${it.status === "issue" ? " is-issue" : ""}${it.id === nextItemId ? " is-next" : ""}`
      );

      const top = makeEl("div", "qr-top");
      const metaRow = makeEl("div", "qr-meta");
      metaRow.appendChild(makeEl("span", "idx-badge", `#${index}`));
      metaRow.appendChild(makeEl("span", "bank-badge", it.bankName));
      if (it.status === "done") metaRow.appendChild(makeEl("span", "status-badge status-done", "✓ Đã nộp"));
      if (it.status === "issue") metaRow.appendChild(makeEl("span", "status-badge status-issue", "Cần xử lý"));
      if (!it.crcValid) metaRow.appendChild(makeEl("span", "status-badge status-warn", "CRC lỗi?"));
      if (it.serviceCode === "QRIBFTTC") metaRow.appendChild(makeEl("span", "status-badge status-warn", "Qua thẻ"));
      if (it.scanCount > 1) metaRow.appendChild(makeEl("span", "status-badge status-warn", `Quét x${it.scanCount}`));
      if (it.attempts > 1) metaRow.appendChild(makeEl("span", "status-badge status-warn", `Thử ${it.attempts} lần`));

      const amt = makeEl("div", "qr-amount", it.amount > 0 ? formatVND(it.amount) : "Tùy nhập");
      top.append(metaRow, amt);
      card.appendChild(top);

      const body = makeEl("div", "qr-body");
      const lineStk = makeEl("div", "qr-line");
      lineStk.append(makeEl("span", "qr-key", "STK:"), makeEl("span", "qr-mono", it.account));
      body.appendChild(lineStk);
      if (it.memo) {
        const lineMemo = makeEl("div", "qr-line");
        lineMemo.append(makeEl("span", "qr-key", "ND:"), makeEl("span", "", it.memo));
        body.appendChild(lineMemo);
      }
      if (it.sourceFile) {
        const lineFile = makeEl("div", "qr-line");
        lineFile.append(makeEl("span", "qr-key", "Ảnh:"), makeEl("span", "muted-sm", it.sourceFile));
        body.appendChild(lineFile);
      }
      card.appendChild(body);

      if (it.status === "issue" && (it.issueReason || it.issueNote)) {
        const tag = makeEl(
          "div",
          "issue-tag",
          `⚠ ${it.issueReason}${it.issueNote ? " — " + it.issueNote : ""}`
        );
        card.appendChild(tag);
      }

      if (it.status === "done") {
        // Khóa nút chuyển để chống thanh toán đúp
        const actions = makeEl("div", "qr-actions done-actions");
        const btnDetail = makeEl("button", "btn btn-outline", "Chi tiết / Sao chép");
        btnDetail.addEventListener("click", () => openDetailModal(it.id));
        const btnUndo = makeEl("button", "btn btn-secondary", "Hoàn tác");
        btnUndo.addEventListener("click", () => {
          if (confirm(`Đơn #${index} (${formatVND(it.amount)}) đã nộp. Bạn chắc chắn muốn mở lại về Chờ nộp?`)) {
            setItemStatus(it.id, "pending");
          }
        });
        actions.append(btnDetail, btnUndo);
        card.appendChild(actions);
      } else {
        const actions = makeEl("div", "qr-actions");
        const btnBidv = makeEl("button", "btn btn-bidv", it.status === "issue" ? "Thử lại" : "Mở BIDV");
        btnBidv.addEventListener("click", () => openBidvForItem(it.id, false));

        const btnCopy = makeEl("button", "btn btn-outline", "Chép");
        btnCopy.addEventListener("click", () => openDetailModal(it.id));

        const btnDone = makeEl("button", "btn btn-secondary", "✓ Xong");
        btnDone.addEventListener("click", () => setItemStatus(it.id, "done"));

        const btnIssue = makeEl(
          "button",
          it.status === "issue" ? "btn btn-outline" : "btn btn-warn",
          it.status === "issue" ? "Về chờ" : "⚠ Lỗi"
        );
        btnIssue.addEventListener("click", () => {
          if (it.status === "issue") setItemStatus(it.id, "pending");
          else openIssueModal(it.id);
        });

        actions.append(btnBidv, btnCopy, btnDone, btnIssue);
        card.appendChild(actions);
      }

      el.qrList.appendChild(card);
    }
  }

  /* -------------------- Thay đổi trạng thái + Hoàn tác -------------------- */

  function setItemStatus(id, newStatus, issueReason = "", issueNote = "", silentToast = false) {
    const it = items.find((x) => x.id === id);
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

    if (meta.awaitingId === id && newStatus !== "pending") {
      meta.awaitingId = null;
    }

    saveAll();
    render();

    if (!silentToast) {
      const label = newStatus === "done"
        ? "Đã đánh dấu xong"
        : newStatus === "issue"
          ? "Đã đưa vào Cần xử lý"
          : "Đã chuyển về Chờ nộp";
      showToast(label, () => {
        Object.assign(it, prev);
        saveAll();
        render();
      });
    }
  }

  /* -------------------- Vòng lặp khép kín -------------------- */

  function startOrContinueLoop() {
    const pending = getOrderedPending();
    if (pending.length === 0) {
      openSummaryModal();
      return;
    }
    if (!meta.loopActive) {
      meta.loopActive = true;
      meta.loopStartedAt = Date.now();
      meta.loopCompletedInSession = 0;
    }
    saveAll();
    syncWakeLock();
    openBidvForItem(pending[0].id, true);
  }

  function advanceLoopOrFinish() {
    const pending = getOrderedPending();
    if (pending.length === 0) {
      meta.loopActive = false;
      meta.awaitingId = null;
      saveAll();
      syncWakeLock();
      el.confirmReturnModal.classList.add("hidden");
      render();
      openSummaryModal();
      showToast("Đã xử lý hết hàng đợi Chờ nộp!");
      return;
    }
    el.confirmReturnModal.classList.add("hidden");
    openBidvForItem(pending[0].id, true);
  }

  function cancelAutoNextCountdown() {
    if (autoNextTimer) { clearTimeout(autoNextTimer); autoNextTimer = null; }
    if (autoNextTickTimer) { clearInterval(autoNextTickTimer); autoNextTickTimer = null; }
    el.autoCountdownWrap.classList.add("hidden");
    el.autoCountdownBar.style.width = "100%";
  }

  function startAutoNextCountdown() {
    cancelAutoNextCountdown();
    if (!meta.loopActive || !meta.autoNextEnabled || !meta.awaitingId) return;

    const totalMs = 3000;
    const started = Date.now();
    el.autoCountdownWrap.classList.remove("hidden");
    el.autoCountdownBar.style.width = "100%";
    el.autoCountdownText.textContent = "Tự chốt Đã nộp & sang đơn tiếp sau 3s...";

    autoNextTickTimer = setInterval(() => {
      const elapsed = Date.now() - started;
      const remainMs = Math.max(0, totalMs - elapsed);
      const remainSec = Math.ceil(remainMs / 1000);
      el.autoCountdownBar.style.width = `${Math.max(0, (remainMs / totalMs) * 100)}%`;
      if (remainSec > 0) {
        el.autoCountdownText.textContent = `Tự chốt Đã nộp & sang đơn tiếp sau ${remainSec}s...`;
      }
    }, 100);

    autoNextTimer = setTimeout(() => {
      cancelAutoNextCountdown();
      if (!meta.awaitingId || el.confirmReturnModal.classList.contains("hidden")) return;
      const id = meta.awaitingId;
      setItemStatus(id, "done", "", "", true);
      meta.loopCompletedInSession++;
      saveAll();
      advanceLoopOrFinish();
    }, totalMs);
  }

  function pauseLoop() {
    cancelAutoNextCountdown();
    meta.loopActive = false;
    meta.awaitingId = null;
    confirmDeferredByCopy = false;
    saveAll();
    syncWakeLock();
    el.confirmReturnModal.classList.add("hidden");
    render();
    showToast("Đã tạm dừng vòng lặp (tiến độ đã lưu).");
  }

  function openBidvForItem(id, keepLoop = false) {
    const it = items.find((x) => x.id === id);
    if (!it) return;

    if (keepLoop) {
      meta.loopActive = true;
      if (!meta.loopStartedAt) meta.loopStartedAt = Date.now();
    }

    const url = buildBidvDeeplink(it);
    it.attempts = (it.attempts || 0) + 1;
    it.lastAttemptAt = Date.now();
    meta.awaitingId = it.id;
    confirmDeferredByCopy = false;
    saveAll();
    render();

    if (!url) {
      // Nếu không có mã deeplink ngân hàng -> mở thẳng hộp xác nhận kèm khung chép tay
      openDetailModal(id);
      showToast(`Chưa có deeplink cho ${it.bankName} — hãy sao chép tay.`);
      return;
    }

    window.location.href = url;
  }

  function renderChipGroup(container, selected, onPick) {
    container.innerHTML = "";
    for (const reason of ISSUE_REASONS) {
      const btn = makeEl("button", `chip${reason === selected ? " active" : ""}`, reason);
      btn.type = "button";
      btn.addEventListener("click", () => {
        onPick(reason);
        renderChipGroup(container, reason, onPick);
      });
      container.appendChild(btn);
    }
  }

  function showConfirmReturnIfNeeded() {
    if (confirmDeferredByCopy) return;
    if (!meta.awaitingId) return;
    if (!el.detailModal.classList.contains("hidden")) return;
    if (!el.issueModal.classList.contains("hidden")) return;

    const idx = items.findIndex((x) => x.id === meta.awaitingId);
    if (idx < 0 || items[idx].status === "done") {
      meta.awaitingId = null;
      saveAll();
      return;
    }

    const it = items[idx];
    const s = getStats();
    const processed = s.doneCount + s.issueCount;

    el.confirmHeading.textContent = meta.loopActive ? "Vòng lặp: Đã chuyển xong?" : "Đã chuyển xong chưa?";
    if (meta.loopActive) {
      const elapsed = meta.loopStartedAt ? formatDuration(Date.now() - meta.loopStartedAt) : "00:00";
      el.confirmMeta.textContent = `Tiến độ ${processed}/${s.totalCount} · Đang chờ #${idx + 1} · Thời gian ${elapsed}`;
    } else {
      el.confirmMeta.textContent = `Đơn #${idx + 1} · Lần thử thứ ${it.attempts || 1}`;
    }

    el.confirmReturnInfo.innerHTML = "";
    el.confirmReturnInfo.appendChild(makeEl("div", "", `#${idx + 1} · ${it.bankName}`));
    el.confirmReturnInfo.appendChild(
      makeEl("div", "big-amt", it.amount > 0 ? formatVND(it.amount) : "Số tiền tùy nhập")
    );
    el.confirmReturnInfo.appendChild(makeEl("div", "qr-mono", `STK: ${it.account}`));
    if (it.memo) el.confirmReturnInfo.appendChild(makeEl("div", "", `ND: ${it.memo}`));
    if (it.sourceFile) el.confirmReturnInfo.appendChild(makeEl("div", "muted-sm", `Ảnh: ${it.sourceFile}`));

    const warns = makeEl("div", "warn-pills");
    if (!it.crcValid) warns.appendChild(makeEl("span", "status-badge status-warn", "⚠ CRC không khớp"));
    if (it.serviceCode === "QRIBFTTC") warns.appendChild(makeEl("span", "status-badge status-warn", "⚠ Chuyển qua thẻ"));
    if (it.amount <= 0) warns.appendChild(makeEl("span", "status-badge status-warn", "⚠ Tự nhập số tiền"));
    if (warns.children.length > 0) el.confirmReturnInfo.appendChild(warns);

    const remainingAfter = items.filter((x) => x.status === "pending" && x.id !== it.id).length;
    el.btnConfirmPaidNext.textContent = remainingAfter > 0
      ? `✓ Đã chuyển → Đơn tiếp theo (còn ${remainingAfter})`
      : "✓ Đã chuyển → Xem báo cáo ca";

    el.confirmIssueBox.classList.add("hidden");
    el.issueNoteInput.value = "";
    renderChipGroup(el.issueChips, selectedConfirmReason, (r) => { selectedConfirmReason = r; });

    el.confirmReturnModal.classList.remove("hidden");
    if (meta.loopActive && meta.autoNextEnabled) {
      startAutoNextCountdown();
    } else {
      cancelAutoNextCountdown();
    }
  }

  function scheduleConfirmCheck() {
    clearTimeout(confirmDebounceTimer);
    confirmDebounceTimer = setTimeout(showConfirmReturnIfNeeded, 160);
  }

  /* -------------------- Modal chi tiết / sao chép tay -------------------- */

  function addCopyRow(label, value, copyVal) {
    const row = makeEl("div", "copy-row");
    const textWrap = makeEl("div", "copy-row-text");
    textWrap.appendChild(makeEl("div", "copy-row-label", label));
    textWrap.appendChild(makeEl("div", "copy-row-val", value));
    const btn = makeEl("button", "btn btn-secondary btn-sm", "Chép");
    btn.addEventListener("click", () => copyText(copyVal ?? value, label));
    row.append(textWrap, btn);
    el.detailBody.appendChild(row);
  }

  function openDetailModal(id) {
    const idx = items.findIndex((x) => x.id === id);
    if (idx < 0) return;
    const it = items[idx];
    activeDetailId = id;

    el.detailTitle.textContent = `Đơn #${idx + 1} · ${it.bankName}`;
    el.detailBody.innerHTML = "";

    addCopyRow("Ngân hàng", `${it.bankName} (BIN ${it.bin})`, it.bankName);
    addCopyRow("Số tài khoản định danh", it.account, it.account);
    if (it.amount > 0) addCopyRow("Số tiền", formatVND(it.amount), String(it.amount));
    if (it.memo) addCopyRow("Nội dung chuyển khoản", it.memo, it.memo);
    if (it.beneficiary) addCopyRow("Tên người nhận", it.beneficiary, it.beneficiary);
    addCopyRow("Tên file ảnh gốc", it.sourceFile || "—", it.sourceFile || "");
    addCopyRow("Số lần đã quét", `${it.scanCount || 1} lần`, String(it.scanCount || 1));
    addCopyRow("Chuỗi VietQR gốc", it.raw.slice(0, 32) + "...", it.raw);

    el.detailToggleDone.textContent = it.status === "done" ? "Hoàn tác (về Chờ)" : "✓ Đánh dấu xong";
    el.detailModal.classList.remove("hidden");
  }

  /* -------------------- Modal ghi lỗi đơn lẻ -------------------- */

  function openIssueModal(id) {
    const idx = items.findIndex((x) => x.id === id);
    if (idx < 0) return;
    activeIssueItemId = id;
    el.issueModalTitle.textContent = `Ghi nhận lỗi đơn #${idx + 1}`;
    el.issueModalNote.value = items[idx].issueNote || "";
    selectedModalReason = items[idx].issueReason || ISSUE_REASONS[0];
    renderChipGroup(el.issueModalChips, selectedModalReason, (r) => { selectedModalReason = r; });
    el.issueModal.classList.remove("hidden");
  }

  /* -------------------- Báo cáo tổng kết ca -------------------- */

  function openSummaryModal() {
    const s = getStats();
    el.summaryBody.innerHTML = "";

    const ov = makeEl("div", "report-box");
    ov.appendChild(makeEl("h4", "", "Tổng hợp giao dịch"));
    const ul = makeEl("ul", "report-list");
    ul.appendChild(makeEl("li", "", `✅ Đã nộp: ${s.doneCount} đơn — ${formatVND(s.doneAmount)}`));
    ul.appendChild(makeEl("li", "", `⏳ Chờ nộp: ${s.pendingCount} đơn — ${formatVND(s.pendingAmount)}`));
    ul.appendChild(makeEl("li", "", `⚠️ Cần xử lý: ${s.issueCount} đơn — ${formatVND(s.issueAmount)}`));
    ul.appendChild(makeEl("li", "", `Tổng cộng: ${s.totalCount} đơn — ${formatVND(s.totalAmount)}`));
    ov.appendChild(ul);
    el.summaryBody.appendChild(ov);

    const issues = items.filter((it) => it.status === "issue");
    if (issues.length > 0) {
      const box = makeEl("div", "report-box report-err");
      box.appendChild(makeEl("h4", "", `Đơn cần xử lý lại (${issues.length})`));
      const il = makeEl("ul", "report-list");
      for (const it of issues) {
        const idx = items.indexOf(it) + 1;
        il.appendChild(
          makeEl(
            "li",
            "",
            `#${idx} (${it.bankName} · ${formatVND(it.amount)}): ${it.issueReason}${it.issueNote ? " — " + it.issueNote : ""}${it.sourceFile ? " [" + it.sourceFile + "]" : ""}`
          )
        );
      }
      box.appendChild(il);
      el.summaryBody.appendChild(box);
      el.btnRetryAllIssues.classList.remove("hidden");
    } else {
      el.btnRetryAllIssues.classList.add("hidden");
    }

    if (meta.failedFiles.length > 0) {
      const fbox = makeEl("div", "report-box report-warn");
      fbox.appendChild(makeEl("h4", "", `Ảnh QR đọc lỗi khi nạp (${meta.failedFiles.length}) — cần tải lại từ J&T`));
      const fl = makeEl("ul", "report-list");
      for (const f of meta.failedFiles) {
        const tries = f.attempts > 1 ? ` · thử ${f.attempts} lần` : "";
        fl.appendChild(makeEl("li", "", `${f.name} (${f.reason}${tries})`));
      }
      fbox.appendChild(fl);
      el.summaryBody.appendChild(fbox);
    }

    const lc = getScanLogCounts();
    if (lc.total > 0) {
      const lbox = makeEl("div", "report-box");
      lbox.appendChild(makeEl("h4", "", "Nhật ký mọi lượt quét"));
      lbox.appendChild(
        makeEl("div", "", `Tổng ${lc.total} lượt: ${lc.added} mới · ${lc.duplicate} trùng lặp · ${lc.failed} không đọc được / lỗi.`)
      );
      el.summaryBody.appendChild(lbox);
    }

    el.summaryModal.classList.remove("hidden");
  }

  /* -------------------- Modal Nhật ký quét -------------------- */

  function renderScanLog() {
    const lc = getScanLogCounts();
    el.scanLogStatsLine.textContent = `Tổng ${lc.total} lượt · ${lc.added} mới · ${lc.duplicate} trùng · ${lc.failed} lỗi / ko đọc`;

    const entries = meta.scanLog.filter((e) => {
      if (currentLogFilter === "all") return true;
      if (currentLogFilter === "failed") return e.outcome !== "added" && e.outcome !== "duplicate";
      return e.outcome === currentLogFilter;
    });

    el.scanLogList.innerHTML = "";
    if (entries.length === 0) {
      const empty = makeEl("div", "empty-state");
      empty.appendChild(makeEl("p", "", "Chưa có lượt quét nào trong mục này."));
      el.scanLogList.appendChild(empty);
      return;
    }

    const outcomeInfo = {
      added: { cls: "log-added", badgeCls: "status-done", label: "✓ Mới" },
      duplicate: { cls: "log-duplicate", badgeCls: "status-warn", label: "↺ Đã quét rồi" },
      unreadable: { cls: "log-failed", badgeCls: "status-issue", label: "✕ Ko đọc được" },
      invalid: { cls: "log-failed", badgeCls: "status-issue", label: "⚠ Sai VietQR" },
      error: { cls: "log-failed", badgeCls: "status-issue", label: "✕ Lỗi đọc file" },
    };

    for (const entry of entries) {
      const info = outcomeInfo[entry.outcome] || outcomeInfo.error;
      const row = makeEl("div", `log-row ${info.cls}`);
      const top = makeEl("div", "log-row-top");
      const badges = makeEl("div", "log-row-badges");
      badges.appendChild(makeEl("span", `status-badge ${info.badgeCls}`, info.label));
      badges.appendChild(makeEl("span", "idx-badge", entry.source));
      if (entry.fileName && entry.fileName !== entry.source) {
        badges.appendChild(makeEl("span", "muted-sm", entry.fileName));
      }
      const time = makeEl("span", "log-time", new Date(entry.at).toLocaleTimeString("vi-VN"));
      top.append(badges, time);
      row.appendChild(top);
      if (entry.detail) row.appendChild(makeEl("div", "log-detail", entry.detail));
      if (entry.rawSnippet) row.appendChild(makeEl("div", "log-snippet", `Dữ liệu: ${entry.rawSnippet}`));
      el.scanLogList.appendChild(row);
    }
  }

  function openScanLogModal() {
    renderScanLog();
    el.scanLogModal.classList.remove("hidden");
  }

  /* -------------------- Giải mã QR (BarcodeDetector + jsQR fallback) -------------------- */

  function ensureBarcodeDetector() {
    if (barcodeDetector) return barcodeDetector;
    if ("BarcodeDetector" in window) {
      try {
        barcodeDetector = new BarcodeDetector({ formats: ["qr_code"] });
        return barcodeDetector;
      } catch (_) {}
    }
    return null;
  }

  function loadJsQR() {
    if (window.jsQR) return Promise.resolve(window.jsQR);
    if (jsQrLoadPromise) return jsQrLoadPromise;
    jsQrLoadPromise = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = JSQR_CDN;
      s.async = true;
      s.onload = () => (window.jsQR ? resolve(window.jsQR) : reject(new Error("jsQR missing")));
      s.onerror = () => reject(new Error("Không tải được thư viện jsQR"));
      document.head.appendChild(s);
    });
    return jsQrLoadPromise;
  }

  function runJsQrOnRegion(jsQR, bitmap, sx, sy, sw, sh, maxDim, enhanceContrast = false) {
    const canvas = el.decodeCanvas;
    const scale = Math.min(1, maxDim / Math.max(sw, sh));
    canvas.width = Math.max(1, Math.round(sw * scale));
    canvas.height = Math.max(1, Math.round(sh * scale));
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    if (enhanceContrast) {
      const d = imgData.data;
      for (let p = 0; p < d.length; p += 4) {
        const gray = 0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2];
        const v = gray < 150 ? Math.max(0, gray * 0.5) : Math.min(255, 220 + (gray - 150) * 0.35);
        d[p] = d[p + 1] = d[p + 2] = v;
      }
    }
    const result = jsQR(imgData.data, imgData.width, imgData.height, {
      inversionAttempts: "attemptBoth",
    });
    return result && result.data ? [result.data] : [];
  }

  async function decodeFromImageFile(file) {
    const det = ensureBarcodeDetector();
    const bitmap = await createImageBitmap(file);
    try {
      // Lớp 1: Native BarcodeDetector trên Chrome Android (nhanh và nhạy nhất)
      if (det) {
        const codes = await det.detect(bitmap);
        if (codes && codes.length > 0 && codes[0].rawValue) {
          return codes.map((c) => c.rawValue).filter(Boolean);
        }
      }
      // Fallback sang jsQR với nhiều lớp cắt/tăng tương phản cho ảnh chụp J&T dài
      const jsQR = await loadJsQR();
      const w = bitmap.width;
      const h = bitmap.height;

      // Lớp 2: Toàn ảnh độ phân giải cao (không thu nhỏ quá mức ảnh 990x1833)
      let found = runJsQrOnRegion(jsQR, bitmap, 0, 0, w, h, 2000, false);
      if (found.length > 0) return found;

      // Lớp 3: Cắt vùng nửa trên-giữa (vị trí QR chuẩn trên ảnh J&T Express)
      if (h > w * 1.2) {
        found = runJsQrOnRegion(jsQR, bitmap, 0, Math.round(h * 0.05), w, Math.round(h * 0.58), 1400, false);
        if (found.length > 0) return found;
        found = runJsQrOnRegion(jsQR, bitmap, 0, Math.round(h * 0.05), w, Math.round(h * 0.58), 1400, true);
        if (found.length > 0) return found;
      }

      // Lớp 4: Tăng tương phản toàn ảnh
      return runJsQrOnRegion(jsQR, bitmap, 0, 0, w, h, 1600, true);
    } finally {
      if (bitmap.close) bitmap.close();
    }
  }

  async function handleImageFiles(files) {
    const list = Array.from(files || []);
    if (list.length === 0) return;

    el.importProgress.classList.remove("hidden");
    let added = 0;
    let dups = 0;
    let failed = 0;

    for (let i = 0; i < list.length; i++) {
      const f = list[i];
      el.importProgressText.textContent = `Đang đọc ảnh ${i + 1}/${list.length}... (${f.name})`;
      el.importProgressFill.style.width = `${Math.round(((i + 1) / list.length) * 100)}%`;
      try {
        const rawList = await decodeFromImageFile(f);
        if (rawList.length === 0) {
          failed++;
          recordFailedFile(f.name, "Không thấy mã QR");
          recordScanLog({
            source: "Ảnh",
            fileName: f.name,
            outcome: "unreadable",
            detail: "Không quét được mã QR trong ảnh (mờ/cắt góc/không phải ảnh QR)",
          });
          continue;
        }
        let anyOk = false;
        let lastErr = "Không phải VietQR";
        for (const raw of rawList) {
          const res = addRawQR(raw, f.name, "Ảnh");
          if (res.status === "added") { added++; anyOk = true; }
          else if (res.status === "duplicate") { dups++; anyOk = true; }
          else { lastErr = res.message; }
        }
        if (!anyOk) {
          failed++;
          recordFailedFile(f.name, lastErr);
        }
      } catch (_) {
        failed++;
        recordFailedFile(f.name, "Lỗi đọc file ảnh");
        recordScanLog({
          source: "Ảnh",
          fileName: f.name,
          outcome: "error",
          detail: "Không mở được file ảnh (file hỏng hoặc sai định dạng)",
        });
      }
    }

    saveAll();
    render();
    el.imageInput.value = "";
    setTimeout(() => {
      el.importProgress.classList.add("hidden");
      el.importProgressFill.style.width = "0%";
    }, 600);

    feedbackBeep(added > 0);
    showToast(`Đã ghi nhận ${list.length} ảnh: ${added} mới · ${dups} trùng · ${failed} lỗi`);
  }

  /* -------------------- Camera quét liên tục -------------------- */

  let feedbackTimer = null;
  function showScanFeedback(text, kind = "ok") {
    el.scanFeedback.textContent = text;
    el.scanFeedback.className = `scan-feedback${kind === "ok" ? "" : " " + kind}`;
    el.scanFeedback.classList.remove("hidden");
    clearTimeout(feedbackTimer);
    feedbackTimer = setTimeout(() => el.scanFeedback.classList.add("hidden"), 1500);
  }

  function handleScannedRaw(raw) {
    const now = Date.now();
    if (raw === lastSeenRaw && now - lastSeenAt < 2500) return;
    lastSeenRaw = raw;
    lastSeenAt = now;

    const res = addRawQR(raw, "Camera", "Camera");
    if (res.status === "added") {
      scanSessionNew++;
      el.scanSessionCount.textContent = scanSessionNew;
      feedbackBeep(true);
      showScanFeedback(`+ ${res.item.bankName} · ${formatVND(res.item.amount)}`, "ok");
    } else if (res.status === "duplicate") {
      feedbackBeep(false);
      showScanFeedback(`Đã quét rồi (#${res.index} · lần ${res.item.scanCount})`, "warn");
    } else {
      feedbackBeep(false);
      showScanFeedback("Sai VietQR (đã ghi nhật ký)", "err");
    }
  }

  async function startScanner() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showToast("Hãy mở bằng Chrome qua http://127.0.0.1:8080 để dùng camera");
      return;
    }

    el.scannerModal.classList.remove("hidden");
    scanSessionNew = 0;
    el.scanSessionCount.textContent = "0";
    lastSeenRaw = "";
    scannerActive = true;

    const det = ensureBarcodeDetector();
    const useJsQr = !det;
    if (useJsQr) {
      el.scannerEngine.textContent = "Đang tải bộ quét...";
      try {
        await loadJsQR();
        el.scannerEngine.textContent = "jsQR";
      } catch (_) {
        el.scannerEngine.textContent = "Lỗi tải jsQR";
        showScanFeedback("Cần mạng lần đầu hoặc dùng Chrome mới", "err");
        return;
      }
    } else {
      el.scannerEngine.textContent = "Native QR";
    }

    try {
      scannerStream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: scanFacingMode },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      el.scannerVideo.srcObject = scannerStream;
      await el.scannerVideo.play();

      const track = scannerStream.getVideoTracks()[0];
      const caps = track && track.getCapabilities ? track.getCapabilities() : {};
      el.btnToggleTorch.classList.toggle("hidden", !caps.torch);
      torchOn = false;

      let lastTick = 0;
      const tick = async (ts) => {
        if (!scannerActive) return;
        if (ts - lastTick >= 180 && el.scannerVideo.readyState >= 2) {
          lastTick = ts;
          try {
            if (!useJsQr && det) {
              const codes = await det.detect(el.scannerVideo);
              if (codes && codes.length > 0 && codes[0].rawValue) {
                handleScannedRaw(codes[0].rawValue);
              }
            } else if (window.jsQR) {
              const v = el.scannerVideo;
              const canvas = el.decodeCanvas;
              const scale = Math.min(1, 640 / Math.max(v.videoWidth, v.videoHeight));
              canvas.width = Math.max(1, Math.round(v.videoWidth * scale));
              canvas.height = Math.max(1, Math.round(v.videoHeight * scale));
              const ctx = canvas.getContext("2d", { willReadFrequently: true });
              ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
              const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
              const code = window.jsQR(imgData.data, imgData.width, imgData.height, {
                inversionAttempts: "dontInvert",
              });
              if (code && code.data) handleScannedRaw(code.data);
            }
          } catch (_) {}
        }
        scannerRaf = requestAnimationFrame(tick);
      };
      scannerRaf = requestAnimationFrame(tick);
    } catch (_) {
      showScanFeedback("Không mở được camera (hãy cấp quyền)", "err");
    }
  }

  function stopScanner() {
    scannerActive = false;
    if (scannerRaf) { cancelAnimationFrame(scannerRaf); scannerRaf = null; }
    if (scannerStream) { scannerStream.getTracks().forEach((t) => t.stop()); scannerStream = null; }
    el.scannerVideo.srcObject = null;
    el.scannerModal.classList.add("hidden");
  }

  async function toggleTorch() {
    if (!scannerStream) return;
    const track = scannerStream.getVideoTracks()[0];
    if (!track) return;
    try {
      torchOn = !torchOn;
      await track.applyConstraints({ advanced: [{ torch: torchOn }] });
      el.btnToggleTorch.textContent = torchOn ? "Tắt flash" : "Đèn flash";
    } catch (_) {
      showToast("Thiết bị không hỗ trợ bật đèn flash");
    }
  }

  /* -------------------- Xuất CSV / Backup JSON -------------------- */

  function downloadFile(content, filename, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function csvEscape(v) {
    return `"${String(v ?? "").replace(/"/g, '""')}"`;
  }

  function exportCSV() {
    if (items.length === 0) {
      showToast("Chưa có dữ liệu để xuất");
      return;
    }
    const statusLabel = { pending: "Chờ nộp", issue: "Cần xử lý", done: "Đã nộp" };
    const header = [
      "STT", "Trạng thái", "Số lần quét", "Lần quét cuối", "Lý do lỗi", "Ghi chú lỗi", "Số lần thử",
      "Tên file ảnh", "Ngân hàng", "BIN", "STK định danh", "Số tiền (VND)",
      "Nội dung chuyển khoản", "Tên người nhận", "Giờ thêm", "Giờ thanh toán",
    ];
    const rows = items.map((it, i) => [
      i + 1,
      statusLabel[it.status] || it.status,
      it.scanCount || 1,
      it.lastScannedAt ? new Date(it.lastScannedAt).toLocaleString("vi-VN") : "",
      it.issueReason,
      it.issueNote,
      it.attempts || 0,
      it.sourceFile,
      it.bankName,
      `'${it.bin}`,
      `'${it.account}`,
      it.amount,
      it.memo,
      it.beneficiary,
      new Date(it.createdAt).toLocaleString("vi-VN"),
      it.paidAt ? new Date(it.paidAt).toLocaleString("vi-VN") : "",
    ]);
    const csv = "\uFEFF" + [header, ...rows].map((r) => r.map(csvEscape).join(",")).join("\r\n");
    const stamp = new Date().toISOString().slice(0, 10);
    downloadFile(csv, `qr-cod-bidv-${stamp}.csv`, "text/csv;charset=utf-8;");
    showToast("Đã xuất file CSV đối soát");
  }

  function exportScanLogCSV() {
    if (meta.scanLog.length === 0) {
      showToast("Chưa có nhật ký quét để xuất");
      return;
    }
    const labels = {
      added: "Mới",
      duplicate: "Đã quét rồi (trùng)",
      unreadable: "Không đọc được QR",
      invalid: "Không phải VietQR",
      error: "Lỗi đọc file",
    };
    const header = ["STT", "Thời gian quét", "Nguồn", "Tên file", "Kết quả", "Chi tiết", "Đoạn dữ liệu"];
    const rows = meta.scanLog.map((e, i) => [
      i + 1,
      new Date(e.at).toLocaleString("vi-VN"),
      e.source,
      e.fileName,
      labels[e.outcome] || e.outcome,
      e.detail,
      e.rawSnippet,
    ]);
    const csv = "\uFEFF" + [header, ...rows].map((r) => r.map(csvEscape).join(",")).join("\r\n");
    const stamp = new Date().toISOString().slice(0, 10);
    downloadFile(csv, `nhat-ky-quet-qr-${stamp}.csv`, "text/csv;charset=utf-8;");
    showToast("Đã xuất nhật ký quét CSV");
  }

  function backupJSON() {
    const payload = JSON.stringify({ version: 2, exportedAt: Date.now(), items, meta }, null, 2);
    const stamp = new Date().toISOString().slice(0, 10);
    downloadFile(payload, `qr-cod-backup-${stamp}.json`, "application/json");
    showToast("Đã tải file sao lưu JSON");
  }

  async function restoreJSON(file) {
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!Array.isArray(parsed.items)) throw new Error("Sai định dạng");
      items = parsed.items.map(normalizeItem);
      if (parsed.meta && typeof parsed.meta === "object") {
        meta = { ...meta, ...parsed.meta, loopActive: false, awaitingId: null };
      }
      saveAll();
      render();
      el.clearModal.classList.add("hidden");
      showToast(`Đã khôi phục ${items.length} đơn`);
    } catch (_) {
      showToast("File JSON không hợp lệ");
    } finally {
      el.restoreJsonInput.value = "";
    }
  }

  /* -------------------- Gắn sự kiện -------------------- */

  function bindEvents() {
    el.btnOpenScanner.addEventListener("click", startScanner);
    el.btnCloseScanner.addEventListener("click", stopScanner);
    el.btnToggleTorch.addEventListener("click", toggleTorch);
    el.btnSwitchCamera.addEventListener("click", async () => {
      scanFacingMode = scanFacingMode === "environment" ? "user" : "environment";
      stopScanner();
      await startScanner();
    });

    el.imageInput.addEventListener("change", (e) => handleImageFiles(e.target.files));

    el.btnOpenPaste.addEventListener("click", () => {
      el.pasteTextarea.value = "";
      el.pasteModal.classList.remove("hidden");
      setTimeout(() => el.pasteTextarea.focus(), 80);
    });
    el.btnClosePaste.addEventListener("click", () => el.pasteModal.classList.add("hidden"));
    el.btnSubmitPaste.addEventListener("click", () => {
      const lines = el.pasteTextarea.value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
      if (lines.length === 0) return;
      let added = 0, dups = 0, bad = 0;
      for (const line of lines) {
        const res = addRawQR(line, "Dán tay", "Dán");
        if (res.status === "added") added++;
        else if (res.status === "duplicate") dups++;
        else bad++;
      }
      el.pasteModal.classList.add("hidden");
      showToast(`Thêm ${added} mới · ${dups} trùng · ${bad} lỗi`);
    });

    el.btnStartLoop.addEventListener("click", startOrContinueLoop);
    el.btnPayNext.addEventListener("click", startOrContinueLoop);
    el.autoNextToggle.addEventListener("change", (e) => {
      meta.autoNextEnabled = e.target.checked;
      saveAll();
      render();
      if (meta.autoNextEnabled) {
        showToast("Đã bật Tự động tiếp sau 3 giây (hãy cẩn thận khi có đơn lỗi!)");
      } else {
        cancelAutoNextCountdown();
        showToast("Đã tắt Tự động tiếp — về chế độ xác nhận 1 chạm an toàn");
      }
    });
    el.btnCancelAutoNext.addEventListener("click", () => {
      cancelAutoNextCountdown();
      showToast("Đã hủy đếm ngược — tự bấm chọn Xong hoặc Báo lỗi");
    });
    el.sortSelect.addEventListener("change", (e) => {
      meta.sortMode = e.target.value;
      saveAll();
      render();
    });

    el.failedFilesBanner.addEventListener("click", openSummaryModal);
    el.scanLogBar.addEventListener("click", openScanLogModal);
    el.btnOpenScanLogFromMenu.addEventListener("click", () => {
      el.clearModal.classList.add("hidden");
      openScanLogModal();
    });
    el.btnCloseScanLog.addEventListener("click", () => el.scanLogModal.classList.add("hidden"));
    el.btnExportScanLog.addEventListener("click", exportScanLogCSV);
    el.btnClearScanLog.addEventListener("click", () => {
      if (meta.scanLog.length === 0) return;
      if (!confirm(`Xóa toàn bộ ${meta.scanLog.length} dòng nhật ký quét?`)) return;
      meta.scanLog = [];
      saveAll();
      render();
      renderScanLog();
      showToast("Đã xóa nhật ký quét");
    });
    document.querySelectorAll(".log-tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        document.querySelectorAll(".log-tab").forEach((t) => t.classList.remove("active"));
        tab.classList.add("active");
        currentLogFilter = tab.dataset.logFilter;
        renderScanLog();
      });
    });
    el.btnOpenSummary.addEventListener("click", openSummaryModal);
    el.btnCloseSummary.addEventListener("click", () => el.summaryModal.classList.add("hidden"));
    el.btnSummaryClose2.addEventListener("click", () => el.summaryModal.classList.add("hidden"));
    el.btnSummaryExport.addEventListener("click", exportCSV);
    el.btnRetryAllIssues.addEventListener("click", () => {
      let count = 0;
      for (const it of items) {
        if (it.status === "issue") {
          it.status = "pending";
          it.done = false;
          count++;
        }
      }
      saveAll();
      render();
      el.summaryModal.classList.add("hidden");
      showToast(`Đã đưa ${count} đơn lỗi về Chờ nộp`);
    });

    document.querySelectorAll(".tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        document.querySelectorAll(".tab").forEach((t) => t.classList.remove("active"));
        tab.classList.add("active");
        currentFilter = tab.dataset.filter;
        render();
      });
    });

    el.searchInput.addEventListener("input", (e) => {
      searchQuery = e.target.value;
      render();
    });

    el.btnExport.addEventListener("click", exportCSV);
    el.btnClearMenu.addEventListener("click", () => el.clearModal.classList.remove("hidden"));
    el.btnCloseClear.addEventListener("click", () => el.clearModal.classList.add("hidden"));
    el.btnBackupJson.addEventListener("click", backupJSON);
    el.restoreJsonInput.addEventListener("change", (e) => restoreJSON(e.target.files[0]));
    el.btnClearFailedFiles.addEventListener("click", () => {
      meta.failedFiles = [];
      saveAll();
      render();
      el.clearModal.classList.add("hidden");
      showToast("Đã xóa danh sách ảnh lỗi");
    });
    el.btnClearDone.addEventListener("click", () => {
      const before = items.length;
      items = items.filter((it) => it.status !== "done");
      saveAll();
      render();
      el.clearModal.classList.add("hidden");
      showToast(`Đã xóa ${before - items.length} đơn đã nộp`);
    });
    el.btnClearAll.addEventListener("click", () => {
      if (items.length === 0 && meta.failedFiles.length === 0) {
        el.clearModal.classList.add("hidden");
        return;
      }
      if (!confirm(`Xóa toàn bộ ${items.length} đơn QR và reset ca mới?`)) return;
      items = [];
      meta.loopActive = false;
      meta.awaitingId = null;
      meta.loopStartedAt = null;
      meta.loopCompletedInSession = 0;
      meta.failedFiles = [];
      meta.scanLog = [];
      saveAll();
      syncWakeLock();
      render();
      el.clearModal.classList.add("hidden");
      showToast("Đã xóa tất cả, sẵn sàng ca mới");
    });

    // Detail modal
    el.btnCloseDetail.addEventListener("click", () => {
      el.detailModal.classList.add("hidden");
      if (confirmDeferredByCopy && meta.awaitingId) {
        confirmDeferredByCopy = false;
        showConfirmReturnIfNeeded();
      }
    });
    el.detailOpenBidv.addEventListener("click", () => {
      if (!activeDetailId) return;
      el.detailModal.classList.add("hidden");
      openBidvForItem(activeDetailId, meta.loopActive);
    });
    el.detailToggleDone.addEventListener("click", () => {
      if (!activeDetailId) return;
      const it = items.find((x) => x.id === activeDetailId);
      if (!it) return;
      const wasLoop = meta.loopActive && meta.awaitingId === activeDetailId;
      if (it.status === "done") {
        setItemStatus(activeDetailId, "pending");
        el.detailModal.classList.add("hidden");
      } else {
        setItemStatus(activeDetailId, "done", "", "", wasLoop);
        if (wasLoop) meta.loopCompletedInSession++;
        el.detailModal.classList.add("hidden");
        confirmDeferredByCopy = false;
        if (wasLoop) advanceLoopOrFinish();
      }
    });
    el.detailMarkIssue.addEventListener("click", () => {
      if (!activeDetailId) return;
      el.detailModal.classList.add("hidden");
      openIssueModal(activeDetailId);
    });

    // Confirm Return (Closed-Loop) modal
    el.btnConfirmPause.addEventListener("click", pauseLoop);
    el.btnConfirmPaidNext.addEventListener("click", () => {
      cancelAutoNextCountdown();
      if (!meta.awaitingId) {
        el.confirmReturnModal.classList.add("hidden");
        return;
      }
      const id = meta.awaitingId;
      setItemStatus(id, "done", "", "", true);
      if (meta.loopActive) {
        meta.loopCompletedInSession++;
        saveAll();
        advanceLoopOrFinish();
      } else {
        el.confirmReturnModal.classList.add("hidden");
        showToast("Đã đánh dấu hoàn tất!");
      }
    });
    el.btnConfirmRetry.addEventListener("click", () => {
      cancelAutoNextCountdown();
      el.confirmReturnModal.classList.add("hidden");
      if (meta.awaitingId) openBidvForItem(meta.awaitingId, meta.loopActive);
    });
    el.btnToggleIssueBox.addEventListener("click", () => {
      cancelAutoNextCountdown();
      el.confirmIssueBox.classList.toggle("hidden");
    });
    el.btnSaveIssueNext.addEventListener("click", () => {
      cancelAutoNextCountdown();
      if (!meta.awaitingId) return;
      const id = meta.awaitingId;
      setItemStatus(id, "issue", selectedConfirmReason, el.issueNoteInput.value.trim(), true);
      if (meta.loopActive) {
        advanceLoopOrFinish();
      } else {
        el.confirmReturnModal.classList.add("hidden");
        showToast("Đã đưa đơn vào mục Cần xử lý");
      }
    });
    el.btnSaveIssuePause.addEventListener("click", () => {
      cancelAutoNextCountdown();
      if (meta.awaitingId) {
        setItemStatus(meta.awaitingId, "issue", selectedConfirmReason, el.issueNoteInput.value.trim(), true);
      }
      pauseLoop();
    });
    el.btnConfirmCopy.addEventListener("click", () => {
      cancelAutoNextCountdown();
      if (!meta.awaitingId) return;
      confirmDeferredByCopy = true;
      el.confirmReturnModal.classList.add("hidden");
      openDetailModal(meta.awaitingId);
    });

    // Issue modal (standalone)
    el.btnCloseIssueModal.addEventListener("click", () => {
      el.issueModal.classList.add("hidden");
      if (confirmDeferredByCopy && meta.awaitingId) {
        confirmDeferredByCopy = false;
        showConfirmReturnIfNeeded();
      }
    });
    el.btnIssueModalSave.addEventListener("click", () => {
      if (!activeIssueItemId) return;
      const wasLoop = meta.loopActive && meta.awaitingId === activeIssueItemId;
      setItemStatus(activeIssueItemId, "issue", selectedModalReason, el.issueModalNote.value.trim(), wasLoop);
      el.issueModal.classList.add("hidden");
      confirmDeferredByCopy = false;
      if (wasLoop) advanceLoopOrFinish();
    });

    // Toast Undo
    el.toastUndo.addEventListener("click", () => {
      if (typeof lastUndo === "function") {
        const fn = lastUndo;
        lastUndo = null;
        el.toast.classList.add("hidden");
        fn();
      }
    });

    // Bấm nền ngoài đóng modal thường (KHÔNG tự đóng confirmReturnModal để khỏi mất mạch vòng lặp)
    [el.pasteModal, el.clearModal, el.summaryModal, el.issueModal, el.scanLogModal].forEach((m) => {
      m.addEventListener("click", (e) => {
        if (e.target === m) m.classList.add("hidden");
      });
    });
    el.detailModal.addEventListener("click", (e) => {
      if (e.target === el.detailModal) {
        el.detailModal.classList.add("hidden");
        if (confirmDeferredByCopy && meta.awaitingId) {
          confirmDeferredByCopy = false;
          showConfirmReturnIfNeeded();
        }
      }
    });

    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") {
        syncWakeLock();
        scheduleConfirmCheck();
      } else {
        cancelAutoNextCountdown();
      }
    });
    window.addEventListener("focus", scheduleConfirmCheck);
    // Bắt thêm sự kiện pageshow để khi bấm nút Back từ trang dl.vietqr.io (Chrome bfcache) vẫn bật ngay bảng xác nhận
    window.addEventListener("pageshow", () => {
      syncWakeLock();
      scheduleConfirmCheck();
    });
  }

  /* -------------------- Khởi động -------------------- */
  loadBanksCache();
  loadState();
  bindEvents();
  render();
  refreshBanksIfOnline();
  // Dọn tham số ?returned=1 sau khi từ trang VietQR quay về
  if (window.location.search.includes("returned=1")) {
    try {
      window.history.replaceState({}, "", window.location.pathname);
    } catch (_) {}
  }
  // Nếu Chrome reload/kill lúc đang mở BIDV, mở lại sẽ hiện ngay đơn đang xử lý dở
  if (meta.awaitingId) {
    scheduleConfirmCheck();
  }
})();
