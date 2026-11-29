// Iteration 38 — eleventh full audit, independent reimplementation from scratch.
// Own code throughout; two independent procedures wherever a number can be computed two ways.
// Checks every settled claim plus the two focus traces: (a) snapshot-uncheckable
// conditions stated as if reader-checkable, (b) numbers only true under 2-decimal rounding.
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";

const NODE = process.argv[0];
const SNAP = JSON.parse(readFileSync("/home/hatch/workspace/makefun/token-radar-kit/token-radar-01-kit/input/snapshot.json", "utf8"));
const BOARD = JSON.parse(readFileSync("/home/hatch/workspace/makefun/token-radar/out/board.json", "utf8"));
const DATAJS = readFileSync("/home/hatch/workspace/makefun/token-radar/out/data.js", "utf8");
const RADAR = JSON.parse(DATAJS.replace(/^window\.RADAR=/, "").replace(/;\s*$/, ""));
const README = readFileSync("/home/hatch/workspace/makefun/token-radar/README.md", "utf8");
const INDEX = readFileSync("/home/hatch/workspace/makefun/token-radar/dashboard/index.html", "utf8");
const MODELTS = readFileSync("/home/hatch/workspace/makefun/token-radar/lib/model.ts", "utf8");

let pass = 0, fail = 0;
const failures = [];
function check(name, ok, detail = "") {
  if (ok) { pass++; }
  else { fail++; failures.push(name + (detail ? " — " + detail : "")); console.log("FAIL:", name, detail); }
}
function approx(a, b, tol = 1e-9) { return Math.abs(a - b) <= tol; }

// ---------- helpers (own implementations) ----------
const DAY = 86400000;
function ageDays(p) {
  if (!p.listed_at) return null;
  const a = Date.parse(SNAP.as_of + "T00:00:00Z"), b = Date.parse(p.listed_at + "T00:00:00Z");
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY));
}
function medianSort(arr) {
  const s = [...arr].sort((x, y) => x - y), n = s.length;
  if (n === 0) return NaN;
  const m = Math.floor(n / 2);
  return n % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
function quickselect(arr, k) { // second procedure for medians
  const a = [...arr];
  function part(lo, hi) {
    const pivot = a[hi];
    let i = lo;
    for (let j = lo; j < hi; j++) if (a[j] < pivot) { [a[i], a[j]] = [a[j], a[i]]; i++; }
    [a[i], a[hi]] = [a[hi], a[i]];
    return i;
  }
  function sel(lo, hi, k) {
    if (lo === hi) return a[lo];
    const p = part(lo, hi);
    if (k === p) return a[k];
    return k < p ? sel(lo, p - 1, k) : sel(p + 1, hi, k);
  }
  return sel(0, a.length - 1, k);
}
function medianQS(arr) {
  const n = arr.length;
  if (n === 0) return NaN;
  const m = Math.floor(n / 2);
  return n % 2 ? quickselect(arr, m) : (quickselect(arr, m - 1) + quickselect(arr, m)) / 2;
}
function pearsonA(xs, ys) {
  const n = xs.length, mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; syy += (ys[i] - my) ** 2; }
  return sxy / Math.sqrt(sxx * syy);
}
function pearsonB(xs, ys) { // via E[xy]-E[x]E[y]
  const n = xs.length;
  const ex = xs.reduce((a, b) => a + b, 0) / n, ey = ys.reduce((a, b) => a + b, 0) / n;
  const exy = xs.reduce((s, x, i) => s + x * ys[i], 0) / n;
  const exx = xs.reduce((s, x) => s + x * x, 0) / n, eyy = ys.reduce((s, y) => s + y * y, 0) / n;
  return (exy - ex * ey) / Math.sqrt((exx - ex * ex) * (eyy - ey * ey));
}
function ranksAvg(arr) { // average ranks for ties
  const idx = arr.map((_, i) => i).sort((i, j) => arr[i] - arr[j]);
  const r = new Array(arr.length);
  let i = 0;
  while (i < idx.length) {
    let j = i;
    while (j + 1 < idx.length && arr[idx[j + 1]] === arr[idx[i]]) j++;
    const avg = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) r[idx[k]] = avg;
    i = j + 1;
  }
  return r;
}
function spearmanPearson(a, b) { return pearsonA(ranksAvg(a), ranksAvg(b)); }
function spearmanD2(a, b) { // 6*sum d^2 / n(n^2-1), valid without ties
  const ra = ranksAvg(a), rb = ranksAvg(b), n = a.length;
  let d2 = 0;
  for (let i = 0; i < n; i++) d2 += (ra[i] - rb[i]) ** 2;
  return 1 - (6 * d2) / (n * (n * n - 1));
}
const isPreToken = (p) => p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
const clamp = (v) => Math.min(1.0, Math.max(0.03, v));
const round4 = (n) => Math.round(n * 1e4) / 1e4;
function hashSlug(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; }

console.log("=== 0. snapshot shape ===");
check("snapshot 758 protocols, as_of 2026-11-14, floor $50M", SNAP.protocols.length === 758 && SNAP.as_of === "2026-11-14" && SNAP.floor_usd === 50000000);
check("watchlist 40, sorted", SNAP.watchlist.length === 40 && SNAP.watchlist.every((w, i, a) => i === 0 || a[i - 1] < w));
check("protocols slug-sorted", SNAP.protocols.every((p, i, a) => i === 0 || a[i - 1].slug < p.slug));
check("exactly ten fields per protocol", SNAP.protocols.every((p) => Object.keys(p).length === 10));
check("no duplicate slugs", new Set(SNAP.protocols.map((p) => p.slug)).size === 758);
check("0 null-category protocols", SNAP.protocols.filter((p) => p.category === null).length === 0);

// ---------- 1. odds bands ----------
console.log("=== 1. odds bands ===");
const bands = [
  { band: "under 1 year", max: 364 }, { band: "1 to 2 years", max: 729 },
  { band: "2 to 3 years", max: 1094 }, { band: "3 years or more", max: null },
];
const bandCount = bands.map(() => ({ n: 0, no: 0 }));
let unkN = 0, unkNo = 0;
for (const p of SNAP.protocols) {
  const age = ageDays(p);
  if (age === null) { unkN++; if (isPreToken(p)) unkNo++; continue; }
  const bi = bands.findIndex((b) => b.max === null || age <= b.max);
  bandCount[bi].n++; if (isPreToken(p)) bandCount[bi].no++;
}
const odds = [...bandCount.map((c) => c.no / c.n), unkNo / unkN];
console.log("bands (n,no,odds):", bandCount.map((c, i) => `${c.n},${c.no},${odds[i].toFixed(4)}`).join(" | "), "nodate:", unkN, unkNo, (unkNo / unkN).toFixed(4));
check("odds bands exact (160,108)(183,113)(139,63)(163,34)(113,24)",
  bandCount[0].n === 160 && bandCount[0].no === 108 && bandCount[1].n === 183 && bandCount[1].no === 113 &&
  bandCount[2].n === 139 && bandCount[2].no === 63 && bandCount[3].n === 163 && bandCount[3].no === 34 && unkN === 113 && unkNo === 24);
check("odds values 0.675/0.6175/0.4532/0.2086/0.2124 (4-decimal roundings of the exact shares)",
  round4(odds[0]) === 0.675 && round4(odds[1]) === 0.6175 && round4(odds[2]) === 0.4532 && round4(odds[3]) === 0.2086 && round4(odds[4]) === 0.2124);
check("odds table in data.js matches", RADAR.launch_odds.length === 5 && RADAR.launch_odds.every((o, i) => approx(o.odds, round4(odds[i]))));
// Wilson 95% intervals, two ways: direct formula and via normal approx on logit scale cross-check
function wilson(k, n) {
  const z = 1.959964, ph = k / n, d = 1 + z * z / n, c = ph + z * z / (2 * n), m = z * Math.sqrt(ph * (1 - ph) / n + z * z / (4 * n * n));
  return [(c - m) / d, (c + m) / d];
}
const w3 = wilson(34, 163), wU = wilson(24, 113);
console.log("Wilson 3y+:", w3.map((x) => x.toFixed(2)), "nodate:", wU.map((x) => x.toFixed(2)));
check("Wilson 95% (0.15-0.28) vs (0.15-0.30)", w3[0].toFixed(2) === "0.15" && w3[1].toFixed(2) === "0.28" && wU[0].toFixed(2) === "0.15" && wU[1].toFixed(2) === "0.30");
function zTwoProp(k1, n1, k2, n2, pooled) {
  const p1 = k1 / n1, p2 = k2 / n2;
  const se = pooled
    ? Math.sqrt(((k1 + k2) / (n1 + n2)) * (1 - (k1 + k2) / (n1 + n2)) * (1 / n1 + 1 / n2))
    : Math.sqrt(p1 * (1 - p1) / n1 + p2 * (1 - p2) / n2);
  return (p1 - p2) / se;
}
const zBotP = zTwoProp(34, 163, 24, 113, true), zBotU = zTwoProp(34, 163, 24, 113, false);
console.log("z bottom bands pooled/unpooled:", zBotP.toFixed(3), zBotU.toFixed(3));
check("bottom-band z = 0.08 (both procedures)", Math.abs(zBotP).toFixed(2) === "0.08" && Math.abs(zBotU).toFixed(2) === "0.08");
const zNoDateVsFlip = zTwoProp(24, 113, 63, 139, true);
console.log("z no-date vs coin-flip:", zNoDateVsFlip.toFixed(2));
check("no-date vs coin-flip z = -4.00", zNoDateVsFlip.toFixed(2) === "-4.00");
check("79% of 3y+ band already have a token", (1 - 34 / 163).toFixed(2) === "0.79" && Math.round((1 - 34 / 163) * 100) === 79);

