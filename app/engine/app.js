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
      tab: "start",
      mode: "cached",
      n: Math.min(p.n_default, PB.packs.maxTrials(p)),
      workingVersion: 0,
      viewedVersion: 0,
      unlocked: [0],   // version indexes the learner may view; grows by one on each Apply, never shrinks
      ran: {},         // version id -> true once a full run of that version completed (cancelled runs never set it)
      rows: {},
      run: null,
      heldOut: { unlocked: false, unlockedBy: null, runV0: false, rows: {} },
      drawer: null,
      modal: null,
      openHarnessPanel: null,
      predict: null,   // { version, opener } while the predict card before an Apply is open
      predictTally: { answered: 0, correct: 0, skipped: 0 },
      predictLog: {},  // version id -> { choice, correct, skipped } once its card was answered or skipped
      sel: null,       // { version, block } pinned in the Prompt tab
      compare: null,   // { base, other, opener, sel, prediction } while the compare popup is open
      ticketOpen: true,
      themeChoice: themeChoice || null,
      tour: null,
      packMenuOpen: false,
      provOpen: false,
      switchTo: null,
    };
  }

  function anyRun() { return !!S.run || Object.keys(S.rows).some(function (k) { return S.rows[k] && S.rows[k].complete; }); }

  // ---------- journey (pure: read state, never change it) ----------
  // The gated loop: run the working version, then apply the next fix, until the last version has run.
  function nextStep(st, p) {
    var v = p.versions[st.workingVersion];
    if (!st.ran[v.id]) return "run";
    return st.workingVersion < p.versions.length - 1 ? "apply" : "done";
  }
  function maxUnlocked(st) { return Math.max.apply(null, st.unlocked); }
  function canRun(st, p) { return PB.packs.hasTrials(p, p.versions[st.workingVersion].id); }
  // Which button or tab should pulse to show the next move: the Run button or Evals tab before a run, the Apply
  // button or Prompt tab after it. Nothing pulses on the Start tab (its own button is the way in), during a
  // run, or when the working version has no recorded results to run.
  function nextTarget(st, p) {
    if (st.run || st.tab === "start") return null;
    var step = nextStep(st, p);
    if (step === "run" && canRun(st, p)) return st.tab === "evals" ? "run" : "tab-evals";
    if (step === "apply") return st.tab === "prompt" ? "apply" : "tab-prompt";
    return null;
  }
  PB.journey = { nextStep: nextStep, maxUnlocked: maxUnlocked, canRun: canRun, nextTarget: nextTarget };

  // Keeps the view inside what the learner has unlocked, whatever set it (a handler, a stale key, a debug hook).
  function clampView() {
    var max = maxUnlocked(S);
    if (!(S.viewedVersion >= 0)) S.viewedVersion = 0;
    if (S.viewedVersion > max) S.viewedVersion = max;
    if (S.workingVersion > max) S.workingVersion = max;
  }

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
    PB.setHtml(el, '<button type="button" class="pack-btn" id="pack-btn" data-action="pack-menu" data-fkey="pack-btn" aria-haspopup="menu" aria-expanded="' + S.packMenuOpen + '" aria-label="Scenario: ' + esc(pack.name) + '. Switch scenario">' +
      '<span class="label-k">Scenario</span>' + esc(pack.name) + ICON_CARET + "</button>" +
      (S.packMenuOpen ? '<ul class="pack-menu" role="menu" aria-label="Scenarios">' + items + "</ul>" : ""));
  }

  var TAB_KEYS = { "1": "start", "2": "prompt", "3": "evals" };
  function tabDefs() {
    var defs = [{ id: "start", label: "Start", key: "1" }, { id: "prompt", label: "Prompt", key: "2" }, { id: "evals", label: "Evals", key: "3" }];
    var ho = pack.heldout || { enabled: false };
    // The held-out view is not part of this build: the tab is shown disabled with the pack's tooltip.
    defs.push({ id: "heldout", label: "Held-out", disabled: true, why: ho.disabled_tooltip || "Held-out set is not available" });
    if (pack.data_tab && pack.data_tab.enabled) defs.push({ id: "data", label: "Data", disabled: true, why: "Not available yet" });
    return defs;
  }

  function renderTabs() {
    var target = nextTarget(S, pack);
    PB.setHtml(document.getElementById("tabs"), tabDefs().map(function (t) {
      var sel = S.tab === t.id, next = target === "tab-" + t.id;
      return '<button type="button" class="tab' + (next ? " is-next" : "") + '" role="tab" id="tab-' + t.id + '" aria-selected="' + sel + '"' + (sel ? "" : ' tabindex="-1"') +
        (t.disabled ? ' aria-disabled="true" title="' + esc(t.why) + '" aria-describedby="why-' + t.id + '"' : ' data-action="tab" data-tab="' + t.id + '"' + (t.key ? ' title="' + t.label + " (" + t.key + ')"' : "")) +
        ' data-fkey="tab-' + t.id + '">' + esc(t.label) + "</button>" +
        (t.disabled ? '<span class="sr-only" id="why-' + t.id + '">' + esc(t.why) + "</span>" : "");
    }).join(""));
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
    PB.setHtml(document.getElementById("theme-slot"),
      '<button type="button" class="icon-btn" data-action="theme" data-fkey="theme" aria-label="' + (isDark() ? "Switch to light theme" : "Switch to dark theme") + '" title="' + (isDark() ? "Light theme" : "Dark theme") + '">' + (isDark() ? ICON_SUN : ICON_MOON) + "</button>");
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
    clampView();
    renderPackSwitch();
    renderTabs();
    renderBarRight();
    var st = document.getElementById("view-start"), ev = document.getElementById("view-evals"), pr = document.getElementById("view-prompt");
    st.hidden = S.tab !== "start";
    ev.hidden = S.tab !== "evals";
    pr.hidden = S.tab !== "prompt";
    if (S.tab === "start") PB.start.render(S, pack);
    if (S.tab === "evals") PB.grid.render(S, pack);
    if (S.tab === "prompt") PB.prompt.render(S, pack);
    PB.drawer.render(S, pack);
    PB.prompt.renderModal(S, pack);
    PB.compare.renderPredict(S, pack);
    PB.compare.render(S, pack);
    renderDialog();
    var now = document.activeElement;
    var movedIntoLayer = now && now !== active && now.closest && now.closest("#drawer-root, #modal-root, #dialog-root, #compare-root, #predict-root");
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
    if (S.compare) bad.push("compare");
    if (S.sel) bad.push("sel");
    if (Object.keys(S.predictLog).length) bad.push("predictLog");
    if (S.tab !== "start") bad.push("tab " + S.tab);
    if (S.unlocked.length !== 1 || S.unlocked[0] !== 0) bad.push("unlocked");
    if (Object.keys(S.ran).length) bad.push("ran");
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
      S.ran[v.id] = true;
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
    if (t !== "start" && t !== "evals" && t !== "prompt") return;
    S.tab = t;
    S.provOpen = false;
    render();
  }
  // Apply is gated: the working version must have a completed run first. It unlocks the next version.
  // When the pack has a predict card for the version about to be unlocked, and it has not been answered,
  // the card comes first; choosing (or skipping) then applies. The compare popup opens on the new pair.
  function apply() {
    if (S.run || nextStep(S, pack) !== "apply" || S.predict || S.compare) return;
    var nextId = pack.versions[S.workingVersion + 1].id;
    var opener = (document.activeElement && document.activeElement.getAttribute && document.activeElement.getAttribute("data-fkey")) || "apply";
    if (PB.compare.cardFor(pack, nextId) && !S.predictLog[nextId]) {
      S.predict = { version: nextId, opener: opener };
      render();
      return;
    }
    doApply(opener);
  }
  function doApply(opener) {
    var from = pack.versions[S.workingVersion].id;
    S.workingVersion += 1;
    if (S.unlocked.indexOf(S.workingVersion) < 0) S.unlocked.push(S.workingVersion);
    S.viewedVersion = S.workingVersion;
    S.sel = null;
    var to = pack.versions[S.workingVersion].id;
    S.compare = { base: to, other: from, opener: opener || "apply", sel: null, prediction: PB.compare.cardFor(pack, to) };
    render();
    announce("Working version is now " + to + ". Comparing " + from + " and " + to);
  }
  function answerPredict(choice) {
    if (!S.predict) return;
    var vid = S.predict.version, card = PB.compare.cardFor(pack, vid), opener = S.predict.opener;
    if (choice === null) { S.predictLog[vid] = { skipped: true }; S.predictTally.skipped += 1; }
    else {
      var ok = choice === card.answer;
      S.predictLog[vid] = { choice: choice, correct: ok };
      S.predictTally.answered += 1;
      if (ok) S.predictTally.correct += 1;
    }
    S.predict = null;
    doApply(opener);
  }
  function cancelPredict() { if (S.predict) { S.predict = null; render(); } }

  // ---------- compare ----------
  function isUnlocked(vid) { return S.unlocked.indexOf(PB.packs.versionIndex(pack, vid)) >= 0; }
  // Opens compare anchored on `base`. Without `other` it picks the nearest unlocked version before the
  // anchor, or else the nearest after it. Locked versions and the anchor itself are never offered.
  function openCompare(base, other, opener) {
    if (!isUnlocked(base) || S.run) return;
    var bi = PB.packs.versionIndex(pack, base);
    var pool = S.unlocked.filter(function (i) { return i !== bi; }).sort(function (x, y) { return x - y; });
    if (!pool.length) return;
    var oi = other && isUnlocked(other) && other !== base ? PB.packs.versionIndex(pack, other) : -1;
    if (oi < 0) {
      var below = pool.filter(function (i) { return i < bi; });
      oi = below.length ? below[below.length - 1] : pool[0];
    }
    S.compare = { base: base, other: pack.versions[oi].id, opener: opener, sel: null, prediction: null };
    render();
  }
  function closeCompare() {
    if (!S.compare) return;
    S.compare = null;
    PB.compare.hoverReset();
    render();
  }
  function pickCompare(vid) {
    if (!S.compare || vid === S.compare.base || !isUnlocked(vid)) return;
    S.compare.other = vid;
    S.compare.sel = null;
    render();
  }
  function toggleCmpBlock(side, block) {
    if (!S.compare) return;
    var s = S.compare.sel;
    S.compare.sel = s && s.side === side && s.block === block ? null : { side: side, block: block };
    render();
  }

  // ---------- prompt blocks ----------
  function toggleBlock(where, block) {
    if (where === "modal") {
      if (!S.modal) return;
      S.modal.sel = S.modal.sel === block ? null : block;
      render();
      return;
    }
    var vid = pack.versions[S.viewedVersion].id;
    S.sel = S.sel && S.sel.version === vid && S.sel.block === block ? null : { version: vid, block: block };
    render();
    // On a narrow screen the note card sits under the prompt: bring it into view.
    if (S.sel && window.matchMedia && window.matchMedia("(max-width: 1080px)").matches) {
      var note = document.querySelector("#view-prompt .pp-note");
      if (note && note.scrollIntoView) note.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }
  // Revert steps the working version back; what was unlocked stays unlocked.
  function revert() {
    if (S.run || S.workingVersion <= 0) return;
    S.workingVersion -= 1;
    S.viewedVersion = S.workingVersion;
    render();
    announce("Working version is now " + pack.versions[S.workingVersion].id);
  }
  function viewStep(delta) {
    var v = S.viewedVersion + delta;
    if (v < 0 || v > maxUnlocked(S)) return;
    S.viewedVersion = v;
    render();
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
    "view-prev": function () { viewStep(-1); },
    "view-next": function () { viewStep(1); },
    "apply": apply,
    "revert": revert,
    "open-prompt": function (el) {
      var vid = pack.versions[S.viewedVersion].id;
      S.modal = { kind: "prompt-full", version: vid, opener: el.getAttribute("data-fkey"), sel: S.sel && S.sel.version === vid ? S.sel.block : null };
      render();
    },
    "blk": function (el) { toggleBlock(el.dataset.where, el.dataset.block); },
    "open-compare": function (el) { openCompare(el.dataset.v, el.dataset["with"] || null, el.getAttribute("data-fkey")); },
    "compare-pick": function (el) { pickCompare(el.dataset.v); },
    "close-compare": closeCompare,
    "cmp-blk": function (el) { toggleCmpBlock(el.dataset.side, el.dataset.block); },
    "predict-choose": function (el) { answerPredict(Number(el.dataset.choice)); },
    "predict-skip": function () { answerPredict(null); },
    "predict-cancel": cancelPredict,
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

  // Cancel acts on press (mouse and pen), so it lands even if a render lands between press and release.
  // The click that follows the release is swallowed: by then the Run button sits under the pointer.
  // Touch keeps the click path, so a scroll that starts on the button does not cancel the run.
  var swallowClickUntil = 0;
  document.addEventListener("pointerdown", function (e) {
    if (e.button !== 0 || e.pointerType === "touch") return;
    var el = e.target.closest && e.target.closest('[data-action="cancel-run"]');
    if (!el || !S.run) return;
    e.preventDefault();
    swallowClickUntil = Date.now() + 1000;
    cancelRun();
  });
  // The release's click (if the browser sends one) is dispatched in the same task as pointerup, so the
  // guard is dropped right after it: a deliberate click on Run a moment later is never eaten.
  document.addEventListener("pointerup", function () {
    if (swallowClickUntil) setTimeout(function () { swallowClickUntil = 0; }, 0);
  });

  document.addEventListener("click", function (e) {
    if (swallowClickUntil) {
      var swallow = Date.now() < swallowClickUntil;
      swallowClickUntil = 0;
      if (swallow && e.detail > 0) { e.preventDefault(); return; }
    }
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
    if (S.compare) return document.querySelector("#compare-root .compare");
    if (S.predict) return document.querySelector("#predict-root .dialog");
    if (S.modal) return document.querySelector("#modal-root .modal");
    if (S.switchTo) return document.querySelector("#dialog-root .dialog");
    if (S.drawer) return document.getElementById("drawer");
    return null;
  }

  document.addEventListener("keydown", function (e) {
    var tag = (e.target && e.target.tagName) || "";
    var typing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (e.target && e.target.isContentEditable);

    // Escape peels one layer at a time, top first: a pinned block inside a layer is cleared before the
    // layer itself closes. Order: compare, predict, full prompt, switch dialog, drawer, menus, prompt block.
    if (e.key === "Escape") {
      if (S.compare) { if (S.compare.sel) { S.compare.sel = null; render(); } else closeCompare(); }
      else if (S.predict) cancelPredict();
      else if (S.modal) { if (S.modal.sel) S.modal.sel = null; else S.modal = null; render(); }
      else if (S.switchTo) { S.switchTo = null; render(); }
      else if (S.drawer) closeDrawer();
      else if (S.packMenuOpen) { S.packMenuOpen = false; render(); var b = document.getElementById("pack-btn"); if (b) b.focus(); }
      else if (S.provOpen) { S.provOpen = false; render(); }
      else if (S.sel && S.tab === "prompt") { S.sel = null; render(); }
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

    if (S.drawer && !S.modal && !S.compare && !S.predict && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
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

    if (S.modal || S.switchTo || S.drawer || S.compare || S.predict) return;
    if (e.key === "r") { startRun(); }
    else if (e.key === "a") { apply(); }
    else if (TAB_KEYS[e.key]) { setTab(TAB_KEYS[e.key]); }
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

  // The live state and pack, for modules that react to events outside render (the compare hover preview).
  PB.current = function () { return { S: S, pack: pack }; };

  // Debug hooks for automated checks (no UI): prefill every row from the fixture, read scores back.
  PB.debug = {
    state: function () { return S; },
    pack: function () { return pack; },
    prefill: function () {
      var tests = PB.packs.trainingTests(pack);
      pack.versions.forEach(function (v) {
        if (!PB.packs.hasTrials(pack, v.id)) return;
        S.rows[v.id] = { complete: true, trials: tests.map(function (t) { return pack.trials[v.id][String(t.id)]; }) };
        S.ran[v.id] = true;
      });
      S.unlocked = pack.versions.map(function (v, i) { return i; });
      S.workingVersion = pack.versions.length - 1;
      S.viewedVersion = S.workingVersion;
      render();
      return PB.grid.readScores();
    },
    scores: function () { return PB.grid.readScores(); },
    render: function () { render(); return S; },
    nextStep: function () { return nextStep(S, pack); },
    assertFresh: devAssertFresh,
    switchPack: switchPack,
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
