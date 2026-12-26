/* Render nội dung các Modal Sheets: Chi tiết đơn, Báo lỗi, Xác nhận vòng lặp */

import { ISSUE_REASONS, getPaymentAppInfo } from "../config/constants.js";
import { state, getStats } from "../core/state.js";
import { $, copyText, formatDuration, formatVND, makeEl } from "../core/utils.js";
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