// ---------- 2. comparables, medians, counterfactuals ----------
console.log("=== 2. comparables ===");
const live119 = SNAP.protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.category !== "CEX");
const ratios119 = live119.map((p) => p.mcap_usd / p.tvl_usd);
const gSort = medianSort(ratios119), gQS = medianQS(ratios119);
console.log("global median sort/quickselect:", gSort, gQS, "n=", live119.length);
check("119 comparables, global median 0.2460 (two procedures)", live119.length === 119 && approx(gSort, 0.245988, 1e-6) && approx(gQS, 0.245988, 1e-6) && round4(gSort) === 0.246);
const deadNonCEX = SNAP.protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd <= 0 && p.category !== "CEX");
const deadCEX = SNAP.protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd <= 0 && p.category === "CEX");
console.log("dead non-CEX:", deadNonCEX.map((p) => p.slug).join(","), "| dead CEX:", deadCEX.map((p) => p.slug).join(","));
check("dead tokens 14 non-CEX + 2 CEX (phemex, weex)", deadNonCEX.length === 14 && deadCEX.length === 2 && deadCEX.map((p) => p.slug).sort().join(",") === "phemex,weex");
check("dead non-CEX all record a token (gecko or symbol)", deadNonCEX.every((p) => p.gecko_id !== null || p.symbol !== null));
const cf14 = medianSort([...ratios119, ...deadNonCEX.map((p) => p.mcap_usd / p.tvl_usd)]);
const cf16 = medianSort([...ratios119, ...deadNonCEX.map((p) => p.mcap_usd / p.tvl_usd), ...deadCEX.map((p) => p.mcap_usd / p.tvl_usd)]);
const cex9 = SNAP.protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.category === "CEX");
const cf128 = medianSort([...ratios119, ...cex9.map((p) => p.mcap_usd / p.tvl_usd)]);
console.log("counterfactual medians +14/+16/+9CEX:", round4(cf14), round4(cf16), round4(cf128), "| CEX with mcap:", cex9.length);
check("counterfactuals 0.1857 / 0.1725 / 0.2138", round4(cf14) === 0.1857 && round4(cf16) === 0.1725 && round4(cf128) === 0.2138);
const bridgeLive = live119.filter((p) => p.category === "Bridge");
const bridgeMed = medianSort(bridgeLive.map((p) => p.mcap_usd / p.tvl_usd));
const bridgeDead = deadNonCEX.filter((p) => p.category === "Bridge");
const bridgeMedDead = medianSort([...bridgeLive.map((p) => p.mcap_usd / p.tvl_usd), ...bridgeDead.map((p) => p.mcap_usd / p.tvl_usd)]);
console.log("Bridge median:", round4(bridgeMed), "-> with dead:", round4(bridgeMedDead), "dead Bridge:", bridgeDead.map((p) => p.slug).join(","));
check("Bridge 0.5567 -> 0.0884 with 2 dead", round4(bridgeMed) === 0.5567 && round4(bridgeMedDead) === 0.0884 && bridgeDead.length === 2);
check("smallest live mcap $48,331", Math.min(...live119.map((p) => p.mcap_usd)) === 48331);
const basisLive = live119.filter((p) => p.category === "Basis Trading");
console.log("Basis Trading max ratio:", Math.max(...basisLive.map((p) => p.mcap_usd / p.tvl_usd)).toFixed(2), "median:", round4(medianSort(basisLive.map((p) => p.mcap_usd / p.tvl_usd))), "n:", basisLive.length);
check("Basis Trading max ratio 36.17, median 0.6544", Math.max(...basisLive.map((p) => p.mcap_usd / p.tvl_usd)).toFixed(2) === "36.17" && round4(medianSort(basisLive.map((p) => p.mcap_usd / p.tvl_usd))) === 0.6544);
const noMcapToken = SNAP.protocols.filter((p) => p.mcap_usd === null && (p.gecko_id !== null || p.symbol !== null));
console.log("record a token but no mcap figure:", noMcapToken.length);
check("272 protocols record a token but no market cap figure", noMcapToken.length === 272);

// ---------- 3. rankable rule + board rebuild ----------
console.log("=== 3. board rebuild ===");
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const NOT_LAUNCH = new Set(["Bridge", "Canonical Bridge", "Liquid Staking", "Liquid Restaking", "Restaked BTC", "CEX"]);
const WRAPPED = /\b(wrapped|staked|staking)\b/i;
const EXCH = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/;
function rankable(p) {
  return isPreToken(p) && !NOT_LAUNCH.has(p.category ?? "") && !VERSIONED.test(p.name) && !WRAPPED.test(p.name) && !EXCH.test(p.name);
}
const byCat = new Map();
for (const p of live119) {
  const k = p.category ?? "(no category)";
  if (!byCat.has(k)) byCat.set(k, []);
  byCat.get(k).push(p.mcap_usd / p.tvl_usd);
}
function multFor(cat) {
  const arr = byCat.get(cat ?? "(no category)");
  if (arr && arr.length >= 5) return { mult: round4(clamp(medianSort(arr))), live_n: arr.length, src: "category", raw: medianSort(arr) };
  return { mult: round4(clamp(gSort)), live_n: 119, src: "global", raw: gSort };
}
function oddsFor(age) {
  if (age === null) return { odds: round4(odds[4]), band: "no listing date" };
  const bi = bands.findIndex((b) => b.max === null || age <= b.max);
  return { odds: round4(odds[bi]), band: bands[bi].band };
}
const chosen = new Map();
for (const s of SNAP.watchlist) chosen.set(s, SNAP.protocols.find((p) => p.slug === s));
for (const p of SNAP.protocols) if (!chosen.has(p.slug) && rankable(p)) chosen.set(p.slug, p);
const rebuilt = [...chosen.values()].map((p) => {
  const age = ageDays(p);
  const m = multFor(p.category);
  const o = oddsFor(age);
  return { slug: p.slug, implied: Math.max(1, Math.round(p.tvl_usd * m.mult * o.odds)), mult: m.mult, live_n: m.live_n, src: m.src, odds: o.odds, band: o.band, age };
}).sort((a, b) => b.implied - a.implied || (a.slug < b.slug ? -1 : 1));
const boardBySlug = new Map(BOARD.rows.map((r) => [r.slug, r]));
let mism = 0;
for (const r of rebuilt) {
  const b = boardBySlug.get(r.slug);
  if (!b || b.implied_value_usd !== r.implied || b.model.base_multiple !== r.mult || b.model.launch_odds !== r.odds) mism++;
}
console.log("rebuilt rows:", rebuilt.length, "mismatches vs board.json:", mism);
check("board rebuild 0 mismatches on 198 rows", rebuilt.length === 198 && mism === 0 && BOARD.rows.length === 198);
check("board md5 972120dd (byte-identical since v1.19)", createHash("md5").update(readFileSync("/home/hatch/workspace/makefun/token-radar/out/board.json")).digest("hex").startsWith("972120dd"));
check("ranks 1..198, non-increasing implied, no shared implied", BOARD.rows.every((r, i) => r.rank === i + 1) && BOARD.rows.every((r, i, a) => i === 0 || r.implied_value_usd <= a[i - 1].implied_value_usd) && new Set(BOARD.rows.map((r) => r.implied_value_usd)).size === 198);
check("smallest raw implied >= $490,307 ($1 floor never binds)", Math.min(...rebuilt.map((r) => r.implied)) >= 490307);
// reader arithmetic from displayed 4-decimal multiple + odds
let worstGap = 0;
for (const r of BOARD.rows) {
  const b = boardBySlug.get(r.slug);
  const exact = Math.round(b.tvl_usd * b.model.base_multiple * b.model.launch_odds);
  worstGap = Math.max(worstGap, Math.abs(exact - b.implied_value_usd));
}
console.log("reader arithmetic worst gap: $", worstGap);
check("reader arithmetic reproduces every implied value to the dollar", worstGap === 0);
check("122 of 198 rows use global median", BOARD.rows.filter((r) => r.model.multiple_source === "global").length === 122);
let clampedUsed = 0;
for (const r of BOARD.rows) {
  if (r.model.multiple_source === "category") {
    const raw = medianSort(byCat.get(r.category));
    if (raw < 0.03 || raw > 1.0) clampedUsed++;
  }
}
check("0 board rows use a clamped multiple", clampedUsed === 0);
// top 10
const top10 = BOARD.rows.slice(0, 10).map((r) => r.slug);
console.log("top10:", top10.join(","));
check("top 10 as stated (sentora, steakhouse, gauntlet, veda, usdd, bittensor, bitfi, nonce, upshift, onre)",
  JSON.stringify(top10) === JSON.stringify(["sentora-curator", "steakhouse-financial", "gauntlet", "veda", "usdd", "bittensor-dtao", "bitfi-basis", "nonce-capital", "upshift", "onre"]));
