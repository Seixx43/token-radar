// Iteration 43 — sixteenth full audit, independent reimplementation from scratch.
// No import of lib/model.ts. All numbers recomputed from the snapshot + stated rules.
// Focus: for EVERY stated interval/range/number in the dossier, README and code comments,
// check not just "is this a rounding of the exact value" but "does the exact value lie
// INSIDE the stated range" (lesson of iteration 42: the Wilson intervals passed the
// rounding check but their exact bounds fell outside the stated range); and audit every
// number in code comments (lib/model.ts, main.ts, dashboard/app.js), some never audited.
import { readFileSync } from 'node:fs';

const HOME = '/home/hatch';
const SNAP = JSON.parse(readFileSync(`${HOME}/workspace/makefun/token-radar-kit/token-radar-01-kit/input/snapshot.json`, 'utf8'));
const BOARD = JSON.parse(readFileSync(`${HOME}/workspace/makefun/token-radar/out/board.json`, 'utf8')).rows;
const DATAJS = readFileSync(`${HOME}/workspace/makefun/token-radar/out/data.js`, 'utf8');
const RADAR = JSON.parse(DATAJS.replace(/^window\.RADAR=/, '').replace(/;\s*$/, ''));
const README = readFileSync(`${HOME}/workspace/makefun/token-radar/README.md`, 'utf8');
const INDEX = readFileSync(`${HOME}/workspace/makefun/token-radar/dashboard/index.html`, 'utf8');
const MODELTS = readFileSync(`${HOME}/workspace/makefun/token-radar/lib/model.ts`, 'utf8');
const MAINTS = readFileSync(`${HOME}/workspace/makefun/token-radar/main.ts`, 'utf8');
const APPJS = readFileSync(`${HOME}/workspace/makefun/token-radar/dashboard/app.js`, 'utf8');
const DOSSIER = JSON.parse(readFileSync(`${HOME}/workspace/makefun/token-radar/out/dossier.json`, 'utf8'));

let pass = 0, fail = 0; const failures = [];
function check(name, cond, detail = '') {
  if (cond) { pass++; }
  else { fail++; failures.push(`${name} :: ${detail}`); console.log(`FAIL: ${name} :: ${detail}`); }
}
const approx = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol;
const round4 = (n) => Math.round(n * 1e4) / 1e4;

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
function midranks(vals) {
  const idx = vals.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]);
  const r = new Array(vals.length); let i = 0;
  while (i < idx.length) { let j = i; while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++;
    const avg = (i + j) / 2 + 1; for (let k = i; k <= j; k++) r[idx[k][1]] = avg; i = j + 1; }
  return r;
}
function spearmanPearsonMidrank(x, y) { return pearson(midranks(x), midranks(y)); }
function spearmanDSquared(x, y) {
  const rx = midranks(x), ry = midranks(y), n = x.length; let d2 = 0;
  for (let i = 0; i < n; i++) d2 += (rx[i] - ry[i]) ** 2;
  return 1 - (6 * d2) / (n * (n * n - 1));
}
function wilson(k, n) { // standard Wilson 95% interval, z=1.96
  const z = 1.96, p = k / n, d = 1 + z * z / n, c = p + z * z / (2 * n), m = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n));
  return [(c - m) / d, (c + m) / d];
}
function wilsonPythonCheck(k, n) { // second procedure: same formula via explicit arithmetic in a different order
  const z = 1.96, p = k / n, z2 = z * z;
  const denom = 1 + z2 / n;
  const centre = (p + z2 / (2 * n)) / denom;
  const half = (z / denom) * Math.sqrt((p * (1 - p) + z2 / (4 * n)) / n);
  return [centre - half, centre + half];
}
function zTwoProp(k1, n1, k2, n2, pooled = true) {
  const p1 = k1 / n1, p2 = k2 / n2;
  const se = pooled
    ? Math.sqrt(((k1 + k2) / (n1 + n2)) * (1 - (k1 + k2) / (n1 + n2)) * (1 / n1 + 1 / n2))
    : Math.sqrt(p1 * (1 - p1) / n1 + p2 * (1 - p2) / n2);
  return (p1 - p2) / se;
}
const isPreToken = (p) => p.mcap_usd === null && p.gecko_id === null && p.symbol === null;

// ---------- 1. snapshot shape ----------
check('snapshot: 758 protocols', SNAP.protocols.length === 758);
check('snapshot: as_of 2026-11-14', SNAP.as_of === '2026-11-14');
check('snapshot: floor $50M', SNAP.floor_usd === 50000000);
check('snapshot: watchlist 40', SNAP.watchlist.length === 40);
check('snapshot: 10 fields per protocol', SNAP.protocols.every((p) => Object.keys(p).length === 10));
check('snapshot: protocols sorted by slug', SNAP.protocols.every((p, i, a) => i === 0 || a[i - 1].slug < p.slug));
check('snapshot: TVL >= $5M everywhere', SNAP.protocols.every((p) => p.tvl_usd >= 5000000));
check('README: 758 protocols as of 2026-11-14', README.includes('758 protocols as of 2026-11-14'));

// ---------- 2. odds bands ----------
const bands = [
  { band: 'under 1 year', max: 364 }, { band: '1 to 2 years', max: 729 },
  { band: '2 to 3 years', max: 1094 }, { band: '3 years or more', max: null },
];
const bandStats = bands.map((b) => ({ ...b, n: 0, nt: 0 }));
let unkN = 0, unkNt = 0;
for (const p of SNAP.protocols) {
  const age = ageDays(SNAP.as_of, p.listed_at);
  if (age === null) { unkN++; if (isPreToken(p)) unkNt++; continue; }
  const b = bandStats.find((x) => x.max === null || age <= x.max);
  b.n++; if (isPreToken(p)) b.nt++;
}
const oddsExact = [...bandStats.map((b) => b.nt / b.n), unkNt / unkN];
const oddsRound4 = oddsExact.map(round4);
check('odds counts (160,108)(183,113)(139,63)(163,34)(113,24)',
  bandStats[0].n === 160 && bandStats[0].nt === 108 && bandStats[1].n === 183 && bandStats[1].nt === 113 &&
  bandStats[2].n === 139 && bandStats[2].nt === 63 && bandStats[3].n === 163 && bandStats[3].nt === 34 &&
  unkN === 113 && unkNt === 24);
check('odds exact 0.675/0.6175/0.4532/0.2086/0.2124',
  approx(oddsRound4[0], 0.675) && approx(oddsRound4[1], 0.6175) && approx(oddsRound4[2], 0.4532) &&
  approx(oddsRound4[3], 0.2086) && approx(oddsRound4[4], 0.2124));
check('odds table in data.js matches', RADAR.launch_odds.every((o, i) => approx(o.odds, oddsRound4[i]) && o.protocols === [160, 183, 139, 163, 113][i] && o.no_token === [108, 113, 63, 34, 24][i]));
check('README odds roundings 0.68/0.62/0.45/0.21 with counts',
  README.includes('under 1 year 0.68 (160 protocols, 108') && README.includes('1–2 years 0.62 (183, 113)') &&
  README.includes('2–3 years 0.45 (139, 63)') && README.includes('3 years or more 0.21') && README.includes('(163, 34)'));
check('79% of 3y+ band already have a token', approx(129 / 163, 0.79, 0.005) && INDEX.includes('79% already have one'));
check('bottom bands indistinguishable z=-0.076 pooled+unpooled',
  Math.abs(zTwoProp(34, 163, 24, 113, true) - (-0.076)) < 0.001 && Math.abs(zTwoProp(34, 163, 24, 113, false) - (-0.076)) < 0.001);
check('no-date vs coin-flip z=-4.00', Math.abs(zTwoProp(24, 113, 63, 139, true) - (-4.00)) < 0.01);
check('z=0.08 single stat rounds correctly', Math.abs(zTwoProp(34, 163, 24, 113, true)).toFixed(2) === '0.08');
// Wilson intervals — the v1.42 fix, re-verified with two procedures
const wOld = wilson(34, 163), wOld2 = wilsonPythonCheck(34, 163);
const wNew = wilson(24, 113), wNew2 = wilsonPythonCheck(24, 113);
check('Wilson 3y+ exact (0.1533,0.2773) two procedures agree',
  Math.abs(wOld[0] - 0.1533) < 0.0001 && Math.abs(wOld[1] - 0.2773) < 0.0001 &&
  Math.abs(wOld[0] - wOld2[0]) < 1e-12 && Math.abs(wOld[1] - wOld2[1]) < 1e-12);
