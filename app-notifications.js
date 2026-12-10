/* ==========================================================
   app-notifications.js — Notifications page.
   Built only from real data, never invented:
   - order updates: completed / canceled / partial orders from
     POST { action:"wallet_auth", sub:"orders" } (time = order time,
     the only time the order list carries)
   - ticket replies: tickets with an admin reply from the local
     pb_tickets_v1 cache (time = replied_at)
   - site announcement: the admin notice from GET action=notice_get
     (time = updated)
   Read state lives in pb_notif_seen_v1 (a timestamp). Items newer
   than it show a NEW badge; "Mark all as read" stores now.
   ========================================================== */
(function () {
  const $ = (id) => document.getElementById(id);
  const LS_TOKEN = 'pb_wallet_token';
  const LS_SEEN = 'pb_notif_seen_v1';
  const token = () => { try { return localStorage.getItem(LS_TOKEN) || ''; } catch (e) { return ''; } };
  const apiUrl = () => (typeof sheetApi === 'function' ? sheetApi() : '') || window.BOOSTPLUS_SHEET_API || '';
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>\"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtDate = (v) => String(v || '').replace('T', ' ').replace(/(\.\d+)?([+-]\d{2}:\d{2}|Z)$/, '').slice(0, 16);
  const toMs = (v) => { const t = Date.parse(String(v || '')); return isFinite(t) ? t : 0; };

  let items = [];
  let loading = false;
  let loadedAt = 0;

  function seenAt() {
    try { return Number(localStorage.getItem(LS_SEEN) || 0) || 0; } catch (e) { return 0; }
  }
  function markSeen() {
    try { localStorage.setItem(LS_SEEN, String(Date.now())); } catch (e) {}
    paint();
    syncSidebarBadge();
  }
  function syncSidebarBadge() {
    const btn = document.querySelector('.pb-side-item[data-go="notifications"]');
    if (!btn) return;
    let badge = btn.querySelector('.nt-count');
    const n = items.filter((it) => it.at > seenAt()).length;
    if (!n) { if (badge) badge.remove(); return; }
    if (!badge) {
      badge = document.createElement('span');
      badge.className = 'nt-count';
      btn.appendChild(badge);
    }
    badge.textContent = String(n);
  }

  function orderItems(orders) {
    const out = [];
    (orders || []).forEach(function (o) {
      if (String(o.service_code || '').toUpperCase() === 'TOPUP') return;
      const st = String(o.status || '').trim().toLowerCase();
      const nm = o.service_name || o.service_code || '';
      const at = toMs(o.created_at);
      if (!at) return;
      if (st === 'completed') out.push({ id: 'o' + o.order_id, kind: 'order', title: 'Order #' + o.order_id + ' completed', desc: nm + ' delivered fully.', at: at });
      else if (st === 'canceled' || st === 'cancelled' || st === 'rejected') out.push({ id: 'o' + o.order_id, kind: 'order', title: 'Order #' + o.order_id + ' canceled', desc: nm + ' was canceled.', at: at });
      else if (st === 'partial') out.push({ id: 'o' + o.order_id, kind: 'order', title: 'Order #' + o.order_id + ' partially completed', desc: nm + ' was partially delivered.', at: at });
    });
    return out;
  }
  function ticketItems() {
    const out = [];
    let list = [];
    try { list = JSON.parse(localStorage.getItem('pb_tickets_v1') || '[]') || []; } catch (e) {}
    list.forEach(function (t) {
      if (!t.admin_reply || !t.replied_at) return;
      const at = toMs(t.replied_at);
      if (!at) return;
      out.push({ id: 't' + t.ticket_id, kind: 'ticket', title: 'Ticket #' + t.ticket_id + ' answered', desc: 'Support replied to your ' + (t.subcategory || t.category || 'request') + ' request.', at: at });
    });
    return out;
  }
  async function noticeItem() {
    try {
      const url = apiUrl();
      if (!url) return null;
      const res = await fetch(url + (url.indexOf('?') === -1 ? '?' : '&') + 'action=notice_get', { method: 'GET', mode: 'cors', cache: 'no-store' });
      const d = await res.json();
      if (!d || !d.ok || !d.on || !d.text) return null;
      return { id: 'notice', kind: 'notice', title: 'Announcement', desc: String(d.text), at: toMs(d.updated) || Date.now() };
    } catch (e) { return null; }
  }

  function paint() {
    const box = $('ntList');
    if (!box) return;
    const seen = seenAt();
    const list = items.slice().sort((a, b) => b.at - a.at).slice(0, 20);
    if (!list.length) {
      box.innerHTML = '<div class="rf-dn-msg" role="status">No notifications yet. Order and ticket updates will appear here.</div>';
      return;
    }
    box.innerHTML = list.map(function (n) {
      const unread = n.at > seen;
      return '<div class="nt-row' + (unread ? ' is-unread' : '') + '">' +
        '<span class="nt-ic nt-ic--' + esc(n.kind) + '" aria-hidden="true">' + (n.kind === 'ticket' ? '✉' : n.kind === 'notice' ? '📢' : '✓') + '</span>' +
        '<span class="nt-tx"><b>' + esc(n.title) + (unread ? ' <span class="nt-new">NEW</span>' : '') + '</b><span>' + esc(n.desc) + '</span></span>' +
        '<span class="nt-time">' + esc(fmtDate(new Date(n.at).toISOString())) + '</span>' +
        '</div>';
    }).join('');
  }

  async function load(force) {
    const guest = $('ntGuest'), main = $('ntMain');
    if (!guest || !main) return;
    if (!token()) { guest.hidden = false; main.hidden = true; return; }
    guest.hidden = true; main.hidden = false;
    if (loading) return;
    if (!force && items.length && Date.now() - loadedAt < 20000) { paint(); syncSidebarBadge(); return; }
    loading = true;
    try {
      const url = apiUrl();
      let orders = [];
      if (url) {
        try {
          const res = await fetch(url, {
            method: 'POST', mode: 'cors',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({ action: 'wallet_auth', sub: 'orders', token: token() })
          });
          const d = await res.json();
          if (d && d.ok) orders = d.orders || [];
        } catch (e) {}
      }
      const n = await noticeItem();
      items = orderItems(orders).concat(ticketItems());
      if (n) items.push(n);
      loadedAt = Date.now();
      paint();
      syncSidebarBadge();
    } finally {
      loading = false;
    }
  }

  function wire() {
    const view = $('notifications-view');
    if (!view) return;
    const mark = $('ntMarkAll');
    if (mark) mark.addEventListener('click', markSeen);
    const login = $('ntLoginBtn');
    if (login) login.addEventListener('click', () => { const b = $('navWalletBtn'); if (b) b.click(); });
    document.addEventListener('pb:notifications-open', () => load(false));
    // Refresh the sidebar badge when tickets change (a reply may arrive).
    document.addEventListener('pb:tickets-open', () => { if (token()) load(true); });
    // Badge on first load, from cached tickets (no fetch needed).
    try {
      items = ticketItems();
      syncSidebarBadge();
    } catch (e) {}
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire);
  else wire();
})();