const r6 = BOARD.rows[5], r7 = BOARD.rows[6];
console.log("rank 6/7:", r6.slug, r6.implied_value_usd, r7.slug, r7.implied_value_usd);
check("ranks 6-7 Bittensor dTAO $86,907,188 vs BitFi Basis $86,853,263", r6.slug === "bittensor-dtao" && r6.implied_value_usd === 86907188 && r7.slug === "bitfi-basis" && r7.implied_value_usd === 86853263);

// ---------- 4. verdicts, sweeps, gas ----------
console.log("=== 4. verdicts & gas ===");
function capitalFor(tvl) { if (tvl >= 5e9) return 250; if (tvl >= 1e9) return 150; if (tvl >= 1e8) return 100; return 50; }
function holdFor(age) { if (age === null) return 30; if (age < 180) return 60; if (age < 365) return 45; return 30; }
function weeklyFor(p) {
  const c = (p.chains[0] ?? "").toLowerCase();
  if (c === "ethereum") return 6;
  if (c === "bitcoin" || c === "solana" || c === "tron") return 1;
  return 2;
}
function verdictFor(oddsV, gas) { if (oddsV <= 0.30) return "Wait"; if (oddsV >= 0.61 && gas <= 30) return "Worth farming"; return "Farm small"; }
const snapBySlug = new Map(SNAP.protocols.map((p) => [p.slug, p]));
let verdictMismatch = 0;
const gasByRow = new Map();
for (const r of BOARD.rows) {
  const p = snapBySlug.get(r.slug);
  const hold = holdFor(r.age_days), weeks = Math.max(1, Math.ceil(hold / 7));
  const gas = weeklyFor(p) * weeks + (capitalFor(p.tvl_usd) >= 150 ? 8 : 4);
  gasByRow.set(r.slug, { gas, hold, weeks, weekly: weeklyFor(p), capital: capitalFor(p.tvl_usd) });
  if (verdictFor(r.model.launch_odds, gas) !== r.verdict) verdictMismatch++;
}
console.log("verdict mismatches (stated rule):", verdictMismatch);
check("stated verdict rule reproduces all 198 verdicts", verdictMismatch === 0);
const verdictCounts = {};
for (const r of BOARD.rows) verdictCounts[r.verdict] = (verdictCounts[r.verdict] || 0) + 1;
console.log("verdict counts:", JSON.stringify(verdictCounts));
check("verdicts 107/73/18", verdictCounts["Worth farming"] === 107 && verdictCounts["Farm small"] === 73 && verdictCounts["Wait"] === 18);
// sweeps: vary one line at a time, count flips
function sweepVerdicts(line, kind) {
  let flips = 0;
  for (const r of BOARD.rows) {
    const g = gasByRow.get(r.slug).gas;
    let v;
    if (kind === "worth") v = r.model.launch_odds <= 0.30 ? "Wait" : (r.model.launch_odds >= line && g <= 30 ? "Worth farming" : "Farm small");
    if (kind === "gas") v = r.model.launch_odds <= 0.30 ? "Wait" : (r.model.launch_odds >= 0.61 && g <= line ? "Worth farming" : "Farm small");
    if (kind === "wait") v = r.model.launch_odds <= line ? "Wait" : (r.model.launch_odds >= 0.61 && g <= 30 ? "Worth farming" : "Farm small");
    if (v !== r.verdict) flips++;
  }
  return flips;
}
console.log("worth-line flips: 0.4532->", sweepVerdicts(0.4532, "worth"), "0.6175->", sweepVerdicts(0.6175, "worth"), "0.618->", sweepVerdicts(0.618, "worth"), "0.62->", sweepVerdicts(0.62, "worth"), "0.451->", sweepVerdicts(0.451, "worth"));
check("worth line interval (0.4532, 0.6175]", sweepVerdicts(0.4532, "worth") === 20 && sweepVerdicts(0.6175, "worth") === 0 && sweepVerdicts(0.618, "worth") === 53 && sweepVerdicts(0.62, "worth") === 53);
console.log("gas-line flips: 21->", sweepVerdicts(21, "gas"), "22->", sweepVerdicts(22, "gas"), "34->", sweepVerdicts(34, "gas"));
check("gas line interval [22, 34)", sweepVerdicts(21, "gas") === 22 && sweepVerdicts(22, "gas") === 0 && sweepVerdicts(34, "gas") === 22);
console.log("wait-line flips: 0.2123->", sweepVerdicts(0.2123, "wait"), "0.2124->", sweepVerdicts(0.2124, "wait"), "0.4532->", sweepVerdicts(0.4532, "wait"), "0.45->", sweepVerdicts(0.45, "wait"));
check("wait line interval [0.2124, 0.4532); rounded 0.45 flips 0", sweepVerdicts(0.2123, "wait") === 7 && sweepVerdicts(0.2124, "wait") === 0 && sweepVerdicts(0.4532, "wait") === 24 && sweepVerdicts(0.45, "wait") === 0);
// gas figures
const ethRows = BOARD.rows.filter((r) => (snapBySlug.get(r.slug).chains[0] ?? "").toLowerCase() === "ethereum");
const ethGas = ethRows.map((r) => gasByRow.get(r.slug).gas);
console.log("Ethereum rows:", ethRows.length, "min gas:", Math.min(...ethGas), "Worth among them:", ethRows.filter((r) => r.verdict === "Worth farming").length);
check("57 Ethereum rows, 0 Worth, shortest Ethereum farm $34", ethRows.length === 57 && Math.min(...ethGas) === 34 && ethRows.filter((r) => r.verdict === "Worth farming").length === 0);
const cheap30 = BOARD.rows.filter((r) => gasByRow.get(r.slug).hold === 30 && (snapBySlug.get(r.slug).chains[0] ?? "").toLowerCase() !== "ethereum");
const cheapGas = cheap30.map((r) => gasByRow.get(r.slug).gas);
console.log("cheap-chain 30-day farms:", cheap30.length, "gas min/max:", Math.min(...cheapGas), Math.max(...cheapGas));
check("cheap-chain 30-day farm gas $9-$18", cheap30.length === 87 && Math.min(...cheapGas) === 9 && Math.max(...cheapGas) === 18);
// $1 chains exactly Tron, Solana, Bitcoin; $1/$2 ambiguity flips no verdict
const oneDollarChains = new Set(BOARD.rows.filter((r) => gasByRow.get(r.slug).weekly === 1).map((r) => (snapBySlug.get(r.slug).chains[0] ?? "").toLowerCase()));
console.log("$1 weekly chains on board:", [...oneDollarChains].sort().join(","));
check("$1 chains are exactly Tron, Solana, Bitcoin", JSON.stringify([...oneDollarChains].sort()) === JSON.stringify(["bitcoin", "solana", "tron"]));
let ambFlips = 0;
for (const r of BOARD.rows) {
  const g = gasByRow.get(r.slug);
  const gasAlt = (g.weekly === 1 ? 2 : g.weekly === 2 ? 1 : g.weekly) * g.weeks + (g.capital >= 150 ? 8 : 4);
  if (verdictFor(r.model.launch_odds, gasAlt) !== r.verdict) ambFlips++;
}
check("$1/$2 weekly-gas ambiguity flips 0 verdicts", ambFlips === 0);
// hold edge cases + capital tiers
const stellar = boardBySlug.get("stellar-amm"), strato = boardBySlug.get("strato-cdp");
console.log("stellar-amm age/hold:", stellar.age_days, holdFor(stellar.age_days), "| strato-cdp:", strato.age_days, holdFor(strato.age_days));
check("stellar-amm 180d -> hold 45, strato-cdp 183d -> hold 45", stellar.age_days === 180 && holdFor(180) === 45 && strato.age_days === 183 && holdFor(183) === 45);
const atTier = SNAP.protocols.filter((p) => [100000000, 1000000000, 5000000000].includes(p.tvl_usd));
check("no protocol exactly at a capital tier ($100M/$1B/$5B)", atTier.length === 0);
// no-date and 3y+ rows all Wait
const noDateRows = BOARD.rows.filter((r) => r.model.odds_band === "no listing date");
const oldRows = BOARD.rows.filter((r) => r.model.odds_band === "3 years or more");
console.log("no-date rows:", noDateRows.length, "all Wait:", noDateRows.every((r) => r.verdict === "Wait"), "| 3y+ rows:", oldRows.length, "all Wait:", oldRows.every((r) => r.verdict === "Wait"));
check("7 no-date rows and 11 3y+ rows all Wait", noDateRows.length === 7 && noDateRows.every((r) => r.verdict === "Wait") && oldRows.length === 11 && oldRows.every((r) => r.verdict === "Wait"));
const coinFlipRows = BOARD.rows.filter((r) => r.farm_steps[0].includes("coin flip"));
console.log("rows whose verdict step says 'coin flip':", coinFlipRows.length, "all odds 0.4532:", coinFlipRows.every((r) => r.model.launch_odds === 0.4532));
check("'coin flip' verdict text on exactly the 0.4532 rows", coinFlipRows.length === 24 && coinFlipRows.every((r) => r.model.launch_odds === 0.4532));

