/* Network-only PWA worker: never cache authenticated pages, API responses,
 * customer records, GPS locations or financial data on the device. */
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) =>
  event.waitUntil(self.clients.claim()),
)
self.addEventListener('fetch', (event) => {
  const request = event.request
  if (
    request.method !== 'GET' ||
    request.mode !== 'navigate' ||
    new URL(request.url).origin !== self.location.origin
  )
    return
  event.respondWith(
    fetch(request).catch(
      () =>
        new Response(
          `<!doctype html><html lang="en-GB"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>WhitfieldOS · Offline</title><body style="font:16px system-ui;background:#f2f4f4;color:#26343a;padding:32px"><h1>You're offline</h1><p>Reconnect to securely access WhitfieldOS. Live business records are not stored offline.</p><a href="/" style="color:#245c87">Try again</a></body></html>`,
          {
            status: 503,
            headers: {
              'Content-Type': 'text/html; charset=utf-8',
              'Cache-Control': 'no-store',
            },
          },
        ),
    ),
  )
})
