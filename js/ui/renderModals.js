/* Render nội dung các Modal Sheets: Chi tiết đơn, Báo lỗi, Xác nhận vòng lặp */

import { ISSUE_REASONS, getPaymentAppInfo } from "../config/constants.js";
import { getDetailedStorageBreakdown } from "../core/db.js";
import { state, getStats } from "../core/state.js";
import { $, copyText, formatBytes, formatDuration, formatTime, formatVND, makeEl } from "../core/utils.js";
import { openSheet } from "./sheets.js";
import { showToast } from "./toast.js";

export function renderChipGroup(container, selected, onPick, allowDeselect = false) {
  container.innerHTML = "";
  for (const reason of ISSUE_REASONS) {
    const btn = makeEl("button", `ios-chip${reason === selected ? " active" : ""}`, reason);
    btn.type = "button";
    btn.addEventListener("click", () => {
      const next = allowDeselect && reason === selected ? "" : reason;
      onPick(next);
      renderChipGroup(container, next, onPick, allowDeselect);
    });
    container.appendChild(btn);
  }
}

function addCopyRow(container, label, value, copyVal) {
  const row = makeEl("div", "ios-row");
  const body = makeEl("div", "ios-row-body");
  body.appendChild(makeEl("div", "ios-row-subtitle", label));
  body.appendChild(makeEl("div", "copy-val mono", value));

  const pill = makeEl("button", "copy-pill", "Chép");
  pill.type = "button";
  const doCopy = async () => {
    const ok = await copyText(copyVal ?? value);
    if (ok) {
      pill.textContent = "Đã chép";
      pill.classList.add("copied");
      showToast(`Đã chép ${label}`);
      setTimeout(() => {
        pill.textContent = "Chép";
        pill.classList.remove("copied");
      }, 1500);
    }
  };
  pill.addEventListener("click", doCopy);
  row.append(body, pill);
  container.appendChild(row);
}

export function openDetailSheet(id) {
  const idx = state.items.findIndex((x) => x.id === id);
  if (idx < 0) return;
  const it = state.items[idx];
  state.ui.activeDetailId = id;

  $("detailTitle").textContent = `Đơn #${idx + 1} · ${it.bankName}`;
  $("detailSubtitle").textContent = it.status === "done"
    ? "Trạng thái: Đã nộp"
    : it.status === "issue"
      ? `Cần xử lý: ${it.issueReason}`
      : "Trạng thái: Chờ nộp";

  const body = $("detailBody");
  body.innerHTML = "";
  const grp = makeEl("div", "ios-group");
  addCopyRow(grp, "Ngân hàng", it.bankName, it.bankName);
  addCopyRow(grp, "Số tài khoản", it.account, it.account);
  if (it.amount > 0) addCopyRow(grp, "Số tiền", formatVND(it.amount), String(it.amount));
  if (it.memo) addCopyRow(grp, "Nội dung", it.memo, it.memo);
  if (it.beneficiary) addCopyRow(grp, "Người nhận", it.beneficiary, it.beneficiary);
  if (it.sourceFile) addCopyRow(grp, "Ảnh gốc", it.sourceFile, it.sourceFile);
  body.appendChild(grp);

  $("detailToggleDone").textContent = it.status === "done" ? "Mở lại về Chờ" : "Đánh dấu Đã nộp";
  const bankInfo = getPaymentAppInfo(state.meta.paymentApp);
  $("detailOpenBidv").textContent = `Mở ${bankInfo.name}`;
  openSheet($("detailModal"));
}

export function openIssueSheet(id) {
  const idx = state.items.findIndex((x) => x.id === id);
  if (idx < 0) return;
  const it = state.items[idx];
  state.ui.activeIssueItemId = id;
  state.ui.selectedModalReason = it.issueReason || ISSUE_REASONS[0];

  $("issueModalTitle").textContent = `Báo lỗi đơn #${idx + 1}`;
  $("issueModalSubtitle").textContent = `${it.bankName} · ${formatVND(it.amount)}`;
  $("issueModalNote").value = it.issueNote || "";

  renderChipGroup($("issueModalChips"), state.ui.selectedModalReason, (r) => {
    state.ui.selectedModalReason = r;
  });
  openSheet($("issueModal"));
}

