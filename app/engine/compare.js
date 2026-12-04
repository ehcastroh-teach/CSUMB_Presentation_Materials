/* Compare popup and predict card.
   Compare: two panes, the older version on the left (rewritten and dropped lines in red with a strike, each
   changed block in a shadow box) and the newer on the right (new lines tinted), with one shared note card.
   Hovering or selecting a left block shows what was wrong with it; a right block shows what is new, the
   tests the change fixes and the best practice. Unchanged blocks fold to one line. Adjacent pairs also show
   the newer version's harness diff. A picker lists the other unlocked versions (never the anchor itself,
   never a locked one). Opened after Apply and from a version bubble in the grid.
   Predict: a small card shown before the Apply that unlocks a version with an authored question. The answer
   is never shown before the choice; afterwards only the running tally and the answer, in the compare popup.
   Generic: nothing here names a pack. */
(function () {
  "use strict";
  var PB = (window.PB = window.PB || {});
  var esc = function (s) { return PB.esc(s); };

  function labelOf(b) { return b.label || b.tag || b.id; }
  function statusWord(e, side) {
    var st = e.status;
    if (st === "same") return "unchanged";
    if (st === "removed") return "removed";
    if (st === "added") return "new";
    if (st === "moved") return side === "old" ? "moved" : "moved in";
    var own = e.ops.some(function (o) { return o.kind === (side === "old" ? "del" : "add"); });
    if (!own) return side === "old" ? "kept, text added" : "trimmed";
    return side === "old" ? "rewritten" : "changed";
  }

  // ---------- panes ----------
  function paneHtml(d, side, sel) {
    var list = side === "old" ? d.left : d.right;
    return list.map(function (e) {
      var b = e.block, on = sel && sel.side === side && sel.block === b.id;
      var linked = sel && sel.side !== side && e.links.indexOf(sel.block) >= 0;
      var attrs = ' role="button" tabindex="0" data-action="cmp-blk" data-side="' + side + '" data-block="' + esc(b.id) + '"' +
        ' data-fkey="cblk-' + side + "-" + esc(b.id) + '" aria-pressed="' + !!on + '"' +
        ' aria-label="' + esc(labelOf(b)) + ", " + statusWord(e, side) + '"';
      var cls = "cblk is-" + e.status + (on ? " is-sel" : "") + (linked ? " is-link" : "");
      var size = e.status === "same" ? " \u00b7 " + (b.end - b.start + 1) + " line" + (b.end > b.start ? "s" : "") : "";
      var tag = '<span class="cblk-head"><span class="cblk-label">' + esc(labelOf(b)) + '</span><span class="cblk-status">' + statusWord(e, side) + size + "</span></span>";
      if (e.status === "same") return '<div class="' + cls + '"' + attrs + ">" + tag + "</div>";
      var n = b.start;
      var lines = e.ops.map(function (o) {
        var k = o.kind === "del" ? " d-del" : o.kind === "add" ? " d-add" : "";
        return '<span class="ln' + k + '" data-n="' + (n++) + '">' + (o.kind === "del" ? "<s>" + (esc(o.text) || " ") + "</s>" : esc(o.text) || " ") + "</span>";
      }).join("");
      return '<div class="' + cls + '"' + attrs + ">" + tag + '<pre class="cblk-lines">' + lines + "</pre></div>";
    }).join("");
  }

  function harnessHtml(ex) {
    if (ex.harness.length) {
      return '<div class="cmp-harness">' + ex.harness.map(function (p) {
        return '<details class="disc"><summary><span class="tag-pill harness">HARNESS</span>' + esc(p.name) + " \u00b7 " + esc(p.file) + "</summary>" +
          '<pre class="cblk-lines">' + p.diff.map(function (l) {
            return '<span class="ln' + (l.kind === "add" ? " d-add" : l.kind === "del" ? " d-del" : "") + '">' + (l.kind === "del" ? "<s>" + (esc(l.text) || " ") + "</s>" : esc(l.text) || " ") + "</span>";
          }).join("") + "</pre></details>";
      }).join("") + "</div>";
    }
    if (ex.harnessBetween.length) {
      return '<p class="cmp-harness-note">Harness changes in between: ' + ex.harnessBetween.map(function (h) {
        return esc(h.version) + " " + esc(h.panel.name);
      }).join(", ") + ". Compare adjacent versions to see each diff.</p>";
    }
    return "";
  }

  // ---------- note card ----------
  function fixesHtml(S, pack, ex, fixes) {
    if (!fixes.length) return "";
    var ran = !!S.ran[ex.to] && !!S.ran[ex.from];
    return '<div class="cc-row"><p class="cc-k">' + (ran ? "Fixes" : "Meant to fix") + '</p><p class="cc-chips">' + fixes.map(function (t) {
      var a = PB.prompt.passed(pack, ex.from, t, S.n), b = PB.prompt.passed(pack, ex.to, t, S.n);
      return PB.prompt.testChip(pack, t, ran ? "pass" : "aim", ran && a !== null && b !== null ? a + "/" + S.n + " \u2192 " + b + "/" + S.n : "");
    }).join("") + "</p></div>";
  }
  function stepTag(ex, c) { return ex.adjacent ? "" : '<span class="cc-step">' + esc(c.from) + " \u2192 " + esc(c.to) + "</span>"; }
  function uniqFixes(cs) {
    var out = [];
    cs.forEach(function (c) { (c.fixes || []).forEach(function (t) { if (out.indexOf(t) < 0) out.push(t); }); });
    return out;
  }

  function cardHtml(S, pack, d, ex, focus) {
    if (!focus) {
      var lead = ex.changes.filter(function (c) { return c.fixes && c.fixes.length; });
      var shown = (lead.length ? lead : ex.changes).slice(0, 3);
      var rest = ex.changes.length - shown.length;
      return '<p class="cc-eyebrow">What changed, ' + esc(ex.from) + " \u2192 " + esc(ex.to) + "</p>" +
        (shown.length ? '<ul class="cc-list">' + shown.map(function (c) {
          return "<li>" + stepTag(ex, c) + esc(c["new"]) + "</li>";
        }).join("") + "</ul>" : '<p class="cc-text">No notes were written for this step.</p>') +
        fixesHtml(S, pack, ex, ex.fixes) +
        '<p class="cc-hint">' + (rest > 0 ? rest + " more change" + (rest > 1 ? "s" : "") + ". " : "") +
        "Hover or select a block: left shows what was wrong, right shows what is new.</p>";
    }
    var list = focus.side === "old" ? d.left : d.right, e = null;
    for (var i = 0; i < list.length; i++) if (list[i].block.id === focus.block) e = list[i];
    if (!e) return "";
    var head = '<p class="cc-eyebrow">' + esc(focus.side === "old" ? ex.from : ex.to) + " \u00b7 " + esc(labelOf(e.block)) + " \u00b7 " + statusWord(e, focus.side) + "</p>";
    if (e.status === "same") return head + '<p class="cc-text">Unchanged from ' + esc(ex.from) + " to " + esc(ex.to) + ".</p>";
    var cs = PB.diff.changesFor(ex, focus.side, e.block.id);
    if (!cs.length) return head + '<p class="cc-text">No note was written for this block in this step.</p>';
    if (focus.side === "old") {
      return head + '<div class="cc-row"><p class="cc-k">What was wrong</p><ul class="cc-list">' + cs.map(function (c) {
        return "<li>" + stepTag(ex, c) + esc(c.wrong) + "</li>";
      }).join("") + "</ul></div>";
    }
    return head + '<div class="cc-row"><p class="cc-k">What is new</p><ul class="cc-list">' + cs.map(function (c) {
      return "<li>" + stepTag(ex, c) + esc(c["new"]) + "</li>";
    }).join("") + "</ul></div>" + fixesHtml(S, pack, ex, uniqFixes(cs)) +
      '<div class="cc-row"><p class="cc-k">Best practice</p><ul class="cc-list cc-bp">' + cs.map(function (c) {
        return "<li>" + esc(c.best_practice) + "</li>";
      }).join("") + "</ul></div>";
  }

  function tallyText(t) {
    var parts = [];
    if (t.answered) parts.push(t.correct + " of " + t.answered + " right");
    if (t.skipped) parts.push(t.skipped + " skipped");
    return parts.join(", ");
  }
  function predictLine(S, pack, c) {
    var log = c.prediction && S.predictLog && S.predictLog[c.prediction.before_version];
    if (!log) return "";
    var card = c.prediction, t = S.predictTally;
    var what = log.skipped ? "You skipped the prediction."
      : log.correct ? "Your prediction was right."
      : "Not this time. The answer was: " + card.choices[card.answer];
    return '<p class="cmp-predict' + (log.correct ? " is-right" : "") + '" role="status">' + esc(what) +
      ' <span class="tally">Tally: ' + tallyText(t) + "</span></p>";
  }

  // ---------- render ----------
  var wasOpen = false, opener = null, built = null, hover = null;

  function cardTarget() { return hover || (built && built.sel) || null; }
  function paintCard(S, pack) {
    if (!built) return;
    var root = document.getElementById("compare-root"), card = root.querySelector(".cmp-card");
    if (card) PB.setHtml(card, cardHtml(S, pack, built.d, built.ex, cardTarget()));
  }

  function render(S, pack) {
    var root = document.getElementById("compare-root");
    var c = S.compare;
    if (!c) {
      if (wasOpen) {
        root.innerHTML = "";
        built = null; hover = null;
        var back = opener && document.querySelector('[data-fkey="' + opener + '"]');
        if (back) back.focus();
      }
      wasOpen = false;
      return;
    }
    var d = PB.diff.blockDiff(pack, c.base, c.other), ex = PB.diff.explain(pack, c.base, c.other);
    if (!d) { S.compare = null; root.innerHTML = ""; wasOpen = false; return; }
    var sel = c.sel || null;
    var key = [pack.id, d.from, d.to, c.base, sel ? sel.side + ":" + sel.block : "", S.unlocked.join(","), S.n].join("|");
    if (wasOpen && built && built.key === key) return;
    var first = !wasOpen;
    if (first) opener = c.opener || null;
    var prevScroll = {};
    root.querySelectorAll("[data-scroll]").forEach(function (el) { prevScroll[el.getAttribute("data-scroll")] = el.scrollTop; });
    var active = document.activeElement, fkey = active && root.contains(active) ? active.getAttribute("data-fkey") : null;

    var L = pack.versions[d.fromIndex], R = pack.versions[d.toIndex];
    var others = S.unlocked.slice().sort(function (x, y) { return x - y; }).map(function (i) { return pack.versions[i].id; })
      .filter(function (id) { return id !== c.base; });
    var picker = '<div class="cmp-picker" role="group" aria-label="Compare ' + esc(c.base) + ' with">' +
      '<span class="cmp-picker-k">Compare <span class="vchip">' + esc(c.base) + "</span> with</span>" +
      others.map(function (id) {
        var on = id === c.other;
        return '<button type="button" class="cmp-pick" data-action="compare-pick" data-v="' + esc(id) + '" data-fkey="cmp-pick-' + esc(id) + '" aria-pressed="' + on + '">' + esc(id) + "</button>";
      }).join("") + "</div>";

    root.innerHTML =
      '<div class="scrim compare-scrim" data-action="close-compare"></div>' +
      '<div class="compare" role="dialog" aria-modal="true" aria-labelledby="cmp-title">' +
        '<div class="cmp-head"><span class="tag-pill prompt">COMPARE</span>' +
          '<h2 id="cmp-title">' + esc(d.from) + " \u2192 " + esc(d.to) + "</h2>" +
          '<span class="count">' + (d.adjacent ? "one step" : (d.toIndex - d.fromIndex) + " steps") + "</span>" +
          '<button type="button" class="icon-btn" data-action="close-compare" data-fkey="cmp-close" aria-label="Close">' + PB.drawer.icons.x + "</button></div>" +
        picker + predictLine(S, pack, c) +
        '<div class="cmp-panes" data-scroll="panes">' +
          '<section class="cmp-pane is-old" aria-label="' + esc(d.from) + ', before">' +
            '<p class="cmp-pane-head"><span class="vchip is-old">' + esc(d.from) + "</span>" + esc(L.title) + "</p>" +
            '<div class="cmp-scroll" data-scroll="old">' + paneHtml(d, "old", sel) + "</div></section>" +
          '<section class="cmp-pane is-new" aria-label="' + esc(d.to) + ', after">' +
            '<p class="cmp-pane-head"><span class="vchip">' + esc(d.to) + "</span>" + esc(R.title) + "</p>" +
            '<div class="cmp-scroll" data-scroll="new">' + paneHtml(d, "new", sel) + harnessHtml(ex) + "</div></section>" +
        "</div>" +
        '<div class="cmp-card" aria-live="polite"></div>' +
      "</div>";
    built = { key: key, d: d, ex: ex, sel: sel };
    paintCard(S, pack);
    root.querySelectorAll("[data-scroll]").forEach(function (el) { var k = el.getAttribute("data-scroll"); if (prevScroll[k]) el.scrollTop = prevScroll[k]; });
    wasOpen = true;
    // A selection brings its first counterpart on the other side into view.
    var link = sel && root.querySelector(".cblk.is-link");
    if (link && link.scrollIntoView) link.scrollIntoView({ block: "nearest" });
    var f =(fkey && root.querySelector('[data-fkey="' + fkey + '"]')) || (first ? root.querySelector('[data-fkey="cmp-close"]') : null);
    if (f) f.focus();
  }

  // Hover previews a block in the card without pinning it; leaving the panes restores the pinned one.
  document.addEventListener("mouseover", function (e) {
    if (!built) return;
    var el = e.target.closest && e.target.closest("#compare-root .cblk");
    var next = el ? { side: el.getAttribute("data-side"), block: el.getAttribute("data-block") } : null;
    if (!el && !(e.target.closest && e.target.closest("#compare-root .cmp-panes"))) next = null;
    var same = (next && hover && next.side === hover.side && next.block === hover.block) || (!next && !hover);
    if (same) return;
    hover = next;
    var cur = PB.current();
    paintCard(cur.S, cur.pack);
  });

  // ---------- predict ----------
  var pWasOpen = false, pOpener = null;
  function cardFor(pack, vid) {
    return (pack.predict_cards || []).filter(function (c) { return c.before_version === vid; })[0] || null;
  }

  function renderPredict(S, pack) {
    var root = document.getElementById("predict-root");
    var p = S.predict;
    if (!p) {
      if (pWasOpen) {
        root.innerHTML = "";
        var back = pOpener && document.querySelector('[data-fkey="' + pOpener + '"]');
        if (back && !S.compare) back.focus();
      }
      pWasOpen = false;
      return;
    }
    if (pWasOpen) return;
    var card = cardFor(pack, p.version), t = S.predictTally;
    pOpener = p.opener || null;
    pWasOpen = true;
    root.innerHTML =
      '<div class="scrim dialog-scrim" data-action="predict-cancel"></div>' +
      '<div class="dialog predict" role="dialog" aria-modal="true" aria-labelledby="pr-title" aria-describedby="pr-q">' +
        '<div class="pr-head"><p class="pr-eyebrow" id="pr-title">Predict <span class="sr-only">before applying </span><span class="vchip">' + esc(p.version) + "</span></p>" +
          (t.answered || t.skipped ? '<span class="tally">' + tallyText(t) + "</span>" : "") +
          '<button type="button" class="icon-btn" data-action="predict-cancel" data-fkey="pr-close" aria-label="Close without applying">' + PB.drawer.icons.x + "</button></div>" +
        '<p class="pr-q" id="pr-q">' + esc(card.question) + "</p>" +
        '<div class="pr-choices">' + card.choices.map(function (ch, i) {
          return '<button type="button" class="pr-choice" data-action="predict-choose" data-choice="' + i + '" data-fkey="pr-c' + i + '"><span class="pr-letter" aria-hidden="true">' + "ABC".charAt(i) + "</span>" + esc(ch) + "</button>";
        }).join("") + "</div>" +
        '<div class="row"><button type="button" class="btn btn-ghost" data-action="predict-skip" data-fkey="pr-skip">Skip and apply</button></div>' +
      "</div>";
    root.querySelector('[data-fkey="pr-c0"]').focus();
  }

  PB.compare = { render: render, renderPredict: renderPredict, cardFor: cardFor, hoverReset: function () { hover = null; } };
})();
