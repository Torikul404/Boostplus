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
        '<div class="lp-done-meta"><span class="lp-done-fact"><span>পরিমাণ</span> <b>' + esc(Number(x.qty).toLocaleString('en-US')) + '</b></span><span class="lp-done-fact"><span>সময় লেগেছে</span> <b>' + esc(tookEn(x.took)) + '</b></span></div></article>';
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

/* প্রথম পেজের সার্চ: পুরো লাইভ ক্যাটালগে খোঁজে।
   ক্যাটালগ ও service_meta-র দাম ready না হলে ভুল "পাওয়া যায়নি" বা পুরোনো দাম
   দেখানো হয় না; loading দেখিয়ে ready হলেই একই লেখা আবার খোঁজা হয়। */
(function () {
  var form = document.getElementById('lpSearchForm'), input = document.getElementById('lpSearch');
  var grid = document.getElementById('lpPriceGrid');
  var cards = Array.prototype.slice.call(document.querySelectorAll('#lpPriceGrid .lp-price'));
  var none = document.getElementById('lpNoPrice');
  if (!form || !input || !grid || !cards.length) return;

  var readyTimer = null;
  var waitStartedAt = 0;
  var waitingFor = '';
  var BN_DIGITS = '০১২৩৪৫৬৭৮৯';
  var ALIASES = {
    'ভিউ': 'view', 'ভিউস': 'views', 'ফলোয়ার': 'follower', 'ফলোয়ার্স': 'followers',
    'সাবস্ক্রাইবার': 'subscriber', 'সাবস্ক্রাইবার্স': 'subscribers', 'লাইক': 'like',
    'কমেন্ট': 'comment', 'শেয়ার': 'share', 'মেম্বার': 'member', 'লাইভ': 'live',
    'বাংলাদেশি': 'bangladeshi', 'বাংলাদেশী': 'bangladeshi', 'বাংলাদেশ': 'bangladesh',
    'গ্লোবাল': 'global', 'রিলস': 'reels', 'ভিডিও': 'video'
  };

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function decode(v) {
    var s = String(v == null ? '' : v);
    if (s.indexOf('&') < 0) return s;
    var ta = document.createElement('textarea');
    ta.innerHTML = s;
    return ta.value;
  }
  function normalize(v) {
    return String(v == null ? '' : v)
      .normalize('NFKC')
      .replace(/[০-৯]/g, function (c) { return String(BN_DIGITS.indexOf(c)); })
      .toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC')
      .replace(/[^a-z0-9\u0980-\u09ff]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }
  function queryWords(q) {
    return normalize(q).split(' ').filter(Boolean).map(function (w) { return ALIASES[w] || w; });
  }
  function catalogList() {
    try { return (typeof allPackages !== 'undefined' && Array.isArray(allPackages)) ? allPackages : []; }
    catch (e) { return []; }
  }
  function catalogState() {
    try { return (typeof catalogLoadState !== 'undefined') ? catalogLoadState : 'loading'; }
    catch (e) { return 'loading'; }
  }
  function priceReady() { return window.PB_META_OK === true; }
  function catalogReady() {
    return catalogState() === 'full' && catalogList().length > 0 && priceReady();
  }
  function catalogUsableAfterWait() {
    return catalogState() === 'full' && catalogList().length > 0 &&
      waitStartedAt && Date.now() - waitStartedAt >= 6000;
  }
  function requestCatalog() {
    try {
      if (catalogState() !== 'full' && typeof ensureFullCatalog === 'function') ensureFullCatalog();
      else if (!priceReady() && typeof window.pbMetaCheckNow === 'function') window.pbMetaCheckNow();
    } catch (e) {}
  }
  function clearResults() {
    Array.prototype.forEach.call(grid.querySelectorAll('.lp-search-result'), function (el) { el.remove(); });
  }
  function showPopular() {
    clearResults();
    cards.forEach(function (c) { c.style.display = c.dataset.lpMissing ? 'none' : ''; });
    if (none) none.hidden = true;
  }
  function showStatus(text) {
    clearResults();
    cards.forEach(function (c) { c.style.display = 'none'; });
    if (none) {
      none.textContent = text;
      none.hidden = false;
    }
  }
  function stopWaiting() {
    if (readyTimer) clearTimeout(readyTimer);
    readyTimer = null;
    waitingFor = '';
    waitStartedAt = 0;
  }
  function scheduleReadyCheck(q) {
    if (readyTimer) clearTimeout(readyTimer);
    readyTimer = setTimeout(function () {
      readyTimer = null;
      if (String(input.value || '').trim() === q) filter(q);
    }, 250);
  }
  function priceOf(pkg) {
    try {
      var v = (typeof packageSellPrice === 'function') ? packageSellPrice(pkg) : getFinalPrice(pkg);
      return Number(v) || 0;
    } catch (e) { return 0; }
  }
  function fmtPrice(v) {
    var s = (Math.round(v * 100) / 100).toFixed(2);
    if (s.slice(-3) === '.00') s = s.slice(0, -3);
    return '৳' + s;
  }
  function platformName(v) {
    var names = { facebook: 'Facebook', instagram: 'Instagram', youtube: 'YouTube', tiktok: 'TikTok', telegram: 'Telegram', whatsapp: 'WhatsApp', twitter: 'X' };
    return names[String(v || '').toLowerCase()] || String(v || '');
  }
  function searchCatalog(q) {
    var words = queryWords(q);
    var exact = normalize(q);
    return catalogList().map(function (pkg) {
      var code = normalize(pkg && pkg.code);
      var haystack = normalize([
        pkg && pkg.code, decode(pkg && pkg.name), pkg && pkg.category, pkg && pkg.platform
      ].join(' '));
      var hit = words.length && words.every(function (w) { return haystack.indexOf(w) >= 0; });
      if (!hit) return null;
      var rank = 0;
      if (code === exact) rank += 1000;
      else if (code.indexOf(exact) === 0) rank += 700;
      else if (code.indexOf(exact) >= 0) rank += 500;
      if (normalize(decode(pkg.name)).indexOf(words.join(' ')) === 0) rank += 200;
      if (pkg.popular) rank += 20;
      return { pkg: pkg, rank: rank, price: priceOf(pkg) };
    }).filter(Boolean).sort(function (a, b) {
      return b.rank - a.rank || a.price - b.price;
    }).slice(0, 6);
  }
  function renderResults(q) {
    var results = searchCatalog(q);
    clearResults();
    cards.forEach(function (c) { c.style.display = 'none'; });
    if (!results.length) {
      showStatus('এই নামে কোনো সার্ভিস পাওয়া যায়নি। অন্য নাম বা কোড দিয়ে খুঁজে দেখুন।');
      return;
    }
    if (none) none.hidden = true;
    results.forEach(function (r) {
      var pkg = r.pkg;
      var card = document.createElement('article');
      card.className = 'lp-price lp-search-result';
      card.setAttribute('data-code', String(pkg.code));
      card.setAttribute('tabindex', '0');
      card.setAttribute('role', 'button');
      card.setAttribute('aria-label', decode(pkg.name) + ', কোড ' + pkg.code);
      card.innerHTML =
        '<b>' + esc(decode(pkg.name)) + '</b>' +
        '<span>' + esc(platformName(pkg.platform)) + (pkg.category ? ' · ' + esc(pkg.category) : '') + '</span>' +
        '<strong class="lp-price-val">' + esc(fmtPrice(r.price)) + '</strong>' +
        '<small class="lp-price-meta">প্রতি ১০০০ · কোড ' + esc(pkg.code) + '</small>';
      function choose() {
        if (typeof pickSearchResult === 'function') pickSearchResult(pkg.code);
        else toCatalog(String(pkg.code));
      }
      card.addEventListener('click', choose);
      card.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(); }
      });
      grid.appendChild(card);
    });
  }
  function filter(raw) {
    var q = String(raw || '').trim();
    if (!q) {
      stopWaiting();
      showPopular();
      return;
    }
    if (waitingFor !== q) {
      waitingFor = q;
      waitStartedAt = Date.now();
    }
    if (catalogState() === 'error') {
      showStatus('সার্ভিসের তালিকা লোড হয়নি। একটু পরে আবার চেষ্টা করুন।');
      return;
    }
    if (!catalogReady() && !catalogUsableAfterWait()) {
      requestCatalog();
      showStatus('সার্ভিসের তালিকা লোড হচ্ছে, একটু অপেক্ষা করুন।');
      scheduleReadyCheck(q);
      return;
    }
    renderResults(q);
    if (!priceReady()) scheduleReadyCheck(q);
    else stopWaiting();
  }
  function catalogQuery(q) {
    return queryWords(q).join(' ') || q;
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
      si.value = catalogQuery(q);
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