export function renderConfirmReturnSheet(it, idx, onStartCountdown, onCancelCountdown) {
  const s = getStats();
  const processed = s.doneCount + s.issueCount;
  const bankInfo = getPaymentAppInfo(state.meta.paymentApp);
  const isReadyToOpen = state.meta.awaitingOpened === false;
  const autoOpen = state.meta.autoOpenBank !== false;

  if (isReadyToOpen) {
    $("confirmHeading").textContent = `Đơn tiếp theo #${idx + 1}`;
  } else {
    $("confirmHeading").textContent = state.meta.loopActive ? "Đã chuyển xong?" : "Xác nhận giao dịch";
  }
  if (state.meta.loopActive) {
    const elapsed = state.meta.loopStartedAt ? formatDuration(Date.now() - state.meta.loopStartedAt) : "00:00";
    $("confirmMeta").textContent = `Tiến độ ${processed}/${s.totalCount} · Đơn #${idx + 1} · ${elapsed}`;
  } else {
    $("confirmMeta").textContent = `Đơn #${idx + 1} · ${isReadyToOpen ? "Sẵn sàng mở" : `Lần mở thứ ${it.attempts || 1}`}`;
  }

  const info = $("confirmReturnInfo");
  info.innerHTML = "";
  const card = makeEl("div", "confirm-card");
  card.appendChild(makeEl("div", "confirm-bank-pill", `#${idx + 1} · ${it.bankName}`));
  card.appendChild(makeEl("div", "confirm-big-amount", it.amount > 0 ? formatVND(it.amount) : "Tự nhập số tiền"));

  const metaLines = makeEl("div", "confirm-meta-lines");
  metaLines.appendChild(makeEl("div", "mono", `STK: ${it.account}`));
  if (it.memo) metaLines.appendChild(makeEl("div", "", `ND: ${it.memo}`));
  if (it.sourceFile) metaLines.appendChild(makeEl("div", "muted-sm", `Ảnh: ${it.sourceFile}`));
  card.appendChild(metaLines);

  const warns = makeEl("div", "confirm-warns");
  if (!it.crcValid) warns.appendChild(makeEl("span", "ios-badge red", "Cần kiểm tra mã"));
  if (it.serviceCode === "QRIBFTTC") warns.appendChild(makeEl("span", "ios-badge orange", "Chuyển qua thẻ"));
  if (it.amount <= 0) warns.appendChild(makeEl("span", "ios-badge orange", "Tự nhập số tiền"));
  if (warns.children.length > 0) card.appendChild(warns);

  info.appendChild(card);

  // Sync checkbox "Tự mở app" & select ngân hàng ngay trong sheet
  $("chkAutoOpenBank").checked = autoOpen;
  $("autoOpenBankLabel").textContent = `Tự mở ${bankInfo.shortName}`;
  $("confirmBankSelect").value = bankInfo.id;

  const remainingAfter = state.items.filter((x) => x.status === "pending" && x.id !== it.id).length;
  const btnLeft = $("btnConfirmRetry");
  const btnRight = $("btnConfirmPaidNext");

  if (isReadyToOpen) {
    // Đã bấm Đã chuyển ở đơn trước khi bỏ tick tự mở -> đổi nút chính thành Mở app ngân hàng!
    $("confirmGuideText").textContent = remainingAfter > 0
      ? `Bấm Mở ${bankInfo.shortName} để thanh toán đơn #${idx + 1} (còn ${remainingAfter} đơn sau).`
      : `Đơn cuối — bấm Mở ${bankInfo.shortName} để thanh toán.`;
    btnLeft.textContent = "Đã chuyển";
    btnLeft.className = "ios-btn ios-btn-tinted ios-btn-lg";
    btnRight.textContent = `Mở ${bankInfo.shortName}`;
    btnRight.className = "ios-btn ios-btn-teal ios-btn-lg";
  } else {
    $("confirmGuideText").textContent = remainingAfter > 0
      ? (autoOpen
          ? `Bấm Đã chuyển để tự mở ${bankInfo.shortName} đơn tiếp theo (còn ${remainingAfter} đơn).`
          : `Bấm Đã chuyển để chuyển sang xem đơn tiếp theo (còn ${remainingAfter} đơn).`)
      : "Đây là đơn cuối — bấm Đã chuyển để xem báo cáo ca.";
    btnLeft.textContent = `Mở lại ${bankInfo.shortName}`;
    btnLeft.className = "ios-btn ios-btn-teal ios-btn-lg";
    btnRight.textContent = "Đã chuyển";
    btnRight.className = "ios-btn ios-btn-success ios-btn-lg";
  }

  $("confirmIssueBox").classList.add("hidden");
  $("issueNoteInput").value = "";
  state.ui.selectedConfirmReason = "";
  renderChipGroup(
    $("issueChips"),
    state.ui.selectedConfirmReason,
    (r) => { state.ui.selectedConfirmReason = r; },
    true
  );

  openSheet($("confirmReturnModal"));
  if (!isReadyToOpen && state.meta.loopActive && state.meta.autoNextEnabled) {
    onStartCountdown();
  } else {
    onCancelCountdown();
  }
}

