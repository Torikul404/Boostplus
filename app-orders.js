/* ==========================================================
   app-orders.js — Order History page + sidebar account card.
   Uses the wallet session (localStorage pb_wallet_token / pb_wallet_mobile).
   Backend: POST { action:"wallet_auth", sub:"orders", token }
   ========================================================== */
(function () {
  const LS_TOKEN = 'pb_wallet_token';
  const LS_MOBILE = 'pb_wallet_mobile';
  const $ = (id) => document.getElementById(id);

  let all = [];          // every order fetched
  let filter = 'All';
  let loading = false;
  let loadedAt = 0;

  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const token = () => { try { return localStorage.getItem(LS_TOKEN) || ''; } catch (e) { return ''; } };
  const savedName = () => { try { return localStorage.getItem('pb_wallet_name') || ''; } catch (e) { return ''; } };
  const mobile = () => { try { return localStorage.getItem(LS_MOBILE) || ''; } catch (e) { return ''; } };
  const apiUrl = () => (typeof sheetApi === 'function' ? sheetApi() : '') || window.BOOSTPLUS_SHEET_API || '';

  function openWallet() {
    const b = $('navWalletBtn');
    if (b) b.click();
    const s = $('pbSidebarClose');
    if (s && $('pbSidebar') && $('pbSidebar').classList.contains('open')) s.click();
  }

  // ---------- sidebar account card (ছবি + নাম + ব্যালেন্স) ----------
  const photoKey = () => 'pb_acct_photo_' + mobile();
  const getPhoto = () => { try { return localStorage.getItem(photoKey()) || ''; } catch (e) { return ''; } };
  // জেন্ডার অনুযায়ী ডিফল্ট ছবি (m = ছেলে, f = মেয়ে)। নিজের ছবি তুললে সেটাই আগে দেখায়।
  const AV_SVG = {
    m: "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 96 96'><defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='#4f8cff'/><stop offset='1' stop-color='#6d5dfc'/></linearGradient></defs><rect width='96' height='96' fill='url(#g)'/><path d='M12 96c2-21 17-31 36-31s34 10 36 31z' fill='#1e293b'/><path d='M40 60h16v11c-3 4-13 4-16 0z' fill='#e6ad82'/><circle cx='48' cy='40' r='17' fill='#f2c4a0'/><path d='M30 39c-2-15 8-24 19-24s20 8 17 24c-3-8-8-11-17-11s-16 3-19 11z' fill='#2b1d14'/><circle cx='42' cy='42' r='1.9' fill='#2b1d14'/><circle cx='54' cy='42' r='1.9' fill='#2b1d14'/><path d='M43 49q5 4 10 0' stroke='#b4572f' stroke-width='2' fill='none' stroke-linecap='round'/></svg>",
    f: "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 96 96'><defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='#f472b6'/><stop offset='1' stop-color='#8b5cf6'/></linearGradient></defs><rect width='96' height='96' fill='url(#g)'/><path d='M26 46c-3-19 7-31 22-31s25 12 22 31c-1 12 2 23 7 31H19c5-8 8-19 7-31z' fill='#3a1f1a'/><path d='M12 96c2-21 17-31 36-31s34 10 36 31z' fill='#be185d'/><path d='M40 60h16v11c-3 4-13 4-16 0z' fill='#e6ad82'/><circle cx='48' cy='42' r='16' fill='#f5cba8'/><path d='M31 41c1-13 10-19 18-19 9 0 16 6 17 19-5-6-10-9-17-9s-12 3-18 9z' fill='#3a1f1a'/><circle cx='42' cy='44' r='1.9' fill='#3a1f1a'/><circle cx='54' cy='44' r='1.9' fill='#3a1f1a'/><path d='M43 51q5 4 10 0' stroke='#c2410c' stroke-width='2' fill='none' stroke-linecap='round'/><circle cx='34' cy='52' r='2.2' fill='#fde68a'/><circle cx='62' cy='52' r='2.2' fill='#fde68a'/></svg>"
  };
  const genderOf = () => { try { const g = localStorage.getItem('pb_wallet_gender') || ''; return g === 'm' || g === 'f' ? g : ''; } catch (e) { return ''; } };
  const genderSrc = (g) => 'data:image/svg+xml;utf8,' + encodeURIComponent(AV_SVG[g]);
  function paintAvatar(name) {
    const img = $('pbAcctImg'), ini = $('pbAcctInit');
    if (!img || !ini) return;
    const p = token() ? getPhoto() : '';
    const g = token() ? genderOf() : '';
    if (p) { img.src = p; img.hidden = false; ini.hidden = true; }
    else if (g) { img.src = genderSrc(g); img.hidden = false; ini.hidden = true; }
    else {
      img.hidden = true; img.removeAttribute('src'); ini.hidden = false;
      const s = String(name || '').trim();
      ini.textContent = s && /[^\d+\s]/.test(s) ? Array.from(s)[0].toUpperCase() : '👤';
    }
  }
  function paintAccount() {
    const num = $('pbAcctNum'), bal = $('pbAcctBal'), login = $('pbAcctLogin');
    if (!num || !bal) return;
    const m = mobile(), mob = $('pbAcctMob'), add = $('pbAcctAdd'), bb = bal.parentNode;
    if (token() && m) {
      const nm = savedName() || m;
      num.textContent = nm;
      num.title = m;
      if (mob) { mob.textContent = savedName() ? m : ''; mob.hidden = !savedName(); }
      const dn = $('userDashName'); if (dn && savedName() && dn.textContent.trim() === '—') dn.textContent = savedName();
      const nb = $('navWalletBal');
      const t = nb && nb.textContent ? nb.textContent.trim() : '';
      bal.textContent = t || '৳—';
      if (bb) bb.hidden = false;
      if (login) login.hidden = true;
      paintAvatar(nm);
    } else {
      num.textContent = 'Not logged in';
      if (mob) { mob.textContent = ''; mob.hidden = true; }
      bal.textContent = '—';
      if (bb) bb.hidden = true;
      if (login) login.hidden = false;
      paintAvatar('');
    }
  }
  document.addEventListener('pb:avatar-refresh', () => { try { paintAccount(); } catch (e) {} });
  // ছবি বদলানো: ১৬০px এ ছোট করে শুধু এই ডিভাইসে (localStorage) রাখা হয়
  function pickPhoto(file) {
    if (!file || !/^image\//.test(file.type) || !token()) return;
    const fr = new FileReader();
    fr.onload = () => {
      const im = new Image();
      im.onload = () => {
        const S = 160, c = document.createElement('canvas'); c.width = c.height = S;
        const side = Math.min(im.width, im.height), sx = (im.width - side) / 2, sy = (im.height - side) / 2;
        c.getContext('2d').drawImage(im, sx, sy, side, side, 0, 0, S, S);
        try { localStorage.setItem(photoKey(), c.toDataURL('image/jpeg', 0.82)); } catch (e) {}
        paintAccount();
      };
      im.src = fr.result;
    };
    fr.readAsDataURL(file);
  }
  document.addEventListener('pb:sidebar-open', paintAccount);
  const nb = $('navWalletBal');
  if (nb && window.MutationObserver) new MutationObserver(paintAccount).observe(nb, { childList: true, characterData: true, subtree: true, attributes: true });
  if ($('pbAcctLogin')) $('pbAcctLogin').addEventListener('click', openWallet);
  if ($('pbAcctAdd')) $('pbAcctAdd').addEventListener('click', openWallet);
  // সাইডবার মেনুর "ফান্ড অ্যাড করুন": লগইন থাকলে সরাসরি টপ-আপ পেজ, না থাকলে লগইন
  if ($('pbSideAddFund')) $('pbSideAddFund').addEventListener('click', () => {
    const sc = $('pbSidebarClose');
    if (sc && $('pbSidebar') && $('pbSidebar').classList.contains('open')) sc.click();
    if (token() && typeof window.goTopup === 'function') window.goTopup(); else openWallet();
  });
  if ($('pbAcctAvatar') && $('pbAcctFile')) {
    $('pbAcctAvatar').addEventListener('click', () => { if (token()) $('pbAcctFile').click(); else openWallet(); });
    $('pbAcctFile').addEventListener('change', (e) => { pickPhoto(e.target.files && e.target.files[0]); e.target.value = ''; });
  }
  paintAccount();

  // ---------- order history ----------
  function statusLabel(st) { return /^(rejected|canceled|cancelled)$/i.test(String(st || '')) ? 'Canceled' : (st || ''); }
  // ধাপ ১৮: ফিল্টারের নাম ইংরেজিতে (All, Pending, In progress, Processing, Completed, Partial, Canceled); Rejected/Cancelled = Canceled
  function stKey(st) {
    const k = String(st || '').trim().toLowerCase().replace(/[\s_-]+/g, ' ');
    if (k === 'rejected' || k === 'canceled' || k === 'cancelled') return 'Canceled';
    if (k === 'in progress') return 'In progress';
    return k ? k.charAt(0).toUpperCase() + k.slice(1) : '';
  }
  function fmtDate(v) {
    const s = String(v || '');
    // 2026-10-07T01:00:54+06:00  ->  2026-10-07 01:00:54
    return s.replace('T', ' ').replace(/(\.\d+)?([+-]\d{2}:\d{2}|Z)$/, '').slice(0, 19);
  }
  // ---------- Refill / Cancel buttons (step 5) ----------
  // The server decides what is allowed (can_refill / can_cancel); this only draws buttons and sends the click.
  function waitLabel(ms) {
    const mins = Math.max(1, Math.ceil((Number(ms) - Date.now()) / 60000));
    const h = Math.floor(mins / 60), m = mins % 60;
    return h > 0 ? (h + 'h ' + m + 'm') : (m + 'm');
  }
  function actionsHtml(o) {
    const id = esc(o.order_id);
    const out = [];
    if (o.can_refill) {
      const wait = Number(o.refill_next_ms) > Date.now();
      out.push('<button type="button" class="pb-oh-act pb-oh-refill" data-act="refill" data-id="' + id + '"' + (wait ? ' disabled title="Next refill in: ' + esc(waitLabel(o.refill_next_ms)) + '"' : '') + '>🔄 Refill' + (wait ? ' (' + esc(waitLabel(o.refill_next_ms)) + ')' : '') + '</button>');
    }
    // Speed up / Cancel request / সাহায্য বাটন অর্ডার হিস্ট্রিতে আর দেখানো হয় না (শুধু Refill থাকে)
    return out.length ? out.join(' ') : '<span class="pb-oh-note">—</span>';
  }
  function showMsg(text, ok) {
    const el = $('ohMsg');
    if (!el) return;
    el.hidden = !text;
    el.textContent = text || '';
    el.className = 'pb-oh-msg ' + (ok ? 'ok' : 'err');
  }
  // ধাপ ৯: অ্যাকশনে সার্ভার যে টিকেট খুলল/ব্যবহার করল, সহায়তা পাতায় দেখানোর জন্য তার আইডি এই ডিভাইসে রাখি
  function rememberTicket(d, act, id) {
    try {
      if (!d || !d.ticket_id) return;
      const KEY = 'pb_tickets_v1';
      const list = JSON.parse(localStorage.getItem(KEY) || '[]') || [];
      if (list.some((t) => t.ticket_id === d.ticket_id)) return;
      const sub = act === 'refill' ? 'Refill' : (act === 'cancel' ? 'Partial / Cancel' : 'Speed up');
      list.unshift({ ticket_id: d.ticket_id, created_at: new Date().toLocaleString('en-GB'), category: 'Orders',
        subcategory: sub, order_id: String(id).toUpperCase(), message: 'Request from the orders page', status: 'Open' });
      localStorage.setItem(KEY, JSON.stringify(list.slice(0, 50)));
    } catch (e) {}
  }
  // সাহায্য: সহায়তা পাতা খুলে Order ID বসিয়ে দেয় (সহায়তা পাতা নিজেই অর্ডারের ফ্ল্যাগ দেখে বাটন দেখায়)
  function openHelp(id) {
    const go = document.querySelector('[data-go="tickets"]');
    if (go) go.click(); else { location.hash = 'tickets'; }
    setTimeout(function () {
      const inp = $('tkOrderId');
      if (inp) { inp.value = String(id); inp.dispatchEvent(new Event('input', { bubbles: true })); try { inp.focus({ preventScroll: false }); } catch (e) {} }
    }, 60);
  }
  // Sends one order action (refill / speedup / cancel) to the server. Returns {ok, text}. Used by the Refill button and by the Report window.
  async function runAction(act, id) {
    try {
      const res = await fetch(apiUrl(), {
        method: 'POST', mode: 'cors',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'wallet_auth', sub: act, token: token(), order_id: id })
      });
      const d = await res.json();
      if (d && d.error === 'auth') return { ok: false, text: 'Session expired. Please log in again.' };
      if (d && d.ok) rememberTicket(d, act, id);
      let dm = d && d.message;
      if (!dm && d && d.error === 'too_soon' && d.next_ms) dm = 'Please wait after your previous request: you can try again in ' + waitLabel(d.next_ms) + '.';
      if (!dm && d && d.ok && act === 'speedup') dm = 'Speed up request sent.';
      return { ok: !!(d && d.ok), text: dm || (d && d.ok ? 'Done.' : 'Failed. Please try again.') };
    } catch (e) {
      return { ok: false, text: 'Network problem. Check your internet and try again.' };
    }
  }
  async function doAction(btn) {
    const act = btn.dataset.act, id = btn.dataset.id;
    if (!id || btn.disabled) return;
    if (act === 'help') { openHelp(id); return; }
    if (act === 'report') { openReport(id); return; }
    const sure = 'Send a refill request for order ' + id + '?';
    if (!window.confirm(sure)) return;
    btn.disabled = true;
    const label = btn.textContent;
    btn.textContent = '…';
    try {
      const r = await runAction(act, id);
      showMsg(r.text, r.ok);
    } finally {
      btn.textContent = label;
      btn.disabled = false;
      load(true); // refresh flags/cooldowns from the server
    }
  }

  // ---------- Report window: Cancel / Speed Up (the server flags decide which options appear) ----------
  function reportOptions(o) {
    const opts = [];
    if (o.can_cancel) opts.push({ act: 'cancel', icon: 'x', title: 'Cancel',
      sub: o.can_cancel === 'instant' ? 'Cancel this order (the money returns to your wallet)' : 'Cancel this order',
      kind: String(o.can_cancel) });
    if (o.can_speedup) opts.push({ act: 'speedup', icon: 'bolt', title: 'Speed Up', sub: 'The order is slow, please speed it up', kind: '' });
    return opts;
  }
  function closeReport() {
    const ov = document.getElementById('pbReport');
    if (ov) ov.remove();
    document.removeEventListener('keydown', reportKey, true);
  }
  function reportKey(e) { if (e.key === 'Escape') closeReport(); }
  function openReport(id) {
    const o = window.PB_ORDERS && window.PB_ORDERS.get(id);
    if (!o) return;
    closeReport();
    const opts = reportOptions(o);
    const name = o.service_name || o.service_code || '';
    const ov = document.createElement('div');
    ov.id = 'pbReport';
    ov.className = 'pb-rp-ov';
    ov.innerHTML = '<div class="pb-rp" role="dialog" aria-modal="true" aria-labelledby="pbRpT">' +
      '<h3 id="pbRpT" class="pb-rp-t">Report this order</h3>' +
      '<p class="pb-rp-s">Order #' + esc(did(o)) + (name ? ' · ' + esc(name) : '') + '</p>' +
      (opts.length
        ? '<div class="pb-rp-opts" role="radiogroup" aria-label="Report type">' + opts.map(function (x) {
            return '<button type="button" class="pb-rp-opt" role="radio" aria-checked="false" data-ract="' + x.act + '" data-rkind="' + esc(x.kind) + '">' +
              '<span class="pb-rp-ic">' + oci(x.icon, 'pb-rp-svg') + '</span>' +
              '<span class="pb-rp-tx"><b>' + x.title + '</b><span>' + esc(x.sub) + '</span></span></button>';
          }).join('') + '</div>'
        : '<p class="pb-rp-none">No request is available for this order right now.</p>') +
      '<p class="pb-rp-note">' + oci('help', 'pb-rp-ni') + 'A support ticket will be opened automatically from your account.</p>' +
      '<p class="pb-rp-res" id="pbRpRes" role="status" hidden></p>' +
      '<div class="pb-rp-btns"><button type="button" class="rf-button rf-button--soft" id="pbRpClose">Close</button>' +
      (opts.length ? '<button type="button" class="rf-button rf-button--primary" id="pbRpSend" disabled>' + oci('send', 'pb-rp-ni') + 'Send request</button>' : '') +
      '</div></div>';
    document.body.appendChild(ov);
    document.addEventListener('keydown', reportKey, true);
    let pick = null;
    const send = ov.querySelector('#pbRpSend'), res = ov.querySelector('#pbRpRes'), cls = ov.querySelector('#pbRpClose');
    cls.addEventListener('click', closeReport);
    ov.addEventListener('click', function (e) { if (e.target === ov) closeReport(); });
    ov.querySelectorAll('.pb-rp-opt').forEach(function (b) {
      b.addEventListener('click', function () {
        pick = { act: b.dataset.ract, kind: b.dataset.rkind };
        ov.querySelectorAll('.pb-rp-opt').forEach(function (x) {
          const on = x === b; x.classList.toggle('is-on', on); x.setAttribute('aria-checked', on ? 'true' : 'false');
        });
        if (send) send.disabled = false;
      });
    });
    if (send) send.addEventListener('click', async function () {
      if (!pick) return;
      if (pick.act === 'cancel' && pick.kind === 'instant' && !window.confirm('Cancel order ' + did(o) + '? The money will be refunded to your wallet.')) return;
      send.disabled = true; const lbl = send.innerHTML; send.textContent = 'Sending…';
      const r = await runAction(pick.act, String(o.order_id));
      res.hidden = false; res.textContent = r.text; res.className = 'pb-rp-res ' + (r.ok ? 'ok' : 'err');
      if (r.ok) {
        ov.querySelectorAll('.pb-rp-opt').forEach(function (x) { x.disabled = true; });
        send.remove(); cls.textContent = 'Done';
      } else { send.innerHTML = lbl; send.disabled = false; }
      load(true);
    });
    const first = ov.querySelector('.pb-rp-opt') || cls; try { first.focus(); } catch (e) {}
  }

  // Buy now / ReOrder: opens New order with the same service + link + quantity filled in (the customer still checks and submits).
  // Waits (up to ~5 s) if the service list is still loading; tells the customer if the service is not in the list any more.
  function reorder(id) {
    const o = all.find((x) => String(x.order_id) === String(id));
    if (!o || !o.service_code) return;
    const code = String(o.service_code);
    const state = () => (typeof catalogLoadState !== 'undefined' ? catalogLoadState : '');
    const list = () => (typeof allPackages !== 'undefined' && allPackages) ? allPackages : [];
    let tries = 0;
    (function wait() {
      // 'loading' / 'popular' = the service list is still on its way; 'full' = loaded (it can still be empty); 'error' = failed
      const st = state();
      if ((st === 'loading' || st === 'popular' || (!st && !list().length)) && tries++ < 25) { setTimeout(wait, 200); return; }
      if (st === 'error') { showMsg('The service list could not be loaded. Please refresh the page and try again.', false); return; }
      if (st === 'loading' || st === 'popular') { showMsg('The service list is still loading. Please try again in a moment.', false); return; }
      if (!list().some((p) => String(p.code) === code)) { showMsg('Service #' + code + ' is not available any more. Please choose another service from New order.', false); return; }
      showMsg('', true);
      if (window.PB_nav && PB_nav.go) PB_nav.go('new-order');
      setTimeout(() => {
        try { pickSearchResult(code); } catch (err) { console.warn('reorder:', err); }
        let n = 0;
        (function fill() {
          const l = $('abLink'), q = $('abQty');
          if (l && q) {
            l.value = o.link || ''; q.value = o.quantity || '';
            ['input', 'change'].forEach((t) => { l.dispatchEvent(new Event(t, { bubbles: true })); q.dispatchEvent(new Event(t, { bubbles: true })); });
            // pickSearchResult can finish after the first fill and clear the fields: check again once and refill if needed
            if (n++ < 2) setTimeout(() => { if (l.value !== (o.link || '') || String(q.value) !== String(o.quantity || '')) fill(); }, 250);
          } else if (n++ < 10) setTimeout(fill, 150);
        })();
      }, 200);
    })();
  }
  function shortLink(l) { return String(l || '').replace(/^https?:\/\//i, ''); }

  // ---------- list state ----------
  let sortBy = 'new';
  let shown = 20;
  const PAGE = 20;
  const liveMap = {};      // order_id -> { start_count, remains, live, ts }
  let liveBusy = false;
  const sel = new Set();   // selected order_id values (bulk bar)

  const ACTIVE = ['pending', 'processing'];
  const lc = (v) => String(v || '').toLowerCase();
  function toDate(v) { const d = new Date(String(v || '')); return isNaN(d.getTime()) ? null : d; }
  function money(v) { const n = Number(v); return isNaN(n) ? String(v == null ? '' : v) : (n % 1 ? n.toFixed(2) : String(n)); }

  function counts() {
    const c = { All: all.length, Pending: 0, 'In progress': 0, Processing: 0, Completed: 0, Partial: 0, Canceled: 0 };
    let spent = 0, active = 0;
    all.forEach((o) => {
      const k = stKey(o.status);
      if (c[k] !== undefined) c[k]++;
      if (k !== 'Canceled') spent += Number(o.amount) || 0;
      if (ACTIVE.indexOf(lc(k)) !== -1 || k === 'In progress') active++;
    });
    document.querySelectorAll('.pb-oh-c').forEach((el) => { el.textContent = c[el.dataset.c] || 0; });
    if ($('ohStTotal')) $('ohStTotal').textContent = all.length;
    if ($('ohStSpent')) $('ohStSpent').textContent = '৳' + money(Math.round(spent * 100) / 100);
    if ($('ohStActive')) $('ohStActive').textContent = active;
    if ($('ohStDone')) $('ohStDone').textContent = c.Completed;
  }

  function filtered() {
    const q = ($('ohSearch').value || '').trim().toLowerCase().replace(/^#/, '');
    const rows = all.filter((o) => {
      if (filter !== 'All' && stKey(o.status) !== filter) return false;
      if (!q) return true;
      return (String(o.order_id) + ' ' + did(o) + ' ' + o.link + ' ' + o.service_name + ' ' + o.service_code + ' ' + o.status + ' ' + o.created_at).toLowerCase().indexOf(q) !== -1;
    });
    const ts = (o) => { const d = toDate(o.created_at); return d ? d.getTime() : 0; };
    if (sortBy === 'old') rows.sort((x, y) => ts(x) - ts(y));
    else if (sortBy === 'amt') rows.sort((x, y) => (Number(y.amount) || 0) - (Number(x.amount) || 0));
    else rows.sort((x, y) => ts(y) - ts(x));
    return rows;
  }

  function num(v) { return Number(v).toLocaleString('en-US'); }

  // Ask the server for provider-side Start count / Remaining of the orders on screen (max 8, active first).
  async function loadLive() {
    if (liveBusy || !token()) return;
    const rank = { processing: 0, 'in progress': 0, partial: 1, completed: 2 };
    const ids = filtered().slice(0, shown)
      .filter((o) => rank[lc(o.status)] !== undefined)
      .filter((o) => { const lv = liveMap[String(o.order_id)]; return !lv || Date.now() - lv.ts > 25000; })
      .sort((a, b) => rank[lc(a.status)] - rank[lc(b.status)])
      .slice(0, 8)
      .map((o) => String(o.order_id));
    if (!ids.length) return;
    liveBusy = true;
    try {
      const res = await fetch(apiUrl(), {
        method: 'POST', mode: 'cors',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'wallet_auth', sub: 'live', token: token(), order_ids: ids })
      });
      const d = await res.json();
      if (d && d.ok && d.items) {
        ids.forEach((id) => { const it = d.items[id]; liveMap[id] = Object.assign({ live: false }, it || {}, { ts: Date.now() }); });
        render(true);
        if (ids.length >= 8) setTimeout(loadLive, 60);
      }
    } catch (e) {
      ids.forEach((id) => { if (!liveMap[id]) liveMap[id] = { live: false, ts: Date.now() }; });
      render(true);
    } finally { liveBusy = false; }
  }

  // সাইটে যে আইডি দেখাই: প্রোভাইডারের অর্ডার আইডি (গেলে), নইলে আমাদের ডিফল্ট। অ্যাকশন/সাপোর্ট সবসময় ভেতরের order_id দিয়ে চলে।
  const did = (o) => String(o.display_id || o.order_id);


  function chg(v) { const n = Number(v); return isNaN(n) ? String(v == null ? '' : v) : String(parseFloat(n.toFixed(5))); }
  // R13c: date-group chip (calendar icon + "17 Nov 2026") before the first order of each day.
  // The day comes from the same date text the Date column shows (fmtDate), so chip and column always agree.
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function dayText(o) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(fmtDate(o.created_at));
    return m && MON[+m[2] - 1] ? (+m[3] + ' ' + MON[+m[2] - 1] + ' ' + m[1]) : 'Earlier';
  }
  // ---------- order card (one layout on every screen width; the old table code was removed in R13e) ----------
  // Real data only: Start count / Remains come from the live status call (liveMap); a box with no value is not drawn.
  const openDet = new Set();      // order_id values whose Details panel is open (kept across re-renders)
  const OCI = {
    tag: '<path d="M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9z"/><circle cx="8" cy="8" r="1.3"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    cal: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>',
    cart: '<circle cx="9" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/><path d="M2 3h3l2.6 12.4a1 1 0 0 0 1 .8h9.2a1 1 0 0 0 1-.8L21 7H6"/>',
    eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    sync: '<path d="M21 12a9 9 0 0 1-15.5 6.2L3 16"/><path d="M3 12A9 9 0 0 1 18.5 5.8L21 8"/><path d="M21 3v5h-5M3 21v-5h5"/>',
    half: '<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor"/>',
    x: '<circle cx="12" cy="12" r="9"/><path d="m9 9 6 6M15 9l-6 6"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.1.9-1.1 1.8"/><path d="M12 17h.01"/>',
    flag: '<path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/>',
    bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
    send: '<path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4z"/>'
  };
  function oci(name, cls) {
    return '<svg class="' + (cls || 'rf-oc-ic') + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + OCI[name] + '</svg>';
  }
  // platform of the ordered service: from the catalog (by code), else from the service name; no match -> generic tag icon
  let pkgMap = null, pkgRef = null;
  const PLAT_NAMES = [['instagram', /instagram/i], ['tiktok', /tik\s?tok/i], ['youtube', /youtube/i], ['facebook', /facebook/i],
    ['telegram', /telegram/i], ['whatsapp', /whats\s?app/i], ['twitter', /twitter|\bx\b\s*(\(|-|\u2013|followers|likes|views|post)/i]];
  function platOf(o) {
    try {
      if (typeof allPackages !== 'undefined' && allPackages.length) {
        if (pkgRef !== allPackages) { pkgRef = allPackages; pkgMap = new Map(); allPackages.forEach((p) => pkgMap.set(String(p.code), p.platform || '')); }
        const pl = pkgMap.get(String(o.service_code || ''));
        if (pl) return pl;
      }
    } catch (e) {}
    const n = String(o.service_name || '');
    for (let i = 0; i < PLAT_NAMES.length; i++) if (PLAT_NAMES[i][1].test(n)) return PLAT_NAMES[i][0];
    return '';
  }
  const platCache = {};
  function platIconHtml(pl) {
    if (!pl) return oci('tag');
    if (platCache[pl] === undefined) {
      const el = document.querySelector('#services-view .platform-bar .platform-btn[data-platform="' + pl + '"] svg');
      platCache[pl] = el ? el.outerHTML : '';
    }
    return platCache[pl] || oci('tag');
  }
  function ocState(o) {
    const k = lc(o.status);
    if (k === 'completed') return ['completed', 'check'];
    if (k === 'pending') return ['pending', 'clock'];
    if (k === 'processing' || k === 'in progress') return ['processing', 'sync'];
    if (k === 'partial') return ['partial', 'half'];
    if (/^(rejected|canceled|cancelled)$/.test(k)) return ['canceled', 'x'];
    return ['other', 'tag'];
  }
  const LIVE_STATES = { processing: 1, 'in progress': 1, partial: 1, completed: 1 };
  // value for Start count / Remains: null = not known -> the box is not drawn (no fake zeros)
  function liveVal(o, f) {
    const k = lc(o.status);
    if (!LIVE_STATES[k]) return null;
    const lv = liveMap[String(o.order_id)];
    if (!lv) return '…';
    const v = lv.live ? lv[f] : null;
    return v == null || v === '' || isNaN(Number(v)) ? null : num(v);
  }
  function statBox(label, value, cls) {
    return '<div class="rf-oc-box' + (cls ? ' ' + cls : '') + '"><span class="rf-oc-k">' + label + '</span><b class="rf-oc-v">' + value + '</b></div>';
  }
  function ocDetail(o, id, started, remains) {
    const safe = typeof safeHttpUrl === 'function' ? safeHttpUrl(o.link) : '';
    const rows = [];
    const row = (k, v) => rows.push('<div class="rf-oc-dr"><dt>' + k + '</dt><dd>' + v + '</dd></div>');
    row('Order ID', esc(did(o)));
    if (o.service_code || o.service_name) row('Service', esc((o.service_code ? '#' + o.service_code + ' ' : '') + (o.service_name || '')));
    if (o.link) row('Link', safe ? '<a href="' + esc(safe) + '" target="_blank" rel="noopener noreferrer">' + esc(o.link) + '</a>' : esc(o.link));
    row('Placed', esc(fmtDate(o.created_at)));
    row('Status', esc(statusLabel(o.status)));
    row('Quantity', esc(num(o.quantity)));
    row('Charge', '৳' + esc(chg(o.amount)));
    if (started != null && started !== '…') row('Start count', esc(started));
    if (remains != null && remains !== '…') row('Remains', esc(remains));
    const lv = liveMap[String(o.order_id)], q = Number(o.quantity);
    if (lv && lv.live && lv.remains != null && lv.remains !== '' && q > 0 && lc(o.status) !== 'pending') {
      const pct = Math.max(0, Math.min(100, Math.round((q - Number(lv.remains)) / q * 100)));
      row('Delivered', pct + '%');
    }
    const acts = [];
    acts.push('<button type="button" class="rf-button rf-button--soft rf-button--sm pb-oh-act" data-act="help" data-id="' + id + '">' + oci('help') + 'Need help with this order?</button>');
    return '<dl class="rf-oc-dl">' + rows.join('') + '</dl><div class="rf-oc-acts">' + acts.join(' ') + '</div>';
  }
  function ocHtml(o) {
    const id = esc(o.order_id), k = lc(o.status), st = ocState(o);
    const on = sel.has(String(o.order_id)), isOpen = openDet.has(String(o.order_id));
    const safe = typeof safeHttpUrl === 'function' ? safeHttpUrl(o.link) : '';
    const linkHtml = o.link ? (safe ? '<a href="' + esc(safe) + '" target="_blank" rel="noopener noreferrer">' + esc(shortLink(o.link)) + '</a>' : '<span>' + esc(shortLink(o.link)) + '</span>') : '';
    const active = k === 'pending' || k === 'processing' || k === 'in progress';
    const started = liveVal(o, 'start_count'), remains = liveVal(o, 'remains');
    const name = o.service_name || o.service_code || 'Order';
    // Progress: a completed order is 100%; otherwise from the live Remaining vs Quantity when known.
    let pct = null;
    if (k === 'completed') pct = 100;
    else {
      const lv = liveMap[String(o.order_id)], q = Number(o.quantity);
      if (lv && lv.live && lv.remains != null && lv.remains !== '' && q > 0 && k !== 'pending') pct = Math.max(0, Math.min(100, Math.round((q - Number(lv.remains)) / q * 100)));
    }
    const prog = pct == null ? '' :
      '<div class="rf-oc-prog" role="progressbar" aria-valuenow="' + pct + '" aria-valuemin="0" aria-valuemax="100" aria-label="Progress"><span class="rf-oc-prog__bar" style="width:' + pct + '%"></span></div>' +
      '<div class="rf-oc-prog__lbl">Progress · ' + pct + '%</div>';
    // Bottom action row: Refill (when allowed) + Cancel / Speed Up (opens the Report window).
    const acts = [];
    if (o.can_refill) acts.push(actionsHtml(o));
    if (o.can_cancel || o.can_speedup) {
      const rep = o.can_cancel ? ['flag', 'Cancel'] : ['bolt', 'Speed Up'];
      acts.push('<button type="button" class="rf-button rf-button--warn rf-button--sm" data-act="report" data-id="' + id + '">' + oci(rep[0]) + rep[1] + '</button>');
    }
    return '<article class="rf-oc s-' + st[0] + (on ? ' is-sel' : '') + '" data-id="' + id + '">' +
      '<div class="rf-oc-top">' +
        '<input type="checkbox" class="rf-oh-chk rf-oc-chk" data-sel="' + id + '"' + (on ? ' checked' : '') + ' aria-label="Select order ' + esc(did(o)) + '">' +
        '<span class="rf-oc-plat" aria-hidden="true">' + platIconHtml(platOf(o)) + '</span>' +
        '<b class="rf-oc-name" title="' + esc(name) + '">' + esc(name) + '</b>' +
        '<button type="button" class="rf-oc-copy" data-copy="' + esc(did(o)) + '" title="Copy order ID" aria-label="Copy order ID ' + esc(did(o)) + '">' + oci('copy') + '<span>Copy</span></button>' +
        (o.service_code && !active ? '<button type="button" class="rf-button rf-button--primary rf-button--sm rf-oc-buy" data-act="reorder" data-id="' + id + '">' + oci('cart') + 'Buy again</button>' : '') +
        '<span class="rf-oc-st rf-oc-st--' + st[0] + '">' + oci(st[1]) + '<span>' + esc(statusLabel(o.status)) + '</span></span>' +
      '</div>' +
      '<div class="rf-oc-boxes"><span class="rf-oc-boxes__lbl">Start count</span><div class="rf-oc-boxes__row">' +
        statBox('ID', '#' + esc(did(o))) + statBox('Date', esc(fmtDate(o.created_at))) + statBox('Quantity', esc(num(o.quantity))) +
        (remains != null ? statBox('Remaining', esc(remains)) : (k === 'completed' ? statBox('Remaining', '0') : '')) +
      '</div></div>' +
      '<div class="rf-oc-svcblock"><span class="rf-oc-svcblock__lbl">Service</span>' +
        '<b class="rf-oc-name" title="' + esc(name) + '">' + esc(name) + '</b>' +
        '<span class="rf-oc-svcblock__det">Details: ' + (o.service_code ? '#' + esc(o.service_code) + ' · ' : '') + (linkHtml || '—') + '</span>' +
        '<button type="button" class="rf-oc-more" data-det="' + id + '" aria-expanded="' + (isOpen ? 'true' : 'false') + '" aria-controls="ocd-' + id + '">' + oci('eye') + '<span>Details</span></button></div>' +
      prog +
      (acts.length ? '<div class="rf-oc-acts rf-oc-acts--card">' + acts.join(' ') + '</div>' : '') +
      '<div class="rf-oc-detail" id="ocd-' + id + '"' + (isOpen ? '' : ' hidden') + '>' + ocDetail(o, id, started, remains) + '</div>' +
    '</article>';
  }
  function dayChipHtml(txt) {
    return '<div class="rf-oh-dayrow rf-oh-dayrow--card"><span class="rf-oh-day"><svg class="rf-oh-ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18"/></svg>' + esc(txt) + '</span></div>';
  }
  function cardsHtml(list) {
    let out = '', last = null;
    list.forEach((o) => {
      if (sortBy !== 'amt') { const t = dayText(o); if (t !== last) { out += dayChipHtml(t); last = t; } }
      out += ocHtml(o);
    });
    return '<div class="rf-oc-list">' + out + '</div>';
  }

  function render(fromLive) {
    const rows = filtered();
    const part = rows.slice(0, shown);
    $('ohList').innerHTML = cardsHtml(part);
    const em = $('ohEmpty');
    em.hidden = rows.length > 0;
    if (!rows.length) em.textContent = loading ? 'Loading…' : (all.length ? 'No orders match this filter' : 'No orders yet');
    const more = $('ohMore');
    more.hidden = rows.length <= shown;
    if (rows.length > shown) more.textContent = 'Show more (' + (rows.length - shown) + ' left)';
    syncBulk(rows);
    if (!fromLive) loadLive();
  }

  // ---------- bulk bar: Select all + Copy IDs ----------
  function syncBulk(rows) {
    rows = rows || filtered();
    const all_ = $('ohSelAll'), btn = $('ohCopyIds');
    if (!all_ || !btn) return;
    const n = rows.reduce((a, o) => a + (sel.has(String(o.order_id)) ? 1 : 0), 0);
    all_.disabled = !rows.length;
    all_.checked = rows.length > 0 && n === rows.length;
    all_.indeterminate = n > 0 && n < rows.length;
    if ($('ohSelN')) $('ohSelN').textContent = sel.size;
    btn.disabled = sel.size === 0;
    btn.setAttribute('aria-label', sel.size ? 'Copy ' + sel.size + ' selected order ID' + (sel.size > 1 ? 's' : '') : 'Copy selected order IDs');
  }
  function copyIds() {
    const ids = all.filter((o) => sel.has(String(o.order_id))).map(did);
    if (!ids.length) return;
    copyText(ids.join('\n'), $('ohCopyIds'));
    showMsg('Copied ' + ids.length + ' order ID' + (ids.length > 1 ? 's' : '') + '.', true);
    setTimeout(() => { const m = $('ohMsg'); if (m && /^Copied \d+ order ID/.test(m.textContent)) showMsg('', true); }, 2500);
  }

  function copyText(text, btn) {
    const done = () => {
      if (!btn) return;
      btn.classList.add('copied');
      setTimeout(() => btn.classList.remove('copied'), 1200);
    };
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(text).then(done, done); return; }
    } catch (e) {}
    try {
      const ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
    } catch (e) {}
    done();
  }

  /** ধাপ ১৬: ত্রুটিতে role=alert + "আবার চেষ্টা" বাটন; ঠিক হলে সাধারণ অবস্থায় ফেরে */
