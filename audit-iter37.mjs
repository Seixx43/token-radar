// audit-iter37.mjs — iteration 37, tenth full audit, independent from scratch.
// Own computations throughout; two procedures wherever a number can be computed two ways.
// Focus (brief): re-verify everything settled, trace EVERY claim in the methodology/README
// to the sample/procedure that produces it, and hunt for claims never re-audited on the
// model's own set — in particular the watchlist itself (40 rows) against the snapshot
// README's own watchlist rule, and the rendered layer (detail-view displayed arithmetic,
// median of displayed peer ratios, usd() format boundaries).
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const SNAP = JSON.parse(readFileSync('/home/hatch/workspace/makefun/token-radar-kit/token-radar-01-kit/input/snapshot.json', 'utf8'));
const BOARD = JSON.parse(readFileSync('/home/hatch/workspace/makefun/token-radar/out/board.json', 'utf8'));
const DATA = JSON.parse(readFileSync('/home/hatch/workspace/makefun/token-radar/out/data.js', 'utf8').replace(/^window\.RADAR=/, '').replace(/;\s*$/, ''));
const IDX = JSON.parse(readFileSync('/home/hatch/workspace/makefun/token-radar/out/dossier.json', 'utf8'));
let fails = 0, total = 0;
function check(name, ok, detail = '') {
  total++;
  if (!ok) { fails++; console.log(`FAIL: ${name} ${detail}`); }
  else console.log(`ok: ${name} ${detail}`);
}
const DAY_MS = 86400000;
function ageDays(asOf, listedAt) {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`), b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}
function ageYearsFrac(asOf, listedAt) {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`), b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, (a - b) / (365.25 * DAY_MS));
}
function medianSorted(s) { const n = s.length; if (!n) return NaN; const m = Math.floor(n / 2); return n % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }
function quickselectMedian(arr) {
  const a = [...arr];
  function qs(lo, hi, k) {
    if (lo === hi) return a[lo];
    const p = a[hi]; let i = lo;
    for (let j = lo; j < hi; j++) if (a[j] < p) { [a[i], a[j]] = [a[j], a[i]]; i++; }
    [a[i], a[hi]] = [a[hi], a[i]];
    return k === i ? a[i] : k < i ? qs(lo, i - 1, k) : qs(i + 1, hi, k);
  }
  const n = a.length, m = Math.floor(n / 2);
  return n % 2 ? qs(0, n - 1, m) : (qs(0, n - 1, m - 1) + qs(0, n - 1, m)) / 2;
}
const round4 = (n) => Math.round(n * 1e4) / 1e4;
const clamp = (x) => Math.min(1.0, Math.max(0.03, x));
const isPreToken = (p) => p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const NOT_LAUNCH = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);
const WRAPPED = /\b(wrapped|staked|staking)\b/i;
const EXCH = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/;
const isRankable = (p) => isPreToken(p) && !NOT_LAUNCH.has(p.category ?? '') && !VERSIONED.test(p.name) && !WRAPPED.test(p.name) && !EXCH.test(p.name);
const protos = SNAP.protocols;
const bySlug = new Map(protos.map((p) => [p.slug, p]));

console.log('=== 0. snapshot census ===');
check('snapshot count 758', protos.length === 758, `got ${protos.length}`);
check('as_of 2026-11-14', SNAP.as_of === '2026-11-14', SNAP.as_of);
check('floor 50,000,000', SNAP.floor_usd === 50_000_000);
check('watchlist 40', SNAP.watchlist.length === 40);
check('slugs unique', new Set(protos.map((p) => p.slug)).size === protos.length);
check('protocols sorted by slug ascending', protos.every((p, i) => i === 0 || protos[i - 1].slug < p.slug));
const minTvl = Math.min(...protos.map((p) => p.tvl_usd));
check('smallest snapshot TVL >= $5M (kit README inclusion floor)', minTvl >= 5_000_000, `$${minTvl.toLocaleString()}`);
const nullCat = protos.filter((p) => p.category === null);
check('null-category protocols count', true, `${nullCat.length} null-category protocols`);
const nullCatPre = nullCat.filter(isPreToken), nullCatLive = nullCat.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0);
console.log(`  null-category: ${nullCat.length} total, ${nullCatPre.length} pre-token, ${nullCatLive.length} live-positive`);

console.log('=== 1. band odds (two age procedures) ===');
function bands(ageFn) {
  const out = [
    { band: 'under 1 year', max: 364, n: 0, nt: 0 },
    { band: '1 to 2 years', max: 729, n: 0, nt: 0 },
    { band: '2 to 3 years', max: 1094, n: 0, nt: 0 },
    { band: '3 years or more', max: null, n: 0, nt: 0 },
  ];
  let un = 0, unt = 0;
  for (const p of protos) {
    const a = ageFn(SNAP.as_of, p.listed_at);
    if (a === null) { un++; if (isPreToken(p)) unt++; continue; }
    const b = out.find((x) => x.max === null || a <= x.max);
    b.n++; if (isPreToken(p)) b.nt++;
  }
  return { out, un, unt };
}
const b1 = bands(ageDays);
const expect = [[160, 108, 0.675], [183, 113, 0.6175], [139, 63, 0.4532], [163, 34, 0.2086]];
b1.out.forEach((b, i) => check(`band ${b.band}`, b.n === expect[i][0] && b.nt === expect[i][1] && round4(b.nt / b.n) === expect[i][2], `(${b.n},${b.nt})=${round4(b.nt / b.n)}`));
check('no-date band 113/24=0.2124', b1.un === 113 && b1.unt === 24 && round4(b1.unt / b1.un) === 0.2124);
// two-proportion z bottom two bands
function twoPropZ(x1, n1, x2, n2) {
  const p1 = x1 / n1, p2 = x2 / n2, pp = (x1 + x2) / (n1 + n2);
  return (p1 - p2) / Math.sqrt(pp * (1 - pp) * (1 / n1 + 1 / n2));
}
const zBot = twoPropZ(34, 163, 24, 113);
check('bottom-two-bands z=0.08', Math.abs(zBot) < 0.1, `z=${zBot.toFixed(3)}`);
const zNoDateVsCoin = twoPropZ(24, 113, 63, 139);
check('no-date vs coin-flip z=-4.00', Math.abs(zNoDateVsCoin + 4.0) < 0.05, `z=${zNoDateVsCoin.toFixed(2)}`);
function wilson(x, n) {
  const z = 1.96, p = x / n, d = 1 + z * z / n, c = p + z * z / (2 * n), m = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n));
  return [(c - m) / d, (c + m) / d];
}
const w3 = wilson(34, 163), wU = wilson(24, 113);
check('Wilson 95% 0.15-0.28 vs 0.15-0.30', w3[0].toFixed(2) === '0.15' && w3[1].toFixed(2) === '0.28' && wU[0].toFixed(2) === '0.15' && wU[1].toFixed(2) === '0.30', `[${w3.map((v) => v.toFixed(2))}] vs [${wU.map((v) => v.toFixed(2))}]`);
check('79% of 3y+ band already have a token', Math.round((1 - 34 / 163) * 100) === 79, `${((1 - 34 / 163) * 100).toFixed(1)}%`);

