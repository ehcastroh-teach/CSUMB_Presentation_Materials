# GodZillow pack - verification

Everything numeric in `SPEC.md`, `harness-diffs.md` and the `<market_data>` block was recomputed
from `/home/elcasnix/Projects/Presentations/CSUMB/Ames_Regression/data/ames.csv` with the script
below (plain Python 3, standard library only, read-only on the CSV). Run it as
`python3 -I /tmp/godzillow_verify.py` after saving the script text to that path; the output
section is a verbatim copy of what it printed on 2026-12-04.

## 1. Comparison with the numbers given in the brief

| item | brief | computed | match |
|---|---|---|---|
| n | 2,930 | 2,930 (82 columns) | yes |
| median sale price | $160,000 | $160,000 | yes |
| median $/sq ft | about 120.2 | 120.23 (mean 121.30; total $ / total sq ft 120.56) | yes |
| OLS price ~ area | intercept about 13,290, slope about 111.69, R^2 about 0.50, RSE about $56.5k | 13,289.63 / 111.694 / 0.4995 / 56,524 | yes |
| OLS price ~ area + Overall.Qual | intercept about -109,919, area 58.75, quality 33,241, R^2 0.73 | -109,919.16 / 58.754 / 33,241.4 / 0.7320 (RSE 41,367) | yes |
| 1,800 sq ft, quality 7 | simple about $214.3k, with quality about $228.5k | 214,339 / 228,528 | yes |
| neighborhood medians | NridgHt 317,750 (166), NAmes 140,000 (443), CollgCr 200,000, OldTown 119,900, Edwards 125,000, StoneBr 319,000, Sawyer 135,000 | identical | yes |
| homes over 4,000 sq ft | 5; 3 Partial at about $160k-$185k | 5; Partial at 160,000 / 183,850 / 184,750 (all Edwards, quality 10) | yes |
| 5,000 sq ft extrapolation | about $572k | 571,760 (area-only); 516,265 with quality 10 | yes |
| median price by year | roughly flat $155k-$165k | 159,500 / 165,125 / 161,000 / 160,850 / 155,000 | yes |
| missing Lot.Frontage | 490 | 490 (16.7%) | yes |
| Partial sale conditions | 245 | 245 | yes |

No number differed from the brief. Additional numbers the pack uses that were not in the brief:
median living area 1,442 sq ft; corr(area, price) 0.707; NridgHt median $/sq ft 160.4 and median
area 1,832 vs NAmes 119.6 and 1,200; NridgHt - NAmes gap $177,750 (ratio 2.27); quality-9 at
1,800 sq ft $295,011 (+$66,483 over quality 7); quality-9 raw median $360,000 (n 107) vs quality-7
$200,000 (n 602); Lot.Frontage present in 2,440 rows, median 68 ft, corr with price 0.357; comps
1,700-1,900 sq ft at quality 7: n 97, median $208,500; the two non-Partial big homes are NoRidge at
$745,000 and $755,000.

Rounding note: `harness-diffs.md` stores RSE as the constants 56,524.0 and 41,367.0. With those
constants the area-only low for 5,000 sq ft is 515,236; the script's unrounded RSE (56,524.2) gives
515,235. All other worked-check values agree to the dollar.

## 2. The script

