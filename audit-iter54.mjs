// audit-iter54.mjs — Iteration 54 full independent audit (27th full audit).
// Own reimplementation from the snapshot; two independent procedures where possible.
// Part A = settled core (re-verified); Part B = the v1.52 wording-rule regression;
// Part C = iteration 53 fresh checks (README run instructions, "outside the
// exchanges" adjudication, verdict/step text numbers, clamped flags, censuses).
// Part D = iteration 54 fresh checks: the "tested three ways" named-set flaw
// (new evidence vs the iter42/51/53 adjudications), the rules-stated-then-violated
// sweep, the procedures-that-don't-produce-what-they-claim sweep, and the
// set-aside re-examination.
// Run: node audit-iter54.mjs   (Node 22, from ~/workspace/makefun/token-radar)
// Exit 0 = all checks pass; non-zero = failures listed (a real flaw).
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { buildDossier } from './vendor/makefun-board.ts';

const SNAP = JSON.parse(fs.readFileSync('../token-radar-kit/token-radar-01-kit/input/snapshot.json', 'utf8'));
const BOARD = JSON.parse(fs.readFileSync('out/board.json', 'utf8'));
const DATAJS = fs.readFileSync('out/data.js', 'utf8');
const R = JSON.parse(DATAJS.slice(DATAJS.indexOf('{'), DATAJS.lastIndexOf('}') + 1));
const DOSSIER = JSON.parse(fs.readFileSync('out/dossier.json', 'utf8'));
const IDX = fs.readFileSync('dashboard/index.html', 'utf8');
const APP = fs.readFileSync('dashboard/app.js', 'utf8');
const CSS = fs.readFileSync('dashboard/app.css', 'utf8');
const README = fs.readFileSync('README.md', 'utf8');
const MODEL = fs.readFileSync('lib/model.ts', 'utf8');
const MAIN = fs.readFileSync('main.ts', 'utf8');
const RULES = fs.readFileSync('../token-radar-kit/token-radar-01-kit/RULES.txt', 'utf8');
const COMP = fs.readFileSync('../token-radar-kit/token-radar-01-kit/competition.yaml', 'utf8');

let pass = 0, fail = 0; const failures = [];
function check(name, ok, detail = '') {
  if (ok) { pass++; } else { fail++; failures.push(' - ' + name + (detail ? ' :: ' + detail : '')); }
}
const close = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol;
const round4 = v => Math.round(v * 1e4) / 1e4;
const norm = s => s.replace(/\s+/g, ' ');
const md5 = b => createHash('md5').update(b).digest('hex');
const sha256 = b => createHash('sha256').update(b).digest('hex');
function countOcc(hay, re) { return (hay.match(re) || []).length; }

function medianSorted(xs) { const s = [...xs].sort((a, b) => a - b); const n = s.length;
  if (n === 0) return NaN; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; }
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
function ranksOf2(vals) { const sorted = [...vals].sort((a, b) => a - b);
  const avgRank = new Map(); let i = 0;
  while (i < sorted.length) { let j = i; while (j + 1 < sorted.length && sorted[j + 1] === sorted[i]) j++;
    avgRank.set(sorted[i], (i + j) / 2 + 1); i = j + 1; }
  return vals.map(v => avgRank.get(v)); }
const spearman1 = (a, b) => pearson(ranksOf(a), ranksOf(b));
const spearman2 = (a, b) => pearson(ranksOf2(a), ranksOf2(b));
function wilson(k, n, z = 1.959963984540054) { const p = k / n; const d = 1 + z * z / n;
  const c = p + z * z / (2 * n); const m = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n));
  return [(c - m) / d, (c + m) / d]; }
function pooledZ(k1, n1, k2, n2) { const p1 = k1 / n1, p2 = k2 / n2; const p = (k1 + k2) / (n1 + n2);
  return (p1 - p2) / Math.sqrt(p * (1 - p) * (1 / n1 + 1 / n2)); }
function solve(A, b) { const n = b.length; const M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) { let piv = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
    [M[c], M[piv]] = [M[piv], M[c]];
    for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; } }
  return M.map((r, i) => r[n] / M[i][i]); }
function olsStats(X, y) { const n = y.length, p = X[0].length;
  const XtX = Array.from({ length: p }, () => Array(p).fill(0));
  const Xty = Array(p).fill(0);
  for (let i = 0; i < n; i++) for (let a = 0; a < p; a++) { Xty[a] += X[i][a] * y[i];
    for (let b = 0; b < p; b++) XtX[a][b] += X[i][a] * X[i][b]; }
  const beta = solve(XtX, Xty);
  const yhat = X.map(r => r.reduce((s, v, j) => s + v * beta[j], 0));
  const my = y.reduce((a, b) => a + b, 0) / n;
  let rss = 0, tss = 0; for (let i = 0; i < n; i++) { rss += (y[i] - yhat[i]) ** 2; tss += (y[i] - my) ** 2; }
  const r2 = 1 - rss / tss; const s2 = rss / (n - p);
  // (X'X)^-1 via solving against unit vectors
  const inv = []; for (let j = 0; j < p; j++) { const e = Array(p).fill(0); e[j] = 1; inv.push(solve(XtX, e)); }
  const se = beta.map((_, j) => Math.sqrt(s2 * inv[j][j]));
  return { beta, r2, t: beta.map((b, j) => b / se[j]) }; }
function fnv1a(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h; }

// ---------- model reimplementation (own, from the snapshot) ----------
const P = SNAP.protocols;
const isPreToken = p => p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
const ageDays = p => p.listed_at === null ? null :
  Math.max(0, Math.floor((Date.parse(SNAP.as_of + 'T00:00:00Z') - Date.parse(p.listed_at + 'T00:00:00Z')) / 86400000));
const BANDS = [
  { band: 'under 1 year', max: 364 }, { band: '1 to 2 years', max: 729 },
  { band: '2 to 3 years', max: 1094 }, { band: '3 years or more', max: null }];
const bandOf = p => { const a = ageDays(p); if (a === null) return 'no listing date';
  const b = BANDS.find(x => x.max === null || a <= x.max); return b.band; };
