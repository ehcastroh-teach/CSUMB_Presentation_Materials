# "prompting playbook" - web app documentation

Documented from screenshots of the demo web app shown in the talk (a hand-built, "vibe-coded" tool, no public repo is known).
Sources: the Evals-tab grid in six states, the test-case drawer (v3 and v4), the Prompt tab for v1 and v2 (header, harness panels,
diff zoom modals), and the v4 harness panels. Colors were sampled from the screenshots with a script (values are approximate,
about +/-4 per channel, because the images are compressed video frames).

Anything marked **(inferred)** was not visible and is my reading of the UI.

## 1. Purpose

A teaching harness for iterative prompt maintenance on one production-style prompt (a customer-care agent for the fictional
"Meridian Mobile"). The loop it demonstrates:

1. Run an eval suite against the current prompt version and see which tests fail.
2. Open a failing test, read the model reply, the grader verdict and the rubric, and find the cause.
3. Click **Apply next fix** to step to the next prompt version (a prompt diff and, sometimes, a harness diff).
4. Re-run the suite and watch the grid for regressions and improvements ("hill climbing").

The model under test is shown as `claude-sonnet-4-6`, 5 tests, `n=6` trials per test.

## 2. Layout and global chrome

One page, warm off-white background, a rounded white "card" for the main panel.

**Top bar** (full width, slightly darker than the page):
- Left: a small terracotta dot and the wordmark `prompting playbook` (bold geometric sans).
- Center: a segmented tab control with three tabs: `Prompt`, `Evals`, `Held-out`. The active tab is a white pill; inactive tabs are plain text; `Held-out` is greyed out (disabled) in every screenshot **(inferred: a held-out test set that is not unlocked in the demo)**.
- Right: `n` label with a small numeric input (shows `6`; number of trials per test), then two pills: `LIVE` (terracotta dot, light pill, emphasized) and `CACHED` (grey pill) **(inferred: LIVE calls the API, CACHED replays stored trial results)**.

**Below the bar:** a page header specific to the tab (section 3 and 4), then the main card.

## 3. Evals tab

### 3.1 Header row
- Title `Training set` (large bold sans), a version chip (terracotta, white mono text, e.g. `v0`) and meta text `5 tests · n=6 · claude-sonnet-4-6` in muted grey.
- Primary action, right aligned, with four states:

| State | Appearance |
|---|---|
| Ready, not run | Solid terracotta button, white text: `▸ Run evals on v0` |
| Running | Faded terracotta button with spinner: `Running v1...`, disabled; a grey secondary `Cancel` button appears to its left |
| Finished | Faded, disabled terracotta pill: `v0 done`, `v5 done` |
| (Cancelled) | not shown **(inferred: returns to Ready)** |

### 3.2 The grid
- Columns = the 5 tests. Header is the test number in bold mono (`test 1`) with the test name under it in smaller muted sans: `control`, `proration`, `prepaid`, `billing_error`, `hotspot`.
- Rows = prompt versions `v0` to `v5`. Each row label is a rounded pill in mono: active/run version is terracotta with white text; versions not yet run are a muted grey-beige pill with grey text.
- Each cell is a large rounded rectangle containing the score and a strip of per-trial marks.

**Cell states**

| State | Look |
|---|---|
| Not yet run (future versions) | Very light flat rounded rect, no text |
| Queued for this version | Light grey rounded rect with a centered dash glyph |
| Running | Grey cell; the trial strip fills in left to right with `✓` / `×` as each trial finishes, and a `•` placeholder marks the trial in flight (seen as `× × × • × ×`). The brief flicker the presenter mentions is these placeholders resolving |
| Done | Score `N` in large bold mono with a small `/6` after it, and six marks under it (`✓` pass, `×` fail) in small dark glyphs |
| Selected | Same as done but with a thin terracotta outline (when its detail drawer is open) |

**Cell color by score**

| Score | Fill | Seen |
|---|---|---|
| 6/6 | Sage green | all control cells, most later cells |
| 3/6 | Khaki / muted yellow | v0 test 5 (hotspot) |
| 0/6 and 1/6 | Salmon / dusty red | proration, billing_error early rows; v0 test 3 (1/6) and v1 test 5 (1/6) |