```python
import csv, math, statistics as st
from collections import defaultdict, Counter
CSV='/home/elcasnix/Projects/Presentations/CSUMB/Ames_Regression/data/ames.csv'
rows=list(csv.DictReader(open(CSV)))
n=len(rows); print("n", n, "columns", len(rows[0]))
price=[float(r['price']) for r in rows]; area=[float(r['area']) for r in rows]
qual=[float(r['Overall.Qual']) for r in rows]
print("median price", st.median(price), "mean price", round(sum(price)/n))
print("median area", st.median(area), "area range", min(area), max(area))
ppsf=[p/a for p,a in zip(price,area)]
print("median $/sqft", round(st.median(ppsf),2), "mean $/sqft", round(sum(ppsf)/n,2), "total$/totalsqft", round(sum(price)/sum(area),2))

# simple OLS price ~ area
mx=sum(area)/n; my=sum(price)/n
sxx=sum((a-mx)**2 for a in area); sxy=sum((a-mx)*(p-my) for a,p in zip(area,price))
b1=sxy/sxx; b0=my-b1*mx
res=[p-(b0+b1*a) for a,p in zip(area,price)]
sse=sum(r*r for r in res); sst=sum((p-my)**2 for p in price)
rse1=math.sqrt(sse/(n-2))
print(f"simple OLS: intercept {b0:.2f} slope {b1:.4f} R2 {1-sse/sst:.4f} RSE {rse1:.1f} corr {sxy/math.sqrt(sxx*sst):.4f}")

# multiple OLS price ~ area + Overall.Qual via normal equations
X=[[1,a,q] for a,q in zip(area,qual)]
XT=list(map(list,zip(*X)))
XTX=[[sum(a*b for a,b in zip(r,c)) for c in zip(*X)] for r in XT]
XTy=[sum(x[i]*p for x,p in zip(X,price)) for i in range(3)]
def solve(A,b):
    A=[r[:]+[b[i]] for i,r in enumerate(A)]; k=len(A)
    for i in range(k):
        piv=max(range(i,k),key=lambda r:abs(A[r][i])); A[i],A[piv]=A[piv],A[i]
        for j in range(k):
            if j!=i:
                f=A[j][i]/A[i][i]; A[j]=[x-f*y for x,y in zip(A[j],A[i])]
    return [A[i][k]/A[i][i] for i in range(k)]
beta=solve(XTX,XTy)
pred=[beta[0]+beta[1]*a+beta[2]*q for a,q in zip(area,qual)]
sse2=sum((p-f)**2 for p,f in zip(price,pred)); rse2=math.sqrt(sse2/(n-3))
print(f"quality OLS: intercept {beta[0]:.2f} area {beta[1]:.4f} qual {beta[2]:.2f} R2 {1-sse2/sst:.4f} RSE {rse2:.1f}")

def est(a,q=None):
    if q is None: e=b0+b1*a; r=rse1
    else: e=beta[0]+beta[1]*a+beta[2]*q; r=rse2
    return round(e), round(e-r), round(e+r)
for a,q in [(1800,7),(1800,None),(1800,9),(5000,10),(5000,None)]:
    print(f"estimate_price(area={a}, qual={q}): estimate, low, high =", est(a,q))
print("q9 - q7 at 1800 sqft:", est(1800,9)[0]-est(1800,7)[0], " per point:", round(beta[2],1))
print("1800 x 120 =", 1800*120, " 1800 x 150 =", 1800*150, " 5000 x 150 =", 5000*150)

nb=defaultdict(list); nba=defaultdict(list)
for r in rows:
    nb[r['Neighborhood']].append(float(r['price'])); nba[r['Neighborhood']].append(float(r['area']))
for k in ['NridgHt','StoneBr','NoRidge','Somerst','CollgCr','Crawfor','Gilbert','NAmes','Sawyer','Edwards','OldTown','IDOTRR','MeadowV']:
    print(f"{k:8s} median {st.median(nb[k]):>9.0f} n {len(nb[k]):>3d}")
for k in ['NridgHt','NAmes']:
    pp=[p/a for p,a in zip(nb[k],nba[k])]
    print(k, "median $/sqft", round(st.median(pp),1), "median area", st.median(nba[k]))
print("NridgHt - NAmes median gap", st.median(nb['NridgHt'])-st.median(nb['NAmes']), "ratio", round(st.median(nb['NridgHt'])/st.median(nb['NAmes']),2))

big=[r for r in rows if float(r['area'])>4000]
print("sales over 4000 sqft:", len(big))
for r in big: print("  area", r['area'], "price", r['price'], "cond", r['Sale.Condition'], "qual", r['Overall.Qual'], "nb", r['Neighborhood'], "year", r['Yr.Sold'])

yr=defaultdict(list)
for r in rows: yr[r['Yr.Sold']].append(float(r['price']))
for k in sorted(yr): print("year", k, "median", st.median(yr[k]), "n", len(yr[k]))

lf_missing=sum(1 for r in rows if r['Lot.Frontage'] in ('NA',''))
print("missing Lot.Frontage", lf_missing, f"({100*lf_missing/n:.1f}%)")
print("Sale.Condition counts", dict(Counter(r['Sale.Condition'] for r in rows)))
lfp=[(float(r['Lot.Frontage']),float(r['price'])) for r in rows if r['Lot.Frontage'] not in ('NA','')]
mxl=sum(a for a,_ in lfp)/len(lfp); myl=sum(b for _,b in lfp)/len(lfp)
c=sum((a-mxl)*(b-myl) for a,b in lfp)/math.sqrt(sum((a-mxl)**2 for a,_ in lfp)*sum((b-myl)**2 for _,b in lfp))
print("Lot.Frontage present", len(lfp), "median", st.median([a for a,_ in lfp]), "corr with price", round(c,3))

qc=Counter(int(q) for q in qual); print("Overall.Qual counts", sorted(qc.items()))
for q in ('7','9','10'):
    s=[float(r['price']) for r in rows if r['Overall.Qual']==q]; sa=[float(r['area']) for r in rows if r['Overall.Qual']==q]
    print(f"quality {q}: n {len(s)} median price {st.median(s)} median area {st.median(sa)}")
sub=[float(r['price']) for r in rows if 1700<=float(r['area'])<=1900 and r['Overall.Qual']=='7']
print("comps 1700-1900 sqft, quality 7: n", len(sub), "median", st.median(sub))
```

