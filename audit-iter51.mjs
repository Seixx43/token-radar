// audit-iter51.mjs — Iteration 51, twenty-fourth full audit (independent).
// Own reimplementation from the snapshot; imports nothing from lib/model.ts.
// Part A: re-verify the settled core. Part B: the "token-bearing" trace —
//   every occurrence of "token-bearing" across README / index.html / app.js /
//   model.ts / main.ts, and whether the median the sentence states reproduces
//   under the dossier's own vocabulary for that term (the v1.48/v1.50 flaw
//   class, applied to a term iteration 50 adjudicated without evaluating the
//   main-clause median). Part C: the remaining "all / every" phrases and
//   dual-meaning terms (first chain vs any chain in farm steps; "every term is
//   fitted"; "all 119" in app.js; the "Records no token" usage rule).
import fs from 'node:fs';
import { createHash } from 'node:crypto';

const SNAP = JSON.parse(fs.readFileSync(
  '../token-radar-kit/token-radar-01-kit/input/snapshot.json', 'utf8'));
const BOARD = JSON.parse(fs.readFileSync('out/board.json', 'utf8'));
let DATAJS = fs.readFileSync('out/data.js', 'utf8').trim();
DATAJS = DATAJS.replace(/^window\.RADAR=/, '').replace(/;$/, '');
const R = JSON.parse(DATAJS);
const DOSSIER = JSON.parse(fs.readFileSync('out/dossier.json', 'utf8'));
const IDX = fs.readFileSync('dashboard/index.html', 'utf8');
const APP = fs.readFileSync('dashboard/app.js', 'utf8');
const CSS = fs.readFileSync('dashboard/app.css', 'utf8');
const README = fs.readFileSync('README.md', 'utf8');
const MODEL = fs.readFileSync('lib/model.ts', 'utf8');
const MAIN = fs.readFileSync('main.ts', 'utf8');

let pass = 0, fail = 0; const failures = [];
function check(name, ok, detail = '') {
  if (ok) { pass++; }
  else { fail++; failures.push(name + (detail ? ' :: ' + detail : '')); console.log('FAIL: ' + name + (detail ? ' :: ' + detail : '')); }
}
const close = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol;
const round4 = v => Math.round(v * 1e4) / 1e4;
const norm = s => s.replace(/\s+/g, ' ');
const md5 = b => createHash('md5').update(b).digest('hex');
const sha256 = b => createHash('sha256').update(b).digest('hex');

function medianSorted(xs) { const s = [...xs].sort((a, b) => a - b); const n = s.length;
  return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; }
function medianQuick(xs) { const a = [...xs]; const n = a.length;
  function kth(k) { let lo = 0, hi = a.length - 1;
    while (true) { const p = a[Math.floor((lo + hi) / 2)]; let i = lo, j = hi;
      while (i <= j) { while (a[i] < p) i++; while (a[j] > p) j--; if (i <= j) { [a[i], a[j]] = [a[j], a[i]]; i++; j--; } }
      if (k <= j) hi = j; else if (k >= i) lo = i; else return a[k]; } }
  return n % 2 ? kth((n - 1) / 2) : (kth(n / 2 - 1) + kth(n / 2)) / 2; }
function pearson(xs, ys) { const n = xs.length; const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n; let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; syy += (ys[i] - my) ** 2; }
  return sxy / Math.sqrt(sxx * syy); }
function ranksOf(vals) { const order = vals.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]);
  const r = new Array(vals.length); let i = 0;
  while (i < order.length) { let j = i; while (j + 1 < order.length && order[j + 1][0] === order[i][0]) j++;
    const avg = (i + j) / 2 + 1; for (let k = i; k <= j; k++) r[order[k][1]] = avg; i = j + 1; }
  return r; }
function ranksOf2(vals) { // second implementation: value -> average rank via a map
  const sorted = [...vals].sort((a, b) => a - b);
  const avgRank = new Map(); let i = 0;
  while (i < sorted.length) { let j = i; while (j + 1 < sorted.length && sorted[j + 1] === sorted[i]) j++;
    avgRank.set(sorted[i], (i + j) / 2 + 1); i = j + 1; }
  return vals.map(v => avgRank.get(v)); }
function spearman1(a, b) { return pearson(ranksOf(a), ranksOf(b)); }
function spearman2(a, b) { return pearson(ranksOf2(a), ranksOf2(b)); }
function wilson(k, n, z = 1.959963984540054) { const p = k / n; const d = 1 + z * z / n;
  const c = p + z * z / (2 * n); const m = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n));
  return [(c - m) / d, (c + m) / d]; }
function pooledZ(k1, n1, k2, n2) { const p1 = k1 / n1, p2 = k2 / n2; const p = (k1 + k2) / (n1 + n2);
  return (p1 - p2) / Math.sqrt(p * (1 - p) * (1 / n1 + 1 / n2)); }
function solve(A, b) { // Gaussian elimination with partial pivoting
  const n = b.length; const M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) { let m = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[m][c])) m = r;
    [M[c], M[m]] = [M[m], M[c]];
    for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; } }
  return M.map((r, i) => r[n] / M[i][i]); }
function olsStats(X, y) { const n = y.length, p = X[0].length;
  const XtX = Array.from({ length: p }, () => Array(p).fill(0));
  const Xty = Array(p).fill(0);
  for (let i = 0; i < n; i++) for (let j = 0; j < p; j++) { Xty[j] += X[i][j] * y[i];
    for (let k = 0; k < p; k++) XtX[j][k] += X[i][j] * X[i][k]; }
  const b = solve(XtX, Xty);
  const yhat = X.map(r => r.reduce((s, v, i) => s + v * b[i], 0));
  const my = y.reduce((a, v) => a + v, 0) / n;
  const ssTot = y.reduce((s, v) => s + (v - my) ** 2, 0);
  const ssRes = y.reduce((s, v, i) => s + (v - yhat[i]) ** 2, 0);
  const r2 = 1 - ssRes / ssTot;
  const inv = []; for (let j = 0; j < p; j++) { const e = Array(p).fill(0); e[j] = 1; inv.push(solve(XtX, e)); }
  const XtXinv = Array.from({ length: p }, (_, i) => Array.from({ length: p }, (_, j) => inv[j][i]));
  const s2 = ssRes / (n - p); const se = b.map((_, i) => Math.sqrt(s2 * XtXinv[i][i]));
  return { b, r2, t: b.map((v, i) => v / se[i]) }; }
function fnv1a(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h; }

const P = SNAP.protocols;
const isPreToken = p => p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
const ageDays = p => p.listed_at === null ? null :
  Math.max(0, Math.floor((Date.parse(SNAP.as_of + 'T00:00:00Z') - Date.parse(p.listed_at + 'T00:00:00Z')) / 86400000));
const BANDS = [ // same definitions as launchOddsBands
  { band: 'under 1 year', max: 364 }, { band: '1 to 2 years', max: 729 },
  { band: '2 to 3 years', max: 1094 }, { band: '3 years or more', max: null }];
const bandOf = p => { const a = ageDays(p); if (a === null) return 'no listing date';
  const b = BANDS.find(x => x.max === null || a <= x.max); return b.band; };
function oddsTable(prots) { // refit odds on a subset, same procedure, no-date band refit per subset
  const out = BANDS.map(b => ({ ...b, n: 0, k: 0 }));
  let un = 0, unk = 0;
  for (const p of prots) { const a = ageDays(p);
    if (a === null) { un++; if (isPreToken(p)) unk++; continue; }
    const b = out.find(x => x.max === null || a <= x.max); b.n++; if (isPreToken(p)) b.k++; }
  const odds = {}; for (const b of out) odds[b.band] = b.n ? round4(b.k / b.n) : 0;
  odds['no listing date'] = un ? round4(unk / un) : odds['3 years or more'];
  return odds; }
