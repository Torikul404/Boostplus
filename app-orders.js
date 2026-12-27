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

  // আগের হিস্ট্রি ফোনেই সেভ থাকে — পেজ খুললেই সাথে সাথে দেখায়, ফ্রেশ ডেটা পেছনে এসে আপডেট করে
  const ordersCacheKey = () => 'pb_orders_cache_' + mobile();
  function readOrdersCache() {
    try {
      const c = JSON.parse(localStorage.getItem(ordersCacheKey()) || 'null');
      if (c && Array.isArray(c.orders) && Date.now() - Number(c.at || 0) < 7 * 86400000) return c.orders;
    } catch (e) {}
    return null;
  }
  function saveOrdersCache() {
    try { localStorage.setItem(ordersCacheKey(), JSON.stringify({ at: Date.now(), orders: all.slice(0, 200) })); } catch (e) {}
  }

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
    if (k === 'in progress' || k === 'inprogress' || k === 'processing') return 'In progress';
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
      const sub = act === 'refill' ? 'Refill' : (act === 'cancel' ? 'Partial / Cancel' : (act === 'fakecomplete' ? 'Fake Complete' : 'Speed up'));
      list.unshift({ ticket_id: d.ticket_id, created_at: new Date().toLocaleString('en-GB'), category: 'Orders',
        subcategory: sub, order_id: String(id).toUpperCase(), message: 'Request from the orders page', status: 'Open' });
      localStorage.setItem(KEY, JSON.stringify(list.slice(0, 50)));
    } catch (e) {}
  }
  // Sends one order action (refill / speedup / cancel) to the server. Returns {ok, text}. Used by the Refill button and by the Report window.
  async function runAction(act, id, note) {
    try {
      const res = await fetch(apiUrl(), {
        method: 'POST', mode: 'cors',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'wallet_auth', sub: act, token: token(), order_id: id, note: String(note || '').slice(0, 500) })
      });
      const d = await res.json();
      if (d && d.error === 'auth') return { ok: false, text: 'আপনার লগইনের মেয়াদ শেষ হয়ে গেছে। অনুগ্রহ করে আবার লগইন করুন।' };
      if (d && (d.error === 'not_found' || d.error === 'order_not_found')) return { ok: false, text: 'এই অর্ডারটি পাওয়া যায়নি। পেজটি রিফ্রেশ করে অর্ডার হিস্ট্রি থেকে আবার চেষ্টা করুন।' };
      if (d && d.ok) rememberTicket(d, act, id);
      let dm = d && d.message;
      if (!dm && d && d.error === 'too_soon' && d.next_ms) dm = 'আগের অনুরোধের পর কিছুক্ষণ অপেক্ষা করুন। আবার চেষ্টা করা যাবে ' + waitLabel(d.next_ms) + ' পরে।';
      if (!dm && d && d.ok && act === 'speedup') dm = 'Speed Up অনুরোধ পাঠানো হয়েছে। আপনার অ্যাকাউন্টে একটি সাপোর্ট টিকেট খোলা হয়েছে।';
      return { ok: !!(d && d.ok), text: dm || (d && d.ok ? 'অনুরোধ পাঠানো হয়েছে।' : 'পাঠানো যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।') };
    } catch (e) {
      return { ok: false, text: 'ইন্টারনেটে সমস্যা হচ্ছে। সংযোগ ঠিক করে আবার চেষ্টা করুন।' };
    }
  }
  async function doAction(btn) {
    const act = btn.dataset.act, id = btn.dataset.id;
    if (!id || btn.disabled) return;
    if (act === 'report') { openReport(id); return; }
    const sure = id + ' নম্বর অর্ডারের জন্য রিফিল অনুরোধ পাঠাবেন?';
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

  // ---------- Report window (স্ট্যাটাস অনুযায়ী অপশন; সার্ভারের can_* ফ্ল্যাগই চূড়ান্ত) ----------
  // Completed/Partial: Fake Complete (+ সার্ভিসে রিফিল থাকলে Refill)। Processing: Cancel + Speed Up।
  // Pending: শুধু Cancel। In Progress/Processing: Cancel + Speed Up সবসময়। Cancelled/Rejected/Refunded: কোনো রিপোর্ট অপশন নেই।

  // সার্ভিসের নাম থেকে রিফিলের মেয়াদ: LifeTime/Lifetime = আজীবন, REFILL 60D = ৬০ দিন, NO REFILL = নেই।
  function refillInfo(o) {
    const n = ' ' + String((o && o.service_name) || '').toLowerCase() + ' ';
    if (/\b(no|non|without)[\s\-]?refill\b/.test(n)) return { has: false, lifetime: false, days: null };
    if (/life[\s\-]?time/.test(n)) return { has: true, lifetime: true, days: null };
    const m = n.match(/refill[^0-9a-z]{0,12}(\d{1,3})\s*(d|day|days)\b/)
      || n.match(/\b(\d{1,3})\s*(d|day|days)\b[^0-9a-z]{0,12}refill/)
      || n.match(/\br\s?(\d{2,3})\b/);
    if (m) return { has: true, lifetime: false, days: Number(m[1]) };
    if (/refill/.test(n)) return { has: true, lifetime: false, days: null };
    return { has: false, lifetime: false, days: null };
  }
  // Refill দেখাবে কি না: সার্ভারের can_refill আগে; পুরনো ক্যাশে ফ্ল্যাগ ভুল থাকলে নামের মেয়াদ দিয়ে মেলানো হয়।
  function canShowRefill(o) {
    const k = stKey(o.status);
    if (k !== 'Completed') return false;
    if (o.can_refill === true) return true;
    const info = refillInfo(o);
    if (!info.has) return false;
    if (info.lifetime || o.refill_lifetime) return true;
    const days = info.days || Number(o.refill_days) || 0;
    if (!days) return o.can_refill === undefined;
    const base = Date.parse(o.completed_at || o.created_at || '');
    if (isNaN(base)) return true;
    return Date.now() <= base + days * 86400000;
  }
  function reportOptions(o) {
    const k = stKey(o.status), opts = [];
    // Partial/Canceled/Rejected/Refunded: কোনো Report বাটন/পেইজ নেই (ব্যবহারকারীর নিয়ম)
    if (k === 'Partial' || k === 'Canceled' || /refund/i.test(String(o.status || ''))) return opts;
    if (k === 'Completed') {
      const canFake = o.can_fake_complete === true || o.can_fake_complete === undefined;
      if (canFake) opts.push({ act: 'fakecomplete', icon: 'flag', title: 'Fake Complete',
        sub: 'অর্ডার সম্পন্ন দেখালেও কাজটি ঠিকমতো পৌঁছায়নি। যাচাই করে প্রয়োজনীয় ব্যবস্থা নেওয়ার অনুরোধ পাঠান।', kind: '' });
      if (canShowRefill(o)) {
        const wait = Number(o.refill_next_ms) > Date.now();
        opts.push({ act: 'refill', icon: 'sync', title: 'Refill',
          sub: wait ? ('আবার রিফিলের অনুরোধ পাঠানো যাবে ' + waitLabel(o.refill_next_ms) + ' পরে।') : 'কাজ কমে গেলে কমে যাওয়া অংশ আবার পূরণ করে দেওয়ার অনুরোধ পাঠান।',
          kind: '', disabled: wait });
      }
      return opts;
    }
    if (k === 'Pending' || k === 'In progress') {
      // Pending আর In Progress/Processing — দুটোতেই Cancel + Speed Up সবসময়
      const cancelKind = o.can_cancel || 'request';
      opts.push({ act: 'cancel', icon: 'x', title: 'Cancel',
        sub: cancelKind === 'instant' ? 'এই অর্ডারটি বাতিল করে দিন। টাকা আপনার ওয়ালেটে ফেরত যাবে।' : 'এই অর্ডারটি বাতিল করে দেওয়ার অনুরোধ পাঠান।',
        kind: String(cancelKind) });
      opts.push({ act: 'speedup', icon: 'bolt', title: 'Speed Up',
        sub: 'অর্ডারটি যেন দ্রুত শুরু হয় এবং তাড়াতাড়ি সম্পন্ন হয়, সেই অনুরোধ পাঠান।', kind: '' });
    }
    return opts;
  }
  let repOpen = false, repOrder = null, repPick = null;
  function closeReport() {
    repOpen = false; repOrder = null; repPick = null;
    const rp = $('ohReport'), main = $('ohMain');
    if (rp) rp.hidden = true;
    if (main && token()) main.hidden = false;
    document.removeEventListener('keydown', reportKey, true);
    window.scrollTo(0, 0);
  }
  function reportKey(e) { if (e.key === 'Escape') closeReport(); }
  function openReport(id) {
    const o = window.PB_ORDERS && window.PB_ORDERS.get(id);
    if (!o) return;
    const opts = reportOptions(o);
    if (!opts.length) { showMsg('এই অর্ডারে রিপোর্ট করা যাবে না।', false); return; }
    repOpen = true; repOrder = o; repPick = null;
    const name = o.service_name || pbCode(o.service_code) || '';
    const lv = liveMap[String(o.order_id)];
    const scRaw = (lv && lv.start_count != null && lv.start_count !== '') ? lv.start_count : o.start_count;
    $('ohRepTitle').textContent = 'অর্ডার ' + did(o);
    $('ohRepSvc').textContent = name;
    $('ohRepStatus').textContent = stKey(o.status) === 'In progress' ? 'In progress' : statusLabel(o.status);
    $('ohRepQty').textContent = num(Number(o.quantity) || 0);
    $('ohRepCharge').textContent = '৳' + chg(o.amount);
    $('ohRepStart').textContent = (scRaw == null || scRaw === '' || isNaN(Number(scRaw))) ? '—' : num(Number(scRaw));
    $('ohRepNote').value = '';
    const res = $('ohRepRes'); res.hidden = true; res.textContent = '';
    $('ohRepOpts').innerHTML = opts.map(function (x) {
      return '<button type="button" class="ohx-repopt" role="radio" aria-checked="false" data-ract="' + x.act + '" data-rkind="' + esc(x.kind) + '"' + (x.disabled ? ' disabled' : '') + '>' +
        '<span class="ic">' + oci(x.icon, 'ohx-repic') + '</span>' +
        '<span class="tx"><b>' + x.title + '</b><small>' + esc(x.sub) + '</small></span><span class="radio"></span></button>';
    }).join('');
    const send = $('ohRepSend'); send.disabled = true; send.textContent = 'অনুরোধ পাঠান';
    $('ohRepForm').hidden = false;
    $('ohRepSuccess').hidden = true;
    $('ohMain').hidden = true;
    $('ohReport').hidden = false;
    document.addEventListener('keydown', reportKey, true);
    window.scrollTo(0, 0);
    const first = $('ohRepOpts').querySelector('.ohx-repopt:not([disabled])');
    try { if (first) first.focus(); } catch (e) {}
  }
  async function submitReport() {
    if (!repOrder || !repPick) return;
    const o = repOrder, pick = repPick;
    if (pick.act === 'cancel' && pick.kind === 'instant' && !window.confirm(did(o) + ' নম্বর অর্ডার বাতিল করবেন? টাকা আপনার ওয়ালেটে ফেরত যাবে।')) return;
    const send = $('ohRepSend'), res = $('ohRepRes');
    send.disabled = true; send.textContent = 'পাঠানো হচ্ছে…';
    const r = await runAction(pick.act, String(o.order_id), $('ohRepNote').value.trim());
    if (r.ok) {
      const title = (reportOptions(o).find((x) => x.act === pick.act) || {}).title || pick.act;
      $('ohRepSuccessText').textContent = 'অর্ডার ' + did(o) + '-এর জন্য ' + title + ' অনুরোধ গ্রহণ করা হয়েছে। ' + r.text;
      $('ohRepForm').hidden = true;
      $('ohRepSuccess').hidden = false;
      window.scrollTo(0, 0);
    } else {
      res.hidden = false; res.textContent = r.text; res.className = 'pb-rp-res err';
      send.disabled = false; send.textContent = 'অনুরোধ পাঠান';
    }
    load(true);
  }
  // Details sheet (ডেমোর মতো): Partial/Canceled-এ Report-ও নেই, Refill-ও নেই
  function closeDetails() {
    const ov = document.getElementById('pbOhDetails');
    if (ov) ov.remove();
  }
  function openDetails(id) {
    const o = window.PB_ORDERS && window.PB_ORDERS.get(id);
    if (!o) return;
    closeDetails();
    const k = stKey(o.status);
    const noRep = k === 'Partial' || k === 'Canceled' || /refund/i.test(String(o.status || ''));
    const name = o.service_name || pbCode(o.service_code) || '';
    const q = Number(o.quantity) || 0;
    const lv = liveMap[String(o.order_id)];
    const scRaw = (lv && lv.start_count != null && lv.start_count !== '') ? lv.start_count : o.start_count;
    let remains = null;
    if (k === 'Completed') remains = 0;
    else if (k === 'Pending') remains = q;
    else if (lv && lv.live && lv.remains != null && lv.remains !== '') remains = Number(lv.remains);
    const ov = document.createElement('div');
    ov.id = 'pbOhDetails';
    ov.className = 'pb-rp-ov';
    ov.innerHTML = '<div class="pb-rp ohx-sheet" role="dialog" aria-modal="true" aria-label="Order details">' +
      '<h3 class="pb-rp-t">Order ' + esc(did(o)) + '</h3>' +
      '<p class="pb-rp-s">' + esc(name) + ' · Quantity ' + num(q) + ' · Charge ৳' + esc(chg(o.amount)) +
      ' · Start count ' + ((scRaw == null || scRaw === '' || isNaN(Number(scRaw))) ? '—' : num(Number(scRaw))) +
      ' · Remains ' + (remains == null ? '—' : num(remains)) + (noRep ? '।' : '। Report বাটনে চাপলে রিপোর্ট পেইজ খুলবে।') + '</p>' +
      (noRep ? '' : '<div class="ohx-sheetrow">' +
        (reportOptions(o).length ? '<button type="button" id="ohDetReport">⚑ Report</button>' : '') +
        (canShowRefill(o) ? '<button type="button" id="ohDetRefill">♻ Refill</button>' : '') + '</div>') +
      '<div class="ohx-sheetrow"><button type="button" class="primary" id="ohDetClose">বন্ধ করুন</button>' +
      '<button type="button" id="ohDetBuy">🛒 Buy now</button></div></div>';
    document.body.appendChild(ov);
    ov.addEventListener('click', function (e) { if (e.target === ov) closeDetails(); });
    ov.querySelector('#ohDetClose').addEventListener('click', closeDetails);
    ov.querySelector('#ohDetBuy').addEventListener('click', function () {
      closeDetails();
      if (window.PB_nav && PB_nav.go) PB_nav.go('new-order');
    });
    const rb = ov.querySelector('#ohDetReport');
    if (rb) rb.addEventListener('click', function () { closeDetails(); openReport(String(o.order_id)); });
    const fb = ov.querySelector('#ohDetRefill');
    if (fb) fb.addEventListener('click', function () {
      closeDetails();
      doAction({ dataset: { act: 'refill', id: String(o.order_id) }, disabled: false, textContent: 'Refill' });
    });
  }

  function shortLink(l) { return String(l || '').replace(/^https?:\/\//i, ''); }

  // ---------- list state (demo: 5 orders per page, numbered pager) ----------
  let page = 1;
  const PER = 10;
  const liveMap = {};      // order_id -> { start_count, remains, live, ts }
  let liveBusy = false;

  const ACTIVE = ['pending', 'processing'];
  const lc = (v) => String(v || '').toLowerCase();
  function toDate(v) { const d = new Date(String(v || '')); return isNaN(d.getTime()) ? null : d; }
  function money(v) { const n = Number(v); return isNaN(n) ? String(v == null ? '' : v) : (n % 1 ? n.toFixed(2) : String(n)); }

  const FILTER_LABELS = { All: 'All', Pending: 'Pending', 'In progress': 'In Progress', Completed: 'Completed', Partial: 'Partial', Processing: 'Processing', Canceled: 'Canceled' };
  function counts() {
    const c = { All: all.length, Pending: 0, 'In progress': 0, Completed: 0, Partial: 0, Processing: 0, Canceled: 0 };
    all.forEach((o) => {
      const k = stKey(o.status);
      if (c[k] !== undefined) c[k]++;
    });
    document.querySelectorAll('.pb-oh-f').forEach((el) => {
      const k = el.dataset.st;
      el.setAttribute('aria-label', (FILTER_LABELS[k] || k) + ' (' + (c[k] || 0) + ' orders)');
    });
  }

  function filtered() {
    const q = ($('ohSearch').value || '').trim().toLowerCase().replace(/^#/, '');
    const rows = all.filter((o) => {
      // Processing আর In Progress আমাদের সিস্টেমে একই অবস্থা
      const fk = filter === 'Processing' ? 'In progress' : filter;
      if (filter !== 'All' && stKey(o.status) !== fk) return false;
      if (!q) return true;
      return (String(o.order_id) + ' ' + did(o) + ' ' + o.link + ' ' + o.service_name + ' ' + pbCode(o.service_code) + ' ' + o.status + ' ' + o.created_at).toLowerCase().indexOf(q) !== -1;
    });
    const ts = (o) => { const d = toDate(o.created_at); return d ? d.getTime() : 0; };
    rows.sort((x, y) => ts(y) - ts(x));
    return rows;
  }

  function num(v) { return Number(v).toLocaleString('en-US'); }

  // Ask the server for Remaining/status of active orders on screen (max 8, active first).
  // Start count সেভ করা তথ্য থেকেই আসে — সেভ থাকা Completed/Partial অর্ডারের
  // জন্য লাইভ চাওয়া হয় না; সেভ না থাকলেই একবার চাওয়া হয় (সার্ভার সেভ করে রাখে)।
  async function loadLive() {
    if (liveBusy || !token()) return;
    const rank = { pending: 0, processing: 0, 'in progress': 0, partial: 1, completed: 2 };
    const ids = filtered().slice((page - 1) * PER, page * PER)
      .filter((o) => rank[lc(o.status)] !== undefined)
      .filter((o) => rank[lc(o.status)] === 0 || o.start_count == null || o.start_count === '')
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
        ids.forEach((id) => { const it = d.items[id]; liveMap[id] = Object.assign({ live: false }, it || {}, { ts: Date.now() });
          const o = all.find((x) => String(x.order_id) === id);
          if (o && it && it.start_count != null && it.start_count !== '') o.start_count = Number(it.start_count);
          if (o && it && it.live && it.status && stKey(o.status) !== stKey(it.status)) o.status = it.status; });
        counts(); saveOrdersCache();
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
  // ---------- order card icons (the Report dialog uses these) ----------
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
  // ---------- order card: exactly the demo layout ----------
  // Top: #ID + status pill + date + Refill/Cancel. Service + link.
  // Meta grid: Quantity / Delivered / Remaining / Charge. Progress bar + "% complete".
  function pillFor(o, dispStatus) {
    const k = stKey(dispStatus || o.status);
    const map = { Completed: ['Completed', 'green'], 'In progress': ['In Progress', 'blue'], Partial: ['Partial', 'orange'], Pending: ['Pending', 'grey'], Canceled: ['Canceled', 'red'] };
    const m = map[k] || [statusLabel(o.status) || k, 'grey'];
    return '<span class="oh-pill ' + m[1] + '">' + esc(m[0]) + '</span>';
  }
  function miniBox(label, value) {
    return '<div><small>' + label + '</small><b title="' + esc(value) + '">' + esc(value) + '</b></div>';
  }
  const PLATS = [
    [/facebook/i, 'f', '#1877F2'], [/instagram/i, '◎', 'linear-gradient(45deg,#f59e0b,#ec4899,#8b5cf6)'],
    [/youtube/i, '▶', '#FF0000'], [/tiktok/i, '♪', '#111827'], [/telegram/i, '✈', '#229ED9'],
    [/twitter|\bX\b/i, 'X', '#111827'], [/whatsapp/i, '✆', '#25D366']
  ];
  function platIcon(name) {
    for (const p of PLATS) if (p[0].test(name)) return '<span class="oh-plat" style="background:' + p[2] + '" aria-hidden="true">' + p[1] + '</span>';
    return '<span class="oh-plat" style="background:#0EA5E9" aria-hidden="true">•</span>';
  }
  const selectedIds = new Set();
  function paintSelection() {
    const c = $('ohSelCount'), cp = $('ohCopyIds');
    if (c) c.textContent = String(selectedIds.size);
    if (cp) cp.disabled = false;
  }
  function statusBtn(o, dispStatus) {
    const k = stKey(dispStatus || o.status);
    const map = { Completed: ['✓ Completed', 'completed'], 'In progress': ['✦ In progress', 'progress'],
      Partial: ['◐ Partial', 'partial'], Pending: ['◷ Pending', 'pending'], Canceled: ['⊘ Canceled', 'canceled'] };
    const m = map[k] || [statusLabel(o.status) || k, 'pending'];
    return '<button type="button" class="ohx-st st-' + m[1] + '" disabled>' + esc(m[0]) + '</button>';
  }
  function ocHtml(o) {
    const id = esc(o.order_id);
    const name = o.service_name || pbCode(o.service_code) || 'Order';
    const code = pbCode(o.service_code);
    const link = o.link ? esc(o.link) : '';
    const q = Number(o.quantity) || 0;
    const charge = '৳' + esc(chg(o.amount));
    const lv = liveMap[String(o.order_id)];
    const dispStatus = (lv && lv.live && lv.status) ? lv.status : o.status;
    const k = stKey(dispStatus);
    let remains = null;
    if (k === 'Completed') remains = 0;
    else if (k === 'Pending') remains = q;
    else if (lv && lv.live && lv.remains != null && lv.remains !== '') remains = Number(lv.remains);
    const scRaw = (lv && lv.start_count != null && lv.start_count !== '') ? lv.start_count : o.start_count;
    const sc = (scRaw != null && scRaw !== '' && !isNaN(Number(scRaw))) ? Number(scRaw) : null;
    const rep = reportOptions(o).length
      ? '<button type="button" class="ohx-reportbtn" data-act="report" data-id="' + id + '">⚑ Report</button>' : '';
    const acts = k === 'Partial'
      ? '<div class="ohx-actions">' + statusBtn(o, dispStatus) +
        '<button type="button" class="ohx-details" data-extra="1" data-id="' + id + '">▤ Additional data</button></div>' +
        '<button type="button" class="ohx-fullbtn" data-det="1" data-id="' + id + '">👁 Details</button>'
      : '<div class="ohx-actions">' + statusBtn(o, dispStatus) +
        '<button type="button" class="ohx-details" data-det="1" data-id="' + id + '">👁 Details</button></div>' + rep;
    return '<article class="ohx-card">' +
      '<div class="ohx-cardhead">' +
        '<input type="checkbox" class="oh-sel" data-sel="' + esc(did(o)) + '" aria-label="Select order ' + esc(did(o)) + '"' + (selectedIds.has(did(o)) ? ' checked' : '') + '>' +
        platIcon(name) +
        '<span class="ohx-idpill">' + esc(did(o)) + '</span>' +
        '<button type="button" class="ohx-copybtn" data-copyid="' + esc(did(o)) + '">⧉ Copy</button>' +
      '</div>' +
      '<div class="ohx-svc">' + (code ? '<small>♡ ' + esc(code) + '</small>' : '') + '<b>' + esc(name) + '</b></div>' +
      (link ? '<div class="ohx-link" title="' + link + '">🔗 <span>' + link + '</span></div>' : '') +
      '<div class="ohx-daterow"><div class="d">Date 📅 ' + esc(fmtDate(o.created_at)) + '</div>' +
        '<button type="button" class="ohx-buy" data-buy="1">🛒 Buy now</button></div>' +
      '<div class="ohx-grid">' +
        '<div class="ohx-stat"><small>Quantity</small><b>' + num(q) + '</b></div>' +
        '<div class="ohx-stat"><small>Charge</small><b>' + charge + '</b></div>' +
        '<div class="ohx-stat"><small>Start count</small><b>' + (sc == null ? '—' : num(sc)) + '</b></div>' +
        '<div class="ohx-stat"><small>Remains</small><b>' + (remains == null ? '—' : num(remains)) + '</b></div>' +
      '</div>' + acts +
    '</article>';
  }
  function dateGroupLabel(o) {
    const d = toDate(o.created_at);
    if (!d) return '';
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return String(d.getDate()).padStart(2, '0') + ' ' + months[d.getMonth()] + ' ' + d.getFullYear();
  }
  function cardsHtml(list) {
    let last = '', html = '';
    list.forEach((o) => {
      const g = dateGroupLabel(o);
      if (g && g !== last) { last = g; html += '<div class="ohx-date"><i>📅</i>' + esc(g) + '</div>'; }
      html += ocHtml(o);
    });
    return html;
  }

  function render(fromLive) {
    const rows = filtered();
    const pages = Math.max(1, Math.ceil(rows.length / PER));
    if (page > pages) page = pages;
    const part = rows.slice((page - 1) * PER, page * PER);
    $('ohList').innerHTML = part.length ? cardsHtml(part) : '';
    const em = $('ohEmpty');
    em.hidden = rows.length > 0;
    if (!rows.length) em.textContent = loading ? 'Loading…' : 'কোনো অর্ডার পাওয়া যায়নি।';
    const pg = $('ohPager');
    if (pg) {
      let html = '';
      for (let i = 1; i <= pages; i++) html += '<button type="button" data-opage="' + i + '" class="' + (i === page ? 'active' : '') + '">' + i + '</button>';
      if (page < pages) html += '<button type="button" data-opage="' + (page + 1) + '">Next</button>';
      pg.innerHTML = pages > 1 ? html : '';
    }
    if (!fromLive) loadLive();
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
    guest.hidden = true; main.hidden = repOpen;
    if (loading) return;
    if (!force && all.length && Date.now() - loadedAt < 20000) { render(); return; }
    loading = true;
    let failed = false;
    if (window.PB_A11Y) PB_A11Y.busy($('ohList'), true);
    ohOk();
    if (!all.length) {
      const cached = readOrdersCache();
      if (cached && cached.length) { all = cached; counts(); }
    }
    render();   // ক্যাশ/আগের ডেটা সঙ্গে সঙ্গে, নতুনটা ব্যাকগ্রাউন্ডে
    try {
      const url = apiUrl();
      if (!url) throw new Error('API is not configured');
      const ctl = ('AbortController' in window) ? new AbortController() : null;
      const tm = ctl ? setTimeout(() => ctl.abort(), 20000) : null;
      let res;
      try {
        res = await fetch(url, {
          method: 'POST', mode: 'cors',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({ action: 'wallet_auth', sub: 'orders', token: token() }),
          signal: ctl ? ctl.signal : undefined
        });
      } finally { if (tm) clearTimeout(tm); }
      const d = await res.json();
      if (d && d.ok) {
        all = (d.orders || []).filter(function (o) { return String(o.service_code || '').toUpperCase() !== 'TOPUP'; });
        loadedAt = Date.now();
        saveOrdersCache();
        showMsg('', true);
      } else if (d && d.error === 'auth') {
        all = [];
        try { localStorage.removeItem(ordersCacheKey()); } catch (e) {}
        guest.hidden = false; main.hidden = true; repOpen = false; const rp0 = $('ohReport'); if (rp0) rp0.hidden = true;
      } else {
        failed = true;
        if (all.length) showMsg('নতুন তথ্য আনা যায়নি, আগের তথ্য দেখানো হচ্ছে। আবার চেষ্টা করা হবে।', false);
        else ohFail((d && (d.message || d.error)) || 'Failed to load. Please try again.');
      }
    } catch (e) {
      failed = true;
      if (all.length) showMsg('নতুন তথ্য আনা যায়নি, আগের তথ্য দেখানো হচ্ছে। আবার চেষ্টা করা হবে।', false);
      else ohFail('Network problem. Check your internet and try again.');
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
      page = 1;
      document.querySelectorAll('.pb-oh-f').forEach((x) => { x.classList.toggle('active', x === b); x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
      render();
    });
    const reset = () => { page = 1; render(); };
    $('ohSearch').addEventListener('input', reset);
    $('ohSearch').addEventListener('keydown', (e) => { if (e.key === 'Enter') reset(); });
    $('ohPager').addEventListener('click', (e) => {
      const b = e.target.closest('[data-opage]');
      if (!b) return;
      page = +b.dataset.opage;
      render();
    });
    $('ohList').addEventListener('click', async (e) => {
      if (e.target.closest('[data-buy]')) { if (window.PB_nav && PB_nav.go) PB_nav.go('new-order'); return; }
      const cp = e.target.closest('[data-copyid]');
      if (cp) {
        try { await navigator.clipboard.writeText(cp.dataset.copyid); showMsg('কপি হয়েছে: ' + cp.dataset.copyid, true); }
        catch (err) { showMsg(cp.dataset.copyid, true); }
        return;
      }
      const det = e.target.closest('[data-det],[data-extra]');
      if (det) { openDetails(det.dataset.id); return; }
      const b = e.target.closest('button[data-act]');
      if (b) doAction(b);
    });
    if ($('ohBack')) $('ohBack').addEventListener('click', () => { if (window.PB_nav && PB_nav.go) PB_nav.go('dashboard'); });
    document.querySelectorAll('[data-ohgo]').forEach((b) => b.addEventListener('click', () => {
      if (window.PB_nav && PB_nav.go) PB_nav.go(b.dataset.ohgo);
    }));
    if ($('ohSearchBtn')) $('ohSearchBtn').addEventListener('click', reset);
    if ($('ohSelAll')) $('ohSelAll').addEventListener('change', (e) => {
      filtered().forEach((o) => {
        if (e.target.checked) selectedIds.add(did(o)); else selectedIds.delete(did(o));
      });
      document.querySelectorAll('#ohList .oh-sel').forEach((c) => { c.checked = e.target.checked; });
      paintSelection();
    });
    if ($('ohRepBack')) $('ohRepBack').addEventListener('click', closeReport);
    document.querySelectorAll('[data-ohrepback]').forEach((b) => b.addEventListener('click', closeReport));
    if ($('ohRepOpts')) $('ohRepOpts').addEventListener('click', (e) => {
      const b = e.target.closest('.ohx-repopt');
      if (!b || b.disabled) return;
      repPick = { act: b.dataset.ract, kind: b.dataset.rkind };
      $('ohRepOpts').querySelectorAll('.ohx-repopt').forEach((x) => {
        const on = x === b; x.classList.toggle('sel', on); x.setAttribute('aria-checked', on ? 'true' : 'false');
      });
      $('ohRepSend').disabled = false;
    });
    if ($('ohRepSend')) $('ohRepSend').addEventListener('click', submitReport);
    $('ohList').addEventListener('change', (e) => {
      const c = e.target.closest('.oh-sel');
      if (!c) return;
      if (c.checked) selectedIds.add(c.dataset.sel); else selectedIds.delete(c.dataset.sel);
      paintSelection();
    });
    if ($('ohNewOrder')) $('ohNewOrder').addEventListener('click', () => { if (window.PB_nav && PB_nav.go) PB_nav.go('new-order'); });
    if ($('ohCopyIds')) $('ohCopyIds').addEventListener('click', async () => {
      if (!selectedIds.size) { showMsg('আগে অর্ডার সিলেক্ট করুন।', false); return; }
      const text = Array.from(selectedIds).join(', ');
      try { await navigator.clipboard.writeText(text); showMsg('অর্ডার আইডি কপি হয়েছে: ' + text, true); }
      catch (e) { showMsg(text, true); }
    });
    $('ohLoginBtn').addEventListener('click', openWallet);
    document.addEventListener('pb:orders-open', () => load(true));
    // quietly refresh while the page is open and something is still in progress
    setInterval(() => {
      const v = $('orders-view');
      if (!v || v.style.display === 'none' || document.visibilityState !== 'visible' || loading) return;
      if (all.some((o) => ACTIVE.indexOf(lc(o.status)) !== -1)) load(true);
    }, 30000);
  }
  wire();
  // deep link /#orders (the sidebar router ran before this file loaded)
  if ((location.hash || '') === '#orders') load(true);
  if (token()) setTimeout(() => load(false), 800);   // ইনস্ট্যান্ট হিস্ট্রির জন্য আগেই ক্যাশ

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
      saveOrdersCache();
      render();
    },
    // পরের load(false) যাতে ক্যাশ না ধরে, ফ্রেশ তালিকা আনে
    invalidate: function () { loadedAt = 0; },
    reportOptions: reportOptions,
    canShowRefill: canShowRefill,
    openReport: openReport
  };
})();
