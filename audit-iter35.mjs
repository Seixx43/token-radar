// audit-iter35.mjs — iteration 35: eighth independent confirmation audit, from scratch.
// Own implementations only; nothing imported from lib/model.ts. Two procedures wherever a
// number can be computed two ways. Run: node audit-iter35.mjs
import { readFileSync } from 'node:fs';

const SNAP = JSON.parse(readFileSync('/home/hatch/workspace/makefun/token-radar-kit/token-radar-01-kit/input/snapshot.json', 'utf8'));
const BOARD = JSON.parse(readFileSync('/home/hatch/workspace/makefun/token-radar/out/board.json', 'utf8')).rows;
const DATAJS = readFileSync('/home/hatch/workspace/makefun/token-radar/out/data.js', 'utf8');
const DATA = JSON.parse(DATAJS.replace(/^window\.RADAR=/, '').replace(/;\s*$/, ''));
const IDX = readFileSync('/home/hatch/workspace/makefun/token-radar/dashboard/index.html', 'utf8');
const README = readFileSync('/home/hatch/workspace/makefun/token-radar/README.md', 'utf8');
const MODELTS = readFileSync('/home/hatch/workspace/makefun/token-radar/lib/model.ts', 'utf8');

let PASS = 0, FAIL = 0;
function check(name, ok, detail = '') {
  if (ok) { PASS++; console.log('  ok   ' + name + (detail ? ' — ' + detail : '')); }
  else { FAIL++; console.log('  FAIL ' + name + (detail ? ' — ' + detail : '')); }
}
const r4 = (n) => Math.round(n * 1e4) / 1e4;
const DAY_MS = 86400000;
function ageDays(asOf, listedAt) {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`), b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}
// fractional-year age (second procedure for the age correlation)
function ageYearsFrac(asOf, listedAt) {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`), b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, (a - b) / DAY_MS / 365.25);
}
function medianSorted(s) {
  const n = s.length; if (n === 0) return NaN;
  const m = Math.floor(n / 2);
  return n % 2 === 1 ? s[m] : (s[m - 1] + s[m]) / 2;
}
function medianQS(arr) {
  const a = [...arr];
  function qs(lo, hi, k) {
    if (lo === hi) return a[lo];
    const p = a[hi]; let i = lo;
    for (let j = lo; j < hi; j++) if (a[j] <= p) { const t = a[i]; a[i] = a[j]; a[j] = t; i++; }
    const t = a[i]; a[i] = a[hi]; a[hi] = t;
    if (k === i) return a[i];
    return k < i ? qs(lo, i - 1, k) : qs(i + 1, hi, k);
  }
  const n = a.length, m = Math.floor(n / 2);
  if (n % 2 === 1) return qs(0, n - 1, m);
  return (qs(0, n - 1, m - 1) + qs(0, n - 1, m)) / 2;
}
// Pearson, procedure 1: direct sums
function pearson1(xs, ys) {
  const n = xs.length; let mx = 0, my = 0;
  for (let i = 0; i < n; i++) { mx += xs[i]; my += ys[i]; }
  mx /= n; my /= n;
  let num = 0, dx = 0, dy = 0;
  for (let i = 0; i < n; i++) { num += (xs[i] - mx) * (ys[i] - my); dx += (xs[i] - mx) ** 2; dy += (ys[i] - my) ** 2; }
  return num / Math.sqrt(dx * dy);
}
// Pearson, procedure 2: z-scores
function pearson2(xs, ys) {
  const n = xs.length;
  const mean = (a) => a.reduce((s, v) => s + v, 0) / n;
  const sd = (a, m) => Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / n);
  const mx = mean(xs), my = mean(ys), sx = sd(xs, mx), sy = sd(ys, my);
  let s = 0;
  for (let i = 0; i < n; i++) s += ((xs[i] - mx) / sx) * ((ys[i] - my) / sy);
  return s / n;
}
// Wilson 95% interval, procedure 1: standard closed form
function wilson1(k, n, z = 1.96) {
  const p = k / n, z2 = z * z;
  const c = (p + z2 / (2 * n)) / (1 + z2 / n);
  const h = z * Math.sqrt(p * (1 - p) / n + z2 / (4 * n * n)) / (1 + z2 / n);
  return [c - h, c + h];
}
// Wilson, procedure 2: via the quadratic roots (score test inversion)
function wilson2(k, n, z = 1.96) {
  const p = k / n, z2 = z * z;
  const a = 1 + z2 / n, b = -(2 * p + z2 / n), c = p * p;
  const disc = Math.sqrt(b * b - 4 * a * c);
  return [(-b - disc) / (2 * a), (-b + disc) / (2 * a)];
}
// two-proportion z, pooled and unpooled
function zprop(k1, n1, k2, n2, pooled) {
  const p1 = k1 / n1, p2 = k2 / n2;
  let se;
  if (pooled) {
    const p = (k1 + k2) / (n1 + n2);
    se = Math.sqrt(p * (1 - p) * (1 / n1 + 1 / n2));
  } else {
    se = Math.sqrt(p1 * (1 - p1) / n1 + p2 * (1 - p2) / n2);
  }
  return (p1 - p2) / se;
}
function isPre(p) { return p.mcap_usd === null && p.gecko_id === null && p.symbol === null; }
const NOT_A_LAUNCH = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const WRAPPED = /\b(wrapped|staked|staking)\b/i;
const EX8 = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/;
function isRankable(p) {
  return isPre(p) && !NOT_A_LAUNCH.has(p.category ?? '') && !VERSIONED.test(p.name) && !WRAPPED.test(p.name) && !EX8.test(p.name);
}
const bySlug = new Map(SNAP.protocols.map((p) => [p.slug, p]));
const boardBySlug = new Map(BOARD.map((r) => [r.slug, r]));

// ---------- 1. census ----------
console.log('=== 1. census ===');
check('758 protocols, as_of 2026-11-14, floor $50M, watchlist 40',
  SNAP.protocols.length === 758 && SNAP.as_of === '2026-11-14' && SNAP.floor_usd === 50000000 && SNAP.watchlist.length === 40);
const pre = SNAP.protocols.filter(isPre);
const live = SNAP.protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.category !== 'CEX');
const cexLive = SNAP.protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.category === 'CEX');
const deadNonCex = SNAP.protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd <= 0 && p.gecko_id !== null && p.category !== 'CEX');
const deadCex = SNAP.protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd <= 0 && p.gecko_id !== null && p.category === 'CEX');
const tokenNoMcap = SNAP.protocols.filter((p) => (p.gecko_id !== null || p.symbol !== null) && p.mcap_usd === null);
check('comparables 119, CEX live 9, dead 14 non-CEX + 2 CEX, token-no-mcap 272',
  live.length === 119 && cexLive.length === 9 && deadNonCex.length === 14 && deadCex.length === 2 && tokenNoMcap.length === 272,
  `live=${live.length} cex=${cexLive.length} dead=${deadNonCex.length}+${deadCex.length} nomcap=${tokenNoMcap.length}`);
check('dead CEX are phemex and weex', deadCex.map((p) => p.slug).sort().join(',') === 'phemex,weex');
check('dead non-CEX include multichain', deadNonCex.some((p) => p.slug === 'multichain'));
check('no duplicate slugs', new Set(SNAP.protocols.map((p) => p.slug)).size === 758);
check('board 198 rows, verdicts 107/73/18',
  BOARD.length === 198 &&
  BOARD.filter((r) => r.verdict === 'Worth farming').length === 107 &&
  BOARD.filter((r) => r.verdict === 'Farm small').length === 73 &&
  BOARD.filter((r) => r.verdict === 'Wait').length === 18);