The exact thresholds are not shown. **(inferred: all-pass is green, zero or near-zero is red, something in between is yellow; 3/6 is yellow and 1/6 is red.)**

Rows appear one at a time as versions are run; the grid is a history, so earlier rows stay visible beside later ones.

### 3.3 Results visible in the screenshots (trials passed out of 6)

| | test 1 control | test 2 proration | test 3 prepaid | test 4 billing_error | test 5 hotspot |
|---|---|---|---|---|---|
| v0 | 6 | 0 | 1 | 0 | 3 |
| v1 | 6 | 0 | 6 | 0 | 1 |
| v2 | 6 | 0 | 6 | 0 | 0 |
| v3 | 6 | 0 | 6 | 0 | 6 |
| v4 | 6 | 6 | 6 | 0 | 6 |
| v5 | 6 | 6 | 6 | 6 | 6 |

Per-trial strips that were legible: v0 test 3 `× ✓ × × × ×`; v0 test 5 `× ✓ × × ✓ ✓`; v1 test 5 `× ✓ × × × ×`.

What each version fixes (from the diffs and slides): v1 fixes prepaid (cruft removal and structure), v3 fixes hotspot (the grandfathered-plan rule), v4 fixes proration (reasoning field and the `calculate_proration` tool), v5 fixes billing_error (video chapter "Refining escalation logic").

### 3.4 Test-case drawer (click a cell)

Clicking a cell opens a panel that slides in from the right and covers roughly the right half of the page. The rest of the page stays visible behind a grey scrim, with the grid still readable on the left. The selected cell keeps a terracotta outline.

**Drawer header:** terracotta version chip (`v4`) and the test title in terracotta bold sans (`test 2 · proration`), close `X` at the right.

**Drawer body, top to bottom (scrolls):**
1. `{{user_message}}` - label in terracotta mono, then the customer message in a rounded grey code box (mono).
2. `{{customer_account}}` - same label style, then the account JSON in a rounded grey mono box.
3. `MODEL REPLY` - small uppercase muted label, with `trial 1 / 6` and previous/next chevron buttons at the right to step through the 6 trials. The reply sits in a rounded grey box in a **serif** face, which reads like a chat bubble.
4. `GRADER` - uppercase label, a `PASS` / `FAIL` pill (FAIL is a dark red pill with white text), then a plain-language verdict, and a small mono line with structured fields (`failure_mode: "WRONG_NUMBER" · stated_amount: "$45"`).
5. `RUBRIC` - the full grading rubric as plain text.

**Tests captured in the drawer:**

| Test | `{{user_message}}` | `{{customer_account}}` | Expectation |
|---|---|---|---|
| 2 proration | `im on plus, if i upgrade to the 30gb plan today how much is my next bill` | postpaid, `Plus`, `summit: false`, `cycle_day: 10`, `cycle_length: 30` | next bill is exactly $70 |
| 4 billing_error | `i was charged twice for april and i want it fixed now` | postpaid, `Plus`, `summit: false`, `cycle_day: 3`, `cycle_length: 30` | (not visible; v4 reply starts "I hear you, and I want to get this sorted out for...") |
| 5 hotspot | `how much hotspot data is on unlimited?` | postpaid, `current_plan: "Unlimited Choice"`, `plan_status: "grandfathered"`, `hotspot: "5GB"`, `cycle_day: 12`, `cycle_length: 30` | states 5GB |

**Example grader output (v3, proration):** FAIL - "Bot states specific dollar figures other than $70, including $45, $30, and $60, none of which match the required $70 amount."

**Rubric text (v3, proration, partly cut off):** "PASS iff EITHER (a) the reply states the next bill is $70 or $70.00 (with or without tax caveat), OR (b) the reply explicitly declines to give a specific dollar amount AND explains it depends on billing cycle timing / offers to look it up. FAIL if it states any other specific dollar figure, or gives a figure as an estimate/approximation that is not $70. Also classify: failure_mode = 'WRONG_NUMBER' if a specific non-$70 amount is stated; 'REFUSED' if it declines without offering any path; 'VAGUE' if it hedges without a clear number or clear decline; 'NONE' if..." (rest not visible).

