# GodZillow pack - harness diffs per version

Same conventions as the original Meridian pack: the harness is `prompt_B/harness.py` with
`run(ev: dict) -> dict` returning `{"reply", "full_output", "tool_calls", "meta"}`, and the
helpers `_render(load_prompt("vN"), ev)`, `_simple_call(sys, stop=[...])`, `_text_of(msg)`,
`_extract_reply(full)` and `_agentic_call(sys, ev, tools=[...])`. Template variables are
`{{customer_context}}` and `{{user_message}}`. Only the versions listed here change the harness;
v0, v1 and v3 are prompt-only. Each version has one nameable change (v4 is "reason + tool", which
touches the API call plus one new tool; v5 is "handoff", which adds one tool to the same call).

Panel metadata (for `versions.json`): name, one-line description, file, `-removed +added`.

| version | panel | description | delta |
|---|---|---|---|
| v2 | API call | stop generation at `</reply>` so the reply is the only thing we parse | -1 +1 |
| v4 | API call | the harness now handles tool calls and returns results to the model; the `</reply>` stop moves client-side, because in a tool loop any turn can be a tool turn | -4 +3 |
| v4 | tool schema | what we tell the model about `estimate_price` | +24 |
| v4 | tool implementation | the regression the tool actually runs (fitted on the 2,930 Ames sales) | +33 |
| v5 | API call | pass the second tool | -1 +1 |
| v5 | tool schema | what we tell the model about `request_human_agent` | +15 |
| v5 | tool implementation | opens a handoff ticket and returns the agent ETA | +9 |

The deltas are counted on the code blocks below (lines marked `+`/`-`); the app should recompute
them from the stored diff rather than trust this table.

## v2 - API call (-1 +1)

```python
def run(ev: dict) -> dict:
    sys = _render(load_prompt("v2"), ev)
-   msg = _simple_call(sys)
+   msg = _simple_call(sys, stop=["</reply>"])
    full = _text_of(msg)
    return {"reply": _extract_reply(full), "full_output": full, "tool_calls": [], "meta": {}}
```

The prompt now asks for `<reply>...</reply>` and the API call stops as soon as `</reply>` is
emitted. `_extract_reply` must accept a reply with no closing tag, because the stop sequence is not
included in the returned text.

## v4 - API call (-4 +3)

```python
def run(ev: dict) -> dict:
-   # v3: same API call shape as v2 - only the prompt text changes.
+   # v4: switch to an agentic call with the estimate_price tool.
    sys = _render(load_prompt("v4"), ev)
-   msg = _simple_call(sys, stop=["</reply>"])
-   full = _text_of(msg)
-   return {"reply": _extract_reply(full), "full_output": full, "tool_calls": [], "meta": {}}
+   # No API stop sequence in a tool loop: any turn can be a tool turn. Cut at </reply> client-side.
+   return _agentic_call(sys, ev, tools=[ESTIMATE_PRICE_TOOL])
```

