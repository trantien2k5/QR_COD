/* Cấu hình hằng số cho QR COD -> BIDV */

export const DB_NAME = "qr_cod_bidv_idb";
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

export const ISSUE_REASONS = [
  "VA hết hạn / đã đóng",
  "BIDV không tự điền",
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
  "970419": { code: "ncb", shortName: "NCB", color: "#00529B" },
  "970424": { code: "shbvn", shortName: "ShinhanBank", color: "#0046FF" },
  "970430": { code: "pgb", shortName: "PGBank", color: "#F58220" },
  "970433": { code: "vietbank", shortName: "VietBank", color: "#0069AA" },
  "970438": { code: "bvb", shortName: "BaoVietBank", color: "#0066B3" },
  "970427": { code: "vab", shortName: "VietABank", color: "#0059A9" },
  "970452": { code: "klb", shortName: "KienLongBank", color: "#00A79D" },
  "970400": { code: "sgicb", shortName: "SaigonBank", color: "#004B87" },
  "970406": { code: "dob", shortName: "DongABank", color: "#005596" },
  "970408": { code: "gpb", shortName: "GPBank", color: "#0073BC" },
  "970414": { code: "oceanbank", shortName: "OceanBank", color: "#0077C0" },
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
};

// Danh sách app ngân hàng hỗ trợ deeplink VietQR (đối chiếu từ api.vietqr.io/v2/android-app-deeplinks)
export const PAYMENT_APPS = [
  { id: "bidv", shortName: "BIDV", name: "BIDV SmartBanking", autofill: true },
  { id: "mb", shortName: "MB", name: "MB Bank", autofill: true },
  { id: "icb", shortName: "VietinBank", name: "VietinBank iPay", autofill: true },
  { id: "acb", shortName: "ACB", name: "ACB ONE", autofill: true },
  { id: "ocb", shortName: "OCB", name: "OCB OMNI", autofill: true },
  { id: "vcb", shortName: "VCB", name: "VCB Digibank", autofill: false },
  { id: "tcb", shortName: "TCB", name: "Techcombank Mobile", autofill: false },
  { id: "vpb", shortName: "VPBank", name: "VPBank NEO", autofill: false },
  { id: "tpb", shortName: "TPBank", name: "TPBank Mobile", autofill: false },
  { id: "vba", shortName: "Agribank", name: "Agribank Plus", autofill: false },
  { id: "hdb", shortName: "HDBank", name: "HDBank", autofill: false },
  { id: "shb", shortName: "SHB", name: "SHB SAHA", autofill: false },
  { id: "vib-2", shortName: "VIB", name: "MyVIB", autofill: false },
  { id: "lpb", shortName: "LPBank", name: "LPBank", autofill: false },
  { id: "seab", shortName: "SeABank", name: "SeAMobile", autofill: false },
  { id: "scb", shortName: "SCB", name: "SCB Mobile Banking", autofill: false },
  { id: "cake", shortName: "CAKE", name: "CAKE by VPBank", autofill: false },
  { id: "timo", shortName: "Timo", name: "Timo Digital Bank", autofill: false },
  { id: "eib", shortName: "Eximbank", name: "Eximbank EDigi", autofill: false },
  { id: "nab", shortName: "NamABank", name: "Nam A Bank", autofill: false },
  { id: "abb", shortName: "ABBank", name: "ABBank", autofill: false },
  { id: "pvcb", shortName: "PVcomBank", name: "PVConnect", autofill: false },
  { id: "shbvn", shortName: "Shinhan", name: "Shinhan SOL", autofill: false },
  { id: "wvn", shortName: "Woori", name: "Woori WON", autofill: false },
  { id: "klb", shortName: "Kienlong", name: "KienlongBank Plus", autofill: false },
  { id: "bvb", shortName: "BaoViet", name: "BAOVIET Smart", autofill: false },
  { id: "vab", shortName: "VietABank", name: "Vietbank Digital", autofill: false },
  { id: "ncb", shortName: "NCB", name: "NCB iziMobile", autofill: false },
  { id: "sgicb", shortName: "SaigonBank", name: "SaigonBank", autofill: false },
  { id: "cimb", shortName: "CIMB", name: "Octo by CIMB", autofill: false },
];

export function getPaymentAppInfo(appId) {
  return PAYMENT_APPS.find((a) => a.id === appId) || PAYMENT_APPS[0];
}

export const DEFAULT_META = {
  loopActive: false,
  awaitingId: null,
  awaitingOpened: false, // false = đang chờ người dùng bấm Mở app ngân hàng; true = đã mở, chờ xác nhận
  autoOpenBank: true, // tick "Tự động mở app ngân hàng khi chuyển đơn"
  paymentApp: "bidv", // app ngân hàng mặc định
  loopStartedAt: null,
  loopCompletedInSession: 0,
  autoNextEnabled: false,
  sortMode: "order",
  theme: "auto", // auto | light | dark
  failedFiles: [], // [{ name, reason, attempts, at }]
  importedFileKeys: {}, // { "name|size|lastModified": itemId } — bỏ qua tức thì file đã nạp
};
