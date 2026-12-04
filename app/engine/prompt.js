/* Prompt tab: version header with stepper, Apply next fix / Revert, the version's harness changes (listed;
   the expandable diff panels come with the diff engine), and the prompt panel. The panel shows the
   version's text with computed line counts; clicking it opens the full prompt in a modal.
   The side-by-side diff with numbered changes replaces the panel body in the next build. */
(function () {
  "use strict";
  var PB = (window.PB = window.PB || {});
  var esc = function (s) { return PB.esc(s); };

  function deltaHtml(removed, added) {
    return '<span class="delta">' + (removed ? '<span class="m">-' + removed + "</span> " : "") + '<span class="p">+' + added + "</span></span>";
  }

  function render(S, pack) {
    var root = document.getElementById("view-prompt");
    var vi = S.viewedVersion, v = pack.versions[vi], prev = pack.versions[vi - 1];
    var last = pack.versions.length - 1;
    var I = PB.drawer.icons;
    var working = pack.versions[S.workingVersion];

    var head =
      '<div class="p-head">' +
        '<div class="v-stepper">' +
          '<button type="button" class="icon-btn" data-action="view-prev" data-fkey="view-prev" aria-label="Previous version"' + (vi <= 0 ? " disabled" : "") + ">" + I.l + "</button>" +
          '<span class="v-big" aria-live="polite">' + esc(v.id) + "</span>" +
          '<button type="button" class="icon-btn" data-action="view-next" data-fkey="view-next" aria-label="Next version"' + (vi >= last ? " disabled" : "") + ">" + I.r + "</button>" +
        "</div>" +
        '<div class="v-title"><h1>' + esc(v.title) + '</h1><p class="sub">' + esc(v.subtitle) + "</p>" +
          (v.note ? '<p class="note">' + esc(v.note) + "</p>" : "") + "</div>" +
        '<div class="p-path">' + esc(v.file) + "</div>" +
      "</div>";

    var hint = vi === S.workingVersion
      ? '<span class="hint">Working version <span class="vchip">' + esc(working.id) + "</span></span>"
      : '<span class="hint">Viewing ' + esc(v.id) + '. Your working version is <span class="vchip">' + esc(working.id) + "</span></span>";
    var canRevert = S.workingVersion > 0 && !S.run, canApply = S.workingVersion < last && !S.run;
    var busy = S.run ? ' title="Wait for the run to finish"' : "";
    var actions =
      '<div class="p-actions">' + hint +
        '<button type="button" class="btn btn-secondary" data-action="revert" data-fkey="revert"' + (canRevert ? "" : ' aria-disabled="true"') + busy + ">Revert</button>" +
        '<button type="button" class="btn btn-primary" data-action="apply" data-fkey="apply"' + (canApply ? ' title="Apply next fix (a)"' : ' aria-disabled="true"') + busy + ">Apply next fix \u2192</button>" +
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
    var panelHead = vi === 0
      ? '<span class="what">' + esc(v.id) + ' (baseline)</span><span class="zoom">\u00b7 click to zoom</span><span class="count">' + v.line_count + " lines</span>"
      : '<span class="what">Diff ' + esc(prev.id) + " \u2192 " + esc(v.id) + '</span><span class="zoom">\u00b7 click to read ' + esc(v.id) + '</span><span class="count">' +
        v.line_count + " lines \u00b7 " + esc(prev.id) + " had " + prev.line_count + "</span>";
    var stub = vi === 0 ? "" :
      '<p class="pp-stub">The side-by-side diff of ' + esc(prev.id) + " and " + esc(v.id) + " with numbered changes arrives with the next build. Below is the full " + esc(v.id) + " prompt.</p>";
    var PREVIEW = 24;
    var preview = lines.slice(0, PREVIEW).join("\n");
    var panel =
      '<div role="button" tabindex="0" class="card prompt-panel" data-action="open-prompt" data-fkey="prompt-panel" aria-label="Open the full ' + esc(v.id) + ' prompt, ' + v.line_count + ' lines">' +
        '<div class="pp-head"><span class="tag-pill prompt">PROMPT</span>' + panelHead + "</div>" + stub +
        '<div class="pp-body"><pre class="pp-text">' + esc(preview) + "</pre>" +
        (lines.length > PREVIEW ? '<div class="pp-fade"><span>Read all ' + v.line_count + " lines</span></div>" : "") + "</div>" +
      "</div>";

    root.innerHTML = head + actions + harness + panel;
  }

  var modalWasOpen = false, modalOpener = null;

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
    if (modalWasOpen) return;
    var v = pack.versions[PB.packs.versionIndex(pack, m.version)];
    var title = v.index === 0 ? v.id + " - the " + v.title : v.id + " - " + v.title;
    modalOpener = m.opener || null;
    modalWasOpen = true;
    root.innerHTML =
      '<div class="scrim modal-scrim" data-action="close-modal"></div>' +
      '<div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">' +
        '<div class="modal-head"><span class="tag-pill prompt">PROMPT</span><h2 id="modal-title">' + esc(title) + '</h2><span class="count">' + v.line_count + " lines \u00b7 " + esc(v.file) + "</span>" +
        '<button type="button" class="icon-btn" data-action="close-modal" data-fkey="modal-close" aria-label="Close">' + PB.drawer.icons.x + "</button></div>" +
        '<div class="modal-body" tabindex="0"><pre>' + v.prompt.split("\n").map(function (l) { return '<span class="ln">' + (esc(l) || " ") + "</span>"; }).join("") + "</pre></div>" +
      "</div>";
    root.querySelector('[data-fkey="modal-close"]').focus();
  }

  PB.prompt = { render: render, renderModal: renderModal };
})();