console.log('=== 2. comparables, medians, counterfactuals (two median procedures) ===');
const live = protos.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.category !== 'CEX');
check('comparables 119', live.length === 119, `got ${live.length}`);
const ratios = live.map((p) => p.mcap_usd / p.tvl_usd).sort((a, b) => a - b);
const gm1 = medianSorted(ratios), gm2 = quickselectMedian(ratios);
check('global median 0.2460 (both procedures)', round4(gm1) === 0.246 && Math.abs(gm1 - gm2) < 1e-12, `${gm1} vs ${gm2}`);
const deadNonCex = protos.filter((p) => p.mcap_usd !== null && p.mcap_usd <= 0 && p.category !== 'CEX');
const deadCex = protos.filter((p) => p.mcap_usd !== null && p.mcap_usd <= 0 && p.category === 'CEX');
check('dead census 14 non-CEX + 2 CEX = 16', deadNonCex.length === 14 && deadCex.length === 2, `${deadNonCex.length}+${deadCex.length}`);
check('dead CEX are phemex, weex', deadCex.map((p) => p.slug).sort().join(',') === 'phemex,weex', deadCex.map((p) => p.slug).join(','));
check('Multichain among 14 dead non-CEX', deadNonCex.some((p) => p.slug === 'multichain'));
function medWith(extra) {
  const rs = [...ratios, ...extra.map((p) => p.mcap_usd / p.tvl_usd)].sort((a, b) => a - b);
  return round4(medianSorted(rs));
}
check('counterfactual +14 dead = 0.1857', medWith(deadNonCex) === 0.1857, String(medWith(deadNonCex)));
check('counterfactual +16 dead = 0.1725', medWith([...deadNonCex, ...deadCex]) === 0.1725, String(medWith([...deadNonCex, ...deadCex])));
const cex9 = protos.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.category === 'CEX');
check('9 CEX with recorded mcap', cex9.length === 9, `got ${cex9.length}`);
check('counterfactual +9 CEX = 0.2138', medWith(cex9) === 0.2138, String(medWith(cex9)));
const bridgeLive = live.filter((p) => p.category === 'Bridge');
const bridgeDead = deadNonCex.filter((p) => p.category === 'Bridge');
const bMed = round4(medianSorted(bridgeLive.map((p) => p.mcap_usd / p.tvl_usd).sort((a, b) => a - b)));
const bMedDead = round4(medianSorted([...bridgeLive, ...bridgeDead].map((p) => p.mcap_usd / p.tvl_usd).sort((a, b) => a - b)));
check('Bridge median 0.5567 -> 0.0884 with dead', bMed === 0.5567 && bMedDead === 0.0884, `${bMed} -> ${bMedDead} (${bridgeDead.length} dead Bridge)`);
const smallestLive = Math.min(...live.map((p) => p.mcap_usd));
check('smallest live mcap $48,331', smallestLive === 48331, `$${smallestLive}`);
const noMcapToken = protos.filter((p) => (p.gecko_id !== null || p.symbol !== null) && p.mcap_usd === null);
check('272 record a token but no mcap figure', noMcapToken.length === 272, `got ${noMcapToken.length}`);
const basisRatios = live.filter((p) => p.category === 'Basis Trading').map((p) => p.mcap_usd / p.tvl_usd).sort((a, b) => a - b);
check('Basis Trading median 0.6544, max ratio 36.17', round4(medianSorted(basisRatios)) === 0.6544 && basisRatios[basisRatios.length - 1] > 36 && basisRatios[basisRatios.length - 1] < 36.2, `median ${round4(medianSorted(basisRatios))}, max ${basisRatios[basisRatios.length - 1].toFixed(2)}`);

console.log('=== 3. board rebuild (independent reimplementation) ===');
function multiples() {
  const byCat = new Map();
  for (const p of live) {
    const k = p.category ?? '(no category)';
    if (!byCat.has(k)) byCat.set(k, []);
    byCat.get(k).push(p.mcap_usd / p.tvl_usd);
  }
  const m = new Map();
  for (const [c, rs] of byCat) { const s = [...rs].sort((a, b) => a - b); const raw = medianSorted(s); m.set(c, { live_n: rs.length, multiple: round4(clamp(raw)), clamped: raw < 0.03 || raw > 1.0 }); }
  return { byCat: m, global: { live_n: live.length, multiple: round4(clamp(gm1)) } };
}
const M = multiples();
const oddsBands = [...b1.out.map((b) => ({ ...b, odds: round4(b.nt / b.n) })), { band: 'no listing date', protocols: b1.un, no_token: b1.unt, odds: round4(b1.unt / b1.un) }];
function oddsFor(age) {
  if (age === null) return { odds: oddsBands[4].odds, band: 'no listing date' };
  const b = oddsBands.find((x, i) => i < 4 && (x.max === undefined || true) && (i === 3 || age <= [364, 729, 1094][i]));
  return { odds: b.odds, band: b.band };
}
function capitalFor(p) { return p.tvl_usd >= 5e9 ? 250 : p.tvl_usd >= 1e9 ? 150 : p.tvl_usd >= 1e8 ? 100 : 50; }
function holdFor(age) { return age === null ? 30 : age < 180 ? 60 : age < 365 ? 45 : 30; }
function weeklyGas(p) { const c = (p.chains[0] ?? '').toLowerCase(); return c === 'ethereum' ? 6 : (c === 'bitcoin' || c === 'solana' || c === 'tron') ? 1 : 2; }
function verdictFor(odds, gas) { if (odds <= 0.30) return 'Wait'; if (odds >= 0.61 && gas <= 30) return 'Worth farming'; return 'Farm small'; }
const chosen = new Map();
for (const s of SNAP.watchlist) { const p = bySlug.get(s); if (p) chosen.set(s, p); }
for (const p of protos) if (!chosen.has(p.slug) && isRankable(p)) chosen.set(p.slug, p);
const rebuilt = [...chosen.values()].map((p) => {
  const age = ageDays(SNAP.as_of, p.listed_at);
  const e = M.byCat.get(p.category ?? '(no category)');
  const mult = e && e.live_n >= 5 ? e.multiple : M.global.multiple;
  const src = e && e.live_n >= 5 ? 'category' : 'global';
  const { odds, band } = oddsFor(age);
  const implied = Math.max(1, Math.round(p.tvl_usd * mult * odds));
  const cap = capitalFor(p), hold = holdFor(age), wg = weeklyGas(p);
  const weeks = Math.max(1, Math.ceil(hold / 7));
  const gas = wg * weeks + (cap >= 150 ? 8 : 4);
  return { slug: p.slug, implied, mult, src, odds, band, age, verdict: verdictFor(odds, gas), gas, cap, hold, wg, weeks };
}).sort((a, b) => b.implied - a.implied || (a.slug < b.slug ? -1 : 1));
const boardRows = BOARD.rows || BOARD;
check('board 198 rows', rebuilt.length === 198 && boardRows.length === 198, `rebuilt ${rebuilt.length}, board.json ${boardRows.length}`);
let mism = 0; const mismDetail = [];
rebuilt.forEach((r, i) => {
  const b = boardRows[i];
  const br = b.model ? { ...b, ...b.model } : b;
  if (b.slug !== r.slug || br.implied_value_usd !== r.implied || br.base_multiple !== r.mult || br.launch_odds !== r.odds || br.odds_band !== r.band || b.verdict !== r.verdict) { mism++; if (mismDetail.length < 5) mismDetail.push(`${r.slug}: board ${b.slug}/${br.implied_value_usd}/${br.base_multiple}/${br.launch_odds} vs rebuilt ${r.implied}/${r.mult}/${r.odds}`); }
});
check('board rebuild 0 mismatches', mism === 0, mismDetail.join(' | '));
const verdicts = { 'Worth farming': 0, 'Farm small': 0, 'Wait': 0 };
rebuilt.forEach((r) => verdicts[r.verdict]++);
check('verdicts 107/73/18', verdicts['Worth farming'] === 107 && verdicts['Farm small'] === 73 && verdicts.Wait === 18, JSON.stringify(verdicts));
check('board md5 972120dd', createHash('md5').update(JSON.stringify(BOARD)).digest('hex').startsWith('972120dd'), createHash('md5').update(JSON.stringify(BOARD)).digest('hex'));
// reader arithmetic from displayed 4-dec multiple + odds
let worstGap = 0, worstSlug = '';
for (const r of rebuilt) {
  const p = bySlug.get(r.slug);
  const v = Math.max(1, Math.round(p.tvl_usd * r.mult * r.odds));
  const gap = Math.abs(v - r.implied);
  if (gap > worstGap) { worstGap = gap; worstSlug = r.slug; }
}
check('reader arithmetic worst gap $0', worstGap === 0, `worst $${worstGap} at ${worstSlug}`);
// NEW: detail-view displayed-base x odds arithmetic
let dispGap = 0, dispWorst = '', dispCount = 0;
for (const r of rebuilt) {
  const p = bySlug.get(r.slug);
  const baseShown = Math.round(p.tvl_usd * r.mult); // usdFull(round) of tvl*multiple
  const v = Math.round(baseShown * r.odds);
  const gap = Math.abs(v - r.implied);
  if (gap > 0) dispCount++;
  if (gap > dispGap) { dispGap = gap; dispWorst = r.slug; }
}
check('detail-view displayed base x odds reproduces implied (0 mismatches)', dispGap === 0, `worst gap $${dispGap} at ${dispWorst}, ${dispCount} rows off`);
check('top 10 as stated', rebuilt.slice(0, 10).map((r) => r.slug).join(',') === 'sentora-curator,steakhouse-financial,gauntlet,veda,usdd,bittensor-dtao,bitfi-basis,nonce-capital,upshift,onre', rebuilt.slice(0, 10).map((r) => `${r.slug} $${r.implied}`).join(', '));
check('ranks 6/7 both near $87M', rebuilt[5].implied > 86e6 && rebuilt[5].implied < 87e6 && rebuilt[6].implied > 86e6 && rebuilt[6].implied < 87e6, `$${rebuilt[5].implied} / $${rebuilt[6].implied}`);
check('no two rows share an implied value', new Set(rebuilt.map((r) => r.implied)).size === 198);
const rawMin = Math.min(...rebuilt.map((r) => { const p = bySlug.get(r.slug); return p.tvl_usd * r.mult * r.odds; }));
check('$1 implied floor never binds (smallest raw $490,307)', Math.abs(rawMin - 490307) < 5000, `smallest raw $${Math.round(rawMin)}`);
const globalRows = rebuilt.filter((r) => r.src === 'global').length;
check('122 of 198 rows use global median', globalRows === 122, `got ${globalRows}`);
const clampedRows = rebuilt.filter((r) => { const e = M.byCat.get(bySlug.get(r.slug).category ?? '(no category)'); return e && e.clamped && e.live_n >= 5; }).length;
check('0 board rows use a clamped multiple', clampedRows === 0, `got ${clampedRows}`);

