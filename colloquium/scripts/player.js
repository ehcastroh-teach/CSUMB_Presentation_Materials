(function () {
  var data = JSON.parse(document.getElementById('deck-data').textContent);
  var slides = Array.prototype.slice.call(document.querySelectorAll('section.slide'));
  var frame = document.getElementById('frame');
  var count = document.getElementById('count');
  var notesEl = document.getElementById('notes');
  var dlg = document.getElementById('list');
  var cur = 0, notesOn = false;

  function fit() {
    var h = notesOn ? window.innerHeight * 0.66 : window.innerHeight;
    var s = Math.min(window.innerWidth / 1920, h / 1080);
    frame.style.transform = 'translate(' + (-960 * s) + 'px,' + (-540 * s - (notesOn ? window.innerHeight * 0.17 : 0)) + 'px) scale(' + s + ')';
  }
  function show(i, fromHash) {
    cur = Math.max(0, Math.min(slides.length - 1, i));
    slides.forEach(function (el, k) { el.classList.toggle('on', k === cur); });
    count.textContent = (cur + 1) + ' / ' + slides.length;
    count.setAttribute('aria-label', 'Slide ' + (cur + 1) + ' of ' + slides.length + '. Open the slide list');
    if (!fromHash) { history.replaceState(null, '', '#' + slides[cur].id); }
    if (data.notes) { notesEl.textContent = slides[cur].getAttribute('data-notes') || ''; }
  }
  function go(d) { show(cur + d); }
  function fromHash() {
    var id = location.hash.slice(1);
    var k = slides.findIndex(function (el) { return el.id === id; });
    show(k >= 0 ? k : 0, true);
  }
  function buildList() {
    var body = document.getElementById('list-body');
    data.outline.forEach(function (sec) {
      if (sec.name) {
        var h = document.createElement('h3'); h.textContent = sec.name.charAt(0).toUpperCase() + sec.name.slice(1); body.appendChild(h);
        var d = document.createElement('p'); d.className = 'desc'; d.textContent = sec.description; body.appendChild(d);
      }
      var ol = document.createElement('ol');
      sec.items.forEach(function (it) {
        var li = document.createElement('li'), b = document.createElement('button');
        b.type = 'button'; b.textContent = (it.i + 1) + '. ' + it.title; b.dataset.i = it.i;
        b.addEventListener('click', function () { dlg.close(); show(it.i); });
        li.appendChild(b); ol.appendChild(li);
      });
      body.appendChild(ol);
    });
  }
  function openList() {
    Array.prototype.forEach.call(dlg.querySelectorAll('button'), function (b) {
      b.setAttribute('aria-current', String(Number(b.dataset.i) === cur));
    });
    dlg.showModal();
    var now = dlg.querySelector('[aria-current=true]'); if (now) { now.focus(); now.scrollIntoView({ block: 'center' }); }
  }
  document.getElementById('prev').addEventListener('click', function () { go(-1); });
  document.getElementById('next').addEventListener('click', function () { go(1); });
  count.addEventListener('click', openList);
  document.addEventListener('keydown', function (e) {
    if (dlg.open || e.ctrlKey || e.metaKey || e.altKey) { return; }
    var k = e.key;
    if (k === 'ArrowRight' || k === 'PageDown' || k === ' ' || k === 'Enter') { if (e.target.tagName === 'BUTTON' && (k === ' ' || k === 'Enter')) { return; } e.preventDefault(); go(1); }
    else if (k === 'ArrowLeft' || k === 'PageUp') { e.preventDefault(); go(-1); }
    else if (k === 'Home') { e.preventDefault(); show(0); }
    else if (k === 'End') { e.preventDefault(); show(slides.length - 1); }
    else if (k === 'g' || k === 'G' || k === 'o' || k === 'O') { openList(); }
    else if (k === 'f' || k === 'F') { if (document.fullscreenElement) { document.exitFullscreen(); } else { document.documentElement.requestFullscreen && document.documentElement.requestFullscreen(); } }
    else if ((k === 'n' || k === 'N') && data.notes) { notesOn = !notesOn; notesEl.hidden = !notesOn; fit(); }
  });
  var x0 = null;
  document.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; }, { passive: true });
  document.addEventListener('touchend', function (e) {
    if (x0 === null) { return; }
    var dx = e.changedTouches[0].clientX - x0; x0 = null;
    if (Math.abs(dx) > 60) { go(dx < 0 ? 1 : -1); }
  });
  window.addEventListener('resize', fit);
  window.addEventListener('hashchange', fromHash);
  buildList(); fromHash(); fit();
  window.__deck = { show: show, count: slides.length };
})();
