/* ==========================================================
   app-dashboard.js — Dashboard page (4 stat cards + recent activity).
   Stats come from the wallet "me" response cached in pb_dash_cache
   (same source as the home greeting tiles); recent activity is the
   user's latest 5 orders via POST { action:"wallet_auth", sub:"orders" }.
   No invented numbers: if a value is not known, the tile keeps its
   placeholder instead of showing a fake total.
   ========================================================== */
(function () {
  const $ = (id) => document.getElementById(id);
  const LS_TOKEN = 'pb_wallet_token';
  const token = () => { try { return localStorage.getItem(LS_TOKEN) || ''; } catch (e) { return ''; } };
  const apiUrl = () => (typeof sheetApi === 'function' ? sheetApi() : '') || window.BOOSTPLUS_SHEET_API || '';
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>\"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (n) => '৳' + (Number(n) || 0).toLocaleString('en-BD', { maximumFractionDigits: 2 });
  const fmtDate = (v) => String(v || '').replace('T', ' ').replace(/(\.\d+)?([+-]\d{2}:\d{2}|Z)$/, '').slice(0, 19);

  let orders = [];
  let loading = false;
  let loadedAt = 0;

  /* ---------- stats: same wallet data as the home greeting tiles ---------- */
  function paintStats() {
    let d = null;
    try { const c = JSON.parse(localStorage.getItem('pb_dash_cache') || 'null'); if (c && c.d) d = c.d; } catch (e) {}
    const nameEl = $('dbName');
    if (nameEl) {
      let nm = (d && d.name) || '';
      try { nm = nm || localStorage.getItem('pb_wallet_name') || ''; } catch (e) {}
      nameEl.textContent = nm || (d && d.mobile) || 'User';
    }
    const bal = (typeof window._walletBalance === 'number' && isFinite(window._walletBalance))
      ? window._walletBalance : (d ? Number(d.balance) : NaN);
    if (isFinite(bal)) { const b = $('dbBalance'); if (b) b.textContent = money(bal); }
    if (d && d.total_spend != null) { const s = $('dbSpend'); if (s) s.textContent = money(d.total_spend); }
    if (d && d.total_orders != null) { const o = $('dbOrders'); if (o) o.textContent = String(Number(d.total_orders) || 0); }
  }

  /* ---------- recent activity: latest 5 orders ---------- */
  function statusPill(st) {
    const k = String(st || '').trim().toLowerCase();
    if (k === 'completed') return '<span class="rf-pill rf-pill--completed">Completed</span>';
    if (k === 'canceled' || k === 'cancelled' || k === 'rejected') return '<span class="rf-pill rf-pill--canceled">Canceled</span>';
    if (k === 'partial') return '<span class="rf-pill rf-pill--partial">Partial</span>';
    if (k === 'pending') return '<span class="rf-pill rf-pill--pending">Pending</span>';
    return '<span class="rf-pill rf-pill--progress">In Progress</span>';
  }
  function dedupeOrders(list) {
    const seen = new Set();
    return (list || []).filter(function (o) {
      const id = String((o && o.order_id) == null ? '' : o.order_id).trim();
      if (!id) return true;
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    });
  }
  function paintRecent() {
    const box = $('dbRecent');
    if (!box) return;
    orders = dedupeOrders(orders);
    if (!orders.length) {
      box.innerHTML = '<div class="rf-dn-msg" role="status">No orders yet. Place your first order to see it here.</div>';
      return;
    }
    box.innerHTML = orders.slice(0, 5).map(function (o) {
      const chg = (o.amount != null && isFinite(Number(o.amount))) ? money(o.amount) : '';
      return '<button type="button" class="db-row" data-go="orders">' +
        '<span class="db-row__id">#' + esc(o.order_id) + '</span>' +
        '<span class="db-row__nm">' + esc(o.service_name || o.service_code || '') + '</span>' +
        '<span class="db-row__meta">' + statusPill(o.status) + (chg ? '<b>' + esc(chg) + '</b>' : '') + '<small>' + esc(fmtDate(o.created_at)) + '</small></span>' +
        '</button>';
    }).join('');
  }
  async function load(force) {
    const guest = $('dbGuest'), main = $('dbMain');
    if (!guest || !main) return;
    if (!token()) { guest.hidden = false; main.hidden = true; return; }
    guest.hidden = true; main.hidden = false;
    paintStats();
    if (loading) return;
    if (!force && orders.length && Date.now() - loadedAt < 20000) { paintRecent(); return; }
    loading = true;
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
        orders = dedupeOrders((d.orders || []).filter(function (o) { return String(o.service_code || '').toUpperCase() !== 'TOPUP'; }));
        loadedAt = Date.now();
        paintRecent();
      } else if (d && d.error === 'auth') {
        orders = [];
        guest.hidden = false; main.hidden = true;
      } else {
        paintRecent();
      }
    } catch (e) {
      paintRecent();
    } finally {
      loading = false;
    }
  }

  function wire() {
    const view = $('dashboard-view');
    if (!view) return;
    const go = (name) => { if (window.PB_nav && PB_nav.go) PB_nav.go(name); };
    const nav = (e) => {
      const t = e.target.closest && e.target.closest('#dbNew, #dbMy, #dbFind, #dbAllOrders, .db-row');
      if (!t) return;
      if (t.id === 'dbNew') go('new-order');
      else if (t.id === 'dbFind') go('services');
      else go('orders');
    };
    view.addEventListener('click', nav);
    const add = $('dbAddFundBtn');
    if (add) add.addEventListener('click', () => {
      const sc = $('pbSidebarClose');
      if (sc && $('pbSidebar') && $('pbSidebar').classList.contains('open')) sc.click();
      if (token() && typeof window.goTopup === 'function') window.goTopup();
      else { const b = $('navWalletBtn'); if (b) b.click(); }
    });
    const login = $('dbLoginBtn');
    if (login) login.addEventListener('click', () => { const b = $('navWalletBtn'); if (b) b.click(); });
    document.addEventListener('pb:dashboard-open', () => load(false));
    // Stats may arrive after the wallet "me" call; repaint when it lands.
    document.addEventListener('pb:wallet-ready', paintStats);
    window.addEventListener('pb:wallet-balance', paintStats);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire);
  else wire();
})();
