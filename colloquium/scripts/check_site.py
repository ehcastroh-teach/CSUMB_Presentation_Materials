#!/usr/bin/env python3
"""Check that the repo is ready to open and to publish. Standard library only.

    python3 scripts/check_site.py            errors fail (exit 1), warnings are listed
    python3 scripts/check_site.py --strict   warnings fail too (use before publishing)

Errors: a relative link or font file that does not exist, a private claude.ai link,
a request to an outside host (pages must work offline), docs/deck.html older than the slide source.
Warnings: [bracketed placeholders] in slide notes or pages, em or en dashes, the assumed GitHub
address still in use, files over 1 MB.
"""
import json, re, sys
from pathlib import Path
from urllib.parse import unquote, urlparse

ROOT = Path(__file__).resolve().parent.parent
DOCS = ROOT / "docs"
errors, warnings = [], []
strict = "--strict" in sys.argv

HREF = re.compile(r'(?:href|src)="([^"#][^"]*)"')
URL_CSS = re.compile(r"url\(['\"]?([^'\")]+)")
OUTSIDE = re.compile(r'<(?:link|script|img|iframe|source)\b[^>]*\b(?:href|src)="(https?://[^"]+)"|@import\s+url\(["\']?https?://|url\(["\']?https?://')

for page in sorted(DOCS.glob("*.html")):
    text = page.read_text()
    for m in HREF.finditer(text):
        ref = m.group(1)
        if ref.startswith(("http://", "https://", "mailto:", "data:", "javascript:")):
            continue
        target = (page.parent / unquote(urlparse(ref).path)).resolve()
        if not target.exists():
            errors.append(f"{page.relative_to(ROOT)}: broken link {ref}")
    for m in OUTSIDE.finditer(text):
        errors.append(f"{page.relative_to(ROOT)}: loads from an outside host ({m.group(0)[:70]}...) - pages must work offline")
    if "claude.ai/artifact" in text:
        errors.append(f"{page.relative_to(ROOT)}: private claude.ai link")

css = DOCS / "fonts" / "fonts.css"
for ref in URL_CSS.findall(css.read_text()):
    if not (css.parent / ref).exists():
        errors.append(f"docs/fonts/fonts.css: missing font file {ref}")

# deck source and build
deck = json.loads((ROOT / "deck/source/deck.json").read_text())
for sid in deck["order"]:
    if not (ROOT / "deck/source/slides" / f"{sid}.html").exists():
        errors.append(f"deck.json lists slide {sid} but the file is missing")
sys.path.insert(0, str(ROOT / "scripts"))
import build_deck  # noqa: E402
config = json.loads((ROOT / "site.config.json").read_text())
d, s = build_deck.load_slides(config, base="")
if (DOCS / "deck.html").read_text() != build_deck.render(d, s, with_notes=False):
    errors.append("docs/deck.html is out of date: run python3 scripts/build_deck.py")
if not (DOCS / "deck.pdf").exists():
    warnings.append("docs/deck.pdf is missing: run python3 scripts/build_deck.py --pdf")
else:
    newest = max(p.stat().st_mtime for p in (ROOT / "deck/source").rglob("*") if p.is_file())
    if (DOCS / "deck.pdf").stat().st_mtime < newest:
        warnings.append("docs/deck.pdf is older than the slide source: rebuild with --pdf")

# content warnings
PLACEHOLDER = re.compile(r"\[(?:Your|your|TODO|TBD|FILL\b|need)")
scan = [p for p in ROOT.rglob("*") if p.is_file() and p.suffix in {".html", ".md", ".json", ".css", ".py", ".js"}
        and not any(x in p.parts for x in ("private", ".git", "node_modules"))]
for p in scan:
    t = p.read_text(errors="replace")
    n = len(PLACEHOLDER.findall(t))
    if n:
        warnings.append(f"{p.relative_to(ROOT)}: {n} bracketed placeholder(s)")
    if p.suffix in {".html", ".md"} and re.search("[–—]", t):
        warnings.append(f"{p.relative_to(ROOT)}: contains an em or en dash")
if "ehcastroh.github.io/applied-ai-colloquium" in config["pages_base"]:
    warnings.append("site.config.json: pages_base is the assumed address; confirm the GitHub user and repo name")
for p in ROOT.rglob("*"):
    if p.is_file() and ".git" not in p.parts and p.stat().st_size > 1_000_000:
        warnings.append(f"{p.relative_to(ROOT)}: over 1 MB")

for e in errors:
    print("ERROR  ", e)
for w in warnings:
    print("WARNING", w)
print(f"\n{len(errors)} error(s), {len(warnings)} warning(s)")
sys.exit(1 if errors or (strict and warnings) else 0)
