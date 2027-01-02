package com.qrcod.bidv;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.TypedValue;
import android.view.Gravity;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

/**
 * Màn hình WebView gọn nội bộ để mở liên kết thanh toán VietQR chính thống
 * thay vì bật trình duyệt ngoài (Cốc Cốc / Chrome) và đẻ nhiều tab rác.
 */
public class HandoffActivity extends Activity {
    public static final String EXTRA_URL = "url";
    public static final String EXTRA_LABEL = "label";
    public static final String EXTRA_BANK_NAME = "bank_name";
    public static final String EXTRA_BANK_FULL = "bank_full";
    public static final String EXTRA_BANK_COLOR = "bank_color";

    private WebView webView;
    private String bankFull = "ngân hàng";
    private final Handler handler = new Handler(Looper.getMainLooper());

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        String url = getIntent().getStringExtra(EXTRA_URL);
        String label = getIntent().getStringExtra(EXTRA_LABEL);
        String bankShort = getIntent().getStringExtra(EXTRA_BANK_NAME);
        String extraFull = getIntent().getStringExtra(EXTRA_BANK_FULL);
        int barColor = getIntent().getIntExtra(EXTRA_BANK_COLOR, 0xFF0E2A2D);

        if (bankShort == null || bankShort.isEmpty()) bankShort = "ngân hàng";
        if (extraFull != null && !extraFull.isEmpty()) bankFull = extraFull;
        else bankFull = bankShort;

        if (url == null || url.trim().isEmpty()) {
            finish();
            return;
        }

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.WHITE);

        // Thanh tiêu đề siêu mỏng kèm nút Đóng
        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setBackgroundColor(barColor);
        bar.setPadding(dp(12), dp(8), dp(12), dp(8));

        ProgressBar spin = new ProgressBar(this);
        LinearLayout.LayoutParams spLp = new LinearLayout.LayoutParams(dp(18), dp(18));
        spLp.setMarginEnd(dp(8));
        spin.setLayoutParams(spLp);
        bar.addView(spin);

        TextView tv = new TextView(this);
        tv.setText(label != null && !label.isEmpty()
                ? "Đang mở " + bankShort + " · " + label
                : "Đang mở " + bankShort + "…");
        tv.setTextColor(Color.WHITE);
        tv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13.5f);
        tv.setTypeface(Typeface.DEFAULT_BOLD);
        tv.setLayoutParams(new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
        bar.addView(tv);

        TextView close = new TextView(this);
        close.setText("Đóng");
        close.setTextColor(0xCCFFFFFF);
        close.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        close.setPadding(dp(10), dp(4), dp(4), dp(4));
        close.setOnClickListener(v -> finish());
        bar.addView(close);
        root.addView(bar);

        FrameLayout frame = new FrameLayout(this);
        frame.setLayoutParams(new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f));

        webView = new WebView(this);
        WebSettings ws = webView.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        ws.setLoadWithOverviewMode(true);
        ws.setUseWideViewPort(true);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                return handleUri(uri != null ? uri.toString() : "");
            }

            @Override
            @SuppressWarnings("deprecation")
            public boolean shouldOverrideUrlLoading(WebView view, String reqUrl) {
                return handleUri(reqUrl);
            }
        });

        frame.addView(webView, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        root.addView(frame);
        setContentView(root);

        webView.loadUrl(url);
    }

    private boolean handleUri(String target) {
        if (target == null || target.isEmpty()) return false;
        if (target.startsWith("http://") || target.startsWith("https://")) {
            return false;
        }
        try {
            Intent intent;
            if (target.startsWith("intent://")) {
                intent = Intent.parseUri(target, Intent.URI_INTENT_SCHEME);
                intent.addCategory(Intent.CATEGORY_BROWSABLE);
                intent.setComponent(null);
                intent.setSelector(null);
            } else {
                intent = new Intent(Intent.ACTION_VIEW, Uri.parse(target));
            }
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(intent);
            handler.postDelayed(this::finish, 250);
            return true;
        } catch (Exception e) {
            Toast.makeText(this, "Chưa mở được " + bankFull + ".", Toast.LENGTH_SHORT).show();
            return true;
        }
    }

    @Override
    protected void onDestroy() {
        handler.removeCallbacksAndMessages(null);
        if (webView != null) {
            try {
                webView.stopLoading();
                webView.destroy();
            } catch (Exception ignored) {}
            webView = null;
        }
        super.onDestroy();
    }

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }
}
