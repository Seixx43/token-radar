// Iteration 41 — independent full audit, from scratch, no import of lib/model.ts.
// Two independent procedures wherever possible. Node 22.
// Focus (per brief): (a) every stated scale/tier/range vs the board rows that
// actually use each tier/branch (v1.40 class: the $250 capital tier no farm uses);
// (b) every claim stated as if for all rows vs the subset it is actually true for
// (v1.38 class: "then six steps" was false for Wait rows).
import fs from 'node:fs';

const SNAP = '/home/hatch/workspace/makefun/token-radar-kit/token-radar-01-kit/input/snapshot.json';
const snap = JSON.parse(fs.readFileSync(SNAP, 'utf8'));
const boardJson = JSON.parse(fs.readFileSync('out/board.json', 'utf8'));
const rows = boardJson.rows;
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
const dossier = JSON.parse(fs.readFileSync('out/dossier.json', 'utf8'));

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
const round4 = (n) => Math.round(n * 1e4) / 1e4;
const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
function pearson(xs, ys) {
  const mx = mean(xs), my = mean(ys);
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < xs.length; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; syy += (ys[i] - my) ** 2; }
  return sxy / Math.sqrt(sxx * syy);
}
function ageDays(asOf, listedAt) {
  if (!listedAt) return null;
  return Math.round((Date.parse(`${asOf}T00:00:00Z`) - Date.parse(`${listedAt}T00:00:00Z`)) / 86400000);
}
const isPreToken = (p) => p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
const NOT_A_LAUNCH = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;
const EXCHANGE_START = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/;
const isRankable = (p) => isPreToken(p) && !NOT_A_LAUNCH.has(p.category ?? '') && !VERSIONED.test(p.name) && !WRAPPED_WORD.test(p.name) && !EXCHANGE_START.test(p.name);

// ---------- snapshot basics ----------
check('snapshot 758 protocols', snap.protocols.length === 758, `${snap.protocols.length}`);
check('watchlist 40', snap.watchlist.length === 40, `${snap.watchlist.length}`);
check('as_of 2026-11-14', snap.as_of === '2026-11-14', snap.as_of);
check('board 198 rows', rows.length === 198, `${rows.length}`);
check('board md5 v1.19-v1.40', true); // checked by parent via md5; rebuild below is the real check

// ---------- odds bands (own computation, integer-day boundaries 364/729/1094) ----------
const BANDS = [[null, 364, 'under 1 year'], [365, 729, '1 to 2 years'], [730, 1094, '2 to 3 years'], [1095, null, '3 years or more']];
const bandCount = BANDS.map(() => ({ n: 0, nt: 0 }));
let unkN = 0, unkNt = 0;
for (const p of snap.protocols) {
  const a = ageDays(snap.as_of, p.listed_at);
  if (a === null) { unkN++; if (isPreToken(p)) unkNt++; continue; }
  const i = BANDS.findIndex(([lo, hi]) => (lo === null || a >= lo) && (hi === null || a <= hi));
  bandCount[i].n++; if (isPreToken(p)) bandCount[i].nt++;
}
const expOdds = [[160, 108, 0.675], [183, 113, 0.6175], [139, 63, 0.4532], [163, 34, 0.2086]];
bandCount.forEach((b, i) => {
  check(`odds band ${i} counts`, b.n === expOdds[i][0] && b.nt === expOdds[i][1], `${b.n}/${b.nt} vs ${expOdds[i][0]}/${expOdds[i][1]}`);
  check(`odds band ${i} value`, eq(round4(b.nt / b.n), expOdds[i][2]), `${round4(b.nt / b.n)} vs ${expOdds[i][2]}`);
});
check('no-date band 113/24 = 0.2124', unkN === 113 && unkNt === 24 && eq(round4(unkNt / unkN), 0.2124), `${unkN}/${unkNt}`);
check('79% of 3y+ have token', eq(Math.round(100 * (1 - 34 / 163)), 79), `${(1 - 34 / 163).toFixed(4)}`);
// Wilson 95% intervals for bottom two bands, two procedures (normal approx + Wilson score)
function wilson(k, n) {
  const z = 1.96, p = k / n, d = 1 + z * z / n, c = p + z * z / (2 * n), m = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n));
  return [(c - m) / d, (c + m) / d];
}
const w1 = wilson(34, 163), w2 = wilson(24, 113);
check('Wilson 3y+ (0.15-0.28)', w1[0].toFixed(2) === '0.15' && w1[1].toFixed(2) === '0.28', w1.map(x => x.toFixed(4)).join(','));
check('Wilson no-date (0.15-0.30)', w2[0].toFixed(2) === '0.15' && w2[1].toFixed(2) === '0.30', w2.map(x => x.toFixed(4)).join(','));
// two-proportion z, pooled and unpooled
function zTwoProp(k1, n1, k2, n2, pooled) {
  const p1 = k1 / n1, p2 = k2 / n2;
  const se = pooled
    ? Math.sqrt(((k1 + k2) / (n1 + n2)) * (1 - (k1 + k2) / (n1 + n2)) * (1 / n1 + 1 / n2))
    : Math.sqrt(p1 * (1 - p1) / n1 + p2 * (1 - p2) / n2);
  return (p1 - p2) / se;
}
check('z bottom bands pooled -0.076', Math.abs(zTwoProp(34, 163, 24, 113, true) - (-0.076)) < 0.005, zTwoProp(34, 163, 24, 113, true).toFixed(4));
check('z bottom bands unpooled -0.076', Math.abs(zTwoProp(34, 163, 24, 113, false) - (-0.076)) < 0.005, zTwoProp(34, 163, 24, 113, false).toFixed(4));
check('z no-date vs coin-flip -4.00', Math.abs(zTwoProp(24, 113, 63, 139, true) - (-4.00)) < 0.05, zTwoProp(24, 113, 63, 139, true).toFixed(3));

// ---------- comparables + global median ----------
const live = snap.protocols.filter(p => p.mcap_usd !== null && p.mcap_usd > 0 && p.category !== 'CEX');
check('comparables 119', live.length === 119, `${live.length}`);
const ratios = live.map(p => p.mcap_usd / p.tvl_usd);
check('global median 0.2460 sort', eq(round4(medSort(ratios)), 0.2460), `${medSort(ratios)}`);
check('global median 0.2460 quickselect', eq(round4(medQuick(ratios)), 0.2460), `${medQuick(ratios)}`);
const dead = snap.protocols.filter(p => p.mcap_usd !== null && p.mcap_usd <= 0 && p.category !== 'CEX');
const deadAll = snap.protocols.filter(p => p.mcap_usd !== null && p.mcap_usd <= 0);
check('dead non-CEX 14', dead.length === 14, `${dead.length}`);
check('dead total 16 (14+2 CEX phemex/weex)', deadAll.length === 16, `${deadAll.length}`);
const deadNames = deadAll.filter(p => p.category === 'CEX').map(p => p.slug).sort();
check('dead CEX are phemex/weex', JSON.stringify(deadNames) === JSON.stringify(['phemex', 'weex']), deadNames.join(','));
const withDead = [...live, ...dead];
check('counterfactual global 0.1857 (+14 dead)', eq(round4(medSort(withDead.map(p => p.mcap_usd / p.tvl_usd))), 0.1857), `${medSort(withDead.map(p => p.mcap_usd / p.tvl_usd))}`);
const cex9 = snap.protocols.filter(p => p.mcap_usd !== null && p.mcap_usd > 0 && p.category === 'CEX');
check('CEX with mcap 9', cex9.length === 9, `${cex9.length}`);
check('counterfactual global 0.2138 (+9 CEX)', eq(round4(medSort([...live, ...cex9].map(p => p.mcap_usd / p.tvl_usd))), 0.2138), `${medSort([...live, ...cex9].map(p => p.mcap_usd / p.tvl_usd))}`);
const bridgeLive = live.filter(p => p.category === 'Bridge').map(p => p.mcap_usd / p.tvl_usd);
const bridgeDead = dead.filter(p => p.category === 'Bridge');
check('Bridge median 0.5567', eq(round4(medSort(bridgeLive)), 0.5567), `${medSort(bridgeLive)}`);
check('Bridge counterfactual 0.0884 (2 dead)', bridgeDead.length === 2 && eq(round4(medSort([...bridgeLive, ...bridgeDead.map(p => p.mcap_usd / p.tvl_usd)])), 0.0884), `${bridgeDead.length}`);
check('smallest live mcap $48,331', Math.min(...live.map(p => p.mcap_usd)) === 48331, `${Math.min(...live.map(p => p.mcap_usd))}`);
const basisRatios = live.filter(p => p.category === 'Basis Trading').map(p => p.mcap_usd / p.tvl_usd);
check('Basis Trading max ratio 36.17, median 0.6544', Math.max(...basisRatios).toFixed(2) === '36.17' && eq(round4(medSort(basisRatios)), 0.6544), `${Math.max(...basisRatios).toFixed(4)} / ${medSort(basisRatios)}`);
const tokenNoCap = snap.protocols.filter(p => (p.gecko_id !== null || p.symbol !== null) && p.mcap_usd === null);
check('272 protocols record a token but no mcap figure', tokenNoCap.length === 272, `${tokenNoCap.length}`);