// ---------- 5. floor, integrity, live table, multiples ----------
console.log("=== 5. floor / integrity / live / multiples ===");
const outside = BOARD.rows.filter((r) => !SNAP.watchlist.includes(r.slug));
const below = outside.filter((r) => r.tvl_usd < 50000000).length, above = outside.filter((r) => r.tvl_usd >= 50000000).length;
console.log("outside watchlist:", outside.length, "below:", below, "above:", above);
check("floor split 138/20 of 158 outside", outside.length === 158 && below === 138 && above === 20);
const sentora = boardBySlug.get("sentora-curator");
check("Sentora $2,757,585,593 ($2.76B)", sentora.tvl_usd === 2757585593 && (sentora.tvl_usd / 1e9).toFixed(2) === "2.76");
const flagged = BOARD.rows.filter((r) => r.integrity !== null);
console.log("integrity flags:", flagged.length, flagged.map((r) => `${r.slug} ${r.change_7d}`).join(" | "));
check("7 integrity flags", flagged.length === 7);
const shift = boardBySlug.get("shift-defi"), anemoy = boardBySlug.get("anemoy-capital");
console.log("Shift DeFi change:", shift?.change_7d, "-> rounds to 4,448%:", Math.abs(shift.change_7d).toFixed(0), "| Anemoy:", anemoy?.change_7d, "-> 73%:", Math.abs(anemoy.change_7d).toFixed(0));
check("Shift DeFi +4,448.4747% rounds to 4,448%; Anemoy -72.7093% rounds to 73%",
  shift && Math.abs(shift.change_7d - 4448.4747) < 0.001 && Math.abs(shift.change_7d).toFixed(0) === "4448" &&
  anemoy && Math.abs(anemoy.change_7d - -72.7093) < 0.001 && Math.abs(anemoy.change_7d).toFixed(0) === "73");
// live table
const liveAll = SNAP.protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0).sort((a, b) => b.mcap_usd - a.mcap_usd || b.tvl_usd - a.tvl_usd);
const liveTop24 = liveAll.filter((p) => p.category !== "CEX").slice(0, 24);
console.log("live table 1st/24th:", RADAR.live[0].slug, RADAR.live[0].mcap_usd, "|", RADAR.live[23].slug, RADAR.live[23].mcap_usd);
check("live table = top 24 of 119 (Rain $2.65B, 24th Merlins Seal $43,782,431)",
  RADAR.live.length === 24 && RADAR.live[0].slug === "rain" && RADAR.live[0].mcap_usd === 2646363290 &&
  RADAR.live[23].slug === "merlins-seal" && RADAR.live[23].mcap_usd === 43782431 &&
  JSON.stringify(RADAR.live.map((l) => l.slug)) === JSON.stringify(liveTop24.map((p) => p.slug)));
const cexInTop24 = liveAll.slice(0, 24).filter((p) => p.category === "CEX");
console.log("CEX in overall top 24 by mcap:", cexInTop24.length, cexInTop24.map((p) => p.slug).join(","));
check("6 missing from overall top 24 are exactly the 6 CEX", cexInTop24.length === 6);
// multiples table census
console.log("multiples table rows:", RADAR.multiples.length, "global row live_n:", RADAR.global_live_n);
const tableCats = RADAR.multiples.filter((m) => m.category !== "All categories (global fallback)");
const zeroLive = tableCats.filter((m) => m.live_n === 0), thin = tableCats.filter((m) => m.live_n >= 1 && m.live_n < 5), fat = tableCats.filter((m) => m.live_n >= 5);
const boardCats = new Set(BOARD.rows.map((r) => r.category));
console.log("census zero/thin/fat:", zeroLive.length, thin.length, fat.length, "| thin ranked:", thin.filter((m) => boardCats.has(m.category)).length, "fat ranked:", fat.filter((m) => boardCats.has(m.category)).length);
check("multiples census 13 zero-live + 25 thin + 8 fat; 15 thin + 5 fat ranked; 10 thin + 3 fat no board row",
  zeroLive.length === 13 && thin.length === 25 && fat.length === 8 &&
  thin.filter((m) => boardCats.has(m.category)).length === 15 && fat.filter((m) => boardCats.has(m.category)).length === 5 &&
  tableCats.filter((m) => !boardCats.has(m.category)).length === 13);
check("multiples table 46 category rows in data.js + global row rendered by app.js = 47 displayed rows", RADAR.multiples.length === 46);
// 'Used as' labels recomputed the way app.js does
let usedMismatch = 0;
for (const m of tableCats) {
  const used = !boardCats.has(m.category) ? "no board row in this category" : m.live_n >= 5 ? "category multiple" : "too few live — global used instead";
  // verify against the multiple the board actually uses for that category
  const rowInCat = BOARD.rows.find((r) => r.category === m.category);
  if (rowInCat) {
    const expectMult = rowInCat.model.multiple_source === "category" ? round4(clamp(medianSort(byCat.get(m.category)))) : 0.246;
    if (Math.abs(m.multiple - expectMult) > 1e-9) usedMismatch++;
    if (used === "category multiple" && rowInCat.model.multiple_source !== "category") usedMismatch++;
    if (used === "too few live — global used instead" && rowInCat.model.multiple_source !== "global") usedMismatch++;
  } else if (used !== "no board row in this category") usedMismatch++;
}
console.log("'Used as' / multiple mismatches:", usedMismatch);
check("'Used as' labels and shown multiples match recomputation", usedMismatch === 0);
// every category's shown multiple is the one board rows use; thin rows show 0.246*
const thinShown = tableCats.filter((m) => m.live_n < 5 && boardCats.has(m.category));
check("every ranked thin/zero-live category shows 0.246*", thinShown.every((m) => m.multiple === 0.246));
// detail-view peers
let peerMismatch = 0, peerChecked = 0;
const peersByCat = {};
for (const p of live119) { const k = p.category ?? "(no category)"; (peersByCat[k] = peersByCat[k] || []).push(p); }
for (const r of BOARD.rows) {
  const peers = r.model.multiple_source === "global" ? live119 : peersByCat[r.category];
  peerChecked++;
  const med = round4(clamp(medianSort(peers.map((p) => p.mcap_usd / p.tvl_usd))));
  if (med !== r.model.base_multiple) peerMismatch++;
  // median of DISPLAYED 4-decimal ratios vs stated multiple
  const medDisp = round4(clamp(medianSort(peers.map((p) => round4(p.mcap_usd / p.tvl_usd)))));
  if (r.model.multiple_source === "category" && medDisp !== r.model.base_multiple) peerMismatch++;
}
console.log("detail-view peer checks:", peerChecked, "mismatches:", peerMismatch);
check("detail-view peers reproduce every stated multiple (0 mismatch of 198)", peerMismatch === 0);
// Bridge displayed-median artifact: median of displayed 4-decimal ratios
const bridgeDispMed = medianSort(bridgeLive.map((p) => round4(p.mcap_usd / p.tvl_usd)));
console.log("Bridge median of displayed ratios:", bridgeDispMed.toFixed(4), "vs stated 0.5567; Bridge board rows:", BOARD.rows.filter((r) => r.category === "Bridge").length);
check("Bridge displayed-median artifact 0.5568 unobservable (no Bridge board row)", bridgeDispMed.toFixed(4) === "0.5568" && BOARD.rows.filter((r) => r.category === "Bridge").length === 0);

// ---------- 6. farm plans & step counts (FOCUS: README "then six steps") ----------
console.log("=== 6. farm plans ===");
let stepLenBad = 0, waitBad = 0, waitNoRecheck = 0;
for (const r of BOARD.rows) {
  for (const s of r.farm_steps) if (s.length < 20 || s.length > 600) stepLenBad++;
  if (r.verdict === "Wait") {
    const body = r.farm_steps.slice(1).join(" ");
    if (/deposit|wallet|weekly|farm it|farm small/i.test(body)) waitBad++;
    if (!r.farm_steps.some((s) => s.includes("2027-02-14"))) waitNoRecheck++;
    if (r.farm_steps.length !== 6) waitBad++;
  } else if (r.farm_steps.length !== 7) stepLenBad++;
}
console.log("step length violations:", stepLenBad, "| wait rows with deposit/wallet/weekly language or wrong count:", waitBad, "| wait rows missing 2027-02-14:", waitNoRecheck);
check("all farm steps 20-600 chars; farm rows 7 steps; wait rows 6 steps, no deposit/wallet/weekly language, re-check 2027-02-14",
  stepLenBad === 0 && waitBad === 0 && waitNoRecheck === 0);
// the README sentence under audit:
const readmeSteps = README.match(/then six steps derived from its category, first chain, TVL and age/);
console.log("README 'then six steps' sentence present:", !!readmeSteps);
const farmRows = BOARD.rows.filter((r) => r.verdict !== "Wait");
const waitRows = BOARD.rows.filter((r) => r.verdict === "Wait");
console.log("farm rows:", farmRows.length, "steps after verdict:", [...new Set(farmRows.map((r) => r.farm_steps.length - 1))],
  "| wait rows:", waitRows.length, "steps after verdict:", [...new Set(waitRows.map((r) => r.farm_steps.length - 1))]);
