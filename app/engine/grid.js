/* Evals tab: header (title, version chip, meta, provenance chip, run controls), the pack's ticket card when
   it has one, the score grid (tests x versions) and the provenance footer. The grid is built once per pack
   and n, then patched cell by cell so the running animation never rebuilds the whole table. */
(function () {
  "use strict";
  var PB = (window.PB = window.PB || {});
  var esc = function (s) { return PB.esc(s); };

  var ICON_INFO = '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M8 7v4.2M8 4.6v.1" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';

  function scoreClass(passed, n) {
    if (passed === n) return "s-pass";
    if (passed <= n / 6 + 1e-9) return "s-fail";
    return "s-partial";
  }

  // State of one cell, derived from app state. Scores are never stored: always counted over the first n.
  function cellModel(S, pack, vid, ti) {
    var tests = PB.packs.trainingTests(pack), test = tests[ti], n = S.n;
    var row = S.rows[vid];
    if (row && row.complete) {
      var trials = row.trials[ti].slice(0, n);
      var passed = trials.filter(function (t) { return t.passed; }).length;
      return { state: "done", trials: trials, passed: passed, n: n, test: test };
    }
    if (S.run && S.run.version === vid) {
      var part = S.run.partial[ti];
      if (part.length >= n) {
        var p2 = part.filter(function (t) { return t.passed; }).length;
        return { state: "done", trials: part.slice(0, n), passed: p2, n: n, test: test, live: true };
      }
      var flight = S.run.inflight && S.run.inflight.test === ti ? S.run.inflight.trial : -1;
      if (part.length === 0 && flight < 0) return { state: "queued", n: n, test: test };
      return { state: "running", trials: part, flight: flight, n: n, test: test };
    }
    return { state: "future", n: n, test: test };
  }

  function stripHtml(m) {
    var out = [];
    for (var k = 0; k < m.n; k++) {
      var t = m.trials && m.trials[k];
      if (t) out.push('<span class="' + (t.passed ? "t-pass" : "t-fail") + '">' + (t.passed ? "\u2713" : "\u00d7") + "</span>");
      else if (k === m.flight) out.push('<span class="t-flight">\u2022</span>');
      else out.push('<span class="t-wait"> </span>');
    }
    return '<span class="strip" aria-hidden="true">' + out.join("") + "</span>";
  }

  function cellHtml(m) {
    if (m.state === "future") return "";
    if (m.state === "queued") return '<span class="dash" aria-hidden="true">\u2013</span>';
    if (m.state === "running") return stripHtml(m);
    return '<span class="score"><b>' + m.passed + "</b><small>/" + m.n + "</small></span>" + stripHtml(m);
  }

  function ariaFor(vid, m) {
    var base = vid + " test " + m.test.id + " " + m.test.name;
    if (m.state === "done") return base + ", " + m.passed + " of " + m.n + " passed";
    if (m.state === "running") return base + ", running, " + m.trials.length + " of " + m.n + " trials done";
    if (m.state === "queued") return base + ", queued";
    return base + ", not run";
  }

  var built = null; // { key, cells: {vid: [el...]}, labels: {vid: el} }

  function buildGrid(container, S, pack) {
    var tests = PB.packs.trainingTests(pack);
    var html = ['<div class="grid" role="grid" aria-label="' + esc(pack.labels.set_title) + ' scores" style="--cols:' + tests.length + '">'];
    html.push('<div class="gh" role="columnheader"><span class="sr-only">version</span></div>');
    tests.forEach(function (t) {
      html.push('<div class="gh" role="columnheader"><div class="gh-num">test ' + esc(t.id) + '</div><div class="gh-name" title="' + esc(t.name) + '">' + esc(t.name) + "</div></div>");
    });
    pack.versions.forEach(function (v) {
      html.push('<div class="gl" role="rowheader"><span class="gl-pill" data-vlabel="' + esc(v.id) + '">' + esc(v.id) + "</span></div>");
      tests.forEach(function (t, ti) {
        html.push('<div class="cell-slot" role="gridcell" data-v="' + esc(v.id) + '" data-t="' + ti + '"></div>');
      });
    });
    html.push("</div>");
    container.innerHTML = html.join("");
    built = { key: pack.id, cells: {}, labels: {} };
    container.querySelectorAll(".cell-slot").forEach(function (slot) {
      (built.cells[slot.dataset.v] = built.cells[slot.dataset.v] || [])[Number(slot.dataset.t)] = slot;
    });
    container.querySelectorAll("[data-vlabel]").forEach(function (el) { built.labels[el.dataset.vlabel] = el; });
  }

  function patchGrid(S, pack) {
    var tests = PB.packs.trainingTests(pack);
    var working = pack.versions[S.workingVersion].id;
    pack.versions.forEach(function (v) {
      var label = built.labels[v.id];
      var on = !!(S.rows[v.id] && S.rows[v.id].complete) || v.id === working || (S.run && S.run.version === v.id);
      label.classList.toggle("is-on", on);
      tests.forEach(function (t, ti) {
        var slot = built.cells[v.id][ti];
        var m = cellModel(S, pack, v.id, ti);
        var selected = S.drawer && S.drawer.version === v.id && S.drawer.test === t.id;
        var cls = "cell is-" + m.state + (m.state === "done" ? " " + scoreClass(m.passed, m.n) : "") + (selected ? " is-selected" : "");
        var sig = cls + "|" + cellHtml(m);
        if (slot.dataset.sig === sig) return;
        var wasRunning = slot.dataset.state === "running" || slot.dataset.state === "queued";
        var tag = m.state === "done" ? "button" : "div";
        var fkey = "cell-" + v.id + "-" + ti;
        slot.innerHTML = "<" + tag + ' class="' + cls + (m.state === "done" && wasRunning ? " fresh" : "") + '"' +
          (tag === "button" ? ' type="button" data-action="open-cell" data-v="' + esc(v.id) + '" data-test="' + esc(t.id) + '" data-fkey="' + fkey + '"' : "") +
          ' aria-label="' + esc(ariaFor(v.id, m)) + '">' + cellHtml(m) + "</" + tag + ">";
        slot.dataset.sig = sig;
        slot.dataset.state = m.state;
      });
    });
  }

  function headHtml(S, pack, app) {
    var v = pack.versions[S.workingVersion];
    var tests = PB.packs.trainingTests(pack);
    var row = S.rows[v.id];
    var btn;
    if (S.run) {
      btn = '<button type="button" class="btn btn-secondary" data-action="cancel-run" data-fkey="cancel">Cancel</button>' +
        '<button type="button" class="btn btn-primary is-soft" aria-disabled="true" data-fkey="run"><span class="spinner" aria-hidden="true"></span>Running ' + esc(S.run.version) + "...</button>";
    } else if (row && row.complete) {
      btn = '<button type="button" class="btn btn-primary is-soft" aria-disabled="true" data-fkey="run">' + esc(v.id) + " done</button>";
    } else if (!PB.packs.hasTrials(pack, v.id)) {
      btn = '<button type="button" class="btn btn-primary" aria-disabled="true" data-fkey="run" title="No recorded runs for this version yet" aria-describedby="run-why">\u25b8 Run evals on ' + esc(v.id) + "</button>" +
        '<span class="sr-only" id="run-why">No recorded runs for this version yet</span>';
    } else {
      btn = '<button type="button" class="btn btn-primary" data-action="run" data-fkey="run" title="Run evals (r)">\u25b8 Run evals on ' + esc(v.id) + "</button>";
    }
    var prov = pack.provenance;
    var pop = S.provOpen ? provPopover(pack) : "";
    return '<div class="view-head">' +
      '<div class="view-title"><h1>' + esc(pack.labels.set_title) + '</h1><span class="vchip" title="working version">' + esc(v.id) + "</span>" +
      '<span class="meta">' + tests.length + " tests \u00b7 n=" + S.n + " \u00b7 " + esc(pack.model_label) + "</span>" +
      '<span class="prov-wrap"><button type="button" class="prov-chip" data-action="toggle-prov" data-fkey="prov" aria-expanded="' + (S.provOpen ? "true" : "false") + '" title="' + esc(prov.note) + '">' + ICON_INFO + esc(prov.badge) + "</button>" + pop + "</span>" +
      "</div>" +
      '<div class="actions">' + btn + "</div></div>";
  }

  function provPopover(pack) {
    var p = pack.provenance;
    var rows = [];
    function add(k, v) { if (v !== null && v !== undefined && v !== "") rows.push("<dt>" + esc(k) + "</dt><dd>" + esc(v) + "</dd>"); }
    add("kind", p.kind);
    add("model", p.model_id);
    add("recorded", p.recorded_at);
    add("temperature", p.temperature);
    add("seed", p.seed);
    add("judge", p.judge_model_id);
    if (typeof p.judge_agreement === "number") add("judge agreement", Math.round(p.judge_agreement * 100) + "%");
    var kinds = {};
    pack.tests.forEach(function (t) { if (!t.held_out) kinds[t.grader.kind] = true; });
    add("graders", Object.keys(kinds).join(", "));
    return '<div class="popover" role="dialog" aria-label="About this data"><h2>' + esc(p.badge) + "</h2><p>" + esc(p.note) + "</p>" +
      "<dl>" + rows.join("") + "</dl>" +
      (p.details && p.details.length ? "<ul>" + p.details.map(function (d) { return "<li>" + esc(d) + "</li>"; }).join("") + "</ul>" : "") +
      "</div>";
  }

  function ticketHtml(S, pack) {
    var tk = pack.labels.ticket;
    if (!tk) return "";
    if (!S.ticketOpen) {
      return '<button type="button" class="ticket-chip" data-action="ticket-open" data-fkey="ticket"><span class="ticket-id">' + esc(tk.id) + "</span>" + esc(tk.title) + "</button>";
    }
    var paras = String(tk.body_md || "").split(/\n\s*\n/).map(function (p) {
      return "<p>" + esc(p).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>") + "</p>";
    }).join("");
    return '<section class="card ticket" aria-labelledby="ticket-title">' +
      '<div class="ticket-head"><span class="ticket-id">' + esc(tk.id) + '</span><span class="ticket-kind">your ticket</span>' +
      '<button type="button" class="btn btn-ghost" data-action="ticket-close" data-fkey="ticket">Hide</button></div>' +
      '<h2 id="ticket-title">' + esc(tk.title) + "</h2>" + paras + "</section>";
  }

  function emptyHtml(pack, app) {
    var other = PB.packs.all().map(PB.packs.get).filter(function (p) { return p && p.id !== pack.id && PB.packs.anyTrials(p); })[0];
    return '<div class="grid-empty"><div class="grid-empty-card" role="status">' +
      '<span class="eyebrow"><span class="rec-dot" aria-hidden="true"></span>' + esc(pack.provenance.badge) + "</span>" +
      "<h2>No recorded runs to replay yet</h2>" +
      "<p>" + esc(pack.provenance.note) + "</p>" +
      "<p>Meanwhile, you can read all " + pack.versions.length + " prompt versions and the fix each one makes in the Prompt tab." +
      (other ? " Or replay the " + esc(other.name) + " journey, which runs end to end." : "") + "</p>" +
      '<div class="row"><button type="button" class="btn btn-primary" data-action="tab" data-tab="prompt" data-fkey="empty-prompt">Read the prompts</button>' +
      (other ? '<button type="button" class="btn btn-secondary" data-action="switch-pack" data-pack="' + esc(other.id) + '" data-fkey="empty-switch">Open ' + esc(other.name) + "</button>" : "") +
      "</div></div></div>";
  }

  function render(S, pack, app) {
    var root = document.getElementById("view-evals");
    if (!root.dataset.built || root.dataset.pack !== pack.id) {
      root.innerHTML = '<div id="evals-head"></div><div id="evals-ticket"></div>' +
        '<div class="card grid-card"><div class="grid-scroll" id="evals-grid"></div><div id="evals-empty"></div></div>' +
        '<p class="foot-note" id="evals-foot"></p>';
      root.dataset.built = "1";
      root.dataset.pack = pack.id;
      buildGrid(document.getElementById("evals-grid"), S, pack);
    }
    document.getElementById("evals-head").innerHTML = headHtml(S, pack, app);
    document.getElementById("evals-ticket").innerHTML = ticketHtml(S, pack);
    document.getElementById("evals-ticket").hidden = !pack.labels.ticket;
    var empty = !PB.packs.anyTrials(pack);
    var emptyEl = document.getElementById("evals-empty");
    if (emptyEl.dataset.on !== String(empty)) { emptyEl.innerHTML = empty ? emptyHtml(pack, app) : ""; emptyEl.dataset.on = String(empty); }
    document.getElementById("evals-grid").setAttribute("aria-hidden", empty ? "true" : "false");
    patchGrid(S, pack);
    var foot = document.getElementById("evals-foot");
    foot.textContent = pack.provenance.note;
    foot.hidden = empty; // the empty-state card already says it
  }

  // DOM read-back for tests: scores row by row ("" for cells that are not done).
  function readScores() {
    var out = [];
    document.querySelectorAll("#evals-grid .cell-slot").forEach(function (slot) {
      var b = slot.querySelector(".score b");
      out.push(b ? Number(b.textContent) : null);
    });
    return out;
  }

  PB.grid = { render: render, cellModel: cellModel, scoreClass: scoreClass, readScores: readScores, reset: function () { built = null; var r = document.getElementById("view-evals"); if (r) r.dataset.built = ""; } };
})();
