/* Cấu hình hằng số cho QR COD — Thanh toán VietQR đa ngân hàng */

export const APP_NAME = "QR COD";
export const APP_VERSION = "4.2";
export const APK_VERSION = "6.0";
export const APK_URL = "./dist/QR-COD.apk";
export const APK_FILENAME = "QR-COD.apk";

export const DB_NAME = "qr_cod_bidv_idb"; // Giữ nguyên tên DB cũ để không mất dữ liệu người dùng
export const DB_VERSION = 1;

// Khóa localStorage cũ (dùng để migrate tự động sang IndexedDB)
export const LEGACY_STORAGE_KEYS = {
  items: "qr_cod_bidv_items_v1",
  meta: "qr_cod_bidv_meta_v2",
  banks: "qr_cod_vietqr_banks_v1",
  migratedFlag: "qr_cod_bidv_migrated_idb_v1",
};

export const JSQR_CDN = "https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.min.js";
export const VIETQR_BANKS_API = "https://api.vietqr.io/v2/banks";
export const VIETQR_ANDROID_APPS_API = "https://api.vietqr.io/v2/android-app-deeplinks";

export const ISSUE_REASONS = [
  "VA hết hạn / đã đóng",
  "App ngân hàng không tự điền",
  "Sai số tiền / thông tin",
  "Hết tiền / vượt hạn mức",
  "Lỗi mạng / bảo trì",
  "Khác",
];

// Danh sách ngân hàng VN phổ biến (BIN -> mã VietQR + tên ngắn + màu nhận diện)
export const BUILTIN_BANKS = {
  "970415": { code: "icb", shortName: "VietinBank", color: "#005AAB" },
  "970436": { code: "vcb", shortName: "Vietcombank", color: "#007A33" },
  "970418": { code: "bidv", shortName: "BIDV", color: "#006B68" },
  "970405": { code: "vba", shortName: "Agribank", color: "#A01D34" },
  "970448": { code: "ocb", shortName: "OCB", color: "#008444" },
  "970422": { code: "mb", shortName: "MBBank", color: "#141ED2" },
  "970407": { code: "tcb", shortName: "Techcombank", color: "#E31E24" },
  "970416": { code: "acb", shortName: "ACB", color: "#0066B3" },
  "970432": { code: "vpb", shortName: "VPBank", color: "#00A651" },
  "970423": { code: "tpb", shortName: "TPBank", color: "#6E2B8B" },
  "970403": { code: "stb", shortName: "Sacombank", color: "#005BAA" },
  "970437": { code: "hdb", shortName: "HDBank", color: "#E31B23" },
  "970454": { code: "vccb", shortName: "VietCapitalBank", color: "#2D3192" },
  "970429": { code: "scb", shortName: "SCB", color: "#005BAC" },
  "970441": { code: "vib", shortName: "VIB", color: "#0066CC" },
  "970443": { code: "shb", shortName: "SHB", color: "#F37021" },
  "970431": { code: "eib", shortName: "Eximbank", color: "#0072BC" },
  "970426": { code: "msb", shortName: "MSB", color: "#ED1C24" },
  "546034": { code: "cake", shortName: "CAKE", color: "#E6007E" },
  "546035": { code: "ubank", shortName: "Ubank", color: "#FF6600" },
  "963388": { code: "timo", shortName: "Timo", color: "#6C3EB8" },
  "970449": { code: "lpb", shortName: "LPBank", color: "#784D24" },
  "970440": { code: "seab", shortName: "SeABank", color: "#CC202E" },
  "970425": { code: "abb", shortName: "ABBANK", color: "#009999" },
  "970409": { code: "bab", shortName: "BacABank", color: "#D4A017" },
  "970428": { code: "nab", shortName: "NamABank", color: "#0054A6" },
  "970412": { code: "pvcb", shortName: "PVcomBank", color: "#F7941D" },
  "971133": { code: "pvdb", shortName: "PVcomBank Pay", color: "#F7941D" },
  "970419": { code: "ncb", shortName: "NCB", color: "#00529B" },
  "970424": { code: "shbvn", shortName: "ShinhanBank", color: "#0046FF" },
  "970430": { code: "pgb", shortName: "PGBank", color: "#F58220" },
  "970433": { code: "vietbank", shortName: "VietBank", color: "#0069AA" },
  "970438": { code: "bvb", shortName: "BaoVietBank", color: "#0066B3" },
  "970427": { code: "vab", shortName: "VietABank", color: "#0059A9" },
  "970452": { code: "klb", shortName: "KienLongBank", color: "#00A79D" },
  "970400": { code: "sgicb", shortName: "SaigonBank", color: "#004B87" },
  "970406": { code: "vikki", shortName: "Vikki", color: "#005596" },
  "970408": { code: "gpb", shortName: "GPBank", color: "#0073BC" },
  "970414": { code: "mbv", shortName: "MBV", color: "#0077C0" },
  "970446": { code: "coopbank", shortName: "COOPBANK", color: "#006633" },
  "970434": { code: "ivb", shortName: "IndovinaBank", color: "#C8102E" },
  "970439": { code: "pbvn", shortName: "PublicBank", color: "#E21836" },
  "970457": { code: "wvn", shortName: "Woori", color: "#0067AC" },
  "970458": { code: "uob", shortName: "UOB", color: "#0033A0" },
  "970442": { code: "hlb", shortName: "HongLeong", color: "#002B7F" },
  "970410": { code: "scvn", shortName: "StandardChartered", color: "#0072AA" },
  "458761": { code: "hsbc", shortName: "HSBC", color: "#DB0011" },
  "422589": { code: "cimb", shortName: "CIMB", color: "#EC1C24" },
  "668888": { code: "kbank", shortName: "KBank", color: "#138F2D" },
  "971005": { code: "vtlMoney", shortName: "ViettelMoney", color: "#EE0033" },
  "971011": { code: "vnptMoney", shortName: "VNPTMoney", color: "#0066B3" },
  "971025": { code: "momo", shortName: "MoMo", color: "#A50064" },
  "971101": { code: "zalopay", shortName: "ZaloPay", color: "#008FE5" },
  "963326": { code: "tnex", shortName: "TNEX", color: "#2D3A8C" },
  "970444": { code: "cbb", shortName: "CBBank", color: "#006837" },
  "970421": { code: "vrb", shortName: "VRB", color: "#005BAC" },
  "999888": { code: "vbsp", shortName: "VBSP", color: "#006633" },
  "796500": { code: "dbs", shortName: "DBSBank", color: "#CC0000" },
  "533948": { code: "citibank", shortName: "Citibank", color: "#003B70" },
};

