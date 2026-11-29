// Iteration 38b — held-out variant re-audit on the model's OWN comparables (119).
// Replicates the audit-model.mjs design exactly (seeds 7/42, same LCG shuffle, radar-2
// with fixed term, OLS with category dummies) but with my own implementation throughout:
// my own shuffle, my own median (true AND upper), my own OLS solver. Also probes seeds 1/123.
import { readFileSync } from "node:fs";

const SNAP = JSON.parse(readFileSync("/home/hatch/workspace/makefun/token-radar-kit/token-radar-01-kit/input/snapshot.json", "utf8"));
const DAY = 86400000;
function ageDays(p) {
  if (!p.listed_at) return null;
  return Math.max(0, Math.floor((Date.parse(SNAP.as_of + "T00:00:00Z") - Date.parse(p.listed_at + "T00:00:00Z")) / DAY));
}
const live119 = SNAP.protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.category !== "CEX");
const live128 = SNAP.protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0);
console.log("live sets:", live119.length, "vs", live128.length);

function pearson(xs, ys) {
  const n = xs.length, mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; syy += (ys[i] - my) ** 2; }
  return sxy / Math.sqrt(sxx * syy);
}
function ranksAvg(arr) {
  const idx = arr.map((_, i) => i).sort((i, j) => arr[i] - arr[j]);
  const r = new Array(arr.length);
  let i = 0;
  while (i < idx.length) {
    let j = i;
    while (j + 1 < idx.length && arr[idx[j + 1]] === arr[idx[i]]) j++;
    const avg = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) r[idx[k]] = avg;
    i = j + 1;
  }
  return r;
}
const spearman = (a, b) => pearson(ranksAvg(a), ranksAvg(b));
const medTrue = (a) => { const s = [...a].sort((x, y) => x - y), n = s.length, m = Math.floor(n / 2); return n % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const medUpper = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// LCG shuffle, same constants as the original design
function shuffleIdx(n, seed) {
  const r = [...Array(n).keys()];
  let s = seed;
  for (let i = n - 1; i > 0; i--) { s = (s * 1103515245 + 12345) % 2147483648; const j = s % (i + 1); [r[i], r[j]] = [r[j], r[i]]; }
  return r;
}
// OLS via my own normal-equations solver (fresh code, same features as the original design)
function fitOLS(train) {
  const cats = [...new Set(train.map((p) => p.category ?? "(none)"))];
  const feats = (p) => {
    const row = [1];
    for (const c of cats.slice(1)) row.push(p.category === c ? 1 : 0);
    row.push(clamp(p.change_7d ?? 0, -60, 120) / 100);
    row.push(Math.log(1 + (ageDays(p) ?? 365)) / Math.log(1096));
    row.push(Math.min((p.chains?.length ?? 1) - 1, 4) / 4);
    return row;
  };
  const X = train.map(feats), Y = train.map((p) => Math.log(p.mcap_usd / p.tvl_usd));
  const k = X[0].length;
  const A = Array.from({ length: k }, () => new Array(k).fill(0));
  const b = new Array(k).fill(0);
  for (let i = 0; i < train.length; i++) for (let r = 0; r < k; r++) { b[r] += X[i][r] * Y[i]; for (let c = 0; c < k; c++) A[r][c] += X[i][r] * X[i][c]; }
  for (let c = 0; c < k; c++) A[c][c] += 1e-6;
  for (let i = 0; i < k; i++) {
    let piv = i;
    for (let r = i + 1; r < k; r++) if (Math.abs(A[r][i]) > Math.abs(A[piv][i])) piv = r;
    [A[i], A[piv]] = [A[piv], A[i]]; [b[i], b[piv]] = [b[piv], b[i]];
    for (let r = i + 1; r < k; r++) { const f = A[r][i] / A[i][i]; for (let c = i; c < k; c++) A[r][c] -= f * A[i][c]; b[r] -= f * b[i]; }
  }
  const beta = new Array(k).fill(0);
  for (let i = k - 1; i >= 0; i--) { let s = b[i]; for (let c = i + 1; c < k; c++) s -= A[i][c] * beta[c]; beta[i] = s / A[i][i]; }
  return { cats, beta, feats };
}
function radar2(p, trainCats, globalMed, medFn) {
  const arr = trainCats.get(p.category);
  const mult = arr && arr.length >= 5 ? clamp(medFn(arr), 0.03, 1.0) : globalMed;
  const growth = 1 + (clamp(p.change_7d ?? 0, -60, 120) / 100) * 0.5;
  const age = ageDays(p) ?? 365;
  const maturity = 0.6 + (Math.min(age, 1095) / 1095) * 0.4;
  const chain = 1 + 0.03 * Math.min(Math.max((p.chains?.length ?? 1) - 1, 0), 4);
  return p.tvl_usd * mult * growth * maturity * chain;
}
function runSet(live, label, medFn, medLabel, seeds) {
  console.log(`\n--- ${label} (median: ${medLabel}) ---`);
  const results = [];
  for (const seed of seeds) {
    const idx = shuffleIdx(live.length, seed);
    const half = Math.floor(idx.length / 2);
    const folds = [[idx.slice(0, half), idx.slice(half)], [idx.slice(half), idx.slice(0, half)]];
    for (let fi = 0; fi < 2; fi++) {
      const [trIdx, teIdx] = folds[fi];
      const train = trIdx.map((i) => live[i]), test = teIdx.map((i) => live[i]);
      const trainCats = new Map();
      for (const p of train) { const c = p.category ?? "(none)"; if (!trainCats.has(c)) trainCats.set(c, []); trainCats.get(c).push(p.mcap_usd / p.tvl_usd); }
      const globalMed = clamp(medFn(train.map((p) => p.mcap_usd / p.tvl_usd)), 0.03, 1.0);
      const ols = fitOLS(train);
      const actual = test.map((p) => p.mcap_usd);
      const predMed = test.map((p) => {
        const arr = trainCats.get(p.category);
        return p.tvl_usd * (arr && arr.length >= 5 ? clamp(medFn(arr), 0.03, 1.0) : globalMed);
      });
      const predR2 = test.map((p) => radar2(p, trainCats, globalMed, medFn));
      const predOLS = test.map((p) => p.tvl_usd * clamp(Math.exp(ols.feats(p).reduce((s, v, i) => s + v * ols.beta[i], 0)), 0.03, 1.0));
      const rmse = (pred) => Math.sqrt(pred.reduce((s, v, i) => s + (Math.log(v) - Math.log(actual[i])) ** 2, 0) / pred.length);
      const coefs = { change_7d: ols.beta[ols.beta.length - 3], log_age: ols.beta[ols.beta.length - 2], chains: ols.beta[ols.beta.length - 1] };
      results.push({ seed, fold: fi + 1, med: spearman(predMed, actual), r2: spearman(predR2, actual), ols: spearman(predOLS, actual), rmseMed: rmse(predMed), rmseR2: rmse(predR2), rmseOLS: rmse(predOLS), coefs });
      console.log(`seed ${seed} fold ${fi + 1}: median ${results[results.length - 1].med.toFixed(3)} (rmse ${results[results.length - 1].rmseMed.toFixed(3)}) | radar-2 ${results[results.length - 1].r2.toFixed(3)} (rmse ${results[results.length - 1].rmseR2.toFixed(3)}) | OLS ${results[results.length - 1].ols.toFixed(3)} (rmse ${results[results.length - 1].rmseOLS.toFixed(3)}) | coefs g=${coefs.change_7d.toFixed(3)} a=${coefs.log_age.toFixed(3)} c=${coefs.chains.toFixed(3)}`);
    }
  }
  const mean = (k) => results.reduce((s, r) => s + r[k], 0) / results.length;
  console.log(`MEAN over ${results.length} folds: median ${mean("med").toFixed(3)} vs radar-2 ${mean("r2").toFixed(3)} vs OLS ${mean("ols").toFixed(3)} | rmse ${mean("rmseMed").toFixed(3)} vs ${mean("rmseR2").toFixed(3)} vs ${mean("rmseOLS").toFixed(3)}`);
  const wins = { med: 0, r2: 0, ols: 0 };
  for (const r of results) { const best = Math.max(r.med, r.r2, r.ols); if (r.med === best) wins.med++; if (r.r2 === best) wins.r2++; if (r.ols === best) wins.ols++; }
  console.log("fold wins (median/radar-2/OLS):", wins.med, wins.r2, wins.ols);
  const flip = (k) => { const signs = results.map((r) => Math.sign(r.coefs[k])); return new Set(signs).size > 1; };
  console.log("coefficients flip sign between folds: change_7d", flip("change_7d"), "| log_age", flip("log_age"), "| chains", flip("chains"));
  return results;
}
// 1. sanity: replicate the ORIGINAL on 128 with upper median (the design as first run)
runSet(live128, "original design on 128", medUpper, "upper", [7, 42]);
// 2. the dossier's claim: same design on the model's own 119, true median
runSet(live119, "model's own comparables, 119", medTrue, "true", [7, 42]);
// 3. robustness: 119 with upper median
runSet(live119, "model's own comparables, 119", medUpper, "upper", [7, 42]);
// 4. robustness: fresh seeds
runSet(live119, "model's own comparables, 119", medTrue, "true", [1, 123]);
