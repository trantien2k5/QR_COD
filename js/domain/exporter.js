/* Xuất CSV đối soát, xuất nhật ký quét và Sao lưu/Khôi phục JSON cho IndexedDB */

import { DEFAULT_META } from "../config/constants.js";
import { state, normalizeItem, replaceItems, replaceScanLog, saveMeta } from "../core/state.js";
import { csvEscape, downloadFile, formatDateTime } from "../core/utils.js";

export function exportOrdersCSV() {
  if (state.items.length === 0) return { ok: false, message: "Chưa có dữ liệu để xuất" };

  const statusLabel = { pending: "Chờ nộp", issue: "Cần xử lý", done: "Đã nộp" };
  const header = [
    "STT", "Trạng thái", "Số lần nạp", "Lần nạp cuối", "Lý do lỗi", "Ghi chú lỗi", "Số lần thử",
    "Tên file ảnh", "Ngân hàng", "BIN", "STK định danh", "Số tiền (VND)",
    "Nội dung chuyển khoản", "Tên người nhận", "Giờ thêm", "Giờ thanh toán",
  ];
  const rows = state.items.map((it, i) => [
    i + 1,
    statusLabel[it.status] || it.status,
    it.scanCount || 1,
    formatDateTime(it.lastScannedAt),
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
    formatDateTime(it.createdAt),
    formatDateTime(it.paidAt),
  ]);

  const csv = "\uFEFF" + [header, ...rows].map((r) => r.map(csvEscape).join(",")).join("\r\n");
  const stamp = new Date().toISOString().slice(0, 10);
  downloadFile(csv, `qr-cod-bidv-${stamp}.csv`, "text/csv;charset=utf-8;");
  return { ok: true, message: "Đã xuất file CSV đối soát" };
}

export function exportScanLogCSV() {
  if (state.scanLog.length === 0) return { ok: false, message: "Chưa có nhật ký để xuất" };

  const labels = {
    added: "Mới",
    duplicate: "Trùng lặp",
    unreadable: "Không đọc được QR",
    invalid: "Không phải VietQR",
    error: "Lỗi đọc file",
  };
  const header = ["STT", "Thời gian", "Nguồn", "Tên file", "Kết quả", "Chi tiết", "Đoạn dữ liệu"];
  const rows = state.scanLog.map((e, i) => [
    i + 1,
    formatDateTime(e.at),
    e.source,
    e.fileName,
    labels[e.outcome] || e.outcome,
    e.detail,
    e.rawSnippet,
  ]);

  const csv = "\uFEFF" + [header, ...rows].map((r) => r.map(csvEscape).join(",")).join("\r\n");
  const stamp = new Date().toISOString().slice(0, 10);
  downloadFile(csv, `nhat-ky-nap-qr-${stamp}.csv`, "text/csv;charset=utf-8;");
  return { ok: true, message: "Đã xuất nhật ký CSV" };
}

export function backupJSON() {
  const payload = JSON.stringify(
    {
      version: 3,
      storageEngine: "IndexedDB",
      exportedAt: Date.now(),
      items: state.items,
      meta: state.meta,
      scanLog: state.scanLog,
    },
    null,
    2
  );
  const stamp = new Date().toISOString().slice(0, 10);
  downloadFile(payload, `qr-cod-backup-${stamp}.json`, "application/json");
  return { ok: true, message: "Đã tải file sao lưu JSON" };
}

export async function restoreJSONFile(file) {
  if (!file) return { ok: false, message: "Chưa chọn file" };
  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    if (!Array.isArray(parsed.items)) throw new Error("Sai định dạng");

    const normalized = parsed.items.map((it, idx) => normalizeItem(it, idx + 1));
    await replaceItems(normalized);

    if (parsed.meta && typeof parsed.meta === "object") {
      const { scanLog: legacyLog, ...restMeta } = parsed.meta;
      state.meta = {
        ...DEFAULT_META,
        ...restMeta,
        theme: state.meta.theme,
        loopActive: false,
        awaitingId: null,
        failedFiles: Array.isArray(restMeta.failedFiles) ? restMeta.failedFiles : [],
      };
      await saveMeta();

      const logToRestore = Array.isArray(parsed.scanLog)
        ? parsed.scanLog
        : Array.isArray(legacyLog)
          ? legacyLog
          : [];
      await replaceScanLog(logToRestore);
    } else if (Array.isArray(parsed.scanLog)) {
      await replaceScanLog(parsed.scanLog);
    }

    return { ok: true, message: `Đã khôi phục ${state.items.length} đơn & ${state.scanLog.length} dòng nhật ký` };
  } catch (_) {
    return { ok: false, message: "File JSON không hợp lệ" };
  }
}
