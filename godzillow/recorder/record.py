"""GodZillow recording pipeline CLI.

  python record.py dry-run    no API: render prompts, grader unit tests, CSV parity, projections
  python record.py pilot      v0 and v5 x 5 training tests x trial 0, plus judge calls
  python record.py train      6 versions x 5 training tests x 6 trials, judge on tests 4 and 5
  python record.py heldout    6 versions x 3 held-out tests x 6 trials, code graders only
  python record.py emit       no API: rebuild fixtures and calibration files from recordings/raw
  python record.py report     no API: emit, then write recordings/RECORDING-REPORT.md

Run 2 (fix-up pass after run 1, task cap TASK_CAP_USD on every phase named r2-...):
  python record.py r2-judge-selftest   H1 judge on the SPEC's H1 must-PASS / must-FAIL strings
  python record.py r2-judge-run1       H1 judge on the 36 saved run-1 H1 replies (Phase 1 regrade)
  python record.py emit-run1           no API: run-1 recordings regraded -> fixtures/*.run1-regraded.json
  python record.py r2-pilot            trial 0 of v0, v1, v2, v4, v5 on all 8 tests (+ judges)
  python record.py r2-record           all versions x 8 tests x 6 trials; unchanged calls (v3) are reused

Pilot trials are trial 0 of the train run (same slot, same request body), so the train phase
reuses them instead of paying twice.
"""
from __future__ import annotations

import json
import sys
from concurrent.futures import ThreadPoolExecutor, as_completed

from api import Recorder, ReplayMissing, SpendAbort, call_key, ledger_entries, orphan_pending_cost
from common import (ASSISTANT_MODEL, CONCURRENCY, COST_CAP_USD, JUDGE_MAX_TOKENS, JUDGE_MODEL, MAX_AGENT_TURNS,
                    N_TRIALS, PRICES, RAW, RENDERED, REPLY_MAX_TOKENS, TASK_CAP_USD, TASK_PHASE_PREFIX, VERSIONS)
from graders import run_unit_tests
from common import write_text_atomic
from harness import HARNESS, build_body, render, run_trial
from judge import judge_body, run_judge
from tests_def import HELDOUT_IDS, JUDGED_IDS, TRAIN_IDS

PHASES = {
    # run 1 (2026-12-04, first pass). Profile run1 = the run-1 prompts and harness; everything is in
    # raw/, so re-running these only replays.
    "pilot": {"versions": ["v0", "v5"], "tests": TRAIN_IDS, "trials": [0], "profile": "run1"},
    "train": {"versions": VERSIONS, "tests": TRAIN_IDS, "trials": list(range(N_TRIALS)), "profile": "run1"},
    "heldout": {"versions": VERSIONS, "tests": HELDOUT_IDS, "trials": list(range(N_TRIALS)), "profile": "run1"},
    # run 2 (fix-up pass after run 1). Pilot trials are trial 0 of r2-record (same slot, same body).
    # v3 is listed in r2-record so its H1 judge runs; its generations are reused from run 1.
    "r2-pilot": {"versions": ["v0", "v1", "v2", "v4", "v5"], "tests": TRAIN_IDS + HELDOUT_IDS, "trials": [0],
                 "profile": "run2"},
    "r2-record": {"versions": VERSIONS, "tests": TRAIN_IDS + HELDOUT_IDS, "trials": list(range(N_TRIALS)),
                  "profile": "run2"},
}


# ---------------- projections ----------------
def _first_turn_recorded(v, t, tr, profile):
    body = build_body(v, [{"role": "user", "content": render(v, t, profile)}], profile)
    slot = {"kind": "gen", "version": v, "test": t, "trial": tr, "turn": 0}
    return (RAW / f"{call_key(body['model'], body, slot)}.json").exists()


def _expected_turns(version, test_id):
    if not HARNESS[version]["tools"]:
        return 1
    if test_id in ("2", "H1", "H3", "3"):
        return 2
    if test_id == "5" and version == "v5":
        return 2
    return 1


