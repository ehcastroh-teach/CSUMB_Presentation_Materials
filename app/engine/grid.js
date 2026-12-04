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
      // Live counter: passed so far over n, starting at 0/n as soon as the cell's first trial is in flight.
      var p1 = part.filter(function (t) { return t && t.passed; }).length;
      return { state: "running", trials: part, flight: flight, passed: p1, n: n, test: test };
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

  function scoreHtml(m) {
    return '<span class="score"><b>' + m.passed + "</b><small>/" + m.n + "</small></span>";
  }

  function cellHtml(m) {
    if (m.state === "future") return "";
    if (m.state === "queued") return '<span class="dash" aria-hidden="true">\u2013</span>';
    return scoreHtml(m) + stripHtml(m);
  }

  function ariaFor(vid, m) {
    var base = vid + " test " + m.test.id + " " + m.test.name;
    if (m.state === "done") return base + ", " + m.passed + " of " + m.n + " passed";
    if (m.state === "running") return base + ", running, " + m.passed + " passed of " + m.trials.length + " done, " + m.n + " trials";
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
      html.push('<div class="gl" role="rowheader" data-vlabel="' + esc(v.id) + '"></div>');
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
    pack.versions.forEach(function (v, vi) {
      // The version bubble: a button that opens compare once the version is unlocked and another unlocked
      // version exists to compare it with; a plain label otherwise (locked rows say nothing more).
      var on = !!(S.rows[v.id] && S.rows[v.id].complete) || v.id === working || (S.run && S.run.version === v.id);
      var live = S.unlocked.indexOf(vi) >= 0 && S.unlocked.length > 1 && !S.run;
      var lsig = (on ? "on" : "") + "|" + (live ? "btn" : "");
      var host = built.labels[v.id];
      if (host.dataset.sig !== lsig) {
        host.innerHTML = live
          ? '<button type="button" class="gl-pill is-btn' + (on ? " is-on" : "") + '" data-action="open-compare" data-v="' + esc(v.id) + '" data-fkey="glv-' + esc(v.id) +
            '" aria-label="Compare ' + esc(v.id) + ' with another version" title="Compare ' + esc(v.id) + '">' + esc(v.id) + "</button>"
          : '<span class="gl-pill' + (on ? " is-on" : "") + '">' + esc(v.id) + "</span>";
        host.dataset.sig = lsig;
      }
      tests.forEach(function (t, ti) {
        var slot = built.cells[v.id][ti];
        var m = cellModel(S, pack, v.id, ti);
        var selected = S.drawer && S.drawer.version === v.id && S.drawer.test === t.id;
        var cls = "cell is-" + m.state + (m.state === "done" ? " " + scoreClass(m.passed, m.n) : "") + (selected ? " is-selected" : "");
        var sig = cls + "|" + cellHtml(m);
        if (slot.dataset.sig === sig) return;
        var wasRunning = slot.dataset.state === "running" || slot.dataset.state === "queued";
        var el = slot.firstElementChild;
        if (m.state === "running" && slot.dataset.state === "running" && el) {
          // Running to running: keep the cell and its counter node, patch the numbers and the strip.
          el.className = cls;
          el.setAttribute("aria-label", ariaFor(v.id, m));
          el.querySelector(".score b").textContent = String(m.passed);
          el.querySelector(".score small").textContent = "/" + m.n;
          el.querySelector(".strip").outerHTML = stripHtml(m);
          slot.dataset.sig = sig;
          return;
        }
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

  /* Header. Its skeleton is built once per pack, and the action buttons once per mode (idle or running).
     Between those rebuilds only text and attributes are patched, so no button is ever replaced while a
     run ticks; a node swapped between mousedown and mouseup would swallow the click (Cancel did). */
  function buildHead(el, pack) {
    var prov = pack.provenance;
    el.innerHTML = '<div class="view-head">' +
      '<div class="view-title"><h1>' + esc(pack.labels.set_title) + '</h1><span class="vchip" title="working version"></span>' +
      '<span class="meta"></span>' +
      '<span class="prov-wrap"><button type="button" class="prov-chip" data-action="toggle-prov" data-fkey="prov" aria-expanded="false" title="' + esc(prov.note) + '">' + ICON_INFO + esc(prov.badge) + "</button>" +
      '<span class="prov-pop"></span></span>' +
      "</div>" +
      '<div class="actions"></div></div>';
    el.dataset.mode = "";
  }

  function actionsHtml(mode) {
    if (mode === "running") {
      return '<button type="button" class="btn btn-secondary" data-action="cancel-run" data-fkey="cancel">Cancel</button>' +
        '<button type="button" class="btn btn-primary is-soft" aria-disabled="true" data-fkey="run"><span class="spinner" aria-hidden="true"></span><span class="run-label"></span></button>';
    }
    return '<button type="button" class="btn btn-primary" data-fkey="run"><span class="run-label"></span></button>' +
      '<span class="sr-only" id="run-why">Recorded results for this version are not loaded yet</span>';
  }

  function setAttr(el, name, value) {
    if (value === null) { if (el.hasAttribute(name)) el.removeAttribute(name); }
    else if (el.getAttribute(name) !== value) el.setAttribute(name, value);
  }
  function setText(el, text) { if (el.textContent !== text) el.textContent = text; }

  function patchHead(el, S, pack) {
    var v = pack.versions[S.workingVersion];
    var tests = PB.packs.trainingTests(pack);
    setText(el.querySelector(".vchip"), v.id);
    setText(el.querySelector(".meta"), tests.length + " tests \u00b7 n=" + S.n + " \u00b7 " + pack.model_label);
    setAttr(el.querySelector(".prov-chip"), "aria-expanded", S.provOpen ? "true" : "false");
    PB.setHtml(el.querySelector(".prov-pop"), S.provOpen ? provPopover(pack) : "");

    var mode = S.run ? "running" : "idle";
    var actions = el.querySelector(".actions");
    if (el.dataset.mode !== mode) { actions.innerHTML = actionsHtml(mode); el.dataset.mode = mode; }
    var btn = actions.querySelector('[data-fkey="run"]'), label = btn.querySelector(".run-label");
    if (mode === "running") { setText(label, "Running " + S.run.version + "..."); return; }

    var row = S.rows[v.id];
    var done = !!(row && row.complete), recorded = PB.packs.hasTrials(pack, v.id);
    btn.classList.toggle("is-soft", done);
    btn.classList.toggle("is-next", PB.journey.nextTarget(S, pack) === "run");
    setAttr(btn, "data-action", done || !recorded ? null : "run");
    setAttr(btn, "aria-disabled", done || !recorded ? "true" : null);
    setAttr(btn, "title", done ? null : recorded ? "Run evals (r)" : "Recorded results for this version are not loaded yet");
    setAttr(btn, "aria-describedby", !done && !recorded ? "run-why" : null);
    setText(label, done ? v.id + " done" : "\u25b8 Run evals on " + v.id);
    actions.querySelector("#run-why").hidden = done || recorded;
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
      "<h2>Recorded results for this scenario are not loaded yet</h2>" +
      "<p>" + esc(pack.provenance.note) + "</p>" +
      "<p>Meanwhile, you can read the starting prompt in the Prompt tab." +
      (other ? " Or replay the " + esc(other.name) + " journey, which runs end to end." : "") + "</p>" +
      '<div class="row"><button type="button" class="btn btn-primary" data-action="tab" data-tab="prompt" data-fkey="empty-prompt">Read the prompt</button>' +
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
      buildHead(document.getElementById("evals-head"), pack);
    }
    patchHead(document.getElementById("evals-head"), S, pack);
    PB.setHtml(document.getElementById("evals-ticket"), ticketHtml(S, pack));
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

  // DOM read-back for tests: scores row by row (null for cells that are not done; running counters excluded).
  function readScores() {
    var out = [];
    document.querySelectorAll("#evals-grid .cell-slot").forEach(function (slot) {
      var b = slot.dataset.state === "done" ? slot.querySelector(".score b") : null;
      out.push(b ? Number(b.textContent) : null);
    });
    return out;
  }

  PB.grid = { render: render, cellModel: cellModel, scoreClass: scoreClass, readScores: readScores, reset: function () {
    // Drop the previous pack's grid outright: the next pack lands on Start, so the Evals view is not rebuilt
    // until it is opened, and stale cells (and test names) must not linger in the hidden view meanwhile.
    built = null;
    var r = document.getElementById("view-evals");
    if (r) { r.dataset.built = ""; r.innerHTML = ""; }
  } };
})();
