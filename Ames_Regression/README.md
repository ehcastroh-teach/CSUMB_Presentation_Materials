# Regression Activity: Ames Housing

A single-period, in-class regression activity for R. Students take the Ames Housing data, describe the relationship between living area and sale price, fit a simple linear model, run the inference, and check the conditions that make the inference valid.

The worksheet is deliberately incomplete. Blank chunks and `__` placeholders are the exercise; the file will not render until a student fills them in. A completed reference version lives in `solutions/`.

---

## Learning Objectives

- Summarize a quantitative explanatory variable and a quantitative response variable, and compute their correlation
- Read a scatterplot of price against area and describe shape, direction, spread, and unusual points
- Fit and interpret a simple linear regression, including the y-intercept, slope, p-value, and R-squared
- Translate a research question into null and alternative hypotheses, verbally and symbolically
- Check the conditions for inference using the four diagnostic plots and decide whether the t-based results can be trusted
- Recognize when an omitted variable (overall quality) changes the conclusion

---

## What is in the box

| File | Role |
|---|---|
| `regression-activity-ames.qmd` | The student worksheet. Open this in RStudio and work top to bottom. |
| `Ames_Regression.Rproj` | RStudio project file. Open it first so the working directory is the project root and `data/ames.csv` resolves. |
| `data/ames.csv` | The dataset: 2,930 residential sales in Ames, Iowa (2006-2010), 82 columns. Already reshaped to use `price` and `area` as the two focal columns. |
| `regression-activity-ames-solutions.qmd` | Instructor reference: every blank filled in, with model answers. |

Variable source for the full dataset: [Ames Data Documentation](https://jse.amstat.org/v19n3/decock/DataDocumentation.txt).

The two focal variables:

| Column | Meaning |
|---|---|
| `price` | Sale price in USD |
| `area` | Above grade (ground) living area, in square feet |

`Overall.Qual` (1-10, overall material and finish quality) appears in the final "Next Steps" model.

---

## Setup

You need two things installed: R (4.0 or later) and either RStudio or the Quarto CLI. RStudio ships its own Quarto, so if you install RStudio you are done.

**1. Get the project.** This folder is part of the session repository, so if you cloned or unzipped that, you already have it: everything below runs from `Ames_Regression/`. Work there, not from the repository root.

**2. Install the R packages** (once per machine):

```r
install.packages(c("tidyverse", "knitr", "rmarkdown"))
```

Any recent version of these three works; the document uses no package-specific edge cases. If a prompt asks whether to compile packages from source, say no - the binaries from CRAN are fine.

**3. Open `Ames_Regression.Rproj`.** This sets the working directory to the project root, which is what makes `read_csv("data/ames.csv")` work.

**4. Render.** In RStudio, press **Render**. From a terminal:

```bash
quarto render regression-activity-ames.qmd
```

Expect the render to fail on the first blank chunk in the student worksheet. That is the activity, not a setup problem: the model chunk is empty and the diagnostic plots contain `__`, which R cannot parse. Work chunk by chunk in RStudio, or fill in the blanks and render again.

---

## For instructors

- `regression-activity-ames-solutions.qmd` renders end to end. It uses the same data and the same chunk layout, so line-by-line comparison with a student's file is straightforward.
- The activity assumes students have seen `lm()`, `summary()`, and the four base-R diagnostic plots; it does not introduce them.
- The "Next Steps" section exists to show that a second predictor can overturn the simple-regression story. It is optional if time is short.
