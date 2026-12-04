// Cross-reference checks on a pack's teaching content, run by build-data.mjs after schema validation.
// Validates what exists; content that is missing is a warning, never an error, so a pack can ship without it.
//  - blocks (v1+) and v0 segments: unique ids, ranges inside the prompt, in order, non-overlapping
//  - v0_map: keys are v0 segment ids, values are v1 block ids
//  - annotations: version, block (or v0 segment) and training test exist; reason within its cap
//  - changes: from/to are adjacent versions, at least one per step, ids unique; `added`/`blocks` exist in `to`,
//    `removed` in `from`; fixes are training tests that
//    really go from failing to passing in the recorded trials (warning when a cell is only partly so)
//  - start: text caps, logo files exist
// Length caps repeat the schema's so this script also works on its own.
// Usage: imported by build-data.mjs (checkContent(pack, appDir) -> {errors, warnings, summary}).
import fs from "node:fs";
import path from "node:path";

export const CAPS = { reason: 140, wrong: 220, new: 220, best_practice: 220, headline: 140, why: 220, how_step: 140, cta_label: 40, note: 140, label: 60 };

function checkRanges(list, lineCount, where, errors) {
  const seen = new Set();
  let prevEnd = 0;
  for (const b of list) {
    if (seen.has(b.id)) errors.push(`${where}: duplicate block id "${b.id}"`);
    seen.add(b.id);
    if (!(b.start >= 1 && b.end >= b.start && b.end <= lineCount)) errors.push(`${where} ${b.id}: lines ${b.start}-${b.end} are outside 1-${lineCount}`);
    if (b.start <= prevEnd) errors.push(`${where} ${b.id}: starts at line ${b.start}, inside or before the previous block (ends ${prevEnd})`);
    prevEnd = Math.max(prevEnd, b.end);
    if (b.label && b.label.length > CAPS.label) errors.push(`${where} ${b.id}: label longer than ${CAPS.label}`);
  }
  return seen;
}

function cap(text, max, where, errors) {
  if (typeof text !== "string" || !text.trim()) errors.push(`${where}: empty`);
  else if (text.length > max) errors.push(`${where}: ${text.length} characters, cap is ${max}`);
  if (typeof text === "string" && text.includes("—")) errors.push(`${where}: em-dash`);
}

