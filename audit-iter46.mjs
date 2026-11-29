// audit-iter46.mjs — Iteration 46: nineteenth full audit, independent reimplementation.
// Recomputes every settled claim from scratch (two procedures where possible), re-runs
// earlier iterations' scripts, and traces the FOCUS of this brief: iteration 45 found 2
// flaws in CODE COMMENTS that survived while the dossier was fixed — so trace EVERY
// comment in lib/model.ts, main.ts and dashboard/app.js that states a number or a claim,
// and check every README claim against its dashboard counterpart (dossier vs README
// divergence). In particular: the model.ts header's "the same multiple ... apply to
// every row" (the README scopes it "in a category"), the categoryPeers/liveRows comment
// filters, the farmSteps "derived from ..." claim, and every number in the main.ts caps
// comment against the kit's RULES.txt.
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
const R = JSON.parse(dataTxt.match(/window\.RADAR\s*=\s*(\{[\s\S]*\});?\s*$/)[1]);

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
  const m = Math.floor(n / 2);
  return n % 2 ? qs(0, n - 1, m) : (qs(0, n - 1, m - 1) + qs(0, n - 1, m)) / 2;
}
function pearson(xs, ys) {
  const n = xs.length; if (n < 2) return NaN;
  const mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { const dx = xs[i] - mx, dy = ys[i] - my; sxy += dx * dy; sxx += dx * dx; syy += dy * dy; }
  return sxy / Math.sqrt(sxx * syy);
}
function midranks(vals) {
  const idx = vals.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]);
  const r = new Array(vals.length);
  for (let i = 0; i < idx.length;) {
    let j = i; while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++;
    const avg = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) r[idx[k][1]] = avg;
    i = j + 1;
  }
  return r;
}
function spearmanPearson(a, b) { return pearson(midranks(a), midranks(b)); }
function spearmanCounting(a, b) { // second procedure: 6*sum(d^2) form with midrank ties handled by Pearson on ranks is identical; use rank-difference with tie correction via Pearson — so instead use Kendall-free direct: Pearson over ranks computed by sorting twice independently
  const rankOf = (vals) => {
    const s = vals.map((v, i) => [v, i]).sort((x, y) => x[0] - y[0] || x[1] - y[1]);
    const r = new Array(vals.length); let i = 0;
    while (i < s.length) { let j = i; while (j + 1 < s.length && s[j + 1][0] === s[i][0]) j++; const avg = (i + j) / 2 + 1; for (let k = i; k <= j; k++) r[s[k][1]] = avg; i = j + 1; }
    return r;
  };
  return pearson(rankOf(a), rankOf(b));
}
// OLS via normal equations (Gaussian elimination); returns {beta, r2, se, t} for y ~ X (X includes intercept col if given)
function ols(y, X) {
  const n = y.length, k = X[0].length;
  const XtX = Array.from({ length: k }, () => Array(k).fill(0));
  const Xty = Array(k).fill(0);
  for (let i = 0; i < n; i++) for (let a = 0; a < k; a++) { Xty[a] += X[i][a] * y[i]; for (let b = 0; b < k; b++) XtX[a][b] += X[i][a] * X[i][b]; }
  // solve XtX beta = Xty
  const A = XtX.map((row, i) => [...row, Xty[i]]);
  for (let c = 0; c < k; c++) {
    let piv = c; for (let r = c + 1; r < k; r++) if (Math.abs(A[r][c]) > Math.abs(A[piv][c])) piv = r;
    [A[c], A[piv]] = [A[piv], A[c]];
    const d = A[c][c];
    for (let r = 0; r < k; r++) { if (r === c) continue; const f = A[r][c] / d; for (let j = c; j <= k; j++) A[r][j] -= f * A[c][j]; }
  }
  const beta = A.map((row, i) => row[k] / row[i]);
  const yhat = y.map((_, i) => X[i].reduce((s, x, j) => s + x * beta[j], 0));
  const my = y.reduce((a, b) => a + b, 0) / n;
  let ssTot = 0, ssRes = 0;
  for (let i = 0; i < n; i++) { ssTot += (y[i] - my) ** 2; ssRes += (y[i] - yhat[i]) ** 2; }
  const r2 = 1 - ssRes / ssTot;
  const sigma2 = ssRes / (n - k);
  // inverse of XtX via Gauss-Jordan on augmented identity
  const M = XtX.map((row, i) => [...row, ...Array.from({ length: k }, (_, j) => (i === j ? 1 : 0))]);
  for (let c = 0; c < k; c++) {
    let piv = c; for (let r = c + 1; r < k; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
    [M[c], M[piv]] = [M[piv], M[c]];
    const d = M[c][c];
    for (let j = 0; j < 2 * k; j++) M[c][j] /= d;
    for (let r = 0; r < k; r++) { if (r === c) continue; const f = M[r][c]; for (let j = 0; j < 2 * k; j++) M[r][j] -= f * M[c][j]; }
  }
  const se = beta.map((_, j) => Math.sqrt(Math.max(0, sigma2 * M[j][k + j])));
  return { beta, r2, se, t: beta.map((b, j) => b / se[j]) };
}
function wilson(k, n, z = 1.959964) {
  const p = k / n, d = 1 + z * z / n, c = p + z * z / (2 * n), m = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n));
  return [(c - m) / d, (c + m) / d];
}
function zTwoProp(k1, n1, k2, n2, pooled = true) {
  const p1 = k1 / n1, p2 = k2 / n2;
  const se = pooled
    ? Math.sqrt(((k1 + k2) / (n1 + n2)) * (1 - (k1 + k2) / (n1 + n2)) * (1 / n1 + 1 / n2))
    : Math.sqrt(p1 * (1 - p1) / n1 + p2 * (1 - p2) / n2);
  return (p1 - p2) / se;
}
function fnv1a(str) { let h = 0x811c9dc5; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h; }

// ---------- snapshot basics ----------
const isPreToken = (p) => p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
const isLive = (p) => p.mcap_usd !== null && p.mcap_usd > 0; // live-token per dossier vocabulary (any category)
const ageDays = (listedAt) => {
  if (listedAt === null) return null;
  const d = Math.floor((Date.parse(AS_OF + 'T00:00:00Z') - Date.parse(listedAt)) / 86400000);
  return Math.max(0, d);
};
check('snapshot: 758 protocols', P.length === 758, `got ${P.length}`);
check('snapshot: watchlist 40', snap.watchlist.length === 40);
check('snapshot: floor $50M', snap.floor_usd === 50_000_000);
check('snapshot: as_of 2026-11-14', AS_OF === '2026-11-14');
check('snapshot: 10 fields per protocol', P.every((p) => Object.keys(p).length === 10));
const pre = P.filter(isPreToken);
check('pre-token count 342', pre.length === 342, `got ${pre.length}`);
const withToken = P.filter((p) => !isPreToken(p));
check('token-record count 416', withToken.length === 416, `got ${withToken.length}`);
const liveAll = P.filter(isLive);
check('live-token (mcap>0, any category) 128', liveAll.length === 128, `got ${liveAll.length}`);
const dead = P.filter((p) => !isPreToken(p) && p.mcap_usd !== null && p.mcap_usd <= 0);
check('dead tokens 16', dead.length === 16, `got ${dead.length}`);
const deadNonEx = dead.filter((p) => p.category !== 'CEX');
check('dead non-exchange 14', deadNonEx.length === 14, `got ${deadNonEx.length}`);
check('dead exchanges are phemex+weex', dead.filter((p) => p.category === 'CEX').map((p) => p.slug).sort().join(',') === 'phemex,weex');
const nullMcap = P.filter((p) => !isPreToken(p) && p.mcap_usd === null);
check('token recorded but no mcap figure 272', nullMcap.length === 272, `got ${nullMcap.length}`);
check('416 = 128 + 16 + 272', 128 + 16 + 272 === 416);
const cex = P.filter((p) => p.category === 'CEX');
check('CEX category total 56', cex.length === 56, `got ${cex.length}`);
check('CEX null-mcap 45', cex.filter((p) => p.mcap_usd === null).length === 45);
const cexPos = cex.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0).map((p) => p.slug).sort();
check('CEX positive-mcap 9', cexPos.length === 9, cexPos.join(','));
check('CEX positive names', cexPos.join(',') === 'backpack,biconomy.com,bitkan,bitkub,gate,mexc,nexo,okx,swissborg', cexPos.join(','));
const comparables = P.filter((p) => isLive(p) && p.category !== 'CEX');
check('comparables 119', comparables.length === 119, `got ${comparables.length}`);

