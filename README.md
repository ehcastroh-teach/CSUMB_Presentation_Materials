# Ames Housing Regression - CSUMB Session Materials

Everything from the session in one place: the hands-on regression activity you worked through, the starter skills you can reuse on your own projects, and the reference material I mentioned. Clone it or download the ZIP, and you have the whole thing.

If you only take one thing from this page: the activity in `Ames_Regression/` is designed to be broken on purpose. You fill in the blanks, you render, you interpret the output. That is the exercise, not a setup failure.

---

## What is in here

| Path | What it is |
|---|---|
| `Ames_Regression/` | The hands-on activity: a Quarto document, the Ames housing data, and an instructor solutions copy. Start with its README. |
| `app/` | The Prompting Playbook replay app (v2, still under construction). Double-click `Open-Playbook.command` (Mac) or `Open-Playbook.bat` (Windows) to open it. See below. |
| `skills/` | Starter agent skills you can drop into your own tooling. One folder per skill, each with a `SKILL.md`. |
| `resources/` | Reference PDFs and links from the session: readings, cheat sheets, the material I said I would send. |
| `contact.md` | How to reach me and where to follow along. |

---

## Try the Prompting Playbook (v2, still under construction)

A replay of a prompt-debugging journey: you step through five fixes to a prompt and watch the test results change. Nothing is live and nothing is billed: every run is recorded.

**Easiest: double-click a launcher** in the top folder of this repo (after you clone it or unzip the download):

| Your computer | Double-click |
|---|---|
| Mac | `Open-Playbook.command` (the first time, right-click it and choose **Open**) |
| Windows | `Open-Playbook.bat` |
| Linux | run `./Open-Playbook.command` in a terminal |

It opens `app/dist/prompting-playbook.html` in your browser. That file is the whole app, so you can also just double-click it directly. No install, no server, no internet needed except for the fonts, which fall back to system fonts when offline.

**From a terminal** (any system), from the folder you cloned:

```sh
open app/dist/prompting-playbook.html        # Mac
xdg-open app/dist/prompting-playbook.html    # Linux
start app\dist\prompting-playbook.html       # Windows (cmd)
```

Or serve it locally if your browser blocks local files: `cd app && python3 -m http.server 8765`, then open <http://127.0.0.1:8765/>.

This is v2 of a prototype. The Meridian scenario is complete. The GodZillow scenario shows its Start screen and first prompt only; its recorded results are still being added. Expect rough edges, and tell me what you find.

---

## Getting the activity running

**1. Get the files.** Clone this repository, or use the green **Code** button above and choose *Download ZIP*, then unzip.

**2. Install the R packages** (once per machine):

```r
install.packages(c("tidyverse", "knitr", "rmarkdown"))
```

**3. Install the VS Code extensions** `quarto.quarto` (Posit) and `REditorSupport.r`, then use **File > Open Folder** on `Ames_Regression/` and press **Preview** on `regression-activity-ames.qmd`. This activity assumes VS Code; RStudio users can open `Ames_Regression/Ames_Regression.Rproj` and press **Render** instead.

Full instructions, including the Quarto CLI install and what to do when the first render fails, are in `Ames_Regression/README.md`.

**No R installed?** You need R and either VS Code or RStudio. VS Code users also need the Quarto CLI; RStudio ships its own. If you cannot install anything on your machine, tell me and I will put the activity in a browser-based environment you can open with a link. That offer is real, not a formality.

---

## Want more of this?

The material in this repo is a sample, not a catalogue. If you found it useful and there is something adjacent you would rather learn - another dataset, the modeling side instead of the inference side, how to wire these agent skills into your own workflow, whatever it is - open an issue on this repo or use anything in `contact.md` and tell me what you want. If enough people want the same thing, or one person is specific enough about what they need, I will build it and send it to you.

That is the whole ask. No form, no list to join.