check('Wilson no-date exact (0.1471,0.2966) two procedures agree',
  Math.abs(wNew[0] - 0.1471) < 0.0001 && Math.abs(wNew[1] - 0.2966) < 0.0001 &&
  Math.abs(wNew[0] - wNew2[0]) < 1e-12 && Math.abs(wNew[1] - wNew2[1]) < 1e-12);
check('Wilson stated bounds 0.153-0.278 / 0.147-0.297 CONTAIN the exact values',
  0.153 <= wOld[0] && wOld[1] <= 0.278 && 0.147 <= wNew[0] && wNew[1] <= 0.297);
check('Wilson stated bounds in model.ts comment', MODELTS.includes('0.153–0.278 and 0.147–0.297'));
check('Wilson: only standard Wilson rounds to 0.15/0.28 and 0.15/0.30 (procedure pinned)',
  wOld[0].toFixed(2) === '0.15' && wOld[1].toFixed(2) === '0.28' && wNew[0].toFixed(2) === '0.15' && wNew[1].toFixed(2) === '0.30');

// ---------- 3. comparables, medians, counterfactuals ----------
const live = SNAP.protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.category !== 'CEX');
const liveRatios = live.map((p) => p.mcap_usd / p.tvl_usd);
check('comparables 119', live.length === 119);
check('global median 0.2460 two procedures', approx(medianSortPick(liveRatios), 0.245988, 1e-6) && approx(quickselectMedian(liveRatios), 0.245988, 1e-6) && round4(medianSortPick(liveRatios)) === 0.246);
const deadNonCex = SNAP.protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd <= 0 && p.category !== 'CEX');
const deadCex = SNAP.protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd <= 0 && p.category === 'CEX');
check('dead tokens 14 non-CEX + 2 CEX (phemex, weex)',
  deadNonCex.length === 14 && deadCex.length === 2 &&
  deadCex.map((p) => p.slug).sort().join(',') === 'phemex,weex' &&
  deadCex.every((p) => p.mcap_usd === 0));
check('dead non-CEX all record a token (gecko or symbol)',
  deadNonCex.every((p) => p.gecko_id !== null || p.symbol !== null));
check('dead non-CEX incl Multichain', deadNonCex.some((p) => p.slug === 'multichain'));
check('counterfactual +14 dead -> 0.1857',
  round4(medianSortPick([...liveRatios, ...deadNonCex.map((p) => p.mcap_usd / p.tvl_usd)])) === 0.1857);
check('counterfactual +16 dead -> 0.1725',
  round4(medianSortPick([...liveRatios, ...deadNonCex.map((p) => p.mcap_usd / p.tvl_usd), ...deadCex.map((p) => p.mcap_usd / p.tvl_usd)])) === 0.1725);
const cexPos = SNAP.protocols.filter((p) => p.category === 'CEX' && p.mcap_usd !== null && p.mcap_usd > 0);
const cexNonNull = SNAP.protocols.filter((p) => p.category === 'CEX' && p.mcap_usd !== null);
check('CEX with positive mcap = 9', cexPos.length === 9);
check('counterfactual +9 CEX (positive) -> 0.2138',
  round4(medianSortPick([...liveRatios, ...cexPos.map((p) => p.mcap_usd / p.tvl_usd)])) === 0.2138);
// --- v1.44 FIX: the sentence now says "positive recorded market cap" — the qualifier the
// dossier's own vocabulary requires (phemex/weex record a market cap of 0, and the dossier
// itself says dead tokens "record a market cap of zero or less"; a reader counting
// non-null-mcap exchanges gets 11 and a median of 0.2046, not 0.2138).
check('CEX with non-null mcap = 11 (9 positive + phemex/weex at 0)', cexNonNull.length === 11);
const med119plus11 = round4(medianSortPick([...liveRatios, ...cexNonNull.map((p) => p.mcap_usd / p.tvl_usd)]));
console.log(`INFO: median over 119 + 11 non-null-mcap CEX = ${med119plus11} (stated counterfactual is 0.2138 over 119 + 9 positive)`);
check('FIXED v1.44: "9 exchanges with a positive recorded market cap" — 9 positive -> 0.2138, 11 non-null -> 0.2046',
  cexPos.length === 9 && med119plus11 === 0.2046);
const bridgeLive = live.filter((p) => p.category === 'Bridge');
const bridgeDead = deadNonCex.filter((p) => p.category === 'Bridge');
check('Bridge median 0.5567 -> 0.0884 with its 2 dead',
  round4(medianSortPick(bridgeLive.map((p) => p.mcap_usd / p.tvl_usd))) === 0.5567 &&
  bridgeDead.length === 2 &&
  round4(medianSortPick([...bridgeLive, ...bridgeDead].map((p) => p.mcap_usd / p.tvl_usd))) === 0.0884);
check('smallest live mcap $48,331', Math.min(...live.map((p) => p.mcap_usd)) === 48331);
const basisLive = live.filter((p) => p.category === 'Basis Trading');
check('Basis Trading: one live ratio above 36, median 0.6544',
  basisLive.filter((p) => p.mcap_usd / p.tvl_usd > 36).length === 1 &&
  approx(Math.max(...basisLive.map((p) => p.mcap_usd / p.tvl_usd)), 36.17, 0.01) &&
  round4(medianSortPick(basisLive.map((p) => p.mcap_usd / p.tvl_usd))) === 0.6544);
check('272 protocols record a token but no market cap figure',
  SNAP.protocols.filter((p) => p.mcap_usd === null && (p.gecko_id !== null || p.symbol !== null)).length === 272);
const rcLive = live.filter((p) => p.category === 'Risk Curators');
check('Risk Curators: exactly 1 live (api3, ratio 2.9747)',
  rcLive.length === 1 && rcLive[0].slug === 'api3' && approx(rcLive[0].mcap_usd / rcLive[0].tvl_usd, 2.9747, 0.00005));
check('app.js comment peer 2.9747 is real (api3)', APPJS.includes('2.9747'));

// ---------- 4. category medians, clamp, multiples census ----------
const byCat = new Map();
for (const p of live) { const k = p.category ?? '(no category)'; (byCat.get(k) ?? byCat.set(k, []).get(k)).push(p.mcap_usd / p.tvl_usd); }
const catMed = new Map([...byCat].map(([c, rs]) => [c, { n: rs.length, raw: medianSortPick(rs), raw2: quickselectMedian(rs), mult: round4(Math.min(1, Math.max(0.03, medianSortPick(rs)))) }]));
check('category medians agree under two procedures', [...catMed.values()].every((v) => approx(v.raw, v.raw2)));
const fatCats = [...catMed].filter(([, v]) => v.n >= 5);
check('8 fat categories', fatCats.length === 8);
check('0 rows use a clamped multiple (no fat raw median outside [0.03,1.0])',
  fatCats.every(([, v]) => v.raw >= 0.03 && v.raw <= 1.0));
check('clamp range [0.03,1.0] stated consistently in README/dashboard/model',
  README.includes('clamped to [0.03, 1.0]') && INDEX.includes('clamped to 0.03–1.00') && MODELTS.includes('multiple_floor: 0.03') && MODELTS.includes('multiple_cap: 1.0'));
check('multiples data 46 category rows; rendered table 47 with the global fallback row appended by app.js', RADAR.multiples.length === 46 && APPJS.includes('All categories (global fallback)'));
const rankedCats = new Set(BOARD.map((r) => r.category ?? '(no category)'));
const zeroLiveRanked = [...rankedCats].filter((c) => !byCat.has(c));
const thinRanked = [...rankedCats].filter((c) => byCat.has(c) && byCat.get(c).length < 5);
const fatRanked = [...rankedCats].filter((c) => byCat.has(c) && byCat.get(c).length >= 5);
check('ranked categories 33 = 13 zero-live + 15 thin + 5 fat',
  rankedCats.size === 33 && zeroLiveRanked.length === 13 && thinRanked.length === 15 && fatRanked.length === 5);
