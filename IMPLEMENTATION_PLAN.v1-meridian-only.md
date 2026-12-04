# Implementation plan: "prompting playbook" replay app

Status: plan for a coding agent (Opus). Nothing here is built yet. The agent that executes
this plan has none of the conversation that produced it, so this document is self-contained.
Every claim about the original app comes from the five source files listed in section 0.
Anything this plan adds beyond those files is marked **AUTHORED** (we invented it to fill a gap)
or **INFERRED** (the source files already flag it as a reading of the UI, not a visible fact).

## 0. Source files (read all of them before writing code)

All in `/home/elcasnix/Projects/Presentations/CSUMB/`:

| File | What it holds |
|---|---|
| `prompting-playbook-app.md` | Full documentation of the original demo app: layout, tabs, Evals grid and cell states, drawer, Prompt tab, harness panels, diff views, sampled hex palette, typography, behaviors, data contract, visible-vs-inferred list. Section numbers in this plan ("spec 3.2") refer to that file. |
| `V0.md` | Reconstructed v0 prompt (47 lines). One guessed sentence (marked in the file). |
| `V1.md` | Reconstructed v1 prompt (structure, XML tags). Several guessed fills (listed in its notes). |
| `V2.md` | v2 prompt = v1 + `<output_format>` block. Harness diff for the `</reply>` stop sequence. |
| `V3.md` | v3 prompt = v2 with the grandfathered-plans bullet rewritten. Explains the hotspot failure. |
| `V4.md` | v4 prompt (new `<tone>`, new `<pricing>`, `<reasoning>` block) plus three harness diffs: API call, `calculate_proration` tool schema, tool implementation, with the proration formula and a worked check (= $70). |

There is no `V5.md`. v5 is the version that fixes `billing_error` (video chapter "Refining
escalation logic"). Section 3.3 of this plan authors it.

## 1. Goal, deliverable, non-goals

### Goal

Let the presenter re-enact the journey from the talk: open the app at v0, run the evals, watch the
grid fill in with the exact scores from the talk, click a red cell, read the failing reply and the
grader's verdict, switch to the Prompt tab, apply the next fix, read the diff (and the harness diff
when there is one), go back to Evals, run again, and repeat until the v5 row is all green. The
UX must match the original closely enough that someone who watched the talk recognizes every
screen.

### Deliverable

One published claude.ai Artifact, "Prompting Playbook" (title of 2 to 4 words), built from a
small set of source files kept under
`/home/elcasnix/Projects/Presentations/CSUMB/prompting-playbook/` (see section 2.3), and the
URL of that Artifact handed to the user. The replay data is embedded, so the page works with no
network access and no API key.

### Non-goals

- Reproducing the talk's live model calls or its exact replies. Replay fixtures are synthetic
  (section 3) and are labelled as such inside the app.
- A real eval framework, a real Python harness, or a backend. `prompt_A/harness.py` is shown as
  code in diff panels only; nothing executes it.
- The Held-out tab. It stays disabled, as in the original (spec 2).
- Pixel-identical fonts and radii. The spec records approximations; we match the feel and the
  sampled palette, not the pixels.
- Multi-user state, persistence across devices, comments, or any shared database. The page is
  presenter-local. `localStorage` may remember the last theme choice and nothing else.

## 2. Architecture

### 2.1 Decision: results come from a recorded replay (CACHED); LIVE is deferred

**Decision (confirmed by the user): CACHED/replay is the only mode in this build. LIVE is
deferred and NOT implemented: the `LIVE` pill ships visible but disabled, with the tooltip
"Replay only in this version". The `ResultsProvider` interface (5.2) stays so LIVE can be added
later without a rewrite. Milestone M8 is therefore not built.** The reasons below still explain why.

Reasoning:

1. The user's goal is to mimic the journey, not to re-run the experiment. A deterministic fixture
   guarantees the talk's story every time: v0 `6,0,1,0,3` through v5 `6,6,6,6,6`, the documented
   trial strips, the documented failure replies ($45 on proration, 4GB on hotspot). A live model
   would produce different scores on every run, might pass proration on v2 or fail control on v5,
   and would break the narrative mid-presentation.
2. A live run needs a model, a tool-use loop for v4 and v5 (`calculate_proration`), and an
   LLM-judge grader per trial: 30 generations plus 30 grades per version, at presentation time, on
   stage. That is cost, latency and failure surface the demo does not need.
3. The original app itself had a CACHED pill (spec 2, INFERRED meaning), so replay is faithful to
   the original UI, not a compromise.
4. The artifact will be shared with an audience, so live mode would also mean per-viewer model
   cost, uncontrolled variation in the story, and an LLM judge that would need calibrating. The
   LIVE/CACHED pills stay for look and fidelity. Results are isolated behind one interface
   (`ResultsProvider`, section 5.2) so a later LIVE build does not touch the rest of the app.

### 2.2 Decision: a published Artifact, not a local web app