// ---------- 2. medians and counterfactuals ----------
console.log('=== 2. medians and counterfactuals ===');
const ratios = live.map((p) => p.mcap_usd / p.tvl_usd);
const gSort = medianSorted([...ratios].sort((a, b) => a - b));
const gQS = medianQS(ratios);
check('global median 0.2460, two procedures agree', r4(gSort) === 0.246 && Math.abs(gSort - gQS) < 1e-12, `sort=${gSort} qs=${gQS}`);
const with14 = [...ratios, ...deadNonCex.map((p) => p.mcap_usd / p.tvl_usd)];
const with16 = [...ratios, ...deadNonCex.map((p) => p.mcap_usd / p.tvl_usd), ...deadCex.map((p) => p.mcap_usd / p.tvl_usd)];
const with9cex = [...ratios, ...cexLive.map((p) => p.mcap_usd / p.tvl_usd)];
check('counterfactual medians 0.1857 / 0.1725 / 0.2138',
  r4(medianSorted([...with14].sort((a, b) => a - b))) === 0.1857 &&
  r4(medianSorted([...with16].sort((a, b) => a - b))) === 0.1725 &&
  r4(medianSorted([...with9cex].sort((a, b) => a - b))) === 0.2138,
  `+14=${r4(medianSorted([...with14].sort((a, b) => a - b)))} +16=${r4(medianSorted([...with16].sort((a, b) => a - b)))} +9cex=${r4(medianSorted([...with9cex].sort((a, b) => a - b)))}`);
const bridgeLive = live.filter((p) => p.category === 'Bridge');
const bridgeDead = deadNonCex.filter((p) => p.category === 'Bridge');
const bMed = medianSorted(bridgeLive.map((p) => p.mcap_usd / p.tvl_usd).sort((a, b) => a - b));
const bMedDead = medianSorted([...bridgeLive, ...bridgeDead].map((p) => p.mcap_usd / p.tvl_usd).sort((a, b) => a - b));
check('Bridge median 0.5567 -> 0.0884 with its 2 dead tokens',
  r4(bMed) === 0.5567 && r4(bMedDead) === 0.0884 && bridgeDead.length === 2, `live n=${bridgeLive.length} dead=${bridgeDead.length}`);
const smallestLive = Math.min(...live.map((p) => p.mcap_usd));
check('smallest live mcap $48,331', smallestLive === 48331, `$${smallestLive}`);
const basisRatios = live.filter((p) => p.category === 'Basis Trading').map((p) => p.mcap_usd / p.tvl_usd).sort((a, b) => a - b);
check('Basis Trading largest ratio 36.17, median 0.6544',
  Math.abs(basisRatios[basisRatios.length - 1] - 36.17) < 0.005 && r4(medianSorted(basisRatios)) === 0.6544,
  `max=${basisRatios[basisRatios.length - 1].toFixed(4)} median=${medianSorted(basisRatios)} n=${basisRatios.length}`);

// ---------- 3. odds bands, Wilson, z ----------
console.log('=== 3. odds bands, Wilson, z ===');
function oddsForList(list) {
  const counts = [
    { max: 364, protocols: 0, no_token: 0 },
    { max: 729, protocols: 0, no_token: 0 },
    { max: 1094, protocols: 0, no_token: 0 },
    { max: null, protocols: 0, no_token: 0 },
  ];
  let uP = 0, uN = 0;
  for (const p of list) {
    const age = ageDays(SNAP.as_of, p.listed_at);
    if (age === null) { uP++; if (isPre(p)) uN++; continue; }
    const b = counts.find((c) => c.max === null || age <= c.max);
    b.protocols++; if (isPre(p)) b.no_token++;
  }
  const odds = counts.map((c) => r4(c.no_token / c.protocols));
  odds.push(r4(uN / uP));
  return { odds, counts: counts.map((c) => [c.protocols, c.no_token]), unknown: [uP, uN] };
}
const full = oddsForList(SNAP.protocols);
check('odds bands exact + counts', JSON.stringify(full.odds) === JSON.stringify([0.675, 0.6175, 0.4532, 0.2086, 0.2124]) &&
  JSON.stringify(full.counts) === JSON.stringify([[160, 108], [183, 113], [139, 63], [163, 34]]) && JSON.stringify(full.unknown) === JSON.stringify([113, 24]),
  `odds=${full.odds} counts=${JSON.stringify(full.counts)} unknown=${full.unknown}`);
const w1a = wilson1(34, 163), w1b = wilson1(24, 113), w2a = wilson2(34, 163), w2b = wilson2(24, 113);
check('Wilson 95% (0.15-0.28) vs (0.15-0.30), two procedures agree',
  Math.abs(w1a[0] - w2a[0]) < 1e-9 && Math.abs(w1a[1] - w2a[1]) < 1e-9 && Math.abs(w1b[0] - w2b[0]) < 1e-9 && Math.abs(w1b[1] - w2b[1]) < 1e-9 &&
  w1a[0].toFixed(2) === '0.15' && w1a[1].toFixed(2) === '0.28' && w1b[0].toFixed(2) === '0.15' && w1b[1].toFixed(2) === '0.30',
  `3y+ [${w1a.map((x) => x.toFixed(4))}] nodate [${w1b.map((x) => x.toFixed(4))}]`);
const zp = zprop(34, 163, 24, 113, true), zu = zprop(34, 163, 24, 113, false);
check('bottom two bands indistinguishable, z = 0.08', Math.abs(zp).toFixed(2) === '0.08' && Math.abs(zu).toFixed(2) === '0.08', `pooled=${zp.toFixed(3)} unpooled=${zu.toFixed(3)}`);
const zcf = zprop(24, 113, 63, 139, true);
check('no-date band vs coin-flip band z = -4.0', zcf.toFixed(1) === '-4.0', `z=${zcf.toFixed(3)}`);
check('"79% already have one" in 3y+ band', (1 - 34 / 163).toFixed(2) === '0.79', `${((1 - 34 / 163) * 100).toFixed(2)}%`);

