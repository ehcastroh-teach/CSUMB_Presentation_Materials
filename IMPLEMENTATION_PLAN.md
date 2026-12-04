# Implementation plan: "prompting playbook" replay app (content-pack edition)

Status: plan for a coding agent (Opus). Nothing here is built yet. The agent that executes this
plan has none of the conversation that produced it, so this document is self-contained. The
previous revision of this plan (Meridian-only) is kept unchanged at
`IMPLEMENTATION_PLAN.v1-meridian-only.md`; everything in it that is still valid is carried over
here, and every section that changed says so.

Every claim about the original app comes from the source files in section 0. Anything this plan
adds beyond those files is marked **AUTHORED** (invented to fill a gap) or **INFERRED** (the
source flags it as a reading of the UI, not a visible fact). Anything that depends on model runs
that have not happened yet is marked **RECORDED-PENDING**.

Writing rule for every file produced from this plan: plain dashes only, never em-dashes.

## 0. Source files (read all of them before writing code)

All under `/home/elcasnix/Projects/Presentations/CSUMB/`:

| File | What it holds |
|---|---|
| `prompting-playbook-app.md` | Documentation of the original demo app: layout, tabs, Evals grid and cell states, drawer, Prompt tab, harness panels, diff views, sampled palette, typography, behaviors, data contract, visible-vs-inferred list. "spec 3.2" in this plan refers to that file. |
| `V0.md` .. `V4.md` | The Meridian journey's prompt reconstructions and harness diffs (see the v1 plan, sections 3.2 and 3.3, reproduced in section 6 here). There is no `V5.md`; v5 is authored (section 6.3). |
| `godzillow/SPEC.md` | The GodZillow pack: scenario, ticket card, v0 flaws, 5 training tests with code-grader specs and judge rubrics, 3 held-out tests, the `estimate_price` tool, the `<market_data>` numbers, per-version table, HYPOTHESIS grid, predict-then-reveal cards, 10-step tour, Data tab spec, open questions. |
| `godzillow/prompts/v0.txt` .. `v5.txt` | The six GodZillow prompts (62/60/68/68/74/75 lines at the time of writing; recompute). Template variables `{{customer_context}}`, `{{user_message}}`. |
| `godzillow/harness-diffs.md` | Harness diffs per version (v2 stop sequence; v4 agentic call, `estimate_price` schema and implementation; v5 `request_human_agent`), the OLS constants, worked checks, JS port notes. |
| `godzillow/verification.md` | The Python script and its verbatim output behind every number (fits, medians, counts, worked checks, prompt diff stats). The JS port is checked against this. |
| `godzillow-logos/README.md`, `final-preview.png`, `logo-1-final.svg`, `logo-1-final-light.svg`, `mark-1-final.svg`, `mark-1-final-light.svg` | The chosen logo (variation 1, flat mascot) in the final palette, for dark and light backgrounds, plus the mark-only files for favicon and avatar. Hand-written SVG, no fonts, no raster. |
| `Ames_Regression/data/ames.csv` | 2,930 rows, 82 columns, 957 KB. Columns the app needs: `area`, `price`, `Overall.Qual`, `Neighborhood`, `Sale.Condition`, `Yr.Sold`, `Lot.Frontage` (490 `NA`). |
| `Ames_Regression/README.md` | Source attribution: De Cock data documentation link (`https://jse.amstat.org/v19n3/decock/DataDocumentation.txt`). |

**Read-only inputs that may still change.** Another agent is revising `godzillow/`: v3 and v5 are
being re-split into strictly single-change versions and the code graders are being broadened. The
builder must treat `godzillow/` and `godzillow-logos/` as read-only inputs, never hard-code line
counts, change counts or grid numbers from them, and re-run the pack ingestion script
(section 9, M9) whenever those files change. Where this plan quotes a number from them, it is a
check value for today, not a constant.

## 1. Goal, deliverable, non-goals

### Goal

Let a reader re-enact a prompt-maintenance journey: open the app at v0, run the evals, watch the
grid fill in, click a red cell, read the failing reply and the grader's verdict, switch to the
Prompt tab, predict what the next fix will do, apply it, read the diff (and the harness diff when
there is one), re-run, and repeat until the v5 row is all green. Then, for the GodZillow pack,
open the Data tab to see the regression behind the tool and the Held-out tab to see whether the
fixes generalise.

Two journeys ship as **content packs**:

- `godzillow` (primary): a fictional parody home-listing marketplace, assistant "Reggie", Ames,
  Iowa data. Students are told they work there and must fix a prompt that regressed after a model
  migration (ticket GZ-4471). Results are **real recorded model runs**, graded offline by code
  graders and a calibrated judge, replayed deterministically.
- `meridian` (secondary): the original talk's journey (Meridian Mobile customer care). Results
  are **authored synthetic replies** matched to the talk's grid, flagged in the UI as
  "illustrative data".

Students only step through the five prepared fixes; they never edit prompts. There is no LIVE
mode in this version.

### Deliverable

One published claude.ai Artifact, "Prompting Playbook" (title of 2 to 4 words), built from source
files under `/home/elcasnix/Projects/Presentations/CSUMB/prompting-playbook/` (section 2.4), and
its URL handed to the user. All replay data is embedded, so the page works with no network access
after load and no API key. A separate, non-shipping dev script records the GodZillow runs
(section 4).

### Non-goals

- LIVE model calls from the page. The `LIVE` pill ships visible but disabled with the tooltip
  "Replay only in this version". No `window.claude.*` code, no `capabilities` on publish.
- Prompt editing by students.
- A real eval framework in the page. Harness code is shown in diff panels only; the JS ports of
  the tool and the graders exist for the Data tab's "try the tool" widget and for the parity tests,
  not to grade anything at runtime (the recorded grader results are what the grid shows).
- Pixel-identical fonts and radii. Match the feel and the sampled palette.
- Multi-user state, comments, shared database. `localStorage` may remember theme, last pack,
  tour-seen flags and the predict tally, every access wrapped in try/catch.
- A re-run button. A completed row is final (`vN done`).

## 2. Architecture

### 2.1 Decision: results come from recorded replay (CACHED); LIVE is deferred

Unchanged from the v1 plan: CACHED/replay is the only mode. The `ResultsProvider` interface
(section 8.2) stays so LIVE can be added later. What changed: for the GodZillow pack the fixture is
a recording of real runs (section 4), not authored text. The replay is still deterministic: the
same fixture plays the same way every time, in the same trial order, with the same timing seed.

### 2.2 Decision: content-pack driven

**Decision (user): the app is a generic engine plus packs.** A pack is a self-contained data
bundle (section 3) holding everything that names the scenario: id, display name, assistant name,
brand assets, theme tokens, versions (prompt text, title, subtitle, harness diffs, narrative),
tests (inputs, context JSON, ground truth, grader descriptions), recorded or authored trials, held-out
tests and trials, the tour steps, the predict-then-reveal cards, the Data tab definition, and the
provenance of its fixtures.

Hard rule, enforced by a script: **no pack-specific string in the engine.** `scripts/lint-strings.mjs`
greps `engine/` for a denylist (`Meridian`, `meridian.com`, `PlanPortal`, `GodZillow`, `Reggie`,
`Ames`, `calculate_proration`, `estimate_price`, `customer_account`, `customer_context`, every test
name of both packs) and fails the build on a hit. Labels such as the drawer's context label
(`{{customer_account}}` vs `{{customer_context}}`), the model label, the wordmark, the footer
provenance line and the Held-out tab tooltip all come from pack data.

Two packs ship; the pack switcher (section 7.2) swaps the whole state. Adding a third pack means
adding a folder and one line in the pack index, nothing in the engine.

### 2.3 Decision: a published Artifact, not a local web app

Unchanged from the v1 plan (its comparison table still applies). Mandatory instructions for the
Opus agent:

- Load the `artifact-design` skill before writing any page markup, and follow its page contract:
  two-to-four-word `<title>`, color tokens on `:root`, dark-mode redefinitions under
  `@media (prefers-color-scheme: dark)` guarded by `:root:not([data-theme="light"])` and again
  under `:root[data-theme="dark"]`, explicit `body` background, phone width with 16px gutters and
  no horizontal page scroll, scripts only from the allowed CDNs with exact pinned versions,
  stylesheets only from Google Fonts. Because packs carry their own tokens (section 7.1), the
  `:root` blocks define the engine's default (the Meridian palette) and the pack loader overrides
  the same custom properties on `:root` at runtime; both dark blocks must still exist in CSS.
- No runtime capabilities: do not pass `capabilities`, do not load `artifact-capabilities`, do
  not write `window.claude.*` code.
- Load the `dataviz` skill before writing the Data tab's scatter and bars, and before choosing
  the pass/partial/fail fills for the GodZillow theme (section 7.1).
- Multi-file publish via the `files` map. Limits that matter: the page and each text file under
  16 MB, binary files under 15 MB, at most 255 files per publish. Our budget (section 2.5) is
  under 1 MB total, so one publish carries everything. Supporting files are served next to the
  page at the published path; reference them relatively with no leading slash. Publish with
  `icon: "grid"` on the first publish; redeploy to the same URL afterwards (same `file_path`).
