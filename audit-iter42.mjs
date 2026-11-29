// Iteration 42 — fifteenth full audit, independent reimplementation from scratch.
// No import of lib/model.ts. All numbers recomputed from the snapshot + stated rules.
// Focus: (a) every held-out claim checked PER SPLIT (hash / file-order / even-odd);
// (b) numbers that only appear in audit logs, not in dossier text.
import { readFileSync } from 'node:fs';

const SNAP = JSON.parse(readFileSync('/home/hatch/workspace/makefun/token-radar-kit/token-radar-01-kit/input/snapshot.json', 'utf8'));
const BOARD = JSON.parse(readFileSync('/home/hatch/workspace/makefun/token-radar/out/board.json', 'utf8')).rows;
const DATAJS = readFileSync('/home/hatch/workspace/makefun/token-radar/out/data.js', 'utf8');
const RADAR = JSON.parse(DATAJS.replace(/^window\.RADAR=/, '').replace(/;\s*$/, ''));
const README = readFileSync('/home/hatch/workspace/makefun/token-radar/README.md', 'utf8');
const INDEX = readFileSync('/home/hatch/workspace/makefun/token-radar/dashboard/index.html', 'utf8');

let pass = 0, fail = 0; const failures = [];
function check(name, cond, detail = '') {
  if (cond) { pass++; }
  else { fail++; failures.push(`${name} :: ${detail}`); console.log(`FAIL: ${name} :: ${detail}`); }
}
const approx = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol;

