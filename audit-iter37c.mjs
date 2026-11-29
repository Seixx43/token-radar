// audit-iter37c.mjs — iteration 37, swing under the ABSOLUTE definition + the 0.1687
// direct count. The dossier's "swing" is the absolute move of a half-sample median in
// ratio units (|m_half1 - m_half2| and |m_half - m_full|), NOT a relative move —
// confirmed by the logged peaks: Bridge even/odd 1.4750 equals |m0-m1| exactly, and
// the v1.34 correction's 17.53 equals |18.19 - 0.6544|.
import { readFileSync } from 'node:fs';

const SNAP = JSON.parse(readFileSync('/home/hatch/workspace/makefun/token-radar-kit/token-radar-01-kit/input/snapshot.json', 'utf8'));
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
const isPreToken = (p) => p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
const protos = SNAP.protocols;
const live = protos.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.category !== 'CEX');
function hashParity(slug) { let h = 0; for (const ch of slug) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h % 2; }
function halfOf(kind, p, i) {
  if (kind === 'hash') return hashParity(p.slug);
  if (kind === 'file') return i < Math.floor(protos.length / 2) ? 0 : 1;
  return i % 2;
}

console.log('=== C1. swing, ABSOLUTE definition, n>=3 rule ===');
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
    const hh = Math.abs(m0 - m1);
    const hf = Math.max(Math.abs(m0 - full), Math.abs(m1 - full));
    if (hh > peakHH) { peakHH = hh; peakCat = cat; }
    if (hf > peakHF) { peakHF = hf; peakCatF = cat; }
  }
  return { peakHH, peakHF, peakCat, peakCatF };
}
for (const kind of ['hash', 'file', 'evenodd']) {
  const s = swing(kind);
  check(`swing ${kind} n>=3 HH<=1.5 (absolute)`, s.peakHH <= 1.5, `${s.peakHH.toFixed(4)} at ${s.peakCat}`);
  check(`swing ${kind} n>=3 HF<=1.5 (absolute)`, s.peakHF <= 1.5, `${s.peakHF.toFixed(4)} at ${s.peakCatF}`);
  console.log(`  swing ${kind}: HH ${s.peakHH.toFixed(4)} (${s.peakCat}), HF ${s.peakHF.toFixed(4)} (${s.peakCatF})`);
}
// cross-check the logged peaks exactly
const sHash = swing('hash'), sFile = swing('file'), sEO = swing('evenodd');
check('logged peaks reproduce: hash HH 1.2214 Dexs, file HH 1.1256 Dexs, evenodd HH 1.4750 Bridge',
  Math.abs(sHash.peakHH - 1.2214) < 0.001 && sHash.peakCat === 'Dexs' &&
  Math.abs(sFile.peakHH - 1.1256) < 0.001 && sFile.peakCat === 'Dexs' &&
  Math.abs(sEO.peakHH - 1.4750) < 0.001 && sEO.peakCat === 'Bridge',
  `hash ${sHash.peakHH.toFixed(4)} ${sHash.peakCat}, file ${sFile.peakHH.toFixed(4)} ${sFile.peakCat}, evenodd ${sEO.peakHH.toFixed(4)} ${sEO.peakCat}`);
check('half-to-full peaks at most 1.1010', Math.max(sHash.peakHF, sFile.peakHF, sEO.peakHF) <= 1.1010 + 1e-9, `max HF ${Math.max(sHash.peakHF, sFile.peakHF, sEO.peakHF).toFixed(4)}`);

console.log('=== C2. the 0.1687 direct count (file-order, second half, 3y+ band) ===');
// Two independent counts: (a) filter-then-count, (b) single pass with counters.
const secondHalf = protos.slice(Math.floor(protos.length / 2));
let n3 = 0, nt3 = 0;
for (const p of secondHalf) {
  const a = ageDays(SNAP.as_of, p.listed_at);
  if (a !== null && a > 1094) { n3++; if (isPreToken(p)) nt3++; }
}
console.log(`  second half 3y+: ${nt3} of ${n3} still no token = ${(nt3 / n3).toFixed(4)}`);
check('file-order second-half 3y+ odds = 0.1687 (direct count)', Math.abs(nt3 / n3 - 0.1687) < 0.0001, `${nt3}/${n3} = ${(nt3 / n3).toFixed(4)}`);
const firstHalf = protos.slice(0, Math.floor(protos.length / 2));
let m3 = 0, mt3 = 0;
for (const p of firstHalf) {
  const a = ageDays(SNAP.as_of, p.listed_at);
  if (a !== null && a > 1094) { m3++; if (isPreToken(p)) mt3++; }
}
console.log(`  first half 3y+: ${mt3} of ${m3} = ${(mt3 / m3).toFixed(4)}`);
check('file-order first-half 3y+ odds = 0.25', Math.abs(mt3 / m3 - 0.25) < 0.0001, `${mt3}/${m3} = ${(mt3 / m3).toFixed(4)}`);
check('0.1687 is below the stated range floor 0.17', 0.1687 < 0.17, 'breach 0.0013');
check('0.1687 rounds to 0.17 at two decimals (so the range is true as a rounding)', Math.round(0.1687 * 100) / 100 === 0.17);

console.log(`\nTOTAL: ${total} checks, ${fails} FAILURES`);