// Danh sách đầy đủ 34 app ngân hàng hỗ trợ deeplink VietQR (đối chiếu từ api.vietqr.io/v2/android-app-deeplinks)
export const PAYMENT_APPS = [
  // 5 ngân hàng hỗ trợ tự điền thông tin (autofill = 1)
  { id: "bidv", shortName: "BIDV", name: "BIDV SmartBanking", autofill: true, color: "#006B68" },
  { id: "mb", shortName: "MB", name: "MB Bank", autofill: true, color: "#141ED2" },
  { id: "icb", shortName: "VietinBank", name: "VietinBank iPay", autofill: true, color: "#005AAB" },
  { id: "acb", shortName: "ACB", name: "ACB ONE", autofill: true, color: "#0066B3" },
  { id: "ocb", shortName: "OCB", name: "OCB OMNI", autofill: true, color: "#008444" },
  // 29 app ngân hàng mở qua deeplink VietQR (mở app)
  { id: "vcb", shortName: "VCB", name: "VCB Digibank", autofill: false, color: "#007A33" },
  { id: "tcb", shortName: "TCB", name: "Techcombank Mobile", autofill: false, color: "#C8102E" },
  { id: "vpb", shortName: "VPBank", name: "VPBank NEO", autofill: false, color: "#008A43" },
  { id: "tpb", shortName: "TPBank", name: "TPBank Mobile", autofill: false, color: "#6E2B8B" },
  { id: "vba", shortName: "Agribank", name: "Agribank Plus", autofill: false, color: "#A01D34" },
  { id: "hdb", shortName: "HDBank", name: "HDBank", autofill: false, color: "#C91C22" },
  { id: "shb", shortName: "SHB", name: "SHB SAHA", autofill: false, color: "#E25A12" },
  { id: "vib-2", shortName: "VIB", name: "MyVIB", autofill: false, color: "#0066CC" },
  { id: "lpb", shortName: "LPBank", name: "LPBank", autofill: false, color: "#784D24" },
  { id: "seab", shortName: "SeABank", name: "SeAMobile", autofill: false, color: "#B81C2A" },
  { id: "scb", shortName: "SCB", name: "SCB Mobile Banking", autofill: false, color: "#005BAC" },
  { id: "cake", shortName: "CAKE", name: "CAKE by VPBank", autofill: false, color: "#C9006D" },
  { id: "timo", shortName: "Timo", name: "Timo Digital Bank", autofill: false, color: "#6C3EB8" },
  { id: "eib", shortName: "Eximbank", name: "Eximbank EDigi", autofill: false, color: "#0068AE" },
  { id: "nab", shortName: "NamABank", name: "Nam A Bank Open Banking", autofill: false, color: "#0054A6" },
  { id: "abb", shortName: "ABBank", name: "ABBank", autofill: false, color: "#008484" },
  { id: "coopbank", shortName: "Co-opBank", name: "Co-opBank Mobile Banking", autofill: false, color: "#006B3C" },
  { id: "pvcb", shortName: "PVcomBank", name: "PVConnect", autofill: false, color: "#D4790A" },
  { id: "shbvn", shortName: "Shinhan", name: "Shinhan SOL Việt Nam", autofill: false, color: "#0046FF" },
  { id: "wvn", shortName: "Woori", name: "Woori WON Vietnam", autofill: false, color: "#0067AC" },
  { id: "klb", shortName: "Kienlong", name: "KienlongBank Plus", autofill: false, color: "#00897F" },
  { id: "bvb", shortName: "BaoViet", name: "BAOVIET Smart", autofill: false, color: "#0066B3" },
  { id: "vab", shortName: "VietABank", name: "Vietbank Digital Plus", autofill: false, color: "#0059A9" },
  { id: "ncb", shortName: "NCB", name: "NCB iziMobile", autofill: false, color: "#00529B" },
  { id: "acb-biz", shortName: "ACB Biz", name: "ACB ONE Biz", autofill: false, color: "#004A8F" },
  { id: "mbv", shortName: "MBV", name: "MBV Bank", autofill: false, color: "#006BA8" },
  { id: "pbvn", shortName: "PublicBank", name: "PB engage VN", autofill: false, color: "#C91530" },
  { id: "sgicb", shortName: "SaigonBank", name: "SaigonBank Smart Banking", autofill: false, color: "#004B87" },
  { id: "cimb", shortName: "CIMB", name: "Octo by CIMB Vietnam", autofill: false, color: "#C91620" },
];

