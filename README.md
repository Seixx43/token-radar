# token-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/Seixx43/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/Seixx43/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Token Radar ranks pre-token protocols by implied launch value, with a farm plan for each.
It reads a frozen DefiLlama snapshot (758 protocols as of 2026-11-14), ranks the 198 rankable
pre-token protocols by implied value, and renders a static dashboard a reader can sort,
filter and open per protocol.

## Run it

```sh
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts --input <path to snapshot.json or its directory>
# or: MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json
```

Requires Node 22 (the entry runs on Node 22.18+; no dependencies, standard library only).

This writes `out/board.json` (198 rows), `out/data.js`, `out/dashboard/`, `out/screenshots/`
and `out/dossier.json`. It exits 1 with a message when the board fails the gate's checks or
fewer than 3 screenshots are present. Open `out/dashboard/index.html` in a browser (it loads
`../data.js`; no network).

---

<sub>Entered on [make.fun](https://make.fun/?ref=8t6jg5et&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>

## The model (radar-4)

```
implied = TVL × multiple(category) × launch odds(age)
```

- **multiple(category)** — the median `mcap_usd / tvl_usd` of the live-token protocols in the
  same category. When a category has fewer than 5 live-token protocols, the median over all
  live-token protocols outside the CEX category is used instead (0.2460 here). Rows using it are marked * in the
  board's Multiple column (122 of the 198 rows). The multiples table lists every category
  the board ranks, including the 13 with no live-token protocol at all and the 15 with
  fewer than 5, shown with the global median, marked *. It also lists the 13 categories outside the CEX category with
  live-token protocols but no board row; their multiples no row uses, and the table says so.
  Only protocols whose recorded market
  cap is positive count as comparables: 14 protocols outside the exchanges record a token but a market cap of
  zero or less — dead tokens, Multichain among them — and a zero is not a market value.
  (Two more dead tokens are exchanges, phemex and weex, left out on that rule too.)
  Exchanges are left out too — an exchange's own token is not a launch candidate's peer — so
  the 119 comparables are the live-token protocols outside the CEX category; counting the 9
  exchanges with a positive recorded market cap as well would put the global median at 0.2138, not
  0.2460.
  Every multiple is clamped to [0.03, 1.0].
  The same multiple applies to every protocol in a category; no protocol name is special-cased.
- **launch odds(age)** — the share of the snapshot's protocols in the same age band that still
  record no token, fitted from the snapshot itself: under 1 year 0.68 (160 protocols, 108
  without a token), 1–2 years 0.62 (183, 113), 2–3 years 0.45 (139, 63), 3 years or more 0.21
  (163, 34); no listing date has its own band's odds (0.2124 — the share of the 113 protocols
  with no listing date that still record no token). A protocol that has run three years and still records no token belongs to a band where 79% of
  its peers already have one, so its launch is the exception, not the rule.

Implied value is rounded to whole dollars, at least $1, and is a circulating-cap estimate:
`mcap_usd` in the snapshot is circulating market cap, not fully diluted value. A protocol is
"pre-token" when its record carries no token (no market cap, no CoinGecko id, no symbol) — the
record is not proof it has none. Each row carries a farm plan that opens with a verdict
(worth farming, farm small, or wait, from the launch odds and the gas the whole farm costs),
then six steps derived from its category, first chain, TVL and age, with concrete costs and
times — except a wait row, whose plan is a five-step monitoring plan instead, as described below. The verdict prices gas, so no protocol farmed on Ethereum earns the top verdict: a weekly action
there costs about $6 (plus a $4 setup transaction, $8 for a $150 or larger position), and even the shortest farm runs about $34 of gas against a $50–$150
position, while the same farm on a cheap chain costs $9–$18. That is the verdict working as
designed — the chain is part of the farm's cost. The plan's other numbers are design choices,
not fitted from the snapshot: the hold runs 60 days for a protocol under six months old (under 180 days), 45
days under a year, 30 days otherwise; the capital scales with TVL ($50 under $100M, $100 to
$1B, $150 to $5B, $250 above) so the position stays small relative to the protocol; the top
verdict needs launch odds of 0.61 or more and the whole farm's gas at or under $30 — the odds
line sits between the coin-flip band (0.4532) and the 1–2-year band (0.6175), where any line gives
the same 198 calls. The wait is the bottom band's call:
the 3-years-or-more band (0.2086) and the no-listing-date band (0.2124) are the same call,
not two — the two odds are statistically indistinguishable (two-proportion z = 0.08, and
their 95% intervals overlap almost entirely) — so the line, 0.30, sits between that band and the
coin-flip band (0.45), where any line gives the same 198 calls. A wait is not a farm with
a different label: the 18 wait rows get a monitoring plan
instead — watch for a token or points program, the three triggers to re-run the call on,
a dated re-check three months after the snapshot, what to do with a position already held,
and a log of the decision — because a plan that says "don't lock capital here" and then tells
the reader to deposit would contradict its own verdict.