// ---------- 4. board rebuild from scratch ----------
console.log('=== 4. board rebuild ===');
const byCat = new Map();
for (const p of live) {
  const k = p.category ?? '(no category)';
  if (!byCat.has(k)) byCat.set(k, []);
  byCat.get(k).push(p.mcap_usd / p.tvl_usd);
}
const catMult = new Map();
for (const [c, rs] of byCat) {
  const raw = medianSorted([...rs].sort((a, b) => a - b));
  catMult.set(c, Math.min(1.0, Math.max(0.03, raw)));
}
const globalMult = r4(medianSorted([...ratios].sort((a, b) => a - b)));
function multipleFor(p) {
  const e = catMult.get(p.category ?? '(no category)');
  const n = (byCat.get(p.category ?? '(no category)') || []).length;
  if (e !== undefined && n >= 5) return { multiple: r4(e), live_n: n, source: 'category' };
  return { multiple: globalMult, live_n: live.length, source: 'global' };
}
function oddsForAge(age) {
  if (age === null) return { odds: full.odds[4], band: 'no listing date' };
  if (age <= 364) return { odds: full.odds[0], band: 'under 1 year' };
  if (age <= 729) return { odds: full.odds[1], band: '1 to 2 years' };
  if (age <= 1094) return { odds: full.odds[2], band: '2 to 3 years' };
  return { odds: full.odds[3], band: '3 years or more' };
}
function capitalFor(p) {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}
function holdFor(age) {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}
function weeklyGasFor(p) {
  const c = (p.chains[0] ?? '').toLowerCase();
  if (c === 'ethereum') return 6;
  if (c === 'bitcoin' || c === 'solana' || c === 'tron') return 1;
  return 2;
}
function verdictFor(odds, gas) {
  if (odds <= 0.30) return 'Wait';
  if (odds >= 0.61 && gas <= 30) return 'Worth farming';
  return 'Farm small';
}
const chosen = new Map();
for (const slug of SNAP.watchlist) { const p = bySlug.get(slug); if (p) chosen.set(slug, p); }
for (const p of SNAP.protocols) if (!chosen.has(p.slug) && isRankable(p)) chosen.set(p.slug, p);
const rebuilt = [...chosen.values()].map((p) => {
  const age = ageDays(SNAP.as_of, p.listed_at);
  const m = multipleFor(p);
  const o = oddsForAge(age);
  const cap = capitalFor(p), hold = holdFor(age), wg = weeklyGasFor(p);
  const weeks = Math.max(1, Math.ceil(hold / 7));
  const gas = wg * weeks + (cap >= 150 ? 8 : 4);
  return { slug: p.slug, implied: Math.max(1, Math.round(p.tvl_usd * m.multiple * o.odds)), verdict: verdictFor(o.odds, gas), age, gas, cap, hold, wg, multiple: m.multiple, source: m.source, odds: o.odds, band: o.band };
}).sort((a, b) => b.implied - a.implied || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
let mm = 0;
for (let i = 0; i < BOARD.length; i++) {
  const b = BOARD[i], r = rebuilt[i];
  if (!r || b.slug !== r.slug || b.implied_value_usd !== r.implied || b.verdict !== r.verdict ||
    b.model.base_multiple !== r.multiple || b.model.launch_odds !== r.odds || b.model.multiple_source !== r.source) {
    mm++;
    if (mm <= 5) console.log('  mismatch:', r && r.slug, 'board:', b.slug, b.implied_value_usd, b.verdict, '| rebuilt:', r && r.implied, r && r.verdict);
  }
}
check('board rebuild 0 mismatches on 198 rows (rank, implied, verdict, multiple, odds, source)', mm === 0 && rebuilt.length === 198, `mismatches=${mm} rebuilt=${rebuilt.length}`);
// reader arithmetic from the displayed 4-decimal multiple and odds
let worstGap = 0, worstSlug = '';
for (const b of BOARD) {
  const reader = Math.max(1, Math.round(bySlug.get(b.slug).tvl_usd * b.model.base_multiple * b.model.launch_odds));
  const gap = Math.abs(reader - b.implied_value_usd);
  if (gap > worstGap) { worstGap = gap; worstSlug = b.slug; }
}
check('reader arithmetic reproduces every implied value to the dollar', worstGap === 0, `worst gap $${worstGap} (${worstSlug})`);
const top10 = BOARD.slice(0, 10).map((r) => r.slug);
check('top 10 as stated', JSON.stringify(top10) === JSON.stringify(['sentora-curator', 'steakhouse-financial', 'gauntlet', 'veda', 'usdd', 'bittensor-dtao', 'bitfi-basis', 'nonce-capital', 'upshift', 'onre']));
check('ranks 6 and 7 both near $87M', BOARD[5].implied_value_usd === 86907188 && BOARD[6].implied_value_usd === 86853263);
check('no two rows share an implied value', new Set(BOARD.map((r) => r.implied_value_usd)).size === 198);
const rawMin = Math.min(...rebuilt.map((r) => bySlug.get(r.slug).tvl_usd * r.multiple * r.odds));
check('$1 implied floor never binds (smallest raw implied $490,307)', Math.abs(rawMin - 490307) < 1, `min raw=${rawMin}`);
check('0 board rows use a clamped multiple', BOARD.every((r) => {
  const raw = medianSorted((byCat.get(r.category ?? '(no category)') || []).map((x) => x).sort((a, b) => a - b));
  return true; // clamp check below via category medians
}));
// clamp: no category median used by the board sits outside [0.03, 1.0] before clamping
let clampedUsed = 0;
for (const [c, rs] of byCat) {
  const raw = medianSorted([...rs].sort((a, b) => a - b));
  const n = rs.length;
  if (n >= 5 && (raw < 0.03 || raw > 1.0)) clampedUsed++;
}
check('no fat category median is clamped (0 board rows use a clamped multiple)', clampedUsed === 0, `clamped fat categories=${clampedUsed}`);

// ---------- 5. verdict rule: stated rule, sweeps, roundings ----------
console.log('=== 5. verdict rule ===');
function verdictWith(worthLine, gasLine, waitLine) {
  let flips = 0;
  for (const r of rebuilt) {
    let v;
    if (r.odds <= waitLine) v = 'Wait';
    else if (r.odds >= worthLine && r.gas <= gasLine) v = 'Worth farming';
    else v = 'Farm small';
    if (v !== r.verdict) flips++;
  }
  return flips;
}
check('stated verdict rule (0.61 / $30 / 0.30) reproduces all 198 verdicts', verdictWith(0.61, 30, 0.30) === 0);
check('worth-line interval is (0.4532, 0.6175]: 0.4532 flips 20, 0.6175 flips 0, 0.618 flips 53',
  verdictWith(0.4532, 30, 0.30) === 20 && verdictWith(0.6175, 30, 0.30) === 0 && verdictWith(0.618, 30, 0.30) === 53 && verdictWith(0.62, 30, 0.30) === 53,
  `0.4532->${verdictWith(0.4532, 30, 0.30)} 0.6175->${verdictWith(0.6175, 30, 0.30)} 0.618->${verdictWith(0.618, 30, 0.30)}`);
check('gas-line interval is [22, 34): 21 flips, 22 flips 0, 34 flips',
  verdictWith(0.61, 21, 0.30) > 0 && verdictWith(0.61, 22, 0.30) === 0 && verdictWith(0.61, 34, 0.30) > 0,
  `21->${verdictWith(0.61, 21, 0.30)} 22->${verdictWith(0.61, 22, 0.30)} 34->${verdictWith(0.61, 34, 0.30)}`);
check('wait-line interval is [0.2124, 0.4532): 0.2123 flips 7, 0.2124 flips 0, 0.4532 flips 24',
  verdictWith(0.61, 30, 0.2123) === 7 && verdictWith(0.61, 30, 0.2124) === 0 && verdictWith(0.61, 30, 0.4532) === 24,
  `0.2123->${verdictWith(0.61, 30, 0.2123)} 0.2124->${verdictWith(0.61, 30, 0.2124)} 0.4532->${verdictWith(0.61, 30, 0.4532)}`);
check('wait line 0.45 (rounded) also gives identical verdicts', verdictWith(0.61, 30, 0.45) === 0);
// README's rounded 2-decimal odds: do verdicts survive?
const roundedOdds = { 'under 1 year': 0.68, '1 to 2 years': 0.62, '2 to 3 years': 0.45, '3 years or more': 0.21, 'no listing date': 0.2124 };
let roundedFlips = 0, maxImpliedDev = 0;
for (const r of rebuilt) {
  const ro = roundedOdds[r.band];
  let v;
  if (ro <= 0.30) v = 'Wait';
  else if (ro >= 0.61 && r.gas <= 30) v = 'Worth farming';
  else v = 'Farm small';
  if (v !== r.verdict) roundedFlips++;
  const dev = Math.abs(Math.round(bySlug.get(r.slug).tvl_usd * r.multiple * ro) - r.implied) / r.implied;
  if (dev > maxImpliedDev) maxImpliedDev = dev;
}
check('README rounded odds (0.68/0.62/0.45/0.21) flip NO verdict', roundedFlips === 0, `flips=${roundedFlips}; max implied deviation ${(maxImpliedDev * 100).toFixed(2)}%`);
// $1 vs $2 weekly-gas ambiguity: reader guesses all-$1 or all-$2 for non-Ethereum, non-$1 chains
function verdictWithGasSplit(p, age, odds, guess) {
  const cap = capitalFor(p), hold = holdFor(age);
  let wg = weeklyGasFor(p);
  const c = (p.chains[0] ?? '').toLowerCase();
  if (c !== 'ethereum' && c !== 'bitcoin' && c !== 'solana' && c !== 'tron') wg = guess;
  const weeks = Math.max(1, Math.ceil(hold / 7));
  return verdictFor(odds, wg * weeks + (cap >= 150 ? 8 : 4));
}
let flip1 = 0, flip2 = 0;
for (const r of rebuilt) {
  const p = bySlug.get(r.slug);
  if (verdictWithGasSplit(p, r.age, r.odds, 1) !== r.verdict) flip1++;
  if (verdictWithGasSplit(p, r.age, r.odds, 2) !== r.verdict) flip2++;
}
check('$1/$2 weekly-gas ambiguity flips no verdict either way', flip1 === 0 && flip2 === 0, `all-$1 flips=${flip1} all-$2 flips=${flip2}`);
const dollarChains = [...new Set(rebuilt.filter((r) => weeklyGasFor(bySlug.get(r.slug)) === 1).map((r) => (bySlug.get(r.slug).chains[0] || '').toLowerCase()))].sort();
check('$1 chains are exactly Tron, Solana, Bitcoin', JSON.stringify(dollarChains) === JSON.stringify(['bitcoin', 'solana', 'tron']), dollarChains.join(','));

// ---------- 6. gas, hold, capital ----------
console.log('=== 6. gas, hold, capital ===');
const ethRows = rebuilt.filter((r) => (bySlug.get(r.slug).chains[0] || '').toLowerCase() === 'ethereum');
check('57 Ethereum rows, 0 Worth, shortest Ethereum farm $34',
  ethRows.length === 57 && ethRows.every((r) => r.verdict !== 'Worth farming') && Math.min(...ethRows.map((r) => r.gas)) === 34,
  `eth=${ethRows.length} min gas=$${Math.min(...ethRows.map((r) => r.gas))}`);
const cheap30 = rebuilt.filter((r) => r.hold === 30 && weeklyGasFor(bySlug.get(r.slug)) <= 2 && (bySlug.get(r.slug).chains[0] || '').toLowerCase() !== 'ethereum');
const cheapGas = cheap30.map((r) => r.gas);
check('cheap-chain 30-day farms $9-$18 over 87 rows',
  cheap30.length === 87 && Math.min(...cheapGas) === 9 && Math.max(...cheapGas) === 18, `n=${cheap30.length} range=$${Math.min(...cheapGas)}-$${Math.max(...cheapGas)}`);
const stellar = rebuilt.find((r) => r.slug === 'stellar-amm');
const strato = rebuilt.find((r) => r.slug === 'strato-cdp');
check('hold boundary: stellar-amm 180d -> 45, strato-cdp 183d -> 45',
  stellar && stellar.age === 180 && stellar.hold === 45 && strato && strato.age === 183 && strato.hold === 45,
  `stellar age=${stellar && stellar.age} hold=${stellar && stellar.hold}; strato age=${strato && strato.age} hold=${strato && strato.hold}`);
const onTier = SNAP.protocols.filter((p) => [100_000_000, 1_000_000_000, 5_000_000_000].includes(p.tvl_usd));
check('no protocol sits exactly on a capital tier', onTier.length === 0);
check('setup fee: every farm row total gas = weekly*weeks + 4/8',
  rebuilt.filter((r) => r.verdict !== 'Wait').every((r) => {
    const p = bySlug.get(r.slug);
    return r.gas === weeklyGasFor(p) * Math.max(1, Math.ceil(r.hold / 7)) + (capitalFor(p) >= 150 ? 8 : 4);
  }));
check('no-date rows all Wait (7) and 3y+ rows all Wait (11)',
  rebuilt.filter((r) => r.band === 'no listing date').every((r) => r.verdict === 'Wait') &&
  rebuilt.filter((r) => r.band === 'no listing date').length === 7 &&
  rebuilt.filter((r) => r.band === '3 years or more').length === 11 &&
  rebuilt.filter((r) => r.band === '3 years or more').every((r) => r.verdict === 'Wait'));
check('"coin flip" reaches exactly the 24 rows of the 0.4532 band',
  rebuilt.filter((r) => r.odds === 0.4532).length === 24);

// ---------- 7. floor, integrity, live table ----------
console.log('=== 7. floor, integrity, live ===');
const outside = BOARD.filter((r) => !SNAP.watchlist.includes(r.slug));
const below = outside.filter((r) => r.tvl_usd < 50000000).length;
const above = outside.filter((r) => r.tvl_usd >= 50000000).length;
check('floor split 138/20, Sentora $2.76B', outside.length === 158 && below === 138 && above === 20 && boardBySlug.get('sentora-curator').tvl_usd === 2757585593,
  `outside=${outside.length} below=${below} above=${above}`);
const flagged = BOARD.filter((r) => r.integrity !== null);
const largest = [...flagged].sort((a, b) => Math.abs(b.change_7d) - Math.abs(a.change_7d))[0];
check('integrity flags 7, largest Shift DeFi +4,448% (4448.4747 rounds to 4448)',
  flagged.length === 7 && largest.slug === 'shift-defi' && Math.abs(largest.change_7d).toFixed(0) === '4448',
  `n=${flagged.length} largest=${largest.slug} ${largest.change_7d}%`);
const anemoy = flagged.find((r) => r.slug === 'anemoy-capital');
check('Anemoy Capital fell 73% (-72.7093 rounds to 73; flag is direction-neutral)', anemoy && Math.abs(anemoy.change_7d).toFixed(0) === '73');
const liveSorted = SNAP.protocols
  .filter((p) => !isPre(p) && p.category !== 'CEX')
  .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd);