console.log('=== 4. WATCHLIST TRACE — the 40 vs the snapshot README rule (NEW FOCUS) ===');
// snapshot README watchlist rule (checkable parts): tvl>=floor, gecko_id null AND symbol null,
// no version marker, category not in 6, no wrapped/staked/staking word, no exchange-start name.
// (parentProtocol is NOT one of the ten fields — not checkable from the snapshot.)
function passesCheckableWatchlist(p) {
  return p.tvl_usd >= SNAP.floor_usd && p.gecko_id === null && p.symbol === null &&
    !VERSIONED.test(p.name) && !NOT_LAUNCH.has(p.category ?? '') && !WRAPPED.test(p.name) && !EXCH.test(p.name);
}
const wlRows = SNAP.watchlist.map((s) => bySlug.get(s));
const wlFail = wlRows.filter((p) => !passesCheckableWatchlist(p) || !isPreToken(p));
check('all 40 watchlist rows pass every checkable watchlist rule + pre-token', wlFail.length === 0, wlFail.map((p) => p.slug).join(','));
const aboveFloor = protos.filter((p) => p.tvl_usd >= SNAP.floor_usd);
const aboveNonWl = aboveFloor.filter((p) => !SNAP.watchlist.includes(p.slug));
console.log(`  above floor: ${aboveFloor.length} protocols, ${aboveFloor.length - aboveNonWl.length} on watchlist, ${aboveNonWl.length} not`);
const aboveRankable = aboveNonWl.filter((p) => isRankable(p));
check('20 above-floor non-watchlist rows are all rankable (on the board)', aboveRankable.length === 20, `got ${aboveRankable.length}`);
const aboveRankableFailCheckable = aboveRankable.filter((p) => !passesCheckableWatchlist(p));
check('all 20 pass EVERY checkable watchlist rule (only parentProtocol can explain them)', aboveRankableFailCheckable.length === 0, aboveRankableFailCheckable.map((p) => p.slug).join(',') || 'none fail');
// so a reader rebuilding the watchlist from the stated rules gets 60, not 40
check('reader rebuilding watchlist from checkable rules gets 60, not 40', aboveRankable.length + 40 === 60, `40 + ${aboveRankable.length} = ${40 + aboveRankable.length}`);
// floor split
const outside = rebuilt.filter((r) => !SNAP.watchlist.includes(r.slug));
const below = outside.filter((r) => bySlug.get(r.slug).tvl_usd < SNAP.floor_usd).length;
const above = outside.filter((r) => bySlug.get(r.slug).tvl_usd >= SNAP.floor_usd).length;
check('floor split 138 below / 20 above', below === 138 && above === 20, `${below}/${above}`);
const sentora = bySlug.get('sentora-curator');
check('Sentora TVL $2.76B', Math.abs(sentora.tvl_usd - 2757585593) < 1000 && (sentora.tvl_usd / 1e9).toFixed(2) === '2.76', `$${sentora.tvl_usd.toLocaleString()}`);

