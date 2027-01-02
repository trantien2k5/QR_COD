package com.qrcod.bidv;

import android.content.Context;
import android.content.SharedPreferences;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.Set;

public class QrStore {
    public static final String DEFAULT_ZALO_REL_PATH = "Pictures/Zalo";
    public static final String DEFAULT_ZALO_LABEL = "Zalo";

    private static final String PREF_NAME = "qr_bidv_prefs";
    private static final String KEY_TREE_URI = "saved_tree_uri";
    private static final String KEY_TREE_NAME = "saved_tree_name";
    private static final String KEY_DEFAULT_ZALO_V5 = "default_zalo_v5_migrated";
    private static final String KEY_SORT = "sort_mode"; // order | asc | desc
    private static final String KEY_PAYMENT_APP = "payment_app"; // bidv | vcb | mb
    private static final String KEY_LOOP_ACTIVE = "loop_active";
    private static final String KEY_OVERLAY_X = "overlay_x";
    private static final String KEY_OVERLAY_Y = "overlay_y";
    private static final String KEY_CURRENT_ID = "current_id";
    private static final String KEY_FILE_KEYS = "imported_file_keys"; // legacy Set
    private static final String KEY_FILE_KEY_MAP = "imported_file_key_map_v2"; // JSON object key -> itemId|"dup"
    private static final String KEY_NON_QR_KEYS = "non_qr_file_keys_v2";
    private static final String KEY_LAST_REPORT = "last_import_report_v2";
    private static final String ORDERS_FILE = "orders.json";

    private static QrStore instance;
    private final Context appCtx;
    private final SharedPreferences prefs;
    private final List<OrderItem> items = new ArrayList<>();
    private final Set<String> rawSet = new HashSet<>();
    private final Map<String, List<OrderItem>> coreSigMap = new HashMap<>();
    private final Map<String, String> fileKeyToItemId = new HashMap<>();
    private final Set<String> nonQrFileKeys = new HashSet<>();
    private int nextSeq = 1;