Why the model has only these two terms: every term is fitted from the snapshot, and every
term that was tried and failed is left out. Tested held-out on the 119 live-token protocols
(two seeds, two folds each), the 7-day growth multiplier, the maturity bonus and the per-chain
bonus add nothing to the ranking — growth even correlates −0.08 with `log(mcap/TVL)`, the
wrong sign, age correlates −0.04 among the 87 comparables with a listing date, chains +0.01 — and a fitted log-linear regression overfits
(its coefficients flip sign between folds). The category median alone ties every variant on
rank correlation, so the model keeps the median and spends its one extra term on the launch
odds, which the median cannot express. Both fitted terms were tested held-out the same way:
splitting the snapshot's protocols in half, the launch-odds ordering held in both halves
(under 1 year 0.62–0.73, 1–2 years 0.58–0.66, 2–3 years 0.42–0.49, 3 years or more
0.16–0.25, across three different half-splits), with the fitted odds between the two half-sample estimates; and the category
medians survive outliers — one live Basis Trading protocol records a ratio above 36, and the
category's median is still 0.6544 — while the smallest categories' medians are noisy (their
half-sample medians swing by up to 1.5, counting a half only when it holds at least three
protocols of the category — with two, the 'median' is just their mean, which a single outlier
dominates), which is why a category
with fewer than 5 live protocols falls back to the global median. And the ranking does not hang on the exact fitted
odds: recomputing every implied value with the odds from either half-sample leaves the top 10
the same ten protocols (the order changes by at most one adjacent swap — one half swaps ranks 6 and 7,
Bittensor dTAO and BitFi Basis, both near $87M), and the whole board's order correlates 0.998 or better with the fitted order (Spearman 0.9980–0.9992). The 7-day change and the chain count are still shown
on the board as facts, but they are not model inputs.

The board also flags its own shaky numbers: 7 of the 198 rows moved more than 50% in 7 days
(the largest, Shift DeFi, rose 4,448%), and each is marked on the board and in its detail
view, because an implied value built on a TVL that just jumped or collapsed deserves a
warning, not a quiet number. The flag never changes the ranking: the snapshot gives no
evidence for how much to discount a moved TVL.

## Layout

- `main.ts` — reads the snapshot, writes the board, data, dashboard, screenshots and dossier.
- `lib/model.ts` — the radar-4 model: snapshot parsing, multiples, launch odds, implied values, farm plans.
- `vendor/makefun-board.ts` — make.fun's dossier library, vendored as shipped.
- `dashboard/` — the static page: `index.html`, `app.css`, `app.js`.
- `screenshots/` — three screenshots of the dashboard (board, detail, filtered).

## Assumptions

- The snapshot is fixed and read-only; the model never fetches anything.
- "Records no token" is used throughout, never "has no token".
- Wrapped, staked and bridged products of tokens that already trade are not launch candidates
  and are left off the board (Bridge, Canonical Bridge, Liquid Staking, Liquid Restaking,
  Restaked BTC and CEX categories; a name carrying wrapped, staked or staking; a name beginning
  with an exchange's name; a name ending in a version marker after a space — V2, v3, 2.0 and the like — which
  is a pool of another protocol, not a launch of its own). Eleven pre-token protocols are left
  off on the version rule alone, the largest RocketSwap Anubis V2 at $350M of TVL. CommunityV3 is the one pre-token name that
  ends in a version marker with no space before it, so it is ranked. The watchlist passes that rule already, so the floor is untouched.
  The floor is a size line, not the board's edge: of the 158 board rows outside the watchlist,
  138 sit below the $50M floor and 20 sit above it (rank 1, Sentora at $2.76B, among them), and
  the board ranks them anyway. The 20 are off the watchlist on the one condition the snapshot
  cannot check: each of them passes every checkable watchlist condition — size, no token, no
  version marker, no wrapped, staked or bridged product — so the parent-protocol clause is the
  only one left that can keep them off it, and parentProtocol is not one of the ten fields the
  snapshot carries, so the watchlist cannot be rebuilt from the snapshot alone; it is read as
  the house left it.
