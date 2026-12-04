/* Prompt tab: version header with stepper (clamped to the unlocked versions), the journey's primary button
   (Run evals, then Apply next fix) and Revert, the version's harness changes, and the prompt panel.
   The panel shows the version's numbered lines grouped into blocks (one per top-level tag, or the authored
   segments of the unstructured baseline). Hovering or selecting a block highlights it.
   - Read mode (the version's evals have not run): highlight and name only, never a failure.
   - Explore mode (after the run): the selected block's note card lists the tests it makes fail and why.
   The full-prompt modal renders the same blocks and note card. Generic: nothing here names a pack. */
(function () {
  "use strict";
  var PB = (window.PB = window.PB || {});
  var esc = function (s) { return PB.esc(s); };

  var PREVIEW = 24;

  function deltaHtml(removed, added) {
    return '<span class="delta">' + (removed ? '<span class="m">-' + removed + "</span> " : "") + '<span class="p">+' + added + "</span></span>";
  }

  // ---------- blocks, notes ----------
  function realBlocks(v) {
    var list = v.index === 0 ? v.segments : v.blocks;
    return list && list.length ? list : [];
  }
  function blockById(v, id) {
    var list = realBlocks(v);
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }
  function labelOf(b) { return b.label || b.tag || b.id; }
  function isExplore(S, v) { return !!S.ran[v.id]; }
  function notesFor(pack, vid, bid) {
    return (pack.annotations || []).filter(function (a) { return a.version === vid && a.block === bid; });
  }
  function testById(pack, id) {
    for (var i = 0; i < pack.tests.length; i++) if (pack.tests[i].id === id) return pack.tests[i];
    return null;
  }
  // Passed over the first n recorded trials, or null when nothing is recorded.
  function passed(pack, vid, tid, n) {
    var cell = pack.trials && pack.trials[vid] && pack.trials[vid][String(tid)];
    if (!cell || !cell.length) return null;
    return cell.slice(0, n).filter(function (t) { return t.passed; }).length;
  }
  // A test chip: "test 2" and the test's name, optionally with a score and a tone (fail, pass, aim).
  function testChip(pack, tid, tone, score) {
    var t = testById(pack, tid);
    return '<span class="test-chip is-' + tone + '"><b>test ' + esc(tid) + "</b>" + (t ? '<span class="tc-name">' + esc(t.name) + "</span>" : "") +
      (score ? '<span class="tc-score">' + esc(score) + "</span>" : "") + "</span>";
  }

  // Numbered lines with blocks wrapped around their ranges. `where` is "inline" or "modal" (it prefixes the
  // focus keys so the panel and the modal never share one). `limit` cuts the preview.
  function linesHtml(pack, S, v, where, selId, limit) {
    var lines = v.prompt.split("\n"), blocks = realBlocks(v), explore = isExplore(S, v);
    var max = Math.min(lines.length, limit || lines.length);
    var pre = where === "modal" ? "mblk-" : "blk-";
    var out = [], bi = 0, open = null;
    var line = function (i) { return '<span class="ln" data-n="' + (i + 1) + '">' + (esc(lines[i]) || " ") + "</span>"; };
    for (var i = 0; i < max; i++) {
      while (bi < blocks.length && blocks[bi].end < i + 1) bi++;
      var b = blocks[bi];
      if (!open && b && b.start === i + 1) {
        open = b;
        var sel = selId === b.id;
        var noted = explore && notesFor(pack, v.id, b.id).length > 0;
        out.push('<span class="blk' + (sel ? " is-sel" : "") + (noted ? " has-note" : "") + '" role="button" tabindex="0" data-action="blk" data-where="' + where +
          '" data-block="' + esc(b.id) + '" data-fkey="' + pre + esc(v.id) + "-" + esc(b.id) + '" aria-pressed="' + sel + '"' +
          ' aria-label="' + esc(labelOf(b)) + (b.end > b.start ? ", lines " + b.start + " to " + b.end : ", line " + b.start) + (noted ? ", has notes" : "") + '">' +
          '<span class="blk-tag" aria-hidden="true">' + esc(labelOf(b)) + "</span>");
      }
      out.push(line(i));
      if (open && (open.end === i + 1 || i === max - 1)) { out.push("</span>"); open = null; }
    }
    return out.join("");
  }

  // The note card for a selected block. Read mode names the block and says how to learn more; explore mode
  // lists each failing test with the authored reason, or an ok note when no failure traces back to it.
  function noteHtml(pack, S, v, selId) {
    var explore = isExplore(S, v), b = selId ? blockById(v, selId) : null;
    if (!b) {
      if (!realBlocks(v).length) return "";
      return '<div class="note-card is-empty"><p class="nc-eyebrow">Blocks</p>' +
        "<p>" + (explore
          ? "Select a block to see which tests it makes fail, and why. Marked blocks have notes."
          : "Hover or select a block to see its name. Run the evals on " + esc(v.id) + " to see what each block does to the tests.") + "</p></div>";
    }
    var head = '<p class="nc-eyebrow">' + (b.tag ? "&lt;" + esc(b.tag) + "&gt;" : "Block") + " \u00b7 " + (b.end > b.start ? "lines " + b.start + "\u2013" + b.end : "line " + b.start) + "</p>" +
      '<h3 class="nc-title">' + esc(labelOf(b)) + "</h3>";
    if (!explore) {
      return '<div class="note-card">' + head + '<p class="nc-hint">Run the evals on ' + esc(v.id) + " to see how this block affects the tests.</p></div>";
    }
    var notes = notesFor(pack, v.id, b.id);
    if (!notes.length) {
      return '<div class="note-card is-ok">' + head + '<p class="nc-ok"><span class="nc-ok-mark" aria-hidden="true">\u2713</span>No failing test in ' + esc(v.id) + " traces back to this block.</p></div>";
    }
    return '<div class="note-card is-fail">' + head + '<ul class="nc-list">' + notes.map(function (a) {
      var p = passed(pack, v.id, a.test, S.n);
      return "<li>" + testChip(pack, a.test, "fail", p === null ? "" : p + "/" + S.n) + '<span class="nc-reason">' + esc(a.reason) + "</span></li>";
    }).join("") + "</ul></div>";
  }

  // ---------- tab ----------
  function render(S, pack) {
    var root = document.getElementById("view-prompt");
    var vi = S.viewedVersion, v = pack.versions[vi], prev = pack.versions[vi - 1];
    var last = pack.versions.length - 1;
    var I = PB.drawer.icons;
    var working = pack.versions[S.workingVersion];
    var J = PB.journey, step = J.nextStep(S, pack), maxU = J.maxUnlocked(S);

    // Next is never disabled outright (a disabled button cannot explain itself): past the last unlocked
    // version it is aria-disabled with a neutral hint that does not say what comes next.
    var atEnd = vi >= maxU;
    var lockedWhy = vi >= last ? "This is the last version" : "Run the evals and apply the next fix to unlock the next version";
    var head =
      '<div class="p-head">' +
        '<div class="v-stepper">' +
          '<button type="button" class="icon-btn" data-action="view-prev" data-fkey="view-prev" aria-label="Previous version"' + (vi <= 0 ? ' aria-disabled="true"' : "") + ">" + I.l + "</button>" +
          '<span class="v-big" aria-live="polite">' + esc(v.id) + "</span>" +
          '<button type="button" class="icon-btn" data-action="view-next" data-fkey="view-next" aria-label="Next version"' +
            (atEnd ? ' aria-disabled="true" title="' + esc(lockedWhy) + '" aria-describedby="view-next-why"' : "") + ">" + I.r + "</button>" +
          '<span class="sr-only" id="view-next-why">' + esc(lockedWhy) + "</span>" +
        "</div>" +
        '<div class="v-title"><h1>' + esc(v.title) + '</h1><p class="sub">' + esc(v.subtitle) + "</p>" +
          (v.note ? '<p class="note">' + esc(v.note) + "</p>" : "") + "</div>" +
        '<div class="p-path">' + esc(v.file) + "</div>" +
      "</div>";

    var hint = vi === S.workingVersion
      ? '<span class="hint">Working version <span class="vchip">' + esc(working.id) + "</span>" +
        (step === "run" && J.canRun(S, pack) ? " \u00b7 next, run the evals" : "") + "</span>"
      : '<span class="hint">Viewing ' + esc(v.id) + '. Your working version is <span class="vchip">' + esc(working.id) + "</span></span>";
    var canRevert = S.workingVersion > 0 && !S.run;
    var busy = S.run ? ' title="Wait for the run to finish"' : "";
    var next = J.nextTarget(S, pack) === "apply" ? " is-next" : "";
    // The primary button follows the journey: until the working version has run it takes you to the Evals
    // tab (it never runs or switches by itself); after the run it applies the next fix; at the end it rests.
    var primary;
    if (step === "run") {
      primary = '<button type="button" class="btn btn-primary" data-action="tab" data-tab="evals" data-fkey="apply"' +
        (S.run ? ' aria-disabled="true"' + busy : ' title="Go to the Evals tab and run ' + esc(working.id) + '"') + ">Run evals \u2192</button>";
    } else if (step === "apply") {
      primary = '<button type="button" class="btn btn-primary' + next + '" data-action="apply" data-fkey="apply"' +
        (S.run ? ' aria-disabled="true"' + busy : ' title="Apply next fix (a)"') + ">Apply next fix \u2192</button>";
    } else {
      primary = '<button type="button" class="btn btn-primary is-soft" aria-disabled="true" data-fkey="apply">All fixes applied</button>';
    }
    var actions =
      '<div class="p-actions">' + hint +
        '<button type="button" class="btn btn-secondary" data-action="revert" data-fkey="revert"' + (canRevert ? "" : ' aria-disabled="true"') + busy + ">Revert</button>" +
        primary +
      "</div>";

    var harness = "";
    if (v.harness_panels.length) {
      harness = '<div class="harness-list" aria-label="Harness changes in ' + esc(v.id) + '">' + v.harness_panels.map(function (p) {
        return '<div class="harness-row"><span class="tag-pill harness">HARNESS</span><span class="name">' + esc(p.name) + "</span>" +
          '<span class="desc">' + esc(p.description) + "</span>" +
          '<span class="file">' + esc(p.file) + "</span>" + deltaHtml(p.removed, p.added) + "</div>";
      }).join("") + "</div>";
    }

    var lines = v.prompt.split("\n");
    var sel = S.sel && S.sel.version === v.id ? S.sel.block : null;
    var explore = isExplore(S, v);
    var compareBtn = vi > 0
      ? '<button type="button" class="btn btn-ghost pp-btn" data-action="open-compare" data-v="' + esc(v.id) + '" data-with="' + esc(prev.id) + '" data-fkey="pp-compare">Compare ' + esc(prev.id) + " \u2192 " + esc(v.id) + "</button>"
      : "";
    var panelHead =
      '<div class="pp-head"><span class="tag-pill prompt">PROMPT</span>' +
        '<span class="what">' + esc(v.id) + (vi === 0 ? " (baseline)" : "") + "</span>" +
        '<span class="count">' + v.line_count + " lines" + (prev ? " \u00b7 " + esc(prev.id) + " had " + prev.line_count : "") + "</span>" +
        '<span class="pp-tools">' + compareBtn +
          '<button type="button" class="btn btn-ghost pp-btn" data-action="open-prompt" data-fkey="prompt-panel" aria-label="Read all ' + v.line_count + " lines of " + esc(v.id) + '">Read all</button></span>' +
      "</div>";
    var more = lines.length > PREVIEW;
    var panel =
      '<section class="card prompt-panel" aria-label="' + esc(v.id) + ' prompt">' + panelHead +
        '<div class="pp-grid' + (realBlocks(v).length ? "" : " no-note") + '">' +
          '<div class="pp-body"><pre class="pp-text blocks ' + (explore ? "is-explore" : "is-read") + '">' + linesHtml(pack, S, v, "inline", sel, PREVIEW) + "</pre>" +
            (more ? '<div class="pp-fade"><button type="button" class="btn btn-secondary pp-more" data-action="open-prompt" data-fkey="prompt-more">Read all ' + v.line_count + " lines</button></div>" : "") +
          "</div>" +
          '<aside class="pp-note" aria-live="polite" aria-label="Block notes">' + noteHtml(pack, S, v, sel) + "</aside>" +
        "</div>" +
      "</section>";

    PB.setHtml(root, head + actions + harness + panel);
  }

  // ---------- full-prompt modal ----------
  // Built once per opening; selection changes only toggle the blocks and rewrite the note card, so the
  // scroll position and focus survive.
  var modalWasOpen = false, modalOpener = null;

  function syncModal(root, pack, S, v) {
    var sel = S.modal.sel || null;
    root.querySelectorAll(".blk").forEach(function (el) {
      var on = el.getAttribute("data-block") === sel;
      el.classList.toggle("is-sel", on);
      el.setAttribute("aria-pressed", on ? "true" : "false");
    });
    PB.setHtml(root.querySelector(".modal-note"), noteHtml(pack, S, v, sel));
  }

  function renderModal(S, pack) {
    var root = document.getElementById("modal-root");
    var m = S.modal;
    if (!m) {
      root.innerHTML = "";
      if (modalWasOpen && modalOpener) {
        var back = document.querySelector('[data-fkey="' + modalOpener + '"]');
        if (back) back.focus();
      }
      modalWasOpen = false;
      return;
    }
    var v = pack.versions[PB.packs.versionIndex(pack, m.version)];
    if (modalWasOpen) { syncModal(root, pack, S, v); return; }
    var title = v.index === 0 ? v.id + " - the " + v.title : v.id + " - " + v.title;
    modalOpener = m.opener || null;
    modalWasOpen = true;
    var explore = isExplore(S, v);
    root.innerHTML =
      '<div class="scrim modal-scrim" data-action="close-modal"></div>' +
      '<div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">' +
        '<div class="modal-head"><span class="tag-pill prompt">PROMPT</span><h2 id="modal-title">' + esc(title) + '</h2><span class="count">' + v.line_count + " lines \u00b7 " + esc(v.file) + "</span>" +
        '<button type="button" class="icon-btn" data-action="close-modal" data-fkey="modal-close" aria-label="Close">' + PB.drawer.icons.x + "</button></div>" +
        '<div class="modal-main' + (realBlocks(v).length ? "" : " no-note") + '">' +
          '<div class="modal-body" tabindex="0" aria-label="Prompt text"><pre class="blocks ' + (explore ? "is-explore" : "is-read") + '">' + linesHtml(pack, S, v, "modal", m.sel || null, 0) + "</pre></div>" +
          '<aside class="modal-note" aria-live="polite" aria-label="Block notes">' + noteHtml(pack, S, v, m.sel || null) + "</aside>" +
        "</div>" +
      "</div>";
    root.querySelector('[data-fkey="modal-close"]').focus();
  }

  PB.prompt = { render: render, renderModal: renderModal, testChip: testChip, passed: passed, linesHtml: linesHtml };
})();
