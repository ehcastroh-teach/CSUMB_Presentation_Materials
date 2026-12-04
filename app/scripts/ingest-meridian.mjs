// Copies the Meridian prompt reconstructions (V0.md .. V4.md, read-only inputs) into packs/meridian/.
// - prompts/v0.txt .. v4.txt: the first fenced block with no language tag in each file, verbatim.
// - harness/*.diff: the python harness blocks of V2.md and V4.md, one file per panel.
//   Diff file format: first column is the marker (" " context, "+" added, "-" removed), the rest is the line.
//   Blocks that the talk showed as whole new code (tool schema, tool implementation) are all "+".
// v5.txt is AUTHORED and lives in packs/meridian/prompts/v5.txt; this script never writes it.
// Usage: node scripts/ingest-meridian.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.resolve(APP, "..");
const OUT = path.join(APP, "packs/meridian");

function fences(md) {
  const out = [];
  const re = /^```([^\n`]*)\n([\s\S]*?)^```\s*$/gm;
  let m;
  while ((m = re.exec(md))) out.push({ lang: m[1].trim(), body: m[2].replace(/\n$/, ""), index: m.index });
  return out;
}

function noEmDash(s, where) {
  if (s.includes("—")) throw new Error(`em-dash found in ${where}`);
  return s;
}

fs.mkdirSync(path.join(OUT, "prompts"), { recursive: true });
fs.mkdirSync(path.join(OUT, "harness"), { recursive: true });

for (let v = 0; v <= 4; v++) {
  const md = fs.readFileSync(path.join(SRC, `V${v}.md`), "utf8");
  const block = fences(md).find((f) => f.lang === "");
  if (!block) throw new Error(`V${v}.md: no plain fenced prompt block`);
  // The reconstruction notes "[GUESS - ...]" inline where a phrase was inferred; that marker is an editor's
  // note, not prompt text, so it never reaches the pack (the version's `note` says the text is partly guessed).
  const body = block.body.replace(/ ?\[GUESS[^\]]*\]/g, "");
  fs.writeFileSync(path.join(OUT, "prompts", `v${v}.txt`), noEmDash(body, `V${v}.md`) + "\n");
  console.log(`prompts/v${v}.txt  ${body.split("\n").length} lines`);
}

function markedDiff(body) {
  // In the source, a "+"/"-" marker replaces the first space of an indented line. The stored text keeps
  // the full-width line (marker column turned back into a space) so indentation stays aligned.
  return body.split("\n").map((l) => {
    const c = l[0];
    if (c === "+" || c === "-") return c + " " + l.slice(1);
    return " " + l;
  }).join("\n");
}
function allAdded(body) {
  return body.split("\n").map((l) => "+" + l).join("\n");
}

const v2 = fences(fs.readFileSync(path.join(SRC, "V2.md"), "utf8")).filter((f) => f.lang === "python");
const v4 = fences(fs.readFileSync(path.join(SRC, "V4.md"), "utf8")).filter((f) => f.lang === "python");
if (v2.length !== 1) throw new Error(`V2.md: expected 1 python block, got ${v2.length}`);
if (v4.length !== 3) throw new Error(`V4.md: expected 3 python blocks, got ${v4.length}`);

const files = {
  "v2-api.diff": markedDiff(v2[0].body),
  "v4-api.diff": markedDiff(v4[0].body),
  "v4-schema.diff": allAdded(v4[1].body),
  "v4-impl.diff": allAdded(v4[2].body),
};
for (const [name, text] of Object.entries(files)) {
  fs.writeFileSync(path.join(OUT, "harness", name), noEmDash(text, name) + "\n");
  const lines = text.split("\n");
  const add = lines.filter((l) => l[0] === "+").length, del = lines.filter((l) => l[0] === "-").length;
  console.log(`harness/${name}  -${del} +${add}`);
}