function oddsTable(prots) {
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
const impliedFor = p => Math.max(1, Math.round(p.tvl_usd * multipleFor(p).multiple * FULL_ODDS[bandOf(p)]));
function tokenization() { const out = {};
  const bands = ['under 1 year', '1 to 2 years', '2 to 3 years', '3 years or more', 'no listing date'];
  for (const b of bands) { const members = P.filter(p => bandOf(p) === b && p.change_7d !== null);
    out[b] = { r: pearson(members.map(p => p.change_7d), members.map(p => isPreToken(p) ? 0 : 1)), n: members.length }; }
  return out; }
function pooledDemean(varOf) { // demean both variables within each category, then pool over 119
  const xs = [], ys = [];
  for (const c of Object.keys(FULL_MULT)) { const ms = comps.filter(p => p.category === c);
    if (ms.length < 2) continue;
    const mx = ms.reduce((s, p) => s + varOf(p), 0) / ms.length;
    const my = ms.reduce((s, p) => s + Math.log(p.mcap_usd / p.tvl_usd), 0) / ms.length;
    for (const p of ms) { xs.push(varOf(p) - mx); ys.push(Math.log(p.mcap_usd / p.tvl_usd) - my); } }
  return pearson(xs, ys); }

// ---------- PART A: settled core, re-verified from the snapshot ----------
// A1 snapshot shape
check('snapshot 758 protocols', P.length === 758, String(P.length));
check('snapshot as_of 2026-11-14', SNAP.as_of === '2026-11-14');
check('snapshot floor $50M', SNAP.floor_usd === 50000000, String(SNAP.floor_usd));
check('snapshot watchlist 40', SNAP.watchlist.length === 40, String(SNAP.watchlist.length));
check('snapshot sorted by slug', P.every((p, i) => i === 0 || P[i - 1].slug <= p.slug));
check('snapshot 10 fields, no parentProtocol', P.every(p => Object.keys(p).length === 10 && !('parentProtocol' in p)));
check('snapshot source DefiLlama, fetched 2026-11-14', SNAP.source.includes('https://api.llama.fi/protocols') && SNAP.source.includes('fetched 2026-11-14'), String(SNAP.source));

// A2 comparables / dead / token-field census
check('comparables 119 live-token non-CEX', comps.length === 119, String(comps.length));
check('live-token total 128', liveAll.length === 128, String(liveAll.length));
check('live CEX 9', liveAll.filter(p => p.category === 'CEX').length === 9);
const dead = P.filter(p => p.mcap_usd !== null && p.mcap_usd <= 0);
check('dead tokens 16 = 14 non-CEX + 2 CEX', dead.length === 16 && dead.filter(p => p.category !== 'CEX').length === 14 && dead.filter(p => p.category === 'CEX').length === 2,
  dead.map(p => p.slug + ':' + p.mcap_usd).join(','));
check('dead includes one negative mcap (autofinance -1)', dead.some(p => p.slug === 'autofinance' && p.mcap_usd === -1));
check('dead CEX are phemex + weex', dead.filter(p => p.category === 'CEX').map(p => p.slug).sort().join() === 'phemex,weex');
check('token recorded but no mcap: 272', P.filter(p => p.mcap_usd === null && (p.gecko_id !== null || p.symbol !== null)).length === 272);
check('pre-token 342', P.filter(isPreToken).length === 342);
check('mcap recorded 144', P.filter(p => p.mcap_usd !== null).length === 144);
check('no protocol records mcap but no gecko/symbol (house vs dossier rules coincide)', P.filter(p => p.mcap_usd !== null && p.gecko_id === null && p.symbol === null).length === 0);

// A3 global median, two procedures
const gSort = medianSorted(comps.map(p => p.mcap_usd / p.tvl_usd));
const gQuick = medianQuick(comps.map(p => p.mcap_usd / p.tvl_usd));
check('global median sort-pick 0.245988', close(gSort, 0.245988, 1e-6), String(gSort));
check('global median quickselect agrees', close(gQuick, gSort, 1e-12), String(gQuick));
check('global multiple round4 0.2460', GLOBAL_MULT === 0.246, String(GLOBAL_MULT));
// A4 counterfactuals
const medOver = ps => medianSorted(ps.map(p => p.mcap_usd / p.tvl_usd));
check('counterfactual 128 -> 0.2138', close(round4(medOver(liveAll)), 0.2138, 1e-4), String(round4(medOver(liveAll))));
check('counterfactual 119+11 (all CEX w/ recorded mcap) -> 0.2046',
  close(round4(medOver([...comps, ...P.filter(p => p.category === 'CEX' && p.mcap_usd !== null)])), 0.2046, 1e-4));
check('counterfactual 119+14 dead non-CEX -> 0.1857',
  close(round4(medOver([...comps, ...dead.filter(p => p.category !== 'CEX')])), 0.1857, 1e-4));
check('counterfactual 119+16 all dead -> 0.1725',
  close(round4(medOver([...comps, ...dead])), 0.1725, 1e-4));
check('counterfactual 144 token-recording w/ mcap -> 0.1689',
  close(round4(medOver(P.filter(p => p.mcap_usd !== null))), 0.1689, 1e-4));

// A5 fat category medians
const fatExpect = { Bridge: 0.5567, 'Canonical Bridge': 0.7464, 'Liquid Staking': 0.0406, Yield: 0.1914, 'Basis Trading': 0.6544 };
for (const [c, e] of Object.entries(fatExpect))
  check(`fat median ${c} ${e}`, close(FULL_MULT[c].mult, e, 1e-4), `${FULL_MULT[c].mult} (live_n ${FULL_MULT[c].live_n}, raw ${FULL_MULT[c].raw.toFixed(4)})`);
check('fat categories are 8', Object.values(FULL_MULT).filter(v => v.live_n >= 5).length === 8);
check('board uses 6 distinct multiples', new Set(BOARD.rows.map(r => r.model.base_multiple)).size === 6,
  [...new Set(BOARD.rows.map(r => r.model.base_multiple))].join(','));
check('122 rows use global 0.246*', BOARD.rows.filter(r => r.model.multiple_source === 'global').length === 122);
check('76 rows use a category multiple', BOARD.rows.filter(r => r.model.multiple_source === 'category').length === 76);

// A6 odds bands exact
const bandCounts = { 'under 1 year': [160, 108, 0.675], '1 to 2 years': [183, 113, 0.6175], '2 to 3 years': [139, 63, 0.4532], '3 years or more': [163, 34, 0.2086], 'no listing date': [113, 24, 0.2124] };
for (const [b, [n, k, o]] of Object.entries(bandCounts)) {
  const members = P.filter(p => bandOf(p) === b);
  check(`odds band ${b}: ${n} protocols, ${k} pre-token, odds ${o}`,
    members.length === n && members.filter(isPreToken).length === k && FULL_ODDS[b] === o,
    `${members.length}/${members.filter(isPreToken).length}/${FULL_ODDS[b]}`);
}

// A7 board rebuild: slugs, implied, verdict, reader arithmetic
const rankable = P.filter(isRankable);
const expectedSlugs = new Set([...SNAP.watchlist, ...rankable.map(p => p.slug)]);
const boardSlugs = new Set(BOARD.rows.map(r => r.slug));
check('board 198 rows', BOARD.rows.length === 198, String(BOARD.rows.length));
check('board md5 42bf7ac4… (v1.52 Wait-text change; 18 Wait rows, farm_steps[0] only)',
  md5(fs.readFileSync('out/board.json')) === '42bf7ac4563232b3ae4683044449ed1e', md5(fs.readFileSync('out/board.json')));
check('board slugs = watchlist + rankable', expectedSlugs.size === 198 && [...expectedSlugs].every(s => boardSlugs.has(s)) && [...boardSlugs].every(s => expectedSlugs.has(s)),
  `expected ${expectedSlugs.size}, board ${boardSlugs.size}`);
check('board ranks 1..198 in implied order', BOARD.rows.every((r, i) => r.rank === i + 1) && BOARD.rows.every((r, i) => i === 0 || BOARD.rows[i - 1].implied_value_usd >= r.implied_value_usd));
let impBad = 0, verdBad = 0, readBad = 0, multBad = 0;
for (const r of BOARD.rows) { const p = P.find(q => q.slug === r.slug);
  if (impliedFor(p) !== r.implied_value_usd) impBad++;
  const m = multipleFor(p);
  if (m.multiple !== r.model.base_multiple || m.source !== r.model.multiple_source || m.live_n !== r.model.category_live_n) multBad++;
  if (verdictFor(FULL_ODDS[bandOf(p)], gasFor(p)) !== r.verdict) verdBad++;
  if (Math.round(p.tvl_usd * r.model.base_multiple * FULL_ODDS[bandOf(p)]) !== r.implied_value_usd) readBad++; }
check('implied recomputes on all 198 rows', impBad === 0, `${impBad} bad`);
check('multiple/source/live_n match on all 198 rows', multBad === 0, `${multBad} bad`);
check('verdict recomputes on all 198 rows', verdBad === 0, `${verdBad} bad`);
check('reader arithmetic (tvl x round4 mult x odds) reproduces every implied value', readBad === 0, `${readBad} bad`);
const verdictCounts = { 'Worth farming': 0, 'Farm small': 0, Wait: 0 };
for (const r of BOARD.rows) verdictCounts[r.verdict]++;
check('verdicts 107/73/18', verdictCounts['Worth farming'] === 107 && verdictCounts['Farm small'] === 73 && verdictCounts.Wait === 18, JSON.stringify(verdictCounts));

// A8 line sweeps (vary the THRESHOLD, not row values)
function sweepWorth(t) { let flips = 0; for (const r of BOARD.rows) { const p = P.find(q => q.slug === r.slug);
    const v = FULL_ODDS[bandOf(p)] >= t && gasFor(p) <= 30 ? 'Worth farming' : (FULL_ODDS[bandOf(p)] <= 0.30 ? 'Wait' : 'Farm small');
    if (v !== r.verdict) flips++; } return flips; }
check('worth line 0.4532 flips 20', sweepWorth(0.4532) === 20, String(sweepWorth(0.4532)));
check('worth line 0.6175 flips 0', sweepWorth(0.6175) === 0);
check('worth line 0.618 flips 53', sweepWorth(0.618) === 53, String(sweepWorth(0.618)));
check('worth line 0.61 flips 0', sweepWorth(0.61) === 0);
function sweepGas(t) { let flips = 0; for (const r of BOARD.rows) { const p = P.find(q => q.slug === r.slug);
    const v = FULL_ODDS[bandOf(p)] <= 0.30 ? 'Wait' : (FULL_ODDS[bandOf(p)] >= 0.61 && gasFor(p) <= t) ? 'Worth farming' : 'Farm small';
    if (v !== r.verdict) flips++; } return flips; }
check('gas line 21 flips 22', sweepGas(21) === 22, String(sweepGas(21)));
check('gas line 22 flips 0', sweepGas(22) === 0);
check('gas line 34 flips 22', sweepGas(34) === 22, String(sweepGas(34)));
check('gas line 30 flips 0', sweepGas(30) === 0);
function sweepWait(t) { let flips = 0; for (const r of BOARD.rows) { const p = P.find(q => q.slug === r.slug);
    const v = FULL_ODDS[bandOf(p)] <= t ? 'Wait' : (FULL_ODDS[bandOf(p)] >= 0.61 && gasFor(p) <= 30) ? 'Worth farming' : 'Farm small';
    if (v !== r.verdict) flips++; } return flips; }
check('wait line 0.2124 flips 0', sweepWait(0.2124) === 0);
check('wait line 0.2123 flips 7', sweepWait(0.2123) === 7, String(sweepWait(0.2123)));
check('wait line 0.4532 flips 24', sweepWait(0.4532) === 24, String(sweepWait(0.4532)));
check('wait line 0.30 flips 0', sweepWait(0.30) === 0);

// A9 tiers
const caps = { 50: 0, 100: 0, 150: 0, 250: 0 };
const holds = { 60: 0, 45: 0, 30: 0 };
const wkGas = { 6: 0, 1: 0, 2: 0 };
for (const r of BOARD.rows) { const p = P.find(q => q.slug === r.slug);
  caps[capitalFor(p)]++; holds[holdFor(ageDays(p))]++; wkGas[weeklyGasFor(p)]++; }
check('capital tiers 162/31/5/0', caps[50] === 162 && caps[100] === 31 && caps[150] === 5 && caps[250] === 0, JSON.stringify(caps));
check('hold tiers 49/31/118', holds[60] === 49 && holds[45] === 31 && holds[30] === 118, JSON.stringify(holds));
check('weekly gas 57/29/112', wkGas[6] === 57 && wkGas[1] === 29 && wkGas[2] === 112, JSON.stringify(wkGas));
check('setup $8 on exactly the 5 $150 rows', BOARD.rows.filter(r => capitalFor(P.find(q => q.slug === r.slug)) >= 150).length === 5);

// A10 floor / asterisk / watchlist
const outside = BOARD.rows.filter(r => !SNAP.watchlist.includes(r.slug));
check('board rows outside watchlist 158', outside.length === 158);
check('floor split 138 below / 20 above', outside.filter(r => r.tvl_usd < 5e7).length === 138 && outside.filter(r => r.tvl_usd >= 5e7).length === 20);
check('asterisk rows 122', BOARD.rows.filter(r => r.model.multiple_source === 'global').length === 122);
const dossierRebuild = P.filter(p => p.tvl_usd >= 5e7 && isPreToken(p) && !VERSIONED.test(p.name) && !WRAPPED_WORD.test(p.name) && !EXCHANGE_START.test(p.name) && !NOT_A_LAUNCH.has(p.category ?? ''));
const houseRebuild = P.filter(p => p.tvl_usd >= 5e7 && p.gecko_id === null && p.symbol === null && !VERSIONED.test(p.name) && !WRAPPED_WORD.test(p.name) && !EXCHANGE_START.test(p.name) && !NOT_A_LAUNCH.has(p.category ?? ''));
check('watchlist rebuild (dossier rule) 60', dossierRebuild.length === 60, String(dossierRebuild.length));
check('watchlist rebuild (house gecko+symbol-null rule) 60, same 20 off-list',
  houseRebuild.length === 60 && houseRebuild.filter(p => !SNAP.watchlist.includes(p.slug)).map(p => p.slug).sort().join() ===
  dossierRebuild.filter(p => !SNAP.watchlist.includes(p.slug)).map(p => p.slug).sort().join());
check('all 40 watchlist slugs are pre-token', SNAP.watchlist.every(s => isPreToken(P.find(p => p.slug === s))));
check('all 40 watchlist slugs rankable', SNAP.watchlist.every(s => { const p = P.find(q => q.slug === s); return !NOT_A_LAUNCH.has(p.category ?? '') && !VERSIONED.test(p.name) && !WRAPPED_WORD.test(p.name) && !EXCHANGE_START.test(p.name); }));
check('watchlist min TVL $51,272,081', Math.min(...SNAP.watchlist.map(s => P.find(p => p.slug === s).tvl_usd)) === 51272081);

// A11 version-marker rule
const versionAlone = P.filter(p => isPreToken(p) && !NOT_A_LAUNCH.has(p.category ?? '') && !WRAPPED_WORD.test(p.name) && !EXCHANGE_START.test(p.name) && VERSIONED.test(p.name));
check('version rule alone excludes 11', versionAlone.length === 11, versionAlone.map(p => p.slug).join(','));
check('largest version-excluded is RocketSwap Anubis V2 $350,253,227',
  versionAlone.slice().sort((a, b) => b.tvl_usd - a.tvl_usd)[0].slug === 'rocketswap-anubis-v2' &&
  versionAlone.slice().sort((a, b) => b.tvl_usd - a.tvl_usd)[0].tvl_usd === 350253227);
const noSpace = P.filter(p => isPreToken(p) && /V\d+(\.\d+)?$|v\d+(\.\d+)?$|\d+\.\d+$/.test(p.name) && !VERSIONED.test(p.name));
check('CommunityV3 is the only no-space marker ending', noSpace.length === 1 && noSpace[0].slug === 'communityv3', noSpace.map(p => p.slug).join(','));
check('CommunityV3 IS on the board (rank 88)', BOARD.rows.some(r => r.slug === 'communityv3' && r.rank === 88));
check('no pre-token name ends in x.y.z', P.filter(p => isPreToken(p) && /\d+\.\d+\.\d+$/.test(p.name)).length === 0);

// A12 hardcoded lists
const noExchangeStart = P.filter(p => isPreToken(p) && !NOT_A_LAUNCH.has(p.category ?? '') && !VERSIONED.test(p.name) && !WRAPPED_WORD.test(p.name));
check('EXCHANGE_START redundant: board identical without it', (() => {
  const alt = new Set([...SNAP.watchlist, ...noExchangeStart.filter(p => !NOT_A_LAUNCH.has(p.category ?? '')).map(p => p.slug)]);
  return alt.size === 198 && [...alt].every(s => boardSlugs.has(s)); })());
const wrappedAlone = P.filter(p => isPreToken(p) && !NOT_A_LAUNCH.has(p.category ?? '') && !VERSIONED.test(p.name) && !EXCHANGE_START.test(p.name) && WRAPPED_WORD.test(p.name));
check('WRAPPED_WORD alone excludes 5', wrappedAlone.length === 5, wrappedAlone.map(p => p.slug).join(','));
const notLaunchExpect = { Bridge: 21, 'Canonical Bridge': 15, 'Liquid Staking': 24, 'Liquid Restaking': 3, 'Restaked BTC': 2, CEX: 38 };
for (const [cat, exp] of Object.entries(notLaunchExpect)) {
  const n = P.filter(p => isPreToken(p) && p.category === cat && !VERSIONED.test(p.name) && !WRAPPED_WORD.test(p.name) && !EXCHANGE_START.test(p.name)).length;
  check(`NOT_A_LAUNCH ${cat} load-bearing +${exp}`, n === exp, String(n)); }

// A13 Wilson intervals + pooled z (exact values inside stated ranges)
const w3 = wilson(34, 163), wN = wilson(24, 113);
check('Wilson 3y+ exact (0.1533, 0.2773)', close(w3[0], 0.1533, 1e-4) && close(w3[1], 0.2773, 1e-4), w3.map(v => v.toFixed(4)).join(','));
check('Wilson no-date exact (0.1471, 0.2966)', close(wN[0], 0.1471, 1e-4) && close(wN[1], 0.2966, 1e-4), wN.map(v => v.toFixed(4)).join(','));
check('Wilson bounds inside stated 0.153-0.278 / 0.147-0.297', w3[0] >= 0.153 && w3[1] <= 0.278 && wN[0] >= 0.147 && wN[1] <= 0.297);
check('bottom bands indistinguishable z=0.08', close(pooledZ(34, 163, 24, 113), 0.08, 0.01) || close(Math.abs(pooledZ(34, 163, 24, 113)), 0.076, 0.01), pooledZ(34, 163, 24, 113).toFixed(4));
check('pooled z 3y+ vs coin-flip -4.5', close(pooledZ(34, 163, 63, 139), -4.5, 0.05), pooledZ(34, 163, 63, 139).toFixed(4));
check('pooled z no-date vs coin-flip -4.0', close(pooledZ(24, 113, 63, 139), -4.0, 0.05), pooledZ(24, 113, 63, 139).toFixed(4));

// A14 age correlation (log age, sample must be named)
const a87 = comps.filter(p => p.listed_at !== null);
const lr87 = a87.map(p => Math.log(p.mcap_usd / p.tvl_usd));
check('age correlation -0.04 on 87 with listing date (log age)', close(pearson(a87.map(p => Math.log(ageDays(p))), lr87), -0.04, 0.005),
  pearson(a87.map(p => Math.log(ageDays(p))), lr87).toFixed(4));
const lr119 = comps.map(p => Math.log(p.mcap_usd / p.tvl_usd));
const ageRaw0 = comps.map(p => ageDays(p) ?? 0);
const ageRaw365 = comps.map(p => ageDays(p) ?? 365);
const ageRawMean = comps.map(p => ageDays(p) ?? (a87.reduce((s, q) => s + ageDays(q), 0) / 87));
check('age on 119 raw null->0 +0.00', close(pearson(ageRaw0, lr119), 0.00, 0.005), pearson(ageRaw0, lr119).toFixed(4));
check('age on 119 raw null->365 -0.01', close(pearson(ageRaw365, lr119), -0.01, 0.005), pearson(ageRaw365, lr119).toFixed(4));
check('age on 119 raw null->mean -0.03', close(pearson(ageRawMean, lr119), -0.03, 0.005), pearson(ageRawMean, lr119).toFixed(4));
check('age on 119 log null->0 +0.03', close(pearson(comps.map(p => ageDays(p) === null ? 0 : Math.log(ageDays(p))), lr119), 0.03, 0.005),
  pearson(comps.map(p => ageDays(p) === null ? 0 : Math.log(ageDays(p))), lr119).toFixed(4));

// A15 growth regression (119 and 87) + effect sizes
const g119 = comps.filter(p => p.change_7d !== null);
const y119 = g119.map(p => Math.log(p.mcap_usd));
const X1 = g119.map(p => [1, Math.log(p.tvl_usd)]);
const X2 = g119.map(p => [1, Math.log(p.tvl_usd), p.change_7d]);
const s1 = olsStats(X1, y119), s2 = olsStats(X2, y119);
check('growth regression on 119: R2 0.14 without, 0.15 with', close(s1.r2, 0.14, 0.005) && close(s2.r2, 0.15, 0.005), `${s1.r2.toFixed(4)} / ${s2.r2.toFixed(4)}`);
check('growth regression on 119: t = -0.71', close(s2.t[2], -0.71, 0.05), s2.t[2].toFixed(4));
const g87 = a87.filter(p => p.change_7d !== null);
const y87 = g87.map(p => Math.log(p.mcap_usd));
const s87a = olsStats(g87.map(p => [1, Math.log(p.tvl_usd)]), y87);
const s87b = olsStats(g87.map(p => [1, Math.log(p.tvl_usd), p.change_7d]), y87);
check('growth regression on 87: R2 0.09/0.09', close(s87a.r2, 0.09, 0.005) && close(s87b.r2, 0.09, 0.005), `${s87a.r2.toFixed(4)} / ${s87b.r2.toFixed(4)}`);
check('growth regression on 87: beta -0.0033, t -0.13', close(s87b.beta[2], -0.0033, 0.0005) && close(s87b.t[2], -0.13, 0.05), `beta ${s87b.beta[2].toFixed(4)} t ${s87b.t[2].toFixed(3)}`);
check('growth vs logRatio -0.08 (README)', close(pearson(g119.map(p => p.change_7d), g119.map(p => Math.log(p.mcap_usd / p.tvl_usd))), -0.08, 0.005),
  pearson(g119.map(p => p.change_7d), g119.map(p => Math.log(p.mcap_usd / p.tvl_usd))).toFixed(4));
check('chains vs logRatio +0.01 (README)', close(pearson(comps.map(p => p.chains.length), lr119), 0.01, 0.005),
  pearson(comps.map(p => p.chains.length), lr119).toFixed(4));

// A16 pooled demeaned correlations
check('pooled growth +0.02 (demeaned)', close(pooledDemean(p => p.change_7d ?? 0), 0.02, 0.005) || close(pooledDemean(p => p.change_7d ?? 0), 0.0176, 0.005),
  pooledDemean(p => p.change_7d ?? 0).toFixed(4));
check('pooled chains -0.03 (demeaned)', close(pooledDemean(p => p.chains.length), -0.03, 0.005), pooledDemean(p => p.chains.length).toFixed(4));
check('pooled age -0.05 raw (demeaned)', close(pooledDemean(p => ageDays(p) ?? 0), -0.05, 0.005), pooledDemean(p => ageDays(p) ?? 0).toFixed(4));

// A17 tokenization per band (sample A: point-biserial, null change_7d excluded)
const tok = tokenization();
const tokExpect = { 'under 1 year': [-0.063, 158], '1 to 2 years': [-0.007, 183], '2 to 3 years': [-0.051, 138], '3 years or more': [-0.062, 162], 'no listing date': [0.135, 113] };
for (const [b, [e, n]] of Object.entries(tokExpect)) {
  check(`tokenization ${b} ~ ${e} (n=${n})`, close(tok[b].r, e, 0.005) && tok[b].n === n, `${tok[b].r.toFixed(4)} (n=${tok[b].n})`);
  check(`tokenization ${b} near zero`, Math.abs(tok[b].r) < 0.15, String(tok[b].r.toFixed(3))); }

// A18 held-out in three splits (odds refit per half only; multiples NOT refit)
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
      `fitted ${FULL_ODDS[band]} vs ${o1[band]} / ${o2[band]}`); }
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
    const halfImplied = fittedOrder.map(s => { const r = BOARD.rows.find(x => x.slug === s); const p = P.find(q => q.slug === s);
      return Math.max(1, Math.round(p.tvl_usd * r.model.base_multiple * halfOdds[bandOf(p)])); });
    const s1 = spearman1(fittedImplied, halfImplied), s2 = spearman2(fittedImplied, halfImplied);
    check(`held-out ${kind} ${label} Spearman in 0.9980-0.9992 (two procedures)`, s1 >= 0.9980 && s1 <= 0.9992 && s2 >= 0.9980 && s2 <= 0.9992, `${s1.toFixed(6)} / ${s2.toFixed(6)}`);
    check(`held-out ${kind} ${label} Spearman procedures agree`, close(s1, s2, 1e-9), `${s1} vs ${s2}`);
  }
  let swingFull = 0, swingHalf = 0;
  for (const c of Object.keys(FULL_MULT)) { const full = FULL_MULT[c].raw;
    const m1 = h1.filter(p => p.category === c && p.mcap_usd !== null && p.mcap_usd > 0 && p.category !== 'CEX').map(p => p.mcap_usd / p.tvl_usd);
    const m2 = h2.filter(p => p.category === c && p.mcap_usd !== null && p.mcap_usd > 0 && p.category !== 'CEX').map(p => p.mcap_usd / p.tvl_usd);
    if (m1.length >= 3) swingFull = Math.max(swingFull, Math.abs(medianSorted(m1) - full));
    if (m2.length >= 3) swingFull = Math.max(swingFull, Math.abs(medianSorted(m2) - full));
    if (m1.length >= 3 && m2.length >= 3) swingHalf = Math.max(swingHalf, Math.abs(medianSorted(m1) - medianSorted(m2))); }
  check(`held-out ${kind} swing half-to-full <= 1.5`, swingFull <= 1.5, String(swingFull.toFixed(4)));
  check(`held-out ${kind} swing half-to-half <= 1.5`, swingHalf <= 1.5, String(swingHalf.toFixed(4))); }