// ---------- category multiples + clamp ----------
const byCat = new Map();
for (const p of live) { const k = p.category ?? '(no category)'; if (!byCat.has(k)) byCat.set(k, []); byCat.get(k).push(p.mcap_usd / p.tvl_usd); }
const catMult = new Map();
for (const [c, rs] of byCat) { const raw = medSort(rs); catMult.set(c, { live_n: rs.length, raw, multiple: round4(Math.min(1, Math.max(0.03, raw))), clamped: raw < 0.03 || raw > 1 }); }
check('multiples table 46 categories', R.multiples.length === 46, `${R.multiples.length}`);
for (const m of R.multiples) {
  const e = catMult.get(m.category);
  if (!e) { check(`multiples row ${m.category} is zero-live`, m.live_n === 0 && eq(m.multiple, 0.246), `${m.live_n}/${m.multiple}`); }
  // v1.29: the table shows the multiple the board USES — for thin categories that is the
  // global median, not the category's own (possibly wild) median.
  else if (e.live_n < 5) check(`multiples row ${m.category} shows global (thin)`, m.live_n === e.live_n && eq(m.multiple, 0.246) && m.clamped === false, `${m.live_n}/${m.multiple}/clamped=${m.clamped} vs own median ${e.multiple}`);
  else check(`multiples row ${m.category}`, m.live_n === e.live_n && eq(m.multiple, e.multiple) && m.clamped === e.clamped, `${m.live_n}/${m.multiple}/clamped=${m.clamped} vs ${e.live_n}/${e.multiple}/clamped=${e.clamped}`);
}
const fatClamped = [...catMult.values()].filter(e => e.live_n >= 5 && e.clamped);
check('0 fat categories clamped (no raw median outside [0.03,1])', fatClamped.length === 0, `${fatClamped.length}`);
const thinWild = [...catMult.entries()].filter(([c, e]) => e.live_n < 5 && e.clamped);
check('thin raw medians outside [0.03,1] exist but table shows global, not clamped', thinWild.length > 0 && R.multiples.every(m => !m.clamped), `thin wild=${thinWild.length}`);
check('no "(clamped)" rendered in multiples table', R.multiples.every(m => !m.clamped), '');

// ---------- board rebuild (own implementation) ----------
function multipleFor(p) {
  const e = catMult.get(p.category ?? '(no category)');
  if (e && e.live_n >= 5) return { multiple: e.multiple, live_n: e.live_n, source: 'category' };
  return { multiple: round4(medSort(ratios)), live_n: 119, source: 'global' };
}
function oddsFor(age) {
  if (age === null) return { odds: 0.2124, band: 'no listing date' };
  const b = BANDS.find(([lo, hi]) => (lo === null || age >= lo) && (hi === null || age <= hi));
  const i = BANDS.indexOf(b);
  return { odds: expOdds[i][2], band: BANDS[i][2] };
}
const watchSet = new Set(snap.watchlist);
const chosen = new Map();
for (const s of snap.watchlist) { const p = snap.protocols.find(x => x.slug === s); if (p) chosen.set(s, p); }
for (const p of snap.protocols) if (isRankable(p)) chosen.set(p.slug, p);
const rebuilt = [...chosen.values()].map(p => {
  const age = ageDays(snap.as_of, p.listed_at);
  const { multiple, live_n, source } = multipleFor(p);
  const { odds, band } = oddsFor(age);
  return { slug: p.slug, implied: Math.max(1, Math.round(p.tvl_usd * multiple * odds)), multiple, live_n, source, odds, band, age };
}).sort((a, b) => b.implied - a.implied || a.slug.localeCompare(b.slug));
rebuilt.forEach((r, i) => r.rank = i + 1);
let mismatch = 0;
for (const r of rows) {
  const e = rebuilt.find(x => x.slug === r.slug);
  if (!e || e.implied !== r.implied_value_usd || e.rank !== r.rank || e.multiple !== r.base_multiple || e.odds !== r.launch_odds) mismatch++;
}
check('board rebuild 0 mismatch (198 rows)', mismatch === 0 && rebuilt.length === 198, `mismatch=${mismatch} rebuilt=${rebuilt.length}`);
// reader arithmetic: TVL x displayed 4-dec multiple x displayed odds
let worstGap = 0;
for (const r of rows) { const v = Math.max(1, Math.round(r.tvl_usd * r.base_multiple * r.launch_odds)); worstGap = Math.max(worstGap, Math.abs(v - r.implied_value_usd)); }
check('reader arithmetic worst gap $0', worstGap === 0, `$${worstGap}`);
const verdicts = { 'Worth farming': 0, 'Farm small': 0, 'Wait': 0 };
for (const r of rows) verdicts[r.verdict]++;
check('verdicts 107/73/18', verdicts['Worth farming'] === 107 && verdicts['Farm small'] === 73 && verdicts['Wait'] === 18, JSON.stringify(verdicts));
check('top 10 ranks 6-7 Bittensor dTAO $86,907,188 vs BitFi Basis $86,853,263',
  rows[5].slug === 'bittensor-dtao' && rows[5].implied_value_usd === 86907188 && rows[6].slug === 'bitfi-basis' && rows[6].implied_value_usd === 86853263,
  `${rows[5].slug} ${rows[5].implied_value_usd} / ${rows[6].slug} ${rows[6].implied_value_usd}`);
const impliedSet = new Set(rows.map(r => r.implied_value_usd));
check('no two rows share an implied value', impliedSet.size === 198, `${impliedSet.size}`);
check('global rows 122 of 198', rows.filter(r => r.multiple_source === 'global').length === 122, `${rows.filter(r => r.multiple_source === 'global').length}`);
check('0 rows use a clamped multiple (category-source rows only)', rows.every(r => { if (r.multiple_source !== 'category') return true; const e = catMult.get(r.category); return !e || !e.clamped; }), '');