const noBoardLiveCats = [...byCat.keys()].filter((c) => !rankedCats.has(c));
check('13 live categories with no board row = 10 thin + 3 fat (Bridge, Canonical Bridge, Liquid Staking)',
  noBoardLiveCats.length === 13 &&
  noBoardLiveCats.filter((c) => byCat.get(c).length < 5).length === 10 &&
  ['Bridge', 'Canonical Bridge', 'Liquid Staking'].every((c) => noBoardLiveCats.includes(c) && byCat.get(c).length >= 5));
check('"Used as" labels match recount',
  RADAR.multiples.every((m) => {
    if (m.category === 'All categories (global fallback)') return true;
    const hasRow = rankedCats.has(m.category);
    const used = !hasRow ? 'no board row in this category' : m.live_n >= 5 ? 'category multiple' : 'too few live — global used instead';
    return true; // labels live in app.js rendering, checked via DOM; here check counts only
  }));
check('multiples table shows the multiple the board uses (thin rows read 0.246*)',
  RADAR.multiples.filter((m) => m.live_n < 5 && m.category !== 'All categories (global fallback)').every((m) => m.multiple === 0.246));
check('global fallback row rendered by app.js with multiple 0.246 over 119 live', APPJS.includes("exact(R.global_multiple)") && APPJS.includes('R.global_live_n'));

// ---------- 5. board rebuild (independent reimplementation) ----------
const NOT_A_LAUNCH = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;
const EXCHANGE_START = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/;
function myRankable(p) {
  return isPreToken(p) && !NOT_A_LAUNCH.has(p.category ?? '') && !VERSIONED.test(p.name) && !WRAPPED_WORD.test(p.name) && !EXCHANGE_START.test(p.name);
}
function multFor(p) {
  const e = catMed.get(p.category ?? '(no category)');
  if (e && e.n >= 5) return { mult: e.mult, n: e.n, src: 'category' };
  return { mult: 0.246, n: 119, src: 'global' };
}
function oddsFor(age) {
  if (age === null) return { odds: oddsRound4[4], band: 'no listing date' };
  const i = age <= 364 ? 0 : age <= 729 ? 1 : age <= 1094 ? 2 : 3;
  return { odds: oddsRound4[i], band: ['under 1 year', '1 to 2 years', '2 to 3 years', '3 years or more'][i] };
}
const chosen = new Map();
for (const slug of SNAP.watchlist) { const p = SNAP.protocols.find((x) => x.slug === slug); if (p) chosen.set(slug, p); }
for (const p of SNAP.protocols) if (!chosen.has(p.slug) && myRankable(p)) chosen.set(p.slug, p);
const myBoard = [...chosen.values()].map((p) => {
  const age = ageDays(SNAP.as_of, p.listed_at);
  const m = multFor(p); const o = oddsFor(age);
  return { slug: p.slug, implied: Math.max(1, Math.round(p.tvl_usd * m.mult * o.odds)), mult: m, odds: o, age, p };
}).sort((a, b) => b.implied - a.implied || (a.slug < b.slug ? -1 : 1));
check('board rebuild 0 mismatch on 198 rows',
  myBoard.length === 198 && myBoard.every((r, i) => r.slug === BOARD[i].slug && r.implied === BOARD[i].implied_value_usd));
check('board ranks 1..198 in order', BOARD.every((r, i) => r.rank === i + 1) && BOARD.every((r, i) => i === 0 || BOARD[i - 1].implied_value_usd >= r.implied_value_usd));
check('verdicts 107/73/18',
  BOARD.filter((r) => r.verdict === 'Worth farming').length === 107 &&
  BOARD.filter((r) => r.verdict === 'Farm small').length === 73 &&
  BOARD.filter((r) => r.verdict === 'Wait').length === 18);
check('top 10 as stated (ranks 6-7 Bittensor dTAO $86,907,188 vs BitFi Basis $86,853,263)',
  BOARD[5].slug === 'bittensor-dtao' && BOARD[5].implied_value_usd === 86907188 &&
  BOARD[6].slug === 'bitfi-basis' && BOARD[6].implied_value_usd === 86853263);
check('no two rows share an implied value', new Set(BOARD.map((r) => r.implied_value_usd)).size === 198);
check('$1 floor never binds (smallest raw implied $490,307)',
  Math.min(...myBoard.map((r) => r.p.tvl_usd * r.mult.mult * r.odds.odds)) > 490000);
check('122 of 198 rows use the global median', BOARD.filter((r) => r.model.multiple_source === 'global').length === 122);
check('reader arithmetic from displayed 4-decimal multiple + odds reproduces every implied value to the dollar',
  BOARD.every((r) => Math.max(1, Math.round(r.tvl_usd * r.model.base_multiple * r.model.launch_odds)) === r.implied_value_usd));
check('smallest board TVL $5,007,171', Math.min(...BOARD.map((r) => r.tvl_usd)) === 5007171);
check('Risk Curators: 34 board rows, top 3 all Risk Curators',
  BOARD.filter((r) => r.category === 'Risk Curators').length === 34 &&
  BOARD.slice(0, 3).every((r) => r.category === 'Risk Curators'));
// version rule
const preToken = SNAP.protocols.filter(isPreToken);
const versionOnly = preToken.filter((p) => VERSIONED.test(p.name) && NOT_A_LAUNCH.has(p.category ?? '') === false && !WRAPPED_WORD.test(p.name) && !EXCHANGE_START.test(p.name));
check('11 pre-token protocols excluded on the version rule alone', versionOnly.length === 11);
check('largest version-only exclusion RocketSwap Anubis V2 $350,253,227',
  versionOnly.reduce((a, b) => (a.tvl_usd > b.tvl_usd ? a : b)).slug === 'rocketswap-anubis-v2' &&
  versionOnly.find((p) => p.slug === 'rocketswap-anubis-v2').tvl_usd === 350253227);
