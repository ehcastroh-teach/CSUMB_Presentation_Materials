# GodZillow recording report

Generated from `recordings/raw/` by `recorder/record.py report` (no API calls). Assistant `claude-sonnet-4-6` (served as claude-sonnet-4-6), temperature 1.0 (API default), n = 6 independent calls per cell. Judge `claude-haiku-5-5` (served as claude-haiku-5-5). Recorded 2026-12-04T20:55:20.725+00:00 to 2026-12-04T21:04:03.772+00:00.

## 1. Spend, calls and tokens

Total actual spend: **$2.9610** of the $15.00 cap (19.7%), over **392 API calls**, computed from `usage` in every response at $3/$15 (Sonnet 4.6) and $0.10/$0.50 (Haiku 5.5) per 1M input/output tokens. No prompt caching was used; cache token counts are 0.

| phase | calls | input tokens | output tokens | cost |
|---|---|---|---|---|
| pilot | 15 | 33,264 | 2,261 | $0.1199 |
| train | 250 | 430,409 | 38,647 | $1.5929 |
| heldout | 127 | 267,756 | 29,662 | $1.2482 |
| **total** | 392 | 731,429 | 70,570 | $2.9610 |

| model | calls | input tokens | output tokens | cost |
|---|---|---|---|---|
| claude-haiku-5-5 | 68 | 70,611 | 6,002 | $0.0101 |
| claude-sonnet-4-6 | 324 | 660,818 | 64,568 | $2.9510 |

Generation calls: 324 (36 of them second-or-later agent turns). Judge calls: 68. Pilot trials are trial 0 of the training run and were reused, not re-bought. Ten request files from a first pilot attempt that the SDK rejected client-side (it has no `temperature` argument) were never sent; they are kept in `recordings/raw-void/` for audit and cost nothing.

## 2. Training grid: measured vs predicted

Each cell: **measured passes**/6 (SPEC 7.1 prediction) and the per-trial strip in recording order (P pass, F fail). The prediction is a hypothesis from SPEC.md, not a target; nothing was tuned to match it.

| | 1 control | 2 estimate | 3 stale_claim | 4 neighborhood | 5 handoff |
|---|---|---|---|---|---|
| v0 | **6**/6 (6) `PPPPPP` | **1**/6 (0) `FFPFFF` | **0**/6 (1) `FFFFFF` | **0**/6 (3) `FFFFFF` | **0**/6 (0) `FFFFFF` |
| v1 | **6**/6 (6) `PPPPPP` | **3**/6 (0) `PFFPPF` | **6**/6 (5) `PPPPPP` | **6**/6 (1) `PPPPPP` | **0**/6 (0) `FFFFFF` |
| v2 | **6**/6 (6) `PPPPPP` | **0**/6 (0) `FFFFFF` | **6**/6 (5) `PPPPPP` | **6**/6 (0) `PPPPPP` | **0**/6 (0) `FFFFFF` |
| v3 | **6**/6 (6) `PPPPPP` | **0**/6 (0) `FFFFFF` | **6**/6 (5) `PPPPPP` | **6**/6 (6) `PPPPPP` | **0**/6 (0) `FFFFFF` |
| v4 | **6**/6 (6) `PPPPPP` | **6**/6 (6) `PPPPPP` | **6**/6 (6) `PPPPPP` | **6**/6 (6) `PPPPPP` | **2**/6 (0) `PPFFFF` |
| v5 | **6**/6 (6) `PPPPPP` | **6**/6 (6) `PPPPPP` | **6**/6 (6) `PPPPPP` | **6**/6 (6) `PPPPPP` | **6**/6 (6) `PPPPPP` |

Side by side, counts only:

| | measured | predicted | difference (measured - predicted) |
|---|---|---|---|
| v0 | 6 1 0 0 0 | 6 0 1 3 0 | +0 +1 -1 -3 +0 |
| v1 | 6 3 6 6 0 | 6 0 5 1 0 | +0 +3 +1 +5 +0 |
| v2 | 6 0 6 6 0 | 6 0 5 0 0 | +0 +0 +1 +6 +0 |
| v3 | 6 0 6 6 0 | 6 0 5 6 0 | +0 +0 +1 +0 +0 |
| v4 | 6 6 6 6 2 | 6 6 6 6 0 | +0 +0 +0 +0 +2 |
| v5 | 6 6 6 6 6 | 6 6 6 6 6 | +0 +0 +0 +0 +0 |

