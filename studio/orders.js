/* অর্ডার খাতা — টেস্ট অর্ডার + সাইটের অর্ডারের লিংক, শুরু কাউন্ট, ছোট নোট (ড্রপ/রিপোর্ট)।
   ব্যাকএন্ড: PtOrdBook.gs (svc_ordbook / svc_ordnote)। app.js থেকে window.StudioORD.mount(ctx)। */
(function () {
  'use strict';
  var C = null, box = null, tok = 0, ST = { kind: '', prov: '', q: '', note: false, bad: false };
  var ROWS = [], TOTAL = 0, COUNTS = { test: 0, site: 0, noted: 0, bad: 0 }, PROVS = [], EDIT = {}, OPEN = {}, synced = false, busy = false, qT = 0;
  var esc = function (s) { return C.esc(s); };
  function bd(s) { return String(s).replace(/\d/g, function (d) { return '০১২৩৪৫৬৭৮৯'[d]; }); }
  function num(n) { return bd((+n || 0).toLocaleString('en-US')); }
  function p2(n) { return ('0' + n).slice(-2); }
  function when(ms) { if (!ms) return '—'; var d = new Date(+ms); return bd(p2(d.getDate()) + '/' + p2(d.getMonth() + 1) + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes())); }
  function stl(s) {
    s = String(s || '').toLowerCase();
    if (/complet/.test(s)) return ['✅ সম্পন্ন', 'ok'];
    if (/partial/.test(s)) return ['🟡 পার্শিয়াল', 'wa'];
    if (/cancel|refund|fail/.test(s)) return ['🚫 ক্যান্সেল', 'er'];
    return [s ? '⏳ চলছে' : '⏳ অপেক্ষা', 'mu'];
  }
  function short(t) { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length > 70 ? t.slice(0, 68) + '…' : t; }
  function fail(e) {
    if (C.authFail && C.authFail(e)) return '';
    var m = (e && e.message) || 'কাজ হয়নি';
    if (e && e.code === 'unknown_action') m = 'সার্ভারে নতুন ব্যাকএন্ড নেই — Apps Script-এ PtOrdBook.gs যোগ করে নতুন ভার্সন ডেপ্লয় করুন';
    C.toast(m.length > 160 ? m.slice(0, 158) + '…' : m); return m;
  }
  function css() {
    if (document.getElementById('ordCss')) return;
    var s = document.createElement('style'); s.id = 'ordCss';
    s.textContent = '.ob{display:flex;flex-direction:column;gap:8px;margin-bottom:12px}' +
      '.ob .obh{display:flex;flex-wrap:wrap;align-items:center;gap:6px}.ob .obs{margin-left:auto;font-size:13px;font-weight:600}' +
      '.ob .obs.ok{color:var(--ok)}.ob .obs.wa{color:var(--wa)}.ob .obs.er{color:var(--er)}.ob .obs.mu{color:var(--mu)}' +
      '.ob .obn{font-weight:600;word-break:break-word}' +
      '.ob .obl{display:flex;gap:8px;align-items:center}.ob .obl a,.ob .obl span.lk{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--lk);font-size:14px}' +
      '.ob .obl span.lk{color:var(--mu)}.ob .obc{min-height:44px;min-width:44px;padding:0 10px;border:1px solid var(--bd);border-radius:12px;background:transparent;color:var(--lk);cursor:pointer}' +
      '.ob .obg{display:grid;grid-template-columns:1fr 1fr;gap:6px 12px}.ob .obg div{font-size:13px;color:var(--mu)}.ob .obg b{display:block;color:var(--tx);font-size:15px}' +
      '.ob .obg .big b{font-size:18px;color:var(--pr)}' +
      '.ob .obi{display:flex;gap:8px}.ob .obi input{flex:1;min-width:0;min-height:44px;padding:0 12px;border:1px solid var(--bd);border-radius:12px;background:var(--fd);color:var(--tx)}' +
      '.ob .obp{display:flex;gap:8px;align-items:flex-start;padding:8px 10px;border-radius:10px;background:var(--soft);font-size:14px;cursor:pointer;word-break:break-word}' +
      '.ob .obp span{flex:1}.ob .obp small{color:var(--mu);display:block}.ob .obe{min-height:44px;min-width:44px;border:0;background:transparent;cursor:pointer;font-size:16px}' +
      '.ob.obbad{border-color:var(--er)}.ob .obk{border-color:var(--er);color:var(--er);font-weight:600}.ob .obk.site{border-color:var(--wa);color:var(--wa)}' +
      '.ob .obb{min-height:44px;border:1px solid var(--bd);border-radius:12px;background:transparent;color:var(--mu);cursor:pointer;font:inherit}.ob .obb[aria-pressed=true]{border-color:var(--er);color:var(--er);font-weight:600}' +
      '.obbar{display:flex;gap:8px;overflow-x:auto;padding:2px 0 10px}.obq{width:100%;min-height:44px;padding:0 14px;border:1px solid var(--bd);border-radius:22px;background:var(--cd);color:var(--tx);margin-bottom:8px}' +
      '.obsel{min-height:44px;border:1px solid var(--bd);border-radius:22px;background:var(--cd);color:var(--tx);padding:0 12px}';
    document.head.appendChild(s);
  }
  function mount(ctx) {
    C = ctx; tok++; css(); synced = false; ROWS = []; EDIT = {}; OPEN = {};
    var t = document.getElementById('title'), b = document.getElementById('back'); if (t) t.textContent = 'অর্ডার খাতা'; if (b) b.hidden = true;
    box = document.getElementById('main'); if (!box) return;
    box.innerHTML = '<div class="tq"><p class="sub">টেস্ট অর্ডার ও সাইটের অর্ডারের লিংক এখানে জমা থাকে — শুরু কাউন্টসহ। প্রতিটা কার্ডের নিচে ড্রপ বা রিপোর্ট লিখে রাখা যায়। এখানকার তথ্য কখনো মোছা হয় না।</p>' +
      '<input class="obq" id="obQ" type="search" placeholder="লিংক, সার্ভিস, অর্ডার নম্বর বা নোট খুঁজুন" aria-label="খুঁজুন">' +
      '<div class="obbar" id="obF"></div><div id="obL"><div class="sk"></div></div><div id="obM"></div></div>';
    var q = box.querySelector('#obQ'); q.value = ST.q;
    q.oninput = function () { ST.q = q.value; clearTimeout(qT); qT = setTimeout(function () { load(false); }, 350); };
    box.addEventListener('click', onClick); box.addEventListener('keydown', onKey);
    drawBar(); load(false);
  }
  function drawBar() {
    var f = box && box.querySelector('#obF'); if (!f) return;
    var chip = function (k, v, label, on) { return '<button type="button" class="chip" data-f="' + k + '" data-v="' + v + '" aria-pressed="' + on + '">' + label + '</button>'; };
    f.innerHTML = chip('kind', '', 'সব ' + num(COUNTS.test + COUNTS.site), !ST.kind && !ST.note && !ST.bad) + chip('kind', 'test', '🧪 টেস্ট ' + num(COUNTS.test), ST.kind === 'test') +
      chip('kind', 'site', '🛒 সাইট ' + num(COUNTS.site), ST.kind === 'site') + chip('note', '1', '📝 নোট আছে ' + num(COUNTS.noted), ST.note) + chip('bad', '1', '🔴 খারাপ ' + num(COUNTS.bad), ST.bad) +
      '<select class="obsel" id="obP" aria-label="প্রভাইডার"><option value="">সব প্রভাইডার</option>' + PROVS.map(function (p) { return '<option value="' + esc(p) + '"' + (ST.prov === p ? ' selected' : '') + '>' + esc(p) + '</option>'; }).join('') + '</select>' +
      '<button type="button" class="chip" id="obR" aria-label="নতুন অর্ডার মেলান">🔄 মেলান</button>';
    f.querySelector('#obP').onchange = function (e) { ST.prov = e.target.value; load(false); };
    f.querySelector('#obR').onclick = function () { load(false, true); };
  }
  async function load(more, refresh) {
    if (busy) return; busy = true; var my = tok, el = box && box.querySelector('#obL'), mb = box && box.querySelector('#obM'); if (!el) { busy = false; return; }
    if (!more) { ROWS = []; el.innerHTML = '<div class="sk"></div>'; }
    try {
      var d = await C.api('svc_ordbook', { kind: ST.kind, provider: ST.prov, q: ST.q, note: ST.note ? 1 : 0, bad: ST.bad ? 1 : 0, limit: 60, offset: more ? ROWS.length : 0, sync: !synced || !!refresh, refresh: !!refresh });
      if (my !== tok) return; synced = true;
      ROWS = more ? ROWS.concat(d.rows || []) : (d.rows || []); TOTAL = d.total || 0; COUNTS = d.counts || COUNTS; PROVS = d.providers || PROVS;
      drawBar(); draw();
      if (d.sync_error) C.toast('নতুন অর্ডার মেলানো যায়নি: ' + d.sync_error);
    } catch (e) {
      if (my !== tok) return; var m = fail(e); if (m !== '') { el.innerHTML = '<div class="card empty"><p class="err">' + esc(m) + '</p><button type="button" class="btn" id="obRetry">আবার চেষ্টা</button></div>'; var r = el.querySelector('#obRetry'); if (r) r.onclick = function () { load(false); }; }
    } finally { busy = false; }
  }
  function draw() {
    var el = box && box.querySelector('#obL'), mb = box && box.querySelector('#obM'); if (!el) return;
    el.innerHTML = ROWS.length ? '<div class="sub" style="margin:2px 2px 8px">' + num(TOTAL) + 'টি অর্ডার</div>' + ROWS.map(card).join('') :
      '<div class="card empty">' + (ST.q || ST.prov || ST.kind || ST.note || ST.bad ? 'এই ফিল্টারে কোনো অর্ডার নেই।' : 'এখনো কোনো অর্ডার সেভ হয়নি। স্টুডিও থেকে টেস্ট অর্ডার দিলে বা সাইটে অর্ডার এলে এখানে জমা হবে।') + '</div>';
    mb.innerHTML = ROWS.length < TOTAL ? '<button type="button" class="sm" id="obMore" style="width:100%">আরও দেখান (' + num(TOTAL - ROWS.length) + 'টি বাকি)</button>' : '';
  }
  function noteHtml(r) {
    if (r.note && !EDIT[r.key]) {
      var full = OPEN[r.key];
      return '<div class="obp" data-nv="' + esc(r.key) + '" role="button" tabindex="0" aria-expanded="' + !!full + '"><span>📝 ' + esc(full ? r.note : short(r.note)) + '<small>' + when(r.note_at) + '</small></span><button type="button" class="obe" data-ed="' + esc(r.key) + '" aria-label="নোট বদলান">✏️</button></div>';
    }
    return '<div class="obi"><input type="text" maxlength="600" placeholder="ড্রপ / রিপোর্ট লিখুন…" value="' + esc(r.note || '') + '" data-in="' + esc(r.key) + '" aria-label="ড্রপ বা রিপোর্টের নোট"><button type="button" class="sm" data-sv="' + esc(r.key) + '">সেভ</button></div>';
  }
  function card(r) {
    var s = stl(r.status), ok = /^https?:\/\//i.test(r.link || '');
    return '<div class="card ob' + (r.bad ? ' obbad' : '') + '" data-k="' + esc(r.key) + '"><div class="obh"><span class="tag">' + (r.kind === 'test' ? '🧪 টেস্ট' : '🛒 সাইট') + '</span><b>' + esc(r.provider) + '</b><span>· #' + esc(r.service_id) + '</span><span class="obs ' + s[1] + '">' + s[0] + '</span></div>' +
      (r.bad ? '<div><span class="tag obk ' + r.kind + '">' + (r.kind === 'test' ? '🧪🔴 টেস্টে রিপোর্ট খারাপ' : '🛒🔴 সাইটে রিপোর্ট খারাপ') + '</span></div>' : '') +
      '<div class="obn">' + esc(r.service_name || '—') + '</div>' +
      '<div class="obl">' + (r.link ? (ok ? '<a href="' + esc(r.link) + '" target="_blank" rel="noopener noreferrer">' + esc(r.link) + '</a>' : '<span class="lk">' + esc(r.link) + '</span>') + '<button type="button" class="obc" data-cp="' + esc(r.key) + '" aria-label="লিংক কপি">📋</button>' : '<span class="lk">লিংক সেভ নেই</span>') + '</div>' +
      '<div class="obg"><div class="big">শুরু কাউন্ট<b>' + (r.start_count === '' || r.start_count == null ? '—' : num(r.start_count)) + '</b></div><div>পরিমাণ<b>' + (r.quantity ? num(r.quantity) : '—') + '</b></div>' +
      '<div>অর্ডারের সময়<b>' + when(r.ordered_at) + '</b></div><div>প্রভাইডার অর্ডার<b>#' + esc(r.provider_order) + '</b></div>' + (r.site_order ? '<div>সাইট অর্ডার<b>#' + esc(r.site_order) + '</b></div>' : '') + '</div>' +
      '<div class="obw">' + noteHtml(r) + '</div><button type="button" class="obb" data-bad="' + esc(r.key) + '" aria-pressed="' + !!r.bad + '">' + (r.bad ? '🔴 রিপোর্ট খারাপ — ঠিক করুন' : '👎 রিপোর্ট খারাপ চিহ্ন দিন') + '</button></div>';
  }
  function find(k) { for (var i = 0; i < ROWS.length; i++) if (ROWS[i].key === k) return ROWS[i]; return null; }
  function redraw(r) { var c = box.querySelector('.ob[data-k="' + (window.CSS && CSS.escape ? CSS.escape(r.key) : r.key.replace(/"/g, '\\"')) + '"]'); if (c) c.outerHTML = card(r); }
  async function save(k) {
    var r = find(k), c = box.querySelector('.ob[data-k="' + (window.CSS && CSS.escape ? CSS.escape(k) : k) + '"]'), inp = c && c.querySelector('[data-in]'), btn = c && c.querySelector('[data-sv]'); if (!r || !inp) return;
    var txt = inp.value; if (btn) { btn.disabled = true; btn.textContent = '…'; }
    try {
      var d = await C.api('svc_ordnote', { key: k, note: txt }); r.note = d.note || ''; r.note_at = d.note_at || 0; delete EDIT[k];
      if (!r.note) COUNTS.noted = Math.max(0, COUNTS.noted - (r._had ? 1 : 0)); else if (!r._had) COUNTS.noted++; r._had = !!r.note;
      redraw(r); drawBar();
    } catch (e) { fail(e); if (btn) { btn.disabled = false; btn.textContent = 'সেভ'; } }
  }
  async function toggleBad(k, btn) {
    var r = find(k); if (!r) return; if (btn) btn.disabled = true;
    try {
      var d = await C.api('svc_ordnote', { key: k, bad: r.bad ? '0' : '1' });
      r.bad = d.bad_set === '1'; r.bad_set = d.bad_set; COUNTS.bad = Math.max(0, COUNTS.bad + (r.bad ? 1 : -1));
      if (ST.bad && !r.bad) { ROWS = ROWS.filter(function (x) { return x.key !== k; }); TOTAL = Math.max(0, TOTAL - 1); draw(); } else redraw(r);
      drawBar(); if (window.StudioOMK) window.StudioOMK.dirty();
    } catch (e) { fail(e); if (btn) btn.disabled = false; }
  }
  function onClick(e) {
    var t = e.target.closest('[data-sv],[data-ed],[data-nv],[data-cp],[data-bad],#obMore,[data-f]'); if (!t || !box.contains(t)) return;
    if (t.dataset.sv) { save(t.dataset.sv); return; }
    if (t.dataset.bad) { toggleBad(t.dataset.bad, t); return; }
    if (t.dataset.ed) { e.stopPropagation(); var r = find(t.dataset.ed); if (r) { EDIT[r.key] = 1; r._had = !!r.note; redraw(r); var i = box.querySelector('[data-in="' + (window.CSS && CSS.escape ? CSS.escape(r.key) : r.key) + '"]'); if (i) i.focus(); } return; }
    if (t.dataset.nv) { var r2 = find(t.dataset.nv); if (r2) { OPEN[r2.key] = !OPEN[r2.key]; redraw(r2); } return; }
    if (t.dataset.cp) { var r3 = find(t.dataset.cp); if (r3 && r3.link) { try { navigator.clipboard.writeText(r3.link).then(function () { C.toast('লিংক কপি হয়েছে'); }, function () { C.toast('কপি করা যায়নি'); }); } catch (_) { C.toast('কপি করা যায়নি'); } } return; }
    if (t.id === 'obMore') { t.disabled = true; t.textContent = 'লোড হচ্ছে…'; load(true); return; }
    if (t.dataset.f) { if (t.dataset.f === 'kind') { ST.kind = t.dataset.v; ST.note = false; ST.bad = false; } else if (t.dataset.f === 'bad') { ST.bad = !ST.bad; if (ST.bad) { ST.kind = ''; ST.note = false; } } else { ST.note = !ST.note; if (ST.note) { ST.kind = ''; ST.bad = false; } } load(false); }
  }
  function onKey(e) {
    if (e.key === 'Enter' && e.target.matches && e.target.matches('[data-in]')) { e.preventDefault(); save(e.target.dataset.in); }
    else if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('[data-nv]')) { e.preventDefault(); var r = find(e.target.dataset.nv); if (r) { OPEN[r.key] = !OPEN[r.key]; redraw(r); } }
  }
  window.StudioORD = { mount: mount };
})();
