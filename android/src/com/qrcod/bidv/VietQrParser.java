package com.qrcod.bidv;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.provider.Browser;
import java.io.UnsupportedEncodingException;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.text.DecimalFormat;
import java.text.DecimalFormatSymbols;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

public class VietQrParser {
    public static class BankApp {
        public final String id;
        public final String shortName;
        public final String fullName;
        public final String packageName;
        public final boolean autofill;
        public final int accentColor;

        BankApp(String id, String shortName, String fullName, String packageName, boolean autofill, int accentColor) {
            this.id = id;
            this.shortName = shortName;
            this.fullName = fullName;
            this.packageName = packageName;
            this.autofill = autofill;
            this.accentColor = accentColor;
        }
    }

    // 5 ngân hàng hỗ trợ tự điền thông tin (autofill = 1 trên VietQR)
    public static final BankApp APP_BIDV = new BankApp("bidv", "BIDV", "BIDV SmartBanking", "com.vnpay.bidv", true, 0xFF006B68);
    public static final BankApp APP_MB = new BankApp("mb", "MB", "MB Bank", "com.mbmobile", true, 0xFF141ED2);
    public static final BankApp APP_ICB = new BankApp("icb", "VietinBank", "VietinBank iPay", "com.vietinbank.ipay", true, 0xFF005AAB);
    public static final BankApp APP_ACB = new BankApp("acb", "ACB", "ACB ONE", "mobile.acb.com.vn", true, 0xFF0066B3);
    public static final BankApp APP_OCB = new BankApp("ocb", "OCB", "OCB OMNI", "vn.com.ocb.awe", true, 0xFF008444);

    // Đầy đủ 34 app ngân hàng hỗ trợ deeplink VietQR (đối chiếu từ api.vietqr.io/v2/android-app-deeplinks)
    public static final List<BankApp> SUPPORTED_APPS = Arrays.asList(
            APP_BIDV,
            APP_MB,
            APP_ICB,
            APP_ACB,
            APP_OCB,
            new BankApp("vcb", "VCB", "VCB Digibank", "com.VCB", false, 0xFF007A33),
            new BankApp("tcb", "TCB", "Techcombank Mobile", "", false, 0xFFC8102E),
            new BankApp("vpb", "VPBank", "VPBank NEO", "", false, 0xFF008A43),
            new BankApp("tpb", "TPBank", "TPBank Mobile", "", false, 0xFF6E2B8B),
            new BankApp("vba", "Agribank", "Agribank Plus", "", false, 0xFFA01D34),
            new BankApp("hdb", "HDBank", "HDBank", "", false, 0xFFC91C22),
            new BankApp("shb", "SHB", "SHB SAHA", "", false, 0xFFE25A12),
            new BankApp("vib-2", "VIB", "MyVIB", "", false, 0xFF0066CC),
            new BankApp("lpb", "LPBank", "LPBank", "", false, 0xFF784D24),
            new BankApp("seab", "SeABank", "SeAMobile", "", false, 0xFFB81C2A),
            new BankApp("scb", "SCB", "SCB Mobile Banking", "", false, 0xFF005BAC),
            new BankApp("cake", "CAKE", "CAKE by VPBank", "", false, 0xFFC9006D),
            new BankApp("timo", "Timo", "Timo Digital Bank", "", false, 0xFF6C3EB8),
            new BankApp("eib", "Eximbank", "Eximbank EDigi", "", false, 0xFF0068AE),
            new BankApp("nab", "NamABank", "Nam A Bank Open Banking", "", false, 0xFF0054A6),
            new BankApp("abb", "ABBank", "ABBank", "", false, 0xFF008484),
            new BankApp("coopbank", "Co-opBank", "Co-opBank Mobile Banking", "", false, 0xFF006B3C),
            new BankApp("pvcb", "PVcomBank", "PVConnect", "", false, 0xFFD4790A),
            new BankApp("shbvn", "Shinhan", "Shinhan SOL Việt Nam", "", false, 0xFF0046FF),
            new BankApp("wvn", "Woori", "Woori WON Vietnam", "", false, 0xFF0067AC),
            new BankApp("klb", "Kienlong", "KienlongBank Plus", "", false, 0xFF00897F),
            new BankApp("bvb", "BaoViet", "BAOVIET Smart", "", false, 0xFF0066B3),
            new BankApp("vab", "VietABank", "Vietbank Digital Plus", "", false, 0xFF0059A9),
            new BankApp("ncb", "NCB", "NCB iziMobile", "", false, 0xFF00529B),
            new BankApp("acb-biz", "ACB Biz", "ACB ONE Biz", "", false, 0xFF004A8F),
            new BankApp("mbv", "MBV", "MBV Bank", "", false, 0xFF006BA8),
            new BankApp("pbvn", "PublicBank", "PB engage VN", "", false, 0xFFC91530),
            new BankApp("sgicb", "SaigonBank", "SaigonBank Smart Banking", "", false, 0xFF004B87),
            new BankApp("cimb", "CIMB", "Octo by CIMB Vietnam", "", false, 0xFFC91620)
    );