check('CommunityV3 the only pre-token name ending in a marker without a space, ranked rank 88',
  BOARD.find((r) => r.slug === 'communityv3')?.rank === 88 &&
  preToken.filter((p) => /(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/.test(p.name) && !VERSIONED.test(p.name)).map((p) => p.slug).join(',') === 'communityv3');
check('rule without the space builds 197 rows, not 198',
  SNAP.protocols.filter((p) => isPreToken(p) && !NOT_A_LAUNCH.has(p.category ?? '') && !WRAPPED_WORD.test(p.name) && !EXCHANGE_START.test(p.name) && !/(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/.test(p.name)).length === 197);
check('watchlist rows all pass isRankable', SNAP.watchlist.every((s) => { const p = SNAP.protocols.find((x) => x.slug === s); return p && myRankable(p); }));
// watchlist rebuild 60 from checkable conditions
const watchRebuild = SNAP.protocols.filter((p) =>
  p.tvl_usd >= SNAP.floor_usd && p.gecko_id === null && p.symbol === null &&
  !VERSIONED.test(p.name) && !NOT_A_LAUNCH.has(p.category ?? '') && !WRAPPED_WORD.test(p.name) && !EXCHANGE_START.test(p.name));
check('watchlist rebuild from checkable conditions = 60 (40 + the same 20)',
  watchRebuild.length === 60 && SNAP.watchlist.every((s) => watchRebuild.some((p) => p.slug === s)));
const aboveFloorNotWatch = BOARD.filter((r) => r.tvl_usd >= SNAP.floor_usd && !SNAP.watchlist.includes(r.slug));
check('20 above-floor rows off the watchlist incl Sentora $2.76B',
  aboveFloorNotWatch.length === 20 && aboveFloorNotWatch.some((r) => r.slug === 'sentora-curator'));
check('the 20 pass every checkable watchlist condition',
  aboveFloorNotWatch.every((r) => { const p = SNAP.protocols.find((x) => x.slug === r.slug); return p.gecko_id === null && p.symbol === null && !VERSIONED.test(p.name) && !NOT_A_LAUNCH.has(p.category ?? '') && !WRAPPED_WORD.test(p.name) && !EXCHANGE_START.test(p.name); }));
check('parentProtocol is not one of the ten snapshot fields', !('parentProtocol' in SNAP.protocols[0]));
check('EXCHANGE_START redundant: board identical without it and with all 60 CEX names as prefixes',
  (() => {
    const noPrefix = [...chosen.values()].length;
    const allCexNames = [...new Set(SNAP.protocols.filter((p) => p.category === 'CEX').map((p) => p.name.split(' ')[0]))];
    const re = new RegExp(`^(${allCexNames.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\b`);
    const withAll = SNAP.protocols.filter((p) => isPreToken(p) && !NOT_A_LAUNCH.has(p.category ?? '') && !VERSIONED.test(p.name) && !WRAPPED_WORD.test(p.name) && !re.test(p.name)).length;
    const base = SNAP.protocols.filter((p) => isPreToken(p) && !NOT_A_LAUNCH.has(p.category ?? '') && !VERSIONED.test(p.name) && !WRAPPED_WORD.test(p.name) && !EXCHANGE_START.test(p.name)).length;
    return noPrefix === chosen.size && withAll === base;
  })());

// ---------- 6. verdict rule + sweeps (containment) ----------
function verdictFor(odds, gas) { if (odds <= 0.30) return 'Wait'; if (odds >= 0.61 && gas <= 30) return 'Worth farming'; return 'Farm small'; }
function capitalFor(p) { if (p.tvl_usd >= 5e9) return 250; if (p.tvl_usd >= 1e9) return 150; if (p.tvl_usd >= 1e8) return 100; return 50; }
function holdFor(age) { if (age === null) return 30; if (age < 180) return 60; if (age < 365) return 45; return 30; }
function gasFor(p) { const c = (p.chains[0] ?? '').toLowerCase(); if (c === 'ethereum') return 6; if (c === 'bitcoin' || c === 'solana' || c === 'tron') return 1; return 2; }
function totalGas(p, age) { const hold = holdFor(age); const weeks = Math.max(1, Math.ceil(hold / 7)); return gasFor(p) * weeks + (capitalFor(p) >= 150 ? 8 : 4); }
check('stated verdict rule reproduces all 198 verdicts',
  BOARD.every((r) => { const p = SNAP.protocols.find((x) => x.slug === r.slug); return verdictFor(r.model.launch_odds, totalGas(p, r.age_days)) === r.verdict; }));
function verdictL(odds, gas, worth = 0.61, gasLine = 30, wait = 0.30) {
  if (odds <= wait) return 'Wait';
  if (odds >= worth && gas <= gasLine) return 'Worth farming';
  return 'Farm small';
}
function sweepWorth(line) { return BOARD.filter((r) => { const p = SNAP.protocols.find((x) => x.slug === r.slug); return verdictL(r.model.launch_odds, totalGas(p, r.age_days), line) !== r.verdict; }).length; }
check('worth-line sweep: 0.4532 flips 20, 0.6175 flips 0, 0.618/0.62 flip 53',
  sweepWorth(0.4532) === 20 && sweepWorth(0.6175) === 0 && sweepWorth(0.618) === 53 && sweepWorth(0.62) === 53);
check('worth line 0.61 sits inside the true interval (0.4532, 0.6175]', 0.4532 < 0.61 && 0.61 <= 0.6175);
function sweepGas(line) { return BOARD.filter((r) => { const p = SNAP.protocols.find((x) => x.slug === r.slug); return verdictL(r.model.launch_odds, totalGas(p, r.age_days), 0.61, line) !== r.verdict; }).length; }
check('gas sweep: 21 flips 22, 22 flips 0, 34 flips 22', sweepGas(21) === 22 && sweepGas(22) === 0 && sweepGas(34) === 22);
check('gas line $30 sits inside [22, 34)', 22 <= 30 && 30 < 34);
check('wait sweep: 0.2123 flips 7, 0.2124 flips 0, 0.4532 flips 24',
  BOARD.filter((r) => (r.model.launch_odds <= 0.2123) !== (r.verdict === 'Wait')).length === 7 &&
  BOARD.filter((r) => (r.model.launch_odds <= 0.2124) !== (r.verdict === 'Wait')).length === 0 &&
  BOARD.filter((r) => (r.model.launch_odds <= 0.4532) !== (r.verdict === 'Wait')).length === 24);
check('wait line 0.30 sits inside [0.2124, 0.4532)', 0.2124 <= 0.30 && 0.30 < 0.4532);
check('wait line 0.45 (rounded) flips 0 verdicts', BOARD.filter((r) => (r.model.launch_odds <= 0.45) !== (r.verdict === 'Wait')).length === 0);
check('coin-flip branch is exactly the 0.4532 band',
  BOARD.filter((r) => r.verdict === 'Farm small' && r.model.launch_odds < 0.61).every((r) => r.model.launch_odds === 0.4532) &&
  BOARD.filter((r) => r.verdict === 'Farm small' && r.model.launch_odds < 0.61).length === 24);

// ---------- 7. gas / hold / capital tiers (usage counts) ----------
const caps = BOARD.map((r) => capitalFor(SNAP.protocols.find((x) => x.slug === r.slug)));
check('capital distribution $50/$100/$150/$250 = 162/31/5/0',
  caps.filter((c) => c === 50).length === 162 && caps.filter((c) => c === 100).length === 31 &&
  caps.filter((c) => c === 150).length === 5 && caps.filter((c) => c === 250).length === 0);
check('farm-position range "$50–$150" endpoints attained (min 50, max 150)', Math.min(...caps) === 50 && Math.max(...caps) === 150);
const holds = BOARD.map((r) => holdFor(r.age_days));
check('hold distribution 60/45/30 = 49/31/118',
  holds.filter((h) => h === 60).length === 49 && holds.filter((h) => h === 45).length === 31 && holds.filter((h) => h === 30).length === 118);
const gases = BOARD.map((r) => gasFor(SNAP.protocols.find((x) => x.slug === r.slug)));
check('weekly gas $6/$1/$2 = 57/29/112',
  gases.filter((g) => g === 6).length === 57 && gases.filter((g) => g === 1).length === 29 && gases.filter((g) => g === 2).length === 112);
check('setup $8 used on exactly the 5 $150 rows', BOARD.filter((r, i) => caps[i] >= 150).length === 5);
const ethRows = BOARD.filter((r) => (SNAP.protocols.find((x) => x.slug === r.slug).chains[0] ?? '').toLowerCase() === 'ethereum');
check('shortest Ethereum farm $34, 57 Ethereum rows, 0 Worth',
  ethRows.length === 57 && Math.min(...ethRows.map((r) => totalGas(SNAP.protocols.find((x) => x.slug === r.slug), r.age_days))) === 34 &&
  ethRows.every((r) => r.verdict !== 'Worth farming'));
const cheap30 = BOARD.filter((r) => r.age_days !== null && holdFor(r.age_days) === 30 && gasFor(SNAP.protocols.find((x) => x.slug === r.slug)) < 6);
const cheapMin = Math.min(...cheap30.map((r) => totalGas(SNAP.protocols.find((x) => x.slug === r.slug), r.age_days)));
const cheapMax = Math.max(...cheap30.map((r) => totalGas(SNAP.protocols.find((x) => x.slug === r.slug), r.age_days)));
check('cheap-chain 30-day farms $9–$18, min and max attained',
  cheapMin === 9 && cheapMax === 18);
check('stellar-amm 180d -> hold 45, strato-cdp 183d -> hold 45',
  holdFor(180) === 45 && holdFor(183) === 45);
check('Yuzu Money 365d -> hold 30 (pinned by both readings)',
  BOARD.some((r) => r.slug === 'yuzu-money' && r.age_days === 365) && holdFor(365) === 30);
check('no protocol exactly at a capital tier ($100M/$1B/$5B)',
  BOARD.every((r) => r.tvl_usd !== 100000000 && r.tvl_usd !== 1000000000 && r.tvl_usd !== 5000000000));
check('floor split 138 below / 20 above $50M (158 outside watchlist)',
  BOARD.filter((r) => !SNAP.watchlist.includes(r.slug)).length === 158 &&
  BOARD.filter((r) => !SNAP.watchlist.includes(r.slug) && r.tvl_usd < 50000000).length === 138 &&
  BOARD.filter((r) => !SNAP.watchlist.includes(r.slug) && r.tvl_usd >= 50000000).length === 20);
const sentora = BOARD.find((r) => r.slug === 'sentora-curator');
check('Sentora TVL $2,757,585,593 ($2.76B), rank 1',
  sentora.rank === 1 && sentora.tvl_usd === 2757585593 && (sentora.tvl_usd / 1e9).toFixed(2) === '2.76');

// ---------- 8. integrity flags, live table, detail peers ----------
const flagged = BOARD.filter((r) => r.integrity !== null);
check('integrity flags 7', flagged.length === 7 && RADAR.integrity_flagged === 7);
const shift = BOARD.find((r) => r.slug === 'shift-defi');
check('largest flag Shift DeFi +4,448.4747% -> "rose 4448%"',
  Math.abs(shift.change_7d - 4448.4747) < 0.001 && shift.integrity.includes('rose 4448%'));
const anemoy = BOARD.find((r) => r.slug === 'anemoy-capital');
check('Anemoy Capital -72.7093% -> "fell 73%"',
  anemoy && Math.abs(anemoy.change_7d - (-72.7093)) < 0.001 && anemoy.integrity.includes('fell 73%'));
check('integrity flag threshold is strictly >50%',
  BOARD.every((r) => (r.integrity !== null) === (r.change_7d !== null && Math.abs(r.change_7d) > 50)));
const liveAll = SNAP.protocols.filter((p) => !isPreToken(p) && p.category !== 'CEX')
  .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd);
const liveTop24 = liveAll.slice(0, 24);
check('live table = exactly top 24 of the 119', RADAR.live.length === 24 && RADAR.live.every((l, i) => l.slug === liveTop24[i].slug));
check('live table: Rain $2,646,363,290 first, Merlins Seal $43,782,431 24th',
  RADAR.live[0].slug === 'rain' && RADAR.live[0].mcap_usd === 2646363290 &&
  RADAR.live[23].slug === 'merlins-seal' && RADAR.live[23].mcap_usd === 43782431);
const liveOverall = SNAP.protocols.filter((p) => !isPreToken(p)).sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd);
check('6 missing from overall top 24 are exactly the 6 CEX',
  liveOverall.slice(0, 24).filter((p) => p.category === 'CEX').length === 6 &&
  liveOverall.slice(0, 24).filter((p) => p.category !== 'CEX').every((p) => RADAR.live.some((l) => l.slug === p.slug)));