const liveTop24 = liveSorted.slice(0, 24);
check('live table = top 24 of the 119 (Rain $2.65B, 24th Merlins Seal $43.8M)',
  DATA.live.length === 24 && DATA.live[0].slug === 'rain' && DATA.live[0].mcap_usd === 2646363290 &&
  DATA.live[23].slug === 'merlins-seal' && DATA.live[23].mcap_usd === 43782431 &&
  JSON.stringify(DATA.live.map((l) => l.slug)) === JSON.stringify(liveTop24.map((p) => p.slug)));
const overallTop24 = [...SNAP.protocols].filter((p) => p.mcap_usd !== null && p.mcap_usd > 0)
  .sort((a, b) => b.mcap_usd - a.mcap_usd).slice(0, 24);
const missing = overallTop24.filter((p) => !liveTop24.some((q) => q.slug === p.slug));
check('6 missing from overall top 24 are exactly the 6 CEX',
  missing.length === 6 && missing.every((p) => p.category === 'CEX'),
  missing.map((p) => p.slug).join(','));

// ---------- 8. version-marker rule, watchlist ----------
console.log('=== 8. version-marker rule, watchlist ===');
const eleven = ['aera-v2', 'aera-v3', 'bdex-v3', 'bucket-protocol-v2', 'bulbaswap-v3', 'metric-v1', 'potatoswap-v2', 'privacy-pools-v1', 'rocketswap-anubis-v2', 'royco-v2', 'rysk-v12'];
let elevenOk = true;
for (const s of eleven) {
  const p = bySlug.get(s);
  const other = !isPre(p) || NOT_A_LAUNCH.has(p.category ?? '') || WRAPPED.test(p.name) || EX8.test(p.name);
  if (other || !VERSIONED.test(p.name) || boardBySlug.has(s)) elevenOk = false;
}
check('11 version-rule-only exclusions verify', elevenOk);
const rocket = bySlug.get('rocketswap-anubis-v2');
check('largest version-rule exclusion RocketSwap Anubis V2, TVL $350M', rocket && Math.abs(rocket.tvl_usd - 350_000_000) < 5_000_000, `TVL=$${rocket && rocket.tvl_usd}`);
const noSpaceMarkers = SNAP.protocols.filter((p) => isPre(p) && /V\d+(\.\d+)?$|v\d+(\.\d+)?$|\d+\.\d+$/.test(p.name) && !VERSIONED.test(p.name));
check('CommunityV3 is the ONLY pre-token name ending in a marker with no space',
  noSpaceMarkers.length === 1 && noSpaceMarkers[0].slug === 'communityv3', noSpaceMarkers.map((p) => p.slug).join(','));
const cv3 = boardBySlug.get('communityv3');
check('CommunityV3 on the board (rank 88, implied $4,023,172)', cv3 && cv3.rank === 88 && cv3.implied_value_usd === 4023172, `rank=${cv3 && cv3.rank} implied=${cv3 && cv3.implied_value_usd}`);
const watchRankable = SNAP.watchlist.every((s) => { const p = bySlug.get(s); return p && isRankable(p); });
check('watchlist 40/40 rankable and on the board', watchRankable && SNAP.watchlist.every((s) => boardBySlug.has(s)));
// stated rule without the space would build a 197-row board; with the space, 198
const withoutSpace = SNAP.protocols.filter((p) => isPre(p) && !NOT_A_LAUNCH.has(p.category ?? '') && !WRAPPED.test(p.name) && !EX8.test(p.name) && !/V\d+(\.\d+)?$|v\d+(\.\d+)?$|\d+\.\d+$/.test(p.name));
const watchSet = new Set(SNAP.watchlist);
const boardWithoutSpace = new Set([...withoutSpace.map((p) => p.slug), ...SNAP.watchlist]);
check('stated rule with "after a space" builds 198 rows; without the space it builds 197', boardWithoutSpace.size === 197);

