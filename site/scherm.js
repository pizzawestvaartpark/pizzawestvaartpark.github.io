// De voorkant van de bestelpagina: welk scherm er staat, de grote pizza met lijntjes, het draaiwiel met tijden en slepen met de muis.
// Weet niets van bestellingen; bestellen.js vult de inhoud. Schermen: avond, alle, pizza, af, bedankt, eigen, afgemeld (id "s-<naam>").
var Scherm = (function () {
  var STAP = 84;           // breedte van een tijd op het wiel (zie voorkant.css)
  var NS = 'http://www.w3.org/2000/svg';
  var huidig = 'avond', vast = false, bezig = 0;
  var bijWissel = null, bijVeeg = null, bijTijd = null;
  var wielPlek = 0, zelfGedraaid = false, rust = null;

  function el(id) { return document.getElementById(id); }
  function rustig() { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; }
  function zacht() { return rustig() ? 'auto' : 'smooth'; }
  function meng(a, b, u) { return a + (b - a) * u; }
  function tussen(x, a, b) { return Math.max(a, Math.min(b, x)); }

  /* ---------- schermen ---------- */

  // opties.stil: niet in de geschiedenis (terugknop); opties.wissel: vervang de laatste stap
  function toon(naam, opties) {
    var o = opties || {}, anders = naam !== huidig;
    huidig = naam;
    document.body.setAttribute('data-scherm', naam);
    Array.prototype.forEach.call(document.querySelectorAll('[data-vak]'), function (v) { v.hidden = v.getAttribute('data-vak') !== naam; });
    Array.prototype.forEach.call(document.querySelectorAll('[data-stap]'), function (k) {
      var stap = naam === 'pizza' ? 'alle' : naam;
      if (k.getAttribute('data-stap') === stap) k.setAttribute('aria-current', 'step'); else k.removeAttribute('aria-current');
    });
    if (!o.stil && (anders || o.stand)) {
      try { window.history[o.wissel ? 'replaceState' : 'pushState']({ vk: naam, stand: o.stand || '' }, ''); } catch (e) { /* zonder terugknop werkt alles ook */ }
    }
    if (anders) { var m = el('s-' + naam); if (m) m.scrollTop = 0; }
    meet();
    if (naam === 'af' && anders) zetWiel(wielPlek, false);
  }

  window.addEventListener('popstate', function (ev) {
    if (vast) return; // na een bestelling niet terug naar het ingevulde formulier
    var s = ev.state && ev.state.vk ? ev.state : { vk: 'avond', stand: '' };
    if (bijWissel) bijWissel(s.vk, s.stand);
  });

  /* ---------- maten ---------- */

  function meet() {
    document.body.classList.toggle('naast', window.innerWidth >= 820 && window.innerWidth / window.innerHeight > 1.3);
    plaats(); draai();
  }

  function pad(d, kleur, dikte, dekking) {
    var p = document.createElementNS(NS, 'path');
    p.setAttribute('d', d); p.setAttribute('fill', 'none'); p.setAttribute('stroke', kleur); p.setAttribute('stroke-width', dikte);
    p.setAttribute('stroke-linecap', 'round'); p.setAttribute('stroke-linejoin', 'round');
    if (dekking) p.setAttribute('opacity', dekking);
    return p;
  }

  // De pizza met de lijntjes. Smal: de namen staan in de hoeken. Hoe breder, hoe meer ze naar de zijkant schuiven.
  function plaats() {
    var v = el('podium');
    if (huidig !== 'pizza' || !v || !v.clientWidth) return;
    var m = v.parentElement, naast = document.body.classList.contains('naast'), W = v.clientWidth;
    var namen = v.querySelectorAll('.vk-punt'), kaal = !namen.length;
    var ruimte = m.clientHeight - (naast ? 12 : el('verhaal').offsetHeight + 26);
    var u = tussen((W - 370) / 230, 0, 1), rand = kaal ? 12 : 74;
    var D = Math.min(meng(.83, .64, u) * W, Math.max(window.innerHeight < 660 ? 136 : 170, meng(ruimte - rand, ruimte / 1.06, u))), H = meng(D + rand, D * 1.06, u);
    v.style.height = H + 'px';
    var cx = W / 2, cy = H / 2, b = el('bord');
    b.style.width = D + 'px'; b.style.height = D + 'px'; b.style.left = (cx - D / 2) + 'px'; b.style.top = (cy - D / 2) + 'px';
    var s = el('lijntjes');
    while (s.firstChild) s.removeChild(s.firstChild);
    Array.prototype.forEach.call(namen, function (t) {
      var p = t.punt, l = p[3] === 'l', hoogte = p[4], boven = hoogte < .5, w = t.offsetWidth, h = t.offsetHeight;
      var x = cx + ((p[1] - .5) / .906) * D, y = cy + ((p[2] - .5) / .906) * D;
      // hoekstand (u = 0) en zijstand (u = 1)
      var zy = cy + (hoogte - .5) * D * 1.05, ly = meng(boven ? h / 2 : H - h / 2, zy, u);
      var bx = Math.sqrt(Math.max(0, (D / 2) * (D / 2) - (zy - cy) * (zy - cy))), ver = Math.max(0, cx - Math.max(bx, D * .42) - w - 26);
      // twee namen naast elkaar in dezelfde hoekrij mogen elkaar niet raken
      var rij = 0;
      Array.prototype.forEach.call(namen, function (q) { if ((q.punt[4] < .5) === boven) rij += q.offsetWidth; });
      var a = meng(tussen(cx - D / 2 - 34, 0, Math.max(0, (W - rij - 18) / 2)), ver, u); // vrije ruimte naast de naam
      t.style.transform = 'translate(' + (l ? a : W - a - w) + 'px,' + (ly - h / 2) + 'px)';
      var ex = meng(a + Math.min(34, w / 2), a + w + 8, u), ey = ly + (boven ? 1 : -1) * (h / 2 + 5) * (1 - u), kx = ex + 22 * u;
      function X(q) { return (l ? q : W - q).toFixed(1); }
      var d = 'M' + x.toFixed(1) + ' ' + y.toFixed(1) + 'L' + X(kx) + ' ' + ey.toFixed(1) + 'L' + X(ex) + ' ' + ey.toFixed(1);
      s.appendChild(pad(d, '#163D2F', 6, .5));
      s.appendChild(pad(d, '#F9C935', 2.3));
      var c = document.createElementNS(NS, 'circle');
      c.setAttribute('cx', x.toFixed(1)); c.setAttribute('cy', y.toFixed(1)); c.setAttribute('r', 7);
      c.setAttribute('fill', '#163D2F'); c.setAttribute('stroke', '#F9C935'); c.setAttribute('stroke-width', 2.8);
      s.appendChild(c);
    });
  }

  // Laat een plank vanaf zijn oude plek groeien (of krimpen) naar zijn nieuwe plek.
  function groei(doel, van) {
    if (!doel || !van || !van.width || !doel.animate || rustig()) return;
    var n = doel.getBoundingClientRect();
    if (!n.width) return;
    var dx = van.left + van.width / 2 - n.left - n.width / 2, dy = van.top + van.height / 2 - n.top - n.height / 2;
    var tijd = { duration: 520, easing: 'cubic-bezier(.2,.8,.2,1)' };
    doel.animate([{ transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + van.width / n.width + ')' }, { transform: 'none' }], tijd);
    if (huidig !== 'pizza') return;
    Array.prototype.forEach.call(document.querySelectorAll('#lijntjes,.vk-punt,#verhaal'), function (x) { x.animate([{ opacity: 0 }, { opacity: 0, offset: .45 }, { opacity: 1 }], tijd); });
  }

  /* ---------- draaiwiel met tijden ---------- */

  function wiel() { return el('kwartieren'); }
  function plek() { return tussen(Math.round(wiel().scrollLeft / STAP), 0, Math.max(0, wiel().children.length - 1)); }

  // de tijden liggen op een boog die even breed is als het scherm
  function draai() {
    var w = wiel();
    if (huidig !== 'af' || !w || !w.clientWidth) return;
    var W = w.clientWidth, r = W / (STAP * 2), k = Math.min(5, 28 / (r * r)), midden = w.scrollLeft / STAP;
    Array.prototype.forEach.call(w.children, function (b, j) {
      var d = Math.abs(j - midden);
      b.style.setProperty('--y', (d * d * k).toFixed(2));
      b.style.setProperty('--m', Math.max(0, 1 - d).toFixed(3));
    });
    var val = r * r * k;
    el('boog').setAttribute('d', 'M0 ' + (24 + val) + 'Q' + W / 2 + ' ' + (24 - val) + ' ' + W + ' ' + (24 + val));
  }

  // Draai naar tijd j zonder dat het onderweg iets kiest.
  function zetWiel(j, vloeiend) {
    wielPlek = j;
    zelfGedraaid = false;
    wiel().scrollTo({ left: j * STAP, behavior: vloeiend ? zacht() : 'auto' });
  }

  function startWiel() {
    var w = wiel();
    ['pointerdown', 'touchstart', 'wheel'].forEach(function (s) { w.addEventListener(s, function () { zelfGedraaid = true; }, { passive: true }); });
    w.addEventListener('scroll', function () {
      draai();
      if (!zelfGedraaid || huidig !== 'af') return;
      var j = plek(), vorig = wielPlek;
      if (j !== vorig) { wielPlek = j; if (bijTijd) bijTijd(j, j > vorig ? 1 : -1, false); }
      clearTimeout(rust);
      rust = setTimeout(function () { if (zelfGedraaid && huidig === 'af' && !greep && bijTijd) bijTijd(plek(), 0, true); }, 420);
    }, { passive: true });
  }

  /* ---------- slepen met de muis; op een telefoon veeg je ---------- */

  var greep = null;
  document.addEventListener('dragstart', function (e) { if (e.target.closest && e.target.closest('.vk-sleep')) e.preventDefault(); });
  document.addEventListener('pointerdown', function (e) {
    var vak = e.target.closest && e.target.closest('.vk-sleep');
    greep = null;
    if (!vak) return;
    if (vak.id === 'podium') greep = { vak: vak, x: e.clientX, y: e.clientY };
    else if (e.pointerType === 'mouse') greep = { vak: vak, x: e.clientX, van: vak.scrollLeft };
  });
  document.addEventListener('pointermove', function (e) {
    if (!greep || greep.van === undefined) return;
    var d = e.clientX - greep.x;
    if (Math.abs(d) > 6) greep.ver = true;
    if (greep.ver) { greep.vak.style.scrollSnapType = 'none'; greep.vak.scrollLeft = greep.van - d; }
  });
  document.addEventListener('pointerup', function (e) {
    var g = greep;
    if (!g) return;
    if (g.van === undefined) {
      greep = null;
      var d = e.clientX - g.x;
      if (Math.abs(d) > 45 && Math.abs(d) > Math.abs(e.clientY - g.y) && bijVeeg) bijVeeg(d < 0 ? 1 : -1);
      return;
    }
    if (g.ver && g.vak === wiel()) {
      g.vak.scrollTo({ left: Math.round(g.vak.scrollLeft / STAP) * STAP, behavior: zacht() });
      setTimeout(function () { g.vak.style.scrollSnapType = ''; }, 450);
    }
    setTimeout(function () { if (greep === g) greep = null; });
  });
  document.addEventListener('pointercancel', function () { greep = null; });
  document.addEventListener('click', function (e) { if (greep && greep.ver) { e.stopPropagation(); e.preventDefault(); } }, true);
  document.addEventListener('wheel', function (e) {
    var n = e.target.closest && e.target.closest('.vk-sleep');
    if (n && n.id !== 'podium' && Math.abs(e.deltaY) > Math.abs(e.deltaX)) n.scrollLeft += e.deltaY;
  }, { passive: true });

  // de balk onderaan: het gekozen onderdeel in het midden
  function balkNaar(knop) {
    var b = el('balk');
    if (b.clientWidth) b.scrollTo({ left: knop.offsetLeft - (b.clientWidth - knop.offsetWidth) / 2, behavior: zacht() });
  }

  window.addEventListener('resize', function () {
    cancelAnimationFrame(bezig);
    bezig = requestAnimationFrame(function () { meet(); if (huidig === 'af') wiel().scrollLeft = wielPlek * STAP; });
  });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(meet);
  startWiel();
  meet();

  return {
    toon: toon, nu: function () { return huidig; }, meet: meet, groei: groei, zetWiel: zetWiel, balkNaar: balkNaar,
    vergrendel: function () { vast = true; },
    // wissel(scherm, stand): de terugknop; veeg(richting): over de pizza; tijd(plek, richting, stil): er draait een tijd naar het midden
    koppel: function (o) { bijWissel = o.wissel; bijVeeg = o.veeg; bijTijd = o.tijd; }
  };
})();
window.Scherm = Scherm;
