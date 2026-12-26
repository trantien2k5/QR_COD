/* Render danh sách đơn QR theo chuẩn iOS Wallet / Reminders Cards (có nút Xóa nhanh từng bill) */

import { getPaymentAppInfo } from "../config/constants.js";
import { state, getFilteredEntries, getOrderedPending } from "../core/state.js";
import { $, bankInitials, formatVND, getBankColor, makeEl } from "../core/utils.js";
import { icons } from "./icons.js";

export function renderOrders({
  onOpenBidv,
  onOpenDetail,
  onSetStatus,
  onOpenIssue,
  onConfirmUndoDone,
  onDeleteItem,
}) {
  const listEl = $("orderList");
  const emptyState = $("emptyState");
  const toolbar = $("ordersToolbar");
  const bulkRow = $("ordersBulkRow");
  const countLabel = $("ordersCountLabel");
  const filtered = getFilteredEntries();
  const orderedPending = getOrderedPending();
  const nextId = orderedPending.length > 0 ? orderedPending[0].id : null;

  listEl.innerHTML = "";

  if (state.items.length === 0) {
    emptyState.classList.remove("hidden");
    toolbar.classList.add("hidden");
    bulkRow.classList.add("hidden");
    return;
  }

  emptyState.classList.add("hidden");
  toolbar.classList.remove("hidden");
  bulkRow.classList.remove("hidden");
  countLabel.textContent = `Hiển thị ${filtered.length}/${state.items.length} bill`;

  if (filtered.length === 0) {
    const emptyFilter = makeEl("div", "ios-empty");
    emptyFilter.style.padding = "28px 20px";
    emptyFilter.appendChild(makeEl("p", "", "Không có đơn nào trong mục này."));
    listEl.appendChild(emptyFilter);
    return;
  }

  const limit = Math.max(40, state.ui.visibleLimit || 80);
  const visible = filtered.slice(0, limit);
  const frag = document.createDocumentFragment();

  for (const { it, index } of visible) {
    const isNext = it.id === nextId;
    const card = makeEl(
      "article",
      `order-card${it.status === "done" ? " is-done" : ""}${it.status === "issue" ? " is-issue" : ""}${isNext ? " is-next" : ""}`
    );

    // Header: Bank avatar + Bank name + Amount + Quick Delete button
    const head = makeEl("div", "order-head");
    const avatar = makeEl("div", "bank-avatar", bankInitials(it.bankName));
    avatar.style.background = getBankColor(it.bin, state.bankMap);

    const titleCol = makeEl("div", "order-title-col");
    const bankLine = makeEl("div", "order-bank-line");
    bankLine.appendChild(makeEl("span", "order-bank-name", it.bankName));
    bankLine.appendChild(makeEl("span", "order-seq", `#${index}`));
    titleCol.appendChild(bankLine);

    const subLine = makeEl("div", "order-sub-line");
    subLine.appendChild(makeEl("span", "mono", it.account));
    titleCol.appendChild(subLine);

    const amtCol = makeEl("div", "order-amount-col");
    amtCol.appendChild(makeEl("div", "order-amount", it.amount > 0 ? formatVND(it.amount) : "Tùy nhập"));

    const btnDel = makeEl("button", "order-delete-btn");
    btnDel.type = "button";
    btnDel.title = `Xóa bill #${index}`;
    btnDel.setAttribute("aria-label", `Xóa bill #${index}`);
    btnDel.innerHTML = icons.trash(16);
    btnDel.addEventListener("click", (e) => {
      e.stopPropagation();
      onDeleteItem(it.id, index);
    });

    head.append(avatar, titleCol, amtCol, btnDel);
    card.appendChild(head);

    // Status & warning pills
    const badges = makeEl("div", "order-meta-badges");
    if (isNext && it.status === "pending") {
      badges.appendChild(makeEl("span", "ios-badge teal", "Kế tiếp"));
    }
    if (it.status === "done") badges.appendChild(makeEl("span", "ios-badge green", "Đã nộp"));
    if (it.status === "issue") badges.appendChild(makeEl("span", "ios-badge orange", "Cần xử lý"));
    if (!it.crcValid) badges.appendChild(makeEl("span", "ios-badge red", "Cần kiểm tra"));
    if (it.serviceCode === "QRIBFTTC") badges.appendChild(makeEl("span", "ios-badge orange", "Qua thẻ"));
    if (it.attempts > 1) badges.appendChild(makeEl("span", "ios-badge gray", `Thử ${it.attempts} lần`));
    if (badges.children.length > 0) card.appendChild(badges);

    // Memo & source file
    if (it.memo || it.sourceFile) {
      const details = makeEl("div", "order-details");
      if (it.memo) {
        const l = makeEl("div", "order-detail-line");
        l.append(makeEl("span", "order-detail-key", "ND"), makeEl("span", "order-detail-val", it.memo));
        details.appendChild(l);
      }
      if (it.sourceFile) {
        const l = makeEl("div", "order-detail-line");
        l.append(makeEl("span", "order-detail-key", "Ảnh"), makeEl("span", "muted-sm text-truncate", it.sourceFile));
        details.appendChild(l);
      }
      card.appendChild(details);
    }

    // Issue callout
    if (it.status === "issue" && (it.issueReason || it.issueNote)) {
      const note = makeEl(
        "div",
        "order-issue-note",
        `${it.issueReason}${it.issueNote ? " — " + it.issueNote : ""}`
      );
      card.appendChild(note);
    }

    // Actions
    if (it.status === "done") {
      const actions = makeEl("div", "order-actions done-actions");
      const btnDetail = makeEl("button", "ios-btn ios-btn-secondary ios-btn-sm", "Chi tiết");
      btnDetail.type = "button";
      btnDetail.addEventListener("click", () => onOpenDetail(it.id));

      const btnUndo = makeEl("button", "ios-btn ios-btn-tinted ios-btn-sm", "Hoàn tác");
      btnUndo.type = "button";
      btnUndo.addEventListener("click", () => onConfirmUndoDone(it, index));

      const btnDelBottom = makeEl("button", "ios-btn ios-btn-danger ios-btn-sm", "Xóa");
      btnDelBottom.type = "button";
      btnDelBottom.addEventListener("click", () => onDeleteItem(it.id, index));

      actions.append(btnDetail, btnUndo, btnDelBottom);
      card.appendChild(actions);
    } else {
      const actions = makeEl("div", "order-actions");

      const bankInfo = getPaymentAppInfo(state.meta.paymentApp);
      const btnBidv = makeEl("button", "ios-btn ios-btn-teal ios-btn-sm");
      btnBidv.type = "button";
      btnBidv.innerHTML = `${icons.arrowRight(14)}<span>${it.status === "issue" ? "Thử lại" : `Mở ${bankInfo.shortName}`}</span>`;
      btnBidv.addEventListener("click", () => onOpenBidv(it.id, false));

      const btnCopy = makeEl("button", "ios-btn ios-btn-secondary ios-btn-sm", "Chép");
      btnCopy.type = "button";
      btnCopy.addEventListener("click", () => onOpenDetail(it.id));

      const btnDone = makeEl("button", "ios-btn ios-btn-tinted ios-btn-sm", "Xong");
      btnDone.type = "button";
      btnDone.addEventListener("click", () => onSetStatus(it.id, "done"));

      const btnIssue = makeEl(
        "button",
        it.status === "issue" ? "ios-btn ios-btn-secondary ios-btn-sm" : "ios-btn ios-btn-warn ios-btn-sm",
        it.status === "issue" ? "Về chờ" : "Lỗi"
      );
      btnIssue.type = "button";
      btnIssue.addEventListener("click", () => {
        if (it.status === "issue") onSetStatus(it.id, "pending");
        else onOpenIssue(it.id);
      });

      actions.append(btnBidv, btnCopy, btnDone, btnIssue);
      card.appendChild(actions);
    }

    frag.appendChild(card);
  }

  if (filtered.length > visible.length) {
    const remaining = filtered.length - visible.length;
    const moreBtn = makeEl(
      "button",
      "ios-btn ios-btn-secondary ios-btn-block load-more-btn",
      `Hiện thêm ${Math.min(80, remaining)} bill (còn ${remaining})`
    );
    moreBtn.type = "button";
    moreBtn.addEventListener("click", () => {
      state.ui.visibleLimit = (state.ui.visibleLimit || 80) + 80;
      renderOrders({ onOpenBidv, onOpenDetail, onSetStatus, onOpenIssue, onConfirmUndoDone, onDeleteItem });
    });
    frag.appendChild(moreBtn);
  }

  listEl.appendChild(frag);
}
