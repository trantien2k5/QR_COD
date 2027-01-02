/* Render Modal Sheets đa ngân hàng: Chọn ngân hàng, Chi tiết đơn, Báo lỗi, Xác nhận vòng lặp tự động */

import { ISSUE_REASONS, PAYMENT_APPS, getPaymentAppInfo } from "../config/constants.js";
import { state, getStats } from "../core/state.js";
import { $, bankInitials, copyText, formatDuration, formatVND, makeEl } from "../core/utils.js";
import { icons } from "./icons.js";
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

export function renderBankPickerList(query = "", onPickBank) {
  const container = $("bankPickerList");
  if (!container) return;
  container.innerHTML = "";

  const q = String(query || "").trim().toLowerCase();
  const currentId = getPaymentAppInfo(state.meta.paymentApp).id;

  const matched = PAYMENT_APPS.filter((a) => {
    if (!q) return true;
    return (
      a.id.toLowerCase().includes(q) ||
      a.shortName.toLowerCase().includes(q) ||
      a.name.toLowerCase().includes(q)
    );
  });

  if (matched.length === 0) {
    const empty = makeEl("div", "ios-empty");
    empty.style.padding = "28px 16px";
    empty.appendChild(makeEl("p", "", "Không tìm thấy ngân hàng phù hợp."));
    container.appendChild(empty);
    return;
  }

  const autofillApps = matched.filter((a) => a.autofill);
  const otherApps = matched.filter((a) => !a.autofill);

  const appendGroup = (title, apps) => {
    if (apps.length === 0) return;
    container.appendChild(makeEl("div", "bank-picker-section-title", title));
    const grp = makeEl("div", "ios-group");
    for (const a of apps) {
      const selected = a.id === currentId;
      const row = makeEl("button", `ios-row is-interactive bank-picker-row${selected ? " is-selected" : ""}`);
      row.type = "button";

      const avatar = makeEl("span", "bank-row-avatar", bankInitials(a.shortName));
      avatar.style.background = a.color || "#006B68";

      const body = makeEl("div", "ios-row-body");
      body.appendChild(makeEl("div", "ios-row-title semibold", a.name));
      body.appendChild(
        makeEl(
          "div",
          "ios-row-subtitle",
          a.autofill ? "Hỗ trợ tự điền STK, số tiền & nội dung" : "Mở thẳng app ngân hàng qua VietQR"
        )
      );

      const badge = makeEl("span", `ios-badge ${a.autofill ? "green" : "gray"}`, a.autofill ? "Tự điền" : "Mở app");
      row.append(avatar, body, badge);

      if (selected) {
        const chk = makeEl("span", "bank-picker-check");
        chk.innerHTML = icons.check(16);
        row.appendChild(chk);
      }

      row.addEventListener("click", () => {
        if (typeof onPickBank === "function") onPickBank(a);
      });
      grp.appendChild(row);
    }
    container.appendChild(grp);
  };

  appendGroup(`Tự động điền (${autofillApps.length})`, autofillApps);
  appendGroup(`Mở qua VietQR (${otherApps.length})`, otherApps);
}

export function openBankPickerSheet(onPickBank) {
  const input = $("bankSearchInput");
  const clearBtn = $("btnClearBankSearch");
  if (input) input.value = "";
  if (clearBtn) clearBtn.classList.add("hidden");
  renderBankPickerList("", onPickBank);
  openSheet($("bankPickerModal"));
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
  const app = getPaymentAppInfo(state.meta.paymentApp);
  state.ui.activeDetailId = id;

  $("detailTitle").textContent = `#${idx + 1} · ${it.bankName}`;
  $("detailSubtitle").textContent =
    it.status === "done"
      ? "Đã nộp"
      : it.status === "issue"
        ? `Lỗi: ${it.issueReason}`
        : "Chờ nộp";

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

  $("detailToggleDone").textContent = it.status === "done" ? "Về chờ" : "Đã nộp";
  $("detailOpenBidv").textContent = `Mở ${app.name}`;
  openSheet($("detailModal"));
}

export function openIssueSheet(id) {
  const idx = state.items.findIndex((x) => x.id === id);
  if (idx < 0) return;
  const it = state.items[idx];
  state.ui.activeIssueItemId = id;
  state.ui.selectedModalReason = it.issueReason || ISSUE_REASONS[0];

  $("issueModalTitle").textContent = `Lỗi đơn #${idx + 1}`;
  $("issueModalSubtitle").textContent = `${it.bankName} · ${formatVND(it.amount)}`;
  $("issueModalNote").value = it.issueNote || "";

  renderChipGroup($("issueModalChips"), state.ui.selectedModalReason, (r) => {
    state.ui.selectedModalReason = r;
  });
  openSheet($("issueModal"));
}

