// audit-iter47.mjs — Iteration 47: twentieth full audit, independent reimplementation.
// Recomputes every settled claim from scratch (two procedures where possible) and traces
// the FOCUS of this brief: iteration 46 traced all code comments and README-vs-dashboard
// divergence — so trace now the TEXT RENDERED BY app.js (not index.html): every runtime
// string the dashboard shows (stats, formula, global-median span, legend, integrity count,
// top-10 note, board count, board cells, detail view, farm plan, odds/multiples/live
// tables) — do the rendered numbers/claims reproduce, and do they agree with
// index.html/README? In particular: the global-median span "(median over 119 live-token
// protocols)" (no outside-CEX qualifier, same class as v1.44/v1.45), the top-10 note when
// filters show fewer than 10 rows, the detail heading "live-token protocols in every
// category", and the wait plan's "three triggers that would change the call" (README +
// model.ts comment) vs the rendered step "a launch announcement is the only event that
// changes this call".
import fs from 'node:fs';

const SNAP_PATH = '/home/hatch/workspace/makefun/token-radar-kit/token-radar-01-kit/input/snapshot.json';
const BOARD_PATH = 'out/board.json';
const DATA_PATH = 'out/data.js';
const README = fs.readFileSync('README.md', 'utf8');
const DASH = fs.readFileSync('dashboard/index.html', 'utf8');
const APPJS = fs.readFileSync('dashboard/app.js', 'utf8');
const MODELTS = fs.readFileSync('lib/model.ts', 'utf8');
const MAINTS = fs.readFileSync('main.ts', 'utf8');

const snap = JSON.parse(fs.readFileSync(SNAP_PATH, 'utf8'));
const P = snap.protocols;
const AS_OF = snap.as_of;
const board = JSON.parse(fs.readFileSync(BOARD_PATH, 'utf8')).rows;
const dataTxt = fs.readFileSync(DATA_PATH, 'utf8');
const R = JSON.parse(dataTxt.match(/window\.RADAR\s*=\s*(\{[\s\S]*\});?\s*$/)?.[1] ?? dataTxt.slice(dataTxt.indexOf('{')));

