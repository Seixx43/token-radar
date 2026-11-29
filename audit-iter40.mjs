// Iteration 40 — independent full audit, from scratch, no import of lib/model.ts.
// Two independent procedures wherever possible. Node 22.
// Focus (per brief): every stated RANGE vs its exact bounds; every hardcoded
// list/rule in lib/model.ts tested by removal/replacement against the board.
import fs from 'node:fs';

const SNAP = '/home/hatch/workspace/makefun/token-radar-kit/token-radar-01-kit/input/snapshot.json';
const snap = JSON.parse(fs.readFileSync(SNAP, 'utf8'));
const boardJson = JSON.parse(fs.readFileSync('out/board.json', 'utf8'));
const rows = boardJson.rows;
// board.json nests the model fields under r.model; normalize once
for (const r of rows) {
  r.base_multiple = r.model.base_multiple;
  r.launch_odds = r.model.launch_odds;
  r.multiple_source = r.model.multiple_source;
  r.category_live_n = r.model.category_live_n;
  r.band = r.model.odds_band;
}
const R = JSON.parse(fs.readFileSync('out/data.js', 'utf8').trim().replace(/^window\.RADAR=/, '').replace(/;$/, ''));
const readme = fs.readFileSync('README.md', 'utf8');
const method = fs.readFileSync('dashboard/index.html', 'utf8');
const modelTs = fs.readFileSync('lib/model.ts', 'utf8');