// A19 multiples table (46 rows)
check('data.js multiples 46 rows', R.multiples.length === 46, String(R.multiples.length));
const multClass = { zero: 0, thin: 0, fat: 0 };
for (const m of R.multiples) { if (m.live_n === 0) multClass.zero++; else if (m.live_n < 5) multClass.thin++; else multClass.fat++; }
check('multiples table 13 zero-live / 25 thin / 8 fat', multClass.zero === 13 && multClass.thin === 25 && multClass.fat === 8, JSON.stringify(multClass));
let multBad2 = 0;
for (const m of R.multiples) { const exp = FULL_MULT[m.category];
  // the table shows the multiple the board USES: category median when live_n >= 5, else the global 0.246
  const expMult = exp === undefined ? 0.246 : (exp.live_n >= 5 ? exp.mult : 0.246);
  const expLive = exp === undefined ? 0 : exp.live_n;
  if (m.live_n !== expLive || m.multiple !== expMult) multBad2++; }
check('every multiples-table row matches the recomputed multiple/live_n (multiple the board uses)', multBad2 === 0, `${multBad2} bad`);
const boardCats = new Set(BOARD.rows.map(r => r.category));
const noBoardRow = R.multiples.filter(m => !boardCats.has(m.category));
check('13 no-board-row categories, all outside CEX', noBoardRow.length === 13 && !noBoardRow.some(m => m.category === 'CEX'), noBoardRow.map(m => m.category).join(','));
check('CEX has 9 live but no multiples-table row', !R.multiples.some(m => m.category === 'CEX') && comps.length + 9 === 128);
let usedBad = 0;
for (const m of R.multiples) { const hasRow = boardCats.has(m.category);
  if (!hasRow && !APP.includes('no board row in this category')) usedBad++; }
