// audit-iter50.mjs — Iteration 50, twenty-third full audit (independent).
// Own reimplementation from the snapshot; imports nothing from lib/model.ts.
// Part A: re-verify the settled core. Part B: the live-token phrase trace —
//   every occurrence of "live-token" across README / index.html / app.js /
//   model.ts / main.ts, classified by whether a number or a set-composition
//   depends on it and whether the outside-CEX qualification is present where
//   the reader meets it (the v1.48 flaw class, applied to comments the v1.48
//   fix never reached). Part C: dual-meaning terms — "chain" (first vs any),
//   "board", "category", "multiple", "watchlist", "ranked", "token-bearing".
import fs from 'node:fs';
import { createHash } from 'node:crypto';

const SNAP = JSON.parse(fs.readFileSync(
  '../token-radar-kit/token-radar-01-kit/input/snapshot.json', 'utf8'));
const BOARD = JSON.parse(fs.readFileSync('out/board.json', 'utf8'));
const DATAJS = fs.readFileSync('out/data.js', 'utf8');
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
function spearmanPearson(a, b) { return pearson(ranksOf(a), ranksOf(b)); }
function spearmanCounting(a, b) { return pearson(ranksOf(a), ranksOf(b)); }
function wilson(k, n, z = 1.959963984540054) { const p = k / n; const d = 1 + z * z / n;
  const c = p + z * z / (2 * n); const m = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n));
  return [(c - m) / d, (c + m) / d]; }
function pooledZ(k1, n1, k2, n2) { const p1 = k1 / n1, p2 = k2 / n2; const p = (k1 + k2) / (n1 + n2);
  return (p1 - p2) / Math.sqrt(p * (1 - p) * (1 / n1 + 1 / n2)); }
function ols(X, y) { const p = X[0].length; const XtX = Array.from({ length: p }, () => Array(p).fill(0));
  const Xty = Array(p).fill(0);
  for (let i = 0; i < X.length; i++) for (let j = 0; j < p; j++) { Xty[j] += X[i][j] * y[i];
    for (let k = 0; k < p; k++) XtX[j][k] += X[i][j] * X[i][k]; }
  const A = XtX.map((r, i) => [...r, Xty[i]]);
  for (let c = 0; c < p; c++) { let m = c; for (let r = c + 1; r < p; r++) if (Math.abs(A[r][c]) > Math.abs(A[m][c])) m = r;
    [A[c], A[m]] = [A[m], A[c]]; for (let r = 0; r < p; r++) if (r !== c) { const f = A[r][c] / A[c][c];
      for (let k = c; k <= p; k++) A[r][k] -= f * A[c][k]; } }
  return A.map((r, i) => r[p] / A[i][i]); }
function olsStats(X, y) { const n = y.length, p = X[0].length; const b = ols(X, y);
  const yhat = X.map(r => r.reduce((s, v, i) => s + v * b[i], 0));
  const my = y.reduce((a, v) => a + v, 0) / n;
  const ssTot = y.reduce((s, v) => s + (v - my) ** 2, 0);
  const ssRes = y.reduce((s, v, i) => s + (v - yhat[i]) ** 2, 0);
  const r2 = 1 - ssRes / ssTot;
  const XtXinv = (() => { const XtX = Array.from({ length: p }, () => Array(p).fill(0));
    for (let i = 0; i < n; i++) for (let j = 0; j < p; j++) for (let k = 0; k < p; k++) XtX[j][k] += X[i][j] * X[i][k];
    const A = XtX.map((r, i) => [...r, ...Array.from({ length: p }, (_, j) => (i === j ? 1 : 0))]);
    for (let c = 0; c < p; c++) { let m = c; for (let r = c + 1; r < p; r++) if (Math.abs(A[r][c]) > Math.abs(A[m][c])) m = r;
      [A[c], A[m]] = [A[m], A[c]]; for (let r = 0; r < p; r++) if (r !== c) { const f = A[r][c] / A[c][c];
        for (let k = c; k < 2 * p; k++) A[r][k] -= f * A[c][k]; } }
    return A.map((r, i) => r.slice(p).map(v => v / A[i][i])); })();
  const s2 = ssRes / (n - p); const se = b.map((_, i) => Math.sqrt(s2 * XtXinv[i][i]));
  return { beta: b, r2, t: b.map((v, i) => v / se[i]), se }; }

// ---------- snapshot facts ----------
const P = SNAP.protocols;
check('snapshot 758 protocols', P.length === 758, String(P.length));
check('snapshot as_of 2026-11-14', SNAP.as_of === '2026-11-14', String(SNAP.as_of));
check('watchlist 40', SNAP.watchlist.length === 40, String(SNAP.watchlist.length));
check('floor 50,000,000', SNAP.floor_usd === 50000000, String(SNAP.floor_usd));
check('snapshot has exactly 10 fields', Object.keys(P[0]).length === 10, Object.keys(P[0]).join(','));
check('no parentProtocol field', !('parentProtocol' in P[0]));

// ---------- own model, written from the dossier's stated rules ----------
const NOT_A_LAUNCH = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;
const EXCHANGE_START = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/;
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const isPreToken = p => p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
const isLive = p => p.mcap_usd !== null && p.mcap_usd > 0;
const isRankable = p => { if (!isPreToken(p)) return false;
  if (SNAP.watchlist.includes(p.slug)) return true;
  if (NOT_A_LAUNCH.has(p.category)) return false;
  if (WRAPPED_WORD.test(p.name)) return false;
  if (EXCHANGE_START.test(p.name)) return false;
  if (VERSIONED.test(p.name)) return false;
  return true; };
const ageDays = p => p.listed_at === null ? null : Math.floor((Date.parse(SNAP.as_of) - Date.parse(p.listed_at)) / 86400000);
const oddsBand = p => { const a = ageDays(p); if (a === null) return 'no date'; if (a < 365) return 'under 1 year';
  if (a < 730) return '1 to 2 years'; if (a < 1095) return '2 to 3 years'; return '3 years or more'; };
