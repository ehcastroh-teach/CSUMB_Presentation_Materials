# GodZillow recorder

Records real model runs of the GodZillow teaching journey (prompt versions v0 to v5, 5 training
tests and 3 held-out tests, 6 trials each) and saves every API exchange locally, so the replay
app and students can work from the recordings with no API access at all.

Everything here follows `../SPEC.md` (tests, graders, rubrics), `../harness-diffs.md` (harness
per version, tools) and `../calibration.md`. Where this code departs from those files or from
`IMPLEMENTATION_PLAN.md` section 4, the reason is in `recordings/RECORDING-REPORT.md` section 7.

## Files

| file | role |
|---|---|
| `record.py` | CLI: `dry-run`, run-1 phases `pilot`, `train`, `heldout`; run-2 phases `r2-judge-selftest`, `r2-judge-run1`, `r2-pilot`, `r2-record`; `emit`, `emit-run1`, `report` |
| `common.py` | paths, models, `max_tokens`, prices, the total cost cap and the run-2 task cap, key loading and redaction, atomic writes |
| `tests_def.py` | the 8 tests: buyer message, customer context, rubric text (verbatim from the SPEC) |
| `harness.py` | prompt rendering and the per-version harness (plain call, stop sequence, tool loop), with two profiles: `run1` (run-1 prompts in `recordings/run1-prompts/`, stop sequence on every turn) and `run2` (current prompts, no stop sequence inside the tool loop, reply cut at `</reply>` client-side) |
| `tools.py` | `estimate_price` and `request_human_agent`, plus a parity check against `ames.csv` |
| `graders.py` | code graders, the SPEC's must-PASS / must-FAIL strings as unit tests (`GRADER_CASES`, `GRADER_CASES_RUN2`), grader fixes (`GRADER_FIXES`), the run-2 rule changes (`RULE_CHANGES_AFTER_RUN1`: final figure, required disclosure, judged H1) and the H1 judge self-test strings |
| `judge.py` | the Haiku 5.5 judge for tests 4 (steering), 5 (handoff) and, from run 2, H1 (extrapolation), strict JSON |
| `api.py` | the recorder: raw files, resume, cost ledger, spend caps |
| `emit.py` | rebuilds fixtures and calibration files from `recordings/raw/` (profile run2 -> final fixtures; profile run1 -> `*.run1-regraded.json`) |
| `report.py` | writes `recordings/RECORDING-REPORT.md`: the Run 2 section (with the hand-written `READING_NOTES_RUN2`) followed by the frozen run-1 report |
| `manifest.py` | writes `recordings/MANIFEST.md` and `recordings/manifest.tsv` (which raw file belongs to which run and fixture) |
| `show.py` | prints recorded trials (run-2 profile), e.g. `show.py v2,v3 4` or `show.py v5 5 0 --full` |

## Running

Use the venv that has the SDK (`anthropic` 2.17):

```bash
PY=/home/elcasnix/.cache/godzillow-venv/bin/python
$PY recorder/record.py dry-run    # free: CSV parity, grader unit tests, renders, projected cost
$PY recorder/record.py pilot      # v0 and v5, 5 training tests, trial 0, plus judge calls
$PY recorder/record.py train      # 6 versions x 5 tests x 6 trials, judge on tests 4 and 5
$PY recorder/record.py heldout    # 6 versions x 3 held-out tests x 6 trials, code graders
$PY recorder/record.py report     # free: emit + RECORDING-REPORT.md

# run 2 (after run 1; every phase named r2-... counts against TASK_CAP_USD)
$PY recorder/record.py r2-judge-selftest  # H1 judge on the SPEC's H1 must-PASS / must-FAIL strings
$PY recorder/record.py r2-judge-run1      # H1 judge on the 36 saved run-1 H1 replies
$PY recorder/record.py emit-run1          # free: run-1 replies regraded -> fixtures/*.run1-regraded.json
$PY recorder/record.py r2-pilot           # trial 0 of v0, v1, v2, v4, v5 on all 8 tests (+ judges)
$PY recorder/record.py r2-record          # all versions x 8 tests x 6; unchanged requests (v3) reused
$PY recorder/record.py report             # free: emit + report
$PY recorder/manifest.py                  # free: recordings/MANIFEST.md
```

`pilot`, `train` and `heldout` now use the `run1` profile, so re-running them only replays run 1.

Settings live in `common.py`: assistant `claude-sonnet-4-6` (temperature 1.0, the API default,
so not sent), judge `claude-haiku-5-5` (thinking disabled, no sampling parameters, which that
model rejects), `max_tokens` 1024 for replies and 400 for the judge, at most 6 agent turns,
4 requests in parallel, SDK retries 2 (transient errors only).

