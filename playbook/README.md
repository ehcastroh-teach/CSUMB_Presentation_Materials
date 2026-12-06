# Prompting Playbook (v2, still under construction)

A hands-on replay of how one prompt gets fixed, one failure at a time. You read a prompt, run its tests, open a
result to see why it failed, and watch the grid turn green. You finish with a wrap-up that shows what a prompt
cannot do on its own.

**Try it online:** https://ehcastroh-teach.github.io/CSUMB_Presentation_Materials/playbook/

**Try it offline:** double-click `Open-Playbook.command` (macOS) or `Open-Playbook.bat` (Windows) in the repository
root, or open `docs/playbook/index.html` in any browser. No install, no account, no API key.

## The scenario

GodZillow is a fictional parody of a home marketplace. Its assistant, Reggie, answers buyer questions using Ames,
Iowa sales data. Six prompt versions (v0 to v5) fix problems in turn. The app runs 21 tests against every version.
Every reply you read in the app is a real recorded run of `claude-sonnet-4-6`, graded by code checks and a
`claude-haiku-5-5` judge, and replayed unedited. Nothing in the app calls a live model.

## How the app is laid out

| Tab | What it shows |
|---|---|
| Start | The scenario and how to use the app. |
| Prompts | The six prompt versions. Run one and watch the grid change. |
| Evals | The grid of tests by version, with a dashboard of pass rates, intervals and a ranked "Fix this next" list. |
| Problem | The ticket and the suite of 21 tests: what each one checks and how it is graded. |
| Hold-out | Held-out tests, recorded but not shown in this build. |
| Wrap-up | Appears once you have run the last version. |

The "Runs per cell" menu sets how many recorded runs count per cell (3, 6 or 12). Fewer runs show how noisy a few
samples are; more give a steadier pass rate.

## What is in this folder

| Path | What it is |
|---|---|
| `godzillow-prompts/v0.txt` to `v5.txt` | The six prompt versions, exactly as recorded. Diff them to see each fix. |
| `brand/` | The fictional GodZillow logos used in the app. |

## Good ways to use it

- **Guess first.** Before you run the next version, guess which test cells will flip, and write your guess down.
- **Read the failures.** Open a red cell and read two or three replies before you read the explanation.
- **Diff the prompts.** Compare `v1.txt` with `v2.txt` in your editor and ask what that one change had to do with
  the tests that turned green.
- **Notice the partials.** Cells that pass some of the time are the interesting ones. A test that passes 6 of 12
  tells you the fix is fragile, not that it works.

## Be honest about what it shows

Each cell is a small number of samples, not a statistic. The tests, rubrics and judge are mine. The tests that a
judge model grades (6, 7, 17, 18, 19, 20 and 23) have not yet been calibrated against a human grader, so treat
their columns with extra caution. Treat the grid as a teaching device that shows the method, not as a benchmark
of any model.
