/**
 * Customer wallet: login (mobile+PIN), balance, top-up.
 * Session in localStorage: pb_wallet_token, pb_wallet_mobile
 */
(function () {
  const LS_TOKEN = "pb_wallet_token";
  const LS_MOBILE = "pb_wallet_mobile";
  const MIN_TOPUP = 20;

  function api() {
    return (typeof sheetApi === "function" ? sheetApi() : "") || (window.BOOSTPLUS_SHEET_API || "");
  }

  const REQUEST_TIMEOUT_MS = 30000; // server gets 30s, then we stop waiting

  let ordering = false; // একসাথে দুই অর্ডার যাতে না যায় — walletInstantOrder-এর in-flight গার্ড

  async function walletPost(body) {
    const url = api();
    if (!url) throw new Error("API is not configured");
    const ctrl = typeof AbortController === "function" ? new AbortController() : null;
    const timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, REQUEST_TIMEOUT_MS);
    try {
      const res = await fetch(url, {
        method: "POST",
        mode: "cors",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(body),
        signal: ctrl ? ctrl.signal : undefined
      });
      return await res.json();
    } catch (e) {
      if (e && e.name === "AbortError") {
        const te = new Error("timeout");
        te.isTimeout = true;
        throw te;
      }
      throw e;
    } finally {
      clearTimeout(timer);
    }
  }

  /** Friendly message for a failed request (timeout vs. network). */
  function netErrMsg(e) {
    return (e && e.isTimeout)
      ? "সার্ভার উত্তর দিচ্ছে না (৩০ সেকেন্ড পার হয়েছে)। একটু পরে আবার চেষ্টা করুন।"
      : "নেটওয়ার্ক সমস্যা। ইন্টারনেট দেখে আবার চেষ্টা করুন।";
  }

  // client_ref (2026-12-25): একই অর্ডার-ইচ্ছা (অ্যাকাউন্ট+সার্ভিস+লিংক+পরিমাণ+কমেন্ট)
  // রিট্রাই হলে — ট্যাব/অ্যাপ বন্ধ করে আবার খুললেও — একই ref যাবে, সার্ভার ডুপ্লিকেট
  // ডেবিট আটকাবে। localStorage-এ থাকে (sessionStorage নয়), সার্ভার সফল বললেই
  // শুধু ওই ইচ্ছার ref মুছবে; এরর/টাইমআউট/ব্যালেন্স-কমে মুছবে না। সার্ভিস, লিংক,
  // পরিমাণ বা কমেন্ট বদলালে নতুন ইচ্ছা = নতুন ref; পুরনো অজানা-ফল ইচ্ছার ref-ও
  // থেকে যায়, ফিরে এলে একই ref-ই যাবে। মূল সাইট ও রিসেলার একই স্টোরেজ/নিয়ম
  // ব্যবহার করে, তাই একই ইচ্ছা দুই পথে গেলেও একই ref।
  // [client-ref-helper-start]
  var PB_REF_STORE = "pb_order_refs_v2";
  var pbRefMem = {}; // localStorage বন্ধ থাকলে অন্তত এই পেজ-সেশনে স্থির
  function pbRefHash(s) {
    var h1 = 0x811c9dc5, h2 = 5381;
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
      h2 = ((h2 * 33) ^ c) >>> 0;
    }
    return h1.toString(36) + "_" + h2.toString(36) + "_" + s.length.toString(36);
  }
  function pbRefFingerprint(code, link, qty, comments) {
    var acct = "";
    try { acct = localStorage.getItem("pb_wallet_mobile") || localStorage.getItem("bp_reseller_mobile") || ""; } catch (e) {}
    return ["v2", acct, String(code || "").trim(), String(link || "").trim(),
      String(Number(qty) || 0),
      String(comments || "").replace(/\r\n?/g, "\n").trim()].join("|");
  }
  function pbRefLoad() {
    try {
      var m = JSON.parse(localStorage.getItem(PB_REF_STORE) || "null");
      if (m && typeof m === "object") return m;
    } catch (e) {}
    return pbRefMem;
  }
  function pbRefSave(m) {
    pbRefMem = m;
    try { localStorage.setItem(PB_REF_STORE, JSON.stringify(m)); } catch (e) {}
  }
  function pbNewRef() {
    try {
      if (window.crypto && crypto.randomUUID) return "wo_" + crypto.randomUUID();
    } catch (e) {}
    return "wo_" + Date.now().toString(36) + "_" +
      Math.random().toString(36).slice(2, 12) + Math.random().toString(36).slice(2, 8);
  }
  function pbClientRef(code, link, qty, comments) {
    var fp = pbRefFingerprint(code, link, qty, comments);
    var h = pbRefHash(fp);
    var m = pbRefLoad();
    if (m[h] && m[h].ref) return m[h].ref;
    // পুরনো sessionStorage ref (ডিপ্লয়ের আগে অজানা-ফল অর্ডার) থাকলে সেটাই নেওয়া —
    // পুরনো দুই পথের key-ফরম্যাটই মেলানো হয়।
    try {
      var legacy = JSON.parse(sessionStorage.getItem("pb_order_ref") || "null");
      var c = String(code || "").trim(), l = String(link || "").trim();
      var oldKeys = [c + "|" + l + "|" + qty,
                     c + "|" + l + "|" + qty + "|" + String(comments || "")];
      if (legacy && legacy.ref && oldKeys.indexOf(legacy.key) !== -1) {
        m[h] = { ref: legacy.ref, ts: Date.now() };
        pbRefSave(m);
        try { sessionStorage.removeItem("pb_order_ref"); } catch (e2) {}
        return legacy.ref;
      }
    } catch (e) {}
    var ref = pbNewRef();
    m[h] = { ref: ref, ts: Date.now() };
    var keys = Object.keys(m);
    if (keys.length > 50) { // অসীম বাড়তে না দেওয়া: সবচেয়ে পুরনোগুলো ছাঁটা
      keys.sort(function (a, b) { return (m[a].ts || 0) - (m[b].ts || 0); });
      keys.slice(0, keys.length - 50).forEach(function (k) { delete m[k]; });
    }
    pbRefSave(m);
    return ref;
  }
  // শুধু সার্ভারের নিশ্চিত সফল উত্তরে ডাকতে হবে — ওই ইচ্ছার ref-ই মুছবে,
  // অন্য অজানা-ফল ইচ্ছার ref থাকবে। এরপর একই অর্ডার আবার করলে নতুন ref।
  function pbClearClientRef(code, link, qty, comments) {
    var h = pbRefHash(pbRefFingerprint(code, link, qty, comments));
    var m = pbRefLoad();
    var gone = m[h] && m[h].ref;
    if (gone) { delete m[h]; pbRefSave(m); }
    try {
      var legacy = JSON.parse(sessionStorage.getItem("pb_order_ref") || "null");
      if (legacy && gone && legacy.ref === gone) sessionStorage.removeItem("pb_order_ref");
    } catch (e) {}
  }
  // [client-ref-helper-end]

  // ---------- Toast / banner (success = green, error = red, info = yellow) ----------
  function toast(type, text, ms) {
    const host = document.getElementById("pbToastHost");
    const kind = type === "success" || type === "error" ? type : "info";
    // keep the old inline message line in sync (it is also visible on the page)
    const msgEl = document.getElementById("walletMsg");
    if (msgEl) {
      msgEl.style.color = kind === "success" ? "#6ee7b7" : (kind === "error" ? "#f87171" : "#fbbf24");
      msgEl.textContent = text;
    }
    if (!host) return;
    const icons = { success: "✅", error: "❌", info: "⚠️" };
    const t = document.createElement("div");
    t.className = "pb-toast " + kind;
    t.setAttribute("role", kind === "error" ? "alert" : "status");
    const ic = document.createElement("span"); ic.className = "pb-t-ic"; ic.textContent = icons[kind];
    const m = document.createElement("span"); m.className = "pb-t-msg"; m.textContent = text;
    const x = document.createElement("button"); x.type = "button"; x.className = "pb-t-x"; x.setAttribute("aria-label", "Close"); x.textContent = "×";
    t.appendChild(ic); t.appendChild(m); t.appendChild(x);
    host.appendChild(t);
    while (host.children.length > 3) host.removeChild(host.firstChild);
    requestAnimationFrame(function () { t.classList.add("show"); });
    let gone = false;
    function close() {
      if (gone) return;
      gone = true;
      t.classList.remove("show");
      setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 260);
    }
    x.addEventListener("click", close);
    setTimeout(close, ms || (kind === "error" ? 6000 : 4000));
  }
  window.pbToast = toast;

  /** Runs fn() with the button disabled + spinner; blocks double-clicks. */
  async function withLoading(btn, loadingText, fn) {
    if (btn && btn.dataset.busy === "1") return;
    let orig = "";
    if (btn) {
      btn.dataset.busy = "1";
      orig = btn.textContent;
      btn.disabled = true;
      btn.classList.add("is-loading");
      if (loadingText) btn.textContent = loadingText;
    }
    try {
      return await fn();
    } finally {
      if (btn) {
        btn.textContent = orig;
        btn.disabled = false;
        btn.classList.remove("is-loading");
        btn.dataset.busy = "0";
      }
    }
  }

  function val(id) { return ((document.getElementById(id) || {}).value || "").trim(); }
  function clearVals(ids) { ids.forEach(function (id) { const el = document.getElementById(id); if (el) el.value = ""; }); }
  function pinOk(p) { return p.length >= 4 && p.length <= 32; }          // পুরনো পিন/পাসওয়ার্ড (ঢিলা চেক)
  function pwNewOk(p) { return p.length >= 6 && p.length <= 32; }      // নতুন পাসওয়ার্ড: কমপক্ষে ৬ অক্ষর

  function getToken() { return localStorage.getItem(LS_TOKEN) || ""; }
  function getMobile() { return localStorage.getItem(LS_MOBILE) || ""; }

  function setNavBalance(bal) {
    const el = document.getElementById("navWalletBal");
    if (!el) return;
    if (bal == null || isNaN(bal)) {
      el.style.display = "none";
      el.textContent = "";
      return;
    }
    el.style.display = "inline";
    el.textContent = "৳" + (Number(bal) || 0).toLocaleString("en-BD", { maximumFractionDigits: 2 }); // ড্যাশবোর্ডের মতোই ফরম্যাট
  }

  // Payment history pagination (Add Balance পাতা): ১০টি করে, #tfHistPager-এ পেজ বাটন
  var TF_HIST_PAGE_SIZE = 10;
  var tfHistRows = [];
  var tfHistPage = 1;

  function tfHistPageCount() {
    return Math.max(1, Math.ceil(tfHistRows.length / TF_HIST_PAGE_SIZE));
  }

  function tfHistRowHtml(r) {
    const n = Number(r.amount) || 0;
    const when = String(r.created_at || r.date || "").slice(0, 19).replace("T", " ");
    const id = String(r.ref || r.id || "").replace(/-BONUS$/, "");
    return "<div class='af-hrow'>" +
      "<div><div class='af-hname'>" + esc(r.reason || r.type || "Deposit") + "</div>" +
      (when ? "<div class='af-hdate'>" + esc(when) + "</div>" : "") +
      (id ? "<div class='af-hdate'>#" + esc(id) + "</div>" : "") + "</div>" +
      "<div style='text-align:right;'><div class='af-hamt'>+৳" + n.toFixed(2) + "</div>" +
      "<div class='af-hpaid'>Paid</div></div></div>";
  }

  function renderTfHistPager() {
    const pager = document.getElementById("tfHistPager");
    if (!pager) return;
    const total = tfHistPageCount();
    if (tfHistRows.length <= TF_HIST_PAGE_SIZE) { pager.innerHTML = ""; return; }
    let h = "<button type='button' data-tfpage='prev'" + (tfHistPage <= 1 ? " disabled" : "") + ">Prev</button>";
    for (let p = 1; p <= total; p++) {
      h += "<button type='button' data-tfpage='" + p + "'" + (p === tfHistPage ? " aria-current='page'" : "") + ">" + p + "</button>";
    }
    h += "<button type='button' data-tfpage='next'" + (tfHistPage >= total ? " disabled" : "") + ">Next</button>";
    pager.innerHTML = h;
    pager.querySelectorAll("button[data-tfpage]").forEach(function (b) {
      b.addEventListener("click", function () {
        const k = b.getAttribute("data-tfpage");
        const total2 = tfHistPageCount();
        if (k === "prev") tfHistPage = Math.max(1, tfHistPage - 1);
        else if (k === "next") tfHistPage = Math.min(total2, tfHistPage + 1);
        else tfHistPage = Math.min(total2, Math.max(1, Number(k) || 1));
        renderTfHistPage();
      });
    });
  }

  function renderTfHistPage() {
    const hist = document.getElementById("walletFundHistory");
    if (!hist) return;
    if (tfHistPage > tfHistPageCount()) tfHistPage = tfHistPageCount();
    if (tfHistPage < 1) tfHistPage = 1;
    const start = (tfHistPage - 1) * TF_HIST_PAGE_SIZE;
    hist.innerHTML = tfHistRows.slice(start, start + TF_HIST_PAGE_SIZE).map(tfHistRowHtml).join("");
    renderTfHistPager();
  }

  async function loadWalletHistory() {
    const token = getToken();
    const hist = document.getElementById("walletFundHistory");
    if (!hist) return;
    if (!token) { hist.textContent = "Please log in"; tfHistRows = []; tfHistPage = 1; renderTfHistPager(); return; }
    try {
      const d = await walletPost({ action: "wallet_auth", sub: "history", token: token, limit: 30 });
      if (!d || !d.ok) { hist.textContent = (d && d.message) || "Failed to load"; tfHistRows = []; tfHistPage = 1; renderTfHistPager(); return; }
      // শুধু ডিপোজিট (টপ-আপ) — পজিটিভ অ্যামাউন্টের এন্ট্রি
      tfHistRows = (d.ledger || []).filter(function (r) { return (Number(r.amount) || 0) > 0; });
      tfHistPage = 1;
      if (!tfHistRows.length) { hist.innerHTML = "<span class='muted'>No funds have been added yet</span>"; renderTfHistPager(); return; }
      renderTfHistPage();
    } catch (e) {
      hist.textContent = netErrMsg(e);
      tfHistRows = []; tfHistPage = 1; renderTfHistPager();
    }
  }

  function setSession(token, mobile) {
    if (token) localStorage.setItem(LS_TOKEN, token);
    if (mobile) localStorage.setItem(LS_MOBILE, mobile);
  }
  function clearSession() {
    localStorage.removeItem(LS_TOKEN);
    localStorage.removeItem(LS_MOBILE);
    try { localStorage.removeItem("pb_wallet_name"); localStorage.removeItem("pb_wallet_gender"); localStorage.removeItem("pb_dash_cache"); } catch (e) {}
    const box = document.getElementById("userDash");
    if (box) box.style.display = "none";
    const g = document.getElementById("userDashGuest");
    if (g) g.style.display = "block";
    setNavBalance(null);
  }

  function updateUserDash(d) {
    const box = document.getElementById("userDash");
    const guest = document.getElementById("userDashGuest");
    if (!d || !d.ok) {
      if (box) box.style.display = "none";
      if (guest) guest.style.display = "block";
      return;
    }
    if (guest) guest.style.display = "none";
    if (box) box.style.display = "block";
    try { localStorage.setItem("pb_dash_cache", JSON.stringify({ t: getToken(), d: d })); } catch (e) {}
    const name = document.getElementById("userDashName");
    let savedName = "";
    try { if (d.gender !== undefined) localStorage.setItem("pb_wallet_gender", d.gender === "m" || d.gender === "f" ? d.gender : ""); if (d.name) localStorage.setItem("pb_wallet_name", d.name); savedName = localStorage.getItem("pb_wallet_name") || ""; } catch (e) {}
    if (name) name.textContent = d.name || savedName || d.mobile || getMobile() || "User";
    const b = document.getElementById("udBalance");
    if (b) b.textContent = "৳" + (Number(d.balance) || 0).toLocaleString("en-BD", { maximumFractionDigits: 2 });
    const s = document.getElementById("udSpend");
    if (s) s.textContent = "৳" + (Number(d.total_spend) || 0).toLocaleString("en-BD", { maximumFractionDigits: 2 });
    // Total Spend ব্যাগ: খরচ অনুযায়ী ভরে, ৳5000 হলে পুরো ভরা
    (function () {
      const TARGET = 5000, TOP = 34, BOT = 66, H = BOT - TOP;
      const spend = Number(d.total_spend) || 0;
      let pct = Math.min(1, Math.max(0, spend / TARGET));
      if (spend > 0 && pct < 0.04) pct = 0.04;
      const fill = document.getElementById("udBagFill");
      const top = document.getElementById("udBagFillTop");
      const hh = H * pct;
      if (fill) { fill.setAttribute("y", String(BOT + 1 - hh)); fill.setAttribute("height", String(hh ? hh + 1 : 0)); }
      if (top) { top.setAttribute("y", String(BOT + 1 - hh)); top.setAttribute("height", hh ? "2.5" : "0"); }
    })();
    const o = document.getElementById("udOrders");
    if (o) o.textContent = String(Number(d.total_orders) || 0);
    // Honorary badge for the top customers by number of orders
    (function () {
      const bd = document.getElementById("udBadge");
      if (!bd) return;
      const b = d.badge;
      if (b && b.rank) {
        bd.className = "ud-badge ud-badge-" + b.rank;
        bd.textContent = (b.icon || "🏅") + " " + (b.label_en || "Top Customer") + " · " + (Number(b.orders) || 0) + " orders";
        bd.style.display = "inline-flex";
      } else {
        bd.style.display = "none";
        bd.textContent = "";
      }
    })();
    setNavBalance(d.balance);
  }

  // শেষবারের ড্যাশবোর্ড ডেটা ক্যাশ থেকে সাথে সাথে দেখাই (ওয়েলকাম ব্যানার দেরিতে আসত); সার্ভারের উত্তর এলে আপডেট হয়
  function paintDashFromCache() {
    try {
      const tk = getToken(); if (!tk) return;
      const c = JSON.parse(localStorage.getItem("pb_dash_cache") || "null");
      if (c && c.t === tk && c.d && c.d.ok) updateUserDash(c.d);
    } catch (e) {}
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", paintDashFromCache); else paintDashFromCache();

  async function refreshUserDash() {
    const token = getToken();
    const box = document.getElementById("userDash");
    const guest = document.getElementById("userDashGuest");
    if (!token) {
      if (box) box.style.display = "none";
      if (guest) guest.style.display = "block";
      setNavBalance(null);
      return;
    }
    try {
      const d = await walletPost({ action: "wallet_auth", sub: "me", token: token });
      if (d && d.ok) updateUserDash(d);
      else {
        if (box) box.style.display = "none";
        if (guest) guest.style.display = "block";
      }
    } catch (e) {
      if (box) box.style.display = "none";
      if (guest) guest.style.display = "block";
    }
  }

  window.refreshUserDash = refreshUserDash;


  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function showWalletView() {
    document.querySelectorAll(".view-section").forEach(function (el) {
      el.style.display = "none";
    });
    const v = document.getElementById("wallet-view");
    if (v) v.style.display = "block";
    document.querySelectorAll(".main-tab").forEach(function (btn) {
      const on = btn.getAttribute("data-view") === "wallet";
      btn.classList.toggle("active", on);
      btn.setAttribute("aria-pressed", on ? "true" : "false");
    });
    refreshWalletUI();
  }

  window.goWallet = showWalletView;

  async function refreshWalletUI() {
    const guest = document.getElementById("walletGuest");
    const home = document.getElementById("walletHome");
    const token = getToken();
    if (!token) {
      if (guest) guest.style.display = "block";
      if (home) home.style.display = "none";
      return;
    }
    if (guest) guest.style.display = "none";
    if (home) home.style.display = "block";
    loadWalletHistory();
    try {
      const d = await walletPost({ action: "wallet_auth", sub: "me", token: token });
      if (d && !d.ok && d.error === "busy") {
        toast("info", "Server busy, try again in a moment.");
        return;
      }
      if (d && !d.ok && d.error === "auth") {
        clearSession();
        if (guest) guest.style.display = "block";
        if (home) home.style.display = "none";
        return;
      }
      const balEl = document.getElementById("walletBal");
      const mobEl = document.getElementById("walletMob");
      if (balEl) {
        const target = Number(d.balance) || 0;
        const from = Number(balEl.getAttribute("data-v")) || 0;
        balEl.setAttribute("data-v", String(target));
        if (from === target) balEl.textContent = "৳" + target.toFixed(2);
        else {
          const t0 = performance.now(), dur = 700;
          (function step(now) {
            const k = Math.min(1, (now - t0) / dur);
            balEl.textContent = "৳" + (from + (target - from) * (1 - Math.pow(1 - k, 3))).toFixed(2);
            if (k < 1) requestAnimationFrame(step);
          })(t0);
        }
      }
      if (mobEl) mobEl.textContent = d.mobile || getMobile();
      updateUserDash(d);
      setNavBalance(d.balance);
    } catch (e) {
      const msg = document.getElementById("walletMsg");
      if (msg) msg.textContent = netErrMsg(e);
    }
  }

  async function doRegister() {
    location.href = "login.html?tab=register"; return; // name + number + PIN form lives on login.html
    const mobile = val("walRegMobile");
    const pin = (document.getElementById("walRegPin") || {}).value || "";
    if (!mobile || !pin) return toast("info", "Enter your mobile number and PIN");
    await withLoading(document.getElementById("walBtnRegister"), "Please wait…", async function () {
      try {
        const d = await walletPost({ action: "wallet_auth", sub: "register", mobile: mobile, pin: pin });
        if (!d || !d.ok) {
          if (d && (d.error === "exists" || (d.message && (d.message.indexOf("আগেই") !== -1 || /already/i.test(d.message))))) {
            toast("error", "An account already exists for this number. Use the Log in tab.");
          } else {
            toast("error", (d && d.message) || (d && d.error) || "Registration failed");
          }
          return;
        }
        setSession(d.token, d.mobile);
        toast("success", "Your account has been created");
        refreshWalletUI();
        refreshUserDash();
      } catch (e) {
        toast("error", netErrMsg(e));
      }
    });
  }

  async function doLogin() {
    location.href = "login.html"; return; // name + number + PIN form lives on login.html
    const mobile = val("walLoginMobile");
    const pin = (document.getElementById("walLoginPin") || {}).value || "";
    if (!mobile || !pin) return toast("info", "Enter your mobile number and PIN");
    await withLoading(document.getElementById("walBtnLogin"), "Logging in…", async function () {
      try {
        const d = await walletPost({ action: "wallet_auth", sub: "login", mobile: mobile, pin: pin });
        if (!d || !d.ok) {
          toast("error", (d && d.message) || (d && d.error) || "Login failed");
          return;
        }
        setSession(d.token, d.mobile);
        toast("success", "Logged in");
        refreshWalletUI();
        refreshUserDash();
      } catch (e) {
        toast("error", netErrMsg(e));
      }
    });
  }

  async function doSetPin() {
    const mobile = val("walLoginMobile");
    const pin = (document.getElementById("walLoginPin") || {}).value || "";
    if (!mobile || !pin) return toast("info", "Enter your mobile number and new PIN");
    await withLoading(document.getElementById("walBtnSetPin"), "Please wait…", async function () {
      try {
        const d = await walletPost({ action: "wallet_auth", sub: "set_pin", mobile: mobile, pin: pin });
        if (!d || !d.ok) {
          toast("error", (d && d.message) || "Failed to set PIN");
          return;
        }
        setSession(d.token, d.mobile);
        toast("success", d.message || "PIN has been set");
        refreshWalletUI();
      } catch (e) {
        toast("error", netErrMsg(e));
      }
    });
  }

  // ---------- Change PIN (logged in: old PIN -> new PIN) ----------
  async function doChangePin() {
    const oldPin = val("walOldPin");
    const newPin = val("walNewPin");
    const confirm = val("walConfirmPin");
    if (!pinOk(oldPin)) return toast("info", "Enter your old password/PIN");
    if (!pwNewOk(newPin)) return toast("info", "New password must be at least 6 characters");
    if (newPin !== confirm) return toast("error", "New PIN and confirm PIN do not match");
    if (newPin === oldPin) return toast("info", "New PIN cannot be the same as the old PIN");
    await withLoading(document.getElementById("walBtnChangePin"), "Changing…", async function () {
      try {
        const d = await walletPost({ action: "wallet_auth", sub: "change_pin", token: getToken(), old_pin: oldPin, new_pin: newPin });
        if (!d || !d.ok) {
          if (d && d.error === "auth") {
            clearSession();
            refreshWalletUI();
          }
          toast("error", (d && d.message) || "Failed to change PIN");
          return;
        }
        clearVals(["walOldPin", "walNewPin", "walConfirmPin"]);
        showWalletView();
        toast("success", d.message || "PIN changed successfully");
      } catch (e) {
        toast("error", netErrMsg(e));
      }
    });
  }

  // ---------- Forgot PIN (mobile -> request to ADMIN -> admin gives code -> code + new PIN + confirm) ----------
  let forgotCooldownIv = null;

  function startForgotCooldown(sec) {
    const btn = document.getElementById("walBtnForgotSend");
    if (!btn) return;
    if (forgotCooldownIv) clearInterval(forgotCooldownIv);
    let left = sec;
    btn.disabled = true;
    const tick = function () {
      if (left <= 0) {
        clearInterval(forgotCooldownIv);
        forgotCooldownIv = null;
        btn.disabled = false;
        btn.textContent = "Request again";
        return;
      }
      btn.textContent = "Request again (" + left + "s)";
      left--;
    };
    tick();
    forgotCooldownIv = setInterval(tick, 1000);
  }

  async function doForgotSend() {
    const mobile = val("walForgotMobile");
    if (!mobile) return toast("info", "Enter your mobile number or user name");
    const btn = document.getElementById("walBtnForgotSend");
    let sent = false;
    await withLoading(btn, "Sending request…", async function () {
      try {
        const d = await walletPost({ action: "wallet_auth", sub: "forgot_pin_request", mobile: mobile });
        if (!d || !d.ok) {
          toast("error", (d && d.message) || "Failed to send request");
          return;
        }
        sent = true;
        const s2 = document.getElementById("walForgotStep2");
        if (s2) s2.style.display = "grid";
        toast("success", d.message || "Request sent to admin");
        const c = document.getElementById("walForgotCode");
        if (c) c.focus();
      } catch (e) {
        toast("error", netErrMsg(e));
      }
    });
    if (sent) startForgotCooldown(60);
  }

  async function doForgotReset() {
    const mobile = val("walForgotMobile");
    const code = val("walForgotCode");
    const newPin = val("walForgotNewPin");
    const confirm = val("walForgotConfirmPin");
    if (!/^[0-9]{6}$/.test(code)) return toast("info", "Enter the 6-digit code from admin");
    if (!pwNewOk(newPin)) return toast("info", "New password must be at least 6 characters");
    if (newPin !== confirm) return toast("error", "New PIN and confirm PIN do not match");
    await withLoading(document.getElementById("walBtnForgotReset"), "Setting…", async function () {
      try {
        const d = await walletPost({ action: "wallet_auth", sub: "forgot_pin_reset", mobile: mobile, code: code, new_pin: newPin });
        if (!d || !d.ok) {
          toast("error", (d && d.message) || "Failed to reset PIN");
          return;
        }
        clearVals(["walForgotCode", "walForgotNewPin", "walForgotConfirmPin"]);
        const s2 = document.getElementById("walForgotStep2");
        if (s2) s2.style.display = "none";
        setSession(d.token, d.mobile);
        toast("success", "New PIN set. You are logged in.");
        refreshWalletUI();
        refreshUserDash();
      } catch (e) {
        toast("error", netErrMsg(e));
      }
    });
  }

  function doLogout() {
    clearSession();
    refreshWalletUI();
    // লগআউটের পর অটোমেটিক লগইন পেজে যাবে
    location.href = "login.html";
  }


  const TF_PAY_NUMBERS = {
    bKash: "01921018882",
    Nagad: "01921018882",
    Rocket: "01921018882"
  };

  let tfState = { method: "", amount: 0, sender: "", orderId: "", endsAt: 0 };
  let tfCountdownIv = null;
  let tfPollIv = null;

  function showTopupView() {
    // নতুন আলাদা-পাতার টপ-আপ ফ্লো (topup-amount.html …)। পুরোনো ইনলাইন ফ্লো দেখতে window.PB_OLD_TOPUP = true সেট করুন।
    if (!window.PB_OLD_TOPUP) { location.href = "topup-amount.html"; return; }
    document.querySelectorAll(".view-section").forEach(function (el) { el.style.display = "none"; });
    const v = document.getElementById("topup-view");
    if (v) v.style.display = "block";
    window.scrollTo(0, 0);
    tfShow("tfStepA");
    loadWalletHistory();
  }
  window.goTopup = showTopupView;

  function tfShow(step) {
    ["tfStepA", "tfStepB", "tfStepC", "tfStepD"].forEach(function (id) {
      const el = document.getElementById(id);
      if (el) el.style.display = id === step ? "block" : "none";
    });
  }

  function tfStopTimers() {
    if (tfCountdownIv) { clearInterval(tfCountdownIv); tfCountdownIv = null; }
    if (tfPollIv) { clearInterval(tfPollIv); tfPollIv = null; }
  }

  function tfStartCountdown() {
    tfStopTimers();
    tfState.endsAt = Date.now() + 15 * 60 * 1000;
    const tick = function () {
      const left = Math.max(0, tfState.endsAt - Date.now());
      const sec = Math.floor(left / 1000);
      const m = Math.floor(sec / 60);
      const s = sec % 60;
      const el = document.getElementById("tfCountdown");
      if (el) el.textContent = m + "m " + (s < 10 ? "0" : "") + s + "s left";
      if (left <= 0 && tfCountdownIv) {
        clearInterval(tfCountdownIv);
        tfCountdownIv = null;
      }
    };
    tick();
    tfCountdownIv = setInterval(tick, 1000);
    // Poll order status every 8s
    let startBal = null;
    tfPollIv = setInterval(async function () {
      try {
        const token = getToken();
        if (!token) return;
        const d = await walletPost({ action: "wallet_auth", sub: "me", token: token });
        if (!d || !d.ok) return;
        const bal = Number(d.balance) || 0;
        if (startBal === null) startBal = bal;
        if (tfState.orderId) {
          const url = api();
          if (url) {
            const res = await fetch(url + "?order_id=" + encodeURIComponent(tfState.orderId) + "&token=" + encodeURIComponent(getToken()));
            const data = await res.json();
            if (data && String(data.status || "").toLowerCase() === "completed") {
              tfStopTimers();
              const msg = document.getElementById("walletTopMsg");
              if (msg) msg.innerHTML = "✅ Top-up successful!";
              refreshWalletUI();
              refreshUserDash();
              tfShow("tfStepA");
              showWalletView();
              alert("Top-up verified. Balance updated.");
              return;
            }
          }
        }
        // Balance increased while waiting
        if (startBal !== null && bal > startBal + 0.01) {
          tfStopTimers();
          refreshWalletUI();
          refreshUserDash();
          tfShow("tfStepA");
          showWalletView();
          alert("Top-up successful! New balance: ৳" + bal.toFixed(2));
        }
      } catch (e) {}
    }, 8000);
  }

  function tfSelectMethod(method) {
    if (String(method).toLowerCase() === "bkash") { alert("নোটিশ: বিকাশে সেন্ড মানি আপাতত বন্ধ আছে। অনুগ্রহ করে নগদ অথবা রকেটে টাকা পাঠান।"); method = "Nagad"; }
    tfState.method = method;
    document.querySelectorAll(".tf-method").forEach(function (b) {
      const on = b.getAttribute("data-method") === method;
      b.classList.toggle("selected", on);
      b.setAttribute("aria-checked", on ? "true" : "false");
    });
    const go = document.getElementById("tfGoPayer");
    if (go) { go.disabled = !(Number(document.getElementById("walTopAmount").value) >= MIN_TOPUP && method); go.textContent = "Pay with " + method; }
  }

  function tfGoToPayer() {
    const amount = Number((document.getElementById("walTopAmount") || {}).value);
    if (!amount || amount < MIN_TOPUP) {
      alert("Minimum " + MIN_TOPUP + " BDT");
      return;
    }
    if (!tfState.method) {
      alert("Choose a method");
      return;
    }
    tfState.amount = amount;
    const n = document.getElementById("tfPayerMethodName");
    if (n) n.textContent = tfState.method;
    tfShow("tfStepB");
  }

  async function tfCreatePendingAndWait() {
    const sender = ((document.getElementById("walTopSender") || {}).value || "").trim();
    const msg = document.getElementById("walletTopMsg");
    const token = getToken();
    if (!token) {
      if (msg) msg.textContent = "Please log in first";
      return;
    }
    const digits = sender.replace(/\D/g, "");
    if (digits.length < 10) {
      alert("Enter the number you will send from");
      return;
    }
    tfState.sender = digits.slice(0, 11);
    tfState.orderId = "";
    // Show Paymently-style wait screen (order created when TrxID submitted or SMS matched after submit)
    const num = TF_PAY_NUMBERS[tfState.method] || "01921018882";
    ["tfWaitMethod", "tfWaitMethod2"].forEach(function (id) {
      const el = document.getElementById(id);
      if (el) el.textContent = tfState.method;
    });
    ["tfWaitAmount", "tfWaitAmount2"].forEach(function (id) {
      const el = document.getElementById(id);
      if (el) el.textContent = String(tfState.amount);
    });
    const pn = document.getElementById("tfPayNumber");
    if (pn) pn.textContent = num;
    const pn2 = document.getElementById("tfPayNumber2");
    if (pn2) pn2.textContent = num;
    const pa = document.getElementById("tfPayAmtCopy");
    if (pa) pa.textContent = tfState.amount + " BDT";
    const pa2 = document.getElementById("tfPayAmt2");
    if (pa2) pa2.textContent = tfState.amount + " BDT";
    const pid = document.getElementById("tfPendingId");
    if (pid) pid.textContent = "After sending the payment, submit the TrxID below, or wait for SMS auto-verification.";
    if (msg) msg.textContent = "";
    tfShow("tfStepC");
    tfStartCountdown();
  }

  async function doTopup() {
    // Manual TrxID submit (step D) — update existing pending or create with real trx
    const amount = tfState.amount || Number((document.getElementById("walTopAmount") || {}).value);
    const method = tfState.method || "Nagad";
    const txn = ((document.getElementById("walTopTxn") || {}).value || "").trim();
    const msg = document.getElementById("walletTopMsg");
    const token = getToken();
    if (!token) {
      if (msg) msg.textContent = "Please log in first";
      return;
    }
    if (!amount || amount < MIN_TOPUP) {
      if (msg) msg.textContent = "Minimum " + MIN_TOPUP + " BDT";
      return;
    }
    if (!txn || txn.length < 6) {
      if (msg) msg.textContent = "Enter a valid TrxID";
      return;
    }
    if (msg) msg.textContent = "Submitting…";
    try {
      const d = await walletPost({
        action: "wallet_topup",
        token: token,
        amount: amount,
        paid_from: method,
        txn_id: txn,
        sender: tfState.sender || "",
        comments: tfState.sender ? ("sender:" + tfState.sender) : "",
        replace_order_id: tfState.orderId || ""
      });
      if (!d || !d.ok) {
        if (msg) msg.textContent = (d && d.message) || (d && d.error) || "Top-up failed";
        return;
      }
      tfStopTimers();
      if (msg) {
        msg.innerHTML = "Top-up ID: <b>" + esc(d.order_id) + "</b><br>" +
          esc(d.message || "") +
          (d.status === "Completed" ? "<br>New balance: ৳" + (Number(d.balance) || 0) : "<br>Balance will be added once verified.");
      }
      if (d.status === "Completed") {
        if (d.balance != null) window._walletBalance = Number(d.balance);
        refreshWalletUI();
        refreshUserDash();
        tfShow("tfStepA");
      } else {
        tfState.orderId = d.order_id || tfState.orderId;
        tfShow("tfStepC");
        tfStartCountdown();
      }
      // টপ-আপ অর্ডার নয়: lastOrderId (Track Order) এ সেভ করা হয় না
    } catch (e) {
      if (msg) msg.textContent = netErrMsg(e);
    }
  }

  function wireTopupFlow() {
    document.querySelectorAll(".tf-method").forEach(function (b) {
      b.addEventListener("click", function () {
        tfSelectMethod(b.getAttribute("data-method"));
      });
      b.addEventListener("keydown", function (e) { if (b.getAttribute("aria-disabled") === "true") { e.preventDefault(); tfSelectMethod(b.getAttribute("data-method")); return; }
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          tfSelectMethod(b.getAttribute("data-method"));
        }
      });
    });
    // Demo default: bKash pre-selected so the Pay button reads "Pay with bKash".
    if (!tfState.method) tfSelectMethod("Nagad");
    const amt = document.getElementById("walTopAmount");
    if (amt) amt.addEventListener("input", function () {
      const go = document.getElementById("tfGoPayer");
      if (go) go.disabled = !(Number(amt.value) >= MIN_TOPUP && tfState.method);
    });
    const goP = document.getElementById("tfGoPayer");
    if (goP) goP.addEventListener("click", tfGoToPayer);
    ["tfBackA", "tfBackA2"].forEach(function (id) {
      const el = document.getElementById(id);
      if (el) el.addEventListener("click", function () { tfStopTimers(); tfShow("tfStepA"); });
    });
    const goW = document.getElementById("tfGoWait");
    if (goW) goW.addEventListener("click", tfCreatePendingAndWait);
    const backB = document.getElementById("tfBackB");
    if (backB) backB.addEventListener("click", function () { tfStopTimers(); tfShow("tfStepB"); });
    const backC = document.getElementById("tfBackC");
    if (backC) backC.addEventListener("click", function () { tfShow("tfStepC"); tfStartCountdown(); });
    const fb = document.getElementById("tfFallbackLink");
    if (fb) fb.addEventListener("click", function (e) {
      e.preventDefault();
      tfShow("tfStepD");
    });
    function copyText(t) {
      try {
        navigator.clipboard.writeText(t);
        alert("Copied");
      } catch (e) {
        const ta = document.createElement("textarea");
        ta.value = t;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
        alert("Copied");
      }
    }
    const cn = document.getElementById("tfCopyNum");
    if (cn) cn.addEventListener("click", function () {
      copyText((document.getElementById("tfPayNumber") || {}).textContent || "");
    });
    const ca = document.getElementById("tfCopyAmt");
    if (ca) ca.addEventListener("click", function () {
      copyText(String(tfState.amount || ""));
    });
  }



  async function placeWalletOrder() {
    const msg = document.getElementById("walletPayMsg");
    const token = getToken();
    if (!token) {
      if (msg) msg.textContent = "Please log in from the Wallet tab first";
      return;
    }
    if (typeof selectedPackage === "undefined" || !selectedPackage) {
      if (msg) msg.textContent = "No service selected";
      return;
    }
    const link = ((document.getElementById("orderLink") || {}).value || "").trim();
    const qty = Number((document.getElementById("orderQuantity") || {}).value || 0);
    const comments = (typeof orderComments !== "undefined" ? orderComments : "") || "";
    const total = Number((document.getElementById("payAmountDisplay") || {}).innerText || 0);
    const linkCheck = typeof window.pbValidateOrderLink === "function"
      ? window.pbValidateOrderLink(selectedPackage, link) : { ok: !!link };
    const minQ = Number(selectedPackage.min) || 1, maxQ = Number(selectedPackage.max) || 999999999;
    if (!linkCheck.ok || qty < minQ || qty > maxQ) {
      if (msg) msg.textContent = !linkCheck.ok ? linkCheck.message
        : "পরিমাণ সঠিক নয়। এই সার্ভিসে সর্বনিম্ন " + minQ.toLocaleString("en-US") + " এবং সর্বোচ্চ " + maxQ.toLocaleString("en-US") + " পরিমাণে অর্ডার করা যাবে।";
      return;
    }
    if (!confirm("৳" + total.toFixed(2) + " will be deducted from your Wallet and the order placed. OK?")) return;
    if (msg) msg.textContent = "Processing…";
    const btn = document.getElementById("walletPayBtn");
    if (btn) btn.disabled = true;
    // প্রভাইডার ক্লায়েন্ট থেকে পাঠানো হয় না; সার্ভার নিজের রাউটিং থেকে ঠিক করে।
    const orderBody = {
      action: "wallet_order",
      token: token,
      service_code: selectedPackage.code,
      service_name: selectedPackage.name,
      platform: selectedPackage.platform || "",
      link: link,
      quantity: qty,
      comments: comments,
      amount: total,
      client_ref: pbClientRef(selectedPackage.code, link, qty, comments)
    };
    try {
      const d = await walletPost(orderBody);
      if (!d || !d.ok) {
        if (msg) msg.textContent = (d && d.message) || (d && d.error) || "Order failed";
        if (btn) btn.disabled = false;
        return;
      }
      pbClearClientRef(selectedPackage.code, link, qty, comments); // নিশ্চিত সফল — তবেই ref মোছা
      if (msg) msg.textContent = "Success! Order: " + d.order_id + " · Balance ৳" + (Number(d.balance) || 0).toFixed(2);
      try { localStorage.setItem("lastOrderId", d.order_id); } catch (e) {}
      // Show success-ish pending with processing
      if (typeof showSuccessStatus === "function") {
        showSuccessStatus({
          order_id: d.order_id,
          service_code: selectedPackage.code,
          service_name: selectedPackage.name,
          platform: selectedPackage.platform || "",
          link: link,
          quantity: qty,
          amount: d.amount,
          txn_id: "WALLET",
          paid_from: "Wallet",
          whatsapp: getMobile(),
          status: "Processing",
          created_at: new Date().toISOString()
        });
      } else if (typeof showPendingStatus === "function") {
        showPendingStatus({
          order_id: d.order_id,
          service_name: selectedPackage.name,
          amount: d.amount,
          status: "Processing",
          paid_from: "Wallet",
          txn_id: "WALLET"
        });
      } else {
        alert("Order placed: " + d.order_id + "\nIt is now Processing. Check Track Order.");
      }
      // hide gateway grids
      const go = document.getElementById("gateway-overlay");
      if (go) {
        // leave success views to handlers
      }
    } catch (e) {
      if (msg) msg.textContent = netErrMsg(e);
    }
    if (btn) btn.disabled = false;
  }

  async function refreshWalletPayBox() {
    const box = document.getElementById("walletPayBox");
    if (!box) return;
    const token = getToken();
    if (!token) {
      box.style.display = "none";
      return;
    }
    box.style.display = "block";
    try {
      const d = await walletPost({ action: "wallet_auth", sub: "me", token: token });
      const label = document.getElementById("walletPayBalLabel");
      const need = Number((document.getElementById("payAmountDisplay") || {}).innerText || 0);
      if (d && d.ok) {
        const bal = Number(d.balance) || 0;
        if (label) label.textContent = "Balance ৳" + bal.toFixed(2) + (need ? (" · Needed ৳" + need.toFixed(2)) : "");
        const btn = document.getElementById("walletPayBtn");
        if (btn) {
          btn.disabled = bal < need;
          btn.textContent = bal < need ? "Low balance, top up" : "Pay with Wallet";
        }
      } else {
        box.style.display = "none";
      }
    } catch (e) {
      box.style.display = "none";
    }
  }

  window.refreshWalletPayBox = refreshWalletPayBox;
  window.placeWalletOrder = placeWalletOrder;

  // ---------- Instant wallet order (no payment popup) + "Your order received" box at the top ----------
  function abEsc(v) {
    return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function abShowResult(ok, html) {
    const box = document.getElementById("abOrderResult");
    if (!box) return;
    box.style.display = "block";
    box.style.background = ok ? "#0d2b20" : "#2b1010";
    box.style.border = ok ? "1px solid #14532d" : "1px solid #7f1d1d";
    box.style.color = ok ? "#6ee7b7" : "#fca5a5";
    box.innerHTML = '<button type="button" aria-label="close" id="abOrderResultX" style="position:absolute;top:8px;right:10px;background:none;border:none;color:inherit;font-size:18px;cursor:pointer;">✕</button>' + html;
    const x = document.getElementById("abOrderResultX");
    if (x) x.addEventListener("click", function () { box.style.display = "none"; });
    try { box.scrollIntoView({ behavior: "smooth", block: "start" }); } catch (e) {}
  }

  // ---------- ব্যালেন্স কম: ফর্মে "টপ-আপ করুন" বাটন (ধাপ ৭) ----------
  // অর্ডার শুধু ওয়ালেট ব্যালেন্স থেকে হয়। ব্যালেন্স কম হলে সরাসরি bKash/Nagad/Rocket পেমেন্ট আর খোলে না;
  // বদলে ফর্মে #abLowBal বক্স আসে, বাটন চাপলে টপ-আপ পেজ খোলে (দরকারি অ্যামাউন্ট আগে থেকে বসানো)।
  function lowBalSet(total, bal) {
    const box = document.getElementById("abLowBal");
    if (!box) return;
    if (!(total > 0) || isNaN(bal) || bal >= total) { box.hidden = true; return; }
    const need = Math.max(MIN_TOPUP, Math.ceil(total - bal));
    const txt = document.getElementById("abLowBalTxt");
    if (txt) txt.textContent = "Balance ৳" + bal.toFixed(2) + " · Needed ৳" + total.toFixed(2);
    const btn = document.getElementById("abLowBalBtn");
    if (btn) btn.setAttribute("data-amt", String(need));
    box.hidden = false;
  }
  function lowBalOpenTopup() {
    const btn = document.getElementById("abLowBalBtn");
    const amt = Number(btn && btn.getAttribute("data-amt")) || 0;
    if (!window.PB_OLD_TOPUP) { location.href = "topup-amount.html" + (amt >= MIN_TOPUP ? "?amt=" + amt : ""); return; }
    showTopupView();
    const inp = document.getElementById("walTopAmount");
    if (inp && amt >= MIN_TOPUP) {
      inp.value = String(amt);
      try { inp.dispatchEvent(new Event("input", { bubbles: true })); } catch (e) {}
    }
  }
  let _lowBalFetching = false;
  // ফর্মে কোয়ান্টিটি/লিংক বদলালেই চার্জ অনুযায়ী ব্যালেন্স যাচাই (ব্যালেন্স না জানা থাকলে একবার এনে ক্যাশ)
  async function pbLowBalCheck(total) {
    const box = document.getElementById("abLowBal");
    if (!box) return;
    const token = getToken();
    if (!token || !(total > 0)) { box.hidden = true; return; }
    let bal = Number(window._walletBalance);
    if (isNaN(bal)) {
      if (_lowBalFetching) return;
      _lowBalFetching = true;
      try {
        const me = await walletPost({ action: "wallet_auth", sub: "me", token: token });
        if (me && me.ok) { bal = Number(me.balance) || 0; window._walletBalance = bal; }
      } catch (e) {}
      _lowBalFetching = false;
      if (isNaN(bal)) return;
    }
    lowBalSet(total, bal);
  }
  window.pbLowBalCheck = pbLowBalCheck;

  /** অর্ডার সবসময় এখানেই শেষ হয় (সফল বা দেখানো এরর) — সরাসরি পেমেন্ট পপআপ আর নেই।
   *  প্রি-ফ্লাইট "me" কল নেই: ক্যাশ ব্যালেন্সেই চলে (ক্যাশ না থাকলে একবারই আনে);
   *  ব্যালেন্স সার্ভারেই যাচাই হয়, আর সফল উত্তরে ফ্রেশ ব্যালেন্স আসে। */
  async function walletInstantOrder(pkg, link, qty, comments) {
    if (typeof window.pbNormalizeOrderLink === "function") link = window.pbNormalizeOrderLink(link);
    const token = getToken();
    if (!token) { location.href = "login.html"; return true; }
    if (!pkg) return true;
    const linkCheck = typeof window.pbValidateOrderLink === "function"
      ? window.pbValidateOrderLink(pkg, link) : { ok: !!link };
    const minQ = Number(pkg.min) || 1, maxQ = Number(pkg.max) || 999999999;
    if (!linkCheck.ok || Number(qty) < minQ || Number(qty) > maxQ) {
      abShowResult(false, "<b>অর্ডার হয়নি</b><br>" + abEsc(!linkCheck.ok ? linkCheck.message
        : "পরিমাণ সঠিক নয়। এই সার্ভিসে সর্বনিম্ন " + minQ.toLocaleString("en-US") + " এবং সর্বোচ্চ " + maxQ.toLocaleString("en-US") + " পরিমাণে অর্ডার করা যাবে।"));
      return true;
    }
    const price = (typeof packageSellPrice === "function") ? packageSellPrice(pkg) : 0;
    const total = Number(((price * Number(qty)) / 1000).toFixed(2));
    if (!total || total <= 0) {
      abShowResult(false, "<b>অর্ডার হয়নি</b><br>দাম যাচাই করা যায়নি। পেজ রিফ্রেশ করে আবার চেষ্টা করুন।");
      return true;
    }
    let bal = Number(window._walletBalance);
    if (isNaN(bal)) {
      try {
        const me = await walletPost({ action: "wallet_auth", sub: "me", token: token });
        if (me && !me.ok && me.error === "busy") {
          abShowResult(false, "<b>অর্ডার হয়নি</b><br>সার্ভার ব্যস্ত, একটু পরে আবার চেষ্টা করুন।");
          return true;
        }
        if (!me || !me.ok) {
          if (me && me.error === "auth") {
            abShowResult(false, "<b>লগইনের মেয়াদ শেষ</b><br>আবার <a href=\"login.html\" style=\"color:inherit;text-decoration:underline;\">লগইন</a> করুন। টাকা কাটেনি।");
          } else {
            abShowResult(false, "<b>অর্ডার হয়নি</b><br>সার্ভার থেকে ব্যালেন্স যাচাই করা যায়নি। টাকা কাটেনি, একটু পরে আবার চেষ্টা করুন।");
          }
          return true;
        }
        bal = Number(me.balance) || 0;
        window._walletBalance = bal;
      } catch (e) {
        abShowResult(false, "<b>অর্ডার হয়নি</b><br>" + abEsc(netErrMsg(e)));
        return true;
      }
    }
    lowBalSet(total, bal);   // ফ্রেশ ব্যালেন্সে যথেষ্ট হলে আগের (পুরনো) সতর্কবার্তা লুকায়
    if (bal < total) {
      abShowResult(false, "<b>অর্ডার হয়নি — ব্যালেন্স কম</b><br>আপনার ব্যালেন্স ৳" + bal.toFixed(2) +
        ", এই অর্ডারে লাগবে ৳" + total.toFixed(2) + "। টাকা কাটেনি। আগে টপ-আপ করে আবার অর্ডার করুন।");
      const lb = document.getElementById("abLowBal");
      if (lb) { try { lb.scrollIntoView({ behavior: "smooth", block: "center" }); } catch (e) {} }
      return true;
    }
    if (ordering) return true;
    ordering = true;
    // প্রভাইডার ক্লায়েন্ট থেকে পাঠানো হয় না; সার্ভার নিজের রাউটিং থেকে ঠিক করে।
    const orderBody2 = {
      action: "wallet_order",
      token: token,
      service_code: pkg.code,
      service_name: pkg.name,
      platform: pkg.platform || "",
      link: link,
      quantity: Number(qty),
      comments: comments || "",
      amount: total,
      client_ref: pbClientRef(pkg.code, link, qty, comments || "")
    };
    try {
      const d = await walletPost(orderBody2);
      if (!d || !d.ok) {
        if (d && d.error === "auth") {
          abShowResult(false, "<b>লগইনের মেয়াদ শেষ</b><br>আবার <a href=\"login.html\" style=\"color:inherit;text-decoration:underline;\">লগইন</a> করুন।");
          return true;
        }
        if (d && d.balance != null) window._walletBalance = Number(d.balance);
        if (d && d.error === "insufficient_balance") {
          lowBalSet(total, Number(d.balance) || 0);
          abShowResult(false, "<b>অর্ডার হয়নি — ব্যালেন্স কম</b><br>আপনার ব্যালেন্স ৳" +
            (Number(d.balance) || 0).toFixed(2) + ", এই অর্ডারে লাগবে ৳" + total.toFixed(2) +
            "। টাকা কাটেনি। আগে টপ-আপ করে আবার অর্ডার করুন।");
          return true;
        }
        abShowResult(false, "<b>অর্ডার হয়নি</b><br>" + abEsc((d && (d.message || d.error)) || "অর্ডার ব্যর্থ হয়েছে। আবার চেষ্টা করুন।"));
        return true;
      }
      pbClearClientRef(pkg.code, link, qty, comments || ""); // নিশ্চিত সফল — তবেই ref মোছা
      if (d.balance != null) window._walletBalance = Number(d.balance);
      try { localStorage.setItem("lastOrderId", d.order_id); } catch (e) {}
      // সাথে সাথে হিস্ট্রিতে দেখাই (Pending) — সার্ভারের তালিকা এলে মিলে যাবে
      try {
        if (window.PB_ORDERS && typeof window.PB_ORDERS.prepend === "function") {
          window.PB_ORDERS.prepend({ order_id: d.order_id, service_code: pkg.code, service_name: pkg.name, platform: pkg.platform || "", link: link, quantity: Number(qty), amount: total, status: "Pending", created_at: new Date().toISOString() });
        }
      } catch (e) {}
      const charged = (d.amount != null ? Number(d.amount) : total);
      abShowResult(true,
        '<div style="font-size:22px;font-weight:700;margin-bottom:6px;">Your order received</div>' +
        "ID: " + abEsc(d.order_id) + "<br>" +
        "Service: " + abEsc(pkg.name) + "<br>" +
        "Link: " + abEsc(link) + "<br>" +
        "Quantity: " + abEsc(qty) + "<br>" +
        "Charge: ৳" + charged.toFixed(2) + "<br>" +
        "Balance: ৳" + (Number(d.balance) || 0).toFixed(2));
      ["abLink", "abQty", "abComments"].forEach(function (id) { const el = document.getElementById(id); if (el) el.value = ""; });
      lowBalSet(0, 0);
      // ফ্রেশ ব্যালেন্স সরাসরি দেখাই — refreshWalletUI/refreshUserDash-এর ২টা "me" কল
      // + ১টা history কল আর লাগে না (উত্তরেই d.balance আসে); updateUserDash-কে
      // আধা ডেটা দিলে total_spend/total_orders মুছে যেত, তাই শুধু ব্যালেন্সের জায়গাগুলো আপডেট করি
      if (d.balance != null) {
        const nb = Number(d.balance) || 0;
        setNavBalance(nb);
        const balEl = document.getElementById("walletBal");
        if (balEl) { balEl.setAttribute("data-v", String(nb)); balEl.textContent = "৳" + nb.toFixed(2); }
        const udB = document.getElementById("udBalance");
        if (udB) udB.textContent = "৳" + nb.toLocaleString("en-BD", { maximumFractionDigits: 2 });
        try {
          const c = JSON.parse(localStorage.getItem("pb_dash_cache") || "null");
          if (c && c.d) { c.d.balance = nb; localStorage.setItem("pb_dash_cache", JSON.stringify(c)); }
        } catch (e) {}
      }
      return true;
    } catch (e) {
      // নেটওয়ার্ক/টাইমআউটে একবার নিজে রিট্রাই — একই client_ref, তাই ডাবল ডেবিট হবে না।
      try {
        await new Promise(function (r) { setTimeout(r, 2000); });
        const d2 = await walletPost(orderBody2);
        if (d2 && d2.ok) {
          pbClearClientRef(pkg.code, link, qty, comments || ""); // রিট্রাইয়ে নিশ্চিত সফল — তবেই ref মোছা
          if (d2.balance != null) window._walletBalance = Number(d2.balance);
          try { localStorage.setItem("lastOrderId", d2.order_id); } catch (e2) {}
          abShowResult(true, '<div style="font-size:22px;font-weight:700;margin-bottom:6px;">অর্ডার পেয়েছি</div>' +
            "ID: " + abEsc(d2.order_id) + "<br>সার্ভিস: " + abEsc(pkg.name) + "<br>পরিমাণ: " + abEsc(qty) +
            "<br>চার্জ: ৳" + Number(d2.amount != null ? d2.amount : total).toFixed(2) +
            "<br>ব্যালেন্স: ৳" + (Number(d2.balance) || 0).toFixed(2));
          return true;
        }
        abShowResult(false, "<b>অর্ডার হয়নি</b><br>" + abEsc((d2 && (d2.message || d2.error)) || netErrMsg(e)));
        return true;
      } catch (e3) {
        abShowResult(false, "<b>অর্ডার হয়নি</b><br>" + abEsc(netErrMsg(e3)) + "<br><small>টাকা কেটেছে কিনা নিশ্চিত হতে ওয়ালেট ব্যালেন্স বা My Order দেখুন। আবার অর্ডার করলে একই অর্ডার দুবার হবে না।</small>");
        return true;
      }
    } finally {
      ordering = false;
    }
  }
  window.walletInstantOrder = walletInstantOrder;




  document.addEventListener("DOMContentLoaded", function () {
    const btnReg = document.getElementById("walBtnRegister");
    const btnLogin = document.getElementById("walBtnLogin");
    const btnSetPin = document.getElementById("walBtnSetPin");
    const btnLogout = document.getElementById("walBtnLogout");
    const btnTop = document.getElementById("walBtnTopup");
    if (btnReg) btnReg.addEventListener("click", doRegister);
    if (btnLogin) btnLogin.addEventListener("click", doLogin);
    if (btnSetPin) btnSetPin.addEventListener("click", doSetPin);
    if (btnLogout) btnLogout.addEventListener("click", doLogout);
    const on = function (id, fn) { const el = document.getElementById(id); if (el) el.addEventListener("click", fn); };
    on("walBtnChangePin", doChangePin);
    on("walBtnForgotSend", doForgotSend);
    on("walBtnForgotReset", doForgotReset);
    on("pbSideChangePin", function () {
      const sc = document.getElementById("pbSidebarClose");
      if (sc) sc.click();
      if (!getToken()) { showWalletView(); return; }
      document.querySelectorAll(".view-section").forEach(function (el) { el.style.display = "none"; });
      const v = document.getElementById("pin-view");
      if (v) v.style.display = "block";
      window.scrollTo(0, 0);
    });
    on("pinBackWallet", showWalletView);
    on("walBtnForgot", function () {
      const m = document.getElementById("walForgotMobile");
      if (m && !m.value) m.value = val("walLoginMobile");
      walShowAuthTab("forgot");
    });
    on("walBtnForgotBack", function () { walShowAuthTab("login"); });
    if (btnTop) btnTop.addEventListener("click", doTopup);

    const tabLogin = document.getElementById("walTabBtnLogin");
    const tabReg = document.getElementById("walTabBtnRegister");
    const panelLogin = document.getElementById("walPanelLogin");
    const panelReg = document.getElementById("walPanelRegister");
    const panelForgot = document.getElementById("walPanelForgot");
    function walShowAuthTab(which) {
      const onLogin = which === "login";
      const onForgot = which === "forgot";
      if (panelLogin) panelLogin.style.display = onLogin ? "grid" : "none";
      if (panelReg) panelReg.style.display = which === "register" ? "grid" : "none";
      if (panelForgot) panelForgot.style.display = onForgot ? "grid" : "none";
      if (tabLogin) {
        tabLogin.style.background = onLogin ? "#6ee7b7" : "transparent";
        tabLogin.style.color = onLogin ? "#0b0f14" : "#94a3b8";
      }
      if (tabReg) {
        const r = which === "register";
        tabReg.style.background = r ? "#6ee7b7" : "transparent";
        tabReg.style.color = r ? "#0b0f14" : "#94a3b8";
      }
    }
    // walShowAuthTab is defined above; handlers for the buttons registered earlier call it lazily
    if (tabLogin) tabLogin.addEventListener("click", function () { walShowAuthTab("login"); });
    if (tabReg) tabReg.addEventListener("click", function () { walShowAuthTab("register"); });

    function wirePinToggle(btnId, inputId) {
      const btn = document.getElementById(btnId);
      const input = document.getElementById(inputId);
      if (!btn || !input) return;
      btn.addEventListener("click", function () {
        const show = input.type === "password";
        input.type = show ? "text" : "password";
        btn.textContent = show ? "🙈" : "👁";
      });
    }
    wirePinToggle("walToggleLoginPin", "walLoginPin");
    wirePinToggle("walToggleRegPin", "walRegPin");
    wirePinToggle("walToggleOldPin", "walOldPin");
    wirePinToggle("walToggleNewPin", "walNewPin");
    wirePinToggle("walToggleConfirmPin", "walConfirmPin");
    wirePinToggle("walToggleForgotNew", "walForgotNewPin");
    wirePinToggle("walToggleForgotConfirm", "walForgotConfirmPin");

    wireTopupFlow();
    const tpBtn = document.getElementById("walBtnTopupPage");
    if (tpBtn) tpBtn.addEventListener("click", showTopupView);
    const tpBack = document.getElementById("tfBackWallet");
    if (tpBack) tpBack.addEventListener("click", function () { tfStopTimers(); showWalletView(); });
    // Add Funds card: live summary + Pay button label + quick-amount highlight
    (function afWire() {
      const amtEl = document.getElementById("walTopAmount");
      const goBtn = document.getElementById("tfGoPayer");
      if (!amtEl) return;
      function money(n) { return "৳" + (Number(n) || 0).toFixed(2); }
      function refresh() {
        const v = Number(amtEl.value) || 0;
        const a = document.getElementById("afSumAmount");
        const f = document.getElementById("afSumFee");
        const t = document.getElementById("afSumTotal");
        if (a) a.textContent = money(v);
        if (f) f.textContent = money(0);
        if (t) t.textContent = money(v);
        if (goBtn) goBtn.textContent = "Pay with " + (tfState.method || "Nagad");
        document.querySelectorAll(".tf-qamt").forEach(function (b) {
          b.classList.toggle("active", Number(b.getAttribute("data-amt")) === v);
        });
      }
      amtEl.addEventListener("input", refresh);
      document.querySelectorAll(".tf-qamt").forEach(function (b) {
        b.addEventListener("click", function () { setTimeout(refresh, 0); });
      });
      refresh();
    })();
    const histBtn = document.getElementById("walBtnHistory");
    if (histBtn) histBtn.addEventListener("click", loadWalletHistory);
    document.querySelectorAll(".tf-qamt").forEach(function (b) {
      b.addEventListener("click", function () {
        const inp = document.getElementById("walTopAmount");
        if (inp) inp.value = b.getAttribute("data-amt");
        const go = document.getElementById("tfGoPayer");
        if (go) go.disabled = !(Number(inp && inp.value) >= MIN_TOPUP && tfState.method);
      });
    });

    const nav = document.getElementById("navWalletBtn");
    if (nav) nav.addEventListener("click", function (e) {
      e.preventDefault();
      showWalletView();
    });

    const tab = document.querySelector('.main-tab[data-view="wallet"]');
    if (tab) tab.addEventListener("click", function () { showWalletView(); });

    const loginBtn = document.getElementById("udLoginBtn");
    if (loginBtn) {
      loginBtn.addEventListener("click", function (e) {
        e.preventDefault();
        e.stopPropagation();
        showWalletView();
      });
    }

    const addFund = document.getElementById("udAddFundBtn");
    if (addFund) {
      addFund.addEventListener("click", function (e) {
        e.preventDefault();
        if (getToken()) { showTopupView(); } else { showWalletView(); }
      });
    }

    const lowBtn = document.getElementById("abLowBalBtn");
    if (lowBtn) lowBtn.addEventListener("click", lowBalOpenTopup);

    const wPay = document.getElementById("walletPayBtn");
    if (wPay) wPay.addEventListener("click", placeWalletOrder);

    refreshUserDash();
  });
})();