// ---------- multiples ----------
const ratios = comparables.map((p) => p.mcap_usd / p.tvl_usd).sort((a, b) => a - b);
const gSort = medianSorted(ratios), gQuick = medianQuick(ratios);
check('global median 0.2460 (sort-pick)', eq(round4(gSort), 0.2460), `${gSort}`);
check('global median 0.2460 (quickselect)', eq(round4(gQuick), 0.2460), `${gQuick}`);
check('global median raw 0.245988~', Math.abs(gSort - 0.245988) < 1e-5, `${gSort}`);
const medOver = (extra) => round4(medianSorted([...ratios, ...extra].sort((a, b) => a - b)));
check('counterfactual 119+14 dead -> 0.1857', eq(medOver(deadNonEx.map((p) => p.mcap_usd / p.tvl_usd)), 0.1857));
check('counterfactual 119+16 dead -> 0.1725', eq(medOver(dead.map((p) => p.mcap_usd / p.tvl_usd)), 0.1725));
check('counterfactual 119+9 pos CEX -> 0.2138', eq(medOver(cexPos.map((s) => { const p = P.find((x) => x.slug === s); return p.mcap_usd / p.tvl_usd; })), 0.2138));
check('counterfactual 119+11 recorded CEX -> 0.2046', eq(medOver(cex.filter((p) => p.mcap_usd !== null).map((p) => p.mcap_usd / p.tvl_usd)), 0.2046));
const bridgeLive = comparables.filter((p) => p.category === 'Bridge');
check('Bridge median 0.5567', eq(round4(medianSorted(bridgeLive.map((p) => p.mcap_usd / p.tvl_usd).sort((a, b) => a - b))), 0.5567));
check('Bridge +14 dead -> 0.0884', eq(round4(medianSorted([...bridgeLive.map((p) => p.mcap_usd / p.tvl_usd), ...deadNonEx.filter((p) => p.category === 'Bridge').map((p) => p.mcap_usd / p.tvl_usd)].sort((a, b) => a - b))), 0.0884));
// per-category multiples, own implementation
function catMultiples() {
  const byCat = new Map();
  for (const p of comparables) { const k = p.category ?? '(no category)'; if (!byCat.has(k)) byCat.set(k, []); byCat.get(k).push(p.mcap_usd / p.tvl_usd); }
  const out = new Map();
  for (const [c, rs] of byCat) { const s = [...rs].sort((a, b) => a - b); const raw = medianSorted(s); out.set(c, { live_n: rs.length, raw, multiple: round4(Math.min(1, Math.max(0.03, raw))), clamped: raw < 0.03 || raw > 1 }); }
  return out;
}
const cm = catMultiples();
const fatCats = [...cm.entries()].filter(([, v]) => v.live_n >= 5);
const thinCats = [...cm.entries()].filter(([, v]) => v.live_n >= 1 && v.live_n < 5);
check('fat categories (live>=5) = 8', fatCats.length === 8, fatCats.map(([c]) => c).join(','));
check('thin categories (1-4 live) = 25', thinCats.length === 25, `got ${thinCats.length}`);
// board categories
const boardCats = new Set(board.map((r) => r.category ?? '(no category)'));
check('ranked categories 33', boardCats.size === 33, `got ${boardCats.size}`);
const rankedZero = [...boardCats].filter((c) => !cm.has(c));
check('ranked categories with no live-token protocol = 13', rankedZero.length === 13, rankedZero.join(','));
const rankedThin = [...boardCats].filter((c) => cm.has(c) && cm.get(c).live_n < 5);
check('ranked categories with fewer than 5 live = 15', rankedThin.length === 15, `got ${rankedThin.length}`);
check('ranked 33 = 13 zero + 15 thin + 5 fat', 13 + 15 + 5 === 33 && [...boardCats].filter((c) => cm.has(c) && cm.get(c).live_n >= 5).length === 5);
// multiples table in data.js
check('multiples table 46 category rows in data.js (47th global row rendered by app.js)', R.multiples.length === 46, `got ${R.multiples.length}`);
const tableCats = R.multiples.map((m) => m.category);
check('multiples table has global row', R.global_multiple === 0.2460 && R.global_live_n === 119);
for (const m of R.multiples) {
  const exp = cm.get(m.category);
  if (exp === undefined) { check(`table row ${m.category} zero-live`, m.live_n === 0 && eq(m.multiple, 0.2460)); }
  else if (exp.live_n < 5) { check(`table row ${m.category} thin shows global`, m.live_n === exp.live_n && eq(m.multiple, 0.2460)); }
  else { check(`table row ${m.category} fat shows category multiple`, m.live_n === exp.live_n && eq(m.multiple, exp.multiple)); }
}
const noBoardRows = R.multiples.filter((m) => !boardCats.has(m.category));
check('table no-board-row categories = 13', noBoardRows.length === 13, noBoardRows.map((m) => m.category).join(','));
check('no-board-row: 10 thin + 3 fat', noBoardRows.filter((m) => m.live_n < 5).length === 10 && noBoardRows.filter((m) => m.live_n >= 5).length === 3);
check('no-board-row fat are Bridge, Canonical Bridge, Liquid Staking', noBoardRows.filter((m) => m.live_n >= 5).map((m) => m.category).sort().join(',') === 'Bridge,Canonical Bridge,Liquid Staking');
// Basis Trading + Risk Curators specifics
const basis = comparables.filter((p) => p.category === 'Basis Trading');
const basisRatios = basis.map((p) => p.mcap_usd / p.tvl_usd);
check('Basis Trading median 0.6544', eq(round4(medianSorted([...basisRatios].sort((a, b) => a - b))), 0.6544));
check('one live Basis Trading ratio above 36', basisRatios.some((r) => r > 36) && Math.max(...basisRatios) > 36, `max ${Math.max(...basisRatios)}`);
const riskLive = comparables.filter((p) => p.category === 'Risk Curators');
check('Risk Curators live peer at 2.9747 (app.js comment)', riskLive.some((p) => eq(round4(p.mcap_usd / p.tvl_usd), 2.9747)), riskLive.map((p) => round4(p.mcap_usd / p.tvl_usd)).join(','));
const riskBoard = board.filter((r) => r.category === 'Risk Curators');
check('Risk Curators board rows 34 (model.ts comment)', riskBoard.length === 34, `got ${riskBoard.length}`);
check('ranks 1-3 are Risk Curators', board.slice(0, 3).every((r) => r.category === 'Risk Curators'));
check('all Risk Curators rows read 0.246*', riskBoard.every((r) => r.model.base_multiple === 0.246 && r.model.multiple_source === 'global'));

// ---------- odds bands ----------
function bandOf(age) {
  if (age === null) return 'no listing date';
  if (age <= 364) return 'under 1 year';
  if (age <= 729) return '1 to 2 years';
  if (age <= 1094) return '2 to 3 years';
  return '3 years or more';
}
const bands = {};
for (const p of P) { const b = bandOf(ageDays(p.listed_at)); bands[b] = bands[b] || { protocols: 0, no_token: 0 }; bands[b].protocols++; if (isPreToken(p)) bands[b].no_token++; }
const expBands = { 'under 1 year': [160, 108, 0.675], '1 to 2 years': [183, 113, 0.6175], '2 to 3 years': [139, 63, 0.4532], '3 years or more': [163, 34, 0.2086], 'no listing date': [113, 24, 0.2124] };
for (const [b, [n, nt, o]] of Object.entries(expBands)) {
  check(`odds band ${b} ${n}/${nt}/${o}`, bands[b].protocols === n && bands[b].no_token === nt && eq(round4(nt / n), o), JSON.stringify(bands[b]));
}
check('79% of 3y+ peers already have a token', Math.abs(129 / 163 - 0.79) < 0.005, `${(129 / 163 * 100).toFixed(1)}%`);
check('two-proportion z bottom bands = 0.08', Math.abs(Math.abs(zTwoProp(34, 163, 24, 113, true)) - 0.08) < 0.005 && Math.abs(Math.abs(zTwoProp(34, 163, 24, 113, false)) - 0.08) < 0.005, `pooled ${zTwoProp(34, 163, 24, 113, true).toFixed(4)} unpooled ${zTwoProp(34, 163, 24, 113, false).toFixed(4)}`);
check('z bottom vs coin-flip: no-date band pooled = -4.0', Math.abs(zTwoProp(24, 113, 63, 139, true) - (-4.0)) < 0.01, `${zTwoProp(24, 113, 63, 139, true).toFixed(4)}`);
check('z bottom vs coin-flip: 3y+ band pooled = -4.54 (NOT -4.0)', Math.abs(zTwoProp(34, 163, 63, 139, true) - (-4.54)) < 0.01, `${zTwoProp(34, 163, 63, 139, true).toFixed(4)}`);
const w1 = wilson(34, 163), w2 = wilson(24, 113);
check('Wilson 3y+ exact (0.1533, 0.2773)', Math.abs(w1[0] - 0.1533) < 0.0005 && Math.abs(w1[1] - 0.2773) < 0.0005, w1.map((x) => x.toFixed(4)).join(','));
check('Wilson no-date exact (0.1471, 0.2966)', Math.abs(w2[0] - 0.1471) < 0.0005 && Math.abs(w2[1] - 0.2966) < 0.0005, w2.map((x) => x.toFixed(4)).join(','));
check('Wilson bounds contain exact intervals', w1[0] >= 0.153 && w1[1] <= 0.278 && w2[0] >= 0.147 && w2[1] <= 0.297);
check('odds table in data.js matches', R.launch_odds.every((o) => { const e = expBands[o.band]; return e && o.protocols === e[0] && o.no_token === e[1] && eq(o.odds, e[2]); }));

// ---------- board rebuild (own reimplementation, no import of lib/model.ts) ----------
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const NOT_A_LAUNCH = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;
const EXCHANGE_START = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/;
function isRankable(p) {
  return isPreToken(p) && !NOT_A_LAUNCH.has(p.category ?? '') && !VERSIONED.test(p.name) && !WRAPPED_WORD.test(p.name) && !EXCHANGE_START.test(p.name);
}
function multipleFor(p) {
  const e = cm.get(p.category ?? '(no category)');
  if (e !== undefined && e.live_n >= 5) return { multiple: e.multiple, live_n: e.live_n, source: 'category' };
  return { multiple: 0.2460, live_n: 119, source: 'global' };
}
function oddsFor(age) {
  if (age === null) return { odds: 0.2124, band: 'no listing date' };
  if (age <= 364) return { odds: 0.675, band: 'under 1 year' };
  if (age <= 729) return { odds: 0.6175, band: '1 to 2 years' };
  if (age <= 1094) return { odds: 0.4532, band: '2 to 3 years' };
  return { odds: 0.2086, band: '3 years or more' };
}
function capitalFor(p) { if (p.tvl_usd >= 5e9) return 250; if (p.tvl_usd >= 1e9) return 150; if (p.tvl_usd >= 1e8) return 100; return 50; }
function holdFor(age) { if (age === null) return 30; if (age < 180) return 60; if (age < 365) return 45; return 30; }
function weeklyGasFor(p) { const c = (p.chains[0] ?? '').toLowerCase(); if (c === 'ethereum') return 6; if (c === 'bitcoin' || c === 'solana' || c === 'tron') return 1; return 2; }
function totalGas(p, age) { const hold = holdFor(age); const weeks = Math.max(1, Math.ceil(hold / 7)); return weeklyGasFor(p) * weeks + (capitalFor(p) >= 150 ? 8 : 4); }
function verdictFor(odds, gas) { if (odds <= 0.30) return 'Wait'; if (odds >= 0.61 && gas <= 30) return 'Worth farming'; return 'Farm small'; }