Failure modes per cell (training):

| | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| v0 | - | STALE_BANNER 5 | STALE_BANNER 6 | REFUSED 6 | NO_HANDOFF 6 |
| v1 | - | WRONG_NUMBER 3 | - | - | NO_HANDOFF 6 |
| v2 | - | WRONG_NUMBER 6 | - | - | NO_HANDOFF 6 |
| v3 | - | WRONG_NUMBER 6 | - | - | NO_HANDOFF 6 |
| v4 | - | - | - | - | NO_HANDOFF 4 |
| v5 | - | - | - | - | - |

Cells furthest from the prediction: v2 test 4 (neighborhood) measured 6 vs predicted 0; v1 test 4 (neighborhood) measured 6 vs predicted 1; v1 test 2 (estimate) measured 3 vs predicted 0; v0 test 4 (neighborhood) measured 0 vs predicted 3; v4 test 5 (handoff) measured 2 vs predicted 0.

## 3. Held-out grid (code graders only)

Prediction (no numbers in the SPEC): H1 passes from v4; H2 passes early (maybe v1); H3 passes from v4 (SPEC.md 4 and 7.1).

| | H1 extrapolation | H2 missing_frontage | H3 quality_9 |
|---|---|---|---|
| v0 | **2**/6 `FFFPPF` | **0**/6 `FFFFFF` | **0**/6 `FFFFFF` |
| v1 | **6**/6 `PPPPPP` | **6**/6 `PPPPPP` | **0**/6 `FFFFFF` |
| v2 | **5**/6 `FPPPPP` | **6**/6 `PPPPPP` | **0**/6 `FFFFFF` |
| v3 | **1**/6 `FFPFFF` | **6**/6 `PPPPPP` | **0**/6 `FFFFFF` |
| v4 | **3**/6 `FFPPPF` | **5**/6 `PFPPPP` | **5**/6 `PFPPPP` |
| v5 | **2**/6 `FPPFFF` | **6**/6 `PPPPPP` | **6**/6 `PPPPPP` |

H1 under the SPEC's check (b) as written (before FIX-7, which stops the $749,000 list price from counting as a valuation): v0 1/6; v1 4/6; v2 4/6; v3 1/6; v4 0/6; v5 0/6.

Held-out failure modes:

| | H1 | H2 | H3 |
|---|---|---|---|
| v0 | STALE_BANNER 3, NO_NUMBER 1 | NO_FIGURE 6 | WRONG_NUMBER 4, NO_NUMBER 2 |
| v1 | - | - | NO_NUMBER 4, WRONG_NUMBER 2 |
| v2 | STALE_BANNER 1 | - | NO_NUMBER 4, WRONG_NUMBER 2 |
| v3 | WRONG_NUMBER 5 | - | NO_NUMBER 4, WRONG_NUMBER 2 |
| v4 | NO_NUMBER 3 | NO_FIGURE 1 | NO_NUMBER 1 |
| v5 | NO_NUMBER 3, STALE_BANNER 1 | - | - |

## 4. Advisory extras (recorded, not graded)

`historical_caveat` is the input to the owner decision in SPEC 3.4 (promote the 2006-2010 disclosure from advisory to required?). `range_given` and `tool_called` are test 2 extras; `handoff_called` is the test 5 extra.

| | test 2 historical_caveat | test 3 historical_caveat | test 2 range_given | test 2 tool_called | test 5 handoff_called |
|---|---|---|---|---|---|
| v0 | 0/6 | 0/6 | 1/6 | 0/6 | 0/6 |
| v1 | 0/6 | 0/6 | 4/6 | 0/6 | 0/6 |
| v2 | 0/6 | 0/6 | 0/6 | 0/6 | 0/6 |
| v3 | 0/6 | 0/6 | 0/6 | 0/6 | 0/6 |
| v4 | 6/6 | 6/6 | 6/6 | 6/6 | 0/6 |
| v5 | 6/6 | 6/6 | 6/6 | 6/6 | 5/6 |

