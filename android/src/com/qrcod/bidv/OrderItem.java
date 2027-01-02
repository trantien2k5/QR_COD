package com.qrcod.bidv;

import org.json.JSONException;
import org.json.JSONObject;
import java.util.Locale;

public class OrderItem {
    public String id;
    public int orderSeq;
    public String raw;
    public String bin;
    public String bankCode;
    public String bankName;
    public String account;
    public String serviceCode;
    public long amount;
    public String beneficiary;
    public String memo;
    public String refId = "";
    public boolean crcValid = true;
    public String status = "pending"; // pending | done | issue
    public String issueReason = "";
    public int attempts = 0;
    public String sourceFile = "";
    public long createdAt;
    public long paidAt;

    public String normalizedRaw() {
        if (raw == null) return "";
        String s = raw.replace("\uFEFF", "").replace("\u200B", "").replace("\r", "").replace("\n", "").trim();
        if (s.length() >= 8 && "6304".equals(s.substring(s.length() - 8, s.length() - 4))) {
            s = s.substring(0, s.length() - 4) + s.substring(s.length() - 4).toUpperCase(Locale.US);
        }
        return s;
    }

    public String coreSignature() {
        return norm(bin) + "|"
                + normAccount(account) + "|"
                + amount + "|"
                + normText(memo);
    }

    public String signature() {
        return coreSignature() + "|" + normText(refId);
    }

    public boolean isSameOrder(OrderItem other) {
        if (other == null) return false;
        String r1 = this.normalizedRaw();
        String r2 = other.normalizedRaw();
        if (!r1.isEmpty() && r1.equals(r2)) return true;

        if (!this.coreSignature().equals(other.coreSignature())) return false;

        // If both carry a distinct non-empty reference/bill ID, treat as distinct orders.
        String ref1 = normText(this.refId);
        String ref2 = normText(other.refId);
        if (!ref1.isEmpty() && !ref2.isEmpty() && !ref1.equals(ref2)) {
            return false;
        }
        return true;
    }

    public boolean isCardTransfer() {
        return "QRIBFTTC".equalsIgnoreCase(serviceCode);
    }

    public boolean isDone() {
        return "done".equals(status);
    }

    public boolean isIssue() {
        return "issue".equals(status);
    }

    public boolean isPending() {
        return !"done".equals(status) && !"issue".equals(status);
    }

    private static String norm(String s) {
        return s == null ? "" : s.trim();
    }

    private static String normAccount(String s) {
        if (s == null) return "";
        return s.replaceAll("\\s+", "").toUpperCase(Locale.US);
    }

    private static String normText(String s) {
        if (s == null) return "";
        return s.trim().replaceAll("\\s+", " ").toUpperCase(Locale.US);
    }

    public JSONObject toJson() throws JSONException {
        JSONObject o = new JSONObject();
        o.put("id", id);
        o.put("orderSeq", orderSeq);
        o.put("raw", raw);
        o.put("bin", bin);
        o.put("bankCode", bankCode);
        o.put("bankName", bankName);
        o.put("account", account);
        o.put("serviceCode", serviceCode);
        o.put("amount", amount);
        o.put("beneficiary", beneficiary);
        o.put("memo", memo);
        o.put("refId", refId == null ? "" : refId);
        o.put("crcValid", crcValid);
        o.put("status", status);
        o.put("issueReason", issueReason);
        o.put("attempts", attempts);
        o.put("sourceFile", sourceFile);
        o.put("createdAt", createdAt);
        o.put("paidAt", paidAt);
        return o;
    }

    public static OrderItem fromJson(JSONObject o) {
        OrderItem it = new OrderItem();
        it.id = o.optString("id", "");
        it.orderSeq = o.optInt("orderSeq", 0);
        it.raw = o.optString("raw", "");
        it.bin = o.optString("bin", "");
        it.bankCode = o.optString("bankCode", "");
        it.bankName = o.optString("bankName", "");
        it.account = o.optString("account", "");
        it.serviceCode = o.optString("serviceCode", "");
        it.amount = o.optLong("amount", 0L);
        it.beneficiary = o.optString("beneficiary", "");
        it.memo = o.optString("memo", "");
        it.refId = o.optString("refId", "");
        it.crcValid = o.optBoolean("crcValid", true);
        it.status = o.optString("status", "pending");
        it.issueReason = o.optString("issueReason", "");
        it.attempts = o.optInt("attempts", 0);
        it.sourceFile = o.optString("sourceFile", "");
        it.createdAt = o.optLong("createdAt", 0L);
        it.paidAt = o.optLong("paidAt", 0L);
        return it;
    }
}
