# Anyone Can Generate It. Can You Judge It?

Slides, four interactive pages and a starter project from a 50-minute guest lesson on applied AI: prompt, agent, skill, judge. Given to statistics and data science undergraduates at CSU Monterey Bay on December 7, 2026.

Anyone can get a model to produce an analysis. The lesson is about checking it, using the Ames housing data and a regression that five unusual homes can bend.

---

## Open it

Clone the repository (or download the ZIP), then open one file:

```bash
git clone https://github.com/ehcastroh-teach/CSUMB_Presentation_Materials.git
cd CSUMB_Presentation_Materials/colloquium
open docs/index.html     # Linux: xdg-open, Windows: start docs\index.html
```

Everything runs in the browser, offline, with no install. If your browser blocks something when opened from a file, serve the folder instead: `python3 -m http.server -d docs 8000`, then visit http://localhost:8000.

---

## What is in here

| Path | What it is |
|---|---|
| `docs/index.html` | Start page. Links everything below. |
| `docs/deck.html`, `docs/deck.pdf` | The 35 slides, as a keyboard-driven page and as a PDF. |
| `docs/prompt-ladder.html` | Practice on your own: how a prompt improves one step at a time. |
| `docs/harness.html`, `agent-run.html`, `skill.html` | Interactive pages for the harness, an agent run and a skill. |
| `starter/` | The empty project students copy and build in. Start with its README. |
| `deck/source/`, `scripts/` | The slide source and the scripts that build and check it. |

Slide keys: right arrow, PageDown or Space for next; left arrow or PageUp for previous; `G` for the slide list; `F` for full screen. An address such as `docs/deck.html#five-homes` opens that slide.

The words you will meet: a **harness** is the program that runs a model and gives it tools; a **skill** is a folder of instructions the agent loads when needed; `AGENTS.md` is the file of standing instructions for a project.

The runs and responses on the interactive pages are saved examples written from the class Ames data. They are not live model output.

---

## For instructors

Needs Python 3 only; the PDF step and `check_deck.py` also need Playwright (`pip install playwright && playwright install chromium`).

```bash
python3 scripts/build_deck.py --pdf    # rebuild docs/deck.html and docs/deck.pdf
python3 scripts/check_deck.py          # every slide's text fits
python3 scripts/check_site.py          # links, files and fonts resolve
```

This repository is the version of record for the deck. The lesson uses the Ames data from the class activity in `../Ames_Regression/`; see its `DATA_NOTICE.md`.

---

## Author

Elias Castro Hernandez, [ehcastroh.me](https://ehcastroh.me). Questions or corrections: open an issue on this repository.