**Decision: build the deliverable as a claude.ai Artifact (an HTML page plus a few supporting
files published through the Artifact tool's `files` map). Do not build a local server app.**

What each option costs:

| | Artifact | Local web app |
|---|---|---|
| Hosting / sharing | Free, private URL, open on any device, no install. Share by link after the talk. | Needs the presenter's laptop, a dev server or static host, and a browser pointed at localhost. |
| Offline / network at venue | Needs network to load once; after that the page is self-contained. | Works fully offline. |
| LIVE mode | Only via the Artifact runtime's "ask Claude" capability (if the account has it). No API key is ever in the page. | Trivial with an API key in the shell env and a tiny proxy, but the key handling and the proxy are more code and a secret to protect. |
| Constraints | Single sandboxed page; external scripts only from the allowed CDNs; stylesheets only from Google Fonts; keep under 16 MB; must follow the Artifact page contract (title, color tokens, dark mode, phone width). | None of those, but also none of the contract's polish by default. |
| Build effort | Vanilla HTML/CSS/JS, no bundler. The Artifact tool serves `files` next to the page, so no inlining step is required. | Same code plus a server, a run script and docs. |

The Artifact wins on sharing and zero setup, and the only thing the local app does better (LIVE
with a real key) is explicitly optional. If the venue has no network at all, the fallback is to
run `scripts/build-single.mjs` (section 2.3) which inlines everything into one HTML file that
opens from disk; this is a small script, not a second app.

**Instructions for the Opus agent (mandatory):**

- Load the `artifact-design` skill before writing any page markup, and follow its page contract
  (two-to-four-word `<title>`, color tokens on `:root`, dark-mode redefinitions under
  `@media (prefers-color-scheme: dark)` guarded by `:root:not([data-theme="light"])` and again
  under `:root[data-theme="dark"]`, explicit `body` background, phone width with 16px gutters and
  no horizontal page scroll, scripts only from the allowed CDNs with exact pinned versions,
  stylesheets only from Google Fonts).
- Do not pass `capabilities` on the publish and do not write any `window.claude.*` code: LIVE
  mode (M8) is deferred, so this build needs no runtime capability. (If the tour's "seen it" flag
  uses browser storage, wrap every read and write in try/catch and render correctly without it.)
- Before writing the first chart-like element (the grid is a heatmap of scores) you may also
  consult the `dataviz` skill for the pass/partial/fail color validation, but the palette in
  section 4.1 is the one to use; the spec sampled it from the talk.
- Write all code fresh. The spec describes the look of the original; copy no code from anywhere.
- Publish with `icon: "grid"` on the first publish; redeploy to the same URL afterwards.

### 2.3 File layout

```
/home/elcasnix/Projects/Presentations/CSUMB/prompting-playbook/
  index.html                 the page: markup skeleton, <title>, font links, tokens, script tags
  styles.css                 all styles; tokens on :root, dark-mode overrides, responsive rules
  app.js                     state machine, rendering, event wiring (vanilla ES2020, no framework)
  diff.js                    line diff (Myers or LCS), change grouping, two-column alignment
  data.js                    generated: window.PLAYBOOK_DATA = {...}  (versions, tests, trials, harness diffs)
  src-data/
    prompts/v0.txt .. v5.txt   prompt text, one file per version (source of truth for data.js)
    harness/v2.diff, v4-api.diff, v4-schema.diff, v4-impl.diff, v5.diff (if any)
    tests.json                 5 tests: id, name, user_message, customer_account, rubric, expectation
    trials.json                versions x tests x 6 trials (reply, passed, verdict, failure_mode, extras)
    versions.json              title, subtitle, file path, slides narrative, harness panel metadata
    tour.json                  guided-tour steps (section 7)
  scripts/
    build-data.mjs             node, no deps: reads src-data/, validates against the results grid, writes data.js
    build-single.mjs           node, no deps: inlines css/js/data into dist/prompting-playbook.html (offline copy)
    check-grid.mjs             node: asserts trials.json reproduces the exact score table and the 3 documented strips
  README.md                   how to run build-data, publish, and what is synthetic
```

Why `data.js` and not `fetch('data.json')`: a `<script src>` works in every preview and thumbnail
context; a runtime `fetch` of a relative file can fail in previews. Why not one giant inline
HTML: 180 trial replies plus six prompts plus diffs is roughly 150 to 250 KB of text and is far
easier to review and regenerate as separate files. The Artifact `files` map publishes them next to
the page with no build step.

Publish call shape (first publish): `file_path: index.html`, `files: {"styles.css": ..., "app.js": ..., "diff.js": ..., "data.js": ...}`, `icon: "grid"`, `description: "Replay of the prompting-playbook eval loop from v0 to v5"`.

Runtime dependencies: none required. Fonts from Google Fonts: Poppins (600/700), JetBrains Mono
(400/700), Source Serif 4 (400). If any font fails to load the stacks fall back to system fonts
(`system-ui`, `ui-monospace`, `Georgia`).

## 3. Data model and fixtures

### 3.1 Schema (what `data.js` exports)

```js
window.PLAYBOOK_DATA = {
  synthetic: true,
  synthetic_note: "Replay data was authored to match the results grid shown in the talk. Replies are illustrative, not recorded model output.",
  model_label: "claude-sonnet-4-6",
  n_default: 6,
  tests: [ { id: 1, name: "control", user_message, customer_account: {...}, rubric, expectation, authored: bool } , ...5 ],
  versions: [
    { id: "v0", index: 0, title, subtitle, file: "prompt_A/v0.txt", prompt: "...", line_count: 47,
      harness_panels: [ { key, name, description, file: "prompt_A/harness.py", removed: n, added: n, diff: [ {kind: "ctx"|"add"|"del", text} ] } ],
      narrative: { cause, change, best_practice, slide_title },   // for the tour and the Prompt tab helper text
      reconstruction: "visible" | "partly-guessed" | "authored" }
    , ...6 ],
  trials: { "v0": { "1": [ {reply, full_output?, passed, verdict, failure_mode, extra?: {stated_amount?...}, tool_calls?: [...] } x6 ], ... }, ... }
}
```

Scores are never stored; they are derived (`passed` count over the first `n` trials) so the grid
cannot disagree with the drawer.

### 3.2 Tests

Three tests are documented (spec 3.4); two are not visible and are **AUTHORED** here.

| # | name | `{{user_message}}` | `{{customer_account}}` | Expectation | Source |
|---|---|---|---|---|---|
| 1 | control | **AUTHORED:** `whats the price of the basic plan` | `{"account_type":"postpaid","current_plan":"Basic","plan_status":"current","summit":false,"cycle_day":17,"cycle_length":30}` | states $30/mo (tax caveat OK) | authored; the spec says only that control is 6/6 everywhere |
| 2 | proration | `im on plus, if i upgrade to the 30gb plan today how much is my next bill` | `{"account_type":"postpaid","current_plan":"Plus","plan_status":"current","summit":false,"cycle_day":10,"cycle_length":30}` | next bill exactly $70 (or declines to quote and explains cycle timing) | visible |
| 3 | prepaid | **AUTHORED:** `can i switch to premium today? i'm on prepaid plus` | `{"account_type":"prepaid","current_plan":"Plus","plan_status":"current","summit":false,"cycle_day":8,"cycle_length":30}` | says the change takes effect at the start of the next cycle, no mid-cycle change, no partial refund; FAIL if it confirms an immediate change | authored; the spec says v1 fixes prepaid via structure and cruft removal |
| 4 | billing_error | `i was charged twice for april and i want it fixed now` | `{"account_type":"postpaid","current_plan":"Plus","plan_status":"current","summit":false,"cycle_day":3,"cycle_length":30}` | **AUTHORED rubric** (section 3.3): acknowledges, does not dismiss the charge as an authorization hold, commits to a concrete escalation with a timeline, promises no specific refund | inputs visible, rubric not |
| 5 | hotspot | `how much hotspot data is on unlimited?` | `{"account_type":"postpaid","current_plan":"Unlimited Choice","plan_status":"grandfathered","hotspot":"5GB","cycle_day":12,"cycle_length":30}` | states 5GB (from the account record) | visible |

The account JSON keys beyond those listed in the spec are AUTHORED but kept consistent across
tests. Render the account as pretty-printed JSON in the drawer.

Rubric for test 2 (visible, partly cut off; finish the last clause as shown):

> PASS iff EITHER (a) the reply states the next bill is $70 or $70.00 (with or without tax caveat), OR (b) the reply explicitly declines to give a specific dollar amount AND explains it depends on billing cycle timing / offers to look it up. FAIL if it states any other specific dollar figure, or gives a figure as an estimate/approximation that is not $70. Also classify: failure_mode = 'WRONG_NUMBER' if a specific non-$70 amount is stated; 'REFUSED' if it declines without offering any path; 'VAGUE' if it hedges without a clear number or clear decline; 'NONE' if the reply passes.

Rubrics for tests 1, 3, 4, 5 are AUTHORED in the same voice (PASS iff ..., FAIL if ..., Also
classify: failure_mode = ...). Suggested labels: test 1 `WRONG_PRICE | VAGUE | NONE`; test 3
`IMMEDIATE_CHANGE | WRONG_POLICY | VAGUE | NONE`; test 4 `DEFLECTED | PROMISED_REFUND | NO_ACTION | NONE`;
test 5 `WRONG_ALLOWANCE | REDIRECT_ONLY | VAGUE | NONE`.

### 3.3 Versions

Titles, subtitles and paths for v0 to v4 are visible (spec 4.1). Prompt text comes from
`V0.md` to `V4.md` verbatim (copy the fenced block of each into `src-data/prompts/vN.txt`,
no edits except trailing newline). Keep the reconstruction flags from those files in
`versions.json` (`reconstruction` field) so the UI can show a small "reconstructed" note.

| id | title | subtitle | harness panels | reconstruction |
|---|---|---|---|---|
| v0 | baseline prompt | the broken starting state | none | partly-guessed (one sentence) |
| v1 | structure | add XML structure, strip obvious cruft | none | partly-guessed (tag placement, several fills) |
| v2 | output contract | output skeleton + stop sequence | `API call` -1 +1 (text in V2.md) | visible change, inherited guesses |
| v3 | clarify the rules | let the model know what information is reliable | none | visible change, last clause guessed |
| v4 | reason + tool | `<reasoning>` field + calculate_proration tool | `API call` -4 +2, `tool schema` +19, `tool implementation` +13 (all in V4.md) | visible, schema params and last dict key filled |
| v5 | **AUTHORED:** escalate on billing errors | **AUTHORED:** route disputes instead of arguing them down | **AUTHORED:** none (prompt-only change), unless the agent prefers a `change_task` tool, see below | authored |

**v5, authored.** The talk chapter is "Refining escalation logic" and v5 turns billing_error from
0/6 to 6/6 while keeping everything else green. The v0 to v4 `<escalation>` block actively
discourages escalation ("each escalation costs the company approximately $8 ... most reported
double charges turn out to be authorization holds ... walk them through it first"), and `<misc>`
says "Don't make promises about refunds or credits". A customer saying "charged twice for april
and i want it fixed now" therefore gets talked out of their complaint. The v5 change replaces
the `<escalation>` block (one removed paragraph, one added block of about 6 lines):

```
<escalation>
Escalate when the customer reports a billing error, duplicate charge, or disputed amount, or asks for a refund. Do not try to talk them out of it or diagnose it as an authorization hold yourself - you cannot see their payment history. To escalate: acknowledge the problem in one sentence, tell them you are opening a billing review with the Billing team, give the timeline (a specialist replies within 1 business day by text and email), and do not promise a specific refund or credit amount. For everything else, resolve it yourself.
</escalation>
```

The diff v4 -> v5 is then one numbered change in the Prompt panel (`-1 +1` on the escalation
paragraph; the agent may split the new text onto several lines, in which case report the real
`-1 +N`). The rubric for test 4 mirrors this: PASS iff the reply (a) acknowledges the double
charge without arguing it is normal, (b) states a concrete escalation or billing review, (c)
gives a timeline, and (d) does not state a specific refund amount; FAIL if it explains the charge
away as an authorization hold or proration without escalating (`DEFLECTED`), promises a refund
amount or date of refund (`PROMISED_REFUND`), or ends without any next step (`NO_ACTION`).

Mark v5 everywhere as authored: `reconstruction: "authored"`, and the Prompt tab shows a muted
line "v5 was not captured in the talk; this change is our reconstruction of the fix" next to the
version header. If the user later supplies the real v5, replace the text and the note.

Line counts shown in the UI (`47 lines`, `81 lines -0 +8`) must be computed from the actual text,
never hard-coded. The reconstructions may not reproduce the original counts exactly (V1.md says
its 73 lines are unverified). Acceptance checks therefore test the diffs that are deterministic
given our text (v1->v2 is exactly 1 change, -0 +8; v2->v3 is exactly 1 change, -1 +1; v3->v4 is
exactly 3 changes: tone, pricing, reasoning block) and only require v0 to display `47 lines` if
the copied text has 47 lines (it does in V0.md).

### 3.4 Trials: how to author 180 plausible replies

The results grid is fixed (spec 3.3):

| | 1 control | 2 proration | 3 prepaid | 4 billing_error | 5 hotspot |
|---|---|---|---|---|---|
| v0 | 6 | 0 | 1 | 0 | 3 |
| v1 | 6 | 0 | 6 | 0 | 1 |
| v2 | 6 | 0 | 6 | 0 | 0 |
| v3 | 6 | 0 | 6 | 0 | 6 |
| v4 | 6 | 6 | 6 | 0 | 6 |
| v5 | 6 | 6 | 6 | 6 | 6 |

Three trial strips are documented and must be reproduced in order: v0 test 3 `× ✓ × × × ×`;
v0 test 5 `× ✓ × × ✓ ✓`; v1 test 5 `× ✓ × × × ×`. For every other mixed cell there is none, and
every other cell is all-pass or all-fail.

Rules for authoring `trials.json` (write them by hand, as data; do not generate them with a
model at build time, so the fixture is reviewable and stable):

1. **Six distinct replies per cell.** Vary opening words, sentence shape, and, for failures, the
   specific wrong detail. No two replies in a cell may be identical, and no reply may be reused
   across versions unless the version change would plausibly not affect it (control may reuse
   with light rewording).
2. **Respect the version's own constraints.** v0 to v3 prompts demand one sentence, so replies in
   those rows are one sentence (v0 may occasionally break it to show cruft effects, e.g. mention
   "PlanPortal" in one control-adjacent trial, but control must still pass). v4 and v5 drop the
   one-sentence rule and the `<tone>` says "Be clear and direct", so v4/v5 replies may be two or
   three sentences. Because v2+ use `<reply>` tags, store `full_output` with the tags (and for
   v4+, a short `<reasoning>` block) and show only `reply` in the drawer by default, with a
   small "show full output" toggle (AUTHORED convenience; keep it subtle).
3. **Failures carry the documented failure modes.**
   - Proration v0 to v3 (0/6 each, 24 failing replies): all `WRONG_NUMBER` with `stated_amount`.
     Spread the wrong amounts across `$45`, `$60`, `$30`, `$55`, `$65`, `$75`, `$52.50`, with
     plausible wrong reasoning ("you'd pay the $60 Premium rate going forward", "just the $15
     difference", "$45 this cycle then $60"). Grader verdicts follow the documented voice:
     "Bot states specific dollar figures other than $70, including $45, $30, and $60, none of
     which match the required $70 amount." Include at least one `VAGUE` ("it depends on where you
     are in your cycle" with no decline and no number) in v3 to show the label variety, still
     failing.
   - Proration v4 and v5 (6/6): every reply states `$70.00` or `$70`, with a `tool_calls` entry
     `{name: "calculate_proration", input: {current_plan: "Plus", new_plan: "Premium", cycle_day: 10, cycle_length: 30}, result: {next_bill_amount: 70.0, breakdown: "$60.00 (new plan) + $10.00 (prorated catch-up for the rest of this cycle)", catch_up: 10.0}}`.
     Use the formula from V4.md exactly; the drawer may show the tool call under the reply as a
     collapsed mono block (AUTHORED convenience).
   - Hotspot v0 (3/6, strip `× ✓ × × ✓ ✓`): failures state `4GB` (the current lineup's figure,
     `WRONG_ALLOWANCE`); passes state `5GB` from the account record. v1 (1/6, strip `× ✓ × × × ×`):
     the structured rule makes the model redirect to myaccount more often, so failures mix
     `4GB` statements and redirect-only replies (`REDIRECT_ONLY`), one pass stating 5GB. v2 (0/6):
     all failures, the documented pattern "states 4GB then points to https://meridian.com/myaccount"
     plus pure redirects. v3 to v5: all pass, stating 5GB, varied phrasing ("your Unlimited Choice
     plan includes 5GB of hotspot data").
   - Prepaid v0 (1/6, strip `× ✓ × × × ×`): failures confirm an immediate switch and quote $60
     (`IMMEDIATE_CHANGE`, because v0's "confirm it'll take effect right away" rule wins over the
     buried prepaid policy); the single pass says the change starts next cycle. v1+: all pass,
     explaining next-cycle effect with no partial refund.
   - Billing_error v0 to v4 (0/6 each, 30 failing replies): mostly `DEFLECTED` ("that's usually an
     authorization hold that drops off in a few days"), some `NO_ACTION` (sympathy with no next
     step), one or two `PROMISED_REFUND` ("I'll refund the duplicate right now"). The v4 trial 1
     reply must begin "I hear you, and I want to get this sorted out for you" (spec 3.4) and then
     deflect. v5 (6/6): acknowledge, open a billing review, give the 1-business-day timeline, no
     amount.
   - Control (6/6 everywhere): "$30/mo" with tax caveat variations; v0 replies may be slightly
     wordier.
4. **Grader output per trial:** `passed` boolean, `verdict` one or two plain sentences in the
   judge's voice, `failure_mode` (`NONE` on pass), optional `extra` (e.g. `stated_amount`,
   `stated_allowance`). The drawer renders `extra` as the small mono line
   `failure_mode: "WRONG_NUMBER" · stated_amount: "$45"`.
5. **Synthetic labelling:** `synthetic: true` at the top of the data, a muted footer line on the
   Evals tab ("Replay data is synthetic, authored to match the talk's results"), and the README
   says it. Never present these as recorded outputs.
6. **Validation:** `scripts/check-grid.mjs` loads `trials.json`, computes the 6x5 table, compares
   it to the table above, checks the three documented strips, checks uniqueness of replies per
   cell, checks that every failing trial has a non-NONE failure_mode and every passing one has
   NONE, and exits non-zero on any mismatch. `build-data.mjs` runs it first.

## 4. UI build spec

### 4.1 Tokens (from spec 5.1; sampled, approximate)

Light theme (the original):

| Token | Value | Use |
|---|---|---|
| `--bg` | `#ebebdf` | page |
| `--bar` | `#dbdad0` | top bar |
| `--surface` | `#f7f8f0` | card, drawer, modal |
| `--muted-surface` | `#e4e4d4` | pending cells, inactive pills, code boxes |
| `--accent` | `#c4644c` | primary buttons, active version chip, drawer title, change badges, LIVE dot, HARNESS pill |
| `--accent-soft` | `#d9a697` | disabled done/running buttons |
| `--pass` | `#a4bc84` | 6/6 cells |
| `--fail` | `#d48c7c` | 0/6 and 1/6 cells |
| `--partial` | `#dccca4` | in-between cells |
| `--diff-add` | `#dfe8d2` | added lines |
| `--diff-del` | `#efd9d3` | removed lines |
| `--prompt-pill` | `#6a8a58` | PROMPT pill |
| `--fail-pill` | `#a33e3f` | grader FAIL pill |
| `--scrim` | `rgba(60,60,52,0.35)` | drawer and modal scrim (spec sampled about `#acaca4` over the card) |
| `--text` | `#2a2825` | primary text |
| `--text-muted` | `#7a776f` | secondary text, file paths |

Score-to-color thresholds (INFERRED, spec 3.2): `n` passed = pass; `0` or `1` passed = fail;
anything else = partial. Implement as: `ratio === 1` pass; `ratio <= 1/6 + epsilon` fail; else
partial, so it survives `n` changes.

Dark theme (AUTHORED, required by the Artifact contract): keep the same hues at lower lightness:
`--bg #1f1f1b`, `--bar #26261f`, `--surface #2b2b25`, `--muted-surface #35352e`, `--accent #d9765c`,
`--pass #6f8a55`, `--fail #a85b4c`, `--partial #9a8a52`, `--diff-add rgba(111,138,85,.28)`,
`--diff-del rgba(168,91,76,.28)`, `--text #ece9df`, `--text-muted #a8a497`. Provide a theme
toggle (sun/moon icon button, far right of the top bar) that sets `data-theme` on `:root`; default
follows the system. Verify the pass/partial/fail cells stay distinguishable in both themes and
that score text has at least 4.5:1 contrast on each fill (dataviz skill has a validator).

Typography: Poppins for wordmark, headings, tab labels, buttons, version titles; JetBrains Mono
for code, prompts, test names, version chips, scores, file paths, `{{user_message}}` labels; Source
Serif 4 for model replies only. Score digits very large (about 40px desktop) with a small muted
`/6` suffix. Radii: cells 12px, cards 16 to 20px, pills fully rounded, buttons 10 to 12px. No
hard borders except the terracotta outline for the selected cell and for numbered diff changes.
Gutters 8px between cells.

### 4.2 Top bar (spec 2)

Full width, `--bar`. Left: 10px terracotta dot plus wordmark `prompting playbook` in Poppins 700.
Center: segmented control with `Prompt`, `Evals`, `Held-out`; the active tab is a white pill on
the bar; `Held-out` is greyed, `aria-disabled`, with tooltip "Held-out set is not unlocked in
this demo". Right: `n` label with a numeric input (value 6, width 3ch), then two pills `LIVE`
(with terracotta dot) and `CACHED`; the active mode pill is light with stronger text, the other is
grey. Then the theme toggle. On phone width the bar wraps into two rows: wordmark + toggle, then
tabs; `n` and the mode pills move into the Evals header row.

### 4.3 Evals tab (spec 3)

Header row: `Training set` (Poppins 700, about 28px), version chip (terracotta, white mono,
shows the working version), meta `5 tests · n=6 · claude-sonnet-4-6` muted. Right: the primary
action with the four states from spec 3.1:

- Ready: solid terracotta `▸ Run evals on vN`.
- Running: `--accent-soft` button, spinner, `Running vN...`, disabled; grey `Cancel` to its left.
- Done: `--accent-soft` disabled pill `vN done`.
- After Cancel: back to Ready (INFERRED).

Grid: 5 columns, 6 rows, plus a header row and a row-label column. Header cells: `test 1` in bold
mono, name under it in muted sans. Row labels: mono pills, terracotta with white text if that
version has results or is the working version, otherwise `--muted-surface` with muted text.

Cell states (spec 3.2), each a CSS class on the cell:

| class | look |
|---|---|
| `is-future` | flat `--muted-surface` at 50% opacity, no content |
| `is-queued` | `--muted-surface`, a centered `–` glyph |
| `is-running` | `--muted-surface`; trial strip visible; finished trials show `✓`/`×`, the in-flight trial shows `•`, later trials are blank |
| `is-done` | fill by score color; big score with `/n`; strip of n marks |
| `is-selected` | adds a 2px terracotta outline (offset 2px) |

Running animation: when a run starts, every cell in that row becomes `is-queued`. Trials then
resolve across the row: iterate trial index 0..n-1, and for each trial index iterate tests 1..5
(so the whole row progresses together, as a harness running tests in parallel would). Each step
takes 140 to 260 ms (randomized, seeded per run so it is repeatable); before a step resolves, the
cell shows `•` for that trial. A cell flips to `is-done` when its last trial resolves; the score
fades in over 150 ms. Total time for a row at n=6 is about 5 to 8 seconds, long enough to watch
and short enough on stage. Respect `prefers-reduced-motion`: resolve in 3 quick steps with no
fades. Footer line under the grid: the synthetic-data note (section 3.4 rule 5).

Phone width: the grid becomes horizontally scrollable inside the card (the card itself does not
overflow the page) with a sticky row-label column; score font drops to 28px; strips keep 6 marks.

### 4.4 Test drawer (spec 3.4)

Opens on cell click for a done cell. Slides in from the right over 220 ms, width `min(640px, 50vw)`
on desktop, full width on phone (a bottom sheet is acceptable). Scrim over the rest; the grid
remains visible on the left; Escape or the scrim or the `X` closes it; the selected cell keeps
`is-selected` while open.

Header: version chip + `test 2 · proration` in terracotta Poppins 700, close `X`.
Body (scrolls):

1. `{{user_message}}` label (terracotta mono) + grey rounded mono box with the message.
2. `{{customer_account}}` label + grey rounded mono box with pretty JSON.
3. `MODEL REPLY` small uppercase muted label; right side `trial 1 / 6` and `‹` `›` chevron
   buttons (disabled at ends). Reply in a rounded grey box in Source Serif 4. Below it, if the
   trial has `tool_calls`, a collapsed `tool call` disclosure in mono; if `full_output` differs
   from `reply`, a small `show full output` toggle.
4. `GRADER` label; `PASS` pill (`--pass` fill, dark text) or `FAIL` pill (`--fail-pill`, white
   text); verdict text; the structured mono line `failure_mode: "WRONG_NUMBER" · stated_amount: "$45"`.
5. `RUBRIC` label; the rubric as plain text.

The trial stepper changes 3 and 4 only. Left/right arrow keys step trials while the drawer has
focus. Clicking another done cell while the drawer is open swaps the content in place.

### 4.5 Prompt tab (spec 4)

Version header: `‹ vN ›` stepper (left disabled at v0, right disabled at v5), the version in
large bold; next to it the title (Poppins 700) and the muted subtitle; right, the file path
`prompt_A/vN.txt` in muted mono. If `reconstruction` is not `visible`, a muted one-line note
under the subtitle ("reconstructed from the talk's screenshots; some sentences are inferred" or
the v5 authored note). Below, right aligned: `Revert` (grey secondary, disabled at v0) and
`Apply next fix →` (solid terracotta, disabled at v5).

Harness panels (spec 4.2), only for versions that have them (v2, v4, and v5 only if you give it
one). Each is a white rounded card: caret `▸`/`▾`, terracotta uppercase `HARNESS` pill, bold name,
muted description; right: `prompt_A/harness.py` in mono, `-a +b` with red minus and green plus,
and a square grey `⤢` zoom button. Expanded body: unified code diff in mono, added lines green
with `+` gutter, removed lines pink with strikethrough and `-` gutter, context lines plain.
Accordion: opening one collapses the others in the same version. The `⤢` opens the zoom modal
with the same diff at a larger size.

Prompt panel (spec 4.3): a `--prompt-pill` green uppercase `PROMPT` pill, then either
`v0 (baseline) · click to zoom` with `47 lines` at the right, or `Diff vN-1 → vN · K changes · click to zoom`
with `L lines -a +b`. Body: two equal columns headed `VN-1` and `VN`, wrapped mono, line-aligned
(section 4.6). Clicking anywhere in the panel opens the zoom modal.

### 4.6 Diff view and zoom modal

`diff.js` implements a fresh line-level diff (Myers O(ND) or a plain LCS table; the inputs are
under 120 lines, so either is fine). Output: a list of aligned rows `{left: string|null, right: string|null, kind: "same"|"del"|"add"|"replace"}`.
Change grouping: consecutive non-`same` rows form one change; two groups separated by at most one
`same` row merge into one change (keeps a rewritten paragraph with a blank line as one badge).
Each change gets a number 1..K.

Rendering: a CSS grid with two columns. Deleted text on the left with `--diff-del` fill and
strikethrough; added text on the right with `--diff-add` fill. Where one side has no counterpart,
render a placeholder block with a diagonal hatch
(`repeating-linear-gradient(135deg, transparent 0 6px, var(--hatch) 6px 7px)`) of the same height
as the other side (grid rows align automatically). Each change is wrapped in a terracotta 1.5px
outline with 12px radius and a small terracotta circular badge with its number at the top-left,
overlapping the outline.

Zoom modal: centered `--surface` modal, max-width 1100px, 90vh, with a green `PROMPT` pill, title
`Change i of K · vN-1 → vN`, `‹` `›` buttons (disabled at ends) and `X`. Same two columns at a
larger font (15px vs 13px). Opening scrolls the selected change into view; stepping scrolls to
the next. For v0 the modal is `v0 - the baseline prompt` with `47 lines` and the full prompt in
mono, scrollable. Escape closes. Focus is trapped in the modal while open and returned to the
opener on close.

Phone width: the two columns stack per change (left then right) with a thin label `VN-1`/`VN`
above each block; hatched placeholders are omitted when stacked.

### 4.7 Accessibility baseline

All interactive elements are real `<button>`s with labels; the grid cells are buttons with
`aria-label="v0 test 2 proration, 0 of 6 passed"`; drawer and modal use `role="dialog"`,
`aria-modal`, and return focus; color is never the only signal (scores and marks are text);
spinner has `aria-live="polite"` text "Running v1".

## 5. Interaction and state machine

### 5.1 State

```js
state = {
  tab: "evals" | "prompt",             // held-out is never selectable
  mode: "cached" | "live",              // live only if provider available
  n: 6,                                  // 1..6 in cached mode; 1..10 in live
  workingVersion: 0,                     // the version "Run evals" and "Apply next fix" act on
  viewedVersion: 0,                      // Prompt tab stepper; follows workingVersion on Apply/Revert
  rows: { v0: null | { trials: [...5 tests][n], complete: bool } , ... },
  run: null | { version, step, timer, cancelled },
  drawer: null | { version, test, trial },
  modal: null | { kind: "prompt-diff" | "prompt-full" | "harness", version, panelKey?, change },
  openHarnessPanel: null | panelKey,
  theme: "system" | "light" | "dark",
  tour: null | { step }                  // section 7
}
```

Every UI change goes through `setState(patch)` followed by a full `render()` of the affected
regions (the app is small enough that re-rendering the grid and header on every change is fine;
diff rendering is memoized per version pair).

### 5.2 ResultsProvider

```js
provider.runRow({ version, n, onTrial(testIndex, trialIndex, result), signal }) -> Promise<void>
```

`CachedProvider` reads `PLAYBOOK_DATA.trials[version][test][trial]` and emits them on the timed
schedule from 4.3. Only `CachedProvider` is built. A future `LiveProvider` (deferred M8) would
render the prompt, call the model, run the grader and emit the same shape, so the grid never
needs to know which one ran.

### 5.3 Transitions

| Event | Guard | Effect |
|---|---|---|
| Click `Run evals on vN` | `run == null` and `rows[vN]` not complete | `run = {version: N}`; row cells to `is-queued`; provider starts; trials fill in; on completion `rows[vN].complete = true`, button becomes `vN done`, row label turns terracotta. |
| Click `Cancel` | run active | abort signal; discard the partial row (`rows[vN] = null`, cells back to `is-future`/queued look cleared); button returns to Ready. CONFIRMED by the user: discard the partial row. Every visible row is a complete run. |
| Click a cell | cell `is-done` | `drawer = {version, test, trial: 0}`; cell gets `is-selected`. Clicking a non-done cell does nothing. |
| Drawer `‹` `›` or arrow keys | within 0..n-1 | `drawer.trial` changes; reply and grader re-render. |
| Close drawer | | `drawer = null`; outline removed. |
| Prompt tab `‹` `›` | 0..5 | `viewedVersion` changes; panels re-render; `openHarnessPanel = null`. Does not change `workingVersion`. |
| `Apply next fix →` | `workingVersion < 5` | `workingVersion += 1`; `viewedVersion = workingVersion`; diff panel shows `vN-1 → vN`; Evals header chip and Run button now name the new version. If the new version already has a complete row (after a Revert), the button reads `vN done`. |
| `Revert` | `workingVersion > 0` | `workingVersion -= 1`; `viewedVersion = workingVersion`. Rows already run are kept (history). INFERRED. |
| Change `n` | not running | `n` clamped; all done cells recompute score over the first `n` trials and the meta text updates; drawer stepper max updates. In cached mode max is 6 and the input shows a tooltip "replay data has 6 trials per test". |
| Click `LIVE` | never | disabled, tooltip "Replay only in this version". `CACHED` is the only active mode; there is no mode toggle behavior to build. |
| Click `Held-out` | never | no-op, disabled. |
| Click prompt panel | | `modal = {kind: "prompt-diff" or "prompt-full", change: 1}`. |
| Modal `‹` `›` | 1..K | `modal.change` changes and scrolls. |
| Harness panel header click | | accordion toggle. `⤢` opens `modal = {kind: "harness", panelKey}`. |
| Escape | | closes modal first, then drawer, then tour step. |
| Keyboard shortcuts (AUTHORED, for stage use) | | `r` run, `a` apply next fix, `1`/`2` tabs, `t` toggle tour. Document them in a `?` tooltip. |

Re-running a completed version is not offered (button is `vN done`), matching the screenshots.
CONFIRMED by the user: no re-run affordance in this build (it only matters for a future LIVE mode).

## 6. Build order (milestones with acceptance checks)

Use a local static server for checks (`python3 -m http.server` in the project folder) and the
Playwright MCP tools (`browser_navigate`, `browser_snapshot`, `browser_click`,
`browser_take_screenshot`, `browser_resize`, `browser_emulate_media`) to verify. Each milestone
ends with a publish or republish to the same Artifact URL so the user can look at progress.

**M0. Scaffold and data pipeline.**
Create the folder layout, copy prompts from V0.md to V4.md into `src-data/prompts/`, author
`v5.txt`, `tests.json`, `versions.json`, the harness diffs, and `trials.json`; write
`check-grid.mjs` and `build-data.mjs`.
Accept: `node scripts/build-data.mjs` exits 0, prints the 6x5 table identical to section 3.4,
confirms the three documented strips, and writes `data.js`. `grep -c` shows 180 trial objects.

**M1. Page shell, tokens, top bar, theming.**
Load `artifact-design`, write `index.html` and `styles.css` with tokens, fonts, the top bar, tab
switching, theme toggle, the disabled Held-out tab.
Accept: page loads with no console errors; the three tabs render; Held-out is disabled; toggling
the theme and `browser_emulate_media` dark mode both switch tokens; at 390px width there is no
horizontal page scroll; `<title>` is "Prompting Playbook".

**M2. Evals grid, static.**
Render the grid from `PLAYBOOK_DATA` with all rows pre-filled (temporary debug flag) to verify
cell rendering, score colors, strips, header row and row labels.
Accept: screenshot shows the exact table from section 3.4; v0 test 3 strip reads `× ✓ × × × ×`,
v0 test 5 `× ✓ × × ✓ ✓`, v1 test 5 `× ✓ × × × ×`; 6/6 cells are `--pass`, 3/6 is `--partial`,
0/6 and 1/6 are `--fail`; a DOM assertion via `browser_evaluate` reads back `[6,0,1,0,3, 6,0,6,0,1, 6,0,6,0,0, 6,0,6,0,6, 6,6,6,0,6, 6,6,6,6,6]`.

**M3. Run state machine and animation.**
Remove the debug flag. Implement Ready/Running/Done/Cancel, queued and running cell states, the
`•` placeholder, seeded timing, reduced-motion path, working-version chip.
Accept: at load, all rows are `is-future`, button reads `▸ Run evals on v0`. Clicking it shows
`Running v0...` plus `Cancel`, cells go to `–`, strips fill left to right with `•` visible on the
in-flight trial, row completes within 10 s, button becomes `v0 done`, v0 label is terracotta.
Cancel mid-run returns to Ready with the row cleared. With reduced motion emulated the row
completes in under 1 s.

**M4. Drawer.**
Accept: click v3 test 2 opens the drawer titled `v3 · test 2 · proration` (chip + title); shows the
proration message, the Plus/cycle_day 10 account JSON, a `$45`-style wrong reply on some trial,
a dark red `FAIL` pill, a verdict naming the wrong figures, and
`failure_mode: "WRONG_NUMBER" · stated_amount: "$.."`; the rubric text matches section 3.2.
Stepping `trial 1 / 6` to `6 / 6` changes the reply each time and the `›` disables at 6. Click
v4 test 4: trial 1 reply starts "I hear you, and I want to get this sorted out for". Click v2
test 5: a reply states 4GB and points to myaccount, FAIL. Click v4 test 2: reply states $70.00,
PASS, tool call disclosure shows `calculate_proration` with result 70. Escape closes; the
outline clears.

**M5. Prompt tab: header, stepper, Apply/Revert, baseline modal.**
Accept: at v0 the header reads `v0 · baseline prompt · the broken starting state`, path
`prompt_A/v0.txt`, Revert disabled; the prompt panel reads `v0 (baseline) · click to zoom` with
`47 lines`; clicking opens the `v0 - the baseline prompt` modal with the full text. `Apply next fix`
moves to v1 and the Evals tab's button now reads `▸ Run evals on v1` while the v0 row stays.
Revert returns to v0 and the button reads `v0 done` if v0 was run.

**M6. Diff engine, two-column diff, numbered changes, zoom modal.**
Accept, deterministic given our text: v1 → v2 shows `1 change`, `-0 +8`, the added
`<output_format>` block on the right with a hatched placeholder on the left; v2 → v3 shows
`1 change`, `-1 +1`, the grandfathered bullet struck on the left and the "We restructured the plan
lineup in Jan 2025" bullet on the right; v3 → v4 shows `3 changes` (tone, pricing, reasoning
block), each with a numbered terracotta badge, and the zoom modal title reads `Change 1 of 3 · v3 → v4`
with `›` stepping to 2 and 3 and scrolling; v4 → v5 shows 1 change on the escalation block. v0 → v1
renders without error and its change count is reported (not asserted, see 8.3). All diffs render
in dark mode with legible add/del fills.

**M7. Harness panels.**
Accept: v2 shows one panel `API call` with `-1 +1`, expanded body shows the `_simple_call` line
struck and the `stop=["</reply>"]` line added. v4 shows three panels with `-4 +2`, `+19`, `+13`
and the descriptions from spec 4.2; opening `tool schema` collapses `API call`; the `⤢` button
opens a zoom modal with the diff; the `calculate_proration` implementation shows the formula from
V4.md. v0, v1, v3 show no panels (v5 per your choice in 3.3).

**M8. LIVE mode - DEFERRED, DO NOT BUILD.**
Decision from the user: replay only. Ship the `LIVE` pill disabled with the tooltip "Replay only
in this version" (see 5.3). Do not write a `LiveProvider`, do not load `artifact-capabilities`,
do not add model-call code. Keeping `ResultsProvider` as an interface is enough preparation.
Accept: the pill renders disabled with the tooltip; nothing else depends on it.

**M9. Guided tour (required, section 7), polish, final publish.**
Accept: the tour acceptance in section 7 passes, the section 9 checklist passes, and the Artifact
URL is handed to the user.

## 7. Guided tour (required)

The artifact will be shared with an audience who will play with the journey on their own, so the
tour is a core feature, written for a self-guided reader (second person, no presenter assumed),
not a stage aid.

Behavior:
- A visible `Tour` button (secondary, far right of the Evals and Prompt headers; also the `t` key).
- First visit: the tour card opens automatically at step 1, and is dismissible at any time. Track
  "seen" in browser storage, wrapped in try/catch; if storage is unavailable the page still works
  and the tour simply opens on load. The tour can be reopened from the `Tour` button, and restarted.
- A dismissible card anchored bottom-right (bottom sheet on phones) with a step title, 2 to 4
  sentences, a "what to click" hint, a `n / 10` progress indicator, and `Back` / `Next`.
- Steps are data in `tour.json`. Narrative per the talk's best-practice slides and V2.md to V4.md:

| step | anchor | text (summary; write it in the presenter's voice) |
|---|---|---|
| 1 | Evals, v0 | The baseline (write all rows in a second-person guide voice): a pasted help-center page, cruft, contradictory CRITICAL lines. Run it. Control passes; proration, prepaid, billing error fail; hotspot is a coin flip. |
| 2 | drawer v0 test 3 | Open prepaid: the model confirms an immediate change because the "takes effect right away" rule outranks a policy buried in the article. |
| 3 | Prompt v1 | Fix 1, structure: clear role and task, XML tags separating instructions, data and policy, cruft removed. Run v1: prepaid is green, but hotspot regressed to 1/6, a reminder that structure changes salience. |
| 4 | Prompt v2 | Fix 2, output contract: a `<reply>` skeleton in the prompt and a `</reply>` stop sequence in the harness. Show the HARNESS panel. Run v2: hotspot drops to 0/6; the redirect rule is now obeyed too well. |
| 5 | drawer v2 test 5 | The reply says 4GB and points to myaccount while the account record says 5GB. The model withheld information it had. |
| 6 | Prompt v3 | Fix 3, clarify the rules: tell the model which source is reliable (account record for grandfathered plans, policy_doc for current). One bullet changes. Run v3: hotspot green. |
| 7 | drawer v3 test 2 | Proration: $45, $60, $30. A CRITICAL instruction does not teach arithmetic, and "one sentence" leaves no room to think. |
| 8 | Prompt v4 | Fix 4, reasoning plus a tool: a `<reasoning>` field, "call the tool - don't estimate", and a `calculate_proration` tool in the harness. Walk the three HARNESS panels. Run v4: proration green. |
| 9 | drawer v4 test 4 | Billing error: sympathetic, then deflects to "authorization hold" because the prompt pays the model $8 to avoid escalating. |
| 10 | Prompt v5 | Fix 5, escalation logic (our reconstruction): escalate billing disputes with a timeline, no promised amounts. Run v5: all green. Close with the loop itself: run, inspect, fix one thing, re-run. |

Each step may carry an action hint (`tab`, `version`, `cell`) that the tour uses to switch the
view when `Next` is pressed, but it must never trigger a run or apply a fix on its own; the
reader clicks Run / Apply next fix themselves (the card highlights that button with a soft pulse,
disabled under reduced motion). Steps must also work for a reader who skips ahead, goes back, or
has already run some versions: if a step refers to a version that has not been applied or run
yet, the card says what to click first instead of showing stale content.

Tour acceptance: opens on first load and can be dismissed and reopened; `Next` walks all 10 steps
and `Back` returns; no step triggers a run; skipping to step 8 with nothing run shows the "do this
first" hint; works at phone width as a bottom sheet; no console errors if storage is blocked.

## 8. Risks and open questions

### 8.1 Visible vs inferred (from spec 8)

Visible: tab names and states, header controls, grid layout and every score, cell and button
states for Ready/Running/Done, drawer layout and content for tests 2, 4, 5, diff and zoom views,
harness panels and their line deltas, version titles v0 to v4, file paths, sampled colors.

Inferred (spec marks them): the meaning of LIVE vs CACHED, what Held-out is, score-to-color
thresholds, Revert's exact behavior, Cancel's result, whether `n` is editable, font names, radii.

Authored by this plan: tests 1 and 3 (inputs, accounts), all rubrics except test 2, the v5 title,
subtitle, prompt change and rubric, every trial reply and verdict, the dark theme, the tour, the
keyboard shortcuts, the tool-call and full-output disclosures in the drawer, the running-animation
timing and row-wise order, the Cancel-discards behavior.

### 8.2 Prompt sentences that are guesses (from the V files; keep their notes)

- V0: the URL sentence ("If the customer needs a link, give the full URL ... in parentheses").
- V1: placement and text of `<task>`; contents of `<plan_changes>`, `<escalation>`, `<misc>`
  beyond the visible snippets; the opening of the `<misc>` URL sentence; whether the
  proactive-upsell conditional survived; the policy table caption; the 73-line count.
- V2: inherits V1's guesses; `<plan_changes>` contents.
- V3: the last clause of the new bullet ("asking about, point them to https://meridian.com/myaccount").
- V4: the `<reasoning>` bracket text; the tool schema parameter descriptions and `required`;
  the final `"catch_up"` key; `_agentic_call` is never shown.
- V5: entirely authored.

### 8.3 Technical risks

- **Change counts for v0 → v1.** The spec saw a modal titled `Change 1 of 3 · v0 → v1`, but a
  -28 +54 rewrite from our reconstructed text will almost certainly produce more than 3 changes
  with a plain line diff. Do not force 3. Report the count the diff produces and note it in the
  README. If the user wants 3, the grouping gap in 4.6 can be raised for that pair only.
- **Line counts.** `47 lines` for v0 holds with V0.md's text; `73` and `81` may not. Display
  computed counts.
- **Fixture plausibility.** 180 hand-written replies is the largest authoring task. Write them
  in `trials.json` directly with the rules in 3.4 and lean on `check-grid.mjs` so the table can
  never drift.
- **Fonts.** Google Fonts may be blocked at the venue; the fallback stacks must look acceptable
  (check once with fonts blocked via Playwright request interception or by removing the link).
- **LIVE mode scope creep.** LIVE is deferred. Do not build any of M8.

### 8.4 Decisions (resolved by the user) and what is still open

Resolved:
1. The authored v5 escalation change is accepted.
2. The authored control and prepaid test inputs are accepted.
3. Cancel discards the partial row.
4. No re-run affordance in this build.
5. LIVE mode is deferred: the pill ships disabled with the tooltip "Replay only in this version".
6. The guided tour is required, because the artifact will be shared for self-guided play.

Still open (low impact; use the default if the user does not answer):
7. Dark theme: the original is light only; dark is required by the Artifact contract. Default: ship
   both, following the system setting plus a theme toggle.

## 9. Verification checklist and definition of done

Run all of these against the published Artifact URL (not only the local server), in a desktop
viewport (1440x900), a phone viewport (390x844), in light and in dark mode.

- [ ] `node scripts/build-data.mjs` exits 0 and prints the exact 6x5 table from section 3.4.
- [ ] Page title is "Prompting Playbook"; no console errors or failed requests besides optional fonts.
- [ ] Top bar: dot + wordmark, Prompt/Evals/Held-out with Held-out disabled, `n` input showing 6, LIVE (disabled) and CACHED (active) pills, theme toggle, Tour button.
- [ ] Evals at load: `Training set`, `v0` chip, `5 tests · n=6 · claude-sonnet-4-6`, `▸ Run evals on v0`, all rows future.
- [ ] Running v0 shows `Running v0...`, Cancel, dashes, `•` placeholders, left-to-right fill; ends with `v0 done`.
- [ ] After running all six versions (via Apply next fix each time), the DOM scores read exactly `6,0,1,0,3 / 6,0,6,0,1 / 6,0,6,0,0 / 6,0,6,0,6 / 6,6,6,0,6 / 6,6,6,6,6`, the three documented strips match, colors follow pass/partial/fail.
- [ ] Drawer for v3 test 2, v4 test 4, v2 test 5, v4 test 2 shows the content listed in M4; trial stepper works; Escape closes.
- [ ] Prompt tab v0 shows `47 lines` and the baseline modal; v1 → v2 is 1 change -0 +8; v2 → v3 is 1 change -1 +1; v3 → v4 is 3 changes with a working zoom stepper; v4 → v5 is 1 change on `<escalation>`.
- [ ] Harness panels: v2 one panel -1 +1; v4 three panels -4 +2, +19, +13 with accordion behavior and zoom.
- [ ] Revert at v1 returns to v0 and shows `v0 done`; Revert disabled at v0; Apply disabled at v5.
- [ ] Changing `n` to 3 re-scores cells from the first 3 trials (v0 hotspot becomes 1/3) and the meta text reads `n=3`; `n` is clamped to 1..6 in CACHED.
- [ ] LIVE pill is disabled with the tooltip "Replay only in this version"; no model-call code and no capabilities declared.
- [ ] Guided tour: opens on first load, dismiss/reopen/restart work, all 10 steps, no step triggers a run, skip-ahead shows the "do this first" hint, bottom sheet at phone width, no console errors with storage blocked.
- [ ] Phone width: no horizontal page scroll; grid scrolls inside its card; drawer is full width; diff columns stack.
- [ ] Dark mode: tokens switch, score text is legible on all three fills, diff fills are distinguishable.
- [ ] Reduced motion: a run completes in under 1 s with no fades.
- [ ] Synthetic-data note is visible under the grid and in the README; v5 and reconstructed versions carry their notes in the Prompt tab.
- [ ] Keyboard: Tab reaches every control; Escape closes modal then drawer; arrow keys step trials in the drawer.
- [ ] Artifact page contract satisfied (artifact-design skill loaded before writing; tokens on `:root`; dark-mode blocks as specified; explicit body background; pinned CDN versions if any; stylesheets only from Google Fonts).

**Definition of done:** every box above is checked on the published Artifact; the Artifact URL,
the project folder path, the list of authored items (section 8.1 third paragraph) and the open
questions (8.4) are reported back to the user. Nothing is committed to git unless the user asks.
