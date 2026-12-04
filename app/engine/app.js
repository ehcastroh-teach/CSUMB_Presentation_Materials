/* App shell: state, boot, the top bar (brand, pack switcher, tabs, n, mode pills, theme), event wiring,
   keyboard, theme and favicon, pack switching with confirm-and-full-reset. Generic over packs. */
(function () {
  "use strict";
  var PB = (window.PB = window.PB || {});
  var esc = function (s) { return PB.esc(s); };

  // ---------- storage (every access guarded; the page works without it) ----------
  var store = {
    get: function (k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { if (v == null) window.localStorage.removeItem(k); else window.localStorage.setItem(k, v); } catch (e) { /* storage blocked */ } },
  };
  var K_PACK = "pb.pack", K_THEME = "pb.theme";

  // ---------- state ----------
  var S = null, pack = null, provider = PB.run.CachedProvider, abortCtl = null;

  function freshState(p, themeChoice) {
    return {
      packId: p.id,
      tab: "evals",
      mode: "cached",
      n: Math.min(p.n_default, PB.packs.maxTrials(p)),
      workingVersion: 0,
      viewedVersion: 0,
      rows: {},
      run: null,
      heldOut: { unlocked: false, unlockedBy: null, runV0: false, rows: {} },
      drawer: null,
      modal: null,
      openHarnessPanel: null,
      predict: null,
      predictTally: { answered: 0, correct: 0, skipped: 0 },
      ticketOpen: true,
      themeChoice: themeChoice || null,
      tour: null,
      packMenuOpen: false,
      provOpen: false,
      switchTo: null,
    };
  }

  function anyRun() { return !!S.run || Object.keys(S.rows).some(function (k) { return S.rows[k] && S.rows[k].complete; }); }

  // ---------- theme ----------
  var mql = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;

  function themeAttr() {
    if (S.themeChoice) return S.themeChoice;
    var d = pack.theme["default"];
    return d === "light" || d === "dark" ? d : null;
  }
  function isDark() {
    var a = document.documentElement.getAttribute("data-theme");
    if (a) return a === "dark";
    return !!(mql && mql.matches);
  }
  function applyThemeAttr() {
    var a = themeAttr();
    if (a) document.documentElement.setAttribute("data-theme", a);
    else document.documentElement.removeAttribute("data-theme");
    updateFavicon();
  }
  function updateFavicon() {
    var link = document.getElementById("favicon");
    if (!link) return;
    var b = pack.brand, dark = isDark();
    var href = dark ? (b.mark_dark || b.mark_light) : (b.mark_light || b.mark_dark);
    if (!href) {
      var c = b.dot_color || "#888888";
      href = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><circle cx="16" cy="16" r="11" fill="' + c + '"/></svg>');
    }
    link.setAttribute("type", "image/svg+xml");
    link.setAttribute("href", href);
  }

  var ICON_MOON = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M15.5 12.6A6.5 6.5 0 0 1 7.4 4.5a6.5 6.5 0 1 0 8.1 8.1z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>';
  var ICON_SUN = '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="3.6" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M10 1.8v2.2M10 16v2.2M1.8 10h2.2M16 10h2.2M4.2 4.2l1.6 1.6M14.2 14.2l1.6 1.6M4.2 15.8l1.6-1.6M14.2 5.8l1.6-1.6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
  var ICON_CARET = '<svg class="caret" viewBox="0 0 10 10" aria-hidden="true"><path d="M2 3.5L5 6.5 8 3.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  // ---------- bar ----------
  function renderBrand() {
    var b = pack.brand, el = document.getElementById("brand");
    if (b.logo_dark || b.logo_light) {
      var vb = b.logo_viewbox || [360, 300], crop = b.wordmark_crop;
      var marks = (b.mark_dark ? '<img class="brand-mark only-dark" src="' + esc(b.mark_dark) + '" alt="" width="38" height="38">' : "") +
        (b.mark_light ? '<img class="brand-mark only-light" src="' + esc(b.mark_light) + '" alt="" width="38" height="38">' : "");
      var word = "";
      if (crop) {
        var style = "--vw:" + vb[0] + ";--cx:" + crop[0] + ";--cy:" + crop[1] + ";--cw:" + crop[2] + ";--ch:" + crop[3];
        word = (b.logo_dark ? '<span class="brand-word only-dark" style="' + style + '"><img src="' + esc(b.logo_dark) + '" alt="' + esc(b.wordmark_text) + '"></span>' : "") +
          (b.logo_light ? '<span class="brand-word only-light" style="' + style + '"><img src="' + esc(b.logo_light) + '" alt="' + esc(b.wordmark_text) + '"></span>' : "");
      }
      el.innerHTML = marks + word + '<span class="sr-only">' + esc(b.wordmark_text) + "</span>";
    } else {
      el.innerHTML = '<span class="brand-dot" style="background:' + esc(b.dot_color || "var(--accent)") + '" aria-hidden="true"></span><span class="brand-text">' + esc(b.wordmark_text) + "</span>";
    }
  }

  function renderPackSwitch() {
    var el = document.getElementById("pack-switch");
    var items = PB.packs.all().map(function (id) {
      var p = PB.packs.get(id);
      return '<li role="none"><button type="button" class="pack-item" role="menuitemradio" aria-checked="' + (id === pack.id) + '" data-action="choose-pack" data-pack="' + esc(id) + '" data-fkey="pack-' + esc(id) + '">' +
        '<span class="pack-item-name">' + esc(p.name) + '</span><span class="pack-item-badge">' + esc(PB.packs.badge(p)) + "</span>" +
        (p.labels.pack_blurb ? '<span class="pack-item-blurb">' + esc(p.labels.pack_blurb) + "</span>" : "") + "</button></li>";
    }).join("");
    el.innerHTML = '<button type="button" class="pack-btn" id="pack-btn" data-action="pack-menu" data-fkey="pack-btn" aria-haspopup="menu" aria-expanded="' + S.packMenuOpen + '" aria-label="Scenario: ' + esc(pack.name) + '. Switch scenario">' +
      '<span class="label-k">Scenario</span>' + esc(pack.name) + ICON_CARET + "</button>" +
      (S.packMenuOpen ? '<ul class="pack-menu" role="menu" aria-label="Scenarios">' + items + "</ul>" : "");
  }

  function tabDefs() {
    var defs = [{ id: "prompt", label: "Prompt", key: "1" }, { id: "evals", label: "Evals", key: "2" }];
    var ho = pack.heldout || { enabled: false };
    // The held-out view is not part of this build: the tab is shown disabled with the pack's tooltip.
    defs.push({ id: "heldout", label: "Held-out", disabled: true, why: ho.disabled_tooltip || "Held-out set is not available" });
    if (pack.data_tab && pack.data_tab.enabled) defs.push({ id: "data", label: "Data", disabled: true, why: "Not available yet" });
    return defs;
  }

  function renderTabs() {
    document.getElementById("tabs").innerHTML = tabDefs().map(function (t) {
      var sel = S.tab === t.id;
      return '<button type="button" class="tab" role="tab" id="tab-' + t.id + '" aria-selected="' + sel + '"' + (sel ? "" : ' tabindex="-1"') +
        (t.disabled ? ' aria-disabled="true" title="' + esc(t.why) + '" aria-describedby="why-' + t.id + '"' : ' data-action="tab" data-tab="' + t.id + '"' + (t.key ? ' title="' + t.label + " (" + t.key + ')"' : "")) +
        ' data-fkey="tab-' + t.id + '">' + esc(t.label) + "</button>" +
        (t.disabled ? '<span class="sr-only" id="why-' + t.id + '">' + esc(t.why) + "</span>" : "");
    }).join("");
  }

  function renderBarRight() {
    var el = document.getElementById("bar-right");
    var max = PB.packs.maxTrials(pack);
    if (el.dataset.pack !== pack.id) {
      el.dataset.pack = pack.id;
      el.innerHTML =
        '<label class="n-field" for="n-input" title="Trials per test. The replay data has ' + max + ' trials per test."><span class="n-label">n</span>' +
        '<input id="n-input" type="number" inputmode="numeric" min="1" max="' + max + '" step="1" value="' + S.n + '" aria-label="Trials per test"></label>' +
        '<span class="mode-pills" role="group" aria-label="Results mode">' +
        '<button type="button" class="mode-pill" aria-disabled="true" title="Replay only in this version" aria-describedby="why-live"><span class="live-dot" aria-hidden="true"></span>LIVE</button>' +
        '<span class="sr-only" id="why-live">Replay only in this version</span>' +
        '<button type="button" class="mode-pill is-active" aria-pressed="true" title="Replaying stored results">CACHED</button></span>';
    }
    var input = document.getElementById("n-input");
    if (document.activeElement !== input) input.value = S.n;
    input.disabled = !!S.run;
    document.getElementById("theme-slot").innerHTML =
      '<button type="button" class="icon-btn" data-action="theme" data-fkey="theme" aria-label="' + (isDark() ? "Switch to light theme" : "Switch to dark theme") + '" title="' + (isDark() ? "Light theme" : "Dark theme") + '">' + (isDark() ? ICON_SUN : ICON_MOON) + "</button>";
  }

  // ---------- dialogs ----------
  function renderDialog() {
    var root = document.getElementById("dialog-root");
    if (!S.switchTo) { if (root.innerHTML) { root.innerHTML = ""; var b = document.getElementById("pack-btn"); if (b) b.focus(); } return; }
    if (root.innerHTML) return;
    var to = PB.packs.get(S.switchTo);
    root.innerHTML = '<div class="scrim dialog-scrim" data-action="cancel-switch"></div>' +
      '<div class="dialog" role="alertdialog" aria-modal="true" aria-labelledby="dlg-title" aria-describedby="dlg-body">' +
      '<h2 id="dlg-title">Switch to ' + esc(to.name) + "?</h2>" +
      '<p id="dlg-body">Switching packs resets this journey. The runs you have made in ' + esc(pack.name) + " will be cleared.</p>" +
      '<div class="row"><button type="button" class="btn btn-secondary" data-action="cancel-switch" data-fkey="dlg-cancel">Stay</button>' +
      '<button type="button" class="btn btn-primary" data-action="confirm-switch" data-fkey="dlg-ok">Switch and reset</button></div></div>';
    root.querySelector('[data-fkey="dlg-ok"]').focus();
  }

  // ---------- render ----------
  function render() {
    var active = document.activeElement, fkey = active && active.getAttribute && active.getAttribute("data-fkey");
    renderPackSwitch();
    renderTabs();
    renderBarRight();
    var ev = document.getElementById("view-evals"), pr = document.getElementById("view-prompt");
    ev.hidden = S.tab !== "evals";
    pr.hidden = S.tab !== "prompt";
    if (S.tab === "evals") PB.grid.render(S, pack);
    if (S.tab === "prompt") PB.prompt.render(S, pack);
    PB.drawer.render(S, pack);
    PB.prompt.renderModal(S, pack);
    renderDialog();
    var now = document.activeElement;
    var movedIntoLayer = now && now !== active && now.closest && now.closest("#drawer-root, #modal-root, #dialog-root");
    if (fkey && now !== active && !movedIntoLayer) {
      var again = document.querySelector('[data-fkey="' + fkey + '"]');
      if (again && !again.disabled) again.focus();
    }
  }

  function announce(msg) { var l = document.getElementById("live"); if (l) { l.textContent = ""; setTimeout(function () { l.textContent = msg; }, 30); } }

  // ---------- pack ----------
  function applyPack() {
    PB.packs.applyTheme(pack);
    applyThemeAttr();
    renderBrand();
    PB.grid.reset();
    document.getElementById("bar-right").dataset.pack = "";
  }

  function switchPack(id) {
    var next = PB.packs.get(id);
    if (!next) return;
    if (abortCtl) abortCtl.abort();
    abortCtl = null;
    pack = next;
    PB.packs.validate(pack);
    S = freshState(pack, S ? S.themeChoice : null);
    store.set(K_PACK, id);
    applyPack();
    render();
    if (window.PB_DEV) devAssertFresh();
    announce(pack.name + " loaded");
  }

  function requestSwitch(id) {
    S.packMenuOpen = false;
    if (id === pack.id) { render(); return; }
    if (anyRun()) { S.switchTo = id; render(); return; }
    switchPack(id);
  }

  // Dev assertion (plan 8.1): after a switch nothing from the previous journey survives.
  function devAssertFresh() {
    var bad = [];
    if (Object.keys(S.rows).length) bad.push("rows");
    if (S.run) bad.push("run");
    if (S.drawer) bad.push("drawer");
    if (S.predict) bad.push("predict");
    if (S.tour) bad.push("tour");
    var names = PB.packs.trainingTests(pack).map(function (t) { return t.name; });
    document.querySelectorAll("#evals-grid .gh-name").forEach(function (el) { if (names.indexOf(el.textContent) < 0) bad.push("test name " + el.textContent); });
    if (bad.length) console.error("freshState assertion failed:", bad);
    return bad;
  }

  // ---------- run ----------
  function startRun() {
    if (S.run) return;
    var v = pack.versions[S.workingVersion];
    if ((S.rows[v.id] && S.rows[v.id].complete) || !PB.packs.hasTrials(pack, v.id)) return;
    var tests = PB.packs.trainingTests(pack);
    abortCtl = new AbortController();
    var ctl = abortCtl;
    S.run = { target: "training", version: v.id, partial: tests.map(function () { return []; }), inflight: null };
    S.drawer = null;
    announce("Running " + v.id);
    render();
    provider.runRow({
      pack: pack, target: "training", version: v.id, n: S.n, signal: ctl.signal,
      onInflight: function (t, k) { if (ctl.signal.aborted) return; S.run.inflight = { test: t, trial: k }; render(); },
      onTrial: function (t, k, r) { if (ctl.signal.aborted) return; S.run.partial[t][k] = r; S.run.inflight = null; render(); },
    }).then(function () {
      if (ctl.signal.aborted) return;
      var row = pack.trials[v.id];
      S.rows[v.id] = { complete: true, trials: tests.map(function (t) { return row[String(t.id)]; }) };
      S.run = null;
      abortCtl = null;
      if (pack.labels.ticket) S.ticketOpen = false;
      render();
      announce(v.id + " done");
    }).catch(function (e) {
      if (!PB.run.isAbort(e)) console.error(e);
    });
  }

  function cancelRun() {
    if (!S.run) return;
    if (abortCtl) abortCtl.abort();
    abortCtl = null;
    var vid = S.run.version;
    S.run = null; // Cancel discards the partial row.
    render();
    announce("Run of " + vid + " cancelled");
    var b = document.querySelector('[data-fkey="run"]');
    if (b) b.focus();
  }

  // ---------- actions ----------
  function openCell(vid, testId) {
    if (!(S.rows[vid] && S.rows[vid].complete)) return;
    var keep = S.drawer && S.drawer.version === vid && S.drawer.test === testId;
    S.drawer = { target: "training", version: vid, test: testId, trial: keep ? S.drawer.trial : 0 };
    S.provOpen = false;
    render();
  }
  function closeDrawer() {
    if (!S.drawer) return;
    var d = S.drawer;
    S.drawer = null;
    render();
    var tests = PB.packs.trainingTests(pack);
    var ti = tests.findIndex(function (t) { return t.id === d.test; });
    var cell = document.querySelector('[data-fkey="cell-' + d.version + "-" + ti + '"]');
    if (cell) cell.focus();
  }
  function stepTrial(delta) {
    if (!S.drawer) return;
    var t = Math.max(0, Math.min(S.n - 1, S.drawer.trial + delta));
    if (t === S.drawer.trial) return;
    S.drawer.trial = t;
    render();
  }
  function setTab(t) {
    if (t !== "evals" && t !== "prompt") return;
    S.tab = t;
    S.provOpen = false;
    render();
  }
  function apply() {
    var last = pack.versions.length - 1;
    if (S.run || S.workingVersion >= last) return;
    // Predict-then-reveal cards are wired in the next build; Apply moves straight to the next version.
    S.workingVersion += 1;
    S.viewedVersion = S.workingVersion;
    render();
    announce("Working version is now " + pack.versions[S.workingVersion].id);
  }
  function revert() {
    if (S.run || S.workingVersion <= 0) return;
    S.workingVersion -= 1;
    S.viewedVersion = S.workingVersion;
    render();
    announce("Working version is now " + pack.versions[S.workingVersion].id);
  }
  function setN(raw) {
    if (S.run) return;
    var max = PB.packs.maxTrials(pack);
    var n = Math.max(1, Math.min(max, Math.round(Number(raw)) || pack.n_default));
    S.n = n;
    if (S.drawer && S.drawer.trial > n - 1) S.drawer.trial = n - 1;
    render();
  }
  function toggleTheme() {
    S.themeChoice = isDark() ? "light" : "dark";
    store.set(K_THEME, S.themeChoice);
    applyThemeAttr();
    render();
  }

  var handlers = {
    "run": startRun,
    "cancel-run": cancelRun,
    "open-cell": function (el) { openCell(el.dataset.v, Number(el.dataset.test)); },
    "close-drawer": function (el, e) {
      // A click on the scrim over another done cell swaps the drawer to that cell instead of closing.
      if (el.classList.contains("scrim") && e && document.elementsFromPoint) {
        var hit = document.elementsFromPoint(e.clientX, e.clientY).filter(function (x) { return x.matches && x.matches('[data-action="open-cell"]'); })[0];
        if (hit) { openCell(hit.dataset.v, Number(hit.dataset.test)); return; }
      }
      closeDrawer();
    },
    "trial-prev": function () { stepTrial(-1); },
    "trial-next": function () { stepTrial(1); },
    "tab": function (el) { setTab(el.dataset.tab); },
    "view-prev": function () { if (S.viewedVersion > 0) { S.viewedVersion -= 1; render(); } },
    "view-next": function () { if (S.viewedVersion < pack.versions.length - 1) { S.viewedVersion += 1; render(); } },
    "apply": apply,
    "revert": revert,
    "open-prompt": function (el) { S.modal = { kind: "prompt-full", version: pack.versions[S.viewedVersion].id, opener: el.getAttribute("data-fkey") }; render(); },
    "close-modal": function () { S.modal = null; render(); },
    "toggle-prov": function () { S.provOpen = !S.provOpen; render(); },
    "ticket-open": function () { S.ticketOpen = true; render(); },
    "ticket-close": function () { S.ticketOpen = false; render(); },
    "pack-menu": function () {
      S.packMenuOpen = !S.packMenuOpen; render();
      if (S.packMenuOpen) { var c = document.querySelector('.pack-item[aria-checked="true"]'); if (c) c.focus(); }
    },
    "choose-pack": function (el) { requestSwitch(el.dataset.pack); },
    "switch-pack": function (el) { requestSwitch(el.dataset.pack); },
    "confirm-switch": function () { var id = S.switchTo; S.switchTo = null; document.getElementById("dialog-root").innerHTML = ""; switchPack(id); },
    "cancel-switch": function () { S.switchTo = null; render(); },
    "theme": toggleTheme,
  };

  document.addEventListener("click", function (e) {
    var el = e.target.closest("[data-action]");
    var inMenu = e.target.closest("#pack-switch"), inProv = e.target.closest(".prov-wrap");
    var dirty = false;
    if (S.packMenuOpen && !inMenu) { S.packMenuOpen = false; dirty = true; }
    if (S.provOpen && !inProv) { S.provOpen = false; dirty = true; }
    if (!el || el.getAttribute("aria-disabled") === "true" || el.disabled) { if (dirty) render(); return; }
    var fn = handlers[el.dataset.action];
    if (fn) { e.preventDefault(); fn(el, e); }
    else if (dirty) render();
  });

  document.addEventListener("change", function (e) {
    if (e.target && e.target.id === "n-input") setN(e.target.value);
  });

  function topLayer() {
    if (S.modal) return document.querySelector("#modal-root .modal");
    if (S.switchTo) return document.querySelector("#dialog-root .dialog");
    if (S.drawer) return document.getElementById("drawer");
    return null;
  }

  document.addEventListener("keydown", function (e) {
    var tag = (e.target && e.target.tagName) || "";
    var typing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (e.target && e.target.isContentEditable);

    if (e.key === "Escape") {
      if (S.modal) { S.modal = null; render(); }
      else if (S.switchTo) { S.switchTo = null; render(); }
      else if (S.drawer) closeDrawer();
      else if (S.packMenuOpen) { S.packMenuOpen = false; render(); var b = document.getElementById("pack-btn"); if (b) b.focus(); }
      else if (S.provOpen) { S.provOpen = false; render(); }
      else return;
      e.preventDefault();
      return;
    }

    if (e.key === "Tab") {
      var layer = topLayer();
      if (layer) {
        var f = Array.prototype.filter.call(layer.querySelectorAll('button, [href], input, [tabindex]:not([tabindex="-1"]), summary'), function (x) { return !x.disabled && x.offsetParent !== null; });
        if (!f.length) return;
        var first = f[0], last = f[f.length - 1];
        if (!layer.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
        else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
      return;
    }

    if ((e.key === "Enter" || e.key === " ") && e.target && e.target.getAttribute && e.target.getAttribute("role") === "button" && e.target.dataset.action) {
      e.preventDefault();
      e.target.click();
      return;
    }

    if (typing || e.metaKey || e.ctrlKey || e.altKey) return;

    if (S.drawer && !S.modal && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
      e.preventDefault();
      stepTrial(e.key === "ArrowLeft" ? -1 : 1);
      return;
    }

    if (S.packMenuOpen && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      var items = Array.prototype.slice.call(document.querySelectorAll(".pack-item"));
      var i = items.indexOf(document.activeElement);
      var nx = items[(i + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length];
      if (nx) { e.preventDefault(); nx.focus(); }
      return;
    }

    if (e.target && e.target.getAttribute && e.target.getAttribute("role") === "tab" && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
      var tabs = Array.prototype.slice.call(document.querySelectorAll(".tab"));
      var j = tabs.indexOf(e.target);
      var nt = tabs[(j + (e.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length];
      if (nt) { e.preventDefault(); nt.focus(); }
      return;
    }

    if (S.modal || S.switchTo || S.drawer) return;
    if (e.key === "r") { startRun(); }
    else if (e.key === "a") { apply(); }
    else if (e.key === "1") { setTab("prompt"); }
    else if (e.key === "2") { setTab("evals"); }
  });

  if (mql) {
    var onScheme = function () { updateFavicon(); renderBarRight(); };
    if (mql.addEventListener) mql.addEventListener("change", onScheme); else if (mql.addListener) mql.addListener(onScheme);
  }

  // ---------- boot ----------
  function boot() {
    var ids = PB.packs.all();
    if (!ids.length) {
      document.getElementById("main").innerHTML = '<p class="foot-note">No packs are loaded.</p>';
      return;
    }
    ids.forEach(function (id) { PB.packs.validate(PB.packs.get(id)); });
    var saved = store.get(K_PACK);
    var start = ids.indexOf(saved) >= 0 ? saved : (ids.indexOf(window.PLAYBOOK_PACKS["default"]) >= 0 ? window.PLAYBOOK_PACKS["default"] : ids[0]);
    var theme = store.get(K_THEME);
    pack = PB.packs.get(start);
    S = freshState(pack, theme === "light" || theme === "dark" ? theme : null);
    applyPack();
    render();
  }

  // Debug hooks for automated checks (no UI): prefill every row from the fixture, read scores back.
  PB.debug = {
    state: function () { return S; },
    pack: function () { return pack; },
    prefill: function () {
      var tests = PB.packs.trainingTests(pack);
      pack.versions.forEach(function (v) {
        if (!PB.packs.hasTrials(pack, v.id)) return;
        S.rows[v.id] = { complete: true, trials: tests.map(function (t) { return pack.trials[v.id][String(t.id)]; }) };
      });
      S.workingVersion = pack.versions.length - 1;
      S.viewedVersion = S.workingVersion;
      render();
      return PB.grid.readScores();
    },
    scores: function () { return PB.grid.readScores(); },
    assertFresh: devAssertFresh,
    switchPack: switchPack,
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
