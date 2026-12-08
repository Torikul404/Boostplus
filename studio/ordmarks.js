/* সার্ভিস-কার্ডে খারাপ রিপোর্টের চিহ্ন — প্রভাইডারের নির্দিষ্ট সার্ভিসের কার্ডে (প্রভাইডার|আইডি মিলিয়ে)।
   🧪🔴 = টেস্ট অর্ডারে রিপোর্ট খারাপ · 🛒🔴 = সাইটের অর্ডারে রিপোর্ট খারাপ (আলাদা রং, আলাদা সংখ্যা)।
   ব্যাকএন্ড: PtOrdBook.gs (svc_ordmarks)। app.js-এ কার্ড বদলাতে হয়নি — কার্ডে থাকা data-tk দেখে নিজে বসায়। */
(function () {
  'use strict';
  var MK = null, at = 0, busy = false, off = false, tm = 0, fails = 0;
  function bd(s) { return String(s).replace(/\d/g, function (d) { return '০১২৩৪৫৬৭৮৯'[d]; }); }
  function esc(s) { var C = window.StudioCTX; return C ? C.esc(s) : String(s); }
  function when(ms) { if (!ms) return '—'; var d = new Date(+ms), p = function (n) { return ('0' + n).slice(-2); }; return bd(p(d.getDate()) + '/' + p(d.getMonth() + 1) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes())); }
  function css() {
    if (document.getElementById('omkCss')) return;
    var s = document.createElement('style'); s.id = 'omkCss';
    s.textContent = '.ordmk{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0 2px}' +
      '.omk{min-height:36px;padding:0 12px;border-radius:18px;border:1px solid var(--er);background:transparent;color:var(--er);font:inherit;font-size:13px;font-weight:600;cursor:pointer}' +
      '.omk.s{border-color:var(--wa);color:var(--wa)}.omkd .omr{padding:8px 0;border-top:1px solid var(--bd);font-size:14px;word-break:break-word}.omkd .omr:first-of-type{border-top:0}';
    document.head.appendChild(s);
  }
  function badges(k) {
    var m = MK && MK[k]; if (!m) return '';
    var h = '';
    if (m.t && m.t.n) h += '<button type="button" class="omk t" data-omk="' + esc(k) + '" data-g="t" aria-label="টেস্টে খারাপ রিপোর্ট দেখুন">🧪🔴 টেস্টে খারাপ · ' + bd(m.t.n) + '</button>';
    if (m.s && m.s.n) h += '<button type="button" class="omk s" data-omk="' + esc(k) + '" data-g="s" aria-label="সাইটে খারাপ রিপোর্ট দেখুন">🛒🔴 সাইটে খারাপ · ' + bd(m.s.n) + '</button>';
    return h;
  }
  function decorate() {
    if (!MK) return;
    document.querySelectorAll('[data-tk]').forEach(function (el) {
      var card = el.closest('.card'); if (!card) return;
      var k = el.getAttribute('data-tk'); if (!k || card.dataset.omkK === k + '|' + at) return;
      card.dataset.omkK = k + '|' + at;
      var old = card.querySelector(':scope .ordmk'); if (old) old.remove();
      var h = badges(k); if (!h) return;
      var box = document.createElement('div'); box.className = 'ordmk'; box.innerHTML = h;
      var meta = card.querySelector('.sv-meta'); if (meta && meta.parentNode) meta.parentNode.insertBefore(box, meta.nextSibling); else card.appendChild(box);
    });
  }
  async function load(force) {
    var C = window.StudioCTX; if (!C || off || busy) return;
    if (!force && MK && Date.now() - at < 90000) { decorate(); return; }
    busy = true;
    try { var d = await C.api('svc_ordmarks', {}); MK = d.marks || {}; at = Date.now(); fails = 0; decorate(); }
    catch (e) { fails++; if ((e && e.code === 'unknown_action') || fails >= 3) off = true; }
    finally { busy = false; }
  }
  function dlg(k, g) {
    var m = MK && MK[k] && MK[k][g]; if (!m) return;
    var d = document.getElementById('omkD'); if (!d) { d = document.createElement('dialog'); d.id = 'omkD'; d.className = 'svd omkd'; d.setAttribute('aria-labelledby', 'omkT'); document.body.appendChild(d); }
    var p = k.split('|'), isT = g === 't';
    d.innerHTML = '<h3 id="omkT" style="margin:0 0 4px">' + (isT ? '🧪🔴 টেস্টে রিপোর্ট খারাপ' : '🛒🔴 সাইটে রিপোর্ট খারাপ') + '</h3><div class="sub">' + esc(p[0]) + ' · #' + esc(p[1]) + ' — ' + bd(m.n) + 'টি অর্ডার' + (m.n > m.items.length ? ' (শেষ ' + bd(m.items.length) + 'টি নিচে)' : '') + '</div>' +
      m.items.map(function (x) { return '<div class="omr"><b>' + when(x.at) + '</b> · অর্ডার #' + esc(x.order) + (x.site_order ? ' (সাইট #' + esc(x.site_order) + ')' : '') + ' · ' + esc(x.status || '—') + (x.start !== '' && x.start != null ? ' · শুরু ' + bd(x.start) : '') + (x.note ? '<div class="sub">📝 ' + esc(x.note) + '</div>' : '') + '</div>'; }).join('') +
      '<div class="acts"><button type="button" class="sm" id="omkB">অর্ডার খাতা খুলুন</button><button type="button" class="btn" id="omkX">বন্ধ</button></div>';
    d.querySelector('#omkX').onclick = function () { d.close(); };
    d.querySelector('#omkB').onclick = function () { d.close(); location.hash = 'ord'; };
    d.showModal();
  }
  function kick() { clearTimeout(tm); tm = setTimeout(function () { load(false); }, 250); }
  function init() {
    css();
    document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-omk]'); if (b) { e.preventDefault(); e.stopPropagation(); dlg(b.dataset.omk, b.dataset.g); } }, true);
    new MutationObserver(function () { if (document.querySelector('[data-tk]')) kick(); }).observe(document.body, { childList: true, subtree: true });
    window.addEventListener('hashchange', kick);
  }
  window.StudioOMK = { dirty: function () { at = 0; load(true); } };
  if (document.body) init(); else document.addEventListener('DOMContentLoaded', init);
})();
