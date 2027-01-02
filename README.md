# QR COD — Thanh Toán VietQR Đa Ngân Hàng

Ứng dụng web tĩnh (PWA) và app Android native (`APK`) phong cách **iOS 18** giúp gom mã VietQR nộp tiền COD từ ảnh chụp màn hình (J&T Express, Zalo…), chống trùng lặp, mở thẳng app ngân hàng theo chuẩn VietQR, và đối soát cuối ca.

**Hoạt động độc lập 100%** — không cần backend, không cần máy tính chạy server, dữ liệu lưu cục bộ trên máy.

---

## Link Deploy & Tải APK Android

- **Web App (GitHub Pages):**  
  https://trantien2k5.github.io/QR_COD/
- **Tải APK Android (v6.0):**  
  [Tải QR-COD.apk](./dist/QR-COD.apk) *(hoặc bấm nút **APK** trực tiếp ngay trên góc phải ứng dụng web)*

---

## Tính năng chính

- **Chuyển đổi đầy đủ 34 app ngân hàng VietQR:**
  - **5 ngân hàng tự điền thông tin (autofill):** **BIDV**, **MB Bank**, **VietinBank**, **ACB**, **OCB**.
  - **29 app ngân hàng mở qua deeplink VietQR:** VCB, Techcombank, VPBank, TPBank, Agribank, HDBank, SHB, VIB, LPBank, SeABank, SCB, CAKE, Timo, Eximbank, NamABank, ABBank, Co-opBank, PVcomBank, Shinhan, Woori, KienlongBank, BaoVietBank, VietABank, NCB, ACB Biz, MBV, PublicBank, SaigonBank, CIMB.
  - Có **hộp thoại tìm kiếm & đổi ngân hàng nhanh** ngay trên thanh tiêu đề, trong màn xác nhận vòng lặp, và trong Cài đặt.
  - Giao diện Hero tự đổi màu theo ngân hàng đang chọn.
- **Nạp ảnh QR nhanh (không cần camera):**
  - **Chọn thư mục ảnh** (hoặc kéo thả cả thư mục trên máy tính).
  - **Nhớ thư mục 1 chạm** (`showDirectoryPicker`) — các ca sau bấm 1 nút để tự quét lại ảnh mới.
  - **Chia sẻ trực tiếp từ Thư viện / Zalo / J&T** vào app trên Android (PWA `share_target` & Android `SEND`/`SEND_MULTIPLE`).
  - **Dán trực tiếp ảnh từ clipboard (`Ctrl+V`)** hoặc dán chuỗi VietQR.
- **Chống trùng 2 lớp & Tối ưu 120Hz:**
  - Bỏ qua tức thì file đã nạp và so khớp mã QR `O(1)`.
  - Web: native `BarcodeDetector` + fallback **Web Worker `jsQR`**, lưu **IndexedDB** theo lô.
  - Android APK: **ZXing** native đa luồng + **Handoff WebView** gọn + **Foreground Notification** điều khiển nhanh (`✓ Xong → Kế`, `Lỗi`, `Mở lại`).
- **Tải APK trực tiếp trên Web:**
  - Nút **APK** ngay trên thanh tiêu đề và mục **Ứng dụng Android → Tải file APK về máy** trong Cài đặt.
- **Quản lý & Đối soát:**
  - Giao diện **Sáng / Tối (OLED) / Tự động**.
  - **Xóa từng bill** (có Hoàn tác) hoặc xóa theo nhóm.
  - **Xuất CSV** (đơn hàng & nhật ký), **Sao lưu / Khôi phục JSON**.
  - **Xem chi tiết & Dọn tối ưu bộ nhớ**.

---

## Cấu trúc thư mục

```text
QR_COD/
├── index.html                  # Khung app web đơn màn hình & Modal Sheets
├── manifest.json               # PWA manifest + share_target
├── sw.js                       # Service Worker nhận ảnh chia sẻ Android
├── run.sh                      # Script chạy local (Linux/macOS/Termux)
├── .nojekyll                   # Tắt Jekyll trên GitHub Pages
├── .github/workflows/pages.yml # Tự động deploy GitHub Pages
├── assets/icons/icon.svg       # Icon ứng dụng
├── css/                        # Design system iOS 18
├── js/                         # Logic web (config, core, domain, ui)
├── android/                    # Mã nguồn app Android native (Java + ZXing)
│   └── build_apk.sh            # Script build ra dist/QR-COD.apk
└── dist/
    └── QR-COD.apk              # File cài đặt Android phát hành kèm web
```

---

## Build APK Android (tùy chọn)

Cần `aapt2`, `javac`, `d8`, `apksigner`, `python3` và `~/android-sdk/android-34.jar`:

```bash
bash android/build_apk.sh
```

File đầu ra sẽ nằm tại `dist/QR-COD.apk`.

---

## Chạy thử Web trên máy tính (tùy chọn)

```bash
python3 -m http.server 8080 --bind 0.0.0.0
```

Sau đó mở `http://localhost:8080` (hoặc `http://<IP-LAN>:8080` trên điện thoại cùng Wi-Fi).

---

## Lưu ý bảo mật

- App **không lưu mật khẩu / OTP** và **không cầm tiền** — mọi xác nhận chuyển khoản đều diễn ra trực tiếp trong app ngân hàng thật.
- Trước khi bấm xác nhận chuyển trong app ngân hàng, luôn kiểm tra lại **tên người nhận và số tiền**.
- File `.gitignore` đã tự chặn ảnh QR (`*.jpg`, `*.png` ngoài `android/res/`), file `.csv`, sao lưu JSON và keystore ký APK (`*.jks`, `*.keystore`).
