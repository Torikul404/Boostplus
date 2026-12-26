/* design/landing.js — R3: ল্যান্ডিং-এর "সম্প্রতি সম্পন্ন অর্ডার" স্ট্রিপ (শুধু গেস্টের জন্য)
   ডেটা: পাবলিক GET <api>?action=done_list (সম্পন্ন-অর্ডার ট্যাবের মতোই; কোড, সার্ভিসের নাম, পরিমাণ, সময় — কোনো ব্যক্তিগত তথ্য নেই)।
   ব্যর্থ হলে বা খালি হলে পুরো স্ট্রিপ লুকানো থাকে। Apps Script বদলাতে হয় না। */
(function () {
  var wrap = document.getElementById('lpDoneWrap'), box = document.getElementById('lpDone');
  if (!wrap || !box) return;
  var MAX = 4;
  // R8: server sends the duration as a (possibly Bangla) string; show it in English without a server change
  function tookEn(s) {
    var bn = '\u09E6\u09E7\u09E8\u09E9\u09EA\u09EB\u09EC\u09ED\u09EE\u09EF';
    return String(s == null ? '' : s)
      .replace(/[\u09E6-\u09EF]/g, function (c) { return String(bn.indexOf(c)); })
      .replace(/\u09B8\u09C7\u0995\u09C7\u09A8\u09CD\u09A1/g, 'sec')
      .replace(/\u09AE\u09BF\u09A8\u09BF\u099F/g, 'min')
      .replace(/\u0998\u09A3\u09CD\u099F\u09BE|\u0998\u09A8\u09CD\u099F\u09BE/g, 'h')
      .replace(/\u09A6\u09BF\u09A8/g, 'd')
      .trim();
  }
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function api() {
    try { return (typeof sheetApi === 'function' ? sheetApi() : '') || window.BOOSTPLUS_SHEET_API || ''; } catch (e) { return ''; }
  }
  function nameOf(x) {
    var nm = x.name || '';
    try {
      var p = (typeof allPackages !== 'undefined' ? allPackages : []).find(function (q) { return String(q.code) === String(x.code); });
      if (p && typeof pbDropdownName === 'function') nm = pbDropdownName(p) || nm;
    } catch (e) {}
    return nm || '—';
  }
  function render(d) {
    var seen = {};
    var items = ((d && d.items) || []).filter(function (x) {
      if (!x || !x.took || seen[String(x.code)]) return false;
      seen[String(x.code)] = true; return true;
    }).slice(0, MAX);
    if (!items.length) return;
    box.innerHTML = items.map(function (x) {
      return '<article class="lp-done-card"><div class="lp-done-top"><span class="lp-done-code">#' + esc(x.code) + '</span><span class="lp-done-badge">✔ Completed</span></div>' +
        '<h4 class="lp-done-name">' + esc(nameOf(x)) + '</h4>' +
        '<div class="lp-done-meta"><span>পরিমাণ <b>' + esc(Number(x.qty).toLocaleString('en-US')) + '</b></span><span>সময় লেগেছে <b>' + esc(tookEn(x.took)) + '</b></span></div></article>';
    }).join('');
    wrap.hidden = false;
  }
  function load() {
    var a = api();
    if (!a) return;
    fetch(a + (a.indexOf('?') >= 0 ? '&' : '?') + 'action=done_list', { method: 'GET', cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (d) { if (d && d.ok) render(d); })
      .catch(function () {});
  }
  var all = document.getElementById('lpDoneAll');
  if (all) all.addEventListener('click', function (e) {
    if (window.PB_nav && PB_nav.go) { e.preventDefault(); PB_nav.go('done'); }
  });
  // app-gate.js পরে body.pb-guest বসায়; একটু অপেক্ষা করে গেস্ট হলে তবেই লোড
  var tries = 0, t = setInterval(function () {
    tries++;
    if (document.body.classList.contains('pb-guest')) { clearInterval(t); load(); }
    else if (tries > 15) clearInterval(t);
  }, 300);
})();

/* প্রথম পেজের সার্চ: জনপ্রিয় দামের কার্ড ছাঁকা */
(function () {
  var form = document.getElementById('lpSearchForm'), input = document.getElementById('lpSearch');
  var cards = Array.prototype.slice.call(document.querySelectorAll('#lpPriceGrid .lp-price'));
  var none = document.getElementById('lpNoPrice');
  if (!form || !input || !cards.length) return;
  function filter(q) {
    q = String(q || '').trim().toLowerCase();
    var shown = 0;
    cards.forEach(function (c) {
      var hit = !q || (c.getAttribute('data-search') || '').toLowerCase().indexOf(q) >= 0 || c.textContent.toLowerCase().indexOf(q) >= 0;
      c.style.display = hit ? '' : 'none';
      if (hit) shown++;
    });
    if (none) none.hidden = shown > 0;
  }
  function toCatalog(q) {
    q = String(q || '').trim(); if (!q) return;
    filter(q);
    var all = document.querySelector('.platform-btn[data-platform="all"]');
    if (all && !all.classList.contains('active')) all.click();
    var si = document.getElementById('searchInput');
    var view = document.getElementById('services-view');
    if (view) view.scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (si) {
      si.value = q;
      si.dispatchEvent(new Event('input', { bubbles: true }));
      setTimeout(function () { try { si.focus({ preventScroll: true }); } catch (e) {} }, 450);
    }
  }
  form.addEventListener('submit', function (e) { e.preventDefault(); toCatalog(input.value); });
  input.addEventListener('input', function () { filter(input.value); });
  Array.prototype.forEach.call(document.querySelectorAll('[data-lp-q]'), function (b) {
    b.addEventListener('click', function () { input.value = b.getAttribute('data-lp-q'); toCatalog(input.value); });
  });
})();

/* জনপ্রিয় সার্ভিসের দাম: হার্ডকোড নয়, লাইভ ক্যাটালগ (allPackages + packageSellPrice) থেকে।
   ক্যাটালগের দাম বদলালে কার্ডও নিজে বদলাবে; সার্ভিস ক্যাটালগে না থাকলে কার্ড লুকিয়ে যাবে। */
(function () {
  var cards = Array.prototype.slice.call(document.querySelectorAll('#lpPriceGrid .lp-price[data-code]'));
  if (!cards.length) return;
  var BN = '০১২৩৪৫৬৭৮৯';
  function bn(v) { return String(v).replace(/[0-9]/g, function (c) { return BN[Number(c)]; }); }
  function fmtPrice(v) {
    var s = (Math.round(v * 100) / 100).toFixed(2);
    if (s.slice(-3) === '.00') s = s.slice(0, -3);
    return '৳' + bn(s);
  }
  function fmtAvg(min) {
    min = Math.round(Number(min) || 0);
    if (!min) return '';
    if (min < 60) return 'গড় সময় ' + bn(min) + ' মিনিট';
    if (min < 1440) {
      var h = Math.floor(min / 60), m = min % 60;
      return 'গড় সময় ' + bn(h) + ' ঘণ্টা' + (m ? ' ' + bn(m) + ' মিনিট' : '');
    }
    var d = Math.floor(min / 1440), hh = Math.round((min % 1440) / 60);
    return 'গড় সময় ' + bn(d) + ' দিন' + (hh ? ' ' + bn(hh) + ' ঘণ্টা' : '');
  }
  function update() {
    var list = (typeof allPackages !== 'undefined' && Array.isArray(allPackages)) ? allPackages : [];
    if (!list.length) return;
    cards.forEach(function (card) {
      var code = card.getAttribute('data-code');
      var pkg = list.find(function (p) { return String(p.code) === String(code); });
      if (!pkg) { card.dataset.lpMissing = '1'; card.style.display = 'none'; return; }
      var price = 0;
      try { price = (typeof packageSellPrice === 'function') ? packageSellPrice(pkg) : getFinalPrice(pkg); } catch (e) {}
      if (!(price > 0)) return;
      if (card.dataset.lpMissing) { delete card.dataset.lpMissing; card.style.display = ''; }
      var val = card.querySelector('.lp-price-val');
      if (val) val.textContent = fmtPrice(price);
      var meta = card.querySelector('.lp-price-meta');
      if (meta) {
        var avg = fmtAvg(window.PB_AVG && window.PB_AVG[String(code)]);
        meta.textContent = (avg ? avg + ' · ' : '') + 'কোড ' + code;
      }
    });
  }
  update();
  setInterval(update, 2000);
})();