    public static BankApp getApp(String id) {
        if (id != null) {
            String k = id.trim().toLowerCase(Locale.US);
            if ("mbb".equals(k) || "mbbank".equals(k)) k = "mb";
            if ("vib".equals(k)) k = "vib-2";
            if ("oceanbank".equals(k)) k = "mbv";
            for (BankApp a : SUPPORTED_APPS) {
                if (a.id.equals(k)) return a;
            }
        }
        return APP_BIDV;
    }

    public enum ParseStatus {
        OK,
        NON_VIETQR,
        INVALID_VIETQR
    }

    public static class ParseResult {
        public final ParseStatus status;
        public final OrderItem item;
        public final String error;

        ParseResult(ParseStatus status, OrderItem item, String error) {
            this.status = status;
            this.item = item;
            this.error = error;
        }
    }

    public static Map<String, String> parseTLV(String str) {
        Map<String, String> map = new HashMap<>();
        if (str == null) return map;
        int i = 0;
        while (i + 4 <= str.length()) {
            String tag = str.substring(i, i + 2);
            String lenStr = str.substring(i + 2, i + 4);
            if (!isTwoDigits(lenStr)) break;
            int len = Integer.parseInt(lenStr);
            int vs = i + 4;
            int ve = vs + len;
            if (ve > str.length()) break;
            map.put(tag, str.substring(vs, ve));
            i = ve;
        }
        return map;
    }

    /** Fallback TLV parser for non-standard QRs that encode UTF-8 byte lengths instead of char lengths. */
    public static Map<String, String> parseTLVBytes(String str) {
        Map<String, String> map = new HashMap<>();
        if (str == null) return map;
        byte[] bytes = str.getBytes(StandardCharsets.UTF_8);
        int i = 0;
        while (i + 4 <= bytes.length) {
            String tag = new String(bytes, i, 2, StandardCharsets.US_ASCII);
            String lenStr = new String(bytes, i + 2, 2, StandardCharsets.US_ASCII);
            if (!isTwoDigits(lenStr)) break;
            int len = Integer.parseInt(lenStr);
            int vs = i + 4;
            int ve = vs + len;
            if (ve > bytes.length) break;
            map.put(tag, new String(bytes, vs, len, StandardCharsets.UTF_8));
            i = ve;
        }
        return map;
    }

    private static boolean isTwoDigits(String s) {
        return s.length() == 2
                && s.charAt(0) >= '0' && s.charAt(0) <= '9'
                && s.charAt(1) >= '0' && s.charAt(1) <= '9';
    }

    public static String crc16Ccitt(String str) {
        int crc = 0xFFFF;
        byte[] bytes = str.getBytes(StandardCharsets.UTF_8);
        for (byte b : bytes) {
            crc ^= ((b & 0xFF) << 8);
            for (int j = 0; j < 8; j++) {
                if ((crc & 0x8000) != 0) {
                    crc = ((crc << 1) ^ 0x1021) & 0xFFFF;
                } else {
                    crc = (crc << 1) & 0xFFFF;
                }
            }
        }
        return String.format(Locale.US, "%04X", crc);
    }