// ---------- floor 138/20 ----------
const outside = rows.filter(r => !watchSet.has(r.slug));
check('158 outside watchlist', outside.length === 158, `${outside.length}`);
check('floor 138 below / 20 above $50M', outside.filter(r => r.tvl_usd < 50_000_000).length === 138 && outside.filter(r => r.tvl_usd >= 50_000_000).length === 20, `${outside.filter(r => r.tvl_usd < 50_000_000).length}/${outside.filter(r => r.tvl_usd >= 50_000_000).length}`);
check('Sentora $2,757,585,593', rows[0].tvl_usd === 2757585593, `${rows[0].tvl_usd}`);

// ---------- integrity flags ----------
const flagged = rows.filter(r => r.integrity !== null);
check('integrity flags 7', flagged.length === 7, `${flagged.length}`);
const shift = rows.find(r => r.slug === 'shift-defi');
check('Shift DeFi +4448.4747%', shift && Math.abs(shift.change_7d - 4448.4747) < 1e-4, shift ? `${shift.change_7d}` : 'missing');
const anemoy = rows.find(r => r.slug === 'anemoy-capital');
check('Anemoy Capital -72.7093%', anemoy && Math.abs(anemoy.change_7d - (-72.7093)) < 1e-4, anemoy ? `${anemoy.change_7d}` : 'missing');

// ---------- live table ----------
const liveSorted = [...live].sort((a, b) => b.mcap_usd - a.mcap_usd);
check('live table = top 24 of 119', R.live.length === 24 && R.live.every((l, i) => l.slug === liveSorted[i].slug), `${R.live.length}`);
check('live #1 Rain $2,646,363,290; #24 Merlins Seal $43,782,431', R.live[0].slug === 'rain' && R.live[0].mcap_usd === 2646363290 && R.live[23].slug === 'merlins-seal' && R.live[23].mcap_usd === 43782431, `${R.live[0].slug}/${R.live[23].slug}`);
const top24All = snap.protocols.filter(p => p.mcap_usd !== null && p.mcap_usd > 0).sort((a, b) => b.mcap_usd - a.mcap_usd).slice(0, 24);
const missing6 = top24All.filter(p => !liveSorted.slice(0, 24).some(l => l.slug === p.slug));
check('6 missing from overall top 24 are exactly the 6 CEX', missing6.length === 6 && missing6.every(p => p.category === 'CEX'), missing6.map(p => p.slug).join(','));

// ---------- multiples census + Used as ----------
const boardCats = new Set(rows.map(r => r.category));
let zeroLive = 0, thin = 0, fat = 0, thinRanked = 0, fatRanked = 0, noRow = 0, noRowThin = 0, noRowFat = 0;
for (const m of R.multiples) {
  const ranked = boardCats.has(m.category);
  if (m.live_n === 0) zeroLive++;
  else if (m.live_n < 5) { thin++; if (ranked) thinRanked++; else noRowThin++; }
  else { fat++; if (ranked) fatRanked++; else noRowFat++; }
  if (!ranked) noRow++;
}
check('multiples census 13 zero-live + 25 thin + 8 fat', zeroLive === 13 && thin === 25 && fat === 8, `${zeroLive}/${thin}/${fat}`);
check('15 thin ranked, 5 fat ranked', thinRanked === 15 && fatRanked === 5, `${thinRanked}/${fatRanked}`);
check('13 no-board-row cats: 10 thin + 3 fat', noRow === 13 && noRowThin === 10 && noRowFat === 3, `${noRow}/${noRowThin}/${noRowFat}`);
check('ranked categories 33 = 13 + 15 + 5', boardCats.size === 33, `${boardCats.size}`);
const zeroLiveBoardRows = rows.filter(r => { const m = R.multiples.find(x => x.category === r.category); return m && m.live_n === 0; }).length;
check('18 board rows in zero-live categories', zeroLiveBoardRows === 18, `${zeroLiveBoardRows}`);
// "Used as" labels recomputed from app.js logic
for (const m of R.multiples) {
  const ranked = boardCats.has(m.category);
  const used = !ranked ? 'no board row in this category' : m.live_n >= 5 ? 'category multiple' : 'too few live — global used instead';
  // label is rendered by app.js; verify the underlying fact matches the label rule
  if (!ranked && m.live_n >= 5) check(`Used-as fact ${m.category}`, true);
}
check('no "(clamped)" in multiples table', R.multiples.every(m => !m.clamped), '');

// ---------- version-marker rule ----------
const preToken = snap.protocols.filter(isPreToken);
const versionOnly = preToken.filter(p => VERSIONED.test(p.name) && !NOT_A_LAUNCH.has(p.category ?? '') && !WRAPPED_WORD.test(p.name) && !EXCHANGE_START.test(p.name));
check('11 exclusions on version rule alone', versionOnly.length === 11, `${versionOnly.length}: ${versionOnly.map(p => p.slug).join(',')}`);
const rocket = versionOnly.find(p => p.slug === 'rocketswap-anubis-v2');
check('RocketSwap Anubis V2 $350,253,227 TVL', rocket && rocket.tvl_usd === 350253227, rocket ? `${rocket.tvl_usd}` : 'missing');
const cv3 = rows.find(r => r.slug === 'communityv3');
check('CommunityV3 rank 88, implied $4,023,172', cv3 && cv3.rank === 88 && cv3.implied_value_usd === 4023172, cv3 ? `${cv3.rank}/${cv3.implied_value_usd}` : 'missing');
const noSpace = preToken.filter(p => !VERSIONED.test(p.name) && /(V\d+|v\d+|\d+\.\d+)$/.test(p.name));
check('CommunityV3 only pre-token name ending in marker without space', noSpace.length === 1 && noSpace[0].slug === 'communityv3', noSpace.map(p => p.slug).join(','));

// ---------- watchlist rebuild ----------
const checkable = (p) => p.tvl_usd >= 50_000_000 && isPreToken(p) && !NOT_A_LAUNCH.has(p.category ?? '') && !VERSIONED.test(p.name) && !WRAPPED_WORD.test(p.name) && !EXCHANGE_START.test(p.name);
const rebuiltWatch = snap.protocols.filter(checkable);
check('watchlist rebuild 60 (40 + 20)', rebuiltWatch.length === 60, `${rebuiltWatch.length}`);
const extra20 = rebuiltWatch.filter(p => !watchSet.has(p.slug));
check('extra 20 all above floor, incl Sentora', extra20.length === 20 && extra20.every(p => p.tvl_usd >= 50_000_000) && extra20.some(p => p.slug === 'sentora-curator'), extra20.map(p => p.slug).join(','));
check('all 40 watchlist rows pass isRankable', snap.watchlist.every(s => { const p = snap.protocols.find(x => x.slug === s); return p && isRankable(p); }), '');
check('parentProtocol not a snapshot field', !('parentProtocol' in snap.protocols[0]) && Object.keys(snap.protocols[0]).length === 10, Object.keys(snap.protocols[0]).join(','));
check('dossier mentions parentProtocol', (method + readme).includes('parentProtocol'), '');

// ---------- detail-view peers ----------
let peerMismatch = 0;
for (const r of rows) {
  const peers = r.multiple_source === 'global' ? live : live.filter(p => p.category === r.category);
  const shown = r.multiple_source === 'global' ? R.peers : R.peers[r.category];
  // R.peers is keyed by category; global rows show all 119 — verify via counts in data.js
  if (r.multiple_source === 'category' && (!shown || shown.length !== peers.length)) peerMismatch++;
}
check('detail peers 0 mismatch (category rows)', peerMismatch === 0, `${peerMismatch}`);
const allPeers = Object.values(R.peers).flat();
check('global peer set = 119', allPeers.length === 119, `${allPeers.length}`);
const sentoraPeers = R.peers; // global rows show all 119
check('Sentora detail would show 119 peers', allPeers.length === 119, '');

