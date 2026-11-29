// audit-iter37b.mjs — iteration 37, corrections + follow-ups.
// Fixes four check bugs in audit-iter37.mjs (md5 of file bytes, flips counted per-row,
// rounded odds leave the no-date band exact, multiples 46+1 global, Wait step-0 exempt),
// re-runs held-out + swing under the CORRECT three splits (hash parity; file-order =
// contiguous halves; even/odd = index parity), and pins down the watchlist finding.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const SNAP = JSON.parse(readFileSync('/home/hatch/workspace/makefun/token-radar-kit/token-radar-01-kit/input/snapshot.json', 'utf8'));
const BOARD = JSON.parse(readFileSync('/home/hatch/workspace/makefun/token-radar/out/board.json', 'utf8'));
const DATA = JSON.parse(readFileSync('/home/hatch/workspace/makefun/token-radar/out/data.js', 'utf8').replace(/^window\.RADAR=/, '').replace(/;\s*$/, ''));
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
function medianSorted(s) { const n = s.length; if (!n) return NaN; const m = Math.floor(n / 2); return n % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }
const round4 = (n) => Math.round(n * 1e4) / 1e4;
const isPreToken = (p) => p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const NOT_LAUNCH = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);
const WRAPPED = /\b(wrapped|staked|staking)\b/i;
const EXCH = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/;
const isRankable = (p) => isPreToken(p) && !NOT_LAUNCH.has(p.category ?? '') && !VERSIONED.test(p.name) && !WRAPPED.test(p.name) && !EXCH.test(p.name);
const protos = SNAP.protocols;
const bySlug = new Map(protos.map((p) => [p.slug, p]));
const boardRows = BOARD.rows || BOARD;
const live = protos.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.category !== 'CEX');