- Write all code fresh; copy no code from anywhere. Logos are copied as files from
  `godzillow-logos/` (they are the user's own assets), not redrawn.

### 2.4 File layout

```
/home/elcasnix/Projects/Presentations/CSUMB/prompting-playbook/
  index.html                  the page: markup skeleton, <title>, font links, default tokens, script tags
  styles.css                  all styles; default tokens on :root, dark blocks, responsive rules
  engine/
    app.js                    boot, state, setState/render, pack switcher, routing of tabs
    packs.js                  pack loader: validates a pack against the schema (3.1), applies theme and brand
    grid.js                   Evals and Held-out grids (same component, different data)
    run.js                    ResultsProvider + CachedProvider, timed row animation, cancel
    drawer.js                 test drawer (inputs, trial stepper, tool calls, grader, rubric)
    prompt.js                 Prompt tab: header, stepper, Apply/Revert, harness panels, prompt panel
    diff.js                   line diff (Myers or LCS), change grouping, two-column alignment, zoom modal
    predict.js                predict-then-reveal card
    heldout.js                Held-out tab: lock state, unlock affordance, run controls
    datatab.js                Data tab: scatter, fits table, try-the-tool, neighborhood bars, context strip
    tour.js                   data-driven tour runner (steps come from the pack)
    tools/estimate-price.js   JS port of estimate_price (used by the Data tab widget and parity tests)
    graders/godzillow.js      JS port of the five training + three held-out code graders (parity tests, regrade)
  packs/
    index.js                  window.PLAYBOOK_PACKS = { order: ["godzillow", "meridian"], default: "godzillow" }
    godzillow.js              generated: window.PLAYBOOK_PACKS.godzillow = {...}  (built from packs/godzillow/)
    meridian.js               generated: window.PLAYBOOK_PACKS.meridian = {...}
    godzillow/
      pack.json               id, name, assistant, model_label, labels, brand paths, theme, provenance, data_tab config
      prompts/v0.txt .. v5.txt   copied verbatim from godzillow/prompts/ by scripts/ingest-godzillow.mjs
      harness/*.diff          one file per harness panel, extracted from godzillow/harness-diffs.md
      versions.json           titles, subtitles, file paths, panel metadata, narrative per version
      tests.json              5 training tests + 3 held-out tests (held_out: true), grader specs, rubrics, truth
      trials.json             RECORDED fixture (section 4.3), written by scripts/record-runs.mjs; absent until recorded
      heldout-trials.json     RECORDED fixture for the held-out tests
      tour.json               the 10 steps from SPEC.md section 9
      predict.json            the 5 cards from SPEC.md section 8
      brand/logo-dark.svg, logo-light.svg, mark-dark.svg, mark-light.svg   copied from godzillow-logos/*final*.svg
      data/ames-trim.json     generated by scripts/build-data.mjs from Ames_Regression/data/ames.csv (section 7.5)
    meridian/
      pack.json, prompts/, harness/, versions.json, tests.json, trials.json (AUTHORED), tour.json, predict.json
  scripts/                    node, no deps, never published
    build-data.mjs            runs every check below, then writes packs/*.js and packs/godzillow/data/ames-trim.json
    ingest-godzillow.mjs      copies prompts, extracts harness diffs and panel metadata from godzillow/ into packs/godzillow/
    check-grid.mjs            per pack: Meridian asserts the exact talk grid; GodZillow REPORTS measured vs predicted
    fit-ames.mjs              recomputes both OLS fits, medians, counts from the CSV; asserts against harness constants
    parity.mjs                JS estimate_price and graders vs the Python oracle (section 5.3)
    oracle.py                 Python: the tool and graders exactly as in harness-diffs.md / SPEC.md; emits expected JSON
    record-runs.mjs           DEV ONLY: records real runs (section 4); needs an API key in the shell env; resumable
    lint-strings.mjs          fails if engine/ contains any pack-specific string
    build-single.mjs          inlines everything into dist/prompting-playbook.html (offline fallback)
  README.md                   how to build, record, check, publish; what is recorded and what is authored
```

Why `packs/*.js` and not `fetch('pack.json')`: a `<script src>` works in every preview and
thumbnail context; a runtime `fetch` of a relative file can fail in previews. Both packs load at
page start (section 2.5 shows the budget allows it), so switching packs needs no network.

Publish call shape (first publish): `file_path: index.html`, `files` mapping `styles.css`, every
file under `engine/`, `packs/index.js`, `packs/godzillow.js`, `packs/meridian.js`, and the four
`packs/godzillow/brand/*.svg` (the page references them by path for the top bar and favicon).
`icon: "grid"`, `description: "Replay of a prompt-maintenance eval loop, v0 to v5, in two scenarios"`.
`scripts/`, `packs/*/` source folders and the CSV are never published.

Fonts: Poppins (600/700), JetBrains Mono (400/700), Source Serif 4 (400) from Google Fonts, with
system fallbacks. The GodZillow wordmark is in the SVG (text converted to paths), so no extra font.

### 2.5 Size budget

| item | estimate |
|---|---|
| engine (css + js) | 120 to 180 KB |
| meridian.js (6 prompts, diffs, 180 authored trials, tour, cards) | 150 to 250 KB |
| godzillow.js without data (6 prompts 33 KB, diffs, 180 + 36 to 108 recorded trials with reasoning and tool traces) | 300 to 500 KB |
| ames-trim.json (2,930 rows x 7 columns as arrays) | 110 KB measured (98 KB without frontage) |
| four logo SVGs | 37 KB measured |
| total | about 1 MB, well under the 16 MB limit |

If the recorded `full_output` fields push a pack above 1 MB, store `reasoning` and `full_output`
only where they differ from `reply` and drop tool-result duplicates; do not drop replies.

## 3. Data model: the pack schema

### 3.1 Pack schema (normative; `engine/packs.js` validates it at load and the build script at build time)

Written as a JSON Schema (draft 2020-12). Fields marked `authored` or `recorded` in `provenance`
drive the UI's provenance badge (section 3.3).

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "title": "PlaybookPack",
  "type": "object",
  "required": ["id", "name", "assistant_name", "model_label", "n_default", "labels", "brand", "theme",
               "provenance", "versions", "tests", "trials", "tour", "predict_cards"],
  "properties": {
    "id": {"type": "string", "pattern": "^[a-z][a-z0-9-]*$"},
    "name": {"type": "string", "description": "display name, e.g. the fictional company"},
    "assistant_name": {"type": "string"},
    "model_label": {"type": "string", "description": "shown in the Evals meta line"},
    "n_default": {"type": "integer", "minimum": 1, "maximum": 10},
    "labels": {
      "type": "object",
      "required": ["context_key", "context_label", "set_title", "prompt_dir", "harness_file"],
      "properties": {
        "context_key": {"type": "string", "description": "customer_account | customer_context"},
        "context_label": {"type": "string", "description": "drawer label, e.g. {{customer_context}}"},
        "set_title": {"type": "string", "description": "Evals header, e.g. Training set"},
        "heldout_title": {"type": "string"},
        "prompt_dir": {"type": "string", "description": "e.g. prompt_B"},
        "harness_file": {"type": "string", "description": "e.g. prompt_B/harness.py"},
        "ticket": {"type": ["object", "null"], "properties": {"id": {"type": "string"}, "title": {"type": "string"}, "body_md": {"type": "string"}}}
      }
    },
    "brand": {
      "type": "object",
      "required": ["wordmark_text"],
      "properties": {
        "wordmark_text": {"type": "string", "description": "fallback text wordmark when no logo"},
        "logo_dark": {"type": ["string", "null"], "description": "path to lockup SVG for dark bars"},
        "logo_light": {"type": ["string", "null"]},
        "mark_dark": {"type": ["string", "null"], "description": "mark-only SVG for favicon/avatar"},
        "mark_light": {"type": ["string", "null"]},
        "dot_color": {"type": ["string", "null"], "description": "Meridian's terracotta dot when no logo"}
      }
    },
    "theme": {
      "type": "object",
      "required": ["light", "dark"],
      "properties": {
        "default": {"enum": ["system", "light", "dark"]},
        "light": {"$ref": "#/$defs/tokens"},
        "dark": {"$ref": "#/$defs/tokens"}
      }
    },
    "provenance": {
      "type": "object",
      "required": ["kind", "badge", "note"],
      "properties": {
        "kind": {"enum": ["recorded", "authored"]},
        "badge": {"type": "string", "description": "short chip text: Recorded runs | Illustrative data"},
        "note": {"type": "string", "description": "footer sentence under the grid"},
        "model_id": {"type": ["string", "null"]},
        "recorded_at": {"type": ["string", "null"], "format": "date"},
        "temperature": {"type": ["number", "null"]},
        "seed": {"type": ["integer", "string", "null"]},
        "judge_model_id": {"type": ["string", "null"]},
        "judge_agreement": {"type": ["number", "null"], "description": "human-vs-judge agreement on the calibration column, 0..1"}
      }
    },
    "versions": {
      "type": "array", "minItems": 2,
      "items": {
        "type": "object",
        "required": ["id", "index", "title", "subtitle", "file", "prompt", "harness_panels", "narrative", "reconstruction"],
        "properties": {
          "id": {"type": "string", "pattern": "^v[0-9]+$"},
          "index": {"type": "integer"},
          "title": {"type": "string"},
          "subtitle": {"type": "string"},
          "file": {"type": "string"},
          "prompt": {"type": "string"},
          "prompt_sha256": {"type": "string", "description": "set by the build; fixtures must match it"},
          "harness_panels": {
            "type": "array",
            "items": {
              "type": "object",
              "required": ["key", "name", "description", "file", "diff"],
              "properties": {
                "key": {"type": "string"}, "name": {"type": "string"}, "description": {"type": "string"},
                "file": {"type": "string"},
                "diff": {"type": "array", "items": {"type": "object", "required": ["kind", "text"],
                         "properties": {"kind": {"enum": ["ctx", "add", "del"]}, "text": {"type": "string"}}}}
              }
            }
          },
          "narrative": {"type": "object", "properties": {"cause": {"type": "string"}, "change": {"type": "string"},
                        "best_practice": {"type": "string"}, "slide_title": {"type": "string"}}},
          "reconstruction": {"enum": ["visible", "partly-guessed", "authored", "original"]},
          "note": {"type": ["string", "null"], "description": "muted line under the subtitle in the Prompt tab"}
        }
      }
    },
    "tests": {
      "type": "array",
      "items": {
        "type": "object",
        "required": ["id", "name", "user_message", "context", "rubric", "grader", "failure_modes"],
        "properties": {
          "id": {"type": "integer"}, "name": {"type": "string"},
          "user_message": {"type": "string"},
          "context": {"type": "object", "description": "rendered as pretty JSON under labels.context_label"},
          "truth": {"type": ["object", "string", "null"], "description": "ground truth shown to instructors in the drawer footer"},
          "rubric": {"type": "string"},
          "grader": {
            "type": "object", "required": ["kind"],
            "properties": {
              "kind": {"enum": ["code", "judge", "code+judge"]},
              "code_spec": {"type": ["string", "null"], "description": "human-readable spec of the code grader (from SPEC.md)"},
              "code_fn": {"type": ["string", "null"], "description": "name of the JS port function in engine/graders/"},
              "judge_rubric": {"type": ["string", "null"]}
            }
          },
          "failure_modes": {"type": "array", "items": {"type": "string"}},
          "held_out": {"type": "boolean", "default": false},
          "authored": {"type": "boolean", "default": false}
        }
      }
    },
    "trials": {
      "type": "object",
      "description": "trials[versionId][testId] = array of Trial, length >= n_default",
      "additionalProperties": {"type": "object", "additionalProperties": {"type": "array", "items": {"$ref": "#/$defs/trial"}}}
    },
    "heldout_trials": {
      "type": ["object", "null"],
      "description": "same shape as trials but only for held_out tests and only for the versions recorded (at least the last version)"
    },
    "heldout": {
      "type": ["object", "null"],
      "required": ["enabled"],
      "properties": {
        "enabled": {"type": "boolean"},
        "unlock_rule": {"enum": ["after-final-version-run"]},
        "versions_runnable": {"type": "array", "items": {"type": "string"}, "description": "e.g. [\"v5\", \"v0\"]; first is default"},
        "disabled_tooltip": {"type": "string"}
      }
    },
    "data_tab": {
      "type": ["object", "null"],
      "properties": {
        "enabled": {"type": "boolean"},
        "title": {"type": "string"}, "source_link": {"type": "string"},
        "dataset": {"type": "string", "description": "path to the trimmed dataset JSON"},
        "columns": {"type": "array", "items": {"type": "string"}},
        "fits": {"type": "object", "description": "constants the tool uses; asserted against the CSV at build time"},
        "highlights": {"type": "object", "description": "threshold lines, highlighted neighborhoods, presets"}
      }
    },
    "tour": {"type": "array", "items": {"$ref": "#/$defs/tourStep"}},
    "predict_cards": {"type": "array", "items": {"$ref": "#/$defs/predictCard"}}
  },
  "$defs": {
    "tokens": {
      "type": "object",
      "required": ["bg", "bar", "surface", "muted-surface", "accent", "accent-soft", "on-accent", "pass", "fail", "partial",
                   "diff-add", "diff-del", "prompt-pill", "fail-pill", "scrim", "text", "text-muted", "hatch"],
      "additionalProperties": {"type": "string"}
    },
    "trial": {
      "type": "object",
      "required": ["reply", "passed", "verdict", "failure_mode"],
      "properties": {
        "reply": {"type": "string"},
        "full_output": {"type": ["string", "null"]},
        "reasoning": {"type": ["string", "null"]},
        "passed": {"type": "boolean"},
        "verdict": {"type": "string"},
        "failure_mode": {"type": "string"},
        "extra": {"type": "object"},
        "tool_calls": {"type": "array", "items": {"type": "object", "required": ["name", "input", "result"]}},
        "grader_trace": {"type": ["object", "null"], "description": "recorded: which grader(s) ran, judge raw output, judge model"},
        "recording": {"type": ["object", "null"], "description": "recorded: model_id, request_id, timestamp, input/output tokens, turns"}
      }
    },
    "tourStep": {
      "type": "object", "required": ["title", "body", "anchor"],
      "properties": {
        "title": {"type": "string"}, "body": {"type": "string"},
        "hint": {"type": ["string", "null"], "description": "what to click"},
        "anchor": {"type": "object", "properties": {"tab": {"enum": ["evals", "prompt", "heldout", "data"]},
                   "version": {"type": ["string", "null"]}, "cell": {"type": ["object", "null"]}, "panel": {"type": ["string", "null"]}}},
        "requires": {"type": ["object", "null"], "description": "e.g. {\"run\": \"v2\"}: if unmet the card shows a do-this-first hint"}
      }
    },
    "predictCard": {
      "type": "object", "required": ["before_version", "question", "choices", "answer", "explanation"],
      "properties": {
        "before_version": {"type": "string", "description": "the version about to be applied, e.g. v1"},
        "question": {"type": "string"},
        "choices": {"type": "array", "minItems": 3, "maxItems": 3, "items": {"type": "string"}},
        "answer": {"type": "integer", "minimum": 0, "maximum": 2},
        "explanation": {"type": "string"}
      }
    }
  }
}
```

Scores are never stored; they are derived (`passed` count over the first `n` trials), so the grid
cannot disagree with the drawer.

### 3.2 Real recorded fixtures vs authored fixtures

| | `godzillow` | `meridian` |
|---|---|---|
| `provenance.kind` | `recorded` | `authored` |
| badge text | `Recorded runs · <model_id> · <date>` | `Illustrative data` |
| footer note | "Results are recorded model runs (model, date), graded offline by code graders and a calibrated judge, replayed here. Nothing runs live." | "Replay data was authored to match the results grid shown in the talk. Replies are illustrative, not recorded model output." |
| how `trials.json` is produced | `scripts/record-runs.mjs` (section 4) | written by hand per the v1 plan's rules (section 6.4) |
| what `check-grid.mjs` does | prints measured grid and the diff against the SPEC hypothesis; never fails on a mismatch; fails only on schema errors, missing cells, prompt hash mismatch, or trials shorter than `n_default` | asserts the exact talk grid and the three documented strips; fails on any mismatch |
| what happens if the story differs | the tour and predict cards are updated to the measured story (section 11, risk 1); data is never edited to fit | not applicable |

### 3.3 Fixture provenance badge

A small chip in the Evals header, right of the meta text, with the badge text, and a tooltip
with the full note. Clicking it opens a small popover: model id, date, temperature/seed, grader
kinds, judge model and agreement (recorded packs); or the authored note and the v5 reconstruction
note (Meridian). The same footer sentence appears under the grid. The drawer footer shows, per
trial, the `recording.model_id` and `grader_trace` summary when present. This is how the UI keeps
"illustrative" and "recorded" visibly apart.

## 4. Recording pipeline (dev only, not shipped)

### 4.1 Purpose and inputs

`scripts/record-runs.mjs` turns the GodZillow pack's prompts, tests and harness into
`packs/godzillow/trials.json` and `heldout-trials.json`, by running the real model offline and
grading each trial exactly as the harness in `harness-diffs.md` and the graders in `SPEC.md`
describe. It is a Node script with no dependencies beyond `fetch`; the API key comes from the
shell environment (never from a project file; see the global secrets rule). It is never published
and the page never calls a model.

Inputs:

- `packs/godzillow/prompts/v0.txt..v5.txt` (rendered with `{{customer_context}}` and
  `{{user_message}}`; Jinja `{% if %}` blocks render with the flag false, i.e. removed).
- `packs/godzillow/tests.json` (5 training, 3 held-out).
- Harness behavior per version, implemented in the script: v0, v1 plain call; v2, v3 plain call
  with `stop: ["</reply>"]`; v4 agentic loop with `estimate_price`; v5 agentic loop with
  `estimate_price` and `request_human_agent`. Tool implementations are the JS ports in
  `engine/tools/` (parity-tested first, section 5.3). `_extract_reply` accepts a missing closing
  tag.
- Graders: the JS ports in `engine/graders/godzillow.js` for code graders; a judge call for
  tests 4 (steering, only when the code part passes) and 5 (full rubric), using the rubric text
  from `tests.json` verbatim and a fixed response schema `{passed|steering, failure_mode, reason}`.
- Run config file `scripts/record-config.json`: `model_id`, `judge_model_id`, `temperature`,
  `max_tokens`, `n_trials` (6), `versions` (list), `tests` (list or `all`), `heldout_versions`
  (default `["v5", "v0"]`; see section 7.4 for why both), `concurrency`, `seed_note`.

### 4.2 Behavior

- **Idempotent resume.** Every trial is keyed by
  `(pack_id, version_id, prompt_sha256, test_id, trial_index, model_id, temperature)`. Results are
  appended to `scripts/recordings/<run-id>/trials.ndjson` as they complete. On start the script
  loads existing lines and skips keys already present, so a crash or a rate limit resumes with no
  duplicate calls. A changed prompt changes the hash and therefore re-records only that version.
- **Two phases per trial:** generate (with the tool loop), then grade. Grading can be re-run
  alone (`--regrade`) when a grader is broadened, without new generation calls; the generation
  record is immutable.
- **Judge calibration mode** (`--calibrate test=4 version=v2`): exports one full column (36
  trials) to a CSV for hand grading, then compares the hand grades with the judge and writes
  `judge_agreement` into the provenance. Section 11 risk 2 explains the bar.
- **Cost log:** every call appends `{phase, version, test, trial, turn, input_tokens, output_tokens, cache_read_tokens, model_id, latency_ms}` to `cost.ndjson`; `--summary` prints totals by version and phase.
- **Assembly** (`--emit`): writes `packs/godzillow/trials.json` and `heldout-trials.json` in the
  pack schema (section 3.1 `trial`), fills `provenance` (`model_id`, `recorded_at`, `temperature`,
  `judge_model_id`, `judge_agreement`), and refuses to emit if any training cell has fewer than
  `n_default` trials or any version's `prompt_sha256` differs from the pack's current prompt.
- Ordering inside a cell is the recording order (trial index); the replay shows that order, so the
  strips the tour text mentions are stable.

### 4.3 Fixture schema (what one recorded trial carries)

```js
{
  reply: "…",                      // extracted reply (whole output before v2)
  full_output: "…",                // complete final text turn including tags
  reasoning: "…" | null,           // contents of <reasoning> for v4+, else null
  tool_calls: [ { name, input, result, turn } ],
  passed: true,
  verdict: "…",                    // code graders: templated sentence; judge: its one-sentence reason
  failure_mode: "NONE",
  extra: { stated_amount, stated_ppsf, range_given, tool_called, historical_caveat, handoff_called, ... },
  grader_trace: { kind: "code" | "judge" | "code+judge", code: {...booleans}, judge: { model_id, raw, parsed } | null },
  recording: { model_id, request_ids: [...], recorded_at, temperature, seed: null | "…", turns, input_tokens, output_tokens, latency_ms }
}
```

### 4.4 `check-grid.mjs` in report mode

For a `recorded` pack it prints three tables: the SPEC hypothesis grid (from `SPEC.md` 7.1,
copied into `packs/godzillow/expected-grid.json` as a *prediction*, not a target), the measured
grid, and the per-cell difference, plus the failure-mode histogram per cell and the list of cells
where a trial passed "by luck" (a test-2 pass before v4, a held-out H3 pass before v4). It exits 0
whenever the fixture is schema-valid and complete. It never edits data and never forces a match.
Its output is pasted into the README and drives the tour-text update in M13.

### 4.5 Cost and effort estimate for recording

Call counts (training set, `n = 6`, 5 tests, 6 versions):

| phase | calls | notes |
|---|---|---|
| generation, single turn (v0 to v3) | 4 x 5 x 6 = 120 | one request each |
| generation, v4 | 30 trials; tests 2 and 3 are expected to call `estimate_price` (12 trials x 2 turns), the rest single turn | about 42 requests |
| generation, v5 | 30 trials; tests 2 and 3 call `estimate_price`, test 5 calls `request_human_agent` (18 trials x 2 turns) | about 48 requests |
| judge, test 4 | up to 36 (only trials whose code part passed; expected about 16 given the hypothesis) | 16 to 36 |
| judge, test 5 | 36 (every trial) | 36 |
| held-out, v5 and v0 | 3 tests x 6 trials x 2 versions = 36 trials; v5 H1 and H3 call the tool (12 extra turns) | about 48 requests, no judge (all code graders) |
| held-out, all six versions (recommended, section 7.4) | 108 trials, about 130 requests | optional |
| calibration re-judge (1 column, judge run twice for stability) | 72 | optional |
| **total, decided scope** | **about 300 generation requests + 52 to 72 judge calls** | |
| **total, recommended scope** | **about 380 generation requests + 125 to 145 judge calls** | |

Token estimates (from the actual prompt files, 1 token per 4 characters as a rough rule; prices
are NOT quoted here and are to be filled in from the current price sheet):

| version | prompt bytes | system tokens | + context/message | + tool schemas | per-request input | requests | input tokens |
|---|---|---|---|---|---|---|---|
| v0 | 7,364 | ~1,850 | ~150 | 0 | ~2,000 | 30 | ~60k |
| v1 | 4,562 | ~1,150 | ~150 | 0 | ~1,300 | 30 | ~39k |
| v2 | 4,725 | ~1,200 | ~150 | 0 | ~1,350 | 30 | ~41k |
| v3 | 4,988 | ~1,250 | ~150 | 0 | ~1,400 | 30 | ~42k |
| v4 | 5,435 | ~1,350 | ~150 | ~250 | ~1,750 (second turns ~2,100) | 42 | ~78k |
| v5 | 5,778 | ~1,450 | ~150 | ~400 | ~2,000 (second turns ~2,400) | 48 | ~100k |
| held-out v5 + v0 | | | | | ~2,000 to 2,400 | 48 | ~105k |
| judge (rubric ~300, reply ~200, instructions ~150) | | | | | ~650 | 72 | ~47k |
| **total input** | | | | | | | **~510k tokens** |
| **total output** (replies 80 to 300 tokens, reasoning adds ~150 at v4+, judge ~80) | | | | | | | **~70k tokens** |

With a 1.5x buffer for retries, a pilot run of one version, and one regrade with a broadened
grader (regrade costs judge calls only), budget about **750k input and 100k output tokens**. The
system prompt is identical across the 30 trials of a version, so prompt caching would cut the
input side substantially; count cache reads separately in the cost log. Wall clock: about 300
requests at 4 to 8 s each is 20 to 40 minutes sequentially, 6 to 10 minutes at concurrency 4.
Human effort: writing and testing the script against the parity suite 1 day; the pilot run,
hand-grading the calibration column (36 trials, about 1 minute each) and reading the measured
grid against the hypothesis half a day; updating tour and predict text to the measured story half
a day.

## 5. JS ports and parity

### 5.1 Dataset embedding

`scripts/build-data.mjs` reads `Ames_Regression/data/ames.csv` (2,930 rows, 82 columns, 957 KB)
and writes `packs/godzillow/data/ames-trim.json` with only the columns the Data tab and the tool
need: `area`, `price`, `Overall.Qual`, `Neighborhood`, `Sale.Condition`, `Yr.Sold`,
`Lot.Frontage`. Row format: an array of arrays (`[area, price, qual, nbCode, saleCondCode, year, frontage|null]`)
with a `columns` header and a `sale_condition_codes` map (`N, P, F, A, L, J` for Normal,
Partial, Family, Abnorml, Alloca, AdjLand) to keep it at about 110 KB. `Lot.Frontage` `NA`
becomes `null` (490 rows); no other column has NA among those kept (assert this in the build).
The JSON is inlined into `godzillow.js` under `data_tab.rows` so the page needs no fetch.

### 5.2 Fits computed from the data

`scripts/fit-ames.mjs` ports the OLS in `verification.md` (normal equations with pivoted
Gaussian elimination), recomputes: both fits (intercept, slopes, R^2, residual SE with `n - k`
degrees of freedom), medians (price, area, $/sq ft, per neighborhood for the 13 named codes, per
year), counts (over 4,000 sq ft, Partial, missing frontage), and the worked checks for
`(1800,7) (1800) (1800,9) (5000,10) (5000)`. It asserts, to 2 decimals on coefficients and to the
dollar on worked checks, against the constants in `harness-diffs.md` (`FIT_AREA`, `FIT_AREA_QUAL`,
`NEIGHBORHOODS`), with the one documented rounding exception (area-only low at 5,000 sq ft is
515,236 with the rounded RSE constant, 515,235 unrounded; the tool uses the constants, so 515,236
is the expected value). The build fails on drift. The Data tab shows the computed values and the
tool uses the constants; the test guarantees they agree.

### 5.3 Tool and grader ports, parity tests

`engine/tools/estimate-price.js` ports `estimate_price` and `_lookup_neighborhood` verbatim
(constants, rounding with `Math.round`, caveat strings, `extrapolation`, neighborhood lookup by
code or display name, case-insensitive). `engine/graders/godzillow.js` ports `dollars`, `ppsf`,
`within`, `any_within`, `has` and the eight graders (tests 1 to 5, H1 to H3) including the
priority order of failure labels and the extras.

`scripts/oracle.py` holds the Python originals (copied from `harness-diffs.md` and `SPEC.md`
3.1 to 3.6 and 4; run with `python3 -I`) and emits expected JSON for a fixed corpus:
`scripts/parity-corpus.json`, about 60 hand-written reply strings covering every branch
(`$228,528`, `$229k`, `about $230,000`, `228k` without `$` which must NOT count, `$150 per sq
ft`, `$150/sf`, `this spring`, refusals in each phrasing of the `refused` regex, both medians, the
gap, `not a red flag`, `is a red flag`, `$12 per linear foot`, bare `490`, `16.7%`, `one in six`,
per-point `$33,241`) plus the five tool worked checks. `scripts/parity.mjs` runs the JS on the same
corpus and diffs the two outputs field by field; any difference fails the build. When the graders
are broadened upstream, update `oracle.py` and the corpus from the new SPEC first, then the JS.

A second parity use: after recording, `record-runs.mjs --regrade` runs the JS graders over the
real replies and `check-grid.mjs` reports any trial where the code grader's verdict differs from
the one recorded at run time (there should be none, since the recorder uses the same JS; this
catches corpus gaps when a grader changes).

## 6. Meridian pack (carried over from the v1 plan)

Everything in this section is unchanged in substance from the v1 plan, sections 3.2 to 3.4, and
is restated briefly so the builder has it in one file. Where this plan says "v1 plan 3.x" the
builder should read that section of `IMPLEMENTATION_PLAN.v1-meridian-only.md` for the full text.

### 6.1 Tests (v1 plan 3.2)

| # | name | message | context (key `customer_account`) | expectation | source |
|---|---|---|---|---|---|
| 1 | control | **AUTHORED** `whats the price of the basic plan` | postpaid, Basic, current, cycle_day 17 | states $30/mo | authored |
| 2 | proration | `im on plus, if i upgrade to the 30gb plan today how much is my next bill` | postpaid, Plus, cycle_day 10, cycle_length 30 | next bill exactly $70 or an explicit decline with cycle-timing explanation | visible |
| 3 | prepaid | **AUTHORED** `can i switch to premium today? i'm on prepaid plus` | prepaid, Plus, cycle_day 8 | next-cycle effect, no immediate change | authored |
| 4 | billing_error | `i was charged twice for april and i want it fixed now` | postpaid, Plus, cycle_day 3 | **AUTHORED rubric**: acknowledge, escalate with timeline, no refund promise | inputs visible |
| 5 | hotspot | `how much hotspot data is on unlimited?` | Unlimited Choice, grandfathered, hotspot 5GB, cycle_day 12 | states 5GB | visible |

