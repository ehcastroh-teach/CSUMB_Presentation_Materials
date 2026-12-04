// Two checks, both fatal:
//  1. No pack-specific string in engine/ (the engine is generic; packs carry every scenario name).
//     Denylist: fixed names below plus every test name of every pack folder, matched as whole words,
//     case-sensitive (so a generic word in prose like "Control" or "controls" is allowed, the identifier is not).
//  2. The real listing company's name appears nowhere in the published files (the parody name is allowed).
// Usage: node scripts/lint-strings.mjs   (exit 0 = clean)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const FIXED = ["Meridian", "meridian.com", "PlanPortal", "GodZillow", "Reggie", "Ames", "calculate_proration",
  "estimate_price", "request_human_agent", "customer_account", "customer_context", "prompt_A", "prompt_B", "Meri"];

function listFiles(dir, re) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = path.join(dir, d.name);
    return d.isDirectory() ? listFiles(p, re) : re.test(d.name) ? [p] : [];
  });
}

export function lintStrings() {
  const problems = [];
  const testNames = new Set();
  for (const pack of fs.readdirSync(path.join(APP, "packs"), { withFileTypes: true }).filter((d) => d.isDirectory())) {
    const p = path.join(APP, "packs", pack.name, "tests.json");
    if (fs.existsSync(p)) JSON.parse(fs.readFileSync(p, "utf8")).forEach((t) => testNames.add(t.name));
  }
  const deny = [...FIXED, ...testNames];
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const denyRe = new RegExp(`(?<![A-Za-z0-9_])(${deny.map(esc).join("|")})(?![A-Za-z0-9_])`, "g");

  const engineFiles = listFiles(path.join(APP, "engine"), /\.(js|css|html)$/);
  for (const f of engineFiles) {
    fs.readFileSync(f, "utf8").split("\n").forEach((line, i) => {
      for (const m of line.matchAll(denyRe)) problems.push(`${path.relative(APP, f)}:${i + 1}: pack-specific string "${m[1]}"`);
    });
  }

  // Engine scripts stay ASCII-only (use \u escapes) so they decode identically under any charset.
  for (const f of engineFiles.filter((f) => f.endsWith(".js"))) {
    fs.readFileSync(f, "utf8").split("\n").forEach((line, i) => {
      if (/[^\x00-\x7f]/.test(line)) problems.push(`${path.relative(APP, f)}:${i + 1}: non-ASCII character (use a \\u escape)`);
    });
  }

  // The parody brand is "GodZillow"; the real company's name on its own must never ship.
  const realName = /(?<!god)zillow/gi;
  const published = [path.join(APP, "index.html"), path.join(APP, "styles.css"), ...engineFiles,
    ...listFiles(path.join(APP, "packs"), /\.js$/).filter((f) => path.dirname(f) === path.join(APP, "packs")),
    ...listFiles(path.join(APP, "packs"), /\.svg$/)].filter((f) => fs.existsSync(f));
  for (const f of published) {
    fs.readFileSync(f, "utf8").split("\n").forEach((line, i) => {
      if (realName.test(line)) problems.push(`${path.relative(APP, f)}:${i + 1}: real company name`);
      realName.lastIndex = 0;
    });
  }
  return { problems, engineFiles: engineFiles.length, published: published.length, denyCount: deny.length };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const r = lintStrings();
  console.log(`lint-strings: ${r.engineFiles} engine files against ${r.denyCount} denied strings; ${r.published} published files checked for the real company name`);
  r.problems.forEach((p) => console.log("  " + p));
  console.log(r.problems.length ? `lint-strings: FAIL (${r.problems.length})` : "lint-strings: pass");
  process.exit(r.problems.length ? 1 : 0);
}
