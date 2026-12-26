#!/data/data/com.termux/files/usr/bin/bash
# Chạy máy chủ nội bộ cho app QR COD -> BIDV trên Android (Termux)
# Chrome Android cho phép mở camera trên http://127.0.0.1

DIR="$(cd "$(dirname "$0")" && pwd)"
PORT="${1:-8080}"

echo "=========================================="
echo "  QR COD -> BIDV đang chạy tại:"
echo "  http://127.0.0.1:${PORT}"
echo "  (Mở link này bằng Chrome trên điện thoại)"
echo "  Nhấn Ctrl + C để dừng."
echo "=========================================="

cd "$DIR" && python3 -m http.server "$PORT" --bind 127.0.0.1
