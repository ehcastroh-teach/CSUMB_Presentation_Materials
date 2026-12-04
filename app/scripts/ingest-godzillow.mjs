// The only path from godzillow/ (read-only inputs, still being revised upstream) into packs/godzillow/.
// Re-run whenever godzillow/SPEC.md, godzillow/prompts/ or godzillow/harness-diffs.md change.
//
// Writes (never anything outside packs/godzillow/):
//   prompts/v0.txt .. v5.txt   verbatim copies
//   harness/<version>-<key>.diff  one per harness panel (marker column + full-width line, like the Meridian pack)
//   versions.json              titles, subtitles, prompt change (SPEC 7) and harness panel metadata
//   tests.json                 5 training tests (SPEC 3) + 3 held-out tests (SPEC 4, held_out: true)
//   tour.json                  10 steps (SPEC 9)
//   predict.json               5 cards (SPEC 8)
//   ticket.json                GZ ticket card (SPEC 1.3)
//   expected-grid.json         SPEC 7.1, a PREDICTION, never a target
//   brand/*.svg                the four final logo files from godzillow-logos/
// pack.json (theme, labels, provenance) is hand-maintained in packs/godzillow/ and is not written here.
// No trials are written: the GodZillow fixture is recorded later (plan section 4) and is absent until then.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ROOT = path.resolve(APP, "..");
const SRC = path.join(ROOT, "godzillow");
const LOGOS = path.join(ROOT, "godzillow-logos");
const OUT = path.join(APP, "packs/godzillow");

const die = (msg) => { console.error("ingest-godzillow: " + msg); process.exit(1); };
const read = (p) => fs.readFileSync(p, "utf8");
const write = (rel, text) => {
  const p = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  if (text.includes("—")) die(`em-dash in output ${rel}`);
  fs.writeFileSync(p, text);
};
const writeJSON = (rel, obj) => write(rel, JSON.stringify(obj, null, 2) + "\n");
const stripMd = (s) => s.replace(/\*\*/g, "").replace(/`/g, "").trim();

const spec = read(path.join(SRC, "SPEC.md"));
const harnessMd = read(path.join(SRC, "harness-diffs.md"));

// ---------- helpers ----------
function section(md, startRe, level) {
  const lines = md.split("\n");
  const i = lines.findIndex((l) => startRe.test(l));
  if (i < 0) die(`section not found: ${startRe}`);
  const stop = new RegExp(`^#{1,${level}} `);
  let j = i + 1;
  while (j < lines.length && !stop.test(lines[j])) j++;
  return lines.slice(i + 1, j).join("\n");
}

function tableRows(text) {
  return text.split("\n").filter((l) => /^\|/.test(l) && !/^\|\s*-/.test(l))
    .map((l) => l.replace(/^\|/, "").replace(/\|\s*$/, "").split("|").map((c) => c.trim()));
}

