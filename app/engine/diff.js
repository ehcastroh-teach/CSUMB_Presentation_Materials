/* Diff engine (pure, no DOM): compares two versions of a pack's prompt block by block.
   - blocksOf: a version's blocks (v1+) or its authored segments (the unstructured baseline), or one block
     for the whole prompt when neither exists.
   - lineDiff: a small LCS diff of two line arrays, as ctx / del / add ops.
   - blockDiff: the old version's blocks (left) and the new version's blocks (right), each marked same,
     changed, removed or added, with its line diff. Between two structured versions blocks match by id; a
     pair that involves the baseline composes through pack.v0_map (segment -> the v1 block ids its text
     moved into, then the same ids in the later version). Order does not matter (older is always left);
     the same version twice returns null.
   - explain: the authored changes for every step between the two versions, merged, plus the harness
     panels of the newer version when the pair is adjacent.
   Generic: nothing in this file names a pack. */
(function () {
  "use strict";
  var PB = (window.PB = window.PB || {});

  function linesOf(v) { return v.prompt.split("\n"); }

  function blocksOf(v) {
    var list = v.index === 0 ? v.segments : v.blocks;
    if (list && list.length) return list;
    return [{ id: "whole", tag: null, start: 1, end: linesOf(v).length, label: "Whole prompt" }];
  }

  function blockLines(v, b) { return linesOf(v).slice(b.start - 1, b.end); }

  // LCS over lines, compared with trailing spaces ignored. Prompts are under a few hundred lines, so the
  // quadratic table is small.
  function lineDiff(a, b) {
    var n = a.length, m = b.length, i, j;
    var key = function (s) { return String(s).replace(/\s+$/, ""); };
    var A = a.map(key), B = b.map(key);
    var T = [];
    for (i = 0; i <= n; i++) { T.push(new Array(m + 1).fill(0)); }
    for (i = n - 1; i >= 0; i--) {
      for (j = m - 1; j >= 0; j--) T[i][j] = A[i] === B[j] ? T[i + 1][j + 1] + 1 : Math.max(T[i + 1][j], T[i][j + 1]);
    }
    var ops = [];
    i = 0; j = 0;
    while (i < n && j < m) {
      if (A[i] === B[j]) { ops.push({ kind: "ctx", text: a[i] }); i++; j++; }
      else if (T[i + 1][j] >= T[i][j + 1]) { ops.push({ kind: "del", text: a[i] }); i++; }
      else { ops.push({ kind: "add", text: b[j] }); j++; }
    }
    while (i < n) ops.push({ kind: "del", text: a[i++] });
    while (j < m) ops.push({ kind: "add", text: b[j++] });
    return ops;
  }

  function changedOps(ops) { return ops.some(function (o) { return o.kind !== "ctx"; }); }

  function ordered(pack, a, b) {
    var ia = typeof a === "number" ? a : PB.packs.versionIndex(pack, a);
    var ib = typeof b === "number" ? b : PB.packs.versionIndex(pack, b);
    if (ia < 0 || ib < 0 || ia === ib) return null;
    return ia < ib ? [ia, ib] : [ib, ia];
  }

  // For a pair that starts at the baseline: which right blocks each left segment feeds, and back.
  function baselineLinks(pack, right) {
    var map = pack.v0_map, rightIds = blocksOf(right).map(function (b) { return b.id; });
    var fwd = {}, back = {};
    rightIds.forEach(function (id) { back[id] = []; });
    blocksOf(pack.versions[0]).forEach(function (s) {
      // Without an authored map every segment is linked to every block, so its line diff still finds
      // the text that survived.
      var targets = map ? (map[s.id] || []) : rightIds;
      fwd[s.id] = targets.filter(function (t) { return rightIds.indexOf(t) >= 0; });
      fwd[s.id].forEach(function (t) { back[t].push(s.id); });
    });
    return { fwd: fwd, back: back };
  }

  function blockDiff(pack, a, b) {
    var ab = ordered(pack, a, b);
    if (!ab) return null;
    var L = pack.versions[ab[0]], R = pack.versions[ab[1]];
    var lb = blocksOf(L), rb = blocksOf(R);
    var left = [], right = [];
    var byId = function (list, id) { for (var k = 0; k < list.length; k++) if (list[k].id === id) return list[k]; return null; };
    var concat = function (v, list, ids) {
      var out = [];
      ids.forEach(function (id) { var x = byId(list, id); if (x) out = out.concat(blockLines(v, x)); });
      return out;
    };

    var keep = function (ops, drop) { return ops.filter(function (o) { return o.kind !== drop; }); };
    // Status from the full diff; each pane then keeps only its own side's lines. "moved" is baseline text
    // that survives word for word inside differently named or merged blocks.
    var status = function (full, ownSide, onlyOwnId) {
      if (!changedOps(full)) return "same";
      if (!onlyOwnId && !changedOps(keep(full, ownSide === "old" ? "add" : "del"))) return "moved";
      return "changed";
    };

    if (L.index === 0) {
      var links = baselineLinks(pack, R);
      lb.forEach(function (s) {
        var to = links.fwd[s.id], lines = blockLines(L, s);
        if (!to.length) { left.push({ block: s, status: "removed", ops: lines.map(function (t) { return { kind: "del", text: t }; }), links: [] }); return; }
        var full = lineDiff(lines, concat(R, rb, to));
        left.push({ block: s, status: status(full, "old", to.length === 1 && to[0] === s.id), ops: keep(full, "add"), links: to });
      });
      rb.forEach(function (r) {
        var from = links.back[r.id], lines = blockLines(R, r);
        if (!from.length) { right.push({ block: r, status: "added", ops: lines.map(function (t) { return { kind: "add", text: t }; }), links: [] }); return; }
        var full = lineDiff(concat(L, lb, from), lines);
        right.push({ block: r, status: status(full, "new", from.length === 1 && from[0] === r.id), ops: keep(full, "del"), links: from });
      });
    } else {
      lb.forEach(function (x) {
        var y = byId(rb, x.id), lines = blockLines(L, x);
        if (!y) { left.push({ block: x, status: "removed", ops: lines.map(function (t) { return { kind: "del", text: t }; }), links: [] }); return; }
        var full = lineDiff(lines, blockLines(R, y));
        left.push({ block: x, status: status(full, "old", true), ops: keep(full, "add"), links: [x.id] });
      });
      rb.forEach(function (y) {
        var x = byId(lb, y.id), lines = blockLines(R, y);
        if (!x) { right.push({ block: y, status: "added", ops: lines.map(function (t) { return { kind: "add", text: t }; }), links: [] }); return; }
        var full = lineDiff(blockLines(L, x), lines);
        right.push({ block: y, status: status(full, "new", true), ops: keep(full, "del"), links: [y.id] });
      });
    }
    return { from: L.id, to: R.id, fromIndex: ab[0], toIndex: ab[1], adjacent: ab[1] - ab[0] === 1, left: left, right: right };
  }

  // Authored explanations for each step from the older to the newer version, in order. A step can have
  // several changes; each names the blocks of `from` it rewrites or drops (`removed`) and the blocks of `to`
  // it writes (`added`). Older content may list only `blocks` (of `to`).
  function explain(pack, a, b) {
    var ab = ordered(pack, a, b);
    if (!ab) return null;
    var steps = [], all = [];
    for (var i = ab[0]; i < ab[1]; i++) {
      var from = pack.versions[i].id, to = pack.versions[i + 1].id;
      var cs = (pack.changes || []).filter(function (x) { return x.from === from && x.to === to; });
      steps.push({ from: from, to: to, changes: cs });
      all = all.concat(cs);
    }
    var fixes = [];
    all.forEach(function (c) { (c.fixes || []).forEach(function (t) { if (fixes.indexOf(t) < 0) fixes.push(t); }); });
    var R = pack.versions[ab[1]];
    var between = [];
    for (var k = ab[0] + 1; k <= ab[1]; k++) {
      pack.versions[k].harness_panels.forEach(function (p) { between.push({ version: pack.versions[k].id, panel: p }); });
    }
    return {
      from: pack.versions[ab[0]].id, to: R.id, adjacent: ab[1] - ab[0] === 1, steps: steps, changes: all, fixes: fixes,
      harness: ab[1] - ab[0] === 1 ? R.harness_panels : [],
      harnessBetween: ab[1] - ab[0] === 1 ? [] : between,
    };
  }

  // The changes that touch one block: on the old side through `removed`, on the new side through `added`
  // (or the older `blocks`). Block ids after the baseline are stable, so this works across merged steps.
  function changesFor(ex, side, id) {
    return ex.changes.filter(function (c) {
      var list = side === "old" ? c.removed : (c.added || c.blocks);
      return !!list && list.indexOf(id) >= 0;
    });
  }

  PB.diff = { blocksOf: blocksOf, blockLines: blockLines, lineDiff: lineDiff, blockDiff: blockDiff, explain: explain, changesFor: changesFor };
})();