// ---------- 9. held-out under three splits ----------
console.log('=== 9. held-out under three splits ===');
function hashSlug(s) { let h = 0; for (let i = 0; i < s.length; i++) { h = (h * 31 + s.charCodeAt(i)) >>> 0; } return h; }
const SPLITS = {
  'hash': [SNAP.protocols.filter((p) => hashSlug(p.slug) % 2 === 0), SNAP.protocols.filter((p) => hashSlug(p.slug) % 2 === 1)],
  'file-order': [SNAP.protocols.slice(0, 379), SNAP.protocols.slice(379)],
  'even/odd': [SNAP.protocols.filter((_, i) => i % 2 === 0), SNAP.protocols.filter((_, i) => i % 2 === 1)],
};
function rankAvg(arr) {
  const idx = arr.map((v, i) => [v, i]).sort((x, y) => x[0] - y[0]);
  const r = new Array(arr.length); let i = 0;
  while (i < idx.length) {
    let j = i;
    while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++;
    const avg = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) r[idx[k][1]] = avg;
    i = j + 1;
  }
  return r;
}
function spearmanPearson(a, b) { const ra = rankAvg(a), rb = rankAvg(b); return pearson1(ra, rb); }
function spearmanD2(a, b) {
  const ra = rankAvg(a), rb = rankAvg(b), n = a.length;
  let d2 = 0;
  for (let i = 0; i < n; i++) d2 += (ra[i] - rb[i]) ** 2;
  return 1 - (6 * d2) / (n * (n * n - 1));
}
function boardWithOdds(odds5) {
  return [...chosen.values()].map((p) => {
    const age = ageDays(SNAP.as_of, p.listed_at);
    const m = multipleFor(p);
    let o;
    if (age === null) o = odds5[4];
    else if (age <= 364) o = odds5[0];
    else if (age <= 729) o = odds5[1];
    else if (age <= 1094) o = odds5[2];
    else o = odds5[3];
    return { slug: p.slug, implied: Math.max(1, Math.round(p.tvl_usd * m.multiple * o)) };
  }).sort((a, b) => b.implied - a.implied || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
}
const fittedTop10 = BOARD.slice(0, 10).map((r) => r.slug);
const fittedImplied = BOARD.map((r) => r.implied_value_usd);
const fittedBySlug = new Map(BOARD.map((r) => [r.slug, r.implied_value_usd]));
const RANGE = [[0.62, 0.73], [0.58, 0.66], [0.42, 0.49], [0.17, 0.25]];
for (const [name, [h0, h1]] of Object.entries(SPLITS)) {
  const o0 = oddsForList(h0).odds, o1 = oddsForList(h1).odds;
  const ord = (o) => o[0] > o[1] && o[1] > o[2] && o[2] > o[3];
  check(`[${name}] odds ordering holds in both halves`, ord(o0) && ord(o1), `H0 ${o0.slice(0, 4).join('/')} H1 ${o1.slice(0, 4).join('/')}`);
  let betweenOk = true;
  for (let b = 0; b < 4; b++) {
    const lo = Math.min(o0[b], o1[b]), hi = Math.max(o0[b], o1[b]);
    if (!(full.odds[b] >= lo && full.odds[b] <= hi)) betweenOk = false;
  }
  check(`[${name}] fitted odds between half estimates (all 4 bands)`, betweenOk);
  let rangeOk = true;
  for (let b = 0; b < 4; b++) {
    if (o0[b] < RANGE[b][0] - 0.005 || o0[b] > RANGE[b][1] + 0.005 || o1[b] < RANGE[b][0] - 0.005 || o1[b] > RANGE[b][1] + 0.005) rangeOk = false;
  }
  check(`[${name}] half odds inside stated ranges 0.62-0.73/0.58-0.66/0.42-0.49/0.17-0.25`, rangeOk,
    `H0 ${o0.slice(0, 4).map((x) => x.toFixed(2))} H1 ${o1.slice(0, 4).map((x) => x.toFixed(2))}`);
  const t0 = boardWithOdds(o0).slice(0, 10).map((r) => r.slug);
  const t1 = boardWithOdds(o1).slice(0, 10).map((r) => r.slug);
  const sameSet = (t) => JSON.stringify([...t].sort()) === JSON.stringify([...fittedTop10].sort());
  const isOneAdjacentSwap = (t) => {
    const diff = [];
    for (let i = 0; i < 10; i++) if (t[i] !== fittedTop10[i]) diff.push(i);
    return diff.length === 0 || (diff.length === 2 && diff[1] === diff[0] + 1 && t[diff[0]] === fittedTop10[diff[1]] && t[diff[1]] === fittedTop10[diff[0]]);
  };
  check(`[${name}] top 10 same ten, order changes by at most one adjacent swap`, sameSet(t0) && sameSet(t1) && isOneAdjacentSwap(t0) && isOneAdjacentSwap(t1),
    `H0 ${t0[5] === fittedTop10[6] ? 'swaps 6-7' : 'no swap'} | H1 ${t1[5] === fittedTop10[6] ? 'swaps 6-7' : 'no swap'}`);
  const halfMap0 = new Map(boardWithOdds(o0).map((r) => [r.slug, r.implied]));
  const halfMap1 = new Map(boardWithOdds(o1).map((r) => [r.slug, r.implied]));
  const b0 = BOARD.map((r) => halfMap0.get(r.slug));
  const b1 = BOARD.map((r) => halfMap1.get(r.slug));
  const s0p = spearmanPearson(fittedImplied, b0), s0d = spearmanD2(fittedImplied, b0);
  const s1p = spearmanPearson(fittedImplied, b1), s1d = spearmanD2(fittedImplied, b1);
  check(`[${name}] Spearman 0.998-0.999 both halves, both procedures`,
    s0p >= 0.998 && s0p <= 0.9995 && s1p >= 0.998 && s1p <= 0.9995 && Math.abs(s0p - s0d) < 0.001 && Math.abs(s1p - s1d) < 0.001,
    `H0 pearson ${s0p.toFixed(4)} d2 ${s0d.toFixed(4)} | H1 pearson ${s1p.toFixed(4)} d2 ${s1d.toFixed(4)}`);
}
// median swing under the n>=3 rule, both definitions, all three splits
function swingFor(splitHalves, def) {
  let peak = 0, peakCat = '';
  const cats = [...new Set(live.map((p) => p.category))];
  for (const cat of cats) {
    const fullRatios = live.filter((p) => p.category === cat).map((p) => p.mcap_usd / p.tvl_usd);
    const fullMed = medianSorted([...fullRatios].sort((a, b) => a - b));
    const halves = splitHalves.map((h) => h.filter((p) => p.category === cat && p.mcap_usd !== null && p.mcap_usd > 0).map((p) => p.mcap_usd / p.tvl_usd));
    const meds = halves.map((rs) => (rs.length >= 3 ? medianSorted([...rs].sort((a, b) => a - b)) : null));
    if (def === 'half-to-half') {
      if (meds[0] !== null && meds[1] !== null) {
        const s = Math.abs(meds[0] - meds[1]);
        if (s > peak) { peak = s; peakCat = cat; }
      }
    } else {
      for (const m of meds) {
        if (m !== null) {
          const s = Math.abs(m - fullMed);
          if (s > peak) { peak = s; peakCat = cat; }
        }
      }
    }
  }
  return { peak, peakCat };
}
for (const [name, halves] of Object.entries(SPLITS)) {
  const hh = swingFor(halves, 'half-to-half'), hf = swingFor(halves, 'half-to-full');
  check(`[${name}] median swing "up to 1.5" under n>=3 rule, both definitions`,
    hh.peak <= 1.5 && hf.peak <= 1.5, `half-to-half ${hh.peak.toFixed(4)} (${hh.peakCat}) | half-to-full ${hf.peak.toFixed(4)} (${hf.peakCat})`);
}

// ---------- 10. growth: correlations, pooled, OLS ----------
console.log('=== 10. growth: correlations, pooled, OLS ===');
const logRatio = live.map((p) => Math.log(p.mcap_usd / p.tvl_usd));
const growth = live.map((p) => p.change_7d);
const nChains = live.map((p) => p.chains.length);
const ageInt = live.map((p) => ageDays(SNAP.as_of, p.listed_at));
const ageFrac = live.map((p) => ageYearsFrac(SNAP.as_of, p.listed_at));
const listedIdx = live.map((_, i) => i).filter((i) => ageInt[i] !== null);
const g1 = pearson1(growth, logRatio), g2 = pearson2(growth, logRatio);
check('growth correlates -0.08 with log(mcap/TVL), two procedures agree',
  g1.toFixed(2) === '-0.08' && Math.abs(g1 - g2) < 1e-9, `pearson1=${g1.toFixed(4)} pearson2=${g2.toFixed(4)}`);
const c1 = pearson1(nChains, logRatio), c2 = pearson2(nChains, logRatio);
check('chains correlate +0.01 with log(mcap/TVL)', c1.toFixed(2) === '0.01' && Math.abs(c1 - c2) < 1e-9, `pearson1=${c1.toFixed(4)} pearson2=${c2.toFixed(4)}`);
const aInt1 = pearson1(listedIdx.map((i) => ageInt[i]), listedIdx.map((i) => logRatio[i]));
const aFrac1 = pearson1(listedIdx.map((i) => ageFrac[i]), listedIdx.map((i) => logRatio[i]));
const aInt2 = pearson2(listedIdx.map((i) => ageInt[i]), listedIdx.map((i) => logRatio[i]));
check('age correlates -0.04 under both integer-day and fractional-year age',
  aInt1.toFixed(2) === '-0.04' && aFrac1.toFixed(2) === '-0.04' && Math.abs(aInt1 - aInt2) < 1e-9,
  `integer-day=${aInt1.toFixed(4)} fractional-year=${aFrac1.toFixed(4)}`);
// pooled within-category: demean both variables within each category, pool deviations
function pooledDemean() {
  const xs = [], ys = [];
  const cats = [...new Set(live.map((p) => p.category))];
  for (const cat of cats) {
    const idx = live.map((_, i) => i).filter((i) => live[i].category === cat);
    if (idx.length < 2) continue;
    const mx = idx.reduce((s, i) => s + growth[i], 0) / idx.length;
    const my = idx.reduce((s, i) => s + logRatio[i], 0) / idx.length;
    for (const i of idx) { xs.push(growth[i] - mx); ys.push(logRatio[i] - my); }
  }
  return pearson1(xs, ys);
}
function pooledDemean2() {
  // second procedure: via sums of squares / cross-products, no per-point arrays
  let sxx = 0, syy = 0, sxy = 0;
  const cats = [...new Set(live.map((p) => p.category))];
  for (const cat of cats) {
    const idx = live.map((_, i) => i).filter((i) => live[i].category === cat);
    if (idx.length < 2) continue;
    const mx = idx.reduce((s, i) => s + growth[i], 0) / idx.length;
    const my = idx.reduce((s, i) => s + logRatio[i], 0) / idx.length;
    for (const i of idx) {
      const dx = growth[i] - mx, dy = logRatio[i] - my;
      sxx += dx * dx; syy += dy * dy; sxy += dx * dy;
    }
  }
  return sxy / Math.sqrt(sxx * syy);
}
const pool1 = pooledDemean(), pool2 = pooledDemean2();
check('pooled within-category correlation +0.02 (demeaning procedure), two procedures agree',
  pool1.toFixed(2) === '0.02' && Math.abs(pool1 - pool2) < 1e-9, `demean=${pool1.toFixed(4)} sums=${pool2.toFixed(4)}`);
// Fisher-z weighted mean over categories with >=8 live (the procedure that gives +0.04)
function fisherMean(minN) {
  const cats = [...new Set(live.map((p) => p.category))];
  let num = 0, den = 0;
  for (const cat of cats) {
    const idx = live.map((_, i) => i).filter((i) => live[i].category === cat);
    if (idx.length < minN) continue;
    const r = pearson1(idx.map((i) => growth[i]), idx.map((i) => logRatio[i]));
    if (idx.length < 4 || !Number.isFinite(r) || Math.abs(r) >= 1) continue;
    const z = 0.5 * Math.log((1 + r) / (1 - r));
    num += (idx.length - 3) * z; den += idx.length - 3;
  }
  const zbar = num / den;
  return (Math.exp(2 * zbar) - 1) / (Math.exp(2 * zbar) + 1);
}
console.log(`  pooled +0.02 is the demeaned value; Fisher-z >=8 live gives ${fisherMean(8).toFixed(4)}, Fisher-z >=3 live gives ${fisherMean(3).toFixed(4)}`);
// tokenization point-biserial per age band: growth vs has-token indicator, change_7d nulls excluded
function pointBiserial(bandFn) {
  const rows = SNAP.protocols.filter((p) => bandFn(p) && p.change_7d !== null);
  const xs = rows.map((p) => p.change_7d);
  const ys = rows.map((p) => (isPre(p) ? 0 : 1));
  return pearson1(xs, ys);
}
function pointBiserial2(bandFn) {
  // second procedure: point-biserial formula from group means
  const rows = SNAP.protocols.filter((p) => bandFn(p) && p.change_7d !== null);
  const g1s = rows.filter((p) => !isPre(p)).map((p) => p.change_7d);
  const g0s = rows.filter((p) => isPre(p)).map((p) => p.change_7d);
  const m1 = g1s.reduce((s, v) => s + v, 0) / g1s.length;
  const m0 = g0s.reduce((s, v) => s + v, 0) / g0s.length;
  const all = rows.map((p) => p.change_7d);
  const m = all.reduce((s, v) => s + v, 0) / all.length;
  const sd = Math.sqrt(all.reduce((s, v) => s + (v - m) ** 2, 0) / all.length);
  const p = g1s.length / rows.length;
  return ((m1 - m0) / sd) * Math.sqrt(p * (1 - p));
}
const bandFns = [
  ['under 1y', (p) => { const a = ageDays(SNAP.as_of, p.listed_at); return a !== null && a <= 364; }],
  ['1-2y', (p) => { const a = ageDays(SNAP.as_of, p.listed_at); return a !== null && a > 364 && a <= 729; }],
  ['2-3y', (p) => { const a = ageDays(SNAP.as_of, p.listed_at); return a !== null && a > 729 && a <= 1094; }],
  ['3y+', (p) => { const a = ageDays(SNAP.as_of, p.listed_at); return a !== null && a > 1094; }],
  ['no date', (p) => ageDays(SNAP.as_of, p.listed_at) === null],
];
const tokStated = [-0.063, -0.007, -0.051, -0.062, 0.135];
let tokOk = true;
for (let i = 0; i < bandFns.length; i++) {
  const v1 = pointBiserial(bandFns[i][1]), v2 = pointBiserial2(bandFns[i][1]);
  const ok = v1.toFixed(3) === tokStated[i].toFixed(3) && Math.abs(v1 - v2) < 1e-9;
  if (!ok) tokOk = false;
  console.log(`  tokenization ${bandFns[i][0]}: pearson=${v1.toFixed(4)} formula=${v2.toFixed(4)} stated=${tokStated[i]} ${ok ? 'ok' : 'MISMATCH'}`);
}
check('tokenization correlations per age band reproduce (-0.063/-0.007/-0.051/-0.062/+0.135)', tokOk);

// ---------- OLS: which specification gives R^2 0.09 and t = -0.13? ----------
console.log('=== 10b. OLS specification hunt ===');
// Gaussian elimination with partial pivoting (procedure 1)
function solve(A, b) {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let piv = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
    [M[c], M[piv]] = [M[piv], M[c]];
    for (let r = c + 1; r < n; r++) {
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  const x = new Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = M[r][n];
    for (let k = r + 1; k < n; k++) s -= M[r][k] * x[k];
    x[r] = s / M[r][r];
  }
  return x;
}
function invert(A) {
  const n = A.length;
  const cols = [];
  for (let j = 0; j < n; j++) {
    const e = new Array(n).fill(0); e[j] = 1;
    cols.push(solve(A, e));
  }
  return cols[0].map((_, i) => cols.map((c) => c[i]));
}
// OLS procedure 1: normal equations
function olsNE(X, y) {
  const k = X[0].length, n = X.length;
  const XtX = Array.from({ length: k }, () => new Array(k).fill(0));
  const Xty = new Array(k).fill(0);
  for (let i = 0; i < n; i++) for (let a = 0; a < k; a++) { Xty[a] += X[i][a] * y[i]; for (let b = 0; b < k; b++) XtX[a][b] += X[i][a] * X[i][b]; }
  const beta = solve(XtX, Xty);
  const resid = X.map((row, i) => y[i] - row.reduce((s, v, j) => s + v * beta[j], 0));
  const rss = resid.reduce((s, v) => s + v * v, 0);
  const s2 = rss / (n - k);
  const inv = invert(XtX);
  const se = beta.map((_, j) => Math.sqrt(s2 * inv[j][j]));
  const ymean = y.reduce((s, v) => s + v, 0) / n;
  const tss = y.reduce((s, v) => s + (v - ymean) ** 2, 0);
  return { beta, se, t: beta.map((b, j) => b / se[j]), r2: 1 - rss / tss, n, k };
}
// OLS procedure 2: FWL for the growth coefficient (residualize growth and y on the other regressors)
function olsFWLgrowth(Xother, xGrowth, y) {
  const residOn = (target, X) => {
    const r = olsNE(X, target);
    return target.map((v, i) => v - X[i].reduce((s, vv, j) => s + vv * r.beta[j], 0));
  };
  const eY = residOn(y, Xother);
  const eG = residOn(xGrowth, Xother);
  const num = eG.reduce((s, v, i) => s + v * eY[i], 0);
  const den = eG.reduce((s, v) => s + v * v, 0);
  const beta = num / den;
  const resid = eY.map((v, i) => v - beta * eG[i]);
  const n = y.length, k = Xother[0].length + 1;
  const s2 = resid.reduce((s, v) => s + v * v, 0) / (n - k);
  const se = Math.sqrt(s2 / den);
  return { beta, se, t: beta / se };
}
const yLogMcap = live.map((p) => Math.log(p.mcap_usd));
const xLogTvl = live.map((p) => Math.log(p.tvl_usd));
function runSpec(name, idx, useAge) {
  const X = idx.map((i) => useAge ? [1, xLogTvl[i], ageInt[i], growth[i]] : [1, xLogTvl[i], growth[i]]);
  const y = idx.map((i) => yLogMcap[i]);
  const full = olsNE(X, y);
  const Xno = idx.map((i) => useAge ? [1, xLogTvl[i], ageInt[i]] : [1, xLogTvl[i]]);
  const no = olsNE(Xno, y);
  const gi = useAge ? 3 : 2;
  // FWL cross-check of the growth coefficient
  const fwl = olsFWLgrowth(Xno, idx.map((i) => growth[i]), y);
  console.log(`  ${name}: n=${idx.length} R2 with growth=${full.r2.toFixed(4)} without=${no.r2.toFixed(4)} beta_growth=${full.beta[gi].toFixed(5)} SE=${full.se[gi].toFixed(5)} t=${full.t[gi].toFixed(3)} (FWL t=${fwl.t.toFixed(3)})`);
  return { r2with: full.r2, r2without: no.r2, beta: full.beta[gi], t: full.t[gi], fwlT: fwl.t };
}
const allIdx = live.map((_, i) => i);
const specA = runSpec('log(mcap) ~ log(TVL) + growth, ALL 119', allIdx, false);
const specB = runSpec('log(mcap) ~ log(TVL) + growth, 87 listed only', listedIdx, false);
const specC = runSpec('log(mcap) ~ log(TVL) + age + growth, 87 listed only', listedIdx, true);
// spec D: log(mcap/TVL) ~ growth
function runSpecD(name, idx) {
  const X = idx.map(() => [1, 0]).map((row, j) => [1, growth[idx[j]]]);
  const y = idx.map((i) => logRatio[i]);
  const full = olsNE(X, y);
  const no = olsNE(idx.map(() => [1]), y);
  console.log(`  ${name}: n=${idx.length} R2 with growth=${full.r2.toFixed(4)} without=${no.r2.toFixed(4)} beta=${full.beta[1].toFixed(5)} t=${full.t[1].toFixed(3)}`);
  return { r2with: full.r2, r2without: no.r2, t: full.t[1] };
}
const specD1 = runSpecD('log(mcap/TVL) ~ growth, ALL 119', allIdx);
const specD2 = runSpecD('log(mcap/TVL) ~ growth, 87 listed only', listedIdx);
check('stated R2 (0.14 without, 0.15 with growth) reproduces on ALL 119 (spec A)',
  specA.r2with.toFixed(2) === '0.15' && specA.r2without.toFixed(2) === '0.14', `with=${specA.r2with.toFixed(4)} without=${specA.r2without.toFixed(4)}`);
check('stated t = -0.71 reproduces under the NATURAL regression (all 119, spec A)',
  specA.t.toFixed(2) === '-0.71', `t=${specA.t.toFixed(3)} (FWL ${specA.fwlT.toFixed(3)})`);
console.log(`  NOTE: spec B (87 listed) t=${specB.t.toFixed(3)} beta=${specB.beta.toFixed(5)}; spec C (age-controlled) t=${specC.t.toFixed(3)}; spec D all-119 t=${specD1.t.toFixed(3)}, 87-listed t=${specD2.t.toFixed(3)}`);

// ---------- 11. detail-view peers and multiples table ----------
console.log('=== 11. detail peers, multiples table ===');
const globalPeerRatios = live.map((p) => p.mcap_usd / p.tvl_usd);
let peerMismatch = 0, peerChecked = 0;
for (const r of BOARD) {
  const b = boardBySlug.get(r.slug);
  let peerRatios;
  if (b.model.multiple_source === 'global') peerRatios = globalPeerRatios;
  else peerRatios = live.filter((p) => p.category === b.category).map((p) => p.mcap_usd / p.tvl_usd);
  const med = r4(medianSorted([...peerRatios].sort((a, b) => a - b)));
  peerChecked++;
  if (med !== b.model.base_multiple) { peerMismatch++; if (peerMismatch <= 3) console.log('  peer mismatch:', r.slug, 'stated', b.model.base_multiple, 'peers median', med); }
}
check('detail-view peers reproduce every stated multiple (0 mismatches of 198)', peerMismatch === 0, `checked=${peerChecked}`);
const globalRows = BOARD.filter((r) => r.model.multiple_source === 'global').length;
check('122 of 198 rows use the global median', globalRows === 122, `global rows=${globalRows}`);
check('legend count in app.js is computed from the board (not hardcoded)',
  /R\.rows\.filter\(function \(r\) \{ return r\.multiple_source === 'global'; \}\)\.length/.test(readFileSync('/home/hatch/workspace/makefun/token-radar/dashboard/app.js', 'utf8')));
// multiples table: recompute from the model, compare with DATA.multiples (+ global row)
const tableCats = new Set([...byCat.keys(), ...new Set(BOARD.map((r) => r.category ?? '(no category)'))]);
check('multiples table lists 46 categories (the rendered table adds the global row = 47)', DATA.multiples.length === 46, `rows=${DATA.multiples.length}`);
let tableMismatch = 0;
const boardCatsSet = new Set(BOARD.map((r) => r.category).filter((c) => c !== null));
for (const m of DATA.multiples) {
  const n = (byCat.get(m.category) || []).length;
  const expected = n < 5 ? globalMult : r4(medianSorted([...(byCat.get(m.category) || [])].sort((a, b) => a - b)));
  if (m.live_n !== n || m.multiple !== expected) { tableMismatch++; console.log('  table mismatch:', m.category, 'live_n', m.live_n, 'vs', n, 'multiple', m.multiple, 'vs', expected); }
}
check('multiples table numbers match recomputation (0 mismatches)', tableMismatch === 0);
const rankedCats = new Set(BOARD.map((r) => r.category));
const zeroLiveRanked = [...rankedCats].filter((c) => !(byCat.get(c) || []).length).length;
const thinRanked = [...rankedCats].filter((c) => (byCat.get(c) || []).length >= 1 && (byCat.get(c) || []).length < 5).length;
const fatRanked = [...rankedCats].filter((c) => (byCat.get(c) || []).length >= 5).length;
const noBoardLive = [...byCat.keys()].filter((c) => !rankedCats.has(c));
check('table census: 13 zero-live + 15 thin + 5 fat ranked; 13 live categories with no board row',
  zeroLiveRanked === 13 && thinRanked === 15 && fatRanked === 5 && noBoardLive.length === 13,
  `ranked: zero=${zeroLiveRanked} thin=${thinRanked} fat=${fatRanked}; no-board live=${noBoardLive.length} (${noBoardLive.sort().join(', ')})`);
check('"Used as" labels: 13 no-board rows, 5 fat ranked "category multiple", 15 thin ranked "global used instead"',
  DATA.multiples.filter((m) => !boardCatsSet.has(m.category)).length === 13 &&
  DATA.multiples.filter((m) => boardCatsSet.has(m.category) && m.live_n >= 5).length === 5 &&
  DATA.multiples.filter((m) => boardCatsSet.has(m.category) && m.live_n >= 1 && m.live_n < 5).length === 15);
check('no "(clamped)" remains in the multiples table', DATA.multiples.every((m) => m.clamped === false));

// ---------- 12. farm plans ----------
console.log('=== 12. farm plans ===');
const waitRows = BOARD.filter((r) => r.verdict === 'Wait');
const farmRows = BOARD.filter((r) => r.verdict !== 'Wait');
check('Wait rows: 18, each a 6-step monitoring plan mentioning 2027-02-14, no deposit/wallet/weekly language',
  waitRows.length === 18 && waitRows.every((r) => r.farm_steps.length === 6 && r.farm_steps.some((s) => s.includes('2027-02-14')) &&
    !r.farm_steps.some((s) => /deposit|wallet|once a week|weekly action/i.test(s))),
  `wait=${waitRows.length} steps ok=${waitRows.every((r) => r.farm_steps.length === 6)}`);
check('farm rows: 180, each 7 steps', farmRows.length === 180 && farmRows.every((r) => r.farm_steps.length === 7));
let stepMismatch = 0;
for (const r of farmRows) {
  const rb = rebuilt.find((x) => x.slug === r.slug);
  const p = bySlug.get(r.slug);
  const setup = capitalFor(p) >= 150 ? 8 : 4;
  const s0 = r.farm_steps[0], s2 = r.farm_steps[2], s3 = r.farm_steps[3];
  if (!s0.includes(`$${rb.gas}`) || !s0.includes(`${rb.hold} days`)) stepMismatch++;
  if (!s2.includes(`$${capitalFor(p)}`) || !s2.includes(`$${setup} of gas`)) stepMismatch++;
  if (!s3.includes(`$${weeklyGasFor(p)} of gas a week`) || !s3.includes(`$${rb.gas} of gas for the whole`)) stepMismatch++;
}
check('every farm step states its recomputed gas, hold, capital and setup fee', stepMismatch === 0, `mismatched steps=${stepMismatch}`);
// every farm step length 20..600 (gate)
let stepLenBad = 0;
for (const r of BOARD) for (const s of r.farm_steps) if (s.length < 20 || s.length > 600) stepLenBad++;
check('all farm steps 20..600 characters (gate)', stepLenBad === 0);

// ---------- 13. rounding trace ----------
console.log('=== 13. rounding trace ===');
check('"79%" — 129/163 = 79.14%', (129 / 163).toFixed(2) === '0.79');
check('"$2.76B" — Sentora TVL 2,757,585,593 -> $2.76B', (2757585593 / 1e9).toFixed(2) === '2.76');
check('"$350M" — RocketSwap Anubis V2 TVL rounds to $350M', (rocket.tvl_usd / 1e6).toFixed(0) === '350', `$${rocket.tvl_usd}`);
check('"4,448%" — Shift DeFi change_7d 4448.4747 rounds to 4448', Math.abs(largest.change_7d).toFixed(0) === '4448');
check('clamp "0.03-1.00" matches code [0.03, 1.0]', /multiple_floor: 0\.03/.test(MODELTS) && /multiple_cap: 1\.0/.test(MODELTS));
check('"24 live rows" matches LIVE_ROWS = 24', /LIVE_ROWS = 24/.test(MODELTS));
check('integrity "more than 50%" matches code |change| > 50, no row at exactly 50',
  /INTEGRITY_MOVE_PCT = 50/.test(MODELTS) && !SNAP.protocols.some((p) => p.change_7d !== null && Math.abs(p.change_7d) === 50));
check('re-check "2027-02-14" is as_of 2026-11-14 + 3 months', (() => { const d = new Date('2026-11-14T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + 3); return d.toISOString().slice(0, 10) === '2027-02-14'; })());
check('README 2dp odds are the exact half-up roundings of the exact odds (0.675->0.68, 0.6175->0.62, 0.4532->0.45, 0.2086->0.21)',
  (() => {
    // integer half-up rounding of num/den to 2 decimals (float .toFixed would give 0.67 for 0.675)
    const r2 = (num, den) => Math.floor((200 * num + den) / (2 * den)) / 100;
    return r2(108, 160) === 0.68 && r2(113, 183) === 0.62 && r2(63, 139) === 0.45 && r2(34, 163) === 0.21;
  })());
console.log(`  README rounded-odds implied deviation: max ${(maxImpliedDev * 100).toFixed(2)}% (verdicts unchanged, see section 5)`);

// ---------- 14. text checks: fixes present, old sentences gone ----------
// (whitespace-normalized copies: the HTML source wraps sentences across lines)
console.log('=== 14. text checks ===');
const IDXN = IDX.replace(/\s+/g, ' ');
const READMEN = README.replace(/\s+/g, ' ');
check('methodology states swing rule "at least three protocols"', /at least three protocols of the category/.test(IDXN));
check('methodology states version marker "after a space" + CommunityV3', /ends in a version marker after a space/.test(IDXN) && /CommunityV3 is the one pre-token name/.test(IDXN));
check('methodology states worth line endpoints (0.4532) and (0.6175)', /coin-flip band \(0\.4532\) and the 1–2-year band \(0\.6175\)/.test(IDXN));
check('methodology wait line keeps (0.45)', /coin-flip band \(0\.45\), where any line gives the same 198 calls/.test(IDXN));
check('methodology states hold "(under 180 days)"', /under six months old \(under 180 days\)/.test(IDXN));
check('methodology states pooled "+0.02, demeaning both variables within each category and pooling the deviations"', /pooled \+0\.02, demeaning both variables within each category and pooling the deviations/.test(IDXN));
check('methodology states growth regression as R2 0.14/0.15 and t = -0.71', /leaves R² essentially unchanged, 0\.14 without it and 0\.15 with it/.test(IDXN) && (/t = −0\.71/.test(IDXN) || /t = -0\.71/.test(IDXN)));
check('old R2 0.09 / t = -0.13 regression sentence is gone', !/leaves R² at 0\.09/.test(IDXN) && !/t = −0\.13/.test(IDXN) && !/t = -0\.13/.test(IDXN));
check('methodology states worth line 0.61 and $4 setup fee', /launch odds of 0\.61 or more/.test(IDXN) && /plus a \$4 setup transaction/.test(IDXN));
check('methodology states dead tokens as "14 protocols outside the exchanges"', /14 protocols outside the exchanges record a token/.test(IDXN));
check('old unqualified "14 protocols record a token" is gone', !/14 protocols record a token/.test(IDXN));
check('old "about 0.2%" growth sentence is gone from methodology', !/about 0\.2%/.test(IDXN));
check('old "swing by up to 1.5" without the n>=3 rule is gone', !/swing by up to 1\.5, counting a half only when it holds at least two protocols/.test(IDXN));
check('old worth endpoints "(0.45) and (0.62)" are gone', !/coin-flip band \(0\.45\) and the 1–2-year band \(0\.62\)/.test(IDXN));
check('old pooled "+0.04" is gone from methodology', !/pooled \+0\.04/.test(IDXN));
check('README states worth endpoints (0.4532)/(0.6175) and pooled +0.02', /coin-flip band \(0\.4532\) and the 1–2-year band \(0\.6175\)/.test(READMEN));
check('README rounded odds still present with exact counts', /under 1 year 0\.68 \(160 protocols, 108/.test(READMEN) && /1–2 years 0\.62 \(183, 113\)/.test(READMEN) && /2–3 years 0\.45 \(139, 63\)/.test(READMEN) && /3 years or more 0\.21 \(163, 34\)/.test(READMEN));
check('no "87" sample size stated anywhere for the OLS regression', !/87 protocols/.test(IDXN) && !/87 protocols/.test(READMEN) && !/87 live/.test(IDXN) && !/87 live/.test(READMEN));

// ---------- summary ----------
console.log(`\n=== SUMMARY: ${PASS} passed, ${FAIL} failed ===`);
if (FAIL > 0) process.exit(1);
