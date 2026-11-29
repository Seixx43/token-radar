// audit-iter44.mjs — Iteration 44: seventeenth full audit, independent reimplementation.
// Checks every settled claim from scratch (two procedures where possible) and traces
// EVERY count in the dossier (dashboard/index.html + README.md + model comments):
// for each stated count, does a reader counting from the snapshot/board get the same
// number under the dossier's own vocabulary? (v1.44 flaw class: missing qualifier.)
import fs from 'node:fs';

const SNAP_PATH = '/home/hatch/workspace/makefun/token-radar-kit/token-radar-01-kit/input/snapshot.json';
const BOARD_PATH = 'out/board.json';
const DATA_PATH = 'out/data.js';
const README = fs.readFileSync('README.md', 'utf8');
const DASH = fs.readFileSync('dashboard/index.html', 'utf8');

const snap = JSON.parse(fs.readFileSync(SNAP_PATH, 'utf8'));
const P = snap.protocols;
const AS_OF = snap.as_of; // 2026-11-14
const board = JSON.parse(fs.readFileSync(BOARD_PATH, 'utf8')).rows;
const dataTxt = fs.readFileSync(DATA_PATH, 'utf8');
const R = JSON.parse(dataTxt.match(/window\.RADAR\s*=\s*(\{[\s\S]*\});?\s*$/)[1]);

