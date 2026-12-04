#!/usr/bin/env python3
"""Build the slide deck from deck/source into files anyone can open.

    python3 scripts/build_deck.py            -> docs/deck.html  (no speaker notes)
    python3 scripts/build_deck.py --notes    -> also private/deck-notes.html (press N for notes)
    python3 scripts/build_deck.py --pdf      -> also docs/deck.pdf (needs: pip install playwright
                                                 and: playwright install chromium)

Standard library only, except the optional PDF step.
The source in deck/source is exactly what the Claude Slides viewer reads; the build only
rewrites the private claude.ai links listed in site.config.json to the pages in docs/.
"""
import argparse, html, json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "deck" / "source"
DOCS = ROOT / "docs"
PRIVATE = ROOT / "private"

SECTION_RE = re.compile(r'<section id="([^"]+)" class="([^"]*)">(.*)</section>\s*$', re.S)
ASIDE_RE = re.compile(r"<aside>(.*?)</aside>", re.S)
TAG_RE = re.compile(r"<[^>]+>")


def load_slides(config, base):
    deck = json.loads((SRC / "deck.json").read_text())
    links = config["links"]
    slides = []
    for sid in deck["order"]:
        raw = (SRC / "slides" / f"{sid}.html").read_text()
        m = SECTION_RE.match(raw.strip())
        if not m:
            sys.exit(f"slide {sid}: could not find the <section> wrapper")
        body = m.group(3)
        notes_m = ASIDE_RE.search(body)
        notes = notes_m.group(1).strip() if notes_m else ""
        body = ASIDE_RE.sub("", body).strip()
        for old, new in links.items():
            target = base + new
            body = body.replace(f'<a href="{old}">', f'<a href="{target}" target="_blank" rel="noopener">')
            notes = notes.replace(old, target)
        title_m = re.search(r"<h[12][^>]*>(.*?)</h[12]>", body, re.S)
        title = html.unescape(TAG_RE.sub(" ", title_m.group(1))) if title_m else sid
        title = " ".join(title.split())
        slides.append({"id": sid, "cls": m.group(2), "body": body, "notes": notes, "title": title})
    return deck, slides


def outline(deck, slides):
    starts = {v["start"]: (k, v["description"]) for k, v in deck["sections"].items()}
    out, current = [], None
    for i, s in enumerate(slides):
        if s["id"] in starts:
            current = {"name": starts[s["id"]][0], "description": starts[s["id"]][1], "items": []}
            out.append(current)
        if current is None:
            current = {"name": "", "description": "", "items": []}
            out.append(current)
        current["items"].append({"i": i, "id": s["id"], "title": s["title"]})
    return out


def render(deck, slides, with_notes):
    css = (SRC / "deck.css").read_text()
    player_css = (ROOT / "scripts" / "player.css").read_text()
    player_js = (ROOT / "scripts" / "player.js").read_text()
    sections = []
    for s in slides:
        notes_attr = ""
        if with_notes and s["notes"]:
            notes_attr = f' data-notes="{html.escape(s["notes"], quote=True)}"'
        sections.append(
            f'<section id="{s["id"]}" class="slide {s["cls"]}" aria-label="{html.escape(s["title"], quote=True)}"{notes_attr}>\n{s["body"]}\n</section>'
        )
    data = json.dumps({"outline": outline(deck, slides), "notes": with_notes}, ensure_ascii=False).replace("</", "<\\/")
    title = html.escape(deck["title"])
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title}</title>
<link rel="stylesheet" href="{'../docs/' if with_notes else ''}fonts/fonts.css">
<style>
{css}
{player_css}
</style>
</head>
<body>
<div id="viewport"><div id="frame">
{chr(10).join(sections)}
</div></div>
<div id="ui" role="toolbar" aria-label="Slide controls">
<button id="prev" type="button" aria-label="Previous slide">&#8592;</button>
<button id="count" type="button" aria-haspopup="dialog" aria-label="Open the slide list">1 / {len(slides)}</button>
<button id="next" type="button" aria-label="Next slide">&#8594;</button>
</div>
<div id="notes" hidden></div>
<dialog id="list" aria-label="Slide list"><div id="list-body"></div><p id="list-hint">Press Esc to close. Arrow keys or PageDown move between slides, F goes full screen{', N shows speaker notes' if with_notes else ''}.</p></dialog>
<script id="deck-data" type="application/json">{data}</script>
<script>
{player_js}
</script>
</body>
</html>
"""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--notes", action="store_true", help="also write private/deck-notes.html with speaker notes")
    ap.add_argument("--pdf", action="store_true", help="also write docs/deck.pdf (needs playwright)")
    args = ap.parse_args()
    config = json.loads((ROOT / "site.config.json").read_text())

    deck, slides = load_slides(config, base="")
    (DOCS / "deck.html").write_text(render(deck, slides, with_notes=False))
    print(f"wrote docs/deck.html ({len(slides)} slides)")

    if args.notes:
        PRIVATE.mkdir(exist_ok=True)
        deck_n, slides_n = load_slides(config, base="../docs/")
        (PRIVATE / "deck-notes.html").write_text(render(deck_n, slides_n, with_notes=True))
        print("wrote private/deck-notes.html (git-ignored; open it for speaker notes)")

    if args.pdf:
        try:
            from playwright.sync_api import sync_playwright
        except ImportError:
            sys.exit("PDF step needs playwright: pip install playwright && playwright install chromium")
        deck_a, slides_a = load_slides(config, base=config["pages_base"])
        PRIVATE.mkdir(exist_ok=True)
        tmp = DOCS / "_deck-print.html"
        tmp.write_text(render(deck_a, slides_a, with_notes=False))
        try:
            with sync_playwright() as p:
                browser = p.chromium.launch()
                page = browser.new_page(viewport={"width": 1920, "height": 1080})
                page.goto(tmp.as_uri())
                page.emulate_media(media="print")
                page.evaluate("document.fonts.ready")
                opts = dict(path=str(DOCS / "deck.pdf"), width="1920px", height="1080px",
                            print_background=True, margin=dict(top="0", right="0", bottom="0", left="0"))
                try:
                    page.pdf(outline=True, tagged=True, **opts)
                except TypeError:
                    page.pdf(**opts)
                browser.close()
        finally:
            tmp.unlink(missing_ok=True)
        print("wrote docs/deck.pdf")


if __name__ == "__main__":
    main()
