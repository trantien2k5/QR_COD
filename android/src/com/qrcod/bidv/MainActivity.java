package com.qrcod.bidv;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.BroadcastReceiver;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.provider.DocumentsContract;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.text.Editable;
import android.text.TextUtils;
import android.text.TextWatcher;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.Menu;
import android.view.View;
import android.view.ViewGroup;
import android.widget.BaseAdapter;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ListView;
import android.widget.PopupMenu;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;

public class MainActivity extends Activity {
    private static final int REQ_PICK_TREE = 101;
    private static final int REQ_PICK_IMAGES = 102;
    private static final int REQ_MEDIA_PERM = 105;

    private QrStore store;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private String currentFilter = "pending"; // pending | issue | done
    private boolean isImporting = false;
    private boolean pendingForceRescan = false;

    private LinearLayout fullLayout, compactLayout, heroCard;
    private TextView tvHeaderTitle, tvHeroLbl, cmpTitle, cmpAmt, cmpStk, cmpWarn, cmpMemo, cmpBtnDone, cmpBtnErr, cmpBtnRetry;
    private TextView cmpBtnBank, hdrBtnBank;
    private TextView tvHeroAmt, tvHeroMeta, btnStart, btnFolder, btnExport, btnSettings;
    private TextView btnChangeFolder;
    private LinearLayout progressWrap;
    private ProgressBar progressBar;
    private TextView tvProgress;
    private TextView tabPending, tabIssue, tabDone;
    private ListView listView;
    private TextView tvEmpty;
    private OrderAdapter adapter;
    private List<OrderItem> displayList = new ArrayList<>();

