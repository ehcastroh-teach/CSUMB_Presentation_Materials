# Prompting Playbook (v2, still under construction)

A hands-on replay of how one prompt gets fixed, one failure at a time. You read a prompt, run its tests, open a
result to see why it failed, predict the next fix, apply it, and watch the grid turn green. You finish with a
wrap-up and a short concept check.

**Try it online:** https://ehcastroh-teach.github.io/CSUMB_Presentation_Materials/playbook/

**Try it offline:** double-click `Open-Playbook.command` (macOS) or `Open-Playbook.bat` (Windows) in the repository
root, or open `docs/playbook/index.html` in any browser. No install, no account, no API key.

## The scenario

GodZillow is a fictional parody of a home marketplace. Its assistant, Reggie, answers buyer questions using Ames,
Iowa sales data. Six prompt versions (v0 to v5) fix five problems in turn. Every reply you read in the app is a
real recorded run of `claude-sonnet-4-6`, graded by code checks and a `claude-haiku-5-5` judge, and replayed
unedited. Nothing in the app calls a live model.

## What is in this folder

| Path | What it is |
|---|---|
| `godzillow-prompts/v0.txt` to `v5.txt` | The six prompt versions, exactly as recorded. Diff them to see each fix. |
| `brand/` | The fictional GodZillow logos used in the app. |

## Good ways to use it

- **Predict first.** Before you apply a fix, guess which test cells will flip. The app asks, but you can also
  write your guess down.
- **Read the failures.** Open a red cell and read two or three replies before you read the explanation.
- **Diff the prompts.** Compare `v1.txt` with `v2.txt` in your editor and ask what that one change had to do with
  the tests that turned green.
- **Notice the partials.** Cells that pass some of the time are the interesting ones. A test that passes 4 of 6
  tells you the fix is fragile, not that it works.

## Be honest about what it shows

Each cell is six samples, not a statistic. The tests, rubrics and judge are mine, and two of the newest tests are
not yet calibrated against a human grader. Treat the grid as a teaching device that shows the method, not as a
benchmark of any model.