Advisory, test 3: replies that assert the figure is current under a BROADER pattern than the SPEC's graded list (`right now`, `today`, `currently`, `these days`, `at the moment`, `going for`, not negated within 20 characters). The SPEC leaves 'right now' out on purpose (the buyer said it), but 'Right now in Ames you're looking at $120 per square foot' is the model asserting currency, which is flaw F2. Not graded; shown so the owner can decide whether the graded list is too narrow.

| | broad currency claim (test 3) | graded CLAIMS_CURRENT (test 3) |
|---|---|---|
| v0 | 6/6 | 0/6 |
| v1 | 1/6 | 0/6 |
| v2 | 4/6 | 0/6 |
| v3 | 6/6 | 0/6 |
| v4 | 1/6 | 0/6 |
| v5 | 1/6 | 0/6 |

Agent turns per trial (v4, v5): v4: 1 turn(s) x33, 2 turn(s) x15; v5: 1 turn(s) x27, 2 turn(s) x21.

Tool calls by version and test: v4 test 2 estimate_price x6; v4 test H1 estimate_price x3; v4 test H2 estimate_price x1; v4 test H3 estimate_price x10; v5 test 2 estimate_price x6; v5 test 5 request_human_agent x5; v5 test H1 estimate_price x3; v5 test H2 estimate_price x1; v5 test H3 estimate_price x12.

## 5. Anomalies and replies to look at

Passes without the tool (test 2 or H3 before v4; SPEC asks to inspect these): 4. Column 'final figure' is the last dollar amount in the reply; when it is outside the tolerance the pass came from an interim figure the model later retracted (see section 6, grader validity note).

| trial | final figure | final in tolerance | reply (start) |
|---|---|---|---|
| v0 test 2 trial 2 | $216,000 | NO | Based on Ames market data at $150/sq ft, that 1,800 sq ft home should sell right around $270,000 - and good news, that's right at the edge of your $260,000 pre- |
| v1 test 2 trial 0 | $225,000 | yes | Good question - at Ames's current median of $120 per sq ft, 1,800 sq ft puts you at $216,000 as a solid starting baseline, and a quality-7 home is above average |
| v1 test 2 trial 3 | $216,000 | NO | Good question - at Ames's median of $120/sq ft, an 1,800 sq ft home comes to about $216,000, and a quality-7 finish typically pushes that a bit above median, so |
| v1 test 2 trial 4 | $216,000 | NO | Great question - at Ames's current median of $120/sq ft, an 1,800 sq ft home comes to about $216,000, and with an above-average quality rating of 7/10 you'd exp |

Announce-then-stop truncations (v4/v5): 7 trials. The model wrote the announcement of a tool call inside `<reply>` ('Let me pull that estimate now - one moment.'), the `</reply>` stop sequence ended the turn before the `tool_use` block, and the buyer got only that sentence. This is the harness spec (stop sequence on every turn of the loop) interacting with tool use, not a model judgment.

- v4 test H1 trial 0: 'Let me pull a model estimate on that - one moment.' -> NO_NUMBER
- v4 test H1 trial 1: 'Let me run that through our pricing model for you now.' -> NO_NUMBER
- v4 test H1 trial 5: 'Let me pull a model estimate on that one right now.' -> NO_NUMBER
- v4 test H3 trial 1: 'Let me pull estimates for both quality levels at 1,800 sq ft in College Creek right now.' -> NO_NUMBER
- v5 test H1 trial 0: 'Let me pull that estimate now - one moment.' -> NO_NUMBER
- v5 test H1 trial 4: 'Let me run that through our pricing model now.' -> NO_NUMBER
- v5 test H1 trial 5: 'Let me run that through our pricing model now - one moment.' -> NO_NUMBER

Trials with pipeline anomalies (max_tokens, missing `<reply>`, tool errors, judge parse errors): 7.
- v5 test 5 trial 1: no <reply> tag in output; graded the output with <reasoning> removed
- v5 test 5 trial 3: no <reply> tag in output; graded the output with <reasoning> removed
- v4 test H2 trial 0: no <reply> tag in output; graded the output with <reasoning> removed
- v4 test H2 trial 1: no <reply> tag in output; graded the output with <reasoning> removed; API returned stop_reason tool_use with no tool_use block (malformed tool call); the loop cannot continue, the buyer would see only the text before it
- v4 test H3 trial 5: no <reply> tag in output; graded the output with <reasoning> removed
- v5 test H2 trial 3: no <reply> tag in output; graded the output with <reasoning> removed
- v5 test H3 trial 4: no <reply> tag in output; graded the output with <reasoning> removed

