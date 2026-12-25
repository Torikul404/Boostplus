/* ==========================================================
   design/skin.js — glue for the redesigned Boostplus (2026-12-10)
   Only wires NEW markup added for the redesign; no existing
   function is replaced and no existing hook is changed.
   Depends (all optional, fails silently): app-sidebar.js (PB_nav),
   app-catalog.js (pickSearchResult), app-core.js (PB_TOPUP_BONUS,
   pbRenderBonusUI), ref-rail.js (#rfPopList), app-wallet.js (#walletBal).
   ========================================================== */
(function () {
  "use strict";
  function $(id) { return document.getElementById(id); }
  function esc(v) { return String(v == null ? "" : v).replace(/[&<>\"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }

  /* ---------- tiny toast (same markup as app-wallet.js toast) ---------- */
  function toast(text) {
    var host = $("pbToastHost"); if (!host) return;
    var t = document.createElement("div");
    t.className = "pb-toast info"; t.setAttribute("role", "status");
    var ic = document.createElement("span"); ic.className = "pb-t-ic"; ic.textContent = "⚠️";
    var m = document.createElement("span"); m.className = "pb-t-msg"; m.textContent = text;
    var x = document.createElement("button"); x.type = "button"; x.className = "pb-t-x"; x.setAttribute("aria-label", "Close"); x.textContent = "×";
    t.appendChild(ic); t.appendChild(m); t.appendChild(x);
    host.appendChild(t);
    while (host.children.length > 3) host.removeChild(host.firstChild);
    requestAnimationFrame(function () { t.classList.add("show"); });
    var gone = false;
    function close() { if (gone) return; gone = true; if (t.parentNode) t.parentNode.removeChild(t); }
    x.addEventListener("click", close);
    setTimeout(close, 4000);
  }

  /* ---------- sidebar: drawer "New Order" button ---------- */
  function initDrawerNew() {
    var b = $("bdDrawerNew"); if (!b) return;
    b.addEventListener("click", function () { if (window.PB_nav && PB_nav.go) PB_nav.go("new-order"); });
  }

  /* ---------- sidebar: menu items with no dedicated page ----------
     Dashboard = home (New Order). Notifications has no list page —
     show the live site notice if one is on, else say there is none. */
  function initMenuExtras() {
    var side = $("pbSidebar"); if (!side) return;
    side.addEventListener("click", function (e) {
      var it = e.target && e.target.closest ? e.target.closest(".pb-side-item[data-go]") : null;
      if (!it) return;
      var name = it.getAttribute("data-go");
      if (name === "dashboard" && window.PB_nav && PB_nav.go) PB_nav.go("new-order");
      if (name === "notifications") {
        var nb = document.querySelector("#pbNotice .t");
        toast(nb && nb.textContent ? nb.textContent.trim() : "No new notifications.");
      }
    });
  }

  /* ---------- New Order: Top Services (mirror of #rfPopList) ---------- */
  function initTopServices() {
    var card = $("bdTopServices"), list = $("bdTopList"), all = $("bdTopAll"), src = $("rfPopList");
    if (!card || !list || !src) return;
    var last = null;
    function sync() {
      var html = src.innerHTML || "";
      if (html === last) return;
      last = html;
      if (!src.children.length) { card.hidden = true; list.innerHTML = ""; return; }
      card.hidden = false;
      list.innerHTML = html;
    }
    if (window.MutationObserver) new MutationObserver(sync).observe(src, { childList: true });
    setInterval(sync, 1500);
    sync();
    if (all) all.addEventListener("click", function () { if (window.PB_nav && PB_nav.go) PB_nav.go("services"); });
    list.addEventListener("click", function (e) {
      var b = e.target && e.target.closest ? e.target.closest(".rf-popitem") : null;
      if (!b) return;
      try {
        if (typeof pickSearchResult === "function") pickSearchResult(b.getAttribute("data-code"));
        setTimeout(function () { var f = $("dropdownPicker"); if (f && f.scrollIntoView) f.scrollIntoView({ behavior: "smooth", block: "start" }); }, 220);
      } catch (err) { /* catalog not ready yet — ignore */ }
    });
  }

  /* ---------- New Order: Important Notes link ---------- */
  function initNotes() {
    var n = $("bdNotes"); if (!n) return;
    n.addEventListener("click", function (e) {
      var t = e.target && e.target.closest ? e.target.closest("[data-go]") : null;
      if (t && window.PB_nav && PB_nav.go) PB_nav.go(t.getAttribute("data-go"));
    });
  }

  /* ---------- New Order: Order Summary ---------- */
  function initOrderSummary() {
    var card = $("bdOrderSummary"), empty = $("bdSummaryEmpty"), body = $("bdSummaryBody");
    var fields = $("abOrderFields"), svcT = $("serviceTriggerText"), link = $("abLink"), qty = $("abQty"), chg = $("abCharge");
    if (!card || !empty || !body || !fields) return;
    function sync() {
      var on = fields.style.display !== "none" && !fields.hidden;
      empty.hidden = on;
      body.hidden = !on;
      if (!on) return;
      var rows = [];
      var svc = svcT ? svcT.textContent.trim() : "";
      if (svc && svc !== "Select") rows.push(["Service", svc]);
      if (link && link.value) rows.push(["Link", link.value]);
      if (qty && qty.value) rows.push(["Quantity", qty.value]);
      if (chg) rows.push(["Charge", chg.textContent.trim()]);
      body.innerHTML = rows.map(function (r) { return "<div><dt>" + esc(r[0]) + "</dt><dd>" + esc(r[1]) + "</dd></div>"; }).join("") || "";
      if (!rows.length) { empty.hidden = false; body.hidden = true; }
    }
    if (window.MutationObserver) {
      new MutationObserver(sync).observe(fields, { attributes: true, attributeFilter: ["style", "hidden"] });
      if (chg) new MutationObserver(sync).observe(chg, { childList: true, characterData: true, subtree: true });
    }
    [link, qty].forEach(function (el) { if (el) el.addEventListener("input", sync); });
    document.addEventListener("click", function () { setTimeout(sync, 180); }, true);
    sync();
  }

  /* ---------- Add Balance: Deposit bonus tiers (from the server config) ---------- */
  function renderBonusTiers() {
    var card = $("bdBonusCard"), box = $("bdBonusTiers");
    if (!card || !box) return;
    var cfg = window.PB_TOPUP_BONUS;
    if (!cfg || !cfg.tiers || !cfg.tiers.length) { card.hidden = true; return; }
    var tiers = cfg.tiers.slice().sort(function (a, b) { return a.min - b.min; });
    box.innerHTML = tiers.map(function (t, i) {
      var range = i < tiers.length - 1 ? "৳" + Number(t.min).toLocaleString("en-US") + " – ৳" + (Number(tiers[i + 1].min) - 1).toLocaleString("en-US") : "৳" + Number(t.min).toLocaleString("en-US") + "+";
      return '<div class="bd-bonus__tier"><span>' + esc(range) + '</span><b>' + esc(t.percent) + '%</b></div>';
    }).join("");
    card.hidden = false;
  }
  function initBonusTiers() {
    if (!$("bdBonusCard")) return;
    renderBonusTiers();
    var n = 0, iv = setInterval(function () { renderBonusTiers(); if (++n > 20) clearInterval(iv); }, 1500);
    try {
      var orig = window.pbRenderBonusUI;
      if (typeof orig === "function") window.pbRenderBonusUI = function () { try { orig(); } catch (e) {} renderBonusTiers(); };
    } catch (e) {}
  }

  /* ---------- Add Balance: header balance pill mirrors #walletBal ---------- */
  function initTopupBal() {
    var pill = $("bdTfBal"), src = $("walletBal");
    if (!pill || !src) return;
    function sync() { var t = (src.textContent || "").trim(); if (t) pill.textContent = "≈ " + t; }
    if (window.MutationObserver) new MutationObserver(sync).observe(src, { childList: true, characterData: true, subtree: true });
    setInterval(sync, 2000);
    sync();
  }

  /* ---------- Support: Ai / Human toggle + subcategory pills + Order ID counter ---------- */
  function initTicketMode() {
    var form = $("tkForm"), ai = $("bdTkAi"), human = $("bdTkHuman"), subs = $("bdTkSubs"),
        cat = $("tkCategory"), sub = $("tkSub"), oid = $("tkOrderId"), cnt = $("bdTkCount");
    if (!form || !ai || !human || !cat || !sub) return;
    function setMode(mode) {
      var isAi = mode === "ai";
      ai.setAttribute("aria-pressed", isAi ? "true" : "false");
      human.setAttribute("aria-pressed", isAi ? "false" : "true");
      form.classList.toggle("bd-tk-human", !isAi);
      if (subs) subs.hidden = !isAi;
    }
    function setSub(v) {
      var found = false;
      Array.prototype.forEach.call(sub.options, function (o) { if (o.value === v) found = true; });
      if (!found) return;
      if (sub.value !== v) { sub.value = v; sub.dispatchEvent(new Event("change", { bubbles: true })); }
      if (subs) subs.querySelectorAll("button[data-sub]").forEach(function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-sub") === v ? "true" : "false"); });
    }
    ai.addEventListener("click", function () {
      if (cat.value !== "Orders") { cat.value = "Orders"; cat.dispatchEvent(new Event("change", { bubbles: true })); }
      setMode("ai");
    });
    human.addEventListener("click", function () {
      if (cat.value !== "Other") { cat.value = "Other"; cat.dispatchEvent(new Event("change", { bubbles: true })); }
      setMode("human");
    });
    if (subs) subs.addEventListener("click", function (e) {
      var b = e.target && e.target.closest ? e.target.closest("button[data-sub]") : null;
      if (!b) return;
      setSub(b.getAttribute("data-sub"));
    });
    cat.addEventListener("change", function () { setMode(cat.value === "Orders" ? "ai" : "human"); });
    sub.addEventListener("change", function () {
      if (subs) subs.querySelectorAll("button[data-sub]").forEach(function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-sub") === sub.value ? "true" : "false"); });
    });
    function syncCount() {
      if (!oid || !cnt) return;
      var n = oid.value.split(",").map(function (s) { return s.trim(); }).filter(Boolean).length;
      cnt.textContent = n + " / 100";
    }
    if (oid) oid.addEventListener("input", syncCount);
    function syncAll() {
      setMode(cat.value === "Orders" ? "ai" : "human");
      if (subs) subs.querySelectorAll("button[data-sub]").forEach(function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-sub") === sub.value ? "true" : "false"); });
      syncCount();
    }
    document.addEventListener("pb:tickets-open", function () { setTimeout(syncAll, 60); });
    syncAll();
  }

  /* ---------- footer + in-page navigation (data-bd-go / data-bd-topup) ---------- */
  function initBdNav() {
    document.addEventListener("click", function (e) {
      var g = e.target && e.target.closest ? e.target.closest("[data-bd-go]") : null;
      if (g) {
        e.preventDefault();
        if (window.PB_nav && PB_nav.go) PB_nav.go(g.getAttribute("data-bd-go"));
        return;
      }
      var t = e.target && e.target.closest ? e.target.closest("[data-bd-topup]") : null;
      if (t) {
        e.preventDefault();
        if (typeof window.goTopup === "function") window.goTopup();
      }
    });
  }

  /* ---------- Add Balance: "coming soon" methods ---------- */
  function initTopupSoon() {
    var grid = $("tfMethodGrid"); if (!grid) return;
    function soon(e) {
      var s = e.target && e.target.closest ? e.target.closest(".bd-tf-soon") : null;
      if (!s) return;
      toast("This payment method is coming soon. Please use bKash, Nagad or Rocket.");
    }
    grid.addEventListener("click", soon);
    grid.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === " ") { var s = e.target && e.target.closest ? e.target.closest(".bd-tf-soon") : null; if (s) { e.preventDefault(); toast("This payment method is coming soon. Please use bKash, Nagad or Rocket."); } }
    });
  }

  /* ---------- Support: auto-suggest a ticket message in AI mode ----------
     Fills an empty message and refreshes a previous auto-suggestion when the
     subcategory or order ID changes, so the text always matches the chosen
     subcategory (2026-12-25: Speed up text travelled under Refill).
     Text the user typed themselves is never overwritten. */
  function initTicketSuggest() {
    var sub = $("tkSub"), oid = $("tkOrderId"), msg = $("tkMessage");
    if (!sub || !oid || !msg) return;
    var last = "";
    var AUTO = /^(Please (speed up|refill|cancel) my order( #\S+)?\.|My order( #\S+)? shows as completed but I did not receive it\. Please check\.)/;
    function suggest() {
      var cur = msg.value.trim();
      if (cur && cur !== last && !AUTO.test(cur)) return;
      var id = oid.value.trim().toUpperCase();
      var s = sub.value, text = "";
      if (s === "Speed up") text = id ? "Please speed up my order #" + id + ". It is taking longer than expected." : "Please speed up my order.";
      else if (s === "Refill") text = id ? "Please refill my order #" + id + ". The count has dropped." : "Please refill my order.";
      else if (s === "Partial / Cancel") text = id ? "Please cancel my order #" + id + "." : "Please cancel my order.";
      else if (s === "Other") text = id ? "My order #" + id + " shows as completed but I did not receive it. Please check." : "My order shows as completed but I did not receive it. Please check.";
      else return;
      msg.value = text; last = text;
    }
    sub.addEventListener("change", suggest);
    oid.addEventListener("input", suggest);
  }

  /* ---------- Services List: Knowledge Base accordion ---------- */
  function initServicesKb() {
    var kb = document.querySelector(".bd-kb"); if (!kb) return;
    kb.addEventListener("click", function (e) {
      var q = e.target && e.target.closest ? e.target.closest(".faq-question") : null;
      if (!q) return;
      var item = q.closest(".faq-item"); if (!item) return;
      var ans = item.querySelector(".faq-answer"); if (!ans) return;
      var open = ans.hidden;
      ans.hidden = !open;
      q.setAttribute("aria-expanded", open ? "true" : "false");
      item.classList.toggle("open", open);
    });
  }

  /* ---------- Statistics: Live Updates toggle + Date Range ---------- */
  function initStatsControls() {
    var live = $("bdDnLive"), range = $("bdDnRange");
    if (live) live.addEventListener("change", function () {
      if (window.PB_DONE && PB_DONE.setLive) PB_DONE.setLive(live.checked);
    });
    if (range) range.addEventListener("change", function () {
      if (window.PB_DONE && PB_DONE.setRange) PB_DONE.setRange(Number(range.value) || 24);
    });
  }

  /* ---------- My Order: Clear selection ---------- */
  function initOrdersClear() {
    var b = $("ohClearSel"); if (!b) return;
    b.addEventListener("click", function () {
      var list = $("ohList"); if (!list) return;
      list.querySelectorAll("input[data-sel]:checked").forEach(function (c) {
        c.checked = false;
        c.dispatchEvent(new Event("change", { bubbles: true }));
      });
    });
  }

  function init() {
    initDrawerNew(); initMenuExtras(); initTopServices(); initNotes();
    initOrderSummary(); initBonusTiers(); initTopupBal(); initTicketMode();
    initBdNav(); initTopupSoon(); initTicketSuggest(); initServicesKb(); initStatsControls(); initOrdersClear();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