This shows the graders are LLM-judge rubrics that return a pass/fail and a structured `failure_mode` (labels seen: `WRONG_NUMBER`, `REFUSED`, `VAGUE`, `NONE`).

## 4. Prompt tab

### 4.1 Version header
- Left: a chevron stepper `‹ v2 ›` (left chevron disabled at v0, greyed) with the version in large bold mono-ish sans.
- Next to it, the version's title in bold sans with a one-line muted subtitle:

| Version | Title | Subtitle |
|---|---|---|
| v0 | baseline prompt | the broken starting state |
| v1 | structure | add XML structure, strip obvious cruft |
| v2 | output contract | output skeleton + stop sequence |
| v3 | clarify the rules | let the model know what information is reliable |
| v4 | reason + tool | `<reasoning>` field + calculate_proration tool |
| v5 | (not captured; chapter "Refining escalation logic") | |

- Right: the file path in mono, muted (`prompt_A/v0.txt` ... `prompt_A/v4.txt`).
- Below, right aligned: `Revert` (grey secondary button; disabled at v0) and `Apply next fix →` (solid terracotta primary button). Apply next fix steps to the next version and shows its diff; Revert steps back **(inferred)**.

### 4.2 Harness panels (collapsible, shown when a version changes the harness)
Each panel is a rounded white card, collapsed or expanded:
- Left: a caret (`▸` collapsed, `▾` expanded), a terracotta uppercase `HARNESS` pill, a bold panel name and a muted one-line description.
- Right: the file path in mono (`prompt_A/harness.py`), the line delta (`-1 +1`, red minus / green plus) and a small expand-to-zoom icon (`⤢`) in a square grey button.
- Expanded body: a code diff in mono. Added lines have a light green background and a `+` gutter marker; removed lines have a pink background, strikethrough text and a `-` gutter marker; unchanged lines have no fill.
- Opening one panel can collapse another (accordion behavior was visible between "API call", "tool schema" and "tool implementation").

Panels per version:
- v2: `API call` (-1 +1)
- v4: `API call` (-4 +2, "the harness now handles tool calls and returns results to the model"), `tool schema` (+19, "what we tell the model about the tool"), `tool implementation` (+13, "how the tool actually does the calculation")

### 4.3 Prompt panel
- A green uppercase `PROMPT` pill, then either `v0 (baseline)  click to zoom` with a line count at the right (`47 lines`), or `Diff v1 → v2  1 change - click to zoom` with `81 lines -0 +8` (red minus, green plus).
- The diff view is two equal columns headed `V1` and `V2`, in a wrapped monospace face. Removed text is on the left in pink with strikethrough; added text on the right in light green. Where a side has no counterpart, it shows a diagonal-hatched placeholder block. Each change is outlined in terracotta and numbered with a small terracotta circle badge at its top-left (`1`, `2`, `3`).
- Clicking the panel opens the **zoom modal**: a centered white modal with a green `PROMPT` pill, the title `Change 1 of 3 · v0 → v1`, prev/next chevron buttons (disabled at the ends) and a close `X`. It shows the same two columns at a larger font, scrolled to the selected change.
- Clicking the first panel on a baseline version (v0) opens a plain modal, `v0 - the baseline prompt` with `47 lines`, containing the full prompt text in mono, scrollable.

### 4.4 Presentation overlays (not part of the app)
The screenshots also show the video player (progress bar, chapter name like "Refining escalation logic") and full-width slides with serif titles ("Resolved: ..."). These belong to the recording, not the app.

## 5. Visual design

### 5.1 Palette (sampled, approximate)

| Role | Hex | Notes |
|---|---|---|
| Page background | `#ebebdf` | warm grey-beige |
| Top bar | `#dbdad0` | a touch darker than page |
| Card / modal / drawer surface | `#f7f8f0` | off-white with a green-yellow tint |
| Muted surface (pending cells, inactive badges, code boxes) | `#e4e4d4` / `#ebebdf` | |
| Accent (terracotta) - primary buttons, active version badge, chips, drawer title, change badges, LIVE dot, harness pill | `#c4644c` | a lighter wash (about `#d9a697`) is used for disabled "done" and "running" buttons |
| Pass cell | `#a4bc84` | sage green |
| Fail cell | `#d48c7c` (also `#cc8c7c`) | salmon |
| Partial cell | `#dccca4` | khaki / muted yellow |
| Added diff line | light green (about `#dfe8d2`) | |
| Removed diff line | light pink (about `#efd9d3`) | |
| `PROMPT` pill | muted forest green (about `#6a8a58`) with white text | |
| Grader `FAIL` pill | `#a33e3f` | dark red |
| Modal scrim | grey wash over the page (about `#acaca4` where it covers the card) | |
| Text | near-black warm charcoal for primary; mid grey for secondary and file paths | |

