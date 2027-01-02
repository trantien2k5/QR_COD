/* Render danh sách đơn QR tối giản (chạm STK để chép, chạm thẻ mở Chi tiết, nút Mở ngân hàng động) */

import { getPaymentAppInfo } from "../config/constants.js";
import { state, getFilteredEntries, getOrderedPending } from "../core/state.js";
import { $, bankInitials, copyText, formatVND, getBankColor, makeEl } from "../core/utils.js";
import { icons } from "./icons.js";
import { showToast } from "./toast.js";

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
  const searchWrap = $("searchBarWrap");
  const bulkRow = $("ordersBulkRow");
  const countLabel = $("ordersCountLabel");
  const retryAllBtn = $("btnRetryAllIssuesInline");
  const filtered = getFilteredEntries();
  const orderedPending = getOrderedPending();
  const nextId = orderedPending.length > 0 ? orderedPending[0].id : null;
  const app = getPaymentAppInfo(state.meta.paymentApp);

  listEl.innerHTML = "";

  if (state.items.length === 0) {
    emptyState.classList.remove("hidden");
    toolbar.classList.add("hidden");
    bulkRow.classList.add("hidden");
    return;
  }

  emptyState.classList.add("hidden");
  toolbar.classList.remove("hidden");
  // Chỉ hiện ô tìm kiếm khi có nhiều hơn 6 đơn (giữ giao diện siêu gọn)
  searchWrap.classList.toggle("hidden", state.items.length <= 6 && !state.ui.searchQuery);
  bulkRow.classList.remove("hidden");
  countLabel.textContent = `${filtered.length}/${state.items.length} đơn`;

  const issueCount = state.items.filter((x) => x.status === "issue").length;
  if (retryAllBtn) {
    retryAllBtn.classList.toggle("hidden", !(state.ui.currentFilter === "issue" && issueCount > 0));
  }

  if (filtered.length === 0) {
    const emptyFilter = makeEl("div", "ios-empty");
    emptyFilter.style.padding = "26px 20px";
    const msg =
      state.ui.currentFilter === "pending"
        ? "Không còn đơn chờ nộp."
        : state.ui.currentFilter === "issue"
          ? "Không có đơn lỗi."
          : "Chưa có đơn đã nộp.";
    emptyFilter.appendChild(makeEl("p", "", msg));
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

    // Header: Bank avatar + Bank name + Amount + Quick Delete button (tap header -> detail)
    const head = makeEl("div", "order-head");
    head.style.cursor = "pointer";
    head.addEventListener("click", () => onOpenDetail(it.id));

    const avatar = makeEl("div", "bank-avatar", bankInitials(it.bankName));
    avatar.style.background = getBankColor(it.bin, state.bankMap);

    const titleCol = makeEl("div", "order-title-col");
    const bankLine = makeEl("div", "order-bank-line");
    bankLine.appendChild(makeEl("span", "order-bank-name", it.bankName));
    bankLine.appendChild(makeEl("span", "order-seq", `#${index}`));
    if (isNext && it.status === "pending") {
      bankLine.appendChild(makeEl("span", "ios-badge teal", "Kế"));
    }
    titleCol.appendChild(bankLine);

    const subLine = makeEl("div", "order-sub-line");
    const stkBtn = makeEl("button", "stk-copy-btn mono", it.account);
    stkBtn.type = "button";
    stkBtn.title = "Chạm để chép STK";
    stkBtn.addEventListener("click", async (e) => {
      e.stopPropagation();
      const ok = await copyText(it.account);
      if (ok) showToast(`Đã chép STK ${it.account}`);
    });
    subLine.appendChild(stkBtn);
    titleCol.appendChild(subLine);

    const amtCol = makeEl("div", "order-amount-col");
    amtCol.appendChild(makeEl("div", "order-amount", it.amount > 0 ? formatVND(it.amount) : "Tùy nhập"));

    const btnDel = makeEl("button", "order-delete-btn");
    btnDel.type = "button";
    btnDel.title = `Xóa đơn #${index}`;
    btnDel.setAttribute("aria-label", `Xóa đơn #${index}`);
    btnDel.innerHTML = icons.trash(16);
    btnDel.addEventListener("click", (e) => {
      e.stopPropagation();
      onDeleteItem(it.id, index);
    });

    head.append(avatar, titleCol, amtCol, btnDel);
    card.appendChild(head);

    // Essential warning badges only
    const badges = makeEl("div", "order-meta-badges");
    if (!it.crcValid) badges.appendChild(makeEl("span", "ios-badge red", "Cần kiểm tra mã"));
    if (it.serviceCode === "QRIBFTTC") badges.appendChild(makeEl("span", "ios-badge orange", "Qua thẻ"));
    if (it.attempts > 1) badges.appendChild(makeEl("span", "ios-badge gray", `Mở ${it.attempts} lần`));
    if (badges.children.length > 0) card.appendChild(badges);

    // 1-line memo only (full details in Detail Sheet)
    if (it.memo) {
      const details = makeEl("div", "order-details");
      const l = makeEl("div", "order-detail-line");
      l.append(makeEl("span", "order-detail-key", "ND"), makeEl("span", "order-detail-val", it.memo));
      details.appendChild(l);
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

    // Actions (3 clean thumb buttons)
    if (it.status === "done") {
      const actions = makeEl("div", "order-actions done-actions");
      const btnUndo = makeEl("button", "ios-btn ios-btn-tinted ios-btn-sm", "Hoàn tác");
      btnUndo.type = "button";
      btnUndo.addEventListener("click", () => onConfirmUndoDone(it, index));

      const btnDelBottom = makeEl("button", "ios-btn ios-btn-danger ios-btn-sm", "Xóa");
      btnDelBottom.type = "button";
      btnDelBottom.addEventListener("click", () => onDeleteItem(it.id, index));

      actions.append(btnUndo, btnDelBottom);
      card.appendChild(actions);
    } else {
      const actions = makeEl("div", "order-actions");

      const btnBidv = makeEl("button", "ios-btn ios-btn-teal ios-btn-sm");
      btnBidv.type = "button";
      btnBidv.innerHTML = `${icons.arrowRight(14)}<span>${it.status === "issue" ? `Thử lại ${app.shortName}` : `Mở ${app.shortName}`}</span>`;
      btnBidv.addEventListener("click", () => onOpenBidv(it.id, state.meta.loopActive));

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

      actions.append(btnBidv, btnDone, btnIssue);
      card.appendChild(actions);
    }

    frag.appendChild(card);
  }

  if (filtered.length > visible.length) {
    const remaining = filtered.length - visible.length;
    const moreBtn = makeEl(
      "button",
      "ios-btn ios-btn-secondary ios-btn-block load-more-btn",
      `Hiện thêm ${Math.min(80, remaining)} đơn (còn ${remaining})`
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
