# Prompting Playbook (replay app)

**v2, still under construction.** Just want to use it? Open `dist/prompting-playbook.html` in a browser (or use
the launchers in the repo root). The rest of this file is for maintainers.

Milestones M0 to M5 of IMPLEMENTATION_PLAN.md plus the Start tab, gated journey, prompt blocks, compare popup and
predict cards (Meridian only so far). A generic engine (`engine/`) plus content packs
(`packs/<id>/`). No dependencies; Node 18+ for the scripts.

## Build and check

```
node scripts/ingest-meridian.mjs    # V0.md..V4.md -> packs/meridian/prompts, harness (v5.txt is authored, never overwritten)
node scripts/ingest-godzillow.mjs   # godzillow/ (read-only) -> packs/godzillow/ ; re-run whenever godzillow/ changes
node scripts/build-data.mjs         # assemble + schema-validate + grid check + contrast + lint-strings -> packs/*.js, engine/schema.js
node scripts/build-single.mjs       # optional: dist/prompting-playbook.html, one file that opens from disk
python3 -m http.server 8765         # then open http://127.0.0.1:8765/
```

Standalone checks: `scripts/check-grid.mjs`, `scripts/lint-strings.mjs`, `scripts/check-contrast.mjs`.

## What is authored and what is recorded

- Meridian: every trial (180 replies and verdicts) is hand-written to reproduce the talk's grid and its three
  legible strips; the UI labels it "Illustrative data". Tests 1 and 3, all rubrics except proration, the v5
  prompt change, the dark palette and the tour and predict text are authored.
- GodZillow: prompts, tests, rubrics, harness diffs, ticket, tour and predict cards come from `godzillow/`
  through `ingest-godzillow.mjs`. There are no trials yet (recording in progress); the grid shows a designed
  empty state and Run is disabled with "No recorded runs for this version yet". Held-out contexts for H1 and
  H2 fill `buyer_id` and default buyer fields that the SPEC does not give.

Secrets: none are used. The future recorder (plan section 4) reads its API key from the shell environment,
never from a file in this folder.
