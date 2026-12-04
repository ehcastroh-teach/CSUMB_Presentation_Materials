/* Results providers. Only the cached (replay) provider exists in this build; a live provider would emit
   the same callbacks, so the grid never needs to know which one ran.

   provider.runRow({ pack, target, version, n, onInflight(testIndex, trialIndex), onTrial(testIndex, trialIndex, result), signal })
     -> Promise<void>   (rejects with an AbortError when signal aborts)

   Order: trial index 0..n-1, and for each trial every test left to right, so a whole row advances together
   the way a harness running tests in parallel would. Each step takes 140-260 ms from a generator seeded by
   pack and version, so the same run always plays the same way. Reduced motion: three quick steps. */
(function () {
  "use strict";
  var PB = (window.PB = window.PB || {});

  function hashString(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function reducedMotion() {
    return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

  function sleep(ms, signal) {
    return new Promise(function (resolve, reject) {
      if (signal && signal.aborted) return reject(abortError());
      var id = setTimeout(function () { cleanup(); resolve(); }, ms);
      function onAbort() { clearTimeout(id); cleanup(); reject(abortError()); }
      function cleanup() { if (signal) signal.removeEventListener("abort", onAbort); }
      if (signal) signal.addEventListener("abort", onAbort);
    });
  }
  function abortError() { var e = new Error("aborted"); e.name = "AbortError"; return e; }

  function source(pack, target) {
    return target === "heldout" ? pack.heldout_trials || {} : pack.trials || {};
  }

  var CachedProvider = {
    kind: "cached",
    runRow: function (o) {
      var pack = o.pack, row = source(pack, o.target)[o.version];
      var tests = PB.packs.trainingTests(pack);
      if (!row) return Promise.reject(new Error("No recorded trials for " + o.version));
      var steps = [];
      for (var k = 0; k < o.n; k++) for (var t = 0; t < tests.length; t++) steps.push([t, k]);
      var rng = mulberry32(hashString(pack.id + ":" + o.target + ":" + o.version));
      var reduced = reducedMotion();

      function result(t, k) { return row[String(tests[t].id)][k]; }

      if (reduced) {
        var chunk = Math.ceil(steps.length / 3);
        return [0, 1, 2].reduce(function (p, c) {
          return p.then(function () { return sleep(c === 0 ? 60 : 180, o.signal); }).then(function () {
            steps.slice(c * chunk, (c + 1) * chunk).forEach(function (s) { o.onTrial(s[0], s[1], result(s[0], s[1])); });
          });
        }, Promise.resolve());
      }

      return steps.reduce(function (p, s) {
        return p.then(function () {
          o.onInflight(s[0], s[1]);
          return sleep(140 + Math.round(rng() * 120), o.signal);
        }).then(function () { o.onTrial(s[0], s[1], result(s[0], s[1])); });
      }, sleep(120, o.signal));
    },
  };

  PB.run = { CachedProvider: CachedProvider, reducedMotion: reducedMotion, isAbort: function (e) { return e && e.name === "AbortError"; } };
})();
