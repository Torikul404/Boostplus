/* Boostplus Reseller — offline service worker
   অনলাইনে সবসময় নতুন পেজ/ক্যাটালগ আনে ও ক্যাশ হালনাগাদ করে;
   অফলাইনে শেষ ক্যাশ করা পেজ ও সার্ভিস তালিকা দেখায়।
   লগইন/অর্ডার (POST API) কখনো ক্যাশ হয় না — অনলাইন ছাড়া চলবে না। */
const CACHE = 'bp-reseller-v7';
const SHELL = ['/reseller.html', '/reseller'];
const DATA = [1,2,3,4,5,6,7,8].map(i => '/reseller-data-' + i + '.json');

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    // পেজ + পুরো ক্যাটালগ আগেই ক্যাশ: প্রথমবার অনলাইনে খুললেই অফলাইনের জন্য তৈরি
    await Promise.allSettled([...SHELL, ...DATA].map(u =>
      fetch(u, { cache: 'no-cache' }).then(r => { if (r.ok) return c.put(u, r); })
    ));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith('bp-reseller-') && k !== CACHE)
      .map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;              // লগইন/অর্ডার API — সরাসরি নেটওয়ার্ক
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const isShell = url.pathname === '/reseller' || url.pathname === '/reseller.html';
  const isData = /^\/reseller-data-\d+\.json$/.test(url.pathname);
  if (!isShell && !isData) return;               // অন্য পেজ/ফাইলে হাত নয়

  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    try {
      const fresh = await fetch(req, { cache: 'no-cache' });           // অনলাইন: ETag যাচাই — বদলালে নতুন, না বদলালে ক্যাশ (304)
      if (fresh.ok) c.put(isShell ? '/reseller.html' : url.pathname, fresh.clone());
      return fresh;
    } catch (err) {
      const hit = await c.match(isShell ? '/reseller.html' : url.pathname, { ignoreSearch: true })
               || await c.match(req, { ignoreSearch: true });
      if (hit) return hit;
      if (isShell) return new Response(
        '<!DOCTYPE html><html lang="bn"><meta charset="utf-8">' +
        '<meta name="viewport" content="width=device-width,initial-scale=1">' +
        '<body style="font-family:system-ui,sans-serif;padding:24px;text-align:center">' +
        '<h2>ইন্টারনেট সংযোগ নেই</h2><p>প্রথমবার অনলাইনে অ্যাপটি খুলুন, তারপর অফলাইনেও সার্ভিস দেখা যাবে।</p></body></html>',
        { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      throw err;
    }
  })());
});