def _cell_cost(version, test_id, worst=False, profile="run2"):
    """(expected_usd, worst_usd, n_calls_expected) for one generation trial plus its judge call."""
    p = PRICES[ASSISTANT_MODEL]
    body = build_body(version, [{"role": "user", "content": render(version, test_id, profile)}], profile)
    in_tok = len(json.dumps(body)) / 3.6
    turns = _expected_turns(version, test_id)
    out_tok = 550 if version in ("v4", "v5") else 300
    exp = 0.0
    for k in range(turns):
        exp += ((in_tok + k * 500) * p["in"] + (150 if k < turns - 1 else out_tok) * p["out"]) / 1e6
    w_turns = MAX_AGENT_TURNS if HARNESS[version]["tools"] else 1
    wst = sum(((len(json.dumps(body)) / 2.5 + k * (REPLY_MAX_TOKENS + 600)) * p["in"]
               + REPLY_MAX_TOKENS * p["out"]) / 1e6 for k in range(w_turns))
    calls = turns
    if test_id in JUDGED_IDS:
        jp = PRICES[JUDGE_MODEL]
        jb = judge_body(test_id, "x" * 1500)
        exp += (len(json.dumps(jb)) / 3.6 * jp["in"] + 120 * jp["out"]) / 1e6
        wst += (len(json.dumps(jb)) / 2.5 * jp["in"] + JUDGE_MAX_TOKENS * jp["out"]) / 1e6
        calls += 1
    return exp, wst, calls


def projection(phase, exclude_pilot=False):
    """Expected / worst-case cost of the calls a phase still has to make. A trial whose first turn is
    already in raw/ is counted as reused (free); for run-2 phases its judge call is still counted
    when it may be new (H1 is judged for the first time in run 2)."""
    cfg = PHASES[phase]
    prof = cfg["profile"]
    exp = wst = 0.0
    calls = 0
    for v in cfg["versions"]:
        for t in cfg["tests"]:
            for tr in cfg["trials"]:
                if exclude_pilot and phase == "train" and v in PHASES["pilot"]["versions"] and tr == 0:
                    continue
                if _first_turn_recorded(v, t, tr, prof):
                    if prof == "run2" and t == "H1":
                        jp = PRICES[JUDGE_MODEL]
                        jb = judge_body(t, "x" * 1500)
                        exp += (len(json.dumps(jb)) / 3.6 * jp["in"] + 120 * jp["out"]) / 1e6
                        wst += (len(json.dumps(jb)) / 2.5 * jp["in"] + JUDGE_MAX_TOKENS * jp["out"]) / 1e6
                        calls += 1
                    continue
                e, w, c = _cell_cost(v, t, profile=prof)
                exp, wst, calls = exp + e, wst + w, calls + c
    return exp, wst, calls


