/* Start tab: the pack's welcome card. Headline, the situation (why), the pack's artwork and ticket when it has
   them, the numbered steps of the journey, a small-print note, and one primary button that opens the Prompt
   tab. Every word comes from pack.start; a pack without one gets a generic welcome built from its name and
   blurb. Always reachable, and the landing tab after boot and after every pack switch. */
(function () {
  "use strict";
  var PB = (window.PB = window.PB || {});
  var esc = function (s) { return PB.esc(s); };

  var GENERIC_STEPS = [
    "Read the prompt in the Prompt tab.",
    "Run the evals to see which tests pass and which fail.",
    "Open a failing cell to see what went wrong.",
    "Apply the next fix to the prompt.",
    "Compare the new version with the one before it.",
    "Repeat until every test passes.",
  ];

  function content(pack) {
    if (pack.start) return pack.start;
    return {
      headline: pack.name,
      why: pack.labels.pack_blurb || "",
      how_steps: GENERIC_STEPS,
      cta_label: "Read the prompt",
    };
  }

  function render(S, pack) {
    var root = document.getElementById("view-start");
    var c = content(pack);
    var logo = c.logo
      ? '<div class="start-art" aria-hidden="' + (c.logo.alt ? "false" : "true") + '">' +
          '<img class="only-light" src="' + esc(c.logo.light) + '" alt="' + esc(c.logo.alt || "") + '">' +
          '<img class="only-dark" src="' + esc(c.logo.dark) + '" alt="' + esc(c.logo.alt || "") + '">' +
        "</div>"
      : "";
    var ticket = c.ticket
      ? '<p class="start-ticket"><span class="ticket-id">' + esc(c.ticket.id) + '</span><span class="ticket-kind">your ticket</span>' +
          '<span class="start-ticket-title">' + esc(c.ticket.title) + "</span></p>"
      : "";
    var steps = c.how_steps.map(function (s, i) {
      return '<li><span class="start-num" aria-hidden="true">' + (i + 1) + "</span><span>" + esc(s) + "</span></li>";
    }).join("");
    var html =
      '<div class="card start-card' + (c.logo ? " has-art" : "") + '">' +
        '<div class="start-intro">' + logo +
          '<p class="start-eyebrow">' + esc(pack.name) + " \u00b7 " + pack.versions.length + " prompt versions</p>" +
          '<h1 id="start-title">' + esc(c.headline) + "</h1>" +
          (c.why ? '<p class="start-why">' + esc(c.why) + "</p>" : "") +
          ticket +
          '<div class="start-cta"><button type="button" class="btn btn-primary" data-action="tab" data-tab="prompt" data-fkey="start-cta">' + esc(c.cta_label) + " \u2192</button></div>" +
        "</div>" +
        '<div class="start-how">' +
          '<h2 id="start-how-title">How it works</h2>' +
          '<ol class="start-steps" aria-labelledby="start-how-title">' + steps + "</ol>" +
          (c.note ? '<p class="start-note">' + esc(c.note) + "</p>" : "") +
        "</div>" +
      "</div>";
    PB.setHtml(root, html);
  }

  PB.start = { render: render };
})();
