/* ==========================================================
   app-tickets.js — Layer 3: the Tickets page.
   - Category / Subcategory form ("Orders" shows the Subcategory)
   - Optional screenshots (compressed with compressProofImage)
   - Submit → Google Apps Script "ticket_create"
   - "My tickets" list + search, with admin replies
   The site has no login, so a visitor's tickets are remembered on this
   device (random ticket IDs in localStorage) and looked up by those IDs.
   Depends on: app-core.js (sheetApi, escapeHtml, isValidMobile,
   PB_SUPPORT) and app-proof-upload.js (compressProofImage).
   ========================================================== */
(function () {
  const $ = (id) => document.getElementById(id);
  const view = $('tickets-view');
  if (!view) return;

  const LS_TICKETS = 'pb_tickets_v1';      // [{ticket_id, created_at, category, subcategory, order_id, message, status}]
  const LS_SEEN = 'pb_tickets_seen_v1';    // { ticket_id: replied_at already read }
  const LS_MOBILE = 'pb_ticket_mobile_v1';
  const MAX_FILES = 3;
  const COOLDOWN_MS = 20000;

  const el = {
    category: $('tkCategory'), subWrap: $('tkSubWrap'), sub: $('tkSub'),
    orderId: $('tkOrderId'), orderHint: $('tkOrderHint'),
    message: $('tkMessage'), files: $('tkFiles'), attachBtn: $('tkAttachBtn'),
    fileList: $('tkFileList'), msg: $('tkMsg'), submit: $('tkSubmit'),
    search: $('tkSearch'), searchBtn: $('tkSearchBtn'), list: $('tkList'),
    tgCard: $('tkTelegramCard'), tgLink: $('tkTelegramLink'), filters: $('tkFilters'),
    subLbl: document.querySelector('#tkSubmit .rf-tk-sublbl') || $('tkSubmit'),
    badge: $('pbTicketBadge'), hint: $('tkHint'), orderInfo: $('tkOrderInfo'),
    subNote: $('tkSubNote'), listView: $('tkListView'), detailView: $('tkDetailView'), back: $('tkBack'),
    thread: $('tkThread'), info: $('tkInfo'), dTitle: $('tkDTitle'), replyBox: $('tkReplyBox')
  };

  let pickedFiles = [];          // File objects
  let pendingTicketId = null;    // kept across retries so a resend never duplicates
  let lastSubmitAt = 0;
  let serverData = {};           // ticket_id -> latest server copy

  // ---------- storage helpers (all guarded: private mode can throw) ----------
  function lsGet(key, fallback) {
    try { const v = JSON.parse(localStorage.getItem(key)); return v == null ? fallback : v; } catch (_) { return fallback; }
  }
  function lsSet(key, val) { try { localStorage.setItem(key, JSON.stringify(val)); } catch (_) {} }
  // Tickets belong to the logged-in ACCOUNT (the server matches them by the session's mobile number), never to this browser.
  let accountList = [];
  const sessToken = () => { try { return localStorage.getItem('pb_wallet_token') || ''; } catch (_) { return ''; } };
  async function fetchMine() {
    const api = sheetApi(), token = sessToken();
    if (!api || !token) return null;
    const res = await fetch(api, { method: 'POST', mode: 'cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'ticket_list_me', token }) });
    return res.json();
  }

  function newTicketId() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let id = 'TK-';
    for (let i = 0; i < 8; i++) id += chars[Math.floor(Math.random() * chars.length)];
    return id;
  }

  // ---------- smart hints + order status lookup ----------
  const HINTS = {
    'Orders|Refill': 'Refill is only given for services tagged Refill / Guarantee, and only if the count drops after the order is Completed. Without the tag, refill does not apply.',
    'Orders|Partial / Cancel': 'An order that has already started may not be cancellable. No refund for a wrong link or wrong quantity — write the reason in the message.',
    'Orders|Speed up': 'Orders can start late during busy periods. First check the status below with the Order ID — if it is Processing/In progress, the order is running.',
    'Payments': 'Write the payment method (bKash/Nagad/Rocket/Binance), Transaction ID and amount in the message. Attaching a payment screenshot speeds up verification.',
    'Services': 'Write the code or name of the service you are asking about in the message.'
  };
  function syncHint() {
    const key = el.category.value === 'Orders' ? 'Orders|' + el.sub.value : el.category.value;
    const t = HINTS[key];
    if (!el.hint) return;
    el.hint.hidden = !t;
    if (t) el.hint.textContent = t;
  }

  // ---------- ধাপ ১৭: অগ্রগতি কার্ড + অ্যাকশন গ্রিড (can_* ফ্ল্যাগ দেখে) ----------
  const EMPTY_INFO = '<span class="pb-muted">Select an order to see its status here.</span>';
  const FLAG_KEY = { 'Refill': 'can_refill', 'Partial / Cancel': 'can_cancel', 'Speed up': 'can_speedup' };
  const NO_NOTE = { 'Refill': 'Refill is not available for this order now', 'Partial / Cancel': 'Cancel is not available for this order now', 'Speed up': 'Speed up is not available for this order now' };
  let knownOrder = null;          // লগইন করা ব্যবহারকারীর অর্ডার তালিকা থেকে (ফ্ল্যাগসহ)

  /** 'ok' | 'no' | 'unknown' — ফ্ল্যাগ না থাকলে (লগইন নেই / অর্ডার নিজের নয় / ব্যাকএন্ডে ফ্ল্যাগ এখনো নেই) 'unknown' */
  function flagState(order, sub) {
    const k = FLAG_KEY[sub];
    if (!k) return 'ok';
    if (!order || (!('can_refill' in order) && !('can_cancel' in order))) return 'unknown';
    if (!(k in order)) return 'unknown';
    const v = order[k];
    return (v === true || (typeof v === 'string' && v !== '')) ? 'ok' : 'no';
  }
  function paintActs() {
    // Options the order cannot use right now are disabled, with a short reason underneath.
    const off = [];
    Array.from(el.sub.options).forEach((o) => {
      const no = flagState(knownOrder, o.value) === 'no';
      o.disabled = no;
      if (no && FLAG_KEY[o.value]) off.push(o.value === 'Partial / Cancel' ? 'Cancel' : o.value);
    });
    if (flagState(knownOrder, el.sub.value) === 'no') el.sub.value = 'Other';
    if (el.subNote) {
      el.subNote.hidden = !off.length;
      el.subNote.textContent = off.length ? 'Not available for this order now: ' + off.join(', ') : '';
    }
    syncHint();
  }
  el.sub.addEventListener('change', paintActs);

  const STEPS = ['Pending', 'Processing', 'Completed'];
  function stepIndex(st) {
    const s = String(st || '').toLowerCase();
    if (s === 'pending') return 0;
    if (s === 'in progress' || s === 'processing') return 1;
    if (s === 'completed') return 2;
    return -1;   // Partial / Canceled / Refunded — ধাপ-রেখা নেই, শুধু ব্যাজ
  }
  function stClass(st) {
    const s = String(st || '').toLowerCase();
    return s === 'completed' ? 'st-completed' : (s === 'partial' ? 'st-partial' : (/cancel|refund/.test(s) ? 'st-canceled' : (s === 'pending' ? 'st-pending' : 'st-processing')));
  }
  function progressHtml(d, order) {
    const idx = stepIndex(d.status);
    let steps = '';
    if (idx >= 0) {
      steps = '<ol class="pb-steps" aria-label="Order progress">' + STEPS.map((s, i) =>
        '<li class="' + (i < idx ? 'done' : (i === idx ? 'current' : '')) + '"' + (i === idx ? ' aria-current="step"' : '') + '>' + s + '</li>').join('') + '</ol>';
    }
    let can = '';
    if (order && ('can_refill' in order || 'can_cancel' in order)) {
      const ok = Object.keys(FLAG_KEY).filter((s) => flagState(order, s) === 'ok').map((s) => s === 'Partial / Cancel' ? 'Cancel' : s);
      can = '<span class="pb-can">' + (ok.length ? 'Available now: ' + escapeHtml(ok.join(' · ')) : 'No actions available right now') + '</span>';
    }
    return '<b>' + escapeHtml(d.service_name || 'Order') + '</b>' +
      '<span>Quantity: ' + escapeHtml(d.quantity || '-') + (d.created_at ? ' · ' + escapeHtml(String(d.created_at).slice(0, 10)) : '') + '</span>' +
      '<span class="pb-st-pill ' + stClass(d.status) + '">' + escapeHtml(d.status || '-') + '</span>' + steps + can;
  }

  let lookupSeq = 0;
  let lookupTimer = null;
  const prog = $('tkProgress');
  function busy(on) { if (window.PB_A11Y) PB_A11Y.busy(prog, on); }
  function showOrderInfo(html, cls, isAlert) {
    el.orderInfo.className = 'pb-order-info' + (cls ? ' ' + cls : '');
    if (isAlert) el.orderInfo.setAttribute('role', 'alert'); else el.orderInfo.removeAttribute('role');
    el.orderInfo.innerHTML = html || EMPTY_INFO;
  }
  function clearKnown() { knownOrder = null; paintActs(); }
  function sessMobileNow() { try { return (localStorage.getItem('pb_wallet_mobile') || '').replace(/\D/g, ''); } catch (_) { return ''; } }
  async function lookupOrder() {
    const id = el.orderId.value.trim().toUpperCase();
    if (!/^(\d{3,12}|PB-[A-Z0-9-]{8,})$/.test(id)) { showOrderInfo(''); busy(false); clearKnown(); return; }
    const api = sheetApi();
    if (!api) return;
    const seq = ++lookupSeq;
    showOrderInfo('Looking up order…'); busy(true);
    try {
      const res = await fetch(api + '?order_id=' + encodeURIComponent(id) + (sessMobileNow() ? '&mobile=' + encodeURIComponent(sessMobileNow()) : '') + (sessToken() ? '&token=' + encodeURIComponent(sessToken()) : ''));
      const d = await res.json();
      if (seq !== lookupSeq) return; // a newer lookup is running
      if (!d || d.error) { busy(false); clearKnown(); showOrderInfo('This Order ID was not found — please check the ID again.', 'warn', true); return; }
      let o = null;
      try { if (window.PB_ORDERS) { await PB_ORDERS.ensure(); o = PB_ORDERS.get(id); } } catch (_) {}
      if (seq !== lookupSeq) return;
      knownOrder = o; paintActs();
      busy(false);
      // Only show harmless fields (never the link, TrxID or phone number)
      showOrderInfo(progressHtml(d, o), 'ok');
    } catch (_) {
      if (seq === lookupSeq) {
        busy(false); clearKnown();
        showOrderInfo('<span>Network problem. Could not fetch the order status.</span><button type="button" class="pb-retry" data-pb-retry="lookup">Try again</button>', 'warn', true);
      }
    }
  }
  el.orderId.addEventListener('input', () => { clearTimeout(lookupTimer); lookupTimer = setTimeout(lookupOrder, 500); });
  el.orderId.addEventListener('blur', lookupOrder);

  // ---------- form behaviour ----------
  function syncCategory() {
    const isOrders = el.category.value === 'Orders';
    el.subWrap.hidden = !isOrders;                       // Subcategory only for Orders
    el.orderHint.textContent = isOrders ? '(required)' : '(optional)';
    syncHint();
  }
  el.category.addEventListener('change', syncCategory);
  syncCategory();
  paintActs(); showOrderInfo('');

  if (window.PB_SUPPORT && PB_SUPPORT.telegram && el.tgCard && el.tgLink) {
    el.tgLink.href = PB_SUPPORT.telegram;
    el.tgCard.hidden = false;
  }

  function setMsg(text, kind) {
    el.msg.textContent = text || '';
    el.msg.className = 'pb-msg' + (text ? ' show ' + (kind || 'err') : '');
  }

  // ---------- attachments ----------
  function renderFiles() {
    el.fileList.innerHTML = pickedFiles.map((f, i) =>
      `<span class="pb-file-chip">${escapeHtml(f.name || 'image')}<button type="button" data-rm="${i}" aria-label="Remove file">&times;</button></span>`
    ).join('');
  }
  el.attachBtn.addEventListener('click', () => el.files.click());
  el.files.addEventListener('change', () => {
    const incoming = Array.from(el.files.files || []);
    el.files.value = '';
    for (const f of incoming) {
      if (pickedFiles.length >= MAX_FILES) { setMsg(`You can attach up to ${MAX_FILES} images.`); break; }
      if (f.type && !f.type.startsWith('image/')) { setMsg('Only images (screenshots) can be attached.'); continue; }
      pickedFiles.push(f);
    }
    renderFiles();
  });
  el.fileList.addEventListener('click', (e) => {
    const b = e.target.closest('[data-rm]');
    if (!b) return;
    pickedFiles.splice(Number(b.dataset.rm), 1);
    renderFiles();
  });

  // ---------- submit ----------
  async function submitTicket() {
    setMsg('');
    const category = el.category.value;
    const subcategory = category === 'Orders' ? el.sub.value : '';
    const orderId = el.orderId.value.trim().toUpperCase();
    const message = el.message.value.trim();

    if (!sessToken()) return setMsg('Please log in to open a ticket.');
    if (category === 'Orders' && !orderId) return setMsg('Enter the Order ID for an Orders ticket.');
    if (message.length < 5) return setMsg('Write a message.');
    if (Date.now() - lastSubmitAt < COOLDOWN_MS) {
      const wait = Math.ceil((COOLDOWN_MS - (Date.now() - lastSubmitAt)) / 1000);
      return setMsg('Please wait ' + wait + ' second' + (wait === 1 ? '' : 's') + ' and try again.');
    }

    const api = sheetApi();
    if (!api) return setMsg('Server is not configured.');

    // ধাপ ১১: লগইন করা ব্যবহারকারী নিজের অর্ডারে Refill/Cancel/Speed up চাইলে, টিকিটের সাথে একই সার্ভার-পথে (অর্ডার কার্ডের মতো) অনুরোধও যাবে
    const ACT_SUB = { 'Refill': 'refill', 'Partial / Cancel': 'cancel', 'Speed up': 'speedup' };
    const rawLs = (k) => { try { return localStorage.getItem(k) || ''; } catch (_) { return ''; } };
    const sessTok = rawLs('pb_wallet_token'), sessMobile = rawLs('pb_wallet_mobile').replace(/\D/g, '');
    const actSub = ACT_SUB[subcategory];
    const directAct = category === 'Orders' && actSub && sessTok && knownOrder &&
      (String(knownOrder.order_id).toUpperCase() === orderId || String(knownOrder.display_id || '').toUpperCase() === orderId) && flagState(knownOrder, subcategory) === 'ok';
    if (directAct && actSub === 'cancel' && knownOrder.can_cancel === 'instant' &&
        !window.confirm('Order ' + orderId + ' will be cancelled now and the money refunded to your wallet. Continue?')) return;

    el.submit.disabled = true;
    el.subLbl.textContent = 'Submitting…';
    try {
      // ছবিগুলো একসাথে কমপ্রেস হয় (একটা না পড়লে সেটা বাদ যায়, টিকিট আটকায় না)
      const files = (await Promise.all(pickedFiles.map(async (f) => {
        try {
          const c = await compressProofImage(f);
          return { base64: c.base64, mime: c.mime };
        } catch (_) { return null; }
      }))).filter(Boolean);
      if (!pendingTicketId) pendingTicketId = newTicketId();
      const payload = { action: 'ticket_create', ticket_id: pendingTicketId, category, subcategory, order_id: orderId, token: sessToken(), message, files, source: 'site', context: (location.hash || location.pathname) + ' · ' + window.innerWidth + 'x' + window.innerHeight };

      const res = await fetch(api, {
        method: 'POST', mode: 'cors',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!data || data.ok !== true) {
        setMsg((data && data.message) || 'The ticket was not submitted. Please try again.');
        return;
      }

      const doneTicketId = pendingTicketId;
      let actNote = '';
      if (directAct) {
        try {
          const ar = await fetch(api, {
            method: 'POST', mode: 'cors',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({ action: 'wallet_auth', sub: actSub, token: sessTok, order_id: String(knownOrder.order_id) })
          });
          const ad = await ar.json();
          if (ad && ad.error === 'auth') actNote = 'Session expired, so the direct request was not sent; an admin will review the ticket.';
          else if (ad && ad.ok) actNote = (ad.message || 'Request sent.');
          else actNote = ((ad && ad.message) || 'Direct request failed') + ' — an admin will review the ticket.';
        } catch (_) { actNote = 'Network problem: the direct request was not sent; an admin will review the ticket.'; }
      }

      // success — the list below is reloaded from the account on the server
      lastSubmitAt = Date.now();
      // সাথে সাথে তালিকায় দেখাই (Open) — loadTickets() পরে সার্ভারের সাথে মেলায়
      try {
        accountList.unshift({ ticket_id: doneTicketId, category: category, subcategory: subcategory, order_id: orderId, message: message, status: 'Open', created_at: new Date().toISOString(), thread: [] });
        renderList();
      } catch (_) {}
      const fileNote = (data.files_sent > 0 && data.files_saved < data.files_sent) ? ' তবে ' + (data.files_sent - data.files_saved) + 'টি স্ক্রিনশট যায়নি, আবার পাঠাতে পারেন।' : '';
      setMsg((category === 'Report' ? 'রিপোর্ট জমা হয়েছে। নম্বর: ' : 'Ticket submitted. Ticket ID: ') + doneTicketId + fileNote + (actNote ? ' — ' + actNote : ''), 'ok');
      pendingTicketId = null;
      el.orderId.value = ''; showOrderInfo(''); el.message.value = ''; pickedFiles = []; renderFiles();
      loadTickets();
    } catch (err) {
      // pendingTicketId is kept, so pressing Submit again can't create a duplicate
      setMsg('Network problem — please submit again.');
    } finally {
      el.submit.disabled = false;
      el.subLbl.textContent = 'Submit ticket';
    }
  }
  el.submit.addEventListener('click', submitTicket);

  // ---------- list + search ----------
  function merged() {
    return accountList;
  }
  function unreadCount(list) {
    const seen = lsGet(LS_SEEN, {});
    return list.filter((t) => t.admin_reply && seen[t.ticket_id] !== t.replied_at).length;
  }
  function updateBadge(list) {
    if (!el.badge) return;
    const n = unreadCount(list || merged());
    el.badge.textContent = n;
    el.badge.hidden = n === 0;
  }

  // R15: what the customer sees = real status + whether we replied (nothing invented)
  //  closed   = Resolved / Closed       answered = has a support reply (not closed)
  //  progress = In Progress, no reply   pending  = Open, no reply
  function tState(t) {
    const s = String(t.status || 'Open').toLowerCase();
    if (s === 'resolved' || s === 'closed') return 'closed';
    if (t.last_from === 'customer') return s === 'in progress' ? 'progress' : 'pending';
    if (t.admin_reply) return 'answered';
    return s === 'in progress' ? 'progress' : 'pending';
  }
  const ST_LABEL = { pending: 'Pending', progress: 'In progress', answered: 'Answered' };
  const CAT_ICON = {
    Orders: '<path d="M6 7h12l1 13H5z"/><path d="M9 7a3 3 0 0 1 6 0"/>',
    Payments: '<rect x="3" y="6" width="18" height="13" rx="3"/><path d="M3 10h18"/><path d="M16 14.5h2"/>',
    Services: '<path d="M12 4l8 4-8 4-8-4z"/><path d="M4 12l8 4 8-4"/><path d="M4 16l8 4 8-4"/>',
    Other: '<circle cx="6" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18" cy="12" r="1.3"/>'
  };
  let filter = 'all';
  function inFilter(t, f, seen) {
    const st = tState(t);
    if (f === 'pending') return st === 'pending' || st === 'progress';
    if (f === 'answered') return st === 'answered';
    if (f === 'closed') return st === 'closed';
    if (f === 'unread') return !!t.admin_reply && seen[t.ticket_id] !== t.replied_at;
    return true;
  }
  function paintFilters(all, seen) {
    if (!el.filters) return;
    el.filters.querySelectorAll('.rf-tk-f').forEach((b) => {
      const f = b.dataset.f;
      b.setAttribute('aria-pressed', String(f === filter));
      const c = b.querySelector('.rf-tk-f__c');
      if (c) c.textContent = all.filter((t) => inFilter(t, f, seen)).length;
    });
  }

  const subjectOf = (t) => (t.category || 'Ticket') + (t.subcategory ? ' - ' + t.subcategory : '');
  const lastUpdate = (t) => (Array.isArray(t.thread) && t.thread.length ? t.thread[t.thread.length - 1].at : (t.replied_at || t.created_at)) || '';
  const stText = (t) => { const st = tState(t); return st === 'closed' ? (t.status || 'Closed') : ST_LABEL[st]; };

  function renderList() {
    const q = (el.search.value || '').trim().toLowerCase();
    const seen = lsGet(LS_SEEN, {});
    const all = merged();
    paintFilters(all, seen);
    let list = all.filter((t) => inFilter(t, filter, seen));
    if (q) {
      list = list.filter((t) => [t.ticket_id, t.order_id, t.category, t.subcategory, t.message, t.status, t.admin_reply]
        .concat((t.thread || []).map((m) => m.text)).join(' ').toLowerCase().includes(q));
    }
    if (!list.length) {
      el.list.innerHTML = `<div class="pb-empty rf-tk-empty">${!sessToken() ? 'Log in to see your tickets.' : ((q || filter !== 'all') ? 'No tickets found.' : 'No tickets yet.')}</div>`;
      return;
    }
    el.list.innerHTML = list.map((t) => {
      const unread = t.admin_reply && seen[t.ticket_id] !== t.replied_at;
      const st = tState(t);
      return `
      <button type="button" class="tk-item${unread ? ' is-unread' : ''}" data-id="${escapeHtml(t.ticket_id)}">
        ${unread ? '<span class="tk-unread">NEW</span>' : ''}
        <span class="tk-col tk-col--id"><span class="tk-h">ID</span><span class="tk-v">${escapeHtml(t.ticket_id)}</span></span>
        <span class="tk-col tk-col--sub"><span class="tk-h">Subject</span><span class="tk-v tk-v--link">${escapeHtml(subjectOf(t))}</span></span>
        <span class="tk-col tk-col--st"><span class="tk-h">Status</span><span class="tk-v tk-s tk-s--${st}">${escapeHtml(stText(t))}</span></span>
        <span class="tk-col tk-col--up"><span class="tk-h">Last update</span><span class="tk-v">${escapeHtml(lastUpdate(t))}</span></span>
      </button>`;
    }).join('');
  }

  // ---------- detail view: conversation + information ----------
  const REPLY_ENABLED = true;    // needs the "ticket_reply" action (Code.gs v-ticket-thread); with an older Code.gs the box just shows the server's error
  let openId = null;
  function markSeen(t) {
    if (!t || !t.replied_at) return;
    const seen = lsGet(LS_SEEN, {});
    if (seen[t.ticket_id] === t.replied_at) return;
    seen[t.ticket_id] = t.replied_at;
    lsSet(LS_SEEN, seen);
    updateBadge();
  }
  function bubble(who, time, text, mine, extra) {
    return `<div class="tk-msg ${mine ? 'tk-msg--me' : 'tk-msg--sup'}">
      <div class="tk-msg__av" aria-hidden="true">${mine ? 'Y' : 'S'}</div>
      <div class="tk-msg__main">
        <div class="tk-msg__meta"><b>${escapeHtml(who)}</b><span>${escapeHtml(time || '')}</span></div>
        <div class="tk-msg__bub">${extra || ''}<p>${escapeHtml(text)}</p></div>
      </div></div>`;
  }
  function renderDetail() {
    const t = merged().find((x) => x.ticket_id === openId);
    if (!t) { closeDetail(); return; }
    const st = tState(t);
    el.dTitle.textContent = subjectOf(t);
    const head = '<div class="tk-msg__head"><b>' + escapeHtml(subjectOf(t)) + '</b>' + (t.order_id ? '<span>Order ID: ' + escapeHtml(t.order_id) + '</span>' : '') + '</div>';
    const thr = Array.isArray(t.thread) && t.thread.length ? t.thread
      : [{ from: 'customer', at: t.created_at, text: t.message }].concat(t.admin_reply ? [{ from: 'support', at: t.replied_at, text: t.admin_reply }] : []);
    el.thread.innerHTML = thr.map((m, i) => m.from === 'customer'
      ? bubble('You', m.at, m.text, true, i === 0 ? head : '')
      : bubble('Support', m.at, m.text, false, '')).join('') +
      (thr[thr.length - 1].from === 'customer' ? '<div class="tk-wait">Waiting for a reply…</div>' : '');
    const rows = [['ID', '#' + t.ticket_id], ['Subject', subjectOf(t)], ['Status', stText(t)]];
    if (t.order_id) rows.push(['Order ID', t.order_id]);
    if (t.created_at) rows.push(['Created', t.created_at]);
    if (t.replied_at) rows.push(['Last update', t.replied_at]);
    el.info.innerHTML = rows.map((r) => `<div class="tk-info__row"><span>${escapeHtml(r[0])}</span><b class="${r[0] === 'Status' ? 'tk-s tk-s--' + st : ''}">${escapeHtml(r[1])}</b></div>`).join('');
    el.replyBox.hidden = !(REPLY_ENABLED && st !== 'closed');
  }
  function openDetail(id) {
    openId = id;
    setRMsg(''); $('tkReplyText').value = '';
    const t = merged().find((x) => x.ticket_id === id);
    if (!t) return;
    markSeen(t);
    renderDetail();
    el.listView.hidden = true; el.detailView.hidden = false;
    renderList();
    try { window.scrollTo({ top: 0 }); } catch (_) {}
    if (el.back) el.back.focus({ preventScroll: true });
  }
  function closeDetail() {
    openId = null;
    el.detailView.hidden = true; el.listView.hidden = false;
    renderList();
  }
  el.list.addEventListener('click', (e) => {
    const b = e.target.closest('.tk-item'); if (b) openDetail(b.dataset.id);
  });
  el.back.addEventListener('click', closeDetail);

  // ---------- follow-up reply ----------
  const rBtn = $('tkReplySend'), rText = $('tkReplyText'), rMsg = $('tkReplyMsg');
  function setRMsg(text, kind) { rMsg.textContent = text || ''; rMsg.className = 'pb-msg' + (text ? ' show ' + (kind || 'err') : ''); }
  async function sendReply() {
    setRMsg('');
    const msg = rText.value.trim();
    if (!openId) return;
    if (!sessToken()) return setRMsg('Please log in to reply.');
    if (msg.length < 2) return setRMsg('Write a message.');
    const api = sheetApi();
    if (!api) return setRMsg('Server is not configured.');
    rBtn.disabled = true;
    const lbl = rBtn.querySelector('span'); lbl.textContent = 'Sending…';
    try {
      const res = await fetch(api, { method: 'POST', mode: 'cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'ticket_reply', token: sessToken(), ticket_id: openId, message: msg }) });
      const d = await res.json();
      if (!d || d.ok !== true) {
        setRMsg((d && d.message) || (d && d.error === 'auth' ? 'Your login has expired. Please log in again.' : 'The message was not sent. Please try again.'));
        return;
      }
      rText.value = '';
      setRMsg('Message sent.', 'ok');
      await loadTickets();
    } catch (_) {
      setRMsg('Network problem — please try again.');
    } finally {
      rBtn.disabled = false; lbl.textContent = 'Submit';
    }
  }
  rBtn.addEventListener('click', sendReply);

  if (el.filters) el.filters.addEventListener('click', (e) => {
    const b = e.target.closest('.rf-tk-f'); if (!b) return;
    filter = b.dataset.f || 'all'; renderList();
  });
    el.search.addEventListener('input', renderList);
  el.search.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); renderList(); } });

  async function loadTickets() {
    if (!sessToken()) { accountList = []; renderList(); updateBadge([]); return; }
    renderList();
    try {
      const data = await fetchMine();
      if (data && data.ok && Array.isArray(data.tickets)) { accountList = data.tickets; renderList(); updateBadge(); if (openId) renderDetail(); }
      else if (data && data.error === 'auth') { accountList = []; renderList(); updateBadge([]); }
    } catch (_) { /* offline — keep what is on screen */ }
  }

  // টিকেট পেইজ খোলা থাকলে ৩০ সেকেন্ডে একবার তালিকা আপডেট হয় (অর্ডার হিস্ট্রির মতো)
  let tkPoll = null;
  function onOpen() {
    if (openId) closeDetail();
    loadTickets();
    if (!tkPoll) {
      tkPoll = setInterval(() => {
        if (!view || view.style.display === 'none' || document.visibilityState !== 'visible') return;
        loadTickets();
      }, 30000);
    }
  }
  document.addEventListener('click', (e) => {
    const b = e.target && e.target.closest ? e.target.closest('[data-report-box]') : null;
    if (!b) return;
    setTimeout(() => {
      if (el.category) { el.category.value = 'Report'; el.category.dispatchEvent(new Event('change', { bubbles: true })); }
      if (el.message) el.message.placeholder = 'কী সমস্যা হয়েছে লিখুন। স্ক্রিনশট থাকলে নিচে যোগ করুন।';
      const t = $('tkFormTitle'); if (t) t.textContent = 'রিপোর্ট বক্স — সমস্যা জানান';
    }, 80);
  });
  document.addEventListener('pb:tickets-open', onOpen);
  if (view.style.display === 'block') onOpen();   // opened by a /#tickets deep link before this file loaded

  // Sidebar badge: quietly check for replies shortly after page load (logged-in account only)
  if (sessToken()) {
    setTimeout(async () => {
      try {
        const data = await fetchMine();
        if (data && data.ok && Array.isArray(data.tickets)) { accountList = data.tickets; updateBadge(); }
      } catch (_) {}
    }, 2500);
  }
})();