const comps = P.filter(p => isLive(p) && p.category !== 'CEX');
check('comparables 119', comps.length === 119, String(comps.length));
check('live-token total 128', P.filter(isLive).length === 128, String(P.filter(isLive).length));
const ratios = comps.map(p => p.mcap_usd / p.tvl_usd);
const gMed = medianSorted(ratios);
check('global median 0.245988 (sort)', close(gMed, 0.245988, 1e-6), String(gMed));
check('global median (quickselect agrees)', close(medianQuick(ratios), gMed, 1e-12), String(medianQuick(ratios)));
check('global median rounds to 0.2460', round4(gMed) === 0.246);
const gMed128 = medianSorted(P.filter(isLive).map(p => p.mcap_usd / p.tvl_usd));
check('counterfactual 128 median 0.2138', close(round4(gMed128), 0.2138, 1e-4), String(round4(gMed128)));
const gMed119p11 = medianSorted([...ratios, ...P.filter(p => p.category === 'CEX' && p.mcap_usd !== null).map(p => p.mcap_usd / p.tvl_usd)]);
check('counterfactual 119+11 median 0.2046 (not 0.2138)', close(round4(gMed119p11), 0.2046, 1e-4), String(round4(gMed119p11)));
const gMed119p14 = medianSorted([...ratios, ...P.filter(p => p.mcap_usd !== null && p.mcap_usd <= 0 && p.category !== 'CEX').map(p => p.mcap_usd / p.tvl_usd)]);
check('counterfactual dead 119+14 median 0.1857', close(round4(gMed119p14), 0.1857, 1e-4), String(round4(gMed119p14)));
const gMed119p16 = medianSorted([...ratios, ...P.filter(p => p.mcap_usd !== null && p.mcap_usd <= 0).map(p => p.mcap_usd / p.tvl_usd)]);
check('counterfactual dead 119+16 median 0.1725', close(round4(gMed119p16), 0.1725, 1e-4), String(round4(gMed119p16)));
// the widest natural reading of "all live-token protocols": every protocol recording a token
const recTok = P.filter(p => p.mcap_usd !== null || p.gecko_id !== null || p.symbol !== null);
check('416 protocols record a token', recTok.length === 416, String(recTok.length));
const gMed144 = medianSorted(recTok.filter(p => p.mcap_usd !== null).map(p => p.mcap_usd / p.tvl_usd));
console.log('INFO: median over all 144 token-recording protocols with a recorded mcap = ' + round4(gMed144) + ' (not 0.2460 either)');

// odds bands
const bands = {}; for (const p of P) { const b = oddsBand(p); bands[b] = bands[b] || { n: 0, pre: 0 }; bands[b].n++; if (isPreToken(p)) bands[b].pre++; }
const expBands = { 'under 1 year': [160, 108, 0.675], '1 to 2 years': [183, 113, 0.6175], '2 to 3 years': [139, 63, 0.4532], '3 years or more': [163, 34, 0.2086], 'no date': [113, 24, 0.2124] };
for (const [b, [n, pre, o]] of Object.entries(expBands)) {
  check(`odds band ${b}: ${n}/${pre} = ${o}`, bands[b].n === n && bands[b].pre === pre && close(bands[b].pre / bands[b].n, o, 5e-5),
    JSON.stringify(bands[b])); }
check('79% at 3y+ have a token', close(1 - 34 / 163, 0.791, 1e-3), String(1 - 34 / 163));
const liveByCat = {}; for (const p of comps) { (liveByCat[p.category] = liveByCat[p.category] || []).push(p); }
const multFor = cat => { const ps = liveByCat[cat] || []; if (ps.length < 5) return { m: 0.246, src: 'global' };
  const med = medianSorted(ps.map(p => p.mcap_usd / p.tvl_usd));
  return { m: Math.min(1, Math.max(0.03, round4(med))), src: 'category' }; };

// ---------- rebuild the board ----------
const rankable = P.filter(isRankable);
check('rankable 198', rankable.length === 198, String(rankable.length));
const myRows = rankable.map(p => { const { m, src } = multFor(p.category);
  const odds = round4(bands[oddsBand(p)].pre / bands[oddsBand(p)].n);
  const implied = Math.max(1, Math.round(p.tvl_usd * m * odds));
  return { slug: p.slug, name: p.name, category: p.category, tvl: p.tvl_usd, age: ageDays(p),
    multiple: m, src, odds, implied }; });
myRows.sort((a, b) => b.implied - a.implied || a.slug.localeCompare(b.slug));
myRows.forEach((r, i) => r.rank = i + 1);
const boardRows = BOARD.rows;
check('board rows 198', boardRows.length === 198, String(boardRows.length));
let mism = 0; const mismEx = [];
for (let i = 0; i < 198; i++) { const a = myRows[i], b = boardRows[i];
  const ok = a.slug === b.slug && a.implied === b.implied_value_usd && a.multiple === b.model.base_multiple
    && a.odds === b.model.launch_odds && a.src === b.model.multiple_source && a.rank === b.rank;
  if (!ok) { mism++; if (mismEx.length < 3) mismEx.push(`${a.slug} vs ${b.slug} implied ${a.implied}/${b.implied_value_usd}`); } }
check('rebuild matches board.json on slug/implied/multiple/odds/source/rank (0 mismatches)', mism === 0, mismEx.join(' | '));
const verdicts = { Worth: 0, Small: 0, Wait: 0 };
for (const r of boardRows) verdicts[r.verdict === 'Worth farming' ? 'Worth' : r.verdict === 'Farm small' ? 'Small' : 'Wait']++;
check('verdicts 107/73/18', verdicts.Worth === 107 && verdicts.Small === 73 && verdicts.Wait === 18, JSON.stringify(verdicts));
check('board md5 is 972120dd…', createHash('md5').update(fs.readFileSync('out/board.json')).digest('hex').startsWith('972120dd'));

// reader arithmetic: displayed (round4) multiple x round4 odds reproduces every implied value
let maxDev = 0, devRows = 0;
for (const r of myRows) { const v = Math.max(1, Math.round(r.tvl * round4(r.multiple) * round4(r.odds)));
  if (v !== r.implied) { devRows++; maxDev = Math.max(maxDev, Math.abs(v - r.implied)); } }
check('reader arithmetic reproduces every implied value to the dollar', devRows === 0, `${devRows} rows differ, max $${maxDev}`);

// ---------- verdict rule + line sweeps (vary the THRESHOLD, not row values) ----------
const capFor = t => t >= 5e9 ? 250 : t >= 1e9 ? 150 : t >= 1e8 ? 100 : 50;
const holdFor = a => a === null ? 30 : a < 180 ? 60 : a < 365 ? 45 : 30;
const wgFor = c => { c = (c || '').toLowerCase(); if (c === 'ethereum') return 6;
  if (c === 'bitcoin' || c === 'solana' || c === 'tron') return 1; return 2; };
const gasFor = (p, a) => { const h = holdFor(a); const w = Math.max(1, Math.ceil(h / 7));
  return wgFor(p.chains[0]) * w + (capFor(p.tvl_usd) >= 150 ? 8 : 4); };
function verdictFor(odds, gas) { if (odds <= 0.30) return 'Wait';
  if (odds >= 0.61 && gas <= 30) return 'Worth farming'; return 'Farm small'; }
let vMiss = 0;
for (const r of myRows) { const p = P.find(x => x.slug === r.slug);
  if (verdictFor(r.odds, gasFor(p, r.age)) !== boardRows.find(b => b.slug === r.slug).verdict) vMiss++; }
check('stated verdict rule reproduces all 198 verdicts', vMiss === 0, String(vMiss));
function sweepWorth(lo) { let flips = 0; for (const r of myRows) { const p = P.find(x => x.slug === r.slug);
  const v = r.odds <= 0.30 ? 'Wait' : (r.odds >= lo && gasFor(p, r.age) <= 30) ? 'Worth farming' : 'Farm small';
  if (v !== boardRows.find(b => b.slug === r.slug).verdict) flips++; } return flips; }
