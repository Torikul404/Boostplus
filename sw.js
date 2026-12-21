/* boostplus — root service worker (v20261222)
   কাস্টমার সাইটে কিছুই ক্যাশ হয় না: সব সময় নেটওয়ার্ক থেকে নতুন ফাইল আসে।
   পুরনো ক্যাশ মুছে যায়; রিসেলারের অফলাইন ক্যাশ (bp-reseller-*) মোছা হয় না। */
self.addEventListener("install", function () { self.skipWaiting(); });
self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys()
      .then(function (keys) {
        var old = keys.filter(function (k) { return k.indexOf("bp-reseller-") !== 0; });
        return Promise.all(old.map(function (k) { return caches.delete(k); }))
          .then(function () { return old.length > 0; });
      })
      .then(function (had) { return self.clients.claim().then(function () { return had; }); })
      .then(function (had) { return had ? self.clients.matchAll({ type: "window" }) : []; })
      .then(function (list) {
        list.forEach(function (c) {
          try { if (new URL(c.url).pathname.indexOf("/reseller") !== 0) c.navigate(c.url); } catch (err) {}
        });
      })
  );
});
/* fetch হ্যান্ডলার নেই → সব রিকোয়েস্ট সরাসরি নেটওয়ার্কে যায়, পুরনো ক্যাশ দেখায় না */