/* -------------------- Sheet: Kiểm tra chi tiết bộ nhớ đang lưu gì -------------------- */
export async function openStorageInspectorSheet() {
  const body = $("storageInspectorBody");
  body.innerHTML = "";
  openSheet($("storageInspectorModal"));

  const d = await getDetailedStorageBreakdown(state);
  const subtitle = d.estimate.supported && d.estimate.quota > 0
    ? `Đã dùng ${formatBytes(d.estimate.usage)} / ${formatBytes(d.estimate.quota)}`
    : "Đang lưu cục bộ trên trình duyệt";
  $("storageInspectorSubtitle").textContent = subtitle;

  const addInfoRow = (grp, title, sub, trailing) => {
    const row = makeEl("div", "ios-row");
    const b = makeEl("div", "ios-row-body");
    b.appendChild(makeEl("div", "ios-row-title semibold", title));
    if (sub) b.appendChild(makeEl("div", "ios-row-subtitle", sub));
    row.append(b, makeEl("div", "ios-row-trailing tabular", trailing));
    grp.appendChild(row);
  };

  // Nhóm 1: Dữ liệu chính
  const g1 = makeEl("div", "ios-group");
  addInfoRow(g1, "Đơn COD", `${d.itemsCount} đơn (chỉ lưu chữ, không lưu ảnh nặng)`, formatBytes(d.itemsBytes));
  addInfoRow(g1, "Nhật ký nạp", `${d.logCount} dòng (tự giữ tối đa 5.000 dòng)`, formatBytes(d.logBytes));
  addInfoRow(g1, "Chỉ mục chống trùng", `${d.fileKeysCount} file đã nhớ`, formatBytes(d.fileKeysBytes));
  addInfoRow(g1, "Danh sách ảnh lỗi", `${d.failedCount} tên file`, formatBytes(d.failedBytes));
  addInfoRow(g1, "Bộ mã ngân hàng", `${d.banksCount} ngân hàng`, formatBytes(d.banksBytes));
  addInfoRow(g1, "Cache chia sẻ tạm", d.shareTmpCount > 0 ? `${d.shareTmpCount} ảnh tạm chưa dọn` : "Trống (tự dọn sau khi đọc)", d.shareTmpCount > 0 ? "Cần dọn" : "0 B");
  body.appendChild(g1);

  // Nhóm 2: Thư mục đã nhớ
  const hdr2 = makeEl("div", "ios-section-header", "Thư mục QR đã nhớ");
  hdr2.style.marginTop = "16px";
  body.appendChild(hdr2);
  const g2 = makeEl("div", "ios-group");
  addInfoRow(
    g2,
    d.savedDirName ? d.savedDirName : "Chưa nhớ thư mục nào",
    d.savedDirName ? "Bấm Quét lại thư mục để nạp nhanh ảnh mới" : "Bấm Chọn thư mục để lưu lần đầu",
    d.savedDirName ? "Đã lưu" : "—"
  );
  body.appendChild(g2);

  // Nhóm 3: Xem nhanh 5 đơn gần nhất
  if (state.items.length > 0) {
    const hdr3 = makeEl("div", "ios-section-header", "5 đơn gần nhất trong bộ nhớ");
    hdr3.style.marginTop = "16px";
    body.appendChild(hdr3);
    const g3 = makeEl("div", "ios-group");
    const recent = [...state.items].slice(-5).reverse();
    for (const it of recent) {
      const idx = state.items.indexOf(it) + 1;
      const statusTxt = it.status === "done" ? "Đã nộp" : it.status === "issue" ? "Lỗi" : "Chờ";
      addInfoRow(g3, `#${idx} · ${it.bankName}`, `${it.account} · ${statusTxt}`, formatVND(it.amount));
    }
    body.appendChild(g3);
  }

  // Nhóm 4: Xem nhanh 3 dòng nhật ký gần nhất
  if (state.scanLog.length > 0) {
    const hdr4 = makeEl("div", "ios-section-header", "3 nhật ký gần nhất");
    hdr4.style.marginTop = "16px";
    body.appendChild(hdr4);
    const g4 = makeEl("div", "ios-group");
    for (const e of state.scanLog.slice(0, 3)) {
      addInfoRow(g4, e.fileName || e.source, e.detail || e.outcome, formatTime(e.at));
    }
    body.appendChild(g4);
  }

  const forgetBtn = $("btnForgetSavedDir");
  if (forgetBtn) forgetBtn.classList.toggle("hidden", !d.savedDirName);
}
