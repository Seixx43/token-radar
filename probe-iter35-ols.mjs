// probe-iter35-ols.mjs — independent cross-checks for the OLS finding + the flip-sign claim.
// Third procedure for R^2 (closed-form from the correlation matrix) and the full-model
// fold test for "its coefficients flip sign between folds".
import { readFileSync } from 'node:fs';

const SNAP = JSON.parse(readFileSync('/home/hatch/workspace/makefun/token-radar-kit/token-radar-01-kit/input/snapshot.json', 'utf8'));
const DAY_MS = 86400000;
function ageDays(asOf, listedAt) {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`), b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}
function isPre(p) { return p.mcap_usd === null && p.gecko_id === null && p.symbol === null; }
const live = SNAP.protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.category !== 'CEX');
function pearson(xs, ys) {
  const n = xs.length; let mx = 0, my = 0;
  for (let i = 0; i < n; i++) { mx += xs[i]; my += ys[i]; }
  mx /= n; my /= n;
  let num = 0, dx = 0, dy = 0;
  for (let i = 0; i < n; i++) { num += (xs[i] - mx) * (ys[i] - my); dx += (xs[i] - mx) ** 2; dy += (ys[i] - my) ** 2; }
  return num / Math.sqrt(dx * dy);
}
const y = live.map((p) => Math.log(p.mcap_usd));
const x1 = live.map((p) => Math.log(p.tvl_usd));
const x2 = live.map((p) => p.change_7d);
const ageInt = live.map((p) => ageDays(SNAP.as_of, p.listed_at));
const listed = live.map((_, i) => i).filter((i) => ageInt[i] !== null);

// closed-form R^2 for y ~ x1 + x2 (procedure 3, correlation matrix only)
function r2closed(yi, a, b) {
  const ry1 = pearson(yi, a), ry2 = pearson(yi, b), r12 = pearson(a, b);
  return (ry1 * ry1 + ry2 * ry2 - 2 * ry1 * ry2 * r12) / (1 - r12 * r12);
}
const r2A_with = r2closed(y, x1, x2);
const r2A_without = pearson(y, x1) ** 2;
const yB = listed.map((i) => y[i]), aB = listed.map((i) => x1[i]), bB = listed.map((i) => x2[i]);
const r2B_with = r2closed(yB, aB, bB);
const r2B_without = pearson(yB, aB) ** 2;
console.log('closed-form R2, ALL 119: with growth =', r2A_with.toFixed(4), ' without =', r2A_without.toFixed(4));
console.log('closed-form R2, 87 listed: with growth =', r2B_with.toFixed(4), ' without =', r2B_without.toFixed(4));
console.log('=> audit script (normal equations) gave 0.1471/0.1434 and 0.0938/0.0936 — agree:', Math.abs(r2A_with - 0.1471) < 0.001 && Math.abs(r2A_without - 0.1434) < 0.001 && Math.abs(r2B_with - 0.0938) < 0.001 && Math.abs(r2B_without - 0.0936) < 0.001);

// flip-sign claim: full log-linear model log(mcap) ~ log(TVL) + growth + age + chains,
// fit on each half of the 87 listed protocols, under the hash split and the file-order split.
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
function olsBeta(rows, yv) {
  const k = rows[0].length, n = rows.length;
  const XtX = Array.from({ length: k }, () => new Array(k).fill(0));
  const Xty = new Array(k).fill(0);
  for (let i = 0; i < n; i++) for (let a = 0; a < k; a++) { Xty[a] += rows[i][a] * yv[i]; for (let b = 0; b < k; b++) XtX[a][b] += rows[i][a] * rows[i][b]; }
  return solve(XtX, Xty);
}
function hashSlug(s) { let h = 0; for (let i = 0; i < s.length; i++) { h = (h * 31 + s.charCodeAt(i)) >>> 0; } return h; }
const idx87 = listed;
const Xall = live.map((p, i) => [1, x1[i], x2[i], ageInt[i], p.chains.length]);
const yall = [...y];
const slugs87 = idx87.map((i) => live[i].slug);
const splits = {
  'hash parity': [idx87.filter((i) => hashSlug(live[i].slug) % 2 === 0), idx87.filter((i) => hashSlug(live[i].slug) % 2 === 1)],
  'file order': [idx87.slice(0, Math.floor(idx87.length / 2)), idx87.slice(Math.floor(idx87.length / 2))],
  'even/odd index': [idx87.filter((_, j) => j % 2 === 0), idx87.filter((_, j) => j % 2 === 1)],
};
const names = ['intercept', 'log(TVL)', 'growth', 'age_days', 'n_chains'];
for (const [sname, [h0, h1]] of Object.entries(splits)) {
  const b0 = olsBeta(h0.map((i) => Xall[i]), h0.map((i) => yall[i]));
  const b1 = olsBeta(h1.map((i) => Xall[i]), h1.map((i) => yall[i]));
  console.log(`-- full model, split ${sname}:`);
  console.log('   H0 betas:', b0.map((v, i) => `${names[i]}=${v.toFixed(4)}`).join('  '));
  console.log('   H1 betas:', b1.map((v, i) => `${names[i]}=${v.toFixed(4)}`).join('  '));
  const flips = names.filter((_, i) => i > 0 && Math.sign(b0[i]) !== Math.sign(b1[i]) && b0[i] !== 0 && b1[i] !== 0);
  console.log('   coefficients flipping sign between folds:', flips.length ? flips.join(', ') : 'NONE');
}
// also the full-sample fit, for reference
const bFull = olsBeta(idx87.map((i) => Xall[i]), idx87.map((i) => yall[i]));
console.log('full-sample betas (87 listed):', bFull.map((v, i) => `${names[i]}=${v.toFixed(4)}`).join('  '));
// and the same full model on all 119 without age (age unavailable for 32)
const X119 = live.map((p) => [1, Math.log(p.tvl_usd), p.change_7d, p.chains.length]);
const b119 = olsBeta(X119, y);
console.log('full-sample betas, 119 without age [1, logTVL, growth, chains]:', b119.map((v, i) => `${['intercept', 'log(TVL)', 'growth', 'n_chains'][i]}=${v.toFixed(4)}`).join('  '));
