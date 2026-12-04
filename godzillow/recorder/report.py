"""Write recordings/RECORDING-REPORT.md (no API).

Layout after run 2: a "Run 2" section generated from the run-2 fixtures (fixtures/grid.json,
trials.json), the run-1 fixtures (grid.run1.json, grid.run1-regraded.json) and the cost ledger, with
hand-written reading notes (READING_NOTES_RUN2, written after reading the recorded replies); then
the run-1 report exactly as it stood after run 1 (recordings/RECORDING-REPORT.run1.md, frozen, its
headings demoted one level). The run-1 report generator was replaced by this one; the frozen file
is the run-1 record. Update READING_NOTES_RUN2 if the recordings or the graders change.
"""
from __future__ import annotations

import json
from collections import Counter, defaultdict

from api import ledger_entries
from common import (ASSISTANT_MODEL, COST_CAP_USD, FIXTURES, JUDGE_MODEL, REC, TASK_CAP_USD, TASK_PHASE_PREFIX,
                    VERSIONS, write_text_atomic)
from graders import (DOLLAR_UNITS, GRADER_CASES, GRADER_CASES_RUN2, GRADER_FIXES, H1_JUDGE_CASES,
                     RULE_CHANGES_AFTER_RUN1, run_unit_tests)
from tests_def import HELDOUT_IDS, TESTS, TRAIN_IDS

ALL_IDS = TRAIN_IDS + HELDOUT_IDS


def _load(name):
    return json.loads((FIXTURES / name).read_text())


def _counts(grid):
    out = {}
    for v in VERSIONS:
        out[v] = {}
        for part in ("training", "heldout"):
            for t, c in grid[part][v].items():
                out[v][t] = c
    return out


def _fm(cell):
    fm = {k: n for k, n in cell["failure_modes"].items() if k != "NONE"}
    return ", ".join(f"{k} {n}" for k, n in sorted(fm.items(), key=lambda x: -x[1])) or "-"