export function renderConfirmReturnSheet(it, idx, onStartCountdown, onCancelCountdown) {
  const s = getStats();
  const app = getPaymentAppInfo(state.meta.paymentApp);
  const processed = s.doneCount + s.issueCount;
  const isReadyToOpen = state.meta.awaitingOpened === false;
  const autoOpen = state.meta.autoOpenBank !== false;

  const confirmBankLbl = $("confirmBankLabel");
  if (confirmBankLbl) confirmBankLbl.textContent = app.shortName;

  if (isReadyToOpen) {
    $("confirmHeading").textContent = `Đơn tiếp #${idx + 1}`;
  } else {
    $("confirmHeading").textContent = state.meta.loopActive ? "Đã chuyển xong?" : "Xác nhận giao dịch";
  }

  if (state.meta.loopActive) {
    const elapsed = state.meta.loopStartedAt ? formatDuration(Date.now() - state.meta.loopStartedAt) : "00:00";
    $("confirmMeta").textContent = `${processed}/${s.totalCount} xong · #${idx + 1} · ${elapsed}`;
  } else {
    $("confirmMeta").textContent = `Đơn #${idx + 1} · ${isReadyToOpen ? "Sẵn sàng" : `Lần ${it.attempts || 1}`}`;
  }

  const info = $("confirmReturnInfo");
  info.innerHTML = "";
  const card = makeEl("div", "confirm-card");
  card.appendChild(makeEl("div", "confirm-bank-pill", `#${idx + 1} · ${it.bankName}`));

  const amtEl = makeEl("div", "confirm-big-amount", it.amount > 0 ? formatVND(it.amount) : "Tự nhập tiền");
  if (it.amount > 0) {
    amtEl.style.cursor = "pointer";
    amtEl.title = "Chạm để chép số tiền";
    amtEl.addEventListener("click", async () => {
      if (await copyText(String(it.amount))) showToast(`Đã chép ${formatVND(it.amount)}`);
    });
  }
  card.appendChild(amtEl);

  const metaLines = makeEl("div", "confirm-meta-lines");
  const stkChip = makeEl("button", "confirm-copy-chip mono", `STK: ${it.account}`);
  stkChip.type = "button";
  stkChip.addEventListener("click", async () => {
    if (await copyText(it.account)) showToast(`Đã chép STK ${it.account}`);
  });
  metaLines.appendChild(stkChip);
  if (it.memo) metaLines.appendChild(makeEl("div", "", `ND: ${it.memo}`));
  card.appendChild(metaLines);

  const warns = makeEl("div", "confirm-warns");
  if (!it.crcValid) warns.appendChild(makeEl("span", "ios-badge red", "Cần kiểm tra mã"));
  if (it.serviceCode === "QRIBFTTC") warns.appendChild(makeEl("span", "ios-badge orange", "Qua thẻ"));
  if (it.amount <= 0) warns.appendChild(makeEl("span", "ios-badge orange", "Tự nhập tiền"));
  if (!app.autofill) warns.appendChild(makeEl("span", "ios-badge gray", `${app.shortName} mở app (có thể cần dán tay)`));
  if (warns.children.length > 0) card.appendChild(warns);

  info.appendChild(card);

  $("chkAutoOpenBank").checked = autoOpen;
  const autoOpenLbl = $("confirmAutoOpenLabel");
  if (autoOpenLbl) autoOpenLbl.textContent = `Tự mở ${app.shortName} đơn tiếp theo`;

  const remainingAfter = state.items.filter((x) => x.status === "pending" && x.id !== it.id).length;
  const btnLeft = $("btnConfirmRetry");
  const btnRight = $("btnConfirmPaidNext");

  if (isReadyToOpen) {
    $("confirmGuideText").textContent =
      remainingAfter > 0
        ? `Mở ${app.shortName} đơn #${idx + 1} (còn ${remainingAfter} đơn sau).`
        : `Đơn cuối — mở ${app.shortName} để thanh toán.`;
    btnLeft.textContent = "Đã chuyển";
    btnLeft.className = "ios-btn ios-btn-tinted ios-btn-lg";
    btnRight.textContent = `Mở ${app.shortName}`;
    btnRight.className = "ios-btn ios-btn-teal ios-btn-lg";
  } else {
    $("confirmGuideText").textContent =
      remainingAfter > 0
        ? autoOpen
          ? `Đã chuyển → mở ngay đơn tiếp (còn ${remainingAfter}).`
          : `Đã chuyển → xem đơn tiếp (còn ${remainingAfter}).`
        : "Đơn cuối — bấm Đã chuyển để hoàn tất ca.";
    btnLeft.textContent = `Mở lại ${app.shortName}`;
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
    (r) => {
      state.ui.selectedConfirmReason = r;
    },
    true
  );

  openSheet($("confirmReturnModal"));
  if (!isReadyToOpen && state.meta.loopActive && state.meta.autoNextEnabled) {
    onStartCountdown();
  } else {
    onCancelCountdown();
  }
}
