# Ames Housing Regression - CSUMB Session Materials

Everything from the session in one place: the hands-on regression activity you worked through, the starter skills you can reuse on your own projects, and the reference material I mentioned. Clone it or download the ZIP, and you have the whole thing.

If you only take one thing from this page: the activity in `Ames_Regression/` is designed to be broken on purpose. You fill in the blanks, you render, you interpret the output. That is the exercise, not a setup failure.

---

## What is in here

| Path | What it is |
|---|---|
| `Ames_Regression/` | The hands-on activity: a Quarto document, the Ames housing data, and an instructor solutions copy. Start with its README. |
| `skills/` | Starter agent skills you can drop into your own tooling. One folder per skill, each with a `SKILL.md`. |
| `resources/` | Reference PDFs and links from the session: readings, cheat sheets, the material I said I would send. |
| `contact.md` | How to reach me and where to follow along. |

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
