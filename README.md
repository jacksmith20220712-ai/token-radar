# token-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/jacksmith20220712-ai/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/jacksmith20220712-ai/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar: 198 pre-token protocols from a sealed DefiLlama snapshot (2026-11-14), ranked by implied launch value, each with a concrete farm plan.

- `main.ts` — Node 22 program: reads the snapshot, scores every protocol, writes `board.json`, `data.js`, `dashboard/` and `dossier.json`.
- `lib/model.ts` — the radar-2 value model: implied value from TVL, 7-day growth, age with no token on record, and chain breadth.
- `dashboard/` — static page (no network): sortable/filterable board, detail view per protocol, live-token tab, model methodology.
- `screenshots/` — the board, a protocol detail view, and a filtered view.

## Run it

```sh
MAKEFUN_OUTPUT_DIR=out node main.ts --input token-radar-01-kit/input/snapshot.json
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=ha9rg6tw&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