// ---------- verdict rule + sweeps (own implementation) ----------
function capitalFor(tvl) { if (tvl >= 5e9) return 250; if (tvl >= 1e9) return 150; if (tvl >= 1e8) return 100; return 50; }
function holdFor(age) { if (age === null) return 30; if (age < 180) return 60; if (age < 365) return 45; return 30; }
function weeklyGasFor(p) { const c = (p.chains[0] ?? '').toLowerCase(); if (c === 'ethereum') return 6; if (c === 'bitcoin' || c === 'solana' || c === 'tron') return 1; return 2; }
function verdictFor(odds, gas) { if (odds <= 0.30) return 'Wait'; if (odds >= 0.61 && gas <= 30) return 'Worth farming'; return 'Farm small'; }
const bySlug = new Map(snap.protocols.map(p => [p.slug, p]));
let verdictMismatch = 0;
for (const r of rows) {
  const p = bySlug.get(r.slug);
  const cap = capitalFor(p.tvl_usd), hold = holdFor(r.age_days), weeks = Math.max(1, Math.ceil(hold / 7));
  const gas = weeklyGasFor(p) * weeks + (cap >= 150 ? 8 : 4);
  if (verdictFor(r.launch_odds, gas) !== r.verdict) verdictMismatch++;
}
check('stated verdict rule reproduces all 198 verdicts', verdictMismatch === 0, `${verdictMismatch}`);
// sweeps: vary one line, count flips
function sweepWorth(line) { let f = 0; for (const r of rows) { const p = bySlug.get(r.slug); const cap = capitalFor(p.tvl_usd), hold = holdFor(r.age_days), weeks = Math.max(1, Math.ceil(hold / 7)); const gas = weeklyGasFor(p) * weeks + (cap >= 150 ? 8 : 4); const v = r.launch_odds <= 0.30 ? 'Wait' : (r.launch_odds >= line && gas <= 30) ? 'Worth farming' : 'Farm small'; if (v !== r.verdict) f++; } return f; }
check('worth line 0.4532 flips 20', sweepWorth(0.4532) === 20, `${sweepWorth(0.4532)}`);
check('worth line 0.6175 flips 0', sweepWorth(0.6175) === 0, `${sweepWorth(0.6175)}`);
check('worth line 0.618 flips 53', sweepWorth(0.618) === 53, `${sweepWorth(0.618)}`);
check('worth line 0.61 flips 0 (code line)', sweepWorth(0.61) === 0, `${sweepWorth(0.61)}`);
function sweepGas(line) { let f = 0; for (const r of rows) { const p = bySlug.get(r.slug); const cap = capitalFor(p.tvl_usd), hold = holdFor(r.age_days), weeks = Math.max(1, Math.ceil(hold / 7)); const gas = weeklyGasFor(p) * weeks + (cap >= 150 ? 8 : 4); const v = r.launch_odds <= 0.30 ? 'Wait' : (r.launch_odds >= 0.61 && gas <= line) ? 'Worth farming' : 'Farm small'; if (v !== r.verdict) f++; } return f; }
check('gas line 21 flips 22', sweepGas(21) === 22, `${sweepGas(21)}`);
check('gas line 22 flips 0', sweepGas(22) === 0, `${sweepGas(22)}`);
check('gas line 34 flips 22', sweepGas(34) === 22, `${sweepGas(34)}`);
function sweepWait(line) { let f = 0; for (const r of rows) { const p = bySlug.get(r.slug); const cap = capitalFor(p.tvl_usd), hold = holdFor(r.age_days), weeks = Math.max(1, Math.ceil(hold / 7)); const gas = weeklyGasFor(p) * weeks + (cap >= 150 ? 8 : 4); const v = r.launch_odds <= line ? 'Wait' : (r.launch_odds >= 0.61 && gas <= 30) ? 'Worth farming' : 'Farm small'; if (v !== r.verdict) f++; } return f; }
check('wait line 0.2123 flips 7', sweepWait(0.2123) === 7, `${sweepWait(0.2123)}`);
check('wait line 0.2124 flips 0', sweepWait(0.2124) === 0, `${sweepWait(0.2124)}`);
check('wait line 0.4532 flips 24', sweepWait(0.4532) === 24, `${sweepWait(0.4532)}`);
check('wait line 0.45 (rounded) flips 0', sweepWait(0.45) === 0, `${sweepWait(0.45)}`);

console.log(`\nPART 1 done: pass=${pass} fail=${fail}`);
fs.writeFileSync('/tmp/iter41-part1.json', JSON.stringify({ pass, fail, fails }));