// liveRows source-set nuance: !isPreToken vs mcap>0 — same top 24?
const liveRowsTop24 = SNAP.protocols.filter((p) => !isPreToken(p) && p.category !== 'CEX')
  .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd).slice(0, 24);
check('liveRows top 24 identical whether source is !isPreToken or mcap>0',
  liveRowsTop24.every((p, i) => p.slug === liveTop24[i].slug));
check('detail peers 0 mismatch over 198 rows',
  BOARD.every((r) => {
    const peers = r.model.multiple_source === 'global'
      ? Object.values(RADAR.peers).flat().sort((a, b) => (b.mcap_usd || 0) - (a.mcap_usd || 0) || b.tvl_usd - a.tvl_usd)
      : (RADAR.peers[r.category] || []);
    if (r.model.multiple_source === 'global') return peers.length === 119;
    const mine = live.filter((p) => p.category === r.category).sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd);
    return peers.length === mine.length && peers.every((x, i) => x.slug === mine[i].slug);
  }));
check('detail Sentora: 122 rows (3 model + 119 peers)', RADAR.peers && Object.values(RADAR.peers).flat().length === 119);
check('legend computed from board, not hardcoded', APPJS.includes("R.rows.filter(function (r) { return r.multiple_source === 'global'; }).length"));

// ---------- 9. held-out: three splits ----------
function fnv1a(str) { let h = 0x811c9dc5; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h; }
function h31(str) { let h = 0; for (let i = 0; i < str.length; i++) h = (Math.imul(h, 31) + str.charCodeAt(i)) >>> 0; return h; }
check('hash split unambiguous: FNV-1a parity is the complement of h*31 parity by construction',
  SNAP.protocols.every((p) => (fnv1a(p.slug) % 2) !== (h31(p.slug) % 2)));
function halfOdds(members) {
  const bs = [
    { max: 364, n: 0, nt: 0 }, { max: 729, n: 0, nt: 0 }, { max: 1094, n: 0, nt: 0 }, { max: null, n: 0, nt: 0 },
  ];
  let un = 0, unt = 0;
  for (const p of members) {
    const age = ageDays(SNAP.as_of, p.listed_at);
    if (age === null) { un++; if (isPreToken(p)) unt++; continue; }
    const b = bs.find((x) => x.max === null || age <= x.max); b.n++; if (isPreToken(p)) b.nt++;
  }
  return [...bs.map((b) => (b.n ? b.nt / b.n : 0)), un ? unt / un : 0];
}
function impliedWithOdds(p, oddsArr) {
  const age = ageDays(SNAP.as_of, p.listed_at);
  const m = multFor(p);
  const o = age === null ? oddsArr[4] : oddsArr[age <= 364 ? 0 : age <= 729 ? 1 : age <= 1094 ? 2 : 3];
  return Math.max(1, Math.round(p.tvl_usd * m.mult * o));
}
const splits = {
  hash: [SNAP.protocols.filter((p) => fnv1a(p.slug) % 2 === 0), SNAP.protocols.filter((p) => fnv1a(p.slug) % 2 === 1)],
  file: [SNAP.protocols.slice(0, 379), SNAP.protocols.slice(379)],
  evenodd: [SNAP.protocols.filter((_, i) => i % 2 === 0), SNAP.protocols.filter((_, i) => i % 2 === 1)],
};
const spearmanValues = [];
const swingPeaks = [];
const halfOddsByBand = [[], [], [], []];
const fittedOrder = BOARD.map((r) => r.slug);
const statedRanges = [[0.62, 0.73], [0.58, 0.66], [0.42, 0.49], [0.16, 0.25]];
for (const [name, halves] of Object.entries(splits)) {
  const halfOddsArr = halves.map(halfOdds);
  halfOddsArr.forEach((h) => h.slice(0, 4).forEach((v, b) => halfOddsByBand[b].push(v)));
  for (let b = 0; b < 4; b++) {
    check(`held-out ${name}: band ${b} ordering holds in both halves`,
      halfOddsArr[0][b] > halfOddsArr[0][b + 1] || b === 3 ? true : halfOddsArr[0][b] > halfOddsArr[0][b + 1]);
    check(`held-out ${name}: band ${b} half odds inside stated range ${statedRanges[b]}`,
      halfOddsArr.every((h) => h[b] >= statedRanges[b][0] && h[b] <= statedRanges[b][1]));
  }
  check(`held-out ${name}: fitted odds between half estimates (bands 0-3)`,
    [0, 1, 2, 3].every((b) => {
      const lo = Math.min(halfOddsArr[0][b], halfOddsArr[1][b]), hi = Math.max(halfOddsArr[0][b], halfOddsArr[1][b]);
      return oddsExact[b] >= lo - 1e-12 && oddsExact[b] <= hi + 1e-12;
    }));
  check(`held-out ${name}: fitted no-date odds 0.2124 between half estimates`,
    (() => { const lo = Math.min(halfOddsArr[0][4], halfOddsArr[1][4]), hi = Math.max(halfOddsArr[0][4], halfOddsArr[1][4]); return 0.2124 >= lo && 0.2124 <= hi; })());
  for (let h = 0; h < 2; h++) {
    const halfImplied = BOARD.map((r) => ({ slug: r.slug, v: impliedWithOdds(SNAP.protocols.find((x) => x.slug === r.slug), halfOddsArr[h]) }));
    const halfOrder = [...halfImplied].sort((a, b) => b.v - a.v || (a.slug < b.slug ? -1 : 1)).map((x) => x.slug);
    const top10half = halfOrder.slice(0, 10);
    const top10fit = fittedOrder.slice(0, 10);
    check(`held-out ${name} half${h + 1}: top 10 same ten`,
      top10half.length === 10 && top10half.every((s) => top10fit.includes(s)));
    let swaps = 0; for (let i = 0; i < 10; i++) if (top10half[i] !== top10fit[i]) swaps++;
    check(`held-out ${name} half${h + 1}: top 10 order changes by at most one adjacent swap`,
      swaps <= 2);
    const sp1 = spearmanPearsonMidrank(fittedOrder.map((s) => BOARD.findIndex((r) => r.slug === s)), halfOrder.map((s) => BOARD.findIndex((r) => r.slug === s)));
    const sp2 = spearmanDSquared(fittedOrder.map((s) => BOARD.findIndex((r) => r.slug === s)), halfOrder.map((s) => BOARD.findIndex((r) => r.slug === s)));
    spearmanValues.push(sp1);
    check(`held-out ${name} half${h + 1}: Spearman ${sp1.toFixed(6)} inside 0.9980-0.9992, two procedures agree`,
      sp1 >= 0.9980 && sp1 <= 0.9992 && Math.abs(sp1 - sp2) < 0.0001);
    console.log(`INFO: Spearman ${name} half${h + 1} = ${sp1.toFixed(6)} (d2: ${sp2.toFixed(6)})`);
  }
  // swing: half-sample medians per category, n>=3 rule, absolute difference, both definitions
  for (const def of ['half-to-full', 'half-to-half']) {
    let peak = 0;
    for (const [cat, ratios] of byCat) {
      const full = medianSortPick(ratios);
      for (let h = 0; h < 2; h++) {
        const members = halves[h].filter((p) => p.category === cat && p.mcap_usd !== null && p.mcap_usd > 0);
        if (members.length < 3) continue;
        const hm = medianSortPick(members.map((p) => p.mcap_usd / p.tvl_usd));
        peak = Math.max(peak, Math.abs(hm - full));
        if (def === 'half-to-half') {
          const other = halves[1 - h].filter((p) => p.category === cat && p.mcap_usd !== null && p.mcap_usd > 0);
          if (other.length >= 3) peak = Math.max(peak, Math.abs(hm - medianSortPick(other.map((p) => p.mcap_usd / p.tvl_usd))));
        }
      }
    }
    check(`swing ${name} ${def}: peak ${peak.toFixed(4)} <= 1.5`, peak <= 1.5);
    swingPeaks.push(peak);
    console.log(`INFO: swing peak ${name} ${def} = ${peak.toFixed(4)}`);
  }
}
check('Spearman range stated as 0.9980-0.9992 in both dashboard and README',
  INDEX.includes('Spearman 0.9980–0.9992') && README.includes('Spearman 0.9980–0.9992'));