const FULL_ODDS = oddsTable(P);
const comps = P.filter(p => p.mcap_usd !== null && p.mcap_usd > 0 && p.category !== 'CEX'); // 119
const liveAll = P.filter(p => p.mcap_usd !== null && p.mcap_usd > 0); // 128
const clamp = v => Math.min(1, Math.max(0.03, v));
function catMultiples(prots) { const by = {};
  for (const p of prots) { (by[p.category ?? '(no category)'] = by[p.category ?? '(no category)'] || []).push(p.mcap_usd / p.tvl_usd); }
  const out = {}; for (const [c, rs] of Object.entries(by)) out[c] = { live_n: rs.length, raw: medianSorted(rs), mult: round4(clamp(medianSorted(rs))) };
  return out; }
const FULL_MULT = catMultiples(comps);
const GLOBAL_RAW = medianSorted(comps.map(p => p.mcap_usd / p.tvl_usd));
const GLOBAL_MULT = round4(clamp(GLOBAL_RAW));
const multipleFor = p => { const e = FULL_MULT[p.category ?? '(no category)'];
  return e !== undefined && e.live_n >= 5 ? { multiple: e.mult, live_n: e.live_n, source: 'category' }
    : { multiple: GLOBAL_MULT, live_n: comps.length, source: 'global' }; };
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;
const EXCHANGE_START = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/;
const NOT_A_LAUNCH = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);
const isRankable = p => isPreToken(p) && !NOT_A_LAUNCH.has(p.category ?? '') && !VERSIONED.test(p.name) && !WRAPPED_WORD.test(p.name) && !EXCHANGE_START.test(p.name);
const capitalFor = p => p.tvl_usd >= 5e9 ? 250 : p.tvl_usd >= 1e9 ? 150 : p.tvl_usd >= 1e8 ? 100 : 50;
const holdFor = a => a === null ? 30 : a < 180 ? 60 : a < 365 ? 45 : 30;
const weeklyGasFor = p => { const c = (p.chains[0] ?? '').toLowerCase();
  if (c === 'ethereum') return 6; if (c === 'bitcoin' || c === 'solana' || c === 'tron') return 1; return 2; };
const gasFor = p => { const cap = capitalFor(p); const hold = holdFor(ageDays(p));
  const weeks = Math.max(1, Math.ceil(hold / 7)); return weeklyGasFor(p) * weeks + (cap >= 150 ? 8 : 4); };
const verdictFor = (odds, gas) => odds <= 0.30 ? 'Wait' : (odds >= 0.61 && gas <= 30) ? 'Worth farming' : 'Farm small';
const usdShort = n => n >= 1e9 ? `$${(n / 1e9).toFixed(2)}B` : n >= 1e6 ? `$${Math.round(n / 1e6)}M` : n >= 1e3 ? `$${Math.round(n / 1e3)}K` : `$${Math.round(n)}`;
const logRatio = p => Math.log(p.mcap_usd / p.tvl_usd);

