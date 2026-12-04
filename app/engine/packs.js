/* Pack loader: lists the packs from window.PLAYBOOK_PACKS, validates each against the generated schema,
   writes a pack's theme tokens to <style id="pack-theme">, and answers small questions about pack data.
   Generic: nothing in this file names a pack. */
(function () {
  "use strict";
  var PB = (window.PB = window.PB || {});

  PB.esc = function (s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  };

  // Replaces an element's markup only when it changed. Render runs on every trial of a run (about every
  // 200 ms); rewriting identical markup would swap a button out between mousedown and mouseup, so the
  // click would never land.
  PB.setHtml = function (el, html) {
    if (!el || el.__pbHtml === html) return false;
    el.innerHTML = html;
    el.__pbHtml = html;
    return true;
  };

  var validated = {};

  function all() {
    var idx = window.PLAYBOOK_PACKS || { order: [] };
    return (idx.order || []).filter(function (id) { return idx[id] && typeof idx[id] === "object"; });
  }

  function get(id) { return (window.PLAYBOOK_PACKS || {})[id] || null; }

  function validate(pack) {
    if (validated[pack.id]) return validated[pack.id];
    var res = { valid: true, errors: [] };
    if (window.PBValidate && window.PLAYBOOK_SCHEMA) res = window.PBValidate(window.PLAYBOOK_SCHEMA, pack, { maxErrors: 10 });
    if (!res.valid) console.error("Pack '" + pack.id + "' failed schema validation:", res.errors);
    validated[pack.id] = res;
    return res;
  }

  function tokenBlock(tokens) {
    return Object.keys(tokens).map(function (k) { return "--" + k + ":" + tokens[k] + ";"; }).join("");
  }

  // Same three-block shape as styles.css, so system dark mode, an explicit choice and the toggle all work.
  function applyTheme(pack) {
    var el = document.getElementById("pack-theme");
    if (!el) return;
    var light = tokenBlock(pack.theme.light), dark = tokenBlock(pack.theme.dark);
    el.textContent =
      ":root{" + light + "}\n" +
      "@media (prefers-color-scheme: dark){:root:not([data-theme=\"light\"]){" + dark + "color-scheme:dark;}}\n" +
      ":root[data-theme=\"dark\"]{" + dark + "color-scheme:dark;}\n";
  }

  function trainingTests(pack) { return pack.tests.filter(function (t) { return !t.held_out; }); }

  function versionIndex(pack, vid) {
    for (var i = 0; i < pack.versions.length; i++) if (pack.versions[i].id === vid) return i;
    return -1;
  }

  function hasTrials(pack, vid) {
    var row = pack.trials && pack.trials[vid];
    if (!row) return false;
    return trainingTests(pack).every(function (t) { return (row[String(t.id)] || []).length > 0; });
  }

  function anyTrials(pack) {
    return pack.versions.some(function (v) { return hasTrials(pack, v.id); });
  }

  // The most trials every recorded cell has (the n input's maximum). Falls back to n_default.
  function maxTrials(pack) {
    var min = Infinity;
    Object.keys(pack.trials || {}).forEach(function (vid) {
      var row = pack.trials[vid];
      Object.keys(row).forEach(function (tid) { min = Math.min(min, row[tid].length); });
    });
    return min === Infinity ? pack.n_default : min;
  }

  function badge(pack) { return pack.provenance && pack.provenance.badge; }

  PB.packs = {
    all: all, get: get, validate: validate, applyTheme: applyTheme, trainingTests: trainingTests,
    versionIndex: versionIndex, hasTrials: hasTrials, anyTrials: anyTrials, maxTrials: maxTrials, badge: badge,
  };
})();