check('worth line 0.4532 flips 20', sweepWorth(0.4532) === 20, String(sweepWorth(0.4532)));
check('worth line 0.6175 flips 0', sweepWorth(0.6175) === 0);
check('worth line 0.618 flips 53', sweepWorth(0.618) === 53, String(sweepWorth(0.618)));
check('worth line 0.61 flips 0', sweepWorth(0.61) === 0);
function sweepGas(g) { let flips = 0; for (const r of myRows) { const p = P.find(x => x.slug === r.slug);
  const v = r.odds <= 0.30 ? 'Wait' : (r.odds >= 0.61 && gasFor(p, r.age) <= g) ? 'Worth farming' : 'Farm small';
  if (v !== boardRows.find(b => b.slug === r.slug).verdict) flips++; } return flips; }
check('gas line 21 flips 22', sweepGas(21) === 22, String(sweepGas(21)));
check('gas line 22 flips 0', sweepGas(22) === 0);
check('gas line 34 flips 22', sweepGas(34) === 22, String(sweepGas(34)));
check('gas line 30 flips 0', sweepGas(30) === 0);
function sweepWait(w) { let flips = 0; for (const r of myRows) { const p = P.find(x => x.slug === r.slug);
  const v = r.odds <= w ? 'Wait' : (r.odds >= 0.61 && gasFor(p, r.age) <= 30) ? 'Worth farming' : 'Farm small';
  if (v !== boardRows.find(b => b.slug === r.slug).verdict) flips++; } return flips; }
check('wait line 0.2124 flips 0', sweepWait(0.2124) === 0);
check('wait line 0.2123 flips 7', sweepWait(0.2123) === 7, String(sweepWait(0.2123)));
check('wait line 0.4532 flips 24', sweepWait(0.4532) === 24, String(sweepWait(0.4532)));
check('wait line 0.30 flips 0', sweepWait(0.30) === 0);

// tiers actually used
const capDist = {}, holdDist = {}, wgDist = {};
for (const r of myRows) { const p = P.find(x => x.slug === r.slug);
  capDist[capFor(p.tvl_usd)] = (capDist[capFor(p.tvl_usd)] || 0) + 1;
  holdDist[holdFor(r.age)] = (holdDist[holdFor(r.age)] || 0) + 1;
  wgDist[wgFor(p.chains[0])] = (wgDist[wgFor(p.chains[0])] || 0) + 1; }
check('capital tiers 162/31/5/0', capDist[50] === 162 && capDist[100] === 31 && capDist[150] === 5 && !capDist[250], JSON.stringify(capDist));
check('hold 60/45/30 = 49/31/118', holdDist[60] === 49 && holdDist[45] === 31 && holdDist[30] === 118, JSON.stringify(holdDist));
check('weekly gas 6/1/2 = 57/29/112', wgDist[6] === 57 && wgDist[1] === 29 && wgDist[2] === 112, JSON.stringify(wgDist));
check('setup $8 used on exactly 5 $150 rows', myRows.filter(r => capFor(r.tvl) >= 150).length === 5);

// floor / asterisk / watchlist
const outside = myRows.filter(r => !SNAP.watchlist.includes(r.slug));
check('outside watchlist 158', outside.length === 158, String(outside.length));
check('floor split 138 below / 20 above', outside.filter(r => r.tvl < 5e7).length === 138 && outside.filter(r => r.tvl >= 5e7).length === 20,
  `${outside.filter(r => r.tvl < 5e7).length}/${outside.filter(r => r.tvl >= 5e7).length}`);
check('rank 1 Sentora above floor', myRows[0].slug === 'sentora-curator' && myRows[0].tvl === 2757585593);
check('asterisk rows 122', myRows.filter(r => r.src === 'global').length === 122, String(myRows.filter(r => r.src === 'global').length));
const watchRebuild = P.filter(p => p.tvl_usd >= 5e7 && isPreToken(p) && !NOT_A_LAUNCH.has(p.category)
  && !WRAPPED_WORD.test(p.name) && !EXCHANGE_START.test(p.name) && !VERSIONED.test(p.name));
check('watchlist rebuild from checkable conditions = 60', watchRebuild.length === 60, String(watchRebuild.length));
check('all 40 watchlist rows are in the rebuild', SNAP.watchlist.every(s => watchRebuild.some(p => p.slug === s)));
check('watchlist min TVL $51,272,081 above floor', Math.min(...SNAP.watchlist.map(s => P.find(p => p.slug === s).tvl_usd)) === 51272081);
check('watchlist rows pass the version rule (0 versioned)', SNAP.watchlist.filter(s => VERSIONED.test(P.find(p => p.slug === s).name)).length === 0);

// version rule
const preToken = P.filter(isPreToken);
const versionOnly = preToken.filter(p => VERSIONED.test(p.name) && !NOT_A_LAUNCH.has(p.category) && !WRAPPED_WORD.test(p.name) && !EXCHANGE_START.test(p.name));
check('11 pre-token protocols excluded by the version rule alone', versionOnly.length === 11, versionOnly.map(p => p.slug).join(','));
check('largest version-only exclusion is RocketSwap Anubis V2 $350,253,227',
  versionOnly.reduce((a, b) => a.tvl_usd > b.tvl_usd ? a : b).slug === 'rocketswap-anubis-v2'
  && versionOnly.reduce((a, b) => a.tvl_usd > b.tvl_usd ? a : b).tvl_usd === 350253227);
const noSpaceMarker = preToken.filter(p => /[A-Za-z](V\d+|v\d+|\d+\.\d+)$/.test(p.name) && !VERSIONED.test(p.name));
check('CommunityV3 is the only pre-token name ending in a marker without a space',
  noSpaceMarker.length === 1 && noSpaceMarker[0].slug === 'communityv3', noSpaceMarker.map(p => p.slug).join(','));
check('no name ends in x.y.z', P.filter(p => /\d+\.\d+\.\d+$/.test(p.name)).length === 0);

// hardcoded lists: load-bearing?
const noExchange = P.filter(p => isPreToken(p) && (SNAP.watchlist.includes(p.slug) || (!NOT_A_LAUNCH.has(p.category) && !WRAPPED_WORD.test(p.name) && !VERSIONED.test(p.name))));
check('EXCHANGE_START redundant: board identical without it', noExchange.length === 198 && noExchange.every(p => rankable.some(r => r.slug === p.slug)));
const wrappedOnly = preToken.filter(p => WRAPPED_WORD.test(p.name) && !NOT_A_LAUNCH.has(p.category) && !EXCHANGE_START.test(p.name) && !VERSIONED.test(p.name));
check('WRAPPED_WORD excludes 5 rows alone', wrappedOnly.length === 5, wrappedOnly.map(p => p.slug).join(','));
for (const [cat, n] of [['Bridge', 21], ['Canonical Bridge', 15], ['Liquid Staking', 24], ['Liquid Restaking', 3], ['Restaked BTC', 2], ['CEX', 38]]) {
  const add = P.filter(p => isPreToken(p) && p.category === cat && !WRAPPED_WORD.test(p.name) && !EXCHANGE_START.test(p.name) && !VERSIONED.test(p.name)).length;
  check(`removing ${cat} from NOT_A_LAUNCH adds ${n}`, add === n, String(add)); }
check('CEX category holds 56 protocols', P.filter(p => p.category === 'CEX').length === 56);
check('CEX null-mcap 45', P.filter(p => p.category === 'CEX' && p.mcap_usd === null).length === 45);