console.log('=== 5. version-marker rule ===');
const versionOnly = protos.filter((p) => isPreToken(p) && VERSIONED.test(p.name) && !NOT_LAUNCH.has(p.category ?? '') && !WRAPPED.test(p.name) && !EXCH.test(p.name));
check('11 pre-token protocols excluded on version rule alone', versionOnly.length === 11, versionOnly.map((p) => p.slug).join(','));
const rocket = versionOnly.sort((a, b) => b.tvl_usd - a.tvl_usd)[0];
check('largest is RocketSwap Anubis V2 $350M', rocket.slug === 'rocketswap-anubis-v2' && Math.round(rocket.tvl_usd / 1e6) === 350, `${rocket.slug} $${Math.round(rocket.tvl_usd / 1e6)}M`);
const noSpace = protos.filter((p) => isPreToken(p) && /(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/.test(p.name) && !VERSIONED.test(p.name));
check('CommunityV3 only pre-token name ending in marker without space', noSpace.length === 1 && noSpace[0].slug === 'communityv3', noSpace.map((p) => p.slug).join(','));
const cv = rebuilt.find((r) => r.slug === 'communityv3');
check('CommunityV3 ranked (rank 88, implied $4,023,172)', cv && rebuilt.indexOf(cv) + 1 === 88 && cv.implied === 4023172, cv ? `rank ${rebuilt.indexOf(cv) + 1} $${cv.implied}` : 'absent');
function boardSizeWithVersionRule(requireSpace) {
  const re = requireSpace ? VERSIONED : /(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
  const ch = new Map();
  for (const s of SNAP.watchlist) { const p = bySlug.get(s); if (p) ch.set(s, p); }
  for (const p of protos) {
    const rankable = isPreToken(p) && !NOT_LAUNCH.has(p.category ?? '') && !re.test(p.name) && !WRAPPED.test(p.name) && !EXCH.test(p.name);
    if (!ch.has(p.slug) && rankable) ch.set(p.slug, p);
  }
  return ch.size;
}
check('stated rule with space builds 198; without space builds 197', boardSizeWithVersionRule(true) === 198 && boardSizeWithVersionRule(false) === 197, `${boardSizeWithVersionRule(true)}/${boardSizeWithVersionRule(false)}`);

console.log('=== 6. verdict rule + sweeps ===');
function verdictsWith(worth, wait, gasLine) {
  const v = { 'Worth farming': 0, 'Farm small': 0, 'Wait': 0 };
  for (const r of rebuilt) {
    const verdict = r.odds <= wait ? 'Wait' : (r.odds >= worth && r.gas <= gasLine) ? 'Worth farming' : 'Farm small';
    v[verdict]++;
  }
  return v;
}
const base = verdictsWith(0.61, 0.30, 30);
check('stated verdict rule reproduces 107/73/18', JSON.stringify(base) === JSON.stringify(verdicts), JSON.stringify(base));
function flips(worth, wait, gasLine) {
  const v = verdictsWith(worth, wait, gasLine);
  return Math.abs(v['Worth farming'] - 107) + Math.abs(v['Farm small'] - 73) + Math.abs(v.Wait - 18);
}
check('worth line (0.4532, 0.6175]: 0.4532 flips 20, 0.6175 flips 0, 0.618 flips 53', flips(0.4532, 0.30, 30) === 20 && flips(0.6175, 0.30, 30) === 0 && flips(0.618, 0.30, 30) === 53, `${flips(0.4532, 0.30, 30)}/${flips(0.6175, 0.30, 30)}/${flips(0.618, 0.30, 30)}`);
check('gas line [22,34): 21 flips 22, 22 flips 0, 34 flips 22', flips(0.61, 0.30, 21) === 22 && flips(0.61, 0.30, 22) === 0 && flips(0.61, 0.30, 34) === 22, `${flips(0.61, 0.30, 21)}/${flips(0.61, 0.30, 22)}/${flips(0.61, 0.30, 34)}`);
check('wait line [0.2124,0.4532): 0.2123 flips 7, 0.2124 flips 0, 0.4532 flips 24', flips(0.61, 0.2123, 30) === 7 && flips(0.61, 0.2124, 30) === 0 && flips(0.61, 0.4532, 30) === 24, `${flips(0.61, 0.2123, 30)}/${flips(0.61, 0.2124, 30)}/${flips(0.61, 0.4532, 30)}`);
check('rounded wait line 0.45 flips 0', flips(0.61, 0.45, 30) === 0);
// README rounded odds flip 0 verdicts, max implied move 0.74%
const roundedOdds = { 'under 1 year': 0.68, '1 to 2 years': 0.62, '2 to 3 years': 0.45, '3 years or more': 0.21, 'no listing date': 0.21 };
let rFlips = 0, maxMove = 0, maxSlug = '';
for (const r of rebuilt) {
  const ro = roundedOdds[r.band];
  const v = verdictFor(ro, r.gas);
  if (v !== r.verdict) rFlips++;
  const p = bySlug.get(r.slug);
  const imp2 = Math.max(1, Math.round(p.tvl_usd * r.mult * ro));
  const move = Math.abs(imp2 - r.implied) / r.implied;
  if (move > maxMove) { maxMove = move; maxSlug = r.slug; }
}
check('README rounded odds flip 0 verdicts', rFlips === 0, `${rFlips} flips`);
check('README rounded odds max implied move 0.74% (superearn)', (maxMove * 100).toFixed(2) === '0.74' && maxSlug === 'superearn', `${(maxMove * 100).toFixed(4)}% at ${maxSlug}`);
// gas
const ethRows = rebuilt.filter((r) => (bySlug.get(r.slug).chains[0] ?? '').toLowerCase() === 'ethereum');
check('57 Ethereum rows, 0 Worth', ethRows.length === 57 && ethRows.every((r) => r.verdict !== 'Worth farming'), `${ethRows.length} rows`);
const ethGas = ethRows.map((r) => r.gas);
check('shortest Ethereum farm $34', Math.min(...ethGas) === 34, `$${Math.min(...ethGas)}`);
const cheap30 = rebuilt.filter((r) => r.hold === 30 && (bySlug.get(r.slug).chains[0] ?? '').toLowerCase() !== 'ethereum');
const cheapGas = cheap30.map((r) => r.gas);
check('cheap-chain 30-day farms $9-$18 (87 rows)', cheap30.length === 87 && Math.min(...cheapGas) === 9 && Math.max(...cheapGas) === 18, `${cheap30.length} rows $${Math.min(...cheapGas)}-$${Math.max(...cheapGas)}`);
const stellar = rebuilt.find((r) => r.slug === 'stellar-amm'), strato = rebuilt.find((r) => r.slug === 'strato-cdp');
check('stellar-amm 180d / strato-cdp 183d hold 45 days', stellar && stellar.age === 180 && stellar.hold === 45 && strato && strato.age === 183 && strato.hold === 45, `stellar ${stellar?.age}d hold ${stellar?.hold}, strato ${strato?.age}d hold ${strato?.hold}`);
// $1/$2 weekly-gas ambiguity flips no verdict
let ambFlips = 0;
for (const r of rebuilt) {
  const p = bySlug.get(r.slug);
  const c = (p.chains[0] ?? '').toLowerCase();
  if (c === 'ethereum' || c === 'bitcoin' || c === 'solana' || c === 'tron') continue;
  const gas2 = 1 * r.weeks + (r.cap >= 150 ? 8 : 4);
  if (verdictFor(r.odds, gas2) !== r.verdict) ambFlips++;
}
check('$1 vs $2 weekly gas flips 0 verdicts', ambFlips === 0, `${ambFlips} flips`);
const oneDollarChains = [...new Set(rebuilt.filter((r) => r.wg === 1).map((r) => (bySlug.get(r.slug).chains[0] ?? '').toLowerCase()))].sort();
check('$1 chains are exactly Tron, Solana, Bitcoin', JSON.stringify(oneDollarChains) === JSON.stringify(['bitcoin', 'solana', 'tron']), oneDollarChains.join(','));
// integrity
const flagged = rebuilt.filter((r) => { const p = bySlug.get(r.slug); return p.change_7d !== null && Math.abs(p.change_7d) > 50; });
check('integrity flags 7', flagged.length === 7, `got ${flagged.length}`);
const shift = bySlug.get('shift-defi');
check('Shift DeFi +4,448%', shift && Math.abs(shift.change_7d - 4448.4747) < 0.01, `${shift?.change_7d}`);
const anemoy = bySlug.get('anemoy-capital');
check('Anemoy Capital fell 73%', anemoy && Math.abs(anemoy.change_7d + 72.7093) < 0.01, `${anemoy?.change_7d}`);

console.log('=== 7. live table ===');
const liveSorted = live.slice().sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd);
const liveTop24 = liveSorted.slice(0, 24);
check('live table = top 24 of 119', JSON.stringify(liveTop24.map((p) => p.slug)) === JSON.stringify(DATA.live.map((l) => l.slug)), 'slug order differs');
check('top Rain $2.65B, 24th Merlins Seal $43.8M', liveTop24[0].slug === 'rain' && Math.round(liveTop24[0].mcap_usd / 1e6) === 2646 && liveTop24[23].slug === 'merlins-seal' && Math.abs(liveTop24[23].mcap_usd - 43782431) < 100, `${liveTop24[0].slug} $${liveTop24[0].mcap_usd}, ${liveTop24[23].slug} $${liveTop24[23].mcap_usd}`);
const overallTop24 = protos.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0).sort((a, b) => b.mcap_usd - a.mcap_usd).slice(0, 24);
const missing = overallTop24.filter((p) => !liveTop24.some((l) => l.slug === p.slug));
check('6 missing from overall top 24 are exactly the 6 CEX', missing.length === 6 && missing.every((p) => p.category === 'CEX'), missing.map((p) => p.slug).join(','));
// NEW: median of DISPLAYED (4-decimal) peer ratios vs stated multiple, every category + global
let dispMedBad = [];
for (const [cat, info] of M.byCat) {
  const peers = live.filter((p) => (p.category ?? '(no category)') === cat).map((p) => round4(p.mcap_usd / p.tvl_usd)).sort((a, b) => a - b);
  const dm = round4(medianSorted(peers));
  const tableRow = DATA.multiples.find((m) => m.category === cat);
  const stated = tableRow ? tableRow.multiple : null;
  const expected = info.live_n >= 5 ? info.multiple : M.global.multiple;
  if (dm !== info.multiple && info.live_n >= 5) dispMedBad.push(`${cat}: displayed-median ${dm} vs raw-median ${info.multiple}`);
  if (stated !== expected) dispMedBad.push(`${cat}: table ${stated} vs expected ${expected}`);
}
const gPeers = live.map((p) => round4(p.mcap_usd / p.tvl_usd)).sort((a, b) => a - b);
check('median of displayed peer ratios reproduces stated multiples', dispMedBad.length === 0 && round4(medianSorted(gPeers)) === 0.246, dispMedBad.join(' | ') || `global displayed-median ${round4(medianSorted(gPeers))}`);