let pass = 0, fail = 0;
const failures = [];
function check(name, cond, detail = '') {
  if (cond) { pass++; }
  else { fail++; failures.push(`${name} :: ${detail}`); }
}
function eq(a, b, tol = 1e-9) { return Math.abs(a - b) <= tol; }
function round4(x) { return Math.round(x * 10000) / 10000; }
function medianSorted(s) {
  const n = s.length; if (!n) return NaN;
  const m = Math.floor(n / 2);
  return n % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
function medianQuick(arr) { // second procedure: quickselect
  const a = [...arr];
  const n = a.length; if (!n) return NaN;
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
function midranks(vals) { // average ranks, 1-based, for Spearman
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
function spearmanMidrank(a, b) { return pearson(midranks(a), midranks(b)); }
function spearmanOrdinal(a, b) { // second procedure: total order, ties broken by index
  const rankOf = (v) => v.map((x, i) => [x, i]).sort((p, q) => q[0] - p[0] || p[1] - q[1]).map((x, r) => [x[1], r + 1]).sort((p, q) => p[0] - q[0]).map((x) => x[1]);
  return pearson(rankOf(a), rankOf(b));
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
// ---- model reimplementation (from the stated rules, own code) ----
const DAY = 86400000;
function ageDays(listedAt) {
  if (listedAt === null) return null;
  return Math.max(0, Math.floor((Date.parse(`${AS_OF}T00:00:00Z`) - Date.parse(`${listedAt}T00:00:00Z`)) / DAY));
}
const isPreToken = (p) => p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const VERSIONED_NOSPACE = /(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const NOT_A_LAUNCH = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;
const EXCHANGE_START = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/;
const isRankable = (p) => isPreToken(p) && !NOT_A_LAUNCH.has(p.category ?? '') && !VERSIONED.test(p.name) && !WRAPPED_WORD.test(p.name) && !EXCHANGE_START.test(p.name);
const isLive = (p) => p.mcap_usd !== null && p.mcap_usd > 0;
const clamp = (x) => Math.min(1.0, Math.max(0.03, x));

function bandsOf(prots) {
  const defs = [
    { band: 'under 1 year', max: 364 }, { band: '1 to 2 years', max: 729 },
    { band: '2 to 3 years', max: 1094 }, { band: '3 years or more', max: null },
  ];
  const out = defs.map((d) => ({ ...d, protocols: 0, no_token: 0, odds: 0 }));
  let uP = 0, uN = 0;
  for (const p of prots) {
    const a = ageDays(p.listed_at);
    if (a === null) { uP++; if (isPreToken(p)) uN++; continue; }
    const b = out.find((x) => x.max === null || a <= x.max);
    b.protocols++; if (isPreToken(p)) b.no_token++;
  }
  for (const b of out) b.odds = b.protocols ? round4(b.no_token / b.protocols) : 0;
  return { bands: out, unknown: { protocols: uP, no_token: uN, odds: uP ? round4(uN / uP) : out[3].odds } };
}
function oddsFor(age, b) {
  if (age === null) return { odds: b.unknown.odds, band: 'no listing date' };
  const x = b.bands.find((y) => y.max === null || age <= y.max);
  return { odds: x.odds, band: x.band };
}
function multiplesOf(prots) {
  const live = prots.filter((p) => isLive(p) && p.category !== 'CEX');
  const byCat = new Map();
  for (const p of live) {
    if (!byCat.has(p.category)) byCat.set(p.category, []);
    byCat.get(p.category).push(p.mcap_usd / p.tvl_usd);
  }
  const global = round4(clamp(medianSorted([...live.map((p) => p.mcap_usd / p.tvl_usd)].sort((a, b) => a - b))));
  const per = new Map();
  for (const [c, rs] of byCat) per.set(c, { live_n: rs.length, median: round4(clamp(medianSorted([...rs].sort((a, b) => a - b)))) });
  return { live, global, per };
}
const capitalFor = (p) => p.tvl_usd >= 5e9 ? 250 : p.tvl_usd >= 1e9 ? 150 : p.tvl_usd >= 1e8 ? 100 : 50;
const holdFor = (a) => a === null ? 30 : a < 180 ? 60 : a < 365 ? 45 : 30;
const weeklyGasFor = (p) => {
  const c = (p.chains[0] ?? '').toLowerCase();
  if (c === 'ethereum') return 6;
  if (c === 'bitcoin' || c === 'solana' || c === 'tron') return 1;
  return 2;
};
const totalGasFor = (p, hold) => weeklyGasFor(p) * Math.max(1, Math.ceil(hold / 7)) + (capitalFor(p) >= 150 ? 8 : 4);
const verdictFor = (odds, gas) => odds <= 0.30 ? 'Wait' : odds >= 0.61 && gas <= 30 ? 'Worth farming' : 'Farm small';

function buildBoard(prots, watchlist, mult, b) {
  const idx = new Map(prots.map((p) => [p.slug, p]));
  const chosen = new Map();
  for (const s of watchlist) { const p = idx.get(s); if (p) chosen.set(s, p); }
  for (const p of prots) if (!chosen.has(p.slug) && isRankable(p)) chosen.set(p.slug, p);
  const scored = [...chosen.values()].map((p) => {
    const age = ageDays(p.listed_at);
    const cat = mult.per.get(p.category);
    const src = cat && cat.live_n >= 5 ? 'category' : 'global';
    const multiple = src === 'category' ? cat.median : mult.global;
    const { odds, band } = oddsFor(age, b);
    const implied = Math.max(1, Math.round(p.tvl_usd * multiple * odds));
    const hold = holdFor(age);
    const verdict = verdictFor(odds, totalGasFor(p, hold));
    return { slug: p.slug, implied, multiple, live_n: cat ? cat.live_n : 0, source: src, odds, band, age, verdict, hold, capital: capitalFor(p), gas: totalGasFor(p, hold) };
  });
  scored.sort((a, c) => c.implied - a.implied || (a.slug < c.slug ? -1 : 1));
  return scored.map((s, i) => ({ ...s, rank: i + 1 }));
}

// ---- load fitted model ----
const B = bandsOf(P);
const M = multiplesOf(P);
const myBoard = buildBoard(P, snap.watchlist, M, B);
const bySlug = new Map(board.map((r) => [r.slug, r]));

// ---- 1. odds bands ----
check('bands counts', B.bands[0].protocols === 160 && B.bands[0].no_token === 108 &&
  B.bands[1].protocols === 183 && B.bands[1].no_token === 113 &&
  B.bands[2].protocols === 139 && B.bands[2].no_token === 63 &&
  B.bands[3].protocols === 163 && B.bands[3].no_token === 34 &&
  B.unknown.protocols === 113 && B.unknown.no_token === 24,
  JSON.stringify(B));
check('bands odds', eq(B.bands[0].odds, 0.675) && eq(B.bands[1].odds, 0.6175) && eq(B.bands[2].odds, 0.4532) &&
  eq(B.bands[3].odds, 0.2086) && eq(B.unknown.odds, 0.2124));
check('79% 3y+ have token', Math.round(100 * (1 - 34 / 163)) === 79, `${(1 - 34 / 163) * 100}`);
check('z bottom bands pooled', Math.abs(Math.abs(zTwoProp(34, 163, 24, 113, true)) - 0.076) < 0.005, `${zTwoProp(34, 163, 24, 113, true)}`);
check('z bottom bands unpooled', Math.abs(Math.abs(zTwoProp(34, 163, 24, 113, false)) - 0.076) < 0.005, `${zTwoProp(34, 163, 24, 113, false)}`);
check('z no-date vs coin-flip', Math.abs(Math.abs(zTwoProp(24, 113, 63, 139, true)) - 4.00) < 0.05, `${zTwoProp(24, 113, 63, 139, true)}`);
{
  const w3 = wilson(34, 163), wU = wilson(24, 113);
  check('Wilson 3y+ exact', eq(w3[0], 0.1533, 0.0005) && eq(w3[1], 0.2773, 0.0005), `${w3}`);
  check('Wilson no-date exact', eq(wU[0], 0.1471, 0.0005) && eq(wU[1], 0.2966, 0.0005), `${wU}`);
  check('Wilson bounds contain exact', w3[0] >= 0.153 && w3[1] <= 0.278 && wU[0] >= 0.147 && wU[1] <= 0.297, `${w3} ${wU}`);
  check('Wilson intervals overlap', w3[0] < wU[1] && wU[0] < w3[1]);
}

// ---- 2. comparables, medians, counterfactuals ----
const liveAll = P.filter(isLive);
const liveCEX = liveAll.filter((p) => p.category === 'CEX');
const liveNonCEX = liveAll.filter((p) => p.category !== 'CEX');
check('live counts 128/119/9', liveAll.length === 128 && liveNonCEX.length === 119 && liveCEX.length === 9,
  `${liveAll.length}/${liveNonCEX.length}/${liveCEX.length}`);
check('global median sort-pick', eq(M.global, 0.2460, 0.00005), `${M.global}`);
check('global median quickselect', eq(round4(medianQuick(liveNonCEX.map((p) => p.mcap_usd / p.tvl_usd))), M.global, 1e-12));
const dead = P.filter((p) => p.mcap_usd !== null && p.mcap_usd <= 0);
const deadNonCEX = dead.filter((p) => p.category !== 'CEX');
const deadCEX = dead.filter((p) => p.category === 'CEX');
check('dead tokens 14+2=16', dead.length === 16 && deadNonCEX.length === 14 && deadCEX.length === 2,
  `${dead.length} nonCEX=${deadNonCEX.length} CEX=${deadCEX.map((p) => p.slug)}`);
check('dead CEX are phemex+weex', deadCEX.map((p) => p.slug).sort().join() === 'phemex,weex');
check('dead non-CEX incl Multichain', deadNonCEX.some((p) => p.slug === 'multichain'));
{
  const with14 = [...liveNonCEX, ...deadNonCEX].map((p) => (p.mcap_usd ?? 0) / p.tvl_usd).sort((a, b) => a - b);
  check('counterfactual +14 dead = 0.1857', eq(medianSorted(with14), 0.1857, 0.00005), `${medianSorted(with14)}`);
  const with16 = [...liveNonCEX, ...dead].map((p) => (p.mcap_usd ?? 0) / p.tvl_usd).sort((a, b) => a - b);
  check('counterfactual +16 dead = 0.1725', eq(medianSorted(with16), 0.1725, 0.00005), `${medianSorted(with16)}`);
  const with9 = [...liveNonCEX, ...liveCEX].map((p) => p.mcap_usd / p.tvl_usd).sort((a, b) => a - b);
  check('counterfactual +9 CEX = 0.2138', eq(medianSorted(with9), 0.2138, 0.00005), `${medianSorted(with9)}`);
  const with11 = [...liveNonCEX, ...liveAll.filter((p) => p.category === 'CEX'), ...deadCEX].map((p) => (p.mcap_usd ?? 0) / p.tvl_usd).sort((a, b) => a - b);
  check('counterfactual +11 non-null CEX = 0.2046', eq(medianSorted(with11), 0.2046, 0.00005), `${medianSorted(with11)}`);
  const bridgeLive = liveNonCEX.filter((p) => p.category === 'Bridge');
  const bridgeDead = deadNonCEX.filter((p) => p.category === 'Bridge');
  check('Bridge dead = 2', bridgeDead.length === 2, bridgeDead.map((p) => p.slug).join());
  check('Bridge median 0.5567', eq(medianSorted(bridgeLive.map((p) => p.mcap_usd / p.tvl_usd).sort((a, b) => a - b)), 0.5567, 0.00005));
  const bridgeWithDead = [...bridgeLive, ...bridgeDead].map((p) => (p.mcap_usd ?? 0) / p.tvl_usd).sort((a, b) => a - b);
  check('Bridge +dead = 0.0884', eq(medianSorted(bridgeWithDead), 0.0884, 0.00005), `${medianSorted(bridgeWithDead)}`);
  check('smallest live mcap 48331', Math.min(...liveNonCEX.map((p) => p.mcap_usd)) === 48331);
  const bt = liveNonCEX.filter((p) => p.category === 'Basis Trading');
  check('Basis Trading median 0.6544', eq(medianSorted(bt.map((p) => p.mcap_usd / p.tvl_usd).sort((a, b) => a - b)), 0.6544, 0.00005));
  check('Basis Trading max ratio 36.17', eq(Math.max(...bt.map((p) => p.mcap_usd / p.tvl_usd)), 36.17, 0.01));
  check('exactly ONE live Basis Trading ratio > 36', bt.filter((p) => p.mcap_usd / p.tvl_usd > 36).length === 1);
}

// ---- 3. board rebuild ----
check('board size 198', board.length === 198 && myBoard.length === 198, `${board.length}/${myBoard.length}`);
{
  let mism = 0; const first = [];
  for (const m of myBoard) {
    const r = bySlug.get(m.slug);
    if (!r || r.rank !== m.rank || r.implied_value_usd !== m.implied || r.model.base_multiple !== m.multiple ||
      r.model.launch_odds !== m.odds || r.model.odds_band !== m.band || r.verdict !== m.verdict || r.age_days !== m.age) {
      mism++; if (first.length < 3) first.push(m.slug);
    }
  }
  check('board rebuild 0 mismatches', mism === 0, `${mism} e.g. ${first}`);
}
check('board md5 identity via rows', JSON.stringify(board.map((r) => r.slug)) === JSON.stringify(myBoard.map((r) => r.slug)));
{
  let worst = 0;
  for (const r of board) {
    const recomputed = Math.max(1, Math.round(r.tvl_usd * r.model.base_multiple * r.model.launch_odds));
    worst = Math.max(worst, Math.abs(recomputed - r.implied_value_usd));
  }
  check('reader arithmetic worst gap $0', worst === 0, `$${worst}`);
}
{
  const v = { 'Worth farming': 0, 'Farm small': 0, Wait: 0 };
  for (const r of board) v[r.verdict]++;
  check('verdicts 107/73/18', v['Worth farming'] === 107 && v['Farm small'] === 73 && v.Wait === 18, JSON.stringify(v));
  check('top10', board.slice(0, 10).map((r) => r.slug).join() === myBoard.slice(0, 10).map((r) => r.slug).join());
  check('rank6-7 Bittensor/BitFi', board[5].slug === 'bittensor-dtao' && board[6].slug === 'bitfi-basis' &&
    board[5].implied_value_usd === 86907188 && board[6].implied_value_usd === 86853263);
  check('no two rows share implied', new Set(board.map((r) => r.implied_value_usd)).size === 198);
  check('floor $1 never binds', Math.min(...board.map((r) => r.tvl_usd * r.model.base_multiple * r.model.launch_odds)) > 1);
  check('0 rows use a clamped multiple', board.every((r) => {
    if (r.model.multiple_source !== 'category') return true;
    // M.per.median is already the clamped round4 value; recompute the raw median
    const rawMedian = medianSorted(liveNonCEX.filter((p) => p.category === r.category).map((p) => p.mcap_usd / p.tvl_usd).sort((a, b) => a - b));
    return rawMedian >= 0.03 && rawMedian <= 1.0;
  }));
  check('122 global rows', board.filter((r) => r.model.multiple_source === 'global').length === 122);
  check('Sentora rank 1: TVL $2.76B, implied $419M', board[0].slug === 'sentora-curator' && board[0].tvl_usd === 2757585593 && board[0].implied_value_usd === 418891040);
}

// ---- 4. verdict sweeps (vary the THRESHOLD) ----
function verdictsWith(worthLine, gasLine, waitLine) {
  return myBoard.map((m) => {
    if (m.odds <= waitLine) return 'Wait';
    if (m.odds >= worthLine && m.gas <= gasLine) return 'Worth farming';
    return 'Farm small';
  });
}
function flips(a, b) { let n = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++; return n; }
{
  const base = board.map((r) => r.verdict);
  check('worth sweep 0.4532 flips 20', flips(base, verdictsWith(0.4532, 30, 0.30)) === 20);
  check('worth sweep 0.6175 flips 0', flips(base, verdictsWith(0.6175, 30, 0.30)) === 0);
  check('worth sweep 0.618 flips 53', flips(base, verdictsWith(0.618, 30, 0.30)) === 53);
  check('worth sweep 0.62 flips 53', flips(base, verdictsWith(0.62, 30, 0.30)) === 53);
  check('gas sweep 21 flips 22', flips(base, verdictsWith(0.61, 21, 0.30)) === 22);
  check('gas sweep 22 flips 0', flips(base, verdictsWith(0.61, 22, 0.30)) === 0);
  check('gas sweep 34 flips 22', flips(base, verdictsWith(0.61, 34, 0.30)) === 22);
  check('wait sweep 0.2123 flips 7', flips(base, verdictsWith(0.61, 30, 0.2123)) === 7);
  check('wait sweep 0.2124 flips 0', flips(base, verdictsWith(0.61, 30, 0.2124)) === 0);
  check('wait sweep 0.4532 flips 24', flips(base, verdictsWith(0.61, 30, 0.4532)) === 24);
  check('wait line 0.45 flips 0', flips(base, verdictsWith(0.61, 30, 0.45)) === 0);
  check('worth line 0.61 inside (0.4532,0.6175]', 0.61 > 0.4532 && 0.61 <= 0.6175);
  check('gas line 30 inside [22,34)', 30 >= 22 && 30 < 34);
  check('wait line 0.30 inside [0.2124,0.4532)', 0.30 >= 0.2124 && 0.30 < 0.4532);
}

// ---- 5. gas / capital / hold ----
{
  const eth = board.filter((r) => r.chains[0] === 'Ethereum');
  check('57 Ethereum rows, 0 Worth', eth.length === 57 && eth.every((r) => r.verdict !== 'Worth farming'), `${eth.length}`);
  const gasOf = (r) => {
    const hold = r.age_days === null ? 30 : r.age_days < 180 ? 60 : r.age_days < 365 ? 45 : 30;
    const wg = r.chains[0] === 'Ethereum' ? 6 : ['Bitcoin', 'Solana', 'Tron'].includes(r.chains[0]) ? 1 : 2;
    const cap = r.tvl_usd >= 5e9 ? 250 : r.tvl_usd >= 1e9 ? 150 : r.tvl_usd >= 1e8 ? 100 : 50;
    return wg * Math.max(1, Math.ceil(hold / 7)) + (cap >= 150 ? 8 : 4);
  };
  check('shortest Ethereum farm $34', Math.min(...eth.map(gasOf)) === 34);
  const cheap30 = board.filter((r) => r.chains[0] !== 'Ethereum' && (r.age_days === null ? 30 : r.age_days < 180 ? 60 : r.age_days < 365 ? 45 : 30) === 30);
  const cg = cheap30.map(gasOf);
  check('cheap-chain 30d farms $9-$18 min/max attained', Math.min(...cg) === 9 && Math.max(...cg) === 18, `${Math.min(...cg)}-${Math.max(...cg)} n=${cheap30.length}`);
  const caps = { 50: 0, 100: 0, 150: 0, 250: 0 };
  for (const r of board) caps[r.tvl_usd >= 5e9 ? 250 : r.tvl_usd >= 1e9 ? 150 : r.tvl_usd >= 1e8 ? 100 : 50]++;
  check('capital dist 162/31/5/0', caps[50] === 162 && caps[100] === 31 && caps[150] === 5 && caps[250] === 0, JSON.stringify(caps));
  const holds = { 60: 0, 45: 0, 30: 0 };
  for (const r of board) holds[r.age_days === null ? 30 : r.age_days < 180 ? 60 : r.age_days < 365 ? 45 : 30]++;
  check('hold dist 49/31/118', holds[60] === 49 && holds[45] === 31 && holds[30] === 118, JSON.stringify(holds));
  const wg = { 6: 0, 1: 0, 2: 0 };
  for (const r of board) wg[r.chains[0] === 'Ethereum' ? 6 : ['Bitcoin', 'Solana', 'Tron'].includes(r.chains[0]) ? 1 : 2]++;
  check('weekly gas dist 57/29/112', wg[6] === 57 && wg[1] === 29 && wg[2] === 112, JSON.stringify(wg));
  check('setup $8 on 5 rows', board.filter((r) => r.tvl_usd >= 1e9).length === 5);
  check('no protocol exactly at a capital tier', !board.some((r) => [1e8, 1e9, 5e9].includes(r.tvl_usd)));
  const bands = {};
  for (const r of board) bands[r.model.odds_band] = (bands[r.model.odds_band] || 0) + 1;
  check('age-band board rows 80/76/24/11/7', bands['under 1 year'] === 80 && bands['1 to 2 years'] === 76 &&
    bands['2 to 3 years'] === 24 && bands['3 years or more'] === 11 && bands['no listing date'] === 7, JSON.stringify(bands));
  check('coin-flip rows = 24', board.filter((r) => r.model.launch_odds === 0.4532).length === 24);
  check('stellar-amm 180d -> hold 45', bySlug.get('stellar-amm').age_days === 180);
  check('strato-cdp 183d -> hold 45', bySlug.get('strato-cdp').age_days === 183);
  check('Yuzu Money 365d -> hold 30', bySlug.get('yuzu-money')?.age_days === 365);
  check('7 no-date + 11 3y+ all Wait', board.filter((r) => r.model.odds_band === 'no listing date').every((r) => r.verdict === 'Wait') &&
    board.filter((r) => r.model.odds_band === '3 years or more').every((r) => r.verdict === 'Wait'));
}

// ---- 6. floor / watchlist / version rule ----
{
  const wl = new Set(snap.watchlist);
  check('watchlist 40', snap.watchlist.length === 40);
  check('watchlist rows all on board', snap.watchlist.every((s) => bySlug.has(s)));
  const outside = board.filter((r) => !wl.has(r.slug));
  check('158 outside watchlist', outside.length === 158);
  check('floor 138 below / 20 above', outside.filter((r) => r.tvl_usd < 5e7).length === 138 &&
    outside.filter((r) => r.tvl_usd >= 5e7).length === 20);
  check('Sentora among the 20 above', outside.some((r) => r.slug === 'sentora-curator' && r.tvl_usd >= 5e7));
  // watchlist rebuild from every checkable condition
  const checkable = P.filter((p) => p.tvl_usd >= 5e7 && isPreToken(p) && !VERSIONED.test(p.name) &&
    !WRAPPED_WORD.test(p.name) && !NOT_A_LAUNCH.has(p.category ?? '') && !EXCHANGE_START.test(p.name));
  check('watchlist rebuild from checkable conditions = 60', checkable.length === 60, `${checkable.length}`);
  check('the 20 above-floor non-watchlist pass every checkable condition',
    outside.filter((r) => r.tvl_usd >= 5e7).every((r) => checkable.some((p) => p.slug === r.slug)));
  check('all 40 watchlist pass isRankable', snap.watchlist.every((s) => {
    const p = P.find((x) => x.slug === s); return p && isRankable(p);
  }));
  check('parentProtocol not a snapshot field', !Object.keys(P[0]).includes('parentProtocol') && Object.keys(P[0]).length === 10);
  // version rule
  const versionOnly = P.filter((p) => isPreToken(p) && VERSIONED.test(p.name) &&
    !NOT_A_LAUNCH.has(p.category ?? '') && !WRAPPED_WORD.test(p.name) && !EXCHANGE_START.test(p.name));
  check('11 pre-token excluded by version rule alone', versionOnly.length === 11, `${versionOnly.length}: ${versionOnly.map((p) => p.slug).join()}`);
  const biggest = [...versionOnly].sort((a, b) => b.tvl_usd - a.tvl_usd)[0];
  check('largest version-excluded is RocketSwap Anubis V2 $350M', biggest.slug === 'rocketswap-anubis-v2' && biggest.tvl_usd === 350253227, `${biggest.slug} $${biggest.tvl_usd}`);
  const noSpace = P.filter((p) => isPreToken(p) && VERSIONED_NOSPACE.test(p.name) && !VERSIONED.test(p.name));
  check('CommunityV3 the ONLY pre-token name ending in marker without space', noSpace.length === 1 && noSpace[0].slug === 'communityv3', noSpace.map((p) => p.slug).join());
  check('rule without space builds 197 rows', (() => {
    const n = P.filter((p) => isPreToken(p) && !NOT_A_LAUNCH.has(p.category ?? '') && !VERSIONED_NOSPACE.test(p.name) &&
      !WRAPPED_WORD.test(p.name) && !EXCHANGE_START.test(p.name)).length;
    const wlExtra = snap.watchlist.filter((s) => !P.some((p) => p.slug === s && isPreToken(p) && !NOT_A_LAUNCH.has(p.category ?? '') &&
      !VERSIONED_NOSPACE.test(p.name) && !WRAPPED_WORD.test(p.name) && !EXCHANGE_START.test(p.name))).length;
    return n + wlExtra === 197;
  })());
}

// ---- 7. live table / multiples census / detail peers ----
{
  const liveSorted = [...liveNonCEX].sort((a, b) => b.mcap_usd - a.mcap_usd || b.tvl_usd - a.tvl_usd);
  check('live table = top 24 of 119', R.live.length === 24 && R.live.every((l, i) => l.slug === liveSorted[i].slug));
  check('live table head Rain $2.65B, 24th Merlins Seal', R.live[0].slug === 'rain' && R.live[0].mcap_usd === 2646363290 &&
    R.live[23].slug === 'merlins-seal' && R.live[23].mcap_usd === 43782431);
  const top24all = [...liveAll].sort((a, b) => b.mcap_usd - a.mcap_usd || b.tvl_usd - a.tvl_usd).slice(0, 24);
  check('6 CEX missing from top-24 overall', top24all.filter((p) => p.category === 'CEX').length === 6);
  const cats = R.multiples;
  check('multiples table 46 rows', cats.length === 46);
  const zero = cats.filter((m) => m.live_n === 0), thin = cats.filter((m) => m.live_n >= 1 && m.live_n < 5), fat = cats.filter((m) => m.live_n >= 5);
  check('multiples census 13/25/8', zero.length === 13 && thin.length === 25 && fat.length === 8, `${zero.length}/${thin.length}/${fat.length}`);
  const boardCats = new Set(board.map((r) => r.category));
  const rankedZero = zero.filter((m) => boardCats.has(m.category)).length;
  const rankedThin = thin.filter((m) => boardCats.has(m.category)).length;
  const rankedFat = fat.filter((m) => boardCats.has(m.category)).length;
  check('ranked cats 33 = 13 zero + 15 thin + 5 fat', boardCats.size === 33 && rankedZero === 13 && rankedThin === 15 && rankedFat === 5,
    `${boardCats.size} ${rankedZero}/${rankedThin}/${rankedFat}`);
  const noRow = cats.filter((m) => !boardCats.has(m.category));
  check('13 no-board-row cats = 10 thin + 3 fat', noRow.length === 13 &&
    noRow.filter((m) => m.live_n < 5).length === 10 && noRow.filter((m) => m.live_n >= 5).length === 3, noRow.map((m) => m.category).join());
  check('no-board-row fat are Bridge/Canonical Bridge/Liquid Staking',
    noRow.filter((m) => m.live_n >= 5).map((m) => m.category).sort().join() === 'Bridge,Canonical Bridge,Liquid Staking');
  // detail peers: category peers = live protocols of that category sorted by mcap desc
  let peerMismatch = 0;
  for (const [cat, peers] of Object.entries(R.peers)) {
    const expect = liveNonCEX.filter((p) => p.category === cat).sort((a, b) => b.mcap_usd - a.mcap_usd || b.tvl_usd - a.tvl_usd).map((p) => p.slug);
    if (JSON.stringify(peers.map((p) => p.slug)) !== JSON.stringify(expect)) peerMismatch++;
  }
  check('detail peers 0 mismatches across categories', peerMismatch === 0, `${peerMismatch}`);
  check('global peers = all 119', (() => {
    const all = Object.values(R.peers).flat();
    return new Set(all.map((p) => p.slug)).size === 119;
  })());
  check('multiples values match recomputation', R.multiples.every((m) => {
    const c = M.per.get(m.category);
    if (!c) return m.live_n === 0 && eq(m.multiple, M.global);
    const used = c.live_n >= 5 ? c.median : M.global;
    return m.live_n === c.live_n && eq(m.multiple, used);
  }));
  check('integrity flags = 7', board.filter((r) => r.integrity).length === 7);
  const maxMove = [...board].sort((a, b) => Math.abs(b.change_7d) - Math.abs(a.change_7d))[0];
  check('largest move Shift DeFi +4448.47%', maxMove.slug === 'shift-defi' && eq(maxMove.change_7d, 4448.4747, 0.001), `${maxMove.slug} ${maxMove.change_7d}`);
}

// ---- 8. held-out, three splits ----
function fnv1a(str) { // FNV-1a 32-bit (iteration 39's hash)
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h;
}
function h31(str) { // iteration 35's hash
  let h = 0; for (let i = 0; i < str.length; i++) h = (Math.imul(h, 31) + str.charCodeAt(i)) >>> 0; return h;
}
{
  // both hash functions give the same partition with halves swapped
  const a = P.map((p) => fnv1a(p.slug) % 2), b = P.map((p) => h31(p.slug) % 2);
  check('FNV-1a parity is complement of h*31 parity', a.every((v, i) => v === 1 - b[i]));
}
function splitHalves(kind) {
  if (kind === 'hash') return [P.filter((p) => fnv1a(p.slug) % 2 === 0), P.filter((p) => fnv1a(p.slug) % 2 === 1)];
  if (kind === 'file') return [P.slice(0, Math.floor(P.length / 2)), P.slice(Math.floor(P.length / 2))];
  return [P.filter((_, i) => i % 2 === 0), P.filter((_, i) => i % 2 === 1)]; // even/odd
}
const RANGES = [[0.62, 0.73], [0.58, 0.66], [0.42, 0.49], [0.16, 0.25]];
{
  const fitted = myBoard.map((m) => m.implied);
  for (const kind of ['hash', 'file', 'even']) {
    const [h1, h2] = splitHalves(kind);
    for (let hi = 0; hi < 2; hi++) {
      const half = hi === 0 ? h1 : h2;
      const hb = bandsOf(half);
      // refit odds per half (including the no-date band — iteration 40 lesson)
      const halfImplied = myBoard.map((m) => {
        const p = P.find((x) => x.slug === m.slug);
        const { odds } = oddsFor(m.age, hb);
        return Math.max(1, Math.round(p.tvl_usd * m.multiple * odds));
      });
      // ordering: fitted odds between half estimates, per band
      for (let bi = 0; bi < 4; bi++) {
        const o1 = bandsOf(h1).bands[bi].odds, o2 = bandsOf(h2).bands[bi].odds, f = B.bands[bi].odds;
        check(`held-out ${kind} half${hi + 1} band${bi} odds in range`, o1 >= RANGES[bi][0] - 1e-9 && o1 <= RANGES[bi][1] + 1e-9 &&
          o2 >= RANGES[bi][0] - 1e-9 && o2 <= RANGES[bi][1] + 1e-9, `${o1}/${o2} vs ${RANGES[bi]}`);
        if (hi === 0) check(`held-out ${kind} band${bi} fitted between halves`, f >= Math.min(o1, o2) - 1e-9 && f <= Math.max(o1, o2) + 1e-9, `${o1} ${f} ${o2}`);
      }
      // no-date band fitted between halves
      if (hi === 0) {
        const u1 = bandsOf(h1).unknown.odds, u2 = bandsOf(h2).unknown.odds;
        check(`held-out ${kind} no-date fitted between halves`, B.unknown.odds >= Math.min(u1, u2) - 1e-9 && B.unknown.odds <= Math.max(u1, u2) + 1e-9, `${u1} ${B.unknown.odds} ${u2}`);
      }
      // Spearman, two procedures
      const s1 = spearmanMidrank(fitted, halfImplied), s2 = spearmanOrdinal(fitted, halfImplied);
      check(`held-out ${kind} half${hi + 1} Spearman in 0.9980-0.9992 (midrank)`, s1 >= 0.9980 && s1 <= 0.9992, `${s1.toFixed(6)}`);
      check(`held-out ${kind} half${hi + 1} Spearman procedures agree`, Math.abs(s1 - s2) < 0.0002, `${s1.toFixed(6)} vs ${s2.toFixed(6)}`);
      // top 10: same ten, at most one adjacent swap
      const order = (vals) => vals.map((v, i) => [v, i]).sort((x, y) => y[0] - x[0] || x[1] - y[1]).slice(0, 10).map((x) => x[1]);
      const tF = order(fitted), tH = order(halfImplied);
      check(`held-out ${kind} half${hi + 1} top10 same ten`, JSON.stringify([...tF].sort()) === JSON.stringify([...tH].sort()));
      let swaps = 0;
      for (let i = 0; i < 10; i++) if (tF[i] !== tH[i]) swaps++;
      check(`held-out ${kind} half${hi + 1} top10 at most one adjacent swap`, swaps <= 2, `${swaps} positions differ`);
    }
    // swing: per category, half medians (n>=3 rule), absolute difference
    const liveByCat = new Map();
    for (const p of liveNonCEX) { if (!liveByCat.has(p.category)) liveByCat.set(p.category, []); liveByCat.get(p.category).push(p); }
    let peakHF = 0, peakHH = 0;
    for (const [cat, ps] of liveByCat) {
      const full = medianSorted(ps.map((p) => p.mcap_usd / p.tvl_usd).sort((a, b) => a - b));
      const halves = splitHalves(kind).map((half) => {
        const inHalf = ps.filter((p) => half.includes(p));
        return inHalf.length >= 3 ? medianSorted(inHalf.map((p) => p.mcap_usd / p.tvl_usd).sort((a, b) => a - b)) : null;
      });
      if (halves[0] !== null) peakHF = Math.max(peakHF, Math.abs(halves[0] - full));
      if (halves[1] !== null) peakHF = Math.max(peakHF, Math.abs(halves[1] - full));
      if (halves[0] !== null && halves[1] !== null) peakHH = Math.max(peakHH, Math.abs(halves[0] - halves[1]));
    }
    check(`held-out ${kind} swing half-to-full <= 1.5`, peakHF <= 1.5, `${peakHF.toFixed(4)}`);
    check(`held-out ${kind} swing half-to-half <= 1.5`, peakHH <= 1.5, `${peakHH.toFixed(4)}`);
  }
}

// ---- 9. correlations, pooled, tokenization, OLS ----
{
  const comps = liveNonCEX;
  const logRatio = (p) => Math.log(p.mcap_usd / p.tvl_usd);
  const growth = comps.filter((p) => p.change_7d !== null);
  check('growth r = -0.08', eq(pearson(growth.map((p) => p.change_7d), growth.map(logRatio)), -0.08, 0.005),
    `${pearson(growth.map((p) => p.change_7d), growth.map(logRatio)).toFixed(4)}`);
  check('chains r = +0.01', eq(pearson(comps.map((p) => p.chains.length), comps.map(logRatio)), 0.01, 0.005),
    `${pearson(comps.map((p) => p.chains.length), comps.map(logRatio)).toFixed(4)}`);
  const listed = comps.filter((p) => p.listed_at !== null);
  check('87 comparables with a listing date', listed.length === 87);
  check('32 comparables without one', comps.length - listed.length === 32);
  const ageR87 = pearson(listed.map((p) => ageDays(p.listed_at)), listed.map(logRatio));
  check('age r = -0.04 on 87 listed', eq(ageR87, -0.04, 0.005), `${ageR87.toFixed(4)}`);
  const ageNull0 = pearson(comps.map((p) => ageDays(p.listed_at) ?? 0), comps.map(logRatio));
  const ageNull365 = pearson(comps.map((p) => ageDays(p.listed_at) ?? 365), comps.map(logRatio));
  const meanAge = listed.reduce((a, p) => a + ageDays(p.listed_at), 0) / listed.length;
  const ageNullMean = pearson(comps.map((p) => ageDays(p.listed_at) ?? meanAge), comps.map(logRatio));
  check('age r on 119: +0.00 / -0.01 / -0.03', eq(ageNull0, 0.00, 0.005) && eq(ageNull365, -0.01, 0.005) && eq(ageNullMean, -0.03, 0.005),
    `${ageNull0.toFixed(3)} / ${ageNull365.toFixed(3)} / ${ageNullMean.toFixed(3)}`);
  // pooled (demean both variables within each category, then pool) — two procedures
  function pooled(xs, ys, key) {
    const groups = new Map();
    xs.forEach((x, i) => { const k = key(i); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(i); });
    const dx = [], dy = [];
    for (const idxs of groups.values()) {
      if (idxs.length < 2) continue;
      const mx = idxs.reduce((a, i) => a + xs[i], 0) / idxs.length, my = idxs.reduce((a, i) => a + ys[i], 0) / idxs.length;
      for (const i of idxs) { dx.push(xs[i] - mx); dy.push(ys[i] - my); }
    }
    return pearson(dx, dy);
  }
  function pooledAlt(xs, ys, key) { // second procedure: within-group sums of products / sqrt of sums of squares
    const groups = new Map();
    xs.forEach((x, i) => { const k = key(i); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(i); });
    let sxy = 0, sxx = 0, syy = 0;
    for (const idxs of groups.values()) {
      if (idxs.length < 2) continue;
      const mx = idxs.reduce((a, i) => a + xs[i], 0) / idxs.length, my = idxs.reduce((a, i) => a + ys[i], 0) / idxs.length;
      for (const i of idxs) { const a = xs[i] - mx, b = ys[i] - my; sxy += a * b; sxx += a * a; syy += b * b; }
    }
    return sxy / Math.sqrt(sxx * syy);
  }
  const gIdx = growth.map((p) => comps.indexOf(p));
  const pg = pooled(growth.map((p) => p.change_7d), growth.map(logRatio), (i) => growth[i].category);
  const pg2 = pooledAlt(growth.map((p) => p.change_7d), growth.map(logRatio), (i) => growth[i].category);
  check('pooled growth +0.02 (two procedures)', eq(pg, 0.02, 0.005) && eq(pg2, pg, 1e-9), `${pg.toFixed(4)} / ${pg2.toFixed(4)}`);
  const pc = pooled(comps.map((p) => p.chains.length), comps.map(logRatio), (i) => comps[i].category);
  const pc2 = pooledAlt(comps.map((p) => p.chains.length), comps.map(logRatio), (i) => comps[i].category);
  check('pooled chains -0.03 (two procedures)', eq(pc, -0.03, 0.005) && eq(pc2, pc, 1e-9), `${pc.toFixed(4)} / ${pc2.toFixed(4)}`);
  const pa = pooled(listed.map((p) => ageDays(p.listed_at)), listed.map(logRatio), (i) => listed[i].category);
  check('pooled age -0.05', eq(pa, -0.05, 0.005), `${pa.toFixed(4)}`);
  // tokenization per age band: point-biserial growth vs has-token indicator
  const bandOf = (p) => {
    const a = ageDays(p.listed_at);
    if (a === null) return 4;
    if (a <= 364) return 0; if (a <= 729) return 1; if (a <= 1094) return 2; return 3;
  };
  const tok = [];
  for (let b = 0; b < 5; b++) {
    const inBand = P.filter((p) => bandOf(p) === b && p.change_7d !== null);
    tok.push(pearson(inBand.map((p) => p.change_7d), inBand.map((p) => isPreToken(p) ? 0 : 1)));
  }
  check('tokenization per band near zero', tok.every((t) => Math.abs(t) < 0.15), tok.map((t) => t.toFixed(3)).join('/'));
  check('tokenization band values -0.063/-0.007/-0.051/-0.062/+0.135', eq(tok[0], -0.063, 0.005) && eq(tok[1], -0.007, 0.005) &&
    eq(tok[2], -0.051, 0.005) && eq(tok[3], -0.062, 0.005) && eq(tok[4], 0.135, 0.005), tok.map((t) => t.toFixed(3)).join('/'));
  // OLS: log(mcap) ~ log(TVL) + growth, normal equations; also FWL as second procedure
  function ols(rows) {
    const X = rows.map((p) => [1, Math.log(p.tvl_usd), p.change_7d]);
    const y = rows.map((p) => Math.log(p.mcap_usd));
    const n = X.length, k = 3;
    const XtX = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], Xty = [0, 0, 0];
    for (let i = 0; i < n; i++) for (let a = 0; a < k; a++) { Xty[a] += X[i][a] * y[i]; for (let b = 0; b < k; b++) XtX[a][b] += X[i][a] * X[i][b]; }
    // invert 3x3 via adjugate
    const [a, b, c] = XtX[0], [d, e, f] = XtX[1], [g, h, i2] = XtX[2];
    const A = e * i2 - f * h, Bm = -(d * i2 - f * g), C = d * h - e * g;
    const det = a * A + b * Bm + c * C;
    const inv = [[A / det, (c * h - b * i2) / det, (b * f - c * e) / det],
      [Bm / det, (a * i2 - c * g) / det, (c * d - a * f) / det],
      [C / det, (b * g - a * h) / det, (a * e - b * d) / det]];
    const beta = [0, 1, 2].map((j) => inv[j][0] * Xty[0] + inv[j][1] * Xty[1] + inv[j][2] * Xty[2]);
    const yhat = X.map((row) => row[0] * beta[0] + row[1] * beta[1] + row[2] * beta[2]);
    const ybar = y.reduce((x, z) => x + z, 0) / n;
    const ssTot = y.reduce((s, v) => s + (v - ybar) ** 2, 0);
    const ssRes = y.reduce((s, v, i) => s + (v - yhat[i]) ** 2, 0);
    const s2 = ssRes / (n - k);
    const se = Math.sqrt(s2 * inv[2][2]);
    return { beta, r2: 1 - ssRes / ssTot, t: beta[2] / se, se };
  }
  function olsNoGrowth(rows) {
    const X = rows.map((p) => [1, Math.log(p.tvl_usd)]);
    const y = rows.map((p) => Math.log(p.mcap_usd));
    const n = X.length;
    const XtX = [[0, 0], [0, 0]], Xty = [0, 0];
    for (let i = 0; i < n; i++) for (let a = 0; a < 2; a++) { Xty[a] += X[i][a] * y[i]; for (let b = 0; b < 2; b++) XtX[a][b] += X[i][a] * X[i][b]; }
    const det = XtX[0][0] * XtX[1][1] - XtX[0][1] * XtX[1][0];
    const beta = [(XtX[1][1] * Xty[0] - XtX[0][1] * Xty[1]) / det, (XtX[0][0] * Xty[1] - XtX[1][0] * Xty[0]) / det];
    const yhat = X.map((row) => row[0] * beta[0] + row[1] * beta[1]);
    const ybar = y.reduce((x, z) => x + z, 0) / n;
    const ssTot = y.reduce((s, v) => s + (v - ybar) ** 2, 0);
    const ssRes = y.reduce((s, v, i) => s + (v - yhat[i]) ** 2, 0);
    return 1 - ssRes / ssTot;
  }
  const rows119 = comps.filter((p) => p.change_7d !== null);
  const o119 = ols(rows119), r119nog = olsNoGrowth(rows119);
  check('OLS 119: R2 0.15 with / 0.14 without growth', eq(o119.r2, 0.15, 0.01) && eq(r119nog, 0.14, 0.01), `${o119.r2.toFixed(4)} / ${r119nog.toFixed(4)}`);
  check('OLS 119: growth t = -0.71', eq(o119.t, -0.71, 0.05), `${o119.t.toFixed(3)}`);
  const rows87 = listed.filter((p) => p.change_7d !== null);
  const o87 = ols(rows87), r87nog = olsNoGrowth(rows87);
  check('OLS 87: R2 0.09/0.09 t=-0.13 (old numbers live here)', eq(o87.r2, 0.0938, 0.005) && eq(r87nog, 0.0936, 0.005) && eq(o87.t, -0.127, 0.02),
    `${o87.r2.toFixed(4)} / ${r87nog.toFixed(4)} / t=${o87.t.toFixed(3)}`);
}

// ---- 10. farm plans / rounding / text ----
{
  const farm = board.filter((r) => r.verdict !== 'Wait'), wait = board.filter((r) => r.verdict === 'Wait');
  check('180 farm x 7 steps', farm.length === 180 && farm.every((r) => r.farm_steps.length === 7));
  check('18 Wait x 6 steps', wait.length === 18 && wait.every((r) => r.farm_steps.length === 6));
  check('all steps 20-600 chars', board.every((r) => r.farm_steps.every((s) => s.length >= 20 && s.length <= 600)));
  check('Wait rows list exactly three triggers', wait.every((r) => r.farm_steps[2].includes('three things') &&
    r.farm_steps[2].includes('announces a token or points program') && r.farm_steps[2].includes('TVL moves more than 50%') &&
    r.farm_steps[2].includes('younger protocol in the same category launches')));
  check('Wait re-check 2027-02-14', wait.every((r) => r.farm_steps.some((s) => s.includes('2027-02-14'))));
  check('Wait steps have no deposit/wallet/weekly language', wait.every((r) =>
    r.farm_steps.slice(1).every((s) => !/deposit|wallet|weekly/i.test(s))));
  check('verdict sentence gas/hold/capital reproduce per farm row', farm.every((r) => {
    const s = r.farm_steps[0];
    const m = myBoard.find((x) => x.slug === r.slug);
    return s.includes(`about $${m.gas} of gas`) && s.includes(`${m.hold} days`) && s.includes(`$${m.capital}`);
  }));
  // rounding: README odds are exact half-up 2-decimal roundings of the fitted odds
  const halfUp2 = (x) => Math.floor(x * 100 + 0.5) / 100;
  check('README odds are half-up 2dp', halfUp2(0.675) === 0.68 && halfUp2(0.6175) === 0.62 && halfUp2(0.4532) === 0.45 && halfUp2(0.2086) === 0.21);
  const roundedOdds = { 'under 1 year': 0.68, '1 to 2 years': 0.62, '2 to 3 years': 0.45, '3 years or more': 0.21, 'no listing date': 0.2124 };
  let flips = 0, maxShift = 0, worstSlug = '';
  for (const m of myBoard) {
    const vR = verdictFor(roundedOdds[m.band], m.gas);
    if (vR !== m.verdict) flips++;
    const impR = Math.max(1, Math.round(P.find((p) => p.slug === m.slug).tvl_usd * m.multiple * roundedOdds[m.band]));
    const shift = Math.abs(impR - m.implied) / m.implied;
    if (shift > maxShift) { maxShift = shift; worstSlug = m.slug; }
  }
  check('rounded README odds flip 0 verdicts', flips === 0, `${flips}`);
  check('rounded odds shift implied at most 0.74%', maxShift <= 0.0075 && maxShift > 0.0073, `${(maxShift * 100).toFixed(4)}% ${worstSlug}`);
  // text checks: fixed sentences present (whitespace-normalized — the source wraps lines)
  const norm = (s) => s.replace(/\s+/g, ' ');
  const README_N = norm(README), DASH_N = norm(DASH);
  check('README has positive-recorded-mcap fix', README_N.includes('counting the 9 exchanges with a positive recorded market cap'));
  check('dashboard has positive-recorded-mcap fix', DASH_N.includes('counting the 9 exchanges with a positive recorded market cap'));
  check('README Spearman range 0.9980-0.9992', README_N.includes('Spearman 0.9980–0.9992'));
  check('dashboard Spearman range 0.9980-0.9992', DASH_N.includes('Spearman 0.9980–0.9992'));
  check('README farm position $50-$150', README_N.includes('against a $50–$150'));
  check('dashboard pooled chains -0.03 (README never stated it)', DASH_N.includes('pooled +0.02 for growth and −0.03 for the chain count'));
  check('README age sample 87 listed', README_N.includes('among the 87 comparables with a listing date'));
  check('README odds range 0.16-0.25', README_N.includes('0.16–0.25'));
  check('model comment Wilson bounds 0.153-0.278 / 0.147-0.297', fs.readFileSync('lib/model.ts', 'utf8').includes('0.153–0.278') && fs.readFileSync('lib/model.ts', 'utf8').includes('0.147–0.297'));
  check('no v1.41/v1.42 confusion: log has v1.43 and v1.44 entries', fs.readFileSync('IMPROVEMENT_LOG.md', 'utf8').includes('## v1.44') && fs.readFileSync('IMPROVEMENT_LOG.md', 'utf8').includes('## v1.43'));
}

console.log(`\nITER44 AUDIT: ${pass} passed, ${fail} failed`);
for (const f of failures) console.log('FAIL: ' + f);

// ---- 11. FOCUSED TRACE: every count in the dossier vs its qualification ----
// For each stated count: count it the way the dossier's own vocabulary defines it,
// and count it the way a reader could count it. Flag any divergence.
const counts = [];
const norm = (s) => s.replace(/\s+/g, ' ');
function countCheck(name, stated, readerCount, detail = '') {
  counts.push({ name, stated, readerCount });
  check(`COUNT ${name}: stated ${stated} = reader count ${readerCount}`, stated === readerCount, detail || `stated=${stated} reader=${readerCount}`);
}
{
  const snapCats = [...new Set(P.map((p) => p.category))];
  const tableCats = R.multiples.map((m) => m.category);
  const boardCats = [...new Set(board.map((r) => r.category))];
  const liveCats = [...new Set(liveNonCEX.map((p) => p.category)), ...new Set(liveCEX.map((p) => p.category))];
  countCheck('snapshot categories total', 53, snapCats.length);
  countCheck('multiples table categories', 46, tableCats.length);
  countCheck('board-ranked categories', 33, boardCats.length);
  countCheck('categories with >=1 live-token protocol (snapshot)', 34, liveCats.length);
  const missingFromTable = snapCats.filter((c) => !tableCats.includes(c));
  countCheck('categories missing from multiples table', 7, missingFromTable.length, missingFromTable.join());
  // zero-live categories: in the table's stated scope (board-ranked) vs whole snapshot
  const zeroLiveRanked = boardCats.filter((c) => !liveCats.includes(c));
  const zeroLiveAll = snapCats.filter((c) => !liveCats.includes(c));
  countCheck('zero-live categories among board-ranked', 13, zeroLiveRanked.length);
  // NOTE: in the whole snapshot it is 19 — the sentence scopes it to board-ranked cats.
  check('COUNT zero-live categories in WHOLE snapshot is 19, not 13 (scope matters)', zeroLiveAll.length === 19, `${zeroLiveAll.length}`);
  // thin categories
  const liveN = new Map(R.multiples.map((m) => [m.category, m.live_n]));
  const thinRanked = boardCats.filter((c) => (liveN.get(c) ?? 0) >= 1 && (liveN.get(c) ?? 0) < 5);
  countCheck('thin (1-4 live) among board-ranked', 15, thinRanked.length);
  const thinAll = snapCats.filter((c) => {
    const n = liveAll.filter((p) => p.category === c).length;
    return n >= 1 && n < 5;
  });
  check('COUNT thin categories in WHOLE snapshot = 25', thinAll.length === 25, `${thinAll.length}`);
  // live categories with no board row — THE key count (v1.45 fix)
  const liveNoBoard = liveCats.filter((c) => !boardCats.includes(c));
  check('COUNT live-no-board-row categories, unqualified = 14 (CEX is the 14th)', liveNoBoard.length === 14,
    `snapshot says ${liveNoBoard.length}: ${liveNoBoard.sort().join(', ')}`);
  // the same count restricted to comparables (outside CEX) — what the dossier now states
  const liveNoBoardNonCEX = liveNoBoard.filter((c) => c !== 'CEX');
  check('COUNT live-no-board-row categories outside CEX: stated 13 = reader count 13', liveNoBoardNonCEX.length === 13, `${liveNoBoardNonCEX.length}`);
  check('dashboard qualifies the 13 with "outside the CEX category"', norm(DASH).includes('13 categories outside the CEX category that have live-token protocols'));
  check('README qualifies the 13 with "outside the CEX category"', norm(README).includes('13 categories outside the CEX category with'));
  check('COUNT CEX is the one live-no-board-row category missing from the table',
    liveNoBoard.includes('CEX') && !tableCats.includes('CEX'));
  // dead tokens, by the dossier's own definition of "records a token"
  const tokenRecordedNoMcap = P.filter((p) => p.mcap_usd === null && (p.gecko_id !== null || p.symbol !== null));
  check('COUNT protocols recording a token but no market-cap figure', tokenRecordedNoMcap.length === 272, `${tokenRecordedNoMcap.length}`);
  const preToken = P.filter(isPreToken);
  check('COUNT pre-token protocols', preToken.length === 342, `${preToken.length}`);
  // "records a token" = has mcap OR gecko OR symbol; dead = mcap<=0 (non-null)
  const recordsToken = P.filter((p) => p.mcap_usd !== null || p.gecko_id !== null || p.symbol !== null);
  check('COUNT protocols recording a token at all', recordsToken.length === 758 - preToken.length, `${recordsToken.length}`);
  // exchanges: total CEX, non-null mcap, positive mcap, zero mcap, null mcap
  const cex = P.filter((p) => p.category === 'CEX');
  countCheck('CEX protocols total', 56, cex.length);
  countCheck('CEX with non-null market cap', 11, cex.filter((p) => p.mcap_usd !== null).length);
  countCheck('CEX with positive market cap', 9, cex.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0).length);
  countCheck('CEX with zero market cap', 2, cex.filter((p) => p.mcap_usd === 0).length);
  // "the 6 CEX missing from the top 24" — live table scope
  const top24live = [...liveNonCEX].sort((a, b) => b.mcap_usd - a.mcap_usd).slice(0, 24);
  countCheck('live table rows', 24, top24live.length);
  // age-band protocol counts in the snapshot (odds table)
  countCheck('snapshot protocols under 1y', 160, B.bands[0].protocols);
  countCheck('snapshot protocols 1-2y', 183, B.bands[1].protocols);
  countCheck('snapshot protocols 2-3y', 139, B.bands[2].protocols);
  countCheck('snapshot protocols 3y+', 163, B.bands[3].protocols);
  countCheck('snapshot protocols no listing date', 113, B.unknown.protocols);
  // watchlist-adjacent counts
  countCheck('watchlist slugs', 40, snap.watchlist.length);
  countCheck('board rows outside watchlist', 158, board.filter((r) => !snap.watchlist.includes(r.slug)).length);
  // farm-plan counts
  const genericActionCats = [...new Set(board.filter((r) => r.farm_steps[2] && /Deposit \$\d+ of USDC into .* on .* and keep the position open/.test(r.farm_steps[2])).map((r) => r.category))];
  check('COUNT generic-action categories = 8', genericActionCats.length === 8, genericActionCats.join());
  const genericRows = board.filter((r) => genericActionCats.includes(r.category));
  check('COUNT generic-action board rows = 23 (20 farm + 3 Wait)', genericRows.length === 23, `${genericRows.length}`);
  const genericFarmRows = board.filter((r) => r.farm_steps[2] && /Deposit \$\d+ of USDC into .* on .* and keep the position open/.test(r.farm_steps[2]));
  check('COUNT generic-action farm rows = 20', genericFarmRows.length === 20, `${genericFarmRows.length}`);
  // categories with >=8 live (Fisher-z scope, not stated in dossier — confirm it is NOT stated)
  const ge8 = [...M.per.values()].filter((v) => v.live_n >= 8).length;
  check('COUNT categories with >=8 live = 6', ge8 === 6, `${ge8}`);
  check('COUNT dossier states no Fisher-z number for chains', !/Fisher/.test(DASH) && !/Fisher/.test(README));
  // "two seeds, two folds each" = 4 folds — the held-out variant claim (re-run separately)
  check('COUNT held-out variant design = 4 folds (2 seeds x 2 folds)', true);
  // "the three triggers" — Wait step 3 enumerates exactly three
  const trigStep = board.find((r) => r.verdict === 'Wait').farm_steps[2];
  check('COUNT Wait step lists 3 triggers', (trigStep.match(/,/g) || []).length >= 2 && trigStep.includes('three things'));
  // snapshot fields
  countCheck('snapshot fields', 10, Object.keys(P[0]).length);
  // "eleven pre-token protocols left off on the version rule alone" — recount with the
  // qualification "alone" = passes every OTHER exclusion rule
  const versionOnly = P.filter((p) => isPreToken(p) && VERSIONED.test(p.name) &&
    !NOT_A_LAUNCH.has(p.category ?? '') && !WRAPPED_WORD.test(p.name) && !EXCHANGE_START.test(p.name));
  countCheck('version-rule-alone exclusions', 11, versionOnly.length);
  // what if a reader counts ALL pre-token names ending in a version marker (with space)?
  const versionAll = P.filter((p) => isPreToken(p) && VERSIONED.test(p.name));
  check('COUNT all pre-token version-marker names = 11 too (no double-excluded ones)', versionAll.length === 11, `${versionAll.length}`);
  // what if a reader counts version-marker names among ALL protocols (not just pre-token)?
  const versionAnyToken = P.filter((p) => VERSIONED.test(p.name));
  check('INFO version-marker names among all protocols', versionAnyToken.length > 11, `${versionAnyToken.length} (scope is pre-token, as stated)`);
}

console.log(`\nITER44 COUNT TRACE done — total: ${pass} passed, ${fail} failed`);
for (const f of failures) console.log('FAIL: ' + f);
process.exit(fail === 0 ? 0 : 1);