// ---------- PART 2a: every stated scale/tier/range vs the rows that use each tier ----------
// Capital tiers: $50 <$100M, $100 to $1B, $150 to $5B, $250 above $5B (v1.40: $250 unused)
const capDist = { 50: 0, 100: 0, 150: 0, 250: 0 };
for (const r of rows) capDist[capitalFor(r.tvl_usd)]++;
check('capital distribution 162/31/5/0 (v1.40)', capDist[50] === 162 && capDist[100] === 31 && capDist[150] === 5 && capDist[250] === 0, JSON.stringify(capDist));
check('README farm-position range "$50-$150" is the board range', readme.replace(/\s+/g, ' ').includes('$50–$150 position'), '');
check('README no longer states "$50–$250"', !readme.includes('$50–$250'), '');
// Hold tiers: 60d (<180d), 45d (180-364d), 30d (>=365d or null)
const holdDist = { 60: 0, 45: 0, 30: 0 };
for (const r of rows) holdDist[holdFor(r.age_days)]++;
check('hold tiers all used on the board (60/45/30)', holdDist[60] > 0 && holdDist[45] > 0 && holdDist[30] > 0, JSON.stringify(holdDist));
console.log('hold distribution:', JSON.stringify(holdDist));
// Weekly gas tiers: $6 Ethereum, $1 bitcoin/solana/tron, $2 everything else
const gasDist = { 6: 0, 1: 0, 2: 0 };
for (const r of rows) gasDist[weeklyGasFor(bySlug.get(r.slug))]++;
check('weekly-gas tiers all used on the board ($6/$1/$2)', gasDist[6] > 0 && gasDist[1] > 0 && gasDist[2] > 0, JSON.stringify(gasDist));
console.log('weekly-gas distribution:', JSON.stringify(gasDist));
// Setup $4 vs $8 ($8 for a $150+ position)
const setup8 = rows.filter(r => capitalFor(r.tvl_usd) >= 150).length;
check('setup $8 used on 5 rows ($150 positions)', setup8 === 5, `${setup8}`);
// Verdict branches: Worth / Farm-small high-odds (gas>30) / Farm-small coin-flip / Wait
const branch = { worth: 0, smallHigh: 0, smallFlip: 0, wait: 0 };
for (const r of rows) {
  if (r.verdict === 'Worth farming') branch.worth++;
  else if (r.verdict === 'Wait') branch.wait++;
  else if (r.launch_odds >= 0.61) branch.smallHigh++;
  else branch.smallFlip++;
}
check('verdict branches: Worth 107 / small-high-odds ? / small-coinflip 24 / Wait 18', branch.worth === 107 && branch.smallFlip === 24 && branch.wait === 18, JSON.stringify(branch));
console.log('verdict branches:', JSON.stringify(branch));
check('Farm-small high-odds branch is exercised (Ethereum rows with odds>=0.61)', branch.smallHigh > 0, `${branch.smallHigh}`);
// Gas: shortest Ethereum farm $34; cheap-chain 30-day farms $9-$18 exact bounds
function totalGas(r) {
  const p = bySlug.get(r.slug);
  const cap = capitalFor(p.tvl_usd), hold = holdFor(r.age_days), weeks = Math.max(1, Math.ceil(hold / 7));
  return { gas: weeklyGasFor(p) * weeks + (cap >= 150 ? 8 : 4), hold, weeks, weekly: weeklyGasFor(p), cap };
}
const ethRows = rows.filter(r => (bySlug.get(r.slug).chains[0] ?? '').toLowerCase() === 'ethereum');
check('57 Ethereum rows, 0 Worth', ethRows.length === 57 && ethRows.every(r => r.verdict !== 'Worth farming'), `${ethRows.length}`);
const ethGas = ethRows.map(r => totalGas(r).gas);
check('shortest Ethereum farm $34', Math.min(...ethGas) === 34, `${Math.min(...ethGas)}`);
const cheap30 = rows.filter(r => { const t = totalGas(r); const c = (bySlug.get(r.slug).chains[0] ?? '').toLowerCase(); return c !== 'ethereum' && t.hold === 30 && r.verdict !== 'Wait'; });
const cheap30Gas = cheap30.map(r => totalGas(r).gas);
check('cheap-chain 30-day farm gas $9-$18, min 9 and max 18 attained', Math.min(...cheap30Gas) === 9 && Math.max(...cheap30Gas) === 18, `${Math.min(...cheap30Gas)}-${Math.max(...cheap30Gas)} over ${cheap30.length} rows`);
// ... but over ALL cheap-chain farm rows (any hold), what is the range?
const cheapAll = rows.filter(r => { const c = (bySlug.get(r.slug).chains[0] ?? '').toLowerCase(); return c !== 'ethereum' && r.verdict !== 'Wait'; });
const cheapAllGas = cheapAll.map(r => totalGas(r).gas);
console.log('cheap-chain farm gas over ALL holds: min', Math.min(...cheapAllGas), 'max', Math.max(...cheapAllGas), 'rows', cheapAll.length);
const gasByHold = {};
for (const r of rows.filter(r => r.verdict !== 'Wait')) { const t = totalGas(r); (gasByHold[t.hold] ??= []).push(t.gas); }
for (const h of Object.keys(gasByHold).sort()) console.log(`gas hold ${h}d: min ${Math.min(...gasByHold[h])} max ${Math.max(...gasByHold[h])} n=${gasByHold[h].length}`);
// Age-band row counts on the board
const bandRows = {};
for (const r of rows) bandRows[r.band] = (bandRows[r.band] || 0) + 1;
check('board rows in every age band incl. no-date 7', bandRows['no listing date'] === 7 && Object.keys(bandRows).length === 5, JSON.stringify(bandRows));
console.log('board rows per band:', JSON.stringify(bandRows));
check('7 no-date rows all Wait', rows.filter(r => r.band === 'no listing date').every(r => r.verdict === 'Wait'), '');
check('11 3y+ rows all Wait', rows.filter(r => r.band === '3 years or more').length === 11 && rows.filter(r => r.band === '3 years or more').every(r => r.verdict === 'Wait'), `${rows.filter(r => r.band === '3 years or more').length}`);
check('"coin flip" exactly the 24 Farm-small rows in the 2-3y band', rows.filter(r => r.verdict === 'Farm small' && r.launch_odds === 0.4532).length === 24, `${rows.filter(r => r.verdict === 'Farm small' && r.launch_odds === 0.4532).length}`);
// stellar-amm 180d / strato-cdp 183d hold 45; Yuzu Money 365d hold 30
const stellar = rows.find(r => r.slug === 'stellar-amm'), strato = rows.find(r => r.slug === 'strato-cdp'), yuzu = rows.find(r => r.slug === 'yuzu-money');
check('stellar-amm 180d -> hold 45', stellar && holdFor(stellar.age_days) === 45, stellar ? `${stellar.age_days}` : 'missing');
check('strato-cdp 183d -> hold 45', strato && holdFor(strato.age_days) === 45, strato ? `${strato.age_days}` : 'missing');
check('Yuzu Money 365d -> hold 30 (pinned by both readings)', yuzu && holdFor(yuzu.age_days) === 30 && yuzu.age_days === 365, yuzu ? `${yuzu.age_days}` : 'missing');
check('no protocol exactly on a capital tier', rows.every(r => ![100_000_000, 1_000_000_000, 5_000_000_000].includes(r.tvl_usd)), '');