export function getPaymentAppInfo(appId) {
  const key = String(appId || "").trim().toLowerCase();
  if (key === "vib") return PAYMENT_APPS.find((a) => a.id === "vib-2") || PAYMENT_APPS[0];
  if (key === "mbb" || key === "mbbank") return PAYMENT_APPS.find((a) => a.id === "mb") || PAYMENT_APPS[0];
  if (key === "oceanbank") return PAYMENT_APPS.find((a) => a.id === "mbv") || PAYMENT_APPS[0];
  return PAYMENT_APPS.find((a) => a.id === key) || PAYMENT_APPS[0];
}

function hexToRgb(hex) {
  const clean = String(hex || "#006B68").replace("#", "");
  if (clean.length !== 6) return [0, 107, 104];
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function shadeHex(hex, factor) {
  const [r, g, b] = hexToRgb(hex);
  const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
  return `#${[clamp(r * factor), clamp(g * factor), clamp(b * factor)]
    .map((v) => v.toString(16).padStart(2, "0"))
    .join("")}`;
}

export function getBankTheme(appId) {
  const app = getPaymentAppInfo(appId);
  const base = app.color || "#006B68";
  const [r, g, b] = hexToRgb(base);
  const mid = shadeHex(base, 0.72);
  const deep = shadeHex(base, 0.44);
  return {
    accent: base,
    soft: `rgba(${r}, ${g}, ${b}, 0.13)`,
    gradient: `linear-gradient(145deg, ${base} 0%, ${mid} 55%, ${deep} 100%)`,
    shadow: `0 16px 32px -14px rgba(${r}, ${g}, ${b}, 0.48), 0 0 0 0.5px rgba(255, 255, 255, 0.18) inset`,
  };
}

export const DEFAULT_META = {
  loopActive: false,
  awaitingId: null,
  awaitingOpened: false, // false = đang chờ người dùng bấm Mở ngân hàng; true = đã mở, chờ xác nhận
  autoOpenBank: true, // tự mở app ngân hàng ngay khi bấm Đã chuyển
  paymentApp: "bidv", // app ngân hàng mặc định (có thể đổi sang tất cả ngân hàng VietQR)
  loopStartedAt: null,
  loopCompletedInSession: 0,
  autoNextEnabled: false,
  sortMode: "order",
  theme: "auto", // auto | light | dark
  failedFiles: [], // [{ name, reason, attempts, at }]
  importedFileKeys: {}, // { "name|size|lastModified": itemId } — bỏ qua tức thì file đã nạp
};