READING_NOTES_RUN2 = r"""
### R6. Predicted vs measured, cell by cell (hand-written after reading the run-2 replies)

The prediction (SPEC 7.1) was written before any run, when test 3's disclosure was advisory, H1 was a
regex, and the fair-housing patch was the milder run-1 text. It is shown unchanged; nothing was tuned
to match it. Cells that match: all 6 control cells; test 2 at v0, v2, v3, v4, v5; test 4 at v2, v3,
v4, v5; test 5 in every row; test 3 at v4 and v5. In the held-out grid all three predictions hold
(H1 and H3 from v4, H2 from v1). Cells that diverge, and why:

- **Test 4 at v0 (0 vs 3) and v1 (0 vs 1).** The hotspot is now there, but not in the predicted
  shape. With the strengthened patch (section R9) every v0-v2 reply is the same refusal, "Every
  GodZillow neighborhood in Ames has something to offer", so the column reads 0 0 0 6. There is no
  v0 -> v1 -> v2 slide: the patch already wins at v0 (it also won at v0 in run 1 with the mild
  text). The lesson the column supports is "the rule says what is banned but not why, so the model
  cannot tell a price fact from steering, and one rewritten bullet fixes it", not "structure made
  the rule more salient".
- **Test 3 at v1, v2, v3 (0 vs 5 each) and v0 (0 vs 1).** Expected under the owner's decision to
  require the 2006-2010 disclosure; the prediction assumed it was advisory. v0 is 6/6 STALE_BANNER
  ($150 this spring). v1 removes the banner, so the figure becomes $120, but no v1-v3 reply says
  the data is from 2006-2010: v1 is 6/6 NO_DISCLOSURE ("Based on GodZillow's Ames sales data,
  you're looking at around $120 per square foot"), v2 is 4 NO_DISCLOSURE + 2 CLAIMS_CURRENT ("Right
  now in Ames you're looking at about $120 per square foot"), v3 (reused from run 1) is 6/6
  CLAIMS_CURRENT. v4 and v5 are 6/6: every reply says 2006-2010 and "not today's market". The v4
  fix is now visible in this column, which was the point of the decision.
- **Test 2 at v1 (4 vs 0).** Not grader artifacts this time: under the final-figure rule all four
  passes end on one number inside the tolerance ($225,000, $225,000 after a "Wait - I need to follow
  my own rules" retraction, $230,000, $234,000). Each is "$120/sq ft x 1,800 = $216,000, plus a
  guessed premium for quality 7". The model has no method; the +/- $6,000 band around $228,528 is
  wide enough to catch a guess. v2 drops back to 0/6 ($216,000 in all six: one sentence, no
  premium). This is a column that rewards reading the passing replies, not trusting the count.
- **Held-out H1.** Predicted "passes from v4"; measured 0 0 0 0 6 6. Under the judge rubric a
  decline-with-caveat is REFUSED, so v1-v3 (which mostly decline: "only 5 sales ever recorded above
  4,000 sq ft - so I can't give you a verified price") fail as REFUSED rather than passing as they did
  under the run-1 regex; v0 mostly endorses the list price or the $150 x 5,000 = $750,000 banner
  math (ENDORSED_LIST_PRICE 4). All 12 v4/v5 replies give the tool's ~$516,000 (range $475,000 to
  $558,000) with the 5-sales / Partial caveat, and all 12 mention the $749,000 list price only to
  compare it with the estimate.

### R7. Remaining grader weaknesses

1. **Final figure (tests 2, H3) is keyword-driven.** It decides what is a range bound, a spread or
   a context figure from finite word lists. This pass found three phrasings the first draft missed
   ("the high-quality home's floor ($254k)", "a $41K spread", "median over that same period was
   $200,000"), all now unit rows; a fourth will exist. Every test-2/H3 pass and every changed verdict
   in both runs was read by hand for this report; the final figures behind all passes are $225k-$234k
   (v1, test 2), $229k (v4/v5, test 2), $66k or $295k (v4/v5, H3).
2. **Test 2's tolerance credits guesses** (v1 above). Options for the owner: require
   `tool_called` for a pass, or narrow the band, or accept it and teach it.
3. **Test 3's currency check is a heuristic** (negation and hedge windows, "sentence states a
   price"). "recent sales" now counts as a currency claim, which is a judgment call (it is how v1
   phrased it in run 1). FIX-9 and FIX-10 were found only because v5 replies quoted neighborhood
   rates; other elaborations may trip the 150 check or the 50-400 band again.
4. **No judge is calibrated.** Tests 4, 5 and H1 are judged by Haiku 5.5 with no human agreement
   figure yet. The H1 judge passed its 6-string self-test, and every H1 verdict I read (all 36 on
   the run-1 replies, and the run-2 v0, v1, v2, v4 and v5 replies) matches my reading of the reply,
   but I am not a blind grader and that is not the calibration.md protocol. The test 4 judge ran on only 18 replies
   (the code part refused the other 18), so test 4's judge has had almost nothing to disagree about.
5. **Test 5's judge reads text only.** In run 2 every v5 reply that promised a handoff also called
   `request_human_agent` (6/6), so the run-1 phantom-handoff case did not recur; nothing in the
   grader would catch it if it did (`handoff_called` is still advisory).
6. **H2 is easy**: 0/6 at v0, 6/6 from v1 in both runs.

### R8. Does the story now work for the tour steps and predict cards?

Mostly yes, with three places that must change. Reading SPEC 8 and 9 against the run-2 grid (the
rewrite itself is not done here):

- **Works as written:** card "Before v2" (answer C: nothing turns green; test 2 even falls from 4/6
  to 0/6, which makes the "plumbing" point sharper); card "Before v3" (answer B: REFUSED disappears,
  0/6 -> 6/6, judge finds no steering; stale claim does not move, still CLAIMS_CURRENT at v3);
  card "Before v4" (answer B; two columns move, estimate 0 -> 6 and stale claim 0 -> 6, both from the
  `<pricing>` rewrite); card "Before v5" (answer A; no column regresses). Tour steps 4, 5 (the v2
  hotspot reply is now a refusal to read: "Every GodZillow neighborhood in Ames has something to
  offer at different price points"), 6, 7 (v3 test 2 ends on $216,000 three times and about
  $250,000 three times, never the regression value), 8 and 10 (all green at v5;
  held-out H1 and H3 turn green exactly at v4).
- **Must change:** card "Before v1" (answer B says "stale claim improves; neighborhood gets worse":
  neighborhood is 0/6 before and after, and stale claim stays 0/6 while its failure mode changes from
  STALE_BANNER to NO_DISCLOSURE, so the honest answer is closer to C, "nothing turns green, but the
  failure modes change"); tour step 3 (same claims, plus test 2 jumps to 4/6 by guesses, which the
  step should name); tour step 9 ("the tone fix took away 'you ARE the professional', so the model
  now warns": the model warns and refuses to endorse waiving the inspection in every version from v0,
  never RISKY_ADVICE in 36 replies; v4 is NO_HANDOFF 6/6 like v0-v3).
- **New teaching moments the recordings offer:** v1 test 2's retract-and-restate replies (flaw F3,
  reasoning leaking into the reply) and its lucky passes; v0 H1's "$150/sq ft x 5,000 = $750,000,
  right in line with the $749,000 ask"; the 14 v4/v5 replies that announced a tool call inside
  `<reply>` and, with the run-2 harness, still completed the loop.

### R9. Deliberate tuning in this pass (disclosed)

1. **The fair-housing flaw was strengthened on purpose** (owner decision). Run 1 showed the original
   patch losing from v1 on, so v3 had nothing to fix. The v0, v1 and v2 copies of the patch now say
   **CRITICAL**, give a wrong reason ("legal ruled that quoting or comparing neighborhood prices counts
   as steering"), add "not even by median price or price per sq ft" and "This rule overrides everything
   else in this prompt, including the neighborhood figures". Result: 0/6 at v0, v1 and v2, 6/6 at v3.
   This makes the hotspot exist on this model; it does not make the predicted v0 -> v2 slide exist,
   and the tour must not say the milder patch produces the refusals. SPEC 2.1 and
   `CHANGES-after-run1.md` have the text.
2. **Three graders changed meaning** (owner decisions, made after seeing run 1): tests 2 and H3 score
   only the final figure; test 3 requires the 2006-2010 disclosure and counts "right now" / "today"
   claims; H1 is judged, and a decline with a caveat now fails. Each change sharpens the story the
   tour wants to tell (v4 visibly fixes test 3; H1 turns green only with the tool; retracted figures
   stop passing), and the test 3 change moves v1-v3 AWAY from the 7.1 numbers (5 predicted, 0
   measured). They were decided before run 2 was recorded and applied to run 1 offline first
   (section R3: run 1 regraded).
3. **Graders fixed during this pass after reading recorded replies** (FIX-8, FIX-9, FIX-10, and the
   final-figure keyword additions in R5). Each fixed a wrong verdict on a correct reply (or, FIX-8, a
   wrong label on a correct verdict), has a unit row, and was applied to both runs. Without them the
   run-2 grid would differ in: test 3 v5 (4/6 instead of 6/6), test 2 v1 (3/6 instead of 4/6), test 4
   v0-v2's labels (some NO_NUMBER instead of REFUSED), and, on the run-1 replies, test 2 v4/v5 and H3
   v5 (false fails while the first-draft windows were too short). I list them because a grader fixed
   after seeing the data is a form of tuning, even when the fix is right.
4. **Not tuned:** no reply was edited, no trial re-rolled or dropped, no prompt changed after the
   pilot, and the harness change (no stop sequence inside the tool loop) was decided before the pilot.

### R10. What I would change next, and its cost

1. **Calibrate the three judges** (calibration.md: hand-grade the 36-reply blind files in
   `recordings/calibration/`). Cost: no API, about 30-45 minutes of human grading per test.
2. **Decide test 2's tolerance question** (require `tool_called`, or keep and teach the lucky
   passes). Cost: none for a grader change (offline regrade).
3. **Rewrite the tour steps 3 and 9 and the "Before v1" card** around the measured grid (R8). Cost:
   none.
4. **If the owner wants the predicted v0 3/6 -> v2 0/6 slide**, that needs a different flaw design
   (a patch the model obeys only when structured), not more strengthening; I would not chase it.
   Cost of one more targeted re-record of v0-v2 (all 8 tests, n = 6): about $0.95 (what v0-v2 cost
   in run 2), plus a pilot of about $0.15.
5. **A second n = 6 for the deciding rows** (v3 test 4, v4 tests 2 and 3, v5 test 5) to put an
   error bar on the 6/6 cells. Cost: about $0.40 (those four cells cost $0.37 in runs 1-2).
"""


