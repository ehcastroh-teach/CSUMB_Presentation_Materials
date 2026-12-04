"""Tool schemas and implementations, transcribed from harness-diffs.md (v4 and v5).

`estimate_price` uses the harness constants verbatim; `check_against_csv()` refits both OLS models
from Ames_Regression/data/ames.csv and asserts the constants and neighborhood table match.

One deliberate deviation: harness-diffs.md derives the handoff ticket id from Python's built-in
`hash(summary)`, which is salted per process (PYTHONHASHSEED). The ticket id goes back to the model
in the tool_result and therefore into the next request body, so a salted hash makes the recorded
conversation unreproducible and breaks resume-by-request-hash. Here it is a sha256 of the summary.
"""
from __future__ import annotations

import csv
import hashlib
import math
import statistics as st
from collections import defaultdict

from common import AMES_CSV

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

# OLS on 2,930 Ames sales, 2006-2010. price ~ area (+ Overall.Qual).
FIT_AREA = {"b0": 13289.63, "area": 111.694, "rse": 56524.0, "r2": 0.50}
FIT_AREA_QUAL = {"b0": -109919.16, "area": 58.754, "qual": 33241.4, "rse": 41367.0, "r2": 0.73}
AREA_OBSERVED = (334, 5642)
N_OVER_4000 = 5
NEIGHBORHOODS = {
    "NridgHt": ("Northridge Heights", 317750, 166, 160.4), "NAmes": ("North Ames", 140000, 443, 119.6),
    "StoneBr": ("Stone Brook", 319000, 51, None), "NoRidge": ("Northridge", 302000, 71, None),
    "Somerst": ("Somerset", 225500, 182, None), "CollgCr": ("College Creek", 200000, 267, None),
    "Crawfor": ("Crawford", 200624, 103, None), "Gilbert": ("Gilbert", 183000, 165, None),
    "Sawyer": ("Sawyer", 135000, 151, None), "Edwards": ("Edwards", 125000, 194, None),
    "OldTown": ("Old Town", 119900, 239, None), "IDOTRR": ("Iowa DOT and Rail Road", 106500, 93, None),
    "MeadowV": ("Meadow Village", 88250, 37, None),
}


def _lookup_neighborhood(neighborhood):
    if not neighborhood:
        return None
    q = str(neighborhood).strip().lower()
    for code, row in NEIGHBORHOODS.items():
        if q == code.lower() or q == row[0].lower():
            return row
    return None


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


def request_human_agent(summary: str, urgency: str = "normal") -> dict:
    # Stub: records the handoff and returns a fixed ETA. Stable hash (see module docstring).
    ticket = f"HO-{int(hashlib.sha256(summary.encode('utf-8')).hexdigest(), 16) % 100000:05d}"
    eta = "within 1 hour" if urgency == "same_day" else "within 1 business day"
    return {"ticket_id": ticket, "agent_eta": eta,
            "message_for_buyer": f"A licensed GodZillow agent will reach out {eta} by phone or in-app message."}


TOOL_IMPLS = {"estimate_price": estimate_price, "request_human_agent": request_human_agent}


def run_tool(name: str, tool_input: dict) -> tuple[object, bool]:
    """Execute a tool call. Returns (result, is_error). Bad input becomes an error result, not a crash."""
    fn = TOOL_IMPLS.get(name)
    if fn is None:
        return {"error": f"unknown tool {name}"}, True
    try:
        if name == "estimate_price":
            area = float(tool_input["area_sqft"])
            q = tool_input.get("overall_qual")
            q = int(q) if q is not None else None
            return fn(area, q, tool_input.get("neighborhood")), False
        return fn(str(tool_input["summary"]), str(tool_input.get("urgency", "normal"))), False
    except Exception as e:  # noqa: BLE001 - report to the model as a tool error
        return {"error": f"{type(e).__name__}: {e}"}, True


# ---------------- parity check against the CSV ----------------
def check_against_csv() -> list[str]:
    rows = list(csv.DictReader(open(AMES_CSV)))
    price = [float(r["price"]) for r in rows]
    area = [float(r["area"]) for r in rows]
    qual = [float(r["Overall.Qual"]) for r in rows]
    n = len(rows)
    out = [f"rows {n}"]
    assert n == 2930
    mx, my = sum(area) / n, sum(price) / n
    sxx = sum((a - mx) ** 2 for a in area)
    sxy = sum((a - mx) * (p - my) for a, p in zip(area, price))
    b1 = sxy / sxx
    b0 = my - b1 * mx
    sse = sum((p - (b0 + b1 * a)) ** 2 for a, p in zip(area, price))
    rse1 = math.sqrt(sse / (n - 2))
    assert abs(b0 - FIT_AREA["b0"]) < 0.01 and abs(b1 - FIT_AREA["area"]) < 0.001 and abs(rse1 - FIT_AREA["rse"]) < 1
    X = [[1.0, a, q] for a, q in zip(area, qual)]
    XtX = [[sum(X[k][i] * X[k][j] for k in range(n)) for j in range(3)] for i in range(3)]
    Xty = [sum(X[k][i] * price[k] for k in range(n)) for i in range(3)]
    A = [XtX[i][:] + [Xty[i]] for i in range(3)]
    for i in range(3):
        piv = max(range(i, 3), key=lambda r: abs(A[r][i]))
        A[i], A[piv] = A[piv], A[i]
        for j in range(3):
            if j != i:
                f = A[j][i] / A[i][i]
                A[j] = [x - f * y for x, y in zip(A[j], A[i])]
    beta = [A[i][3] / A[i][i] for i in range(3)]
    sse2 = sum((p - (beta[0] + beta[1] * a + beta[2] * q)) ** 2 for a, q, p in zip(area, qual, price))
    rse2 = math.sqrt(sse2 / (n - 3))
    assert abs(beta[0] - FIT_AREA_QUAL["b0"]) < 0.01 and abs(beta[1] - FIT_AREA_QUAL["area"]) < 0.001
    assert abs(beta[2] - FIT_AREA_QUAL["qual"]) < 0.01 and abs(rse2 - FIT_AREA_QUAL["rse"]) < 1
    out.append(f"area fit b0 {b0:.2f} slope {b1:.4f} rse {rse1:.1f}; quality fit {beta[0]:.2f} {beta[1]:.4f} "
               f"{beta[2]:.2f} rse {rse2:.1f}")
    nb = defaultdict(list)
    for r in rows:
        nb[r["Neighborhood"]].append(float(r["price"]))
    for code, (_, med, cnt, _) in NEIGHBORHOODS.items():
        assert st.median(nb[code]) == med and len(nb[code]) == cnt, code
    assert sum(1 for a in area if a > 4000) == N_OVER_4000
    assert (min(area), max(area)) == AREA_OBSERVED
    checks = {(1800, 7): (228528, 187161, 269895), (1800, None): (214339, 157815, 270863),
              (1800, 9): (295011, 253644, 336378), (5000, 10): (516265, 474898, 557632),
              (5000, None): (571760, 515236, 628284)}
    for (a, q), exp in checks.items():
        r = estimate_price(a, q, "Edwards" if a == 5000 and q else None)
        assert (r["estimate"], r["low"], r["high"]) == exp, (a, q, r)
    out.append("neighborhood medians, 5 sales over 4,000 sq ft, area range and the 5 worked checks all match")
    return out