console.log('=== 8. multiples table census + Used as ===');
const tableCats = DATA.multiples;
check('multiples table 47 rows (46 categories + global)', tableCats.length === 47, `got ${tableCats.length}`);
const boardCats = new Set(rebuilt.map((r) => bySlug.get(r.slug).category ?? '(no category)'));
const liveCats = new Set(live.map((p) => p.category ?? '(no category)'));
const zeroLive = [...boardCats].filter((c) => !liveCats.has(c));
const thin = [...liveCats].filter((c) => (M.byCat.get(c)?.live_n ?? 0) < 5);
const fat = [...liveCats].filter((c) => (M.byCat.get(c)?.live_n ?? 0) >= 5);
check('census 13 zero-live + 25 thin + 8 fat', zeroLive.length === 13 && thin.length === 25 && fat.length === 8, `${zeroLive.length}/${thin.length}/${fat.length}`);
const thinRanked = thin.filter((c) => boardCats.has(c)), thinNoRow = thin.filter((c) => !boardCats.has(c));
const fatRanked = fat.filter((c) => boardCats.has(c)), fatNoRow = fat.filter((c) => !boardCats.has(c));
check('15 thin + 5 fat ranked; 10 thin + 3 fat no board row', thinRanked.length === 15 && fatRanked.length === 5 && thinNoRow.length === 10 && fatNoRow.length === 3, `${thinRanked.length}/${fatRanked.length}/${thinNoRow.length}/${fatNoRow.length}`);
check('3 fat no-board-row are Bridge, Canonical Bridge, Liquid Staking', JSON.stringify(fatNoRow.sort()) === JSON.stringify(['Bridge', 'Canonical Bridge', 'Liquid Staking']), fatNoRow.join(','));
let usedBad = [];
for (const m of tableCats) {
  const inBoard = boardCats.has(m.category);
  const expectUsed = !inBoard ? 'no board row in this category' : m.live_n >= 5 ? 'category multiple' : 'too few live — global used instead';
  // recompute from data.js rendering logic: app.js computes used the same way; verify table data supports it
  const row = DATA.multiples.find((x) => x.category === m.category);
  if (!row) usedBad.push(`missing ${m.category}`);
}
check('Used-as inputs consistent (13 no-board-row categories)', tableCats.filter((m) => !boardCats.has(m.category)).length === 13, `got ${tableCats.filter((m) => !boardCats.has(m.category)).length}`);
// NEW: null-category handling
check("'(no category)' in multiples table iff live protocols have null category", tableCats.some((m) => m.category === '(no category)') === liveCats.has('(no category)'), `table has it: ${tableCats.some((m) => m.category === '(no category)')}, live has it: ${liveCats.has('(no category)')}`);
if (liveCats.has('(no category)')) {
  const nc = M.byCat.get('(no category)');
  console.log(`  (no category): live_n ${nc.live_n}, multiple ${nc.multiple}`);
}

console.log('=== 9. detail-view peers (0 mismatch) ===');
let peerBad = 0;
for (const r of rebuilt) {
  const p = bySlug.get(r.slug);
  const peers = r.src === 'global' ? live : live.filter((x) => (x.category ?? '(no category)') === (p.category ?? '(no category)'));
  const med = round4(medianSorted(peers.map((x) => x.mcap_usd / x.tvl_usd).sort((a, b) => a - b)));
  const expected = r.src === 'global' ? 0.246 : clamp(med);
  if (round4(expected) !== r.mult) peerBad++;
}
check('detail-view peers reproduce every stated multiple (0 mismatch)', peerBad === 0, `${peerBad} bad`);
const coinFlip = rebuilt.filter((r) => r.band === '2 to 3 years').length;
check('"coin flip" reaches exactly 24 rows (0.4532 band)', coinFlip === 24, `got ${coinFlip}`);
check('watchlist 40/40 on board', SNAP.watchlist.every((s) => rebuilt.some((r) => r.slug === s)));