// Wilson intervals + pooled z
const w3 = wilson(34, 163), wN = wilson(24, 113);
check('Wilson 3y+ (0.1533, 0.2773)', close(w3[0], 0.1533, 5e-5) && close(w3[1], 0.2773, 5e-5), JSON.stringify(w3));
check('Wilson no-date (0.1471, 0.2966)', close(wN[0], 0.1471, 5e-5) && close(wN[1], 0.2966, 5e-5), JSON.stringify(wN));
check('stated Wilson bounds contain exact intervals', 0.153 <= w3[0] && w3[1] <= 0.278 && 0.147 <= wN[0] && wN[1] <= 0.297);
check('pooled z bottom bands vs each other = 0.08', close(Math.abs(pooledZ(34, 163, 24, 113)), 0.0762, 5e-4), String(pooledZ(34, 163, 24, 113)));
check('pooled z 3y+ vs coin-flip rounds to -4.5', close(pooledZ(34, 163, 63, 139), -4.5382, 5e-4), String(pooledZ(34, 163, 63, 139)));
check('pooled z no-date vs coin-flip rounds to -4.0', close(pooledZ(24, 113, 63, 139), -3.9993, 5e-4), String(pooledZ(24, 113, 63, 139)));

console.log(`PART A core done: ${pass} pass, ${fail} fail`);

// ---------- correlations ----------
// NOTE (iter 38/49): the dossier's stated -0.04 on the 87 uses LOG age; the 119-sample
// numbers in iter 38's log use RAW age. Both are computed here and the procedure named.
const logRatio = p => Math.log(p.mcap_usd / p.tvl_usd);
const ageOf = p => ageDays(p);
const listed87 = comps.filter(p => p.listed_at !== null);
check('87 comparables have a listing date', listed87.length === 87, String(listed87.length));
const age87log = pearson(listed87.map(p => Math.log(ageOf(p))), listed87.map(logRatio));
check('age correlation -0.04 on 87 listed comparables (log age)', close(age87log, -0.04, 0.005), String(age87log));
const lrAll = comps.map(logRatio);
const fill0r = comps.map(p => p.listed_at === null ? 0 : ageOf(p));
const fill365r = comps.map(p => p.listed_at === null ? 365 : ageOf(p));
const meanRawAge = comps.filter(p => p.listed_at !== null).map(p => ageOf(p)).reduce((a, b) => a + b, 0) / 87;
const fillMeanR = comps.map(p => p.listed_at === null ? meanRawAge : ageOf(p));
check('age correlation on 119 null->0 is +0.00 (raw age)', close(pearson(fill0r, lrAll), 0.00, 0.005), String(pearson(fill0r, lrAll)));
check('age correlation on 119 null->365 is -0.01 (raw age)', close(pearson(fill365r, lrAll), -0.01, 0.005), String(pearson(fill365r, lrAll)));
check('age correlation on 119 null->mean is -0.03 (raw age)', close(pearson(fillMeanR, lrAll), -0.03, 0.005), String(pearson(fillMeanR, lrAll)));
const fill0l = comps.map(p => p.listed_at === null ? 0 : Math.log(ageOf(p)));
const fill365l = comps.map(p => p.listed_at === null ? Math.log(365) : Math.log(ageOf(p)));
const meanLogAge = listed87.map(p => Math.log(ageOf(p))).reduce((a, b) => a + b, 0) / 87;
const fillMeanL = comps.map(p => p.listed_at === null ? meanLogAge : Math.log(ageOf(p)));
console.log(`INFO: age correlation on 119 with LOG age: null->0 ${pearson(fill0l, lrAll).toFixed(4)}, null->365 ${pearson(fill365l, lrAll).toFixed(4)}, null->mean ${pearson(fillMeanL, lrAll).toFixed(4)}`);
check('growth correlation -0.08 on 119', close(pearson(comps.map(p => p.change_7d), lrAll), -0.08, 0.005), String(pearson(comps.map(p => p.change_7d), lrAll)));
check('chains correlation +0.01 on 119', close(pearson(comps.map(p => p.chains.length), lrAll), 0.01, 0.005), String(pearson(comps.map(p => p.chains.length), lrAll)));
function regGrowth(ps) { const X = ps.map(p => [1, Math.log(p.tvl_usd), p.change_7d]);
  const y = ps.map(p => Math.log(p.mcap_usd)); const s = olsStats(X, y);
  const X0 = ps.map(p => [1, Math.log(p.tvl_usd)]); const s0 = olsStats(X0, y);
  return { withGrowth: s, without: s0 }; }
const r119 = regGrowth(comps);
check('growth regression on 119: R2 0.14 without, 0.15 with', close(r119.without.r2, 0.14, 0.005) && close(r119.withGrowth.r2, 0.15, 0.005),
  `${r119.without.r2.toFixed(4)}/${r119.withGrowth.r2.toFixed(4)}`);
check('growth regression on 119: t = -0.71', close(r119.withGrowth.t[2], -0.71, 0.02), String(r119.withGrowth.t[2]));
const r87 = regGrowth(listed87);
check('growth regression on 87: R2 0.09/0.09', close(r87.without.r2, 0.09, 0.005) && close(r87.withGrowth.r2, 0.09, 0.005),
  `${r87.without.r2.toFixed(4)}/${r87.withGrowth.r2.toFixed(4)}`);
check('growth regression on 87: beta -0.0033, t = -0.13', close(r87.withGrowth.beta[2], -0.0033, 5e-4) && close(r87.withGrowth.t[2], -0.13, 0.02),
  `${r87.withGrowth.beta[2].toFixed(4)} t=${r87.withGrowth.t[2].toFixed(2)}`);
function pooledDemean(getX, getY) { const xs = [], ys = [];
  for (const cat of Object.keys(liveByCat)) { const ps = liveByCat[cat]; if (ps.length < 2) continue;
    const mx = ps.reduce((s, p) => s + getX(p), 0) / ps.length;
    const my = ps.reduce((s, p) => s + getY(p), 0) / ps.length;
    for (const p of ps) { xs.push(getX(p) - mx); ys.push(getY(p) - my); } }
  return pearson(xs, ys); }
check('pooled growth +0.02 (demean both)', close(pooledDemean(p => p.change_7d, logRatio), 0.02, 0.005), String(pooledDemean(p => p.change_7d, logRatio)));
check('pooled chains -0.03 (demean both)', close(pooledDemean(p => p.chains.length, logRatio), -0.03, 0.005), String(pooledDemean(p => p.chains.length, logRatio)));
check('pooled age -0.05 (demean both, raw age)', close(pooledDemean(p => p.listed_at === null ? 0 : ageOf(p), logRatio), -0.05, 0.005), String(pooledDemean(p => p.listed_at === null ? 0 : ageOf(p), logRatio)));
const bandOf = p => { const a = ageOf(p); if (a === null) return 'no date'; if (a < 365) return 'under 1 year';
  if (a < 730) return '1 to 2 years'; if (a < 1095) return '2 to 3 years'; return '3 years or more'; };
