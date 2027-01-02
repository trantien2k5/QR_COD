package com.qrcod.bidv;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.widget.Toast;
import java.util.List;

/**
 * Foreground notification điều khiển nhanh (không cần quyền cửa sổ nổi SYSTEM_ALERT_WINDOW).
 * Luôn hiển thị nút ✓ Xong → Kế / Lỗi / Mở lại kể cả khi BIDV chặn overlay.
 */
public class FloatingOverlayService extends Service {
    public static final String ACTION_START = "com.qrcod.bidv.OVERLAY_START";
    public static final String ACTION_REFRESH = "com.qrcod.bidv.OVERLAY_REFRESH";
    public static final String ACTION_STOP = "com.qrcod.bidv.OVERLAY_STOP";
    public static final String ACTION_DONE_NEXT = "com.qrcod.bidv.ACTION_DONE_NEXT";
    public static final String ACTION_ISSUE_NEXT = "com.qrcod.bidv.ACTION_ISSUE_NEXT";
    public static final String ACTION_REOPEN = "com.qrcod.bidv.ACTION_REOPEN";
    public static final String BROADCAST_UPDATED = "com.qrcod.bidv.UPDATED";
    private static final String CHANNEL_ID = "qr_bidv_controls";
    private static final int NOTIF_ID = 1001;

    private QrStore store;

    @Override
    public void onCreate() {
        super.onCreate();
        store = QrStore.get(this);
        createNotificationChannel();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent != null ? intent.getAction() : ACTION_START;

        if (ACTION_STOP.equals(action)) {
            stopControlAndSelf();
            return START_NOT_STICKY;
        }
        if (ACTION_DONE_NEXT.equals(action)) {
            OrderItem cur = currentItem();
            if (cur != null) markAndNext(cur, "done");
            return START_STICKY;
        }
        if (ACTION_ISSUE_NEXT.equals(action)) {
            OrderItem cur = currentItem();
            if (cur != null) markAndNext(cur, "issue");
            return START_STICKY;
        }
        if (ACTION_REOPEN.equals(action)) {
            OrderItem cur = currentItem();
            if (cur != null) {
                vibrate(20);
                cur.attempts++;
                store.save();
                VietQrParser.openBidv(this, cur);
                sendBroadcast(new Intent(BROADCAST_UPDATED));
            }
            return START_STICKY;
        }

        startFg();
        updateNotification();
        return START_STICKY;
    }

    private void startFg() {
        Notification notif = buildNotification();
        if (Build.VERSION.SDK_INT >= 34) {
            startForeground(NOTIF_ID, notif, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        } else {
            startForeground(NOTIF_ID, notif);
        }
    }

    private void updateNotification() {
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (nm != null) nm.notify(NOTIF_ID, buildNotification());
    }

    private PendingIntent svcPi(int reqCode, String action) {
        Intent i = new Intent(this, FloatingOverlayService.class).setAction(action);
        return PendingIntent.getService(
                this, reqCode, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private Notification buildNotification() {
        Intent openApp = new Intent(this, MainActivity.class);
        PendingIntent piOpen = PendingIntent.getActivity(
                this, 0, openApp, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        OrderItem cur = currentItem();
        VietQrParser.BankApp app = VietQrParser.getApp(store.getPaymentApp());
        int remain = store.getOrderedPending().size();
        int idx = cur != null ? store.indexOfDisplay(cur.id) : 0;

        String title;
        String text;
        if (cur != null) {
            title = "#" + idx + " · " + (cur.amount > 0 ? VietQrParser.formatVnd(cur.amount) : "Tự nhập")
                    + " · còn " + remain + " (" + app.shortName + ")";
            text = cur.bankName + " · STK " + cur.account
                    + (cur.memo != null && !cur.memo.isEmpty() ? " · " + cur.memo : "");
        } else {
            title = "QR COD · Đã xong hết!";
            text = "Chạm để mở app xem kết quả.";
        }

        Notification.Builder b = Build.VERSION.SDK_INT >= 26
                ? new Notification.Builder(this, CHANNEL_ID)
                : new Notification.Builder(this);
        b.setSmallIcon(android.R.drawable.ic_menu_send)
                .setContentTitle(title)
                .setContentText(text)
                .setStyle(new Notification.BigTextStyle().bigText(text))
                .setContentIntent(piOpen)
                .setOngoing(true)
                .setOnlyAlertOnce(true);

        if (cur != null) {
            b.addAction(new Notification.Action.Builder(0, "✓ Xong → Kế", svcPi(11, ACTION_DONE_NEXT)).build());
            b.addAction(new Notification.Action.Builder(0, "Lỗi", svcPi(12, ACTION_ISSUE_NEXT)).build());
            b.addAction(new Notification.Action.Builder(0, "Mở lại", svcPi(13, ACTION_REOPEN)).build());
        } else {
            b.addAction(new Notification.Action.Builder(0, "Tắt", svcPi(14, ACTION_STOP)).build());
        }
        return b.build();
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            NotificationChannel ch = new NotificationChannel(
                    CHANNEL_ID, "Điều khiển nhanh QR", NotificationManager.IMPORTANCE_LOW);
            ch.setShowBadge(false);
            nm.createNotificationChannel(ch);
        }
    }

    private OrderItem currentItem() {
        String id = store.getCurrentId();
        OrderItem cur = store.findById(id);
        if (cur != null && cur.isPending()) return cur;
        List<OrderItem> pending = store.getOrderedPending();
        if (pending.isEmpty()) return null;
        OrderItem first = pending.get(0);
        store.setCurrentId(first.id);
        return first;
    }

    private void markAndNext(OrderItem it, String newStatus) {
        vibrate("done".equals(newStatus) ? 30 : 50);
        it.status = newStatus;
        if ("done".equals(newStatus)) {
            it.paidAt = System.currentTimeMillis();
            it.issueReason = "";
        } else {
            it.issueReason = "Lỗi / bỏ qua";
        }
        store.setCurrentId(null);

        List<OrderItem> nextPending = store.getOrderedPending();
        if (!nextPending.isEmpty()) {
            OrderItem next = nextPending.get(0);
            next.attempts++;
            store.setCurrentId(next.id);
            store.save();
            updateNotification();
            sendBroadcast(new Intent(BROADCAST_UPDATED));
            VietQrParser.openBidv(this, next);
        } else {
            store.setLoopActive(false);
            store.save();
            sendBroadcast(new Intent(BROADCAST_UPDATED));
            Toast.makeText(this, "Đã xử lý xong toàn bộ đơn!", Toast.LENGTH_SHORT).show();
            stopControlAndSelf();
        }
    }

    private void stopControlAndSelf() {
        store.setLoopActive(false);
        sendBroadcast(new Intent(BROADCAST_UPDATED));
        stopForeground(true);
        stopSelf();
    }

    private void vibrate(long ms) {
        try {
            Vibrator vib = (Vibrator) getSystemService(VIBRATOR_SERVICE);
            if (vib == null) return;
            if (Build.VERSION.SDK_INT >= 26) {
                vib.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE));
            } else {
                vib.vibrate(ms);
            }
        } catch (Exception ignored) {}
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