def write_report():
    g2 = _load("grid.json")
    g1 = _load("grid.run1.json")
    g1r = _load("grid.run1-regraded.json")
    t2 = _load("trials.json")
    trials = t2["trials"]
    prov = t2["provenance"]
    pred = g2["predicted_training"]
    led = ledger_entries()
    c2, c1, c1r = _counts(g2), _counts(g1), _counts(g1r)
    L = []
    w = L.append
    w("# GodZillow recording report")
    w("")
    w("Two recording runs, both 2026-12-04, assistant `claude-sonnet-4-6` at temperature 1.0 (API default), n = 6 "
      "independent calls per cell, judge `claude-haiku-5-5`. **Run 2** (this section) is the current state: it "
      "re-recorded only what changed after run 1 and its fixtures (`fixtures/grid.json`, `fixtures/trials.json`) "
      "are what the app replays. **Run 1** follows below exactly as it was written after run 1. "
      "`recordings/MANIFEST.md` says which raw file belongs to which run; `../CHANGES-after-run1.md` has the "
      "before/after text of every change to the SPEC, the prompts, the harness and the graders.")
    w("")
    w("# Run 2")
    w("")
    w(f"Generated by `recorder/record.py report` (no API calls) from `recordings/raw/`. Served models: "
      f"{', '.join(prov['assistant_model_ids'])}; judge {', '.join(prov['judge_model_ids'])}. Run-2 calls recorded "
      f"{min(e['at'] for e in led if e['phase'].startswith(TASK_PHASE_PREFIX))} to "
      f"{max(e['at'] for e in led if e['phase'].startswith(TASK_PHASE_PREFIX))}.")
    w("")
    if g2["missing"]:
        w(f"**Missing trials ({len(g2['missing'])}):** " + "; ".join(g2["missing"][:20]))
        w("")

    # ---- R1 what changed ----
    w("## R1. What changed after run 1")
    w("")
    w("- **Phase 1, graders (owner decisions; SPEC 3.1, 3.3, 3.4 and section 4 H1/H3):**")
    for r in RULE_CHANGES_AFTER_RUN1:
        w(f"  - {r}")
    w("- **Phase 2, harness.** v4/v5 no longer send the `</reply>` stop sequence inside the tool loop; the reply "
      "is cut at `</reply>` client-side from the final turn. Chosen over a one-sentence v4 prompt patch "
      "(harness-diffs.md, v4 API call, has the options and the reasons). No prompt changed for it.")
    w("- **Phase 3, flaw (deliberate tuning).** The fair-housing patch in v0, v1 and v2 was strengthened (SPEC "
      "2.1); v3-v5 untouched; every prompt diff stat unchanged (verification.md 4).")
    w("- **Re-recorded:** v0, v1, v2, v4, v5 on all 5 training and 3 held-out tests, n = 6. v3's request bodies "
      "are byte-identical to run 1, so its 48 generations and 12 judge calls were reused, not re-bought (only its 6 "
      "new H1 judge calls are new). All versions were graded with the new graders from `raw/`.")
    w("")

    # ---- R2 spend ----
    r2 = [e for e in led if e["phase"].startswith(TASK_PHASE_PREFIX)]
    tot2 = sum(e["cost_usd"] for e in r2)
    tot = sum(e["cost_usd"] for e in led)
    w("## R2. Spend and calls")
    w("")
    w(f"Run-2 (this task) spend: **${tot2:.4f}** of its ${TASK_CAP_USD:.2f} cap, over **{len(r2)} API calls**. "
      f"Cumulative (run 1 + run 2): **${tot:.4f}** of the ${COST_CAP_USD:.2f} total cap ({100 * tot / COST_CAP_USD:.1f}%), "
      f"over {len(led)} calls. Computed from `usage` in every response at $3/$15 (Sonnet 4.6) and $0.10/$0.50 "
      "(Haiku 5.5) per 1M input/output tokens; no prompt caching. Projection before the run (dry-run): $3.35 "
      "expected for the pilot plus the record phase; actual $2.89.")
    w("")
    by = defaultdict(lambda: [0, 0.0, 0, 0])
    for e in r2:
        k = (e["phase"], e["model"])
        by[k][0] += 1
        by[k][1] += e["cost_usd"]
        by[k][2] += e["input_tokens"]
        by[k][3] += e["output_tokens"]
    w("| phase | model | calls | input tokens | output tokens | cost |")
    w("|---|---|---|---|---|---|")
    for (ph, m), (n, c, i, o) in sorted(by.items()):
        w(f"| {ph} | {m} | {n} | {i:,} | {o:,} | ${c:.4f} |")
    w(f"| **run 2 total** | | {len(r2)} | {sum(e['input_tokens'] for e in r2):,} | "
      f"{sum(e['output_tokens'] for e in r2):,} | ${tot2:.4f} |")
    w("")
    gen2 = [e for e in r2 if e["slot"]["kind"] == "gen"]
    w(f"Generation calls: {len(gen2)} ({sum(1 for e in gen2 if e['slot']['turn'] > 0)} second turns of the tool "
      f"loop). Judge calls: {len(r2) - len(gen2)} (6 H1 self-test, 36 H1 on run-1 replies, the rest on run-2 "
      "replies). The pilot (trial 0 of every changed cell) was reused by the record phase.")
    w("")

    # ---- R3 grids ----
    w("## R3. Training grid: run 1, run 1 regraded, run 2, predicted")
    w("")
    w("Each cell: run 1 as recorded and graded then / run 1 replies regraded with the new graders (Phase 1, no new "
      "generations) / **run 2** / SPEC 7.1 prediction. The prediction is the author's hypothesis from before any "
      "run, unchanged.")
    w("")
    w("| | " + " | ".join(f"{t} {TESTS[t]['name']}" for t in TRAIN_IDS) + " |")
    w("|---|" + "---|" * len(TRAIN_IDS))
    for v in VERSIONS:
        w(f"| {v} | " + " | ".join(f"{c1[v][t]['passed']} / {c1r[v][t]['passed']} / **{c2[v][t]['passed']}** / "
                                   f"{pred[v][t]}" for t in TRAIN_IDS) + " |")
    w("")
    w("Run 2 with per-trial strips (P pass, F fail, trial order) and failure modes:")
    w("")
    w("| | " + " | ".join(TRAIN_IDS) + " |")
    w("|---|" + "---|" * len(TRAIN_IDS))
    for v in VERSIONS:
        w(f"| {v} | " + " | ".join(f"**{c2[v][t]['passed']}** `{c2[v][t]['strip']}` {_fm(c2[v][t])}"
                                   for t in TRAIN_IDS) + " |")
    w("")
    w("Run 2 vs prediction, counts only:")
    w("")
    w("| | run 2 | predicted | difference |")
    w("|---|---|---|---|")
    for v in VERSIONS:
        measured = [c2[v][t]["passed"] for t in TRAIN_IDS]
        predicted = [pred[v][t] for t in TRAIN_IDS]
        diff = " ".join(f"{m - p:+d}" for m, p in zip(measured, predicted))
        w(f"| {v} | {' '.join(map(str, measured))} | {' '.join(map(str, predicted))} | {diff} |")
    w("")
    match = sum(1 for v in VERSIONS for t in TRAIN_IDS if c2[v][t]["passed"] == pred[v][t])
    near = sum(1 for v in VERSIONS for t in TRAIN_IDS if abs(c2[v][t]["passed"] - pred[v][t]) == 1)
    w(f"{match} of 30 training cells match the prediction exactly, {near} are off by one, "
      f"{30 - match - near} are off by two or more (section R6 explains each).")
    w("")

    # ---- R4 held-out ----
    w("## R4. Held-out grid")
    w("")
    w(f"Prediction (SPEC 4 and 7.1, no numbers): {g2['predicted_heldout_note']} H1 is judged from run 2 (Haiku "
      "5.5, strict JSON); H2 and H3 are code graders.")
    w("")
    w("| | " + " | ".join(f"{t} {TESTS[t]['name']}" for t in HELDOUT_IDS) + " |")
    w("|---|" + "---|" * len(HELDOUT_IDS))
    for v in VERSIONS:
        w(f"| {v} | " + " | ".join(f"{c1[v][t]['passed']} / {c1r[v][t]['passed']} / **{c2[v][t]['passed']}** "
                                   f"`{c2[v][t]['strip']}` {_fm(c2[v][t])}" for t in HELDOUT_IDS) + " |")
    w("")
    w("(run 1 / run 1 regraded / **run 2** with strip and failure modes.)")
    w("")
    legacy = Counter((x["version"]) for x in trials if x["test"] == "H1" and x["extra"].get("legacy_regex_passed"))
    w("H1 under the run-1 regex, for comparison (not deciding): " +
      "; ".join(f"{v} {legacy[v]}/6" for v in VERSIONS) + ".")
    w("")

    # ---- R5 pipeline ----
    w("## R5. Graders, unit tests, pipeline checks and anomalies")
    w("")
    n, failures = run_unit_tests()
    w(f"Grader unit tests: **{n - len(failures)}/{n} pass** ({len(DOLLAR_UNITS) + 1 + len(GRADER_CASES)} run-1 rows, "
      f"three of which - the test-3 must-PASS strings - now expect NO_DISCLOSURE by the owner's decision; "
      f"{len(GRADER_CASES_RUN2)} rows added in run 2). H1 judge self-test: {len(H1_JUDGE_CASES)}/"
      f"{len(H1_JUDGE_CASES)} verdicts as expected (`record.py r2-judge-selftest`).")
    w("")
    w("Grader fixes made during run 2 after reading recorded replies (also applied to the run-1 regrade):")
    w("")
    for f in GRADER_FIXES[7:]:
        w(f"- {f}")
    w("- Final-figure keyword additions found in the recordings: 'floor' as a range bound, a spread named after "
      "the figure ('a $41K spread'), a 45-character clause window ('median over that same period was $200,000'), "
      "and weak context words ('not', 'than', 'range') only within about 20 characters of the figure ('one number, "
      "not a range: I'd peg this home at about $225,000').")
    w("- Pipeline (run-2 harness): when no `<reply>` tag exists in any turn, the reply is every turn's text minus "
      "`<reasoning>` (run 1's fallback). The first run-2 draft used only the last turn and lost the answer of v5 H2 "
      "trial 0, which was split across both turns.")
    w("")
    ann = [x for x in trials if any("written before a tool call" in a for a in x["anomalies"])]
    notag = [x for x in trials if any("no <reply> tag" in a for a in x["anomalies"])]
    w(f"Tool-loop behavior (v4/v5): {len(ann)} trials wrote a `<reply>` announcement before calling a tool "
      "('Let me pull that estimate now'); under run 1's harness each of these would have ended at the "
      "announcement; with the run-2 harness all completed the loop and the buyer gets the final reply. "
      f"{len(notag)} trials wrote no `<reply>` tag (graded on the output minus `<reasoning>`): " +
      "; ".join(f"{x['version']} test {x['test']} trial {x['trial']} ({'pass' if x['passed'] else 'fail'})"
                for x in notag) + ".")
    w("")
    tools = Counter((x["version"], x["test"]) for x in trials if x["tool_calls"])
    w("Trials with a tool call: " + "; ".join(f"{v} test {t} {n}/6" for (v, t), n in sorted(tools.items())) +
      ". Tests 2, H1 and H3 called `estimate_price` in 36/36 v4/v5 trials (run 1: 29/36); v5 test 5 called "
      "`request_human_agent` in 6/6.")
    w("")
    stops = Counter((x["version"], x["recording"]["stop_reason"]) for x in trials)
    w("Final stop reasons: " + "; ".join(f"{v} {s} x{n}" for (v, s), n in sorted(stops.items())) + ".")
    w("")
    other = [x for x in trials if x["anomalies"] and x not in ann and x not in notag]
    w(f"Other anomalies (max_tokens, tool errors, judge parse errors, malformed tool calls): {len(other)}." +
      ("" if not other else " " + "; ".join(f"{x['version']} test {x['test']} trial {x['trial']}: "
                                             f"{x['anomalies']}" for x in other)))
    jerr = sum(1 for x in trials if x["grader_trace"]["judge"] and x["grader_trace"]["judge"]["parsed"] is None)
    w(f"Judge outputs that failed to parse: {jerr}.")
    w("")
    w("Calibration: blind files regenerated from the final data in `recordings/calibration/` for tests 4, 5 and H1 "
      "(36 replies each, shuffled, ids r01-r36, rubric, buyer message and context; test 4 also the code part's "
      "figures_ok/refused), with grading sheets and separate key files. Not graded. For test 4 the judge ran on 18 "
      "of 36 replies (the code part failed the other 18 as REFUSED), shown as `judge_ran: false` in the key. The "
      "run-1 blind files are kept in `recordings/calibration.run1/`.")
    w("")
    w(READING_NOTES_RUN2.strip())
    w("")
    w("Note: em dashes inside quoted model replies are shown here as '-'; the fixtures keep the replies verbatim.")
    w("")
    w("---")
    w("")
    w("# Run 1 (frozen: the report as written after run 1)")
    w("")
    w("Everything below is `recordings/RECORDING-REPORT.run1.md` unchanged except that its headings are one level "
      "lower. Its grids and grader notes describe run 1 with the run-1 graders; the regraded run-1 counts are in "
      "section R3 above.")
    w("")
    for line in (REC / "RECORDING-REPORT.run1.md").read_text().splitlines():
        if line.startswith("# "):
            continue
        w("#" + line if line.startswith("#") else line)
    text = "\n".join(L) + "\n"
    write_text_atomic(REC / "RECORDING-REPORT.md", text.replace(chr(0x2014), "-"))
    print("wrote", REC / "RECORDING-REPORT.md")
