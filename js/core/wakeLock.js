/* Quản lý Wake Lock — giữ sáng màn hình khi đang chạy vòng lặp */

let wakeLock = null;

export async function syncWakeLock(shouldStayAwake) {
  try {
    if (shouldStayAwake && "wakeLock" in navigator && document.visibilityState === "visible") {
      if (!wakeLock) {
        wakeLock = await navigator.wakeLock.request("screen");
        wakeLock.addEventListener("release", () => {
          wakeLock = null;
        });
      }
    } else if (wakeLock) {
      await wakeLock.release();
      wakeLock = null;
    }
  } catch (_) {}
}