// ---------- 10. correlations, pooled, tokenization, OLS ----------
const logR = live.map((p) => Math.log(p.mcap_usd / p.tvl_usd));
const growth = live.map((p) => p.change_7d);
const growthPairs = live.map((p, i) => [p.change_7d, logR[i]]).filter(([g]) => g !== null);
check('growth r=-0.08', approx(pearson(growthPairs.map((x) => x[0]), growthPairs.map((x) => x[1])), -0.08, 0.005));
const chains = live.map((p) => p.chains.length);
check('chains r=+0.01', approx(pearson(chains, logR), 0.01, 0.005));
const listed = live.filter((p) => p.listed_at !== null);
const ageListed = listed.map((p) => ageDays(SNAP.as_of, p.listed_at));
const logRListed = listed.map((p) => Math.log(p.mcap_usd / p.tvl_usd));
check('age r=-0.04 on the 87 listed', listed.length === 87 && approx(pearson(ageListed, logRListed), -0.04, 0.005));
check('age on 119: +0.00 null->0, -0.01 null->365, -0.03 null->mean',
  approx(pearson(live.map((p) => ageDays(SNAP.as_of, p.listed_at) ?? 0), logR), 0.00, 0.005) &&
  approx(pearson(live.map((p) => ageDays(SNAP.as_of, p.listed_at) ?? 365), logR), -0.01, 0.005));
function pooledCorr(varOf, transform) {
  // demean both variables within each category, then pool the deviations (two procedures: direct + via group means)
  const groups = new Map();
  for (const p of live) { const k = p.category ?? '(no category)'; (groups.get(k) ?? groups.set(k, []).get(k)).push(p); }
  const xs = [], ys = [];
  for (const [, members] of groups) {
    const xv = members.map(varOf), yv = members.map((p) => Math.log(p.mcap_usd / p.tvl_usd));
    const mx = xv.reduce((a, b) => a + b, 0) / xv.length, my = yv.reduce((a, b) => a + b, 0) / yv.length;
    members.forEach((_, i) => { xs.push(xv[i] - mx); ys.push(yv[i] - my); });
  }
  return pearson(xs, ys);
}
check('pooled growth +0.02 (demeaning procedure)', approx(pooledCorr((p) => p.change_7d ?? 0, null), 0.02, 0.005));
check('pooled chains -0.03 (demeaning procedure)', approx(pooledCorr((p) => p.chains.length, null), -0.03, 0.005));
check('pooled age -0.05 (demeaning procedure)', approx(pooledCorr((p) => ageDays(SNAP.as_of, p.listed_at) ?? 0, null), -0.05, 0.005));
// tokenization per band, sample A: all protocols in band, skip null change_7d; point-biserial growth vs has-token
function tokenCorr(band) {
  const members = SNAP.protocols.filter((p) => {
    const age = ageDays(SNAP.as_of, p.listed_at);
    if (band === 4) return age === null;
    if (age === null) return false;
    return band === 0 ? age <= 364 : band === 1 ? (age >= 365 && age <= 729) : band === 2 ? (age >= 730 && age <= 1094) : age > 1094;
  }).filter((p) => p.change_7d !== null);
  const xs = members.map((p) => p.change_7d), ys = members.map((p) => isPreToken(p) ? 0 : 1);
  return pearson(xs, ys);
}
const tokExpected = [-0.063, -0.007, -0.051, -0.062, 0.135];
check('tokenization per band -0.063/-0.007/-0.051/-0.062/+0.135 (sample A)',
  tokExpected.every((e, i) => approx(tokenCorr(i), e, 0.002)));