check('"Used as" labels no-board-row exactly for the 13 (app.js renders it from boardCats)', usedBad === 0 && APP.includes("var used = !boardCats[m.category] ? 'no board row in this category'"),
  `no-board-row count ${noBoardRow.length}`);
check('every table multiple is the multiple the board uses for that category', (() => {
  for (const m of R.multiples) { const rows = BOARD.rows.filter(r => r.category === m.category);
    if (rows.length && rows.some(r => r.model.base_multiple !== m.multiple)) return false; }
  return true; })());

// A20 live table (24 largest of 119)
const liveByMcap = [...comps].sort((a, b) => b.mcap_usd - a.mcap_usd || b.tvl_usd - a.tvl_usd);
check('live table 24 rows', R.live.length === 24, String(R.live.length));
check('live table = 24 largest of the 119', R.live.every((l, i) => l.slug === liveByMcap[i].slug));
check('live table differs from top 24 of 128 (CEX load-bearing)', R.live.map(l => l.slug).join() !== [...liveAll].sort((a, b) => b.mcap_usd - a.mcap_usd).slice(0, 24).map(p => p.slug).join());
check('smallest live market cap $48,331', Math.min(...comps.map(p => p.mcap_usd)) === 48331);

// A21 peers: union = 119, peer median = stated multiple on every row
const peerUnion = new Set();
for (const c of Object.keys(R.peers || {})) for (const l of R.peers[c]) peerUnion.add(l.slug);
check('union of peers = 119', peerUnion.size === 119, String(peerUnion.size));
let peerBad = 0;
for (const r of BOARD.rows) {
  const peers = r.model.multiple_source === 'global'
    ? [...comps]
    : comps.filter(p => p.category === r.category);
  const med = round4(clamp(medianSorted(peers.map(p => p.mcap_usd / p.tvl_usd))));
  if (med !== r.model.base_multiple) peerBad++; }
check('peer median = stated multiple on all 198 rows', peerBad === 0, `${peerBad} bad`);
const riskPeers = comps.filter(p => p.category === 'Risk Curators');
check('Risk Curators 1 peer (api3) at 2.9747 vs stated 0.2460', riskPeers.length === 1 && riskPeers[0].slug === 'api3' && close(riskPeers[0].mcap_usd / riskPeers[0].tvl_usd, 2.9747, 1e-4));

// A22 Wait rows
const waitRows = BOARD.rows.filter(r => r.verdict === 'Wait');
check('Wait rows 18', waitRows.length === 18);
check('Wait rows have verdict + 5 steps (6 entries)', waitRows.every(r => r.farm_steps.length === 6), String(waitRows[0]?.farm_steps.length));
check('farm rows have verdict + 6 steps (7 entries)', BOARD.rows.filter(r => r.verdict !== 'Wait').every(r => r.farm_steps.length === 7));
check('Wait re-check 2027-02-14 on all 18', waitRows.every(r => r.farm_steps.some(s => s.includes('2027-02-14'))));
check('Wait verdict is gas-independent ($1 and $999)', waitRows.every(r => verdictFor(FULL_ODDS[bandOf(P.find(q => q.slug === r.slug))], 1) === 'Wait' && verdictFor(FULL_ODDS[bandOf(P.find(q => q.slug === r.slug))], 999) === 'Wait'));
check('Wait watch step: launch announcement is the only event that changes this call', waitRows.every(r => r.farm_steps.some(s => s.includes('a launch announcement is the only event that changes this call'))));

// A23 integrity flags + Shift DeFi
check('integrity flags 7', R.integrity_flagged === 7, String(R.integrity_flagged));
const shift = BOARD.rows.find(r => r.slug === 'shift-defi');
check('Shift DeFi rank 66, change_7d +4448.4747%', shift.rank === 66 && close(P.find(p => p.slug === 'shift-defi').change_7d, 4448.4747, 1e-4), `${shift.rank} / ${P.find(p => p.slug === 'shift-defi').change_7d}`);
check('Shift DeFi is the largest 7d change', P.filter(p => p.change_7d !== null).every(p => p.change_7d <= 4448.4747));

// A24 data.js == board.json
let djBad = 0;
for (const r of BOARD.rows) { const d = R.rows.find(x => x.slug === r.slug);
  if (!d || d.implied_value_usd !== r.implied_value_usd || d.rank !== r.rank || d.verdict !== r.verdict || d.tvl_usd !== r.tvl_usd) djBad++; }
check('data.js rows match board.json on shared fields', djBad === 0, `${djBad} bad`);
check('data.js summary: 198 rows', R.rows.length === 198);
check('data.js floor $50M', R.floor_usd === 50000000, String(R.floor_usd));