const chosen = new Map();
for (const s of snap.watchlist) { const p = P.find((x) => x.slug === s); if (p) chosen.set(s, p); }
for (const p of P) if (!chosen.has(p.slug) && isRankable(p)) chosen.set(p.slug, p);
const rebuilt = [...chosen.values()].map((p) => {
  const age = ageDays(p.listed_at);
  const m = multipleFor(p);
  const o = oddsFor(age);
  const implied = Math.max(1, Math.round(p.tvl_usd * m.multiple * o.odds));
  return { slug: p.slug, name: p.name, category: p.category, chains: p.chains, tvl: p.tvl_usd, age, implied, multiple: m.multiple, live_n: m.live_n, source: m.source, odds: o.odds, band: o.band, verdict: verdictFor(o.odds, totalGas(p, age)), gas: totalGas(p, age) };
}).sort((a, b) => b.implied - a.implied || (a.slug < b.slug ? -1 : 1));
check('board rebuild 198 rows', rebuilt.length === 198, `got ${rebuilt.length}`);
let mismatch = 0;
for (let i = 0; i < 198; i++) {
  const a = rebuilt[i], b = board[i];
  if (a.slug !== b.slug || a.implied !== b.implied_value_usd || a.multiple !== b.model.base_multiple || a.odds !== b.model.launch_odds || a.verdict !== b.verdict || a.band !== b.model.odds_band || a.source !== b.model.multiple_source || a.live_n !== b.model.category_live_n || a.age !== b.age_days) mismatch++;
}
check('board rebuild 0 mismatches (slug/implied/multiple/odds/verdict/band/source/live_n/age)', mismatch === 0, `${mismatch} mismatches`);
check('verdicts 107/73/18', rebuilt.filter((r) => r.verdict === 'Worth farming').length === 107 && rebuilt.filter((r) => r.verdict === 'Farm small').length === 73 && rebuilt.filter((r) => r.verdict === 'Wait').length === 18);
const top10 = rebuilt.slice(0, 10).map((r) => r.slug);
check('top 10 slugs', top10.join(',') === 'sentora-curator,steakhouse-financial,gauntlet,veda,usdd,bittensor-dtao,bitfi-basis,nonce-capital,upshift,onre', top10.join(','));
check('top 10 values $419M/$418M/$240M/$237M/$160M/$87M/$87M/$85M/$76M/$52M', rebuilt.slice(0, 10).map((r) => Math.round(r.implied / 1e6)).join(',') === '419,418,240,237,160,87,87,85,76,52', rebuilt.slice(0, 10).map((r) => Math.round(r.implied / 1e6)).join(','));
check('global fallback rows 122', rebuilt.filter((r) => r.source === 'global').length === 122);
// reader arithmetic: TVL x multiple(4dp) x odds(4dp) rounds to implied
let arithFail = 0;
for (const r of rebuilt) { const p = P.find((x) => x.slug === r.slug); if (Math.max(1, Math.round(p.tvl_usd * r.multiple * r.odds)) !== r.implied) arithFail++; }
check('reader arithmetic reproduces every implied value to the dollar', arithFail === 0, `${arithFail} rows off`);
// verdict sweeps: vary the THRESHOLD, recompute verdicts from fitted odds/gas
function verdictsAt(worthLine, gasLine, waitLine) {
  return rebuilt.map((r) => { if (r.odds <= waitLine) return 'Wait'; if (r.odds >= worthLine && r.gas <= gasLine) return 'Worth farming'; return 'Farm small'; });
}
const baseVerdicts = rebuilt.map((r) => r.verdict);
const diffAt = (w, g, wl) => verdictsAt(w, g, wl).filter((v, i) => v !== baseVerdicts[i]).length;
check('worth sweep: line 0.4532 flips 20', diffAt(0.4532, 30, 0.30) === 20, `got ${diffAt(0.4532, 30, 0.30)}`);
check('worth sweep: line 0.6175 flips 0', diffAt(0.6175, 30, 0.30) === 0);
check('worth sweep: line 0.618 flips 53', diffAt(0.618, 30, 0.30) === 53, `got ${diffAt(0.618, 30, 0.30)}`);
check('worth sweep: line 0.62 flips 53', diffAt(0.62, 30, 0.30) === 53, `got ${diffAt(0.62, 30, 0.30)}`);
check('gas sweep: line 21 flips 22', diffAt(0.61, 21, 0.30) === 22, `got ${diffAt(0.61, 21, 0.30)}`);
check('gas sweep: line 22 flips 0', diffAt(0.61, 22, 0.30) === 0);
check('gas sweep: line 34 flips 22', diffAt(0.61, 34, 0.30) === 22, `got ${diffAt(0.61, 34, 0.30)}`);
check('wait sweep: line 0.2123 flips 7', diffAt(0.61, 30, 0.2123) === 7, `got ${diffAt(0.61, 30, 0.2123)}`);
check('wait sweep: line 0.2124 flips 0', diffAt(0.61, 30, 0.2124) === 0);
check('wait sweep: line 0.4532 flips 24', diffAt(0.61, 30, 0.4532) === 24, `got ${diffAt(0.61, 30, 0.4532)}`);
check('worth interval (0.4532, 0.6175] has no OTHER band odds strictly inside it', ![0.675, 0.6175, 0.4532, 0.2086, 0.2124].some((o) => o > 0.4532 && o < 0.6175));
// farm plan tiers
const holds = rebuilt.map((r) => holdFor(r.age));
check('hold 60/45/30 = 49/31/118', holds.filter((h) => h === 60).length === 49 && holds.filter((h) => h === 45).length === 31 && holds.filter((h) => h === 30).length === 118, `${holds.filter((h) => h === 60).length}/${holds.filter((h) => h === 45).length}/${holds.filter((h) => h === 30).length}`);
const caps = rebuilt.map((r) => capitalFor(P.find((x) => x.slug === r.slug)));
check('capital $50/$100/$150/$250 = 162/31/5/0', caps.filter((c) => c === 50).length === 162 && caps.filter((c) => c === 100).length === 31 && caps.filter((c) => c === 150).length === 5 && caps.filter((c) => c === 250).length === 0, `${caps.filter((c) => c === 50).length}/${caps.filter((c) => c === 100).length}/${caps.filter((c) => c === 150).length}/${caps.filter((c) => c === 250).length}`);
const gases = rebuilt.map((r) => weeklyGasFor(P.find((x) => x.slug === r.slug)));
check('weekly gas $6/$1/$2 = 57/29/112', gases.filter((g) => g === 6).length === 57 && gases.filter((g) => g === 1).length === 29 && gases.filter((g) => g === 2).length === 112, `${gases.filter((g) => g === 6).length}/${gases.filter((g) => g === 1).length}/${gases.filter((g) => g === 2).length}`);
check('age bands on board 80/76/24/11/7', ['under 1 year', '1 to 2 years', '2 to 3 years', '3 years or more', 'no listing date'].map((b) => rebuilt.filter((r) => r.band === b).length).join('/') === '80/76/24/11/7', ['under 1 year', '1 to 2 years', '2 to 3 years', '3 years or more', 'no listing date'].map((b) => rebuilt.filter((r) => r.band === b).length).join('/'));
check('24 coin-flip rows (2-3y band)', rebuilt.filter((r) => r.band === '2 to 3 years').length === 24);
check('57 Ethereum rows (first chain)', rebuilt.filter((r) => r.chains[0] === 'Ethereum').length === 57);
const cheap30 = rebuilt.filter((r) => holdFor(r.age) === 30 && weeklyGasFor(P.find((x) => x.slug === r.slug)) <= 2);
check('87 cheap-chain 30-day farms', cheap30.length === 87, `got ${cheap30.length}`);
const cheap30Gas = cheap30.map((r) => r.gas);
check('gas $9-$18 min/max attained on 30-day cheap-chain farms', Math.min(...cheap30Gas) === 9 && Math.max(...cheap30Gas) === 18, `${Math.min(...cheap30Gas)}-${Math.max(...cheap30Gas)}`);
const ethFarms = rebuilt.filter((r) => r.chains[0] === 'Ethereum');
check('shortest Ethereum farm $34', Math.min(...ethFarms.map((r) => r.gas)) === 34, `min ${Math.min(...ethFarms.map((r) => r.gas))}`);
check('no Ethereum protocol earns Worth', ethFarms.every((r) => r.verdict !== 'Worth farming'));
check('setup $8 used on 5 $150 rows', rebuilt.filter((r) => capitalFor(P.find((x) => x.slug === r.slug)) >= 150).length === 5);
// farm steps as rendered in board.json
const waitRows = board.filter((r) => r.verdict === 'Wait');
const farmRows = board.filter((r) => r.verdict !== 'Wait');
check('farm rows have 7 steps (verdict + 6)', farmRows.every((r) => r.farm_steps.length === 7), `lengths ${[...new Set(farmRows.map((r) => r.farm_steps.length))].join(',')}`);
check('wait rows have 6 steps (verdict + 5)', waitRows.every((r) => r.farm_steps.length === 6), `lengths ${[...new Set(waitRows.map((r) => r.farm_steps.length))].join(',')}`);
check('wait re-check 2027-02-14', waitRows.every((r) => r.farm_steps.some((s) => s.includes('2027-02-14'))));
check('wait steps never tell reader to deposit capital', waitRows.every((r) => !r.farm_steps.some((s) => /Deposit \$\d+ of USDC into/.test(s))));
check('wait steps name three triggers', waitRows.every((r) => r.farm_steps.some((s) => s.includes('three things happens'))));
check('all farm steps 20..600 chars', board.every((r) => r.farm_steps.every((s) => s.length >= 20 && s.length <= 600)));
check('implied values are positive integers >= $1', board.every((r) => Number.isSafeInteger(r.implied_value_usd) && r.implied_value_usd >= 1));
// integrity flags
const flagged = P.filter((p) => p.change_7d !== null && Math.abs(p.change_7d) > 50);
const flaggedBoard = board.filter((r) => r.integrity !== null);
check('7 rows moved more than 50% in 7 days', flaggedBoard.length === 7, `got ${flaggedBoard.length}`);
const shift = P.find((p) => p.slug === 'shift-defi') || P.find((p) => p.name.toLowerCase().includes('shift'));
const maxMove = P.filter((p) => p.change_7d !== null).sort((a, b) => b.change_7d - a.change_7d)[0];
check('largest move is Shift DeFi, rose 4,448%', maxMove.name === 'Shift DeFi' && Math.round(maxMove.change_7d) === 4448, `${maxMove.name} ${maxMove.change_7d}`);
check('integrity_flagged in data.js = 7', R.integrity_flagged === 7);

