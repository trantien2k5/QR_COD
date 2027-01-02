package com.qrcod.bidv;

import java.util.HashMap;
import java.util.Map;

public class BankLookup {
    public static class BankInfo {
        public final String code;
        public final String shortName;
        public final int color;

        BankInfo(String code, String shortName, int color) {
            this.code = code;
            this.shortName = shortName;
            this.color = color;
        }
    }

    private static final Map<String, BankInfo> MAP = new HashMap<>();

    static {
        put("970415", "icb", "VietinBank", 0xFF005AAB);
        put("970436", "vcb", "Vietcombank", 0xFF007A33);
        put("970418", "bidv", "BIDV", 0xFF006B68);
        put("970405", "vba", "Agribank", 0xFFA01D34);
        put("970448", "ocb", "OCB", 0xFF008444);
        put("970422", "mb", "MBBank", 0xFF141ED2);
        put("970407", "tcb", "Techcombank", 0xFFE31E24);
        put("970416", "acb", "ACB", 0xFF0066B3);
        put("970432", "vpb", "VPBank", 0xFF00A651);
        put("970423", "tpb", "TPBank", 0xFF6E2B8B);
        put("970403", "stb", "Sacombank", 0xFF005BAA);
        put("970437", "hdb", "HDBank", 0xFFE31B23);
        put("970454", "vccb", "VietCapitalBank", 0xFF2D3192);
        put("970429", "scb", "SCB", 0xFF005BAC);
        put("970441", "vib", "VIB", 0xFF0066CC);
        put("970443", "shb", "SHB", 0xFFF37021);
        put("970431", "eib", "Eximbank", 0xFF0072BC);
        put("970426", "msb", "MSB", 0xFFED1C24);
        put("546034", "cake", "CAKE", 0xFFE6007E);
        put("546035", "ubank", "Ubank", 0xFFFF6600);
        put("963388", "timo", "Timo", 0xFF6C3EB8);
        put("970449", "lpb", "LPBank", 0xFF784D24);
        put("970440", "seab", "SeABank", 0xFFCC202E);
        put("970425", "abb", "ABBANK", 0xFF009999);
        put("970409", "bab", "BacABank", 0xFFD4A017);
        put("970428", "nab", "NamABank", 0xFF0054A6);
        put("970412", "pvcb", "PVcomBank", 0xFFF7941D);
        put("970419", "ncb", "NCB", 0xFF00529B);
        put("970424", "shbvn", "ShinhanBank", 0xFF0046FF);
        put("970430", "pgb", "PGBank", 0xFFF58220);
        put("970433", "vietbank", "VietBank", 0xFF0069AA);
        put("970438", "bvb", "BaoVietBank", 0xFF0066B3);
        put("970427", "vab", "VietABank", 0xFF0059A9);
        put("970452", "klb", "KienLongBank", 0xFF00A79D);
        put("970400", "sgicb", "SaigonBank", 0xFF004B87);
        put("970406", "vikki", "Vikki", 0xFF005596);
        put("970408", "gpb", "GPBank", 0xFF0073BC);
        put("970414", "mbv", "MBV", 0xFF006BA8);
        put("970446", "coopbank", "COOPBANK", 0xFF006B3C);
        put("971133", "pvdb", "PVcomBank Pay", 0xFFD4790A);
        put("970434", "ivb", "IndovinaBank", 0xFFC8102E);
        put("970439", "pbvn", "PublicBank", 0xFFE21836);
        put("970457", "wvn", "Woori", 0xFF0067AC);
        put("970458", "uob", "UOB", 0xFF0033A0);
        put("970442", "hlb", "HongLeong", 0xFF002B7F);
        put("970410", "scvn", "StandardChartered", 0xFF0072AA);
        put("458761", "hsbc", "HSBC", 0xFFDB0011);
        put("422589", "cimb", "CIMB", 0xFFEC1C24);
        put("668888", "kbank", "KBank", 0xFF138F2D);
        put("971005", "vtlMoney", "ViettelMoney", 0xFFEE0033);
        put("971011", "vnptMoney", "VNPTMoney", 0xFF0066B3);
        put("971025", "momo", "MoMo", 0xFFA50064);
        put("971101", "zalopay", "ZaloPay", 0xFF008FE5);
        put("963326", "tnex", "TNEX", 0xFF2D3A8C);
        put("970444", "cbb", "CBBank", 0xFF006837);
        put("970421", "vrb", "VRB", 0xFF005BAC);
        put("999888", "vbsp", "VBSP", 0xFF006633);
        put("796500", "dbs", "DBSBank", 0xFFCC0000);
        put("533948", "citibank", "Citibank", 0xFF003B70);
    }

    private static void put(String bin, String code, String name, int color) {
        MAP.put(bin, new BankInfo(code, name, color));
    }

    public static BankInfo lookup(String bin) {
        if (bin == null) return new BankInfo("", "Không rõ", 0xFF006B68);
        BankInfo info = MAP.get(bin.trim());
        if (info != null) return info;
        return new BankInfo("", "BIN " + bin, 0xFF007AFF);
    }

    public static String initials(String bankName) {
        if (bankName == null) return "QR";
        String clean = bankName.replaceAll("[^a-zA-Z0-9\\s]", "").trim();
        if (clean.isEmpty()) return "QR";
        String[] parts = clean.split("\\s+");
        if (parts.length >= 2) {
            return ("" + parts[0].charAt(0) + parts[1].charAt(0)).toUpperCase();
        }
        return clean.substring(0, Math.min(3, clean.length())).toUpperCase();
    }
}