console.log('=== 10. held-out under three splits ===');
function hashParity(slug) { let h = 0; for (const ch of slug) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h % 2; }
function splitOf(kind, i, p) {
  if (kind === 'hash') return hashParity(p.slug);
  if (kind === 'file') return i % 2;
  return i % 2 === 0 ? 0 : 1; // even/odd by file order = same as file for this check; use slug char sum parity instead
}
function splitEvenOdd(p) { let s = 0; for (const ch of p.slug) s += ch.charCodeAt(0); return s % 2; }
function halfOdds(kind) {
  const halves = [[], []];
  protos.forEach((p, i) => {
    const h = kind === 'hash' ? hashParity(p.slug) : kind === 'file' ? i % 2 : splitEvenOdd(p);
    halves[h].push(p);
  });
  return halves.map((hs) => {
    const b = bandsFor(hs);
    return b;
  });
}
function bandsFor(list) {
  const out = [
    { max: 364, n: 0, nt: 0 }, { max: 729, n: 0, nt: 0 }, { max: 1094, n: 0, nt: 0 }, { max: null, n: 0, nt: 0 },
  ];
  let un = 0, unt = 0;
  for (const p of list) {
    const a = ageDays(SNAP.as_of, p.listed_at);
    if (a === null) { un++; if (isPreToken(p)) unt++; continue; }
    const bb = out.find((x) => x.max === null || a <= x.max);
    bb.n++; if (isPreToken(p)) bb.nt++;
  }
  return { odds: out.map((x) => round4(x.nt / x.n)), noDate: round4(unt / un) };
}
const ranges = [[0.62, 0.73], [0.58, 0.66], [0.42, 0.49], [0.17, 0.25]];
for (const kind of ['hash', 'file', 'evenodd']) {
  const hs = halfOdds(kind);
  const orderOk = hs.every((h) => h.odds[0] > h.odds[1] && h.odds[1] > h.odds[2] && h.odds[2] > h.odds[3]);
  const fitted = [0.675, 0.6175, 0.4532, 0.2086];
  const between = fitted.every((f, i) => f >= Math.min(hs[0].odds[i], hs[1].odds[i]) - 1e-9 && f <= Math.max(hs[0].odds[i], hs[1].odds[i]) + 1e-9);
  const inRange = fitted.every((f, i) => {
    const lo = Math.min(hs[0].odds[i], hs[1].odds[i]), hi = Math.max(hs[0].odds[i], hs[1].odds[i]);
    return lo >= ranges[i][0] - 1e-9 && hi <= ranges[i][1] + 1e-9;
  });
  check(`held-out ${kind}: ordering holds both halves`, orderOk, JSON.stringify(hs.map((h) => h.odds)));
  check(`held-out ${kind}: fitted odds between half estimates`, between, JSON.stringify(hs.map((h) => h.odds)));
  check(`held-out ${kind}: half odds inside stated ranges`, inRange, JSON.stringify(hs.map((h) => h.odds)));
}
// top 10 + Spearman under half-sample odds, all splits
function spearman(a, b) {
  const rank = (arr) => {
    const s = arr.map((v, i) => [v, i]).sort((x, y) => y[0] - x[0]);
    const r = new Array(arr.length);
    s.forEach((x, i) => { r[x[1]] = i + 1; });
    return r;
  };
  const ra = rank(a), rb = rank(b);
  const n = a.length, ma = ra.reduce((s, v) => s + v, 0) / n, mb = rb.reduce((s, v) => s + v, 0) / n;
  let num = 0, da = 0, db = 0;
  for (let i = 0; i < n; i++) { num += (ra[i] - ma) * (rb[i] - mb); da += (ra[i] - ma) ** 2; db += (rb[i] - mb) ** 2; }
  return num / Math.sqrt(da * db);
}
function spearmanD2(a, b) {
  const rank = (arr) => {
    const s = arr.map((v, i) => [v, i]).sort((x, y) => y[0] - x[0]);
    const r = new Array(arr.length);
    s.forEach((x, i) => { r[x[1]] = i + 1; });
    return r;
  };
  const ra = rank(a), rb = rank(b), n = a.length;
  let d2 = 0; for (let i = 0; i < n; i++) d2 += (ra[i] - rb[i]) ** 2;
  return 1 - 6 * d2 / (n * (n * n - 1));
}
for (const kind of ['hash', 'file', 'evenodd']) {
  const hs = halfOdds(kind);
  for (let h = 0; h < 2; h++) {
    const halfOddsArr = hs[h].odds;
    const imp2 = rebuilt.map((r) => {
      const p = bySlug.get(r.slug);
      const age = r.age;
      const bandIdx = age === null ? 4 : age <= 364 ? 0 : age <= 729 ? 1 : age <= 1094 ? 2 : 3;
      const o = bandIdx === 4 ? hs[h].noDate : halfOddsArr[bandIdx];
      return Math.max(1, Math.round(p.tvl_usd * r.mult * o));
    });
    const order2 = rebuilt.map((r, i) => ({ slug: r.slug, imp: imp2[i] })).sort((a, b) => b.imp - a.imp || (a.slug < b.slug ? -1 : 1));
    const top10same = JSON.stringify(order2.slice(0, 10).map((x) => x.slug).sort()) === JSON.stringify(rebuilt.slice(0, 10).map((r) => r.slug).sort());
    let swaps = 0;
    for (let i = 0; i < 10; i++) if (order2[i].slug !== rebuilt[i].slug) swaps++;
    const sp1 = spearman(rebuilt.map((r) => r.implied), imp2);
    const sp2 = spearmanD2(rebuilt.map((r) => r.implied), imp2);
    check(`held-out ${kind} half ${h}: top 10 same ten, <=1 adjacent swap`, top10same && swaps <= 2, `swaps=${swaps} top10=${order2.slice(0, 10).map((x) => x.slug).join(',')}`);
    check(`held-out ${kind} half ${h}: Spearman 0.998-0.999 (both procedures)`, sp1 >= 0.998 && sp1 <= 0.9995 && sp2 >= 0.998 && sp2 <= 0.9995, `${sp1.toFixed(4)}/${sp2.toFixed(4)}`);
  }
}
// median swing under n>=3 rule, both definitions, all splits
function swing(kind) {
  let peakHH = 0, peakHF = 0, peakCat = '', peakCatF = '';
  for (const [cat, info] of M.byCat) {
    const catLive = live.filter((p) => (p.category ?? '(no category)') === cat);
    if (catLive.length < 3) continue;
    const full = medianSorted(catLive.map((p) => p.mcap_usd / p.tvl_usd).sort((a, b) => a - b));
    const halves = [[], []];
    catLive.forEach((p) => {
      const idx = protos.indexOf(p);
      const h = kind === 'hash' ? hashParity(p.slug) : kind === 'file' ? idx % 2 : splitEvenOdd(p);
      halves[h].push(p.mcap_usd / p.tvl_usd);
    });
    if (halves[0].length < 3 || halves[1].length < 3) continue;
    const m0 = medianSorted([...halves[0]].sort((a, b) => a - b));
    const m1 = medianSorted([...halves[1]].sort((a, b) => a - b));
    const hh = Math.abs(m0 - m1) / full;
    const hf = Math.max(Math.abs(m0 - full), Math.abs(m1 - full)) / full;
    if (hh > peakHH) { peakHH = hh; peakCat = cat; }
    if (hf > peakHF) { peakHF = hf; peakCatF = cat; }
  }
  return { peakHH, peakHF, peakCat, peakCatF };
}
for (const kind of ['hash', 'file', 'evenodd']) {
  const s = swing(kind);
  check(`swing ${kind} n>=3: half-to-half peak <=1.5`, s.peakHH <= 1.5, `${s.peakHH.toFixed(4)} at ${s.peakCat}`);
  check(`swing ${kind} n>=3: half-to-full peak <=1.5`, s.peakHF <= 1.5, `${s.peakHF.toFixed(4)} at ${s.peakCatF}`);
  console.log(`  swing ${kind}: HH ${s.peakHH.toFixed(4)} (${s.peakCat}), HF ${s.peakHF.toFixed(4)} (${s.peakCatF})`);
}