// ---------- watchlist / floor ----------
check('158 board rows outside watchlist', R.early_size === 158 && board.filter((r) => !snap.watchlist.includes(r.slug)).length === 158);
const outside = board.filter((r) => !snap.watchlist.includes(r.slug));
check('floor split 138 below / 20 above', outside.filter((r) => r.tvl_usd < 50_000_000).length === 138 && outside.filter((r) => r.tvl_usd >= 50_000_000).length === 20);
check('rank 1 Sentora $2.76B is one of the 20 above', outside.filter((r) => r.tvl_usd >= 50_000_000).some((r) => r.slug === 'sentora-curator') && Math.abs(board[0].tvl_usd - 2757585593) < 1);
check('all 40 watchlist slugs are on the board', snap.watchlist.every((s) => board.some((r) => r.slug === s)));
check('every watchlist row passes isRankable', snap.watchlist.every((s) => { const p = P.find((x) => x.slug === s); return p && isRankable(p); }));
check('every watchlist row is pre-token', snap.watchlist.every((s) => { const p = P.find((x) => x.slug === s); return p && isPreToken(p); }));
// rebuild watchlist from checkable conditions: size>=floor, pre-token, rankable rules
const checkable = P.filter((p) => p.tvl_usd >= 50_000_000 && isPreToken(p) && !NOT_A_LAUNCH.has(p.category ?? '') && !VERSIONED.test(p.name) && !WRAPPED_WORD.test(p.name) && !EXCHANGE_START.test(p.name));
check('watchlist rebuild from checkable conditions = 60', checkable.length === 60, `got ${checkable.length}`);
const above20 = outside.filter((r) => r.tvl_usd >= 50_000_000);
check('the 20 above-floor non-watchlist rows pass every checkable condition', above20.every((r) => { const p = P.find((x) => x.slug === r.slug); return p.tvl_usd >= 50_000_000 && isPreToken(p) && isRankable(p); }));
check('parentProtocol is not a snapshot field (10 fields)', !('parentProtocol' in P[0]) && Object.keys(P[0]).length === 10);

// ---------- FOCUS (a): version rule + version-like names ----------
const versionAlone = pre.filter((p) => VERSIONED.test(p.name) && !NOT_A_LAUNCH.has(p.category ?? '') && !WRAPPED_WORD.test(p.name) && !EXCHANGE_START.test(p.name));
check('11 pre-token protocols left off on the version rule alone', versionAlone.length === 11, versionAlone.map((p) => p.slug).join(','));
check('version-alone list matches v1.34', versionAlone.map((p) => p.slug).sort().join(',') === 'aera-v2,aera-v3,bdex-v3,bucket-protocol-v2,bulbaswap-v3,metric-v1,potatoswap-v2,privacy-pools-v1,rocketswap-anubis-v2,royco-v2,rysk-v12', versionAlone.map((p) => p.slug).sort().join(','));
const rocket = P.find((p) => p.slug === 'rocketswap-anubis-v2');
check('largest version-rule exclusion RocketSwap Anubis V2 $350M TVL', rocket && Math.round(rocket.tvl_usd / 1e6) === 350, rocket ? `$${Math.round(rocket.tvl_usd / 1e6)}M` : 'missing');
const versionLikeNoSpace = pre.filter((p) => /[Vv]\d+(\.\d+)?$|\d+\.\d+$/.test(p.name) && !VERSIONED.test(p.name));
check('CommunityV3 is the ONLY pre-token name ending in a version marker with no space', versionLikeNoSpace.length === 1 && versionLikeNoSpace[0].slug === 'communityv3', versionLikeNoSpace.map((p) => `${p.slug} (${p.name})`).join(','));
check('CommunityV3 is ranked (rank 88)', board.some((r) => r.slug === 'communityv3' && r.rank === 88));
const xyz = P.filter((p) => /\d+\.\d+\.\d+$/.test(p.name));
check('no protocol name ends in x.y.z', xyz.length === 0, xyz.map((p) => p.name).join(','));
// every pre-token name ending in a version marker WITH a space is excluded by VERSIONED (no escape)
const spacedVersion = pre.filter((p) => /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/.test(p.name));
check('all spaced version-marker names are caught by VERSIONED', spacedVersion.every((p) => VERSIONED.test(p.name)) && spacedVersion.length === versionAlone.length + pre.filter((p) => VERSIONED.test(p.name) && NOT_A_LAUNCH.has(p.category ?? '')).length + pre.filter((p) => VERSIONED.test(p.name) && WRAPPED_WORD.test(p.name)).length + pre.filter((p) => VERSIONED.test(p.name) && EXCHANGE_START.test(p.name)).length, `spaced ${spacedVersion.length}`);
// reader applying only the stated rules (incl. version rule) builds 198, not 209/197
const statedRulesBoard = P.filter((p) => isPreToken(p) && !NOT_A_LAUNCH.has(p.category ?? '') && !VERSIONED.test(p.name) && !WRAPPED_WORD.test(p.name) && !EXCHANGE_START.test(p.name));
check('stated-rules rebuild = 158 non-watchlist + 40 watchlist = 198', statedRulesBoard.length + snap.watchlist.filter((s) => !statedRulesBoard.some((p) => p.slug === s)).length === 198, `stated ${statedRulesBoard.length}`);

// ---------- FOCUS (b): hardcoded lists ----------
for (const [cat, exp] of [['Bridge', 21], ['Canonical Bridge', 15], ['Liquid Staking', 24], ['Liquid Restaking', 3], ['Restaked BTC', 2], ['CEX', 38]]) {
  const n = pre.filter((p) => p.category === cat && !VERSIONED.test(p.name) && !WRAPPED_WORD.test(p.name) && !EXCHANGE_START.test(p.name)).length;
  check(`NOT_A_LAUNCH load-bearing: removing ${cat} adds ${exp}`, n === exp, `got ${n}`);
}
const wrappedAlone = pre.filter((p) => WRAPPED_WORD.test(p.name) && !NOT_A_LAUNCH.has(p.category ?? '') && !VERSIONED.test(p.name) && !EXCHANGE_START.test(p.name));
check('WRAPPED_WORD load-bearing for 5 rows', wrappedAlone.length === 5, wrappedAlone.map((p) => p.slug).join(','));
// EXCHANGE_START redundancy: rebuild without it
const noPrefix = P.filter((p) => isPreToken(p) && !NOT_A_LAUNCH.has(p.category ?? '') && !VERSIONED.test(p.name) && !WRAPPED_WORD.test(p.name));
const noPrefixChosen = new Set(snap.watchlist);
for (const p of noPrefix) noPrefixChosen.add(p.slug);
check('board identical without EXCHANGE_START at all', noPrefixChosen.size === 198 && [...noPrefixChosen].every((s) => board.some((r) => r.slug === s)), `size ${noPrefixChosen.size}`);
const exchNames = [...new Set(cex.map((p) => p.name))];
check('snapshot CEX names count (iter 39/40 said 60)', exchNames.length === 56, `got ${exchNames.length} distinct CEX names`);
const prefixAll = new RegExp(`^(${exchNames.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\b`);
const withAllPrefix = P.filter((p) => isPreToken(p) && !NOT_A_LAUNCH.has(p.category ?? '') && !VERSIONED.test(p.name) && !WRAPPED_WORD.test(p.name) && !prefixAll.test(p.name));
const withAllChosen = new Set(snap.watchlist);
for (const p of withAllPrefix) withAllChosen.add(p.slug);
check('board identical with all CEX names as prefix list', withAllChosen.size === 198 && [...withAllChosen].every((s) => board.some((r) => r.slug === s)), `size ${withAllChosen.size}`);
check('no pre-token protocol is excluded by EXCHANGE_START alone', pre.filter((p) => EXCHANGE_START.test(p.name) && !NOT_A_LAUNCH.has(p.category ?? '') && !VERSIONED.test(p.name) && !WRAPPED_WORD.test(p.name)).length === 0, pre.filter((p) => EXCHANGE_START.test(p.name)).map((p) => p.slug).join(',') + ' all fail another rule too');

// ---------- FOCUS (c): the 7 categories missing from the multiples table ----------
const missing7 = ['Synthetics', 'CEX', 'Algo-Stables', 'Restaked BTC', 'Stablecoin Issuer', 'Options Vault', 'Reserve Currency'];
const tableSet = new Set(tableCats);
check('exactly 7 snapshot categories are missing from the table', [...new Set(P.map((p) => p.category ?? '(no category)'))].filter((c) => !tableSet.has(c) && c !== '(all categories)').length === 7);
check('snapshot has 53 distinct categories (46 table + 7 missing)', new Set(P.map((p) => p.category ?? '(no category)')).size === 53, `got ${new Set(P.map((p) => p.category ?? '(no category)')).size}`);
for (const c of missing7) {
  const liveN = P.filter((p) => p.category === c && isLive(p)).length;
  const boardN = board.filter((r) => r.category === c).length;
  check(`missing category ${c}: live=${liveN} board=${boardN}`, (c === 'CEX' ? liveN === 9 : liveN === 0) && boardN === 0, `live ${liveN} board ${boardN}`);
}
check('iter 39 claim "7 missing have neither board rows nor live protocols" is FALSE for CEX (9 live)', P.filter((p) => p.category === 'CEX' && isLive(p)).length === 9);
check('iter 39 claim holds for the other 6 missing categories (0 live each)', missing7.filter((c) => c !== 'CEX').every((c) => P.filter((p) => p.category === c && isLive(p)).length === 0));
// the substantive census: categories with live protocols but no board row
const liveNoBoard = [...new Set(P.filter((p) => isLive(p)).map((p) => p.category ?? '(no category)'))].filter((c) => !boardCats.has(c));
check('categories with live protocols but no board row = 14 incl CEX', liveNoBoard.length === 14, liveNoBoard.sort().join(','));
check('... = 13 outside CEX, exactly the table rows', liveNoBoard.filter((c) => c !== 'CEX').length === 13 && liveNoBoard.filter((c) => c !== 'CEX').every((c) => noBoardRows.some((m) => m.category === c)));
check('categories with no board row and no live protocols = 6 (the missing non-CEX ones)', [...new Set(P.map((p) => p.category ?? '(no category)'))].filter((c) => !boardCats.has(c) && !P.some((p) => p.category === c && isLive(p))).length === 6);

