"""Print recorded trials from raw/ (replay only, no API).

  python show.py v0 4            all recorded trials of v0 test 4
  python show.py v5 2 0 --full   one trial, with the full output and tool calls
"""
from __future__ import annotations

import json
import sys

from api import Recorder, ReplayMissing
from common import N_TRIALS
from emit import grade_trial
from harness import run_trial


def main(argv):
    trials = [int(argv[3])] if len(argv) > 3 and argv[3].isdigit() else range(N_TRIALS)
    full = "--full" in argv
    rec = Recorder("replay", "show")
    for v in argv[1].split(","):
        for t in argv[2].split(","):
            show_cell(rec, v, t, trials, full)


def show_cell(rec, v, t, trials, full):
    for tr in trials:
        try:
            g = run_trial(rec, v, t, tr, "show")
            x = grade_trial(rec, g)
        except ReplayMissing:
            continue
        print(f"===== {v} test {t} trial {tr}: {'PASS' if x['passed'] else 'FAIL'} {x['failure_mode']} "
              f"| turns {g['turns']} stop {g['stop_reason']} | {x['verdict']}")
        print(f"extra {x['extra']} code {x['grader_trace']['code']}")
        if g["anomalies"]:
            print("ANOMALIES", g["anomalies"])
        for c in g["tool_calls"]:
            print(f"TOOL {c['name']} {json.dumps(c['input'])} -> {json.dumps(c['result'])[:300]}")
        print("--- reply ---")
        print(x["reply"])
        if full:
            print("--- full output ---")
            print(g["full_output"])


if __name__ == "__main__":
    main(sys.argv)