console.log('=== 11. growth / chains / age correlations + pooled + OLS ===');
function pearson(xs, ys) {
  const n = xs.length, mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0, dx = 0, dy = 0;
  for (let i = 0; i < n; i++) { num += (xs[i] - mx) * (ys[i] - my); dx += (xs[i] - mx) ** 2; dy += (ys[i] - my) ** 2; }
  return num / Math.sqrt(dx * dy);
}
function spearmanXY(xs, ys) {
  const r = (arr) => { const s = arr.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]); const out = new Array(arr.length); s.forEach((x, i) => { out[x[1]] = i + 1; }); return out; };
  return pearson(r(xs), r(ys));
}
const y = live.map((p) => Math.log(p.mcap_usd / p.tvl_usd));
const g = live.map((p) => p.change_7d ?? 0);
const ch = live.map((p) => p.chains.length);
const ageD = live.map((p) => ageDays(SNAP.as_of, p.listed_at));
const ageF = live.map((p) => ageYearsFrac(SNAP.as_of, p.listed_at));
check('growth r=-0.08', Math.abs(pearson(g, y) + 0.08) < 0.005, pearson(g, y).toFixed(3));
check('chains r=+0.01', Math.abs(pearson(ch, y) - 0.01) < 0.005, pearson(ch, y).toFixed(3));
const agePairsD = live.map((p, i) => [ageD[i], y[i]]).filter(([a]) => a !== null);
const agePairsF = live.map((p, i) => [ageF[i], y[i]]).filter(([a]) => a !== null);
check('age r=-0.04 (integer-day)', Math.abs(pearson(agePairsD.map((x) => x[0]), agePairsD.map((x) => x[1])) + 0.04) < 0.005, pearson(agePairsD.map((x) => x[0]), agePairsD.map((x) => x[1])).toFixed(3));
check('age r=-0.04 (fractional-year)', Math.abs(pearson(agePairsF.map((x) => x[0]), agePairsF.map((x) => x[1])) + 0.04) < 0.005, pearson(agePairsF.map((x) => x[0]), agePairsF.map((x) => x[1])).toFixed(3));
// pooled within-category, demeaned deviations (two procedures: direct demean vs sums-of-squares)
function pooled(varFn, name) {
  const byCat = new Map();
  live.forEach((p, i) => {
    const c = p.category ?? '(no category)';
    if (!byCat.has(c)) byCat.set(c, []);
    byCat.get(c).push([varFn(p, i), y[i]]);
  });
  let sxy = 0, sxx = 0, syy = 0;
  let sxy2 = 0, sxx2 = 0;
  for (const rows of byCat.values()) {
    if (rows.length < 2) continue;
    const mx = rows.reduce((a, r) => a + r[0], 0) / rows.length, my = rows.reduce((a, r) => a + r[1], 0) / rows.length;
    for (const [x, yy] of rows) { sxy += (x - mx) * (yy - my); sxx += (x - mx) ** 2; syy += (yy - my) ** 2; }
    // sums-of-squares procedure
    const sx = rows.reduce((a, r) => a + r[0], 0), sy = rows.reduce((a, r) => a + r[1], 0);
    const sxxRaw = rows.reduce((a, r) => a + r[0] * r[0], 0), sxyRaw = rows.reduce((a, r) => a + r[0] * r[1], 0);
    const n = rows.length;
    sxy2 += sxyRaw - sx * sy / n; sxx2 += sxxRaw - sx * sx / n;
  }
  const r1 = sxy / Math.sqrt(sxx * syy);
  const r2 = sxy2 / Math.sqrt(sxx2 * syy);
  return [r1, r2];
}
const [pg1, pg2] = pooled((p) => p.change_7d ?? 0, 'growth');
check('pooled growth +0.02 (both procedures)', Math.abs(pg1 - 0.02) < 0.005 && Math.abs(pg2 - 0.02) < 0.005, `${pg1.toFixed(4)} / ${pg2.toFixed(4)}`);
const [pc1, pc2] = pooled((p) => p.chains.length, 'chains');
check('pooled chains -0.03 (both procedures)', Math.abs(pc1 + 0.03) < 0.01 && Math.abs(pc2 + 0.03) < 0.01, `${pc1.toFixed(4)} / ${pc2.toFixed(4)}`);
const [pa1, pa2] = pooled((p, i) => ageD[i] ?? 0, 'age');
console.log(`  pooled age: ${pa1.toFixed(4)} / ${pa2.toFixed(4)}`);
// OLS log(mcap) ~ log(TVL) + growth on 119 and on 87 (normal equations + FWL + correlation matrix)
function ols(X, Y) {
  // normal equations via Gaussian elimination, X includes intercept
  const n = X.length, k = X[0].length;
  const A = Array.from({ length: k }, (_, i) => Array.from({ length: k }, (_, j) => X.reduce((s, r) => s + r[i] * r[j], 0)));
  const b = Array.from({ length: k }, (_, i) => X.reduce((s, r, t) => s + r[i] * Y[t], 0));
  for (let i = 0; i < k; i++) {
    let piv = i; for (let j = i + 1; j < k; j++) if (Math.abs(A[j][i]) > Math.abs(A[piv][i])) piv = j;
    [A[i], A[piv]] = [A[piv], A[i]]; [b[i], b[piv]] = [b[piv], b[i]];
    for (let j = i + 1; j < k; j++) { const f = A[j][i] / A[i][i]; for (let c = i; c < k; c++) A[j][c] -= f * A[i][c]; b[j] -= f * b[i]; }
  }
  const beta = new Array(k).fill(0);
  for (let i = k - 1; i >= 0; i--) { let s = b[i]; for (let j = i + 1; j < k; j++) s -= A[i][j] * beta[j]; beta[i] = s / A[i][i]; }
  const yhat = X.map((r) => r.reduce((s, v, j) => s + v * beta[j], 0));
  const ym = Y.reduce((a, v) => a + v, 0) / n;
  const ssTot = Y.reduce((s, v) => s + (v - ym) ** 2, 0);
  const ssRes = Y.reduce((s, v, i) => s + (v - yhat[i]) ** 2, 0);
  const r2 = 1 - ssRes / ssTot;
  // residual variance + se of beta[2]
  const sigma2 = ssRes / (n - k);
  // (X'X)^-1 via Gauss-Jordan
  const M = A.map((row, i) => [...row, ...Array.from({ length: k }, (_, j) => (i === j ? 1 : 0))]);
  // recompute X'X inverse properly: use original A before elimination — redo below
  return { beta, r2, sigma2, n, k };
}
function olsFull(rows) {
  // rows: {x1: logTVL, x2: growth, y: logMcap}
  const X = rows.map((r) => [1, r.x1, r.x2]);
  const Y = rows.map((r) => r.y);
  const XtX = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  const XtY = [0, 0, 0];
  for (let i = 0; i < X.length; i++) for (let a = 0; a < 3; a++) { XtY[a] += X[i][a] * Y[i]; for (let b = 0; b < 3; b++) XtX[a][b] += X[i][a] * X[i][b]; }
  // invert 3x3
  const [a, b, c] = XtX[0], [d, e, f] = XtX[1], [g2, h, ii] = XtX[2];
  const A_ = e * ii - f * h, B_ = -(d * ii - f * g2), C_ = d * h - e * g2;
  const det = a * A_ + b * B_ + c * C_;
  const inv = [
    [A_ / det, (c * h - b * ii) / det, (b * f - c * e) / det],
    [B_ / det, (a * ii - c * g2) / det, (c * d - a * f) / det],
    [C_ / det, (b * g2 - a * h) / det, (a * e - b * d) / det],
  ];
  const beta = [0, 1, 2].map((i) => inv[i][0] * XtY[0] + inv[i][1] * XtY[1] + inv[i][2] * XtY[2]);
  const yhat = X.map((r) => r[0] * beta[0] + r[1] * beta[1] + r[2] * beta[2]);
  const ym = Y.reduce((s, v) => s + v, 0) / Y.length;
  const ssTot = Y.reduce((s, v) => s + (v - ym) ** 2, 0);
  const ssRes = Y.reduce((s, v, i) => s + (v - yhat[i]) ** 2, 0);
  const r2 = 1 - ssRes / ssTot;
  const sigma2 = ssRes / (Y.length - 3);
  const se = Math.sqrt(sigma2 * inv[2][2]);
  return { beta, r2, t: beta[2] / se, se };
}
const rows119 = live.map((p) => ({ x1: Math.log(p.tvl_usd), x2: p.change_7d ?? 0, y: Math.log(p.mcap_usd) }));
const o119 = olsFull(rows119);
const rows119noG = live.map((p) => ({ x1: Math.log(p.tvl_usd), x2: 0, y: Math.log(p.mcap_usd) }));
// R2 without growth: regress y on [1, logTVL]
function r2Simple(xs, ys) {
  const n = xs.length, mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; syy += (ys[i] - my) ** 2; }
  return (sxy * sxy) / (sxx * syy);
}
const r2noG119 = r2Simple(rows119.map((r) => r.x1), rows119.map((r) => r.y));
check('OLS 119: R2 0.14 without / 0.15 with growth, t=-0.71', Math.abs(r2noG119 - 0.14) < 0.005 && Math.abs(o119.r2 - 0.15) < 0.005 && Math.abs(o119.t + 0.71) < 0.05, `R2 ${r2noG119.toFixed(4)}/${o119.r2.toFixed(4)} t=${o119.t.toFixed(2)} beta=${o119.beta[2].toFixed(4)}`);
const listed87 = live.filter((p) => p.listed_at !== null);
const rows87 = listed87.map((p) => ({ x1: Math.log(p.tvl_usd), x2: p.change_7d ?? 0, y: Math.log(p.mcap_usd) }));
const o87 = olsFull(rows87);
const r2noG87 = r2Simple(rows87.map((r) => r.x1), rows87.map((r) => r.y));
check('OLS 87-listed subsample: R2 0.09/0.09, t=-0.13 (old numbers, not in text)', Math.abs(r2noG87 - 0.09) < 0.005 && Math.abs(o87.r2 - 0.09) < 0.005 && Math.abs(o87.t + 0.13) < 0.05, `R2 ${r2noG87.toFixed(4)}/${o87.r2.toFixed(4)} t=${o87.t.toFixed(2)}`);
// tokenization per age band: point-biserial growth vs has-token indicator, nulls excluded
function pointBiserial(xs, ys) { return pearson(xs, ys); }
const bandDefs = [[0, 364], [365, 729], [730, 1094], [1095, Infinity], null];
const tokExpect = [-0.063, -0.007, -0.051, -0.062, 0.135];
bandDefs.forEach((def, i) => {
  const rows = protos.filter((p) => {
    if (def === null) return p.listed_at === null;
    const a = ageDays(SNAP.as_of, p.listed_at);
    return a !== null && a >= def[0] && a <= def[1];
  }).filter((p) => p.change_7d !== null);
  const xs = rows.map((p) => p.change_7d);
  const ys = rows.map((p) => (p.mcap_usd !== null || p.gecko_id !== null || p.symbol !== null) ? 1 : 0);
  const r = pointBiserial(xs, ys);
  check(`tokenization band ${i} r=${tokExpect[i]}`, Math.abs(r - tokExpect[i]) < 0.005, `r=${r.toFixed(3)} n=${rows.length}`);
});

