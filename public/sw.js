// ADApolis service worker. It exists so browsers treat the site as installable.
// It caches nothing: every request goes to the network, so scores are never stale.
// Only when a page load fails outright (no connection) does it show a small offline note.

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

const OFFLINE_HTML = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>ADApolis — offline</title>
<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;
background:#0b1020;color:#e2e8f0;font:16px/1.5 system-ui,sans-serif;text-align:center;padding:24px}
button{margin-top:16px;padding:12px 20px;border:0;border-radius:10px;background:#7c3aed;color:#fff;font-weight:600}</style>
</head><body><div><img src="/icons/icon-192.png" width="96" height="96" alt="">
<h1 style="font-size:20px">You're offline</h1><p>ADApolis needs a connection for live DRep scores.</p>
<button onclick="location.reload()">Try again</button></div></body></html>`;

self.addEventListener('fetch', (event) => {
  // Only page loads. API responses (image downloads, exports) go straight to the network untouched.
  if (event.request.mode !== 'navigate' || new URL(event.request.url).pathname.startsWith('/api/')) return;
  event.respondWith(
    fetch(event.request).catch(
      () => new Response(OFFLINE_HTML, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }),
    ),
  );
});