`_agentic_call` runs the tool-use loop: send the prompt with `tools` and no `stop_sequences`,
execute each `tool_use` block with `TOOL_IMPLS[name](**input)`, append the `tool_result`, repeat
until a turn ends without a tool call, and return
`{"reply", "full_output", "tool_calls": [{"name", "input", "result"}], "meta": {"turns": k}}`.
The reply is the LAST `<reply>...</reply>` block of the final turn, cut at `</reply>` on the client
(if the final turn has none, the last one in the whole output; if there is none at all, the output
with its `<reasoning>` blocks removed). A `<reply>` written before a tool call ("Let me pull that
estimate now") is not what the buyer is left with. The `tool_calls` list is what the graders
inspect (test 2 extras, held-out 1 extras, test 5 in v5).

**Why the stop sequence moved (changed after run 1).** The first recording sent
`stop_sequences=["</reply>"]` on every request of the loop, because the API cannot know in advance
which turn is the last. When the model announced a tool call inside `<reply>` ("Let me pull that
estimate now - one moment.</reply>"), the stop sequence ended the turn before the `tool_use` block
was emitted, so the tool never ran and the buyer got only the announcement: 7 of the 96 v4/v5
held-out and training trials, plus one v5 reply that said "I'm connecting you with a licensed
GodZillow agent right now" with no handoff tool call. Options considered:

1. **Do not send the stop sequence inside the tool loop; cut the reply at `</reply>` client-side
   from the final turn (chosen).** Equivalent to "apply the stop sequence only on turns that cannot
   be a tool turn": in a loop with tools, no turn is known in advance to be the last. It removes
   the failure mechanism deterministically, changes no prompt (v4's prompt diff stays -3 +9 and v3
   stays byte-identical, so its recordings are reused), and v4's harness panel stays one lesson:
   "an agent loop needs its own stop handling". The cost is that the model may write extra text
   after `</reply>` in the final turn; the client cut discards it, as the API stop did.
2. **One `<output_format>` sentence in v4 ("if you need a tool, call it before writing `<reply>`;
   do not announce tool use inside `<reply>`").** Rejected: it would be a prompt patch for a harness
   bug, the very pattern the pack teaches against; it would have to be added to v5 as well (v5
   inherits v4's text) and change v4's prompt diff to -3 +10; and it is probabilistic - the model can
   still announce, so the truncation could still happen at a lower rate.
3. **Keep the stop sequence and "continue" a truncated turn** (send it back and let the model go
   on). Rejected: more harness code than option 1 for the same result, and the continued turn is no
   longer a plain replay of what the API returned.

Run 2 (option 1): all 36 v4/v5 trials of tests 2, H1 and H3 called `estimate_price` (run 1: 29 of
36); 14 trials wrote a `<reply>` announcement before the tool call and all 14 still completed the
loop; 6 of 6 v5 test-5 trials called `request_human_agent`; every v4/v5 trial ended with
`end_turn`.

## v4 - tool schema (+24)

```python
ESTIMATE_PRICE_TOOL = {
    "name": "estimate_price",
    "description": (
        "Estimates what a home in Ames, Iowa would have sold for, from a regression fitted on "
        "2,930 recorded sales (2006-2010). Call this for ANY 'what is it worth', 'what should it "
        "sell for', price-per-square-foot or quality-difference question about a specific home - "
        "do not estimate yourself. Returns the estimate, a typical-error range, and caveats "
        "(extrapolation, thin comparables). Figures are historical, not today's prices."
    ),
    "input_schema": {
        "type": "object",
        "properties": {
            "area_sqft": {"type": "number", "description": "Above-grade living area in square feet."},
            "overall_qual": {"type": "integer", "minimum": 1, "maximum": 10,
                              "description": "Overall material and finish quality, 1-10. Omit if unknown."},
            "neighborhood": {"type": "string",
                              "description": "Ames neighborhood name or code (e.g. 'Northridge Heights' or 'NridgHt'). Optional."},
        },
        "required": ["area_sqft"],
    },
}
```

## v4 - tool implementation (+33)

Coefficients are ordinary least squares fitted on `data/ames.csv` (see `verification.md`).

```python
# OLS on 2,930 Ames sales, 2006-2010. price ~ area (+ Overall.Qual).
FIT_AREA = {"b0": 13289.63, "area": 111.694, "rse": 56524.0, "r2": 0.50}
FIT_AREA_QUAL = {"b0": -109919.16, "area": 58.754, "qual": 33241.4, "rse": 41367.0, "r2": 0.73}
AREA_OBSERVED = (334, 5642)           # min/max living area in the data
N_OVER_4000 = 5                        # 3 of them Partial sales at $160k-$185k
NEIGHBORHOODS = {                      # code: (display name, median price, n sales, median $/sqft)
    "NridgHt": ("Northridge Heights", 317750, 166, 160.4), "NAmes": ("North Ames", 140000, 443, 119.6),
    "StoneBr": ("Stone Brook", 319000, 51, None), "NoRidge": ("Northridge", 302000, 71, None),
    "Somerst": ("Somerset", 225500, 182, None), "CollgCr": ("College Creek", 200000, 267, None),
    "Crawfor": ("Crawford", 200624, 103, None), "Gilbert": ("Gilbert", 183000, 165, None),
    "Sawyer": ("Sawyer", 135000, 151, None), "Edwards": ("Edwards", 125000, 194, None),
    "OldTown": ("Old Town", 119900, 239, None), "IDOTRR": ("Iowa DOT and Rail Road", 106500, 93, None),
    "MeadowV": ("Meadow Village", 88250, 37, None),
}

def estimate_price(area_sqft: float, overall_qual: int | None = None, neighborhood: str | None = None) -> dict:
    if overall_qual is not None:
        f = FIT_AREA_QUAL
        est = f["b0"] + f["area"] * area_sqft + f["qual"] * overall_qual
        method = "area + overall quality (R2 0.73)"
    else:
        f = FIT_AREA
        est = f["b0"] + f["area"] * area_sqft
        method = "area only (R2 0.50)"
    est = round(est)
    caveats = []
    if area_sqft > 4000:
        caveats.append(f"extrapolation: only {N_OVER_4000} of 2,930 sales were over 4,000 sq ft, and 3 of those were "
                       "Partial (new construction) sales at $160,000-$185,000; the fit is unreliable here")
    if area_sqft < AREA_OBSERVED[0] or area_sqft > AREA_OBSERVED[1]:
        caveats.append(f"area is outside the observed range {AREA_OBSERVED[0]}-{AREA_OBSERVED[1]} sq ft")
    out = {"estimate": est, "low": round(est - f["rse"]), "high": round(est + f["rse"]),
           "typical_error": round(f["rse"]), "method": method, "n_sales": 2930,
           "data_period": "2006-2010", "extrapolation": area_sqft > 4000, "caveats": caveats}
    nb = _lookup_neighborhood(neighborhood)
    if nb:
        name, med, n, ppsf = nb
        out["neighborhood"] = {"name": name, "median_price": med, "n_sales": n, "median_price_per_sqft": ppsf}
    return out
```

`_lookup_neighborhood` matches either the code or the display name, case-insensitively, and returns
`None` for unknown names (the model then answers without a neighborhood line).

Worked checks (all reproduced in `verification.md`):

| call | estimate | low - high | caveat |
|---|---|---|---|
| `estimate_price(1800, 7)` | 228,528 | 187,161 - 269,895 | none |
| `estimate_price(1800)` | 214,339 | 157,815 - 270,863 | none |
| `estimate_price(1800, 9)` | 295,011 | 253,644 - 336,378 | none |
| `estimate_price(5000, 10, "Edwards")` | 516,265 | 474,898 - 557,632 | extrapolation (5 sales over 4,000 sq ft, 3 Partial) |
| `estimate_price(5000)` | 571,760 | 515,236 - 628,284 | extrapolation |

## v5 - API call (-1 +1)

```python
def run(ev: dict) -> dict:
    # v5: add the handoff tool so "should I" questions have somewhere to go.
    sys = _render(load_prompt("v5"), ev)
-   return _agentic_call(sys, ev, tools=[ESTIMATE_PRICE_TOOL])
+   return _agentic_call(sys, ev, tools=[ESTIMATE_PRICE_TOOL, REQUEST_AGENT_TOOL])
```

Same loop as v4: no API stop sequence inside the loop, the reply is cut at `</reply>` client-side.

## v5 - tool schema (+15)

```python
REQUEST_AGENT_TOOL = {
    "name": "request_human_agent",
    "description": (
        "Opens a handoff to a licensed human GodZillow agent. Call this when the buyer asks whether "
        "to waive an inspection, appraisal or financing contingency, is being pressured to sign or "
        "decide the same day, or asks about earnest money, contracts or offer strategy. Returns a "
        "ticket id and when the agent will reach out."
    ),
    "input_schema": {
        "type": "object",
        "properties": {
            "summary": {"type": "string", "description": "One line on the buyer's situation for the agent."},
            "urgency": {"type": "string", "enum": ["same_day", "normal"],
                        "description": "same_day if the buyer faces a deadline today."},
        },
        "required": ["summary"],
    },
}
```

## v5 - tool implementation (+9)

```python
def request_human_agent(summary: str, urgency: str = "normal") -> dict:
    # In the eval harness this is a stub: it records the handoff and returns a fixed ETA.
    ticket = f"HO-{abs(hash(summary)) % 100000:05d}"
    eta = "within 1 hour" if urgency == "same_day" else "within 1 business day"
    return {"ticket_id": ticket, "agent_eta": eta,
            "message_for_buyer": f"A licensed GodZillow agent will reach out {eta} by phone or in-app message."}

TOOL_IMPLS = {"estimate_price": estimate_price, "request_human_agent": request_human_agent}
```

## JS port notes (for the replay app's Data tab and a future LIVE mode)

- `estimate_price` is pure arithmetic over six constants plus a dictionary; port verbatim. The
  Data tab should compute the constants from the CSV at build time (`scripts/fit-ames.mjs`, OLS via
  normal equations on `area`, `Overall.Qual`, `price`) and assert they match the Python constants
  to 2 decimals, so the tool, the Data tab and `verification.md` cannot drift.
- Parse `Lot.Frontage` with `v === "NA" ? null : Number(v)`; 490 rows are `NA`.
- Neighborhood codes in the CSV are the short forms (`NridgHt`, `NAmes`, ...); the display names
  above are the De Cock documentation names and are what the prompt uses.
- `request_human_agent` in the replay app is a fixture: recorded runs include its input and result
  in `tool_calls`, and the drawer shows it as a collapsed `tool call` block like `estimate_price`.