## 3. The output

```
n 2930 columns 82
median price 160000.0 mean price 180796
median area 1442.0 area range 334.0 5642.0
median $/sqft 120.23 mean $/sqft 121.3 total$/totalsqft 120.56
simple OLS: intercept 13289.63 slope 111.6940 R2 0.4995 RSE 56524.2 corr 0.7068
quality OLS: intercept -109919.16 area 58.7540 qual 33241.40 R2 0.7320 RSE 41366.8
estimate_price(area=1800, qual=7): estimate, low, high = (228528, 187161, 269895)
estimate_price(area=1800, qual=None): estimate, low, high = (214339, 157815, 270863)
estimate_price(area=1800, qual=9): estimate, low, high = (295011, 253644, 336378)
estimate_price(area=5000, qual=10): estimate, low, high = (516265, 474898, 557632)
estimate_price(area=5000, qual=None): estimate, low, high = (571760, 515235, 628284)
q9 - q7 at 1800 sqft: 66483  per point: 33241.4
1800 x 120 = 216000  1800 x 150 = 270000  5000 x 150 = 750000
NridgHt  median    317750 n 166
StoneBr  median    319000 n  51
NoRidge  median    302000 n  71
Somerst  median    225500 n 182
CollgCr  median    200000 n 267
Crawfor  median    200624 n 103
Gilbert  median    183000 n 165
NAmes    median    140000 n 443
Sawyer   median    135000 n 151
Edwards  median    125000 n 194
OldTown  median    119900 n 239
IDOTRR   median    106500 n  93
MeadowV  median     88250 n  37
NridgHt median $/sqft 160.4 median area 1832.0
NAmes median $/sqft 119.6 median area 1200.0
NridgHt - NAmes median gap 177750.0 ratio 2.27
sales over 4000 sqft: 5
  area 5642 price 160000 cond Partial qual 10 nb Edwards year 2008
  area 4476 price 745000 cond Abnorml qual 10 nb NoRidge year 2007
  area 4316 price 755000 cond Normal qual 10 nb NoRidge year 2007
  area 5095 price 183850 cond Partial qual 10 nb Edwards year 2007
  area 4676 price 184750 cond Partial qual 10 nb Edwards year 2007
year 2006 median 159500.0 n 625
year 2007 median 165125.0 n 694
year 2008 median 161000.0 n 622
year 2009 median 160850.0 n 648
year 2010 median 155000.0 n 341
missing Lot.Frontage 490 (16.7%)
Sale.Condition counts {'Normal': 2413, 'Partial': 245, 'Family': 46, 'Abnorml': 190, 'Alloca': 24, 'AdjLand': 12}
Lot.Frontage present 2440 median 68.0 corr with price 0.357
Overall.Qual counts [(1, 4), (2, 13), (3, 40), (4, 226), (5, 825), (6, 732), (7, 602), (8, 350), (9, 107), (10, 31)]
quality 7: n 602 median price 200000.0 median area 1620.5
quality 9: n 107 median price 360000.0 median area 1922.0
quality 10: n 31 median price 451950.0 median area 2470.0
comps 1700-1900 sqft, quality 7: n 97 median 208500.0
```