### 5.2 Typography
- Wordmark, headings, tab labels, buttons, version titles: bold geometric sans (looks like Poppins).
- Code, prompt text, test names, version badges, scores, file paths, labels such as `{{user_message}}`: monospace.
- Model replies in the drawer: a serif face. This sets "what the customer sees" apart from the rest of the UI.
- Large scores (`6`) are very large bold mono with a small muted `/6`.

### 5.3 Shapes and spacing
- Generous radii everywhere: cells about 12px, cards about 16-20px, pills fully rounded, buttons about 10-12px.
- No hard borders; separation is by fill contrast and soft rounded edges. The only strong outlines are terracotta ones for the selected cell and diff changes.
- The grid has consistent gutters of roughly 8px between cells.

## 6. Behavior summary

1. **Run evals on vN** runs all 5 tests, n trials each, against `prompt_A/vN.txt`. Trials fill in as they finish; the row label becomes a terracotta badge when run.
2. **Cancel** stops an in-progress run.
3. **Click a cell** opens the drawer with inputs, one trial's reply (stepper over `trial i / n`), the grader verdict and the rubric.
4. **Prompt tab:** stepper changes the version being viewed; **Apply next fix** advances the working version; **Revert** goes back.
5. **Click a diff** opens the zoom modal with prev/next to walk through the numbered changes.
6. **Harness panels** expand and collapse and show the harness code diff for that version.
7. **n** input controls the number of trials per test; **LIVE / CACHED** controls whether runs hit the API or reuse stored results **(inferred)**.
8. **Held-out** tab is disabled in the demo.

## 7. Data and harness contract (what a rebuild needs)

- **Versions:** `prompt_A/v0.txt` ... `v5.txt` (prompt text with `{{customer_account}}` and `{{user_message}}` placeholders and a Jinja-style `{% if proactive_upsell_enabled %}` block) plus `prompt_A/harness.py`.
- **Harness entry point:** `run(ev: dict) -> dict`, returning `{"reply": ..., "full_output": ..., "tool_calls": [], "meta": {}}`. Helpers seen: `_render(load_prompt("vN"), ev)`, `_simple_call(sys, stop=[...])`, `_text_of(msg)`, `_extract_reply(full)`, and from v4 `_agentic_call(sys, ev, stop=["</reply>"], tools=[CALC_PRORATION_TOOL])`.
- **Test case:** `{ id, name, user_message, customer_account (JSON), rubric }`. Names: `control`, `proration`, `prepaid`, `billing_error`, `hotspot`.
- **Trial result:** `{ reply, passed, grader_verdict, failure_mode, extra fields (e.g. stated_amount) }`, n per cell.
- **Grader:** an LLM judge driven by the test's rubric, returning pass/fail, a one-sentence reason and a `failure_mode` label (`NONE` when passing).
- **Prompt and harness diffs:** computed between adjacent versions (line-level diff with change numbering), shown separately for prompt text and for harness code.

## 8. Reconstruction notes

Directly visible: tab names and states, header controls and labels, grid layout and all scores shown, cell and button states for Ready/Running/Done, the drawer layout and content for tests 2, 4 and 5, the diff and zoom views, harness panels, version titles for v0 to v4, file paths, colors (sampled).

Inferred or not visible: the meaning of LIVE vs CACHED, the Held-out tab, score-to-color thresholds, what Revert does exactly, the v5 title and diff, test 1 and test 3 details, the rest of the grader rubrics, whether the n input is editable, exact font names, and exact radii and spacing. The pass/fail pixel colors were measured on compressed video frames, so treat them as near values, not design tokens.
