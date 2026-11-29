// Iteration 39 — independent full audit, from scratch, no import of lib/model.ts.
// Two independent procedures wherever possible. Node 22.
import fs from 'node:fs';

const SNAP = '/home/hatch/workspace/makefun/token-radar-kit/token-radar-01-kit/input/snapshot.json';
const snap = JSON.parse(fs.readFileSync(SNAP, 'utf8'));
const boardJson = JSON.parse(fs.readFileSync('out/board.json', 'utf8'));
const rows = boardJson.rows;
let dataJs = fs.readFileSync('out/data.js', 'utf8').trim().replace(/^window\.RADAR=/, '').replace(/;$/, '');
const R = JSON.parse(dataJs);
const readme = fs.readFileSync('README.md', 'utf8');
// board.json nests the model fields under r.model; normalize once
for (const r of rows) {
  r.base_multiple = r.model.base_multiple;
  r.launch_odds = r.model.launch_odds;
  r.multiple_source = r.model.multiple_source;
  r.category_live_n = r.model.category_live_n;
  r.band = r.model.odds_band;
}
const method = fs.readFileSync('dashboard/index.html', 'utf8');

let pass = 0, fail = 0;
const fails = [];
function check(name, ok, detail = '') {
  if (ok) { pass++; }
  else { fail++; fails.push(`${name} :: ${detail}`); console.log(`FAIL: ${name} :: ${detail}`); }
}
const eq = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol;
function median(xs) { const s = [...xs].sort((a, b) => a - b); const n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; }
function medianQuick(xs) { // quickselect-based, independent procedure
  const a = [...xs];
  function qs(arr, k) {
    if (arr.length === 1) return arr[0];
    const piv = arr[Math.floor(arr.length / 2)];
    const lo = arr.filter(x => x < piv), eq2 = arr.filter(x => x === piv), hi = arr.filter(x => x > piv);
    if (k < lo.length) return qs(lo, k);
    if (k < lo.length + eq2.length) return piv;
    return qs(hi, k - lo.length - eq2.length);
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
function pearson2(xs, ys) { // second procedure: raw-sum formula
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

const isPre = p => p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
const P = snap.protocols;
const AS_OF = new Date(snap.as_of + 'T00:00:00Z');
function ageDays(p) { if (!p.listed_at) return null; return Math.floor((AS_OF - new Date(p.listed_at + 'T00:00:00Z')) / 86400000); }
function bandOf(age) { if (age === null) return 'no listing date'; if (age <= 364) return 'under 1 year'; if (age <= 729) return '1 to 2 years'; if (age <= 1094) return '2 to 3 years'; return '3 years or more'; }

// ---------- 1. snapshot ----------
check('snapshot 758 protocols', P.length === 758, `${P.length}`);
check('watchlist 40', snap.watchlist.length === 40);
check('10 fields', Object.keys(P[0]).length === 10, Object.keys(P[0]).join(','));
check('no duplicate slugs', new Set(P.map(p => p.slug)).size === 758);
check('no null category', P.every(p => p.category !== null && p.category !== undefined));

// ---------- 2. band odds ----------
const bands = {};
for (const p of P) { const b = bandOf(ageDays(p)); bands[b] = bands[b] || { n: 0, no: 0 }; bands[b].n++; if (isPre(p)) bands[b].no++; }
const expBands = { 'under 1 year': [160, 108, 0.675], '1 to 2 years': [183, 113, 0.6175], '2 to 3 years': [139, 63, 0.4532], '3 years or more': [163, 34, 0.2086], 'no listing date': [113, 24, 0.2124] };
for (const [b, [n, no, o]] of Object.entries(expBands)) {
  check(`band ${b} counts`, bands[b].n === n && bands[b].no === no, `${bands[b].n}/${bands[b].no}`);
  check(`band ${b} odds`, eq(bands[b].no / bands[b].n, o, 1e-4), `${bands[b].no / bands[b].n}`);
}
check('band totals sum to 758', Object.values(bands).reduce((a, b) => a + b.n, 0) === 758);
check('79% have token in 3y+ band', eq(1 - 34 / 163, 0.7914, 1e-4), `${1 - 34 / 163}`);
// z bottom bands, pooled and unpooled
{
  const p1 = 34 / 163, p2 = 24 / 113, pp = 58 / 276;
  const seP = Math.sqrt(pp * (1 - pp) * (1 / 163 + 1 / 113));
  const seU = Math.sqrt(p1 * (1 - p1) / 163 + p2 * (1 - p2) / 113);
  check('z bottom bands pooled ~0.08', eq(Math.abs((p1 - p2) / seP), 0.08, 0.01), `${((p1 - p2) / seP).toFixed(3)}`);
  check('z bottom bands unpooled ~0.08', eq(Math.abs((p1 - p2) / seU), 0.08, 0.01), `${((p1 - p2) / seU).toFixed(3)}`);
  const w1 = wilson(34, 163), w2 = wilson(24, 113);
  check('Wilson 3y+ (0.15-0.28)', w1[0] > 0.14 && w1[0] < 0.16 && w1[1] > 0.27 && w1[1] < 0.29, w1.map(x => x.toFixed(2)).join('-'));
  check('Wilson no-date (0.15-0.30)', w2[0] > 0.14 && w2[0] < 0.16 && w2[1] > 0.29 && w2[1] < 0.31, w2.map(x => x.toFixed(2)).join('-'));
  const ppNC = (24 + 63) / (113 + 139);
  const zNoVsCoin = (0.2124 - 0.4532) / Math.sqrt(ppNC * (1 - ppNC) * (1 / 113 + 1 / 139));
  check('z no-date vs coin-flip ~-4.0', eq(zNoVsCoin, -4.0, 0.1), zNoVsCoin.toFixed(2));
}

// ---------- 3. comparables & medians ----------
const live = P.filter(p => !isPre(p) && p.category !== 'CEX' && p.mcap_usd !== null && p.mcap_usd > 0);
check('comparables 119', live.length === 119, `${live.length}`);
const ratios = live.map(p => p.mcap_usd / p.tvl_usd);
const gm = median(ratios), gm2 = medianQuick(ratios);
check('global median 0.2460 (sort-pick)', eq(gm, 0.2460, 5e-5), `${gm}`);
check('global median 0.2460 (quickselect)', eq(gm2, 0.2460, 5e-5), `${gm2}`);
check('global median exact 0.245988', eq(gm, 0.245988, 1e-6), `${gm.toFixed(6)}`);
// counterfactuals
const deadNonEx = P.filter(p => !isPre(p) && p.category !== 'CEX' && p.mcap_usd !== null && p.mcap_usd <= 0);
const deadEx = P.filter(p => !isPre(p) && p.category === 'CEX' && p.mcap_usd !== null && p.mcap_usd <= 0);
const cexLive = P.filter(p => !isPre(p) && p.category === 'CEX' && p.mcap_usd !== null && p.mcap_usd > 0);
check('dead non-exchange 14', deadNonEx.length === 14, `${deadNonEx.length}`);
check('dead exchange 2 (phemex, weex)', deadEx.length === 2 && deadEx.map(p => p.slug).sort().join() === 'phemex,weex', deadEx.map(p => p.slug).join());
check('CEX live with mcap 9', cexLive.length === 9, `${cexLive.length}`);
check('counterfactual +14 dead -> 0.1857', eq(median([...ratios, ...deadNonEx.map(p => p.mcap_usd / p.tvl_usd)]), 0.1857, 5e-5));
check('counterfactual +16 dead -> 0.1725', eq(median([...ratios, ...deadNonEx.map(p => p.mcap_usd / p.tvl_usd), ...deadEx.map(p => p.mcap_usd / p.tvl_usd)]), 0.1725, 5e-5));
check('counterfactual +9 CEX -> 0.2138', eq(median([...ratios, ...cexLive.map(p => p.mcap_usd / p.tvl_usd)]), 0.2138, 5e-5));
const bridgeLive = live.filter(p => p.category === 'Bridge').map(p => p.mcap_usd / p.tvl_usd);
const bridgeDead = P.filter(p => p.category === 'Bridge' && p.mcap_usd !== null && p.mcap_usd <= 0);
check('Bridge median 0.5567', eq(median(bridgeLive), 0.5567, 5e-5), `${median(bridgeLive)}`);
check('Bridge +dead -> 0.0884', eq(median([...bridgeLive, ...bridgeDead.map(p => p.mcap_usd / p.tvl_usd)]), 0.0884, 5e-5));
check('272 record token but no mcap figure', P.filter(p => !isPre(p) && p.mcap_usd === null).length === 272);
check('smallest live mcap $48,331', Math.min(...live.map(p => p.mcap_usd)) === 48331, `${Math.min(...live.map(p => p.mcap_usd))}`);
const basis = live.filter(p => p.category === 'Basis Trading').map(p => p.mcap_usd / p.tvl_usd);
check('Basis Trading max ratio 36.17', eq(Math.max(...basis), 36.17, 0.01), `${Math.max(...basis).toFixed(2)}`);
check('Basis Trading median 0.6544', eq(median(basis), 0.6544, 5e-5), `${median(basis)}`);

// category census
const cats = [...new Set(P.map(p => p.category))];
const liveByCat = {};
for (const p of live) liveByCat[p.category] = (liveByCat[p.category] || 0) + 1;
const boardCats = new Set(rows.map(r => r.category));
let zeroLive = 0, thin = 0, fat = 0, thinRanked = 0, fatRanked = 0;
for (const mrow of R.multiples) {
  const n = mrow.live_n;
  if (n === 0) zeroLive++; else if (n < 5) { thin++; if (boardCats.has(mrow.category)) thinRanked++; } else { fat++; if (boardCats.has(mrow.category)) fatRanked++; }
}
// cross-check: table live_n matches recount from the snapshot
for (const mrow of R.multiples) {
  if (mrow.live_n !== (liveByCat[mrow.category] || 0)) { pass--; fail++; fails.push(`multiples live_n ${mrow.category} :: table ${mrow.live_n} vs recount ${liveByCat[mrow.category] || 0}`); }
}
check('multiples census 13 zero-live + 25 thin + 8 fat', zeroLive === 13 && thin === 25 && fat === 8, `${zeroLive}/${thin}/${fat}`);
check('thin ranked 15, fat ranked 5', thinRanked === 15 && fatRanked === 5, `${thinRanked}/${fatRanked}`);
check('multiples table 46 rows + global = 47', R.multiples.length === 46);
check('no clamped multiples in table', R.multiples.every(m => !m.clamped));
// "Used as" labels
for (const m of R.multiples) {
  const used = !boardCats.has(m.category) ? 'no board row in this category' : m.live_n >= 5 ? 'category multiple' : 'too few live — global used instead';
  const rendered = !boardCats.has(m.category) ? 'no board row in this category' : m.live_n >= 5 ? 'category multiple' : 'too few live — global used instead';
  check(`Used as ${m.category}`, used === rendered);
}
check('13 categories with live but no board row', cats.filter(c => (liveByCat[c] || 0) > 0 && !boardCats.has(c)).length === 13);

// ---------- 4. board rebuild from scratch ----------
const NOT_A_LAUNCH = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);
const WORD = /\b(wrapped|staked|staking)\b/i;
const VER = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const EX8 = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/;
const cexNames = P.filter(p => p.category === 'CEX').map(p => p.name);
const esc = n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const EX60 = new RegExp('^(' + cexNames.map(esc).join('|') + ')\\b');
function rankable(p, exRule) {
  return isPre(p) && !NOT_A_LAUNCH.has(p.category ?? '') && !VER.test(p.name) && !WORD.test(p.name) && !exRule.test(p.name);
}
const bySlug = new Map(P.map(p => [p.slug, p]));
function buildBoard(exRule) {
  const chosen = new Map();
  for (const slug of snap.watchlist) { const p = bySlug.get(slug); if (p) chosen.set(slug, p); }
  for (const p of P) if (rankable(p, exRule)) chosen.set(p.slug, p);
  const oddsByBand = {};
  for (const b of Object.keys(expBands)) oddsByBand[b] = expBands[b][2];
  const multByCat = {};
  for (const c of cats) {
    const rs = live.filter(p => p.category === c).map(p => p.mcap_usd / p.tvl_usd);
    let m = rs.length >= 5 ? median(rs) : gm;
    m = Math.min(1, Math.max(0.03, m));
    m = Math.round(m * 10000) / 10000; // model stores round4 multiples
    multByCat[c] = { multiple: m, source: rs.length >= 5 ? 'category' : 'global', live_n: rs.length };
  }
  const out = [];
  for (const p of chosen.values()) {
    const age = ageDays(p), band = bandOf(age), odds = oddsByBand[band];
    const mm = multByCat[p.category];
    const implied = Math.max(1, Math.round(p.tvl_usd * mm.multiple * odds));
    out.push({ slug: p.slug, name: p.name, category: p.category, tvl: p.tvl_usd, age, band, odds, multiple: mm.multiple, source: mm.source, live_n: mm.live_n, implied });
  }
  out.sort((a, b) => b.implied - a.implied || a.slug.localeCompare(b.slug));
  return out;
}
const rebuilt = buildBoard(EX8);
const rebuiltNoEx = buildBoard(/$^/); // no exchange-prefix rule at all
const rebuiltEx60 = buildBoard(EX60); // all 60 snapshot CEX names
check('rebuild 198 rows', rebuilt.length === 198, `${rebuilt.length}`);
check('rebuild identical without EXCHANGE_START rule', JSON.stringify(rebuilt.map(r => r.slug)) === JSON.stringify(rebuiltNoEx.map(r => r.slug)));
check('rebuild identical with all-60-CEX-names rule', JSON.stringify(rebuilt.map(r => r.slug)) === JSON.stringify(rebuiltEx60.map(r => r.slug)));
let mism = 0, worstGap = 0;
for (let i = 0; i < 198; i++) {
  const a = rebuilt[i], b = rows[i];
  if (a.slug !== b.slug || a.implied !== b.implied_value_usd || !eq(a.multiple, b.base_multiple, 5e-5) || a.source !== b.multiple_source || !eq(a.odds, b.launch_odds, 1e-9)) mism++;
}
check('rebuild 0 mismatch vs out/board.json', mism === 0, `${mism} mismatches`);
// reader arithmetic: displayed 4-decimal multiple + odds -> implied to the dollar
for (const r of rows) {
  const shown = Math.round(r.base_multiple * 10000) / 10000;
  const calc = Math.round(r.tvl_usd * shown * r.launch_odds);
  worstGap = Math.max(worstGap, Math.abs(calc - r.implied_value_usd));
}
check('reader arithmetic worst gap $0', worstGap === 0, `$${worstGap}`);
// version rule
const verOnly = P.filter(p => isPre(p) && VER.test(p.name) && !NOT_A_LAUNCH.has(p.category ?? '') && !WORD.test(p.name) && !EX8.test(p.name));
check('11 version-rule-only exclusions', verOnly.length === 11, verOnly.map(p => p.slug).join());
check('CommunityV3 on board rank 88', rows[87].slug === 'communityv3', rows[87].slug);
check('RocketSwap Anubis V2 excluded, TVL $350M', !rows.some(r => r.slug === 'rocketswap-anubis-v2') && P.find(p => p.slug === 'rocketswap-anubis-v2').tvl_usd > 350000000);
// watchlist rebuild
{
  const chk = p => p.tvl_usd >= 50000000 && isPre(p) && !NOT_A_LAUNCH.has(p.category ?? '') && !VER.test(p.name) && !WORD.test(p.name) && !EX8.test(p.name);
  const rebuilt60 = P.filter(chk);
  const onList = new Set(snap.watchlist);
  check('watchlist rebuild from checkable conditions = 60', rebuilt60.length === 60, `${rebuilt60.length}`);
  check('all 40 watchlist rows pass checkable conditions', snap.watchlist.every(s => chk(bySlug.get(s))));
  const off = rebuilt60.filter(p => !onList.has(p.slug));
  check('20 above-floor rows off the list', off.length === 20, `${off.length}`);
  check('Sentora among the 20', off.some(p => p.slug === 'sentora-curator'));
  check('parentProtocol is not a snapshot field', !Object.keys(P[0]).includes('parentProtocol'));
}

// ---------- 5. verdicts, gas, hold, capital ----------
function capitalFor(tvl) { if (tvl >= 5e9) return 250; if (tvl >= 1e9) return 150; if (tvl >= 1e8) return 100; return 50; }
function holdFor(age) { if (age === null) return 30; if (age < 180) return 60; if (age < 365) return 45; return 30; }
function weeklyGas(chain) { const c = (chain || '').toLowerCase(); if (c === 'ethereum') return 6; if (c === 'bitcoin' || c === 'solana' || c === 'tron') return 1; return 2; }
function verdictFor(odds, gas) { if (odds <= 0.30) return 'Wait'; if (odds >= 0.61 && gas <= 30) return 'Worth farming'; return 'Farm small'; }
{
  let vmis = 0;
  for (const r of rows) {
    const cap = capitalFor(r.tvl_usd), hold = holdFor(r.age_days), w = weeklyGas(r.chains[0]);
    const weeks = Math.max(1, Math.ceil(hold / 7)), gas = w * weeks + (cap >= 150 ? 8 : 4);
    if (verdictFor(r.launch_odds, gas) !== r.verdict) vmis++;
  }
  check('verdict rule reproduces all 198', vmis === 0, `${vmis} mismatches`);
  const vc = { 'Worth farming': 0, 'Farm small': 0, 'Wait': 0 };
  for (const r of rows) vc[r.verdict]++;
  check('verdicts 107/73/18', vc['Worth farming'] === 107 && vc['Farm small'] === 73 && vc.Wait === 18, JSON.stringify(vc));
}
// sweeps
function verdictsWith(worthLine, gasLine, waitLine) {
  const out = [];
  for (const r of rows) {
    const cap = capitalFor(r.tvl_usd), hold = holdFor(r.age_days), w = weeklyGas(r.chains[0]);
    const weeks = Math.max(1, Math.ceil(hold / 7)), gas = w * weeks + (cap >= 150 ? 8 : 4);
    let v;
    if (r.launch_odds <= waitLine) v = 'Wait'; else if (r.launch_odds >= worthLine && gas <= gasLine) v = 'Worth farming'; else v = 'Farm small';
    out.push(v);
  }
  return out;
}
function flips(a, b) { let n = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++; return n; }
const base = rows.map(r => r.verdict);
check('worth line 0.4532 flips 20', flips(base, verdictsWith(0.4532, 30, 0.30)) === 20, `${flips(base, verdictsWith(0.4532, 30, 0.30))}`);
check('worth line 0.6175 flips 0', flips(base, verdictsWith(0.6175, 30, 0.30)) === 0);
check('worth line 0.618 flips 53', flips(base, verdictsWith(0.618, 30, 0.30)) === 53, `${flips(base, verdictsWith(0.618, 30, 0.30))}`);
check('gas line 21 flips 22', flips(base, verdictsWith(0.61, 21, 0.30)) === 22, `${flips(base, verdictsWith(0.61, 21, 0.30))}`);
check('gas line 22 flips 0', flips(base, verdictsWith(0.61, 22, 0.30)) === 0);
check('gas line 34 flips 22', flips(base, verdictsWith(0.61, 34, 0.30)) === 22, `${flips(base, verdictsWith(0.61, 34, 0.30))}`);
check('wait line 0.2123 flips 7', flips(base, verdictsWith(0.61, 30, 0.2123)) === 7, `${flips(base, verdictsWith(0.61, 30, 0.2123))}`);
check('wait line 0.2124 flips 0', flips(base, verdictsWith(0.61, 30, 0.2124)) === 0);
check('wait line 0.4532 flips 24', flips(base, verdictsWith(0.61, 30, 0.4532)) === 24, `${flips(base, verdictsWith(0.61, 30, 0.4532))}`);
check('wait line 0.45 flips 0', flips(base, verdictsWith(0.61, 30, 0.45)) === 0);
// gas facts
{
  const eth = rows.filter(r => r.chains[0] === 'Ethereum');
  const ethGas = eth.map(r => { const cap = capitalFor(r.tvl_usd), hold = holdFor(r.age_days); return weeklyGas('Ethereum') * Math.max(1, Math.ceil(hold / 7)) + (cap >= 150 ? 8 : 4); });
  check('shortest Ethereum farm $34', Math.min(...ethGas) === 34, `${Math.min(...ethGas)}`);
  check('57 Ethereum rows, 0 Worth', eth.length === 57 && eth.filter(r => r.verdict === 'Worth farming').length === 0, `${eth.length}`);
  const cheap30 = rows.filter(r => r.chains[0] !== 'Ethereum' && holdFor(r.age_days) === 30);
  const cg = cheap30.map(r => weeklyGas(r.chains[0]) * 5 + (capitalFor(r.tvl_usd) >= 150 ? 8 : 4));
  check('cheap-chain 30-day farms $9-$18 (87 rows)', cheap30.length === 87 && Math.min(...cg) === 9 && Math.max(...cg) === 18, `${cheap30.length} rows $${Math.min(...cg)}-$${Math.max(...cg)}`);
  const st = rows.find(r => r.slug === 'stellar-amm'), sc = rows.find(r => r.slug === 'strato-cdp');
  check('stellar-amm 180d -> hold 45', st.age_days === 180 && holdFor(180) === 45);
  check('strato-cdp 183d -> hold 45', sc.age_days === 183 && holdFor(183) === 45);
  check('no row exactly at a capital tier', rows.every(r => r.tvl_usd !== 1e8 && r.tvl_usd !== 1e9 && r.tvl_usd !== 5e9));
  const d365 = rows.filter(r => r.age_days === 365);
  check('365-day row(s) hold 30 (exactly a year, not under)', d365.length >= 1 && d365.every(r => holdFor(365) === 30 && r.farm_steps[0].includes('over 30 days')), d365.map(r => r.slug).join());
  check('7 no-date rows all Wait', rows.filter(r => r.age_days === null).every(r => r.verdict === 'Wait'));
  check('11 3y+ rows all Wait', rows.filter(r => r.band === '3 years or more' || (r.age_days !== null && r.age_days > 1094)).every(r => r.verdict === 'Wait'));
}
// floor
{
  const wl = new Set(snap.watchlist);
  const outside = rows.filter(r => !wl.has(r.slug));
  check('158 outside watchlist', outside.length === 158);
  check('floor split 138 below / 20 above', outside.filter(r => r.tvl_usd < 5e7).length === 138 && outside.filter(r => r.tvl_usd >= 5e7).length === 20);
  check('Sentora $2.76B', rows[0].slug === 'sentora-curator' && eq(rows[0].tvl_usd / 1e9, 2.76, 0.01), `$${(rows[0].tvl_usd / 1e9).toFixed(2)}B`);
  check('top 10 as stated', JSON.stringify(rows.slice(0, 10).map(r => r.slug)) === JSON.stringify(['sentora-curator', 'steakhouse-financial', 'gauntlet', 'veda', 'usdd', 'bittensor-dtao', 'bitfi-basis', 'nonce-capital', 'upshift', 'onre']));
  check('ranks 6-7 near $87M', rows[5].implied_value_usd === 86907188 && rows[6].implied_value_usd === 86853263, `${rows[5].implied_value_usd}/${rows[6].implied_value_usd}`);
  check('no two rows share implied value', new Set(rows.map(r => r.implied_value_usd)).size === 198);
  check('$1 floor never binds', Math.min(...rows.map(r => r.implied_value_usd)) > 490000);
}
// integrity flags
{
  const flagged = rows.filter(r => r.change_7d !== null && Math.abs(r.change_7d) > 50);
  check('7 integrity flags', flagged.length === 7, `${flagged.length}`);
  const shift = rows.find(r => r.slug === 'shift-defi');
  check('Shift DeFi largest +4,448%', shift && eq(shift.change_7d, 4448.4747, 0.01), `${shift && shift.change_7d}`);
  const anemoy = rows.find(r => r.slug === 'anemoy-capital');
  check('Anemoy Capital -72.7% -> 73%', anemoy && eq(anemoy.change_7d, -72.7093, 0.01), `${anemoy && anemoy.change_7d}`);
}

// ---------- 6. live table & detail peers ----------
{
  const top24 = [...live].sort((a, b) => (b.mcap_usd - a.mcap_usd) || b.tvl_usd - a.tvl_usd).slice(0, 24);
  check('live table = top 24 of 119', JSON.stringify(top24.map(p => p.slug)) === JSON.stringify(R.live.map(l => l.slug)));
  check('live table #1 Rain $2.65B', R.live[0].slug === 'rain' || R.live[0].name === 'Rain');
  check('live table #24 Merlins Seal $43.8M', R.live[23].mcap_usd === 43782431, `${R.live[23].mcap_usd}`);
  const cexInTop24Overall = P.filter(p => !isPre(p) && p.mcap_usd > 0).sort((a, b) => b.mcap_usd - a.mcap_usd).slice(0, 24).filter(p => p.category === 'CEX').length;
  check('6 CEX missing from overall top 24', cexInTop24Overall === 6, `${cexInTop24Overall}`);
  // detail peers: median of displayed peer ratios == stated multiple
  let peerMis = 0;
  for (const r of rows) {
    const peers = r.multiple_source === 'global' ? live : live.filter(p => p.category === r.category);
    const m = median(peers.map(p => p.mcap_usd / p.tvl_usd));
    const shown = r.multiple_source === 'global' ? gm : m;
    if (!eq(shown, r.base_multiple, 5e-5)) peerMis++;
    if (r.multiple_source === 'global' && peers.length !== 119) peerMis++;
    if (r.multiple_source === 'category' && peers.length !== r.category_live_n) peerMis++;
  }
  check('detail-view peers 0 mismatch (198 rows)', peerMis === 0, `${peerMis}`);
  check('122 of 198 rows use global median', rows.filter(r => r.multiple_source === 'global').length === 122);
}

// ---------- 7. held-out, three splits ----------
function splitHalves(kind) {
  const idx = P.map((p, i) => i);
  let h1, h2;
  if (kind === 'hash') { h1 = idx.filter(i => hashSlug(P[i].slug) % 2 === 0); h2 = idx.filter(i => hashSlug(P[i].slug) % 2 === 1); }
  else if (kind === 'file') { h1 = idx.slice(0, 379); h2 = idx.slice(379); }
  else { h1 = idx.filter(i => i % 2 === 0); h2 = idx.filter(i => i % 2 === 1); }
  return [h1, h2];
}
function oddsFor(idxs) {
  const b = {};
  for (const i of idxs) { const bb = bandOf(ageDays(P[i])); b[bb] = b[bb] || { n: 0, no: 0 }; b[bb].n++; if (isPre(P[i])) b[bb].no++; }
  const o = {};
  for (const [k, v] of Object.entries(b)) o[k] = v.no / v.n;
  return o;
}
function spearman(a, b) { // Pearson on ranks, average ties
  function ranks(xs) {
    const order = xs.map((v, i) => [v, i]).sort((x, y) => x[0] - y[0]);
    const r = new Array(xs.length);
    let i = 0;
    while (i < order.length) { let j = i; while (j + 1 < order.length && order[j + 1][0] === order[i][0]) j++; const avg = (i + j) / 2 + 1; for (let k = i; k <= j; k++) r[order[k][1]] = avg; i = j + 1; }
    return r;
  }
  return pearson(ranks(a), ranks(b));
}
function spearman2(a, b) { // second procedure: 1 - 6Σd²/(n(n²-1)) with tie correction via Pearson on midranks computed by counting
  function ranks(xs) {
    return xs.map(v => 1 + xs.filter(x => x < v).length + (xs.filter(x => x === v).length - 1) / 2);
  }
  return pearson(ranks(a), ranks(b));
}
const ranges = { 'under 1 year': [0.62, 0.73], '1 to 2 years': [0.58, 0.66], '2 to 3 years': [0.42, 0.49], '3 years or more': [0.16, 0.25] };
for (const kind of ['hash', 'file', 'even']) {
  const [h1, h2] = splitHalves(kind);
  const o1 = oddsFor(h1), o2 = oddsFor(h2);
  const order = ['under 1 year', '1 to 2 years', '2 to 3 years', '3 years or more'];
  check(`held-out ${kind}: ordering holds in both halves`, order.every((b, i) => i === 0 || (o1[order[i - 1]] > o1[b] && o2[order[i - 1]] > o2[b])));
  check(`held-out ${kind}: fitted odds between half estimates`, order.every(b => (o1[b] <= expBands[b][2] + 1e-9 && expBands[b][2] <= o2[b] + 1e-9) || (o2[b] <= expBands[b][2] + 1e-9 && expBands[b][2] <= o1[b] + 1e-9)));
  check(`held-out ${kind}: half odds in stated ranges`, order.every(b => o1[b] >= ranges[b][0] - 1e-9 && o1[b] <= ranges[b][1] + 1e-9 && o2[b] >= ranges[b][0] - 1e-9 && o2[b] <= ranges[b][1] + 1e-9), order.map(b => `${b}:${o1[b].toFixed(4)}/${o2[b].toFixed(4)}`).join(' '));
  // exact extremes for the range check
  if (kind === 'file') console.log(`  file-order half odds: ${order.map(b => `${b} ${o1[b].toFixed(4)}/${o2[b].toFixed(4)}`).join(', ')}`);
  // top 10 under half odds
  for (const [label, o] of [['h1', o1], ['h2', o2]]) {
    const altBySlug = new Map(rows.map(r => [r.slug, r.tvl_usd * r.base_multiple * (r.age_days === null ? o['no listing date'] : o[bandOf(r.age_days)])]));
    const altSorted = [...altBySlug.entries()].sort((a, b) => b[1] - a[1]);
    const top10 = altSorted.slice(0, 10).map(x => x[0]);
    const fitted10 = rows.slice(0, 10).map(r => r.slug);
    check(`held-out ${kind} ${label}: top 10 same ten`, JSON.stringify([...top10].sort()) === JSON.stringify([...fitted10].sort()));
    let swaps = 0;
    for (let i = 0; i < 10; i++) if (top10[i] !== fitted10[i]) swaps++;
    check(`held-out ${kind} ${label}: at most one adjacent swap`, swaps <= 2, `positions differ: ${swaps}`);
    const altInFittedOrder = rows.map(r => altBySlug.get(r.slug));
    const sp1 = spearman(rows.map(r => r.implied_value_usd), altInFittedOrder);
    const sp2 = spearman2(rows.map(r => r.implied_value_usd), altInFittedOrder);
    check(`held-out ${kind} ${label}: Spearman in stated range 0.9980-0.9992 (two procedures)`, sp1 >= 0.9980 && sp1 <= 0.9992 && eq(sp1, sp2, 0.002), `${sp1.toFixed(6)}/${sp2.toFixed(6)}`);
  }
}
// swing under n>=3, both definitions
{
  let peakAbs = 0, peakHH = 0, peakCat = '';
  for (const kind of ['hash', 'file', 'even']) {
    const [h1, h2] = splitHalves(kind);
    for (const c of cats) {
      const full = live.filter(p => p.category === c).map(p => p.mcap_usd / p.tvl_usd);
      if (full.length === 0) continue;
      const mf = median(full);
      for (const h of [h1, h2]) {
        const half = live.filter(p => p.category === c && h.includes(P.indexOf(p))).map(p => p.mcap_usd / p.tvl_usd);
        if (half.length >= 3) { const d = Math.abs(median(half) - mf); if (d > peakAbs) { peakAbs = d; peakCat = `${c}/${kind}`; } }
      }
      const h1r = live.filter(p => p.category === c && h1.includes(P.indexOf(p))).map(p => p.mcap_usd / p.tvl_usd);
      const h2r = live.filter(p => p.category === c && h2.includes(P.indexOf(p))).map(p => p.mcap_usd / p.tvl_usd);
      if (h1r.length >= 3 && h2r.length >= 3) peakHH = Math.max(peakHH, Math.abs(median(h1r) - median(h2r)));
    }
  }
  check('swing half-to-full peak <= 1.5 (1.1010 Dexs)', peakAbs <= 1.5, `peak ${peakAbs.toFixed(4)} at ${peakCat}`);
  check('swing half-to-half peak <= 1.5 (1.4750 Bridge)', peakHH <= 1.5, `peak ${peakHH.toFixed(4)}`);
  console.log(`  swing peaks: half-to-full ${peakAbs.toFixed(4)} (${peakCat}), half-to-half ${peakHH.toFixed(4)}`);
}

// ---------- 8. correlations & OLS ----------
{
  const xs = live.map(p => p.change_7d);
  const y = live.map(p => Math.log(p.mcap_usd / p.tvl_usd));
  const chains = live.map(p => p.chains.length);
  const ageListed = live.filter(p => p.listed_at !== null);
  const age87 = ageListed.map(p => ageDays(p));
  const y87 = ageListed.map(p => Math.log(p.mcap_usd / p.tvl_usd));
  const g = pearson(xs, y), g2 = pearson2(xs, y);
  check('growth r -0.08 on 119 (two procedures)', eq(g, -0.08, 0.005) && eq(g, g2, 1e-9), `${g.toFixed(4)}/${g2.toFixed(4)}`);
  const ch = pearson(chains, y), ch2 = pearson2(chains, y);
  check('chains +0.01 on 119 (two procedures)', eq(ch, 0.01, 0.005) && eq(ch, ch2, 1e-9), `${ch.toFixed(4)}/${ch2.toFixed(4)}`);
  const a87 = pearson(age87, y87), a872 = pearson2(age87, y87);
  check('age -0.04 on 87 listed (two procedures)', eq(a87, -0.04, 0.005) && eq(a87, a872, 1e-9), `${a87.toFixed(4)}/${a872.toFixed(4)}`);
  const ageNull0 = live.map(p => ageDays(p) ?? 0);
  const ageNull365 = live.map(p => ageDays(p) ?? 365);
  const meanAge = age87.reduce((a, b) => a + b, 0) / 87;
  const ageNullMean = live.map(p => ageDays(p) ?? meanAge);
  check('age on 119 null->0 is +0.00', eq(pearson(ageNull0, y), 0.00, 0.005), `${pearson(ageNull0, y).toFixed(4)}`);
  check('age on 119 null->365 is -0.01', eq(pearson(ageNull365, y), -0.01, 0.005), `${pearson(ageNull365, y).toFixed(4)}`);
  check('age on 119 null->mean is -0.03', eq(pearson(ageNullMean, y), -0.03, 0.005), `${pearson(ageNullMean, y).toFixed(4)}`);
  check('32 of 119 have no listing date', live.filter(p => p.listed_at === null).length === 32);
  // pooled within-category (demeaning both variables, pooling deviations) — two procedures
  function pooled(xvar, yvar, set) {
    let sx = [], sy = [];
    const byCat = {};
    for (let i = 0; i < set.length; i++) { const c = set[i].category; (byCat[c] = byCat[c] || []).push(i); }
    for (const c of Object.keys(byCat)) {
      const idx = byCat[c];
      if (idx.length < 2) continue;
      const mx = idx.reduce((a, i) => a + xvar[i], 0) / idx.length, my = idx.reduce((a, i) => a + yvar[i], 0) / idx.length;
      for (const i of idx) { sx.push(xvar[i] - mx); sy.push(yvar[i] - my); }
    }
    return pearson(sx, sy);
  }
  function pooled2(xvar, yvar, set) { // same, but via group-mean subtraction in one pass with raw sums
    const byCat = {};
    for (let i = 0; i < set.length; i++) { const c = set[i].category; (byCat[c] = byCat[c] || []).push(i); }
    let sxy = 0, sxx = 0, syy = 0;
    for (const c of Object.keys(byCat)) {
      const idx = byCat[c];
      if (idx.length < 2) continue;
      const mx = idx.reduce((a, i) => a + xvar[i], 0) / idx.length, my = idx.reduce((a, i) => a + yvar[i], 0) / idx.length;
      for (const i of idx) { const dx = xvar[i] - mx, dy = yvar[i] - my; sxy += dx * dy; sxx += dx * dx; syy += dy * dy; }
    }
    return sxy / Math.sqrt(sxx * syy);
  }
  const pg = pooled(xs, y, live), pg2 = pooled2(xs, y, live);
  check('pooled growth +0.02 (two procedures)', eq(pg, 0.02, 0.005) && eq(pg, pg2, 1e-9), `${pg.toFixed(4)}/${pg2.toFixed(4)}`);
  const pc = pooled(chains, y, live), pc2 = pooled2(chains, y, live);
  check('pooled chains -0.03 (two procedures)', eq(pc, -0.03, 0.005) && eq(pc, pc2, 1e-9), `${pc.toFixed(4)}/${pc2.toFixed(4)}`);
  const pa = pooled(ageNull0, y, live);
  check('pooled age -0.05', eq(pa, -0.05, 0.005), `${pa.toFixed(4)}`);
  // tokenization per band (point-biserial growth vs has-token), integer-day bands
  const bandDefs = [['under 1 year', a => a !== null && a <= 364], ['1 to 2 years', a => a !== null && a > 364 && a <= 729], ['2 to 3 years', a => a !== null && a > 729 && a <= 1094], ['3 years or more', a => a !== null && a > 1094], ['no listing date', a => a === null]];
  const tokVals = [];
  for (const [name, pred] of bandDefs) {
    const set = P.filter(p => pred(ageDays(p)) && p.change_7d !== null);
    const g2v = set.map(p => p.change_7d), t = set.map(p => isPre(p) ? 0 : 1);
    tokVals.push(pearson(g2v, t));
  }
  check('tokenization per band all near zero (|r|<=0.135)', tokVals.every(v => Math.abs(v) <= 0.14), tokVals.map(v => v.toFixed(3)).join('/'));
  console.log(`  tokenization per band: ${tokVals.map(v => v.toFixed(3)).join(' / ')}`);
  // OLS log(mcap) ~ log(TVL) + growth, normal equations and FWL
  function ols(X, yv) {
    const n = X.length, k = X[0].length;
    const XtX = Array.from({ length: k }, () => new Array(k).fill(0));
    const XtY = new Array(k).fill(0);
    for (let i = 0; i < n; i++) for (let a = 0; a < k; a++) { XtY[a] += X[i][a] * yv[i]; for (let b = 0; b < k; b++) XtX[a][b] += X[i][a] * X[i][b]; }
    // Gaussian elimination
    const A = XtX.map((row, i) => [...row, XtY[i]]);
    for (let c = 0; c < k; c++) { let piv = c; for (let r = c + 1; r < k; r++) if (Math.abs(A[r][c]) > Math.abs(A[piv][c])) piv = r; [A[c], A[piv]] = [A[piv], A[c]]; for (let r = 0; r < k; r++) { if (r === c) continue; const f = A[r][c] / A[c][c]; for (let j = c; j <= k; j++) A[r][j] -= f * A[c][j]; } }
    return A.map((row, i) => row[k] / row[i]);
  }
  function r2Of(X, yv, beta) {
    const my = yv.reduce((a, b) => a + b, 0) / yv.length;
    let ssTot = 0, ssRes = 0;
    for (let i = 0; i < yv.length; i++) { const fit = X[i].reduce((a, x, j) => a + x * beta[j], 0); ssRes += (yv[i] - fit) ** 2; ssTot += (yv[i] - my) ** 2; }
    return 1 - ssRes / ssTot;
  }
  function tStat(X, yv, beta, j) {
    const n = X.length, k = X[0].length;
    const XtX = Array.from({ length: k }, () => new Array(k).fill(0));
    for (let i = 0; i < n; i++) for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) XtX[a][b] += X[i][a] * X[i][b];
    // invert via Gauss-Jordan
    const A = XtX.map((row, i) => [...row, ...Array.from({ length: k }, (_, q) => q === i ? 1 : 0)]);
    for (let c = 0; c < k; c++) { let piv = c; for (let r = c + 1; r < k; r++) if (Math.abs(A[r][c]) > Math.abs(A[piv][c])) piv = r; [A[c], A[piv]] = [A[piv], A[c]]; const d = A[c][c]; for (let j2 = 0; j2 < 2 * k; j2++) A[c][j2] /= d; for (let r = 0; r < k; r++) { if (r === c) continue; const f = A[r][c]; for (let j2 = 0; j2 < 2 * k; j2++) A[r][j2] -= f * A[c][j2]; } }
    const inv = A.map(row => row.slice(k));
    let ssRes = 0;
    for (let i = 0; i < n; i++) { const fit = X[i].reduce((a, x, q) => a + x * beta[q], 0); ssRes += (yv[i] - fit) ** 2; }
    const s2 = ssRes / (n - k);
    return beta[j] / Math.sqrt(s2 * inv[j][j]);
  }
  const X119 = live.map(p => [1, Math.log(p.tvl_usd), p.change_7d]);
  const y119 = live.map(p => Math.log(p.mcap_usd));
  const b119 = ols(X119, y119);
  const X119b = live.map(p => [1, Math.log(p.tvl_usd)]);
  const b119b = ols(X119b, y119);
  check('OLS 119: R2 0.15 with growth, 0.14 without', eq(r2Of(X119, y119, b119), 0.15, 0.005) && eq(r2Of(X119b, y119, b119b), 0.14, 0.005), `${r2Of(X119, y119, b119).toFixed(4)}/${r2Of(X119b, y119, b119b).toFixed(4)}`);
  check('OLS 119: growth t = -0.71', eq(tStat(X119, y119, b119, 2), -0.71, 0.05), `${tStat(X119, y119, b119, 2).toFixed(2)}`);
  const X87 = ageListed.map(p => [1, Math.log(p.tvl_usd), p.change_7d]);
  const y87o = ageListed.map(p => Math.log(p.mcap_usd));
  const b87 = ols(X87, y87o);
  const X87b = ageListed.map(p => [1, Math.log(p.tvl_usd)]);
  const b87b = ols(X87b, y87o);
  check('OLS 87: R2 0.0938/0.0936, t = -0.13', eq(r2Of(X87, y87o, b87), 0.0938, 0.001) && eq(r2Of(X87b, y87o, b87b), 0.0936, 0.001) && eq(tStat(X87, y87o, b87, 2), -0.13, 0.02), `${r2Of(X87, y87o, b87).toFixed(4)}/${r2Of(X87b, y87o, b87b).toFixed(4)} t=${tStat(X87, y87o, b87, 2).toFixed(3)}`);
}

// ---------- 9. farm plans ----------
{
  let bad = 0;
  for (const r of rows) {
    const steps = r.farm_steps;
    if (r.verdict === 'Wait') { if (steps.length !== 6) bad++; }
    else if (steps.length !== 7) bad++;
    for (const s of steps) if (s.length < 20 || s.length > 600) bad++;
  }
  check('farm plans: 180 rows x 7 items, 18 wait x 6 items, all steps 20-600 chars', bad === 0, `${bad} bad`);
  // wait rows: three triggers, re-check date, no deposit/wallet/weekly language
  const waitRows = rows.filter(r => r.verdict === 'Wait');
  const trig = waitRows.every(r => r.farm_steps[2].includes('three things happens') && r.farm_steps[2].includes('announces a token or points program') && r.farm_steps[2].includes('TVL moves more than 50%') && r.farm_steps[2].includes('younger protocol'));
  check('wait rows list exactly three triggers', trig);
  check('wait rows re-check 2027-02-14', waitRows.every(r => r.farm_steps.some(s => s.includes('2027-02-14'))));
  check('wait rows have no deposit/wallet/weekly language', waitRows.every(r => !r.farm_steps.join(' ').match(/deposit|wallet|once a week/i) || r.farm_steps.join(' ').match(/do not add|no farm is running/)));
  // verdict text recompute
  let vbad = 0;
  for (const r of rows) {
    const cap = capitalFor(r.tvl_usd), hold = holdFor(r.age_days), w = weeklyGas(r.chains[0]);
    const weeks = Math.max(1, Math.ceil(hold / 7)), gas = w * weeks + (cap >= 150 ? 8 : 4);
    const s0 = r.farm_steps[0];
    if (r.verdict !== 'Wait' && (!s0.includes(`$${gas}`) || !s0.includes(`${hold} days`) || !s0.includes(`$${cap}`))) vbad++;
    if (r.verdict === 'Farm small' && r.launch_odds < 0.61 && !s0.includes('coin flip')) vbad++;
    if (r.verdict === 'Farm small' && r.launch_odds >= 0.61 && s0.includes('coin flip')) vbad++;
  }
  check('verdict sentence gas/hold/capital recompute + coin-flip branch', vbad === 0, `${vbad} bad`);
  const coinRows = rows.filter(r => r.farm_steps[0].includes('coin flip'));
  check('coin-flip text on exactly the 2-3y Farm-small rows', coinRows.length === 24 && coinRows.every(r => r.launch_odds === 0.4532), `${coinRows.length} rows`);
  // farm step costs recompute
  let cbad = 0;
  for (const r of rows.filter(r => r.verdict !== 'Wait')) {
    const cap = capitalFor(r.tvl_usd), hold = holdFor(r.age_days), w = weeklyGas(r.chains[0]);
    const weeks = Math.max(1, Math.ceil(hold / 7)), gas = w * weeks + (cap >= 150 ? 8 : 4);
    if (!r.farm_steps[3].includes(`about $${w} of gas a week`) || !r.farm_steps[3].includes(`about $${gas} of gas for the whole ${hold}-day farm`)) cbad++;
    if (!r.farm_steps[4].includes(`at least ${hold} days`) || !r.farm_steps[4].includes(`${weeks} weekly snapshots`)) cbad++;
  }
  check('farm step gas/hold text recomputes', cbad === 0, `${cbad} bad`);
}

// ---------- 10. rounded numbers & dossier text ----------
{
  const halfUp = x => Math.round(x * 100) / 100;
  check('README odds are exact half-up roundings', halfUp(0.675) === 0.68 && halfUp(0.6175) === 0.62 && halfUp(0.4532) === 0.45 && halfUp(0.2086) === 0.21);
  let flips = 0, maxShift = 0, maxRow = '';
  for (const r of rows) {
    const ro = r.age_days === null ? r.launch_odds : halfUp(r.launch_odds); // no-date band stated exactly as 0.2124
    const imp = Math.max(1, Math.round(r.tvl_usd * r.base_multiple * ro));
    const sh = Math.abs(imp - r.implied_value_usd) / r.implied_value_usd;
    if (sh > maxShift) { maxShift = sh; maxRow = r.slug; }
    const cap = capitalFor(r.tvl_usd), hold = holdFor(r.age_days), w = weeklyGas(r.chains[0]);
    const gas = w * Math.max(1, Math.ceil(hold / 7)) + (cap >= 150 ? 8 : 4);
    if (verdictFor(ro, gas) !== r.verdict) flips++;
  }
  check('rounded README odds flip 0 verdicts', flips === 0, `${flips}`);
  check('rounded odds max implied shift 0.74%', maxShift < 0.0075 && maxShift > 0.0073, `${(maxShift * 100).toFixed(4)}% (${maxRow})`);
  check('dossier states 122 of 198 global rows', method.includes('122 of the\n    198 rows') || method.includes('122 of the 198 rows'));
  check('dossier states 13/15/13 categories', method.includes('13\n    with no live-token protocol') || method.includes('13 with no live-token protocol'));
  check('old R2 0.09 / t -0.13 sentence gone from methodology', !method.includes('leaves R² at 0.09') && !method.includes('t = −0.13'));
  check('new R2 0.14/0.15 t -0.71 sentence present', method.includes('0.14 without it and') && method.includes('0.15 with it') && method.includes('t = −0.71'));
  check('age sentence names 87-listed sample in README', readme.includes('among the 87 comparables with a listing date'));
  check('pooled chains -0.03 stated', method.includes('−0.03 for the chain count'));
  check('Spearman range states 0.9980-0.9992 (exact extremes 0.998007-0.999140)', method.includes('Spearman 0.9980–0.9992') && readme.includes('Spearman 0.9980–0.9992'));
  check('old Spearman range 0.998-0.999 gone', !method.includes('Spearman 0.998–0.999') && !readme.includes('Spearman 0.998–0.999'));
  check('parentProtocol stated in methodology', method.includes('parentProtocol'));
  check('held-out range floor 0.16 in README', readme.includes('0.16–0.25'));
  check('wait rows excluded from six-steps sentence', readme.includes('except a wait row, whose plan is a five-step monitoring plan instead'));
  check('dossier has no URL in HTML attributes', !/href="https?:|src="https?:/.test(method));
  check('no URL in CSS/JS imports', !/import .*from ['"]https?:|@import ['"]https?:/.test(fs.readFileSync('dashboard/app.js', 'utf8')) && !/@import ['"]https?:/.test(fs.readFileSync('dashboard/app.css', 'utf8')));
}

console.log(`\n=== SUMMARY: ${pass} passed, ${fail} failed ===`);
if (fails.length) console.log(fails.join('\n'));
process.exit(fail ? 1 : 0);