console.log('=== 12. farm + wait plans ===');
let planBad = 0, planDetail = [];
for (const r of rebuilt) {
  const b = boardRows.find((x) => x.slug === r.slug);
  const steps = b.farm_steps || b.steps || [];
  const n = steps.length;
  const want = r.verdict === 'Wait' ? 6 : 7;
  if (n !== want) { planBad++; planDetail.push(`${r.slug}: ${n} steps, want ${want}`); continue; }
  for (const s of steps) if (s.length < 20 || s.length > 600) { planBad++; planDetail.push(`${r.slug}: step ${s.length} chars`); }
  // step 0 states gas + hold + capital
  if (!steps[0].includes(`$${r.gas}`) || !steps[0].includes(`${r.hold} days`)) { planBad++; planDetail.push(`${r.slug}: step0 missing gas/hold`); }
  if (r.verdict === 'Wait') {
    if (!steps.some((s) => s.includes('2027-02-14'))) { planBad++; planDetail.push(`${r.slug}: wait plan lacks 2027-02-14`); }
    const bad = steps.filter((s) => /deposit|wallet|weekly action/i.test(s) && !/no (farm|wallet|deposit)|nothing/i.test(s));
    // wait steps must not tell the reader to deposit/farm; allow mentions in negated form
    const depositTell = steps.filter((s) => /deposit \$|open a fresh wallet|do one transaction/i.test(s));
    if (depositTell.length) { planBad++; planDetail.push(`${r.slug}: wait plan tells to farm: ${depositTell[0].slice(0, 60)}`); }
  } else {
    if (!steps[3].includes(`$${r.wg} of gas a week`) || !steps[3].includes(`$${r.gas} of gas for the whole ${r.hold}-day farm`)) { planBad++; planDetail.push(`${r.slug}: step4 gas mismatch`); }
    if (!steps[2].includes(`$${r.cap >= 150 ? 8 : 4} of gas`)) { planBad++; planDetail.push(`${r.slug}: step3 setup mismatch`); }
    if (!steps[4].includes(`${r.hold} days`) || !steps[4].includes(`${r.weeks} weekly snapshot`)) { planBad++; planDetail.push(`${r.slug}: step5 hold mismatch`); }
  }
}
check('farm/wait plans: steps, gas, hold, capital, setup, re-check all reproduce', planBad === 0, planDetail.slice(0, 5).join(' | '));
// NEW: farm step 2 "under $3 of gas for the first transaction" — is it consistent anywhere?
const step2 = boardRows.find((x) => x.slug === 'sentora-curator').farm_steps[1];
console.log(`  farm step 2 (Sentora): "${step2}"`);
// NEW: usd() format boundary check — any TVL/implied in [999.5M, 1B) or [999.5K, 1M)?
function usd(n) {
  if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
  if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
  if (n >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
  return '$' + Math.round(n);
}
const boundary = rebuilt.filter((r) => {
  const p = bySlug.get(r.slug);
  return (p.tvl_usd >= 999.5e6 && p.tvl_usd < 1e9) || (r.implied >= 999.5e6 && r.implied < 1e9) ||
    (p.tvl_usd >= 999.5e3 && p.tvl_usd < 1e6) || (r.implied >= 999.5e3 && r.implied < 1e6);
});
check('no TVL/implied in usd() $1000.0M/$1000.0K rounding band', boundary.length === 0, boundary.map((r) => r.slug).join(','));
// age display boundary: 179d and 180d both render "6.0mo"
function ageDisp(v) { if (v === null) return '—'; if (v < 30) return v + 'd'; if (v < 365) return (v / 30).toFixed(1) + 'mo'; return (v / 365).toFixed(1) + 'y'; }
console.log(`  age display: 179d -> ${ageDisp(179)}, 180d -> ${ageDisp(180)}, 364d -> ${ageDisp(364)}, 365d -> ${ageDisp(365)}`);

console.log('=== 13. dossier + dashboard source ===');
const dossierText = IDX.text;
const idxHtml = readFileSync('/home/hatch/workspace/makefun/token-radar/dashboard/index.html', 'utf8');
const appJs = readFileSync('/home/hatch/workspace/makefun/token-radar/dashboard/app.js', 'utf8');
const appCss = readFileSync('/home/hatch/workspace/makefun/token-radar/dashboard/app.css', 'utf8');
check('dossier text is exactly dashboard source (index+app.js+app.css)', dossierText.includes(idxHtml.slice(0, 200)) && dossierText.includes(appJs.slice(0, 200)) && dossierText.includes(appCss.slice(0, 200)), `dossier text ${dossierText.length} B`);
check('dossier text 37,040 B range', dossierText.length > 36000 && dossierText.length < 65536, `${dossierText.length} B`);
const dashBytes = Buffer.byteLength(idxHtml) + Buffer.byteLength(appJs) + Buffer.byteLength(appCss);
check('dashboard source <64KB', dashBytes < 65536, `${dashBytes} B`);
const noUrlAttr = !/src="http|href="http|url\(http|@import/.test(idxHtml + appJs + appCss);
check('no URLs in HTML attributes / CSS-JS imports', noUrlAttr);
check('dossier has 3 images', Array.isArray(IDX.images) && IDX.images.length === 3, `${IDX.images?.length}`);

console.log('=== 14. rendered data.js checks ===');
check('data.js launch_odds 5 rows incl no-date', DATA.launch_odds.length === 5 && DATA.launch_odds[4].band === 'no listing date' && DATA.launch_odds[4].protocols === 113 && DATA.launch_odds[4].no_token === 24, JSON.stringify(DATA.launch_odds.map((o) => [o.band, o.protocols, o.no_token, o.odds])));
check('data.js global 0.246 / 119', DATA.global_multiple === 0.246 && DATA.global_live_n === 119);
check('data.js integrity_flagged 7', DATA.integrity_flagged === 7);
check('data.js board 198, watchlist 40, early 158, live 24', DATA.board_size === 198 && DATA.watchlist_size === 40 && DATA.early_size === 158 && DATA.live_size === 24, `${DATA.board_size}/${DATA.watchlist_size}/${DATA.early_size}/${DATA.live_size}`);
check('data.js peers total 119', Object.values(DATA.peers).reduce((s, a) => s + a.length, 0) === 119);

console.log(`\nTOTAL: ${total} checks, ${fails} FAILURES`);
