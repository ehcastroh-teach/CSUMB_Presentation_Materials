# Audit a regression with an agent: starter

An empty project for the lesson "Anyone Can Generate It. Can You Judge It?". You fill in `AGENTS.md`, build a skill, then judge the report the agent writes.

## Set up (10 minutes)

1. Make your own copy: on GitHub choose "Use this template" if this folder is its own repository, or copy the `starter/` folder to a new public repository.
2. Add the class files from https://github.com/jcanner/regression-activity :
   - `data/ames.csv` into `data/`
   - `regression-activity-ames.qmd` into the project root, renamed `activity.qmd`
3. Install R and Quarto, as in the class activity. Render `activity.qmd` once to check your setup.
4. Open the folder in Codex, Claude Code or Gemini CLI.

## What is in the folder

| Path | Purpose |
|---|---|
| `AGENTS.md` | The agent's instructions. You write it during the lesson. |
| `data/` | Read-only input. Put `ames.csv` here. |
| `skills/` | Skills you build, one folder each, with a `SKILL.md`. |
| `agents/` | Optional specialist agents (analyst, writer, reviewer). |
| `reports/` | Everything the agent writes goes here. |
| `log.md` | Append-only record of what the agent did. |
| `REVIEW.md` | Your checklist for judging a report. You sign the last line. |
| `.gemini/settings.json` | Makes Gemini CLI read `AGENTS.md` instead of `GEMINI.md`. |

## Which tool reads AGENTS.md

- **Codex** reads `AGENTS.md` natively.
- **Claude Code** reads `CLAUDE.md`. Newer versions (2.1.277 and later) read `AGENTS.md` only when no `CLAUDE.md` or `CLAUDE.local.md` is present. If you have your own `CLAUDE.md`, add the line `@AGENTS.md` to it. Check your version's documentation if this does not work.
- **Gemini CLI** reads `GEMINI.md` by default. The included `.gemini/settings.json` points it at `AGENTS.md`.

Tool behavior changes often. If your tool ignores `AGENTS.md`, ask it to read the file first, then check its documentation.

## Public repository

Keep this repository public only if nothing private is in it: no keys, no personal notes, no data you may not share.
