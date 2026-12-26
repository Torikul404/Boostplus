/* boostplus — টপ-আপ (R14: রেফারেন্স-স্টাইল কার্ড ডিজাইন; লজিক অপরিবর্তিত): প্রতিটি ধাপ আলাদা পাতা (topup-amount, topup-bkash/nagad/rocket/npsb, topup-pay, topup-result)।
   ডেটা পাঠায় সাইটের আসল ব্যাকএন্ডে (wallet_topup); ধাপগুলোর মাঝের তথ্য sessionStorage-এ থাকে।
   পেমেন্ট নম্বর/ভার্চুয়াল নম্বর বদলাতে নিচের CFG দেখুন। */
(function () {
  "use strict";
  var API = "https://boostplus-api.mdtorikulislam438856.workers.dev/api"; var APPS_API = "https://script.google.com/macros/s/AKfycbxacUqhDDc_2kRsedBF_x8zTrqUhNloQryVEkKuJzDC7SAyh_po6BbxX2F0ZLrrPmhV/exec";
  var CFG = { pay: "01921018882", nagadVirtual: "9856 000883905438", min: 20, minutes: 15 }; // nagadVirtual ফাঁকা রাখলে সারিটি লুকায়
  var FEE = { bkash: 18.5, nagad: 15, rocket: 17, npsb: 10 }; // প্রতি ১০০০ টাকায় ফি (৳); ব্যাকএন্ড Code.gs-এর TOPUP_FEE_PER_1000-এর সাথে এক রাখুন
  var IMG = "topup/img/", KEY = "pb_topup", TOK = "pb_wallet_token";
  var M = { bkash: { n: "bKash", c: "#d10f63" }, nagad: { n: "Nagad", c: "#e8532a" }, rocket: { n: "Rocket", c: "#8c2b8f" }, npsb: { n: "NPSB", c: "#4f46e5" } };
  var S = (function () { try { return Object.assign({ lang: "en", amt: 0, m: "", w: "nagad", sender: "", id: "", order: "", res: "", end: 0, bal: null }, JSON.parse(sessionStorage.getItem(KEY) || "{}")); } catch (e) { return { lang: "en", amt: 0, m: "", w: "nagad", sender: "", id: "", order: "", res: "", end: 0, bal: null }; } })();
  var BKASH_OFF = "নোটিশ: বিকাশে সেন্ড মানি আপাতত বন্ধ আছে। অনুগ্রহ করে নগদ অথবা রকেটে টাকা পাঠান।"; if (S.m === "bkash") { S.m = ""; S.sender = ""; } if (S.w === "bkash") S.w = "nagad";
  var T = null, PAGE = "", FILE = "", app = null;
  function feeOf(a, m) { var r = FEE[m] || 0; return Math.round((Number(a) || 0) * r / 1000 * 100) / 100; }
  function tot() { return Number(((Number(S.amt) || 0) + feeOf(S.amt, S.m)).toFixed(2)); }
  function save() { try { sessionStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
  function bn(x) { return String(x); }   // R8: Western digits
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function fmt(n) { return "৳" + bn(Number(n).toFixed(2)); }
  function token() { try { return localStorage.getItem(TOK) || ""; } catch (e) { return ""; } }
  function bg(v) { document.documentElement.style.background = v || ""; document.body.style.background = v || ""; }
  function stop() { if (T) { clearInterval(T); T = null; } }
  function go(p) { save(); location.href = p + ".html"; }
  function back(p) { save(); location.replace(p + ".html"); }
  function reset() { S.amt = 0; S.m = ""; S.sender = ""; S.id = ""; S.order = ""; S.res = ""; S.end = 0; save(); }
  function post(body, timeoutMs) {
    var ctrl = typeof AbortController === "function" ? new AbortController() : null, tm = setTimeout(function () { if (ctrl) ctrl.abort(); }, timeoutMs || 30000);
    return fetch(API, { method: "POST", mode: "cors", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(body), signal: ctrl ? ctrl.signal : undefined })
      .then(function (r) { return r.json(); }).finally(function () { clearTimeout(tm); });
  }
  function balance() {
    if (!token()) return Promise.resolve();
    return post({ action: "wallet_auth", sub: "me", token: token() }).then(function (d) {
      if (d && d.ok && d.balance != null) { S.bal = Number(d.balance) || 0; save(); var b = document.querySelector(".bal b"); if (b) b.textContent = fmt(S.bal); var s2 = document.getElementById("s2"); if (s2) s2.textContent = fmt(S.bal + S.amt); }
      else if (d && d.error === "auth") { sessionExpired(); }
    }).catch(function () {});
  }
  /* ===== R14: reference-style templates (logic below is unchanged) ===== */
  var PRESETS = [50, 100, 200, 500, 1000, 2000];
  var BONUS = null, BONUS_DONE = false;          // real bonus config (service_meta.topup_bonus); null = no bonus
  var HIST = { s: "idle", rows: [], all: false };  // payment history (wallet_auth history, ledger)
  var SVG = {
    back: '<path d="M15 18l-6-6 6-6"/>',
    wallet: '<rect x="3" y="6" width="18" height="13" rx="3"/><path d="M3 10h18"/><circle cx="16.5" cy="14.5" r="1.2"/>',
    lock: '<rect x="5" y="11" width="14" height="9" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
    help: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.5"/><path d="M5.6 5.6l3.9 3.9M14.5 14.5l3.9 3.9M18.4 5.6l-3.9 3.9M9.5 14.5l-3.9 3.9"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
    hist: '<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v4h4"/><path d="M12 8v4l3 2"/>',
    phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18h2"/>',
    shield: '<path d="M12 3l8 3v6c0 4.5-3.2 7.8-8 9-4.8-1.2-8-4.5-8-9V6z"/><path d="M9 12l2 2 4-4"/>'
  };
  function ic(n, s) { return '<svg viewBox="0 0 24 24" width="' + (s || 18) + '" height="' + (s || 18) + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + SVG[n] + "</svg>"; }
  function bar(href) {
    return '<div class="rt-bar"><div class="rt-bar__in"><a class="rt-back" href="' + href + '" aria-label="Back">' + ic("back", 20) + '</a><div class="rt-title">Add funds</div><span class="bal">' + ic("wallet", 16) + '<span class="sr">Balance</span><b>' + (S.bal == null ? "—" : fmt(S.bal)) + "</b></span></div></div>";
  }
  function steps(i) {
    var n = ["Amount", "Payment", "Processing"];
    return '<div class="steps" role="list" aria-label="Steps">' + n.map(function (t, k) {
      var c = k < i ? "done" : k === i ? "cur" : "";
      return '<div class="st ' + c + '" role="listitem"' + (k === i ? ' aria-current="step"' : "") + "><i>" + (k < i ? ic("check", 14) : bn(k + 1)) + "</i><span>" + t + "</span></div>";
    }).join("") + "</div>";
  }
  function page(href, i, body) { return bar(href) + '<div class="rt-main">' + steps(i) + body + "</div>"; }
  function loginCard() {
    var keep = (S.amt > 0) ? '<p class="mu">আপনার তথ্য রাখা আছে: ' + fmt(tot()) + (S.id ? " · TrxID " + esc(S.id) : "") + " — লগইনের পর এই পেজেই ফিরে আসবেন, আবার টাকা পাঠাতে হবে না।</p>" : "";
    return bar("index.html") + '<div class="rt-main"><section class="rf-card rf-card--form rt-login"><span class="rf-iconsq rf-iconsq--lg">' + ic("lock", 20) + '</span><h1>আগে লগইন করুন</h1><p class="mu">ফান্ড অ্যাড করতে লগইন লাগবে। লগইনের মেয়াদ শেষ হয়ে থাকলে আবার লগইন করুন — পাঠানো টাকা হারাবে না।</p>' + keep + '<a class="rf-button rf-button--primary rf-button--lg rf-button--block" href="login.html?next=' + (S.amt >= CFG.min && S.m ? "topup-pay.html" : "topup-amount.html") + '">লগইন করুন</a></section></div>';
  }
  function sessionExpired() {
    try { localStorage.removeItem(TOK); } catch (e) {}
    save(); stop();
    if (app) app.innerHTML = loginCard();
  }
  function logoSm(k) { return '<img class="rt-ml" src="' + IMG + k + '-s.png" alt="" width="40" height="40">'; }
  function mlogo(k) { return k === "npsb" ? '<img class="rt-ml rt-ml--wide" src="' + IMG + 'npsb.svg" alt="" width="56" height="40">' : logoSm(k); }
  function stepHead(no, title, sub) { return '<div class="rf-step"><span class="rf-step__no" aria-hidden="true">' + no + '</span><div><div class="rf-step__title">' + title + '</div><div class="rf-step__sub">' + sub + "</div></div></div>"; }
  function sumPanel() {
    var r = function (l, v, b) { return '<div class="rt-ro' + (b ? " rt-ro--b" : "") + '"><span>' + l + "</span><b>" + v + "</b></div>"; };
    return '<div class="rf-panel rt-sumbox">' + r("Amount", fmt(S.amt)) + r("Fee", fmt(feeOf(S.amt, S.m))) + r("Total to send", fmt(tot()), 1) + "</div>";
  }
  function bonusFor(a) {
    var out = { bonus: 0, percent: 0 };
    if (!BONUS || !BONUS.tiers || !BONUS.tiers.length) return out;
    var best = null; BONUS.tiers.slice().sort(function (x, y) { return x.min - y.min; }).forEach(function (t) { if (a >= t.min) best = t; });
    if (best) { out.percent = best.percent; out.bonus = Math.floor(a * best.percent / 100); }   // same rule as the backend (topupBonusFor_)
    return out;
  }
  function bonusUI() {
    var on = !!(BONUS && BONUS.tiers && BONUS.tiers.length), sc = document.getElementById("sumc"); if (!sc) return;
    sc.classList.toggle("has-bonus", on);
    var bc = document.getElementById("bcell"); if (bc) bc.hidden = !on;
    Array.prototype.forEach.call(document.querySelectorAll(".rt-bn"), function (el) {
      var b = on ? bonusFor(Number(el.getAttribute("data-b"))) : null;
      if (b && b.bonus > 0) { el.textContent = "+৳" + bn(b.bonus) + " bonus"; el.hidden = false; } else { el.textContent = ""; el.hidden = true; }
    });
    var cur = bonusFor(Number(S.amt) || 0), sb = document.getElementById("sb"), sg = document.getElementById("sg");
    if (sb) sb.textContent = on && S.amt > 0 && cur.bonus > 0 ? "+৳" + bn(cur.bonus) : "—";
    if (sg) sg.textContent = fmt((Number(S.amt) || 0) + (on ? cur.bonus : 0));
  }
  function loadBonus() {
    if (BONUS_DONE) { bonusUI(); return; }
    BONUS_DONE = true;
    try { var c = JSON.parse(sessionStorage.getItem("pb_topup_bonus") || "null"); if (c && Date.now() - c.t < 600000) { BONUS = c.v; bonusUI(); return; } } catch (e) {}
    fetch("https://boostplus-api.mdtorikulislam438856.workers.dev/service_meta").then(function (r) { return r.json(); }).then(function (d) {
      BONUS = (d && d.ok && d.topup_bonus && d.topup_bonus.active && Array.isArray(d.topup_bonus.tiers) && d.topup_bonus.tiers.length) ? d.topup_bonus : null;
      try { sessionStorage.setItem("pb_topup_bonus", JSON.stringify({ t: Date.now(), v: BONUS })); } catch (e) {}
      bonusUI();
    }).catch(function () { bonusUI(); });
  }
  function isFund(r) { var a = Number(r.amount) || 0, t = String(r.type || "").toLowerCase(); return a > 0 && (t === "topup" || t === "adjust"); }
  function histTitle(r) { var t = String(r.type || "").toLowerCase(), ref = String(r.ref || ""); return t === "topup" ? "Top-up" : /-BONUS$/.test(ref) ? "Top-up bonus" : "Balance added"; }
  function histUI() {
    var el = document.getElementById("hist"); if (!el) return;
    if (HIST.s === "idle" || HIST.s === "loading") { el.innerHTML = '<div class="mu rt-pad">Loading…</div>'; return; }
    if (HIST.s === "err") { el.innerHTML = '<div class="mu rt-pad">পেমেন্টের ইতিহাস আনা যায়নি। ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।</div><button type="button" class="rf-button rf-button--soft rf-button--sm" data-hretry="1">আবার চেষ্টা করুন</button>'; return; }
    if (!HIST.rows.length) { el.innerHTML = '<div class="mu rt-pad">No top-ups yet. Your first payment will show up here.</div>'; return; }
    var rows = HIST.all ? HIST.rows : HIST.rows.slice(0, 5);
    el.innerHTML = rows.map(function (r) {
      var when = String(r.created_at || "").slice(0, 19).replace("T", " "), id = String(r.ref || r.id || "").replace(/-BONUS$/, "");
      return '<div class="rt-h"><div class="rt-h__top"><span class="rf-iconsq">' + ic("wallet", 16) + '</span><div class="rt-h__t">' + esc(histTitle(r)) + '</div><span class="rt-pill">+৳' + bn((Number(r.amount) || 0).toFixed(2)) + '</span></div><div class="rt-h__chips">' + (id ? '<span class="rf-chip rf-chip--id">' + esc(id) + "</span>" : "") + (when ? '<span class="rf-chip rf-chip--date">' + esc(when) + "</span>" : "") + "</div></div>";
    }).join("") + (HIST.rows.length > 5 ? '<button type="button" class="rf-button rf-button--soft rf-button--sm rt-more" data-hall="1">' + (HIST.all ? "Show less" : "Show all (" + bn(HIST.rows.length) + ")") + "</button>" : "");
  }
  function loadHistory() {
    if (HIST.s === "loading" || HIST.s === "ok") { histUI(); return; }
    if (!token()) return;
    HIST.s = "loading"; histUI();
    post({ action: "wallet_auth", sub: "history", token: token(), limit: 1, ledger_limit: 100 }, 12000).then(function (d) {
      if (d && d.error === "auth") { sessionExpired(); return; }
      if (!d || !d.ok) { HIST.s = "err"; histUI(); return; }
      HIST.rows = (d.ledger || []).filter(isFund); HIST.s = "ok"; histUI();
    }).catch(function () { HIST.s = "err"; histUI(); });
  }
  var R = {
    amount: function () {
      var q = PRESETS.map(function (a) { return '<button type="button" class="chip" data-q="' + a + '" aria-pressed="' + (S.amt === a) + '"><b>৳' + bn(a) + '</b><span class="rt-bn" data-b="' + a + '" hidden></span></button>'; }).join("");
      var ms = Object.keys(M).map(function (k) { var off = k === "bkash"; return '<button type="button" class="m" data-m="' + k + '" aria-pressed="' + (S.m === k) + '"' + (off ? ' disabled aria-disabled="true" style="opacity:.45;filter:grayscale(1)"' : '') + '>' + mlogo(k) + '<span class="rt-mn">' + M[k].n + (off ? ' (বন্ধ)' : '') + "</span></button>"; }).join("");
      var gk = function (ico, tone, t, s) { return '<div class="rf-row"><span class="rf-iconsq rf-iconsq--' + tone + '">' + ic(ico, 16) + '</span><div class="rf-row__body"><div class="rf-row__title">' + t + '</div><div class="rf-row__sub">' + s + "</div></div></div>"; };
      return page("index.html", 0,
        '<section class="rf-card rf-card--form" aria-label="Method">' + stepHead(1, "Method", "Choose how you want to pay") + '<div role="alert" style="margin:0 0 12px;padding:12px;border:1px solid #f59e0b;border-radius:10px;background:#fffbeb;color:#92400e;font-weight:600;">' + BKASH_OFF + '</div><div class="rt-methods" role="group" aria-label="Payment method">' + ms + '</div></section>' +
        '<section class="rf-card rf-card--form" aria-label="Amount">' + stepHead(2, "Amount", "Enter the amount you want to add") +
          '<label class="rf-label" for="amt">Amount (BDT)</label><div class="rf-field rf-field--lg rt-amt"><b aria-hidden="true">৳</b><input id="amt" type="number" inputmode="numeric" placeholder="0" value="' + (S.amt || "") + '"></div><div class="rf-hint" id="hint">Minimum ৳' + bn(CFG.min) + "</div>" +
          '<div class="rt-ro rt-mt"><span id="fl">Fee</span><b id="s3">' + fmt(feeOf(S.amt, S.m)) + '</b></div><div class="rt-ro"><span>Total to send</span><b id="s4">' + fmt(tot()) + '</b></div><div class="rt-ro"><span>Balance after top-up</span><b id="s2">' + (S.bal == null ? "—" : fmt(S.bal + S.amt)) + "</b></div>" +
          '<div class="rt-quick rt-mt"><div class="rf-micro">Quick amount</div><div class="grid3">' + q + '</div><div class="rt-sum" id="sumc"><div><span>Amount</span><b id="s1">' + fmt(S.amt) + '</b></div><div id="bcell" hidden><span>Bonus</span><b class="rt-g" id="sb">—</b></div><div><span>You get</span><b class="rt-p" id="sg">' + fmt(S.amt) + "</b></div></div></div>" +
          '<button type="button" class="rf-button rf-button--primary rf-button--lg rf-button--block rt-mt" id="go" disabled>' + ic("lock", 16) + " Pay</button></section>" +
        '<section class="rf-card rf-card--form" aria-label="Good to know"><div class="rf-step"><span class="rf-iconsq rf-iconsq--lg">' + ic("info", 20) + '</span><div><div class="rf-step__title">Good to know</div></div></div>' +
          gk("clock", "green", "Added after verification", "Your balance is added as soon as the payment is verified.") + gk("receipt", "purple", "Keep your Transaction ID", "Do not delete it until the balance is added.") + gk("help", "amber", "Payment problem?", '<a href="index.html#tickets">Open a ticket</a> and we will check it.') + "</section>" +
        '<section class="rf-card rf-card--form" aria-label="Payment history"><div class="rf-step"><span class="rf-iconsq rf-iconsq--lg">' + ic("hist", 20) + '</span><div><div class="rf-step__title">Payment history</div><div class="rf-step__sub">Your recent top-ups and bonuses</div></div></div><div id="hist" aria-live="polite"></div></section>');
    },
    npsb: function () {
      var ws = ["bkash", "nagad", "rocket"].map(function (k) { var off = k === "bkash"; return '<button type="button" class="m rt-w" data-w="' + k + '" aria-pressed="' + (S.w === k) + '"' + (off ? ' disabled aria-disabled="true" style="opacity:.45;filter:grayscale(1)"' : '') + '>' + logoSm(k) + '<span class="rt-mn">' + M[k].n + (off ? ' (বন্ধ)' : '') + "</span></button>"; }).join("");
      return page("topup-amount.html", 0, '<section class="rf-card rf-card--form">' + stepHead(3, "NPSB transfer", "Choose which wallet the money goes to") + '<div role="alert" style="margin:0 0 12px;padding:12px;border:1px solid #f59e0b;border-radius:10px;background:#fffbeb;color:#92400e;font-weight:600;">' + BKASH_OFF + '</div><div class="grid3">' + ws + "</div>" + sumPanel() + '<div class="grid2 rt-mt"><a class="rf-button rf-button--outline rf-button--lg" href="topup-amount.html">Back</a><button type="button" class="rf-button rf-button--primary rf-button--lg" id="ok">Continue</button></div></section>');
    },
    nagad: function () {
      bg("#fff");
      var en = S.lang === "en", dg = (S.sender || "").split("");
      var cells = Array.apply(null, Array(11)).map(function (_, i) { return (i == 3 || i == 7 ? "<b>-</b>" : "") + '<input aria-label="' + (en ? "Digit " : "অঙ্ক ") + bn(i + 1) + '" maxlength="1" inputmode="numeric" data-i="' + i + '" value="' + (dg[i] || "") + '">'; }).join("");
      var N = en ? { tot: "Total Amount:", am: "BDT " + tot().toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }), chg: "Charge:", z: "BDT " + feeOf(S.amt, S.m).toFixed(2), lb: "Your Nagad Account Number", tc: 'By clicking/tapping "Proceed" you are agreeing to boostplus <a href="terms.html" style="color:inherit"><b>Terms and Conditions</b></a>', pr: "Proceed", cl: "Close" }
        : { tot: "মোট অ্যামাউন্ট:", am: fmt(tot()), chg: "চার্জ:", z: fmt(feeOf(S.amt, S.m)), lb: "আপনার Nagad অ্যাকাউন্ট নম্বর", tc: '"এগিয়ে যান" ক্লিক/ট্যাপ করার মাধ্যমে আপনি boostplus-এর <a href="terms.html" style="color:inherit"><b>শর্তাবলীতে</b></a> সম্মতি দিচ্ছেন।', pr: "Proceed", cl: "Close" };
      return '<div class="nd"><div class="ndc"><div class="lang" role="group" aria-label="Language"><button data-lang="bn" aria-pressed="' + !en + '">বাং</button><button data-lang="en" aria-pressed="' + en + '">Eng</button></div><div class="nbr"><img src="' + IMG + 'logo.svg" alt="" width="60" height="60"><div class="nnm">boostplus</div></div><div class="nl"><div><b>' + N.tot + "</b> " + N.am + "</div><div><b>" + N.chg + "</b> " + N.z + '</div></div><div class="nlb">' + N.lb + '</div><div class="cells" id="cells">' + cells + '</div><div class="err" id="er" hidden></div><div class="ntc">' + N.tc + '</div><div class="nbt"><button class="sm" id="ok">' + N.pr + '</button><a class="sm" href="topup-amount.html" style="display:flex;align-items:center;justify-content:center;text-decoration:none">' + N.cl + '</a></div><div class="ngl"><img src="' + IMG + 'ngd.svg" alt="Nagad"></div></div></div>';
    },
    wallet: function (m) {
      var c = { bkash: "#e2136e", rocket: "#8c2b8f" }[m], en = S.lang === "en", okv = /^01\d{9}$/.test(S.sender);
      bg("#9b9b9b");
      var T2 = en ? { lb: "Your " + M[m].n + " Account Number", ph: "e.g 01XXXXXXXXX", tc: "Confirm and proceed, ", tl: "terms & conditions", cn: "Cancel", cf: "Confirm", am: "৳" + tot().toFixed(2) }
        : { lb: "আপনার " + M[m].n + " অ্যাকাউন্ট নম্বর", ph: "যেমন 01XXXXXXXXX", tc: "নিশ্চিত করে এগিয়ে যান, ", tl: "শর্তাবলি", cn: "বাতিল", cf: "নিশ্চিত করুন", am: fmt(tot()) };
      var cart = '<span class="cart" style="background:none;width:34px;height:34px"><img src="' + IMG + 'logo.svg" alt="" width="34" height="34" style="border-radius:50%;display:block"></span>';
      var mark = m === "bkash" ? (en ? '<img src="' + IMG + 'bken.svg" alt="bKash" style="height:42px">' : '<span class="bkw" role="img" aria-label="বিকাশ"><i>বি</i>কাশ</span><img src="' + IMG + 'bkash-l.png" alt="" style="height:42px">') : '<img src="' + IMG + 'rocket-l.png" alt="' + M[m].n + '">';
      var lg = '<div class="lg" role="group" aria-label="Language"><button data-lang="bn" aria-pressed="' + !en + '">বাং</button><button data-lang="en" aria-pressed="' + en + '">EN</button></div>';
      return '<div class="bk"><div class="bkc" style="--bc:' + c + '">' + lg + '<div class="bkh">' + mark + '</div><div class="bki">' + cart + '<div><div class="nm">boostplus</div><div class="inv">' + (en ? "Balance top-up" : "ব্যালেন্স টপ-আপ") + '</div></div><b class="am">' + T2.am + '</b></div><div class="bkp" style="background:' + c + '"><label class="bl" for="sn">' + T2.lb + '</label><input class="t" id="sn" type="tel" inputmode="numeric" maxlength="11" placeholder="' + T2.ph + '" value="' + esc(S.sender) + '"><div class="bkt">' + T2.tc + '<a href="terms.html" style="color:inherit"><u>' + T2.tl + '</u></a></div><div class="err" id="er" hidden></div></div><div class="bkb"><a class="gb" href="topup-amount.html" style="display:flex;align-items:center;justify-content:center;text-decoration:none">' + T2.cn + '</a><button class="gb cf" id="ok"' + (okv ? "" : " disabled") + '>' + T2.cf + '</button></div><div class="bkf"><span>© boostplus · Secure top-up</span></div></div></div>';
    },
    pay: function () {
      var m = S.m, k = m === "npsb" ? S.w : m;
      var rows = function (l, v, id) { return '<div class="rt-copy"><div><div class="rt-lb">' + l + '</div><b>' + v + '</b></div><button type="button" class="cp" data-c="' + id + '">কপি করুন</button></div>'; };
      var qk = k === "rocket" ? "qr_r.png" : "qr_b.png";
      var sc = m === "npsb" ? "ব্যাংক অ্যাপ থেকে NPSB করে নিচের " + M[k].n + " নম্বরে পাঠান" : "QR স্ক্যান করুন, অথবা নিচের নম্বরে Send Money করুন";
      var qb = (m === "nagad" || m === "npsb") ? '<div class="rf-panel rt-how">' + (m === "npsb" ? sc : "Nagad অ্যাপ খুলে নিচের নম্বরে ঠিক এই পরিমাণ <u>Send Money</u> করুন") + "</div>" : '<div class="qr"><img src="' + IMG + qk + '" alt="' + (k === "rocket" ? "Rocket QR" : "bKash QR") + '" width="' + (k === "rocket" ? "220" : "280") + '"><span>' + sc + "</span></div>";
      var extra = (k === "nagad" && CFG.nagadVirtual) ? rows("Nagad virtual number", CFG.nagadVirtual, "v") : "";
      if (!S.end) { S.end = Date.now() + CFG.minutes * 60000; save(); }
      return page("topup-amount.html", 1, '<section class="rf-card rf-card--form"><div class="rt-paytop"><div><div class="rf-step__sub">Boost Plus · ফান্ড অ্যাড</div><h1>' + M[m].n + ' দিয়ে Send Money করুন</h1></div><b class="rt-big">' + fmt(tot()) + "</b></div>" + qb +
        rows("১) " + M[k].n + " পার্সোনাল নম্বর (Send Money)", CFG.pay, "n") + extra + rows("২) ঠিক এই পরিমাণ পাঠান", "৳" + bn(tot()), "a") +
        '<div class="rt-cd" id="cd" aria-live="off">' + bn(CFG.minutes) + ':00 — এই সময়ের মধ্যে পাঠান</div><label class="rf-label" for="tx">৩) Transaction ID (TrxID) বসান</label><input class="rf-field rf-field--lg" id="tx" placeholder="যেমন: 8N7002M4RB" value="' + esc(S.id) + '" autocomplete="off" autocapitalize="characters" spellcheck="false"><div class="rf-hint">টাকা পাঠানোর পর SMS/অ্যাপে পাওয়া TrxID হুবহু বসান।</div><div class="e2" id="er" role="alert"></div>' +
        '<div class="rt-btns"><button type="button" class="rf-button rf-button--primary rf-button--lg rf-button--block" id="vf">পেমেন্ট যাচাই করুন</button><a class="rf-button rf-button--outline rf-button--lg rf-button--block" href="topup-amount.html">অন্য মাধ্যম বেছে নিন</a></div></section>');
    },
    result: function () {
      stop();
      var r = S.res || "pending", o = {
        success: ["ok", "M22 37l10 10 18-20", "Top-up complete", "Balance has been added to your wallet"],
        pending: ["warn", "M36 20v18l10 6", "Pending, verification in progress", "Your top-up request has been submitted. Balance is added automatically once the payment is verified. Keep this page open to see the update here."],
        failed: ["bad", "M24 24l24 24M48 24L24 48", "Verification failed", "The Transaction ID or amount did not match. Try again or contact support."],
        expired: ["bad", "M24 24l24 24M48 24L24 48", "Time expired", bn(CFG.minutes) + " minutes have passed. Please start again."]
      }[r] || ["warn", "", "", ""];
      var mn = S.m && M[S.m] ? M[S.m].n : "";
      var dr = function (l, v) { return '<div class="rt-ro"><span>' + l + "</span><b>" + v + "</b></div>"; };
      var det = (r === "success" || r === "pending") ? '<div class="rf-panel rt-sumbox">' + dr(r === "success" ? "Added" : "Will be added", fmt(S.amt)) + (r === "success" ? dr("New balance", S.bal == null ? "—" : fmt(S.bal)) : dr("Status", '<span class="rt-w">Pending</span>')) + dr("Method", esc(mn)) + dr("Transaction ID", esc(S.id)) + (S.order ? dr("Top-up ID", esc(S.order)) : "") + "</div>" : "";
      var hb = '<a class="rf-button rf-button--outline rf-button--lg rf-button--block" href="index.html">Back to wallet</a>';
      var b2 = r === "success" ? '<button type="button" class="rf-button rf-button--primary rf-button--lg rf-button--block" data-new="1">New top-up</button>' + hb
        : r === "pending" ? hb
        : r === "failed" ? '<button type="button" class="rf-button rf-button--primary rf-button--lg rf-button--block" data-retry="1">Try again</button>' + hb
        : '<button type="button" class="rf-button rf-button--primary rf-button--lg rf-button--block" data-new="1">Try again</button>' + hb;
      return page("index.html", 2, '<section class="rf-card rf-card--form"><div class="res rt-res--' + o[0] + '"><svg width="72" height="72" viewBox="0 0 72 72" role="img" aria-label="' + o[2] + '"><circle cx="36" cy="36" r="34" fill="currentColor" fill-opacity=".14" stroke="currentColor" stroke-width="2"/><path d="' + o[1] + '" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg><h1>' + o[2] + '</h1><div class="mu">' + o[3] + "</div></div>" + det + '<div class="rt-btns">' + b2 + "</div></section>");
    }
  };
  function view() { return PAGE === "wallet" ? R.wallet(S.m) : R[PAGE](); }
  function guard() {
    if (FILE === "bkash" || S.m === "bkash" || (S.m === "npsb" && S.w === "bkash")) { S.m = ""; S.sender = ""; if (S.w === "bkash") S.w = "nagad"; save(); return "topup-amount"; }
    if (PAGE === "amount") return "";
    var okAmt = S.amt >= CFG.min && S.m;
    if (PAGE === "result") return S.res ? "" : "topup-amount";
    if (!okAmt) return "topup-amount";
    if (PAGE === "pay") return (S.m !== "npsb" && !/^01\d{9}$/.test(S.sender)) ? "topup-" + S.m : "";
    return FILE === S.m ? "" : "topup-" + S.m;   // নম্বর-পাতা শুধু বাছাই করা মেথডেরটাই
  }
  function render(keep) {
    if (!token()) { app.innerHTML = loginCard(); return; }
    app.innerHTML = view(); if (!keep) window.scrollTo(0, 0); after();
  }
  function after() {
    var g = document.getElementById("go");
    if (PAGE === "amount") {
      var a = document.getElementById("amt"), sync = function () {
        S.amt = Number(a.value) || 0; save();
        document.getElementById("s1").textContent = fmt(S.amt);
        document.getElementById("s2").textContent = S.bal == null ? "—" : fmt(S.bal + S.amt);
        document.getElementById("s3").textContent = fmt(feeOf(S.amt, S.m));
        document.getElementById("s4").textContent = fmt(tot());
        document.getElementById("fl").textContent = FEE[S.m] ? "Fee (৳" + bn(FEE[S.m]) + " per 1,000)" : "Fee";
        document.getElementById("hint").style.color = S.amt && S.amt < CFG.min ? "var(--bad)" : "";
        g.disabled = !(S.amt >= CFG.min && S.m);
        Array.prototype.forEach.call(document.querySelectorAll(".chip[data-q]"), function (c) { c.setAttribute("aria-pressed", String(Number(c.getAttribute("data-q")) === S.amt)); });
        bonusUI();
      };
      a.addEventListener("input", sync); sync(); loadBonus(); loadHistory();
    }
    if (PAGE === "pay") {
      var cd = document.getElementById("cd");
      var tick = function () {
        var l = Math.max(0, S.end - Date.now()), s = Math.floor(l / 1000);
        cd.textContent = "⏳ " + bn(("0" + Math.floor(s / 60)).slice(-2) + ":" + ("0" + s % 60).slice(-2)) + " বাকি — এর মধ্যে পাঠিয়ে যাচাই করুন";
        if (!l) { stop(); S.res = "expired"; S.end = 0; go("topup-result"); }
      };
      tick(); T = setInterval(tick, 1000);
    }
    if (PAGE === "result" && S.res === "pending" && S.order) {
      var tries = 0;
      T = setInterval(function () {
        tries++; if (tries > 225) { stop(); return; }
        fetch(APPS_API + "?order_id=" + encodeURIComponent(S.order) + (token() ? "&token=" + encodeURIComponent(token()) : "")).then(function (r) { return r.json(); }).then(function (d) {
          var st = String((d && d.status) || "").toLowerCase();
          if (st === "completed") { stop(); S.res = "success"; save(); balance().then(function () { render(); }); }
          else if (st === "rejected" || st === "canceled" || st === "cancelled") { stop(); S.res = "failed"; save(); render(); }
        }).catch(function () {});
      }, 8000);
    }
  }
  function err(m) { var e = document.getElementById("er"); if (e) { e.textContent = m; e.hidden = false; } }
  function readSender() {
    var sn = document.getElementById("sn"); if (sn) S.sender = sn.value.replace(/\D/g, "");
    var cl = document.querySelectorAll("#cells input"); if (cl.length) S.sender = Array.prototype.map.call(cl, function (i) { return i.value; }).join("");
  }
  function onClick(e) {
    var t = e.target.closest("button"); if (!t) return;
    if (t.dataset.lang) { readSender(); S.lang = t.dataset.lang; save(); render(true); }
    else if (t.dataset.q) { S.amt = Number(t.dataset.q); save(); render(true); }
    else if (t.dataset.m) { if (t.dataset.m === "bkash") { alert(BKASH_OFF); return; } S.m = t.dataset.m; S.sender = ""; var a = document.getElementById("amt"); if (a) S.amt = Number(a.value) || 0; save(); render(true); }
    else if (t.dataset.w) { if (t.dataset.w === "bkash") { alert(BKASH_OFF); return; } S.w = t.dataset.w; save(); render(true); }
    else if (t.dataset.hall) { HIST.all = !HIST.all; histUI(); }
    else if (t.dataset.hretry) { HIST.s = "idle"; loadHistory(); }
    else if (t.dataset.new) { reset(); go("topup-amount"); }
    else if (t.dataset.retry) { S.res = ""; S.id = ""; S.end = 0; go("topup-pay"); }
    else if (t.id === "go") { if (S.m === "bkash" || !S.m) { alert(BKASH_OFF); return; } go("topup-" + S.m); }
    else if (t.id === "ok") {
      if (S.m === "bkash" || (S.m === "npsb" && S.w === "bkash")) { alert(BKASH_OFF); go("topup-amount"); return; }
      if (S.m === "npsb") { S.end = 0; go("topup-pay"); return; }
      readSender();
      if (!/^01\d{9}$/.test(S.sender)) { err("Enter an 11-digit number starting with 01"); return; }
      S.end = 0; go("topup-pay");
    }
    else if (t.dataset.c) {
      var v = { n: CFG.pay, a: String(tot()), v: CFG.nagadVirtual }[t.dataset.c];
      try { navigator.clipboard.writeText(v); } catch (x) {}
      t.textContent = "কপি হয়েছে ✓"; setTimeout(function () { t.textContent = "কপি করুন"; }, 1800);
    }
    else if (t.id === "vf") verify(t);
  }
  function verify(btn) {
    if (S.m === "bkash" || (S.m === "npsb" && S.w === "bkash")) { alert(BKASH_OFF); go("topup-amount"); return; }
    var txEl = document.getElementById("tx"), e2 = document.getElementById("er");
    var id = txEl.value.trim().toUpperCase(); txEl.value = id;
    S.id = id; save();
    e2.textContent = "";
    if (!/^[A-Z0-9]{6,20}$/.test(id)) { e2.textContent = "সঠিক TrxID লিখুন — শুধু ইংরেজি অক্ষর ও সংখ্যা, কমপক্ষে ৬টি। SMS থেকে হুবহু কপি করে বসান।"; txEl.focus(); return; }
    var attempt = 0;
    btn.disabled = true;
    (function tryOnce() {
      attempt++;
      btn.textContent = attempt > 1 ? "আবার চেষ্টা হচ্ছে… (" + bn(attempt) + "/৩)" : "যাচাই হচ্ছে…";
      post({ action: "wallet_topup", token: token(), amount: S.amt, paid_from: M[S.m].n, txn_id: id, sender: S.sender || "", comments: (S.m === "npsb" ? "NPSB→" + M[S.w].n : "") })
        .then(function (d) {
          if (d && d.ok) {
            stop(); S.id = id; S.order = d.order_id || ""; S.end = 0;
            if (String(d.status || "").toLowerCase() === "completed") { S.res = "success"; if (d.balance != null) S.bal = Number(d.balance) || 0; } else S.res = "pending";
            save(); go("topup-result"); return;
          }
          if (d && d.error === "auth") { sessionExpired(); return; }
          if (d && d.error === "busy" && attempt < 3) { e2.textContent = "সার্ভার ব্যস্ত — নিজে থেকে আবার চেষ্টা হচ্ছে, অপেক্ষা করুন…"; setTimeout(tryOnce, 4000 * attempt); return; }
          var msgs = { busy: "সার্ভার ব্যস্ত — একটু পরে আবার «পেমেন্ট যাচাই করুন» চাপুন। টাকা আবার পাঠাবেন না।", duplicate_txn: "এই TrxID আগেই ব্যবহার হয়েছে। ভুল মনে হলে সাপোর্টে জানান।", min_amount: "সর্বনিম্ন ৳" + bn(CFG.min) + " ফান্ড অ্যাড করা যায়।", txn_required: "সঠিক TrxID লিখুন।", method_required: "পেমেন্টের মাধ্যম বেছে নিন।" };
          e2.textContent = (d && msgs[d.error]) || "যাচাই হয়নি — আবার চেষ্টা করুন। সমস্যা থাকলে সাপোর্টে জানান।";
          btn.disabled = false; btn.textContent = "আবার যাচাই করুন";
        })
        .catch(function (x) {
          if (attempt < 3) { e2.textContent = "সংযোগে সমস্যা — নিজে থেকে আবার চেষ্টা হচ্ছে, অপেক্ষা করুন…"; setTimeout(tryOnce, 4000 * attempt); return; }
          e2.textContent = "ইন্টারনেট/সার্ভারে সমস্যা — একটু পরে আবার «আবার যাচাই করুন» চাপুন। টাকা আবার পাঠাবেন না, একই TrxID-ই চলবে।";
          btn.disabled = false; btn.textContent = "আবার যাচাই করুন";
        });
    })();
  }
  function onInput(e) {
    var t = e.target;
    if (t.id === "tx") { S.id = t.value.trim().toUpperCase(); save(); var e3 = document.getElementById("er"); if (e3) e3.textContent = ""; }
    if (t.id === "sn") { t.value = t.value.replace(/\D/g, ""); var o = document.getElementById("ok"); if (o) o.disabled = !/^01\d{9}$/.test(t.value); var e1 = document.getElementById("er"); if (e1) e1.hidden = true; }
    if (t.dataset && t.dataset.i !== undefined) { t.value = t.value.replace(/\D/g, ""); var i = +t.dataset.i; var l = t.parentNode.querySelectorAll("input"); if (t.value && i < 10) l[i + 1].focus(); }
  }
  function onKey(e) { var t = e.target; if (t.dataset && t.dataset.i !== undefined && e.key === "Backspace" && !t.value && +t.dataset.i > 0) t.parentNode.querySelectorAll("input")[+t.dataset.i - 1].focus(); }
  window.PBT = {
    page: function (name) {
      FILE = name; PAGE = (name === "bkash" || name === "rocket") ? "wallet" : name; app = document.getElementById("app");
      if (PAGE === "amount") {
        var q = /[?&]amt=(\d+)/.exec(location.search); S.res = ""; S.id = ""; S.order = ""; S.end = 0;
        if (q && Number(q[1]) >= CFG.min) S.amt = Number(q[1]);
        var mm = /[?&]m=(bkash|nagad|rocket|npsb)\b/.exec(location.search); if (mm && mm[1] !== "bkash") { S.m = mm[1]; S.sender = ""; }
      }
      var to = token() ? guard() : ""; if (to) { back(to); return; }
      app.addEventListener("click", onClick); app.addEventListener("input", onInput); app.addEventListener("keydown", onKey);
      save(); render(); balance();
    }
  };
})();
