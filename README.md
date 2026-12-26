# QR COD → BIDV (Đa Ngân Hàng)

Ứng dụng web tĩnh (PWA) phong cách **iOS 18** giúp gom mã VietQR nộp tiền COD từ ảnh chụp màn hình (J&T Express…), chống trùng lặp, mở thẳng app ngân hàng điền sẵn thông tin, và đối soát cuối ca.

**Hoạt động độc lập 100%** trên trình duyệt — không cần backend, không cần máy tính chạy server, dữ liệu lưu cục bộ bằng **IndexedDB**.

---

## Link Deploy (GitHub Pages)

- **Link dự kiến sau khi đẩy repo tên `QR_COD`:**  
  https://trantien2k5.github.io/QR_COD/

> *(Nếu bạn đặt tên repo GitHub khác `QR_COD`, hãy thay `QR_COD` trong đường dẫn trên bằng tên repo của bạn.)*

### Cách deploy lên GitHub Pages (1 phút)

1. Tạo một repository mới trên GitHub tên **`QR_COD`** (để **Public** nếu dùng gói miễn phí).
2. Chạy 2 lệnh sau tại thư mục dự án:

```powershell
git remote add origin https://github.com/trantien2k5/QR_COD.git
git push -u origin main
```

3. Trên GitHub vào **Settings → Pages → Build and deployment → Source**, chọn **GitHub Actions**.  
   Workflow có sẵn trong [`.github/workflows/pages.yml`](./.github/workflows/pages.yml) sẽ tự động build & deploy mỗi khi bạn `git push`.

> **Mẹo dùng trên điện thoại:** Mở link HTTPS trên Chrome (Android) hoặc Safari (iOS) → chọn **Thêm vào màn hình chính** để cài như app riêng. Trên Android sẽ dùng được thêm tính năng **Chia sẻ trực tiếp ảnh từ Thư viện → QR COD**.

---

## Tính năng chính

- **Nạp ảnh QR nhanh (không cần camera):**
  - **Chọn thư mục ảnh** (hoặc kéo thả cả thư mục trên máy tính).
  - **Nhớ thư mục 1 chạm** (`showDirectoryPicker`) — các ca sau bấm 1 nút để tự quét lại ảnh mới.
  - **Chia sẻ trực tiếp từ Thư viện / J&T** vào app trên Android (PWA `share_target` qua `sw.js`).
  - **Dán trực tiếp ảnh từ clipboard (`Ctrl+V`)** hoặc dán chuỗi VietQR.
- **Chống trùng 2 lớp & Tối ưu 120Hz:**
  - Bỏ qua tức thì file đã nạp và so khớp mã QR `O(1)` (không tạo bill trùng).
  - Giải mã bằng native `BarcodeDetector` + fallback **Web Worker `jsQR`** (zero-copy, không giật luồng giao diện).
  - Ghi **IndexedDB** theo lô, `content-visibility: auto`, phân trang 80 bill/lần.
- **Thanh toán đa ngân hàng (30 app chuẩn VietQR):**
  - Tự điền thông tin (autofill): **BIDV**, **MB**, **VietinBank**, **ACB**, **OCB**.
  - Hỗ trợ thêm 25 ngân hàng khác (VCB, TCB, VPBank, TPBank, Agribank, HDBank, SHB, VIB…).
  - Tùy chọn **Tự mở app ngân hàng** ngay trên nút `Đã chuyển` (tick = mở luôn đơn kế; bỏ tick = xem đơn kế trước rồi bấm `Mở <Ngân hàng>`).
  - Nút **Lỗi / Bỏ qua** có xác nhận nhanh không bắt buộc chọn lý do.
- **Quản lý & Đối soát:**
  - Giao diện **Sáng / Tối (OLED) / Tự động** chuẩn iOS 18, chống bôi đen nhầm khi thao tác nhanh.
  - **Xóa từng bill** (có Hoàn tác 5 giây) hoặc xóa theo nhóm.
  - **Đồng bộ đa tab** (`BroadcastChannel` + reload IndexedDB khi quay lại tab).
  - **Báo cáo đối soát** với biểu đồ vòng SVG, danh sách đơn lỗi & ảnh đọc lỗi.
  - **Xuất CSV** (đơn hàng & nhật ký), **Sao lưu / Khôi phục JSON**.
  - **Xem chi tiết bộ nhớ đang lưu gì** và nút **Dọn tối ưu bộ nhớ** chống tràn (tự cắt log > 5.000 dòng, tự xóa cache chia sẻ tạm).

---

## Cấu trúc thư mục

```text
QR_COD/
├── index.html                  # Khung app iOS, Tab Bar & Modal Sheets
├── manifest.json               # PWA manifest + share_target
├── sw.js                       # Service Worker nhận ảnh chia sẻ Android
├── run.sh                      # Script chạy local (Linux/macOS/Termux)
├── .nojekyll                   # Tắt Jekyll trên GitHub Pages
├── .github/workflows/pages.yml # Tự động deploy GitHub Pages
├── assets/icons/icon.svg       # Icon ứng dụng
├── css/                        # Design system iOS 18 (tokens, base, layout, components, sheets, views)
└── js/
    ├── app.js                  # Entry point & điều phối luồng chính
    ├── config/constants.js     # Danh sách 30 app ngân hàng & hằng số
    ├── core/                   # db.js (IndexedDB), state.js, utils.js, wakeLock.js
    ├── domain/                 # vietqr.js, qrDecoder.js, qrWorker.js, exporter.js
    └── ui/                     # icons.js, toast.js, sheets.js, render*.js
```

---

## Chạy thử trên máy tính (tùy chọn)

Không cần cài đặt thư viện hay build step:

```powershell
python -m http.server 8080 --bind 0.0.0.0
```

Sau đó mở `http://localhost:8080` (hoặc `http://<IP-LAN>:8080` trên điện thoại cùng Wi-Fi).

---

## Lưu ý bảo mật

- App **không lưu mật khẩu / OTP** và **không cầm tiền** — mọi xác nhận chuyển khoản đều diễn ra trực tiếp trong app ngân hàng thật.
- Trước khi bấm xác nhận chuyển trong app ngân hàng, luôn kiểm tra lại **tên người nhận và số tiền**.
- File `.gitignore` đã tự chặn ảnh QR (`*.jpg`, `*.png`, `*.webp`…), file `.csv` và file sao lưu `qr-cod-backup-*.json` để tránh lộ dữ liệu thật lên Git.