    public static ParseResult parseDetailed(String rawInput, String sourceFile, int nextSeq) {
        if (rawInput == null) {
            return new ParseResult(ParseStatus.NON_VIETQR, null, "Chuỗi rỗng");
        }
        String raw = rawInput.replace("\uFEFF", "").replace("\u200B", "").replace("\r", "").replace("\n", "").trim();
        if (!raw.startsWith("000201")) {
            return new ParseResult(ParseStatus.NON_VIETQR, null, "Không phải mã VietQR");
        }

        boolean crcValid = true;
        if (raw.length() >= 8 && "6304".equals(raw.substring(raw.length() - 8, raw.length() - 4))) {
            String expected = raw.substring(raw.length() - 4).toUpperCase(Locale.US);
            String computed = crc16Ccitt(raw.substring(0, raw.length() - 4));
            crcValid = expected.equals(computed);
        }

        OrderItem item = buildItemFromTlv(parseTLV(raw), raw, sourceFile, nextSeq, crcValid);
        if (item == null) {
            item = buildItemFromTlv(parseTLVBytes(raw), raw, sourceFile, nextSeq, crcValid);
        }
        if (item == null) {
            return new ParseResult(ParseStatus.INVALID_VIETQR, null, "Thiếu thông tin BIN / STK VietQR");
        }
        return new ParseResult(ParseStatus.OK, item, "");
    }

    private static OrderItem buildItemFromTlv(Map<String, String> top, String raw, String sourceFile, int nextSeq, boolean crcValid) {
        if (top == null || top.isEmpty()) return null;

        Map<String, String> napas = findNapasMerchant(top);
        if (napas == null || !napas.containsKey("01")) return null;

        Map<String, String> ben = parseTLV(napas.get("01"));
        String bin = safe(ben.get("00"));
        String account = safe(ben.get("01"));
        if (!bin.matches("\\d{6}") || account.isEmpty()) return null;

        long amount = 0L;
        String amtStr = top.get("54");
        if (amtStr != null && !amtStr.trim().isEmpty()) {
            try {
                double d = Double.parseDouble(amtStr.trim().replace(",", ""));
                if (Double.isFinite(d) && d > 0) amount = Math.round(d);
            } catch (NumberFormatException ignored) {}
        }

        String beneficiary = safe(top.get("59"));
        String memo = "";
        String refId = "";
        if (top.containsKey("62")) {
            Map<String, String> add = parseTLV(top.get("62"));
            if (add.isEmpty()) add = parseTLVBytes(top.get("62"));
            memo = firstNonEmpty(add.get("08"), add.get("05"), add.get("01"));
            refId = firstNonEmpty(add.get("05"), add.get("01"), add.get("07"));
            // Avoid duplicating identical memo into refId unnecessarily
            if (!refId.isEmpty() && refId.equalsIgnoreCase(memo)) {
                refId = "";
            }
        }

        BankLookup.BankInfo bank = BankLookup.lookup(bin);
        long now = System.currentTimeMillis();

        OrderItem it = new OrderItem();
        it.id = now + "_" + Integer.toString((int) (Math.random() * 1000000), 36);
        it.orderSeq = nextSeq;
        it.raw = raw;
        it.bin = bin;
        it.bankCode = bank.code;
        it.bankName = bank.shortName;
        it.account = account;
        it.serviceCode = safe(napas.get("02"));
        it.amount = amount;
        it.beneficiary = beneficiary;
        it.memo = memo;
        it.refId = refId;
        it.crcValid = crcValid;
        it.status = "pending";
        it.sourceFile = sourceFile == null ? "" : sourceFile;
        it.createdAt = now;
        return it;
    }