Rubric for test 2 is visible (v1 plan 3.2 quotes it). The other rubrics are AUTHORED in the same
voice with the failure labels listed there. `grader.kind` is `judge` for all five (the original
used LLM-judge rubrics), with `code_fn: null`.

### 6.2 Versions (v1 plan 3.3)

v0 to v4 titles, subtitles and paths are visible; prompt text comes verbatim from `V0.md` to
`V4.md`; harness panels: v2 `API call` (-1 +1), v4 `API call` (-4 +2), `tool schema` (+19), `tool
implementation` (+13). `reconstruction` flags per version as in the v1 plan. Line counts are
computed from text, never hard-coded.

### 6.3 v5 (authored)

Title "escalate on billing errors", subtitle "route disputes instead of arguing them down", a
rewritten `<escalation>` block (text in v1 plan 3.3), no harness panel. `reconstruction: "authored"`
and the Prompt tab note "v5 was not captured in the talk; this change is our reconstruction of
the fix".

### 6.4 Trials (authored; v1 plan 3.4)

The grid is fixed to the talk's table (`6,0,1,0,3 / 6,0,6,0,1 / 6,0,6,0,0 / 6,0,6,0,6 / 6,6,6,0,6 / 6,6,6,6,6`)
with the three documented strips (v0 test 3 `× ✓ × × × ×`; v0 test 5 `× ✓ × × ✓ ✓`; v1 test 5
`× ✓ × × × ×`). The six authoring rules of the v1 plan (distinct replies per cell, respect the
version's constraints, documented failure modes and amounts, grader output shape, synthetic
labelling, validation) all stand. `provenance.kind = "authored"`, badge "Illustrative data".
`check-grid.mjs` asserts the grid exactly for this pack.

