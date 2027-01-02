#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail

PROJ_DIR="$(cd "$(dirname "$0")" && pwd)"
REPO_DIR="$(cd "${PROJ_DIR}/.." && pwd)"
ANDROID_JAR="${ANDROID_JAR:-${HOME}/android-sdk/android-34.jar}"
ZXING_JAR="${PROJ_DIR}/libs/zxing-core-3.5.3.jar"
BUILD_DIR="${PROJ_DIR}/build"
DIST_DIR="${REPO_DIR}/dist"
OUT_APK="${DIST_DIR}/QR-COD.apk"
KEYSTORE="${PROJ_DIR}/qr-bidv-debug.jks"

echo "1/5: Preparing build dirs..."
rm -rf "${BUILD_DIR}"
mkdir -p "${BUILD_DIR}/gen" "${BUILD_DIR}/classes" "${BUILD_DIR}/dex" "${DIST_DIR}"

echo "2/5: Compiling & linking Android resources (aapt2)..."
aapt2 compile --dir "${PROJ_DIR}/res" -o "${BUILD_DIR}/compiled_res.zip"
aapt2 link \
  -o "${BUILD_DIR}/base.apk" \
  -I "${ANDROID_JAR}" \
  --manifest "${PROJ_DIR}/AndroidManifest.xml" \
  --java "${BUILD_DIR}/gen" \
  --auto-add-overlay \
  "${BUILD_DIR}/compiled_res.zip"

echo "3/5: Compiling Java sources (javac)..."
JAVA_FILES=$(find "${PROJ_DIR}/src" "${BUILD_DIR}/gen" -name '*.java')
javac -encoding UTF-8 --release 8 -cp "${ANDROID_JAR}:${ZXING_JAR}" -d "${BUILD_DIR}/classes" ${JAVA_FILES}

echo "4/5: Converting bytecode to DEX (d8)..."
CLASS_FILES=$(find "${BUILD_DIR}/classes" -name '*.class')
d8 --lib "${ANDROID_JAR}" --min-api 24 --output "${BUILD_DIR}/dex" ${CLASS_FILES} "${ZXING_JAR}"

echo "5/5: Packaging, aligning & signing APK..."
cp "${BUILD_DIR}/base.apk" "${BUILD_DIR}/unsigned.apk"
(cd "${BUILD_DIR}/dex" && zip -q -u "${BUILD_DIR}/unsigned.apk" classes*.dex)

ALIGNED_APK="${BUILD_DIR}/aligned.apk"
python3 - "${BUILD_DIR}/unsigned.apk" "${ALIGNED_APK}" <<'PY'
import sys, zipfile
src, dst = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(src, "r") as zin, zipfile.ZipFile(dst, "w") as zout:
    for info in zin.infolist():
        data = zin.read(info.filename)
        if info.compress_type == zipfile.ZIP_STORED:
            cur = zout.fp.tell()
            fn_bytes = info.filename.encode("utf-8")
            base_off = cur + 30 + len(fn_bytes)
            pad = (4 - (base_off % 4)) % 4
            info.extra = b"\x00" * pad
        else:
            info.extra = b""
        zout.writestr(info, data, compress_type=info.compress_type)
PY

if [ ! -f "${KEYSTORE}" ]; then
  keytool -genkeypair -v \
    -keystore "${KEYSTORE}" \
    -storepass android \
    -alias qrbidv \
    -keypass android \
    -keyalg RSA \
    -keysize 2048 \
    -validity 10000 \
    -dname "CN=QR BIDV, OU=Dev, O=QRCOD, L=HCMC, ST=VN, C=VN" \
    >/dev/null 2>&1
fi

rm -f "${DIST_DIR}/QR-BIDV.apk" "${DIST_DIR}/QR-BIDV.apk.idsig" "${OUT_APK}" "${OUT_APK}.idsig"
apksigner sign \
  --ks "${KEYSTORE}" \
  --ks-pass pass:android \
  --key-pass pass:android \
  --ks-key-alias qrbidv \
  --v1-signing-enabled true \
  --v2-signing-enabled true \
  --v3-signing-enabled true \
  --out "${OUT_APK}" \
  "${ALIGNED_APK}"

apksigner verify --verbose "${OUT_APK}"
ls -lh "${OUT_APK}"
if [ -d "/sdcard/Download" ]; then
  cp -f "${OUT_APK}" /sdcard/Download/QR-COD.apk && echo "COPIED TO: /sdcard/Download/QR-COD.apk" || true
fi