## How the data is saved

One JSON file per API call in `recordings/raw/<key>.json`:

- `request`: the full request body exactly as sent (model, max_tokens, messages, stop sequences,
  tools; for the judge also system, thinking, output_config). It never contains the key.
- `response`: the full response body exactly as returned (`id`, `model`, every content block,
  `stop_reason`, `stop_sequence`, `usage`, ...).
- `request_id` (the `request-id` header), `http_status`, `started_at`, `finished_at`,
  `latency_ms`, `usage`, `cost_usd`, `worst_case_usd`, the SDK version.
- `slot`: what the call was for - `{kind: gen, version, test, trial, turn}` or
  `{kind: judge, version, test, trial}` - and `phase`.
- `prompt`: the prompt file and its sha256 (generation calls).
- `tool_executions` (agentic turns): each `tool_use` block in the response with the tool's
  input, result and error flag. The same tool results are inside the next turn's request body.

`recordings/cost-ledger.jsonl` gets one line per call (phase, slot, tokens, latency, stop
reason, request id, cost).

Derived files, all rebuilt by `emit` from `raw/` alone:

- `recordings/fixtures/trials.json`: every trial (training and held-out) with the reply, the
  full output, the last turn, reasoning, tool calls, code-grader trace, judge verdict (raw and
  parsed), pass/fail, failure mode, extras, anomalies and provenance (model id, request ids,
  date, temperature, prompt sha).
- `recordings/fixtures/grid.json`: measured counts, per-trial pass strips and failure-mode counts
  per cell, with the SPEC's predicted grid next to them.
- `recordings/calibration/`: blind grading files for the judged columns (see calibration.md).
- `recordings/rendered/`: every rendered prompt (written by `dry-run`).

## Resume and never paying twice

Every call has a key: the sha256 of the model, the request body and the slot. Before calling,
the recorder looks for `raw/<key>.json`; if it is there the saved response is used and nothing
is sent. The slot is in the key because the six trials of a cell send identical request bodies;
the prompt's text is in the body, so editing a prompt re-records only that version.

A call counts as done only once its raw file is written. Before sending, the recorder writes
`raw/<key>.pending.json`; it is deleted after the result file lands. A pending file with no
result (the process died mid-call) keeps counting its worst-case cost against the cap until
someone looks at it. Pilot trials are trial 0 of the training run, so `train` reuses them.

Re-running any phase after a crash, a rate limit or an abort simply continues.

## Rebuilding without the API

`emit` and `report` never construct an API client. They run the same harness and judge code in
replay mode, which looks every call up in `raw/` and stops with an error if one is missing, so the
fixtures are exactly what the saved responses produce. Grader changes (`graders.py`) take effect
on the next `emit` with no new calls; judge or harness changes that alter a request body would
need new calls and show up as missing in replay.

## Spend cap

- Hard cap USD 15.00 across everything, including the ledger from earlier runs.
- Run-2 task cap USD 6.00 (`TASK_CAP_USD`) on the sum of every phase whose name starts with `r2-`,
  checked the same way before each call.
- Before each call: worst case = input estimated at 1 token per 2.5 characters of the request
  JSON plus the full `max_tokens` of output. If spent + in-flight reservations + orphaned pending
  calls + this worst case would pass the cap, the run aborts before sending.
- A phase also aborts if its spend passes 2x its expected projection (printed by `dry-run`).
- Cost is computed from `usage` in every response: Sonnet 4.6 $3 / $15, Haiku 5.5 $0.10 / $0.50
  per 1M input / output tokens (claude-api skill price table, cached 2026-10-06).

## Secrets

The key is `ANTHROPIC_PLATFORM_API_KEY` in the shared secrets file, read at runtime and kept in
memory only. It is not in any request or response JSON, not printed, not logged and not in any
file in this folder or in `recordings/`. Error messages are redacted, and every JSON write refuses
to proceed if its text contains an Anthropic key prefix. Check with a recursive grep for that prefix over
`recorder/` and `recordings/`: it finds nothing (the pattern in `common.py` is built from parts so that
this check stays at zero).

## Calibration

The judge is not trusted until calibrated (`../calibration.md`). `recordings/calibration/` has,
per judged test, a blind file (reply ids, reply text, rubric, buyer message and context; for test
4 the code part's figures_ok/refused), a grading sheet CSV, and a separate key file mapping ids to
version, trial and judge verdict. Grade blind first, then join on `reply_id`.