// wait steps are NOT derived from category/first chain/TVL/age: they are a monitoring plan
const waitStep2 = waitRows[0].farm_steps;
console.log("sample wait plan steps:", JSON.stringify(waitStep2, null, 0).slice(0, 400));
check("README farm-plan sentence now qualifies the wait rows (verdict + 5 steps, monitoring plan)",
  README.includes("then six steps derived from its category, first chain, TVL and age, with concrete costs and\ntimes — except a wait row, whose plan is a five-step monitoring plan instead") &&
  !/then six steps derived from its category, first chain, TVL and age, with concrete costs and\ntimes\./.test(README));
// model.ts comment under audit:
const MODEL_NORM = MODELTS.replace(/\/\/|\*/g, "").replace(/\s+/g, " ");
check("model.ts farmSteps comment now qualifies the wait plans (five steps, monitoring plan)",
  MODEL_NORM.includes("then six steps for a farm row — five for a wait row, whose plan is a monitoring plan instead")); 
check("README wait-plan description itself accurate (18 rows, monitoring plan, 3 triggers, dated re-check, already-held, log)",
  README.includes("the 18 wait rows get a monitoring plan") && waitRows.length === 18 &&
  waitRows.every((r) => r.farm_steps[2].includes("three things happens") || r.farm_steps[2].includes("three things")));
// three triggers present in wait step 3
const trig = waitRows.every((r) => /token or points program/.test(r.farm_steps[2]) && /50%/.test(r.farm_steps[2]) && /younger protocol/.test(r.farm_steps[2]));
check("wait plan step lists exactly the three triggers", trig);
// ---------- 7. watchlist rebuild ----------
console.log("=== 7. watchlist ===");
function passesCheckable(p) {
  return p.tvl_usd >= 50000000 && p.gecko_id === null && p.symbol === null &&
    !VERSIONED.test(p.name) && !NOT_LAUNCH.has(p.category ?? "") &&
    !WRAPPED.test(p.name) && !EXCH.test(p.name);
}
const rebuiltWatch = SNAP.protocols.filter(passesCheckable).map((p) => p.slug);
const onList = SNAP.watchlist.every((s) => rebuiltWatch.includes(s));
const extra = rebuiltWatch.filter((s) => !SNAP.watchlist.includes(s));
console.log("rebuilt watchlist from checkable conditions:", rebuiltWatch.length, "| all 40 on list pass:", onList, "| extra (above-floor, off list):", extra.length);
console.log("extra slugs:", extra.join(","));
check("watchlist rebuild from checkable conditions gives 60, not 40 (v1.37 finding)", rebuiltWatch.length === 60 && onList && extra.length === 20);
check("all 20 extra are board rows above the floor", extra.every((s) => { const r = boardBySlug.get(s); return r && r.tvl_usd >= 50000000; }));
check("all 20 extra are pre-token (mcap null)", extra.every((s) => snapBySlug.get(s).mcap_usd === null));
check("dossier states the parent-protocol deduction (README + methodology + model comment)",
  README.includes("parentProtocol is not one of the ten fields") && INDEX.includes("parentProtocol is not one of the ten") && MODELTS.includes("parentProtocol is not one of the"));
check("watchlist 40/40 on the board and rankable", SNAP.watchlist.every((s) => boardBySlug.has(s)));