let pass = 0, fail = 0;
const fails = [];
function check(name, ok, detail = '') {
  if (ok) { pass++; } else { fail++; fails.push(`${name} :: ${detail}`); console.log(`FAIL: ${name} :: ${detail}`); }
}
const eq = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol;
function medSort(xs) { const s = [...xs].sort((a, b) => a - b); const n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; }
function medQuick(xs) {
  const a = [...xs];
  function qs(arr, k) {
    if (arr.length === 1) return arr[0];
    const piv = arr[Math.floor(arr.length / 2)];
    const lo = arr.filter(x => x < piv), e2 = arr.filter(x => x === piv), hi = arr.filter(x => x > piv);
    if (k < lo.length) return qs(lo, k);
    if (k < lo.length + e2.length) return piv;
    return qs(hi, k - lo.length - e2.length);
  }
  const n = a.length;
  return n % 2 ? qs(a, (n - 1) / 2) : (qs(a, n / 2 - 1) + qs(a, n / 2)) / 2;
}
function pearson(xs, ys) {
  const n = xs.length, mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; syy += (ys[i] - my) ** 2; }
  return sxy / Math.sqrt(sxx * syy);
}
function pearson2(xs, ys) {
  const n = xs.length;
  let sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0;
  for (let i = 0; i < n; i++) { sx += xs[i]; sy += ys[i]; sxx += xs[i] * xs[i]; syy += ys[i] * ys[i]; sxy += xs[i] * ys[i]; }
  return (n * sxy - sx * sy) / Math.sqrt((n * sxx - sx * sx) * (n * syy - sy * sy));
}
function wilson(k, n) {
  const z = 1.959963984540054, p = k / n, d = 1 + z * z / n, c = p + z * z / (2 * n), m = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n));
  return [(c - m) / d, (c + m) / d];
}
function hashSlug(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
// Spearman two ways: Pearson over midranks, and the counting-ranks procedure.
function spearmanMidranks(a, b) {
  function ranks(xs) {
    const idx = xs.map((v, i) => [v, i]).sort((x, y) => x[0] - y[0]);
    const r = new Array(xs.length); let i = 0;
    while (i < idx.length) { let j = i; while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++; const m = (i + j) / 2 + 1; for (let k = i; k <= j; k++) r[idx[k][1]] = m; i = j + 1; }
    return r;
  }
  return pearson(ranks(a), ranks(b));
}
function spearmanCount(a, b) {
  // Spearman via the classic d^2 formula on ranks (no ties in our data: implied values unique)
  const n = a.length;
  const orderA = a.map((v, i) => [v, i]).sort((x, y) => x[0] - y[0]).map(([, i]) => i);
  const orderB = b.map((v, i) => [v, i]).sort((x, y) => x[0] - y[0]).map(([, i]) => i);
  const rankA = new Array(n), rankB = new Array(n);
  orderA.forEach((orig, r) => { rankA[orig] = r + 1; });
  orderB.forEach((orig, r) => { rankB[orig] = r + 1; });
  let d2 = 0; for (let i = 0; i < n; i++) d2 += (rankA[i] - rankB[i]) ** 2;
  return 1 - 6 * d2 / (n * (n * n - 1));
}

const isPre = p => p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
const P = snap.protocols;
const AS_OF = new Date(snap.as_of + 'T00:00:00Z');
function ageDays(p) { if (!p.listed_at) return null; return Math.floor((AS_OF - new Date(p.listed_at + 'T00:00:00Z')) / 86400000); }
function bandOf(age) { if (age === null) return 'no listing date'; if (age <= 364) return 'under 1 year'; if (age <= 729) return '1 to 2 years'; if (age <= 1094) return '2 to 3 years'; return '3 years or more'; }
const round4 = n => Math.round(n * 1e4) / 1e4;

// ---------- 1. snapshot ----------
check('snapshot 758 protocols', P.length === 758, `${P.length}`);
check('watchlist 40', snap.watchlist.length === 40);
check('10 fields each', P.every(p => Object.keys(p).length === 10));
check('no duplicate slugs', new Set(P.map(p => p.slug)).size === 758);
check('no null category', P.every(p => p.category !== null));

// ---------- 2. band odds ----------
const bands = {};
for (const p of P) { const b = bandOf(ageDays(p)); bands[b] = bands[b] || { n: 0, no: 0 }; bands[b].n++; if (isPre(p)) bands[b].no++; }
const expBands = { 'under 1 year': [160, 108, 0.675], '1 to 2 years': [183, 113, 0.6175], '2 to 3 years': [139, 63, 0.4532], '3 years or more': [163, 34, 0.2086], 'no listing date': [113, 24, 0.2124] };
for (const [b, [n, no, o]] of Object.entries(expBands)) {
  check(`band ${b} counts`, bands[b].n === n && bands[b].no === no, `${bands[b].n}/${bands[b].no}`);
  check(`band ${b} odds exact`, eq(round4(bands[b].no / bands[b].n), o), `${bands[b].no / bands[b].n}`);
}
const z2 = (k1, n1, k2, n2) => { // two-proportion z, pooled and unpooled
  const p1 = k1 / n1, p2 = k2 / n2, pp = (k1 + k2) / (n1 + n2);
  const zp = (p1 - p2) / Math.sqrt(pp * (1 - pp) * (1 / n1 + 1 / n2));
  const zu = (p1 - p2) / Math.sqrt(p1 * (1 - p1) / n1 + p2 * (1 - p2) / n2);
  return [zp, zu];
};
{
  const [zp, zu] = z2(34, 163, 24, 113);
  check('bottom bands z ~ -0.08 (pooled)', Math.abs(zp + 0.076) < 0.01, `${zp}`);
  check('bottom bands z ~ -0.08 (unpooled)', Math.abs(zu + 0.076) < 0.01, `${zu}`);
  const w1 = wilson(34, 163), w2 = wilson(24, 113);
  check('Wilson 3y+ (0.15-0.28)', w1[0] > 0.14 && w1[0] < 0.16 && w1[1] > 0.27 && w1[1] < 0.29, w1.map(x => x.toFixed(3)).join(','));
  check('Wilson no-date (0.15-0.30)', w2[0] > 0.14 && w2[0] < 0.16 && w2[1] > 0.29 && w2[1] < 0.31, w2.map(x => x.toFixed(3)).join(','));
  check('79% of 3y+ have token', Math.abs(129 / 163 - 0.79) < 0.005, `${(129 / 163).toFixed(4)}`);
  const [zcf] = z2(24, 113, 63, 139);
  check('no-date vs coin-flip z ~ -4.0', Math.abs(zcf + 4.0) < 0.1, `${zcf}`);
}

// ---------- 3. comparables + medians ----------
const live = P.filter(p => p.mcap_usd !== null && p.mcap_usd > 0 && p.category !== 'CEX');
check('comparables 119', live.length === 119, `${live.length}`);
const ratios = live.map(p => p.mcap_usd / p.tvl_usd);
check('global median 0.2460 (sort)', eq(round4(medSort(ratios)), 0.2460), `${medSort(ratios)}`);
check('global median 0.2460 (quickselect)', eq(round4(medQuick(ratios)), 0.2460), `${medQuick(ratios)}`);
// counterfactuals — dead token = records a token AND a market cap figure of zero or less
// (a token record with NO mcap figure at all is the 272, not a dead token)
const deadNonCex = P.filter(p => !isPre(p) && p.mcap_usd !== null && p.mcap_usd <= 0 && p.category !== 'CEX');
const deadCex = P.filter(p => !isPre(p) && p.mcap_usd !== null && p.mcap_usd <= 0 && p.category === 'CEX');
check('dead non-CEX 14', deadNonCex.length === 14, `${deadNonCex.length}: ${deadNonCex.map(p => p.slug).join(',')}`);
check('dead CEX 2 (phemex, weex)', deadCex.length === 2 && deadCex.some(p => p.slug === 'phemex') && deadCex.some(p => p.slug === 'weex'), deadCex.map(p => p.slug).join(','));
const deadRatios = deadNonCex.filter(p => p.mcap_usd !== null && p.mcap_usd > 0).map(p => p.mcap_usd / p.tvl_usd);
check('counterfactual +14 dead = 0.1857', eq(round4(medSort([...ratios, ...P.filter(p => !isPre(p) && p.mcap_usd !== null && p.mcap_usd <= 0 && p.category !== 'CEX').map(p => p.mcap_usd / p.tvl_usd)])), 0.1857), '');
{
  // dead tokens have mcap <= 0, so their ratios are <= 0; median over 119+14 with 14 non-positive ratios
  const all14 = [...ratios, ...Array(14).fill(0)];
  check('counterfactual +14 zeros = 0.1857', eq(round4(medSort(all14)), 0.1857), `${medSort(all14)}`);
  const all16 = [...ratios, ...Array(16).fill(0)];
  check('counterfactual +16 zeros = 0.1725', eq(round4(medSort(all16)), 0.1725), `${medSort(all16)}`);
  const cex9 = P.filter(p => p.mcap_usd !== null && p.mcap_usd > 0 && p.category === 'CEX');
  check('9 CEX with positive mcap', cex9.length === 9, `${cex9.length}`);
  check('counterfactual +9 CEX = 0.2138', eq(round4(medSort([...ratios, ...cex9.map(p => p.mcap_usd / p.tvl_usd)])), 0.2138), '');
  const bridge = live.filter(p => p.category === 'Bridge').map(p => p.mcap_usd / p.tvl_usd);
  check('Bridge median 0.5567', eq(round4(medSort(bridge)), 0.5567), `${medSort(bridge)}`);
  const bridgeDead = deadNonCex.filter(p => p.category === 'Bridge').length;
  check('Bridge counterfactual 0.0884 (2 dead Bridge)', eq(round4(medSort([...bridge, 0, 0])), 0.0884) && bridgeDead === 2, `dead=${bridgeDead} med=${medSort([...bridge, 0, 0])}`);
  check('smallest live mcap $48,331', Math.min(...live.map(p => p.mcap_usd)) === 48331, `${Math.min(...live.map(p => p.mcap_usd))}`);
  const bt = live.filter(p => p.category === 'Basis Trading').map(p => p.mcap_usd / p.tvl_usd);
  check('Basis Trading max ratio 36.17', Math.abs(Math.max(...bt) - 36.17) < 0.01, `${Math.max(...bt)}`);
  check('Basis Trading median 0.6544', eq(round4(medSort(bt)), 0.6544), `${medSort(bt)}`);
  const noMcap = P.filter(p => !isPre(p) && p.mcap_usd === null);
  check('272 token-recorded but no mcap figure', noMcap.length === 272, `${noMcap.length}`);
}
// per-category medians + clamp audit: which fat categories have a clamped raw median?
const byCat = {};
for (const p of live) { (byCat[p.category] = byCat[p.category] || []).push(p.mcap_usd / p.tvl_usd); }
let clampedFat = [];
for (const [c, rs] of Object.entries(byCat)) {
  const raw = medSort(rs);
  if (rs.length >= 5 && (raw < 0.03 || raw > 1.0)) clampedFat.push(`${c}: n=${rs.length} raw=${raw.toFixed(4)}`);
}
check('no fat category median is clamped', clampedFat.length === 0, clampedFat.join('; '));
const fatCats = Object.entries(byCat).filter(([, rs]) => rs.length >= 5).map(([c]) => c);
check('8 fat categories', fatCats.length === 8, fatCats.join(','));

// ---------- 4. board rebuild (independent reimplementation) ----------
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const NOT_A_LAUNCH = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;
const EXCHANGE_START = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/;
function isRankable(p) {
  return isPre(p) && !NOT_A_LAUNCH.has(p.category ?? '') && !VERSIONED.test(p.name) && !WRAPPED_WORD.test(p.name) && !EXCHANGE_START.test(p.name);
}
function multipleFor(p) {
  const rs = byCat[p.category ?? '(no category)'];
  if (rs && rs.length >= 5) return { m: Math.min(1, Math.max(0.03, round4(medSort(rs)))), n: rs.length, src: 'category' };
  return { m: 0.2460, n: 119, src: 'global' };
}
function oddsFor(age) {
  if (age === null) return { o: 0.2124, band: 'no listing date' };
  if (age <= 364) return { o: 0.675, band: 'under 1 year' };
  if (age <= 729) return { o: 0.6175, band: '1 to 2 years' };
  if (age <= 1094) return { o: 0.4532, band: '2 to 3 years' };
  return { o: 0.2086, band: '3 years or more' };
}
const chosen = new Map();
for (const s of snap.watchlist) { const p = P.find(x => x.slug === s); if (p) chosen.set(s, p); }
for (const p of P) if (!chosen.has(p.slug) && isRankable(p)) chosen.set(p.slug, p);
const rebuilt = [...chosen.values()].map(p => {
  const age = ageDays(p);
  const { m, n, src } = multipleFor(p);
  const { o, band } = oddsFor(age);
  return { slug: p.slug, implied: Math.max(1, Math.round(p.tvl_usd * m * o)), m, n, src, o, band, age };
}).sort((a, b) => b.implied - a.implied || (a.slug < b.slug ? -1 : 1));
check('board 198 rows', rebuilt.length === 198 && rows.length === 198, `${rebuilt.length}/${rows.length}`);
let mism = 0;
for (let i = 0; i < 198; i++) {
  const r = rows[i], b = rebuilt[i];
  if (r.slug !== b.slug || r.implied_value_usd !== b.implied || r.base_multiple !== b.m || r.launch_odds !== b.o || r.multiple_source !== b.src) mism++;
}
check('board rebuild 0 mismatches', mism === 0, `${mism}`);
check('ranks 1..198 in order', rows.every((r, i) => r.rank === i + 1));
check('implied non-increasing', rows.every((r, i) => i === 0 || r.implied_value_usd <= rows[i - 1].implied_value_usd));
check('no two rows share implied value', new Set(rows.map(r => r.implied_value_usd)).size === 198);
const minRaw = Math.min(...rebuilt.map(b => { const p = P.find(x => x.slug === b.slug); return p.tvl_usd * b.m * b.o; }));
check('$1 floor never binds (min raw implied)', minRaw > 1, `${minRaw}`);
const verdicts = { 'Worth farming': 0, 'Farm small': 0, 'Wait': 0 };
for (const r of rows) verdicts[r.verdict]++;
check('verdicts 107/73/18', verdicts['Worth farming'] === 107 && verdicts['Farm small'] === 73 && verdicts['Wait'] === 18, JSON.stringify(verdicts));
check('top 10 rank 6-7 Bittensor/BitFi', rows[5].slug === 'bittensor-dtao' && rows[6].slug === 'bitfi-basis', `${rows[5].slug} ${rows[5].implied_value_usd} / ${rows[6].slug} ${rows[6].implied_value_usd}`);
check('top 10 values $86,907,188 / $86,853,263', rows[5].implied_value_usd === 86907188 && rows[6].implied_value_usd === 86853263, '');
check('Sentora implied $419M-ish, TVL $2.76B', rows[0].slug === 'sentora-curator' && Math.abs(rows[0].tvl_usd - 2757585593) < 1, `${rows[0].slug} tvl=${rows[0].tvl_usd}`);
check('122 of 198 rows use global median', rows.filter(r => r.multiple_source === 'global').length === 122);
check('0 rows use a clamped multiple (raw medians in band)', (() => {
  // a row uses a clamped multiple iff its category's raw median is outside [0.03,1.0]
  for (const r of rows) {
    if (r.multiple_source === 'category') { const raw = medSort(byCat[r.category]); if (raw < 0.03 || raw > 1.0) return false; }
  }
  return true;
})(), '');

// ---------- 5. reader arithmetic ----------
let worstGap = 0;
for (const r of rows) {
  const recomputed = Math.max(1, Math.round(r.tvl_usd * r.base_multiple * r.launch_odds));
  worstGap = Math.max(worstGap, Math.abs(recomputed - r.implied_value_usd));
}
check('reader arithmetic worst gap $0', worstGap === 0, `$${worstGap}`);

// ---------- 6. verdict rule + sweeps ----------
function capitalFor(p) { if (p.tvl_usd >= 5e9) return 250; if (p.tvl_usd >= 1e9) return 150; if (p.tvl_usd >= 1e8) return 100; return 50; }
function holdFor(age) { if (age === null) return 30; if (age < 180) return 60; if (age < 365) return 45; return 30; }
function weeklyGas(p) { const c = (p.chains[0] ?? '').toLowerCase(); if (c === 'ethereum') return 6; if (c === 'bitcoin' || c === 'solana' || c === 'tron') return 1; return 2; }
function verdictFor(odds, gas) { if (odds <= 0.30) return 'Wait'; if (odds >= 0.61 && gas <= 30) return 'Worth farming'; return 'Farm small'; }
let verdictMismatch = 0;
for (const r of rows) {
  const p = P.find(x => x.slug === r.slug);
  const age = r.age_days, hold = holdFor(age), weeks = Math.max(1, Math.ceil(hold / 7));
  const gas = weeklyGas(p) * weeks + (capitalFor(p) >= 150 ? 8 : 4);
  if (verdictFor(r.launch_odds, gas) !== r.verdict) verdictMismatch++;
}
check('stated verdict rule reproduces all 198', verdictMismatch === 0, `${verdictMismatch}`);
function sweepWorth(line) { let f = 0; for (const r of rows) { const p = P.find(x => x.slug === r.slug); const hold = holdFor(r.age_days), weeks = Math.max(1, Math.ceil(hold / 7)); const gas = weeklyGas(p) * weeks + (capitalFor(p) >= 150 ? 8 : 4); const v = r.launch_odds <= 0.30 ? 'Wait' : (r.launch_odds >= line && gas <= 30 ? 'Worth farming' : 'Farm small'); if (v !== r.verdict) f++; } return f; }
check('worth sweep 0.4532 flips 20', sweepWorth(0.4532) === 20, `${sweepWorth(0.4532)}`);
check('worth sweep 0.6175 flips 0', sweepWorth(0.6175) === 0, `${sweepWorth(0.6175)}`);
check('worth sweep 0.618 flips 53', sweepWorth(0.618) === 53, `${sweepWorth(0.618)}`);
check('worth sweep 0.62 flips 53', sweepWorth(0.62) === 53, `${sweepWorth(0.62)}`);
function sweepGas(line) { let f = 0; for (const r of rows) { const p = P.find(x => x.slug === r.slug); const hold = holdFor(r.age_days), weeks = Math.max(1, Math.ceil(hold / 7)); const gas = weeklyGas(p) * weeks + (capitalFor(p) >= 150 ? 8 : 4); const v = r.launch_odds <= 0.30 ? 'Wait' : (r.launch_odds >= 0.61 && gas <= line ? 'Worth farming' : 'Farm small'); if (v !== r.verdict) f++; } return f; }
check('gas sweep 21 flips 22', sweepGas(21) === 22, `${sweepGas(21)}`);
check('gas sweep 22 flips 0', sweepGas(22) === 0, `${sweepGas(22)}`);
check('gas sweep 34 flips 22', sweepGas(34) === 22, `${sweepGas(34)}`);
function sweepWait(line) { let f = 0; for (const r of rows) { const p = P.find(x => x.slug === r.slug); const hold = holdFor(r.age_days), weeks = Math.max(1, Math.ceil(hold / 7)); const gas = weeklyGas(p) * weeks + (capitalFor(p) >= 150 ? 8 : 4); const v = r.launch_odds <= line ? 'Wait' : (r.launch_odds >= 0.61 && gas <= 30 ? 'Worth farming' : 'Farm small'); if (v !== r.verdict) f++; } return f; }
check('wait sweep 0.2123 flips 7', sweepWait(0.2123) === 7, `${sweepWait(0.2123)}`);
check('wait sweep 0.2124 flips 0', sweepWait(0.2124) === 0, `${sweepWait(0.2124)}`);
check('wait sweep 0.45 flips 0', sweepWait(0.45) === 0, `${sweepWait(0.45)}`);
check('wait sweep 0.4532 flips 24', sweepWait(0.4532) === 24, `${sweepWait(0.4532)}`);

// ---------- 7. RANGE HUNT: gas ----------
const farmRows = rows.filter(r => r.verdict !== 'Wait');
function totalGas(r) {
  const p = P.find(x => x.slug === r.slug);
  const hold = holdFor(r.age_days), weeks = Math.max(1, Math.ceil(hold / 7));
  return { gas: weeklyGas(p) * weeks + (capitalFor(p) >= 150 ? 8 : 4), hold, weekly: weeklyGas(p), capital: capitalFor(p), chain: (p.chains[0] ?? '').toLowerCase() };
}
const ethAll = rows.filter(r => { const p = P.find(x => x.slug === r.slug); return (p.chains[0] ?? '').toLowerCase() === 'ethereum'; });
check('57 Ethereum rows total, 0 Worth', ethAll.length === 57 && ethAll.every(r => r.verdict !== 'Worth farming'), `${ethAll.length}`);
const ethRows = farmRows.filter(r => { const p = P.find(x => x.slug === r.slug); return (p.chains[0] ?? '').toLowerCase() === 'ethereum'; });
console.log(`Ethereum farm rows: ${ethRows.length} (of 57 Ethereum rows; ${ethAll.length - ethRows.length} are Wait)`);
const ethGas = ethRows.map(r => totalGas(r).gas);
check('shortest Ethereum farm $34 (exact min)', Math.min(...ethGas) === 34, `min=${Math.min(...ethGas)}`);
const cheap30all = rows.filter(r => { const g = totalGas(r); const p = P.find(x => x.slug === r.slug); return g.hold === 30 && (p.chains[0] ?? '').toLowerCase() !== 'ethereum'; });
const cheap30 = farmRows.filter(r => { const g = totalGas(r); const p = P.find(x => x.slug === r.slug); return g.hold === 30 && (p.chains[0] ?? '').toLowerCase() !== 'ethereum'; });
console.log(`cheap-chain 30-day rows: ${cheap30all.length} all, ${cheap30.length} farm (non-Wait)`);
const cheapGasAll = cheap30all.map(r => totalGas(r).gas);
const cheapGas = cheap30.map(r => totalGas(r).gas);
console.log(`cheap-chain 30-day gas: all-rows min=${Math.min(...cheapGasAll)} max=${Math.max(...cheapGasAll)}; farm-rows min=${Math.min(...cheapGas)} max=${Math.max(...cheapGas)}`);
check('cheap-chain 30-day gas range $9-$18 EXACT over all 87 rows', Math.min(...cheapGasAll) === 9 && Math.max(...cheapGasAll) === 18, `min=${Math.min(...cheapGasAll)} max=${Math.max(...cheapGasAll)}`);
check('cheap-chain 30-day gas range $9-$18 EXACT over farm rows', Math.min(...cheapGas) === 9 && Math.max(...cheapGas) === 18, `min=${Math.min(...cheapGas)} max=${Math.max(...cheapGas)}`);
const capitalsAll = rows.map(r => totalGas(r).capital);
const capitals = farmRows.map(r => totalGas(r).capital);
console.log(`capital: all-rows min=${Math.min(...capitalsAll)} max=${Math.max(...capitalsAll)}; farm-rows min=${Math.min(...capitals)} max=${Math.max(...capitals)}`);
check('capital $50-$150 exact over all rows (README states $50-$150)', Math.min(...capitalsAll) === 50 && Math.max(...capitalsAll) === 150, `min=${Math.min(...capitalsAll)} max=${Math.max(...capitalsAll)}`);
check('capital $50-$150 exact over farm rows', Math.min(...capitals) === 50 && Math.max(...capitals) === 150, `min=${Math.min(...capitals)} max=${Math.max(...capitals)}`);
check('no board row reaches the $250 capital tier (TVL >= $5B)', rows.every(r => r.tvl_usd < 5_000_000_000));
check('no protocol exactly on a capital tier', P.every(p => ![100_000_000, 1_000_000_000, 5_000_000_000].includes(p.tvl_usd)));
// hold boundary rows
const age180 = rows.filter(r => r.age_days === 180), age183 = rows.filter(r => r.age_days === 183);
check('stellar-amm 180d hold 45', age180.length === 1 && age180[0].slug === 'stellar-amm' && totalGas(age180[0]).hold === 45, `${age180.map(r => r.slug)}`);
check('strato-cdp 183d hold 45', age183.length === 1 && age183[0].slug === 'strato-cdp' && totalGas(age183[0]).hold === 45, `${age183.map(r => r.slug)}`);
const age365 = rows.filter(r => r.age_days === 365);
check('Yuzu Money 365d hold 30 (pinned both readings)', age365.length === 1 && age365[0].slug === 'yuzu-money' && totalGas(age365[0]).hold === 30, `${age365.map(r => r.slug)}`);
check('7 no-date rows all Wait', rows.filter(r => r.age_days === null).length === 7 && rows.filter(r => r.age_days === null).every(r => r.verdict === 'Wait'));
check('11 3y+ rows all Wait', rows.filter(r => r.launch_odds === 0.2086).length === 11 && rows.filter(r => r.launch_odds === 0.2086).every(r => r.verdict === 'Wait'));
// coin flip text: Farm-small rows with odds 0.4532
const coinFlip = rows.filter(r => r.verdict === 'Farm small' && r.launch_odds === 0.4532);
check('"coin flip" exactly 24 rows', coinFlip.length === 24, `${coinFlip.length}`);
// weekly gas chain coverage: which chains appear, and their gas
const chainsSeen = {};
for (const r of rows) { const c = (P.find(x => x.slug === r.slug).chains[0] ?? '').toLowerCase(); chainsSeen[c] = (chainsSeen[c] || 0) + 1; }
console.log('chains on board rows (first chain):', JSON.stringify(chainsSeen));
check('weekly gas $1 only for bitcoin/solana/tron, $6 ethereum, $2 else', Object.keys(chainsSeen).every(c => [6, 1, 2].includes(weeklyGas({ chains: [c] }))));

// ---------- 8. floor / integrity / live ----------
const outside = rows.filter(r => !snap.watchlist.includes(r.slug));
check('158 outside watchlist', outside.length === 158);
check('floor split 138 below / 20 above', outside.filter(r => r.tvl_usd < 50_000_000).length === 138 && outside.filter(r => r.tvl_usd >= 50_000_000).length === 20);
check('Sentora $2.76B above floor', rows[0].tvl_usd > 2.7e9);
const flagged = rows.filter(r => r.integrity !== null);
check('integrity flags 7', flagged.length === 7, `${flagged.length}`);
const shift = P.find(p => p.slug === 'shift-defi');
check('Shift DeFi +4,448.4747%', Math.abs(shift.change_7d - 4448.4747) < 0.001, `${shift.change_7d}`);
const anemoy = P.find(p => p.slug === 'anemoy-capital');
check('Anemoy Capital -72.7093%', Math.abs(anemoy.change_7d + 72.7093) < 0.001, `${anemoy.change_7d}`);
const liveSorted = [...live].sort((a, b) => b.mcap_usd - a.mcap_usd || b.tvl_usd - a.tvl_usd);
check('live table = top 24 of 119', R.live.length === 24 && R.live.every((l, i) => l.slug === liveSorted[i].slug), R.live.map(l => l.slug).slice(0, 3).join(','));
check('live table 24th Merlins Seal $43,782,431', R.live[23].slug === 'merlins-seal' && R.live[23].mcap_usd === 43782431, `${R.live[23].slug} ${R.live[23].mcap_usd}`);
check('live table 1st Rain $2,646,363,290', R.live[0].slug === 'rain' && R.live[0].mcap_usd === 2646363290, `${R.live[0].slug} ${R.live[0].mcap_usd}`);
// the 6 CEX in the overall top 24
const allLive = P.filter(p => p.mcap_usd !== null && p.mcap_usd > 0).sort((a, b) => b.mcap_usd - a.mcap_usd);
check('overall top 24 has exactly 6 CEX', allLive.slice(0, 24).filter(p => p.category === 'CEX').length === 6);

// ---------- 9. multiples table census ----------
const mults = R.multiples;
// R.multiples holds the 46 categories; the rendered table adds the global fallback row (app.js) = 47 rows
check('multiples data 46 categories', mults.length === 46, `${mults.length}`);
check('rendered multiples table 47 rows (46 cats + global fallback row)', mults.length + 1 === 47);
const boardCats = new Set(rows.map(r => r.category));
const zeroLive = mults.filter(m => m.live_n === 0 && m.category !== 'All categories (global fallback)');
check('13 zero-live categories', zeroLive.length === 13, `${zeroLive.length}`);
const thin = mults.filter(m => m.live_n >= 1 && m.live_n < 5);
check('25 thin categories', thin.length === 25, `${thin.length}`);
const fat = mults.filter(m => m.live_n >= 5);
check('8 fat categories', fat.length === 8, `${fat.length}`);
const thinRanked = thin.filter(m => boardCats.has(m.category)).length;
const fatRanked = fat.filter(m => boardCats.has(m.category)).length;
check('15 thin + 5 fat ranked', thinRanked === 15 && fatRanked === 5, `${thinRanked}/${fatRanked}`);
const noBoard = mults.filter(m => m.category !== 'All categories (global fallback)' && !boardCats.has(m.category));
check('13 categories with live but no board row', noBoard.length === 13, `${noBoard.length}: ${noBoard.map(m => m.category).join(',')}`);
// every thin/zero row shows global multiple
check('all thin/zero rows show 0.2460', mults.filter(m => m.live_n < 5 && m.category !== 'All categories (global fallback)').every(m => m.multiple === 0.2460));
// snapshot categories missing from table
const snapCats = new Set(P.map(p => p.category));
const tableCats = new Set(mults.map(m => m.category));
const missingCats = [...snapCats].filter(c => !tableCats.has(c));
console.log('snapshot categories missing from multiples table:', JSON.stringify(missingCats));
for (const c of missingCats) {
  const hasBoard = rows.some(r => r.category === c);
  const hasLive = live.some(p => p.category === c);
  check(`missing category ${c}: no board row, no live protocol`, !hasBoard && !hasLive, `board=${hasBoard} live=${hasLive}`);
}
// legend count
check('legend 122 of 198 (computed)', R.rows.filter(r => r.multiple_source === 'global').length === 122);

// ---------- 10. detail-view peers ----------
let peerMismatch = 0;
for (const r of R.rows) {
  const expected = r.multiple_source === 'global' ? live : live.filter(p => p.category === r.category);
  const shown = r.multiple_source === 'global'
    ? Object.values(R.peers).flat()
    : (R.peers[r.category] || []);
  if (shown.length !== expected.length) peerMismatch++;
}
check('detail peers 0 mismatches (counts)', peerMismatch === 0, `${peerMismatch}`);
check('global peers = 119', Object.values(R.peers).flat().length === 119);
// displayed Bridge peer median vs stated 0.5567 (rounding-boundary artifact check)
{
  const bridgePeers = R.peers['Bridge'] || [];
  const med = medSort(bridgePeers.map(p => p.mcap_usd / p.tvl_usd));
  const bridgeLive = live.filter(p => p.category === 'Bridge').map(p => p.mcap_usd / p.tvl_usd);
  console.log(`Bridge peer median displayed-computed: ${med.toFixed(4)} (true median ${medSort(bridgeLive).toFixed(8)})`);
}

// ---------- 11. watchlist rebuild ----------
const watchSet = new Set(snap.watchlist);
function checkableWatch(p) {
  return p.tvl_usd >= snap.floor_usd && isPre(p) && !VERSIONED.test(p.name) && !WRAPPED_WORD.test(p.name) && !EXCHANGE_START.test(p.name) && !NOT_A_LAUNCH.has(p.category ?? '');
}
const rebuiltWatch = P.filter(checkableWatch).map(p => p.slug);
check('watchlist rebuild from checkable conditions = 60', rebuiltWatch.length === 60, `${rebuiltWatch.length}`);
check('all 40 watchlist slugs pass checkable conditions', snap.watchlist.every(s => rebuiltWatch.includes(s)));
const extra20 = rebuiltWatch.filter(s => !watchSet.has(s));
check('20 above-floor rows not on watchlist', extra20.length === 20, extra20.join(','));
check('Sentora among the 20', extra20.includes('sentora-curator'));
check('all 40 watchlist rows pass isRankable', snap.watchlist.every(s => { const p = P.find(x => x.slug === s); return p && isRankable(p); }));
check('parentProtocol never in snapshot fields', P.every(p => !('parentProtocol' in p)));

// ---------- 12. version-marker ----------
const versionExcluded = P.filter(p => isPre(p) && VERSIONED.test(p.name) && !NOT_A_LAUNCH.has(p.category ?? '') && !WRAPPED_WORD.test(p.name) && !EXCHANGE_START.test(p.name));
check('version rule alone excludes 11', versionExcluded.length === 11, `${versionExcluded.length}: ${versionExcluded.map(p => p.slug).join(',')}`);
const rocket = P.find(p => p.slug === 'rocketswap-anubis-v2');
check('RocketSwap Anubis V2 TVL $350,253,227', rocket && Math.abs(rocket.tvl_usd - 350253227) < 1, `${rocket && rocket.tvl_usd}`);
const cv3 = rows.find(r => r.slug === 'communityv3');
check('CommunityV3 rank 88 implied $4,023,172', cv3 && cv3.rank === 88 && cv3.implied_value_usd === 4023172, `${cv3 && cv3.rank} ${cv3 && cv3.implied_value_usd}`);
// without the space requirement, the rule would exclude CommunityV3 too
// direct: count rankable under no-space rule + watchlist
{
  const VERSIONED_NOSPACE = /(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
  const chosen2 = new Map();
  for (const s of snap.watchlist) { const p = P.find(x => x.slug === s); if (p) chosen2.set(s, p); }
  for (const p of P) if (!chosen2.has(p.slug) && isPre(p) && !NOT_A_LAUNCH.has(p.category ?? '') && !VERSIONED_NOSPACE.test(p.name) && !WRAPPED_WORD.test(p.name) && !EXCHANGE_START.test(p.name)) chosen2.set(p.slug, p);
  check('no-space version rule builds 197 rows', chosen2.size === 197, `${chosen2.size}`);
}

// ---------- 13. held-out, three splits ----------
function halfSplit(kind) {
  const idx = P.map((p, i) => i);
  if (kind === 'hash') return [idx.filter(i => hashSlug(P[i].slug) % 2 === 0), idx.filter(i => hashSlug(P[i].slug) % 2 === 1)];
  if (kind === 'file') { const h = Math.floor(idx.length / 2); return [idx.slice(0, h), idx.slice(h)]; }
  return [idx.filter(i => i % 2 === 0), idx.filter(i => i % 2 === 1)];
}
function halfOdds(idxs) {
  const out = {};
  for (const b of ['under 1 year', '1 to 2 years', '2 to 3 years', '3 years or more']) out[b] = { n: 0, no: 0 };
  for (const i of idxs) { const p = P[i]; const a = ageDays(p); const b = bandOf(a); if (b === 'no listing date') continue; out[b].n++; if (isPre(p)) out[b].no++; }
  return out;
}
// half odds INCLUDING the no-listing-date band's own half-sample odds:
// the dossier's claim is "recomputing every implied value with the odds from either
// half-sample" — the no-date band's odds are part of "the odds", so a half-sample
// recomputation re-fits them from the half (keeping the fitted 0.2124 would leak the
// full snapshot into the half and is NOT the stated procedure).
function halfOddsFull(idxs) {
  const out = {};
  for (const i of idxs) { const p = P[i]; const b = bandOf(ageDays(p)); out[b] = out[b] || { n: 0, no: 0 }; out[b].n++; if (isPre(p)) out[b].no++; }
  return out;
}
const statedRanges = { 'under 1 year': [0.62, 0.73], '1 to 2 years': [0.58, 0.66], '2 to 3 years': [0.42, 0.49], '3 years or more': [0.16, 0.25] };
const fittedOdds = { 'under 1 year': 0.675, '1 to 2 years': 0.6175, '2 to 3 years': 0.4532, '3 years or more': 0.2086 };
const spearmanVals = [];
for (const kind of ['hash', 'file', 'even']) {
  const [h1, h2] = halfSplit(kind);
  const o1 = halfOdds(h1), o2 = halfOdds(h2);
  // ordering holds in both halves
  const order = b => o1[b].no / o1[b].n > o2[b].no / o2[b].n; // placeholder
  const seq = ['under 1 year', '1 to 2 years', '2 to 3 years', '3 years or more'];
  const ord1 = seq.every((b, i) => i === 0 || (o1[seq[i - 1]].no / o1[seq[i - 1]].n) > (o1[b].no / o1[b].n));
  const ord2 = seq.every((b, i) => i === 0 || (o2[seq[i - 1]].no / o2[seq[i - 1]].n) > (o2[b].no / o2[b].n));
  check(`held-out ${kind}: ordering holds both halves`, ord1 && ord2);
  for (const b of seq) {
    const v1 = o1[b].no / o1[b].n, v2 = o2[b].no / o2[b].n;
    const [lo, hi] = statedRanges[b];
    check(`held-out ${kind} ${b} half odds in ${lo}-${hi}`, v1 >= lo && v1 <= hi && v2 >= lo && v2 <= hi, `${v1.toFixed(4)} / ${v2.toFixed(4)}`);
    check(`held-out ${kind} ${b} fitted between halves`, (v1 <= fittedOdds[b] && fittedOdds[b] <= v2) || (v2 <= fittedOdds[b] && fittedOdds[b] <= v1), `${v1.toFixed(4)} fitted ${fittedOdds[b]} ${v2.toFixed(4)}`);
  }
  // top 10 with half odds: at most one adjacent swap; Spearman over full board.
  // The alt implied values are UNROUNDED (TVL x multiple x half odds, no round, no $1
  // floor) with the half's own no-listing-date odds — the dossier's stated procedure.
  for (const [label, ho] of [['h1', halfOddsFull(h1)], ['h2', halfOddsFull(h2)]]) {
    const halfImplied = rows.map(r => {
      const o = ho[r.band].no / ho[r.band].n;
      return { slug: r.slug, implied: r.tvl_usd * r.base_multiple * o };
    });
    const fittedTop = rows.slice(0, 10).map(r => r.slug);
    const halfTop = [...halfImplied].sort((a, b) => b.implied - a.implied || (a.slug < b.slug ? -1 : 1)).slice(0, 10).map(x => x.slug);
    check(`held-out ${kind} ${label}: top 10 same ten`, fittedTop.every(s => halfTop.includes(s)) && halfTop.every(s => fittedTop.includes(s)), halfTop.join(','));
    // adjacent swaps between fitted top-10 order and half top-10 order
    let swaps = 0;
    const pos = {}; halfTop.forEach((s, i) => { pos[s] = i; });
    for (let i = 0; i < 10; i++) for (let j = i + 1; j < 10; j++) if (pos[fittedTop[i]] > pos[fittedTop[j]]) swaps++;
    check(`held-out ${kind} ${label}: top 10 at most one adjacent swap`, swaps <= 1, `inversions=${swaps}`);
    const fittedVals = rows.map(r => r.implied_value_usd);
    const halfVals = rows.map(r => halfImplied.find(x => x.slug === r.slug).implied);
    const sp1 = spearmanMidranks(fittedVals, halfVals);
    const sp2 = spearmanCount(fittedVals, halfVals);
    spearmanVals.push(sp1);
    check(`held-out ${kind} ${label}: Spearman two procedures agree to 4dp`, Math.abs(sp1 - sp2) < 0.0001, `${sp1.toFixed(6)} vs ${sp2.toFixed(6)}`);
    check(`held-out ${kind} ${label}: Spearman in 0.9980-0.9992`, sp1 >= 0.9980 && sp1 <= 0.9992, `${sp1.toFixed(6)}`);
  }
}
console.log('exact Spearman values:', spearmanVals.map(v => v.toFixed(6)).join(', '));
check('Spearman exact max 0.999140, min 0.998007', Math.abs(Math.max(...spearmanVals) - 0.999140) < 0.000001 && Math.abs(Math.min(...spearmanVals) - 0.998007) < 0.000001, `max=${Math.max(...spearmanVals).toFixed(6)} min=${Math.min(...spearmanVals).toFixed(6)}`);
// swing: ABSOLUTE differences of medians (the dossier's definition — cf. iter 32:
// the Basis Trading half holding the 36.17 outlier gives |36.17 - 0.6544| = 35.5156),
// half-to-full = |half median - full median|, half-to-half = |half1 - half2|,
// counting a half only when it holds at least three protocols of the category.
function swing(kind) {
  const [h1, h2] = halfSplit(kind);
  const cats = {};
  for (const p of live) { (cats[p.category] = cats[p.category] || []).push(p); }
  let peakHalfFull = 0, peakHalfHalf = 0, peakCat = '', peakCatHF = '';
  for (const [c, ps] of Object.entries(cats)) {
    const full = medSort(ps.map(p => p.mcap_usd / p.tvl_usd));
    const halves = [h1, h2].map(h => {
      const set = new Set(h.map(i => P[i].slug));
      const sub = ps.filter(p => set.has(p.slug)).map(p => p.mcap_usd / p.tvl_usd);
      return sub.length >= 3 ? medSort(sub) : null;
    });
    if (halves[0] === null || halves[1] === null) continue;
    const d1 = Math.abs(halves[0] - full), d2 = Math.abs(halves[1] - full);
    const dh = Math.abs(halves[0] - halves[1]);
    if (Math.max(d1, d2) > peakHalfFull) { peakHalfFull = Math.max(d1, d2); peakCatHF = c; }
    if (dh > peakHalfHalf) { peakHalfHalf = dh; peakCat = c; }
  }
  return { peakHalfFull, peakHalfHalf, peakCat, peakCatHF };
}
for (const kind of ['hash', 'file', 'even']) {
  const s = swing(kind);
  check(`swing ${kind}: half-to-full <= 1.5`, s.peakHalfFull <= 1.5, `${s.peakHalfFull.toFixed(4)}`);
  check(`swing ${kind}: half-to-half <= 1.5`, s.peakHalfHalf <= 1.5, `${s.peakHalfHalf.toFixed(4)} (${s.peakCat})`);
  console.log(`swing ${kind}: half-to-full ${s.peakHalfFull.toFixed(4)}, half-to-half ${s.peakHalfHalf.toFixed(4)} (${s.peakCat})`);
}

// ---------- 14. correlations ----------
const logRatio = live.map(p => Math.log(p.mcap_usd / p.tvl_usd));
const growth = live.map(p => p.change_7d ?? 0);
check('growth r -0.08 (two procedures)', Math.abs(pearson(growth, logRatio) + 0.08) < 0.005 && Math.abs(pearson2(growth, logRatio) + 0.08) < 0.005, `${pearson(growth, logRatio).toFixed(4)} / ${pearson2(growth, logRatio).toFixed(4)}`);
const chains = live.map(p => p.chains.length);
check('chains r +0.01 (two procedures)', Math.abs(pearson(chains, logRatio) - 0.01) < 0.005 && Math.abs(pearson2(chains, logRatio) - 0.01) < 0.005, `${pearson(chains, logRatio).toFixed(4)} / ${pearson2(chains, logRatio).toFixed(4)}`);
const listed87 = live.filter(p => p.listed_at !== null);
const age87 = listed87.map(p => ageDays(p));
const lr87 = listed87.map(p => Math.log(p.mcap_usd / p.tvl_usd));
check('age r -0.04 on 87 listed (two procedures)', Math.abs(pearson(age87, lr87) + 0.04) < 0.005 && Math.abs(pearson2(age87, lr87) + 0.04) < 0.005, `${pearson(age87, lr87).toFixed(4)} / ${pearson2(age87, lr87).toFixed(4)}`);
check('age r on 119 null->0 is +0.00', Math.abs(pearson(live.map(p => ageDays(p) ?? 0), logRatio)) < 0.005, `${pearson(live.map(p => ageDays(p) ?? 0), logRatio).toFixed(4)}`);
check('age r on 119 null->365 is -0.01', Math.abs(pearson(live.map(p => ageDays(p) ?? 365), logRatio) + 0.01) < 0.005, `${pearson(live.map(p => ageDays(p) ?? 365), logRatio).toFixed(4)}`);
check('age r on 119 null->mean is -0.03', Math.abs(pearson(live.map(p => ageDays(p) ?? (age87.reduce((a, b) => a + b, 0) / age87.length)), logRatio) + 0.03) < 0.005, `${pearson(live.map(p => ageDays(p) ?? (age87.reduce((a, b) => a + b, 0) / age87.length)), logRatio).toFixed(4)}`);
// pooled within-category correlations (demean both, pool)
function pooled(xs, ys) {
  const byC = {};
  live.forEach((p, i) => { (byC[p.category] = byC[p.category] || []).push([xs[i], ys[i]]); });
  const dx = [], dy = [];
  for (const arr of Object.values(byC)) {
    const mx = arr.reduce((a, b) => a + b[0], 0) / arr.length, my = arr.reduce((a, b) => a + b[1], 0) / arr.length;
    for (const [x, y] of arr) { dx.push(x - mx); dy.push(y - my); }
  }
  return pearson(dx, dy);
}
function pooled2(xs, ys) { // second procedure: same demeaning, raw-sum Pearson
  const byC = {};
  live.forEach((p, i) => { (byC[p.category] = byC[p.category] || []).push([xs[i], ys[i]]); });
  const dx = [], dy = [];
  for (const arr of Object.values(byC)) {
    const mx = arr.reduce((a, b) => a + b[0], 0) / arr.length, my = arr.reduce((a, b) => a + b[1], 0) / arr.length;
    for (const [x, y] of arr) { dx.push(x - mx); dy.push(y - my); }
  }
  return pearson2(dx, dy);
}
check('pooled growth +0.02 (two procedures)', Math.abs(pooled(growth, logRatio) - 0.02) < 0.005 && Math.abs(pooled2(growth, logRatio) - 0.02) < 0.005, `${pooled(growth, logRatio).toFixed(4)} / ${pooled2(growth, logRatio).toFixed(4)}`);
check('pooled chains -0.03 (two procedures)', Math.abs(pooled(chains, logRatio) + 0.03) < 0.005 && Math.abs(pooled2(chains, logRatio) + 0.03) < 0.005, `${pooled(chains, logRatio).toFixed(4)} / ${pooled2(chains, logRatio).toFixed(4)}`);
// tokenization per band: point-biserial growth vs has-token indicator
for (const b of ['under 1 year', '1 to 2 years', '2 to 3 years', '3 years or more', 'no listing date']) {
  const sub = P.filter(p => bandOf(ageDays(p)) === b);
  const xs = sub.map(p => p.change_7d ?? 0);
  const ys = sub.map(p => isPre(p) ? 0 : 1);
  const r = pearson(xs, ys);
  console.log(`tokenization ${b}: r=${r.toFixed(3)} n=${sub.length}`);
  check(`tokenization ${b} near zero (|r|<=0.14)`, Math.abs(r) <= 0.14, `${r.toFixed(3)}`);
}
// OLS: log(mcap) ~ log(TVL) + growth on 119 and on 87 — normal equations + FWL
function ols(X, y) {
  // solve (X'X)b = X'y by Gaussian elimination
  const k = X[0].length;
  const XtX = Array.from({ length: k }, () => Array(k).fill(0));
  const Xty = Array(k).fill(0);
  for (let i = 0; i < X.length; i++) for (let a = 0; a < k; a++) { Xty[a] += X[i][a] * y[i]; for (let b = 0; b < k; b++) XtX[a][b] += X[i][a] * X[i][b]; }
  const A = XtX.map((row, i) => [...row, Xty[i]]);
  for (let c = 0; c < k; c++) { let piv = c; for (let r = c + 1; r < k; r++) if (Math.abs(A[r][c]) > Math.abs(A[piv][c])) piv = r; [A[c], A[piv]] = [A[piv], A[c]]; for (let r = 0; r < k; r++) { if (r === c) continue; const f = A[r][c] / A[c][c]; for (let j = c; j <= k; j++) A[r][j] -= f * A[c][j]; } }
  const b = A.map((row, i) => row[k] / row[i]);
  const yhat = X.map(row => row.reduce((s, v, j) => s + v * b[j], 0));
  const ym = y.reduce((a, v) => a + v, 0) / y.length;
  const ssTot = y.reduce((s, v) => s + (v - ym) ** 2, 0);
  const ssRes = y.reduce((s, v, i) => s + (v - yhat[i]) ** 2, 0);
  const r2 = 1 - ssRes / ssTot;
  // t-stat for last coefficient: s^2 (X'X)^-1
  const n = X.length;
  const s2 = ssRes / (n - k);
  // invert XtX via Gauss-Jordan
  const M = XtX.map((row, i) => [...row, ...Array.from({ length: k }, (_, j) => (i === j ? 1 : 0))]);
  for (let c = 0; c < k; c++) { let piv = c; for (let r = c + 1; r < k; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r; [M[c], M[piv]] = [M[piv], M[c]]; const d = M[c][c]; for (let j = 0; j < 2 * k; j++) M[c][j] /= d; for (let r = 0; r < k; r++) { if (r === c) continue; const f = M[r][c]; for (let j = 0; j < 2 * k; j++) M[r][j] -= f * M[c][j]; } }
  const se = Math.sqrt(s2 * M[k - 1][k + k - 1]);
  return { b, r2, t: b[k - 1] / se };
}
{
  const X119 = live.map(p => [1, Math.log(p.tvl_usd), p.change_7d ?? 0]);
  const X119b = live.map(p => [1, Math.log(p.tvl_usd)]);
  const y119 = live.map(p => Math.log(p.mcap_usd));
  const r119 = ols(X119, y119), r119b = ols(X119b, y119);
  check('OLS 119: R2 0.15 with growth, 0.14 without', Math.abs(r119.r2 - 0.15) < 0.005 && Math.abs(r119b.r2 - 0.14) < 0.005, `${r119b.r2.toFixed(4)} / ${r119.r2.toFixed(4)}`);
  check('OLS 119: growth t = -0.71', Math.abs(r119.t + 0.71) < 0.05, `${r119.t.toFixed(2)}`);
  const X87 = listed87.map(p => [1, Math.log(p.tvl_usd), p.change_7d ?? 0]);
  const X87b = listed87.map(p => [1, Math.log(p.tvl_usd)]);
  const y87 = listed87.map(p => Math.log(p.mcap_usd));
  const r87 = ols(X87, y87), r87b = ols(X87b, y87);
  check('OLS 87: R2 0.0938/0.0936, t -0.13 (old numbers)', Math.abs(r87.r2 - 0.0938) < 0.001 && Math.abs(r87b.r2 - 0.0936) < 0.001 && Math.abs(r87.t + 0.13) < 0.02, `${r87b.r2.toFixed(4)} / ${r87.r2.toFixed(4)} t=${r87.t.toFixed(3)}`);
}

// ---------- 15. farm plans ----------
const waitRows = rows.filter(r => r.verdict === 'Wait');
check('18 wait rows, verdict + 5 steps each', waitRows.length === 18 && waitRows.every(r => r.farm_steps.length === 6), `${waitRows.length}`);
check('180 farm rows, verdict + 6 steps each', farmRows.length === 180 && farmRows.every(r => r.farm_steps.length === 7), `${farmRows.length}`);
check('all steps 20-600 chars', rows.every(r => r.farm_steps.every(s => s.length >= 20 && s.length <= 600)));
check('wait rows carry 2027-02-14 re-check', waitRows.every(r => r.farm_steps.some(s => s.includes('2027-02-14'))));
check('wait steps have no deposit/wallet/weekly language', waitRows.every(r => r.farm_steps.slice(1).every(s => !/deposit|wallet|weekly|hold the position/i.test(s))));
// verdict sentence gas/hold/capital recompute per farm row
let planMismatch = 0;
for (const r of farmRows) {
  const g = totalGas(r);
  const s0 = r.farm_steps[0];
  if (!s0.includes(`$${g.gas} of gas`) || !s0.includes(`${g.hold} days`) || !s0.includes(`$${g.capital}`)) planMismatch++;
}
check('farm verdict sentence gas/hold/capital recompute', planMismatch === 0, `${planMismatch}`);
// step 4 (weekly) text matches category map? and which categories fall to the generic default?
{
  const c = (cat) => (cat ?? '').toLowerCase();
  const kw = ['lend', 'cdp', 'collateral', 'dex', 'leveraged farm', 'yield', 'farm', 'allocator', 'curator', 'bridge', 'cross chain', 'staking', 'restak', 'perpetual', 'derivative', 'options', 'prediction', 'stable', 'rwa', 'insurance', 'payment', 'card', 'index', 'launchpad'];
  const genericCats = [...new Set(rows.map(r => r.category))].filter(cat => !kw.some(k => c(cat).includes(k)));
  console.log('board categories falling to generic action step:', JSON.stringify(genericCats));
  const genericRows = rows.filter(r => genericCats.includes(r.category));
  console.log(`rows with generic action step: ${genericRows.length}`);
}

// ---------- 16. HARDCODED LISTS: removal/replacement tests ----------
// (a) NOT_A_LAUNCH categories: does removing each one change the board?
for (const cat of [...NOT_A_LAUNCH]) {
  const set2 = new Set([...NOT_A_LAUNCH].filter(x => x !== cat));
  const n = P.filter(p => isPre(p) && !set2.has(p.category ?? '') && !VERSIONED.test(p.name) && !WRAPPED_WORD.test(p.name) && !EXCHANGE_START.test(p.name)).length;
  console.log(`NOT_A_LAUNCH minus ${cat}: ${n} rankable non-watchlist (vs ${P.filter(p => isPre(p) && !NOT_A_LAUNCH.has(p.category ?? '') && !VERSIONED.test(p.name) && !WRAPPED_WORD.test(p.name) && !EXCHANGE_START.test(p.name)).length})`);
}
// (b) WRAPPED_WORD: removal effect
{
  const n = P.filter(p => isPre(p) && !NOT_A_LAUNCH.has(p.category ?? '') && !VERSIONED.test(p.name) && !EXCHANGE_START.test(p.name)).length;
  console.log(`without WRAPPED_WORD: ${n} rankable non-watchlist`);
  const matched = P.filter(p => isPre(p) && WRAPPED_WORD.test(p.name));
  console.log(`WRAPPED_WORD matches ${matched.length} pre-token names:`, JSON.stringify(matched.map(p => p.slug)));
}
// (c) EXCHANGE_START: removal + full 60-name replacement
{
  const nNoRule = P.filter(p => isPre(p) && !NOT_A_LAUNCH.has(p.category ?? '') && !VERSIONED.test(p.name) && !WRAPPED_WORD.test(p.name)).length;
  const base = P.filter(p => isPre(p) && !NOT_A_LAUNCH.has(p.category ?? '') && !VERSIONED.test(p.name) && !WRAPPED_WORD.test(p.name) && !EXCHANGE_START.test(p.name)).length;
  check('EXCHANGE_START removal does not change board', nNoRule === base, `${nNoRule} vs ${base}`);
  const cexNames = [...new Set(P.filter(p => p.category === 'CEX').map(p => p.name.split(' ')[0]))];
  const fullRe = new RegExp(`^(${cexNames.map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\b`);
  const nFull = P.filter(p => isPre(p) && !NOT_A_LAUNCH.has(p.category ?? '') && !VERSIONED.test(p.name) && !WRAPPED_WORD.test(p.name) && !fullRe.test(p.name)).length;
  check('EXCHANGE_START with all 60 CEX names does not change board', nFull === base, `${nFull} vs ${base} (${cexNames.length} names)`);
  const matched8 = P.filter(p => EXCHANGE_START.test(p.name));
  console.log(`EXCHANGE_START (8 names) matches ${matched8.length} snapshot names; all in excluded categories:`, matched8.every(p => NOT_A_LAUNCH.has(p.category ?? '')));
}
// (d) VERSIONED: looser patterns — names ending in version-like tokens the regex misses?
{
  const loose = P.filter(p => /[vV]?\d+(\.\d+)+$/.test(p.name) && !VERSIONED.test(p.name));
  console.log('names ending in version-like token missed by VERSIONED:', JSON.stringify(loose.map(p => p.name)));
  check('no name ends in a version-like token VERSIONED misses', loose.length === 0, loose.map(p => p.name).join(','));
  const v2dot = P.filter(p => /\s\d+\.\d+\.\d+$/.test(p.name));
  console.log('names ending in x.y.z:', JSON.stringify(v2dot.map(p => p.name)));
}

// ---------- 17. dossier / dashboard limits + text checks ----------
const dossier = JSON.parse(fs.readFileSync('out/dossier.json', 'utf8'));
const dossierText = fs.readFileSync('out/dossier.json', 'utf8');
check('dossier 648,044 B', fs.statSync('out/dossier.json').size === 648044, `${fs.statSync('out/dossier.json').size}`);
const dashBytes = fs.readdirSync('dashboard').reduce((s, f) => s + fs.statSync(`dashboard/${f}`).size, 0);
check('dashboard source 37,291 B < 64KB', dashBytes === 37291, `${dashBytes}`);
check('no http URL in dashboard files', !/https?:\/\//.test(fs.readFileSync('dashboard/index.html', 'utf8') + fs.readFileSync('dashboard/app.js', 'utf8') + fs.readFileSync('dashboard/app.css', 'utf8')));
check('README states position range $50-$150 (not $50-$250)', readme.includes('against a $50–$150') && !readme.includes('$50–$250'));
check('methodology states Spearman 0.9980-0.9992', method.includes('Spearman 0.9980–0.9992'));
check('README states Spearman 0.9980-0.9992', readme.includes('Spearman 0.9980–0.9992'));
check('README states odds range 0.16-0.25', readme.includes('0.16–0.25'));
check('methodology states parentProtocol', method.includes('parentProtocol'));
check('README states parentProtocol', readme.includes('parentProtocol'));
check('methodology states pooled chains -0.03', method.includes('−0.03 for the chain count'));
check('README states age sample (87 comparables)', readme.includes('among the 87 comparables with a listing date'));
check('methodology states R2 0.14/0.15 t=-0.71', method.includes('0.14 without it and') && method.includes('t = −0.71'));
// README rounded odds are exact half-up roundings of the exact odds
{
  const pairs = [[0.675, '0.68'], [0.6175, '0.62'], [0.4532, '0.45'], [0.2086, '0.21']];
  for (const [exact, shown] of pairs) {
    const rounded = (Math.round(exact * 100) / 100).toFixed(2);
    check(`README odds ${exact} rounds half-up to ${shown}`, rounded === shown, `${rounded}`);
  }
  // rounded odds flip 0 verdicts, shift implied at most 0.74%
  const roundedOdds = { 'under 1 year': 0.68, '1 to 2 years': 0.62, '2 to 3 years': 0.45, '3 years or more': 0.21, 'no listing date': 0.2124 };
  let flips = 0, maxShift = 0;
  for (const r of rows) {
    const ro = roundedOdds[r.band];
    const imp2 = Math.max(1, Math.round(r.tvl_usd * r.base_multiple * ro));
    maxShift = Math.max(maxShift, Math.abs(imp2 - r.implied_value_usd) / r.implied_value_usd);
    const p = P.find(x => x.slug === r.slug);
    const g = totalGas(r);
    if (verdictFor(ro, g.gas) !== r.verdict) flips++;
  }
  check('rounded README odds flip 0 verdicts', flips === 0, `${flips}`);
  check('rounded README odds shift implied at most 0.74%', maxShift <= 0.0075, `${(maxShift * 100).toFixed(4)}%`);
  console.log(`max implied shift from rounded odds: ${(maxShift * 100).toFixed(4)}%`);
}
// screenshot files
for (const f of ['1-board.png', '2-detail.png', '3-filtered.png']) {
  const st = fs.statSync(`screenshots/${f}`);
  check(`screenshot ${f} <= 512KiB`, st.size <= 524288, `${st.size}`);
}
console.log(`\nPASS ${pass} FAIL ${fail}`);
if (fail > 0) { console.log('FAILURES:'); fails.forEach(f => console.log(' -', f)); }
process.exit(fail > 0 ? 1 : 0);
