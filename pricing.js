/**
 * pricing.js — boostplus দাম হিসাবের একমাত্র নিয়ম (কাস্টমার সাইট + অ্যাডমিন প্যানেল দুটোই এটা লোড করে)
 *
 * ডলার রেট, মার্কআপ, কাস্টম দাম ও ডিসকাউন্টের হিসাব শুধু এই ফাইলে বদলান — আর কোথাও নয়।
 * লোড ক্রম: pricing.js আগে, তারপর app-core.js (index.html) / অ্যাডমিন স্ক্রিপ্ট (admin.html)।
 * app-core.js থেকে হুবহু সরানো কোড (লজিক অপরিবর্তিত)।
 */

// Currency conversion: packages-full.json stores base price in USD (e.g. "$0.34")
// 1 USD = 131 BDT — every selling price / total is calculated from this rate.
const USD_TO_BDT_RATE = 131;

/** Parses a base price from the package data (accepts "$0.34", "0.34", 0.34, etc.)
 *  and returns the equivalent price in BDT. */
function toBdtPrice(rawPrice) {
  if (rawPrice === null || rawPrice === undefined) return 0;
  const usd = parseFloat(String(rawPrice).replace(/[^0-9.]/g, "")) || 0;
  return usd * USD_TO_BDT_RATE;
}

// Selling price markup (per 1K)
// 0-5 → +3 | 5-20 → +7 | 20-40 → +12 | 40-70 → +16 | 70-100 → +21 | 100-200 → +25 | 200+ → +30  (খরচ ৳/1K, 1$ = 131৳)
function getSellingPrice(basePrice) {
  const p = toBdtPrice(basePrice);
  let markup = 3;
  if (p > 200) markup = 30;
  else if (p > 100) markup = 25;
  else if (p > 70) markup = 21;
  else if (p > 40) markup = 16;
  else if (p > 20) markup = 12;
  else if (p > 5) markup = 7;
  return p + markup;
}

// ---------- Per-service discounts (set from admin panel → Services tab) ----------
// window.PB_DISCOUNTS = { "<code>": { type: "percent"|"fixed", value: 10, until: "2026-10-20T23:59:00+06:00" | "", label: "Eid Offer" } }
// percent → % off the selling price | fixed → ৳ off per 1K. Expired discounts are ignored automatically.
window.PB_DISCOUNTS = window.PB_DISCOUNTS || {};

// ---------- Per-service custom price (set from admin panel → Services tab) ----------
// window.PB_PRICES = { "<code>": 45.5 }  → প্রতি 1K-র সেলিং প্রাইস (৳)। থাকলে ডিফল্ট markup-এর বদলে এটি ব্যবহার হয়।
window.PB_PRICES = window.PB_PRICES || {};

/** Selling price per 1K before discount.
 *  সার্ভার এখন খরচ পাঠায় না, শুধু বিক্রির দাম পাঠায় (2026-12-27):
 *  baseSellBdt = ডিসকাউন্টের আগের দাম, sellBdt = চূড়ান্ত দাম। */
function getBaseSellingPrice(pkg) {
  const base = Number(pkg && (pkg.baseSellBdt || pkg.sellBdt));
  if (base > 0) return base;
  const c = Number((window.PB_PRICES || {})[String(pkg && pkg.code)]);
  if (c > 0) return c;
  return getSellingPrice(pkg && pkg.pricePerK);
}

/** Active discount for a package (or null). Always re-checks expiry. */
function getDiscountInfo(pkg) {
  if (!pkg) return null;
  const d = (window.PB_DISCOUNTS || {})[String(pkg.code)];
  if (!d) return null;
  const val = Number(d.value) || 0;
  if (val <= 0) return null;
  if (d.until) {
    const t = Date.parse(d.until);
    if (!isNaN(t) && Date.now() > t) return null;
  }
  // sellBdt থাকলে ডিসকাউন্ট সার্ভারেই বসানো — আবার কাটা যাবে না, শুধু ব্যাজ।
  const finSell = Number(pkg.sellBdt);
  if (finSell > 0) {
    return {
      type: d.type === "fixed" ? "fixed" : "percent",
      value: val,
      label: d.label || "",
      original: getBaseSellingPrice(pkg),
      price: finSell,
      badge: d.type === "fixed" ? ("৳" + val + " off") : (val + "% off")
    };
  }
  const base = getBaseSellingPrice(pkg);
  let off = d.type === "fixed" ? val : base * Math.min(val, 90) / 100;
  off = Math.max(0, Math.min(off, base * 0.9));   // never below 10% of price
  if (off <= 0) return null;
  return {
    type: d.type === "fixed" ? "fixed" : "percent",
    value: val,
    label: d.label || "",
    original: base,
    price: base - off,
    badge: d.type === "fixed" ? ("৳" + val + " off") : (val + "% off")
  };
}

/** Final per-1K selling price after any active discount.
 *  Server (finalUnitPrice) পয়সায় উপরে round করে চার্জ করে:
 *  paisaCeil = Math.ceil(n * 100) / 100 — দেখানো দামও হুবহু সেই নিয়মে,
 *  যাতে displayed = charged হয় (custom/discount/baked সব path-এই)। */
function getFinalPrice(pkg) {
  const finSell = Number(pkg && pkg.sellBdt);
  if (finSell > 0) return Math.ceil(finSell * 100) / 100;
  const d = getDiscountInfo(pkg);
  const raw = d ? d.price : getBaseSellingPrice(pkg);
  return Math.ceil(Number(raw) * 100) / 100;
}