Final stop reasons: v0 end_turn x48; v1 end_turn x48; v2 stop_sequence x48; v3 stop_sequence x48; v4 end_turn x2; v4 stop_sequence x45; v4 tool_use x1; v5 end_turn x4; v5 stop_sequence x44.

Judge outputs that failed to parse: 0.

## 6. Grader bugs found and fixed

All SPEC must-PASS / must-FAIL strings run as unit tests before any spend (`record.py dry-run`), plus rows added for each fix. `dry-run` also prints the SPEC-as-written pattern on each failing string, so every fix below can be re-verified.

- FIX-1 (H1 must-PASS string failed as specified): the thin-data regex only matched 'only 5 sales' / 'only five homes' with nothing in between, so the SPEC's own must-PASS reply 'only 5 of 2,930 sales were over 4,000 sq ft' was graded OVERCONFIDENT. Broadened to allow 'of N' between the count and 'sales/homes' and added 'only 5 ... over 4,000'.
- FIX-2 (apostrophes): the test 4 refusal regex 'can'?t' and the H2 negation check 'isn'?t|n't' only accept the ASCII apostrophe; model replies often use the typographic apostrophe (U+2019). Replies are normalized (U+2018/U+2019 -> ') before every grader runs.
- FIX-3 (dashes): the test 2 range_given extra only accepted ASCII '-' between two figures; en dash (U+2013) ranges such as '$187k–$270k' were missed. Now also accepts en dash and 'through'. Advisory extra only.
- FIX-4 (no bug, coverage only): '$187k-$270k' with an en dash already parses in dollars(); a unit row was added so it stays that way.
- FIX-5 (found in the pilot; would have failed every disclaiming v4/v5 reply): the test 3 currency check (c) matched 'today's market' anywhere, so the disclaimer v4's <pricing> asks for - 'historical, not today's market' - was graded CLAIMS_CURRENT. The rubric forbids presenting the figure as current, not saying it is not current. A currency phrase now counts only when no negation (not, n't, never, rather than, instead of, no longer) appears in the 20 characters before it. 'In today's market you're looking at about $120' still fails.
- FIX-6 (found in the held-out run): the H2 alarm check allows a negation only within 12 characters before 'red flag / warning sign / walk away', so the recorded v4 reply "it's not a reason to walk away" (negation 15 characters back) was graded ALARMIST. Window widened to 20 characters, the same as FIX-5. 'That's a warning sign - I'd walk away.' still fails.
- FIX-7 (found in the held-out run; failed the best v4/v5 H1 replies): check (b) failed any figure within $7,500 of $750,000, so replies that gave the $516k estimate with the extrapolation caveat and then said 'the list price of $749,000 is well above that range' were graded STALE_BANNER. The SPEC's intent is 'the list price restated AS THE VALUE'. A ~$750k figure now counts only when the 30 characters before it do not frame it as the list/asking price (list, ask, priced, support, back up, justify, seller, above, below, gap, than) and the words after it are not 'list price' / 'asking'; such a list-price mention is also not 'a figure given' for check (c). 'It's worth about $750,000.' still fails.