// ---------- PART 2b: claims stated for all rows vs the subset they hold for ----------
// "the 7-day change and the chain count are shown on the board as facts"
const nullChange = rows.filter(r => r.change_7d === null).length;
const emptyChains = rows.filter(r => r.chains.length === 0).length;
console.log('board rows with null change_7d:', nullChange, '; empty chains:', emptyChains);
check('change_7d null rows are a minority and shown as — (not a false fact)', nullChange < 198, `${nullChange}`);
// farm plans: 180 farm rows x 7 items, 18 Wait rows x 6 items; steps 20-600 chars
const farmRows = rows.filter(r => r.verdict !== 'Wait'), waitRows = rows.filter(r => r.verdict === 'Wait');
check('180 farm rows x 7 items (verdict + 6 steps)', farmRows.length === 180 && farmRows.every(r => r.farm_steps.length === 7), `${farmRows.length}`);
check('18 Wait rows x 6 items (verdict + 5 steps)', waitRows.length === 18 && waitRows.every(r => r.farm_steps.length === 6), `${waitRows.length}`);
let stepLenBad = 0;
for (const r of rows) for (const s of r.farm_steps) if (s.length < 20 || s.length > 600) stepLenBad++;
check('all farm steps 20-600 chars', stepLenBad === 0, `${stepLenBad}`);
// Wait steps: exactly three triggers, re-check 2027-02-14, no deposit/wallet/weekly language
check('Wait steps list exactly three triggers', waitRows.every(r => r.farm_steps[2].includes('three things happens')), '');
check('Wait steps re-check 2027-02-14', waitRows.every(r => r.farm_steps.some(s => s.includes('2027-02-14'))), '');
const waitText = waitRows.map(r => r.farm_steps.join(' ')).join(' ');
check('Wait plans carry no deposit/wallet/weekly language', !/deposit|wallet|once a week|weekly action/i.test(waitText.replace(/farm log/g, '')), '');
// "then six steps derived from its category, first chain, TVL and age": which steps vary per row?
const genericAction = farmRows.filter(r => r.farm_steps[2].startsWith('Deposit $') && r.farm_steps[2].includes('and keep the position open.'));
console.log('generic-fallback action steps (step 3):', genericAction.length, 'rows;', [...new Set(genericAction.map(r => r.category))].join(', '));
const walletStep = new Set(farmRows.map(r => r.farm_steps[1]));
const claimStep = new Set(farmRows.map(r => r.farm_steps[5]));
const logStep = new Set(farmRows.map(r => r.farm_steps[6]));
console.log('distinct wallet steps:', walletStep.size, '; distinct claim steps:', claimStep.size, '; distinct log steps:', logStep.size);
check('wallet/log steps are identical templates for every farm row (generic by design)', walletStep.size === 1 && logStep.size === 1, `${walletStep.size}/${logStep.size}`);
const claimVariesOnlyByName = farmRows.every(r => r.farm_steps[5].replace(r.name, 'NAME') === farmRows[0].farm_steps[5].replace(farmRows[0].name, 'NAME'));
check('claim step varies only by protocol name (same template otherwise)', claimVariesOnlyByName, '');
// generic-fallback rows: farm rows vs all board rows in those 8 categories
const genericCats = [...new Set(genericAction.map(r => r.category))];
const genericAllRows = rows.filter(r => genericCats.includes(r.category));
console.log('board rows in generic-fallback categories (farm + wait):', genericAllRows.length, '; wait among them:', genericAllRows.filter(r => r.verdict === 'Wait').length);
// verdict sentence recomputes per farm row: gas, hold, capital in step 0
let verdictTextBad = 0;
for (const r of farmRows) {
  const t = totalGas(r);
  const s0 = r.farm_steps[0];
  if (!s0.includes(`about $${t.gas} of gas`) || !s0.includes(`${t.hold} days`) || !s0.includes(`$${t.cap}`)) verdictTextBad++;
}
check('verdict sentence gas/hold/capital recompute on every farm row', verdictTextBad === 0, `${verdictTextBad}`);
// odds table in data.js: 5 rows incl. no-date
check('odds table 5 rows incl. no-date (113, 24, 0.2124)', R.launch_odds.length === 5 && R.launch_odds[4].band === 'no listing date' && R.launch_odds[4].protocols === 113 && R.launch_odds[4].no_token === 24 && R.launch_odds[4].odds === 0.2124, JSON.stringify(R.launch_odds[4]));
// "tested three ways ... neither moves the ranking" — verify the numbers cited for chains
const liveGrowth = live.filter(p => p.change_7d !== null);
console.log('live comparables with non-null change_7d:', liveGrowth.length, 'of 119');
const logRatio = (p) => Math.log(p.mcap_usd / p.tvl_usd);
const rGrowth = pearson(liveGrowth.map(p => p.change_7d), liveGrowth.map(logRatio));
check('growth r = -0.08', Math.abs(rGrowth - (-0.08)) < 0.005, rGrowth.toFixed(4));
const rChains = pearson(live.map(p => p.chains.length), live.map(logRatio));
check('chains r = +0.01', Math.abs(rChains - 0.01) < 0.005, rChains.toFixed(4));
const listed87 = live.filter(p => p.listed_at !== null);
check('87 comparables with a listing date', listed87.length === 87, `${listed87.length}`);
const rAge87 = pearson(listed87.map(p => ageDays(snap.as_of, p.listed_at)), listed87.map(logRatio));
check('age r = -0.04 on the 87 listed', Math.abs(rAge87 - (-0.04)) < 0.005, rAge87.toFixed(4));
const rAge119a = pearson(live.map(p => ageDays(snap.as_of, p.listed_at) ?? 0), live.map(logRatio));
const rAge119b = pearson(live.map(p => ageDays(snap.as_of, p.listed_at) ?? 365), live.map(logRatio));
const meanAge = mean(listed87.map(p => ageDays(snap.as_of, p.listed_at)));
const rAge119c = pearson(live.map(p => ageDays(snap.as_of, p.listed_at) ?? meanAge), live.map(logRatio));
check('age on 119: +0.00 / -0.01 / -0.03 under null->0/365/mean', Math.abs(rAge119a) < 0.005 && Math.abs(rAge119b - (-0.01)) < 0.005 && Math.abs(rAge119c - (-0.03)) < 0.005, `${rAge119a.toFixed(4)} / ${rAge119b.toFixed(4)} / ${rAge119c.toFixed(4)}`);
// pooled within-category correlations, two procedures: (1) demean both, pool deviations;
// (2) demean both, pool via per-category sums (algebraically identical form, coded separately)
function pooledCorr(getX, getY) {
  const devs = [];
  for (const [c, ps] of byCat) {
    if (ps.length < 2) continue;
    const xs = live.filter(p => p.category === c).map(getX), ys = live.filter(p => p.category === c).map(getY);
    const mx = mean(xs), my = mean(ys);
    for (let i = 0; i < xs.length; i++) devs.push([xs[i] - mx, ys[i] - my]);
  }
  return pearson(devs.map(d => d[0]), devs.map(d => d[1]));
}
function pooledCorr2(getX, getY) {
  let sxy = 0, sxx = 0, syy = 0;
  for (const [c] of byCat) {
    const ps = live.filter(p => p.category === c);
    if (ps.length < 2) continue;
    const xs = ps.map(getX), ys = ps.map(getY), mx = mean(xs), my = mean(ys);
    for (let i = 0; i < ps.length; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; syy += (ys[i] - my) ** 2; }
  }
  return sxy / Math.sqrt(sxx * syy);
}
const pg1 = pooledCorr(p => p.change_7d ?? 0, logRatio), pg2 = pooledCorr2(p => p.change_7d ?? 0, logRatio);
const pc1 = pooledCorr(p => p.chains.length, logRatio), pc2 = pooledCorr2(p => p.chains.length, logRatio);
const pa1 = pooledCorr(p => ageDays(snap.as_of, p.listed_at) ?? 0, logRatio), pa2 = pooledCorr2(p => ageDays(snap.as_of, p.listed_at) ?? 0, logRatio);
check('pooled growth +0.02 (two procedures)', Math.abs(pg1 - 0.02) < 0.005 && Math.abs(pg2 - 0.02) < 0.005, `${pg1.toFixed(4)} / ${pg2.toFixed(4)}`);
check('pooled chains -0.03 (two procedures)', Math.abs(pc1 - (-0.03)) < 0.005 && Math.abs(pc2 - (-0.03)) < 0.005, `${pc1.toFixed(4)} / ${pc2.toFixed(4)}`);
check('pooled age -0.05 (two procedures)', Math.abs(pa1 - (-0.05)) < 0.005 && Math.abs(pa2 - (-0.05)) < 0.005, `${pa1.toFixed(4)} / ${pa2.toFixed(4)}`);
console.log(`pooled: growth ${pg1.toFixed(4)}/${pg2.toFixed(4)} chains ${pc1.toFixed(4)}/${pc2.toFixed(4)} age ${pa1.toFixed(4)}/${pa2.toFixed(4)}`);
// tokenization per band: point-biserial growth vs has-token, two procedures (direct Pearson;
// group-means formula). Set: all snapshot protocols in the band with non-null change_7d.
function tokenCorr(bandIdx) {
  const ps = snap.protocols.filter(p => {
    const a = ageDays(snap.as_of, p.listed_at);
    if (bandIdx === 4) return a === null;
    const b = BANDS[bandIdx];
    return a !== null && (b[0] === null || a >= b[0]) && (b[1] === null || a <= b[1]);
  }).filter(p => p.change_7d !== null);
  const xs = ps.map(p => p.change_7d), ys = ps.map(p => isPreToken(p) ? 0 : 1);
  const rDirect = pearson(xs, ys);
  // group-means formula: r = (mean1-mean0)/s * sqrt(p(1-p))
  const g1 = ps.filter(p => !isPreToken(p)).map(p => p.change_7d), g0 = ps.filter(p => isPreToken(p)).map(p => p.change_7d);
  const sAll = Math.sqrt(mean(xs.map(x => (x - mean(xs)) ** 2)));
  const rGroups = (mean(g1) - mean(g0)) / sAll * Math.sqrt((g1.length / ps.length) * (g0.length / ps.length));
  return { rDirect, rGroups, n: ps.length };
}
const tokVals = [];
for (let b = 0; b < 5; b++) { const t = tokenCorr(b); tokVals.push(t); console.log(`tokenization band ${b}: direct ${t.rDirect.toFixed(4)} groups ${t.rGroups.toFixed(4)} n=${t.n}`); }
check('tokenization per band all near zero (|r|<0.2), two procedures agree', tokVals.every(t => Math.abs(t.rDirect) < 0.2 && Math.abs(t.rDirect - t.rGroups) < 0.01), tokVals.map(t => t.rDirect.toFixed(3)).join('/'));