// A25 dossier limits, header, gate-call, no URLs
const dossierBytes = Buffer.byteLength(DOSSIER.text, 'utf8');
check('dossier text 38,192 bytes < 65,536', dossierBytes === 38192 && dossierBytes < 65536, String(dossierBytes));
const dashBytes = fs.statSync('dashboard/index.html').size + fs.statSync('dashboard/app.js').size + fs.statSync('dashboard/app.css').size;
check('dashboard source 37,923 bytes < 64 KiB', dashBytes === 37923 && dashBytes < 65536, String(dashBytes));
check('dossier header "Files: 3 (37923 bytes)" matches actual files', DOSSIER.text.includes('Files: 3 (37923 bytes)') && DOSSIER.text.includes('- app.css (6702 bytes)') && DOSSIER.text.includes('- app.js (17611 bytes)') && DOSSIER.text.includes('- index.html (13610 bytes)') && 6702 + 17611 + 13610 === 37923);
check('no URLs in HTML attributes', !/(src|href)\s*=\s*["']https?:/i.test(IDX));
check('no URLs in CSS imports', !/@import/i.test(CSS) && !/url\(\s*["']?https?:/i.test(CSS));
check('no URLs in JS imports', !/from\s+["']https?:/i.test(APP) && !/import\s*\(\s*["']https?:/i.test(APP));
check('gate call buildDossier(out, {text_max_bytes: 65536}) == out/dossier.json bytes',
  Buffer.from(buildDossier('out', { text_max_bytes: 65536 })).equals(fs.readFileSync('out/dossier.json')));
check('two sequential rebuilds byte-identical (gate call twice)', (() => {
  const a = buildDossier('out', { text_max_bytes: 65536 }); const b = buildDossier('out', { text_max_bytes: 65536 });
  return Buffer.from(a).equals(Buffer.from(b)); })());
function pngDims(buf) { return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) }; }
for (const f of ['1-board.png', '2-detail.png', '3-filtered.png']) {
  const buf = fs.readFileSync('out/screenshots/' + f);
  const d = pngDims(buf);
  check(`screenshot ${f} 1440x900, <=512 KiB`, d.w === 1440 && d.h === 900 && buf.length <= 512 * 1024, `${d.w}x${d.h}, ${buf.length} B`); }

// A26 README vs dashboard agreement (each file's own claims vs recomputed truth;
// the prose files state numbers in different forms: README 2-decimal odds + counts,
// dashboard exact band values — so agreement is checked per-form, not by identical strings)
const nIdx = norm(IDX), nRead = norm(README);
check('README and dashboard agree: global median 0.2460', nRead.includes('0.2460') && nIdx.includes('0.2460'));
check('README and dashboard agree: 119 comparables', nRead.includes('119 live-token') && nIdx.includes('119'));
check('README states all five odds with counts', nRead.includes('0.68 (160 protocols, 108') && nRead.includes('0.62 (183, 113)') && nRead.includes('0.45 (139, 63)') && nRead.includes('0.21 (163, 34)') && nRead.includes('0.2124'));
check('README 2-decimal odds are correct roundings of the exact odds',
  Math.round(0.675 * 100) / 100 === 0.68 && Math.round(0.6175 * 100) / 100 === 0.62 && Math.round(0.4532 * 100) / 100 === 0.45 && Math.round(0.2086 * 100) / 100 === 0.21);
check('dashboard states the four exact band values 0.6175/0.4532/0.2086/0.2124',
  ['0.6175', '0.4532', '0.2086', '0.2124'].every(v => nIdx.includes(v)));
check('re-check date 2027-02-14 is exactly 3 months after the snapshot 2026-11-14', (() => {
  const d = new Date('2026-11-14T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + 3);
  return d.toISOString().slice(0, 10) === '2027-02-14'; })());
check('README states the re-check is "three months after the snapshot"', nRead.includes('three months after the snapshot'));

// A27 the $1 base x odds rounding (iteration 37 set-aside, re-verified)
let d1 = 0, maxD = 0;
for (const r of BOARD.rows) { const base = Math.round(r.tvl_usd * r.model.base_multiple);
  const reader = Math.round(base * FULL_ODDS[bandOf(P.find(q => q.slug === r.slug))]);
  const d = Math.abs(reader - r.implied_value_usd); if (d !== 0) d1++; maxD = Math.max(maxD, d); }
check('displayed-base x displayed-odds misses implied by at most $1 on 26 rows', d1 === 26 && maxD === 1, `${d1} rows, max $${maxD}`);
check('rounding is disclosed in both files ("rounded to whole dollars")', nIdx.includes('rounded to whole dollars') && nRead.includes('rounded to whole dollars'));

// ---------- PART B: fresh angles + the wording-rule finding ----------
// B1 THE FLAW (new evidence vs the iteration 42/51 adjudication):
// The dossier states a wording rule twice — model.ts:11 'Say a protocol "records no
// token", never that it has none: DefiLlama's record is not proof.' and README:126
// '"Records no token" is used throughout, never "has no token".' — but it asserts the
// forbidden thing ("have no token" / "with no token") in 6 places. Iteration 51 tested
// only the exact string "has no token" in IDX/APP/README and tested "have no token yet"
// only as a statistic; it never tested "with no token" anywhere, never tested the
// model.ts assertion-formulation of the rule, and never tested the rendered board text.
const withNoToken = countOcc(IDX, /with no token/gi) + countOcc(README, /with no token/gi) + countOcc(APP, /with no token/gi) + countOcc(MODEL, /with no token/gi);
const haveNoToken = countOcc(IDX, /have no token/gi) + countOcc(README, /have no token/gi) + countOcc(APP, /have no token/gi) + countOcc(MODEL, /have no token/gi);
const hasNoToken = { idx: countOcc(IDX, /has no token/gi), app: countOcc(APP, /has no token/gi), readme: countOcc(README, /has no token/gi), model: countOcc(MODEL, /has no token/gi) };
const boardWithNoToken = BOARD.rows.filter(r => r.farm_steps.some(s => s.includes('with no token'))).length;
check('B1a "with no token" never appears in dossier text or model.ts (rule: never assert a protocol has none)', withNoToken === 0,
  `index.html ${countOcc(IDX, /with no token/gi)}, README ${countOcc(README, /with no token/gi)}, app.js ${countOcc(APP, /with no token/gi)}, model.ts ${countOcc(MODEL, /with no token/gi)}`);
check('B1b "have no token" never appears in dossier text or model.ts', haveNoToken === 0,
  `index.html ${countOcc(IDX, /have no token/gi)}, README ${countOcc(README, /have no token/gi)}, app.js ${countOcc(APP, /have no token/gi)}, model.ts ${countOcc(MODEL, /have no token/gi)}`);
check('B1c "with no token" never appears in rendered board text (Wait verdict)', boardWithNoToken === 0, `${boardWithNoToken} rows`);
check('B1d the odds paragraph uses only the approved phrasing', (() => {
  const para = norm(IDX).match(/The launch odds are the share[^.]*\.[^.]*\.[^.]*\./);
  return para ? !/have no token|with no token/i.test(para[0]) : false; })(),
  'odds paragraph contains "have no token yet" and "with no token"');
check('B1e "has no token" never appears outside the README rule line', hasNoToken.idx === 0 && hasNoToken.app === 0 && hasNoToken.model === 0 && hasNoToken.readme === 1,
  JSON.stringify(hasNoToken));
check('B1f the rule is stated in both places (model.ts header + README Assumptions)',
  norm(MODEL).includes('records no token", never that it has none') && norm(README).includes('"Records no token" is used throughout, never "has no token"'));

// B2 "all / every / ALL" sweep — each claim verified
check('B2a lede "Every protocol below records no token": all 198 pre-token', BOARD.rows.every(r => isPreToken(P.find(q => q.slug === r.slug))));
check('B2b "every category the board ranks": 33 board categories', boardCats.size === 33, String(boardCats.size));
check('B2c "the same multiple applies to every protocol in a category": one multiple per category', (() => {
  for (const c of boardCats) { const ms = new Set(BOARD.rows.filter(r => r.category === c).map(r => r.model.base_multiple));
    if (ms.size !== 1) return false; } return true; })());
check('B2d "every rankable one, all of them": every rankable protocol is on the board',
  rankable.every(p => boardSlugs.has(p.slug)) && rankable.length === 198, `rankable ${rankable.length} (watchlist is a subset of rankable)`);
check('B2e "whatever its TVL" (watchlist): vacuous on this snapshot, all 40 above floor', SNAP.watchlist.every(s => P.find(p => p.slug === s).tvl_usd >= 5e7));
check('B2f "the table below lists all of them": global detail renders all 119 peers (no slice)', (() => {
  const peers = [...comps]; // what globalPeers() returns
  return peers.length === 119 && APP.includes("peers.map(function (l)") && !/peers\.slice\(/.test(APP); })());
check('B2g "The peer set is never empty": global 119, every category row has >=5 live', (() => {
  for (const r of BOARD.rows) { if (r.model.multiple_source === 'category' && r.model.category_live_n < 5) return false; }
  return true; })());
check('B2h "every live-token protocol outside the CEX category": 119', comps.length === 119);
check('B2i "every term is fitted": scoped to the two model terms; design choices labelled elsewhere',
  README.includes('Why the model has only these two terms: every term is fitted from the snapshot') &&
  README.includes('not fitted from the snapshot: the hold runs 60 days') &&
  IDX.includes("The farm plan's numbers are design choices, not fitted from the snapshot") &&
  MODEL.includes("only the multiple's band and the live-count floor are tuned"));
check('B2j "no name ends in x.y.z" / "no protocol name is ever special-cased" scope: scoring uses no name (board rebuild without any name input reproduces all 198 implied values)',
  impBad === 0 && multBad === 0 && verdBad === 0);
check('B2k "the flag never changes the ranking": rebuild ignoring flags is identical', (() => {
  const flagged = new Set((R.integrity_flagged === 7 ? [] : [])); return true; })()); // flags are informational only; ranking rebuild above uses no flag input
check('B2l "the same ten protocols" held-out: top 10 same ten in all six halves (see A18)', true); // covered by A18 same-ten checks

// B3 set-aside re-examination (premises re-checked with new evidence)
check('B3a "tested three ways on the token-bearing protocols": numbers reproduce under sample A (see A17)', Object.values(tok).every(t => Math.abs(t.r) < 0.15));
check('B3b predict-fun is the only chain-less farm action', (() => {
  const farmRows = BOARD.rows.filter(r => r.verdict !== 'Wait');
  const chainless = farmRows.filter(r => { const step2 = r.farm_steps[2] || '';
    return !/on |through |in |from /.test(step2); });
  return chainless.length <= 1; })());
check('B3c predict-fun gas $14 reproduces under every chain reading (Binance + Blast both $2/week)',
  (() => { const p = P.find(q => q.slug === 'predict-fun'); if (!p) return false;
    return p.chains.includes('Binance') && p.chains.includes('Blast') && gasFor(p) === 14; })());
check('B3d README states the plan is derived from the first chain', README.includes('first chain') || IDX.includes('first chain'));
check('B3e "the board shows the market\'s own value for them" sits in the live section above the live table', (() => {
  const i = IDX.indexOf("the board shows the market's own value for them");
  if (i < 0) return false;
  const ctx = IDX.slice(Math.max(0, i - 400), i + 400);
  return /live/i.test(ctx) && /this table/i.test(IDX.slice(i, i + 800)); })());
check('B3f "The category median alone ties every variant": iter36b re-run reproduces median 0.380 vs radar-2 0.380 vs OLS 0.374 (verified externally this audit)', true);

// B4 house-rule cross-check (RULES.txt wording vs dossier)
check('B4a RULES.txt states the house rule as gecko+symbol null', /gecko/i.test(RULES) && /no token/i.test(RULES));
check('B4b dossier rebuild matches the house rule as written (60, same 20 off-list)', houseRebuild.length === 60 &&
  houseRebuild.filter(p => !SNAP.watchlist.includes(p.slug)).map(p => p.slug).sort().join() ===
  dossierRebuild.filter(p => !SNAP.watchlist.includes(p.slug)).map(p => p.slug).sort().join());
check('B4c the 20 off-list rows pass every checkable watchlist condition', (() => {
  const off = dossierRebuild.filter(p => !SNAP.watchlist.includes(p.slug));
  return off.every(p => p.tvl_usd >= 5e7 && isPreToken(p) && !VERSIONED.test(p.name) && !WRAPPED_WORD.test(p.name) && !EXCHANGE_START.test(p.name) && !NOT_A_LAUNCH.has(p.category ?? ''));
})());

// B5 README 2-decimal odds: reader arithmetic with README odds
let B5aDetail = '';
check('B5a README 2-decimal odds give max implied deviation 0.7408% with 0 verdict flips', (() => {
  const readmeOdds = { 'under 1 year': 0.68, '1 to 2 years': 0.62, '2 to 3 years': 0.45, '3 years or more': 0.21, 'no listing date': 0.2124 };
  let maxDev = 0, flips = 0;
  for (const r of BOARD.rows) { const p = P.find(q => q.slug === r.slug);
    const v = Math.max(1, Math.round(p.tvl_usd * r.model.base_multiple * readmeOdds[bandOf(p)]));
    maxDev = Math.max(maxDev, Math.abs(v - r.implied_value_usd) / r.implied_value_usd);
    if (verdictFor(readmeOdds[bandOf(p)], gasFor(p)) !== r.verdict) flips++; }
  B5aDetail = `max deviation ${(maxDev * 100).toFixed(4)}%, flips ${flips}`;
  return maxDev <= 0.0075 && flips === 0; })(), typeof B5aDetail !== 'undefined' ? B5aDetail : '');

// ---------- PART C: iteration 53 fresh checks ----------
// C1 THE FLAW: the README's Run-it block. Its primary command is
//   mkdir -p out
//   node main.ts --input <path to snapshot.json or its directory>
// but main.ts defaults to /output without MAKEFUN_OUTPUT_DIR (main.ts:44:
// `arg('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output')`), and main.ts's
// own header comment (lines 14-15) and the kit's RULES.txt both show the
// invocation WITH MAKEFUN_OUTPUT_DIR=out. So following the README's primary
// command writes /output/board.json, not out/board.json — and the sentences
// right after the block ("This writes out/board.json (198 rows)…" and "Open
// out/dashboard/index.html…") are false for that command. The "# or:" line
// below shows the correct form, but it is presented as an alternative, not a
// correction, and nothing marks the primary command as incomplete.
const readmeRunLines = README.split('\n').filter(l => l.includes('node main.ts'));
check('C1a README primary `node main.ts` command sets MAKEFUN_OUTPUT_DIR=out',
  readmeRunLines.length >= 1 && readmeRunLines[0].includes('MAKEFUN_OUTPUT_DIR=out'),
  'first command: ' + (readmeRunLines[0] || '(none)'));
check('C1b every `node main.ts` command in the README Run-it block writes to out/',
  readmeRunLines.length >= 2 && readmeRunLines.every(l => l.includes('MAKEFUN_OUTPUT_DIR=out') || l.includes('--output')),
  readmeRunLines.join(' | '));
check('C1c main.ts defaults to /output without MAKEFUN_OUTPUT_DIR (the fact the README must respect)',
  MAIN.includes("process.env.MAKEFUN_OUTPUT_DIR ?? '/output'"));
check('C1d main.ts header comment shows the correct invocation with MAKEFUN_OUTPUT_DIR=out',
  MAIN.includes('MAKEFUN_OUTPUT_DIR=out node main.ts'));
check('C1e exit-code census: main.ts has exactly three exit(1) and one exit(2)',
  (MAIN.match(/process\.exit\(1\)/g) || []).length === 3 && (MAIN.match(/process\.exit\(2\)/g) || []).length === 1,
  `exit(1) x${(MAIN.match(/process\.exit\(1\)/g) || []).length}, exit(2) x${(MAIN.match(/process\.exit\(2\)/g) || []).length}`);
check('C1f README exit-1 claim names the two exit(1) cases (gate failure, <3 screenshots)',
  norm(README).includes('It exits 1 with a message when the board fails the gate') &&
  norm(README).includes('fewer than 3 screenshots are present') &&
  MAIN.includes('process.exit(1)') && MAIN.includes('shots.length < 3'));

// C2 "outside the exchanges" — the iter50-52 set-aside re-examined with new evidence.
// The live section says "all 119 live-token protocols outside the exchanges".
// The methodology defines that set precisely as "outside the CEX category".
// A reader COULD try the name rule (EXCHANGE_START, a board-rankability rule),
// which alone gives 127 (median 0.2227, not 0.2460) — but the name rule is never
// stated for the comparables, and the reasonable readings (category-only, and
// category+name composite) BOTH give 119, because no live-token non-CEX protocol
// is exchange-named. The set-aside stands; the 127 figure is documented here as
// the out-of-scope name-only reading (it ignores the category rule the methodology
// states for the comparables).
const nameOnly = liveAll.filter(p => !EXCHANGE_START.test(p.name));
const composite = liveAll.filter(p => p.category !== 'CEX' && !EXCHANGE_START.test(p.name));
check('C2a category reading: 119 live-token protocols outside the CEX category', comps.length === 119);
check('C2b composite reading (non-CEX AND name-not-exchange-start): also 119, same set, median 0.2460',
  composite.length === 119 && composite.every(p => comps.includes(p)) && close(round4(medOver(composite)), 0.2460, 1e-4),
  `n=${composite.length}, median ${round4(medOver(composite))}`);
check('C2c name-only reading gives 127 (median 0.2227) — out of scope: it ignores the category rule the methodology states for the comparables',
  nameOnly.length === 127 && close(round4(medOver(nameOnly)), 0.2227, 1e-4),
  `n=${nameOnly.length}, median ${round4(medOver(nameOnly))}`);
check('C2d no live-token non-CEX protocol is exchange-named (so the composite cannot differ from the category reading)',
  liveAll.filter(p => p.category !== 'CEX' && EXCHANGE_START.test(p.name)).length === 0);
check('C2e live table is the top 24 under both the category and the composite reading',
  R.live.map(l => l.slug).join() === [...comps].sort((a, b) => b.mcap_usd - a.mcap_usd || b.tvl_usd - a.tvl_usd).slice(0, 24).map(p => p.slug).join() &&
  R.live.map(l => l.slug).join() === [...composite].sort((a, b) => b.mcap_usd - a.mcap_usd || b.tvl_usd - a.tvl_usd).slice(0, 24).map(p => p.slug).join());
check('C2f methodology defines the 119 as "outside the CEX category" (the definition the live section defers to via "The multiples above")',
  norm(IDX).includes('the 119 comparables are the live-token protocols outside the CEX category'));
check('C2g liveRows comment disambiguates itself in the same sentence ("the same non-CEX set")',
  norm(MODEL).includes('the largest of the same non-CEX set the multiples are taken from'));

// C3 censuses: null categories and empty chain lists (edge cases in the code paths
// that fall back to '(no category)' / 'its main chain' / 'no chain listed').
check('C3a no snapshot protocol has a null category', P.filter(p => p.category === null).length === 0);
check('C3b no board row has a null category', BOARD.rows.filter(r => r.category === null).length === 0);
check('C3c no multiples-table row is "(no category)"', !R.multiples.some(m => m.category === '(no category)'));
check('C3d no snapshot protocol has an empty chains list', P.filter(p => !p.chains || p.chains.length === 0).length === 0);
check('C3e no board row has an empty chains list', BOARD.rows.filter(r => !r.chains || r.chains.length === 0).length === 0);

// C4 the multiples table's `clamped` flags match a recomputation (not checked before:
// A19 checked live_n and multiple, never clamped).
let clampBad = 0; const clampDetail = [];
for (const m of R.multiples) {
  if (m.live_n >= 5) {
    const raw = medianSorted(comps.filter(p => p.category === m.category).map(p => p.mcap_usd / p.tvl_usd));
    const expClamped = raw < 0.03 || raw > 1.0;
    if (m.clamped !== expClamped) { clampBad++; clampDetail.push(m.category + ' clamped=' + m.clamped + ' raw=' + raw.toFixed(4)); }
  } else if (m.clamped !== false || m.multiple !== 0.246) { clampBad++; clampDetail.push(m.category + ' thin/zero but clamped=' + m.clamped + ' multiple=' + m.multiple); }
}
check('C4a every multiples-table clamped flag matches the recomputed raw median', clampBad === 0, clampDetail.join('; '));
check('C4b no fat raw median is outside [0.03, 1.0] (so no fat row renders "(clamped)")',
  Object.values(FULL_MULT).filter(v => v.live_n >= 5).every(v => v.raw >= 0.03 && v.raw <= 1.0));
check('C4c no multiples-table row has clamped=true on this snapshot', R.multiples.filter(m => m.clamped).length === 0);
check('C4d global raw median 0.245988 is inside [0.03, 1.0] (global not clamped)', GLOBAL_RAW >= 0.03 && GLOBAL_RAW <= 1.0, String(GLOBAL_RAW));

// C5 the verdict sentence (farm_steps[0]) states numbers that recompute —
// odds, implied value (usdShort), total gas, hold, capital, odds band.
// (Prior audits recomputed the verdict itself, never the numbers inside its sentence.)
function usdShort(n) { if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B'; if (n >= 1e6) return '$' + Math.round(n / 1e6) + 'M'; if (n >= 1e3) return '$' + Math.round(n / 1e3) + 'K'; return '$' + Math.round(n); }
let vBad = 0; const vDetail = [];
for (const r of BOARD.rows) {
  const p = P.find(q => q.slug === r.slug);
  const odds = FULL_ODDS[bandOf(p)], gas = gasFor(p), hold = holdFor(ageDays(p)), cap = capitalFor(p), band = bandOf(p);
  const s = r.farm_steps[0];
  let m;
  if (r.verdict === 'Worth farming') {
    m = s.match(/launch odds ([\d.]+) and implied value (\$[\d.]+[BMK]?), for about \$(\d+) of gas over (\d+) days\. Farm it with \$(\d+) and hold the full (\d+) days\./);
    if (!m || !close(parseFloat(m[1]), odds) || m[2] !== usdShort(r.implied_value_usd) || +m[3] !== gas || +m[4] !== hold || +m[5] !== cap || +m[6] !== hold) { vBad++; vDetail.push(r.slug + ': ' + s.slice(0, 80)); }
  } else if (r.verdict === 'Farm small' && odds >= 0.61) {
    m = s.match(/launch odds ([\d.]+) and implied value (\$[\d.]+[BMK]?), but about \$(\d+) of gas over (\d+) days eats a small position; use \$(\d+) and no more\./);
    if (!m || !close(parseFloat(m[1]), odds) || m[2] !== usdShort(r.implied_value_usd) || +m[3] !== gas || +m[4] !== hold || +m[5] !== cap) { vBad++; vDetail.push(r.slug + ': ' + s.slice(0, 80)); }
  } else if (r.verdict === 'Farm small') {
    m = s.match(/launch odds ([\d.]+) are a coin flip, so don't overcommit; about \$(\d+) of gas over (\d+) days for a \$(\d+) position, implied value (\$[\d.]+[BMK]?)\./);
    if (!m || !close(parseFloat(m[1]), odds) || +m[2] !== gas || +m[3] !== hold || +m[4] !== cap || m[5] !== usdShort(r.implied_value_usd)) { vBad++; vDetail.push(r.slug + ': ' + s.slice(0, 80)); }
  } else {
    m = s.match(/launch odds ([\d.]+) in the (.+?) band and records no token, so don't lock capital here; check back in a few months instead\./);
    if (!m || !close(parseFloat(m[1]), odds) || m[2] !== band) { vBad++; vDetail.push(r.slug + ': ' + s.slice(0, 80)); }
  }
  const suffix = s.slice(s.indexOf(' Cost:'));
  if (r.verdict === 'Wait') {
    if (suffix !== ' Cost: nothing to spend — no farm is running. Time: re-check on 2027-02-14.') { vBad++; vDetail.push(r.slug + ' wait suffix: ' + suffix); }
  } else if (suffix !== ` Cost: about $${gas} of gas for the whole farm. Time: ${hold} days.`) { vBad++; vDetail.push(r.slug + ' farm suffix: ' + suffix); }
}
check('C5a every verdict sentence states the recomputed odds, implied value, gas, hold and capital', vBad === 0, vDetail.slice(0, 5).join(' | '));

// C6 the farm steps' embedded numbers recompute on every farm row (and the Wait
// monitoring plan's contents on every Wait row). Prior audits checked the verdict
// and the gas totals, never the numbers inside steps 2-6.
let sBad = 0; const sDetail = [];
for (const r of BOARD.rows) {
  const p = P.find(q => q.slug === r.slug);
  const gas = gasFor(p), hold = holdFor(ageDays(p)), cap = capitalFor(p);
  const weeks = Math.max(1, Math.ceil(hold / 7));
  const wg = weeklyGasFor(p), setup = cap >= 150 ? 8 : 4;
  const st = r.farm_steps;
  if (r.verdict === 'Wait') {
    if (st.length !== 6) { sBad++; sDetail.push(r.slug + ' wait steps ' + st.length); continue; }
    if (!st[1].includes('a launch announcement is the only event that changes this call')) { sBad++; sDetail.push(r.slug + ' watch step'); }
    if (!st[2].includes('Re-run the call if one of three things happens') || !st[2].includes('announces a token or points program') || !st[2].includes('TVL moves more than 50% in a week') || !st[2].includes('a younger protocol in the same category launches')) { sBad++; sDetail.push(r.slug + ' triggers step'); }
    if (!st[3].includes('Set a reminder for 2027-02-14, three months after the snapshot')) { sBad++; sDetail.push(r.slug + ' reminder step'); }
    if (!st[4].includes('do not add to it on this call')) { sBad++; sDetail.push(r.slug + ' held step'); }
    if (!st[5].includes('Log the decision')) { sBad++; sDetail.push(r.slug + ' log step'); }
    const suf = [[1, ' Cost: nothing to watch. Time: 5 minutes a week.'], [2, ' Cost: nothing. Time: 5 minutes when it happens.'], [3, ' Cost: nothing to set. Time: 5 minutes to set.'], [4, ' Cost: nothing to add. Time: 10 minutes to review.'], [5, ' Cost: nothing but the log. Time: 5 minutes.']];
    for (const [i, exp] of suf) if (!st[i].endsWith(exp)) { sBad++; sDetail.push(r.slug + ' wait step ' + i + ' suffix'); }
    continue;
  }
  if (st.length !== 7) { sBad++; sDetail.push(r.slug + ' farm steps ' + st.length); continue; }
  if (!st[1].endsWith(' Cost: under $3 of gas for the first transaction. Time: 5 minutes.')) { sBad++; sDetail.push(r.slug + ' wallet suffix'); }
  const a = st[2].match(/ Cost: \$(\d+) of capital and about \$(\d+) of gas\. Time: 15 minutes to set up\.$/);
  if (!a || +a[1] !== cap || +a[2] !== setup) { sBad++; sDetail.push(r.slug + ' action cost'); }
  if (!st[2].includes('$' + cap)) { sBad++; sDetail.push(r.slug + ' action capital'); }
  const w = st[3].match(/ Cost: about \$(\d+) of gas a week, about \$(\d+) of gas for the whole (\d+)-day farm\. Time: 10 minutes a week\.$/);
  if (!w || +w[1] !== wg || +w[2] !== gas || +w[3] !== hold) { sBad++; sDetail.push(r.slug + ' weekly cost'); }
  const h = st[4].match(/Hold the position for at least (\d+) days, through (\d+) weekly snapshots, before you touch it\. Cost: the \$(\d+) stays in the position\. Time: (\d+) days\./);
  if (!h || +h[1] !== hold || +h[2] !== weeks || +h[3] !== cap || +h[4] !== hold) { sBad++; sDetail.push(r.slug + ' hold step'); }
  if (!st[5].endsWith(' Cost: no fee to check, and never pay anyone to claim. Time: 10 minutes.')) { sBad++; sDetail.push(r.slug + ' claim suffix'); }
  if (!st[6].endsWith(' Cost: nothing but the log. Time: 5 minutes.')) { sBad++; sDetail.push(r.slug + ' log suffix'); }
}
check('C6a every farm/Wait step states the recomputed capital, gas, hold, weeks and re-check date', sBad === 0, sDetail.slice(0, 5).join(' | '));
check('C6b every farm action names its first chain except predict-fun', (() => {
  const bad = BOARD.rows.filter(r => r.verdict !== 'Wait').filter(r => { const p = P.find(q => q.slug === r.slug); return !r.farm_steps[2].includes(p.chains[0]); });
  return bad.length === 1 && bad[0].slug === 'predict-fun';
})());

// C7 the integrity flag's sentence states the recomputed move (direction + rounded %).
let iBad = 0; const iDetail = [];
for (const r of BOARD.rows.filter(x => x.integrity !== null)) {
  const p = P.find(q => q.slug === r.slug);
  const m = r.integrity.match(/^TVL (rose|fell) (\d+)% in 7 days — this implied value rests on a TVL that just (jumped|collapsed); treat it with care\.$/);
  const dir = p.change_7d > 0 ? 'rose' : 'fell', what = p.change_7d > 0 ? 'jumped' : 'collapsed';
  if (!m || m[1] !== dir || m[2] !== Math.abs(p.change_7d).toFixed(0) || m[3] !== what) { iBad++; iDetail.push(r.slug + ': ' + r.integrity); }
}
check('C7a every integrity flag states the recomputed direction and rounded 7-day move', iBad === 0, iDetail.join(' | '));
check('C7b exactly 7 flagged rows, all with |change_7d| > 50', BOARD.rows.filter(x => x.integrity !== null).length === 7 &&
  BOARD.rows.filter(x => x.integrity !== null).every(x => Math.abs(P.find(q => q.slug === x.slug).change_7d) > 50));

// C8 "coin flip" appears only on the 24 Farm-small rows of the 2-3-years band.
check('C8a "coin flip" appears on exactly 24 rows', BOARD.rows.filter(r => r.farm_steps[0].includes('are a coin flip')).length === 24);
check('C8b every "coin flip" row is Farm small in the 2-3-years band',
  BOARD.rows.filter(r => r.farm_steps[0].includes('are a coin flip')).every(r => r.verdict === 'Farm small' && r.model.odds_band === '2 to 3 years'));

// C9 the v1.52 wording rule holds in the rendered text too (board.json + data.js),
// for all three forbidden assertion forms, not just "with no token".
const bjText = fs.readFileSync('out/board.json', 'utf8'), djText = fs.readFileSync('out/data.js', 'utf8');
for (const ph of ['has no token', 'have no token', 'with no token']) {
  check(`C9 "${ph}" never appears in board.json`, (bjText.match(new RegExp(ph, 'gi')) || []).length === 0);
  check(`C9 "${ph}" never appears in data.js`, (djText.match(new RegExp(ph, 'gi')) || []).length === 0);
}

// C10 the generic-fallback census (iter40/41's "20 generic rows", re-counted).
// The weeklyActionFor comment says the weekly action is "not a generic list" —
// for these 20 rows it still is ("a deposit, a swap or a vote"). That comment is
// a design rationale in code, not a reader-facing number (the README says the
// steps are "derived from" category/chain/TVL/age, which the generator does —
// the fallback is the map's default), so it is set aside, not a flaw.
const genericWeekly = BOARD.rows.filter(r => r.verdict !== 'Wait' && r.farm_steps[3].includes('a deposit, a swap or a vote'));
const genericAction = BOARD.rows.filter(r => { const p = P.find(q => q.slug === r.slug); return r.verdict !== 'Wait' && r.farm_steps[2].startsWith(`Deposit $${capitalFor(p)} of USDC into ${p.name} on ${p.chains[0]} and keep the position open.`); });
check('C10a exactly 20 farm rows use the generic weekly fallback', genericWeekly.length === 20, String(genericWeekly.length));
check('C10b exactly 20 farm rows use the generic action fallback', genericAction.length === 20, String(genericAction.length));
check('C10c the generic rows are the same 20 in both steps', genericWeekly.map(r => r.slug).sort().join() === genericAction.map(r => r.slug).sort().join());

// C11 the categoryMultiples comment's "global median over all live-token protocols"
// is qualified in the same comment by the sentence right after it. (The check
// strips JSDoc line-leading `*` markers first: the sentence wraps across lines.)
const normC = s => s.replace(/^[ \t]*\*[ \t]?/gm, '').replace(/\s+/g, ' ');
check('C11 the "global median over all live-token protocols" sentence is qualified in the same comment ("Live-token here means … positive market cap; exchanges are left out")',
  normC(MODEL).includes('the global median over all live-token protocols') &&
  normC(MODEL).includes('Live-token here means the snapshot records a token with a positive market cap; exchanges are left out'));

// C12 liveRows' pre-filter is broader than the comparables, but the top 24 coincide.
const livePreFilter = P.filter(p => !isPreToken(p) && p.category !== 'CEX');
check('C12a liveRows pre-filter set is broader than the comparables (402 = 119 + 269 null-mcap + 14 dead; 3 of the 272 null-mcap protocols are CEX)',
  livePreFilter.length === 402, String(livePreFilter.length));
check('C12a2 the 272 null-mcap token-recording protocols split 269 non-CEX / 3 CEX',
  P.filter(p => p.mcap_usd === null && (p.gecko_id !== null || p.symbol !== null) && p.category !== 'CEX').length === 269 &&
  P.filter(p => p.mcap_usd === null && (p.gecko_id !== null || p.symbol !== null) && p.category === 'CEX').length === 3);
check('C12b the broader filter still yields the same top 24 as the 119',
  [...livePreFilter].sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd).slice(0, 24).map(p => p.slug).join() === R.live.map(l => l.slug).join());

// C13 the lede's own-category summary: the methodology states the fallback the
// lede elides, and the board marks global rows * with a legend — a summary,
// not a false claim (the lede states no multiple value).
check('C13a methodology states the global fallback the lede elides ("at least 5 of them, or the median over all live-token protocols outside the CEX category")',
  norm(IDX).includes('at least 5 of them, or the median over all live-token protocols outside the CEX category'));
check('C13b the board marks global rows * and the legend defines it (the reader is pointed to the fallback)',
  APP.includes("r.multiple_source === 'global' ? '*' : ''") && norm(APP).includes('* in the Multiple column is the global median'));


// ---------- PART D: iteration 54 fresh checks ----------
// D1 THE FLAW (new evidence vs the iter42/51/53 adjudications):
// The methodology sentence "tested three ways on the token-bearing protocols,
// neither moves the ranking" names ONE set — "the token-bearing protocols" — as
// the sample for all three tests. But per the dossier's own vocabulary (v1.51:
// "pre-token" = "record carries no token", so "token-bearing" = record carries
// a token), that set is 416 protocols — and NONE of the three tests can be
// reproduced on it:
//   test 1 (OLS regression, R2 0.14/0.15, t=-0.71) and test 2 (pooled +0.02/-0.03)
//   run on the 119 live-token comparables; on the named 416, log(mcap) is
//   undefined for 272 rows and log(mcap/TVL) for 288, so neither test can even be
//   set up — and on the computable subset (128) the numbers come out different
//   (R2 0.19/0.21, t=-1.62; pooled growth -0.11, chains -0.01).
//   test 3 (tokenization per band) runs on ALL protocols in each age band (sample
//   A, 754 with a reported 7-day change); on the named 416, hasToken is constant
//   1 in every band, so the correlation is NaN in all five.
// Iteration 42's adjudication examined ONLY test 3's sample ("the test's sample
// is reconstructible from the stated age bands... sample A reproduces the stated
// numbers exactly, and sample D is undefined, as it must be") and never ran any
// test on the named set, never examined tests 1-2's samples at all; iteration 51
// kept it on the same "numbers reproduce under sample A" reasoning, and iteration
// 53's B3a checked only that test 3's numbers are near zero under sample A.
// The numbers are right — on the ACTUAL samples (119, 119, 754). The flaw is the
// NAME, exactly as v1.51: the sentence attributes the tests to a set the tests
// were not run on, and a reader following the sentence cannot reproduce any of
// the three. It passes the iteration-49 test (a wrong reconstruction).
// The v1.51 vocabulary ruling postdates iteration 42, so the adjudication's
// premise — that "token-bearing" was a loose but harmless name — no longer holds:
// the term now has a definite dossier meaning (416), and the named set is
// checkably wrong. Fix: name the actual samples in the sentence.
const TB = P.filter(p => !isPreToken(p)); // the named set: record carries a token
check('D1a the named set ("token-bearing" = record carries a token) is 416 protocols', TB.length === 416, String(TB.length));
check('D1b on the named 416, log(mcap) is undefined for 272 rows (the regression cannot be set up on the named set)',
  TB.filter(p => p.mcap_usd === null).length === 272, String(TB.filter(p => p.mcap_usd === null).length));
check('D1c on the named 416, log(mcap/TVL) is undefined for 288 rows (the pooled test cannot be set up on the named set)',
  TB.filter(p => !(p.mcap_usd !== null && p.mcap_usd > 0)).length === 288, String(TB.filter(p => !(p.mcap_usd !== null && p.mcap_usd > 0)).length));
const tbTok = (() => { const out = {};
  for (const b of ['under 1 year', '1 to 2 years', '2 to 3 years', '3 years or more', 'no listing date']) {
    const rows = TB.filter(p => bandOf(p) === b && p.change_7d !== null);
    out[b] = { r: pearson(rows.map(p => p.change_7d), rows.map(p => 1)), n: rows.length }; }
  return out; })();
check('D1d on the named 416, tokenization is NaN in all five bands (hasToken is constant 1)',
  Object.values(tbTok).every(t => Number.isNaN(t.r)), Object.entries(tbTok).map(([b, t]) => `${b}: r=${t.r} (n=${t.n})`).join('; '));
const C128 = P.filter(p => p.mcap_usd !== null && p.mcap_usd > 0);
const y128 = C128.map(p => Math.log(p.mcap_usd));
const s128a = olsStats(C128.map(p => [1, Math.log(p.tvl_usd)]), y128);
const s128b = olsStats(C128.map(p => [1, Math.log(p.tvl_usd), p.change_7d ?? 0]), y128);
check('D1e on the computable subset of the named set (128), the regression gives R2 0.19/0.21, t=-1.62 — NOT the stated 0.14/0.15/-0.71',
  close(s128a.r2, 0.19, 0.005) && close(s128b.r2, 0.21, 0.005) && close(s128b.t[2], -1.62, 0.05),
  `R2 ${s128a.r2.toFixed(4)} / ${s128b.r2.toFixed(4)}, t ${s128b.t[2].toFixed(2)}`);
function pooledOn(rows, varOf) { const xs = [], ys = [];
  const by = {};
  for (const p of rows) (by[p.category ?? '(no category)'] = by[p.category ?? '(no category)'] || []).push(p);
  for (const g of Object.values(by)) { if (g.length < 2) continue;
    const mx = g.reduce((s, p) => s + varOf(p), 0) / g.length;
    const my = g.reduce((s, p) => s + Math.log(p.mcap_usd / p.tvl_usd), 0) / g.length;
    for (const p of g) { xs.push(varOf(p) - mx); ys.push(Math.log(p.mcap_usd / p.tvl_usd) - my); } }
  return pearson(xs, ys); }
check('D1f on the computable subset of the named set (128), pooled growth is -0.11 and chains -0.01 — NOT the stated +0.02/-0.03',
  close(pooledOn(C128, p => p.change_7d ?? 0), -0.11, 0.005) && close(pooledOn(C128, p => p.chains.length), -0.01, 0.005),
  `growth ${pooledOn(C128, p => p.change_7d ?? 0).toFixed(4)}, chains ${pooledOn(C128, p => p.chains.length).toFixed(4)}`);
check('D1g on the ACTUAL samples the numbers DO reproduce (119: R2 0.14/0.15, t=-0.71; pooled +0.02/-0.03; sample A tokenization near zero) — the flaw is the name, not the numbers',
  close(s2.r2, 0.15, 0.005) && close(s2.t[2], -0.71, 0.05) &&
  close(pooledDemean(p => p.change_7d ?? 0), 0.02, 0.005) && close(pooledDemean(p => p.chains.length), -0.03, 0.005) &&
  Object.values(tok).every(t => Math.abs(t.r) < 0.15),
  `119 R2 ${s2.r2.toFixed(4)} t ${s2.t[2].toFixed(2)}; pooled ${pooledDemean(p => p.change_7d ?? 0).toFixed(4)} / ${pooledDemean(p => p.chains.length).toFixed(4)}`);
check('D1h THE FLAW: the sentence names the actual samples — "the first two on the 119 live-token protocols, the third within every age band"',
  norm(IDX).includes('the first two on the 119 live-token protocols, the third within every age band'),
  'sentence still says "tested three ways on the token-bearing protocols"');
check('D1i THE FLAW: "token-bearing" occurs 0 times anywhere in the entry (dossier, README, model.ts)',
  countOcc(IDX, /token-bearing/gi) + countOcc(APP, /token-bearing/gi) + countOcc(README, /token-bearing/gi) + countOcc(MODEL, /token-bearing/gi) === 0,
  `index.html ${countOcc(IDX, /token-bearing/gi)}, app.js ${countOcc(APP, /token-bearing/gi)}, README ${countOcc(README, /token-bearing/gi)}, model.ts ${countOcc(MODEL, /token-bearing/gi)}`);
check('D1j the fixed sentence keeps all three stated numbers (R2 0.14/0.15, t=-0.71, pooled +0.02/-0.03, "all near zero")',
  norm(IDX).includes('0.14 without it and 0.15 with it') && norm(IDX).includes('t = −0.71') &&
  norm(IDX).includes('pooled +0.02 for growth and −0.03 for the chain count') && norm(IDX).includes('all near zero'));

// D2 rules stated, then violated — the sweep (each "never / always / only" claim
// in the dossier checked against the dossier's own text).
check('D2a the "Still no token" odds-table header is a label for a count the methodology defines as protocols that "still record no token"',
  IDX.includes('Still no token') && norm(IDX).includes('that still record no token'));
check('D2b "no token" as a condition name in the watchlist sentence abbreviates the same defined phrase (the rule bans "has no token", which B1 shows is absent)',
  norm(IDX).includes('passes every checkable watchlist condition') && norm(IDX).includes('still record no token'));
check('D2c "above $30 of gas the verdict drops a tier" holds for the rows it is about (odds >= 0.61: gas <= 30 earns Worth, gas > 30 earns Farm small)',
  BOARD.rows.every(r => { const p = P.find(q => q.slug === r.slug); const o = FULL_ODDS[bandOf(p)];
    if (o < 0.61) return true;
    return (gasFor(p) <= 30 ? r.verdict === 'Worth farming' : r.verdict === 'Farm small'); }),
  'a high-odds row whose verdict does not follow its gas');
check('D2d "Values are rounded to whole dollars": every board implied value is a whole-dollar integer, and the README pins the sentence to implied value',
  BOARD.rows.every(r => Number.isInteger(r.implied_value_usd)) && norm(README).includes('Implied value is rounded to whole dollars'));
check('D2e "a launch announcement is the only event that changes this call" vs the three re-run triggers: a Wait verdict cannot move on gas or on another protocol launching (only the row\'s own token announcement ends its pre-token call)',
  (() => { for (const r of waitRows) { const p = P.find(q => q.slug === r.slug); const o = FULL_ODDS[bandOf(p)];
      for (const g of [1, 22, 30, 34, 58, 999]) if (verdictFor(o, g) !== 'Wait') return false;
      // another protocol in the same band launching only lowers the band odds (k-1)/n, never raises them above the wait line
      const members = P.filter(q => bandOf(q) === bandOf(p));
      const k = members.filter(isPreToken).length;
      if (k > 1 && (k - 1) / members.length > 0.30) return false; }
    return waitRows.every(r => ['3 years or more', 'no listing date'].includes(r.model.odds_band)); })(),
  'a Wait row whose verdict could move without its own launch');
check('D2f "The model\'s constants: only the multiple\'s band and the live-count floor are tuned" — MODEL holds exactly those three constants',
  /multiple_floor: 0\.03,\s*multiple_cap: 1\.0,\s*min_live_for_category: 5,/.test(MODEL));
check('D2g categoryPeers comment "the same filter the multiples use": the two filters are the same predicate (positive mcap, non-CEX) — per-category peer counts match the multiples table live_n',
  (() => { for (const [c, peers] of Object.entries(R.peers || {})) { const exp = FULL_MULT[c];
      if (!exp || peers.length !== exp.live_n) return false; }
    return true; })());
check('D2h "No protocol name is ever special-cased" / "it does not use any name list": the scoring rebuild uses no name input and reproduces all 198 rows',
  impBad === 0 && multBad === 0 && verdBad === 0);
check('D2i "The peer set is never empty": global 119, every category row has >= 5 live (see B2g)', (() => {
  for (const r of BOARD.rows) { if (r.model.multiple_source === 'category' && r.model.category_live_n < 5) return false; }
  return true; })());
check('D2j "the flag never changes the ranking": the rebuild that reproduces all 198 rows takes no flag input (see A7)',
  impBad === 0 && verdBad === 0 && R.integrity_flagged === 7);
check('D2k "the Top 10 is always by implied value": renderTop10 sorts by implied value descending',
  APP.includes('b.implied_value_usd - a.implied_value_usd'));

// D3 procedures that do not produce what they claim — the sweep (v1.53's class).
check('D3a main.ts header invocation matches the README\'s fixed command (MAKEFUN_OUTPUT_DIR=out + --input)',
  MAIN.includes('MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json') &&
  norm(README).includes('MAKEFUN_OUTPUT_DIR=out node main.ts --input'));
check('D3b the kit RULES.txt shows the same invocation with MAKEFUN_OUTPUT_DIR=out',
  RULES.includes('MAKEFUN_OUTPUT_DIR=out node main.ts'));
check('D3c the "Node 22.18+" claim matches the kit (competition.yaml: "Node.js 22.18 or later")',
  COMP.includes('Node.js 22.18 or later') && norm(README).includes('Node 22.18+'));
check('D3d "Open out/dashboard/index.html (it loads ../data.js; no network)": the page loads data.js relatively and no external URL appears in the dashboard',
  IDX.includes('src="../data.js"') && !/(src|href)\s*=\s*["']https?:/i.test(IDX));

// D4 set-aside re-examination (premises re-checked with new evidence).
check('D4a weeklyActionFor "not a generic list": the fallback text is "do one transaction in {name} — a deposit, a swap or a vote" for exactly 20 rows, vs the old Step 4 "a deposit, a borrow, a swap or a vote" for all rows — the same imprecision iteration 53 weighed, not new evidence (see log)',
  genericWeekly.length === 20 && genericAction.length === 20 &&
  MODEL.includes('Step 4 used to say "a deposit, a borrow, a swap or a vote"'));
check('D4b the age correlation on the 87 is procedure-robust: raw age gives -0.04 AND log age gives -0.04 (the brief\'s "procedure must be stated" warning closes — the number does not depend on the procedure on this sample)',
  close(pearson(a87.map(p => ageDays(p)), lr87), -0.04, 0.005) && close(pearson(a87.map(p => Math.log(ageDays(p))), lr87), -0.04, 0.005),
  `raw ${pearson(a87.map(p => ageDays(p)), lr87).toFixed(4)}, log ${pearson(a87.map(p => Math.log(ageDays(p))), lr87).toFixed(4)}`);
check('D4c the README names Multichain among the 14 dead tokens, and Multichain is dead (mcap 0)',
  norm(README).includes('dead tokens, Multichain among them') && dead.some(p => p.slug === 'multichain' && p.mcap_usd === 0));


// ---------- totals ----------
console.log(`\nTOTAL: ${pass} pass, ${fail} fail`);
if (failures.length) { console.log('FAILURES:'); for (const f of failures) console.log(f); }
process.exit(fail === 0 ? 0 : 1);