    private QrStore(Context ctx) {
        this.appCtx = ctx.getApplicationContext();
        this.prefs = appCtx.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE);
        migrateDefaultZaloOnce();
        load();
    }

    private void migrateDefaultZaloOnce() {
        if (!prefs.getBoolean(KEY_DEFAULT_ZALO_V5, false)) {
            prefs.edit()
                    .remove(KEY_TREE_URI)
                    .remove(KEY_TREE_NAME)
                    .putBoolean(KEY_DEFAULT_ZALO_V5, true)
                    .apply();
        }
    }

    public static synchronized QrStore get(Context ctx) {
        if (instance == null) {
            instance = new QrStore(ctx);
        }
        return instance;
    }

    private synchronized void load() {
        items.clear();
        rawSet.clear();
        coreSigMap.clear();
        fileKeyToItemId.clear();
        nonQrFileKeys.clear();
        nextSeq = 1;

        // Load v2 fileKey -> itemId map
        String mapJson = prefs.getString(KEY_FILE_KEY_MAP, null);
        if (mapJson != null && !mapJson.isEmpty()) {
            try {
                JSONObject obj = new JSONObject(mapJson);
                Iterator<String> keys = obj.keys();
                while (keys.hasNext()) {
                    String k = keys.next();
                    fileKeyToItemId.put(k, obj.optString(k, "dup"));
                }
            } catch (Exception ignored) {}
        } else {
            // Migrate legacy Set<String> once without blocking deletion recovery on new keys
            Set<String> legacy = prefs.getStringSet(KEY_FILE_KEYS, null);
            if (legacy != null) {
                for (String k : legacy) {
                    fileKeyToItemId.put(k, "legacy");
                }
            }
        }

        Set<String> savedNonQr = prefs.getStringSet(KEY_NON_QR_KEYS, null);
        if (savedNonQr != null) nonQrFileKeys.addAll(savedNonQr);

        File f = new File(appCtx.getFilesDir(), ORDERS_FILE);
        if (!f.exists()) return;
        try (FileInputStream fis = new FileInputStream(f);
             ByteArrayOutputStream bos = new ByteArrayOutputStream()) {
            byte[] buf = new byte[4096];
            int n;
            while ((n = fis.read(buf)) >= 0) bos.write(buf, 0, n);
            JSONArray arr = new JSONArray(new String(bos.toByteArray(), StandardCharsets.UTF_8));
            for (int i = 0; i < arr.length(); i++) {
                JSONObject o = arr.optJSONObject(i);
                if (o == null) continue;
                OrderItem it = OrderItem.fromJson(o);
                if (it.orderSeq <= 0) it.orderSeq = i + 1;
                if (it.orderSeq >= nextSeq) nextSeq = it.orderSeq + 1;
                items.add(it);
                indexItem(it);
            }
        } catch (Exception ignored) {}

        // Prune orphan fileKeys referencing deleted items
        if (!items.isEmpty()) {
            Set<String> liveIds = new HashSet<>();
            for (OrderItem it : items) liveIds.add(it.id);
            fileKeyToItemId.entrySet().removeIf(e -> {
                String v = e.getValue();
                return v != null && !"dup".equals(v) && !"legacy".equals(v) && !liveIds.contains(v);
            });
        } else {
            fileKeyToItemId.clear();
        }
    }

    public synchronized void save() {
        try {
            JSONArray arr = new JSONArray();
            for (OrderItem it : items) arr.put(it.toJson());
            File tmp = new File(appCtx.getFilesDir(), ORDERS_FILE + ".tmp");
            File dst = new File(appCtx.getFilesDir(), ORDERS_FILE);
            try (FileOutputStream fos = new FileOutputStream(tmp)) {
                fos.write(arr.toString().getBytes(StandardCharsets.UTF_8));
            }
            if (!tmp.renameTo(dst)) {
                try (FileOutputStream fos = new FileOutputStream(dst)) {
                    fos.write(arr.toString().getBytes(StandardCharsets.UTF_8));
                }
            }
        } catch (Exception ignored) {}

        JSONObject mapObj = new JSONObject();
        try {
            for (Map.Entry<String, String> e : fileKeyToItemId.entrySet()) {
                mapObj.put(e.getKey(), e.getValue());
            }
        } catch (Exception ignored) {}

        prefs.edit()
                .putString(KEY_FILE_KEY_MAP, mapObj.toString())
                .putStringSet(KEY_NON_QR_KEYS, new HashSet<>(nonQrFileKeys))
                .remove(KEY_FILE_KEYS)
                .apply();
    }

    private void indexItem(OrderItem it) {
        String nr = it.normalizedRaw();
        if (!nr.isEmpty()) rawSet.add(nr);
        String cs = it.coreSignature();
        List<OrderItem> bucket = coreSigMap.get(cs);
        if (bucket == null) {
            bucket = new ArrayList<>();
            coreSigMap.put(cs, bucket);
        }
        bucket.add(it);
    }

    private void rebuildIndexes() {
        rawSet.clear();
        coreSigMap.clear();
        for (OrderItem it : items) indexItem(it);
    }

    public synchronized List<OrderItem> getAll() {
        List<OrderItem> out = new ArrayList<>(items);
        Collections.sort(out, Comparator.comparingInt(a -> a.orderSeq));
        return out;
    }

    public synchronized List<OrderItem> getFiltered(String statusFilter) {
        List<OrderItem> out = new ArrayList<>();
        for (OrderItem it : items) {
            if ("pending".equals(statusFilter) && it.isPending()) out.add(it);
            else if ("issue".equals(statusFilter) && it.isIssue()) out.add(it);
            else if ("done".equals(statusFilter) && it.isDone()) out.add(it);
        }
        String sort = getSortMode();
        if ("asc".equals(sort)) {
            Collections.sort(out, (a, b) -> {
                int cmp = Long.compare(a.amount, b.amount);
                return cmp != 0 ? cmp : Integer.compare(a.orderSeq, b.orderSeq);
            });
        } else if ("desc".equals(sort)) {
            Collections.sort(out, (a, b) -> {
                int cmp = Long.compare(b.amount, a.amount);
                return cmp != 0 ? cmp : Integer.compare(a.orderSeq, b.orderSeq);
            });
        } else {
            Collections.sort(out, Comparator.comparingInt(a -> a.orderSeq));
        }
        return out;
    }

    public synchronized List<OrderItem> getOrderedPending() {
        return getFiltered("pending");
    }

    public synchronized OrderItem findById(String id) {
        if (id == null) return null;
        for (OrderItem it : items) {
            if (id.equals(it.id)) return it;
        }
        return null;
    }

    public synchronized int indexOfDisplay(String id) {
        if (id == null) return 0;
        List<OrderItem> ordered = getAll();
        for (int i = 0; i < ordered.size(); i++) {
            if (ordered.get(i).id.equals(id)) return i + 1;
        }
        return 0;
    }

    public synchronized boolean hasFileKey(String key) {
        return key != null && fileKeyToItemId.containsKey(key);
    }

    public synchronized boolean hasNonQrKey(String key) {
        return key != null && nonQrFileKeys.contains(key);
    }

    public synchronized void addFileKey(String key, String itemId) {
        if (key != null && !key.isEmpty()) {
            fileKeyToItemId.put(key, itemId == null ? "dup" : itemId);
        }
    }

    public synchronized void addNonQrKey(String key) {
        if (key != null && !key.isEmpty()) {
            nonQrFileKeys.add(key);
        }
    }

    public synchronized void clearScanCache() {
        nonQrFileKeys.clear();
        fileKeyToItemId.entrySet().removeIf(e -> "dup".equals(e.getValue()) || "legacy".equals(e.getValue()));
        save();
    }

    public synchronized boolean isDuplicate(OrderItem candidate) {
        if (candidate == null) return false;
        String nr = candidate.normalizedRaw();
        if (!nr.isEmpty() && rawSet.contains(nr)) return true;

        List<OrderItem> bucket = coreSigMap.get(candidate.coreSignature());
        if (bucket == null || bucket.isEmpty()) return false;
        for (OrderItem existing : bucket) {
            if (existing.isSameOrder(candidate)) return true;
        }
        return false;
    }

    public synchronized int getNextSeqAndBump() {
        return nextSeq++;
    }

    public synchronized void addItem(OrderItem it) {
        if (it.orderSeq <= 0) it.orderSeq = nextSeq++;
        else if (it.orderSeq >= nextSeq) nextSeq = it.orderSeq + 1;
        items.add(it);
        indexItem(it);
    }

    private void removeFileKeysForIds(Set<String> removedIds) {
        if (removedIds == null || removedIds.isEmpty()) return;
        fileKeyToItemId.entrySet().removeIf(e -> removedIds.contains(e.getValue()));
        // Also drop "dup" cache when items are removed so re-scanning recovers copies if needed
        fileKeyToItemId.entrySet().removeIf(e -> "dup".equals(e.getValue()));
        if (items.isEmpty()) fileKeyToItemId.clear();
    }

    public synchronized void removeById(String id) {
        if (id == null) return;
        Set<String> removed = new HashSet<>();
        for (int i = items.size() - 1; i >= 0; i--) {
            if (id.equals(items.get(i).id)) {
                removed.add(items.get(i).id);
                items.remove(i);
            }
        }
        rebuildIndexes();
        removeFileKeysForIds(removed);
        if (id.equals(getCurrentId())) setCurrentId(null);
        save();
    }

    public synchronized int removeDone() {
        Set<String> removed = new HashSet<>();
        for (int i = items.size() - 1; i >= 0; i--) {
            if (items.get(i).isDone()) {
                removed.add(items.get(i).id);
                items.remove(i);
            }
        }
        rebuildIndexes();
        removeFileKeysForIds(removed);
        if (getCurrentId() != null && removed.contains(getCurrentId())) setCurrentId(null);
        save();
        return removed.size();
    }

    public synchronized int retryAllIssues() {
        int n = 0;
        for (OrderItem it : items) {
            if (it.isIssue()) {
                it.status = "pending";
                it.issueReason = "";
                n++;
            }
        }
        if (n > 0) save();
        return n;
    }

    public synchronized void clearAll() {
        items.clear();
        rawSet.clear();
        coreSigMap.clear();
        fileKeyToItemId.clear();
        nonQrFileKeys.clear();
        nextSeq = 1;
        setLoopActive(false);
        setCurrentId(null);
        save();
    }

    public synchronized Stats stats() {
        Stats s = new Stats();
        s.totalCount = items.size();
        for (OrderItem it : items) {
            if (it.isDone()) {
                s.doneCount++;
                s.doneAmount += it.amount;
            } else if (it.isIssue()) {
                s.issueCount++;
                s.issueAmount += it.amount;
            } else {
                s.pendingCount++;
                s.pendingAmount += it.amount;
            }
            if (!it.crcValid) s.badCrcCount++;
            if (it.isCardTransfer()) s.cardCount++;
            if (it.amount <= 0) s.noAmountCount++;
        }
        s.totalAmount = s.doneAmount + s.issueAmount + s.pendingAmount;
        return s;
    }

    public synchronized Map<String, long[]> bankBreakdown() {
        Map<String, long[]> map = new HashMap<>();
        for (OrderItem it : items) {
            String key = (it.bankName == null || it.bankName.isEmpty()) ? "Không rõ" : it.bankName;
            long[] arr = map.get(key);
            if (arr == null) {
                arr = new long[2]; // [count, amount]
                map.put(key, arr);
            }
            arr[0]++;
            arr[1] += it.amount;
        }
        return map;
    }

    public static class Stats {
        public int totalCount, pendingCount, doneCount, issueCount;
        public int badCrcCount, cardCount, noAmountCount;
        public long totalAmount, pendingAmount, doneAmount, issueAmount;
    }

    public String getSavedTreeUri() { return prefs.getString(KEY_TREE_URI, null); }
    public String getSavedTreeName() { return prefs.getString(KEY_TREE_NAME, ""); }
    public void setSavedTree(String uri, String name) {
        if (uri == null || uri.isEmpty()) {
            prefs.edit().remove(KEY_TREE_URI).remove(KEY_TREE_NAME).apply();
        } else {
            prefs.edit().putString(KEY_TREE_URI, uri).putString(KEY_TREE_NAME, name == null ? "" : name).apply();
        }
    }

    public String getLastImportReport() { return prefs.getString(KEY_LAST_REPORT, ""); }
    public void setLastImportReport(String report) {
        prefs.edit().putString(KEY_LAST_REPORT, report == null ? "" : report).apply();
    }

    public String getPaymentApp() {
        return VietQrParser.getApp(prefs.getString(KEY_PAYMENT_APP, "bidv")).id;
    }

    public void setPaymentApp(String appId) {
        prefs.edit().putString(KEY_PAYMENT_APP, VietQrParser.getApp(appId).id).apply();
    }

    public String getSortMode() { return prefs.getString(KEY_SORT, "order"); }
    public void setSortMode(String mode) { prefs.edit().putString(KEY_SORT, mode).apply(); }

    public boolean isLoopActive() { return prefs.getBoolean(KEY_LOOP_ACTIVE, false); }
    public void setLoopActive(boolean active) { prefs.edit().putBoolean(KEY_LOOP_ACTIVE, active).apply(); }

    public String getCurrentId() { return prefs.getString(KEY_CURRENT_ID, null); }
    public void setCurrentId(String id) { prefs.edit().putString(KEY_CURRENT_ID, id).apply(); }

    public int getOverlayX(int def) { return prefs.getInt(KEY_OVERLAY_X, def); }
    public int getOverlayY(int def) { return prefs.getInt(KEY_OVERLAY_Y, def); }
    public void setOverlayPos(int x, int y) { prefs.edit().putInt(KEY_OVERLAY_X, x).putInt(KEY_OVERLAY_Y, y).apply(); }
}