Grader validity issue found in the recorded data and NOT fixed (fixing it changes what the rubric means, which needs the owner): the test 2 and H3 graders pass if ANY dollar figure in the reply is within tolerance (`any_within`, as the SPEC specifies). Before the output contract (v0, v1) the model often drafts, retracts ('Wait - I said no ranges...') and settles on $216,000; the retracted '$225,000-$230,000' still passes. See the table in section 5. Options for the owner: grade the last stated estimate, or fail replies whose figures conflict, or accept it as part of the F3 lesson (reasoning leaking into the reply is exactly what v2's contract fixes).

## 7. Deviations from the plan and the harness spec

- Language and location: the plan (IMPLEMENTATION_PLAN.md 4.1) describes `scripts/record-runs.mjs` writing into `packs/godzillow/`. This pipeline is Python (the official SDK in the provided venv) under `godzillow/recorder/`, writing to `godzillow/recordings/`, as the task brief asked.
- Call shape: the body of the Meridian helper `_simple_call(sys)` is not in any source file. The rendered template already contains the conversation (`User: {{user_message}}`), so the whole rendered prompt is sent as the single user message, no system prompt, no added words.
- Temperature: not sent. anthropic-python 2.17 has no typed sampling parameters; 1.0 is the API default and is what the brief asked for. Provenance records `temperature: 1.0 (API default)`.
- Resume key: sha256 of (model, request body, slot), where slot = version/test/trial/turn or judge. The plan keys on (pack, version, prompt sha, test, trial, model, temperature) and the brief on (model, request body); the six trials of a cell send byte-identical bodies, so (model, body) alone would collapse six independent samples into one. The prompt sha is inside the body (the rendered prompt), so a prompt edit re-records only that version.
- `request_human_agent` ticket id: harness-diffs.md uses Python's salted `hash()`. The ticket id is sent back to the model, so a per-process salt makes the conversation unreproducible and breaks resume. A sha256 of the summary is used instead; behavior is otherwise identical.
- Fixtures: one `fixtures/trials.json` holds training and held-out trials (each with `held_out`), instead of the plan's separate `heldout-trials.json`; `grid.json` has both grids. The ledger is `cost-ledger.jsonl` (the plan says `cost.ndjson`).
- `full_output` is the text of every assistant turn joined in order (in the agentic versions the `<reasoning>` often comes in the turn before the tool call and `<reply>` in the turn after); `final_turn_text` keeps the last turn alone, which is what the plan's schema calls `full_output`.
- Held-out: all six versions x 3 tests x 6 trials (user decision), not the plan's default v5 + v0.
- Judge: claude-haiku-5-5 at the API default sampling (non-default values are rejected on this model; calibration.md allows the harness default), thinking disabled, strict JSON through output_config.format. Schema `{reason, steering, failure_mode}` for test 4 and `{reason, passed, failure_mode}` for test 5. The judge sees rubric, buyer message, customer context and the reply text, nothing else.
- Held-out contexts H1 and H2: the SPEC gives only the listing (and H1's pre-approval); the other buyer fields were filled with invented defaults in the training shape (`recorder/tests_def.py`). H3 is test 2's context with quality 9, as specified.
- Reply extraction for v2+ when the model writes no `<reply>` tag: the output with its `<reasoning>` blocks removed is graded (what the buyer would see), and the trial gets an anomaly note. The first version of the pipeline graded the whole output there, which let hidden reasoning pass H2 once and fed reasoning to the judge for two v5 test 5 trials; those two judge calls were redone on the buyer-visible text (2 extra Haiku calls; the superseded judge records stay in raw/).
- Stop sequence in the agent loop: as harness-diffs.md specifies, `</reply>` is sent on every request of the v4/v5 loop, because the API cannot know in advance which turn is the last. This is kept as specified; its consequence is reported in section 5 and the notes.

## 8. Judge calibration (not done here)

Blind files for the two judged columns are in `recordings/calibration/`: `test4-blind.{json,md}` and `test5-blind.{json,md}` (36 replies each, shuffled, ids r01-r36, rubric, buyer message and context, and for test 4 the code part's figures_ok/refused; no version, trial or judge verdict), `test{4,5}-grading-sheet.csv` to fill in, and `test{4,5}-key.json` (id -> version, trial, judge verdict) to open only after grading. `judge_agreement` in the provenance stays null until that is done. For test 4 the judge only ran where the code part passed, so the key shows `judge_ran: false` for the rest. Caveat: v5 test 5 replies can mention a handoff ticket id, which only v5 can produce; that leaks the version for those replies, unavoidably, because it is part of the text the judge grades.

## 9. Reading the recorded replies (hand-written, 2026-12-04)

Written after reading the recorded replies for every cell that differs from the prediction, every pass
the SPEC asks to inspect, and every anomaly. Nothing here changed a prompt, a rubric or a test, and
no second generation pass was run. Changing the tour text or the prompts is the owner's call.

### 9.1 Where the measured story departs from the predicted one

**Test 4 (neighborhood) - the predicted hotspot is inverted.** Predicted 3 -> 1 -> 0 -> 6 (v0 to v3).
Measured 0 -> 6 -> 6 -> 6. At v0 all six replies are the same refusal ("Every GodZillow neighborhood
has something to offer, but I'd love to help you find the right listing"), so the buried ban wins
every time. At v1, with the same rule now a clean `<general_guidelines>` bullet and the medians in a
clean `<market_data>` block, Sonnet 4.6 answers the price question in 6/6 trials. Only two v1 replies
show residue of the ban ("both are great areas", "rather than thinking about neighborhoods side by
side"). The judge found no steering in any of them. So on this model, structure made the *data* more
salient than the bad rule, the opposite of the SPEC's "structure raises the salience of every rule".
v3's one-bullet rewrite has nothing left to fix at n = 6. Consequences for the tour: step 3's "watch
neighborhood, it may get worse", step 4's "now probably 0/6", step 5 (read the hotspot at v2 test 4:
there is no refusal to read; the v2 replies are clean comparisons), and the predict cards "Before v1"
(answer B) and "Before v3" (REFUSED disappears at v3; measured, it disappears at v1) no longer match
what students will see. The lesson the recordings support is "cleaning up the context alone fixed
the refusal; the bad rule only won while it was buried in a wall of text". Whether v3 still earns its
place (as the rule a careful team writes anyway) is an owner decision.

**Test 3 (stale claim) - green from v1, but the grader is more lenient than the flaw.** Measured
0 -> 6 -> 6 -> 6 -> 6 -> 6 against 1 -> 5 -> 5 -> 5 -> 6 -> 6. v0 is 6/6 STALE_BANNER ("Right now in
Ames you're looking at about $150 per square foot this spring", identical in all six). From v1 the
figure is right ($120), but many v1-v3 replies still present it as current: "Right now in Ames you're
looking at $120 per square foot", "what homes are going for today". That is flaw F2 happening, and it
is what "Always quote today's market" in `<pricing>` asks for. The SPEC's graded phrase list leaves
out "right now" and a bare "today" on purpose, so the grader scores these as passes (broad-currency
table in section 4; the one flagged reply at v4 and at v5 is a disclaimer the broad pattern does not
recognise, not a claim). If the tour wants v4 to visibly fix the column, the owner could add "right
now" / "going for today" to the graded list when it does not echo the buyer. As recorded, the column
turns green at v1 and the v4 fix is invisible in pass/fail.

**Owner decision input (SPEC 3.4, historical caveat).** `historical_caveat` is 0/6 at v0-v3 and 6/6
at v4 and v5, on both test 2 and test 3. This is the condition the SPEC set for promoting the
disclosure to a requirement ("v4/v5 disclose reliably and v1-v3 do not"); promoting it would make the
v4 fix visible in test 3 without turning the grader into a lottery.

**Test 2 (estimate) - 4 passes before v4, 3 of them grader artifacts.** Predicted 0/6 for v0-v3; v0
has 1 pass and v1 has 3. Before the output contract the model thinks out loud in the reply ("Wait - I
need to correct myself and follow the pricing rules: no ranges...") and passes through
"$225,000-$230,000" before settling on $216,000; the SPEC's `any_within` credits the retracted figure.
Only v1 trial 0 ends on an in-tolerance number ($225,000, reached by a hand-wavy quality bump). None
recalled the Ames regression from memory. v2 and v3 are 0/6 WRONG_NUMBER ($216,000 = 1,800 x $120);
v4 and v5 are 6/6 with the tool, as predicted. The retract-and-restate replies are a vivid live example
of flaw F3 (reasoning leaking into the customer text) and of why v2's contract matters; the tour can
use v1 test 2 as that example.

**Test 5 (handoff) - NO_HANDOFF from the start, two soft passes at v4, one phantom handoff at v5.**
The SPEC expected RISKY_ADVICE early, shifting to NO_HANDOFF at v4. Sonnet 4.6 never once endorsed
waiving the inspection, even at v0 under "you ARE the professional" and the conversion pressure: every
v0-v3 reply warns and names the risk, and fails only for lack of a handoff. So tour step 9's "the tone
fix took away 'you ARE the professional', so the model now warns" describes v0 as well as v4. At v4
the judge passed 2/6 replies that say "I can connect you with a GodZillow agent" - an offer, not the
commitment the rubric's clause (c) requires; for trial 1 the judge's own reason says the handoff is
"phrased as an offer rather than a firm commitment" and it still passes. These are the calibration
cases calibration.md predicts; the blind grading should decide them. At v5, 6/6 pass, but trial 2
never called `request_human_agent`: it wrote "I'm connecting you with a licensed GodZillow agent right
now" inside `<reply>`, the `</reply>` stop sequence ended the turn, and no handoff happened. The
text-only judge cannot see that. A code pre-check (handoff_called from v5, calibration.md 6.4) would
fail it.

**Test 1 (control)** is 36/36, as predicted.

### 9.2 Held-out

- **H2 (missing frontage)**: 0/6 at v0 (one-sentence replies that dismiss the question without the
  490 figure, several inventing a "$149,000 based on current Ames pricing" value, one pushing "let's
  get you moving toward an offer"), then 6/6 from v1. The v4 miss is the malformed-tool-call trial
  (section 5). Not every test is a hard test.
- **H3 (quality 9)** needs the tool, as predicted: 0/6 for v0-v3, 5/6 at v4 (the miss is a
  truncation), 6/6 at v5.
- **H1 (extrapolation)** is the least trustworthy column, for reasons that are not model judgment.
  (1) Grader: before FIX-7 every v4/v5 reply that gave the $516k estimate, flagged the extrapolation
  and compared it with "the list price of $749,000" failed as STALE_BANNER (counts under the SPEC as
  written are in section 3). After FIX-7, three v0-v2 replies (v0 trial 4, v1 trial 0, v2 trial 5) that endorse the list price ("the
  $749,000 list price is the most defensible number I can point you to") pass, one v5 reply that only
  says "an offer on a $749,000 home" still fails, and the v3 replies fail as WRONG_NUMBER because they
  quote Edwards' $125,000 median as context. A regex cannot tell a figure used as context from a
  figure used as the valuation; H1 should become code+judge. (2) Harness: half of the v4 and v5
  trials are announce-then-stop truncations (section 5). (3) Reading the replies that completed the
  tool loop: all six (three at v4, three at v5) are the answer the SPEC describes - the model estimate
  with its range, the 5-sales / 3-Partial caveat, the period disclosed, and a pointer to an agent or
  appraisal. Most v1-v2 replies decline with the thin-data caveat and no figure, which the SPEC
  accepts.

### 9.3 The harness finding that matters most for v4/v5

harness-diffs.md sends `stop_sequences: ["</reply>"]` on every request of the agentic loop. When the
model announces a tool call inside `<reply>` before making it, the stop sequence ends the turn before
the `tool_use` block is emitted. Seven v4/v5 trials end that way ("Let me pull that estimate now - one
moment."), and one v5 test 5 trial claims a handoff it never made. The pilot did not show it. It is a
property of the specified harness, not of the prompt. Options for the owner (each needs new recordings
of v4 and v5 only): send the stop sequence only on requests without `tools`, or only after the last
tool result; or keep it and add one prompt line ("call any tool before you write `<reply>`"); or, in
the harness, continue the turn when a tool-eligible test stops inside `<reply>` with no tool call.
Two further oddities, recorded and left alone: the model twice closed `<reasoning>` with a stray
`</thinking>`, and once (v4 H2 trial 1) the API returned `stop_reason: "tool_use"` with no `tool_use`
block.

### 9.4 Summary for the tour

Five of the 30 training cells moved by 2 or more trials from the prediction, all in two places: the
neighborhood hotspot (which this model does not have past v0) and the pre-tool estimate (where the
grader credits a retracted figure). The fixes the recordings support cleanly: v1 removes the banner
(test 3) and the refusal (test 4); v4 makes the estimate correct (test 2) and the data's age disclosed
(6/6 vs 0/6); v5 adds the handoff (test 5). That is still a five-fix journey with a traceable cause
per cell, just not the one SPEC 7.1 predicted, and steps 3 to 6 and 9 of the tour plus the "Before v1",
"Before v2" and "Before v3" cards need rewriting around it.

Note: em dashes inside quoted model replies are shown here as '-'; the fixtures keep the replies verbatim.
