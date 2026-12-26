/* VietQR / EMVCo parser, bank lookup & BIDV autofill deeplink builder */

import { BUILTIN_BANKS, VIETQR_BANKS_API } from "../config/constants.js";
import { state, saveBanksCache, saveItems } from "../core/state.js";

export function parseTLV(str) {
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

export function crc16Ccitt(str) {
  let crc = 0xffff;
  for (let i = 0; i < str.length; i++) {
    crc ^= str.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

export function lookupBank(bin) {
  return state.bankMap[bin] || { code: "", shortName: bin ? `BIN ${bin}` : "Không rõ" };
}

export function parseVietQR(rawInput, sourceFile = "") {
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
  const merchantTags = [
    "38",
    ...Object.keys(top).filter((t) => Number(t) >= 26 && Number(t) <= 51 && t !== "38"),
  ];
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
  const now = Date.now();
  const seq = state.ui.nextOrderSeq++;

  return {
    ok: true,
    data: {
      id: `${now}_${Math.random().toString(36).slice(2, 8)}`,
      orderSeq: seq,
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
      done: false,
      issueReason: "",
      issueNote: "",
      attempts: 0,
      scanCount: 1,
      lastScannedAt: now,
      sourceFile: sourceFile || "",
      createdAt: now,
      lastAttemptAt: null,
      paidAt: null,
    },
  };
}

export function getReturnUrl() {
  // dl.vietqr.io cần tham số `url` hợp lệ để kích hoạt trang autofill (HTTP 200)
  const origin = window.location.origin;
  if (!origin || origin === "null" || origin.startsWith("file:")) {
    return "https://dl.vietqr.io/";
  }
  const target = new URL("./?returned=1", window.location.href);
  if (target.hostname === "localhost") {
    target.hostname = "127.0.0.1";
  }
  return target.href;
}

export function buildBankDeeplink(item, appId = null) {
  const bank = lookupBank(item.bin);
  const code = (item.bankCode || bank.code || "").toLowerCase();
  if (!code) return null;

  const targetApp = (appId || state.meta.paymentApp || "bidv").toLowerCase();
  const qs = [
    `app=${encodeURIComponent(targetApp)}`,
    `ba=${encodeURIComponent(item.account)}@${encodeURIComponent(code)}`,
    ...(item.amount > 0 ? [`am=${encodeURIComponent(String(item.amount))}`] : []),
    ...(item.memo ? [`tn=${encodeURIComponent(item.memo)}`] : []),
    ...(item.beneficiary ? [`bn=${encodeURIComponent(item.beneficiary)}`] : []),
    `url=${encodeURIComponent(getReturnUrl())}`,
  ].join("&");
  return `https://dl.vietqr.io/pay?${qs}`;
}

export function buildBidvDeeplink(item) {
  return buildBankDeeplink(item, state.meta.paymentApp || "bidv");
}

export async function refreshBanksIfOnline(onUpdated) {
  if (!navigator.onLine) return;
  try {
    const res = await fetch(VIETQR_BANKS_API, { cache: "default" });
    if (!res.ok) return;
    const json = await res.json();
    if (!Array.isArray(json.data)) return;

    const fresh = {};
    for (const b of json.data) {
      if (b && b.bin && b.code) {
        const bin = String(b.bin);
        fresh[bin] = {
          code: String(b.code).toLowerCase(),
          shortName: b.shortName || b.name || String(b.code),
          color: (BUILTIN_BANKS[bin] && BUILTIN_BANKS[bin].color) || undefined,
        };
      }
    }

    state.bankMap = { ...BUILTIN_BANKS, ...fresh };
    await saveBanksCache(fresh);

    const changed = [];
    for (const it of state.items) {
      const info = state.bankMap[it.bin];
      if (info && (!it.bankCode || it.bankName.startsWith("BIN "))) {
        it.bankCode = info.code;
        it.bankName = info.shortName;
        changed.push(it);
      }
    }
    if (changed.length > 0) {
      await saveItems(changed);
      if (typeof onUpdated === "function") onUpdated();
    }
  } catch (_) {}
}
