// Builds every pack listed in packs/index.js from its source folder into packs/<id>.js, after checks.
// Steps per pack: assemble (pack.json + versions + prompts + harness diffs + tests + trials + tour + predict),
// derive prompt_sha256 / line counts / full_output / prompt blocks (v1+), merge the optional authored content
// (blocks.json, annotations.json, changes.json, start.json), validate against scripts/pack.schema.json,
// run check-grid and check-content.
// Then: write engine/schema.js (the schema without descriptions, for the in-page loader) and run lint-strings.
// Exits non-zero on any failure. No dependencies.
// Usage: node scripts/build-data.mjs
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { checkGrid, formatGrid } from "./check-grid.mjs";
import { lintStrings } from "./lint-strings.mjs";
import { checkContrast } from "./check-contrast.mjs";
import { checkContent } from "./check-content.mjs";

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const { validate } = require(path.join(APP, "engine/validate.js"));

let failed = false;
const fail = (msg) => { console.log("  ERROR " + msg); failed = true; };
const readJSON = (p) => JSON.parse(fs.readFileSync(p, "utf8"));
const optJSON = (p, dflt) => (fs.existsSync(p) ? readJSON(p) : dflt);
const lineCount = (text) => text.replace(/\n$/, "").split("\n").length;

const schema = readJSON(path.join(APP, "scripts/pack.schema.json"));

function parseDiff(text) {
  return text.replace(/\n$/, "").split("\n").map((l) => {
    const c = l[0];
    const kind = c === "+" ? "add" : c === "-" ? "del" : "ctx";
    return { kind, text: l.slice(1) };
  });
}

