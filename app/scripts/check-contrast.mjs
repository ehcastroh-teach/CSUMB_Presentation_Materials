// WCAG contrast checks on every pack's theme tokens (light and dark). Fails below 4.5:1 for text pairs
// the UI actually draws: score text on the three cell fills, text on accent fills (buttons, chips,
// version bubbles), muted text on the page and the card, accent-ink text (drawer titles, labels, eyebrows)
// on every light surface, accent text on dark surfaces, the FAIL and PROMPT pills, and the soft
// (done/running) button. Fails below 3:1 for the focus ring and selection outline on every surface.
// The accent fill itself is never used as text on a light surface; accent-ink is.
// Engine-level tokens that packs do not set (the block highlight tints --hl and --hl-read, and the diff
// text inks) are read from styles.css and resolved against each pack's tokens: color-mix(in srgb, ...) is
// mixed per channel and an rgba() fill is composited over the surface it sits on.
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

const ENGINE_KEYS = ["hl", "hl-read", "diff-del-ink", "diff-add-ink"];
function engineTokens() {
  const css = fs.readFileSync(path.join(APP, "styles.css"), "utf8");
  const block = (re) => { const m = re.exec(css); return m ? m[1] : ""; };
  const pick = (body) => Object.fromEntries(ENGINE_KEYS.map((k) => {
    const m = new RegExp("--" + k + ":\\s*([^;]+);").exec(body);
    return [k, m ? m[1].trim() : null];
  }));
  return { light: pick(block(/^:root \{([\s\S]*?)^\}/m)), dark: pick(block(/^:root\[data-theme="dark"\] \{([\s\S]*?)^\}/m)) };
}
const hex2 = (n) => Math.round(Math.max(0, Math.min(255, n))).toString(16).padStart(2, "0");
const rgbOf = (h) => [0, 2, 4].map((i) => parseInt(h.replace("#", "").slice(i, i + 2), 16));
const toHex = (c) => "#" + c.map(hex2).join("");
// Resolves a token value to #rrggbb: hex as is, var(--x) through the token table, color-mix in srgb,
// rgba composited over `under` (a hex). Returns null when it cannot.
function resolve(v, t, under) {
  if (!v) return null;
  v = v.trim();
  if (/^#[0-9a-f]{6}$/i.test(v)) return v;
  let m;
  if ((m = /^var\(--([\w-]+)\)$/.exec(v))) return resolve(t[m[1]], t, under);
  if ((m = /^rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)$/.exec(v))) {
    if (!under) return null;
    const a = Number(m[4]), u = rgbOf(under);
    return toHex([1, 2, 3].map((i, k) => Number(m[i]) * a + u[k] * (1 - a)));
  }
  if ((m = /^color-mix\(in srgb,\s*(.+?)\s+(\d+)%,\s*(.+)\)$/.exec(v))) {
    const a = resolve(m[1], t, under), b = resolve(m[3], t, under), p = Number(m[2]) / 100;
    if (!a || !b) return null;
    const x = rgbOf(a), y = rgbOf(b);
    return toHex(x.map((c, k) => c * p + y[k] * (1 - p)));
  }
  return null;
}

// [foreground, background, minimum ratio]
const TEXT = 4.5, UI = 3;
const SURFACES = ["bg", "surface", "muted-surface", "bar"];
const COMMON = [
  ["on-cell", "pass", TEXT], ["on-cell", "fail", TEXT], ["on-cell", "partial", TEXT],
  ["on-accent", "accent", TEXT], ["on-accent-soft", "accent-soft", TEXT],
  ["text", "bg", TEXT], ["text", "surface", TEXT], ["text-muted", "bg", TEXT], ["text-muted", "surface", TEXT],
  ["on-pill", "prompt-pill", TEXT], ["#ffffff", "fail-pill", TEXT],
  ["accent-ink", "bg", TEXT], ["accent-ink", "surface", TEXT],
  ...SURFACES.map((s) => ["focus", s, UI]),
];
// Prompt blocks, note cards, compare panes and test chips. A background written "x@y" is token x
// composited over token y (for rgba tints).
const BLOCKS = [
  // Muted text is never drawn on a highlight: highlighted blocks set --text-muted to --text (styles.css).
  ["text", "hl", TEXT], ["text", "hl-read", TEXT], ["text-muted", "muted-surface", TEXT],
  ["diff-del-ink", "surface", TEXT], ["diff-del-ink", "diff-del@surface", TEXT], ["diff-del-ink", "diff-del@muted-surface", TEXT],
  ["diff-add-ink", "diff-add@surface", TEXT], ["diff-add-ink", "muted-surface", TEXT],
  ["focus", "hl", UI],
];
const PAIRS = {
  light: [...COMMON, ...BLOCKS, ["accent-ink", "muted-surface", TEXT], ["accent-ink", "bar", TEXT]],
  dark: [...COMMON, ...BLOCKS, ["accent", "surface", TEXT], ["accent", "bg", TEXT]],
};
const REQUIRED = ["accent", "accent-ink", "on-accent", "focus"];

export function checkContrast() {
  const rows = [], problems = [];
  const engine = engineTokens();
  for (const d of fs.readdirSync(path.join(APP, "packs"), { withFileTypes: true }).filter((x) => x.isDirectory())) {
    const p = path.join(APP, "packs", d.name, "pack.json");
    if (!fs.existsSync(p)) continue;
    const pack = JSON.parse(fs.readFileSync(p, "utf8"));
    for (const mode of ["light", "dark"]) {
      const t = { ...engine[mode], ...pack.theme[mode] };
      const parts = [];
      for (const k of REQUIRED) if (!/^#[0-9a-f]{6}$/i.test(t[k] || "")) problems.push(`${pack.id} ${mode}: token ${k} must be a #rrggbb colour`);
      for (const [fg, bg, min] of PAIRS[mode]) {
        const [bgTok, overTok] = bg.split("@");
        const under = resolve(t[overTok || "surface"], t, null);
        const b = resolve(t[bgTok], t, under);
        const a = fg.startsWith("#") ? fg : resolve(t[fg], t, b);
        if (!a || !b) {
          if (BLOCKS.some((x) => x[0] === fg && x[1] === bg)) problems.push(`${pack.id} ${mode}: cannot resolve ${fg} on ${bg}`);
          continue;
        }
        const r = ratio(a, b);
        parts.push(`${fg}/${bg} ${r.toFixed(2)}`);
        if (r < min) problems.push(`${pack.id} ${mode}: ${fg} on ${bg} is ${r.toFixed(2)}:1 (< ${min})`);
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
