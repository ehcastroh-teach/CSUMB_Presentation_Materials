#!/usr/bin/env python3
"""Open docs/deck.html in Chromium, visit every slide, and report text that does not fit.
Needs: pip install playwright && playwright install chromium
Optional: --shots DIR saves one PNG per slide."""
import argparse, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
ap = argparse.ArgumentParser(); ap.add_argument("--shots"); a = ap.parse_args()
JS = """(id) => {
  const s = document.getElementById(id); const r = s.getBoundingClientRect(); const out = {bottom:0, right:0, scrollH:s.scrollHeight};
  for (const el of s.querySelectorAll('*')) {
    if (el.closest('.foot') || el.tagName === 'ASIDE') continue;
    const b = el.getBoundingClientRect(); if (!b.width && !b.height) continue;
    out.bottom = Math.max(out.bottom, b.bottom - r.top); out.right = Math.max(out.right, b.right - r.left);
  }
  const f = s.querySelector('.foot'); out.footTop = f ? f.getBoundingClientRect().top - r.top : null;
  return out; }"""
bad = 0
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={"width": 1920, "height": 1080})
    pg.goto((ROOT / "docs" / "deck.html").as_uri()); pg.evaluate("document.fonts.ready")
    ids = pg.evaluate("[...document.querySelectorAll('section.slide')].map(s=>s.id)")
    for i, sid in enumerate(ids):
        pg.evaluate(f"window.__deck.show({i})"); pg.wait_for_timeout(60)
        m = pg.evaluate(JS, sid)
        limit = (m["footTop"] - 16) if m["footTop"] else 1000
        flag = m["bottom"] > limit or m["right"] > 1793
        bad += flag
        print(f"{i+1:>2} {sid:<20} content bottom {m['bottom']:.0f} (limit {limit:.0f}) right {m["right"]:.0f} {'<-- CHECK' if flag else ''}")
        if a.shots:
            Path(a.shots).mkdir(parents=True, exist_ok=True)
            pg.screenshot(path=f"{a.shots}/{i+1:02d}-{sid}.png")
    b.close()
print(f"\n{bad} slide(s) to check")
sys.exit(1 if bad else 0)