// Cuts a structured prompt into blocks, one per top-level XML tag. A tag opens on a line of its own
// (`<name>`) and runs to the first line that is exactly `</name>`; tags nested inside stay in their parent.
// A one-line `<name>...</name>` is a block too. Any other run of non-blank lines between tags is an untagged
// block: a Jinja conditional `{% if some_flag_enabled %}` becomes `jinja_<last word of the flag>` (so
// proactive_upsell_enabled -> jinja_upsell), anything else `untagged_<first line>`.
const OPEN = /^<([A-Za-z_][\w-]*)>\s*$/, ONE_LINE = /^<([A-Za-z_][\w-]*)>.*<\/\1>\s*$/;
function deriveBlocks(prompt, where) {
  const lines = prompt.split("\n"), out = [];
  const startsBlock = (l) => OPEN.test(l) || ONE_LINE.test(l);
  for (let i = 0; i < lines.length;) {
    const line = lines[i];
    let m;
    if ((m = ONE_LINE.exec(line))) { out.push({ id: m[1].toLowerCase(), tag: m[1], start: i + 1, end: i + 1 }); i++; continue; }
    if ((m = OPEN.exec(line))) {
      const close = `</${m[1]}>`;
      let j = i + 1;
      while (j < lines.length && lines[j].trim() !== close) j++;
      if (j >= lines.length) { fail(`${where}: <${m[1]}> at line ${i + 1} is never closed`); j = lines.length - 1; }
      out.push({ id: m[1].toLowerCase(), tag: m[1], start: i + 1, end: j + 1 });
      i = j + 1;
      continue;
    }
    if (line.trim() === "") { i++; continue; }
    let j = i;
    while (j < lines.length && !startsBlock(lines[j])) j++;
    let end = j - 1;
    while (end > i && lines[end].trim() === "") end--;
    const text = lines.slice(i, end + 1).join("\n");
    const jinja = /\{%-?\s*if\s+([A-Za-z_]\w*)/.exec(text);
    const id = jinja ? "jinja_" + jinja[1].toLowerCase().replace(/_enabled$/, "").split("_").pop() : `untagged_${i + 1}`;
    out.push({ id, tag: null, start: i + 1, end: end + 1 });
    i = j;
  }
  return out;
}

const withLabel = (b, labels) => (labels && typeof labels[b.id] === "string" ? { ...b, label: labels[b.id] } : b);

// Optional authored content: blocks.json {labels, v0_segments, v0_map}, annotations.json, changes.json, start.json.
function attachContent(pack, dir) {
  const blocks = optJSON(path.join(dir, "blocks.json"), {});
  const labels = blocks.labels || {};
  for (const v of pack.versions) {
    if (v.index === 0) {
      if (blocks.v0_segments) v.segments = blocks.v0_segments.map((s) => withLabel(s, labels));
      continue;
    }
    v.blocks = deriveBlocks(v.prompt, `${pack.id} ${v.id}`).map((b) => withLabel(b, labels));
  }
  if (blocks.v0_map) pack.v0_map = blocks.v0_map;
  const annotations = optJSON(path.join(dir, "annotations.json"), null);
  if (annotations) pack.annotations = annotations;
  const changes = optJSON(path.join(dir, "changes.json"), null);
  if (changes) pack.changes = changes;
  const start = optJSON(path.join(dir, "start.json"), null);
  if (start) {
    if (start.ticket === true) {
      const t = pack.labels.ticket;
      if (t) start.ticket = { id: t.id, title: t.title };
      else { fail(`${pack.id}/start.json: ticket is true but the pack has no ticket.json`); delete start.ticket; }
    }
    pack.start = start;
  }
}

function assemble(id) {
  const dir = path.join(APP, "packs", id);
  const pack = readJSON(path.join(dir, "pack.json"));
  if (pack.id !== id) fail(`${id}/pack.json has id ${pack.id}`);

  const ticket = optJSON(path.join(dir, "ticket.json"), null);
  if (pack.labels && typeof pack.labels.ticket === "string") pack.labels.ticket = ticket;

  pack.versions = readJSON(path.join(dir, "versions.json")).map((v) => {
    const prompt = fs.readFileSync(path.join(dir, v.prompt_file), "utf8").replace(/\n$/, "");
    const out = { ...v, prompt };
    delete out.prompt_file;
    out.prompt_sha256 = crypto.createHash("sha256").update(prompt).digest("hex");
    out.line_count = lineCount(prompt);
    out.harness_panels = (v.harness_panels || []).map((p) => {
      const diff = parseDiff(fs.readFileSync(path.join(dir, p.diff_file), "utf8"));
      const { diff_file, ...rest } = p;
      return { ...rest, diff, removed: diff.filter((d) => d.kind === "del").length, added: diff.filter((d) => d.kind === "add").length };
    });
    return out;
  });

  pack.tests = readJSON(path.join(dir, "tests.json"));
  pack.trials = optJSON(path.join(dir, "trials.json"), {});
  pack.heldout_trials = optJSON(path.join(dir, "heldout-trials.json"), null);
  pack.tour = optJSON(path.join(dir, "tour.json"), []);
  pack.predict_cards = optJSON(path.join(dir, "predict.json"), []);

  // Authored fixtures may omit full_output: when the version's prompt defines an output contract (<reply>),
  // the full output is the reasoning block (if any) plus "<reply>\n" + reply. The closing tag is absent
  // because the </reply> stop sequence ends generation before it.
  for (const v of pack.versions) {
    const row = pack.trials[v.id];
    if (!row) continue;
    const contract = v.prompt.includes("<reply>");
    for (const cell of Object.values(row)) {
      for (const t of cell) {
        if (t.reasoning === undefined) t.reasoning = null;
        if (t.full_output === undefined) {
          t.full_output = contract ? (t.reasoning ? `<reasoning>\n${t.reasoning}\n</reasoning>\n\n` : "") + `<reply>\n${t.reply}` : null;
        }
        if (!t.tool_calls) t.tool_calls = [];
      }
    }
  }
  attachContent(pack, dir);
  return pack;
}

// Drops the annotation keywords "description" and "title" from schema nodes. Inside a "properties" map the
// keys are property names, so a property that happens to be called "title" or "description" is kept.
function stripDescriptions(node, isPropMap = false) {
  if (Array.isArray(node)) return node.map((n) => stripDescriptions(n));
  if (node && typeof node === "object") {
    const out = {};
    for (const [k, v] of Object.entries(node)) {
      if (!isPropMap && (k === "description" || k === "title")) continue;
      out[k] = stripDescriptions(v, !isPropMap && (k === "properties" || k === "$defs"));
    }
    return out;
  }
  return node;
}

// ---- run ----
const ctx = { window: {} };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(APP, "packs/index.js"), "utf8"), ctx);
const index = ctx.window.PLAYBOOK_PACKS;