## 4. Prompt diff stats (adjacent versions)

Computed with `diff vN.txt vN+1.txt | grep -c '^<'` (removed) and `'^>'` (added), plus `wc -l`.
The app must recompute these from the text; this table is for checking the build.

| pair | lines before -> after | removed | added | what changed |
|---|---|---|---|---|
| v0 -> v1 | 62 -> 60 | 52 | 50 | structural rewrite: tags, page and dead block removed, every rule kept |
| v1 -> v2 | 60 -> 68 | 0 | 8 | `<output_format>` block appended |
| v2 -> v3 | 68 -> 68 | 1 | 1 | fair-housing bullet rewritten (the only change; the removed line is the strengthened patch since run 2) |
| v3 -> v4 | 68 -> 74 | 3 | 9 | `<tone>` rewritten, `<pricing>` replaced (includes the recency fix), `<reasoning>` added |
| v4 -> v5 | 74 -> 75 | 1 | 2 | `<handoff>` block replaced (the only change) |

Re-run on 2026-12-04 after the single-change re-split (owner decision). Script:

```bash
cd godzillow/prompts
for i in 0 1 2 3 4; do j=$((i+1))
  echo "v$i -> v$j: lines $(wc -l < v$i.txt) -> $(wc -l < v$j.txt), -$(diff v$i.txt v$j.txt | grep -c '^<') +$(diff v$i.txt v$j.txt | grep -c '^>')"
done
```

Output:

```
v0 -> v1: lines 62 -> 60, -52 +50
v1 -> v2: lines 60 -> 68, -0 +8
v2 -> v3: lines 68 -> 68, -1 +1
v3 -> v4: lines 68 -> 74, -3 +9
v4 -> v5: lines 74 -> 75, -1 +2
```

Em-dash check: `grep -n $'\xe2\x80\x94' prompts/*.txt` returns nothing.

Re-run on 2026-12-04 after run 1, when the fair-housing patch in v0 (line 44), v1 and v2 (line 8)
was strengthened on purpose (`SPEC.md` 2.1, `CHANGES-after-run1.md`). Same script, same output,
every number unchanged:

```
v0 -> v1: lines 62 -> 60, -52 +50
v1 -> v2: lines 60 -> 68, -0 +8
v2 -> v3: lines 68 -> 68, -1 +1
v3 -> v4: lines 68 -> 74, -3 +9
v4 -> v5: lines 74 -> 75, -1 +2
```

The edit replaced one line in place in each of v0, v1 and v2 (v0's line 44 is removed in v0 -> v1
anyway; v1's and v2's line 8 are identical, so v1 -> v2 is still -0 +8; v2's line 8 is the one
line v3 rewrites). v3, v4 and v5 are byte-identical to run 1 (sha256 in
`recordings/fixtures/grid.json` provenance). The em-dash check still returns nothing.

Run 1 prompt files are kept verbatim in `recordings/run1-prompts/` (their sha256 matches the run-1
provenance in `recordings/fixtures/grid.run1.json`).

Expected numbered changes in the app's grouped diff (hypothesis, same grouping rule as the
IMPLEMENTATION_PLAN section 4.6): v1 -> v2 is 1 change; v2 -> v3 is 1 change; v3 -> v4 is 3
changes (tone, pricing, output format); v4 -> v5 is 1 change. v0 -> v1 will be many; report the count.