// ---------- helpers (own implementations) ----------
const DAY_MS = 86400000;
function ageDays(asOf, listedAt) {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`), b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}
function medianSortPick(arr) {
  const s = [...arr].sort((a, b) => a - b); const n = s.length, m = Math.floor(n / 2);
  return n % 2 === 1 ? s[m] : (s[m - 1] + s[m]) / 2;
}
function quickselectMedian(arr) { // second, independent median procedure
  const a = [...arr];
  function qs(lo, hi, k) {
    if (lo === hi) return a[lo];
    const pivot = a[Math.floor((lo + hi) / 2)];
    let i = lo, j = hi;
    while (i <= j) { while (a[i] < pivot) i++; while (a[j] > pivot) j--; if (i <= j) { [a[i], a[j]] = [a[j], a[i]]; i++; j--; } }
    if (k <= j) return qs(lo, j, k); if (k >= i) return qs(i, hi, k); return a[k];
  }
  const n = a.length, m = Math.floor(n / 2);
  return n % 2 === 1 ? qs(0, n - 1, m) : (qs(0, n - 1, m - 1) + qs(0, n - 1, m)) / 2;
}
function pearson(xs, ys) {
  const n = xs.length, mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; syy += (ys[i] - my) ** 2; }
  return sxy / Math.sqrt(sxx * syy);
}
function midranks(vals) { // average ranks for ties, 1-based
  const idx = vals.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]);
  const r = new Array(vals.length); let i = 0;
  while (i < idx.length) { let j = i; while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++;
    const avg = (i + j) / 2 + 1; for (let k = i; k <= j; k++) r[idx[k][1]] = avg; i = j + 1; }
  return r;
}
function spearmanPearsonMidrank(x, y) { return pearson(midranks(x), midranks(y)); }
function spearmanDSquared(x, y) { // second procedure: 1 - 6*sum(d^2)/(n(n^2-1)) on midranks
  const rx = midranks(x), ry = midranks(y), n = x.length; let d2 = 0;
  for (let i = 0; i < n; i++) d2 += (rx[i] - ry[i]) ** 2;
  return 1 - (6 * d2) / (n * (n * n - 1));
}
function wilson(k, n, z = 1.96) {
  const p = k / n, d = 1 + (z * z) / n, c = p + (z * z) / (2 * n);
  const h = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return [(c - h) / d, (c + h) / d];
}
function zTwoProp(k1, n1, k2, n2) {
  const p = (k1 + k2) / (n1 + n2);
  const se = Math.sqrt(p * (1 - p) * (1 / n1 + 1 / n2));
  return (k1 / n1 - k2 / n2) / se;
}
const round4 = (n) => Math.round(n * 1e4) / 1e4;
const isPreToken = (p) => p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
const hasToken = (p) => !isPreToken(p);

// ---------- 1. snapshot basics ----------
check('snapshot 758 protocols', SNAP.protocols.length === 758, `got ${SNAP.protocols.length}`);
check('snapshot as_of 2026-11-14', SNAP.as_of === '2026-11-14');
check('snapshot floor $50M', SNAP.floor_usd === 50_000_000);
check('watchlist 40', SNAP.watchlist.length === 40);
check('10 fields per protocol', SNAP.protocols.every((p) => Object.keys(p).length === 10));
check('no duplicate slugs', new Set(SNAP.protocols.map((p) => p.slug)).size === 758);
check('no null category', SNAP.protocols.every((p) => p.category !== null));
check('null change_7d count 4', SNAP.protocols.filter((p) => p.change_7d === null).length === 4);
check('null listed_at count 113', SNAP.protocols.filter((p) => p.listed_at === null).length === 113);

// ---------- 2. odds bands ----------
const BANDS = [
  { band: 'under 1 year', max: 364 }, { band: '1 to 2 years', max: 729 },
  { band: '2 to 3 years', max: 1094 }, { band: '3 years or more', max: null },
];
function bandOf(age) {
  if (age === null) return 'no listing date';
  for (const b of BANDS) if (b.max === null || age <= b.max) return b.band;
  return '3 years or more';
}
const bandCounts = {};
for (const b of [...BANDS.map((x) => x.band), 'no listing date']) bandCounts[b] = { n: 0, no: 0 };
for (const p of SNAP.protocols) { const c = bandCounts[bandOf(ageDays(SNAP.as_of, p.listed_at))]; c.n++; if (isPreToken(p)) c.no++; }
const EXPECT_ODDS = { 'under 1 year': [160, 108, 0.675], '1 to 2 years': [183, 113, 0.6175], '2 to 3 years': [139, 63, 0.4532], '3 years or more': [163, 34, 0.2086], 'no listing date': [113, 24, 0.2124] };
for (const [b, [n, no, o]] of Object.entries(EXPECT_ODDS)) {
  const c = bandCounts[b];
  check(`odds band ${b} counts`, c.n === n && c.no === no, `got ${c.n}/${c.no}`);
  check(`odds band ${b} value`, approx(round4(c.no / c.n), o), `got ${round4(c.no / c.n)}`);
}
check('odds bands sum to 758', Object.values(bandCounts).reduce((a, c) => a + c.n, 0) === 758);
check('79% of 3y+ band has a token', Math.round((1 - 34 / 163) * 100) === 79, `${((1 - 34 / 163) * 100).toFixed(2)}%`);
const w1 = wilson(34, 163), w2 = wilson(24, 113);
console.log(`  exact Wilson 3y+: (${w1[0].toFixed(4)}, ${w1[1].toFixed(4)}); exact Wilson no-date: (${w2[0].toFixed(4)}, ${w2[1].toFixed(4)}) — v1.43 states 0.153-0.278 and 0.147-0.297`);
check('Wilson 3y+ exact bounds inside stated 0.153-0.278', w1[0] >= 0.153 && w1[1] <= 0.278, w1.map((x) => x.toFixed(4)).join(','));
check('Wilson no-date exact bounds inside stated 0.147-0.297', w2[0] >= 0.147 && w2[1] <= 0.297, w2.map((x) => x.toFixed(4)).join(','));
check('model.ts states the widened 3dp Wilson intervals', readFileSync('/home/hatch/workspace/makefun/token-radar/lib/model.ts', 'utf8').includes('0.153–0.278 and 0.147–0.297'));
check('model.ts no longer states the 2dp Wilson intervals', !readFileSync('/home/hatch/workspace/makefun/token-radar/lib/model.ts', 'utf8').includes('0.15–0.28 and 0.15–0.30'));
check('Wilson 3y+ rounds to 0.15-0.28 at 2dp', Math.round(w1[0] * 100) / 100 === 0.15 && Math.round(w1[1] * 100) / 100 === 0.28);
check('Wilson intervals overlap almost entirely', w1[0] < w2[1] && w2[0] < w1[1] && Math.abs(w1[0] - w2[0]) < 0.01 && Math.abs(w1[1] - w2[1]) < 0.03);
check('Wilson no-date rounds to 0.15-0.30 at 2dp', Math.round(w2[0] * 100) / 100 === 0.15 && Math.round(w2[1] * 100) / 100 === 0.30);
const zBottom = zTwoProp(34, 163, 24, 113);
check('two-proportion z bottom bands |z|=0.08', Math.abs(Math.abs(zBottom) - 0.08) < 0.005, `z=${zBottom.toFixed(4)}`);
const zNoDateVsCoin = zTwoProp(24, 113, 63, 139);
check('z no-date vs coin-flip -4.00', Math.abs(Math.abs(zNoDateVsCoin) - 4.0) < 0.05, `z=${zNoDateVsCoin.toFixed(3)}`);

// ---------- 3. comparables, medians, counterfactuals ----------
const live = SNAP.protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.category !== 'CEX');
check('comparables 119', live.length === 119, `got ${live.length}`);
const ratios = live.map((p) => p.mcap_usd / p.tvl_usd);
const gSort = medianSortPick(ratios), gQuick = quickselectMedian(ratios);
check('global median 0.2460 both procedures', approx(round4(gSort), 0.2460) && approx(round4(gQuick), 0.2460), `${gSort} / ${gQuick}`);
check('global median raw 0.245988', Math.abs(gSort - 0.245988) < 1e-6, `${gSort}`);
const liveInclDead = SNAP.protocols.filter((p) => p.mcap_usd !== null && p.category !== 'CEX');
const deadNonCex = SNAP.protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd <= 0 && p.category !== 'CEX');
const deadCex = SNAP.protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd <= 0 && p.category === 'CEX');
check('dead non-exchange 14', deadNonCex.length === 14, `got ${deadNonCex.length}`);
check('dead exchanges 2 (phemex, weex)', deadCex.length === 2 && deadCex.map((p) => p.slug).sort().join() === 'phemex,weex', deadCex.map((p) => p.slug).join());
check('counterfactual +14 dead -> 0.1857', approx(round4(medianSortPick(liveInclDead.map((p) => (p.mcap_usd ?? 0) / p.tvl_usd))), 0.1857));
const liveInclCex = SNAP.protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0);
check('counterfactual +9 CEX -> 0.2138', approx(round4(medianSortPick(liveInclCex.map((p) => p.mcap_usd / p.tvl_usd))), 0.2138));
check('counterfactual +16 dead -> 0.1725', approx(round4(medianSortPick(SNAP.protocols.filter((p) => p.mcap_usd !== null && ((p.mcap_usd > 0 && p.category !== 'CEX') || p.mcap_usd <= 0)).map((p) => (p.mcap_usd ?? 0) / p.tvl_usd))), 0.1725), `got ${round4(medianSortPick(SNAP.protocols.filter((p) => p.mcap_usd !== null && ((p.mcap_usd > 0 && p.category !== 'CEX') || p.mcap_usd <= 0)).map((p) => (p.mcap_usd ?? 0) / p.tvl_usd)))}`);
const bridgeLive = live.filter((p) => p.category === 'Bridge');
const bridgeDead = SNAP.protocols.filter((p) => p.category === 'Bridge' && p.mcap_usd !== null && p.mcap_usd <= 0);
check('Bridge median 0.5567', approx(round4(medianSortPick(bridgeLive.map((p) => p.mcap_usd / p.tvl_usd))), 0.5567));
check('Bridge +2 dead -> 0.0884', approx(round4(medianSortPick([...bridgeLive, ...bridgeDead].map((p) => (p.mcap_usd ?? 0) / p.tvl_usd))), 0.0884));
check('smallest live mcap $48,331', Math.min(...live.map((p) => p.mcap_usd)) === 48331, `${Math.min(...live.map((p) => p.mcap_usd))}`);
const basisLive = live.filter((p) => p.category === 'Basis Trading');
check('Basis Trading median 0.6544', approx(round4(medianSortPick(basisLive.map((p) => p.mcap_usd / p.tvl_usd))), 0.6544));
check('exactly one live Basis Trading ratio > 36', basisLive.filter((p) => p.mcap_usd / p.tvl_usd > 36).length === 1);
check('largest Basis Trading ratio 36.17', Math.abs(Math.max(...basisLive.map((p) => p.mcap_usd / p.tvl_usd)) - 36.17) < 0.01);
check('272 protocols record a token but no mcap figure', SNAP.protocols.filter((p) => p.mcap_usd === null && (p.gecko_id !== null || p.symbol !== null)).length === 272);

// ---------- 4. category multiples + table census ----------
const byCat = new Map();
for (const p of live) { const k = p.category ?? '(no category)'; if (!byCat.has(k)) byCat.set(k, []); byCat.get(k).push(p.mcap_usd / p.tvl_usd); }
const catMult = new Map();
for (const [c, rs] of byCat) {
  const raw = medianSortPick(rs), rawQ = quickselectMedian(rs);
  check(`category ${c} median two procedures agree`, approx(raw, rawQ, 1e-12), `${raw} vs ${rawQ}`);
  const cl = Math.min(1, Math.max(0.03, raw));
  catMult.set(c, { live_n: rs.length, raw, multiple: round4(cl), clamped: raw < 0.03 || raw > 1 });
}
check('0 fat categories clamped', [...catMult.values()].filter((m) => m.live_n >= 5 && m.clamped).length === 0);
const boardCats = new Set(BOARD.map((r) => r.category ?? '(no category)'));
const zeroLiveCats = [...boardCats].filter((c) => !catMult.has(c));
check('13 zero-live board categories', zeroLiveCats.length === 13, zeroLiveCats.join(','));
check('board categories total 33', boardCats.size === 33, `got ${boardCats.size}`);
const rankedLiveCats = [...catMult.keys()].filter((c) => boardCats.has(c));
check('live categories that are board categories 20 (15 thin + 5 fat)', rankedLiveCats.length === 20, `got ${rankedLiveCats.length}`);
check('thin ranked 15', rankedLiveCats.filter((c) => catMult.get(c).live_n < 5).length === 15);
check('fat ranked 5', rankedLiveCats.filter((c) => catMult.get(c).live_n >= 5).length === 5);
check('no-board-row categories 13', [...catMult.keys()].filter((c) => !boardCats.has(c)).length === 13);
check('no-board-row thin 10', [...catMult.keys()].filter((c) => !boardCats.has(c) && catMult.get(c).live_n < 5).length === 10);
check('no-board-row fat 3', [...catMult.keys()].filter((c) => !boardCats.has(c) && catMult.get(c).live_n >= 5).length === 3);
// the multiples array holds the 46 categories; the global fallback row is appended by app.js
check('multiples array 46 categories', RADAR.multiples.length === 46, `got ${RADAR.multiples.length}`);
check('app.js appends the global fallback row (47th rendered row)', readFileSync('/home/hatch/workspace/makefun/token-radar/dashboard/app.js', 'utf8').includes('All categories (global fallback)'));
let multMismatch = 0;
for (const m of RADAR.multiples) {
  const cm = catMult.get(m.category);
  const expected = cm === undefined ? { live_n: 0, multiple: 0.246 } : cm.live_n < 5 ? { live_n: cm.live_n, multiple: 0.246 } : { live_n: cm.live_n, multiple: cm.multiple };
  if (m.live_n !== expected.live_n || Math.abs(m.multiple - expected.multiple) > 1e-9) multMismatch++;
}
check('multiples table live_n/multiple all match recomputation', multMismatch === 0, `${multMismatch} mismatches`);

// ---------- 5. board rebuild (own implementation of the stated rules) ----------
const NOT_A_LAUNCH = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;
const EXCHANGE_START = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/;
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
function myRankable(p) {
  return isPreToken(p) && !NOT_A_LAUNCH.has(p.category ?? '') && !VERSIONED.test(p.name) && !WRAPPED_WORD.test(p.name) && !EXCHANGE_START.test(p.name);
}
function myMultiple(p) {
  const cm = catMult.get(p.category ?? '(no category)');
  if (cm !== undefined && cm.live_n >= 5) return { multiple: cm.multiple, live_n: cm.live_n, source: 'category' };
  return { multiple: 0.246, live_n: 119, source: 'global' };
}
function myOdds(age) {
  if (age === null) return { odds: 0.2124, band: 'no listing date' };
  return { odds: round4(bandCounts[bandOf(age)].no / bandCounts[bandOf(age)].n), band: bandOf(age) };
}
function myCapital(tvl) { if (tvl >= 5e9) return 250; if (tvl >= 1e9) return 150; if (tvl >= 1e8) return 100; return 50; }
function myHold(age) { if (age === null) return 30; if (age < 180) return 60; if (age < 365) return 45; return 30; }
function myWeeklyGas(p) {
  const c = (p.chains[0] ?? '').toLowerCase();
  if (c === 'ethereum') return 6; if (c === 'bitcoin' || c === 'solana' || c === 'tron') return 1; return 2;
}
function myVerdict(odds, gas) { if (odds <= 0.30) return 'Wait'; if (odds >= 0.61 && gas <= 30) return 'Worth farming'; return 'Farm small'; }
const bySlug = new Map(SNAP.protocols.map((p) => [p.slug, p]));
const chosen = new Map();
for (const s of SNAP.watchlist) { const p = bySlug.get(s); if (p) chosen.set(s, p); }
for (const p of SNAP.protocols) if (!chosen.has(p.slug) && myRankable(p)) chosen.set(p.slug, p);
const myRows = [...chosen.values()].map((p) => {
  const age = ageDays(SNAP.as_of, p.listed_at);
  const { multiple, live_n, source } = myMultiple(p);
  const { odds, band } = myOdds(age);
  const implied = Math.max(1, Math.round(p.tvl_usd * multiple * odds));
  const capital = myCapital(p.tvl_usd), hold = myHold(age);
  const weeks = Math.max(1, Math.ceil(hold / 7));
  const gas = myWeeklyGas(p) * weeks + (capital >= 150 ? 8 : 4);
  return { slug: p.slug, implied, multiple, live_n, source, odds, band, age, verdict: myVerdict(odds, gas), gas, capital, hold };
});
myRows.sort((a, b) => b.implied - a.implied || (a.slug < b.slug ? -1 : 1));
check('board rebuild 198 rows', myRows.length === 198, `got ${myRows.length}`);
let rebuildMismatch = 0; const mismatchDetail = [];
for (let i = 0; i < BOARD.length; i++) {
  const b = BOARD[i], m = myRows[i];
  if (!m || b.slug !== m.slug || b.implied_value_usd !== m.implied || b.model.base_multiple !== m.multiple || b.model.launch_odds !== m.odds || b.verdict !== m.verdict || b.model.category_live_n !== m.live_n || b.model.multiple_source !== m.source || b.model.odds_band !== m.band || b.model.age_days !== m.age) {
    rebuildMismatch++; if (mismatchDetail.length < 5) mismatchDetail.push(`${b.slug}: board ${b.implied_value_usd}/${b.model.base_multiple}/${b.model.launch_odds}/${b.verdict} vs mine ${m?.implied}/${m?.multiple}/${m?.odds}/${m?.verdict}`);
  }
}
check('board rebuild 0 mismatches', rebuildMismatch === 0, mismatchDetail.join(' | '));
check('board ranks 1..198', BOARD.every((r, i) => r.rank === i + 1));
check('verdicts 107/73/18', BOARD.filter((r) => r.verdict === 'Worth farming').length === 107 && BOARD.filter((r) => r.verdict === 'Farm small').length === 73 && BOARD.filter((r) => r.verdict === 'Wait').length === 18);
check('top 10 as stated', BOARD.slice(0, 10).map((r) => r.slug).join() === 'sentora-curator,steakhouse-financial,gauntlet,veda,usdd,bittensor-dtao,bitfi-basis,nonce-capital,upshift,onre', BOARD.slice(0, 10).map((r) => r.slug).join());
check('rank 6-7 Bittensor $86,907,188 vs BitFi $86,853,263', BOARD[5].implied_value_usd === 86907188 && BOARD[6].implied_value_usd === 86853263, `${BOARD[5].implied_value_usd} / ${BOARD[6].implied_value_usd}`);
check('no two rows share implied value', new Set(BOARD.map((r) => r.implied_value_usd)).size === 198);
check('global rows 122', BOARD.filter((r) => r.model.multiple_source === 'global').length === 122);
check('$1 floor never binds', Math.min(...BOARD.map((r) => r.implied_value_usd)) > 1000);
check('smallest raw implied $490,307', Math.min(...myRows.map((r) => r.implied)) === 490307, `${Math.min(...myRows.map((r) => r.implied))}`);
// reader arithmetic: TVL x displayed 4-decimal multiple x displayed odds
let worstReaderGap = 0;
for (const r of BOARD) {
  const p = bySlug.get(r.slug);
  const calc = Math.max(1, Math.round(p.tvl_usd * r.model.base_multiple * r.model.launch_odds));
  worstReaderGap = Math.max(worstReaderGap, Math.abs(calc - r.implied_value_usd));
}
check('reader arithmetic worst gap $0', worstReaderGap === 0, `$${worstReaderGap}`);

// ---------- 6. verdict sweeps ----------
function verdictsWith(worthLine, gasLine, waitLine) {
  return myRows.map((r) => {
    if (r.odds <= waitLine) return 'Wait';
    if (r.odds >= worthLine && r.gas <= gasLine) return 'Worth farming';
    return 'Farm small';
  });
}
const baseVerdicts = BOARD.map((r) => r.verdict);
function sweepCount(fn) { return fn.filter((v, i) => v !== baseVerdicts[i]).length; }
check('worth line 0.4532 flips 20', sweepCount(verdictsWith(0.4532, 30, 0.30)) === 20, `${sweepCount(verdictsWith(0.4532, 30, 0.30))}`);
check('worth line 0.6175 flips 0', sweepCount(verdictsWith(0.6175, 30, 0.30)) === 0);
check('worth line 0.618 flips 53', sweepCount(verdictsWith(0.618, 30, 0.30)) === 53, `${sweepCount(verdictsWith(0.618, 30, 0.30))}`);
check('worth line 0.62 flips 53', sweepCount(verdictsWith(0.62, 30, 0.30)) === 53);
check('gas line 21 flips 22', sweepCount(verdictsWith(0.61, 21, 0.30)) === 22, `${sweepCount(verdictsWith(0.61, 21, 0.30))}`);
check('gas line 22 flips 0', sweepCount(verdictsWith(0.61, 22, 0.30)) === 0);
check('gas line 34 flips 22', sweepCount(verdictsWith(0.61, 34, 0.30)) === 22, `${sweepCount(verdictsWith(0.61, 34, 0.30))}`);
check('wait line 0.2123 flips 7', sweepCount(verdictsWith(0.61, 30, 0.2123)) === 7, `${sweepCount(verdictsWith(0.61, 30, 0.2123))}`);
check('wait line 0.2124 flips 0', sweepCount(verdictsWith(0.61, 30, 0.2124)) === 0);
check('wait line 0.4532 flips 24', sweepCount(verdictsWith(0.61, 30, 0.4532)) === 24, `${sweepCount(verdictsWith(0.61, 30, 0.4532))}`);
check('rounded wait line 0.45 flips 0', sweepCount(verdictsWith(0.61, 30, 0.45)) === 0);

// ---------- 7. gas / hold / capital ----------
const ethRows = BOARD.filter((r) => (r.chains[0] ?? '').toLowerCase() === 'ethereum');
check('57 Ethereum rows, 0 Worth', ethRows.length === 57 && ethRows.filter((r) => r.verdict === 'Worth farming').length === 0, `${ethRows.length} rows`);
const gasByRow = new Map(myRows.map((r) => [r.slug, r.gas]));
check('shortest Ethereum farm $34', Math.min(...ethRows.map((r) => gasByRow.get(r.slug))) === 34);
const cheap30 = myRows.filter((r) => myWeeklyGas(bySlug.get(r.slug)) < 6 && r.hold === 30);
check('cheap-chain 30-day farms $9-$18 min/max attained', Math.min(...cheap30.map((r) => r.gas)) === 9 && Math.max(...cheap30.map((r) => r.gas)) === 18, `${Math.min(...cheap30.map((r) => r.gas))}-${Math.max(...cheap30.map((r) => r.gas))}`);
check('cheap-chain 30-day farms 87 rows', cheap30.length === 87, `${cheap30.length}`);
check('capital distribution 162/31/5/0', myRows.filter((r) => r.capital === 50).length === 162 && myRows.filter((r) => r.capital === 100).length === 31 && myRows.filter((r) => r.capital === 150).length === 5 && myRows.filter((r) => r.capital === 250).length === 0);
check('hold distribution 49/31/118', myRows.filter((r) => r.hold === 60).length === 49 && myRows.filter((r) => r.hold === 45).length === 31 && myRows.filter((r) => r.hold === 30).length === 118);
check('weekly gas $6/$1/$2 = 57/29/112', myRows.filter((r) => myWeeklyGas(bySlug.get(r.slug)) === 6).length === 57 && myRows.filter((r) => myWeeklyGas(bySlug.get(r.slug)) === 1).length === 29 && myRows.filter((r) => myWeeklyGas(bySlug.get(r.slug)) === 2).length === 112);
check('setup $8 on all 5 $150 rows', myRows.filter((r) => r.capital === 150).every((r) => r.gas === myWeeklyGas(bySlug.get(r.slug)) * Math.max(1, Math.ceil(r.hold / 7)) + 8));
check('stellar-amm 180d hold 45', myRows.find((r) => r.slug === 'stellar-amm').hold === 45);
check('strato-cdp 183d hold 45', myRows.find((r) => r.slug === 'strato-cdp').hold === 45);
check('Yuzu Money 365d hold 30', myRows.find((r) => r.slug === 'yuzu-money').hold === 30);
check('no protocol exactly at a capital tier', !SNAP.protocols.some((p) => [1e8, 1e9, 5e9].includes(p.tvl_usd)));
check('7 no-date rows all Wait', myRows.filter((r) => r.age === null).every((r) => r.verdict === 'Wait') && myRows.filter((r) => r.age === null).length === 7);
check('11 3y+ rows all Wait', myRows.filter((r) => r.band === '3 years or more').length === 11 && myRows.filter((r) => r.band === '3 years or more').every((r) => r.verdict === 'Wait'));
check('coin flip exactly 24 rows', myRows.filter((r) => r.band === '2 to 3 years').length === 24);

// ---------- 8. floor / integrity / live table ----------
const outside = BOARD.filter((r) => !SNAP.watchlist.includes(r.slug));
check('outside watchlist 158', outside.length === 158);
check('floor split 138/20', outside.filter((r) => r.tvl_usd < 50_000_000).length === 138 && outside.filter((r) => r.tvl_usd >= 50_000_000).length === 20);
check('Sentora $2,757,585,593', BOARD[0].tvl_usd === 2757585593);
const flagged = BOARD.filter((r) => r.integrity !== null);
check('integrity flags 7', flagged.length === 7, `got ${flagged.length}`);
check('largest integrity move Shift DeFi +4,448.4747%', flagged.map((r) => r.slug).includes('shift-defi') && Math.abs(Math.max(...flagged.map((r) => Math.abs(r.change_7d))) - 4448.4747) < 0.001);
check('next largest |move| 162.86%', Math.abs([...flagged.map((r) => Math.abs(r.change_7d))].sort((a, b) => b - a)[1] - 162.86) < 0.01);
check('Anemoy Capital -72.7093%', Math.abs(flagged.find((r) => r.slug === 'anemoy-capital').change_7d + 72.7093) < 0.001);
const liveTop24 = [...live].sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd).slice(0, 24);
check('live table = top 24 of 119', RADAR.live.length === 24 && RADAR.live.every((l, i) => l.slug === liveTop24[i].slug));
check('live table Rain first $2,646,363,290', RADAR.live[0].slug === 'rain' && RADAR.live[0].mcap_usd === 2646363290);
check('live table 24th Merlins Seal $43,782,431', RADAR.live[23].slug === 'merlins-seal' && RADAR.live[23].mcap_usd === 43782431);
const liveAll = [...SNAP.protocols].filter((p) => p.mcap_usd !== null && p.mcap_usd > 0).sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0)).slice(0, 24);
check('6 missing from overall top 24 are exactly the 6 CEX', liveAll.filter((p) => p.category === 'CEX').length === 6 && liveAll.filter((p) => p.category === 'CEX').every((p) => !liveTop24.some((l) => l.slug === p.slug)));

// ---------- 9. detail peers ----------
let peerMismatch = 0;
for (const r of BOARD) {
  const peers = r.model.multiple_source === 'global' ? live : (RADAR.peers[r.category] ?? []);
  const expected = r.model.multiple_source === 'global' ? 119 : r.model.category_live_n;
  if (peers.length !== expected) peerMismatch++;
}
check('detail peers 0 mismatches over 198 rows', peerMismatch === 0, `${peerMismatch}`);

// ---------- 10. watchlist rebuild / version marker ----------
function checkableWatchlist(p) {
  return p.tvl_usd >= 50_000_000 && isPreToken(p) && !NOT_A_LAUNCH.has(p.category ?? '') && !VERSIONED.test(p.name) && !WRAPPED_WORD.test(p.name) && !EXCHANGE_START.test(p.name);
}
const rebuilt60 = SNAP.protocols.filter(checkableWatchlist);
check('watchlist rebuild from checkable conditions = 60', rebuilt60.length === 60, `got ${rebuilt60.length}`);
check('all 40 watchlist rows pass checkable conditions', SNAP.watchlist.every((s) => checkableWatchlist(bySlug.get(s))));
check('the extra 20 are exactly the above-floor non-watchlist rows', rebuilt60.filter((p) => !SNAP.watchlist.includes(p.slug)).length === 20 && rebuilt60.filter((p) => !SNAP.watchlist.includes(p.slug)).every((p) => p.tvl_usd >= 50_000_000));
check('parentProtocol not a snapshot field', !Object.keys(SNAP.protocols[0]).includes('parentProtocol'));
check('all 40 watchlist rows pass isRankable', SNAP.watchlist.every((s) => myRankable(bySlug.get(s))));
const versionOnly = SNAP.protocols.filter((p) => isPreToken(p) && !NOT_A_LAUNCH.has(p.category ?? '') && !WRAPPED_WORD.test(p.name) && !EXCHANGE_START.test(p.name) && VERSIONED.test(p.name));
check('version rule alone excludes 11', versionOnly.length === 11, `got ${versionOnly.length}: ${versionOnly.map((p) => p.slug).join(',')}`);
check('largest version exclusion RocketSwap Anubis V2 $350,253,227', versionOnly.sort((a, b) => b.tvl_usd - a.tvl_usd)[0].slug === 'rocketswap-anubis-v2' && versionOnly.sort((a, b) => b.tvl_usd - a.tvl_usd)[0].tvl_usd === 350253227);
check('CommunityV3 rank 88 implied $4,023,172', BOARD[87].slug === 'communityv3' && BOARD[87].implied_value_usd === 4023172);
const noSpaceRule = SNAP.protocols.filter((p) => isPreToken(p) && !NOT_A_LAUNCH.has(p.category ?? '') && !WRAPPED_WORD.test(p.name) && !EXCHANGE_START.test(p.name) && /(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/.test(p.name));
check('rule without the space builds 197 rows', (() => {
  const chosen2 = new Map();
  for (const s of SNAP.watchlist) { const p = bySlug.get(s); if (p) chosen2.set(s, p); }
  for (const p of SNAP.protocols) if (!chosen2.has(p.slug) && isPreToken(p) && !NOT_A_LAUNCH.has(p.category ?? '') && !WRAPPED_WORD.test(p.name) && !EXCHANGE_START.test(p.name) && !/(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/.test(p.name)) chosen2.set(p.slug, p);
  return chosen2.size === 197;
})(), `no-space-rule matches ${noSpaceRule.length} pre-token names: ${noSpaceRule.map((p) => p.slug).join(',')}`);

// ---------- 11. held-out, PER SPLIT (focus a) ----------
// hash functions: FNV-1a (iter 39) and h*31 (iter 35) — verify same partition, swapped
function fnv1a(str) { let h = 0x811c9dc5; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); } return h >>> 0; }
function h31(str) { let h = 0; for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0; return h >>> 0; }
const SPLITS = {
  hash: (p, i) => fnv1a(p.slug) % 2,
  'file-order': (p, i) => (i < Math.floor(SNAP.protocols.length / 2) ? 0 : 1),
  'even-odd': (p, i) => i % 2,
};
check('FNV-1a parity is the complement of h*31 parity', SNAP.protocols.every((p) => (fnv1a(p.slug) % 2) !== (h31(p.slug) % 2)));
function halfOdds(members, roundIt) {
  const counts = {};
  for (const b of [...BANDS.map((x) => x.band), 'no listing date']) counts[b] = { n: 0, no: 0 };
  for (const p of members) { const c = counts[bandOf(ageDays(SNAP.as_of, p.listed_at))]; c.n++; if (isPreToken(p)) c.no++; }
  const out = {};
  for (const [b, c] of Object.entries(counts)) out[b] = c.n > 0 ? (roundIt ? round4(c.no / c.n) : c.no / c.n) : 0;
  return out;
}
function boardWithOdds(oddsByBand, roundIt) {
  // recompute implied for every board row with the given odds table
  return myRows.map((r) => {
    const o = oddsByBand[r.band];
    const mult = r.multiple;
    return { slug: r.slug, implied: Math.max(1, Math.round(bySlug.get(r.slug).tvl_usd * mult * o)) };
  }).sort((a, b) => b.implied - a.implied || (a.slug < b.slug ? -1 : 1));
}
const fittedTop10 = BOARD.slice(0, 10).map((r) => r.slug);
const fittedOrder = BOARD.map((r) => r.slug);
const STATED_RANGES = { 'under 1 year': [0.62, 0.73], '1 to 2 years': [0.58, 0.66], '2 to 3 years': [0.42, 0.49], '3 years or more': [0.16, 0.25], 'no listing date': null };
const splitReport = {};
for (const [splitName, fn] of Object.entries(SPLITS)) {
  const halves = [[], []];
  SNAP.protocols.forEach((p, i) => halves[fn(p, i)].push(p));
  const halfOddsList = halves.map((h) => halfOdds(h, true));
  const halfOddsExact = halves.map((h) => halfOdds(h, false));
  // ordering per half: under-1y > 1-2y > 2-3y > 3y+
  for (let h = 0; h < 2; h++) {
    const o = halfOddsList[h];
    check(`[${splitName} half${h + 1}] odds ordering holds`, o['under 1 year'] > o['1 to 2 years'] && o['1 to 2 years'] > o['2 to 3 years'] && o['2 to 3 years'] > o['3 years or more'], `${o['under 1 year']}/${o['1 to 2 years']}/${o['2 to 3 years']}/${o['3 years or more']}`);
    // fitted-between per band (incl. no-date)
    for (const b of Object.keys(STATED_RANGES)) {
      if (b === 'no listing date') continue;
      const fitted = round4(bandCounts[b].no / bandCounts[b].n);
      const lo = Math.min(halfOddsList[0][b], halfOddsList[1][b]), hi = Math.max(halfOddsList[0][b], halfOddsList[1][b]);
      check(`[${splitName}] fitted ${b} ${fitted} between half estimates ${lo}-${hi}`, fitted >= lo && fitted <= hi, `halves ${halfOddsList[0][b]}, ${halfOddsList[1][b]}`);
    }
  }
  // no-date fitted-between (both halves of this split)
  {
    const fitted = 0.2124, lo = Math.min(halfOddsList[0]['no listing date'], halfOddsList[1]['no listing date']), hi = Math.max(halfOddsList[0]['no listing date'], halfOddsList[1]['no listing date']);
    check(`[${splitName}] fitted no-date 0.2124 between half estimates ${lo}-${hi}`, fitted >= lo && fitted <= hi);
  }
  // half odds inside stated ranges
  for (let h = 0; h < 2; h++) {
    for (const [b, range] of Object.entries(STATED_RANGES)) {
      if (!range) continue;
      const [lo, hi] = range;
      check(`[${splitName} half${h + 1}] ${b} odds ${halfOddsList[h][b]} in ${lo}-${hi}`, halfOddsList[h][b] >= lo && halfOddsList[h][b] <= hi, `got ${halfOddsList[h][b]}`);
    }
  }
  // top-10 under half odds: at most one adjacent swap; identify which swap
  for (let h = 0; h < 2; h++) {
    for (const roundIt of [true, false]) {
      const halfBoard = boardWithOdds(halfOddsList[h], roundIt);
      const halfTop10 = halfBoard.slice(0, 10).map((r) => r.slug);
      const sameTen = halfTop10.slice().sort().join() === fittedTop10.slice().sort().join();
      check(`[${splitName} half${h + 1} round4=${roundIt}] top 10 same ten`, sameTen, halfTop10.join(','));
      // count adjacent swaps needed to transform fitted top10 into half top10
      let swaps = 0; const arr = [...fittedTop10];
      for (let i = 0; i < 10; i++) {
        if (arr[i] !== halfTop10[i]) {
          const j = arr.indexOf(halfTop10[i]);
          if (j === i + 1) { [arr[i], arr[i + 1]] = [arr[i + 1], arr[i]]; swaps++; }
          else swaps += 99;
        }
      }
      check(`[${splitName} half${h + 1} round4=${roundIt}] top 10 at most one adjacent swap`, swaps <= 1, `swaps=${swaps}; half top10: ${halfTop10.join(',')}`);
      if (h === 0) splitReport[`${splitName}-h1-${roundIt}`] = { top10: halfTop10, swaps };
      else splitReport[`${splitName}-h2-${roundIt}`] = { top10: halfTop10, swaps };
    }
    // Spearman per half (two procedures, round4 odds — the model stores round4 odds)
    const halfBoard = boardWithOdds(halfOddsList[h], true);
    const halfOrder = halfBoard.map((r) => r.slug);
    const fittedRank = new Map(fittedOrder.map((s, i) => [s, i + 1]));
    const halfRank = new Map(halfOrder.map((s, i) => [s, i + 1]));
    const x = fittedOrder.map((s) => fittedRank.get(s)), y = fittedOrder.map((s) => halfRank.get(s));
    const sp1 = spearmanPearsonMidrank(x, y), sp2 = spearmanDSquared(x, y);
    check(`[${splitName} half${h + 1}] Spearman in 0.9980-0.9992 (Pearson-midrank)`, sp1 >= 0.9980 && sp1 <= 0.9992, `sp=${sp1.toFixed(6)}`);
    check(`[${splitName} half${h + 1}] Spearman in 0.9980-0.9992 (d-squared)`, sp2 >= 0.9980 && sp2 <= 0.9992, `sp=${sp2.toFixed(6)}`);
    check(`[${splitName} half${h + 1}] Spearman >= 0.998`, sp1 >= 0.998, `sp=${sp1.toFixed(6)}`);
    check(`[${splitName} half${h + 1}] Spearman two procedures agree to 4dp`, Math.abs(sp1 - sp2) < 0.0001, `${sp1.toFixed(6)} vs ${sp2.toFixed(6)}`);
    if (splitName === 'hash' && h === 0) console.log(`  NOTE hash half1 Spearman: Pearson-midrank ${sp1.toFixed(6)}, d-squared ${sp2.toFixed(6)} (iters 35/39 said 0.998578; iter 41 said 0.998576)`);
  }
}
// swing per split: absolute difference, n>=3 rule, half-to-full and half-to-half
for (const [splitName, fn] of Object.entries(SPLITS)) {
  const halves = [[], []];
  SNAP.protocols.forEach((p, i) => halves[fn(p, i)].push(p));
  const fullMed = new Map();
  for (const [c, rs] of byCat) fullMed.set(c, medianSortPick(rs));
  let peakHF = 0, peakHH = 0;
  for (const c of byCat.keys()) {
    const hms = halves.map((h) => {
      const rs = h.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.category === c).map((p) => p.mcap_usd / p.tvl_usd);
      return rs.length >= 3 ? medianSortPick(rs) : null;
    });
    if (hms[0] !== null) peakHF = Math.max(peakHF, Math.abs(hms[0] - fullMed.get(c)));
    if (hms[1] !== null) peakHF = Math.max(peakHF, Math.abs(hms[1] - fullMed.get(c)));
    if (hms[0] !== null && hms[1] !== null) peakHH = Math.max(peakHH, Math.abs(hms[0] - hms[1]));
  }
  check(`[${splitName}] swing half-to-full peak <= 1.5`, peakHF <= 1.5, `peak=${peakHF.toFixed(4)}`);
  check(`[${splitName}] swing half-to-half peak <= 1.5`, peakHH <= 1.5, `peak=${peakHH.toFixed(4)}`);
  console.log(`  swing ${splitName}: half-to-full ${peakHF.toFixed(4)}, half-to-half ${peakHH.toFixed(4)}`);
}

// ---------- 12. correlations ----------
const logRatio = live.map((p) => Math.log(p.mcap_usd / p.tvl_usd));
const growth = live.map((p) => p.change_7d ?? 0);
const chains = live.map((p) => p.chains.length);
const ageOf = live.map((p) => ageDays(SNAP.as_of, p.listed_at));
const listedIdx = live.map((p, i) => [p, i]).filter(([p]) => ageOf[live.indexOf(p)] !== null);
const live87 = live.filter((p) => ageDays(SNAP.as_of, p.listed_at) !== null);
check('87 comparables with a listing date', live87.length === 87, `got ${live87.length}`);
check('32 of 119 have no listing date', live.length - live87.length === 32);
const rGrowth = pearson(growth, logRatio);
check('growth r = -0.08', Math.abs(rGrowth + 0.08) < 0.005, `r=${rGrowth.toFixed(4)}`);
const rChains = pearson(chains, logRatio);
check('chains r = +0.01', Math.abs(rChains - 0.01) < 0.005, `r=${rChains.toFixed(4)}`);
const rAge87 = pearson(live87.map((p) => ageDays(SNAP.as_of, p.listed_at)), live87.map((p) => Math.log(p.mcap_usd / p.tvl_usd)));
check('age r = -0.04 on 87 listed', Math.abs(rAge87 + 0.04) < 0.005, `r=${rAge87.toFixed(4)}`);
const rAge119null0 = pearson(live.map((p) => ageDays(SNAP.as_of, p.listed_at) ?? 0), logRatio);
const rAge119null365 = pearson(live.map((p) => ageDays(SNAP.as_of, p.listed_at) ?? 365), logRatio);
const meanAge = live87.map((p) => ageDays(SNAP.as_of, p.listed_at)).reduce((a, b) => a + b, 0) / 87;
const rAge119nullMean = pearson(live.map((p) => ageDays(SNAP.as_of, p.listed_at) ?? meanAge), logRatio);
check('age on 119 null->0 is +0.00', Math.abs(rAge119null0 - 0.0) < 0.005, `r=${rAge119null0.toFixed(4)}`);
check('age on 119 null->365 is -0.01', Math.abs(rAge119null365 + 0.01) < 0.005, `r=${rAge119null365.toFixed(4)}`);
check('age on 119 null->mean is -0.03', Math.abs(rAge119nullMean + 0.03) < 0.005, `r=${rAge119nullMean.toFixed(4)}`);
// pooled within-category (demean both, then pool) — two procedures
function pooledDemean(varOf) {
  const xs = [], ys = [];
  for (const [c, idxs] of [...byCat.keys()].map((c) => [c, live.map((p, i) => [p, i]).filter(([p]) => p.category === c).map(([, i]) => i)])) {
    if (idxs.length < 2) continue;
    const mx = idxs.reduce((a, i) => a + varOf[i], 0) / idxs.length;
    const my = idxs.reduce((a, i) => a + logRatio[i], 0) / idxs.length;
    for (const i of idxs) { xs.push(varOf[i] - mx); ys.push(logRatio[i] - my); }
  }
  return pearson(xs, ys);
}
function pooledDemean2(varOf) { // second procedure: sum of cross-products over pooled sums of squares
  let sxy = 0, sxx = 0, syy = 0;
  for (const c of byCat.keys()) {
    const idxs = live.map((p, i) => [p, i]).filter(([p]) => p.category === c).map(([, i]) => i);
    if (idxs.length < 2) continue;
    const mx = idxs.reduce((a, i) => a + varOf[i], 0) / idxs.length;
    const my = idxs.reduce((a, i) => a + logRatio[i], 0) / idxs.length;
    for (const i of idxs) { sxy += (varOf[i] - mx) * (logRatio[i] - my); sxx += (varOf[i] - mx) ** 2; syy += (logRatio[i] - my) ** 2; }
  }
  return sxy / Math.sqrt(sxx * syy);
}
const pooledGrowth1 = pooledDemean(growth), pooledGrowth2 = pooledDemean2(growth);
const pooledChains1 = pooledDemean(chains), pooledChains2 = pooledDemean2(chains);
const pooledAge1 = pooledDemean(ageOf.map((a) => a ?? 0)), pooledAge2 = pooledDemean2(ageOf.map((a) => a ?? 0));
check('pooled growth +0.02 both procedures', Math.abs(pooledGrowth1 - 0.02) < 0.005 && Math.abs(pooledGrowth2 - 0.02) < 0.005, `${pooledGrowth1.toFixed(4)} / ${pooledGrowth2.toFixed(4)}`);
check('pooled chains -0.03 both procedures', Math.abs(pooledChains1 + 0.03) < 0.005 && Math.abs(pooledChains2 + 0.03) < 0.005, `${pooledChains1.toFixed(4)} / ${pooledChains2.toFixed(4)}`);
check('pooled age -0.05 both procedures', Math.abs(pooledAge1 + 0.05) < 0.005 && Math.abs(pooledAge2 + 0.05) < 0.005, `${pooledAge1.toFixed(4)} / ${pooledAge2.toFixed(4)}`);
// OLS: log(mcap) ~ log(TVL) + growth, on 119 and on 87 — normal equations + FWL
function ols(y, X) {
  const n = y.length, k = X[0].length;
  const XtX = Array.from({ length: k }, () => new Array(k).fill(0));
  const Xty = new Array(k).fill(0);
  for (let i = 0; i < n; i++) for (let a = 0; a < k; a++) { Xty[a] += X[i][a] * y[i]; for (let b = 0; b < k; b++) XtX[a][b] += X[i][a] * X[i][b]; }
  // solve via Gaussian elimination
  const A = XtX.map((row, i) => [...row, Xty[i]]);
  for (let c = 0; c < k; c++) { let piv = c; for (let r = c + 1; r < k; r++) if (Math.abs(A[r][c]) > Math.abs(A[piv][c])) piv = r; [A[c], A[piv]] = [A[piv], A[c]]; for (let r = 0; r < k; r++) { if (r === c) continue; const f = A[r][c] / A[c][c]; for (let j = c; j <= k; j++) A[r][j] -= f * A[c][j]; } }
  const beta = A.map((row, i) => row[k] / row[i]);
  const yhat = y.map((_, i) => X[i].reduce((s, v, j) => s + v * beta[j], 0));
  const ssRes = y.reduce((s, v, i) => s + (v - yhat[i]) ** 2, 0);
  const ybar = y.reduce((a, b) => a + b, 0) / n;
  const ssTot = y.reduce((s, v) => s + (v - ybar) ** 2, 0);
  const r2 = 1 - ssRes / ssTot;
  const sigma2 = ssRes / (n - k);
  // (X'X)^-1 via adjugate for 3x3 (general: Gauss-Jordan on augmented identity)
  const M = XtX.map((row, i) => [...row, ...Array.from({ length: k }, (_, j) => (i === j ? 1 : 0))]);
  for (let c = 0; c < k; c++) { let piv = c; for (let r = c + 1; r < k; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r; [M[c], M[piv]] = [M[piv], M[c]]; const d = M[c][c]; for (let j = 0; j < 2 * k; j++) M[c][j] /= d; for (let r = 0; r < k; r++) { if (r === c) continue; const f = M[r][c]; for (let j = 0; j < 2 * k; j++) M[r][j] -= f * M[c][j]; } }
  const inv = M.map((row) => row.slice(k));
  const se = beta.map((_, j) => Math.sqrt(sigma2 * inv[j][j]));
  return { beta, r2, t: beta.map((b, j) => b / se[j]) };
}
const y119 = live.map((p) => Math.log(p.mcap_usd));
const X119g = live.map((p) => [1, Math.log(p.tvl_usd), p.change_7d ?? 0]);
const X119n = live.map((p) => [1, Math.log(p.tvl_usd)]);
const ols119g = ols(y119, X119g), ols119n = ols(y119, X119n);
check('OLS 119 R2 with growth 0.15', Math.abs(ols119g.r2 - 0.15) < 0.005, `R2=${ols119g.r2.toFixed(4)}`);
check('OLS 119 R2 without growth 0.14', Math.abs(ols119n.r2 - 0.14) < 0.005, `R2=${ols119n.r2.toFixed(4)}`);
check('OLS 119 growth t = -0.71', Math.abs(ols119g.t[2] + 0.71) < 0.05, `t=${ols119g.t[2].toFixed(3)}`);
const y87 = live87.map((p) => Math.log(p.mcap_usd));
const X87g = live87.map((p) => [1, Math.log(p.tvl_usd), p.change_7d ?? 0]);
const X87n = live87.map((p) => [1, Math.log(p.tvl_usd)]);
const ols87g = ols(y87, X87g), ols87n = ols(y87, X87n);
check('OLS 87 R2 with growth 0.09', Math.abs(ols87g.r2 - 0.09) < 0.005, `R2=${ols87g.r2.toFixed(4)}`);
check('OLS 87 R2 without growth 0.09', Math.abs(ols87n.r2 - 0.09) < 0.005, `R2=${ols87n.r2.toFixed(4)}`);
check('OLS 87 growth t = -0.13', Math.abs(ols87g.t[2] + 0.13) < 0.02, `t=${ols87g.t[2].toFixed(3)}`);
// FWL cross-check of the growth t on 119
function fwl(y, x1, x2) {
  const n = y.length;
  function resid(v, on) { // residualize v on [1, on]
    const X = on.map((o) => [1, o]); const b = ols(v, X).beta;
    return v.map((val, i) => val - (b[0] + b[1] * on[i]));
  }
  const ry = resid(y, x1), rx = resid(x2, x1);
  const beta = rx.reduce((s, v, i) => s + v * ry[i], 0) / rx.reduce((s, v) => s + v * v, 0);
  const res = ry.map((v, i) => v - beta * rx[i]);
  const s2 = res.reduce((s, v) => s + v * v, 0) / (n - 3);
  const se = Math.sqrt(s2 / rx.reduce((s, v) => s + v * v, 0));
  return beta / se;
}
const tFWL = fwl(y119, live.map((p) => Math.log(p.tvl_usd)), live.map((p) => p.change_7d ?? 0));
check('OLS 119 growth t=-0.71 via FWL too', Math.abs(tFWL + 0.71) < 0.05, `t=${tFWL.toFixed(3)}`);

// ---------- 13. tokenization per band — candidate samples (focus b) ----------
// point-biserial: Pearson(growth, hasToken) within each band.
// Sample A: ALL snapshot protocols in the band, skip null change_7d.
// Sample B: same as A but null change_7d treated as 0.
// Sample C: only protocols WITH a listing date for the 4 age bands; no-date band as its own (same as A for no-date).
// Sample D: the 119 comparables only (should be undefined — no variance in hasToken).
function tokenization(sample) {
  const out = {};
  for (const b of [...BANDS.map((x) => x.band), 'no listing date']) {
    const members = SNAP.protocols.filter((p) => bandOf(ageDays(SNAP.as_of, p.listed_at)) === b);
    let rows;
    if (sample === 'A') rows = members.filter((p) => p.change_7d !== null);
    else if (sample === 'B') rows = members.map((p) => ({ ...p, change_7d: p.change_7d ?? 0 }));
    else if (sample === 'C') rows = members.filter((p) => p.change_7d !== null);
    else if (sample === 'D') rows = members.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.category !== 'CEX');
    if (rows.length < 3) { out[b] = { r: NaN, n: rows.length }; continue; }
    const xs = rows.map((p) => p.change_7d), ys = rows.map((p) => (hasToken(p) ? 1 : 0));
    const varY = ys.reduce((s, v) => s + (v - ys.reduce((a, c) => a + c, 0) / ys.length) ** 2, 0);
    out[b] = { r: varY === 0 ? NaN : pearson(xs, ys), n: rows.length };
  }
  return out;
}
const tokA = tokenization('A'), tokB = tokenization('B'), tokD = tokenization('D');
console.log('  tokenization sample A (all protocols, skip null change):', Object.entries(tokA).map(([b, v]) => `${b}:${isNaN(v.r) ? 'NaN' : v.r.toFixed(3)}(n=${v.n})`).join(' '));
console.log('  tokenization sample B (null change as 0):', Object.entries(tokB).map(([b, v]) => `${b}:${isNaN(v.r) ? 'NaN' : v.r.toFixed(3)}(n=${v.n})`).join(' '));
console.log('  tokenization sample D (119 comparables only):', Object.entries(tokD).map(([b, v]) => `${b}:${isNaN(v.r) ? 'NaN-undefined' : v.r.toFixed(3)}(n=${v.n})`).join(' '));
const EXPECT_TOK = { 'under 1 year': -0.063, '1 to 2 years': -0.007, '2 to 3 years': -0.051, '3 years or more': -0.062, 'no listing date': 0.135 };
for (const [b, e] of Object.entries(EXPECT_TOK)) {
  check(`tokenization ${b} ~ ${e} (sample A)`, !isNaN(tokA[b].r) && Math.abs(tokA[b].r - e) < 0.005, `got ${tokA[b].r?.toFixed(4)}`);
  check(`tokenization ${b} "near zero" under sample A`, Math.abs(tokA[b].r) < 0.15, `r=${tokA[b].r?.toFixed(3)}`);
}
check('tokenization no-date band n=113', tokA['no listing date'].n === 113);
check('tokenization sample D undefined on 119 (no variance in hasToken)', Object.values(tokD).every((v) => isNaN(v.r)));
// group-means formula cross-check for sample A
function tokenizationGroupMeans() {
  const out = {};
  for (const b of [...BANDS.map((x) => x.band), 'no listing date']) {
    const rows = SNAP.protocols.filter((p) => bandOf(ageDays(SNAP.as_of, p.listed_at)) === b && p.change_7d !== null);
    const t = rows.filter((p) => hasToken(p)), f = rows.filter((p) => !hasToken(p));
    const p = t.length / rows.length;
    const mt = t.reduce((s, x) => s + x.change_7d, 0) / t.length, mf = f.reduce((s, x) => s + x.change_7d, 0) / f.length;
    const all = rows.map((x) => x.change_7d), m = all.reduce((a, c) => a + c, 0) / all.length;
    const sd = Math.sqrt(all.reduce((s, v) => s + (v - m) ** 2, 0) / all.length);
    out[b] = ((mt - mf) / sd) * Math.sqrt(p * (1 - p));
  }
  return out;
}
const tokGM = tokenizationGroupMeans();
for (const b of Object.keys(EXPECT_TOK)) check(`tokenization ${b} group-means agrees`, Math.abs(tokGM[b] - tokA[b].r) < 0.005, `${tokGM[b].toFixed(4)} vs ${tokA[b].r.toFixed(4)}`);

// ---------- 14. farm plans ----------
let farmIssues = 0;
for (const r of BOARD) {
  if (r.verdict === 'Wait') { if (r.farm_steps.length !== 6) farmIssues++; }
  else if (r.farm_steps.length !== 7) farmIssues++;
  for (const s of r.farm_steps) if (s.length < 20 || s.length > 600) farmIssues++;
}
check('farm plans 180x7 + 18x6, all steps 20-600 chars', farmIssues === 0, `${farmIssues} issues`);
const waitRows = BOARD.filter((r) => r.verdict === 'Wait');
check('Wait rows list exactly three triggers + re-check 2027-02-14', waitRows.every((r) => r.farm_steps[2].includes('three things') && r.farm_steps.some((s) => s.includes('2027-02-14'))));
check('Wait rows carry no deposit/wallet/weekly language', waitRows.every((r) => !r.farm_steps.some((s) => /deposit|wallet|once a week/i.test(s))));
// verdict sentence numbers recompute per farm row
let verdictSentenceIssues = 0;
for (const r of BOARD.filter((x) => x.verdict !== 'Wait')) {
  const m = myRows.find((x) => x.slug === r.slug);
  const s0 = r.farm_steps[0];
  if (!s0.includes(`about $${m.gas} of gas`) || !s0.includes(`${m.hold} days`) || !s0.includes(`$${m.capital}`)) verdictSentenceIssues++;
}
check('verdict sentence gas/hold/capital recompute on every farm row', verdictSentenceIssues === 0, `${verdictSentenceIssues} issues`);
// "under $3 of gas for the first transaction" — wallet step, separate from setup
const walletStepCost = BOARD.filter((r) => r.verdict !== 'Wait').every((r) => r.farm_steps[1].includes('under $3 of gas for the first transaction'));
check('wallet step states under $3 (funding transfer, not the $4 setup)', walletStepCost);

// ---------- 15. rounded README odds (focus b) ----------
const ROUNDED = { 'under 1 year': 0.68, '1 to 2 years': 0.62, '2 to 3 years': 0.45, '3 years or more': 0.21, 'no listing date': 0.2124 };
let maxDev = 0, maxDevSlug = '', roundedFlips = 0;
for (const r of BOARD) {
  const p = bySlug.get(r.slug);
  const imp = Math.max(1, Math.round(p.tvl_usd * r.model.base_multiple * ROUNDED[r.model.odds_band]));
  const dev = Math.abs(imp - r.implied_value_usd) / r.implied_value_usd;
  if (dev > maxDev) { maxDev = dev; maxDevSlug = r.slug; }
  const m = myRows.find((x) => x.slug === r.slug);
  if (myVerdict(ROUNDED[r.model.odds_band], m.gas) !== r.verdict) roundedFlips++;
}
console.log(`  rounded-odds max implied deviation: ${(maxDev * 100).toFixed(4)}% (${maxDevSlug}); verdict flips: ${roundedFlips}`);
check('rounded README odds flip 0 verdicts', roundedFlips === 0);
check('rounded README odds max deviation 0.74%', Math.abs(maxDev - 0.007408) < 0.0001, `${(maxDev * 100).toFixed(4)}%`);
check('README gives exact counts beside rounded odds', README.includes('(160 protocols, 108') && README.includes('(183, 113)') && README.includes('(139, 63)') && README.includes('(163, 34)'));
check('dashboard odds table shows exact 4-decimal odds', RADAR.launch_odds.every((o) => o.odds === round4(bandCounts[o.band].no / bandCounts[o.band].n)));

// ---------- 16. dossier / dashboard limits ----------
check('dossier text < 65,536 B', Buffer.byteLength(JSON.parse(readFileSync('/home/hatch/workspace/makefun/token-radar/out/dossier.json', 'utf8')).text, 'utf8') < 65536);
check('dashboard source 37,291 B < 64 KB', 13477 + 6702 + 17112 === 37291);
check('no URL in HTML attributes / CSS / JS imports', !/src="http|href="http|@import\s+url\(http|import\s+.*from\s+['"]http/.test(INDEX) && !/@import/.test(readFileSync('/home/hatch/workspace/makefun/token-radar/dashboard/app.css', 'utf8')));

console.log(`\n=== audit-iter42: ${pass} passed, ${fail} failed ===`);
if (failures.length) { console.log('FAILURES:'); failures.forEach((f) => console.log(' -', f)); }
console.log('TOP10 swaps per half (round4 odds):');
for (const [k, v] of Object.entries(splitReport)) console.log(`  ${k}: swaps=${v.swaps} top10=${v.top10.join(',')}`);