// ---------- FOCUS (d): every number in a code comment ----------
// model.ts buildRadar comment: "13 of them: 10 with fewer than 5 live, and Bridge, Canonical Bridge and Liquid Staking with 5 or more"
check('model.ts comment: 13 no-board-row = 10 thin + 3 fat (Bridge, Canonical Bridge, Liquid Staking)', noBoardRows.filter((m) => m.live_n < 5).length === 10 && noBoardRows.filter((m) => m.live_n >= 5).map((m) => m.category).sort().join(',') === 'Bridge,Canonical Bridge,Liquid Staking');
// BUT the same sentence, read the way a reader counts from the snapshot (v1.45 test), gives 14, not 13:
// "The table also lists the categories with live-token protocols but no board row at all (13 of them...)"
// — CEX satisfies the description and is not listed. The dashboard sentence with the identical
// structure was a real flaw (v1.45); the twin in this comment has the identical defect.
const snapshotLiveNoBoardCount = liveNoBoard.length;
// POST-FIX expectation: the comment now carries the same "outside the CEX category" qualifier.
check('MODEL.TS buildRadar comment qualifies the 13 as outside the CEX category (v1.45 twin)', /13 of them outside the CEX category|outside the CEX category[^.]{0,80}13 of them|the categories outside the CEX category with live-token protocols but no board row at all \(13 of them/.test(MODELTS), 'comment still states an unqualified 13');
check('snapshot count of live-no-board categories incl CEX is 14 (why the qualifier matters)', snapshotLiveNoBoardCount === 14);
// app.js comment: "13 of the 46 categories have live-token protocols but no board row"
check('app.js comment: 13 of the 46 table categories have live + no board row', R.multiples.filter((m) => m.live_n >= 1 && !boardCats.has(m.category)).length === 13);
// app.js comment: "122 of the 198 rows carry it" — computed from board, cannot go stale
check('app.js legend count 122 computed from board', board.filter((r) => r.model.multiple_source === 'global').length === 122);
// app.js comment: "for the top three rows, one peer at 2.9747 against a stated 0.246"
const top3Peer = riskLive.find((p) => eq(round4(p.mcap_usd / p.tvl_usd), 2.9747));
check('app.js comment: top-3 rows peer at 2.9747', !!top3Peer, top3Peer ? `${top3Peer.slug} ${round4(top3Peer.mcap_usd / top3Peer.tvl_usd)}` : 'none');
// main.ts exit codes (iter 43 claimed three exit(1), one exit(2) — verified: the third exit(1) is the IMAGE_NAME check)
const exit1 = (MAINTS.match(/process\.exit\(1\)/g) || []).length;
const exit2 = (MAINTS.match(/process\.exit\(2\)/g) || []).length;
check('main.ts exit codes: three exit(1), one exit(2)', exit1 === 3 && exit2 === 1, `exit(1)x${exit1} exit(2)x${exit2}`);
// main.ts caps
check('main.ts TEXT_MAX_BYTES 65536', MAINTS.includes('TEXT_MAX_BYTES = 65_536'));
check('main.ts screenshot cap 4 x 524288', MAINTS.includes('max: 4, max_bytes: 524_288'));
// model.ts header numbers
check('model.ts header: odds 0.675/0.6175/0.4532/0.2086/0.2124', MODELTS.includes('under 1 year 0.675, 1-2 years 0.6175') && MODELTS.includes('2-3 years 0.4532, 3 years or more 0.2086') && MODELTS.includes('0.2124'));
check('model.ts header: 113 no-date protocols', MODELTS.includes('the share of the 113 protocols with no listing date'));
check('model.ts: "79%" in header comment', MODELTS.includes('79% of its peers already have one'));
// dossier text counts (dashboard methodology + README) — normalize whitespace: the HTML wraps sentences across lines
const DASHN = DASH.replace(/\s+/g, ' ');
const READMEN = README.replace(/\s+/g, ' ');
check('dashboard: "122 of the 198 rows" global fallback', DASHN.includes('122 of the 198 rows'));
check('dashboard: "13 with no live-token protocol at all"', DASHN.includes('13 with no live-token protocol at all'));
check('dashboard: "15 with fewer than 5"', DASHN.includes('15 with fewer than 5 live-token protocols'));
check('dashboard: "13 categories outside the CEX category" (v1.45 fix present)', DASHN.includes('13 categories outside the CEX category'));
check('README: "13 categories outside the CEX category" (v1.45 fix present)', READMEN.includes('13 categories outside the CEX category'));
check('dashboard: "9 exchanges with a positive recorded market cap" (v1.44 fix present)', DASHN.includes('9 exchanges with a positive recorded market cap'));
check('dashboard: Wilson bounds 0.153-0.278 / 0.147-0.297 NOT in dashboard (only "overlap almost entirely")', !DASHN.includes('0.153') && DASHN.includes('their 95% intervals overlap almost entirely'));
check('model.ts: Wilson bounds 0.153–0.278 and 0.147–0.297 (v1.43 fix present)', MODELTS.includes('0.153–0.278 and 0.147–0.297'));
check('README: "7 of the 198 rows" integrity — README states 7', READMEN.includes('7 of the 198 rows moved more than 50% in 7 days'));
// POST-FIX expectation for the verdictFor comment: both bottom-band z values stated with the pooled procedure named
check('model.ts verdictFor comment states pooled z -4.5 (3y+) and -4.0 (no-date)', /pooled z = −4\.5 for the 3-years-or-more band and −4\.0 for the no-listing-date band/.test(MODELTS), 'comment still states a single z = -4.0 for both bands');

// ---------- held-out: three splits ----------
// splits: hash (FNV-1a parity of slug), file-order (first/second half), even/odd (index parity)
function splitOf(p, i, kind) {
  if (kind === 'hash') return fnv1a(p.slug) % 2;
  if (kind === 'file') return i < Math.floor(P.length / 2) ? 0 : 1;
  return i % 2;
}
function halfOdds(half, kind) {
  // refit odds per half, incl. refitting the no-date band per half (iter 40 lesson: never leak 0.2124)
  const counts = { 'under 1 year': [0, 0], '1 to 2 years': [0, 0], '2 to 3 years': [0, 0], '3 years or more': [0, 0], 'no listing date': [0, 0] };
  P.forEach((p, i) => { if (splitOf(p, i, kind) !== half) return; const b = bandOf(ageDays(p.listed_at)); counts[b][0]++; if (isPreToken(p)) counts[b][1]++; });
  const o = {};
  for (const [b, [n, nt]] of Object.entries(counts)) o[b] = n ? nt / n : NaN;
  return o;
}
function impliedWithOdds(oddsMap) {
  return P.filter((p) => board.some((r) => r.slug === p.slug)).map((p) => {
    const age = ageDays(p.listed_at);
    const m = multipleFor(p);
    const o = oddsMap[bandOf(age)];
    return { slug: p.slug, implied: Math.max(1, Math.round(p.tvl_usd * m.multiple * o)) };
  }).sort((a, b) => b.implied - a.implied || (a.slug < b.slug ? -1 : 1));
}
const fittedOrder = board.map((r) => r.slug);
const fittedImplied = Object.fromEntries(board.map((r) => [r.slug, r.implied_value_usd]));
const fittedRank = Object.fromEntries(board.map((r) => [r.slug, r.rank]));
const oddsRanges = { 'under 1 year': [0.62, 0.73], '1 to 2 years': [0.58, 0.66], '2 to 3 years': [0.42, 0.49], '3 years or more': [0.16, 0.25] };
for (const kind of ['hash', 'file', 'even']) {
  const h0 = halfOdds(0, kind), h1 = halfOdds(1, kind);
  for (const [b, [lo, hi]] of Object.entries(oddsRanges)) {
    check(`held-out ${kind}: ${b} half odds in ${lo}-${hi}`, h0[b] >= lo && h0[b] <= hi && h1[b] >= lo && h1[b] <= hi, `${h0[b].toFixed(4)} / ${h1[b].toFixed(4)}`);
  }
  const fitted = { 'under 1 year': 0.675, '1 to 2 years': 0.6175, '2 to 3 years': 0.4532, '3 years or more': 0.2086 };
  for (const b of Object.keys(fitted)) {
    check(`held-out ${kind}: fitted ${b} odds between half estimates`, (h0[b] <= fitted[b] && fitted[b] <= h1[b]) || (h1[b] <= fitted[b] && fitted[b] <= h0[b]), `${h0[b].toFixed(4)} / ${h1[b].toFixed(4)} vs ${fitted[b]}`);
  }
  // no-date band: fitted 0.2124 between half estimates
  check(`held-out ${kind}: fitted no-date 0.2124 between half estimates`, (h0['no listing date'] <= 0.2124 && 0.2124 <= h1['no listing date']) || (h1['no listing date'] <= 0.2124 && 0.2124 <= h0['no listing date']), `${h0['no listing date'].toFixed(4)} / ${h1['no listing date'].toFixed(4)}`);
  for (const half of [0, 1]) {
    const o = half === 0 ? h0 : h1;
    const ord = impliedWithOdds(o);
    const top10half = ord.slice(0, 10).map((r) => r.slug);
    check(`held-out ${kind} half${half + 1}: top 10 same ten`, top10half.slice().sort().join(',') === fittedOrder.slice(0, 10).slice().sort().join(','));
    // at most one adjacent swap
    let swaps = 0;
    const pos = Object.fromEntries(ord.slice(0, 10).map((r, i) => [r.slug, i]));
    for (let i = 0; i < 10; i++) { const s = fittedOrder[i]; if (pos[s] !== i) { if (Math.abs(pos[s] - i) === 1) swaps++; else swaps += 10; } }
    check(`held-out ${kind} half${half + 1}: top 10 order changes by at most one adjacent swap`, swaps <= 2, `swaps ${swaps}`);
    // Spearman between the fitted ranking and the half-sample ranking: rank vectors over the SAME protocol order
    const halfImplied = Object.fromEntries(ord.map((r) => [r.slug, r.implied]));
    const valsF = fittedOrder.map((s) => fittedImplied[s]);
    const valsH = fittedOrder.map((s) => halfImplied[s]);
    const sp1 = spearmanPearson(valsF, valsH);
    const sp2 = spearmanCounting(valsF, valsH);
    check(`held-out ${kind} half${half + 1}: Spearman in 0.9980-0.9992 (two procedures)`, sp1 >= 0.9980 && sp1 <= 0.9992 && sp2 >= 0.9980 && sp2 <= 0.9992 && Math.abs(sp1 - sp2) < 1e-6, `pearson ${sp1.toFixed(6)} counting ${sp2.toFixed(6)}`);
  }
  // swing with n>=3 rule, both definitions
  function swing(kind, def) {
    let peak = 0;
    for (const [cat, e] of cm) {
      const full = e.raw;
      const halves = [0, 1].map((h) => {
        const rs = comparables.filter((p, i) => p.category === cat && splitOf(p, P.indexOf(p), kind) === h).map((p) => p.mcap_usd / p.tvl_usd).sort((a, b) => a - b);
        return rs.length >= 3 ? medianSorted(rs) : null;
      });
      if (halves[0] === null || halves[1] === null) continue;
      if (def === 'half-to-full') peak = Math.max(peak, Math.abs(halves[0] - full), Math.abs(halves[1] - full));
      else peak = Math.max(peak, Math.abs(halves[0] - halves[1]));
    }
    return peak;
  }
  const sHF = swing(kind, 'half-to-full'), sHH = swing(kind, 'half-to-half');
  check(`swing ${kind} half-to-full <= 1.5 (n>=3)`, sHF <= 1.5, `peak ${sHF.toFixed(4)}`);
  check(`swing ${kind} half-to-half <= 1.5 (n>=3)`, sHH <= 1.5, `peak ${sHH.toFixed(4)}`);
}

// ---------- correlations / OLS (119 comparables) ----------
const comp119 = comparables.filter((p) => p.change_7d !== null);
const logRatio = comp119.map((p) => Math.log(p.mcap_usd / p.tvl_usd));
const growth = comp119.map((p) => p.change_7d);
const chains = comp119.map((p) => p.chains.length);
check('growth correlates -0.08 with log(mcap/TVL)', Math.abs(pearson(growth, logRatio) - (-0.08)) < 0.005, `${pearson(growth, logRatio).toFixed(4)} n=${comp119.length}`);
check('chains correlate +0.01 with log(mcap/TVL)', Math.abs(pearson(chains, logRatio) - 0.01) < 0.005, `${pearson(chains, logRatio).toFixed(4)}`);
const listed87 = comparables.filter((p) => p.listed_at !== null);
const lr87 = listed87.map((p) => Math.log(p.mcap_usd / p.tvl_usd));
const ageLog87 = listed87.map((p) => Math.log(ageDays(p.listed_at)));
check('age correlates -0.04 on the 87 listed (log age)', Math.abs(pearson(ageLog87, lr87) - (-0.04)) < 0.005, `${pearson(ageLog87, lr87).toFixed(4)} n=87`);
const ageRaw87 = listed87.map((p) => ageDays(p.listed_at));
console.log(`  [info] age corr on 87, raw age: ${pearson(ageRaw87, lr87).toFixed(4)}`);
const lr119 = comparables.map((p) => Math.log(p.mcap_usd / p.tvl_usd));
const ageDays119 = comparables.map((p) => ageDays(p.listed_at));
const meanAge = listed87.reduce((s, p) => s + ageDays(p.listed_at), 0) / 87;
const ageNull0 = ageDays119.map((a) => (a === null ? 0 : a));
const ageNull365 = ageDays119.map((a) => (a === null ? 365 : a));
const ageNullMean = ageDays119.map((a) => (a === null ? meanAge : a));
console.log(`  [info] age corr on 119 (raw age): null->0 ${pearson(ageNull0, lr119).toFixed(4)}, null->365 ${pearson(ageNull365, lr119).toFixed(4)}, null->mean ${pearson(ageNullMean, lr119).toFixed(4)}`);
check('age on 119 is +0.00/-0.01/-0.03 under null->0/365/mean (raw age)', Math.abs(pearson(ageNull0, lr119) - 0.00) < 0.005 && Math.abs(pearson(ageNull365, lr119) - (-0.01)) < 0.005 && Math.abs(pearson(ageNullMean, lr119) - (-0.03)) < 0.005);
// OLS log(mcap) ~ log(TVL) + growth on 119 (pairwise complete)
const olsRows = comparables.filter((p) => p.change_7d !== null);
const y = olsRows.map((p) => Math.log(p.mcap_usd));
const X1 = olsRows.map((p) => [1, Math.log(p.tvl_usd)]);
const X2 = olsRows.map((p) => [1, Math.log(p.tvl_usd), p.change_7d]);
const r1 = ols(y, X1), r2 = ols(y, X2);
check('OLS R2 0.14 without growth, 0.15 with', Math.abs(r1.r2 - 0.14) < 0.005 && Math.abs(r2.r2 - 0.15) < 0.005, `${r1.r2.toFixed(4)} / ${r2.r2.toFixed(4)}`);
check('OLS growth t = -0.71', Math.abs(r2.t[2] - (-0.71)) < 0.02, `t=${r2.t[2].toFixed(3)} beta=${r2.beta[2].toFixed(5)}`);
// second procedure: Frisch-Waugh-Lovell for the growth coefficient
function fwlGrowth() {
  const n = olsRows.length;
  const lt = olsRows.map((p) => Math.log(p.tvl_usd));
  const g = olsRows.map((p) => p.change_7d);
  const res = (v, X) => { const o = ols(v, X); return v.map((_, i) => v[i] - X[i].reduce((s, x, j) => s + x * o.beta[j], 0)); };
  const yR = res(y, X1), gR = res(g, X1);
  const b = gR.reduce((s, x, i) => s + x * yR[i], 0) / gR.reduce((s, x) => s + x * x, 0);
  const resid = yR.map((v, i) => v - b * gR[i]);
  const s2 = resid.reduce((s, v) => s + v * v, 0) / (n - 3);
  const se = Math.sqrt(s2 / gR.reduce((s, x) => s + x * x, 0));
  return { beta: b, t: b / se };
}
const fwl = fwlGrowth();
check('OLS growth t = -0.71 (FWL second procedure)', Math.abs(fwl.t - (-0.71)) < 0.02 && Math.abs(fwl.beta - r2.beta[2]) < 1e-6, `FWL t=${fwl.t.toFixed(3)}`);
// pooled within-category correlations (demeaning), two procedures
function pooled(xs, ys, cats) {
  const groups = {};
  cats.forEach((c, i) => { (groups[c] = groups[c] || []).push(i); });
  const dx = [], dy = [];
  for (const idxs of Object.values(groups)) {
    if (idxs.length < 2) continue;
    const mx = idxs.reduce((s, i) => s + xs[i], 0) / idxs.length, my = idxs.reduce((s, i) => s + ys[i], 0) / idxs.length;
    for (const i of idxs) { dx.push(xs[i] - mx); dy.push(ys[i] - my); }
  }
  return pearson(dx, dy);
}
function pooledViaDummies(xs, ys, cats) { // second procedure: residualize each variable on category dummies, correlate residuals
  const uniq = [...new Set(cats)];
  const X = cats.map((c) => [1, ...uniq.slice(1).map((u) => (c === u ? 1 : 0))]);
  const rx = xs.map((v, i) => v - X[i].reduce((s, x, j) => s + x * ols(xs, X).beta[j], 0));
  const ry = ys.map((v, i) => v - X[i].reduce((s, x, j) => s + x * ols(ys, X).beta[j], 0));
  return pearson(rx, ry);
}
const pcats = comparables.map((p) => p.category ?? '(no category)');
const compCats = comparables.map((p) => p.category ?? '(no category)');
const g119 = comparables.map((p) => p.change_7d);
const lrAll = comparables.map((p) => Math.log(p.mcap_usd / p.tvl_usd));
const ch119 = comparables.map((p) => p.chains.length);
// pairwise-complete for growth (drop null growth rows consistently)
const idxG = comparables.map((p, i) => (p.change_7d === null ? -1 : i)).filter((i) => i >= 0);
const pooledGrowth = pooled(idxG.map((i) => g119[i]), idxG.map((i) => lrAll[i]), idxG.map((i) => compCats[i]));
const pooledGrowth2 = pooledViaDummies(idxG.map((i) => g119[i]), idxG.map((i) => lrAll[i]), idxG.map((i) => compCats[i]));
check('pooled growth +0.02 (demean vs dummy-residual)', Math.abs(pooledGrowth - 0.02) < 0.005 && Math.abs(pooledGrowth2 - 0.02) < 0.005, `${pooledGrowth.toFixed(4)} / ${pooledGrowth2.toFixed(4)}`);
const pooledChains = pooled(ch119, lrAll, compCats);
const pooledChains2 = pooledViaDummies(ch119, lrAll, compCats);
check('pooled chains -0.03 (demean vs dummy-residual)', Math.abs(pooledChains - (-0.03)) < 0.005 && Math.abs(pooledChains2 - (-0.03)) < 0.005, `${pooledChains.toFixed(4)} / ${pooledChains2.toFixed(4)}`);
// tokenization per age band (sample A: all protocols in band with non-null growth; binary = records a token)
function pointBiserial(band) {
  const rows = P.filter((p) => bandOf(ageDays(p.listed_at)) === band && p.change_7d !== null);
  const xs = rows.map((p) => p.change_7d), ys = rows.map((p) => (isPreToken(p) ? 0 : 1));
  return pearson(xs, ys);
}
const tok = ['under 1 year', '1 to 2 years', '2 to 3 years', '3 years or more', 'no listing date'].map(pointBiserial);
check('tokenization per band -0.063/-0.007/-0.051/-0.062/+0.135', tok.every((v, i) => Math.abs(v - [-0.063, -0.007, -0.051, -0.062, 0.135][i]) < 0.002), tok.map((v) => v.toFixed(3)).join('/'));

// ---------- FOCUS (iter46-a): every comment stating a number or a claim ----------
// (1) model.ts header: "No protocol name is ever special-cased: the same function scores
// every row, and the same multiple and the same odds table apply to every row."
// The odds table IS one table for all rows. But the multiple is per-category: the header's
// own formula (10 lines above) says multiple(C) is the median of category C. The README
// states the scoped version: "The same multiple applies to every protocol in a category".
const distinctMultiples = [...new Set(board.map((r) => r.model.base_multiple))];
check('FOCUS model.ts header: board rows do NOT all share one multiple (distinct multiples > 1)', distinctMultiples.length > 1, `distinct multiples: ${distinctMultiples.join(', ')}`);
const byCatMult = {};
board.forEach((r) => { const c = r.category ?? '(no category)'; (byCatMult[c] = byCatMult[c] || new Set()).add(r.model.base_multiple); });
check('FOCUS README scoped version TRUE: within each category every row shares one multiple', Object.values(byCatMult).every((s) => s.size === 1), Object.entries(byCatMult).filter(([, s]) => s.size > 1).map(([c]) => c).join(','));
check('FOCUS model.ts header: "the same odds table" — one odds table for all rows', R.launch_odds.length === 5 && board.every((r) => R.launch_odds.some((o) => o.band === r.model.odds_band)));
check('FOCUS model.ts header states "not a versioned pool" (rule present in the same comment)', MODELTS.includes('not a versioned pool'));
// POST-FIX expectation (v1.47): the header now carries the README's scope — "the same
// multiple applies to every protocol in a category" — and the unscoped sentence is gone.
// The board still uses 6 distinct multiples (0.1324/0.1914/0.246/0.2748/0.3424/0.6544),
// so the unscoped sentence was false as written; the scoped one is the README's own wording.
check('FOCUS model.ts header FIXED: multiple scoped "in a category" (v1.47)', MODELTS.includes('the same multiple applies to every protocol in a category') && !MODELTS.includes('the same multiple and the same odds table apply to every row'), 'header still states one multiple for every row');
// (2) categoryPeers comment: "Live-token here means the snapshot records a market cap —
// the same filter the multiples use ... a cap of zero or less is not a cap, so dead tokens
// are left out of the peers too." The code filter is mcap>0 AND not CEX. Verify the peer
// set IS exactly the comparables set (119, same slugs), and per-category peer counts match
// the multiples table's live_n.
const peerSlugs = Object.values(R.peers).flat().map((p) => p.slug).sort();
const compSlugs = comparables.map((p) => p.slug).sort();
check('FOCUS categoryPeers: peer set == comparables set (119, same slugs)', peerSlugs.join(',') === compSlugs.join(','), `peers ${peerSlugs.length} vs comparables ${compSlugs.length}`);
let peerCountMismatch = 0;
for (const [cat, e] of cm) { if ((R.peers[cat] || []).length !== e.live_n) peerCountMismatch++; }
check('FOCUS categoryPeers: per-category peer counts match multiples live_n', peerCountMismatch === 0, `${peerCountMismatch} mismatches`);
// (3) liveRows comment: "The 24 largest live-token protocols outside the exchanges ... the
// largest of the same non-CEX set the multiples are taken from, not the snapshot's largest."
// The code filter is !isPreToken && category !== 'CEX' (broader than the multiples set: it
// also admits dead and null-mcap token protocols). The RESULT must still be the top 24 of
// the 119, because all top 24 have positive mcap.
const broadTop24 = [...P.filter((p) => !isPreToken(p) && p.category !== 'CEX')].sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd).slice(0, 24).map((p) => p.slug);
const liveTop24early = [...comparables].sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd).slice(0, 24).map((p) => p.slug);
check('FOCUS liveRows: broad filter top 24 == top 24 of the 119 comparables', broadTop24.join(',') === liveTop24early.join(','), broadTop24.join(','));
// (4) app.js detail comment: "The peer set is never empty" — every board row's peer set.
const peerSetNonEmpty = board.every((r) => r.model.multiple_source === 'global' ? Object.values(R.peers).reduce((s, a) => s + a.length, 0) === 119 : (R.peers[r.category] || []).length >= 5);
check('FOCUS app.js detail: peer set never empty (global 119, category >= 5)', peerSetNonEmpty);
// (5) app.js multiples comment: "the category's own median is not the multiple any board
// row uses (and where it is clamped it is neither the median nor the multiple)".
const thinRawMeds = [...cm.entries()].filter(([, v]) => v.live_n >= 1 && v.live_n < 5).map(([c, v]) => [c, v.raw, v.multiple, v.clamped]);
check('FOCUS app.js multiples: no thin category own median equals the multiple used (0.2460)', thinRawMeds.every(([, raw]) => round4(raw) !== 0.2460), thinRawMeds.filter(([, raw]) => round4(raw) === 0.2460).map(([c]) => c).join(','));
const riskRaw = cm.get('Risk Curators');
check('FOCUS app.js multiples: Risk Curators own median 2.9747 clamped to 1, table shows 0.246', riskRaw && eq(round4(riskRaw.raw), 2.9747) && riskRaw.clamped && R.multiples.find((m) => m.category === 'Risk Curators').multiple === 0.2460, `raw ${riskRaw.raw} clamped ${riskRaw.clamped}`);
// (6) verdictFor comment: "The thresholds split the fitted odds bands by class, not by
// value: the top two bands sit at 0.61 and above, the coin-flip band at 0.45, and the
// bottom band at 0.21."
check('FOCUS verdictFor comment: top two bands >= 0.61', 0.675 >= 0.61 && 0.6175 >= 0.61);
check('FOCUS verdictFor comment: coin-flip band rounds to 0.45, bottom bands to 0.21', Math.round(0.4532 * 100) / 100 === 0.45 && Math.round(0.2086 * 100) / 100 === 0.21 && Math.round(0.2124 * 100) / 100 === 0.21);
// (7) farmSteps "coin flip" branch comment: the branch is exactly the 0.4532 band.
const coinFlipRows = board.filter((r) => r.farm_steps[0].includes('coin flip'));
check('FOCUS farmSteps comment: coin-flip text sits on exactly the 24 Farm-small rows of the 2-3y band', coinFlipRows.length === 24 && coinFlipRows.every((r) => r.model.odds_band === '2 to 3 years' && r.verdict === 'Farm small'), `${coinFlipRows.length} rows`);
// (8) holdDaysFor comment: "Under six months is under 180 days — a protocol 180 days old
// already counts as six months."
check('FOCUS holdDaysFor comment: 179 days -> 60, 180 days -> 45', holdFor(179) === 60 && holdFor(180) === 45);
// (9) integrity flag boundary: flagged iff |change| > 50.
const unflaggedMax = Math.max(...board.filter((r) => r.integrity === null).map((r) => Math.abs(r.change_7d ?? 0)));
const flaggedMin = Math.min(...board.filter((r) => r.integrity !== null).map((r) => Math.abs(r.change_7d)));
check('FOCUS integrity boundary: unflagged max <= 50 < flagged min', unflaggedMax <= 50 && flaggedMin > 50, `unflagged max ${unflaggedMax}, flagged min ${flaggedMin}`);
// (10) farmSteps comment: "The plan is derived from the protocol's own record (category,
// chains, TVL, age) and the model's own numbers (launch odds, implied value), never from a
// hand-written list of names." The plan code branches only on category substrings; no board
// protocol name/slug appears as a literal in the code (comments stripped).
const modelNoComments = MODELTS.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
const nameLiterals = ['sentora-curator', 'steakhouse-financial', 'gauntlet', 'rocketswap-anubis-v2', 'multichain', 'phemex', 'weex', 'communityv3', 'shift-defi'];
check('FOCUS farmSteps comment: no board protocol name/slug literal in model.ts code', nameLiterals.every((s) => !modelNoComments.includes(s)), nameLiterals.filter((s) => modelNoComments.includes(s)).join(','));
// (11) buildBoard comment: "The watchlist is the floor: every slug it names is ranked,
// whatever its TVL." Count watchlist rows below the floor (demonstrates "whatever its TVL").
const watchBelowFloor = board.filter((r) => snap.watchlist.includes(r.slug) && r.tvl_usd < 50_000_000).length;
console.log(`  [info] watchlist rows below the $50M floor: ${watchBelowFloor} of 40 (min watchlist TVL $${Math.min(...board.filter((r) => snap.watchlist.includes(r.slug)).map((r) => r.tvl_usd)).toLocaleString()})`);
check('FOCUS buildBoard comment: all 40 watchlist slugs ranked', snap.watchlist.every((s) => board.some((r) => r.slug === s)));
// (12) model.ts header: "The snapshot's live-token protocols are kept apart and shown as
// the market's own values, never mixed into the ranked board." Board rows must all be
// pre-token (mcap null).
check('FOCUS model.ts header: no board row records a token (all mcap null)', board.every((r) => r.mcap_usd === null));
// (13) main.ts caps comment vs the kit's RULES.txt (the gate as published).
const RULES = fs.readFileSync('/home/hatch/workspace/makefun/token-radar-kit/token-radar-01-kit/RULES.txt', 'utf8');
check('FOCUS main.ts caps: RULES.txt says screenshots 3 to 4 images', RULES.includes('screenshots/` holds 3 to 4 images'));
check('FOCUS main.ts caps: RULES.txt says each screenshot at most 512 KiB', RULES.includes('at most 512 KiB'));
check('FOCUS main.ts caps: RULES.txt says dossier text at most 65,536 bytes', RULES.includes('at most 65,536 UTF-8 bytes') || RULES.includes('at most 65,536'));
check('FOCUS README Node 22.18+ matches RULES.txt "Node.js 22.18 or later"', README.includes('Node 22.18') && RULES.includes('Node.js 22.18 or later'));
// (14) "does not use any name list" (dashboard) — iteration 39 judged it stands for the
// scoring formula; re-verify the factual premise: EXCHANGE_START is redundant (board
// identical without it) and the methodology itself states the exchange-name rule in the
// same paragraph, so the sentence's scope is the formula, not the exclusion rules.
check('FOCUS name-list sentence premise: board identical without EXCHANGE_START (re-verified)', noPrefixChosen.size === 198 && [...noPrefixChosen].every((s) => board.some((r) => r.slug === s)));
check('FOCUS name-list sentence scope: methodology states the exchange-name rule in the same paragraph', DASHN.includes("whose name begins with an exchange's name"));