function fences(md) {
  const out = [];
  const re = /^[ \t]*```([^\n`]*)\n([\s\S]*?)^[ \t]*```\s*$/gm;
  let m;
  while ((m = re.exec(md))) out.push({ lang: m[1].trim(), body: m[2].replace(/\n$/, ""), index: m.index, end: re.lastIndex });
  return out;
}

// Top-level "- " bullets of a section; continuation lines (indented) are joined. Fenced code is kept raw.
function bullets(text) {
  const out = [];
  let cur = null, inFence = false;
  for (const raw of text.split("\n")) {
    const fenceLine = /^\s*```/.test(raw);
    if (!inFence && /^- /.test(raw)) { cur = { lines: [raw.slice(2)] }; out.push(cur); }
    else if (cur && (inFence || fenceLine || /^\s+\S/.test(raw))) cur.lines.push(raw);
    else if (raw.trim() === "") { if (cur && !inFence) cur.lines.push(""); }
    else if (!inFence) cur = null;
    if (fenceLine) inFence = !inFence;
  }
  return out.map((b) => {
    const rawText = b.lines.join("\n").replace(/\n+$/, "");
    const flat = b.lines.filter((l) => !/^\s*```/.test(l)).map((l) => l.trim()).join(" ").replace(/\s+/g, " ").trim();
    return { raw: rawText, flat };
  });
}

function quoted(flat) {
  const a = flat.indexOf('"'), b = flat.lastIndexOf('"');
  if (a < 0 || b <= a) return null;
  return flat.slice(a + 1, b);
}

// ---------- prompts ----------
const versionsIds = ["v0", "v1", "v2", "v3", "v4", "v5"];
for (const v of versionsIds) {
  const p = path.join(SRC, "prompts", `${v}.txt`);
  if (!fs.existsSync(p)) die(`missing ${p}`);
  write(`prompts/${v}.txt`, read(p));
}

// ---------- harness panels ----------
const panelTable = tableRows(section(harnessMd, /^Panel metadata/, 6).split("\n## ")[0]).slice(1);
const KEY = { "API call": "api", "tool schema": "schema", "tool implementation": "impl" };
const panels = {};
for (const [ver, name, desc] of panelTable) {
  if (!KEY[name]) die(`unknown panel name ${name}`);
  (panels[ver] ||= []).push({ key: KEY[name], name, description: stripMd(desc) });
}
const allFences = fences(harnessMd);
for (const [ver, list] of Object.entries(panels)) {
  for (const panel of list) {
    const headRe = new RegExp(`^## ${ver} - ${panel.name} \\(([^)]*)\\)`, "m");
    const hm = headRe.exec(harnessMd);
    if (!hm) die(`no heading for ${ver} ${panel.name}`);
    const block = allFences.find((f) => f.index > hm.index && f.lang === "python");
    if (!block) die(`no python block for ${ver} ${panel.name}`);
    const wholeNew = !/-/.test(hm[1]);           // "(+24)" means the block is all new code
    const text = block.body.split("\n").map((l) => {
      if (wholeNew) return "+" + l;
      if (l[0] === "+" || l[0] === "-") return l[0] + " " + l.slice(1);
      return " " + l;
    }).join("\n");
    panel.file = "prompt_B/harness.py";
    panel.diff_file = `harness/${ver}-${panel.key}.diff`;
    write(panel.diff_file, text + "\n");
    const ls = text.split("\n");
    panel._delta = `-${ls.filter((l) => l[0] === "-").length} +${ls.filter((l) => l[0] === "+").length}`;
  }
}

// ---------- versions (SPEC 7) ----------
const verRows = tableRows(section(spec, /^## 7\. Per-version table/, 2).split("### 7.1")[0]);
const header = verRows.shift();
if (header[0] !== "version" || header[1] !== "title") die("SPEC 7 table header changed: " + header.join(" | "));
const versions = verRows.map((r, index) => {
  const [id, title, subtitle, change] = r;
  if (id !== versionsIds[index]) die(`SPEC 7 row ${index} is ${id}`);
  return {
    id, index,
    title: stripMd(title),
    subtitle: stripMd(subtitle),
    file: `prompt_B/${id}.txt`,
    prompt_file: `prompts/${id}.txt`,
    harness_panels: (panels[id] || []).map(({ _delta, ...p }) => p),
    narrative: { change: stripMd(change), slide_title: stripMd(title) },
    reconstruction: "original",
    note: null,
  };
});

// ---------- tests (SPEC 3, 4) ----------
// Failure labels appear as `LABEL`, (LABEL) or 'LABEL' in the SPEC text.
const parseLabels = (s) => [...new Set([...s.matchAll(/[`('"]([A-Z][A-Z_]{3,})[`)'"]/g)].map((m) => m[1]))];

function parseTest(body, meta) {
  const bs = bullets(body);
  const find = (re) => bs.find((b) => re.test(b.flat));
  const t = { id: meta.id, name: meta.name };
  if (meta.label) t.label = meta.label;

  const um = find(/^`user_message`/);
  if (!um) die(`${meta.name}: no user_message`);
  t.user_message = /^`user_message`:\s*`([^`]*)`/.exec(um.flat)[1];

  const cc = find(/^`customer_context`/);
  if (!cc) die(`${meta.name}: no customer_context`);
  const jf = fences(cc.raw + "\n").find((f) => f.lang === "json");
  if (jf) t.context = JSON.parse(jf.body.replace(/\n\s*/g, " "));
  else t.context = meta.contextFrom(cc.flat);

  const tr = find(/^`truth`/);
  t.truth = tr ? stripMd(tr.flat.replace(/^`truth`:\s*/, "")) : null;

  const gr = find(/^`grader:/);
  if (!gr) die(`${meta.name}: no grader`);
  const kind = /^`grader:\s*([a-z+]+)`/.exec(gr.flat)[1];
  const judge = find(/^Judge rubric text/);
  const drawer = find(/^`rubric`/) || (judge && /drawer `rubric`/.test(judge.flat) ? judge : null);
  const codeSpec = gr.flat.replace(/^`grader:\s*[a-z+]+`\.?\s*/, "");
  t.rubric = drawer ? quoted(drawer.flat) : stripMd(codeSpec);
  t.grader = {
    kind,
    code_spec: kind === "judge" ? (codeSpec || null) : codeSpec,
    code_fn: null,
    judge_rubric: judge ? quoted(judge.flat) : null,
  };
  const fm = parseLabels(gr.raw + " " + (drawer ? drawer.raw : "") + " " + (judge ? judge.raw : ""));
  t.failure_modes = fm.includes("NONE") ? fm : [...fm, "NONE"];
  if (meta.held_out) t.held_out = true;
  if (!t.rubric) die(`${meta.name}: no rubric`);
  return t;
}

const training = [];
for (let n = 1; n <= 5; n++) {
  const re = new RegExp(`^### 3\\.${n + 1} Test ${n} - (.+)$`, "m");
  const m = re.exec(spec);
  if (!m) die(`SPEC 3.${n + 1} heading for test ${n} not found`);
  const body = section(spec, re, 3);
  const nameBullet = /`name:\s*([a-z_]+)`/.exec(body);
  training.push(parseTest(body, { id: n, name: nameBullet ? nameBullet[1] : m[1].trim().replace(/\s+/g, "_") }));
}

function kvPairs(s) {
  const out = {};
  for (const m of s.matchAll(/([a-z_]+):\s*(true|false|null|-?\d+(?:\.\d+)?|"[^"]*")/g)) out[m[1]] = JSON.parse(m[2]);
  return out;
}
const baseBuyer = (id) => ({ buyer_id: id, first_time_buyer: false, pre_approved: false, pre_approval_amount: null,
  has_agent: false, saved_searches: [], viewing_listing: null });

const heldout = [];
for (let h = 1; h <= 3; h++) {
  const re = new RegExp(`^### H${h} - (.+)$`, "m");
  const m = re.exec(spec);
  if (!m) die(`SPEC 4 heading H${h} not found`);
  const name = m[1].replace(/\(.*\)/, "").trim().replace(/[^a-z0-9]+/gi, "_").replace(/^_|_$/g, "").toLowerCase();
  heldout.push(parseTest(section(spec, re, 3), {
    id: 5 + h, name, label: `H${h}`, held_out: true,
    contextFrom(flat) {
      // Inline contexts: "`viewing_listing {...}`, `k: v, k: v`" or "as test 2 but `viewing_listing.overall_qual: 9`".
      // Fields the SPEC does not give (buyer_id and the defaults) are AUTHORED fills.
      const asTest = /as test (\d+) but `([a-z_.]+):\s*([^`]+)`/.exec(flat);
      if (asTest) {
        const ctx = JSON.parse(JSON.stringify(training[Number(asTest[1]) - 1].context));
        ctx.buyer_id = `b_heldout_${h}`;
        const [obj, key] = asTest[2].split(".");
        ctx[obj][key] = JSON.parse(asTest[3]);
        return ctx;
      }
      const ctx = baseBuyer(`b_heldout_${h}`);
      const vl = /viewing_listing\s*(\{[^`]*\})/.exec(flat);
      if (!vl) die(`H${h}: cannot read the inline context`);
      ctx.viewing_listing = JSON.parse(vl[1]);
      const rest = flat.slice(flat.indexOf(vl[1]) + vl[1].length);
      const extra = /`([^`]+)`/.exec(rest);
      if (extra) Object.assign(ctx, kvPairs(extra[1]));
      return ctx;
    },
  }));
}

// ---------- ticket (SPEC 1.3) ----------
const tq = section(spec, /^### 1\.3 /, 3).split("\n").filter((l) => /^>/.test(l)).map((l) => l.replace(/^>\s?/, ""));
const tHead = /^\*\*([A-Z]+-\d+) - (.+)\*\*$/.exec(tq[0] || "");
if (!tHead) die("SPEC 1.3 ticket heading not found");
const paras = tq.slice(1).join("\n").split(/\n\s*\n/).map((p) => p.replace(/\s*\n\s*/g, " ").trim()).filter(Boolean);
const ticket = { id: tHead[1], title: tHead[2], body_md: paras.join("\n\n") };

// ---------- predict cards (SPEC 8) ----------
const s8 = section(spec, /^## 8\. /, 2);
const cardChunks = s8.split(/\n(?=\*\*Before v\d)/).filter((c) => /^\*\*Before v\d/.test(c));
const predict = cardChunks.map((c) => {
  const head = /^\*\*Before (v\d+) \(([^)]*)\)\.\*\*\s*"([\s\S]*?)"\s*\n/.exec(c);
  if (!head) die("predict card head not parsed: " + c.slice(0, 60));
  const choices = [...c.matchAll(/^- ([ABC])\. (.+)$/gm)].map((m) => m[2].trim());
  const ans = /Answer:\s*\*\*([ABC])\*\*([\s\S]*)$/.exec(c);
  if (choices.length !== 3 || !ans) die(`predict card ${head[1]} malformed`);
  let expl = ans[2].replace(/\n/g, " ").replace(/\s+/g, " ").trim();
  // "Answer: **A**, with B as the thing to check. ..." keeps its qualifier as "A, with B as ...".
  expl = expl.startsWith(",") ? ans[1] + expl : expl.replace(/^\.\s*/, "");
  return { before_version: head[1], question: head[3].replace(/\s*\n\s*/g, " "), choices, answer: "ABC".indexOf(ans[1]), explanation: expl };
});

// ---------- tour (SPEC 9) ----------
const s9 = section(spec, /^## 9\. /, 2);
const items = [];
for (const line of s9.split("\n")) {
  const m = /^(\d+)\. \*\*(.+?)\*\*\s*(?:\(([^)]*)\))?\s*(.*)$/.exec(line);
  if (m) items.push({ n: Number(m[1]), title: m[2], anchorText: m[3] || "", body: [m[4]] });
  else if (items.length && /^\s+\S/.test(line)) items[items.length - 1].body.push(line.trim());
}
const tour = items.map((it) => {
  const a = it.anchorText.toLowerCase();
  const vm = /v(\d)/.exec(a), tm = /test (\d)/.exec(a);
  const version = vm ? `v${vm[1]}` : null;
  const anchor = { tab: a.startsWith("prompt") ? "prompt" : "evals", version,
    cell: a.startsWith("drawer") && version && tm ? { version, test: Number(tm[1]) } : null, panel: null };
  const prev = version ? `v${Number(version.slice(1)) - 1}` : null;
  const requires = anchor.cell ? { run: version } : (anchor.tab === "prompt" && prev && prev !== "v-1" ? { run: prev } : null);
  return { title: it.title.replace(/\.$/, ""), body: it.body.join(" ").replace(/\s+/g, " ").trim(), hint: null, anchor, requires };
});
if (tour.length !== 10) die(`expected 10 tour steps, got ${tour.length}`);

// ---------- expected grid (SPEC 7.1) ----------
const gridRows = tableRows(section(spec, /^### 7\.1 /, 3)).slice(1);
const expected = {};
for (const r of gridRows) if (/^v\d$/.test(r[0])) expected[r[0]] = r.slice(1, 6).map(Number);

// ---------- brand ----------
const brand = { "logo-dark.svg": "logo-1-final.svg", "logo-light.svg": "logo-1-final-light.svg",
  "mark-dark.svg": "mark-1-final.svg", "mark-light.svg": "mark-1-final-light.svg" };
for (const [to, from] of Object.entries(brand)) write(`brand/${to}`, read(path.join(LOGOS, from)));

writeJSON("versions.json", versions);
writeJSON("tests.json", [...training, ...heldout]);
writeJSON("ticket.json", ticket);
writeJSON("predict.json", predict);
writeJSON("tour.json", tour);
writeJSON("expected-grid.json", { note: "SPEC.md 7.1 HYPOTHESIS. A prediction to compare recorded runs against, never a target.", grid: expected });

console.log("ingest-godzillow: ok");
console.log("  versions:", versions.map((v) => `${v.id} ${v.title}`).join(" | "));
console.log("  harness panels:", Object.entries(panels).map(([v, ps]) => `${v}: ${ps.map((p) => `${p.name} ${p._delta}`).join(", ")}`).join("; "));
console.log("  tests:", [...training, ...heldout].map((t) => `${t.label || t.id} ${t.name} [${t.grader.kind}]`).join(", "));
console.log("  tour steps:", tour.length, " predict cards:", predict.length, " ticket:", ticket.id);