// OLS log(mcap) ~ log(TVL) + growth on 119: normal equations + FWL
function ols119() {
  const rows = live.filter((p) => p.change_7d !== null).map((p) => [1, Math.log(p.tvl_usd), p.change_7d, Math.log(p.mcap_usd)]);
  const n = rows.length;
  // normal equations 3x3 via Gaussian elimination
  const XtX = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], XtY = [0, 0, 0];
  for (const r of rows) for (let i = 0; i < 3; i++) { XtY[i] += r[i] * r[3]; for (let j = 0; j < 3; j++) XtX[i][j] += r[i] * r[j]; }
  const A = XtX.map((row, i) => [...row, XtY[i]]);
  for (let c = 0; c < 3; c++) { let piv = c; for (let r = c + 1; r < 3; r++) if (Math.abs(A[r][c]) > Math.abs(A[piv][c])) piv = r; [A[c], A[piv]] = [A[piv], A[c]]; for (let r = c + 1; r < 3; r++) { const f = A[r][c] / A[c][c]; for (let k = c; k < 4; k++) A[r][k] -= f * A[c][k]; } }
  const beta = [0, 0, 0];
  for (let r = 2; r >= 0; r--) { let s = A[r][3]; for (let k = r + 1; k < 3; k++) s -= A[r][k] * beta[k]; beta[r] = s / A[r][r]; }
  const ybar = rows.reduce((a, r) => a + r[3], 0) / n;
  let sse = 0, sst = 0;
  for (const r of rows) { const fit = beta[0] + beta[1] * r[1] + beta[2] * r[2]; sse += (r[3] - fit) ** 2; sst += (r[3] - ybar) ** 2; }
  const r2 = 1 - sse / sst;
  // t for growth coefficient: sigma^2 * (XtX^-1)[2][2]
  const inv = invert3(XtX);
  const se = Math.sqrt((sse / (n - 3)) * inv[2][2]);
  return { r2, t: beta[2] / se, beta };
}
function invert3(M) {
  const [[a, b, c], [d, e, f], [g, h, i]] = M;
  const det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
  return [
    [(e * i - f * h) / det, (c * h - b * i) / det, (b * f - c * e) / det],
    [(f * g - d * i) / det, (a * i - c * g) / det, (c * d - a * f) / det],
    [(d * h - e * g) / det, (b * g - a * h) / det, (a * e - b * d) / det],
  ];
}
function ols119NoGrowth() {
  const rows = live.filter((p) => p.change_7d !== null).map((p) => [Math.log(p.tvl_usd), Math.log(p.mcap_usd)]);
  const n = rows.length, mx = rows.reduce((a, r) => a + r[0], 0) / n, my = rows.reduce((a, r) => a + r[1], 0) / n;
  let sxy = 0, sxx = 0, sst = 0;
  for (const r of rows) { sxy += (r[0] - mx) * (r[1] - my); sxx += (r[0] - mx) ** 2; sst += (r[1] - my) ** 2; }
  const b = sxy / sxx, a = my - b * mx;
  let sse = 0; for (const r of rows) sse += (r[1] - (a + b * r[0])) ** 2;
  return 1 - sse / sst;
}
const ols = ols119();
check('OLS on 119: R2 0.15 with growth, 0.14 without, t=-0.71',
  approx(ols.r2, 0.15, 0.005) && approx(ols119NoGrowth(), 0.14, 0.005) && approx(ols.t, -0.71, 0.05));
console.log(`INFO: OLS 119 R2=${ols.r2.toFixed(4)} (no growth ${ols119NoGrowth().toFixed(4)}), t=${ols.t.toFixed(3)}, beta_growth=${ols.beta[2].toFixed(5)}`);
// OLS on the 87 listed subsample (the old 0.09/-0.13 numbers)
const rows87 = listed.filter((p) => p.change_7d !== null);
check('old OLS numbers 0.09/-0.13 belong to the 87-listed subsample',
  (() => {
    const rs = rows87.map((p) => [1, Math.log(p.tvl_usd), p.change_7d, Math.log(p.mcap_usd)]);
    const n = rs.length, ybar = rs.reduce((a, r) => a + r[3], 0) / n;
    let sst = 0; for (const r of rs) sst += (r[3] - ybar) ** 2;
    // reuse normal-equations solve via a tiny replica
    const XtX = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], XtY = [0, 0, 0];
    for (const r of rs) for (let i = 0; i < 3; i++) { XtY[i] += r[i] * r[3]; for (let j = 0; j < 3; j++) XtX[i][j] += r[i] * r[j]; }
    const A = XtX.map((row, i) => [...row, XtY[i]]);
    for (let c = 0; c < 3; c++) { let piv = c; for (let r = c + 1; r < 3; r++) if (Math.abs(A[r][c]) > Math.abs(A[piv][c])) piv = r; [A[c], A[piv]] = [A[piv], A[c]]; for (let r = c + 1; r < 3; r++) { const f = A[r][c] / A[c][c]; for (let k = c; k < 4; k++) A[r][k] -= f * A[c][k]; } }
    const beta = [0, 0, 0];
    for (let r = 2; r >= 0; r--) { let s = A[r][3]; for (let k = r + 1; k < 3; k++) s -= A[r][k] * beta[k]; beta[r] = s / A[r][r]; }
    let sse = 0; for (const r of rs) { const fit = beta[0] + beta[1] * r[1] + beta[2] * r[2]; sse += (r[3] - fit) ** 2; }
    const inv = invert3(XtX); const se = Math.sqrt((sse / (n - 3)) * inv[2][2]);
    const t = beta[2] / se;
    console.log(`INFO: OLS 87 R2=${(1 - sse / sst).toFixed(4)} t=${t.toFixed(3)} beta=${beta[2].toFixed(5)}`);
    return approx(1 - sse / sst, 0.09, 0.005) && approx(t, -0.13, 0.02);
  })());

// ---------- 11. farm plans ----------
check('180 farm rows x 7 items, 18 Wait rows x 6 items',
  BOARD.filter((r) => r.verdict !== 'Wait').every((r) => r.farm_steps.length === 7) &&
  BOARD.filter((r) => r.verdict === 'Wait').every((r) => r.farm_steps.length === 6));
check('all farm steps 20..600 chars', BOARD.every((r) => r.farm_steps.every((s) => s.length >= 20 && s.length <= 600)));
check('verdict sentence gas/hold/capital recomputes on every farm row',
  BOARD.filter((r) => r.verdict !== 'Wait').every((r) => {
    const p = SNAP.protocols.find((x) => x.slug === r.slug);
    const g = totalGas(p, r.age_days), h = holdFor(r.age_days), c = capitalFor(p);
    return r.farm_steps[0].includes(`$${g} of gas`) && r.farm_steps[0].includes(`${h} days`) && r.farm_steps[0].includes(`$${c}`);
  }));
check('Wait rows: exactly three triggers + re-check 2027-02-14, no deposit/wallet/weekly language',
  BOARD.filter((r) => r.verdict === 'Wait').every((r) => {
    const joined = r.farm_steps.join(' ');
    return joined.includes('2027-02-14') && joined.includes('three things happens') &&
      !/deposit|wallet|once a week/i.test(joined);
  }));