function ohFail(msg) {
  const em = $('ohEmpty');
  em.hidden = false; em.setAttribute('role', 'alert');
  em.innerHTML = '<p></p><button type="button" class="pb-retry" data-pb-retry="orders">Try again</button>';
  em.firstChild.textContent = msg;
}
function ohOk() { const em = $('ohEmpty'); if (em) em.removeAttribute('role'); }

async function load(force) {
    const guest = $('ohGuest'), main = $('ohMain');
    if (!guest || !main) return;
    if (!token()) { guest.hidden = false; main.hidden = true; return; }
    guest.hidden = true; main.hidden = false;
    if (loading) return;
    if (!force && all.length && Date.now() - loadedAt < 20000) { render(); return; }
    loading = true;
    let failed = false;
    if (window.PB_A11Y) PB_A11Y.busy($('ohList'), true);
    ohOk();
    if (!all.length) render();
    try {
      const url = apiUrl();
      if (!url) throw new Error('API is not configured');
      const res = await fetch(url, {
        method: 'POST', mode: 'cors',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'wallet_auth', sub: 'orders', token: token() })
      });
      const d = await res.json();
      if (d && d.ok) {
        all = (d.orders || []).filter(function (o) { return String(o.service_code || '').toUpperCase() !== 'TOPUP'; });
        loadedAt = Date.now();
        const have = new Set(all.map((o) => String(o.order_id)));
        sel.forEach((k) => { if (!have.has(k)) sel.delete(k); });
        shown = Math.max(shown, PAGE);
        if ($('ohUpdated')) $('ohUpdated').textContent = 'Updated ' + new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
      } else if (d && d.error === 'auth') {
        all = []; sel.clear();
        guest.hidden = false; main.hidden = true;
      } else {
        failed = true;
        ohFail((d && (d.message || d.error)) || 'Failed to load. Please try again.');
      }
    } catch (e) {
      failed = true;
      ohFail('Network problem. Check your internet and try again.');
    } finally {
      loading = false;
      if (window.PB_A11Y) PB_A11Y.busy($('ohList'), false);
      counts();
      if (!failed || all.length) render();
    }
  }

  function wire() {
    if (!$('ohFilters')) return;
    $('ohFilters').addEventListener('click', (e) => {
      const b = e.target.closest('.pb-oh-f');
      if (!b) return;
      filter = b.dataset.st;
      shown = PAGE;
      document.querySelectorAll('.pb-oh-f').forEach((x) => { x.classList.toggle('active', x === b); x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
      render();
    });
    const reset = () => { shown = PAGE; render(); };
    $('ohSearch').addEventListener('input', reset);
    $('ohSearch').addEventListener('keydown', (e) => { if (e.key === 'Enter') reset(); });
    $('ohSearchBtn').addEventListener('click', reset);
    $('ohSort').addEventListener('change', () => { sortBy = $('ohSort').value; shown = PAGE; render(); });
    $('ohRefresh').addEventListener('click', () => load(true));
    $('ohMore').addEventListener('click', () => { shown += PAGE; render(); });
    $('ohSelAll').addEventListener('change', () => {
      const rows = filtered(), on = $('ohSelAll').checked;
      rows.forEach((o) => { if (on) sel.add(String(o.order_id)); else sel.delete(String(o.order_id)); });
      render(true);
    });
    $('ohCopyIds').addEventListener('click', copyIds);
    $('ohList').addEventListener('change', (e) => {
      const c = e.target.closest('input[data-sel]');
      if (!c) return;
      if (c.checked) sel.add(c.dataset.sel); else sel.delete(c.dataset.sel);
      const tr = c.closest('tr, .rf-oc'); if (tr) tr.classList.toggle('is-sel', c.checked);
      syncBulk();
    });
    $('ohList').addEventListener('click', (e) => {
      const dt = e.target.closest('button[data-det]');
      if (dt) {
        const id = dt.dataset.det, panel = $('ocd-' + id), open = dt.getAttribute('aria-expanded') !== 'true';
        dt.setAttribute('aria-expanded', open ? 'true' : 'false');
        if (panel) panel.hidden = !open;
        if (open) openDet.add(String(id)); else openDet.delete(String(id));
        return;
      }
      const c = e.target.closest('button[data-copy]');
      if (c) { copyText(c.dataset.copy, c); return; }
      const b = e.target.closest('button[data-act]');
      if (b && b.dataset.act === 'reorder') { reorder(b.dataset.id); return; }
      if (b) doAction(b);
    });
    $('ohLoginBtn').addEventListener('click', openWallet);
    document.addEventListener('pb:orders-open', () => load(false));
    // quietly refresh while the page is open and something is still in progress
    setInterval(() => {
      const v = $('orders-view');
      if (!v || v.style.display === 'none' || document.visibilityState !== 'visible' || loading) return;
      if (all.some((o) => ACTIVE.indexOf(lc(o.status)) !== -1)) load(true);
    }, 30000);
  }
  wire();
  // deep link /#orders (the sidebar router ran before this file loaded)
  if ((location.hash || '') === '#orders') load(false);

  /** ধাপ ১৭: সহায়তা পাতা এখান থেকে অর্ডারের can_* ফ্ল্যাগ পড়ে (শুধু পড়া; লগইন না থাকলে খালি) */
  window.PB_ORDERS = {
    ensure: function () { return token() ? load(false) : Promise.resolve(); },
    get: function (id) {
      const k = String(id || '').trim().toUpperCase();
      return all.find(function (o) { return String(o.order_id).toUpperCase() === k; }) || all.find(function (o) { return did(o).toUpperCase() === k; }) || null;
    },
    // সদ্য দেওয়া অর্ডার সাথে সাথে তালিকার উপরে দেখাই (২০ সেকেন্ডের ক্যাশ যাতে লুকাতে না পারে)
    prepend: function (order) {
      if (!order) return;
      all.unshift(order);
      loadedAt = Date.now();
      render();
    },
    // পরের load(false) যাতে ক্যাশ না ধরে, ফ্রেশ তালিকা আনে
    invalidate: function () { loadedAt = 0; }
  };
})();