for (const id of index.order) {
  console.log(`\n== pack ${id}`);
  const pack = assemble(id);

  const v = validate(schema, pack);
  if (!v.valid) v.errors.forEach((e) => fail(`schema: ${e}`));
  else console.log("  schema: valid");

  console.log("  versions: " + pack.versions.map((x) => `${x.id} ${x.line_count} lines${x.harness_panels.length ? " [" + x.harness_panels.map((p) => `${p.name} -${p.removed} +${p.added}`).join(", ") + "]" : ""}`).join(" | "));
  console.log(`  tests: ${pack.tests.length} (${pack.tests.filter((t) => t.held_out).length} held-out)  tour: ${pack.tour.length}  predict: ${pack.predict_cards.length}`);

  const expected = optJSON(path.join(APP, "packs", id, "expected-grid.json"), null);
  const r = checkGrid(pack, expected);
  if (r.nTrials) {
    console.log(`  trials: ${r.nTrials}`);
    console.log(formatGrid(pack, r.measured).split("\n").map((l) => "    " + l).join("\n"));
  } else {
    console.log("  trials: none (no recorded fixture yet; the grid shows its empty state)");
  }
  r.notes.forEach((n) => console.log("  " + n));
  r.errors.forEach((e) => fail(`grid: ${e}`));

  const c = checkContent(pack, APP);
  console.log(`  content: ${c.errors.length ? "FAIL" : "ok"} (${c.summary})`);
  c.warnings.forEach((w) => console.log("  warn " + w));
  c.errors.forEach((e) => fail(`content: ${e}`));

  // ASCII-only output (non-ASCII as \u escapes) so the file decodes the same under any charset.
  const ascii = (s) => s.replace(/[^\x00-\x7f]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));
  const js = `// GENERATED by scripts/build-data.mjs from packs/${id}/ - do not edit.\n` +
    `window.PLAYBOOK_PACKS[${JSON.stringify(id)}] = ${ascii(JSON.stringify(pack))};\n`;
  if (js.includes("—")) fail(`${id}: em-dash in generated pack`);
  fs.writeFileSync(path.join(APP, "packs", `${id}.js`), js);
  console.log(`  wrote packs/${id}.js (${(Buffer.byteLength(js) / 1024).toFixed(1)} KB)`);
}

fs.writeFileSync(path.join(APP, "engine/schema.js"),
  "// GENERATED by scripts/build-data.mjs from scripts/pack.schema.json (descriptions stripped) - do not edit.\n" +
  `window.PLAYBOOK_SCHEMA = ${JSON.stringify(stripDescriptions(schema))};\n`);

const contrast = checkContrast();
console.log(`\n== contrast: ${contrast.problems.length ? "FAIL" : "pass"} (text pairs >= 4.5:1, focus ring >= 3:1, in both themes of every pack)`);
contrast.problems.forEach((p) => fail(p));

const lint = lintStrings();
console.log(`\n== lint-strings: ${lint.problems.length ? "FAIL" : "pass"} (${lint.engineFiles} engine files, ${lint.published} published files)`);
lint.problems.forEach((p) => fail(p));

console.log(failed ? "\nbuild-data: FAILED" : "\nbuild-data: ok");
process.exit(failed ? 1 : 0);