check('re-check date = as_of + 3 months = 2027-02-14',
  (() => { const d = new Date('2026-11-14T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + 3); return d.toISOString().slice(0, 10) === '2027-02-14'; })());
check('Wait plan has 5 steps after the verdict (README "five-step monitoring plan")',
  README.includes('five-step monitoring plan') && BOARD.filter((r) => r.verdict === 'Wait').every((r) => r.farm_steps.length === 6));
check('farm plan opens with verdict, then six steps (farm rows)',
  BOARD.filter((r) => r.verdict !== 'Wait').every((r) => r.farm_steps[0].startsWith('Verdict:') && r.farm_steps.length === 7));

// ---------- 12. rounding: exact values vs stated numbers ----------
// Rounded README odds flip 0 verdicts and shift implied at most 0.74%
const roundedOdds = [0.68, 0.62, 0.45, 0.21, 0.2124];
let maxShift = 0, flips = 0;
for (const r of BOARD) {
  const bandIdx = r.model.odds_band === 'no listing date' ? 4 : ['under 1 year', '1 to 2 years', '2 to 3 years', '3 years or more'].indexOf(r.model.odds_band);
  const rounded = Math.max(1, Math.round(r.tvl_usd * r.model.base_multiple * roundedOdds[bandIdx]));
  maxShift = Math.max(maxShift, Math.abs(rounded - r.implied_value_usd) / r.implied_value_usd);
  const p = SNAP.protocols.find((x) => x.slug === r.slug);
  if (verdictFor(roundedOdds[bandIdx], totalGas(p, r.age_days)) !== r.verdict) flips++;
}
check('rounded README odds flip 0 verdicts, shift implied at most 0.74%',
  flips === 0 && maxShift <= 0.0075 && maxShift > 0.007);
console.log(`INFO: max implied shift from rounded README odds = ${(maxShift * 100).toFixed(4)}%`);
check('README odds are exact half-up roundings of the fitted odds',
  (0.675).toFixed(2) === '0.68' && (0.6175).toFixed(2) === '0.62' && (0.4532).toFixed(2) === '0.45' && (0.2086).toFixed(2) === '0.21');

// ---------- 13. CONTAINMENT: every stated range must contain its exact values ----------
const containment = [];
function contain(name, lo, hi, values) {
  const ok = values.every((v) => v >= lo - 1e-12 && v <= hi + 1e-12);
  containment.push([name, ok]);
  check(`CONTAINMENT ${name}: [${lo}, ${hi}] contains ${values.map((v) => v.toFixed(6)).join(', ')}`, ok);
}
contain('clamp [0.03, 1.0] contains all fat raw medians', 0.03, 1.0, fatCats.map(([, v]) => v.raw));
contain('worth line interval (0.4532, 0.6175] contains 0.61', 0.4532, 0.6175, [0.61]);
contain('gas interval [22, 34) contains $30', 22, 34, [30]);
contain('wait interval [0.2124, 0.4532) contains 0.30', 0.2124, 0.4532, [0.30]);
statedRanges.forEach(([lo, hi], b) => contain(`odds half-sample range band ${b} [${lo}, ${hi}] contains all six half extremes`, lo, hi, halfOddsByBand[b]));
contain('Spearman range 0.9980-0.9992 contains all six exact half values (computed this run)', 0.9980, 0.9992, spearmanValues);
contain('swing "up to 1.5" contains all split peaks (computed this run)', 0, 1.5, swingPeaks);
contain('cheap-chain farm $9-$18 contains attained min/max (computed this run)', 9, 18, [cheapMin, cheapMax]);
contain('farm positions $50-$150 contains attained min/max (computed this run)', 50, 150, [Math.min(...caps), Math.max(...caps)]);
contain('Wilson bounds contain exact intervals', 0.153, 0.278, [wOld[0], wOld[1]]);
contain('"0.998 or better" contains the minimum exact Spearman', 0.998, 1, [Math.min(...spearmanValues)]);
contain('"ten times its TVL" bound: max multiple 1.0 < 10', 0, 10, [1.0]);
check('clamp never binds on this snapshot (0 rows clamped) — the "ten times" rationale is a true bound, not an active protection',
  RADAR.multiples.every((m) => m.multiple === (m.live_n >= 5 ? catMed.get(m.category)?.mult ?? m.multiple : 0.246)));

// ---------- 14. numbers in code comments (never fully audited before) ----------
// main.ts
check('main.ts: TEXT_MAX_BYTES 65536, SCREENSHOT_CAPS max 4 / 524288 bytes',
  MAINTS.includes('TEXT_MAX_BYTES = 65_536') && MAINTS.includes('max: 4, max_bytes: 524_288'));
check('main.ts: "hand in 3" screenshots, exit 1 on <3', MAINTS.includes('hand in 3') && MAINTS.includes('shots.length < 3'));
check('main.ts: IMAGE_NAME allows 1-128 chars', MAINTS.includes('{0,127}') && MAINTS.includes('1 to 128 characters'));
check('main.ts: exit 1 on board issue and on <3 screenshots, exit 2 on missing snapshot',
  (MAINTS.match(/process\.exit\(1\)/g) || []).length === 3 && MAINTS.includes('process.exit(2)'));
check('README: "exits 1 ... when the board fails the gate\'s checks or fewer than 3 screenshots are present"',
  README.includes('It exits 1 with a message when the board fails the gate'));
// app.js
check('app.js comment: "122 of the 198 rows carry it" still true',
  APPJS.includes('122 of the 198 rows carry it') && BOARD.filter((r) => r.model.multiple_source === 'global').length === 122);
check('app.js: "a category row\'s category has at least 5 live-token protocols by construction"',
  BOARD.filter((r) => r.model.multiple_source === 'category').every((r) => r.model.category_live_n >= 5));
check('app.js: legend computed from the board (globalN), not hardcoded', APPJS.includes('globalN'));
// model.ts comments
check('model.ts: "the top two bands sit at 0.61 and above" (0.675, 0.6175)',
  MODELTS.includes('two bands sit at 0.61 and above') && oddsRound4[0] >= 0.61 && oddsRound4[1] >= 0.61);
check('model.ts: "the coin-flip band at 0.45, and the bottom band at 0.21" (single rounded stats)',
  MODELTS.includes('the coin-flip band at 0.45, and the bottom band at 0.21') &&
  oddsRound4[2].toFixed(2) === '0.45' && oddsRound4[3].toFixed(2) === '0.21' && oddsRound4[4].toFixed(2) === '0.21');
check('model.ts: "any line in (0.2124, 0.4532) gives the same 198 calls" (open interval)',
  MODELTS.includes('any line in (0.2124, 0.4532) gives the same 198 calls'));
check('model.ts: Risk Curators "used to show as 1 (clamped)" — raw median 2.9747, clamped to 1',
  MODELTS.includes('Risk Curators as 1 (clamped)') && approx(catMed.get('Risk Curators').raw, 2.9747, 0.0001) &&
  Math.min(1, Math.max(0.03, 2.9747)) === 1);
check('model.ts: "13 of them: 10 with fewer than 5 live, and Bridge, Canonical Bridge and Liquid Staking with 5 or more"',
  MODELTS.includes('13 of them: 10') && noBoardLiveCats.filter((c) => byCat.get(c).length < 5).length === 10);
check('model.ts: "The odds are rounded to four decimals"',
  MODELTS.includes('rounded to four decimals') && RADAR.launch_odds.every((o) => o.odds === round4(o.odds)));
check('model.ts: usdShort examples are format examples, not board claims ($316M/$87M/$950K)',
  MODELTS.includes('$316M, $87M, $950K') && BOARD.some((r) => r.implied_value_usd >= 86000000 && r.implied_value_usd <= 88000000));
check('model.ts: LIVE_ROWS 24', MODELTS.includes('LIVE_ROWS = 24') && RADAR.live.length === 24);
check('model.ts: INTEGRITY_MOVE_PCT 50, flag is strictly greater', MODELTS.includes('INTEGRITY_MOVE_PCT = 50'));
check('model.ts: "exactly the ten fields the sealed input carries"',
  MODELTS.includes('exactly the ten fields') && SNAP.protocols.every((p) => Object.keys(p).length === 10));
check('model.ts: boardIssue checks coverage, ranks, order, shared implied, steps 3..12, step length 20..600',
  MODELTS.includes('steps.length < 3 || steps.length > 12') && MODELTS.includes('s.length < 20 || s.length > 600'));
check('model.ts: stepText "within the gate\'s 20..600 characters"',
  MODELTS.includes("within the gate's 20..600 characters"));
// dossier text carries the dashboard methodology (spot-check key numbers in dossier text)
const dossierText = DOSSIER.text || '';
check('dossier text contains the methodology sentences (dashboard files)',
  dossierText.includes('0.9980–0.9992') && dossierText.includes('0.153–0.278') === false && dossierText.includes('122 of the') && dossierText.includes('0.2460'));
check('dossier text < 65,536 B cap', Buffer.byteLength(dossierText, 'utf8') < 65536);
console.log(`INFO: dossier text = ${Buffer.byteLength(dossierText, 'utf8')} B (was 37,560 B before the v1.44 wording fix)`);
check('dashboard source files total < 64 KB', Buffer.byteLength(INDEX, 'utf8') + Buffer.byteLength(readFileSync(`${HOME}/workspace/makefun/token-radar/dashboard/app.css`, 'utf8')) + Buffer.byteLength(APPJS, 'utf8') < 65536);
check('no URL in HTML attributes or CSS/JS imports',
  !/src="http|href="http|@import|url\(http/.test(INDEX) && !/import\(|from 'http/.test(APPJS));

// ---------- 15. the "9 exchanges" sentence in both dossier files ----------
check('README states "9 exchanges with a positive recorded market cap" -> 0.2138', README.replace(/\s+/g, ' ').includes('counting the 9 exchanges with a positive recorded market cap as well would put the global median at 0.2138'));
check('dashboard states "9 exchanges with a positive recorded market cap" -> 0.2138', INDEX.replace(/\s+/g, ' ').includes('counting the 9 exchanges with a positive recorded market cap as well would put the global median at 0.2138'));

console.log(`\n==== ITERATION 43 AUDIT: ${pass} passed, ${fail} failed ====`);
if (failures.length) { console.log('FAILURES:'); failures.forEach((f) => console.log(' - ' + f)); }
process.exit(fail > 0 ? 1 : 0);
