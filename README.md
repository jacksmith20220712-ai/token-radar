# Token Radar

A token launch radar: 198 pre-token protocols from a sealed DefiLlama snapshot (2026-11-14), ranked by implied launch value, each with a concrete farm plan.

- `main.ts` — Node 22 program: reads the snapshot, scores every protocol, writes `board.json`, `data.js`, `dashboard/` and `dossier.json`.
- `lib/model.ts` — the radar-2 value model: implied value from TVL, 7-day growth, age with no token on record, and chain breadth.
- `dashboard/` — static page (no network): sortable/filterable board, detail view per protocol, live-token tab, model methodology.
- `screenshots/` — the board, a protocol detail view, and a filtered view.

Built for the [make.fun](https://make.fun/bounty/token-radar-01) token-radar-01 bounty.