export function checkContent(pack, appDir) {
  const errors = [], warnings = [];
  const versions = pack.versions;
  const vIndex = new Map(versions.map((v, i) => [v.id, i]));
  const training = new Set(pack.tests.filter((t) => !t.held_out).map((t) => t.id));
  const blockIds = new Map(); // version id -> Set of block (or segment) ids

  // ---- blocks and segments ----
  const unlabeled = new Set();
  for (const v of versions) {
    if (v.index === 0) {
      if (v.segments) blockIds.set(v.id, checkRanges(v.segments, v.line_count, `${v.id} segments`, errors));
      else warnings.push(`${v.id}: no v0 segments (blocks.json v0_segments); the baseline reads as one block`);
      (v.segments || []).forEach((s) => { if (!s.label) unlabeled.add(s.id); });
      continue;
    }
    if (!v.blocks || !v.blocks.length) { warnings.push(`${v.id}: no blocks derived (no top-level XML tags)`); blockIds.set(v.id, new Set()); continue; }
    blockIds.set(v.id, checkRanges(v.blocks, v.line_count, `${v.id} blocks`, errors));
    v.blocks.forEach((b) => { if (!b.label) unlabeled.add(b.id); });
  }
  if (unlabeled.size) warnings.push(`blocks without a label in blocks.json: ${[...unlabeled].join(", ")}`);

  // ---- v0_map ----
  const v0 = versions[0], v1 = versions[1];
  if (pack.v0_map) {
    const segs = blockIds.get(v0.id) || new Set(), next = blockIds.get(v1.id) || new Set();
    for (const [seg, targets] of Object.entries(pack.v0_map)) {
      if (!segs.has(seg)) errors.push(`v0_map: "${seg}" is not a v0 segment`);
      targets.forEach((t) => { if (!next.has(t)) errors.push(`v0_map ${seg}: "${t}" is not a ${v1.id} block`); });
    }
    segs.forEach((s) => { if (!(s in pack.v0_map)) warnings.push(`v0_map: segment "${s}" is not mapped`); });
  } else if (v0.segments) warnings.push("no v0_map: v0 segments are not linked to v1 blocks");

  // ---- annotations ----
  if (pack.annotations && pack.annotations.length) {
    pack.annotations.forEach((a, i) => {
      const where = `annotations[${i}] ${a.version}/${a.block}/test ${a.test}`;
      if (!vIndex.has(a.version)) errors.push(`${where}: unknown version`);
      else if (!(blockIds.get(a.version) || new Set()).has(a.block)) errors.push(`${where}: no such block in ${a.version}`);
      if (!training.has(a.test)) errors.push(`${where}: not a training test`);
      cap(a.reason, CAPS.reason, `${where} reason`, errors);
    });
  } else warnings.push("no annotations (annotations.json): the Prompt tab cannot explain failures by block");

  // ---- changes ----
  const n = pack.n_default;
  const passCount = (vid, tid) => {
    const cell = pack.trials && pack.trials[vid] && pack.trials[vid][String(tid)];
    return cell && cell.length ? cell.slice(0, n).filter((t) => t.passed).length : null;
  };
  // A step may have several changes (one per block or theme); every adjacent step needs at least one.
  const steps = new Set(), changeIds = new Set();
  (pack.changes || []).forEach((c, i) => {
    const where = `changes[${i}]${c.id ? " " + c.id : ""} ${c.from}->${c.to}`;
    if (c.id) {
      if (changeIds.has(c.id)) errors.push(`${where}: duplicate change id`);
      changeIds.add(c.id);
    }
    if (!vIndex.has(c.from) || !vIndex.has(c.to)) { errors.push(`${where}: unknown version`); return; }
    if (vIndex.get(c.to) !== vIndex.get(c.from) + 1) errors.push(`${where}: versions are not adjacent`);
    steps.add(c.from);
    cap(c.wrong, CAPS.wrong, `${where} wrong`, errors);
    cap(c.new, CAPS.new, `${where} new`, errors);
    cap(c.best_practice, CAPS.best_practice, `${where} best_practice`, errors);
    const inTo = blockIds.get(c.to) || new Set(), inFrom = blockIds.get(c.from) || new Set();
    [...(c.blocks || []), ...(c.added || [])].forEach((b) => { if (!inTo.has(b)) errors.push(`${where}: block "${b}" is not in ${c.to}`); });
    (c.removed || []).forEach((b) => { if (!inFrom.has(b)) errors.push(`${where}: removed block "${b}" is not in ${c.from}`); });
    c.fixes.forEach((t) => {
      if (!training.has(t)) { errors.push(`${where}: fixes test ${t}, which is not a training test`); return; }
      const before = passCount(c.from, t), after = passCount(c.to, t);
      if (before === null || after === null) return; // nothing recorded yet to check against
      if (after <= before) errors.push(`${where}: claims to fix test ${t} but it goes ${before}/${n} -> ${after}/${n}`);
      else if (before > 0 || after < n) warnings.push(`${where}: test ${t} only partly flips (${before}/${n} -> ${after}/${n})`);
    });
  });
  if (pack.changes) {
    versions.slice(0, -1).forEach((v) => { if (!steps.has(v.id)) errors.push(`changes: no entry for ${v.id}->${versions[v.index + 1].id}`); });
  } else warnings.push("no changes (changes.json): compare cannot explain the steps");

  // ---- start ----
  const s = pack.start;
  if (s) {
    cap(s.headline, CAPS.headline, "start.headline", errors);
    cap(s.why, CAPS.why, "start.why", errors);
    cap(s.cta_label, CAPS.cta_label, "start.cta_label", errors);
    if (s.note !== undefined) cap(s.note, CAPS.note, "start.note", errors);
    (s.how_steps || []).forEach((h, i) => cap(h, CAPS.how_step, `start.how_steps[${i}]`, errors));
    if (s.logo) ["light", "dark"].forEach((k) => {
      if (s.logo[k] && !fs.existsSync(path.join(appDir, s.logo[k]))) errors.push(`start.logo.${k}: ${s.logo[k]} does not exist`);
    });
  } else warnings.push("no start.json: the Start tab shows the generic welcome");

  const nBlocks = versions.reduce((a, v) => a + (v.blocks ? v.blocks.length : 0), 0);
  const summary = `${nBlocks} blocks, ${v0.segments ? v0.segments.length : 0} v0 segments, ` +
    `${(pack.annotations || []).length} annotations, ${(pack.changes || []).length} changes, start ${s ? "yes" : "no"}`;
  return { errors, warnings, summary };
}