    private final BroadcastReceiver updateReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            refreshUi();
        }
    };

    private static class ImageEntry {
        final Uri uri;
        final String name;
        final long size;
        final long lastModified;

        ImageEntry(Uri uri, String name, long size, long lastModified) {
            this.uri = uri;
            this.name = name == null ? "" : name;
            this.size = size;
            this.lastModified = lastModified;
        }

        String metaKey() {
            int uriHash = uri != null ? uri.toString().hashCode() : 0;
            return name + "|" + size + "|" + lastModified + "|" + Integer.toHexString(uriHash);
        }
    }

    private static class DecodeOutcome {
        static final int KIND_SKIP_FILE = 0;
        static final int KIND_SKIP_NON_QR = 1;
        static final int KIND_NON_QR = 2;
        static final int KIND_INVALID_QR = 3;
        static final int KIND_OK = 4;

        final int kind;
        final ImageEntry entry;
        final OrderItem item;
        final String error;

        DecodeOutcome(int kind, ImageEntry entry, OrderItem item, String error) {
            this.kind = kind;
            this.entry = entry;
            this.item = item;
            this.error = error == null ? "" : error;
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        store = QrStore.get(this);
        buildUi();
        refreshUi();

        if (Build.VERSION.SDK_INT >= 33) {
            registerReceiver(updateReceiver,
                    new IntentFilter(FloatingOverlayService.BROADCAST_UPDATED),
                    Context.RECEIVER_NOT_EXPORTED);
        } else {
            registerReceiver(updateReceiver,
                    new IntentFilter(FloatingOverlayService.BROADCAST_UPDATED));
        }
        handleShareIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleShareIntent(intent);
    }

    @Override
    protected void onResume() {
        super.onResume();
        refreshUi();
    }

    @Override
    protected void onDestroy() {
        try { unregisterReceiver(updateReceiver); } catch (Exception ignored) {}
        super.onDestroy();
    }

    private void buildUi() {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(0xFFF2F2F7);
        root.setPadding(dp(14), dp(12), dp(14), dp(10));

        // Slim Header
        LinearLayout hdr = new LinearLayout(this);
        hdr.setOrientation(LinearLayout.HORIZONTAL);
        hdr.setGravity(Gravity.CENTER_VERTICAL);
        hdr.setPadding(dp(2), dp(4), dp(2), dp(10));

        tvHeaderTitle = new TextView(this);
        tvHeaderTitle.setText("QR COD");
        tvHeaderTitle.setTextColor(0xFF000000);
        tvHeaderTitle.setTextSize(TypedValue.COMPLEX_UNIT_SP, 22);
        tvHeaderTitle.setTypeface(Typeface.DEFAULT_BOLD);
        tvHeaderTitle.setLayoutParams(new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
        hdr.addView(tvHeaderTitle);

        hdrBtnBank = makePillBtn("BIDV ▾", 0x1F006B68, 0xFF006B68, 0, dp(34));
        hdrBtnBank.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.5f);
        hdrBtnBank.setPadding(dp(10), 0, dp(10), 0);
        LinearLayout.LayoutParams hbLp = (LinearLayout.LayoutParams) hdrBtnBank.getLayoutParams();
        hbLp.setMarginEnd(dp(6));
        hdrBtnBank.setOnClickListener(this::showBankDropdown);
        hdr.addView(hdrBtnBank);

        btnExport = makePillBtn("CSV", 0x1F007AFF, 0xFF007AFF, dp(50), dp(34));
        btnExport.setOnClickListener(v -> exportCsv());
        LinearLayout.LayoutParams expLp = (LinearLayout.LayoutParams) btnExport.getLayoutParams();
        expLp.setMarginEnd(dp(6));
        hdr.addView(btnExport);

        btnSettings = makePillBtn("⋮", 0x1A787880, 0xFF000000, dp(34), dp(34));
        btnSettings.setTextSize(TypedValue.COMPLEX_UNIT_SP, 18);
        btnSettings.setOnClickListener(v -> showMenu());
        hdr.addView(btnSettings);
        root.addView(hdr);

        // Hero Card (Dynamic bank accent)
        heroCard = new LinearLayout(this);
        heroCard.setOrientation(LinearLayout.VERTICAL);
        heroCard.setPadding(dp(18), dp(16), dp(18), dp(16));
        heroCard.setElevation(dp(4));

        tvHeroLbl = new TextView(this);
        tvHeroLbl.setText("CẦN NỘP QUA BIDV");
        tvHeroLbl.setTextColor(0xB8FFFFFF);
        tvHeroLbl.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11.5f);
        tvHeroLbl.setTypeface(Typeface.DEFAULT_BOLD);
        heroCard.addView(tvHeroLbl);

        tvHeroAmt = new TextView(this);
        tvHeroAmt.setTextColor(Color.WHITE);
        tvHeroAmt.setTextSize(TypedValue.COMPLEX_UNIT_SP, 33);
        tvHeroAmt.setTypeface(Typeface.DEFAULT_BOLD);
        tvHeroAmt.setPadding(0, dp(2), 0, dp(2));
        heroCard.addView(tvHeroAmt);

        tvHeroMeta = new TextView(this);
        tvHeroMeta.setTextColor(0xD8FFFFFF);
        tvHeroMeta.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.5f);
        heroCard.addView(tvHeroMeta);

        btnStart = makePillBtn("▶  Bắt đầu chuyển", 0xFFFFFFFF, 0xFF005552, 0, dp(48));
        btnStart.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15.5f);
        LinearLayout.LayoutParams sLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, dp(48));
        sLp.topMargin = dp(12);
        btnStart.setLayoutParams(sLp);
        btnStart.setOnClickListener(v -> onStartLoopClicked());
        heroCard.addView(btnStart);
        root.addView(heroCard);

        // 1-Row Import Bar
        LinearLayout impRow = new LinearLayout(this);
        impRow.setOrientation(LinearLayout.HORIZONTAL);
        LinearLayout.LayoutParams irLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        irLp.topMargin = dp(12);
        impRow.setLayoutParams(irLp);

        btnFolder = makePillBtn("Quét ảnh Zalo", 0xFF007AFF, Color.WHITE, 0, dp(46));
        LinearLayout.LayoutParams fLp = new LinearLayout.LayoutParams(0, dp(46), 1f);
        fLp.setMarginEnd(dp(8));
        btnFolder.setLayoutParams(fLp);
        btnFolder.setOnClickListener(v -> onSmartFolderClicked(false));
        impRow.addView(btnFolder);

        btnChangeFolder = makePillBtn("↻", 0xFFFFFFFF, 0xFF000000, dp(46), dp(46));
        btnChangeFolder.setTextSize(TypedValue.COMPLEX_UNIT_SP, 18);
        LinearLayout.LayoutParams cfLp = (LinearLayout.LayoutParams) btnChangeFolder.getLayoutParams();
        cfLp.setMarginEnd(dp(8));
        btnChangeFolder.setOnClickListener(v -> pickFolderTree());
        impRow.addView(btnChangeFolder);

        TextView btnImg = makePillBtn("Ảnh lẻ", 0xFFFFFFFF, 0xFF000000, dp(82), dp(46));
        btnImg.setOnClickListener(v -> pickImages());
        impRow.addView(btnImg);
        root.addView(impRow);

        // Progress Bar (hidden unless importing)
        progressWrap = new LinearLayout(this);
        progressWrap.setOrientation(LinearLayout.VERTICAL);
        progressWrap.setPadding(dp(12), dp(10), dp(12), dp(10));
        progressWrap.setBackground(roundBg(Color.WHITE, dp(14)));
        LinearLayout.LayoutParams pwLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        pwLp.topMargin = dp(10);
        progressWrap.setLayoutParams(pwLp);
        progressWrap.setVisibility(View.GONE);

        tvProgress = new TextView(this);
        tvProgress.setTextColor(0xFF000000);
        tvProgress.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        progressWrap.addView(tvProgress);

        progressBar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progressBar.setMax(100);
        LinearLayout.LayoutParams pbLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, dp(8));
        pbLp.topMargin = dp(6);
        progressBar.setLayoutParams(pbLp);
        progressWrap.addView(progressBar);
        root.addView(progressWrap);

        // 3 Filter Pills: Chờ | Lỗi | Xong
        LinearLayout seg = new LinearLayout(this);
        seg.setOrientation(LinearLayout.HORIZONTAL);
        seg.setPadding(dp(3), dp(3), dp(3), dp(3));
        seg.setBackground(roundBg(0x1E767680, dp(11)));
        LinearLayout.LayoutParams segLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, dp(38));
        segLp.topMargin = dp(12);
        segLp.bottomMargin = dp(8);
        seg.setLayoutParams(segLp);

        tabPending = makeSegTab("Chờ");
        tabIssue = makeSegTab("Lỗi");
        tabDone = makeSegTab("Xong");
        tabPending.setOnClickListener(v -> { currentFilter = "pending"; refreshUi(); });
        tabIssue.setOnClickListener(v -> { currentFilter = "issue"; refreshUi(); });
        tabDone.setOnClickListener(v -> { currentFilter = "done"; refreshUi(); });
        seg.addView(tabPending);
        seg.addView(tabIssue);
        seg.addView(tabDone);
        root.addView(seg);

        // Empty State
        tvEmpty = new TextView(this);
        tvEmpty.setTextColor(0x993C3C43);
        tvEmpty.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        tvEmpty.setGravity(Gravity.CENTER);
        tvEmpty.setPadding(dp(20), dp(36), dp(20), dp(36));
        root.addView(tvEmpty);

        // Fast native ListView (ViewHolder recycled — 120Hz silky smooth!)
        listView = new ListView(this);
        listView.setDivider(null);
        listView.setDividerHeight(dp(8));
        listView.setVerticalScrollBarEnabled(false);
        LinearLayout.LayoutParams lvLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f);
        listView.setLayoutParams(lvLp);
        adapter = new OrderAdapter();
        listView.setAdapter(adapter);
        root.addView(listView);
        fullLayout = root;

        // Compact Mode (tự bật khi kéo app vào Cửa sổ nổi / Chia đôi màn hình HyperOS!)
        compactLayout = buildCompactLayout();

        LinearLayout container = new LinearLayout(this);
        container.setOrientation(LinearLayout.VERTICAL);
        container.setBackgroundColor(0xFFF2F2F7);
        container.addView(fullLayout, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.MATCH_PARENT));
        container.addView(compactLayout, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.MATCH_PARENT));
        setContentView(container);
        applyWindowLayoutMode();
    }

    private LinearLayout buildCompactLayout() {
        LinearLayout c = new LinearLayout(this);
        c.setOrientation(LinearLayout.VERTICAL);
        c.setGravity(Gravity.CENTER_HORIZONTAL);
        c.setBackgroundColor(0xFF0E2427);
        c.setPadding(dp(14), dp(14), dp(14), dp(18));

        // Top bar with small bank switcher dropdown button in top-right corner
        LinearLayout topBar = new LinearLayout(this);
        topBar.setOrientation(LinearLayout.HORIZONTAL);
        topBar.setGravity(Gravity.CENTER_VERTICAL);
        LinearLayout.LayoutParams tbLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        topBar.setLayoutParams(tbLp);

        View topSpacer = new View(this);
        topSpacer.setLayoutParams(new LinearLayout.LayoutParams(0, 1, 1f));
        topBar.addView(topSpacer);

        cmpBtnBank = new TextView(this);
        cmpBtnBank.setText("BIDV ▾");
        cmpBtnBank.setTextColor(Color.WHITE);
        cmpBtnBank.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11.5f);
        cmpBtnBank.setTypeface(Typeface.DEFAULT_BOLD);
        cmpBtnBank.setGravity(Gravity.CENTER);
        cmpBtnBank.setPadding(dp(10), dp(5), dp(10), dp(5));
        cmpBtnBank.setBackground(roundBg(0x30FFFFFF, dp(10)));
        cmpBtnBank.setOnClickListener(this::showBankDropdown);
        topBar.addView(cmpBtnBank);
        c.addView(topBar);

        View topSpace = new View(this);
        topSpace.setLayoutParams(new LinearLayout.LayoutParams(1, 0, 0.5f));
        c.addView(topSpace);

        cmpTitle = new TextView(this);
        cmpTitle.setTextColor(0xD8FFFFFF);
        cmpTitle.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13.5f);
        cmpTitle.setTypeface(Typeface.DEFAULT_BOLD);
        cmpTitle.setGravity(Gravity.CENTER);
        cmpTitle.setSingleLine(true);
        cmpTitle.setEllipsize(TextUtils.TruncateAt.END);
        c.addView(cmpTitle);

        cmpAmt = new TextView(this);
        cmpAmt.setTextColor(Color.WHITE);
        cmpAmt.setTextSize(TypedValue.COMPLEX_UNIT_SP, 30);
        cmpAmt.setTypeface(Typeface.DEFAULT_BOLD);
        cmpAmt.setGravity(Gravity.CENTER);
        cmpAmt.setPadding(0, dp(6), 0, dp(6));
        c.addView(cmpAmt);

        cmpStk = new TextView(this);
        cmpStk.setTextColor(0xFF9EEAE3);
        cmpStk.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.5f);
        cmpStk.setTypeface(Typeface.MONOSPACE);
        cmpStk.setGravity(Gravity.CENTER);
        cmpStk.setBackground(roundBg(0x22FFFFFF, dp(10)));
        cmpStk.setPadding(dp(10), dp(6), dp(10), dp(6));
        cmpStk.setSingleLine(true);
        cmpStk.setEllipsize(TextUtils.TruncateAt.END);
        c.addView(cmpStk);

        cmpMemo = new TextView(this);
        cmpMemo.setTextColor(0xBBFFFFFF);
        cmpMemo.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
        cmpMemo.setGravity(Gravity.CENTER);
        cmpMemo.setSingleLine(true);
        cmpMemo.setEllipsize(TextUtils.TruncateAt.END);
        cmpMemo.setPadding(0, dp(6), 0, dp(2));
        c.addView(cmpMemo);

        cmpWarn = new TextView(this);
        cmpWarn.setTextColor(0xFFFFD166);
        cmpWarn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
        cmpWarn.setTypeface(Typeface.DEFAULT_BOLD);
        cmpWarn.setGravity(Gravity.CENTER);
        cmpWarn.setPadding(0, dp(3), 0, dp(10));
        cmpWarn.setVisibility(View.GONE);
        c.addView(cmpWarn);

        View midSpace = new View(this);
        midSpace.setLayoutParams(new LinearLayout.LayoutParams(1, 0, 1f));
        c.addView(midSpace);

        cmpBtnDone = makePillBtn("✓ Xong → Kế", 0xFF28C050, Color.WHITE, 0, dp(62));
        cmpBtnDone.setTextSize(TypedValue.COMPLEX_UNIT_SP, 17);
        LinearLayout.LayoutParams dLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, dp(62));
        dLp.bottomMargin = dp(10);
        cmpBtnDone.setLayoutParams(dLp);
        c.addView(cmpBtnDone);

        LinearLayout subRow = new LinearLayout(this);
        subRow.setOrientation(LinearLayout.HORIZONTAL);
        cmpBtnRetry = makePillBtn("↻ Mở lại", 0xFF0A847E, Color.WHITE, 0, dp(48));
        LinearLayout.LayoutParams rLp = new LinearLayout.LayoutParams(0, dp(48), 1f);
        rLp.setMarginEnd(dp(8));
        cmpBtnRetry.setLayoutParams(rLp);

        cmpBtnErr = makePillBtn("Lỗi / Bỏ qua", 0xFFFF9500, Color.WHITE, 0, dp(48));
        cmpBtnErr.setLayoutParams(new LinearLayout.LayoutParams(0, dp(48), 1f));
        subRow.addView(cmpBtnRetry);
        subRow.addView(cmpBtnErr);
        c.addView(subRow);
        c.setVisibility(View.GONE);
        return c;
    }

    private void showBankDropdown(View anchor) {
        final String current = store.getPaymentApp();
        final List<VietQrParser.BankApp> filtered = new ArrayList<>(VietQrParser.SUPPORTED_APPS);

        LinearLayout container = new LinearLayout(this);
        container.setOrientation(LinearLayout.VERTICAL);
        container.setPadding(dp(16), dp(10), dp(16), dp(4));

        EditText search = new EditText(this);
        search.setHint("Tìm ngân hàng (VD: MB, VCB, BIDV, TCB…)");
        search.setSingleLine(true);
        search.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14.5f);
        search.setPadding(dp(12), dp(10), dp(12), dp(10));
        search.setBackground(roundBg(0xFFF2F2F7, dp(10)));
        container.addView(search);

        ListView lv = new ListView(this);
        LinearLayout.LayoutParams lvLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, dp(360));
        lvLp.topMargin = dp(8);
        lv.setLayoutParams(lvLp);
        lv.setDividerHeight(1);

        final BaseAdapter adapter = new BaseAdapter() {
            @Override public int getCount() { return filtered.size(); }
            @Override public VietQrParser.BankApp getItem(int pos) { return filtered.get(pos); }
            @Override public long getItemId(int pos) { return pos; }
            @Override
            public View getView(int pos, View convertView, ViewGroup parent) {
                VietQrParser.BankApp a = getItem(pos);
                LinearLayout row = new LinearLayout(MainActivity.this);
                row.setOrientation(LinearLayout.HORIZONTAL);
                row.setGravity(Gravity.CENTER_VERTICAL);
                row.setPadding(dp(6), dp(10), dp(6), dp(10));
                if (a.id.equals(current)) {
                    row.setBackgroundColor(0x14007AFF);
                }

                TextView dot = new TextView(MainActivity.this);
                dot.setText(BankLookup.initials(a.shortName));
                dot.setTextColor(Color.WHITE);
                dot.setTextSize(TypedValue.COMPLEX_UNIT_SP, 10.5f);
                dot.setTypeface(Typeface.DEFAULT_BOLD);
                dot.setGravity(Gravity.CENTER);
                dot.setBackground(roundBg(a.accentColor, dp(9)));
                LinearLayout.LayoutParams dLp = new LinearLayout.LayoutParams(dp(34), dp(34));
                dLp.setMarginEnd(dp(10));
                dot.setLayoutParams(dLp);
                row.addView(dot);

                LinearLayout mid = new LinearLayout(MainActivity.this);
                mid.setOrientation(LinearLayout.VERTICAL);
                mid.setLayoutParams(new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));

                TextView name = new TextView(MainActivity.this);
                name.setText((a.id.equals(current) ? "✓ " : "") + a.fullName);
                name.setTextColor(a.id.equals(current) ? 0xFF007AFF : 0xFF000000);
                name.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14.5f);
                name.setTypeface(Typeface.DEFAULT_BOLD);
                mid.addView(name);

                TextView sub = new TextView(MainActivity.this);
                sub.setText(a.autofill ? "★ Tự điền STK, tiền & ND" : "Mở app qua VietQR");
                sub.setTextColor(a.autofill ? 0xFF1B7E35 : 0xFF666666);
                sub.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11.5f);
                mid.addView(sub);

                row.addView(mid);
                return row;
            }
        };
        lv.setAdapter(adapter);
        container.addView(lv);

        final AlertDialog dialog = new AlertDialog.Builder(this)
                .setTitle("Chọn ngân hàng (" + VietQrParser.SUPPORTED_APPS.size() + " app)")
                .setView(container)
                .setNegativeButton("Đóng", null)
                .create();

        search.addTextChangedListener(new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int start, int count, int after) {}
            @Override public void onTextChanged(CharSequence s, int start, int before, int count) {
                String q = s == null ? "" : s.toString().trim().toLowerCase(Locale.US);
                filtered.clear();
                for (VietQrParser.BankApp a : VietQrParser.SUPPORTED_APPS) {
                    if (q.isEmpty()
                            || a.id.toLowerCase(Locale.US).contains(q)
                            || a.shortName.toLowerCase(Locale.US).contains(q)
                            || a.fullName.toLowerCase(Locale.US).contains(q)) {
                        filtered.add(a);
                    }
                }
                adapter.notifyDataSetChanged();
            }
            @Override public void afterTextChanged(Editable s) {}
        });

        lv.setOnItemClickListener((parent, view, position, id) -> {
            if (position >= 0 && position < filtered.size()) {
                VietQrParser.BankApp chosen = filtered.get(position);
                store.setPaymentApp(chosen.id);
                refreshUi();
                refreshOverlayIfRunning();
                String note = chosen.autofill ? "tự điền" : "mở app";
                toast("Đã đổi sang " + chosen.fullName + " (" + note + ")");
                dialog.dismiss();
            }
        });

        dialog.show();
    }

    private int[] heroGradientFor(VietQrParser.BankApp app) {
        int c = app != null ? app.accentColor : 0xFF006B68;
        int r = Color.red(c), g = Color.green(c), b = Color.blue(c);
        int dark = Color.rgb(
                Math.max(0, Math.round(r * 0.44f)),
                Math.max(0, Math.round(g * 0.44f)),
                Math.max(0, Math.round(b * 0.44f)));
        return new int[]{c, dark};
    }

    private int translucentColor(int argb, int alpha) {
        return (alpha << 24) | (argb & 0x00FFFFFF);
    }

    private void applyWindowLayoutMode() {
        if (fullLayout == null || compactLayout == null) return;
        boolean compact = false;
        if (Build.VERSION.SDK_INT >= 24 && isInMultiWindowMode()) {
            compact = true;
        }
        int heightDp = getResources().getConfiguration().screenHeightDp;
        if (heightDp > 0 && heightDp < 540) {
            compact = true;
        }
        fullLayout.setVisibility(compact ? View.GONE : View.VISIBLE);
        compactLayout.setVisibility(compact ? View.VISIBLE : View.GONE);
    }

    @Override
    public void onConfigurationChanged(android.content.res.Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        applyWindowLayoutMode();
        refreshUi();
    }

    @Override
    public void onMultiWindowModeChanged(boolean isInMultiWindowMode, android.content.res.Configuration newConfig) {
        super.onMultiWindowModeChanged(isInMultiWindowMode, newConfig);
        applyWindowLayoutMode();
        refreshUi();
    }

    private void refreshUi() {
        VietQrParser.BankApp app = VietQrParser.getApp(store.getPaymentApp());
        tvHeaderTitle.setText("QR COD");
        tvHeroLbl.setText("CẦN NỘP QUA " + app.shortName);
        hdrBtnBank.setText(app.shortName + " ▾");
        hdrBtnBank.setTextColor(app.accentColor);
        hdrBtnBank.setBackground(roundBg(translucentColor(app.accentColor, 0x22), dp(11)));

        GradientDrawable heroBg = new GradientDrawable(
                GradientDrawable.Orientation.TL_BR, heroGradientFor(app));
        heroBg.setCornerRadius(dp(22));
        heroCard.setBackground(heroBg);
        btnStart.setTextColor(app.accentColor);

        QrStore.Stats s = store.stats();
        tvHeroAmt.setText(VietQrParser.formatVnd(s.pendingAmount));
        if (s.totalCount == 0) {
            tvHeroMeta.setText("Mặc định lấy ảnh Zalo (Pictures/Zalo) · Offline 100%");
            btnStart.setVisibility(View.GONE);
            btnExport.setVisibility(View.GONE);
        } else {
            String warnPart = s.badCrcCount > 0 ? (" · " + s.badCrcCount + " sai CRC") : "";
            tvHeroMeta.setText(s.doneCount + " xong · " + s.issueCount + " lỗi · " + s.pendingCount + " chờ / " + s.totalCount + " đơn" + warnPart);
            btnExport.setVisibility(View.VISIBLE);
            if (s.pendingCount > 0) {
                btnStart.setVisibility(View.VISIBLE);
                btnStart.setText((store.isLoopActive() ? "▶  Tiếp tục (" + app.shortName + ") · " : "▶  Bắt đầu (" + app.shortName + ") · ") + s.pendingCount + " đơn");
            } else {
                btnStart.setVisibility(View.GONE);
            }
        }

        String dirName = store.getSavedTreeName();
        btnChangeFolder.setVisibility(View.VISIBLE);
        if (dirName != null && !dirName.isEmpty()) {
            String shortName = dirName.length() > 14 ? dirName.substring(0, 12) + "…" : dirName;
            btnFolder.setText("Quét \"" + shortName + "\"");
        } else {
            btnFolder.setText("Quét ảnh Zalo");
        }

        styleSegTab(tabPending, "Chờ (" + s.pendingCount + ")", "pending".equals(currentFilter));
        styleSegTab(tabIssue, "Lỗi (" + s.issueCount + ")", "issue".equals(currentFilter));
        styleSegTab(tabDone, "Xong (" + s.doneCount + ")", "done".equals(currentFilter));

        displayList = store.getFiltered(currentFilter);
        adapter.notifyDataSetChanged();
        if (displayList.isEmpty()) {
            tvEmpty.setVisibility(View.VISIBLE);
            if (s.totalCount == 0) {
                String src = (dirName != null && !dirName.isEmpty()) ? dirName : QrStore.DEFAULT_ZALO_REL_PATH;
                tvEmpty.setText("Chưa có đơn.\nBấm \"Quét ảnh Zalo\" để nạp tự động từ " + src + "\n(hoặc bấm ↻ để đổi thư mục).");
            } else if ("pending".equals(currentFilter)) {
                tvEmpty.setText("Đã xong hết đơn chờ nộp!");
            } else if ("issue".equals(currentFilter)) {
                tvEmpty.setText("Không có đơn lỗi.");
            } else {
                tvEmpty.setText("Chưa có đơn đã nộp.");
            }
        } else {
            tvEmpty.setVisibility(View.GONE);
        }

        // Update Compact Floating-Window Card
        if (compactLayout != null) {
            if (cmpBtnBank != null) {
                cmpBtnBank.setText(app.shortName + " ▾");
                cmpBtnBank.setBackground(roundBg(translucentColor(app.accentColor, 0xCC), dp(10)));
            }
            cmpBtnRetry.setBackground(roundBg(app.accentColor, dp(13)));

            OrderItem cur = store.findById(store.getCurrentId());
            if (cur == null || !cur.isPending()) {
                List<OrderItem> pend = store.getOrderedPending();
                cur = pend.isEmpty() ? null : pend.get(0);
            }
            if (cur != null) {
                final OrderItem target = cur;
                int idx = store.indexOfDisplay(target.id);
                cmpTitle.setText("#" + idx + " · " + target.bankName + " (còn " + s.pendingCount + ")");
                cmpAmt.setText(target.amount > 0 ? VietQrParser.formatVnd(target.amount) : "Tự nhập");
                cmpAmt.setOnClickListener(v -> copy("Số tiền", String.valueOf(target.amount)));
                cmpStk.setText(target.account);
                cmpStk.setOnClickListener(v -> copy("STK", target.account));
                if (target.memo != null && !target.memo.isEmpty()) {
                    cmpMemo.setVisibility(View.VISIBLE);
                    cmpMemo.setText("ND: " + target.memo);
                    cmpMemo.setOnClickListener(v -> copy("ND", target.memo));
                } else {
                    cmpMemo.setVisibility(View.GONE);
                }

                List<String> warns = new ArrayList<>();
                if (!target.crcValid) warns.add("⚠ Sai CRC");
                if (target.isCardTransfer()) warns.add("Qua thẻ");
                if (!app.autofill) warns.add(app.shortName + ": chạm để chép tay");
                if (!warns.isEmpty()) {
                    cmpWarn.setVisibility(View.VISIBLE);
                    cmpWarn.setText(TextUtils.join(" · ", warns));
                } else {
                    cmpWarn.setVisibility(View.GONE);
                }

                cmpBtnDone.setVisibility(View.VISIBLE);
                cmpBtnRetry.setVisibility(View.VISIBLE);
                cmpBtnErr.setVisibility(View.VISIBLE);
                cmpBtnRetry.setText("↻ " + app.shortName);
                cmpBtnDone.setOnClickListener(v -> compactMarkAndNext(target, "done"));
                cmpBtnErr.setOnClickListener(v -> compactMarkAndNext(target, "issue"));
                cmpBtnRetry.setOnClickListener(v -> {
                    target.attempts++;
                    store.setCurrentId(target.id);
                    store.save();
                    VietQrParser.openBank(MainActivity.this, target, store.getPaymentApp());
                    refreshOverlayIfRunning();
                });
            } else {
                cmpTitle.setText("QR COD · " + app.shortName);
                cmpAmt.setText(s.totalCount == 0 ? "Chưa có đơn" : "Đã xong hết!");
                cmpStk.setText(s.totalCount == 0 ? "Phóng to để nạp ảnh" : s.doneCount + " xong · " + s.issueCount + " lỗi");
                cmpMemo.setVisibility(View.GONE);
                cmpWarn.setVisibility(View.GONE);
                cmpBtnDone.setVisibility(View.GONE);
                cmpBtnRetry.setVisibility(View.GONE);
                cmpBtnErr.setVisibility(View.GONE);
            }
        }
    }

    private void compactMarkAndNext(OrderItem cur, String status) {
        cur.status = status;
        if ("done".equals(status)) {
            cur.paidAt = System.currentTimeMillis();
            cur.issueReason = "";
        } else {
            cur.issueReason = "Lỗi / bỏ qua";
        }
        store.setCurrentId(null);
        List<OrderItem> nextList = store.getOrderedPending();
        if (!nextList.isEmpty()) {
            OrderItem next = nextList.get(0);
            next.attempts++;
            store.setCurrentId(next.id);
            store.save();
            refreshUi();
            refreshOverlayIfRunning();
            VietQrParser.openBank(this, next, store.getPaymentApp());
        } else {
            store.setLoopActive(false);
            store.save();
            refreshUi();
            refreshOverlayIfRunning();
            toast("Đã xử lý xong toàn bộ đơn!");
        }
    }

    private void onStartLoopClicked() {
        List<OrderItem> pending = store.getOrderedPending();
        if (pending.isEmpty()) {
            toast("Không còn đơn chờ.");
            return;
        }
        launchLoop();
    }

    private void launchLoop() {
        List<OrderItem> pending = store.getOrderedPending();
        if (pending.isEmpty()) return;
        OrderItem first = store.findById(store.getCurrentId());
        if (first == null || !first.isPending()) first = pending.get(0);

        first.attempts++;
        store.setLoopActive(true);
        store.setCurrentId(first.id);
        store.save();

        try {
            Intent svc = new Intent(this, FloatingOverlayService.class)
                    .setAction(FloatingOverlayService.ACTION_START);
            if (Build.VERSION.SDK_INT >= 26) startForegroundService(svc);
            else startService(svc);
        } catch (Exception ignored) {}

        VietQrParser.openBank(this, first, store.getPaymentApp());
        refreshUi();
    }

    private boolean hasMediaReadPermission() {
        if (Build.VERSION.SDK_INT >= 33) {
            return checkSelfPermission(Manifest.permission.READ_MEDIA_IMAGES) == PackageManager.PERMISSION_GRANTED;
        }
        return checkSelfPermission(Manifest.permission.READ_EXTERNAL_STORAGE) == PackageManager.PERMISSION_GRANTED;
    }

    private void onSmartFolderClicked(boolean forceRescan) {
        String saved = store.getSavedTreeUri();
        if (saved != null && !saved.isEmpty()) {
            Uri treeUri = Uri.parse(saved);
            List<ImageEntry> entries = queryTreeImages(treeUri);
            if (!entries.isEmpty()) {
                importEntries(entries, forceRescan);
                return;
            }
            toast("Không thấy ảnh trong thư mục đã chọn — thử chọn lại.");
            pickFolderTree();
            return;
        }

        // Default: scan Zalo downloaded images (Pictures/Zalo) directly via MediaStore!
        if (!hasMediaReadPermission()) {
            pendingForceRescan = forceRescan;
            String perm = Build.VERSION.SDK_INT >= 33
                    ? Manifest.permission.READ_MEDIA_IMAGES
                    : Manifest.permission.READ_EXTERNAL_STORAGE;
            requestPermissions(new String[]{perm}, REQ_MEDIA_PERM);
            return;
        }
        scanDefaultZaloFolder(forceRescan);
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQ_MEDIA_PERM) {
            if (grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
                scanDefaultZaloFolder(pendingForceRescan);
            } else {
                toast("Chưa cấp quyền đọc ảnh — hãy chọn thư mục Pictures/Zalo.");
                pickFolderTree();
            }
            pendingForceRescan = false;
        }
    }

    private void scanDefaultZaloFolder(boolean forceRescan) {
        List<ImageEntry> entries = queryMediaStoreFolder(QrStore.DEFAULT_ZALO_REL_PATH);
        if (entries.isEmpty()) {
            toast("Chưa thấy ảnh trong " + QrStore.DEFAULT_ZALO_REL_PATH + " — mở trình chọn thư mục.");
            pickFolderTree();
            return;
        }
        importEntries(entries, forceRescan);
    }

    private List<ImageEntry> queryMediaStoreFolder(String relPathPrefix) {
        List<ImageEntry> out = new ArrayList<>();
        Uri collection = MediaStore.Images.Media.EXTERNAL_CONTENT_URI;
        String[] proj;
        String sel;
        String[] args;
        if (Build.VERSION.SDK_INT >= 29) {
            proj = new String[]{
                    MediaStore.Images.Media._ID,
                    MediaStore.Images.Media.DISPLAY_NAME,
                    MediaStore.Images.Media.SIZE,
                    MediaStore.Images.Media.DATE_MODIFIED
            };
            sel = MediaStore.Images.Media.RELATIVE_PATH + " LIKE ?";
            args = new String[]{relPathPrefix + "%"};
        } else {
            proj = new String[]{
                    MediaStore.Images.Media._ID,
                    MediaStore.Images.Media.DISPLAY_NAME,
                    MediaStore.Images.Media.SIZE,
                    MediaStore.Images.Media.DATE_MODIFIED
            };
            sel = MediaStore.Images.Media.DATA + " LIKE ?";
            args = new String[]{"%/" + relPathPrefix + "/%"};
        }

        try (Cursor c = getContentResolver().query(
                collection, proj, sel, args, MediaStore.Images.Media.DATE_MODIFIED + " DESC")) {
            if (c == null) return out;
            while (c.moveToNext()) {
                long id = c.getLong(0);
                String name = c.getString(1);
                long size = c.getLong(2);
                long mod = c.getLong(3);
                Uri uri = ContentUris.withAppendedId(collection, id);
                out.add(new ImageEntry(uri, name, size, mod));
            }
        } catch (Exception ignored) {}
        return out;
    }

    private void pickFolderTree() {
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
        if (Build.VERSION.SDK_INT >= 26) {
            // Pre-open picker right at Pictures/Zalo (the real Zalo downloads folder)!
            Uri initial = Uri.parse("content://com.android.externalstorage.documents/document/primary%3APictures%2FZalo");
            i.putExtra(DocumentsContract.EXTRA_INITIAL_URI, initial);
        }
        try {
            startActivityForResult(i, REQ_PICK_TREE);
        } catch (Exception e) {
            toast("Không mở được trình chọn thư mục.");
        }
    }

    private void pickImages() {
        Intent i = new Intent(Intent.ACTION_GET_CONTENT);
        i.setType("image/*");
        i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
        startActivityForResult(Intent.createChooser(i, "Chọn ảnh QR"), REQ_PICK_IMAGES);
    }

    private void handleShareIntent(Intent intent) {
        if (intent == null) return;
        String act = intent.getAction();
        List<Uri> uris = new ArrayList<>();
        if (Intent.ACTION_SEND.equals(act)) {
            Uri u = intent.getParcelableExtra(Intent.EXTRA_STREAM);
            if (u != null) uris.add(u);
        } else if (Intent.ACTION_SEND_MULTIPLE.equals(act)) {
            ArrayList<Uri> list = intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
            if (list != null) uris.addAll(list);
        }
        if (!uris.isEmpty()) {
            intent.setAction(null);
            importUris(uris);
        }
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (res != RESULT_OK || data == null) return;

        if (req == REQ_PICK_TREE && data.getData() != null) {
            Uri treeUri = data.getData();
            try {
                int flags = data.getFlags() & Intent.FLAG_GRANT_READ_URI_PERMISSION;
                getContentResolver().takePersistableUriPermission(treeUri, flags);
            } catch (Exception ignored) {}
            String docId = DocumentsContract.getTreeDocumentId(treeUri);
            String name = docId.contains("/") ? docId.substring(docId.lastIndexOf('/') + 1) : docId;
            if (name.contains(":")) name = name.substring(name.lastIndexOf(':') + 1);
            store.setSavedTree(treeUri.toString(), name);
            refreshUi();
            List<ImageEntry> entries = queryTreeImages(treeUri);
            if (entries.isEmpty()) {
                toast("Không thấy ảnh nào trong thư mục " + name);
            } else {
                importEntries(entries, false);
            }
        } else if (req == REQ_PICK_IMAGES) {
            List<Uri> uris = new ArrayList<>();
            if (data.getClipData() != null) {
                ClipData cd = data.getClipData();
                for (int i = 0; i < cd.getItemCount(); i++) {
                    Uri u = cd.getItemAt(i).getUri();
                    if (u != null) uris.add(u);
                }
            } else if (data.getData() != null) {
                uris.add(data.getData());
            }
            if (!uris.isEmpty()) importUris(uris);
        }
    }

    private List<ImageEntry> queryTreeImages(Uri treeUri) {
        List<ImageEntry> out = new ArrayList<>();
        try {
            String docId = DocumentsContract.getTreeDocumentId(treeUri);
            Uri children = DocumentsContract.buildChildDocumentsUriUsingTree(treeUri, docId);
            String[] proj = new String[]{
                    DocumentsContract.Document.COLUMN_DOCUMENT_ID,
                    DocumentsContract.Document.COLUMN_MIME_TYPE,
                    DocumentsContract.Document.COLUMN_DISPLAY_NAME,
                    DocumentsContract.Document.COLUMN_SIZE,
                    DocumentsContract.Document.COLUMN_LAST_MODIFIED
            };
            try (Cursor c = getContentResolver().query(children, proj, null, null, null)) {
                if (c == null) return out;
                while (c.moveToNext()) {
                    String id = c.getString(0);
                    String mime = c.getString(1);
                    String name = c.getString(2);
                    long size = c.isNull(3) ? 0L : c.getLong(3);
                    long mod = c.isNull(4) ? 0L : c.getLong(4);
                    boolean isImg = (mime != null && mime.startsWith("image/"))
                            || (name != null && name.toLowerCase(Locale.US).matches(".*\\.(jpe?g|png|webp|bmp|gif|heic|heif)$"));
                    if (isImg) {
                        Uri docUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, id);
                        out.add(new ImageEntry(docUri, name, size, mod));
                    }
                }
            }
        } catch (Exception ignored) {}
        return out;
    }

    private void importUris(List<Uri> uris) {
        List<ImageEntry> entries = new ArrayList<>();
        ContentResolver cr = getContentResolver();
        for (Uri u : uris) {
            String name = "";
            long size = 0L;
            try (Cursor c = cr.query(u, new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE}, null, null, null)) {
                if (c != null && c.moveToFirst()) {
                    name = c.getString(0);
                    size = c.isNull(1) ? 0L : c.getLong(1);
                }
            } catch (Exception ignored) {}
            entries.add(new ImageEntry(u, name, size, 0L));
        }
        importEntries(entries, false);
    }

    private void importEntries(List<ImageEntry> rawEntries, boolean forceRescan) {
        if (isImporting) {
            toast("Đang nạp ảnh…");
            return;
        }
        if (rawEntries == null || rawEntries.isEmpty()) {
            toast("Không thấy ảnh nào.");
            return;
        }

        // Deterministic sort: newest first, then name ascending
        final List<ImageEntry> entries = new ArrayList<>(rawEntries);
        Collections.sort(entries, (a, b) -> {
            int cmp = Long.compare(b.lastModified, a.lastModified);
            if (cmp != 0) return cmp;
            return a.name.compareToIgnoreCase(b.name);
        });

        isImporting = true;
        final int total = entries.size();
        final DecodeOutcome[] outcomes = new DecodeOutcome[total];
        progressWrap.setVisibility(View.VISIBLE);
        progressBar.setProgress(0);
        tvProgress.setText("Đang kiểm tra 0/" + total + " ảnh…");

        final AtomicInteger done = new AtomicInteger(0);
        final int threads = Math.min(4, Math.max(2, Runtime.getRuntime().availableProcessors()));
        final ExecutorService pool = Executors.newFixedThreadPool(threads);
        final ContentResolver cr = getContentResolver();
        final long startMs = System.currentTimeMillis();

        for (int i = 0; i < total; i++) {
            final int idx = i;
            final ImageEntry entry = entries.get(i);
            pool.execute(() -> {
                DecodeOutcome res;
                String metaKey = entry.metaKey();
                boolean knownFile;
                boolean knownNonQr;
                synchronized (store) {
                    knownFile = !forceRescan && store.hasFileKey(metaKey);
                    knownNonQr = !forceRescan && store.hasNonQrKey(metaKey);
                }

                if (knownFile) {
                    res = new DecodeOutcome(DecodeOutcome.KIND_SKIP_FILE, entry, null, "");
                } else if (knownNonQr) {
                    res = new DecodeOutcome(DecodeOutcome.KIND_SKIP_NON_QR, entry, null, "");
                } else {
                    String raw = QrDecoder.decodeUri(cr, entry.uri);
                    if (raw == null) {
                        res = new DecodeOutcome(DecodeOutcome.KIND_NON_QR, entry, null, "Không thấy mã QR");
                    } else {
                        VietQrParser.ParseResult parsed = VietQrParser.parseDetailed(raw, entry.name, 0);
                        if (parsed.status == VietQrParser.ParseStatus.OK && parsed.item != null) {
                            res = new DecodeOutcome(DecodeOutcome.KIND_OK, entry, parsed.item, "");
                        } else if (parsed.status == VietQrParser.ParseStatus.NON_VIETQR) {
                            res = new DecodeOutcome(DecodeOutcome.KIND_NON_QR, entry, null, parsed.error);
                        } else {
                            res = new DecodeOutcome(DecodeOutcome.KIND_INVALID_QR, entry, null, parsed.error);
                        }
                    }
                }
                outcomes[idx] = res;

                int d = done.incrementAndGet();
                if (d == total || d % 4 == 0) {
                    ui.post(() -> {
                        progressBar.setProgress(Math.round(d * 100f / total));
                        tvProgress.setText("Đang giải mã " + d + "/" + total + " ảnh…");
                    });
                }

                if (d == total) {
                    pool.shutdown();
                    // Commit & dedupe sequentially in deterministic order!
                    int added = 0, dupQr = 0, skipFile = 0, skipNonQr = 0, nonQr = 0, invalidQr = 0, badCrc = 0;
                    List<String> invalidNames = new ArrayList<>();
                    synchronized (store) {
                        for (DecodeOutcome o : outcomes) {
                            if (o == null) continue;
                            String mk = o.entry.metaKey();
                            switch (o.kind) {
                                case DecodeOutcome.KIND_SKIP_FILE:
                                    skipFile++;
                                    break;
                                case DecodeOutcome.KIND_SKIP_NON_QR:
                                    skipNonQr++;
                                    break;
                                case DecodeOutcome.KIND_NON_QR:
                                    nonQr++;
                                    store.addNonQrKey(mk);
                                    break;
                                case DecodeOutcome.KIND_INVALID_QR:
                                    invalidQr++;
                                    if (invalidNames.size() < 10) invalidNames.add(o.entry.name + " (" + o.error + ")");
                                    break;
                                case DecodeOutcome.KIND_OK:
                                    if (store.isDuplicate(o.item)) {
                                        dupQr++;
                                        store.addFileKey(mk, "dup");
                                    } else {
                                        o.item.orderSeq = store.getNextSeqAndBump();
                                        store.addItem(o.item);
                                        store.addFileKey(mk, o.item.id);
                                        added++;
                                        if (!o.item.crcValid) badCrc++;
                                    }
                                    break;
                            }
                        }
                        store.save();
                    }

                    final long secMs = System.currentTimeMillis() - startMs;
                    final int fAdded = added, fDup = dupQr + skipFile, fDupQr = dupQr, fSkipFile = skipFile;
                    final int fNonQr = nonQr + skipNonQr, fInvalid = invalidQr, fBadCrc = badCrc;
                    final String sec = String.format(Locale.US, "%.1fs", secMs / 1000f);
                    final String report =
                            "Tổng ảnh: " + total + " (" + sec + ")\n"
                            + "• QR mới thêm: " + fAdded + (fBadCrc > 0 ? " (trong đó " + fBadCrc + " sai CRC)" : "") + "\n"
                            + "• QR trùng nội dung: " + fDupQr + "\n"
                            + "• File đã nạp (bỏ qua): " + fSkipFile + "\n"
                            + "• Ảnh không phải VietQR: " + nonQr + " (cache bỏ qua: " + skipNonQr + ")\n"
                            + "• VietQR lỗi cấu trúc: " + fInvalid
                            + (invalidNames.isEmpty() ? "" : "\n\nFile lỗi:\n- " + TextUtils.join("\n- ", invalidNames));
                    store.setLastImportReport(report);

                    ui.post(() -> {
                        isImporting = false;
                        progressWrap.setVisibility(View.GONE);
                        refreshUi();
                        refreshOverlayIfRunning();
                        String msg = sec + ": " + fAdded + " mới · " + fDup + " trùng";
                        if (fInvalid > 0) msg += " · " + fInvalid + " QR lỗi";
                        if (fNonQr > 0) msg += " · " + fNonQr + " bỏ qua";
                        toast(msg);
                    });
                }
            });
        }
    }

    private void showClassificationReport() {
        QrStore.Stats s = store.stats();
        Map<String, long[]> banks = store.bankBreakdown();
        List<Map.Entry<String, long[]>> bankList = new ArrayList<>(banks.entrySet());
        Collections.sort(bankList, (a, b) -> Long.compare(b.getValue()[0], a.getValue()[0]));

        StringBuilder sb = new StringBuilder();
        sb.append("TỔNG QUAN DANH SÁCH\n");
        sb.append("• Chờ: ").append(s.pendingCount).append(" (").append(VietQrParser.formatVnd(s.pendingAmount)).append(")\n");
        sb.append("• Lỗi: ").append(s.issueCount).append(" (").append(VietQrParser.formatVnd(s.issueAmount)).append(")\n");
        sb.append("• Xong: ").append(s.doneCount).append(" (").append(VietQrParser.formatVnd(s.doneAmount)).append(")\n");
        sb.append("• Qua thẻ (QRIBFTTC): ").append(s.cardCount).append("\n");
        sb.append("• Tự nhập tiền (0 đ): ").append(s.noAmountCount).append("\n");
        sb.append("• Cảnh báo sai CRC: ").append(s.badCrcCount).append("\n");

        if (!bankList.isEmpty()) {
            sb.append("\nPHÂN LOẠI THEO NGÂN HÀNG NHẬN\n");
            for (Map.Entry<String, long[]> e : bankList) {
                sb.append("• ").append(e.getKey()).append(": ")
                  .append(e.getValue()[0]).append(" đơn · ")
                  .append(VietQrParser.formatVnd(e.getValue()[1])).append("\n");
            }
        }

        String last = store.getLastImportReport();
        if (last != null && !last.isEmpty()) {
            sb.append("\nĐỢT QUÉT GẦN NHẤT\n").append(last);
        }

        new AlertDialog.Builder(this)
                .setTitle("Phân loại & báo cáo QR")
                .setMessage(sb.toString().trim())
                .setPositiveButton("Đóng", null)
                .show();
    }

    private void showMenu() {
        VietQrParser.BankApp app = VietQrParser.getApp(store.getPaymentApp());
        List<String> opts = new ArrayList<>();
        opts.add("Đổi ngân hàng chuyển: " + app.shortName);
        opts.add("Phân loại & báo cáo QR");
        opts.add("Sắp xếp: " + sortLabel(store.getSortMode()));
        opts.add("Dùng mặc định: Pictures/Zalo");
        opts.add("Chọn thư mục khác (vd: Download/qr)...");
        opts.add("Quét lại toàn bộ (bỏ qua cache)");
        opts.add("Bật / tắt thanh thông báo nhanh");
        opts.add("Thử lại tất cả đơn lỗi");
        opts.add("Xóa các đơn đã nộp");
        opts.add("Xóa TẤT CẢ (kết thúc ca)");
        opts.add("Xuất CSV đối soát");

        new AlertDialog.Builder(this)
                .setTitle("Quản lý · QR COD")
                .setItems(opts.toArray(new String[0]), (d, which) -> {
                    switch (which) {
                        case 0:
                            showBankDropdown(btnSettings);
                            break;
                        case 1:
                            showClassificationReport();
                            break;
                        case 2: {
                            String cur = store.getSortMode();
                            String next = "order".equals(cur) ? "asc" : ("asc".equals(cur) ? "desc" : "order");
                            store.setSortMode(next);
                            refreshUi();
                            toast("Sắp xếp: " + sortLabel(next));
                            break;
                        }
                        case 3:
                            store.setSavedTree(null, "");
                            refreshUi();
                            toast("Đã đặt mặc định: " + QrStore.DEFAULT_ZALO_REL_PATH);
                            break;
                        case 4:
                            pickFolderTree();
                            break;
                        case 5:
                            store.clearScanCache();
                            onSmartFolderClicked(true);
                            break;
                        case 6:
                            if (store.isLoopActive()) {
                                startService(new Intent(this, FloatingOverlayService.class)
                                        .setAction(FloatingOverlayService.ACTION_STOP));
                                store.setLoopActive(false);
                            } else {
                                onStartLoopClicked();
                            }
                            break;
                        case 7: {
                            int n = store.retryAllIssues();
                            refreshUi();
                            refreshOverlayIfRunning();
                            toast("Đưa " + n + " đơn lỗi về Chờ");
                            break;
                        }
                        case 8: {
                            int n = store.removeDone();
                            refreshUi();
                            refreshOverlayIfRunning();
                            toast("Đã xóa " + n + " đơn đã nộp");
                            break;
                        }
                        case 9:
                            new AlertDialog.Builder(this)
                                    .setTitle("Xóa TẤT CẢ đơn?")
                                    .setMessage("Toàn bộ danh sách hiện tại sẽ bị xóa.")
                                    .setPositiveButton("Xóa hết", (d2, w2) -> {
                                        store.clearAll();
                                        startService(new Intent(this, FloatingOverlayService.class)
                                                .setAction(FloatingOverlayService.ACTION_STOP));
                                        refreshUi();
                                        toast("Đã xóa sạch ca");
                                    })
                                    .setNegativeButton("Hủy", null)
                                    .show();
                            break;
                        case 10:
                            exportCsv();
                            break;
                    }
                })
                .show();
    }

    private void exportCsv() {
        List<OrderItem> all = store.getAll();
        if (all.isEmpty()) {
            toast("Chưa có đơn để xuất.");
            return;
        }
        StringBuilder sb = new StringBuilder("\uFEFFSTT,NganHang,BIN,STK,SoTien,NoiDung,MaThamChieu,LoaiMa,CRC,TrangThai,LyDoLoi,File\n");
        for (int i = 0; i < all.size(); i++) {
            OrderItem it = all.get(i);
            sb.append(i + 1).append(',')
              .append(csv(it.bankName)).append(',')
              .append(csv(it.bin)).append(',')
              .append(csv(it.account)).append(',')
              .append(it.amount).append(',')
              .append(csv(it.memo)).append(',')
              .append(csv(it.refId)).append(',')
              .append(csv(it.serviceCode)).append(',')
              .append(it.crcValid ? "OK" : "BAD").append(',')
              .append(csv(it.status)).append(',')
              .append(csv(it.issueReason)).append(',')
              .append(csv(it.sourceFile)).append('\n');
        }
        VietQrParser.BankApp app = VietQrParser.getApp(store.getPaymentApp());
        String name = "QR-" + app.shortName + "-" + new SimpleDateFormat("yyyyMMdd-HHmm", Locale.US).format(new Date()) + ".csv";
        try {
            ContentValues cv = new ContentValues();
            cv.put(MediaStore.Downloads.DISPLAY_NAME, name);
            cv.put(MediaStore.Downloads.MIME_TYPE, "text/csv");
            cv.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
            Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
            if (uri != null) {
                try (OutputStream os = getContentResolver().openOutputStream(uri)) {
                    os.write(sb.toString().getBytes(StandardCharsets.UTF_8));
                }
                toast("Đã lưu Download/" + name);
            }
        } catch (Exception e) {
            toast("Lỗi xuất CSV: " + e.getMessage());
        }
    }

    private String csv(String s) {
        return "\"" + (s == null ? "" : s.replace("\"", "\"\"")) + "\"";
    }

    private String sortLabel(String mode) {
        if ("asc".equals(mode)) return "Tiền nhỏ → lớn";
        if ("desc".equals(mode)) return "Tiền lớn → nhỏ";
        return "Thứ tự nạp";
    }

    private void refreshOverlayIfRunning() {
        if (store.isLoopActive()) {
            try {
                Intent svc = new Intent(this, FloatingOverlayService.class)
                        .setAction(FloatingOverlayService.ACTION_REFRESH);
                startService(svc);
            } catch (Exception ignored) {}
        }
    }

    private void copy(String label, String text) {
        ClipboardManager cm = (ClipboardManager) getSystemService(CLIPBOARD_SERVICE);
        if (cm != null) {
            cm.setPrimaryClip(ClipData.newPlainText(label, text));
            toast("Đã chép " + label);
        }
    }

    private class OrderAdapter extends BaseAdapter {
        @Override public int getCount() { return displayList.size(); }
        @Override public OrderItem getItem(int pos) { return displayList.get(pos); }
        @Override public long getItemId(int pos) { return pos; }

        @Override
        public View getView(int pos, View convertView, ViewGroup parent) {
            ViewHolder h;
            if (convertView == null) {
                LinearLayout card = new LinearLayout(MainActivity.this);
                card.setOrientation(LinearLayout.VERTICAL);
                card.setPadding(dp(13), dp(11), dp(13), dp(11));
                card.setBackground(roundBg(Color.WHITE, dp(16)));

                LinearLayout top = new LinearLayout(MainActivity.this);
                top.setOrientation(LinearLayout.HORIZONTAL);
                top.setGravity(Gravity.CENTER_VERTICAL);

                TextView avatar = new TextView(MainActivity.this);
                avatar.setWidth(dp(38));
                avatar.setHeight(dp(38));
                avatar.setGravity(Gravity.CENTER);
                avatar.setTextColor(Color.WHITE);
                avatar.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11.5f);
                avatar.setTypeface(Typeface.DEFAULT_BOLD);
                LinearLayout.LayoutParams avLp = new LinearLayout.LayoutParams(dp(38), dp(38));
                avLp.setMarginEnd(dp(10));
                avatar.setLayoutParams(avLp);
                top.addView(avatar);

                LinearLayout mid = new LinearLayout(MainActivity.this);
                mid.setOrientation(LinearLayout.VERTICAL);
                mid.setLayoutParams(new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
                TextView tvBank = new TextView(MainActivity.this);
                tvBank.setTextColor(0xFF000000);
                tvBank.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14.5f);
                tvBank.setTypeface(Typeface.DEFAULT_BOLD);
                TextView tvStk = new TextView(MainActivity.this);
                tvStk.setTextColor(0x993C3C43);
                tvStk.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.5f);
                tvStk.setTypeface(Typeface.MONOSPACE);
                tvStk.setSingleLine(true);
                tvStk.setEllipsize(TextUtils.TruncateAt.END);
                mid.addView(tvBank);
                mid.addView(tvStk);
                top.addView(mid);

                TextView tvAmt = new TextView(MainActivity.this);
                tvAmt.setTextColor(0xFF000000);
                tvAmt.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15.5f);
                tvAmt.setTypeface(Typeface.DEFAULT_BOLD);
                top.addView(tvAmt);
                card.addView(top);

                TextView tvMemo = new TextView(MainActivity.this);
                tvMemo.setTextColor(0xAA3C3C43);
                tvMemo.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f);
                tvMemo.setSingleLine(true);
                tvMemo.setEllipsize(TextUtils.TruncateAt.END);
                tvMemo.setPadding(0, dp(5), 0, 0);
                card.addView(tvMemo);

                TextView tvFlags = new TextView(MainActivity.this);
                tvFlags.setTextColor(0xFFB25E00);
                tvFlags.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11f);
                tvFlags.setTypeface(Typeface.DEFAULT_BOLD);
                tvFlags.setPadding(0, dp(3), 0, 0);
                tvFlags.setVisibility(View.GONE);
                card.addView(tvFlags);

                LinearLayout acts = new LinearLayout(MainActivity.this);
                acts.setOrientation(LinearLayout.HORIZONTAL);
                LinearLayout.LayoutParams aLp = new LinearLayout.LayoutParams(
                        LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
                aLp.topMargin = dp(8);
                acts.setLayoutParams(aLp);

                TextView bOpen = makePillBtn("Mở app", 0xFF006B68, Color.WHITE, 0, dp(36));
                LinearLayout.LayoutParams b1Lp = new LinearLayout.LayoutParams(0, dp(36), 1.5f);
                b1Lp.setMarginEnd(dp(6));
                bOpen.setLayoutParams(b1Lp);

                TextView bDone = makePillBtn("Xong", 0x1F34C759, 0xFF1B7E35, 0, dp(36));
                LinearLayout.LayoutParams b2Lp = new LinearLayout.LayoutParams(0, dp(36), 0.9f);
                b2Lp.setMarginEnd(dp(6));
                bDone.setLayoutParams(b2Lp);

                TextView bErr = makePillBtn("Lỗi", 0x26FF9500, 0xFFB25E00, 0, dp(36));
                LinearLayout.LayoutParams b3Lp = new LinearLayout.LayoutParams(0, dp(36), 0.7f);
                b3Lp.setMarginEnd(dp(6));
                bErr.setLayoutParams(b3Lp);

                TextView bDel = makePillBtn("Xóa", 0x20FF3B30, 0xFFC92A21, dp(52), dp(36));

                acts.addView(bOpen);
                acts.addView(bDone);
                acts.addView(bErr);
                acts.addView(bDel);
                card.addView(acts);

                h = new ViewHolder(avatar, tvBank, tvStk, tvAmt, tvMemo, tvFlags, bOpen, bDone, bErr, bDel);
                card.setTag(h);
                convertView = card;
            } else {
                h = (ViewHolder) convertView.getTag();
            }

            final OrderItem it = getItem(pos);
            int idx = store.indexOfDisplay(it.id);
            BankLookup.BankInfo bi = BankLookup.lookup(it.bin);
            VietQrParser.BankApp app = VietQrParser.getApp(store.getPaymentApp());

            h.avatar.setText(BankLookup.initials(it.bankName));
            h.avatar.setBackground(roundBg(bi.color, dp(10)));
            h.tvBank.setText(it.bankName + "  #" + idx);
            h.tvStk.setText(it.account);
            h.tvStk.setOnClickListener(v -> copy("STK", it.account));
            h.tvAmt.setText(it.amount > 0 ? VietQrParser.formatVnd(it.amount) : "Tự nhập");
            h.tvAmt.setTextColor(it.isDone() ? 0xFF1B7E35 : (it.isIssue() ? 0xFFB25E00 : 0xFF000000));

            if (it.memo != null && !it.memo.isEmpty()) {
                h.tvMemo.setVisibility(View.VISIBLE);
                h.tvMemo.setText("ND: " + it.memo);
            } else {
                h.tvMemo.setVisibility(View.GONE);
            }

            List<String> flags = new ArrayList<>();
            if (!it.crcValid) flags.add("⚠ Sai CRC");
            if (it.isCardTransfer()) flags.add("Qua thẻ");
            if (it.amount <= 0) flags.add("Tự nhập tiền");
            if (!flags.isEmpty()) {
                h.tvFlags.setVisibility(View.VISIBLE);
                h.tvFlags.setText(TextUtils.join(" · ", flags));
            } else {
                h.tvFlags.setVisibility(View.GONE);
            }

            h.bOpen.setBackground(roundBg(app.accentColor, dp(13)));
            h.bOpen.setText(it.isIssue() ? ("Thử lại " + app.shortName) : ("Mở " + app.shortName));
            h.bOpen.setOnClickListener(v -> {
                it.attempts++;
                store.setCurrentId(it.id);
                store.save();
                if (store.isLoopActive()) {
                    refreshOverlayIfRunning();
                }
                VietQrParser.openBank(MainActivity.this, it, store.getPaymentApp());
                refreshUi();
            });

            if (it.isDone()) {
                h.bOpen.setVisibility(View.GONE);
                h.bErr.setVisibility(View.GONE);
                h.bDone.setText("Về chờ");
                h.bDone.setOnClickListener(v -> {
                    it.status = "pending";
                    it.paidAt = 0;
                    store.save();
                    refreshUi();
                    refreshOverlayIfRunning();
                });
            } else {
                h.bOpen.setVisibility(View.VISIBLE);
                h.bErr.setVisibility(View.VISIBLE);
                h.bDone.setText("Xong");
                h.bDone.setOnClickListener(v -> {
                    it.status = "done";
                    it.paidAt = System.currentTimeMillis();
                    it.issueReason = "";
                    store.save();
                    refreshUi();
                    refreshOverlayIfRunning();
                });
                h.bErr.setText(it.isIssue() ? "Về chờ" : "Lỗi");
                h.bErr.setOnClickListener(v -> {
                    boolean wasIssue = it.isIssue();
                    it.status = wasIssue ? "pending" : "issue";
                    it.issueReason = wasIssue ? "" : "Lỗi / bỏ qua";
                    store.save();
                    refreshUi();
                    refreshOverlayIfRunning();
                });
            }
            h.bDel.setOnClickListener(v -> {
                store.removeById(it.id);
                refreshUi();
                refreshOverlayIfRunning();
                toast("Đã xóa #" + idx);
            });

            return convertView;
        }
    }

    private static class ViewHolder {
        final TextView avatar, tvBank, tvStk, tvAmt, tvMemo, tvFlags, bOpen, bDone, bErr, bDel;
        ViewHolder(TextView avatar, TextView tvBank, TextView tvStk, TextView tvAmt,
                   TextView tvMemo, TextView tvFlags, TextView bOpen, TextView bDone, TextView bErr, TextView bDel) {
            this.avatar = avatar; this.tvBank = tvBank; this.tvStk = tvStk;
            this.tvAmt = tvAmt; this.tvMemo = tvMemo; this.tvFlags = tvFlags;
            this.bOpen = bOpen; this.bDone = bDone; this.bErr = bErr; this.bDel = bDel;
        }
    }

    private TextView makeSegTab(String text) {
        TextView tv = new TextView(this);
        tv.setText(text);
        tv.setGravity(Gravity.CENTER);
        tv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        tv.setTypeface(Typeface.DEFAULT_BOLD);
        tv.setLayoutParams(new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.MATCH_PARENT, 1f));
        return tv;
    }

    private void styleSegTab(TextView tv, String label, boolean active) {
        tv.setText(label);
        tv.setTextColor(active ? 0xFF000000 : 0xAA3C3C43);
        tv.setBackground(active ? roundBg(Color.WHITE, dp(9)) : null);
    }

    private TextView makePillBtn(String text, int bg, int fg, int widthPx, int heightPx) {
        TextView tv = new TextView(this);
        tv.setText(text);
        tv.setTextColor(fg);
        tv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13.5f);
        tv.setTypeface(Typeface.DEFAULT_BOLD);
        tv.setGravity(Gravity.CENTER);
        tv.setBackground(roundBg(bg, dp(13)));
        tv.setLayoutParams(new LinearLayout.LayoutParams(
                widthPx > 0 ? widthPx : LinearLayout.LayoutParams.WRAP_CONTENT, heightPx));
        return tv;
    }

    private GradientDrawable roundBg(int color, int radius) {
        GradientDrawable gd = new GradientDrawable();
        gd.setColor(color);
        gd.setCornerRadius(radius);
        return gd;
    }

    private void toast(String msg) {
        Toast.makeText(this, msg, Toast.LENGTH_SHORT).show();
    }

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }
}
