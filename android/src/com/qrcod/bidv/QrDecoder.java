package com.qrcod.bidv;

import android.content.ContentResolver;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import com.google.zxing.BarcodeFormat;
import com.google.zxing.BinaryBitmap;
import com.google.zxing.DecodeHintType;
import com.google.zxing.RGBLuminanceSource;
import com.google.zxing.Result;
import com.google.zxing.common.GlobalHistogramBinarizer;
import com.google.zxing.common.HybridBinarizer;
import com.google.zxing.qrcode.QRCodeReader;
import java.io.InputStream;
import java.util.Collections;
import java.util.EnumMap;
import java.util.Map;

public class QrDecoder {
    private static final ThreadLocal<QRCodeReader> READER = new ThreadLocal<QRCodeReader>() {
        @Override
        protected QRCodeReader initialValue() {
            return new QRCodeReader();
        }
    };

    private static final Map<DecodeHintType, Object> HINTS;
    static {
        HINTS = new EnumMap<>(DecodeHintType.class);
        HINTS.put(DecodeHintType.POSSIBLE_FORMATS, Collections.singletonList(BarcodeFormat.QR_CODE));
        HINTS.put(DecodeHintType.TRY_HARDER, Boolean.TRUE);
        HINTS.put(DecodeHintType.CHARACTER_SET, "UTF-8");
    }

    public static String decodeUri(ContentResolver cr, Uri uri) {
        int[] dims = readBounds(cr, uri);
        if (dims == null) return null;
        int origMax = Math.max(dims[0], dims[1]);

        String first = decodeAtMaxDim(cr, uri, 1200, true);
        if (first != null) return first;

        // Retry full higher resolution if original image is large (tiny QR in Zalo screenshot)
        if (origMax > 1400) {
            return decodeAtMaxDim(cr, uri, 1900, false);
        }
        return null;
    }

    private static String decodeAtMaxDim(ContentResolver cr, Uri uri, int maxDim, boolean useFastCrop) {
        Bitmap bmp = null;
        try {
            bmp = loadSampledBitmap(cr, uri, maxDim);
            if (bmp == null) return null;
            int w = bmp.getWidth();
            int h = bmp.getHeight();
            // Fast-path ảnh J&T Express (990x1833): cắt đúng vùng QR nửa trên trước -> cực nhanh!
            if (useFastCrop && h > w * 1.25f) {
                int sx = Math.round(w * 0.05f);
                int sy = Math.round(h * 0.06f);
                int sw = Math.min(w - sx, Math.round(w * 0.90f));
                int sh = Math.min(h - sy, Math.round(h * 0.48f));
                String fast = tryDecodeRegion(bmp, sx, sy, sw, sh);
                if (fast != null) return fast;
            }
            return tryDecodeRegion(bmp, 0, 0, w, h);
        } catch (Throwable ignored) {
            return null;
        } finally {
            if (bmp != null && !bmp.isRecycled()) {
                bmp.recycle();
            }
        }
    }

    private static String tryDecodeRegion(Bitmap bmp, int sx, int sy, int sw, int sh) {
        if (sw <= 16 || sh <= 16) return null;
        int[] pixels = new int[sw * sh];
        bmp.getPixels(pixels, 0, sw, sx, sy, sw, sh);
        RGBLuminanceSource src = new RGBLuminanceSource(sw, sh, pixels);
        QRCodeReader reader = READER.get();

        // 1. HybridBinarizer (nhanh & chính xác cho ảnh chụp màn hình QR)
        try {
            Result res = reader.decode(new BinaryBitmap(new HybridBinarizer(src)), HINTS);
            if (res != null && res.getText() != null && !res.getText().isEmpty()) {
                return res.getText();
            }
        } catch (Exception ignored) {
        } finally {
            reader.reset();
        }

        // 2. GlobalHistogramBinarizer (tốt cho ảnh mờ / nén mạnh)
        try {
            Result res = reader.decode(new BinaryBitmap(new GlobalHistogramBinarizer(src)), HINTS);
            if (res != null && res.getText() != null && !res.getText().isEmpty()) {
                return res.getText();
            }
        } catch (Exception ignored) {
        } finally {
            reader.reset();
        }

        // 3. Inverted luminance (nền tối)
        try {
            Result res = reader.decode(new BinaryBitmap(new HybridBinarizer(src.invert())), HINTS);
            if (res != null && res.getText() != null && !res.getText().isEmpty()) {
                return res.getText();
            }
        } catch (Exception ignored) {
        } finally {
            reader.reset();
        }

        return null;
    }

    private static int[] readBounds(ContentResolver cr, Uri uri) {
        BitmapFactory.Options opts = new BitmapFactory.Options();
        opts.inJustDecodeBounds = true;
        try (InputStream is = cr.openInputStream(uri)) {
            if (is == null) return null;
            BitmapFactory.decodeStream(is, null, opts);
        } catch (Throwable e) {
            return null;
        }
        if (opts.outWidth <= 0 || opts.outHeight <= 0) return null;
        return new int[]{opts.outWidth, opts.outHeight};
    }

    private static Bitmap loadSampledBitmap(ContentResolver cr, Uri uri, int maxDim) {
        int[] dims = readBounds(cr, uri);
        if (dims == null) return null;
        int largest = Math.max(dims[0], dims[1]);

        int sample = 1;
        while (largest / (sample * 2) >= maxDim) {
            sample *= 2;
        }

        BitmapFactory.Options decodeOpts = new BitmapFactory.Options();
        decodeOpts.inSampleSize = sample;
        decodeOpts.inPreferredConfig = Bitmap.Config.ARGB_8888;
        try (InputStream is = cr.openInputStream(uri)) {
            if (is == null) return null;
            return BitmapFactory.decodeStream(is, null, decodeOpts);
        } catch (Throwable e) {
            return null;
        }
    }
}