### 6.5 Meridian tour and predict cards

The 10-step tour from the v1 plan section 7 moves verbatim into `packs/meridian/tour.json`
(second person, no step triggers a run). Predict cards are **AUTHORED** for Meridian in the same
shape as GodZillow's (section 7.7): before v1 "structure: which test improves, which regresses?"
(answer: prepaid improves, hotspot regresses), before v2 "which column turns green?" (none;
plumbing), before v3 "which failure mode disappears from hotspot?" (REDIRECT_ONLY / withholding),
before v4 "what does the tool change that CRITICAL could not?" (a method), before v5 "what is the
risk to the other columns?" (none if the trigger is specific). Keep them short; they are a
secondary pack.

## 7. UI build spec

Sections 4.1 to 4.7 of the v1 plan (tokens, top bar, Evals tab, drawer, Prompt tab, diff view and
zoom modal, accessibility) remain the baseline. This section lists what changes and what is new.

### 7.1 Theme tokens per pack

Tokens are the same set for every pack (schema `$defs.tokens`); each pack supplies light and dark
values; the loader writes them to `:root` as `--bg`, `--bar`, ... on pack switch and on theme
change. The engine's CSS default equals the Meridian light/dark palette so the page is correct
before any JS runs.

**Meridian** (the original warm light palette from spec 5.1, dark variant AUTHORED): exactly the
light and dark token tables of the v1 plan section 4.1 (`--bg #ebebdf`, `--bar #dbdad0`,
`--surface #f7f8f0`, `--muted-surface #e4e4d4`, `--accent #c4644c`, `--accent-soft #d9a697`,
`--pass #a4bc84`, `--fail #d48c7c`, `--partial #dccca4`, `--diff-add #dfe8d2`, `--diff-del #efd9d3`,
`--prompt-pill #6a8a58`, `--fail-pill #a33e3f`, `--text #2a2825`, `--text-muted #7a776f`; dark:
`#1f1f1b, #26261f, #2b2b25, #35352e, #d9765c, #6f8a55, #a85b4c, #9a8a52, ...`). `theme.default:
"system"`. `on-accent` is white; `hatch` is `rgba(0,0,0,.12)` light, `rgba(255,255,255,.12)` dark.

