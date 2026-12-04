// WCAG contrast checks on every pack's theme tokens (light and dark). Fails below 4.5:1 for text pairs
// the UI actually draws: score text on the three cell fills, text on accent buttons, muted text on the
// page and the card, accent text on the card, the FAIL and PROMPT pills, and the soft (done/running) button.
// Usage: imported by build-data.mjs, or `node scripts/check-contrast.mjs`.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function lum(hex) {
  const h = hex.replace("#", "");
  const c = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
export function ratio(a, b) {
  const x = lum(a), y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

const PAIRS = [
  ["on-cell", "pass"], ["on-cell", "fail"], ["on-cell", "partial"],
  ["on-accent", "accent"], ["on-accent-soft", "accent-soft"],
  ["text", "bg"], ["text", "surface"], ["text-muted", "bg"], ["text-muted", "surface"],
  ["accent", "surface"], ["on-pill", "prompt-pill"], ["#ffffff", "fail-pill"],
];

export function checkContrast() {
  const rows = [], problems = [];
  for (const d of fs.readdirSync(path.join(APP, "packs"), { withFileTypes: true }).filter((x) => x.isDirectory())) {
    const p = path.join(APP, "packs", d.name, "pack.json");
    if (!fs.existsSync(p)) continue;
    const pack = JSON.parse(fs.readFileSync(p, "utf8"));
    for (const mode of ["light", "dark"]) {
      const t = pack.theme[mode];
      const parts = [];
      for (const [fg, bg] of PAIRS) {
        const a = fg.startsWith("#") ? fg : t[fg], b = t[bg];
        if (!/^#[0-9a-f]{6}$/i.test(a) || !/^#[0-9a-f]{6}$/i.test(b)) continue;
        const r = ratio(a, b);
        parts.push(`${fg}/${bg} ${r.toFixed(2)}`);
        if (r < 4.5) problems.push(`${pack.id} ${mode}: ${fg} on ${bg} is ${r.toFixed(2)}:1 (< 4.5)`);
      }
      rows.push(`${pack.id} ${mode}: ${parts.join(" | ")}`);
    }
  }
  return { rows, problems };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const r = checkContrast();
  r.rows.forEach((x) => console.log(x));
  r.problems.forEach((x) => console.log("  FAIL " + x));
  process.exit(r.problems.length ? 1 : 0);
}