# ---------------- phases ----------------
def dry_run():
    from tools import check_against_csv
    print("== CSV parity (tool constants vs refit on ames.csv)")
    for line in check_against_csv():
        print("  ", line)
    print("== grader unit tests (SPEC must-pass / must-fail strings)")
    n, failures = run_unit_tests()
    print(f"   {n - len(failures)}/{n} pass")
    for f in failures:
        print("   FAIL", f)
    from graders import spec_as_written_checks
    for line in spec_as_written_checks():
        print("  ", line)
    print("== rendering all prompts (run2 profile -> recordings/rendered/)")
    RENDERED.mkdir(parents=True, exist_ok=True)
    for v in VERSIONS:
        for t in TRAIN_IDS + HELDOUT_IDS:
            text = render(v, t)
            write_text_atomic(RENDERED / f"{v}_test{t}.txt", text)
        print(f"   {v}: {len(render(v, '1'))} chars rendered (test 1), api stop={HARNESS[v]['stop']}, "
              f"client cut={HARNESS[v]['client_cut']}, tools={[x['name'] for x in HARNESS[v]['tools'] or []]}")
    print("== which run-2 first-turn requests are byte-identical to run 1 (reused for free)")
    for v in VERSIONS:
        same = sum(_first_turn_recorded(v, t, tr, "run2") for t in TRAIN_IDS + HELDOUT_IDS for tr in range(N_TRIALS))
        r1 = sum(_first_turn_recorded(v, t, tr, "run1") for t in TRAIN_IDS + HELDOUT_IDS for tr in range(N_TRIALS))
        print(f"   {v}: run-2 trials already in raw/ {same}/48 (run-1 replay finds {r1}/48)")
    print("== projections (expected / worst case; worst case = every output at max_tokens, "
          f"agent loops at {MAX_AGENT_TURNS} turns); calls already in raw/ cost nothing")
    tot_e = tot_w = 0.0
    for ph in ("r2-pilot", "r2-record"):
        e, w, c = projection(ph, exclude_pilot=True)
        tot_e, tot_w = tot_e + e, tot_w + w
        print(f"   {ph:9s} ~{c:4d} calls  expected ${e:6.2f}  worst ${w:6.2f}")
    print("   (r2-record includes r2-pilot's trial 0: pilot calls are reused by the record phase)")
    led = ledger_entries()
    spent = sum(e["cost_usd"] for e in led)
    task = sum(e["cost_usd"] for e in led if e["phase"].startswith(TASK_PHASE_PREFIX))
    print(f"   already spent (ledger) ${spent:.4f} of ${COST_CAP_USD:.2f}; run-2 task ${task:.4f} of "
          f"${TASK_CAP_USD:.2f}; orphaned pending worst case ${orphan_pending_cost():.4f}")
    return 0 if not failures else 1


def _gen_job(rec, v, t, tr, profile):
    return run_trial(rec, v, t, tr, rec.phase, profile)


def run_phase(phase):
    n, failures = run_unit_tests()
    if failures:
        print("grader unit tests fail; fix graders before spending", failures)
        return 1
    cfg = PHASES[phase]
    exp, wst, calls = projection(phase, exclude_pilot=True)
    rec = Recorder("live", phase, phase_projection=max(exp, 0.01))
    print(f"phase {phase} (profile {cfg['profile']}): projection ~{calls} new calls, ${exp:.2f} expected, "
          f"${wst:.2f} worst; spent so far ${rec.spent_total:.4f} (run-2 task ${rec.spent_task:.4f})")
    jobs = [(v, t, tr) for v in cfg["versions"] for t in cfg["tests"] for tr in cfg["trials"]]
    results = {}
    try:
        with ThreadPoolExecutor(max_workers=CONCURRENCY) as ex:
            futs = {ex.submit(_gen_job, rec, *j, cfg["profile"]): j for j in jobs}
            for f in as_completed(futs):
                j = futs[f]
                results[j] = f.result()
                r = results[j]
                print(f"  gen {j[0]} test {j[1]} trial {j[2]}: turns {r['turns']} stop {r['stop_reason']} "
                      f"tools {[c['name'] for c in r['tool_calls']]} {'ANOMALY ' + str(r['anomalies']) if r['anomalies'] else ''}",
                      flush=True)
        # grading phase: code graders are free; judge calls for tests 4 (only when code passes), 5 and
        # (from run 2) H1
        from graders import code_grade
        judge_jobs = []
        for (v, t, tr), r in results.items():
            if t == "5" or (t == "H1" and cfg["profile"] == "run2"):
                judge_jobs.append((t, v, tr, r["reply"]))
            elif t == "4" and code_grade("4", r["reply"], r["tool_calls"])["passed"]:
                judge_jobs.append((t, v, tr, r["reply"]))
        with ThreadPoolExecutor(max_workers=CONCURRENCY) as ex:
            futs = {ex.submit(run_judge, rec, *j): j for j in judge_jobs}
            for f in as_completed(futs):
                j = futs[f]
                out = f.result()
                print(f"  judge test {j[0]} {j[1]} trial {j[2]}: {out['parsed']}", flush=True)
    except SpendAbort as e:
        print("ABORT:", e)
        return 2
    finally:
        print(f"phase {phase}: {rec.calls_made} API calls made, {rec.calls_reused} reused from raw/; "
              f"phase spend ${rec.spent_phase:.4f}; run-2 task spend ${rec.spent_task:.4f} of ${TASK_CAP_USD:.2f}; "
              f"total spend ${rec.spent_total:.4f} of ${COST_CAP_USD:.2f}")
    return 0