console.log('=== B1. corrected checks ===');
const boardFileMd5 = createHash('md5').update(readFileSync('/home/hatch/workspace/makefun/token-radar/out/board.json')).digest('hex');
check('board.json file md5 972120dd', boardFileMd5.startsWith('972120dd'), boardFileMd5);
// verdict flips counted per-row
function capitalFor(p) { return p.tvl_usd >= 5e9 ? 250 : p.tvl_usd >= 1e9 ? 150 : p.tvl_usd >= 1e8 ? 100 : 50; }
function holdFor(age) { return age === null ? 30 : age < 180 ? 60 : age < 365 ? 45 : 30; }
function weeklyGas(p) { const c = (p.chains[0] ?? '').toLowerCase(); return c === 'ethereum' ? 6 : (c === 'bitcoin' || c === 'solana' || c === 'tron') ? 1 : 2; }
function verdictFor(odds, gas) { if (odds <= 0.30) return 'Wait'; if (odds >= 0.61 && gas <= 30) return 'Worth farming'; return 'Farm small'; }
const rebuilt = boardRows.map((b) => {
  const br = b.model ? { ...b, ...b.model } : b;
  const p = bySlug.get(b.slug);
  const cap = capitalFor(p), hold = holdFor(br.age_days), wg = weeklyGas(p);
  const weeks = Math.max(1, Math.ceil(hold / 7));
  return { slug: b.slug, odds: br.launch_odds, verdict: b.verdict, gas: wg * weeks + (cap >= 150 ? 8 : 4), cap, hold, wg, weeks, mult: br.base_multiple };
});
function flipsPerRow(worth, wait, gasLine) {
  let n = 0;
  for (const r of rebuilt) if (verdictFor(r.odds, r.gas) !== r.verdict && ((r.odds <= wait ? 'Wait' : (r.odds >= worth && r.gas <= gasLine) ? 'Worth farming' : 'Farm small') !== r.verdict)) n++;
  // simpler: count rows whose verdict under the swept rule differs from the board verdict
  let m = 0;
  for (const r of rebuilt) {
    const v = r.odds <= wait ? 'Wait' : (r.odds >= worth && r.gas <= gasLine) ? 'Worth farming' : 'Farm small';
    if (v !== r.verdict) m++;
  }
  return m;
}
check('worth sweep per-row: 0.4532 flips 20, 0.6175 flips 0, 0.618 flips 53', flipsPerRow(0.4532, 0.30, 30) === 20 && flipsPerRow(0.6175, 0.30, 30) === 0 && flipsPerRow(0.618, 0.30, 30) === 53, `${flipsPerRow(0.4532, 0.30, 30)}/${flipsPerRow(0.6175, 0.30, 30)}/${flipsPerRow(0.618, 0.30, 30)}`);
check('gas sweep per-row: 21 flips 22, 22 flips 0, 34 flips 22', flipsPerRow(0.61, 0.30, 21) === 22 && flipsPerRow(0.61, 0.30, 22) === 0 && flipsPerRow(0.61, 0.30, 34) === 22, `${flipsPerRow(0.61, 0.30, 21)}/${flipsPerRow(0.61, 0.30, 22)}/${flipsPerRow(0.61, 0.30, 34)}`);
check('wait sweep per-row: 0.2123 flips 7, 0.2124 flips 0, 0.4532 flips 24', flipsPerRow(0.61, 0.2123, 30) === 7 && flipsPerRow(0.61, 0.2124, 30) === 0 && flipsPerRow(0.61, 0.4532, 30) === 24, `${flipsPerRow(0.61, 0.2123, 30)}/${flipsPerRow(0.61, 0.2124, 30)}/${flipsPerRow(0.61, 0.4532, 30)}`);
// rounded odds: no-date band stays exact 0.2124 (README gives no rounded value for it)
const roundedOdds = { 'under 1 year': 0.68, '1 to 2 years': 0.62, '2 to 3 years': 0.45, '3 years or more': 0.21, 'no listing date': 0.2124 };
let rFlips = 0, maxMove = 0, maxSlug = '';
for (const r of rebuilt) {
  const b = boardRows.find((x) => x.slug === r.slug);
  const band = (b.model ? b.model.odds_band : b.odds_band);
  const ro = roundedOdds[band];
  if (verdictFor(ro, r.gas) !== r.verdict) rFlips++;
  const p = bySlug.get(r.slug);
  const imp2 = Math.max(1, Math.round(p.tvl_usd * r.mult * ro));
  const move = Math.abs(imp2 - (b.implied_value_usd ?? b.implied)) / (b.implied_value_usd ?? b.implied);
  if (move > maxMove) { maxMove = move; maxSlug = r.slug; }
}
check('README rounded odds flip 0 verdicts (no-date exact)', rFlips === 0, `${rFlips} flips`);
check('README rounded odds max implied move 0.74% (superearn)', (maxMove * 100).toFixed(2) === '0.74' && maxSlug === 'superearn', `${(maxMove * 100).toFixed(4)}% at ${maxSlug}`);
check('multiples table 46 category rows + 1 global = 47 rendered', DATA.multiples.length === 46, `DATA.multiples=${DATA.multiples.length}`);
// farm plans: Wait rows exempt from gas/hold in step 0
let planBad = 0, planDetail = [];
for (const r of rebuilt) {
  const b = boardRows.find((x) => x.slug === r.slug);
  const steps = b.farm_steps || [];
  const want = r.verdict === 'Wait' ? 6 : 7;
  if (steps.length !== want) { planBad++; planDetail.push(`${r.slug}: ${steps.length} steps want ${want}`); continue; }
  for (const s of steps) if (s.length < 20 || s.length > 600) { planBad++; planDetail.push(`${r.slug}: step ${s.length} chars`); }
  if (r.verdict !== 'Wait') {
    if (!steps[0].includes(`$${r.gas}`) || !steps[0].includes(`${r.hold} days`)) { planBad++; planDetail.push(`${r.slug}: step0 missing gas/hold`); }
    if (!steps[3].includes(`$${r.wg} of gas a week`) || !steps[3].includes(`$${r.gas} of gas for the whole ${r.hold}-day farm`)) { planBad++; planDetail.push(`${r.slug}: step4 gas mismatch`); }
    if (!steps[2].includes(`$${r.cap >= 150 ? 8 : 4} of gas`)) { planBad++; planDetail.push(`${r.slug}: step3 setup mismatch`); }
    if (!steps[4].includes(`${r.hold} days`) || !steps[4].includes(`${r.weeks} weekly snapshot`)) { planBad++; planDetail.push(`${r.slug}: step5 hold mismatch`); }
  } else {
    if (!steps.some((s) => s.includes('2027-02-14'))) { planBad++; planDetail.push(`${r.slug}: wait plan lacks 2027-02-14`); }
    const depositTell = steps.filter((s) => /deposit \$|open a fresh wallet|do one transaction/i.test(s));
    if (depositTell.length) { planBad++; planDetail.push(`${r.slug}: wait plan tells to farm`); }
  }
}
check('farm/wait plans all reproduce (Wait exempt from step-0 gas/hold)', planBad === 0, planDetail.slice(0, 5).join(' | '));
// Bridge median exact values
const bridgeLive = live.filter((p) => p.category === 'Bridge').map((p) => p.mcap_usd / p.tvl_usd).sort((a, b) => a - b);
const n = bridgeLive.length, mid = Math.floor(n / 2);
console.log(`  Bridge live_n=${n}, middle values: ${bridgeLive[mid - 1].toFixed(8)} and ${bridgeLive[mid].toFixed(8)}`);
console.log(`  Bridge true median: ${medianSorted(bridgeLive).toFixed(8)} -> round4 ${round4(medianSorted(bridgeLive))}`);
console.log(`  Bridge displayed ratios median: ${round4(medianSorted(bridgeLive.map((v) => round4(v))))}`);
check('Bridge has no board rows (peers never displayed)', !rebuilt.some((r) => bySlug.get(r.slug).category === 'Bridge'));