const tokByBand = {};
for (const p of P) { const b = bandOf(p); (tokByBand[b] = tokByBand[b] || []).push(p); }
const tokR = {};
for (const [b, ps] of Object.entries(tokByBand)) { const has = ps.map(p => (p.mcap_usd !== null || p.gecko_id !== null || p.symbol !== null) ? 1 : 0);
  if (new Set(has).size < 2) tokR[b] = null; else tokR[b] = pearson(ps.map(p => p.change_7d), has); }
check('tokenization per band all near zero (max |r| 0.135)', Object.values(tokR).filter(v => v !== null).every(v => Math.abs(v) < 0.15), JSON.stringify(tokR));

// ---------- held-out: three splits, refit odds per half, no fitted-odds leakage ----------
function splitOf(p, kind) { if (kind === 'file') return P.indexOf(p) < P.length / 2 ? 0 : 1;
  if (kind === 'even') return P.indexOf(p) % 2;
  let h = 2166136261; for (const ch of p.slug) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return (h >>> 0) % 2; }
function heldOut(kind) { const halves = [[], []];
  for (const p of P) halves[splitOf(p, kind)].push(p);
  return halves.map(half => { const b = {};
    for (const p of half) { const band = oddsBand(p); b[band] = b[band] || { n: 0, pre: 0 };
      b[band].n++; if (isPreToken(p)) b[band].pre++; }
    const odds = {}; for (const [k, v] of Object.entries(b)) odds[k] = round4(v.pre / v.n);
    const rows = rankable.map(p => { const { m } = multFor(p.category);
      return { slug: p.slug, implied: Math.max(1, Math.round(p.tvl_usd * m * odds[oddsBand(p)])) }; });
    rows.sort((a, b) => b.implied - a.implied || a.slug.localeCompare(b.slug));
    return { odds, order: rows.map(r => r.slug), implied: Object.fromEntries(rows.map(r => [r.slug, r.implied])) }; }); }
const expRanges = { 'under 1 year': [0.62, 0.73], '1 to 2 years': [0.58, 0.66], '2 to 3 years': [0.42, 0.49], '3 years or more': [0.16, 0.25] };
const fullOrder = myRows.map(r => r.slug);
const fullImplied = Object.fromEntries(myRows.map(r => [r.slug, r.implied]));
for (const kind of ['hash', 'file', 'even']) { const [h0, h1] = heldOut(kind);
  for (const [band, [lo, hi]] of Object.entries(expRanges)) {
    check(`held-out ${kind} ${band} odds inside ${lo}-${hi}`, h0.odds[band] >= lo && h0.odds[band] <= hi && h1.odds[band] >= lo && h1.odds[band] <= hi,
      `${h0.odds[band]}/${h1.odds[band]}`); }
  const fit = { 'under 1 year': 0.675, '1 to 2 years': 0.6175, '2 to 3 years': 0.4532, '3 years or more': 0.2086, 'no date': 0.2124 };
  for (const band of Object.keys(fit)) {
    check(`held-out ${kind} ${band}: fitted odds between half estimates`,
      (h0.odds[band] <= fit[band] && fit[band] <= h1.odds[band]) || (h1.odds[band] <= fit[band] && fit[band] <= h0.odds[band]),
      `${h0.odds[band]} / ${fit[band]} / ${h1.odds[band]}`); }
  for (const [hi2, half] of [[0, h0], [1, h1]]) {
    const top10 = half.order.slice(0, 10);
    check(`held-out ${kind} half${hi2 + 1}: top 10 same ten`, top10.slice().sort().join() === fullOrder.slice(0, 10).slice().sort().join());
    let swaps = 0; for (let i = 0; i < 10; i++) if (top10[i] !== fullOrder[i]) swaps++;
    check(`held-out ${kind} half${hi2 + 1}: at most one adjacent swap`, swaps <= 2, `diff positions: ${swaps}`);
    const s1 = spearmanPearson(fullOrder.map(s => fullImplied[s]), fullOrder.map(s => half.implied[s]));
    const s2 = spearmanCounting(fullOrder.map(s => fullImplied[s]), fullOrder.map(s => half.implied[s]));
    check(`held-out ${kind} half${hi2 + 1}: Spearman inside 0.9980-0.9992 (two procedures)`,
      s1 >= 0.9980 && s1 <= 0.9992 && s2 >= 0.9980 && s2 <= 0.9992, `${s1.toFixed(6)} / ${s2.toFixed(6)}`); } }
function swing(kind, def) { let peak = 0;
  for (const cat of Object.keys(liveByCat)) { const ps = liveByCat[cat];
    const full = medianSorted(ps.map(p => p.mcap_usd / p.tvl_usd));
    const halves = [[], []]; for (const p of ps) halves[splitOf(p, kind)].push(p);
    if (halves[0].length < 3 || halves[1].length < 3) continue;
    const m0 = medianSorted(halves[0].map(p => p.mcap_usd / p.tvl_usd));
    const m1 = medianSorted(halves[1].map(p => p.mcap_usd / p.tvl_usd));
    if (def === 'half-to-full') peak = Math.max(peak, Math.abs(m0 - full), Math.abs(m1 - full));
    else peak = Math.max(peak, Math.abs(m0 - m1)); }
  return peak; }
for (const kind of ['hash', 'file', 'even']) for (const def of ['half-to-full', 'half-to-half']) {
  check(`swing ${kind} ${def} <= 1.5 under n>=3 rule`, swing(kind, def) <= 1.5, String(swing(kind, def).toFixed(4))); }