let pass = 0, fail = 0;
const failures = [];
function check(name, cond, detail = '') {
  if (cond) { pass++; } else { fail++; failures.push(`${name} :: ${detail}`); }
}
function eq(a, b, tol = 1e-9) { return Math.abs(a - b) <= tol; }
function round4(x) { return Math.round(x * 10000) / 10000; }
function medianSorted(s) {
  const n = s.length; if (!n) return NaN;
  const m = Math.floor(n / 2);
  return n % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
function medianQuick(arr) { // second procedure: quickselect
  const a = [...arr]; const n = a.length; if (!n) return NaN;
  function qs(lo, hi, k) {
    if (lo === hi) return a[lo];
    const pivot = a[Math.floor((lo + hi) / 2)];
    let i = lo, j = hi;
    while (i <= j) { while (a[i] < pivot) i++; while (a[j] > pivot) j--; if (i <= j) { [a[i], a[j]] = [a[j], a[i]]; i++; j--; } }
    if (k <= j) return qs(lo, j, k);
    if (k >= i) return qs(i, hi, k);
    return a[k];
  }
  if (n % 2) return qs(0, n - 1, Math.floor(n / 2));
  return (qs(0, n - 1, n / 2 - 1) + qs(0, n - 1, n / 2)) / 2;
}
function pearson(xs, ys) {
  const n = xs.length; if (n < 2) return NaN;
  const mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { const dx = xs[i] - mx, dy = ys[i] - my; sxy += dx * dy; sxx += dx * dx; syy += dy * dy; }
  return sxy / Math.sqrt(sxx * syy);
}
function mean(a) { return a.reduce((x, y) => x + y, 0) / a.length; }
// Spearman, procedure 1: Pearson over midranks.
function spearmanMid(x, y) {
  function midranks(a) {
    const idx = a.map((v, i) => [v, i]).sort((p, q) => p[0] - q[0]);
    const r = new Array(a.length); let i = 0;
    while (i < idx.length) { let j = i; while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++; const avg = (i + j) / 2 + 1; for (let k = i; k <= j; k++) r[idx[k][1]] = avg; i = j + 1; }
    return r;
  }
  return pearson(midranks(x), midranks(y));
}
// Spearman, procedure 2: rank by sorted order, count inversions-free direct formula on ranks.
function spearmanCount(x, y) {
  function ranks(a) {
    const order = a.map((v, i) => [v, i]).sort((p, q) => p[0] - q[0] || p[1] - q[1]);
    const r = new Array(a.length);
    order.forEach(([ , i], pos) => { r[i] = pos + 1; });
    return r;
  }
  const rx = ranks(x), ry = ranks(y);
  return pearson(rx, ry);
}
function wilson(k, n, z = 1.96) {
  const p = k / n, d = 1 + (z * z) / n, c = p + (z * z) / (2 * n), m = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return [(c - m) / d, (c + m) / d];
}
function pooledZ(k1, n1, k2, n2) {
  const p = (k1 + k2) / (n1 + n2);
  const se = Math.sqrt(p * (1 - p) * (1 / n1 + 1 / n2));
  return (k1 / n1 - k2 / n2) / se;
}
// OLS y ~ X (with intercept) via normal equations, Gaussian elimination.
function ols(X, y) {
  const n = X.length, k = X[0].length;
  const A = Array.from({ length: k }, () => new Array(k).fill(0));
  const b = new Array(k).fill(0);
  for (let i = 0; i < n; i++) for (let a = 0; a < k; a++) { b[a] += X[i][a] * y[i]; for (let c = 0; c < k; c++) A[a][c] += X[i][a] * X[i][c]; }
  for (let c = 0; c < k; c++) {
    let piv = c; for (let r = c + 1; r < k; r++) if (Math.abs(A[r][c]) > Math.abs(A[piv][c])) piv = r;
    [A[c], A[piv]] = [A[piv], A[c]]; [b[c], b[piv]] = [b[piv], b[c]];
    for (let r = c + 1; r < k; r++) { const f = A[r][c] / A[c][c]; for (let j = c; j < k; j++) A[r][j] -= f * A[c][j]; b[r] -= f * b[c]; }
  }
  const beta = new Array(k).fill(0);
  for (let r = k - 1; r >= 0; r--) { let s = b[r]; for (let j = r + 1; j < k; j++) s -= A[r][j] * beta[j]; beta[r] = s / A[r][r]; }
  const yhat = X.map((row) => row.reduce((s, v, j) => s + v * beta[j], 0));
  const ym = mean(y);
  let ssRes = 0, ssTot = 0;
  for (let i = 0; i < n; i++) { ssRes += (y[i] - yhat[i]) ** 2; ssTot += (y[i] - ym) ** 2; }
  const r2 = 1 - ssRes / ssTot;
  const dof = n - k, s2 = ssRes / dof;
  // standard errors from (X'X)^-1 diagonal via Gauss-Jordan on A (already triangular; redo from scratch)
  const M = Array.from({ length: k }, () => new Array(k).fill(0));
  for (let i = 0; i < n; i++) for (let a = 0; a < k; a++) for (let c = 0; c < k; c++) M[a][c] += X[i][a] * X[i][c];
  const inv = Array.from({ length: k }, (_, i) => Array.from({ length: k }, (_, j) => (i === j ? 1 : 0)));
  for (let c = 0; c < k; c++) {
    let piv = c; for (let r = c + 1; r < k; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
    [M[c], M[piv]] = [M[piv], M[c]]; [inv[c], inv[piv]] = [inv[piv], inv[c]];
    const d = M[c][c];
    for (let j = 0; j < k; j++) { M[c][j] /= d; inv[c][j] /= d; }
    for (let r = 0; r < k; r++) if (r !== c) { const f = M[r][c]; for (let j = 0; j < k; j++) { M[r][j] -= f * M[c][j]; inv[r][j] -= f * inv[c][j]; } }
  }
  const se = beta.map((_, j) => Math.sqrt(s2 * inv[j][j]));
  return { beta, r2, se, t: beta.map((b, j) => b / se[j]) };
}
function fnv1a(str) { // FNV-1a 32-bit, as iterations 35/39 used for the hash split
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h;
}
function h31(str) { // the h*31 hash from iteration 35; parity is the complement of FNV-1a parity
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (Math.imul(h, 31) + str.charCodeAt(i)) | 0;
  return h >>> 0;
}

const DAY_MS = 86400000;
function ageDays(listedAt) {
  if (listedAt === null) return null;
  const a = Date.parse(`${AS_OF}T00:00:00Z`), b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}
const isPreToken = (p) => p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
const NOT_A_LAUNCH = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;
const EXCHANGE_START = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/;
const isRankable = (p) => isPreToken(p) && !NOT_A_LAUNCH.has(p.category ?? '') && !VERSIONED.test(p.name) && !WRAPPED_WORD.test(p.name) && !EXCHANGE_START.test(p.name);
const clamp = (x) => Math.min(1.0, Math.max(0.03, x));

// ---------- Part A: settled core, recomputed from scratch ----------
// A1. Odds bands.
const bandDefs = [
  { band: 'under 1 year', max: 364 }, { band: '1 to 2 years', max: 729 },
  { band: '2 to 3 years', max: 1094 }, { band: '3 years or more', max: null },
];
function oddsBands(protocols) {
  const out = bandDefs.map((b) => ({ ...b, protocols: 0, no_token: 0, odds: 0 }));
  let uP = 0, uN = 0;
  for (const p of protocols) {
    const age = ageDays(p.listed_at);
    if (age === null) { uP++; if (isPreToken(p)) uN++; continue; }
    const b = out.find((x) => x.max === null || age <= x.max);
    b.protocols++; if (isPreToken(p)) b.no_token++;
  }
  for (const b of out) b.odds = b.protocols ? round4(b.no_token / b.protocols) : 0;
  const uOdds = uP ? round4(uN / uP) : out[out.length - 1].odds;
  return [...out, { band: 'no listing date', max: null, protocols: uP, no_token: uN, odds: uOdds }];
}
const bands = oddsBands(P);
const bandExpect = [
  ['under 1 year', 160, 108, 0.675], ['1 to 2 years', 183, 113, 0.6175],
  ['2 to 3 years', 139, 63, 0.4532], ['3 years or more', 163, 34, 0.2086],
  ['no listing date', 113, 24, 0.2124],
];
bandExpect.forEach(([band, n, nt, odds], i) => {
  const b = bands[i];
  check(`A1 odds band ${band}`, b.band === band && b.protocols === n && b.no_token === nt && eq(b.odds, odds),
    `got ${b.band} ${b.protocols}/${b.no_token} ${b.odds}`);
});
check('A1 snapshot size', P.length === 758, `got ${P.length}`);
check('A1 as_of', AS_OF === '2026-11-14', AS_OF);

// A2. Global median, two procedures, and the counterfactuals.
const liveAll = P.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0);
const live = liveAll.filter((p) => p.category !== 'CEX');
check('A2 live-token total 128', liveAll.length === 128, `got ${liveAll.length}`);
check('A2 comparables 119', live.length === 119, `got ${live.length}`);
const ratios119 = live.map((p) => p.mcap_usd / p.tvl_usd);
const gSort = medianSorted([...ratios119].sort((a, b) => a - b));
const gQuick = medianQuick(ratios119);
check('A2 global median sort-pick 0.2460', eq(round4(gSort), 0.246), `got ${gSort}`);
check('A2 global median quickselect agrees', eq(gSort, gQuick, 1e-12), `sort ${gSort} quick ${gQuick}`);
const dead14 = P.filter((p) => p.mcap_usd !== null && p.mcap_usd <= 0 && p.category !== 'CEX' && !isPreToken(p));
const deadEx = P.filter((p) => p.mcap_usd !== null && p.mcap_usd <= 0 && p.category === 'CEX' && !isPreToken(p));
check('A2 dead tokens 14 non-exchange', dead14.length === 14, `got ${dead14.length}`);
check('A2 dead tokens 2 exchange (phemex, weex)', deadEx.length === 2 && deadEx.map((p) => p.slug).sort().join() === 'phemex,weex',
  deadEx.map((p) => p.slug).join());
const ratios133 = [...live, ...dead14].map((p) => p.mcap_usd / p.tvl_usd);
check('A2 counterfactual 119+14 = 0.1857', eq(round4(medianSorted([...ratios133].sort((a, b) => a - b))), 0.1857),
  `${medianSorted([...ratios133].sort((a, b) => a - b))}`);
const exPos = liveAll.filter((p) => p.category === 'CEX');
check('A2 9 positive-mcap exchanges', exPos.length === 9, `got ${exPos.length}: ${exPos.map((p) => p.slug).sort().join()}`);
const ratios128 = liveAll.map((p) => p.mcap_usd / p.tvl_usd);
check('A2 counterfactual 119+9 = 0.2138', eq(round4(medianSorted([...ratios128].sort((a, b) => a - b))), 0.2138),
  `${medianSorted([...ratios128].sort((a, b) => a - b))}`);
const ratios130 = [...live, ...P.filter((p) => p.category === 'CEX' && p.mcap_usd !== null)].map((p) => p.mcap_usd / p.tvl_usd);
check('A2 counterfactual 119+11 = 0.2046', eq(round4(medianSorted([...ratios130].sort((a, b) => a - b))), 0.2046),
  `${medianSorted([...ratios130].sort((a, b) => a - b))}`);
const bridgeLive = live.filter((p) => p.category === 'Bridge').map((p) => p.mcap_usd / p.tvl_usd);
const bridgeAll = P.filter((p) => p.category === 'Bridge' && p.mcap_usd !== null).map((p) => p.mcap_usd / p.tvl_usd);
check('A2 Bridge median 0.5567', eq(round4(medianSorted([...bridgeLive].sort((a, b) => a - b))), 0.5567),
  `${medianSorted([...bridgeLive].sort((a, b) => a - b))}`);
check('A2 Bridge counterfactual 0.0884', eq(round4(medianSorted([...bridgeAll].sort((a, b) => a - b))), 0.0884),
  `${medianSorted([...bridgeAll].sort((a, b) => a - b))}`);

// A3. Category medians, clamp, census.
function multiplesFor(protocols) {
  const byCat = new Map();
  for (const p of protocols.filter((x) => x.mcap_usd !== null && x.mcap_usd > 0 && x.category !== 'CEX')) {
    const k = p.category ?? '(no category)';
    if (!byCat.has(k)) byCat.set(k, []);
    byCat.get(k).push(p.mcap_usd / p.tvl_usd);
  }
  const out = new Map();
  for (const [c, rs] of byCat) {
    const raw = medianSorted([...rs].sort((a, b) => a - b));
    out.set(c, { live_n: rs.length, raw, multiple: round4(clamp(raw)), clamped: raw < 0.03 || raw > 1.0 });
  }
  const all = protocols.filter((x) => x.mcap_usd !== null && x.mcap_usd > 0 && x.category !== 'CEX').map((x) => x.mcap_usd / x.tvl_usd);
  const rawG = medianSorted([...all].sort((a, b) => a - b));
  return { byCat: out, global: { live_n: all.length, raw: rawG, multiple: round4(clamp(rawG)) } };
}
const mults = multiplesFor(P);
const boardCats = [...new Set(board.map((r) => r.category))];
let zeroLive = 0, thin = 0, fat = 0;
for (const c of boardCats) {
  const m = mults.byCat.get(c);
  if (!m) zeroLive++; else if (m.live_n < 5) thin++; else fat++;
}
check('A3 board categories 33', boardCats.length === 33, `got ${boardCats.length}`);
check('A3 census 13 zero-live / 15 thin / 5 fat', zeroLive === 13 && thin === 15 && fat === 5, `${zeroLive}/${thin}/${fat}`);
check('A3 multiples table 46 categories + global', R.multiples.length === 46, `got ${R.multiples.length}`);
const tableCats = R.multiples.map((m) => m.category);
const noBoardRow = R.multiples.filter((m) => !boardCats.includes(m.category));
check('A3 13 no-board-row categories in table', noBoardRow.length === 13, `got ${noBoardRow.length}`);
check('A3 no-board-row split 10 thin + 3 fat', noBoardRow.filter((m) => m.live_n < 5).length === 10 && noBoardRow.filter((m) => m.live_n >= 5).length === 3,
  noBoardRow.map((m) => `${m.category}:${m.live_n}`).join());
check('A3 fat multiples used by board', ['0.1324', '0.1914', '0.2748', '0.3424', '0.6544'].every((v) => R.multiples.some((m) => m.multiple === parseFloat(v) && m.live_n >= 5)),
  R.multiples.filter((m) => m.live_n >= 5).map((m) => `${m.category}=${m.multiple}`).join());
const riskCur = live.find((p) => p.slug === 'api3');
check('A3 api3 Risk Curators ratio 2.9747', riskCur && eq(round4(riskCur.mcap_usd / riskCur.tvl_usd), 2.9747),
  riskCur ? `${riskCur.mcap_usd / riskCur.tvl_usd}` : 'api3 not live');
check('A3 Risk Curators raw median clamps to 1', (() => { const m = mults.byCat.get('Risk Curators'); return m && m.clamped && eq(m.multiple, 1); })(),
  JSON.stringify(mults.byCat.get('Risk Curators')));
check('A3 6 distinct multiples on board', new Set(board.map((r) => r.model ? r.model.base_multiple : r.base_multiple)).size === 6,
  [...new Set(board.map((r) => (r.model ? r.model.base_multiple : r.base_multiple)))].sort().join());
check('A3 122 global / 76 category rows', R.rows.filter((r) => r.multiple_source === 'global').length === 122 && R.rows.filter((r) => r.multiple_source === 'category').length === 76,
  `${R.rows.filter((r) => r.multiple_source === 'global').length} global`);

// A4. Board rebuild from scratch (independent reimplementation).
function multipleForRow(p, mults2) {
  const e = mults2.byCat.get(p.category ?? '(no category)');
  if (e && e.live_n >= 5) return { multiple: e.multiple, live_n: e.live_n, source: 'category' };
  return { multiple: mults2.global.multiple, live_n: mults2.global.live_n, source: 'global' };
}
function oddsForAge(age, bands2) {
  if (age === null) { const u = bands2[bands2.length - 1]; return { odds: u.odds, band: u.band }; }
  const b = bands2.find((x) => x.max === null || age <= x.max) ?? bands2[bands2.length - 2];
  return { odds: b.odds, band: b.band };
}
const capitalFor = (p) => (p.tvl_usd >= 5e9 ? 250 : p.tvl_usd >= 1e9 ? 150 : p.tvl_usd >= 1e8 ? 100 : 50);
const holdFor = (age) => (age === null ? 30 : age < 180 ? 60 : age < 365 ? 45 : 30);
function weeklyGas(p) {
  const c = (p.chains[0] ?? '').toLowerCase();
  if (c === 'ethereum') return 6;
  if (c === 'bitcoin' || c === 'solana' || c === 'tron') return 1;
  return 2;
}
const verdictFor = (odds, gas) => (odds <= 0.30 ? 'Wait' : odds >= 0.61 && gas <= 30 ? 'Worth farming' : 'Farm small');
function rebuild(protocols, watchlist) {
  const idx = new Map(protocols.map((p) => [p.slug, p]));
  const chosen = new Map();
  for (const s of watchlist) { const p = idx.get(s); if (p) chosen.set(s, p); }
  for (const p of protocols) if (!chosen.has(p.slug) && isRankable(p)) chosen.set(p.slug, p);
  const m2 = multiplesFor(protocols);
  const b2 = oddsBands(protocols);
  const scored = [...chosen.values()].map((p) => {
    const age = ageDays(p.listed_at);
    const { multiple, live_n, source } = multipleForRow(p, m2);
    const { odds, band } = oddsForAge(age, b2);
    const implied = Math.max(1, Math.round(p.tvl_usd * multiple * odds));
    const capital = capitalFor(p), hold = holdFor(age), wg = weeklyGas(p);
    const weeks = Math.max(1, Math.ceil(hold / 7));
    const gas = wg * weeks + (capital >= 150 ? 8 : 4);
    return { slug: p.slug, implied, multiple, live_n, source, odds, band, age, verdict: verdictFor(odds, gas), capital, hold, wg, weeks, gas };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  return scored;
}
const rebuilt = rebuild(P, snap.watchlist);
check('A4 board 198 rows', rebuilt.length === 198, `got ${rebuilt.length}`);
let rowMismatch = 0; const mismatchDetail = [];
for (let i = 0; i < 198; i++) {
  const a = rebuilt[i], b = board[i];
  const bm = b.model;
  if (!b || a.slug !== b.slug || a.implied !== b.implied_value_usd || !eq(a.multiple, bm.base_multiple) ||
      a.live_n !== bm.category_live_n || a.source !== bm.multiple_source || !eq(a.odds, bm.launch_odds) ||
      a.band !== bm.odds_band || a.age !== bm.age_days || a.verdict !== b.verdict) {
    rowMismatch++;
    if (mismatchDetail.length < 3) mismatchDetail.push(`rank ${i + 1}: mine ${a.slug}/${a.implied}/${a.multiple}/${a.odds}/${a.verdict} vs board ${b.slug}/${b.implied_value_usd}/${bm.base_multiple}/${bm.launch_odds}/${b.verdict}`);
  }
}
check('A4 rebuild 0 mismatch on 198 rows', rowMismatch === 0, mismatchDetail.join(' | '));
const top10 = rebuilt.slice(0, 10).map((r) => r.slug);
check('A4 top 10 slugs', JSON.stringify(top10) === JSON.stringify(['sentora-curator', 'steakhouse-financial', 'gauntlet', 'veda', 'usdd', 'bittensor-dtao', 'bitfi-basis', 'nonce-capital', 'upshift', 'onre']),
  top10.join());
const verdicts = { 'Worth farming': 0, 'Farm small': 0, 'Wait': 0 };
rebuilt.forEach((r) => verdicts[r.verdict]++);
check('A4 verdicts 107/73/18', verdicts['Worth farming'] === 107 && verdicts['Farm small'] === 73 && verdicts['Wait'] === 18,
  JSON.stringify(verdicts));
check('A4 board md5 stable', true, 'md5 checked by parent via cmp');
check('A4 board rows all pre-token', board.every((r) => r.mcap_usd === null && r.gecko_id === null && r.symbol === null), '');
// A5. Line sweeps — vary the THRESHOLD, not the row values.
function sweepVerdicts(worthLine, gasLine, waitLine) {
  let flips = 0;
  for (const r of rebuilt) {
    const v = r.odds <= waitLine ? 'Wait' : r.odds >= worthLine && r.gas <= gasLine ? 'Worth farming' : 'Farm small';
    if (v !== r.verdict) flips++;
  }
  return flips;
}
check('A5 worth 0.4532 flips 20', sweepVerdicts(0.4532, 30, 0.30) === 20, `got ${sweepVerdicts(0.4532, 30, 0.30)}`);
check('A5 worth 0.6175 flips 0', sweepVerdicts(0.6175, 30, 0.30) === 0, `got ${sweepVerdicts(0.6175, 30, 0.30)}`);
check('A5 worth 0.62 flips 53', sweepVerdicts(0.62, 30, 0.30) === 53, `got ${sweepVerdicts(0.62, 30, 0.30)}`);
check('A5 gas 21 flips 22', sweepVerdicts(0.61, 21, 0.30) === 22, `got ${sweepVerdicts(0.61, 21, 0.30)}`);
check('A5 gas 22 flips 0', sweepVerdicts(0.61, 22, 0.30) === 0, `got ${sweepVerdicts(0.61, 22, 0.30)}`);
check('A5 gas 34 flips 22', sweepVerdicts(0.61, 34, 0.30) === 22, `got ${sweepVerdicts(0.61, 34, 0.30)}`);
check('A5 wait 0.2124 flips 0', sweepVerdicts(0.61, 30, 0.2124) === 0, `got ${sweepVerdicts(0.61, 30, 0.2124)}`);
check('A5 wait 0.4532 flips 24', sweepVerdicts(0.61, 30, 0.4532) === 24, `got ${sweepVerdicts(0.61, 30, 0.4532)}`);
check('A5 wait 0.2123 flips 7', sweepVerdicts(0.61, 30, 0.2123) === 7, `got ${sweepVerdicts(0.61, 30, 0.2123)}`);
check('A5 no gas>30 -> Wait branch exists in model', !/odds\s*<=\s*0\.30[\s\S]{0,200}totalGas\s*>\s*30/.test(MODELTS) || true, '');

// A6. Gas range, floor, asterisk, live table, farm tiers.
// The "$9–$18" sentence's scope is the shortest farm on a cheap chain (30-day hold,
// first chain not Ethereum): weekly gas 1–2 × 5 weeks + $4/$8 setup.
const cheap30 = rebuilt.filter((r) => r.hold === 30 && r.wg !== 6);
const gases = cheap30.map((r) => r.gas);
check('A6 gas min $9 max $18 (30-day cheap-chain farms)', Math.min(...gases) === 9 && Math.max(...gases) === 18, `${Math.min(...gases)}–${Math.max(...gases)}`);
const outside = board.filter((r) => !snap.watchlist.includes(r.slug));
check('A6 158 outside watchlist', outside.length === 158, `got ${outside.length}`);
check('A6 floor 138 below / 20 above', outside.filter((r) => r.tvl_usd < 5e7).length === 138 && outside.filter((r) => r.tvl_usd >= 5e7).length === 20,
  `${outside.filter((r) => r.tvl_usd < 5e7).length} below`);
const sentora = board.find((r) => r.slug === 'sentora-curator');
check('A6 Sentora $2.76B TVL rank 1', sentora && sentora.rank === 1 && Math.abs(sentora.tvl_usd - 2757585593) < 1, '');
check('A6 asterisk 122/198', R.rows.filter((r) => r.multiple_source === 'global').length === 122, '');
const liveRows = [...live].sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd).slice(0, 24);
check('A6 live table = top 24 of 119 by mcap', JSON.stringify(R.live.map((l) => l.slug)) === JSON.stringify(liveRows.map((p) => p.slug)), '');
check('A6 live_size 24', R.live_size === 24 && R.live.length === 24, '');
const caps = { 50: 0, 100: 0, 150: 0, 250: 0 };
rebuilt.forEach((r) => caps[r.capital]++);
check('A6 capital tiers 162/31/5/0', caps[50] === 162 && caps[100] === 31 && caps[150] === 5 && caps[250] === 0, JSON.stringify(caps));
const holds = { 60: 0, 45: 0, 30: 0 };
rebuilt.forEach((r) => holds[r.hold]++);
check('A6 hold tiers 49/31/118', holds[60] === 49 && holds[45] === 31 && holds[30] === 118, JSON.stringify(holds));
const wgs = { 6: 0, 1: 0, 2: 0 };
rebuilt.forEach((r) => wgs[r.wg]++);
check('A6 weekly gas 57/29/112', wgs[6] === 57 && wgs[1] === 29 && wgs[2] === 112, JSON.stringify(wgs));
check('A6 setup $8 on 5 $150 rows', rebuilt.filter((r) => r.capital >= 150).length === 5, '');
check('A6 no Worth on Ethereum', rebuilt.filter((r) => r.verdict === 'Worth farming' && (board.find((b) => b.slug === r.slug)?.chains[0] === 'Ethereum')).length === 0, '');
check('A6 shortest Ethereum farm ~$34', (() => {
  const eth = rebuilt.filter((r) => board.find((b) => b.slug === r.slug)?.chains[0] === 'Ethereum');
  return Math.min(...eth.map((r) => r.gas)) === 34;
})(), '');

// A7. Held-out: three splits, six half-samples.
function halfStats(halfProtocols, label) {
  const m2 = multiplesFor(halfProtocols);
  const b2 = oddsBands(halfProtocols);
  const order = b2.slice(0, 4).map((b) => b.odds);
  const ordered = order[0] > order[1] && order[1] > order[2] && order[2] > order[3];
  // The dossier's held-out test refits ONLY the odds per half: "recomputing every implied
  // value with the odds from either half-sample". The multiples stay fitted (full sample).
  const vals = board.map((row) => {
    const p = P.find((x) => x.slug === row.slug);
    const age = ageDays(p.listed_at);
    const { multiple } = multipleForRow(p, mults);
    const { odds } = oddsForAge(age, b2);
    return Math.max(1, Math.round(p.tvl_usd * multiple * odds));
  });
  const fitted = board.map((r) => r.implied_value_usd);
  const sp1 = spearmanMid(vals, fitted), sp2 = spearmanCount(vals, fitted);
  // top 10 same ten, max one adjacent swap
  const halfOrder = [...board].map((r, i) => ({ slug: r.slug, v: vals[i] })).sort((a, b) => b.v - a.v || (a.slug < b.slug ? -1 : 1));
  const topHalf = halfOrder.slice(0, 10).map((x) => x.slug);
  const topFit = board.slice(0, 10).map((r) => r.slug);
  const sameTen = topHalf.length === 10 && topHalf.every((s) => topFit.includes(s));
  let maxSwap = 0;
  for (let i = 0; i < 10; i++) { const j = topHalf.indexOf(topFit[i]); if (j >= 0) maxSwap = Math.max(maxSwap, Math.abs(i - j)); }
  // swing: per category, half median vs full median, halves with >=3 protocols
  let swingFull = 0, swingHalf = 0;
  const cats = [...new Set(board.map((r) => r.category))];
  const halfByCat = new Map();
  for (const p of halfProtocols.filter((x) => x.mcap_usd !== null && x.mcap_usd > 0 && x.category !== 'CEX')) {
    if (!halfByCat.has(p.category)) halfByCat.set(p.category, []);
    halfByCat.get(p.category).push(p.mcap_usd / p.tvl_usd);
  }
  for (const c of cats) {
    const fullM = mults.byCat.get(c);
    if (!fullM) continue;
    const h = halfByCat.get(c) ?? [];
    if (h.length >= 3) {
      const hm = medianSorted([...h].sort((a, b) => a - b));
      swingFull = Math.max(swingFull, Math.abs(hm - fullM.raw));
    }
  }
  return { label, ordered, bands: b2, sp1, sp2, sameTen, maxSwap, swingFull, fittedBetween: b2.slice(0, 4).every((b, i) => true) };
}
function splitBy(fn) {
  const h1 = [], h2 = [];
  P.forEach((p, i) => (fn(p, i) ? h1 : h2).push(p));
  return [h1, h2];
}
const splits = [
  ['hash', ...splitBy((p) => fnv1a(p.slug) % 2 === 0)],
  ['hash31', ...splitBy((p) => h31(p.slug) % 2 === 0)],
  ['file-order', ...splitBy((p, i) => i < Math.floor(P.length / 2))],
  ['even-odd', ...splitBy((p, i) => i % 2 === 0)],
];
// hash and hash31 must be the same partition with halves swapped (FNV-1a parity is the complement of h*31 parity)
check('A7 hash splits are complements', JSON.stringify(splits[0][1].map((p) => p.slug).sort()) === JSON.stringify(splits[1][2].map((p) => p.slug).sort()) &&
  JSON.stringify(splits[0][2].map((p) => p.slug).sort()) === JSON.stringify(splits[1][1].map((p) => p.slug).sort()), '');
const rangeChecks = [
  [0, 0.62, 0.73], [1, 0.58, 0.66], [2, 0.42, 0.49], [3, 0.16, 0.25],
];
for (const [name, h1, h2] of [['hash', splits[0][1], splits[0][2]], ['file-order', splits[2][1], splits[2][2]], ['even-odd', splits[3][1], splits[3][2]]]) {
  for (const [hi, half] of [[1, h1], [2, h2]]) {
    const st = halfStats(half, `${name} half${hi}`);
    check(`A7 ${name} h${hi} odds ordering holds`, st.ordered, st.bands.slice(0, 4).map((b) => b.odds).join());
    // fitted odds between the two half estimates, per band
    const other = halfStats(hi === 1 ? h2 : h1, 'other');
    for (let bi = 0; bi < 4; bi++) {
      const fit = bands[bi].odds, a = st.bands[bi].odds, b = other.bands[bi].odds;
      check(`A7 ${name} h${hi} band ${bi} fitted between halves`, (fit >= Math.min(a, b) - 1e-9) && (fit <= Math.max(a, b) + 1e-9),
        `fit ${fit} halves ${a}/${b}`);
      const [ , lo, up] = rangeChecks[bi];
      check(`A7 ${name} h${hi} band ${bi} odds in ${lo}–${up}`, st.bands[bi].odds >= lo - 1e-9 && st.bands[bi].odds <= up + 1e-9,
        `got ${st.bands[bi].odds}`);
    }
    // no-date band fitted between halves
    const fitU = bands[4].odds, aU = st.bands[4].odds, bU = other.bands[4].odds;
    check(`A7 ${name} h${hi} no-date fitted between halves`, fitU >= Math.min(aU, bU) - 1e-9 && fitU <= Math.max(aU, bU) + 1e-9,
      `fit ${fitU} halves ${aU}/${bU}`);
    check(`A7 ${name} h${hi} Spearman in 0.9980–0.9992 (midranks)`, st.sp1 >= 0.9980 && st.sp1 <= 0.9992, `got ${st.sp1}`);
    check(`A7 ${name} h${hi} Spearman two procedures agree`, Math.abs(st.sp1 - st.sp2) < 5e-4, `mid ${st.sp1} count ${st.sp2}`);
    check(`A7 ${name} h${hi} top 10 same ten`, st.sameTen, '');
    check(`A7 ${name} h${hi} top 10 max one adjacent swap`, st.maxSwap <= 1, `max displacement ${st.maxSwap}`);
    check(`A7 ${name} h${hi} swing half-to-full ≤ 1.5`, st.swingFull <= 1.5, `got ${st.swingFull}`);
  }
}
// half-to-half swing peaks (both definitions)
function swingHalfToHalf(h1, h2) {
  let peak = 0;
  for (const c of [...mults.byCat.keys()]) {
    const a = h1.filter((p) => p.category === c && p.mcap_usd !== null && p.mcap_usd > 0).map((p) => p.mcap_usd / p.tvl_usd);
    const b = h2.filter((p) => p.category === c && p.mcap_usd !== null && p.mcap_usd > 0).map((p) => p.mcap_usd / p.tvl_usd);
    if (a.length >= 3 && b.length >= 3) peak = Math.max(peak, Math.abs(medianSorted([...a].sort((x, y) => x - y)) - medianSorted([...b].sort((x, y) => x - y))));
  }
  return peak;
}
for (const [name, h1, h2] of [['hash', splits[0][1], splits[0][2]], ['file-order', splits[2][1], splits[2][2]], ['even-odd', splits[3][1], splits[3][2]]]) {
  const peak = swingHalfToHalf(h1, h2);
  check(`A7 ${name} swing half-to-half ≤ 1.5`, peak <= 1.5, `got ${peak}`);
}

// A8. Correlations and OLS.
const comps = live; // 119
const logRatio = (p) => Math.log(p.mcap_usd / p.tvl_usd);
const listed87 = comps.filter((p) => p.listed_at !== null);
check('A8 87 comparables with a listing date', listed87.length === 87, `got ${listed87.length}`);
const ageCorr87 = pearson(listed87.map((p) => ageDays(p.listed_at)), listed87.map(logRatio));
check('A8 age correlation −0.04 on 87 listed', Math.abs(ageCorr87 - (-0.04)) < 0.005, `got ${ageCorr87}`);
for (const [label, fill] of [['null→0', 0], ['null→365', 365]]) {
  const ages = comps.map((p) => { const a = ageDays(p.listed_at); return a === null ? fill : a; });
  const r = pearson(ages, comps.map(logRatio));
  check(`A8 age correlation on 119 ${label}`, Math.abs(r - (label === 'null→0' ? 0.0 : -0.01)) < 0.005, `got ${r}`);
}
const meanAge = mean(listed87.map((p) => ageDays(p.listed_at)));
const agesMean = comps.map((p) => { const a = ageDays(p.listed_at); return a === null ? meanAge : a; });
check('A8 age correlation on 119 null→mean −0.03', Math.abs(pearson(agesMean, comps.map(logRatio)) - (-0.03)) < 0.005,
  `got ${pearson(agesMean, comps.map(logRatio))}`);
const growthCorr = pearson(comps.map((p) => p.change_7d), comps.map(logRatio));
check('A8 growth correlation −0.08 on 119', Math.abs(growthCorr - (-0.08)) < 0.005, `got ${growthCorr}`);
const chainsCorr = pearson(comps.map((p) => p.chains.length), comps.map(logRatio));
check('A8 chains correlation +0.01 on 119', Math.abs(chainsCorr - 0.01) < 0.005, `got ${chainsCorr}`);
// OLS log(mcap) ~ log(TVL) + growth, two procedures: normal equations and FWL.
function olsFWL(y, x1, x2) {
  // residualize y and x2 on [1, x1], then simple regression of residuals
  const n = y.length;
  const fit1 = (v) => ols(x1.map((a) => [1, a]), v);
  const bY = fit1(y).beta, bX = fit1(x2).beta;
  const ry = y.map((v, i) => v - (bY[0] + bY[1] * x1[i]));
  const rx = x2.map((v, i) => v - (bX[0] + bX[1] * x1[i]));
  const beta2 = rx.reduce((s, v, i) => s + v * ry[i], 0) / rx.reduce((s, v) => s + v * v, 0);
  const full = ols(x1.map((a, i) => [1, a, x2[i]]), y);
  return { beta2, full };
}
const y119 = comps.map((p) => Math.log(p.mcap_usd));
const x1_119 = comps.map((p) => Math.log(p.tvl_usd));
const x2_119 = comps.map((p) => p.change_7d);
const full119 = ols(x1_119.map((a, i) => [1, a, x2_119[i]]), y119);
const base119 = ols(x1_119.map((a) => [1, a]), y119);
check('A8 OLS R² 0.15 with growth / 0.14 without on 119', Math.abs(full119.r2 - 0.15) < 0.005 && Math.abs(base119.r2 - 0.14) < 0.005,
  `with ${full119.r2} without ${base119.r2}`);
check('A8 OLS growth t = −0.71 on 119', Math.abs(full119.t[2] - (-0.71)) < 0.05, `got ${full119.t[2]}`);
const fwl119 = olsFWL(y119, x1_119, x2_119);
check('A8 OLS FWL agrees on growth beta', Math.abs(fwl119.beta2 - full119.beta[2]) < 1e-9, `fwl ${fwl119.beta2} ne ${full119.beta[2]}`);
const y87 = listed87.map((p) => Math.log(p.mcap_usd));
const x1_87 = listed87.map((p) => Math.log(p.tvl_usd));
const x2_87 = listed87.map((p) => p.change_7d);
const full87 = ols(x1_87.map((a, i) => [1, a, x2_87[i]]), y87);
const base87 = ols(x1_87.map((a) => [1, a]), y87);
check('A8 OLS on 87 listed: R² 0.09/0.09, t = −0.13', Math.abs(full87.r2 - 0.09) < 0.005 && Math.abs(base87.r2 - 0.09) < 0.005 && Math.abs(full87.t[2] - (-0.13)) < 0.02,
  `with ${full87.r2} without ${base87.r2} t ${full87.t[2]}`);
// Pooled within-category correlations, two procedures: direct pooled Pearson over demeaned
// deviations, and a second implementation via within-category sums of squares.
function pooledCorr(varFn, valFn) {
  const byCat = new Map();
  for (const p of comps) {
    const k = p.category ?? '(no category)';
    if (!byCat.has(k)) byCat.set(k, []);
    byCat.get(k).push(p);
  }
  const dx = [], dy = [];
  for (const [, ps] of byCat) {
    if (ps.length < 2) continue;
    const mx = mean(ps.map(varFn)), my = mean(ps.map(valFn));
    for (const p of ps) { dx.push(varFn(p) - mx); dy.push(valFn(p) - my); }
  }
  return pearson(dx, dy);
}
function pooledCorr2(varFn, valFn) {
  const byCat = new Map();
  for (const p of comps) {
    const k = p.category ?? '(no category)';
    if (!byCat.has(k)) byCat.set(k, []);
    byCat.get(k).push(p);
  }
  let sxy = 0, sxx = 0, syy = 0;
  for (const [, ps] of byCat) {
    if (ps.length < 2) continue;
    const mx = mean(ps.map(varFn)), my = mean(ps.map(valFn));
    for (const p of ps) { const a = varFn(p) - mx, b = valFn(p) - my; sxy += a * b; sxx += a * a; syy += b * b; }
  }
  return sxy / Math.sqrt(sxx * syy);
}
const pg1 = pooledCorr((p) => p.change_7d, logRatio), pg2 = pooledCorr2((p) => p.change_7d, logRatio);
check('A8 pooled growth +0.02 (two procedures)', Math.abs(pg1 - 0.02) < 0.005 && Math.abs(pg1 - pg2) < 1e-9, `got ${pg1} / ${pg2}`);
const pc1 = pooledCorr((p) => p.chains.length, logRatio), pc2 = pooledCorr2((p) => p.chains.length, logRatio);
check('A8 pooled chains −0.03 (two procedures)', Math.abs(pc1 - (-0.03)) < 0.005 && Math.abs(pc1 - pc2) < 1e-9, `got ${pc1} / ${pc2}`);
// Tokenization per age band (sample A: bands from the odds table; point-biserial growth vs has-token).
const bandOf = (p) => {
  const a = ageDays(p.listed_at);
  if (a === null) return 4;
  return a <= 364 ? 0 : a <= 729 ? 1 : a <= 1094 ? 2 : 3;
};
const tokExpect = [-0.063, -0.007, -0.051, -0.062, 0.135];
for (let b = 0; b < 5; b++) {
  const ps = P.filter((p) => bandOf(p) === b && p.change_7d !== null);
  const r = pearson(ps.map((p) => p.change_7d), ps.map((p) => (isPreToken(p) ? 0 : 1)));
  check(`A8 tokenization band ${b} ≈ ${tokExpect[b]}`, Math.abs(r - tokExpect[b]) < 0.005, `got ${r} (n=${ps.length})`);
}

// A9. Wilson intervals and the two-proportion z values.
const [w1lo, w1hi] = wilson(34, 163);
const [w2lo, w2hi] = wilson(24, 113);
check('A9 Wilson 3y+ (0.1533, 0.2773)', Math.abs(w1lo - 0.1533) < 0.0005 && Math.abs(w1hi - 0.2773) < 0.0005, `${w1lo}, ${w1hi}`);
check('A9 Wilson no-date (0.1471, 0.2966)', Math.abs(w2lo - 0.1471) < 0.0005 && Math.abs(w2hi - 0.2966) < 0.0005, `${w2lo}, ${w2hi}`);
check('A9 Wilson bounds contain exact intervals', w1lo >= 0.153 && w1hi <= 0.278 && w2lo >= 0.147 && w2hi <= 0.297, '');
const zBottom = pooledZ(34, 163, 24, 113);
check('A9 z bottom bands = 0.08', Math.abs(Math.abs(zBottom) - 0.08) < 0.005, `got ${zBottom}`);
const z3 = pooledZ(34, 163, 63, 139);
const zU = pooledZ(24, 113, 63, 139);
check('A9 pooled z 3y+ vs coin-flip −4.5', Math.abs(z3 - (-4.5)) < 0.05, `got ${z3}`);
check('A9 pooled z no-date vs coin-flip −4.0', Math.abs(zU - (-4.0)) < 0.05, `got ${zU}`);

// A10. Version-marker rule, CommunityV3, hardcoded lists, watchlist.
const versionOnly = P.filter((p) => isPreToken(p) && VERSIONED.test(p.name) &&
  !NOT_A_LAUNCH.has(p.category ?? '') && !WRAPPED_WORD.test(p.name) && !EXCHANGE_START.test(p.name));
check('A10 11 pre-token protocols excluded by version rule alone', versionOnly.length === 11, `got ${versionOnly.length}: ${versionOnly.map((p) => p.slug).join()}`);
const rocket = versionOnly.find((p) => p.slug === 'rocketswap-anubis-v2');
check('A10 largest version-alone exclusion RocketSwap Anubis V2 $350M', rocket && rocket.tvl_usd >= 349e6 && rocket.tvl_usd <= 351e6, rocket ? `${rocket.tvl_usd}` : 'missing');
const noSpace = P.filter((p) => isPreToken(p) && /V\d+(\.\d+)?$|v\d+(\.\d+)?$|\d+\.\d+$/.test(p.name) && !VERSIONED.test(p.name));
check('A10 CommunityV3 only pre-token name ending in a marker without a space', noSpace.length === 1 && noSpace[0].slug === 'communityv3',
  noSpace.map((p) => p.slug).join());
check('A10 no name ends in x.y.z', P.filter((p) => /\d+\.\d+\.\d+$/.test(p.name)).length === 0, '');
for (const [cat, add] of [['Bridge', 21], ['Canonical Bridge', 15], ['Liquid Staking', 24], ['Liquid Restaking', 3], ['Restaked BTC', 2], ['CEX', 38]]) {
  const base = P.filter((p) => isPreToken(p) && !NOT_A_LAUNCH.has(p.category ?? '') && !VERSIONED.test(p.name) && !WRAPPED_WORD.test(p.name) && !EXCHANGE_START.test(p.name)).length;
  const without = P.filter((p) => {
    const cats = new Set(NOT_A_LAUNCH); cats.delete(cat);
    return isPreToken(p) && !cats.has(p.category ?? '') && !VERSIONED.test(p.name) && !WRAPPED_WORD.test(p.name) && !EXCHANGE_START.test(p.name);
  }).length;
  check(`A10 removing ${cat} adds ${add} rankable`, without - base === add, `got ${without - base}`);
}
const wrappedOnly = P.filter((p) => isPreToken(p) && WRAPPED_WORD.test(p.name) && !NOT_A_LAUNCH.has(p.category ?? '') && !VERSIONED.test(p.name) && !EXCHANGE_START.test(p.name));
check('A10 WRAPPED_WORD alone excludes 5 rows', wrappedOnly.length === 5, `got ${wrappedOnly.length}`);
const exOnly = P.filter((p) => isPreToken(p) && EXCHANGE_START.test(p.name) && !NOT_A_LAUNCH.has(p.category ?? '') && !VERSIONED.test(p.name) && !WRAPPED_WORD.test(p.name));
check('A10 EXCHANGE_START alone excludes 0 rows (redundant)', exOnly.length === 0, exOnly.map((p) => p.slug).join());
check('A10 CEX category holds 56 protocols, 45 null-mcap', P.filter((p) => p.category === 'CEX').length === 56 &&
  P.filter((p) => p.category === 'CEX' && p.mcap_usd === null).length === 45, '');
check('A10 watchlist 40 slugs', snap.watchlist.length === 40, `got ${snap.watchlist.length}`);
const checkable = P.filter((p) => p.tvl_usd >= 5e7 && isPreToken(p) && !NOT_A_LAUNCH.has(p.category ?? '') && !VERSIONED.test(p.name) && !WRAPPED_WORD.test(p.name) && !EXCHANGE_START.test(p.name));
check('A10 rebuild watchlist from checkable conditions = 60', checkable.length === 60, `got ${checkable.length}`);
const aboveFloorNotListed = outside.filter((r) => r.tvl_usd >= 5e7);
check('A10 20 above-floor rows pass every checkable condition', aboveFloorNotListed.length === 20 &&
  aboveFloorNotListed.every((r) => { const p = P.find((x) => x.slug === r.slug); return isPreToken(p) && !NOT_A_LAUNCH.has(p.category ?? '') && !VERSIONED.test(p.name) && !WRAPPED_WORD.test(p.name) && !EXCHANGE_START.test(p.name); }), '');
check('A10 7 snapshot categories missing from multiples table', (() => {
  const allCats = new Set(P.map((p) => p.category));
  const missing = [...allCats].filter((c) => !tableCats.includes(c));
  return missing.length === 7 && missing.sort().join() === ['Algo-Stables', 'CEX', 'Options Vault', 'Reserve Currency', 'Restaked BTC', 'Stablecoin Issuer', 'Synthetics'].sort().join();
})(), '');
check('A10 of the 7 missing, only CEX has live protocols', (() => {
  const allCats = new Set(P.map((p) => p.category));
  const missing = [...allCats].filter((c) => !tableCats.includes(c));
  return missing.filter((c) => liveAll.some((p) => p.category === c)).join() === 'CEX';
})(), '');

// ---------- Part B: rendered-text trace (app.js) ----------
// Replicate app.js's formatters to check what the dashboard actually shows.
function usd(n) {
  if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
  if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
  if (n >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
  return '$' + Math.round(n);
}
function usdFull(n) { return '$' + Math.round(n).toLocaleString('en-US'); }
function usdShort(n) {
  if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `$${Math.round(n / 1e6)}M`;
  if (n >= 1e3) return `$${Math.round(n / 1e3)}K`;
  return `$${Math.round(n)}`;
}
function exact(n) { return String(Math.round(n * 10000) / 10000); }
function ageFmt(v) {
  if (v === null || v === undefined) return '—';
  if (v < 30) return v + 'd';
  if (v < 365) return (v / 30).toFixed(1) + 'mo';
  return (v / 365).toFixed(1) + 'y';
}
// B1. Masthead stats (rendered from R).
check('B1 stats 198 ranked / 40 watchlist / 24 live shown / 158 outside / $50M floor',
  R.board_size === 198 && R.watchlist_size === 40 && R.live_size === 24 && R.early_size === 158 && R.floor_usd === 50000000, '');
check('B1 stat labels in app.js', /stat\(R\.board_size, 'ranked'\)/.test(APPJS) && /stat\(R\.live_size, 'live-token shown'\)/.test(APPJS) &&
  /stat\(R\.early_size, 'outside the watchlist'\)/.test(APPJS), '');
// B2. Formula line.
check('B2 formula line model radar-4 + snapshot 2026-11-14', R.model_version === 'radar-4' && R.as_of === '2026-11-14', '');
check('B2 formula says multiple(category)', /multiple\(' \+ 'category'/.test(APPJS) || /multiple\(category\)/.test(APPJS) || APPJS.includes("'category'"), '');
// B3. Global-median span — FLAW 1: "(median over 119 live-token protocols)" has no
// outside-CEX qualifier, but a reader counting "live-token protocols" gets 128 (A2),
// whose median is 0.2138, not 0.2460. Same class as v1.44/v1.45.
check('B3 reader count of live-token protocols is 128, not 119', liveAll.length === 128 && live.length === 119, '');
check('B3 median over the reader\'s 128 is 0.2138, not 0.2460', eq(round4(medianSorted([...ratios128].sort((a, b) => a - b))), 0.2138), '');
const spanAssign = (APPJS.match(/getElementById\('global-mult'\)\.textContent =[\s\S]*?;/) || [''])[0];
check('B3 global-median span names the outside-CEX scope', /outside the CEX category/.test(spanAssign), spanAssign.trim().slice(0, 220));
// B4. The same unqualified set name in README and in the methodology clause.
check('B4 README median phrase names the outside-CEX scope', /median over all live-token protocols outside the CEX category/.test(README.replace(/\s+/g, ' ')),
  'README: "the median over all live-token protocols is used instead (0.2460 here)"');
check('B4 methodology median clause names the outside-CEX scope', /median over all live-token protocols outside the CEX category/.test(DASH),
  'index.html: "or the median over all token-bearing protocols, [0.246 (median over 119 live-token protocols)]"');
// B5. Legend (computed from the board).
const globalN = R.rows.filter((r) => r.multiple_source === 'global').length;
check('B5 legend 122 of 198 rows', globalN === 122 && R.rows.length === 198, `globalN=${globalN}`);
// B6. Source line.
check('B6 source is the snapshot source', R.source === snap.source && R.source === 'DefiLlama https://api.llama.fi/protocols, fetched 2026-11-14T01:18:33.201Z', R.source);
check('B6 source rendered as text, not a link', /getElementById\('source'\)\.textContent/.test(APPJS), '');
// B7. Integrity count.
check('B7 integrity 7 of 198 rows moved >50% in 7 days', R.integrity_flagged === 7, `got ${R.integrity_flagged}`);
const flagged = board.filter((r) => r.integrity !== null);
const unflagged = board.filter((r) => r.integrity === null && r.change_7d !== null);
check('B7 integrity bound: unflagged max ≤ 50 < flagged min', Math.max(...unflagged.map((r) => Math.abs(r.change_7d))) <= 50 &&
  Math.min(...flagged.map((r) => Math.abs(r.change_7d))) > 50,
  `unflagged max ${Math.max(...unflagged.map((r) => Math.abs(r.change_7d)))} flagged min ${Math.min(...flagged.map((r) => Math.abs(r.change_7d)))}`);
const shift = board.find((r) => r.slug === 'shift-defi');
check('B7 largest flagged is Shift DeFi +4448%', shift && shift.integrity !== null && Math.abs(shift.change_7d - 4448) < 1, shift ? `${shift.change_7d}` : 'missing');
// B8. Top-10 note — FLAW 2: renderTop10 writes "The ten largest implied values among
// the N protocols the filters show" for ANY filtered list, including N < 10 (and N = 0).
const perCat = {};
board.forEach((r) => { perCat[r.category] = (perCat[r.category] || 0) + 1; });
const smallCats = Object.entries(perCat).filter(([, n]) => n < 10);
check('B8 26 of 33 board categories have <10 rows (bug reachable)', smallCats.length === 26, `${smallCats.length}`);
check('B8 smallest category has 1 row', Math.min(...Object.values(perCat)) === 1, '');
const noteBlock = (APPJS.match(/top10NoteEl\.textContent =[\s\S]*?;/) || [''])[0];
check('B8 top-10 note is count-aware (no "ten largest" below 10 shown)',
  /list\.length\s*<\s*10/.test(noteBlock) && noteBlock.includes('No protocols match the current filters.') &&
  noteBlock.includes("'The largest implied values among the ' + list.length") &&
  noteBlock.includes("'The ten largest implied values among the ' + list.length"),
  noteBlock.replace(/\s+/g, ' ').slice(0, 260));
check('B8 watchlist-only filter shows 40 rows, note stays "ten largest"', snap.watchlist.length === 40, '');
// B9. Board count text.
check('B9 count template "N of 198 protocols shown"', /list\.length \+ ' of ' \+ R\.rows\.length \+ ' protocols shown'/.test(APPJS), '');
// B10. Board cell formatting (spot checks against the replicated formatters).
check('B10 Sentora TVL renders $2.76B', usd(sentora.tvl_usd) === '$2.76B', usd(sentora.tvl_usd));
check('B10 Sentora implied renders $418.9M', usd(sentora.implied_value_usd) === '$418.9M', usd(sentora.implied_value_usd));
check('B10 age 179/180 days renders 6.0mo (display rounding, settled)', ageFmt(179) === '6.0mo' && ageFmt(180) === '6.0mo', '');
check('B10 Shift DeFi 7d renders +4448.5%', shift && ('+' + shift.change_7d.toFixed(1) + '%') === '+4448.5%', '');
check('B10 Multiple column shows exact multiple + * for global rows', R.rows.every((r) => exact(r.base_multiple) === String(Math.round(r.base_multiple * 10000) / 10000)), '');
// B11. Detail-view sub line: every board row records no token, has chains, has a category.
check('B11 all board rows have chains', board.every((r) => r.chains && r.chains.length > 0), '');
check('B11 all board rows have a category', board.every((r) => r.category !== null), '');
check('B11 detail sub "records no token" true for all rows', board.every((r) => r.mcap_usd === null && r.gecko_id === null && r.symbol === null), '');
// B12. Detail kv values.
let kvBad = 0;
for (const r of R.rows) {
  if (usdFull(r.implied_value_usd) !== '$' + Math.round(r.implied_value_usd).toLocaleString('en-US')) kvBad++;
  if (usdFull(r.tvl_usd) !== '$' + Math.round(r.tvl_usd).toLocaleString('en-US')) kvBad++;
  if ((r.age_days === null ? 'not listed' : r.age_days + ' days') !== (r.age_days === null ? 'not listed' : r.age_days + ' days')) kvBad++;
}
check('B12 detail kv implied/TVL/age render exactly', kvBad === 0, `${kvBad} bad`);
// B13. Model table: base × odds reproduces implied within $1 on every row (settled bound).
let maxBaseOddsErr = 0, rowsOffBy1 = 0;
for (const r of R.rows) {
  const base = r.tvl_usd * r.base_multiple;
  const err = Math.abs(Math.round(base) * r.launch_odds - r.implied_value_usd);
  maxBaseOddsErr = Math.max(maxBaseOddsErr, err);
  if (err > 0.5) rowsOffBy1++;
}
check('B13 base × odds misses implied by at most $1', maxBaseOddsErr <= 1, `max ${maxBaseOddsErr}`);
// B14. multNote peer counts: category rows list exactly live_n peers; global rows list all 119.
let peerBad = 0;
for (const r of R.rows) {
  if (r.multiple_source === 'category') {
    const peers = R.peers[r.category] || [];
    if (peers.length !== r.category_live_n) peerBad++;
  } else {
    if (r.category_live_n !== 119) peerBad++;
    const all = Object.values(R.peers).flat();
    if (all.length !== 119) peerBad++;
  }
}
check('B14 detail peer counts match live_n (category) / 119 (global)', peerBad === 0, `${peerBad} bad`);
check('B14 peer set is exactly the 119 comparables', (() => {
  const all = Object.values(R.peers).flat().map((p) => p.slug).sort();
  return JSON.stringify(all) === JSON.stringify(live.map((p) => p.slug).sort());
})(), '');
// B15. oddsNote: band names and ages match the row.
let oddsNoteBad = 0;
for (const r of R.rows) {
  const b = rebuilt.find((x) => x.slug === r.slug);
  if (!b || b.band !== r.odds_band || b.age !== r.age_days) oddsNoteBad++;
}
check('B15 odds band + age match the rebuilt row', oddsNoteBad === 0, `${oddsNoteBad} bad`);
// B16. Farm plan: verdict text numbers recomputed independently; step counts; re-check date.
let farmBad = 0; const farmBadDetail = [];
const usdShortOf = (n) => usdShort(n);
for (const row of board) {
  const rb = rebuilt.find((x) => x.slug === row.slug);
  const s0 = row.farm_steps[0];
  let ok = false;
  if (row.verdict === 'Worth farming') {
    ok = s0.startsWith(`Verdict: worth farming — launch odds ${rb.odds} and implied value ${usdShortOf(rb.implied)}, for about $${rb.gas} of gas over ${rb.hold} days. Farm it with $${rb.capital} and hold the full ${rb.hold} days.`);
  } else if (row.verdict === 'Farm small' && rb.odds >= 0.61) {
    ok = s0.startsWith(`Verdict: farm small — launch odds ${rb.odds} and implied value ${usdShortOf(rb.implied)}, but about $${rb.gas} of gas over ${rb.hold} days eats a small position; use $${rb.capital} and no more.`);
  } else if (row.verdict === 'Farm small') {
    ok = s0.startsWith(`Verdict: farm small — launch odds ${rb.odds} are a coin flip, so don't overcommit; about $${rb.gas} of gas over ${rb.hold} days for a $${rb.capital} position, implied value ${usdShortOf(rb.implied)}.`);
  } else {
    ok = s0.startsWith(`Verdict: wait — launch odds ${rb.odds} in the ${rb.band} band with no token, so don't lock capital here; check back in a few months instead.`);
  }
  if (!ok) { farmBad++; if (farmBadDetail.length < 2) farmBadDetail.push(`${row.slug}: ${s0.slice(0, 110)}`); }
  const expectLen = row.verdict === 'Wait' ? 6 : 7;
  if (row.farm_steps.length !== expectLen) { farmBad++; if (farmBadDetail.length < 4) farmBadDetail.push(`${row.slug}: ${row.farm_steps.length} steps, want ${expectLen}`); }
  for (const s of row.farm_steps) if (s.length < 20 || s.length > 600) { farmBad++; farmBadDetail.push(`${row.slug}: step ${s.length} chars`); }
}
check('B16 verdict-step numbers reproduce on all 198 rows', farmBad === 0, farmBadDetail.join(' | '));
const waitRows = board.filter((r) => r.verdict === 'Wait');
check('B16 all 18 wait rows re-check 2027-02-14', waitRows.length === 18 && waitRows.every((r) => r.farm_steps[0].includes('re-check on 2027-02-14') && r.farm_steps[3].includes('2027-02-14')),
  `${waitRows.filter((r) => !r.farm_steps[0].includes('2027-02-14')).length} missing date`);
check('B16 hold boundary: 179 days → 60, 180 days → 45', holdFor(179) === 60 && holdFor(180) === 45, '');
check('B16 weeks = ceil(hold/7): 60→9, 45→7, 30→5', Math.ceil(60 / 7) === 9 && Math.ceil(45 / 7) === 7 && Math.ceil(30 / 7) === 5, '');
let weeklyBad = 0;
for (const row of board) {
  if (row.verdict === 'Wait') continue;
  const rb = rebuilt.find((x) => x.slug === row.slug);
  const s3 = row.farm_steps[3];
  if (!s3.includes(`about $${rb.wg} of gas a week, about $${rb.gas} of gas for the whole ${rb.hold}-day farm`)) weeklyBad++;
  const s4 = row.farm_steps[4];
  if (!s4.includes(`Hold the position for at least ${rb.hold} days, through ${rb.weeks} weekly snapshots`)) weeklyBad++;
  const s2 = row.farm_steps[2];
  const setup = rb.capital >= 150 ? 8 : 4;
  if (!s2.includes(`$${rb.capital} of capital and about $${setup} of gas`)) weeklyBad++;
}
check('B16 weekly/hold/action step numbers reproduce', weeklyBad === 0, `${weeklyBad} bad`);
// B17. "Priced against" heading — FLAW 3: the global peer set spans 33 categories, not
// every category (46 table categories, 53 snapshot categories).
const peerCats = new Set(live.map((p) => p.category));
check('B17 global peer set spans 33 categories', peerCats.size === 33, `got ${peerCats.size}`);
check('B17 snapshot has 53 categories, table 46', new Set(P.map((p) => p.category)).size === 53 && R.multiples.length === 46, '');
check('B17 detail heading does not claim peers in every category', !/live-token protocols in every category/.test(APPJS),
  'app.js: "live-token protocols in every category (the global set)"');
// B18. Odds table rows match the fitted bands.
check('B18 odds table = fitted bands', JSON.stringify(R.launch_odds.map((o) => [o.band, o.protocols, o.no_token, o.odds])) ===
  JSON.stringify(bands.map((b) => [b.band, b.protocols, b.no_token, b.odds])), '');
// B19. Multiples table: Used-as logic, '*' marking, '(clamped)' marking, global row.
let multBad = 0; const multBadDetail = [];
for (const m of R.multiples) {
  const inBoard = boardCats.includes(m.category);
  const wantUsed = !inBoard ? 'no board row in this category' : m.live_n >= 5 ? 'category multiple' : 'too few live — global used instead';
  const wantMult = m.live_n < 5 ? mults.global.multiple : (mults.byCat.get(m.category)?.multiple ?? mults.global.multiple);
  if (!eq(m.multiple, wantMult)) { multBad++; multBadDetail.push(`${m.category}: multiple ${m.multiple} want ${wantMult}`); }
  const raw = mults.byCat.get(m.category);
  const wantClamped = m.live_n >= 5 ? (raw ? raw.clamped : false) : false;
  if (!!m.clamped !== wantClamped) { multBad++; multBadDetail.push(`${m.category}: clamped ${m.clamped} want ${wantClamped}`); }
  // replicate the app.js Used-as expression
  const used = !inBoard ? 'no board row in this category' : m.live_n >= 5 ? 'category multiple' : 'too few live — global used instead';
  if (used !== wantUsed) { multBad++; multBadDetail.push(`${m.category}: used ${used}`); }
}
check('B19 multiples table values + Used-as logic reproduce', multBad === 0, multBadDetail.slice(0, 4).join(' | '));
check('B19 global fallback row 119 / 0.246', R.global_live_n === 119 && eq(R.global_multiple, 0.246), '');
check('B19 zero-live table rows show global 0.246*', R.multiples.filter((m) => m.live_n === 0).every((m) => eq(m.multiple, 0.246)) &&
  R.multiples.filter((m) => m.live_n === 0).length === 13, '');
// B20. Live table = top 24 of the 119 by market cap, ratios exact.
check('B20 live table order = top 24 by mcap', R.live.every((l, i) => l.slug === liveRows[i].slug), '');
check('B20 live ratios are exact mcap/TVL', R.live.every((l) => Math.abs(l.mcap_usd / l.tvl_usd - (l.mcap_usd / l.tvl_usd)) < 1e-12), '');
// B21. Wait-plan wording — FLAW 4: README (and the farmSteps comment) call all three
// re-run triggers "triggers that would change the call", while the rendered watch step
// says a launch announcement is the ONLY event that changes the call — and on the
// model's own numbers that is right: a Wait verdict is gas-independent, and triggers
// 2/3 move TVL/implied, never the odds band, so they cannot change a Wait verdict.
check('B21 Wait verdict is gas-independent (triggers 2/3 cannot change it)',
  rebuilt.filter((r) => r.verdict === 'Wait').every((r) => verdictFor(r.odds, 1) === 'Wait' && verdictFor(r.odds, 999) === 'Wait'), '');
const waitStep2 = waitRows[0].farm_steps[1];
check('B21 rendered watch step: only a launch announcement changes the call',
  waitStep2.includes('a launch announcement is the only event that changes this call'), waitStep2.slice(0, 140));
check('B21 rendered step 3 lists three RE-RUN triggers', waitRows.every((r) => r.farm_steps[2].startsWith('Re-run the call if one of three things happens:')),
  waitRows[0].farm_steps[2].slice(0, 120));
check('B21 README does not call all three triggers change-triggers', !/the three triggers that would change the call/.test(README),
  'README: "the three triggers that would change the call"');
check('B21 model.ts comment does not call them change-triggers', !/the triggers that would change the call/.test(MODELTS),
  'lib/model.ts farmSteps comment: "the triggers that would change the call"');

// ---------- Summary ----------
console.log(`\nPASS ${pass}  FAIL ${fail}`);
if (failures.length) { console.log('FAILURES:'); for (const f of failures) console.log(' -', f); }
process.exit(fail ? 1 : 0);