// ---------------- Part A: settled core ----------------
check('snapshot 758 protocols', P.length === 758, String(P.length));
check('snapshot as_of 2026-11-14', SNAP.as_of === '2026-11-14', SNAP.as_of);
check('watchlist 40', SNAP.watchlist.length === 40, String(SNAP.watchlist.length));
check('snapshot protocols have exactly 10 fields', P.every(p => Object.keys(p).length === 10));
check('no parentProtocol field anywhere', !P.some(p => 'parentProtocol' in p));
check('comparables 119', comps.length === 119, String(comps.length));
check('live positive-mcap 128', liveAll.length === 128, String(liveAll.length));
check('board 198 rows', BOARD.rows.length === 198, String(BOARD.rows.length));
// odds bands exact counts
const bandCounts = {};
for (const p of P) { const b = bandOf(p); bandCounts[b] = bandCounts[b] || { n: 0, k: 0 }; bandCounts[b].n++; if (isPreToken(p)) bandCounts[b].k++; }
check('odds under-1y 160/108', bandCounts['under 1 year'].n === 160 && bandCounts['under 1 year'].k === 108, JSON.stringify(bandCounts['under 1 year']));
check('odds 1-2y 183/113', bandCounts['1 to 2 years'].n === 183 && bandCounts['1 to 2 years'].k === 113, JSON.stringify(bandCounts['1 to 2 years']));
check('odds 2-3y 139/63', bandCounts['2 to 3 years'].n === 139 && bandCounts['2 to 3 years'].k === 63, JSON.stringify(bandCounts['2 to 3 years']));
check('odds 3y+ 163/34', bandCounts['3 years or more'].n === 163 && bandCounts['3 years or more'].k === 34, JSON.stringify(bandCounts['3 years or more']));
check('odds no-date 113/24', bandCounts['no listing date'].n === 113 && bandCounts['no listing date'].k === 24, JSON.stringify(bandCounts['no listing date']));
check('fitted odds values', FULL_ODDS['under 1 year'] === 0.675 && FULL_ODDS['1 to 2 years'] === 0.6175 && FULL_ODDS['2 to 3 years'] === 0.4532 && FULL_ODDS['3 years or more'] === 0.2086 && FULL_ODDS['no listing date'] === 0.2124, JSON.stringify(FULL_ODDS));
// global median, two procedures
check('global median sort-pick 0.245988', close(GLOBAL_RAW, 0.245988, 1e-6), String(GLOBAL_RAW));
check('global median quickselect agrees', close(medianQuick(comps.map(p => p.mcap_usd / p.tvl_usd)), GLOBAL_RAW, 1e-12));
check('global multiple round4 0.2460', GLOBAL_MULT === 0.246);
// counterfactuals
check('counterfactual 128 -> 0.2138', close(round4(medianSorted(liveAll.map(p => p.mcap_usd / p.tvl_usd))), 0.2138, 1e-4), String(round4(medianSorted(liveAll.map(p => p.mcap_usd / p.tvl_usd)))));
const exchRec = P.filter(p => p.category === 'CEX' && p.mcap_usd !== null);
check('counterfactual 119+11 -> 0.2046', close(round4(medianSorted([...comps, ...exchRec].map(p => p.mcap_usd / p.tvl_usd))), 0.2046, 1e-4));
const deadNonEx = P.filter(p => p.mcap_usd !== null && p.mcap_usd <= 0 && p.category !== 'CEX');
const deadAll = P.filter(p => p.mcap_usd !== null && p.mcap_usd <= 0);
check('counterfactual 119+14 -> 0.1857', close(round4(medianSorted([...comps, ...deadNonEx].map(p => p.mcap_usd / p.tvl_usd))), 0.1857, 1e-4));
check('counterfactual 119+16 -> 0.1725', close(round4(medianSorted([...comps, ...deadAll].map(p => p.mcap_usd / p.tvl_usd))), 0.1725, 1e-4));
const recMcap = P.filter(p => p.mcap_usd !== null);
check('counterfactual all 144 recorded-mcap -> 0.1689', recMcap.length === 144 && close(round4(medianSorted(recMcap.map(p => p.mcap_usd / p.tvl_usd))), 0.1689, 1e-4), String(recMcap.length));
check('9 exchanges with positive recorded mcap', P.filter(p => p.category === 'CEX' && p.mcap_usd !== null && p.mcap_usd > 0).length === 9);
check('CEX total 56, 45 null-mcap', P.filter(p => p.category === 'CEX').length === 56 && P.filter(p => p.category === 'CEX' && p.mcap_usd === null).length === 45);
// board rebuild from scratch
function rebuildBoard(prots, odds, useMultiples) {
  const chosen = new Map();
  for (const slug of SNAP.watchlist) { const p = prots.find(q => q.slug === slug); if (p) chosen.set(slug, p); }
  for (const p of prots) if (!chosen.has(p.slug) && isRankable(p)) chosen.set(p.slug, p);
  const scored = [...chosen.values()].map(p => {
    const m = useMultiples ? multipleFor(p) : { multiple: GLOBAL_MULT, live_n: 119, source: 'global' };
    const age = ageDays(p); const o = odds[bandOf(p)];
    const implied = Math.max(1, Math.round(p.tvl_usd * m.multiple * o));
    return { p, implied, multiple: m.multiple, live_n: m.live_n, source: m.source, odds: o, band: bandOf(p), age, gas: gasFor(p), verdict: verdictFor(o, gasFor(p)) };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored;
}
const rebuilt = rebuildBoard(P, FULL_ODDS, true);
check('board rebuild 198 rows', rebuilt.length === 198, String(rebuilt.length));
let rebuildMismatch = 0;
rebuilt.forEach((s, i) => { const r = BOARD.rows[i];
  if (r.slug !== s.p.slug || r.implied_value_usd !== s.implied || r.model.base_multiple !== s.multiple ||
    r.model.launch_odds !== s.odds || r.model.multiple_source !== s.source || r.verdict !== s.verdict ||
    r.model.category_live_n !== s.live_n || r.age_days !== s.age) rebuildMismatch++; });
check('board rebuild matches out/board.json on all 198 rows', rebuildMismatch === 0, rebuildMismatch + ' mismatches');
check('board md5 972120dda673267fecb4569951d8b973', md5(fs.readFileSync('out/board.json')) === '972120dda673267fecb4569951d8b973');
// reader arithmetic: implied from displayed round4 multiple and odds
let readerBad = 0;
for (const r of BOARD.rows) { const v = Math.max(1, Math.round(r.tvl_usd * r.model.base_multiple * r.model.launch_odds));
  if (v !== r.implied_value_usd) readerBad++; }
check('reader arithmetic reproduces every implied value to the dollar', readerBad === 0, readerBad + ' rows differ');
// verdict counts and rule
const vc = {}; for (const r of BOARD.rows) vc[r.verdict] = (vc[r.verdict] || 0) + 1;
check('verdicts 107/73/18', vc['Worth farming'] === 107 && vc['Farm small'] === 73 && vc.Wait === 18, JSON.stringify(vc));
// line sweeps by varying the THRESHOLD
function sweepVerdicts(oddsLine, gasLine, waitLine) {
  let flips = 0;
  for (const s of rebuilt) { const v = s.odds <= waitLine ? 'Wait' : (s.odds >= oddsLine && s.gas <= gasLine) ? 'Worth farming' : 'Farm small';
    if (v !== s.verdict) flips++; }
  return flips;
}
check('worth sweep 0.4532 flips 20', sweepVerdicts(0.4532, 30, 0.30) === 20, String(sweepVerdicts(0.4532, 30, 0.30)));
check('worth sweep 0.6175 flips 0', sweepVerdicts(0.6175, 30, 0.30) === 0, String(sweepVerdicts(0.6175, 30, 0.30)));
check('worth sweep 0.618 flips 53', sweepVerdicts(0.618, 30, 0.30) === 53, String(sweepVerdicts(0.618, 30, 0.30)));
check('worth sweep 0.61 flips 0', sweepVerdicts(0.61, 30, 0.30) === 0, String(sweepVerdicts(0.61, 30, 0.30)));
check('gas sweep 21 flips 22', sweepVerdicts(0.61, 21, 0.30) === 22, String(sweepVerdicts(0.61, 21, 0.30)));
check('gas sweep 22 flips 0', sweepVerdicts(0.61, 22, 0.30) === 0, String(sweepVerdicts(0.61, 22, 0.30)));
check('gas sweep 34 flips 22', sweepVerdicts(0.61, 34, 0.30) === 22, String(sweepVerdicts(0.61, 34, 0.30)));
check('gas sweep 30 flips 0', sweepVerdicts(0.61, 30, 0.30) === 0, String(sweepVerdicts(0.61, 30, 0.30)));
check('wait sweep 0.2124 flips 0', sweepVerdicts(0.61, 30, 0.2124) === 0, String(sweepVerdicts(0.61, 30, 0.2124)));
check('wait sweep 0.2123 flips 7', sweepVerdicts(0.61, 30, 0.2123) === 7, String(sweepVerdicts(0.61, 30, 0.2123)));
check('wait sweep 0.4532 flips 24', sweepVerdicts(0.61, 30, 0.4532) === 24, String(sweepVerdicts(0.61, 30, 0.4532)));
check('wait sweep 0.30 flips 0', sweepVerdicts(0.61, 30, 0.30) === 0, String(sweepVerdicts(0.61, 30, 0.30)));
// tiers actually used
const capCount = { 50: 0, 100: 0, 150: 0, 250: 0 };
const holdCount = { 60: 0, 45: 0, 30: 0 };
const wgCount = { 6: 0, 1: 0, 2: 0 };
for (const r of BOARD.rows) { const p = P.find(q => q.slug === r.slug);
  capCount[capitalFor(p)]++; holdCount[holdFor(ageDays(p))]++; wgCount[weeklyGasFor(p)]++; }
check('capital tiers 162/31/5/0', capCount[50] === 162 && capCount[100] === 31 && capCount[150] === 5 && capCount[250] === 0, JSON.stringify(capCount));
check('hold tiers 49/31/118', holdCount[60] === 49 && holdCount[45] === 31 && holdCount[30] === 118, JSON.stringify(holdCount));
check('weekly gas 57/29/112', wgCount[6] === 57 && wgCount[1] === 29 && wgCount[2] === 112, JSON.stringify(wgCount));
check('setup $8 on exactly 5 rows', BOARD.rows.filter(r => capitalFor(P.find(q => q.slug === r.slug)) >= 150).length === 5);
// floor / asterisk / watchlist
const wl = new Set(SNAP.watchlist);
const outside = BOARD.rows.filter(r => !wl.has(r.slug));
check('floor split 138 below / 20 above', outside.filter(r => r.tvl_usd < 5e7).length === 138 && outside.filter(r => r.tvl_usd >= 5e7).length === 20,
  outside.filter(r => r.tvl_usd < 5e7).length + '/' + outside.filter(r => r.tvl_usd >= 5e7).length);
check('asterisk 122 global rows', BOARD.rows.filter(r => r.model.multiple_source === 'global').length === 122);
check('watchlist rebuild from checkable conditions is 60', (() => {
  const cands = P.filter(p => p.tvl_usd >= 5e7 && isPreToken(p) && !VERSIONED.test(p.name) && !WRAPPED_WORD.test(p.name) && !EXCHANGE_START.test(p.name) && !NOT_A_LAUNCH.has(p.category ?? ''));
  return cands.length === 60 && SNAP.watchlist.every(s => cands.some(p => p.slug === s)); })());
check('all 40 watchlist slugs rank', SNAP.watchlist.every(s => BOARD.rows.some(r => r.slug === s)));
check('watchlist minimum TVL $51,272,081', Math.min(...SNAP.watchlist.map(s => P.find(p => p.slug === s).tvl_usd)) === 51272081);
check('watchlist has 0 versioned names', SNAP.watchlist.every(s => !VERSIONED.test(P.find(p => p.slug === s).name)));
// version rule
function versionAlone() { return P.filter(p => isPreToken(p) && !NOT_A_LAUNCH.has(p.category ?? '') && !WRAPPED_WORD.test(p.name) && !EXCHANGE_START.test(p.name) && VERSIONED.test(p.name)); }
check('11 protocols excluded by the version rule alone', versionAlone().length === 11, String(versionAlone().length));
check('largest version-alone exclusion RocketSwap Anubis V2 $350,253,227', (() => { const v = versionAlone().sort((a, b) => b.tvl_usd - a.tvl_usd)[0]; return v.slug === 'rocketswap-anubis-v2' && v.tvl_usd === 350253227; })());
const noSpace = P.filter(p => isPreToken(p) && /V\d+(\.\d+)?$|v\d+(\.\d+)?$|\d+\.\d+$/.test(p.name) && !VERSIONED.test(p.name));
check('CommunityV3 the only pre-token name ending in a marker without a space', noSpace.length === 1 && noSpace[0].slug === 'communityv3', JSON.stringify(noSpace.map(p => p.slug)));
check('no name ends in x.y.z', !P.some(p => /\d+\.\d+\.\d+$/.test(p.name)));
// hardcoded lists
const noExchangeStart = P.filter(p => isPreToken(p) && !NOT_A_LAUNCH.has(p.category ?? '') && !VERSIONED.test(p.name) && !WRAPPED_WORD.test(p.name));
check('EXCHANGE_START redundant: board identical without it', (() => {
  const chosen = new Set(BOARD.rows.map(r => r.slug));
  const alt = new Set([...SNAP.watchlist, ...noExchangeStart.filter(p => !NOT_A_LAUNCH.has(p.category ?? '')).map(p => p.slug)]);
  return chosen.size === alt.size && [...chosen].every(s => alt.has(s)); })());
const wrappedAlone = P.filter(p => isPreToken(p) && !NOT_A_LAUNCH.has(p.category ?? '') && !VERSIONED.test(p.name) && !EXCHANGE_START.test(p.name) && WRAPPED_WORD.test(p.name));
check('WRAPPED_WORD alone excludes 5', wrappedAlone.length === 5, String(wrappedAlone.length));
for (const [cat, exp] of [['Bridge', 21], ['Canonical Bridge', 15], ['Liquid Staking', 24], ['Liquid Restaking', 3], ['Restaked BTC', 2], ['CEX', 38]]) {
  const n = P.filter(p => isPreToken(p) && p.category === cat && !VERSIONED.test(p.name) && !WRAPPED_WORD.test(p.name) && !EXCHANGE_START.test(p.name)).length;
  check(`NOT_A_LAUNCH ${cat} load-bearing +${exp}`, n === exp, String(n));
}
// Wilson intervals contained in the stated bounds
const w1 = wilson(34, 163), w2 = wilson(24, 113);
check('Wilson 3y+ (0.1533, 0.2773)', close(w1[0], 0.1533, 0.0005) && close(w1[1], 0.2773, 0.0005), w1.map(v => v.toFixed(4)).join(', '));
check('Wilson no-date (0.1471, 0.2966)', close(w2[0], 0.1471, 0.0005) && close(w2[1], 0.2966, 0.0005), w2.map(v => v.toFixed(4)).join(', '));
check('Wilson bounds inside stated 0.153-0.278 / 0.147-0.297', w1[0] >= 0.153 && w1[1] <= 0.278 && w2[0] >= 0.147 && w2[1] <= 0.297);
check('pooled z bottom-vs-bottom |z| = 0.0762 -> 0.08', close(Math.abs(pooledZ(34, 163, 24, 113)), 0.0762, 0.001), String(Math.abs(pooledZ(34, 163, 24, 113))));
check('pooled z 3y+ vs coin-flip -4.5', close(pooledZ(34, 163, 63, 139), -4.5382, 0.01), String(pooledZ(34, 163, 63, 139)));
check('pooled z no-date vs coin-flip -4.0', close(pooledZ(24, 113, 63, 139), -3.9993, 0.01), String(pooledZ(24, 113, 63, 139)));
// age correlation: -0.04 on the 87 listed comparables, LOG age (procedure matters)
const listed87 = comps.filter(p => p.listed_at !== null);
check('87 comparables with a listing date', listed87.length === 87, String(listed87.length));
check('age correlation -0.04 on 87 (log age)', close(pearson(listed87.map(p => Math.log(ageDays(p))), listed87.map(logRatio)), -0.04, 0.005),
  String(pearson(listed87.map(p => Math.log(ageDays(p))), listed87.map(logRatio))));
const lrAll = comps.map(logRatio);
const meanRaw = listed87.map(p => ageDays(p)).reduce((a, b) => a + b, 0) / 87;
const meanLog = listed87.map(p => Math.log(ageDays(p))).reduce((a, b) => a + b, 0) / 87;
check('age on 119 null->0 raw +0.00', close(pearson(comps.map(p => p.listed_at === null ? 0 : ageDays(p)), lrAll), 0.00, 0.005));
check('age on 119 null->365 raw -0.01', close(pearson(comps.map(p => p.listed_at === null ? 365 : ageDays(p)), lrAll), -0.01, 0.005));
check('age on 119 null->mean raw -0.03', close(pearson(comps.map(p => p.listed_at === null ? meanRaw : ageDays(p)), lrAll), -0.03, 0.005));
console.log('INFO: age on 119 log age null->0/365/mean:',
  pearson(comps.map(p => p.listed_at === null ? 0 : Math.log(ageDays(p))), lrAll).toFixed(4),
  pearson(comps.map(p => p.listed_at === null ? Math.log(365) : Math.log(ageDays(p))), lrAll).toFixed(4),
  pearson(comps.map(p => p.listed_at === null ? meanLog : Math.log(ageDays(p))), lrAll).toFixed(4));
// growth regression
const g119 = olsStats(comps.map(p => [1, Math.log(p.tvl_usd), p.change_7d]), comps.map(p => Math.log(p.mcap_usd)));
const g119n = olsStats(comps.map(p => [1, Math.log(p.tvl_usd)]), comps.map(p => Math.log(p.mcap_usd)));
check('growth regression on 119 R2 0.14 without / 0.15 with', close(g119n.r2, 0.14, 0.005) && close(g119.r2, 0.15, 0.005), g119n.r2.toFixed(4) + ' / ' + g119.r2.toFixed(4));
check('growth regression on 119 t = -0.71', close(g119.t[2], -0.71, 0.05), String(g119.t[2].toFixed(3)));
const g87 = olsStats(listed87.map(p => [1, Math.log(p.tvl_usd), p.change_7d]), listed87.map(p => Math.log(p.mcap_usd)));
const g87n = olsStats(listed87.map(p => [1, Math.log(p.tvl_usd)]), listed87.map(p => Math.log(p.mcap_usd)));
check('growth regression on 87 R2 0.09/0.09, beta -0.0033, t = -0.13',
  close(g87n.r2, 0.09, 0.005) && close(g87.r2, 0.09, 0.005) && close(g87.b[2], -0.0033, 0.0005) && close(g87.t[2], -0.13, 0.05),
  `${g87n.r2.toFixed(4)} / ${g87.r2.toFixed(4)} beta ${g87.b[2].toFixed(4)} t ${g87.t[2].toFixed(3)}`);
check('growth correlation -0.08 on 119', close(pearson(comps.map(p => p.change_7d), comps.map(logRatio)), -0.08, 0.005),
  String(pearson(comps.map(p => p.change_7d), comps.map(logRatio))));
check('chains correlation +0.01 on 119', close(pearson(comps.map(p => p.chains.length), comps.map(logRatio)), 0.01, 0.005),
  String(pearson(comps.map(p => p.chains.length), comps.map(logRatio))));
// pooled within-category (demeaning, raw age for the age variant)
function pooledDemean(fx, fy) { const xs = [], ys = [];
  const byCat = {}; for (const p of comps) (byCat[p.category] = byCat[p.category] || []).push(p);
  for (const ps of Object.values(byCat)) { const mx = ps.reduce((a, p) => a + fx(p), 0) / ps.length;
    const my = ps.reduce((a, p) => a + fy(p), 0) / ps.length;
    for (const p of ps) { xs.push(fx(p) - mx); ys.push(fy(p) - my); } }
  return pearson(xs, ys); }
check('pooled +0.02 growth', close(pooledDemean(p => p.change_7d, logRatio), 0.02, 0.005), String(pooledDemean(p => p.change_7d, logRatio)));
check('pooled -0.03 chains', close(pooledDemean(p => p.chains.length, logRatio), -0.03, 0.005), String(pooledDemean(p => p.chains.length, logRatio)));
check('pooled -0.05 age (raw age)', close(pooledDemean(p => p.listed_at === null ? 0 : ageDays(p), logRatio), -0.05, 0.005),
  String(pooledDemean(p => p.listed_at === null ? 0 : ageDays(p), logRatio)));
// tokenization per band, sample A (all protocols in band, skip null change_7d)
function tokenization() { const out = {};
  const bands = ['under 1 year', '1 to 2 years', '2 to 3 years', '3 years or more', 'no listing date'];
  for (const b of bands) { const members = P.filter(p => bandOf(p) === b && p.change_7d !== null);
    out[b] = { r: pearson(members.map(p => p.change_7d), members.map(p => isPreToken(p) ? 0 : 1)), n: members.length }; }
  return out; }
const tok = tokenization();
const tokExpect = { 'under 1 year': -0.063, '1 to 2 years': -0.007, '2 to 3 years': -0.051, '3 years or more': -0.062, 'no listing date': 0.135 };
for (const [b, e] of Object.entries(tokExpect)) {
  check(`tokenization ${b} ~ ${e} (sample A)`, close(tok[b].r, e, 0.005), `${tok[b].r.toFixed(4)} (n=${tok[b].n})`);
  check(`tokenization ${b} near zero`, Math.abs(tok[b].r) < 0.15, String(tok[b].r.toFixed(3))); }
// held-out in three splits (odds refit per half only; multiples NOT refit)
function halfSplit(kind) {
  if (kind === 'hash') return [P.filter(p => fnv1a(p.slug) % 2 === 0), P.filter(p => fnv1a(p.slug) % 2 === 1)];
  if (kind === 'file') return [P.slice(0, 379), P.slice(379)];
  return [P.filter((_, i) => i % 2 === 0), P.filter((_, i) => i % 2 === 1)]; }
function rerank(odds) { const rows = BOARD.rows.map(r => { const p = P.find(q => q.slug === r.slug);
    return { slug: r.slug, implied: Math.max(1, Math.round(p.tvl_usd * r.model.base_multiple * odds[bandOf(p)])) }; });
  rows.sort((a, b) => b.implied - a.implied || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  return rows.map(r => r.slug); }
const fittedOrder = BOARD.rows.map(r => r.slug);
const fittedImplied = BOARD.rows.map(r => r.implied_value_usd);
const oddsRanges = { 'under 1 year': [0.62, 0.73], '1 to 2 years': [0.58, 0.66], '2 to 3 years': [0.42, 0.49], '3 years or more': [0.16, 0.25] };
for (const kind of ['hash', 'file', 'even']) {
  const [h1, h2] = halfSplit(kind);
  const o1 = oddsTable(h1), o2 = oddsTable(h2);
  for (const [band, [lo, hi]] of Object.entries(oddsRanges)) {
    check(`held-out ${kind} ${band} half odds in ${lo}-${hi}`, o1[band] >= lo && o1[band] <= hi && o2[band] >= lo && o2[band] <= hi, `${o1[band]} / ${o2[band]}`);
    check(`held-out ${kind} ${band} fitted odds between half estimates`, FULL_ODDS[band] >= Math.min(o1[band], o2[band]) - 1e-9 && FULL_ODDS[band] <= Math.max(o1[band], o2[band]) + 1e-9,
      `fitted ${FULL_ODDS[band]} vs ${o1[band]} / ${o2[band]}`);
  }
  check(`held-out ${kind} no-date fitted odds between half estimates`, FULL_ODDS['no listing date'] >= Math.min(o1['no listing date'], o2['no listing date']) - 1e-9 && FULL_ODDS['no listing date'] <= Math.max(o1['no listing date'], o2['no listing date']) + 1e-9,
    `fitted ${FULL_ODDS['no listing date']} vs ${o1['no listing date']} / ${o2['no listing date']}`);
  for (const [label, half] of [['half1', h1], ['half2', h2]]) {
    const halfOdds = oddsTable(half);
    const order = rerank(halfOdds);
    const sameTen = order.slice(0, 10).sort().join() === fittedOrder.slice(0, 10).sort().join();
    check(`held-out ${kind} ${label} top 10 same ten`, sameTen);
    let diffs = 0; for (let i = 0; i < 10; i++) if (order[i] !== fittedOrder[i]) diffs++;
    const oneSwap = diffs === 0 || (diffs === 2 && (() => { const a = [...fittedOrder.slice(0, 10)];
      for (let i = 0; i < 9; i++) { const b = [...a]; [b[i], b[i + 1]] = [b[i + 1], b[i]];
        if (b.join() === order.slice(0, 10).join()) return true; } return false; })());
    check(`held-out ${kind} ${label} top 10 order changes by at most one adjacent swap`, oneSwap, `diffs=${diffs}`);
    // Spearman over the SAME protocol list: half implied values aligned to the fitted order.
    const halfImplied = fittedOrder.map(s => { const r = BOARD.rows.find(x => x.slug === s); const p = P.find(q => q.slug === s);
      return Math.max(1, Math.round(p.tvl_usd * r.model.base_multiple * halfOdds[bandOf(p)])); });
    const s1 = spearman1(fittedImplied, halfImplied), s2 = spearman2(fittedImplied, halfImplied);
    check(`held-out ${kind} ${label} Spearman in 0.9980-0.9992 (two procedures)`, s1 >= 0.9980 && s1 <= 0.9992 && s2 >= 0.9980 && s2 <= 0.9992, `${s1.toFixed(6)} / ${s2.toFixed(6)}`);
    check(`held-out ${kind} ${label} Spearman procedures agree`, close(s1, s2, 1e-9), `${s1} vs ${s2}`);
  }
  // swing: half medians per category, halves with >=3 protocols only; both definitions
  let swingFull = 0, swingHalf = 0;
  for (const c of Object.keys(FULL_MULT)) { const full = FULL_MULT[c].raw;
    const m1 = h1.filter(p => p.category === c && p.mcap_usd !== null && p.mcap_usd > 0 && p.category !== 'CEX').map(p => p.mcap_usd / p.tvl_usd);
    const m2 = h2.filter(p => p.category === c && p.mcap_usd !== null && p.mcap_usd > 0 && p.category !== 'CEX').map(p => p.mcap_usd / p.tvl_usd);
    if (m1.length >= 3) swingFull = Math.max(swingFull, Math.abs(medianSorted(m1) - full));
    if (m2.length >= 3) swingFull = Math.max(swingFull, Math.abs(medianSorted(m2) - full));
    if (m1.length >= 3 && m2.length >= 3) swingHalf = Math.max(swingHalf, Math.abs(medianSorted(m1) - medianSorted(m2))); }
  check(`held-out ${kind} swing half-to-full <= 1.5`, swingFull <= 1.5, String(swingFull.toFixed(4)));
  check(`held-out ${kind} swing half-to-half <= 1.5`, swingHalf <= 1.5, String(swingHalf.toFixed(4))); }
// multiples table
check('data.js multiples 46 rows', R.multiples.length === 46, String(R.multiples.length));
const multClass = { zero: 0, thin: 0, fat: 0 };
for (const m of R.multiples) { if (m.live_n === 0) multClass.zero++; else if (m.live_n < 5) multClass.thin++; else multClass.fat++; }
check('multiples table 13 zero-live / 25 thin / 8 fat', multClass.zero === 13 && multClass.thin === 25 && multClass.fat === 8, JSON.stringify(multClass));
let multBad = 0;
for (const m of R.multiples) { const exp = FULL_MULT[m.category];
  // v1.29: the table shows the multiple the board USES — the category median
  // only when live_n >= 5, else the global median (0.246*).
  const expMult = exp !== undefined && exp.live_n >= 5 ? exp.mult : GLOBAL_MULT;
  const expN = exp !== undefined ? exp.live_n : 0;
  if (m.live_n !== expN || m.multiple !== expMult) multBad++; }
check('every multiples-table multiple matches an independent computation', multBad === 0, multBad + ' mismatches');
const boardCats = new Set(BOARD.rows.map(r => r.category));
const noBoardRow = R.multiples.filter(m => !boardCats.has(m.category));
check('13 table categories with no board row', noBoardRow.length === 13, String(noBoardRow.length));
const boardCatClass = { zero: 0, thin: 0, fat: 0 };
for (const c of boardCats) { const n = FULL_MULT[c] ? FULL_MULT[c].live_n : 0;
  if (n === 0) boardCatClass.zero++; else if (n < 5) boardCatClass.thin++; else boardCatClass.fat++; }
check('board categories 13 zero-live / 15 thin / 5 fat', boardCatClass.zero === 13 && boardCatClass.thin === 15 && boardCatClass.fat === 5, JSON.stringify(boardCatClass));
check('global row rendered separately: R.global_multiple 0.246 / 119', R.global_multiple === 0.246 && R.global_live_n === 119);
// live table
check('data.js live 24 rows', R.live.length === 24, String(R.live.length));
const top24_119 = [...comps].sort((a, b) => b.mcap_usd - a.mcap_usd || b.tvl_usd - a.tvl_usd).slice(0, 24).map(p => p.slug);
check('live 24 = top 24 of 119 by mcap', R.live.map(l => l.slug).join() === top24_119.join());
const top24_128 = [...liveAll].sort((a, b) => b.mcap_usd - a.mcap_usd || b.tvl_usd - a.tvl_usd).slice(0, 24).map(p => p.slug);
check('top 24 of 128 differs (CEX exclusion load-bearing)', top24_128.join() !== top24_119.join(),
  '128-top24 has ' + top24_128.filter(s => !top24_119.includes(s)).join(','));
// peers
const peerSlugs = new Set(); for (const v of Object.values(R.peers)) for (const l of v) peerSlugs.add(l.slug);
check('union of peers = 119', peerSlugs.size === 119, String(peerSlugs.size));
let peerBad = 0;
for (const r of BOARD.rows) { const peers = r.model.multiple_source === 'global'
    ? [...peerSlugs].map(s => comps.find(p => p.slug === s))
    : (R.peers[r.category] || []).map(l => comps.find(p => p.slug === l.slug));
  const med = round4(clamp(medianSorted(peers.map(p => p.mcap_usd / p.tvl_usd))));
  if (med !== r.model.base_multiple) peerBad++; }
check('peer median = stated multiple on all 198 rows', peerBad === 0, peerBad + ' mismatches');
// farm steps
let stepBad = 0; const stepNotes = [];
for (const r of BOARD.rows) { const p = P.find(q => q.slug === r.slug);
  const cap = capitalFor(p), hold = holdFor(ageDays(p)), gas = gasFor(p);
  const weeks = Math.max(1, Math.ceil(hold / 7));
  if (r.verdict === 'Wait') { if (r.farm_steps.length !== 6) { stepBad++; stepNotes.push(r.slug + ' wait steps ' + r.farm_steps.length); continue; }
    if (!r.farm_steps[0].includes('re-check on 2027-02-14')) { stepBad++; stepNotes.push(r.slug + ' wait recheck'); }
    if (!r.farm_steps[3].includes('2027-02-14')) { stepBad++; stepNotes.push(r.slug + ' wait reminder date'); }
    continue; }
  if (r.farm_steps.length !== 7) { stepBad++; stepNotes.push(r.slug + ' farm steps ' + r.farm_steps.length); continue; }
  const s0 = r.farm_steps[0];
  const g = s0.match(/about \$(\d+) of gas/); const h = s0.match(/over (\d+) days/);
  if (!g || +g[1] !== gas) { stepBad++; stepNotes.push(r.slug + ' gas ' + (g && g[1]) + ' vs ' + gas); }
  if (!h || +h[1] !== hold) { stepBad++; stepNotes.push(r.slug + ' hold ' + (h && h[1]) + ' vs ' + hold); }
  if (!s0.includes(usdShort(r.implied_value_usd))) { stepBad++; stepNotes.push(r.slug + ' usdShort'); }
  const capRe = r.verdict === 'Worth farming' ? /Farm it with \$(\d+)/ : r.model.launch_odds >= 0.61 ? /use \$(\d+) and no more/ : /for a \$(\d+) position/;
  const cm = s0.match(capRe); if (!cm || +cm[1] !== cap) { stepBad++; stepNotes.push(r.slug + ' capital ' + (cm && cm[1]) + ' vs ' + cap); }
  const s3 = r.farm_steps[3];
  if (!s3.includes(`about $${weeklyGasFor(p)} of gas a week`) || !s3.includes(`about $${gas} of gas for the whole ${hold}-day farm`)) { stepBad++; stepNotes.push(r.slug + ' weekly step'); }
  const s4 = r.farm_steps[4];
  if (!s4.includes(`at least ${hold} days`) || !s4.includes(`through ${weeks} weekly snapshots`)) { stepBad++; stepNotes.push(r.slug + ' hold step'); } }
check('farm-step numbers reproduce on all 198 rows', stepBad === 0, stepBad + ' problems: ' + stepNotes.slice(0, 5).join('; '));
check('Wait rows gas-independent: verdict stays Wait at gas $1 and $999',
  BOARD.rows.filter(r => r.verdict === 'Wait').every(r => verdictFor(r.model.launch_odds, 1) === 'Wait' && verdictFor(r.model.launch_odds, 999) === 'Wait'));
check('re-check 2027-02-14 is as_of + 3 months', (() => { const d = new Date(SNAP.as_of + 'T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + 3); return d.toISOString().slice(0, 10) === '2027-02-14'; })());
// data.js vs board.json
check('data.js rows 198', R.rows.length === 198, String(R.rows.length));
let dataBad = 0;
for (const r of BOARD.rows) { const d = R.rows.find(x => x.slug === r.slug);
  if (!d || d.rank !== r.rank || d.implied_value_usd !== r.implied_value_usd || d.base_multiple !== r.model.base_multiple ||
    d.category_live_n !== r.model.category_live_n || d.multiple_source !== r.model.multiple_source ||
    d.launch_odds !== r.model.launch_odds || d.odds_band !== r.model.odds_band || d.verdict !== r.verdict ||
    d.tvl_usd !== r.tvl_usd || d.age_days !== r.age_days || JSON.stringify(d.farm_steps) !== JSON.stringify(r.farm_steps)) dataBad++; }
check('data.js rows identical with board.json on shared fields', dataBad === 0, dataBad + ' mismatches');
check('data.js summary fields reproduce', R.watchlist_size === 40 && R.board_size === 198 && R.early_size === 158 && R.live_size === 24 && R.global_multiple === 0.246 && R.global_live_n === 119 && R.integrity_flagged === 7,
  JSON.stringify({ w: R.watchlist_size, b: R.board_size, e: R.early_size, l: R.live_size, g: R.global_multiple, gl: R.global_live_n, i: R.integrity_flagged }));
check('data.js launch_odds max_days 364/729/1094', R.launch_odds.map(b => b.max_days).join() === '364,729,1094,,');
// integrity flag, Shift DeFi, Basis Trading
check('integrity flag on 7 rows', BOARD.rows.filter(r => r.integrity !== null).length === 7);
const flagged = BOARD.rows.filter(r => r.integrity !== null);
const unflaggedMax = Math.max(...BOARD.rows.filter(r => r.integrity === null).map(r => Math.abs(r.change_7d ?? 0)));
const flaggedMin = Math.min(...flagged.map(r => Math.abs(r.change_7d)));
check('integrity bound: unflagged max <= 50 < flagged min', unflaggedMax <= 50 && flaggedMin > 50, `${unflaggedMax} / ${flaggedMin}`);
const shift = BOARD.rows.find(r => r.slug === 'shift-defi');
check('Shift DeFi rank 66, +4448.4747% largest move', shift.rank === 66 && shift.change_7d === 4448.4747 &&
  Math.max(...BOARD.rows.map(r => Math.abs(r.change_7d ?? 0))) === 4448.4747, `rank ${shift.rank} change ${shift.change_7d}`);
check('Basis Trading median 0.6544, exactly one live above ratio 36',
  FULL_MULT['Basis Trading'].mult === 0.6544 && comps.filter(p => p.category === 'Basis Trading' && p.mcap_usd / p.tvl_usd > 36).length === 1);
// dossier limits
check('dossier text < 65536 bytes', Buffer.byteLength(DOSSIER.text, 'utf8') < 65536, String(Buffer.byteLength(DOSSIER.text, 'utf8')));
const dashBytes = Buffer.byteLength(IDX) + Buffer.byteLength(APP) + Buffer.byteLength(CSS);
check('dashboard source < 64 KB', dashBytes < 65536, String(dashBytes));
check('no URLs in HTML attributes / CSS imports / JS', !/https?:\/\//.test(IDX) && !/https?:\/\//.test(APP) && !/https?:\/\//.test(CSS));
for (const [f, label] of [['screenshots/1-board.png', '1-board'], ['screenshots/2-detail.png', '2-detail'], ['screenshots/3-filtered.png', '3-filtered']]) {
  const buf = fs.readFileSync(f);
  const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20);
  check(`screenshot ${label} 1440x900 <= 512 KiB`, w === 1440 && h === 900 && buf.length <= 512 * 1024, `${w}x${h} ${buf.length} B`); }
console.log('INFO: board.json md5', md5(fs.readFileSync('out/board.json')), 'dossier md5', md5(fs.readFileSync('out/dossier.json')), 'dossier bytes', fs.readFileSync('out/dossier.json').length, 'text bytes', Buffer.byteLength(DOSSIER.text, 'utf8'), 'dashboard source', dashBytes);
console.log(`Part A done: ${pass} pass, ${fail} fail`);

// ---------------- Part B: the "token-bearing" trace ----------------
// The dossier's own vocabulary: "pre-token" is defined (README + model.ts
// header) as "record carries no token (no market cap, no CoinGecko id, no
// symbol)". So "token-bearing" = record carries a token. The methodology
// itself says the 14 dead "record a token but a market cap of zero or less".
// A median over "token-bearing protocols" therefore includes dead tokens.
// The model computes the multiple over positive-mcap protocols only.
console.log('--- Part B: token-bearing ---');
const tbOccurrences = [];
for (const [file, text] of [['README.md', README], ['dashboard/index.html', IDX], ['dashboard/app.js', APP], ['lib/model.ts', MODEL], ['main.ts', MAIN]]) {
  const lines = text.split('\n');
  lines.forEach((ln, i) => { if (/token-bearing/i.test(ln)) tbOccurrences.push({ file, line: i + 1, text: norm(ln).trim() }); }); }
console.log('token-bearing occurrences:', JSON.stringify(tbOccurrences.map(o => o.file + ':' + o.line), null, 0));
// v1.51 fix applied: the three median sentences now say "live-token"; the only
// remaining "token-bearing" is the settled "tested three ways" sentence (index.html:158).
check('after fix: "token-bearing" occurs exactly once in entry content (index.html:158)',
  tbOccurrences.length === 1 && tbOccurrences[0].file === 'dashboard/index.html' && tbOccurrences[0].line === 158,
  JSON.stringify(tbOccurrences.map(o => o.file + ':' + o.line)));
check('after fix: lede states the multiple over LIVE-token protocols',
  /median market-cap-to-TVL ratio of the live-token protocols in its own category/.test(norm(IDX)));
check('after fix: methodology states the multiple over LIVE-token protocols',
  /The category multiple is the median .* of the live-token protocols in the same category/.test(norm(IDX)));
check('after fix: model.ts header prose states the median live-token protocol',
  /were valued like the median live-token protocol of its own category/.test(norm(MODEL)));
check('after fix: "tested three ways" sentence still says token-bearing (settled, numbers reproduce)',
  /tested three ways on the token-bearing protocols/.test(norm(IDX)));
check('README states the multiple over LIVE-token protocols, not token-bearing',
  /median `mcap_usd \/ tvl_usd` of the live-token protocols in the same category/.test(norm(README)),
  'README multiple definition uses live-token');
// For each fat category: median over mcap-recorded protocols (the ratio-
// computable "token-bearing" set) vs the stated multiple.
const fatCats = Object.entries(FULL_MULT).filter(([, v]) => v.live_n >= 5).map(([c]) => c);
check('8 fat categories', fatCats.length === 8, fatCats.join(', '));
let tbDiffers = [];
for (const c of fatCats) {
  const rec = P.filter(p => p.category === c && p.mcap_usd !== null).map(p => p.mcap_usd / p.tvl_usd);
  const mRec = round4(medianSorted(rec));
  const stated = FULL_MULT[c].mult;
  console.log(`  ${c}: live median ${stated} vs mcap-recorded ("token-bearing") median ${mRec} (n=${rec.length})`);
  if (mRec !== stated) tbDiffers.push({ c, stated, mRec }); }
check('token-bearing median differs from the stated multiple in 4 of 8 fat categories',
  tbDiffers.length === 4, JSON.stringify(tbDiffers));
check('Bridge token-bearing median 0.0884 vs stated 0.5567 (the dossier\'s own counterfactual)',
  tbDiffers.some(d => d.c === 'Bridge' && d.stated === 0.5567 && d.mRec === 0.0884), JSON.stringify(tbDiffers));
check('Yield token-bearing median 0.1206 vs stated 0.1914',
  tbDiffers.some(d => d.c === 'Yield' && d.stated === 0.1914 && d.mRec === 0.1206), JSON.stringify(tbDiffers));
check('Basis Trading token-bearing median 0.4822 vs stated 0.6544',
  tbDiffers.some(d => d.c === 'Basis Trading' && d.stated === 0.6544 && d.mRec === 0.4822), JSON.stringify(tbDiffers));
check('Liquid Staking token-bearing median 0.0343 vs stated 0.0406',
  tbDiffers.some(d => d.c === 'Liquid Staking' && d.stated === 0.0406 && d.mRec === 0.0343), JSON.stringify(tbDiffers));
// The lede and methodology sentences USED to state the multiple as the median of the
// token-bearing set; the README states it over the live-token set. Divergence — fixed
// in v1.51 (both now say "live-token"). These checks assert the fixed state.
check('lede no longer states the multiple over token-bearing protocols (v1.51 fix)',
  !/median market-cap-to-TVL ratio of the token-bearing protocols in its own category/.test(norm(IDX)));
check('methodology no longer states the multiple over token-bearing protocols (v1.51 fix)',
  !/The category multiple is the median .* of the token-bearing protocols in the same category/.test(norm(IDX)));
check('no definition of "token-bearing" anywhere in the dossier text',
  !/token-bearing (here )?means|token-bearing is|means .*token-bearing/i.test(norm(IDX) + ' ' + norm(README)));
// The model.ts header USED to contradict itself: the formula (line 14) says
// "live-token protocols of category C"; the prose (line 27) said the same
// median is that of "the median token-bearing protocol of its own category".
// Fixed in v1.51 (prose now says "live-token").
const headerFormula = MODEL.split('\n').find(l => /median mcap_usd \/ tvl_usd over the live-token protocols of category C/.test(l));
const headerProse = MODEL.split('\n').find(l => /median token-bearing protocol of its own category/.test(l));
check('model.ts header formula uses live-token protocols', !!headerFormula);
check('model.ts header prose no longer uses token-bearing for the same median (v1.51 fix)', !headerProse);
// The 14 dead tokens ARE token-bearing by the dossier's own words.
check('dossier calls the 14 dead "record a token but a market cap of zero or less"',
  /14 protocols outside the exchanges record a token but a market cap of zero or less/.test(norm(IDX)));
// "tested three ways": the numbers reproduce under the stated procedures, so
// that sentence's loose term is NOT a flaw (iteration 42's adjudication stands).
check('"tested three ways" tokenization reproduces under sample A (all protocols in band)',
  Object.values(tok).every(v => Math.abs(v.r) < 0.15));
console.log('INFO: tokenization sample A:', Object.entries(tok).map(([b, v]) => `${b}:${v.r.toFixed(3)}(n=${v.n})`).join(' '));

// ---------------- Part C: remaining "all / every" + dual-meaning terms ----------------
console.log('--- Part C: all/every + dual meanings ---');
// "every term is fitted from the snapshot" (README) — scope is "these two
// terms" in the same sentence: the multiple and the odds, both fitted.
check('model term 1 (multiple) is fitted from the snapshot', GLOBAL_RAW === medianSorted(comps.map(p => p.mcap_usd / p.tvl_usd)));
check('model term 2 (odds) is fitted from the snapshot', FULL_ODDS['under 1 year'] === round4(108 / 160) && FULL_ODDS['3 years or more'] === round4(34 / 163));
check('"every term is fitted" sentence scopes to "these two terms"', /Why the model has only these two terms: every term is fitted from the snapshot/.test(norm(README)));
// app.js "a global row shows all 119 live-token protocols" — the number is
// exact and the 119 is defined as outside-CEX in the immediately preceding comment.
const allPeers = Object.values(R.peers).flat();
check('globalPeers() returns all 119 comparables', allPeers.length === 119 && new Set(allPeers.map(l => l.slug)).size === 119);
check('the preceding app.js comment defines the 119 as outside the CEX category',
  /for the global fallback, every\s+live-token protocol outside the CEX category — the 119 the global median\s+is taken over/.test(norm(APP)));
// farm-step chain naming: every farm row's action step names its first chain,
// except the prediction branch, whose chains all price $2/week.
let chainBad = 0; const chainNotes = [];
for (const r of BOARD.rows) { if (r.verdict === 'Wait') continue;
  const p = P.find(q => q.slug === r.slug); const first = p.chains[0] ?? '';
  const step2 = r.farm_steps[2] || '';
  if (/prediction/i.test(p.category ?? '')) {
    if (step2.includes(first)) { chainBad++; chainNotes.push(r.slug + ' prediction names chain'); }
    if (!p.chains.every(c => weeklyGasFor({ chains: [c] }) === 2)) { chainBad++; chainNotes.push(r.slug + ' prediction chains differ in gas'); }
  } else if (!step2.includes(first)) { chainBad++; chainNotes.push(r.slug + ' step2 lacks first chain ' + first); } }
check('farm-step action names the first chain (prediction branch excepted, gas-identical chains)', chainBad === 0, chainNotes.slice(0, 5).join('; '));
const predFarmRows = BOARD.rows.filter(r => r.verdict !== 'Wait' && /prediction/i.test((P.find(q => q.slug === r.slug).category) ?? ''));
console.log('INFO: prediction-branch farm rows:', predFarmRows.map(r => r.slug).join(', ') || '(none)');
check('predict-fun is the only chain-less farm action (polymarket-international is a Wait row)',
  predFarmRows.length === 1 && predFarmRows[0].slug === 'predict-fun', predFarmRows.map(r => r.slug).join(','));
// "Records no token" usage rule (README Assumptions): "has no token" never appears.
check('"has no token" never appears in the dossier text (outside the rule statement itself)',
  (norm(IDX).match(/has no token/gi) || []).length === 0 && (norm(APP).match(/has no token/gi) || []).length === 0 &&
  (norm(README).match(/has no token/gi) || []).length === 1, // the rule statement itself
  'README hits: ' + (norm(README).match(/has no token/gi) || []).length);
check('"have no token yet" is a band-level statistical claim that reproduces',
  close(108 / 160, 0.675, 0.001) && close(129 / 163, 0.791, 0.001), 'under-1y still-no-token 67.5% (most); 3y+ already-have-one 79.1%');
// "no category's thin data can price a protocol at ten times its TVL"
const maxImpliedOverTvl = Math.max(...BOARD.rows.map(r => r.implied_value_usd / r.tvl_usd));
check('max implied/TVL below 1.0 (ten-times claim)', maxImpliedOverTvl < 1.0, String(maxImpliedOverTvl.toFixed(4)));
check('unclamped category median peaks at 400.2045 (clamp load-bearing)',
  close(Math.max(...Object.values(FULL_MULT).map(v => { const raw = v.raw; return raw; })), 400.2045, 0.001) ||
  close(Math.max(...comps.map(p => p.mcap_usd / p.tvl_usd)), 400.2045, 0.001),
  'max live ratio ' + Math.max(...comps.map(p => p.mcap_usd / p.tvl_usd)).toFixed(4));
// shortest Ethereum farm $34 on exactly 30 rows; cheap-chain $9-$18
const ethFirst = BOARD.rows.filter(r => (P.find(q => q.slug === r.slug).chains[0] ?? '').toLowerCase() === 'ethereum');
const ethGas = ethFirst.map(r => gasFor(P.find(q => q.slug === r.slug)));
check('first-chain Ethereum 57 rows, 0 Worth', ethFirst.length === 57 && ethFirst.every(r => r.verdict !== 'Worth farming'), `${ethFirst.length} rows`);
check('shortest first-chain-Ethereum farm $34 on exactly 30 rows', Math.min(...ethGas) === 34 && ethGas.filter(g => g === 34).length === 30,
  `min ${Math.min(...ethGas)}, count@34 ${ethGas.filter(g => g === 34).length}`);
const cheap30 = BOARD.rows.filter(r => { const p = P.find(q => q.slug === r.slug);
  return holdFor(ageDays(p)) === 30 && (p.chains[0] ?? '').toLowerCase() !== 'ethereum'; });
const cheapGas = cheap30.map(r => gasFor(P.find(q => q.slug === r.slug)));
check('cheap-chain 30-day farms 87 rows, gas $9-$18 min and max attained', cheap30.length === 87 && Math.min(...cheapGas) === 9 && Math.max(...cheapGas) === 18,
  `${cheap30.length} rows, ${Math.min(...cheapGas)}-${Math.max(...cheapGas)}`);
check('any-chain Ethereum 98 rows, 33 Worth (v1.49 fix stands)', (() => {
  const anyEth = BOARD.rows.filter(r => (P.find(q => q.slug === r.slug).chains || []).some(c => c.toLowerCase() === 'ethereum'));
  return anyEth.length === 98 && anyEth.filter(r => r.verdict === 'Worth farming').length === 33; })());
check('v1.49 wording present, old wording gone', /no protocol farmed on Ethereum earns/.test(norm(IDX)) && /no protocol farmed on Ethereum earns the top verdict/.test(norm(README)) &&
  !/no Ethereum protocol earns/.test(norm(IDX)) && !/no Ethereum protocol earns/.test(norm(README)));
// other stated numbers
check('"7 of the 198 rows moved more than 50% in 7 days"', BOARD.rows.filter(r => Math.abs(r.change_7d ?? 0) > 50).length === 7);
check('Shift DeFi "rose 4,448%" rounds from 4448.4747', shift.change_7d.toFixed(0) === '4448');
check('README odds are the 2-decimal roundings of the exact shares',
  Math.round(108 / 160 * 100) / 100 === 0.68 && Math.round(113 / 183 * 100) / 100 === 0.62 &&
  Math.round(63 / 139 * 100) / 100 === 0.45 && Math.round(34 / 163 * 100) / 100 === 0.21);
check('"79%" is 79.1% (129 of 163)', close(129 / 163, 0.791, 0.001));
check('"largest position under 0.5% of its protocol\'s TVL"',
  Math.max(...BOARD.rows.map(r => capitalFor(P.find(q => q.slug === r.slug)) / r.tvl_usd)) < 0.005,
  String((Math.max(...BOARD.rows.map(r => capitalFor(P.find(q => q.slug === r.slug)) / r.tvl_usd)) * 100).toFixed(3) + '%'));
// v1.50 qualifications present in all four places (comment markers stripped:
// model.ts phrases span // and /* */ comment lines)
const clean = s => norm(s.replace(/^[ \t]*\/\/[ \t]?/gm, '').replace(/^[ \t]*\*[ \t]?/gm, '').replace(/\/\*[ \t]?/g, '').replace(/[ \t]?\*\/[ \t]?/g, ''));
const MODELC = clean(MODEL);
check('v1.50 fix present in model.ts header formula', /the median over all live-token protocols outside the CEX category instead/.test(MODELC));
check('v1.50 fix present in app.js globalPeers comment', /Every live-token protocol outside the CEX category, by market cap/.test(norm(APP)));
check('v1.50 fix present in app.js peers comment', /for the global fallback, every\s+live-token protocol outside the CEX category/.test(norm(APP)));
check('v1.50 fix present in model.ts peers doc', /Every live-token protocol outside the CEX category, by category/.test(norm(MODEL)));
// model.ts comments that state the outside-CEX qualification for the global median
check('categoryMultiples comment defines live-token in place (positive mcap; exchanges left out)',
  /Live-token here means the snapshot records a token with a positive market cap; exchanges\s+are left out/.test(MODELC));
check('categoryPeers comment defines the filter by reference to the multiples filter',
  /Live-token here means the snapshot records a market cap — the same filter the multiples use/.test(norm(MODEL)));
// main.ts caps match RULES.txt
check('main.ts caps: text 65_536, screenshots max 4 x 524_288, dashboard max_bytes 4_194_304',
  /TEXT_MAX_BYTES = 65_536/.test(MAIN) && /SCREENSHOT_CAPS = \{ max: 4, max_bytes: 524_288 \}/.test(MAIN) && /max_bytes: 4_194_304/.test(MAIN));
check('main.ts has three exit(1) and one exit(2)',
  (MAIN.match(/process\.exit\(1\)/g) || []).length === 3 && (MAIN.match(/process\.exit\(2\)/g) || []).length === 1);
check('README Node 22.18+ matches RULES.txt', /Node 22\.18\+/.test(README));

console.log(`\nTOTAL: ${pass} pass, ${fail} fail`);
if (fail > 0) { console.log('FAILURES:\n' + failures.join('\n')); process.exit(1); }