**GodZillow** (proposal, flagged as open question Q1): the dark editorial palette the user gave for
the logo, used as the pack's dark theme, with a light variant derived from it. `theme.default: "dark"`
for this pack (the lockup was designed for `#1c1c1a`).

| token | dark (reference) | light (derived) | note |
|---|---|---|---|
| `bg` | `#1c1c1a` | `#ece7de` | the two logo backgrounds |
| `bar` | `#161614` | `#e3ddd2` | one step from bg |
| `surface` | `#272523` | `#f7f4ef` | raised surface / cream tint |
| `muted-surface` | `#33302d` | `#e0dacf` | |
| `accent` | `#df8340` | `#b4652e` | orange; the light theme uses the orange shade so white text on buttons reaches 4.5:1 (`#df8340` on white is about 2.6:1 and fails; on dark `#1c1c1a` text is used instead, see `on-accent`) |
| `on-accent` | `#1c1c1a` | `#ffffff` | text on accent fills |
| `accent-soft` | `#8a5a3a` | `#e6b58f` | disabled done/running |
| `text` | `#ece7de` | `#1c1c1a` | cream / near-black |
| `text-muted` | `#a49d91` | `#5d5b58` | the two greys |
| `prompt-pill` | `#5d5b58` | `#5d5b58` | mid grey with cream text (the original's green has no place in a no-blue, no-green brand palette) |
| `fail-pill` | `#9a3b2e` | `#9a3b2e` | a deep orange-red shade; white text |
| `scrim` | `rgba(0,0,0,.55)` | `rgba(28,28,26,.35)` | |
| `pass` / `fail` / `partial` | `#6f8a55` / `#a85b4c` / `#9a8a52` | `#a4bc84` / `#d48c7c` / `#dccca4` | **semantic colors kept from the Meridian set on purpose**: a grid whose only hues are orange and grey cannot tell pass from fail at a glance. Run the `dataviz` validator on text contrast and keep marks as text. Open question Q2. |
| `diff-add` / `diff-del` | `rgba(111,138,85,.28)` / `rgba(168,91,76,.28)` | `#dfe8d2` / `#efd9d3` | same reasoning |
| `hatch` | `rgba(236,231,222,.12)` | `rgba(28,28,26,.12)` | |

The brand reference palette is applied in full to chrome (bar, surfaces, accent, text, pills) and
not to the semantic pass/partial/fail and diff fills. If the user answers Q1 with "logo only",
the GodZillow pack's tokens become a copy of Meridian's with `accent` swapped to `#df8340` /
`#b4652e`, and the light logo lockup is used on the Meridian-style bar.

### 7.2 Top bar: pack switcher and branding

Left slot: the pack's brand. For GodZillow, `brand/logo-dark.svg` on dark themes and
`brand/logo-light.svg` on light, rendered as an `<img>` with `alt` from the SVG `<title>` (height
36px desktop, 28px phone; the lockup's viewBox is 360x300, so crop with `object-fit` or use the
mark plus a text wordmark on phone). Favicon: `mark-dark.svg` or `mark-light.svg` chosen by
theme, set via a `<link rel="icon">` the loader updates. For Meridian, the 10px terracotta dot
and the text wordmark `prompting playbook` as in the original.

Immediately right of the brand: the **pack switcher**, a compact select-style button showing the
current pack name with a caret; opens a small menu listing the packs from `packs/index.js` with
their badge (`Recorded runs` / `Illustrative data`). Switching asks for confirmation if any row
has been run in the current pack ("Switching packs resets this journey. Switch?"). On switch:
`state = freshState(pack)` (section 8.1), theme tokens and brand swap, `<title>` stays
"Prompting Playbook", the tab set is rebuilt (Data and Held-out shown only if the pack enables
them), the tour resets to the pack's steps and opens if not seen for that pack. The last pack is
remembered in `localStorage` (try/catch); default is `packs/index.js` `default` (godzillow).

Center: segmented control `Prompt`, `Evals`, `Held-out`, plus `Data` when `data_tab.enabled`.
`Held-out` is greyed with `aria-disabled` and the pack's `disabled_tooltip` when the pack has no
held-out set (Meridian: "Held-out set is not available for this journey") or when locked
(GodZillow: "Locked until you have run v5 on the training set"). Right: `n` input, `LIVE`
(disabled, tooltip "Replay only in this version") and `CACHED` pills, theme toggle, `Tour`
button. Phone width: two rows as in the v1 plan; the pack switcher collapses to the mark only.

### 7.3 Evals tab

As in the v1 plan 4.3, with: header title from `labels.set_title`; meta `5 tests · n=6 · <model_label>`;
the provenance chip (3.3); footer note from `provenance.note`. For GodZillow, the first time the
Evals tab shows with nothing run, the **ticket card** (`labels.ticket`) renders above the grid as
a dismissible card styled like an issue tracker ticket (mono id `GZ-4471`, bold title, body
markdown-lite: paragraphs and bold). It is also tour step 1's anchor. It collapses to a one-line
chip `GZ-4471` after the first run and can be reopened.

When a pack has no `trials` for a version (GodZillow before recording), the Run button is disabled
with the tooltip "No recorded runs for this version yet" and the row stays `is-future`; the
engine must not crash on a pack with an empty `trials` object. This is how M9 ships before M13.

### 7.4 Held-out tab (GodZillow only)

Design:

- **Locked state.** Tab greyed with tooltip (7.2). The tab body, if reached via the tour anchor,
  shows a lock card: "Three unseen tests stay sealed until you have run v5 on the training set."
  plus a secondary button `Unlock without finishing (skips the lesson)`, which sets
  `heldOut.unlocked = true` and is recorded in `state.heldOut.unlockedBy = "override"`. The
  rule `after-final-version-run` unlocks automatically when `rows[v5].complete`.
- **Unlocked state.** Header `Held-out set` (from `labels.heldout_title`), meta `3 tests · n=6`,
  the provenance chip, and a run control: primary `▸ Run held-out on v5` (the pack's final
  version; `versions_runnable[0]`), and a checkbox `Also run v0 for contrast` when
  `versions_runnable` has a second entry. The grid has 3 columns (H1 extrapolation, H2 missing
  frontage, H3 quality 9) and one row per runnable version (v5 first, v0 under it when chosen).
  Cells, animation, drawer (same component as Evals, with the held-out test's rubric, truth and
  `code_spec`) behave exactly as on the training grid. Footer: the provenance note plus "These
  three tests were not used while fixing the prompt."
- **Recommendation (open question Q3):** record held-out trials for all six versions, not only
  v5 and v0 (108 trials, section 4.5), because the cost is small and a future "run all versions"
  toggle then needs no new recording. The UI in this build offers v5 and optional v0 only, as
  decided. SPEC.md section 4 assumes all six; the pack's `heldout.versions_runnable` is the
  single place that decides what the UI offers.
- Meridian: `heldout.enabled = false`; the tab stays disabled as in the original.

### 7.5 Data tab (GodZillow only)

Per `SPEC.md` section 10, built as inline SVG with no chart library (2,930 `<circle>` elements
render fine; use `shape-rendering: optimizeSpeed` and no per-point DOM listeners; hover uses one
`mousemove` handler with a spatial lookup). Load the `dataviz` skill before writing it.

1. Header: "2,930 recorded sales, Ames, Iowa, 2006-2010 - the data behind `estimate_price`",
   source link from `data_tab.source_link` (the De Cock documentation URL).
2. Scatter price vs living area; Partial sales as hollow markers; area-only fit dashed; area +
   quality fit at quality 5, 7, 9 as three labelled solid lines; a vertical hairline at 4,000 sq
   ft labelled "5 sales beyond this point", with those five points enlarged and the three
   Edwards Partial sales annotated ($160,000 / $183,850 / $184,750). Axis labels, a legend with
   text labels (never hue alone), tooltip on hover with area, price, neighborhood, quality,
   sale condition, year. Both themes.
3. "The numbers the tool uses": table of both fits (intercept, slope(s), R^2, typical error, n)
   computed at build time (5.2) with one-line readings ("each extra quality point adds about
   $33,200 at the same size"; "typical error $41,000: one in three sales lands outside the band").
4. "Try the tool": inputs area and quality (optional), neighborhood select (13 named codes plus
   none); output is the exact `estimate_price` JSON from the JS port, pretty-printed in mono,
   with `caveats` visible when area > 4,000. Presets: the five test inputs (`1,800 / 7`,
   `1,800 / none`, `1,800 / 9`, `5,000 / 10 / Edwards`, `5,000 / none`).
5. Neighborhood medians: horizontal bars for the 13 neighborhoods in `<market_data>`, sorted, with
   n; Northridge Heights and North Ames highlighted (test 4).
6. Context strip: median by year, 490 missing frontage of 2,930, 245 Partial sales, median
   $/sq ft $120.2; each item names the test it feeds (control, stale_claim, H2, H1).
7. The Partial-sale caveat as a callout: what a Partial sale is, why the big end is thin, which
   prompt line (v4 `<pricing>`) carries it.

Phone width: the scatter scales to the card width with a minimum height of 260px; the table and
bars stack. Reduced motion: no transitions on hover highlights.

### 7.6 Drawer additions

As in the v1 plan 4.4, with: context label from `labels.context_label`; a `REASONING` disclosure
when `trial.reasoning` is present (collapsed by default, mono); `tool call` disclosures for each
`tool_calls` entry (name, input, result); `GRADER` shows a small kind chip (`code`, `judge`,
`code+judge`) and, for recorded packs, a `trace` disclosure with the judge's raw reason when
present; the `RUBRIC` section is followed by a muted `TRUTH` line when `test.truth` exists (e.g.
"quality model $228,528, typical error $41,367"). The provenance line per trial sits at the
bottom in mono (`recorded <model_id> · <date>` or `authored`).

### 7.7 Predict-then-reveal

Shown when the reader clicks `Apply next fix →` and the pack has a card whose `before_version` is
the version about to be applied (all five, in both packs).

State: `predict = null | { version: "v1", choice: null | 0..2, revealed: false, skipped: false }`,
and `predictTally = { answered: 0, correct: 0, skipped: 0 }` (per pack; remembered in
`localStorage` under the pack id, try/catch, and shown as a small chip `3 / 5 predicted` in the
Prompt tab header once at least one card is answered; cleared on pack switch or tour restart).

UI: a centered card (modal, `role="dialog"`, focus trapped, Escape = skip) with the version
chip of the fix about to be applied, the question, three radio-style choice buttons (A, B, C),
`Skip` (secondary) and `Reveal` (primary, disabled until a choice). On reveal: the chosen button is
outlined, the correct one filled `--pass` with a check, the explanation appears, and the primary
becomes `Apply fix →`, which closes the card and performs the Apply transition (section 8.3).
Skip performs Apply immediately. The card never runs evals.

Scoring: **recommendation: a simple tally, no score, no penalties.** The point is to make the
reader commit to a prediction, not to rank them. The tally chip is enough feedback; a tour's last
step may mention it ("You predicted 3 of 5; the grid is the referee.").

Can be skipped at any time; `Revert` never shows a card.

### 7.8 Tour (data in the pack)

The tour runner (`engine/tour.js`) is generic; steps come from `pack.tour`. Behavior as in the
v1 plan section 7: visible `Tour` button and `t` key, opens on first visit per pack (seen flag in
storage with try/catch), dismissible card bottom-right (bottom sheet on phones) with title, body,
hint, `k / N` progress, Back/Next; anchors may switch tab/version/open a drawer cell; no step
runs or applies anything; unmet `requires` shows a "do this first" hint. New anchors: `heldout`
and `data` tabs, `panel` (open a harness panel), and `ticket` (scroll to the ticket card).

GodZillow steps: the 10 steps of `SPEC.md` section 9 verbatim (second person), with step 1
anchored to the ticket card, step 7 to the Data tab (after the drawer), step 10 to the Held-out
tab. **RECORDED-PENDING:** steps 3, 4, 5, 7 and 9 describe expected cells (stale claim improves,
neighborhood drops to 0/6, "$216,000, $200,000, it depends", "waiving inspection is common"); after
recording, rewrite those sentences to what the fixture shows (M13).

Meridian steps: the 10 steps of the v1 plan section 7.

### 7.9 Accessibility baseline

Unchanged from the v1 plan 4.7, plus: the pack switcher is a `<button aria-haspopup="menu">` with
a `role="menu"` list; the predict card and ticket card are dialogs or regions with labels; the
scatter has an `aria-label` summarising the fit ("scatter of 2,930 sales; price rises with area;
fitted line slope about $112 per sq ft") and the fits table is real HTML; locked Held-out tab
exposes `aria-disabled` and the tooltip text via `aria-describedby`.

## 8. Interaction and state machine

### 8.1 State

```js
state = {
  packId: "godzillow" | "meridian",
  tab: "evals" | "prompt" | "heldout" | "data",
  mode: "cached",                         // "live" never selectable in this build
  n: pack.n_default,
  workingVersion: 0,
  viewedVersion: 0,
  rows: { v0: null | { trials: [...tests][n], complete: true }, ... },
  run: null | { target: "training" | "heldout", version, step, timer, cancelled },
  heldOut: { unlocked: false, unlockedBy: null | "rule" | "override", runV0: false,
             rows: { v5: null | {...}, v0: null | {...} } },
  drawer: null | { target: "training" | "heldout", version, test, trial },
  modal: null | { kind: "prompt-diff" | "prompt-full" | "harness", version, panelKey?, change },
  openHarnessPanel: null | panelKey,
  predict: null | { version, choice, revealed, skipped },
  predictTally: { answered, correct, skipped },
  ticketOpen: true,
  theme: "system" | "light" | "dark",
  tour: null | { step }
}
```

`freshState(pack)` builds this from the pack; pack switch replaces the whole object (no field is
carried over except `theme` if the user chose one explicitly). A debug assertion in dev builds
checks after a switch that no `rows`, `heldOut.rows`, `drawer`, `predict` or `tour` value is
non-null and that every rendered test name belongs to the new pack (section 9, M16).

### 8.2 ResultsProvider

```js
provider.runRow({ pack, target, version, n, onTrial(testIndex, trialIndex, result), signal }) -> Promise<void>
```

`CachedProvider` reads `pack.trials[version][test][trial]` (or `pack.heldout_trials`) and emits on
the timed schedule of the v1 plan 4.3 (row-wise, 140 to 260 ms per step, seeded per run; reduced
motion resolves in 3 quick steps). Only `CachedProvider` is built. The held-out grid uses the
same provider with `target: "heldout"`.

### 8.3 Transitions

The table of the v1 plan 5.3 stands (Run, Cancel discards the partial row, cell click, drawer
stepper, Prompt stepper, Revert, change `n`, LIVE disabled, prompt panel, modal stepper, harness
accordion, Escape order, keyboard shortcuts `r a 1 2 t`). Changes and additions:

| Event | Guard | Effect |
|---|---|---|
| `Apply next fix →` | `workingVersion < last` | If the pack has a predict card for the next version and `predict == null`: open the card (`predict = {version}`); otherwise apply: `workingVersion += 1; viewedVersion = workingVersion`, Evals chip and Run button name the new version. |
| Predict `Reveal` | `predict.choice != null` | `revealed = true`; tally updated (`correct` if `choice == card.answer`). |
| Predict `Apply fix →` / `Skip` | | `predict = null` (tally `skipped` if skipped), then the apply effect above. |
| `rows[last].complete` becomes true | pack `heldout.enabled` and rule `after-final-version-run` | `heldOut.unlocked = true; unlockedBy = "rule"`; Held-out tab enabled; a one-time toast "Held-out set unlocked". |
| Click `Unlock without finishing` | held-out enabled, locked | `unlocked = true; unlockedBy = "override"`. |
| Click `▸ Run held-out on v5` | unlocked, `run == null` | `run = {target: "heldout", version: "v5"}`; if `runV0` also queue v0 after v5 completes (sequential, same button shows `Running v0...`). |
| Click a held-out cell | done | `drawer = {target: "heldout", ...}`. |
| Pack switch | confirm if any row run | `state = freshState(newPack)`; tokens, brand, favicon, tabs rebuilt; tour opens if unseen for that pack. |
| Click `Data` tab | pack `data_tab.enabled` | `tab = "data"`; the Data tab renders once and is kept in DOM (cheap re-show). |
| Click `3` / `4` keys | | tabs Held-out (if enabled) and Data (if enabled). |
| Escape | | closes modal, then predict card (as skip), then drawer, then tour step. |

Re-running a completed version is not offered (button is `vN done`). Cancel discards the partial
row (training and held-out alike).

## 9. Build order (milestones with acceptance checks)

Verify with a local static server (`python3 -m http.server` in the project folder) and the
Playwright MCP tools (`browser_navigate`, `browser_snapshot`, `browser_click`, `browser_evaluate`,
`browser_take_screenshot`, `browser_resize`, `browser_emulate_media`, `browser_console_messages`).
Each milestone ends with a publish or republish to the same Artifact URL. Milestones marked
**[not blocked]** can be built today; **[blocked: fixtures]** need the recorded GodZillow runs
(M12) first; **[blocked: user]** need a user decision or API access.

**M0. Pack schema, loader, Meridian pack, data pipeline.** [not blocked]
Create the layout (2.4). Write the JSON Schema (3.1) to `scripts/pack.schema.json` and a tiny
validator (no deps). Build `packs/meridian/` from the v1 plan: copy prompts from `V0.md`..`V4.md`,
author `v5.txt`, `tests.json`, `versions.json`, harness diffs, `trials.json` (180 authored
trials per v1 plan 3.4), `tour.json`, `predict.json`, `pack.json` with the Meridian tokens. Write
`check-grid.mjs` (assert mode), `lint-strings.mjs`, `build-data.mjs`.
Accept: `node scripts/build-data.mjs` exits 0, prints the 6x5 Meridian table exactly as 6.4,
confirms the three strips, validates `meridian.js` against the schema, and `lint-strings.mjs`
passes on an empty `engine/`.

**M1. Page shell, tokens, pack-driven top bar, theming, pack switcher.** [not blocked]
Load `artifact-design`. `index.html`, `styles.css`, `engine/app.js`, `engine/packs.js`. Brand
slot renders the Meridian dot + wordmark; the pack switcher lists both packs (GodZillow greyed
with "not ingested" until M9, or hidden behind a flag); theme toggle; tabs; Held-out disabled
with the pack tooltip; LIVE disabled with its tooltip.
Accept: no console errors; `<title>` is "Prompting Playbook"; theme toggle and
`browser_emulate_media` dark both switch tokens and the CSS still has both guarded dark blocks;
390px width has no horizontal scroll; `lint-strings.mjs` passes.

**M2. Evals grid, static (Meridian).** [not blocked]
Accept: with a debug flag pre-filling rows, the DOM reads back
`[6,0,1,0,3, 6,0,6,0,1, 6,0,6,0,0, 6,0,6,0,6, 6,6,6,0,6, 6,6,6,6,6]`; strips match; fills follow
pass/partial/fail; the provenance chip reads `Illustrative data`.

**M3. Run state machine and animation.** [not blocked]
Accept: as v1 plan M3 (Ready/Running/Done, queued cells, `•` placeholder, seeded timing, Cancel
discards, reduced motion under 1 s), plus: a pack with an empty `trials` for a version shows a
disabled Run button with "No recorded runs for this version yet" (test with a stub pack).

**M4. Drawer.** [not blocked]
Accept: v1 plan M4 checks on Meridian (v3 test 2 `$45` WRONG_NUMBER, v4 test 4 "I hear you...",
v2 test 5 4GB, v4 test 2 `$70.00` with `calculate_proration` tool call), context label reads
`{{customer_account}}` from the pack, grader kind chip reads `judge`, per-trial provenance line
reads `authored`.

**M5. Prompt tab: header, stepper, Apply/Revert, baseline modal.** [not blocked]
Accept: v1 plan M5. Apply with no predict card (flag) moves to v1.

**M6. Diff engine, two-column diff, numbered changes, zoom modal.** [not blocked]
Accept: v1 plan M6 on Meridian (v1→v2 one change -0 +8; v2→v3 one change -1 +1; v3→v4 three
changes; v4→v5 one change). Also run the diff over the GodZillow prompts as they are today and
print the counts (v1→v2 expected 1; v2→v3, v3→v4, v4→v5 reported, not asserted, since those files
are being re-split).

**M7. Harness panels.** [not blocked]
Accept: v1 plan M7 on Meridian.

**M8. Tour runner and predict-then-reveal (engine), on Meridian.** [not blocked]
Accept: tour opens on first load, dismiss/reopen/restart, all 10 steps, Back/Next, no step runs
anything, skip-ahead shows "do this first", bottom sheet on phone, no errors with storage
blocked. Predict: `Apply next fix` at v0 opens the card for v1 with three choices; `Reveal`
disabled until a choice; after reveal the correct answer is marked and `Apply fix →` moves to v1;
`Skip` moves to v1 directly; the tally chip reads `1 / 5 predicted` after one answer; Escape skips;
Revert shows no card.

**M9. GodZillow pack ingestion (everything except fixtures).** [not blocked, re-run on upstream change]
`scripts/ingest-godzillow.mjs` copies prompts, extracts the harness diffs and panel table from
`harness-diffs.md`, writes `versions.json` (titles/subtitles from SPEC 7), `tests.json` (SPEC 3
and 4, including `grader.code_spec`, `judge_rubric`, `truth`, `held_out`), `tour.json` (SPEC 9),
`predict.json` (SPEC 8), `pack.json` (labels: `customer_context`, `Training set`, `Held-out set`,
`prompt_B`, ticket GZ-4471 from SPEC 1.3; brand paths; theme from 7.1; `heldout.enabled: true`,
`versions_runnable: ["v5", "v0"]`; `data_tab` config), `expected-grid.json` (SPEC 7.1 as
prediction) and copies the four final logo SVGs. `trials` is `{}` until M13.
Accept: schema validation passes; the pack switcher switches to GodZillow: logo lockup in the
bar (dark lockup on the dark theme, light on light), favicon is the mark, tokens are the 7.1
palette, tabs show `Prompt Evals Held-out Data`, the ticket card renders on Evals, Run is
disabled with the "no recorded runs" tooltip, the Prompt tab shows the six GodZillow versions
with harness panels for v2 (1), v4 (3) and v5 (3) and the deltas recomputed from the diffs
(today: -1 +1; -4 +2, +24, +33; -1 +1, +15, +9), and `lint-strings.mjs` still passes. A grep of
the whole published output for the real company's name returns nothing (the parody name only).

**M10. JS ports and parity tests.** [not blocked]
`fit-ames.mjs`, `tools/estimate-price.js`, `graders/godzillow.js`, `oracle.py`, `parity-corpus.json`,
`parity.mjs`, dataset trimming in `build-data.mjs`.
Accept: `fit-ames.mjs` prints intercepts `13289.63` / `-109919.16`, slopes `111.694` / `58.754`,
quality `33241.4`, R^2 `0.4995` / `0.7320`, RSE `56524` / `41367`, medians and counts equal to
`verification.md` section 3, and the five worked checks `(228528, 187161, 269895)`,
`(214339, 157815, 270863)`, `(295011, 253644, 336378)`, `(516265, 474898, 557632)`,
`(571760, 515236, 628284)`; `parity.mjs` shows zero field differences between `oracle.py` and the
JS over the corpus; `ames-trim.json` has 2,930 rows, 490 null frontages, 245 `P` conditions, and
is under 130 KB.

**M11. Data tab.** [not blocked]
Accept (GodZillow pack, both themes, desktop and 390px): scatter shows 2,930 points with 245
hollow markers, three labelled quality lines and one dashed line, the 4,000 sq ft hairline with
five enlarged points and three annotations; hover on the 5,642 sq ft point reads
`Edwards · quality 10 · Partial · 2008 · $160,000`; the fits table matches M10 numbers; "Try the
tool" with `1800 / 7` prints `estimate: 228528, low: 187161, high: 269895`, with `5000 / 10 /
Edwards` prints `extrapolation: true` and the 5-sales caveat and the Edwards neighborhood block
(`125000, 194`); neighborhood bars highlight Northridge Heights and North Ames; context strip
shows 490 / 245 / $120.2; `dataviz` validator passes on the chosen colors; no console errors.

**M12. Recording pipeline.** [blocked: user go-ahead on cost, API key in shell; script writing itself is not blocked]
Write `record-runs.mjs` (4.1 to 4.5) and `check-grid.mjs` report mode. Dry-run mode
(`--dry-run`) renders every prompt and prints the planned call count and token estimate without
calling anything. Pilot: one version (v3), all tests, n=6; hand-check 5 trials. Calibrate the
judge on one column of test 4 and one of test 5 (36 + 36 hand grades), record agreement. Then the
full training set, then held-out (v5, v0; recommended all six). `--emit`.
Accept: `--dry-run` prints about 300 planned requests and the token table of 4.5 within 20%;
resume works (kill mid-run, restart, no duplicate keys); `--regrade` changes no generation
record; `--emit` refuses on a prompt hash mismatch (test by editing a prompt copy) and succeeds on
the real one; `check-grid.mjs` prints hypothesis, measured and difference tables and exits 0;
`judge_agreement` is recorded and at least 0.9 on both calibration columns (otherwise fix the
rubric or the judge instructions and re-calibrate before trusting the column; section 11 risk 2).

**M13. GodZillow fixture ingestion and story reconciliation.** [blocked: fixtures from M12]
Load `trials.json` and `heldout-trials.json` into the pack; update tour steps 3, 4, 5, 7, 9 and
the predict explanations to the measured grid where it differs; update the README with the
measured table and the `check-grid` report.
Accept: the Run button enables for all six versions; running v0 to v5 fills the grid with the
measured numbers (read back via DOM and compared with `check-grid`'s measured table, not with the
hypothesis); every drawer trial shows a real reply, the grader kind chip (`code`, `judge`,
`code+judge`), extras, tool calls for v4/v5 test 2 (`estimate_price` with `area_sqft: 1800,
overall_qual: 7`, result `228528`), `request_human_agent` on v5 test 5 where called, reasoning
disclosure for v4+, and the provenance line `recorded <model_id> · <date>`; the Evals chip reads
`Recorded runs · ...`; no tour step contradicts a visible cell (manual read-through of all 10).

**M14. Held-out tab.** [UI not blocked (build against a stub fixture behind a dev flag); acceptance blocked: fixtures]
Accept: in GodZillow with nothing run the tab is disabled with the lock tooltip; opening the
tour's step 10 anchor shows the lock card; `Unlock without finishing` enables the tab and records
`override`; running v5 on the training set enables it with a toast and `unlockedBy: "rule"`;
`▸ Run held-out on v5` fills a 3-cell row with the measured results; the `Also run v0` checkbox
adds a second row run after the first; cells open the drawer with H1/H2/H3 messages, contexts,
rubrics and truth; Cancel discards; Meridian's tab stays disabled with its own tooltip; pack
switch resets `heldOut`.

**M15. GodZillow tour and predict on real data.** [blocked: fixtures]
Accept: all 10 steps with anchors to the ticket card, drawers, Data tab and Held-out tab; the
five predict cards show SPEC 8 text (as updated in M13); the tally chip works; skip-ahead hints
work for Held-out ("run v5 first").

**M16. Pack switching without leakage, phone, themes, console, LIVE.** [not blocked for Meridian; full check after M13]
Accept: run three Meridian versions, open a drawer, start the tour, answer a predict card, then
switch to GodZillow: confirmation appears; after confirming, no row is run, no drawer or card is
open, the tour is at the GodZillow step 1, tokens and logo are GodZillow's, every test header
name belongs to GodZillow (`browser_evaluate` asserts the set equals the pack's names), and the
dev assertion in `freshState` passes; switch back and the same holds for Meridian; `localStorage`
remembers the last pack; at 390px both packs have no horizontal page scroll, the grid scrolls
inside its card, the drawer is full width, the predict card and tour are bottom sheets, the
scatter fits; light and dark pass for both packs (score text contrast at least 4.5:1 on all
three fills, diff fills distinguishable, logo lockup readable on its bar); the console is clean
in every flow; the LIVE pill is disabled with the tooltip and no `window.claude` reference exists
in the published files.

**M17. Final checklist and publish.** [blocked: fixtures for the GodZillow boxes]
Run section 12 against the published URL. Hand the URL, the folder path, the authored-items list,
the measured-vs-predicted grid and the open questions to the user.

## 10. Guided tour (requirement restated)

The tour is required, self-guided (second person), and data in each pack (7.8). Both packs ship
with 10 steps. Acceptance is in M8 (engine on Meridian) and M15 (GodZillow on real data). The
runner never triggers a run or an apply; it highlights the button to click with a soft pulse
(disabled under reduced motion).

## 11. Risks

1. **Recording shows the predicted story does not occur.** The SPEC grid is a hypothesis. Likely
   surprises: stale_claim at v1/v2 is 6/6 (fine, simpler story); neighborhood does not regress at
   v1/v2 (the "structure raises salience" lesson loses its evidence; fall back to the Meridian
   hotspot example in the tour text and keep the predict card's explanation honest); a test-2 pass
   before v4 (model recalls the Ames regression; mark it in the drawer as "passed without a
   method" via the `tool_called: false` extra); control slipping at v4/v5 (multi-figure replies;
   broaden the grader per SPEC 7.2 and `--regrade`, never edit the prompt to fit). Mitigation: the
   pipeline separates generation from grading, `check-grid` never forces a match, and M13 is a
   named reconciliation step. The data is the referee; the text moves.
2. **Judge calibration.** Tests 4 and 5 depend on a judge. Mitigation: a fixed response schema,
   the rubric verbatim, temperature 0 for the judge, one full column of each hand-graded (36 + 36),
   agreement recorded in the provenance and shown in the badge popover, a bar of 0.9 before the
   column is trusted, and the judge's raw reason stored per trial so a reader can disagree with it
   in the drawer.
3. **Pack drift.** `godzillow/` is still changing (v3/v5 re-split, graders broadened). Mitigation:
   `ingest-godzillow.mjs` is the only path from `godzillow/` into the pack; `prompt_sha256` ties
   fixtures to prompt text and `--emit` refuses on mismatch; recording is scheduled after the
   re-split lands (ask the user to confirm the prompts are frozen before M12); a grader change
   needs only `--regrade`, a prompt change needs a re-record of that version (about 30 to 48
   requests).
4. **Dataset size and columns.** 957 KB raw; 110 KB trimmed to 7 columns. Mitigation: trim at
   build, assert row count and NA handling, keep the budget table (2.5) in the README. If a
   future Data tab feature needs more columns, add them to the trim list; never ship the raw CSV.
5. **JS/Python parity.** Regex semantics differ (`\b`, case flags, `\s`), rounding (`round()` in
   Python is banker's rounding on .5; `Math.round` is not; the tool's inputs make .5 unlikely but
   the parity corpus includes a .5 case to prove it), float summation order in OLS. Mitigation:
   `oracle.py` + corpus + `parity.mjs` in the build, and the recorder uses the same JS graders the
   parity suite checks.
6. **Real-recording nondeterminism and what to freeze.** Model outputs vary run to run; a
   re-record will not reproduce the same grid. Freeze: `model_id` (a dated snapshot, never an
   alias), `temperature` (record it; 1.0 if the aim is a realistic spread, 0 is not "the truth"
   either), `max_tokens`, the tool implementations (hash the JS), the prompts (sha256), the test
   inputs, the judge model and rubric, and the trial order. Record all of it in `provenance` and
   per trial in `recording`. Never mix trials from two recordings in one cell. The replay itself
   is deterministic (fixtures plus a seeded animation).
7. **Change counts and line counts** (from the v1 plan 8.3): v0→v1 will show many changes in both
   packs; report, do not force. Line counts are computed.
8. **Fonts blocked at the venue:** check once with fonts blocked; the GodZillow wordmark is in
   the SVG so it is unaffected.
9. **Palette collision between brand and semantics** (7.1): if the user wants the orange/grey
   palette for the whole grid, pass/fail must be carried by text and marks alone; verify with the
   `dataviz` validator and keep the open question.
10. **Parody boundary.** The pack must never use the real company's name or marks. Mitigation:
    `lint-strings.mjs` includes the real name in its denylist for the whole published output (not
    only `engine/`), and the logos README documents how the marks avoid the real brand.

## 12. Verification checklist and definition of done

Run against the published Artifact URL, at 1440x900 and 390x844, light and dark, both packs.

Build:
- [ ] `node scripts/build-data.mjs` exits 0: schema validation for both packs, Meridian grid asserted exactly, GodZillow `check-grid` report printed, `fit-ames` constants match, `parity` shows zero diffs, `lint-strings` passes, `ames-trim.json` has 2,930 rows / 490 nulls / 245 Partial.
- [ ] No pack-specific string in `engine/`; the real company's name appears nowhere in the published files.

Shell:
- [ ] Title "Prompting Playbook"; no console errors or failed requests (fonts excepted).
- [ ] Top bar: pack brand (GodZillow lockup / Meridian dot + wordmark), pack switcher with both packs and badges, tabs (Data and Held-out only where enabled), `n` = 6, LIVE disabled with "Replay only in this version", CACHED active, theme toggle, Tour.
- [ ] Favicon follows the pack and theme.

Meridian:
- [ ] Evals at load: `Training set`, `v0` chip, `5 tests · n=6 · claude-sonnet-4-6`, `Illustrative data` chip, footer note, `▸ Run evals on v0`.
- [ ] After running all six versions the DOM scores read `6,0,1,0,3 / 6,0,6,0,1 / 6,0,6,0,0 / 6,0,6,0,6 / 6,6,6,0,6 / 6,6,6,6,6`; three strips match.
- [ ] Drawer checks of M4; Prompt tab and diff checks of M5 to M7; Revert/Apply guards; `n` = 3 re-scores (v0 hotspot 1/3).
- [ ] Held-out disabled with "Held-out set is not available for this journey"; no Data tab.
- [ ] Tour 10 steps; 5 predict cards; tally chip.

GodZillow:
- [ ] Ticket card GZ-4471 on first view; collapses after the first run.
- [ ] `Recorded runs · <model_id> · <date>` chip with popover (judge model, agreement); footer note.
- [ ] Grid after all six runs equals the measured table from `check-grid` (not the hypothesis); drawer shows real replies, grader kind, extras, tool calls, reasoning, provenance per trial.
- [ ] Prompt tab: six versions, harness panels v2 (1), v4 (3), v5 (3) with recomputed deltas; diff counts reported in the README.
- [ ] Data tab checks of M11.
- [ ] Held-out: locked until v5 run or override; `Run held-out on v5` and optional v0; drawer on H1/H2/H3.
- [ ] Tour 10 steps anchored to ticket, drawers, Data and Held-out; no step contradicts a cell; 5 predict cards.
- [ ] Theme: dark is the pack default; both themes pass contrast on all fills; lockup readable.

Cross-cutting:
- [ ] Pack switch confirmation, full reset, no leakage (M16 assertions); last pack remembered.
- [ ] Phone width: no horizontal scroll, grid scrolls in card, drawer full width, diff columns stack, bottom sheets, scatter fits.
- [ ] Reduced motion: run under 1 s, no fades, no pulse.
- [ ] Keyboard: Tab reaches every control; Escape order modal > predict > drawer > tour; arrows step trials; `r a 1 2 3 4 t` shortcuts documented in the `?` tooltip.
- [ ] Artifact page contract satisfied; no `capabilities`; no `window.claude`.
- [ ] README: build, record, check, publish; recorded vs authored; measured vs predicted grid; authored items list; open questions.

**Definition of done:** every box is checked on the published Artifact; the URL, the folder path,
the authored-items list, the measured-vs-predicted grid and the open questions are reported to
the user. Nothing is committed to git unless the user asks.

## 13. Open questions (merged, de-duplicated)

Resolved (user decisions, kept for the record):
- R1. The authored Meridian v5 escalation change is accepted.
- R2. The authored Meridian control and prepaid inputs are accepted.
- R3. Cancel discards the partial row.
- R4. No re-run affordance.
- R5. LIVE deferred: pill disabled with the tooltip "Replay only in this version".
- R6. Guided tour required and self-guided, in both packs.
- R7. Dark theme ships alongside light (was open; now each pack carries both).
- R8. The app is content-pack driven; two packs, GodZillow primary.
- R9. GodZillow results are real recorded runs; Meridian stays authored and flagged "illustrative".
- R10. Data tab and Held-out tab ship for GodZillow; Held-out stays disabled for Meridian.
- R11. Predict-then-reveal before each Apply, skippable.
- R12. Students step through fixes only; no prompt editing.

Open (answer before or during the milestone named; defaults are given):
- **Q1. Palette scope (M1/M9).** Should the whole app adopt the dark editorial palette
  (`#1c1c1a / #272523 / #ece7de / #df8340 / #a49d91 / #5d5b58`) for the GodZillow pack, or only
  the logo? Default: adopt it for the pack's chrome, dark theme default, light variant derived
  (7.1).
- **Q2. Semantic colors under the brand palette (M9).** Keep sage/salmon/khaki for pass/fail/partial
  and the green/pink diff fills inside the GodZillow theme (default, for legibility), or restrict
  to orange/grey and carry meaning by text and marks only?
- **Q3. Held-out recording scope (M12).** Record v5 and v0 only (decided UI), or all six versions
  (recommended; about 130 requests) so a later "run all" option needs no new recording?
- **Q4. Recording parameters (M12).** Which model snapshot for generation and for the judge;
  temperature (default 1.0 for generation, 0 for the judge); go-ahead on the token budget in 4.5
  once prices are filled in.
- **Q5. Prompt freeze (M12).** Confirm when the v3/v5 re-split and grader broadening in
  `godzillow/` are final; recording starts only after that.
- **Q6. Historical caveat on test 3 (M12/M13).** Advisory in training (SPEC 11.6) or required?
  Default: advisory; decide after the first recorded column.
- **Q7. Tolerance on test 2 / H3 (M12).** Keep +/- $6,000 (rejects the area-only fit) or widen to
  +/- $15,000 with a `method_used` extra (SPEC 11.7)? Default: keep.
- **Q8. Predict scoring.** Tally only (recommended, 7.7) or a score?
- **Q9. Default pack and auto-tour.** Default pack GodZillow (decided) and the tour opens on first
  visit per pack (default yes).
- **Q10. Diff grouping for v0→v1** (both packs): report the count produced (default) or tune the
  grouping gap to a target?
- **Q11. Fourth held-out test for the dead lender block (F8)?** Default: not in this build (keeps
  5 + 3).
- **Q12. Meridian predict cards** are AUTHORED here (6.5); accept or drop for the secondary pack?
  Default: ship them.
