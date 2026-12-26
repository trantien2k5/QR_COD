/* Service Worker tối giản — CHỈ nhận ảnh từ menu Chia sẻ Android (PWA Share Target), không cache rác */

const SHARE_CACHE_NAME = "qr-cod-share-tmp-v1";

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      // Dọn các cache cũ không còn dùng để chống tràn bộ nhớ
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((k) => k !== SHARE_CACHE_NAME && k.startsWith("qr-cod-"))
          .map((k) => caches.delete(k))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);

  // Bắt POST từ Android Share Sheet -> lưu tạm ảnh vào Cache rồi chuyển hướng mở app
  if (
    event.request.method === "POST" &&
    url.searchParams.get("share-target") === "1"
  ) {
    event.respondWith(
      (async () => {
        try {
          const formData = await event.request.formData();
          const files = formData.getAll("images");
          const cache = await caches.open(SHARE_CACHE_NAME);

          // Xóa file cũ trước khi lưu batch mới (chống tích tụ rác)
          const oldKeys = await cache.keys();
          await Promise.all(oldKeys.map((req) => cache.delete(req)));

          let idx = 0;
          for (const file of files) {
            if (!file || typeof file.arrayBuffer !== "function") continue;
            const safeName = encodeURIComponent(file.name || `shared_${Date.now()}_${idx}.jpg`);
            const req = new Request(`./__shared_image__/${idx}_${safeName}`);
            const resp = new Response(file, {
              headers: {
                "Content-Type": file.type || "image/jpeg",
                "X-File-Name": safeName,
                "X-File-Size": String(file.size || 0),
              },
            });
            await cache.put(req, resp);
            idx++;
          }
          return Response.redirect(`./index.html?shared=${idx}`, 303);
        } catch (_) {
          return Response.redirect("./index.html?shared=0", 303);
        }
      })()
    );
  }
});
