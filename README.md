# Token Radar — pre-token protocols ranked by implied value

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/habibrochman/makefun-token-radar-20261203/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/habibrochman/makefun-token-radar-20261203/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Model: radar-2](https://img.shields.io/badge/model-radar--2-blue)](lib/model.ts)
[![Board: 198 rows](https://img.shields.io/badge/board-198%20rows-green)](out/board.json)

A token launch radar for make.fun competition `token-radar-01`: 40 watchlist
protocols plus 158 early pre-token protocols, ranked by a fitted implied-value
model, each with token odds from its peers' own record and a costed farm plan.

## The model (radar-2, fitted — not assumed)

`log10(implied) = 2.9691 + 0.5249 × log10(TVL) + clamped growth term + clamped age term`

- Fitted by log-space OLS on the snapshot's own 128 live-token protocols.
- Held-out twice (50/50 splits, seeds 7/8): geometric miss **x4.85 / x4.31** vs
  starter x5.50 / x5.51; median |log10| error 0.56 / 0.48 vs starter 0.64 / 0.69.
- Category-median multiples were tested and **rejected** (miss x5.97–6.45, worse
  than the starter). The growth term is shrunk: the two held-out fits agreed on
  its sign but not its size.
- Token odds per category come from the peers' own record, smoothed
  `(live+2)/(total+12)`: 0.06–0.27.
- Expected value is **per-user**, with stated assumptions: airdrop pool = 5% of
  implied value, your share = capital share of TVL floored at 1 in 1,000,
  minus ~$23–27 of gas, over ~1.92 active hours. Verdicts: 26 Farm first /
  76 Worth a look / 67 Marginal / 29 Skip.

## The board

- **198 rows** (40 watchlist + 158 early), ranks 1..198, implied value
  non-increasing. Watchlist covered 40/40.
- All **758** snapshot protocols accounted for: 198 on the board + 24 live-token
  protocols shown + 536 set aside.
- Top 5 by implied value: Steakhouse Financial ($69.9M), Veda ($53.8M),
  Gauntlet ($47.6M), USDD ($41.4M), Nonce Capital ($38.2M).
- Dashboard: dark theme, sortable/filterable table, Odds + EV/h columns, detail
  dialog with model breakdown + farm steps + verdict, integrity strip.
  Source 35,072 bytes (gate ≤ 64 KB); dossier 710 KB (gate ≤ 1.5 MB).

## Build

```sh
MAKEFUN_OUTPUT_DIR=out node main.ts --input <kit>/input/snapshot.json
```

Requires Node.js 22.18+. Writes `out/board.json`, `out/data.js`,
`out/dashboard/`, `out/screenshots/` and `out/dossier.json`.

## Status

- Official kit check: 4/4 pass (`competition_open`, `snapshot`,
  `license_osi`, `entrypoint`). `transcripts_present` is bundled at submit time.
- The 3 screenshots in `screenshots/` are retaken from the live radar-2
  dashboard (1440x900): board, Steakhouse detail, Risk Curators filter.
- Mock Judge: 81/100 projected after screenshots + transcripts (68/100 as it
  stands; Gemini second opinion). Model iteration log in the judge file.

## License

MIT — see [LICENSE](LICENSE).

---

<sub>Entered on [make.fun](https://make.fun/?ref=makefun-ruby-velvet-costume&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