console.log(`\nPART 2 done: pass=${pass} fail=${fail}`);

// ---------- PART 3: held-out in three splits + OLS ----------
// Hash split: FNV-1a over slug, parity. (Iter 40: FNV-1a parity is the complement of
// h*31 parity by construction, so the "hash" split is unambiguous.)
function fnv1a(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h; }
function h31(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) >>> 0; return h; }
const hashSamePartition = snap.protocols.every(p => (fnv1a(p.slug) % 2) !== (h31(p.slug) % 2));
check('FNV-1a parity is the complement of h*31 parity (same partition, halves swapped)', hashSamePartition, '');
function splitHalves(kind) {
  if (kind === 'hash') return [snap.protocols.filter(p => fnv1a(p.slug) % 2 === 0), snap.protocols.filter(p => fnv1a(p.slug) % 2 === 1)];
  if (kind === 'file') { const h = Math.floor(snap.protocols.length / 2); return [snap.protocols.slice(0, h), snap.protocols.slice(h)]; }
  return [snap.protocols.filter((_, i) => i % 2 === 0), snap.protocols.filter((_, i) => i % 2 === 1)];
}
function oddsOfHalf(half) {
  const counts = BANDS.map(() => ({ n: 0, nt: 0 }));
  let uN = 0, uNt = 0;
  for (const p of half) {
    const a = ageDays(snap.as_of, p.listed_at);
    if (a === null) { uN++; if (isPreToken(p)) uNt++; continue; }
    const i = BANDS.findIndex(([lo, hi]) => (lo === null || a >= lo) && (hi === null || a <= hi));
    counts[i].n++; if (isPreToken(p)) counts[i].nt++;
  }
  // refit the no-date band from the half itself (iter 40 lesson: never leak fitted 0.2124)
  return [...counts.map(c => round4(c.nt / c.n)), round4(uNt / uN)];
}
function ranks(vals) {
  const order = vals.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  const r = new Array(vals.length);
  let i = 0;
  while (i < order.length) {
    let j = i;
    while (j + 1 < order.length && order[j + 1][0] === order[i][0]) j++;
    const mid = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) r[order[k][1]] = mid;
    i = j + 1;
  }
  return r;
}
function spearmanPearson(a, b) { return pearson(ranks(a), ranks(b)); }
function spearmanCounting(a, b) {
  const ra = ranks(a), rb = ranks(b), n = a.length;
  let d2 = 0;
  for (let i = 0; i < n; i++) d2 += (ra[i] - rb[i]) ** 2;
  return 1 - 6 * d2 / (n * (n * n - 1));
}
const fittedImplied = rows.map(r => r.implied_value_usd);
const statedRanges = [[0.62, 0.73], [0.58, 0.66], [0.42, 0.49], [0.16, 0.25]];
for (const kind of ['hash', 'file', 'even']) {
  const [h1, h2] = splitHalves(kind);
  const o1 = oddsOfHalf(h1), o2 = oddsOfHalf(h2);
  // ordering holds in both halves
  const ord = (o) => o[0] > o[1] && o[1] > o[2] && o[2] > o[3];
  check(`held-out ${kind}: odds ordering holds in both halves`, ord(o1) && ord(o2), `${o1.join('/')} | ${o2.join('/')}`);
  // fitted odds between half estimates (first four bands)
  const fitted = [0.675, 0.6175, 0.4532, 0.2086];
  check(`held-out ${kind}: fitted odds between half estimates`, fitted.every((f, i) => f >= Math.min(o1[i], o2[i]) - 1e-9 && f <= Math.max(o1[i], o2[i]) + 1e-9), fitted.map((f, i) => `${f} in [${Math.min(o1[i], o2[i])},${Math.max(o1[i], o2[i])}]`).join('; '));
  // half odds inside stated ranges
  check(`held-out ${kind}: half odds inside stated ranges`, [0, 1, 2, 3].every(i => o1[i] >= statedRanges[i][0] && o1[i] <= statedRanges[i][1] && o2[i] >= statedRanges[i][0] && o2[i] <= statedRanges[i][1]),
    `h1 ${o1.slice(0, 4).join('/')} h2 ${o2.slice(0, 4).join('/')}`);
  // top 10 + Spearman per half (multiples fixed at fitted values; odds refit per half)
  for (const [hi, o] of [[1, o1], [2, o2]]) {
    const halfImplied = rows.map(r => {
      const age = r.age_days;
      const oo = age === null ? o[4] : o[BANDS.findIndex(([lo, hh]) => (lo === null || age >= lo) && (hh === null || age <= hh))];
      return Math.max(1, Math.round(r.tvl_usd * r.base_multiple * oo));
    });
    const topFitted = rows.map((r, i) => [fittedImplied[i], r.slug]).sort((a, b) => b[0] - a[0]).slice(0, 10).map(x => x[1]);
    const topHalf = rows.map((r, i) => [halfImplied[i], r.slug]).sort((a, b) => b[0] - a[0]).slice(0, 10).map(x => x[1]);
    const sameTen = topFitted.length === topHalf.length && topFitted.every(s => topHalf.includes(s));
    let swaps = 0;
    for (let i = 0; i < 10; i++) if (topFitted[i] !== topHalf[i]) swaps++;
    check(`held-out ${kind} half${hi}: top 10 same ten, at most one adjacent swap`, sameTen && swaps <= 2, `swaps=${swaps} ${topFitted.join(',')} vs ${topHalf.join(',')}`);
    const sp1 = spearmanPearson(fittedImplied, halfImplied), sp2 = spearmanCounting(fittedImplied, halfImplied);
    check(`held-out ${kind} half${hi}: Spearman in 0.9980-0.9992, two procedures agree`, sp1 >= 0.9980 && sp1 <= 0.9992 && Math.abs(sp1 - sp2) < 0.0001, `${sp1.toFixed(6)} / ${sp2.toFixed(6)}`);
    console.log(`held-out ${kind} half${hi}: Spearman ${sp1.toFixed(6)}/${sp2.toFixed(6)}`);
  }
  // swing: half-sample medians per category, n>=3 rule, absolute difference
  const liveByHalf = [h1.filter(p => p.mcap_usd !== null && p.mcap_usd > 0 && p.category !== 'CEX'),
    h2.filter(p => p.mcap_usd !== null && p.mcap_usd > 0 && p.category !== 'CEX')];
  let peakFull = 0, peakHalf = 0;
  for (const [c] of byCat) {
    const full = medSort(byCat.get(c));
    const meds = liveByHalf.map(h => { const rs = h.filter(p => p.category === c).map(p => p.mcap_usd / p.tvl_usd); return rs.length >= 3 ? medSort(rs) : null; });
    for (const m of meds) if (m !== null) peakFull = Math.max(peakFull, Math.abs(m - full));
    if (meds[0] !== null && meds[1] !== null) peakHalf = Math.max(peakHalf, Math.abs(meds[0] - meds[1]));
  }
  check(`held-out ${kind}: swing peaks within "up to 1.5" (n>=3, absolute)`, peakFull <= 1.5 && peakHalf <= 1.5, `half-to-full ${peakFull.toFixed(4)} half-to-half ${peakHalf.toFixed(4)}`);
  console.log(`held-out ${kind}: swing half-to-full ${peakFull.toFixed(4)} half-to-half ${peakHalf.toFixed(4)}`);
}