    private static Map<String, String> findNapasMerchant(Map<String, String> top) {
        // 1. Prefer tag 38 (and any 26..51) whose GUID is NAPAS A000000727
        String tag38 = top.get("38");
        if (tag38 != null) {
            Map<String, String> sub = parseTLV(tag38);
            String guid = safe(sub.get("00"));
            if ("A000000727".equalsIgnoreCase(guid)) {
                return sub;
            }
        }
        for (int t = 26; t <= 51; t++) {
            if (t == 38) continue;
            String val = top.get(String.valueOf(t));
            if (val == null) continue;
            Map<String, String> sub = parseTLV(val);
            String guid = safe(sub.get("00"));
            if ("A000000727".equalsIgnoreCase(guid)) {
                return sub;
            }
        }
        // 2. Fallback: tag 38 if it contains beneficiary sub-tag 01 with 6-digit BIN
        if (tag38 != null) {
            Map<String, String> sub = parseTLV(tag38);
            if (sub.containsKey("01")) {
                Map<String, String> ben = parseTLV(sub.get("01"));
                if (safe(ben.get("00")).matches("\\d{6}") && !safe(ben.get("01")).isEmpty()) {
                    return sub;
                }
            }
        }
        return null;
    }

    public static OrderItem parse(String rawInput, String sourceFile, int nextSeq) {
        return parseDetailed(rawInput, sourceFile, nextSeq).item;
    }

    public static String buildPayUrl(OrderItem it, String appId) {
        if (it == null) return null;
        BankApp app = getApp(appId);
        String code = (it.bankCode != null && !it.bankCode.isEmpty())
                ? it.bankCode.toLowerCase(Locale.US)
                : BankLookup.lookup(it.bin).code;
        if (code == null || code.isEmpty()) return null;

        StringBuilder sb = new StringBuilder("https://dl.vietqr.io/pay?app=");
        sb.append(enc(app.id));
        sb.append("&ba=").append(enc(it.account)).append("@").append(enc(code));
        if (it.amount > 0) {
            sb.append("&am=").append(enc(String.valueOf(it.amount)));
        }
        if (it.memo != null && !it.memo.isEmpty()) {
            sb.append("&tn=").append(enc(it.memo));
        }
        if (it.beneficiary != null && !it.beneficiary.isEmpty()) {
            sb.append("&bn=").append(enc(it.beneficiary));
        }
        sb.append("&url=").append(enc("https://dl.vietqr.io/"));
        return sb.toString();
    }

    public static String buildBidvUrl(OrderItem it) {
        return buildPayUrl(it, "bidv");
    }

    public static boolean openBank(Context ctx, OrderItem it, String appId) {
        BankApp app = getApp(appId);
        String url = buildPayUrl(it, app.id);
        if (url == null) return false;
        try {
            Intent intent = new Intent(ctx, HandoffActivity.class);
            intent.putExtra(HandoffActivity.EXTRA_URL, url);
            intent.putExtra(HandoffActivity.EXTRA_BANK_NAME, app.shortName);
            intent.putExtra(HandoffActivity.EXTRA_BANK_FULL, app.fullName);
            intent.putExtra(HandoffActivity.EXTRA_BANK_COLOR, app.accentColor);
            String label = it.amount > 0 ? formatVnd(it.amount) : it.bankName;
            intent.putExtra(HandoffActivity.EXTRA_LABEL, label);
            if (!(ctx instanceof android.app.Activity)) {
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            }
            ctx.startActivity(intent);
            return true;
        } catch (Exception e) {
            try {
                Intent fallback = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                fallback.putExtra(Browser.EXTRA_APPLICATION_ID, ctx.getPackageName());
                ctx.startActivity(fallback);
                return true;
            } catch (Exception ignored) {
                return false;
            }
        }
    }

    public static boolean openBidv(Context ctx, OrderItem it) {
        return openBank(ctx, it, QrStore.get(ctx).getPaymentApp());
    }

    public static String formatVnd(long amount) {
        DecimalFormatSymbols sym = new DecimalFormatSymbols(new Locale("vi", "VN"));
        sym.setGroupingSeparator('.');
        DecimalFormat df = new DecimalFormat("#,###", sym);
        return df.format(Math.max(0, amount)) + " đ";
    }

    private static String enc(String s) {
        try {
            return URLEncoder.encode(s == null ? "" : s, "UTF-8").replace("+", "%20");
        } catch (UnsupportedEncodingException e) {
            return "";
        }
    }

    private static String safe(String s) {
        return s == null ? "" : s.trim();
    }

    private static String firstNonEmpty(String... vals) {
        for (String v : vals) {
            if (v != null && !v.trim().isEmpty()) return v.trim();
        }
        return "";
    }
}