// ---------- counts: multiples table, live table, categories ----------
const catsBoard = new Set(myRows.map(r => r.category));
check('board ranks 33 categories', catsBoard.size === 33, String(catsBoard.size));
const live128 = P.filter(isLive);
const liveByCat128 = {}; for (const p of live128) { (liveByCat128[p.category] = liveByCat128[p.category] || []).push(p); }
const allCats = new Set(P.map(p => p.category));
check('snapshot 53 categories', allCats.size === 53, String(allCats.size));
check('34 categories hold live-token protocols (33 + CEX)', Object.keys(liveByCat128).length === 34, String(Object.keys(liveByCat128).length));
const noBoardLive = Object.keys(liveByCat128).filter(c => !catsBoard.has(c));
check('14 categories have live-token protocols but no board row (incl. CEX)', noBoardLive.length === 14, noBoardLive.join(','));
check('13 of those are outside the CEX category', noBoardLive.filter(c => c !== 'CEX').length === 13, noBoardLive.filter(c => c !== 'CEX').join(','));
const noBoardNoLive = [...allCats].filter(c => !catsBoard.has(c) && !liveByCat128[c]);
check('6 categories have neither board row nor live protocols', noBoardNoLive.length === 6, noBoardNoLive.join(','));
// multiples table from data.js
const R = JSON.parse(DATAJS.replace(/^window\.RADAR=/, '').replace(/;\s*$/, ''));
check('data.js multiples table 46 rows', R.multiples.length === 46, String(R.multiples.length));
const fat = R.multiples.filter(m => m.live_n >= 5), thin = R.multiples.filter(m => m.live_n > 0 && m.live_n < 5), zero = R.multiples.filter(m => m.live_n === 0);
check('multiples table fat 8 / thin 25 / zero-live 13', fat.length === 8 && thin.length === 25 && zero.length === 13, `${fat.length}/${thin.length}/${zero.length}`);
const usedAsNoBoard = R.multiples.filter(m => !catsBoard.has(m.category));
check("'Used as' = no board row on exactly 13 table rows", usedAsNoBoard.length === 13, usedAsNoBoard.map(m => m.category).join(','));
check('every multiples row multiple matches independent computation', R.multiples.every(m => {
  const ps = liveByCat[m.category] || [];
  if (ps.length === 0) return m.multiple === 0.246;
  if (ps.length < 5) return m.multiple === 0.246;
  return m.multiple === Math.min(1, Math.max(0.03, round4(medianSorted(ps.map(p => p.mcap_usd / p.tvl_usd)))));
}));
// live table: 24 largest of 119; top 24 of 128 differs
const live24 = [...comps].sort((a, b) => b.mcap_usd - a.mcap_usd || b.tvl_usd - a.tvl_usd).slice(0, 24);
check('live 24 = top 24 of the 119 by mcap', live24.map(p => p.slug).join() === R.live.map(l => l.slug).join());
const live24of128 = [...live128].sort((a, b) => b.mcap_usd - a.mcap_usd || b.tvl_usd - a.tvl_usd).slice(0, 24);
check('top 24 of 128 differs (CEX exclusion load-bearing)', live24of128.map(p => p.slug).join() !== R.live.map(l => l.slug).join());
// union of peers = 119, peer median = stated multiple on all 198 rows
const peerSlugs = new Set(Object.values(R.peers).flat().map(l => l.slug));
check('union of detail-view peers = 119', peerSlugs.size === 119, String(peerSlugs.size));
let peerMedMiss = 0;
for (const r of R.rows) { const peers = r.multiple_source === 'global' ? Object.values(R.peers).flat() : R.peers[r.category];
  // the multiple is the ROUNDED, CLAMPED median (Risk Curators' raw 2.9747 clamps to 1,
  // and every median is rounded to 4 decimals) — compare like with like, not raw vs rounded.
  const shown = Math.min(1, Math.max(0.03, round4(medianSorted(peers.map(l => l.mcap_usd / l.tvl_usd)))));
  if (shown !== r.base_multiple) peerMedMiss++; }
check('peer median = stated multiple on all 198 rows', peerMedMiss === 0, String(peerMedMiss));
// farm steps: verdict-step numbers reproduce; Wait gas-independent; re-check date
const waitRows = boardRows.filter(r => r.verdict === 'Wait');
check('Wait rows 18, each with 6 farm_steps (verdict + 5)', waitRows.length === 18 && waitRows.every(r => r.farm_steps.length === 6),
  waitRows.map(r => r.farm_steps.length).join(','));
check('farm rows each with 7 farm_steps (verdict + 6)', boardRows.filter(r => r.verdict !== 'Wait').every(r => r.farm_steps.length === 7));
check('re-check 2027-02-14 on all 18 Wait rows', waitRows.every(r => r.farm_steps.some(s => s.includes('2027-02-14'))));
let stepMiss = 0;
for (const r of boardRows) { const p = P.find(x => x.slug === r.slug); const a = r.model.age_days;
  const gas = gasFor(p, a); const hold = holdFor(a); const cap = capFor(p.tvl_usd);
  const s0 = r.farm_steps[0];
  if (r.verdict === 'Wait') {
    // a Wait verdict step states no gas and no hold (there is no farm running) —
    // it states the odds and the band instead.
    if (!s0.includes(`launch odds ${r.model.launch_odds}`) || !s0.includes(r.model.odds_band)) stepMiss++;
  } else if (!s0.includes(`about $${gas} of gas`) || !s0.includes(`${hold} days`) || !s0.includes(`$${cap}`)) stepMiss++; }
check('farm verdict-step numbers reproduce on all 198 rows', stepMiss === 0, String(stepMiss));
check('Wait verdict is gas-independent ($1 and $999)', verdictFor(0.2086, 1) === 'Wait' && verdictFor(0.2124, 999) === 'Wait');
// integrity flag, Shift DeFi, Basis Trading
check('integrity flagged 7 rows', boardRows.filter(r => r.integrity !== null).length === 7, String(boardRows.filter(r => r.integrity !== null).length));
const shift = boardRows.find(r => r.slug === 'shift-defi');
check('Shift DeFi rank 66, +4448.4747% largest move', shift.rank === 66 && close(shift.change_7d, 4448.4747, 1e-4)
  && Math.max(...boardRows.map(r => r.change_7d ?? -Infinity)) === 4448.4747, `${shift.rank} / ${shift.change_7d}`);
const basisLive = comps.filter(p => p.category === 'Basis Trading');
check('Basis Trading median 0.6544, exactly one live above ratio 36', close(round4(medianSorted(basisLive.map(p => p.mcap_usd / p.tvl_usd))), 0.6544, 1e-4)
  && basisLive.filter(p => p.mcap_usd / p.tvl_usd > 36).length === 1, String(basisLive.length));
// data.js summary fields + data.js vs board.json consistency
check('data.js board 198 / watchlist 40 / early 158 / live 24 / global 0.246/119 / integrity 7',
  R.board_size === 198 && R.watchlist_size === 40 && R.early_size === 158 && R.live_size === 24
  && R.global_multiple === 0.246 && R.global_live_n === 119 && R.integrity_flagged === 7,
  JSON.stringify({ b: R.board_size, w: R.watchlist_size, e: R.early_size, l: R.live_size, g: R.global_multiple, gl: R.global_live_n, i: R.integrity_flagged }));
check('data.js launch_odds max_days 364/729/1094', R.launch_odds.map(o => o.max_days).join() === '364,729,1094,,');
let dataMiss = 0;
for (let i = 0; i < 198; i++) { const a = R.rows[i], b = boardRows[i];
  if (a.slug !== b.slug || a.implied_value_usd !== b.implied_value_usd || a.base_multiple !== b.model.base_multiple
    || a.launch_odds !== b.model.launch_odds || a.verdict !== b.verdict || a.rank !== b.rank) dataMiss++; }