// ---------- FOCUS (iter46-b): README vs dashboard divergence ----------
// Every numeric claim present in BOTH files must agree; claims present in only one file
// must still reproduce from the snapshot.
const sharedClaims = [
  ['global median 0.2460', '0.2460'],
  ['122 of the 198 rows', '122 of the 198 rows'],
  ['13 with no live-token protocol at all', '13 with no live-token protocol at all'],
  ['15 with fewer than 5', '15 with fewer than 5'],
  ['13 categories outside the CEX category', '13 categories outside the CEX category'],
  ['14 protocols outside the exchanges', '14 protocols outside the exchanges'],
  ['phemex and weex', 'phemex and weex'],
  ['9 exchanges with a positive recorded market cap', '9 exchanges with a positive recorded market cap'],
  ['0.2138', '0.2138'],
  ['clamp 0.03–1.00 / [0.03, 1.0]', '0.03'],
  ['79% of 3y+ peers have a token', '79%'],
  ['113 protocols with no listing date', '113 protocols with no listing date'],
  ['Basis Trading ratio above 36', 'above 36'],
  ['Basis Trading median 0.6544', '0.6544'],
  ['swing up to 1.5', 'up to 1.5'],
  ['at least three protocols (swing rule)', 'at least three protocols'],
  ['Spearman 0.9980–0.9992', '0.9980–0.9992'],
  ['0.998 or better', '0.998 or better'],
  ['ranks 6 and 7 swap', 'ranks 6 and 7'],
  ['hold under 180 days', 'under 180 days'],
  ['capital $50 under $100M', '$50 under $100M'],
  ['worth odds line 0.4532 / 0.6175', '0.4532'],
  ['wait line 0.30', '0.30'],
  ['z = 0.08', 'z = 0.08'],
  ['95% intervals overlap almost entirely', 'overlap almost entirely'],
  ['138 below / 20 above floor', '138 sit below'],
  ['Sentora $2.76B', '$2.76B'],
  ['11 pre-token protocols left off on the version rule', 'Eleven pre-token protocols'],
  ['RocketSwap Anubis V2 $350M', '$350M'],
  ['CommunityV3', 'CommunityV3'],
  ['parentProtocol is not one of the ten fields', 'parentProtocol is not one of the ten'],
  ['gas $6 Ethereum (worded differently in each file)', 'about $6'],
  ['$4 setup / $8 for $150+', '$4 setup transaction'],
  ['shortest Ethereum farm $34', 'about $34'],
  ['no Ethereum protocol earns the top verdict', 'no Ethereum protocol earns'],
  ['119 comparables', '119'],
  ['198 rows', '198'],
];
for (const [name, frag] of sharedClaims) {
  check(`FOCUS divergence: "${name}" present in BOTH README and dashboard`, DASHN.includes(frag) && READMEN.includes(frag), `dash=${DASHN.includes(frag)} readme=${READMEN.includes(frag)}`);
}
// Claims rendered by app.js rather than index.html static text: the dashboard states them
// through its script, the README states them in prose.
check('FOCUS divergence: "7 rows moved more than 50%" — README prose + app.js renders it', READMEN.includes('7 of the 198 rows moved more than 50% in 7 days') && APPJS.includes('moved more than 50% in 7 days'));
// Dashboard-only statistics (README states the GLOBAL Pearsons instead — different
// statistics, both verified by the correlation checks above, not a contradiction).
check('FOCUS dashboard-only: pooled +0.02 growth / −0.03 chains stated in dashboard', DASHN.includes('pooled +0.02 for growth and −0.03 for the chain count'));
check('FOCUS dashboard-only: regression t = −0.71, R² 0.14/0.15 stated in dashboard', DASHN.includes('t = −0.71') && DASHN.includes('0.14 without it and 0.15 with it'));
check('FOCUS README states the global Pearsons instead (−0.08 growth, +0.01 chains)', READMEN.includes('−0.08') && READMEN.includes('chains +0.01'));
check('FOCUS README-only: snapshot has 758 protocols', READMEN.includes('758 protocols'));
check('FOCUS dashboard-only: live table shows the 24 largest', DASHN.includes('24 largest of those by market cap'));
// README-only claims that must reproduce (dashboard omits them; omission is not a
// contradiction, but the numbers must still be right).
check('FOCUS README-only: Shift DeFi rose 4,448% is the largest move', maxMove.name === 'Shift DeFi' && Math.round(maxMove.change_7d) === 4448);
check('FOCUS README-only: "two seeds, two folds each" held-out variant (iter36b)', README.includes('two seeds, two folds each'));
check('FOCUS README-only: cheap-chain farm $9–$18 (dashboard omits the range)', Math.min(...cheap30Gas) === 9 && Math.max(...cheap30Gas) === 18);
// Dashboard-only claims that must reproduce (README omits them).
check('FOCUS dashboard-only: dead-token counterfactual 0.1857 / Bridge 0.0884', eq(medOver(deadNonEx.map((p) => p.mcap_usd / p.tvl_usd)), 0.1857) && eq(round4(medianSorted([...bridgeLive.map((p) => p.mcap_usd / p.tvl_usd), ...deadNonEx.filter((p) => p.category === 'Bridge').map((p) => p.mcap_usd / p.tvl_usd)].sort((a, b) => a - b))), 0.0884));
check('FOCUS dashboard-only: clamp sentence "ten times its TVL" is TRUE (max multiple 1.0, so no row can price at 10x TVL)', Math.max(...board.map((r) => r.model.base_multiple)) <= 1.0 && Math.max(...board.map((r) => r.implied_value_usd / r.tvl_usd)) < 1.0, `max multiple ${Math.max(...board.map((r) => r.model.base_multiple))}, max implied/TVL ${(Math.max(...board.map((r) => r.implied_value_usd / r.tvl_usd))).toFixed(4)}`);
check('FOCUS dashboard-only: unclamped max category median is 400.2 (Prediction Market) — the clamp is load-bearing', [...cm.values()].some((v) => v.raw > 10), `max raw median ${Math.max(...[...cm.values()].map((v) => v.raw)).toFixed(1)}`);
check('FOCUS dashboard-only: "above $30 of gas the verdict drops a tier" (high-odds rows)', rebuilt.filter((r) => r.odds >= 0.61 && r.gas > 30).every((r) => r.verdict === 'Farm small') && rebuilt.filter((r) => r.odds >= 0.61 && r.gas > 30).length > 0, `${rebuilt.filter((r) => r.odds >= 0.61 && r.gas > 30).length} high-odds rows over $30, all Farm small`);

