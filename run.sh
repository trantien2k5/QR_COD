#!/usr/bin/env bash
# Chạy máy chủ nội bộ cho app QR COD -> BIDV (hỗ trợ cả PC và mobile qua LAN)

DIR="$(cd "$(dirname "$0")" && pwd)"
PORT="${1:-8080}"
HOST="${2:-0.0.0.0}"

echo "=========================================="
echo "  QR COD -> BIDV đang chạy tại:"
echo "  Local:  http://127.0.0.1:${PORT}"
echo "  Bind:   http://${HOST}:${PORT}"
echo "  Nhấn Ctrl + C để dừng."
echo "=========================================="

cd "$DIR" && python3 -m http.server "$PORT" --bind "$HOST"