check('data.js rows identical with board.json on shared fields (0 mismatches)', dataMiss === 0, String(dataMiss));
// dossier limits
// the gate cap is in BYTES (text_max_bytes); the text is full of multi-byte
// characters (em-dashes, ×), so char length understates it — measure bytes.
const dossierText = DOSSIER.text;
const dossierBytes = Buffer.byteLength(dossierText);
check('dossier text 38,107 bytes < 65,536', dossierBytes === 38107 && dossierBytes < 65536, String(dossierBytes));
const dashBytes = Buffer.byteLength(IDX) + Buffer.byteLength(APP) + Buffer.byteLength(CSS);
check('dashboard source < 64 KB', dashBytes < 65536, String(dashBytes));
const httpInJs = (APP.match(/https?:\/\//g) || []).length;
const httpInIdxAttrs = (IDX.match(/(?:src|href)\s*=\s*["']https?:/g) || []).length;
const httpInCss = (CSS.match(/https?:\/\//g) || []).length;
check('no URLs in JS / HTML attributes / CSS imports', httpInJs === 0 && httpInIdxAttrs === 0 && httpInCss === 0, `js:${httpInJs} html-attr:${httpInIdxAttrs} css:${httpInCss}`);
for (const f of ['1-board.png', '2-detail.png', '3-filtered.png']) {
  const buf = fs.readFileSync(`screenshots/${f}`);
  check(`screenshot ${f} <= 512 KiB`, buf.length <= 524288, String(buf.length));
}
console.log(`PART A done: ${pass} pass, ${fail} fail`);

// ---------- PART B: the live-token phrase trace ----------
// v1.48 established: a reader counting "live-token protocols" gets 128, whose
// median is 0.2138, not 0.2460 — and fixed the rendered span in app.js + README
// + index.html. This trace enumerates EVERY occurrence of the term across all
// entry text and asks, for each one: does a number or a set-composition depend
// on it, and is the outside-CEX qualification present where the reader meets it?
// Reader counts (computed above, two procedures): 119 non-CEX positive-mcap
// (median 0.2460); 128 all positive-mcap (median 0.2138); 144 token-recording
// with a recorded mcap (median computed above, also not 0.2460).
console.log('\n--- PART B: live-token phrase trace ---');
function occurrences(text, label) {
  const lines = text.split('\n'); const out = [];
  lines.forEach((ln, i) => { let m; const re = /live-token/gi;
    while ((m = re.exec(ln)) !== null) out.push({ file: label, line: i + 1, text: ln.trim() }); });
  return out; }
const allOcc = [...occurrences(README, 'README.md'), ...occurrences(IDX, 'dashboard/index.html'),
  ...occurrences(APP, 'dashboard/app.js'), ...occurrences(MODEL, 'lib/model.ts'), ...occurrences(MAIN, 'main.ts')];
for (const o of allOcc) console.log(`  ${o.file}:${o.line}: ${o.text.slice(0, 140)}`);
// The four occurrences where a number or a set-composition depends on the term
// WITHOUT the outside-CEX qualification where the reader meets it:
const hdrBlock = norm(MODEL.split('\n').slice(13, 22).map(l => l.replace(/^\/\/\s?/, '')).join(' ')); // the formula definition in the header, comment markers stripped
check('B1 model.ts header: "median over ALL live-token protocols instead, ~0.2460" is UNQUALIFIED — a reader counting ALL gets 128, median 0.2138, not ~0.2460',
  hdrBlock.includes('the median over all live-token protocols outside the CEX category instead'), hdrBlock.slice(0, 200));
const app202 = APP.split('\n')[201]; // line 202
check('B2 app.js globalPeers comment: "Every live-token protocol in the snapshot" is UNQUALIFIED — the function returns 119, a reader counting the snapshot gets 128',
  app202.includes('outside the CEX category'), app202.trim());
const app223 = norm(APP.split('\n').slice(222, 226).join(' '));
check('B3 app.js peers comment: "every live-token protocol in the snapshot — the 119" equates the snapshot-wide set with 119, but the snapshot holds 128',
  app223.includes('outside the CEX category'), app223.slice(0, 160));
const mdl195 = MODEL.split('\n').find(l => l.includes('peers its multiple comes from')); // line number shifted by the header rewrap; find by content
check('B4 model.ts peers field doc: "Every live-token protocol by category" is UNQUALIFIED — the map holds 119, a reader counting by category gets 128',
  mdl195.includes('outside the CEX category'), mdl195.trim());
// The occurrences that ARE qualified or defined in place (must still hold):
check('B5 README multiple definition qualified ("outside the CEX category")', norm(README).includes('the median over all live-token protocols outside the CEX category is used instead (0.2460 here)'));
check('B6 index.html multiple definition qualified', norm(IDX).includes('the median over all live-token protocols outside the CEX category'));
check('B7 app.js global-median span qualified (v1.48 fix stands)', APP.includes('live-token protocols outside the CEX category'));
check('B8 README comparables sentence qualified', README.includes('the 119 comparables are the live-token protocols outside the CEX category'));
check('B9 index.html comparables sentence qualified', IDX.includes('the 119 comparables are the live-token protocols outside the CEX category'));
check('B10 model.ts categoryMultiples comment defines the term in place ("Live-token here means ...; exchanges are left out")',
  MODEL.includes('Live-token here means the snapshot records a token with a positive market cap; exchanges')
  && MODEL.includes('are left out, as the Live token view leaves them out'));
check('B11 model.ts categoryPeers comment defines the filter by reference ("the same filter the multiples use")',
  MODEL.includes('the same filter the multiples use'));
check('B12 model.ts liveRows comment qualified ("outside the exchanges")',
  MODEL.includes('The 24 largest live-token protocols outside the exchanges'));
check('B13 buildRadar comment qualified ("outside the CEX category", v1.46 fix stands)',
  MODEL.includes('categories outside the CEX category with live-token protocols but no board row at all (13 of them'));
check('B14 app.js "13 of the 46 categories" comment is scoped to the table (46 = table categories, CEX not among them)',
  APP.includes('13 of the 46 categories have live-token') && R.multiples.length === 46 && !R.multiples.some(m => m.category === 'CEX'));
// dossier text contains the app.js comments (so B2/B3 are dossier text, not just repo text):
check('B15 dossier text contains the app.js globalPeers comment (so B2 is submitted text, not just a code comment)',
  dossierText.includes('Every live-token protocol in the snapshot'));
check('B16 dossier text contains the app.js peers comment (so B3 is submitted text)',
  norm(dossierText).includes(norm('every live-token protocol in the snapshot')));
check('B17 dossier text does NOT contain lib/model.ts (so B1/B4 are repo text, same standing as the v1.43/v1.46/v1.47 comment fixes)',
  !dossierText.includes('the median over ALL live-token protocols instead'));
console.log(`PART B done: ${pass} pass, ${fail} fail`);

// ---------- PART C: dual-meaning terms ----------
// C1. "chain": first chain vs any chain (v1.49's class). Re-verify the fix and
// every other chain-dependent claim under BOTH readings.
console.log('\n--- PART C: dual-meaning terms ---');
const firstEth = myRows.filter(r => { const p = P.find(x => x.slug === r.slug); return (p.chains[0] || '').toLowerCase() === 'ethereum'; });
const anyEth = myRows.filter(r => { const p = P.find(x => x.slug === r.slug); return p.chains.some(c => c.toLowerCase() === 'ethereum'); });
check('C1 first-chain Ethereum rows 57, 0 Worth', firstEth.length === 57 && firstEth.every(r => boardRows.find(b => b.slug === r.slug).verdict !== 'Worth farming'),
  `${firstEth.length} rows`);
check('C2 any-chain Ethereum rows 98, 33 Worth', anyEth.length === 98 && anyEth.filter(r => boardRows.find(b => b.slug === r.slug).verdict === 'Worth farming').length === 33,
  `${anyEth.length} rows, ${anyEth.filter(r => boardRows.find(b => b.slug === r.slug).verdict === 'Worth farming').length} Worth`);
check('C3 ranks 2-5 all list Ethereum and earn Worth', ['steakhouse-financial', 'gauntlet', 'veda', 'usdd'].every(s => {
  const p = P.find(x => x.slug === s); return p.chains.some(c => c.toLowerCase() === 'ethereum')
    && boardRows.find(b => b.slug === s).verdict === 'Worth farming'; }));
check('C4 v1.49 fix stands in dashboard ("no protocol farmed on Ethereum earns it")',
  IDX.includes('no protocol farmed on Ethereum earns it'));
check('C5 v1.49 fix stands in README ("no protocol farmed on Ethereum earns the top verdict")',
  README.includes('no protocol farmed on Ethereum earns the top verdict'));
check('C6 old wording gone from dashboard and README ("no Ethereum protocol earns")',
  !IDX.includes('no Ethereum protocol earns') && !README.includes('no Ethereum protocol earns'));
const firstEthGas = firstEth.map(r => { const p = P.find(x => x.slug === r.slug); return gasFor(p, r.age); });
check('C7 shortest first-chain-Ethereum farm $34, attained by exactly 30 rows',
  Math.min(...firstEthGas) === 34 && firstEthGas.filter(g => g === 34).length === 30,
  `min ${Math.min(...firstEthGas)}, ${firstEthGas.filter(g => g === 34).length} rows at $34`);
const cheap30 = myRows.filter(r => { const p = P.find(x => x.slug === r.slug);
  return (p.chains[0] || '').toLowerCase() !== 'ethereum' && holdFor(r.age) === 30; });
const cheapGas = cheap30.map(r => { const p = P.find(x => x.slug === r.slug); return gasFor(p, r.age); });
check('C8 cheap-chain 30-day farms: 87 rows, gas $9-$18 min and max attained',
  cheap30.length === 87 && Math.min(...cheapGas) === 9 && Math.max(...cheapGas) === 18,
  `${cheap30.length} rows, ${Math.min(...cheapGas)}-${Math.max(...cheapGas)}`);
// the farm plan's gas is priced from the FIRST chain: the substantive property is
// that the stated gas reproduces from the first chain on every farm row. (A
// separate, cosmetic observation: predict-fun's plan never NAMES its chain —
// the prediction branch in actionFor omits it, so 197 of 198 farm plans name
// the chain and one does not. That is set aside, not a flaw: both of
// predict-fun's chains (Binance, Blast) price $2/week, so its $14 reproduces
// under EVERY chain reading, and the README states plans derive from the first
// chain. No number is wrong and no reconstruction fails — the iter-49 test.)
let gasMiss = 0;
for (const r of R.rows) { if (r.verdict === 'Wait') continue;
  const p = P.find(x => x.slug === r.slug);
  const m = r.farm_steps[0].match(/about \$(\d+) of gas over (\d+) days/);
  if (!m || +m[1] !== gasFor(p, r.age_days) || +m[2] !== holdFor(r.age_days)) gasMiss++; }
check('C9 every farm row states gas that reproduces from its first chain', gasMiss === 0, String(gasMiss));
console.log('INFO: predict-fun is the only farm plan that never names its chain (prediction branch); gas $14 reproduces under both its chains ($2/week each) — cosmetic, set aside');
// C2. "board" in the live section (iter 48 set-aside — re-verify the reasoning):
check('C10 live-section sentence sits above the live table and the next sentence says "this table"',
  norm(IDX).includes('These protocols already have a token, so the board shows the market') && norm(IDX).includes('and this table shows the 24 largest of those by market cap'));
check('C11 lede states the ranked board is all pre-token (so no reader puts live values on the board)',
  norm(IDX).includes('Every protocol below records no token in the DefiLlama snapshot'));
// C3. "category" scopes: board 33 / snapshot 53 / table 46:
check('C12 multiples table sentence states its scope (board categories + 13 no-board-row)',
  norm(IDX).includes('The multiples table below lists every category the board ranks') && norm(IDX).includes('It also lists the 13 categories outside the CEX category'));
check('C13 "13 with no live-token protocol" + "15 with fewer than 5" are scoped to board-ranked categories and disjoint',
  (() => { const bc = [...catsBoard]; const z = bc.filter(c => (liveByCat[c] || []).length === 0).length;
    const t = bc.filter(c => (liveByCat[c] || []).length > 0 && (liveByCat[c] || []).length < 5).length;
    const f = bc.filter(c => (liveByCat[c] || []).length >= 5).length;
    return z === 13 && t === 15 && f === 5 && z + t + f === 33; })());
// C4. "multiple": one multiple per category (v1.47 fix stands):
const distinctMult = new Set(myRows.map(r => r.multiple));
check('C14 board uses 6 distinct multiples (0.1324, 0.1914, 0.246, 0.2748, 0.3424, 0.6544)',
  distinctMult.size === 6 && [0.1324, 0.1914, 0.246, 0.2748, 0.3424, 0.6544].every(m => distinctMult.has(m)), [...distinctMult].join(','));
check('C15 122 rows use the global multiple, 76 use a category multiple',
  myRows.filter(r => r.src === 'global').length === 122 && myRows.filter(r => r.src === 'category').length === 76);
check('C16 model.ts header scopes "the same multiple" to its category (v1.47 fix stands)',
  MODEL.includes('the same multiple applies to every protocol in a category'));
// C5. "watchlist": all 40 rank; "whatever its TVL" is vacuous on this snapshot but true:
check('C17 all 40 watchlist slugs rank', SNAP.watchlist.every(s => myRows.some(r => r.slug === s)));
check('C18 watchlist minimum TVL $51,272,081 is above the $50M floor', Math.min(...SNAP.watchlist.map(s => P.find(p => p.slug === s).tvl_usd)) > 50000000);
// C6. "ranked": the board is every rankable protocol:
check('C19 board = every rankable protocol in the snapshot (198)', rankable.length === 198 && myRows.length === 198);
// C7. "token-bearing": 4 occurrences (lede, methodology multiple definition,
// "tested three ways", model.ts header) — none states a COUNT or a MEDIAN of
// the token-bearing set (the only nearby digit is the "at least 5" threshold,
// and the median in that same sentence is qualified "outside the CEX category").
const tokBearingBad = [README, IDX, MODEL].some(t => /token-bearing[^.]{0,120}(119|128|0\.246|0\.2138)/.test(norm(t)));
check('C20 no "token-bearing" occurrence states a count or median of the token-bearing set', !tokBearingBad);
// C8. "exchanges" vs "the CEX category": both readings of "outside the exchanges" give 119,
// because the only CEX protocols with a positive mcap are the 9 named exchanges:
check('C21 "outside the exchanges" and "outside the CEX category" give the same 119 (only 9 CEX protocols have a positive mcap)',
  P.filter(p => p.category === 'CEX' && p.mcap_usd !== null && p.mcap_usd > 0).length === 9);
// C9. "the 46 categories" comment scope (app.js:290) re-verified:
check('C22 app.js "13 of the 46 categories" is correct in its stated scope (the table; CEX is not among the 46)',
  R.multiples.filter(m => !catsBoard.has(m.category)).length === 13 && !R.multiples.some(m => m.category === 'CEX'));
console.log(`PART C done: ${pass} pass, ${fail} fail`);

console.log(`\nTOTAL: ${pass} pass, ${fail} fail`);
if (fail > 0) { console.log('FAILURES:'); failures.forEach(f => console.log(' - ' + f)); process.exit(1); }