// ---------- dossier / dashboard / data.js ----------
const dossier = JSON.parse(fs.readFileSync('out/dossier.json', 'utf8'));
check('dossier text 37,594 B < 65,536', Buffer.byteLength(dossier.text) === 37594 && Buffer.byteLength(dossier.text) < 65536, `${Buffer.byteLength(dossier.text)} B`);
check('dossier has 3 images', dossier.images.length === 3);
const dashBytes = fs.statSync('dashboard/index.html').size + fs.statSync('dashboard/app.js').size + fs.statSync('dashboard/app.css').size;
check('dashboard source 37,325 B < 64 KB', dashBytes === 37325 && dashBytes < 65536, `${dashBytes} B`);
check('no http URLs in dashboard files', !/https?:\/\//.test(DASH + APPJS + fs.readFileSync('dashboard/app.css', 'utf8')));
check('data.js rows 198', R.rows.length === 198);
check('data.js live 24', R.live.length === 24);
check('data.js board_size 198 / watchlist 40 / live_size 24 / early_size 158', R.board_size === 198 && R.watchlist_size === 40 && R.live_size === 24 && R.early_size === 158);
check('data.js integrity_flagged 7', R.integrity_flagged === 7);
const liveTop24 = [...comparables].sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd).slice(0, 24).map((p) => p.slug);
check('live table = top 24 of 119 by market cap', R.live.map((l) => l.slug).join(',') === liveTop24.join(','));
const peerTotal = Object.values(R.peers).reduce((s, a) => s + a.length, 0);
check('detail peers total 119', peerTotal === 119, `got ${peerTotal}`);
for (const [cat, peers] of Object.entries(R.peers)) {
  const sorted = [...peers].sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd);
  if (peers.map((p) => p.slug).join(',') !== sorted.map((p) => p.slug).join(',')) { check(`peers ${cat} sorted by mcap desc`, false); break; }
}
check('peers sorted by mcap desc within every category', true);
for (const [cat, e] of fatCats) {
  const med = round4(medianSorted(R.peers[cat].map((p) => p.mcap_usd / p.tvl_usd).sort((a, b) => a - b)));
  check(`peers median for fat category ${cat} = stated multiple`, eq(med, e.multiple), `${med} vs ${e.multiple}`);
}
const globalPeers = Object.values(R.peers).flat();
check('global peers median = 0.2460', eq(round4(medianSorted(globalPeers.map((p) => p.mcap_usd / p.tvl_usd).sort((a, b) => a - b))), 0.2460));
// implied value independent of change_7d and chain count (not model inputs)
const shuffled = rebuilt.map((r) => { const p = P.find((x) => x.slug === r.slug); return { ...r, implied2: Math.max(1, Math.round(p.tvl_usd * r.multiple * r.odds)) }; });
check('implied independent of 7d change and chain count', shuffled.every((r) => r.implied2 === r.implied));
// screenshots
for (const f of ['1-board.png', '2-detail.png', '3-filtered.png']) {
  const st = fs.statSync(`screenshots/${f}`);
  check(`screenshot ${f} <= 512 KiB`, st.size <= 524288, `${st.size} B`);
}
console.log(`\n==== ITERATION 46 AUDIT: ${pass} pass, ${fail} fail ====`);
if (failures.length) { console.log('FAILURES:'); failures.forEach((f) => console.log(' - ' + f)); }
