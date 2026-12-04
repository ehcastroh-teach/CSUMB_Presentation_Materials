/* Test drawer: opens from a done cell. Inputs (message, context JSON), one trial at a time (reply,
   reasoning, tool calls, full output), the grader's verdict and structured fields, the rubric, the truth
   line and the per-trial provenance. Labels come from the pack. */
(function () {
  "use strict";
  var PB = (window.PB = window.PB || {});
  var esc = function (s) { return PB.esc(s); };

  var ICON_X = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
  var ICON_L = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3.5L5.5 8l4.5 4.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var ICON_R = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3.5L10.5 8 6 12.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  function pretty(o) { return JSON.stringify(o, null, 2); }

  function fieldsLine(trial) {
    var parts = ['failure_mode: "' + trial.failure_mode + '"'];
    var ex = trial.extra || {};
    Object.keys(ex).forEach(function (k) {
      var v = ex[k];
      parts.push(k + ": " + (typeof v === "string" ? '"' + v + '"' : JSON.stringify(v)));
    });
    return parts.join(" \u00b7 ");
  }

  function provLine(pack, trial) {
    var rec = trial.recording;
    if (rec && rec.model_id) return "recorded " + rec.model_id + (rec.recorded_at ? " \u00b7 " + rec.recorded_at : "");
    if (pack.provenance.kind === "authored") return "authored \u00b7 " + pack.provenance.badge.toLowerCase();
    return "recorded";
  }

  var wasOpen = false;

  function render(S, pack) {
    var root = document.getElementById("drawer-root");
    var d = S.drawer;
    if (!d) { root.innerHTML = ""; root.dataset.sig = ""; wasOpen = false; return; }
    var tests = PB.packs.trainingTests(pack);
    var ti = tests.findIndex(function (t) { return t.id === d.test; });
    var test = tests[ti];
    var row = S.rows[d.version];
    if (!row || !test) { root.innerHTML = ""; return; }
    var n = S.n;
    var sig = [pack.id, d.version, d.test, d.trial, n].join("|");
    if (wasOpen && root.dataset.sig === sig && root.firstChild) return; // keep scroll and open disclosures
    root.dataset.sig = sig;
    var trial = row.trials[ti][d.trial];
    var kind = test.grader.kind;

    var disc = [];
    if (trial.reasoning) {
      disc.push('<details class="disc"><summary>reasoning</summary><pre class="box">' + esc(trial.reasoning) + "</pre></details>");
    }
    (trial.tool_calls || []).forEach(function (tc) {
      disc.push('<details class="disc"><summary>tool call \u00b7 ' + esc(tc.name) + "</summary>" +
        '<pre class="box">input  ' + esc(pretty(tc.input)) + "\n\nresult " + esc(pretty(tc.result)) + "</pre></details>");
    });
    if (trial.full_output && trial.full_output !== trial.reply) {
      disc.push('<details class="disc"><summary>full output</summary><pre class="box">' + esc(trial.full_output) + "</pre></details>");
    }

    var body =
      "<div><p class=\"d-label\">{{user_message}}</p><pre class=\"box\">" + esc(test.user_message) + "</pre></div>" +
      "<div><p class=\"d-label\">" + esc(pack.labels.context_label) + "</p><pre class=\"box\">" + esc(pretty(test.context)) + "</pre></div>" +
      "<div>" +
        '<div class="d-row"><p class="d-cap" id="reply-cap">Model reply</p>' +
          '<span class="stepper">' +
            '<button type="button" class="icon-btn" data-action="trial-prev" data-fkey="trial-prev" aria-label="Previous trial"' + (d.trial <= 0 ? " disabled" : "") + ">" + ICON_L + "</button>" +
            '<span class="pos" aria-live="polite">trial ' + (d.trial + 1) + " / " + n + "</span>" +
            '<button type="button" class="icon-btn" data-action="trial-next" data-fkey="trial-next" aria-label="Next trial"' + (d.trial >= n - 1 ? " disabled" : "") + ">" + ICON_R + "</button>" +
          "</span></div>" +
        '<div class="box reply" aria-labelledby="reply-cap">' + esc(trial.reply) + "</div>" +
        (disc.length ? '<div style="margin-top:8px">' + disc.join("") + "</div>" : "") +
      "</div>" +
      "<div>" +
        '<div class="d-row"><p class="d-cap">Grader</p><span class="kind-chip" title="grader kind">' + esc(kind) + "</span></div>" +
        '<div class="grader-line"><span class="pill ' + (trial.passed ? "pass" : "fail") + '">' + (trial.passed ? "PASS" : "FAIL") + "</span></div>" +
        '<p class="verdict">' + esc(trial.verdict) + "</p>" +
        '<p class="fields">' + esc(fieldsLine(trial)) + "</p>" +
      "</div>" +
      "<div>" +
        '<p class="d-cap" style="margin-bottom:6px">Rubric</p><p class="rubric">' + esc(test.rubric) + "</p>" +
        (test.truth ? '<p class="truth"><b>TRUTH</b>' + esc(typeof test.truth === "string" ? test.truth : JSON.stringify(test.truth)) + "</p>" : "") +
      "</div>" +
      '<div class="prov-line">' + esc(provLine(pack, trial)) + "</div>";

    var enter = !wasOpen;
    var oldBody = root.querySelector(".drawer-body");
    var prevScroll = oldBody ? oldBody.scrollTop : 0;
    wasOpen = true;
    root.innerHTML =
      '<div class="scrim" data-action="close-drawer"></div>' +
      '<aside class="drawer' + (enter ? " enter" : "") + '" role="dialog" aria-modal="true" aria-labelledby="drawer-title" id="drawer">' +
        '<div class="drawer-head"><span class="vchip">' + esc(d.version) + '</span><h2 id="drawer-title">test ' + esc(test.id) + " \u00b7 " + esc(test.name) + "</h2>" +
        '<button type="button" class="icon-btn" data-action="close-drawer" data-fkey="drawer-close" aria-label="Close">' + ICON_X + "</button></div>" +
        '<div class="drawer-body">' + body + "</div>" +
      "</aside>";
    if (enter) {
      var close = root.querySelector('[data-fkey="drawer-close"]');
      if (close) close.focus();
    } else {
      root.querySelector(".drawer-body").scrollTop = prevScroll;
    }
  }

  PB.drawer = { render: render, icons: { x: ICON_X, l: ICON_L, r: ICON_R } };
})();