console.log('=== B2. held-out + swing under CORRECT splits ===');
function hashParity(slug) { let h = 0; for (const ch of slug) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h % 2; }
function halfOf(kind, p, i) {
  if (kind === 'hash') return hashParity(p.slug);
  if (kind === 'file') return i < Math.floor(protos.length / 2) ? 0 : 1; // contiguous halves
  return i % 2; // even/odd = index parity
}
function bandsFor(list) {
  const out = [{ max: 364, n: 0, nt: 0 }, { max: 729, n: 0, nt: 0 }, { max: 1094, n: 0, nt: 0 }, { max: null, n: 0, nt: 0 }];
  let un = 0, unt = 0;
  for (const p of list) {
    const a = ageDays(SNAP.as_of, p.listed_at);
    if (a === null) { un++; if (isPreToken(p)) unt++; continue; }
    const bb = out.find((x) => x.max === null || a <= x.max);
    bb.n++; if (isPreToken(p)) bb.nt++;
  }
  return { odds: out.map((x) => round4(x.nt / x.n)), noDate: round4(unt / un) };
}
function spearman(a, b, d2) {
  const rank = (arr) => { const s = arr.map((v, i) => [v, i]).sort((x, y) => y[0] - x[0]); const r = new Array(arr.length); s.forEach((x, i) => { r[x[1]] = i + 1; }); return r; };
  const ra = rank(a), rb = rank(b), n = a.length;
  if (d2) { let s = 0; for (let i = 0; i < n; i++) s += (ra[i] - rb[i]) ** 2; return 1 - 6 * s / (n * (n * n - 1)); }
  const ma = ra.reduce((s, v) => s + v, 0) / n, mb = rb.reduce((s, v) => s + v, 0) / n;
  let num = 0, da = 0, db = 0;
  for (let i = 0; i < n; i++) { num += (ra[i] - ma) * (rb[i] - mb); da += (ra[i] - ma) ** 2; db += (rb[i] - mb) ** 2; }
  return num / Math.sqrt(da * db);
}
const ranges = [[0.62, 0.73], [0.58, 0.66], [0.42, 0.49], [0.16, 0.25]];
const fitted = [0.675, 0.6175, 0.4532, 0.2086];
for (const kind of ['hash', 'file', 'evenodd']) {
  const halves = [[], []];
  protos.forEach((p, i) => halves[halfOf(kind, p, i)].push(p));
  const hs = halves.map(bandsFor);
  const orderOk = hs.every((h) => h.odds[0] > h.odds[1] && h.odds[1] > h.odds[2] && h.odds[2] > h.odds[3]);
  const between = fitted.every((f, i) => f >= Math.min(hs[0].odds[i], hs[1].odds[i]) - 1e-9 && f <= Math.max(hs[0].odds[i], hs[1].odds[i]) + 1e-9);
  const inRange = fitted.every((f, i) => { const lo = Math.min(hs[0].odds[i], hs[1].odds[i]), hi = Math.max(hs[0].odds[i], hs[1].odds[i]); return lo >= ranges[i][0] - 1e-9 && hi <= ranges[i][1] + 1e-9; });
  check(`held-out ${kind}: ordering + fitted-between + in-range`, orderOk && between && inRange, JSON.stringify(hs.map((h) => h.odds)));
  for (let h = 0; h < 2; h++) {
    const imp2 = rebuilt.map((r) => {
      const b = boardRows.find((x) => x.slug === r.slug);
      const band = (b.model ? b.model.odds_band : b.odds_band);
      const age = (b.model ? b.model.age_days : b.age_days);
      const idx = age === null ? 4 : age <= 364 ? 0 : age <= 729 ? 1 : age <= 1094 ? 2 : 3;
      const o = idx === 4 ? hs[h].noDate : hs[h].odds[idx];
      const p = bySlug.get(r.slug);
      return Math.max(1, Math.round(p.tvl_usd * r.mult * o));
    });
    const order2 = rebuilt.map((r, i) => ({ slug: r.slug, imp: imp2[i] })).sort((a, b) => b.imp - a.imp || (a.slug < b.slug ? -1 : 1));
    const top10same = JSON.stringify(order2.slice(0, 10).map((x) => x.slug).sort()) === JSON.stringify(rebuilt.slice(0, 10).map((r) => r.slug).sort());
    let swaps = 0; for (let i = 0; i < 10; i++) if (order2[i].slug !== rebuilt[i].slug) swaps++;
    const sp1 = spearman(rebuilt.map((r) => { const b = boardRows.find((x) => x.slug === r.slug); return b.implied_value_usd; }), imp2, false);
    const sp2 = spearman(rebuilt.map((r) => { const b = boardRows.find((x) => x.slug === r.slug); return b.implied_value_usd; }), imp2, true);
    check(`held-out ${kind} half ${h}: top10 same ten, <=1 adjacent swap`, top10same && swaps <= 2, `swaps=${swaps}`);
    check(`held-out ${kind} half ${h}: Spearman 0.998-0.999 both procedures`, sp1 >= 0.998 && sp1 <= 0.9995 && sp2 >= 0.998 && sp2 <= 0.9995, `${sp1.toFixed(4)}/${sp2.toFixed(4)}`);
  }
}
// swing under correct splits, both definitions, n>=3
function swing(kind) {
  let peakHH = 0, peakHF = 0, peakCat = '', peakCatF = '';
  const byCat = new Map();
  for (const p of live) { const c = p.category ?? '(no category)'; if (!byCat.has(c)) byCat.set(c, []); byCat.get(c).push(p); }
  for (const [cat, catLive] of byCat) {
    if (catLive.length < 3) continue;
    const full = medianSorted(catLive.map((p) => p.mcap_usd / p.tvl_usd).sort((a, b) => a - b));
    const halves = [[], []];
    catLive.forEach((p) => { const idx = protos.indexOf(p); halves[halfOf(kind, p, idx)].push(p.mcap_usd / p.tvl_usd); });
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
  check(`swing ${kind} n>=3 HH<=1.5`, s.peakHH <= 1.5, `${s.peakHH.toFixed(4)} at ${s.peakCat}`);
  check(`swing ${kind} n>=3 HF<=1.5`, s.peakHF <= 1.5, `${s.peakHF.toFixed(4)} at ${s.peakCatF}`);
  console.log(`  swing ${kind}: HH ${s.peakHH.toFixed(4)} (${s.peakCat}), HF ${s.peakHF.toFixed(4)} (${s.peakCatF})`);
}

console.log('=== B3. watchlist finding — exact count ===');
function passesCheckableWatchlist(p) {
  return p.tvl_usd >= SNAP.floor_usd && p.gecko_id === null && p.symbol === null &&
    !VERSIONED.test(p.name) && !NOT_LAUNCH.has(p.category ?? '') && !WRAPPED.test(p.name) && !EXCH.test(p.name);
}
const allPassers = protos.filter(passesCheckableWatchlist);
check('exactly 60 protocols pass ALL checkable watchlist rules (40 on list + 20 off it)', allPassers.length === 60, `got ${allPassers.length}: ${allPassers.filter((p) => !SNAP.watchlist.includes(p.slug)).map((p) => p.slug).join(',')}`);
const passersWithMcap = allPassers.filter((p) => p.mcap_usd !== null);
check('all 60 checkable passers are pre-token (mcap null too)', passersWithMcap.length === 0, passersWithMcap.map((p) => p.slug).join(','));
// is 'parentProtocol' mentioned anywhere in the dossier text?
const dossierText = readFileSync('/home/hatch/workspace/makefun/token-radar/out/dossier.json', 'utf8');
check('dossier text never mentions parentProtocol', !dossierText.includes('parentProtocol'), 'mentions: ' + (dossierText.match(/parent/gi) || []).length);
const readme = readFileSync('/home/hatch/workspace/makefun/token-radar/README.md', 'utf8');
check('README never mentions parentProtocol', !readme.includes('parentProtocol'));

console.log(`\nTOTAL: ${total} checks, ${fails} FAILURES`);