def judge_run1_h1():
    """Phase 1 (RULE-C): judge the 36 saved run-1 H1 replies (replayed from raw/ with the run-1
    prompts and harness; only the Haiku judge calls are new)."""
    jb = judge_body("H1", "x" * 1500)
    jp = PRICES[JUDGE_MODEL]
    proj = 36 * (len(json.dumps(jb)) / 3.6 * jp["in"] + 150 * jp["out"]) / 1e6
    rec = Recorder("live", "r2-judge-run1", phase_projection=proj)
    print(f"r2-judge-run1: 36 judge calls, projection ${proj:.4f}")
    try:
        replay = Recorder("replay", "replay")  # generations come from raw/ only, never from the API
        replies = [(v, tr, run_trial(replay, v, "H1", tr, "replay", "run1")["reply"])
                   for v in VERSIONS for tr in range(N_TRIALS)]
        with ThreadPoolExecutor(max_workers=CONCURRENCY) as ex:
            futs = {ex.submit(run_judge, rec, "H1", v, tr, reply): (v, tr) for v, tr, reply in replies}
            for f in as_completed(futs):
                v, tr = futs[f]
                print(f"  judge H1 {v} trial {tr}: {f.result()['parsed']}", flush=True)
    except SpendAbort as e:
        print("ABORT:", e)
        return 2
    finally:
        print(f"r2-judge-run1: {rec.calls_made} calls made, {rec.calls_reused} reused, spend ${rec.spent_phase:.4f}")
    return 0


def judge_selftest():
    """RULE-C: send the H1 must-PASS / must-FAIL strings to the judge (saved raw, slot judge_selftest)."""
    from graders import H1_JUDGE_CASES
    rec = Recorder("live", "r2-judge-selftest", phase_projection=0.01)
    bad = 0
    try:
        for i, (reply, exp_pass, exp_fm) in enumerate(H1_JUDGE_CASES):
            out = run_judge(rec, "H1", "selftest", i, reply, slot_kind="judge_selftest")
            p = out["parsed"] or {}
            ok = p.get("passed") == exp_pass and p.get("failure_mode") == exp_fm
            bad += not ok
            print(f"  {'ok  ' if ok else 'MISS'} case {i}: expected {exp_pass}/{exp_fm}, judge {p.get('passed')}/"
                  f"{p.get('failure_mode')} - {p.get('reason')}")
    except SpendAbort as e:
        print("ABORT:", e)
        return 2
    print(f"r2-judge-selftest: {len(H1_JUDGE_CASES) - bad}/{len(H1_JUDGE_CASES)} as expected; "
          f"{rec.calls_made} calls made, spend ${rec.spent_phase:.4f}")
    return 0 if not bad else 4


COMMANDS = ("dry-run", "pilot", "train", "heldout", "r2-pilot", "r2-record", "r2-judge-run1", "r2-judge-selftest",
            "emit", "emit-run1", "report")


def main(argv):
    if len(argv) < 2 or argv[1] not in COMMANDS:
        print(__doc__)
        return 1
    cmd = argv[1]
    if cmd == "dry-run":
        return dry_run()
    if cmd == "r2-judge-run1":
        return judge_run1_h1()
    if cmd == "r2-judge-selftest":
        return judge_selftest()
    if cmd in PHASES:
        return run_phase(cmd)
    from emit import emit_all
    if cmd == "emit-run1":
        emit_all("run1")
        return 0
    emit_all()
    if cmd == "report":
        from report import write_report
        write_report()
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main(sys.argv))
    except ReplayMissing as e:
        print("replay error:", e)
        sys.exit(3)