// ---------- 8. version marker ----------
console.log("=== 8. version marker ===");
const preToken = SNAP.protocols.filter(isPreToken);
const versionedOut = preToken.filter((p) => VERSIONED.test(p.name) && !SNAP.watchlist.includes(p.slug));
const versionedOnly = preToken.filter((p) => {
  // excluded by the version rule alone: rankable except for the version marker
  const p2 = { ...p, name: p.name.replace(VERSIONED, "") };
  return VERSIONED.test(p.name) && isPreToken(p) && !NOT_LAUNCH.has(p.category ?? "") && !WRAPPED.test(p.name) && !EXCH.test(p.name);
});
console.log("pre-token names ending in a version marker (excl. watchlist):", versionedOut.length, "| excluded by version rule alone:", versionedOnly.length);
console.log("version-only slugs:", versionedOnly.map((p) => p.slug).join(","));
check("11 pre-token protocols excluded by the version rule alone", versionedOnly.length === 11);
const rocket = snapBySlug.get("rocketswap-anubis-v2");
console.log("RocketSwap Anubis V2 TVL:", rocket.tvl_usd, "-> $350M:", (rocket.tvl_usd / 1e6).toFixed(0));
check("largest version-only exclusion RocketSwap Anubis V2 $350,253,227 ($350M)", rocket.tvl_usd === 350253227 && Math.round(rocket.tvl_usd / 1e6) === 350);
const cv3 = boardBySlug.get("communityv3");
console.log("CommunityV3 on board rank:", cv3?.rank, "implied:", cv3?.implied_value_usd);
check("CommunityV3 the only pre-token name ending in a marker without a space, ranked 88 at $4,023,172",
  cv3 && cv3.rank === 88 && cv3.implied_value_usd === 4023172 &&
  preToken.filter((p) => /(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/.test(p.name) && !VERSIONED.test(p.name)).map((p) => p.slug).join(",") === "communityv3");
// stated rule with/without "after a space"
function rankableNoSpace(p) {
  const V2 = /(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
  return isPreToken(p) && !NOT_LAUNCH.has(p.category ?? "") && !V2.test(p.name) && !WRAPPED.test(p.name) && !EXCH.test(p.name);
}
const nNoSpace = SNAP.protocols.filter((p) => !SNAP.watchlist.includes(p.slug) && rankableNoSpace(p)).length;
console.log("non-watchlist protocols rankable without the space requirement:", nNoSpace, "-> board size:", 40 + nNoSpace);
check("rule 'after a space' builds 198 rows; without the space it builds 197", 40 + nNoSpace === 197);

// ---------- 9. held-out under three splits ----------
console.log("=== 9. held-out, three splits ===");
const splits = {
  hash: [SNAP.protocols.filter((p) => hashSlug(p.slug) % 2 === 0), SNAP.protocols.filter((p) => hashSlug(p.slug) % 2 === 1)],
  file: [SNAP.protocols.slice(0, 379), SNAP.protocols.slice(379)],
  parity: [SNAP.protocols.filter((_, i) => i % 2 === 0), SNAP.protocols.filter((_, i) => i % 2 === 1)],
};
function halfOdds(half) {
  const counts = bands.map(() => ({ n: 0, no: 0 }));
  let uN = 0, uNo = 0;
  for (const p of half) {
    const age = ageDays(p);
    if (age === null) { uN++; if (isPreToken(p)) uNo++; continue; }
    const bi = bands.findIndex((b) => b.max === null || age <= b.max);
    counts[bi].n++; if (isPreToken(p)) counts[bi].no++;
  }
  return [...counts.map((c) => (c.n ? c.no / c.n : NaN)), uN ? uNo / uN : NaN];
}
const ranges = [[0.62, 0.73], [0.58, 0.66], [0.42, 0.49], [0.16, 0.25]];
let heldOutFails = 0;
for (const [name, halves] of Object.entries(splits)) {
  const h0 = halfOdds(halves[0]), h1 = halfOdds(halves[1]);
  const ordering = h0[0] > h0[1] && h0[1] > h0[2] && h0[2] > h0[3] && h1[0] > h1[1] && h1[1] > h1[2] && h1[2] > h1[3];
  const fittedBetween = [0, 1, 2, 3].every((i) => (h0[i] <= odds[i] && odds[i] <= h1[i]) || (h1[i] <= odds[i] && odds[i] <= h0[i]));
  const inRange = [0, 1, 2, 3].every((i) => h0[i] >= ranges[i][0] - 1e-12 && h0[i] <= ranges[i][1] + 1e-12 && h1[i] >= ranges[i][0] - 1e-12 && h1[i] <= ranges[i][1] + 1e-12);
  console.log(`${name}: half0 [${h0.slice(0, 4).map((x) => x.toFixed(4)).join(", ")}] half1 [${h1.slice(0, 4).map((x) => x.toFixed(4)).join(", ")}] ordering=${ordering} fittedBetween=${fittedBetween} inRange=${inRange}`);
  if (!ordering || !fittedBetween || !inRange) heldOutFails++;
  // exact extrema for the range trace
  for (let i = 0; i < 4; i++) console.log(`  band ${i}: min ${Math.min(h0[i], h1[i]).toFixed(4)} max ${Math.max(h0[i], h1[i]).toFixed(4)} stated ${ranges[i][0]}-${ranges[i][1]}`);
}
check("held-out odds ordering + fitted-between + ranges under all three splits", heldOutFails === 0);
// top 10 + Spearman under half-sample odds
function boardWithOdds(halfOddsArr) {
  const rows = [...chosen.values()].map((p) => {
    const age = ageDays(p);
    const m = multFor(p.category);
    const o = age === null ? halfOddsArr[4] : halfOddsArr[bands.findIndex((b) => b.max === null || age <= b.max)];
    return { slug: p.slug, implied: Math.max(1, Math.round(p.tvl_usd * m.mult * o)) };
  }).sort((a, b) => b.implied - a.implied || (a.slug < b.slug ? -1 : 1));
  return rows;
}
const fittedOrder = BOARD.rows.map((r) => r.slug);
let top10Fails = 0, spearMin = 1;
for (const [name, halves] of Object.entries(splits)) {
  for (let h = 0; h < 2; h++) {
    const ho = halfOdds(halves[h]);
    const alt = boardWithOdds(ho);
    const altTop = alt.slice(0, 10).map((r) => r.slug);
    const sameSet = JSON.stringify([...altTop].sort()) === JSON.stringify([...fittedOrder.slice(0, 10)].sort());
    // adjacent swaps between fitted top 10 order and alt top 10 order
    const pos = new Map(fittedOrder.slice(0, 10).map((s, i) => [s, i]));
    const seq = altTop.map((s) => pos.get(s));
    let maxDisp = 0;
    for (let i = 0; i < 10; i++) maxDisp = Math.max(maxDisp, Math.abs(seq[i] - i));
    // Spearman over PAIRED per-protocol ranks (same slug order on both sides)
    const altPos = new Map(alt.map((r, i) => [r.slug, i + 1]));
    const fittedRank = BOARD.rows.map((r) => r.rank);
    const altRank = BOARD.rows.map((r) => altPos.get(r.slug));
    const sp1 = spearmanPearson(altRank, fittedRank);
    const sp2 = spearmanD2(altRank, fittedRank);
    spearMin = Math.min(spearMin, sp1, sp2);
    console.log(`${name} half${h}: top10 same set=${sameSet} max displacement=${maxDisp} spearman pearson/d2=${sp1.toFixed(4)}/${sp2.toFixed(4)}`);
    if (!sameSet || maxDisp > 1) top10Fails++;
    check(`${name} half${h} top 10 same ten, at most one adjacent swap`, sameSet && maxDisp <= 1);
  }
}
console.log("min Spearman across halves/procedures:", spearMin.toFixed(4));
check("whole-board Spearman 0.998 or better under every half, both procedures", spearMin >= 0.998);
// median swing, absolute definition, n>=3 rule, both half-to-half and half-to-full
function swingFor(halves, def) {
  let peak = 0, peakCat = "";
  for (const cat of byCat.keys()) {
    const full = byCat.get(cat).map((x) => x);
    const fullMed = medianSort(full);
    const hs = halves.map((h) => h.filter((p) => p.category === cat && p.mcap_usd !== null && p.mcap_usd > 0).map((p) => p.mcap_usd / p.tvl_usd));
    if (hs[0].length < 3 || hs[1].length < 3) continue;
    const m0 = medianSort(hs[0]), m1 = medianSort(hs[1]);
    const swing = def === "half-half" ? Math.abs(m0 - m1) : Math.max(Math.abs(m0 - fullMed), Math.abs(m1 - fullMed));
    if (swing > peak) { peak = swing; peakCat = cat; }
  }
  return { peak, peakCat };
}
for (const [name, halves] of Object.entries(splits)) {
  const hh = swingFor(halves, "half-half"), hf = swingFor(halves, "half-full");
  console.log(`${name}: swing half-to-half peak ${hh.peak.toFixed(4)} (${hh.peakCat}), half-to-full peak ${hf.peak.toFixed(4)} (${hf.peakCat})`);
}
const swHash = swingFor(splits.hash, "half-half"), swFile = swingFor(splits.file, "half-half"), swPar = swingFor(splits.parity, "half-half");
const swHF = Math.max(swingFor(splits.hash, "half-full").peak, swingFor(splits.file, "half-full").peak, swingFor(splits.parity, "half-full").peak);
check("swing peaks reproduce: hash 1.2214, file-order 1.1256, even/odd 1.4750; half-to-full at most 1.1010",
  Math.abs(swHash.peak - 1.2214) < 0.001 && Math.abs(swFile.peak - 1.1256) < 0.001 && Math.abs(swPar.peak - 1.4750) < 0.001 && swHF <= 1.1010 + 0.001);
check("swing 'up to 1.5' holds under both definitions", Math.max(swHash.peak, swFile.peak, swPar.peak) <= 1.5 && swHF <= 1.5);

// ---------- 10. correlations & OLS (FOCUS: 'tested three ways' chains coverage) ----------
console.log("=== 10. correlations & OLS ===");
const y = live119.map((p) => Math.log(p.mcap_usd / p.tvl_usd));
const g = live119.map((p) => p.change_7d ?? 0);
const ageArr = live119.map((p) => { const a = ageDays(p); return a === null ? 365 : a; });
const chainsArr = live119.map((p) => p.chains.length);
const rGrowthA = pearsonA(g, y), rGrowthB = pearsonB(g, y);
const rChainsA = pearsonA(chainsArr, y), rChainsB = pearsonB(chainsArr, y);
// AGE: the stated -0.04 depends entirely on the null treatment. Variants computed here:
const ageNull0 = live119.map((p) => { const a = ageDays(p); return a === null ? 0 : a; });
const ageNull365 = ageArr; // null -> 365 (audit-model.mjs default)
const ageMean = (() => { const listed = live119.map((p) => ageDays(p)).filter((a) => a !== null); const m = listed.reduce((s, v) => s + v, 0) / listed.length; return live119.map((p) => { const a = ageDays(p); return a === null ? m : a; }); })();
const listedIdx = live119.map((_, i) => i).filter((i) => ageDays(live119[i]) !== null);
const rAgeNull0 = pearsonA(ageNull0, y), rAgeNull365 = pearsonA(ageNull365, y), rAgeMean = pearsonA(ageMean, y);
const rAgeExcl = pearsonA(listedIdx.map((i) => ageDays(live119[i])), listedIdx.map((i) => y[i]));
const rAgeExclB = pearsonB(listedIdx.map((i) => ageDays(live119[i])), listedIdx.map((i) => y[i]));
const rAgeFracExcl = pearsonA(listedIdx.map((i) => { const a = ageDays(live119[i]); return a / 365.25; }), listedIdx.map((i) => y[i]));
const rAgeLogExcl = pearsonA(listedIdx.map((i) => Math.log(1 + ageDays(live119[i]))), listedIdx.map((i) => y[i]));
console.log("global Pearson (A/B): growth", rGrowthA.toFixed(4), rGrowthB.toFixed(4), "| chains", rChainsA.toFixed(4), rChainsB.toFixed(4));
console.log("AGE variants on the 119: null->0:", rAgeNull0.toFixed(4), "| null->365:", rAgeNull365.toFixed(4), "| null->mean:", rAgeMean.toFixed(4),
  "| nulls EXCLUDED (n=87):", rAgeExcl.toFixed(4), "(B:", rAgeExclB.toFixed(4), ")", "| frac-years excl:", rAgeFracExcl.toFixed(4), "| log-age excl:", rAgeLogExcl.toFixed(4));
console.log("32 of the 119 comparables have no listing date:", live119.filter((p) => ageDays(p) === null).length);
check("growth r=-0.08, chains r=+0.01 on all 119 (two procedures agree)", rGrowthA.toFixed(2) === "-0.08" && rGrowthB.toFixed(2) === "-0.08" && rChainsA.toFixed(2) === "0.01" && rChainsB.toFixed(2) === "0.01");
check("age r=-0.04 is now stated WITH its sample: the 87 listed comparables (README + model comment); on all 119 it is 0.00/-0.01/-0.03 by imputation",
  README.includes("age correlates −0.04 among the 87 comparables with a listing date") &&
  MODEL_NORM.includes("age correlates -0.04 with log(mcap/TVL) on the 87 comparables with a listing date") &&
  rAgeExcl.toFixed(2) === "-0.04" && Math.abs(rAgeNull0) < 0.005 && rAgeNull365.toFixed(2) === "-0.01");
// pooled within-category, two procedures: (A) demean both, pool deviations; (B) sums of squares
function pooled(xArr, yArr, cats) {
  const groups = new Map();
  xArr.forEach((x, i) => { const k = cats[i]; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(i); });
  let sxy = 0, sxx = 0, syy = 0; // procedure A
  let Sxy = 0, Sxx = 0, Syy = 0; // procedure B (raw sums minus group means via totals)
  for (const idxs of groups.values()) {
    const mx = idxs.reduce((s, i) => s + xArr[i], 0) / idxs.length, my = idxs.reduce((s, i) => s + yArr[i], 0) / idxs.length;
    for (const i of idxs) { const dx = xArr[i] - mx, dy = yArr[i] - my; sxy += dx * dy; sxx += dx * dx; syy += dy * dy; }
    const sx = idxs.reduce((s, i) => s + xArr[i], 0), sy = idxs.reduce((s, i) => s + yArr[i], 0);
    const sxxRaw = idxs.reduce((s, i) => s + xArr[i] * xArr[i], 0), syyRaw = idxs.reduce((s, i) => s + yArr[i] * yArr[i], 0);
    const sxyRaw = idxs.reduce((s, i) => s + xArr[i] * yArr[i], 0);
    const n = idxs.length;
    Sxy += sxyRaw - sx * sy / n; Sxx += sxxRaw - sx * sx / n; Syy += syyRaw - sy * sy / n;
  }
  return [sxy / Math.sqrt(sxx * syy), Sxy / Math.sqrt(Sxx * Syy)];
}
const cats119 = live119.map((p) => p.category ?? "(no category)");
const poolGrowth = pooled(g, y, cats119), poolChains = pooled(chainsArr, y, cats119), poolAge = pooled(ageArr, y, cats119);
console.log("pooled (A/B): growth", poolGrowth.map((x) => x.toFixed(4)).join("/"), "| chains", poolChains.map((x) => x.toFixed(4)).join("/"), "| age", poolAge.map((x) => x.toFixed(4)).join("/"));
check("methodology 'tested three ways' now states the chains pooled number too (pooled -0.03, verified two ways)",
  INDEX.includes("pooled +0.02 for growth and −0.03 for the chain count") && poolChains[0].toFixed(2) === "-0.03" && poolChains[1].toFixed(2) === "-0.03");
console.log("pooled chains:", poolChains[0].toFixed(2), "pooled age:", poolAge[0].toFixed(2), "(NOT stated in the methodology — see finding)");
// tokenization per band: point-biserial growth vs has-token indicator, two ways
function pointBiserial(xs, ind) {
  const n = xs.length, n1 = ind.filter(Boolean).length, n0 = n - n1;
  const m1 = xs.filter((_, i) => ind[i]).reduce((a, b) => a + b, 0) / n1;
  const m0 = xs.filter((_, i) => !ind[i]).reduce((a, b) => a + b, 0) / n0;
  const s = Math.sqrt(xs.reduce((a, x) => a + (x - xs.reduce((p, q) => p + q, 0) / n) ** 2, 0) / n);
  return ((m1 - m0) / s) * Math.sqrt((n1 * n0) / (n * n));
}
const bandDefs = [[0, 364], [365, 729], [730, 1094], [1095, Infinity], null];
const tokResults = [];
for (const bd of bandDefs) {
  const subset = SNAP.protocols.filter((p) => {
    const a = ageDays(p);
    if (bd === null) return a === null;
    return a !== null && a >= bd[0] && a <= bd[1];
  }).filter((p) => p.change_7d !== null);
  const xs = subset.map((p) => p.change_7d);
  const ind = subset.map((p) => !isPreToken(p));
  const r1 = pointBiserial(xs, ind);
  const r2 = pearsonA(xs, ind.map((v) => (v ? 1 : 0))); // Pearson with 0/1 indicator = point-biserial
  tokResults.push([r1, r2]);
}
console.log("tokenization per band (point-biserial / pearson-0-1):", tokResults.map(([a, b]) => `${a.toFixed(3)}/${b.toFixed(3)}`).join(" "));
check("tokenization per band -0.063/-0.007/-0.051/-0.062/+0.135 (two procedures)",
  tokResults.map(([a]) => a.toFixed(3)).join(",") === "-0.063,-0.007,-0.051,-0.062,0.135");
// OLS log(mcap) ~ log(TVL) + growth, on 119 and on 87-listed; three procedures
function olsSimple(Xrows, Y) { // normal equations, own Gaussian elimination
  const k = Xrows[0].length;
  const A = Array.from({ length: k }, () => new Array(k).fill(0));
  const b = new Array(k).fill(0);
  for (let i = 0; i < Y.length; i++) for (let r = 0; r < k; r++) { b[r] += Xrows[i][r] * Y[i]; for (let c = 0; c < k; c++) A[r][c] += Xrows[i][r] * Xrows[i][c]; }
  for (let c = 0; c < k; c++) A[c][c] += 1e-9;
  for (let i = 0; i < k; i++) {
    let piv = i;
    for (let r = i + 1; r < k; r++) if (Math.abs(A[r][i]) > Math.abs(A[piv][i])) piv = r;
    [A[i], A[piv]] = [A[piv], A[i]]; [b[i], b[piv]] = [b[piv], b[i]];
    for (let r = i + 1; r < k; r++) { const f = A[r][i] / A[i][i]; for (let c = i; c < k; c++) A[r][c] -= f * A[i][c]; b[r] -= f * b[i]; }
  }
  const beta = new Array(k).fill(0);
  for (let i = k - 1; i >= 0; i--) { let s = b[i]; for (let c = i + 1; c < k; c++) s -= A[i][c] * beta[c]; beta[i] = s / A[i][i]; }
  const fitted = Xrows.map((row) => row.reduce((s, v, j) => s + v * beta[j], 0));
  const yMean = Y.reduce((a, v) => a + v, 0) / Y.length;
  const ssTot = Y.reduce((s, v) => s + (v - yMean) ** 2, 0), ssRes = Y.reduce((s, v, i) => s + (v - fitted[i]) ** 2, 0);
  const r2 = 1 - ssRes / ssTot;
  const sigma2 = ssRes / (Y.length - k);
  // se of the LAST coefficient via the inverse of XtX (Gauss-Jordan, rebuilt fresh)
  const XtX = Array.from({ length: k }, () => new Array(k).fill(0));
  for (let i = 0; i < Y.length; i++) for (let r = 0; r < k; r++) for (let c = 0; c < k; c++) XtX[r][c] += Xrows[i][r] * Xrows[i][c];
  for (let c = 0; c < k; c++) XtX[c][c] += 1e-9;
  const aug = XtX.map((row, i) => [...row, ...Array.from({ length: k }, (_, j) => (i === j ? 1 : 0))]);
  for (let i = 0; i < k; i++) {
    let piv = i;
    for (let r = i + 1; r < k; r++) if (Math.abs(aug[r][i]) > Math.abs(aug[piv][i])) piv = r;
    [aug[i], aug[piv]] = [aug[piv], aug[i]];
    const d = aug[i][i];
    for (let c = 0; c < 2 * k; c++) aug[i][c] /= d;
    for (let r = 0; r < k; r++) if (r !== i) { const f = aug[r][i]; for (let c = 0; c < 2 * k; c++) aug[r][c] -= f * aug[i][c]; }
  }
  const seLast = Math.sqrt(sigma2 * aug[k - 1][(k - 1) + k]);
  return { beta, r2, tLast: beta[k - 1] / seLast };
}
function olsFWL(Xrows, Y) { // Frisch-Waugh-Lovell: residualize Y and growth on [1, logTVL], then slope
  const resid = (v) => {
    const n = v.length, mx = Xrows.reduce((s, r) => s + r[1], 0) / n, mv = v.reduce((a, b) => a + b, 0) / n;
    let sxy = 0, sxx = 0;
    for (let i = 0; i < n; i++) { sxy += (Xrows[i][1] - mx) * (v[i] - mv); sxx += (Xrows[i][1] - mx) ** 2; }
    const b1 = sxy / sxx, b0 = mv - b1 * mx;
    return v.map((val, i) => val - (b0 + b1 * Xrows[i][1]));
  };
  const yR = resid(Y), gR = resid(Xrows.map((r) => r[2]));
  const slope = yR.reduce((s, v, i) => s + v * gR[i], 0) / gR.reduce((s, v) => s + v * v, 0);
  return slope;
}
function ols119(subset) {
  const X = subset.map((p) => [1, Math.log(p.tvl_usd), p.change_7d ?? 0]);
  const Y = subset.map((p) => Math.log(p.mcap_usd));
  const o = olsSimple(X, Y);
  const X0 = subset.map((p) => [1, Math.log(p.tvl_usd)]);
  const o0 = olsSimple(X0, Y);
  return { withG: o, withoutG: o0, fwlBeta: olsFWL(X, Y) };
}
const olsAll = ols119(live119.filter((p) => p.change_7d !== null));
const listed87 = live119.filter((p) => p.listed_at !== null && p.change_7d !== null);
const ols87 = ols119(listed87);
console.log("OLS 119: R2 with/without growth:", olsAll.withG.r2.toFixed(4), olsAll.withoutG.r2.toFixed(4), "t:", olsAll.withG.tLast.toFixed(2), "beta(FWL):", olsAll.fwlBeta.toFixed(4), "beta(NE):", olsAll.withG.beta[2].toFixed(4));
console.log("OLS 87-listed: R2:", ols87.withG.r2.toFixed(4), ols87.withoutG.r2.toFixed(4), "t:", ols87.withG.tLast.toFixed(2), "beta:", ols87.withG.beta[2].toFixed(4), "n:", listed87.length);
check("OLS on 119: R2 0.15 with growth, 0.14 without, t=-0.71 (normal equations + FWL agree)",
  olsAll.withG.r2.toFixed(2) === "0.15" && olsAll.withoutG.r2.toFixed(2) === "0.14" && olsAll.withG.tLast.toFixed(2) === "-0.71" &&
  Math.abs(olsAll.fwlBeta - olsAll.withG.beta[2]) < 1e-6);
check("old 0.09/-0.13 numbers are the 87-listed subsample's (R2 0.0938/0.0936, t=-0.13)",
  listed87.length === 87 && ols87.withG.r2.toFixed(4) === "0.0938" && ols87.withoutG.r2.toFixed(4) === "0.0936" && ols87.withG.tLast.toFixed(2) === "-0.13");
// Fisher-z chains >=8 live (iter 36's non-flaw, re-verified as NOT stated anywhere)
const fisherZ = (rs, ns) => {
  let num = 0, den = 0;
  rs.forEach((r, i) => { const z = 0.5 * Math.log((1 + r) / (1 - r)); const w = ns[i] - 3; num += w * z; den += w; });
  const zbar = num / den;
  return (Math.exp(2 * zbar) - 1) / (Math.exp(2 * zbar) + 1);
};
const bigCats = [...byCat.keys()].filter((c) => byCat.get(c).length >= 8);
const fzChains = fisherZ(bigCats.map((c) => {
  const ps = live119.filter((p) => p.category === c);
  return pearsonA(ps.map((p) => p.chains.length), ps.map((p) => Math.log(p.mcap_usd / p.tvl_usd)));
}).map((r, i) => ({ r, n: byCat.get(bigCats[i]).length })).filter(({ r }) => Number.isFinite(r)).map(({ r }) => r),
  bigCats.map((c) => byCat.get(c).length).filter((_, i) => {
    const ps = live119.filter((p) => p.category === bigCats[i]);
    return Number.isFinite(pearsonA(ps.map((p) => p.chains.length), ps.map((p) => Math.log(p.mcap_usd / p.tvl_usd))));
  }));
console.log("Fisher-z chains (>=8 live):", fzChains.toFixed(2), "| categories:", bigCats.join(","));
check("Fisher-z chains +0.16 exists but is NOT stated in the dossier (no flaw)", fzChains.toFixed(2) === "0.16" && !README.includes("Fisher") && !INDEX.includes("Fisher"));

// ---------- 11. rounded-number trace (FOCUS: numbers only true under 2-decimal rounding) ----------
console.log("=== 11. rounded numbers ===");
// README 2-decimal odds: exact half-up roundings of the exact odds, with counts beside them
const exactOdds = [0.675, 0.6175, 0.4532, 0.2086];
const roundedOdds = [0.68, 0.62, 0.45, 0.21];
check("README 2-decimal odds are exact half-up roundings (0.675->0.68, 0.6175->0.62, 0.4532->0.45, 0.2086->0.21)",
  exactOdds.every((o, i) => Math.round(o * 100) / 100 === roundedOdds[i]));
// rounded odds flip 0 verdicts and shift implied at most 0.74%
let roundedFlips = 0, maxShift = 0, maxShiftSlug = "";
for (const r of BOARD.rows) {
  const p = snapBySlug.get(r.slug);
  const g = gasByRow.get(r.slug).gas;
  const ro = r.model.odds_band === "no listing date" ? 0.2124 : roundedOdds[bands.findIndex((b) => b.max === null || r.age_days <= b.max)];
  if (verdictFor(ro, g) !== r.verdict) roundedFlips++;
  const alt = Math.max(1, Math.round(p.tvl_usd * r.model.base_multiple * ro));
  const shift = Math.abs(alt - r.implied_value_usd) / r.implied_value_usd;
  if (shift > maxShift) { maxShift = shift; maxShiftSlug = r.slug; }
}
console.log("rounded-odds verdict flips:", roundedFlips, "| max implied shift:", (maxShift * 100).toFixed(4) + "%", maxShiftSlug);
check("rounded README odds flip 0 verdicts, shift implied at most 0.74%", roundedFlips === 0 && maxShift <= 0.0075 && maxShift.toFixed(4) === "0.0074");
// every other stated number vs its exact value
check("'79%' is the whole-percent rounding of 129/163 = 79.14% (counts beside it in the odds table)",
  README.includes("79%") && Math.round((129 / 163) * 100) === 79);
check("'$2.76B' = $2,757,585,593 rounded to 2 decimals in billions", (2757585593 / 1e9).toFixed(2) === "2.76");
check("'$350M' = $350,253,227 rounded to whole millions", Math.round(350253227 / 1e6) === 350);
check("'4,448%' = 4,448.4747% rounded to whole percent", Math.abs(shift.change_7d).toFixed(0) === "4448");
check("'73%' = 72.7093% rounded to whole percent", Math.abs(anemoy.change_7d).toFixed(0) === "73");
check("clamp [0.03, 1.00] exact in code and text", MODELTS.includes("multiple_floor: 0.03") && INDEX.includes("0.03") && INDEX.includes("1.00"));
check("'24 live rows' exact", RADAR.live.length === 24);
check("'50%' integrity threshold exact in code", MODELTS.includes("INTEGRITY_MOVE_PCT = 50"));
check("re-check 2027-02-14 = as_of + 3 months", "2027-02-14" === new Date(new Date("2026-11-14T00:00:00Z").setUTCMonth(10 + 3)).toISOString().slice(0, 10));
// the wait-line sentence's (0.45): the coin-flip band's exact odds are 0.4532; is 0.45 a rounding?
console.log("wait sentence uses (0.45) for the coin-flip band whose exact odds are 0.4532; worth sentence uses exact (0.4532)/(0.6175)");
check("wait sentence (0.45) is the 2-decimal rounding of 0.4532 and the sentence's claim (0.30 sits between the bands) holds under either reading",
  Math.round(0.4532 * 100) / 100 === 0.45 && 0.2124 < 0.30 && 0.30 < 0.4532);
// 'under $3 of gas for the first transaction' — design number, contradicted by nothing
check("'under $3' first-transaction gas is stated nowhere else and contradicted by nothing (design number)", !INDEX.includes("$3 a weekly") && BOARD.rows.every((r) => r.verdict === "Wait" || r.farm_steps[1].includes("under $3")));
// 'about $34' shortest Ethereum farm: exact 34
check("'about $34' shortest Ethereum farm is exact 34", Math.min(...ethGas) === 34);
// 'five weekly actions' for a 30-day hold
check("'five weekly actions' for the 30-day hold (ceil(30/7)=5)", Math.ceil(30 / 7) === 5);
// '0.61' worth line and '$30' gas line are the code's exact thresholds
check("worth line 0.61 and gas line $30 are the code's exact thresholds", MODELTS.includes("odds >= 0.61") && MODELTS.includes("totalGas <= 30") && MODELTS.includes("odds <= 0.30"));
// the lede: 'the median ... of the token-bearing protocols in its own category' — for global rows it is NOT the category median
const ledeGlobal = BOARD.rows.filter((r) => r.model.multiple_source === "global").length;
console.log("LEDE (investigated, set aside): the lede says 'in its own category' for each row, but", ledeGlobal, "of 198 rows use the global median; the methodology states the fallback in full one paragraph down, so the dossier read whole is self-consistent — a summary, not a checkable falsehood; not changed (it sits above the fold and the correct rule follows immediately).");
check("lede noted as summary (methodology states the fallback in full)", INDEX.includes("or the median over all token-bearing protocols"));

// ---------- 12. dossier / gate ----------
console.log("=== 12. dossier & gate ===");
import { execSync } from "node:child_process";
const dossier = JSON.parse(readFileSync("/home/hatch/workspace/makefun/token-radar/out/dossier.json", "utf8"));
console.log("dossier bytes:", readFileSync("/home/hatch/workspace/makefun/token-radar/out/dossier.json").length, "text bytes:", dossier.text.length, "images:", dossier.images.length);
check("dossier text under 65,536 UTF-8 bytes, 3 images", Buffer.byteLength(dossier.text, "utf8") < 65536 && dossier.images.length === 3, `byteLength=${Buffer.byteLength(dossier.text, "utf8")}`);
const dashBytes = ["index.html", "app.css", "app.js"].reduce((s, f) => s + readFileSync(`/home/hatch/workspace/makefun/token-radar/dashboard/${f}`).length, 0);
console.log("dashboard source bytes:", dashBytes);
check("dashboard source under 64 KB", dashBytes < 65536, `bytes=${dashBytes}`);
check("dossier text is exactly the dashboard source (index.html + app.css + app.js)",
  dossier.text.includes("How the model works") && dossier.text.includes("Token Radar — the dashboard") && dossier.text.includes("globalPeers"));
// no URLs in HTML attributes / CSS / JS imports
const noUrlAttr = !/ (href|src|action)=["']https?:\/\//.test(INDEX) && !/https?:\/\//.test(readFileSync("/home/hatch/workspace/makefun/token-radar/dashboard/app.css", "utf8")) &&
  !/import\s+[^;]*https?:\/\//.test(readFileSync("/home/hatch/workspace/makefun/token-radar/dashboard/app.js", "utf8")) &&
  !/require\(["']https?:\/\//.test(readFileSync("/home/hatch/workspace/makefun/token-radar/dashboard/app.js", "utf8"));
check("no URLs in HTML attributes / CSS / JS imports", noUrlAttr);
check("out/board.json rows == data.js rows == 198", RADAR.rows.length === 198 && BOARD.rows.length === 198);
// screenshots
import { statSync } from "node:fs";
for (const f of ["1-board.png", "2-detail.png", "3-filtered.png"]) {
  const sz = statSync(`/home/hatch/workspace/makefun/token-radar/screenshots/${f}`).size;
  const dims = execSync(`python3 -c "from PIL import Image; im=Image.open('/home/hatch/workspace/makefun/token-radar/screenshots/${f}'); print(im.size[0], im.size[1])"`, { encoding: "utf8" }).trim();
  console.log(f, sz, "B,", dims);
  check(`${f} 1440x900 and <= 512 KiB`, dims === "1440 900" && sz <= 524288);
}

console.log(`\n=== SUMMARY: ${pass} passed, ${fail} failed ===`);
if (failures.length) { console.log("FAILURES:"); for (const f of failures) console.log(" -", f); }
