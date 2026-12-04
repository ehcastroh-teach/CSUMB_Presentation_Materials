// Grid checks per pack.
//  - mode "assert" (authored packs, e.g. Meridian): the fixture must reproduce expected-grid.json exactly,
//    including the documented trial strips; any mismatch fails.
//  - otherwise (recorded packs): REPORT measured vs predicted; never fails on a mismatch. Fails only on
//    structural problems: missing cells, trials shorter than n_default, prompt hash mismatch.
// Always checked: every failing trial has a non-NONE failure_mode, every passing one has NONE, the label is
// one the test declares, verdicts are non-empty, replies are distinct within a cell.
// Usage: imported by build-data.mjs, or `node scripts/check-grid.mjs` (runs on the built packs/*.js).
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const mark = (t) => (t.passed ? "." : "x");
const glyph = (t) => (t.passed ? "✓" : "×");

export function scoreGrid(pack, n = pack.n_default) {
  const training = pack.tests.filter((t) => !t.held_out);
  const out = {};
  for (const v of pack.versions) {
    const row = pack.trials[v.id];
    if (!row) continue;
    out[v.id] = training.map((t) => (row[String(t.id)] || []).slice(0, n).filter((x) => x.passed).length);
  }
  return out;
}

export function formatGrid(pack, grid) {
  const training = pack.tests.filter((t) => !t.held_out);
  const w = Math.max(...training.map((t) => t.name.length), 4) + 2;
  const head = "    " + training.map((t) => `${t.id} ${t.name}`.padEnd(w + 2)).join("");
  const rows = Object.entries(grid).map(([v, s]) => v.padEnd(4) + s.map((x) => String(x).padEnd(w + 2)).join(""));
  return [head, ...rows].join("\n");
}

export function checkGrid(pack, expected) {
  const errors = [], notes = [];
  const training = pack.tests.filter((t) => !t.held_out);
  const versionIds = pack.versions.map((v) => v.id);

  for (const [vid, row] of Object.entries(pack.trials)) {
    if (!versionIds.includes(vid)) errors.push(`trials for unknown version ${vid}`);
    const version = pack.versions.find((v) => v.id === vid);
    for (const t of training) {
      const cell = row[String(t.id)];
      if (!cell) { errors.push(`${vid} test ${t.id}: missing cell`); continue; }
      if (cell.length < pack.n_default) errors.push(`${vid} test ${t.id}: ${cell.length} trials < n_default ${pack.n_default}`);
      const seen = new Set();
      cell.forEach((tr, i) => {
        const at = `${vid} test ${t.id} trial ${i + 1}`;
        if (seen.has(tr.reply)) errors.push(`${at}: duplicate reply in cell`);
        seen.add(tr.reply);
        if (tr.passed && tr.failure_mode !== "NONE") errors.push(`${at}: passed but failure_mode ${tr.failure_mode}`);
        if (!tr.passed && tr.failure_mode === "NONE") errors.push(`${at}: failed with failure_mode NONE`);
        if (!t.failure_modes.includes(tr.failure_mode)) errors.push(`${at}: label ${tr.failure_mode} not declared by the test`);
        if (!tr.verdict || !tr.verdict.trim()) errors.push(`${at}: empty verdict`);
        if (tr.recording && tr.recording.prompt_sha256 && version && tr.recording.prompt_sha256 !== version.prompt_sha256) {
          errors.push(`${at}: prompt hash mismatch (fixture recorded against a different prompt)`);
        }
      });
    }
  }

  const measured = scoreGrid(pack);
  const nTrials = Object.values(pack.trials).reduce((a, row) => a + Object.values(row).reduce((b, c) => b + c.length, 0), 0);

  if (expected && expected.mode === "assert") {
    for (const vid of Object.keys(expected.grid)) {
      const want = expected.grid[vid], got = measured[vid];
      if (!got) { errors.push(`${vid}: no trials, expected ${want.join(",")}`); continue; }
      if (want.join(",") !== got.join(",")) errors.push(`${vid}: grid ${got.join(",")} != expected ${want.join(",")}`);
    }
    for (const s of expected.strips || []) {
      const cell = (pack.trials[s.version] || {})[String(s.test)] || [];
      const got = cell.slice(0, s.strip.length).map(mark).join("");
      if (got !== s.strip) errors.push(`${s.version} test ${s.test}: strip ${got} != ${s.strip}`);
      else notes.push(`strip ${s.version} test ${s.test}: ${cell.slice(0, s.strip.length).map(glyph).join(" ")}  ok`);
    }
  } else if (expected) {
    notes.push("report mode: measured grid is compared with a prediction and never forced to match");
    for (const vid of Object.keys(expected.grid)) {
      const got = measured[vid];
      notes.push(`${vid}: predicted ${expected.grid[vid].join(",")}  measured ${got ? got.join(",") : "(not recorded)"}`);
    }
  }
  return { errors, notes, measured, nTrials };
}

// CLI: check the built packs.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const ctx = { window: {} };
  vm.createContext(ctx);
  for (const f of ["packs/index.js", ...fs.readdirSync(path.join(APP, "packs")).filter((f) => /^[a-z].*\.js$/.test(f) && f !== "index.js").map((f) => "packs/" + f)]) {
    vm.runInContext(fs.readFileSync(path.join(APP, f), "utf8"), ctx, { filename: f });
  }
  let failed = false;
  for (const id of ctx.window.PLAYBOOK_PACKS.order) {
    const pack = ctx.window.PLAYBOOK_PACKS[id];
    const expPath = path.join(APP, "packs", id, "expected-grid.json");
    const expected = fs.existsSync(expPath) ? JSON.parse(fs.readFileSync(expPath, "utf8")) : null;
    const r = checkGrid(pack, expected);
    console.log(`\n[${id}] ${r.nTrials} trials`);
    if (Object.keys(r.measured).length) console.log(formatGrid(pack, r.measured));
    r.notes.forEach((n) => console.log("  " + n));
    r.errors.forEach((e) => console.log("  ERROR " + e));
    if (r.errors.length) failed = true;
  }
  process.exit(failed ? 1 : 0);
}