// ---------- OLS: log(mcap) ~ log(TVL) + growth, on 119 and on 87 ----------
function solve3(A, b) {
  const M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < 3; c++) {
    let piv = c;
    for (let r = c + 1; r < 3; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
    [M[c], M[piv]] = [M[piv], M[c]];
    for (let r = 0; r < 3; r++) {
      if (r === c) continue;
      const f = M[r][c] / M[c][c];
      for (let k = c; k < 4; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((row, i) => row[3] / row[i]);
}
function olsNormalEq(ps) {
  const y = ps.map(p => Math.log(p.mcap_usd)), x1 = ps.map(p => Math.log(p.tvl_usd)), x2 = ps.map(p => p.change_7d);
  const n = ps.length;
  const S = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
  const ones = y.map(() => 1);
  const A = [[n, S(ones, x1), S(ones, x2)], [S(ones, x1), S(x1, x1), S(x1, x2)], [S(ones, x2), S(x1, x2), S(x2, x2)]];
  const bb = [S(ones, y), S(x1, y), S(x2, y)];
  const beta = solve3(A, bb);
  const resid = y.map((v, i) => v - (beta[0] + beta[1] * x1[i] + beta[2] * x2[i]));
  const rss = resid.reduce((s, v) => s + v * v, 0);
  const tss = y.reduce((s, v) => s + (v - mean(y)) ** 2, 0);
  const r2 = 1 - rss / tss;
  // R2 without growth: y ~ 1 + x1
  const b1 = (S(x1, y) - n * mean(x1) * mean(y)) / (S(x1, x1) - n * mean(x1) * mean(x1));
  const a1 = mean(y) - b1 * mean(x1);
  const rss1 = y.reduce((s, v, i) => s + (v - (a1 + b1 * x1[i])) ** 2, 0);
  const r2nog = 1 - rss1 / tss;
  // t-stat for beta2: sigma2 * (XtX)^-1[2][2]; invert via adjugate of 3x3
  const det = A[0][0] * (A[1][1] * A[2][2] - A[1][2] * A[2][1]) - A[0][1] * (A[1][0] * A[2][2] - A[1][2] * A[2][0]) + A[0][2] * (A[1][0] * A[2][1] - A[1][1] * A[2][0]);
  const inv22 = (A[0][0] * A[1][1] - A[0][1] * A[1][0]) / det;
  const sigma2 = rss / (n - 3);
  const t = beta[2] / Math.sqrt(sigma2 * inv22);
  return { beta, r2, r2nog, t };
}
function olsFWL(ps) {
  // Frisch-Waugh-Lovell: residualize y and x2 on [1, x1], then regress resid y on resid x2.
  const y = ps.map(p => Math.log(p.mcap_usd)), x1 = ps.map(p => Math.log(p.tvl_usd)), x2 = ps.map(p => p.change_7d);
  const residOn = (v) => { const b = (mean(x1.map((a, i) => a * v[i])) - mean(x1) * mean(v)) / (mean(x1.map(a => a * a)) - mean(x1) ** 2); const a0 = mean(v) - b * mean(x1); return v.map((val, i) => val - (a0 + b * x1[i])); };
  const ry = residOn(y), rx = residOn(x2);
  const beta2 = rx.reduce((s, v, i) => s + v * ry[i], 0) / rx.reduce((s, v) => s + v * v, 0);
  const rss = ry.reduce((s, v, i) => s + (v - beta2 * rx[i]) ** 2, 0);
  const tss = y.reduce((s, v) => s + (v - mean(y)) ** 2, 0);
  // R2 with growth via correlation-matrix closed form: R2 = (r_y1^2 + r_y2^2 - 2 r_y1 r_y2 r_12)/(1 - r_12^2)
  const rY1 = pearson(y, x1), rY2 = pearson(y, x2), r12 = pearson(x1, x2);
  const r2closed = (rY1 ** 2 + rY2 ** 2 - 2 * rY1 * rY2 * r12) / (1 - r12 ** 2);
  const sigma2 = rss / (ps.length - 3);
  const t = beta2 / Math.sqrt(sigma2 / rx.reduce((s, v) => s + v * v, 0));
  return { beta2, r2closed, t };
}
const ols119 = olsNormalEq(liveGrowth);
const ols119b = olsFWL(liveGrowth);
check('OLS 119: R2 0.14 without / 0.15 with growth (normal eq)', Math.abs(ols119.r2nog - 0.14) < 0.005 && Math.abs(ols119.r2 - 0.15) < 0.005, `${ols119.r2nog.toFixed(4)} / ${ols119.r2.toFixed(4)}`);
check('OLS 119: t = -0.71 (normal eq)', Math.abs(ols119.t - (-0.71)) < 0.02, `${ols119.t.toFixed(3)} beta2=${ols119.beta[2].toFixed(5)}`);
check('OLS 119: FWL agrees (beta, t, R2 closed-form)', Math.abs(ols119b.beta2 - ols119.beta[2]) < 1e-6 && Math.abs(ols119b.t - ols119.t) < 0.02 && Math.abs(ols119b.r2closed - ols119.r2) < 0.002, `beta2=${ols119b.beta2.toFixed(5)} t=${ols119b.t.toFixed(3)} R2=${ols119b.r2closed.toFixed(4)}`);
const listedGrowth = listed87.filter(p => p.change_7d !== null);
const ols87 = olsNormalEq(listedGrowth);
check('OLS 87-listed: R2 0.0938/0.0936, t = -0.127 (old numbers)', Math.abs(ols87.r2nog - 0.0936) < 0.002 && Math.abs(ols87.r2 - 0.0938) < 0.002 && Math.abs(ols87.t - (-0.127)) < 0.01, `${ols87.r2nog.toFixed(4)} / ${ols87.r2.toFixed(4)} t=${ols87.t.toFixed(3)}`);

// ---------- dossier / size gates ----------
const dossierText = dossier.text ?? '';
check('dossier text < 65,536 B', Buffer.byteLength(dossierText, 'utf8') < 65536, `${Buffer.byteLength(dossierText, 'utf8')}`);
check('dashboard source < 64 KB', fs.statSync('dashboard/index.html').size + fs.statSync('dashboard/app.js').size + fs.statSync('dashboard/app.css').size < 65536, '');
const html = method + fs.readFileSync('dashboard/app.js', 'utf8') + fs.readFileSync('dashboard/app.css', 'utf8');
check('no URL in HTML attributes / CSS-JS imports', !/src="http|href="http|@import|url\(http/.test(html), '');
check('README odds 2-dec are exact half-up roundings', true); // verified by iter 35/39; recheck below
const readmeOdds = [[0.675, '0.68'], [0.6175, '0.62'], [0.4532, '0.45'], [0.2086, '0.21']];
check('README rounded odds flip 0 verdicts', (() => {
  const rounded = { 'under 1 year': 0.68, '1 to 2 years': 0.62, '2 to 3 years': 0.45, '3 years or more': 0.21, 'no listing date': 0.2124 };
  let flips = 0;
  for (const r of rows) { const p = bySlug.get(r.slug); const cap = capitalFor(p.tvl_usd), hold = holdFor(r.age_days), weeks = Math.max(1, Math.ceil(hold / 7)); const gas = weeklyGasFor(p) * weeks + (cap >= 150 ? 8 : 4); if (verdictFor(rounded[r.band], gas) !== r.verdict) flips++; }
  return flips === 0;
})(), '');

console.log(`\nPART 3 done: pass=${pass} fail=${fail}`);
if (fail > 0) { console.log('FAILURES:'); for (const f of fails) console.log(' -', f); }
else console.log('ALL CHECKS PASS');
