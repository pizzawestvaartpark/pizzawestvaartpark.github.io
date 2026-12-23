// Keuken: een foto bij een pizza of extra kiezen, uitsnijden, bewaren en weghalen. Alle data via textContent.
// De foto wordt in de browser verkleind tot een vierkant van 800 px (webp, anders jpeg) van hooguit 90 kB;
// door het canvas gaan EXIF en locatie niet mee. Vereist: foto.js (Fotos).
var FotoBeheer = (function () {
  var MAX_BYTES = 90 * 1024;
  var MAX_ZOOM = 3;
  var dialoog = null, openOpties = null;
  var teller = 0;

  function m(naam, klasse, tekst) {
    var e = document.createElement(naam);
    if (klasse) e.className = klasse;
    if (tekst !== undefined && tekst !== null) e.textContent = tekst;
    return e;
  }
  function leeg(e) { while (e.firstChild) e.removeChild(e.firstChild); }
  function knop(tekst, klasse, onClick) {
    var b = m('button', 'kk-knop ' + (klasse || ''), tekst);
    b.type = 'button';
    b.addEventListener('click', onClick);
    return b;
  }
  function tussen(x, van, tot) { return Math.max(van, Math.min(tot, x)); }

  // Vierkant uit een foto van w bij h. zoom 1 = zo groot mogelijk; px en py (0 tot 1) schuiven de uitsnede.
  function uitsnede(w, h, zoom, px, py) {
    var zijde = Math.round(Math.min(w, h) / tussen(zoom, 1, MAX_ZOOM));
    return { x: Math.round((w - zijde) * tussen(px, 0, 1)), y: Math.round((h - zijde) * tussen(py, 0, 1)), zijde: zijde };
  }

  // maak(zijde, type, kwaliteit) -> data-url. Eerst de kwaliteit omlaag, dan pas kleiner. -> '' als het niet lukt.
  function comprimeer(maak) {
    var type = 'image/webp';
    var zijden = [800, 700, 600, 500, 400];
    var kwaliteiten = [0.85, 0.75, 0.65, 0.55, 0.45];
    for (var i = 0; i < zijden.length; i++) {
      for (var j = 0; j < kwaliteiten.length; j++) {
        var url = maak(zijden[i], type, kwaliteiten[j]);
        // Safari maakt via canvas geen webp en geeft dan png terug
        if (type === 'image/webp' && url.indexOf('data:image/webp') !== 0) { type = 'image/jpeg'; url = maak(zijden[i], type, kwaliteiten[j]); }
        if (url.indexOf('data:' + type) !== 0) return '';
        var inhoud = url.slice(url.indexOf(',') + 1);
        if (inhoud.length * 3 / 4 <= MAX_BYTES) return url;
      }
    }
    return '';
  }

  function canvas(zijde) {
    var c = document.createElement('canvas');
    c.width = zijde; c.height = zijde;
    return c;
  }
  // Tekent de uitsnede van img (al rechtop gezet door de browser) op een wit vlak.
  function teken(doel, img, deel) {
    var g = doel.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, doel.width, doel.height);
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, deel.x, deel.y, deel.zijde, deel.zijde, 0, 0, doel.width, doel.height);
  }
  function maker(img, deel) {
    return function (zijde, type, kwaliteit) {
      var bron = img, uit = deel;
      // veel verkleinen gaat mooier in twee stappen
      if (deel.zijde > zijde * 2) {
        bron = canvas(zijde * 2);
        teken(bron, img, deel);
        uit = { x: 0, y: 0, zijde: zijde * 2 };
      }
      var c = canvas(zijde);
      teken(c, bron, uit);
      return c.toDataURL(type, kwaliteit);
    };
  }

  // opties: { sleutel, naam, versie() -> 'geen', versie of niets, kanWijzigen, vraag(verzoek) -> Promise, foutTekst(a), na(fotos) }
  // -> { el, heeftKeuze(), meld(tekst) }
  function blok(o) {
    var streep = o.sleutel.indexOf('-');
    var soort = o.sleutel.slice(0, streep), id = o.sleutel.slice(streep + 1);
    var el = m('div', 'kk-foto');
    var inhoud = m('div', 'kk-foto-inhoud');
    var bericht = m('p', 'melding kk-bericht');
    bericht.setAttribute('role', 'status');
    bericht.hidden = true;
    var kiezer = document.createElement('input');
    kiezer.type = 'file';
    kiezer.accept = 'image/*'; // op iPad en telefoon: camera of fotobibliotheek
    kiezer.className = 'verborgen';
    kiezer.tabIndex = -1;
    kiezer.setAttribute('aria-hidden', 'true');
    el.appendChild(m('p', 'kk-foto-kop', 'Foto'));
    el.appendChild(inhoud);
    el.appendChild(bericht);
    el.appendChild(kiezer);

    var keuze = null;   // { img, zoom, x, y } zolang er een gekozen foto niet bewaard is
    var bezig = false;

    function meld(tekst, goed) {
      bericht.textContent = tekst || '';
      bericht.className = 'melding kk-bericht ' + (goed ? 'melding-succes' : 'melding-fout');
      bericht.hidden = !tekst;
    }
    function kies() { kiezer.value = ''; kiezer.click(); }

    kiezer.addEventListener('change', function () {
      var bestand = kiezer.files && kiezer.files[0];
      if (!bestand) return;
      meld('');
      var url = URL.createObjectURL(bestand);
      var img = new Image();
      img.onload = function () {
        URL.revokeObjectURL(url);
        if (!img.naturalWidth || !img.naturalHeight) { onleesbaar(); return; }
        keuze = { img: img, zoom: 1, x: 0.5, y: 0.5 };
        toonKeuze();
      };
      img.onerror = function () { URL.revokeObjectURL(url); onleesbaar(); };
      img.src = url;
    });
    function onleesbaar() { meld('Dit bestand kan niet als foto gelezen worden. Kies een andere foto (bijvoorbeeld een JPG of PNG).'); }

    function verstuur(verzoek, gelukt, data) {
      if (bezig) return;
      bezig = true;
      meld('');
      var knoppen = el.querySelectorAll('button');
      Array.prototype.forEach.call(knoppen, function (b) { b.disabled = true; });
      verzoek.soort = soort; verzoek.id = id;
      o.vraag(verzoek).then(function (a) {
        bezig = false;
        Array.prototype.forEach.call(knoppen, function (b) { b.disabled = false; });
        if (!a) return; // sessie verlopen: het inlogscherm staat er al
        if (!a.ok || !a.fotos) { meld(o.foutTekst(a)); return; }
        if (data && a.fotos[o.sleutel]) Fotos.onthoud(o.sleutel, a.fotos[o.sleutel], data);
        keuze = null;
        o.na(a.fotos);
        toonHuidig();
        meld(gelukt, true);
        var eerste = inhoud.querySelector('button');
        if (eerste) eerste.focus();
      });
    }

    function toonHuidig() {
      leeg(inhoud);
      var versie = o.versie();
      var repo = Fotos.inRepo(o.sleutel);
      var eigen = !!versie && versie !== 'geen';
      var zichtbaar = Fotos.heeft(o.sleutel, versie);
      if (zichtbaar) {
        var vlak = m('div', 'foto-vlak kk-foto-vlak');
        var img = m('img', 'foto-plaat'); img.width = 800; img.height = 800; img.alt = 'Huidige foto van ' + o.naam;
        var status = m('p', 'foto-status'); status.setAttribute('role', 'status');
        vlak.appendChild(img); vlak.appendChild(status);
        inhoud.appendChild(vlak);
        Fotos.zetFoto(img, status, o.sleutel, versie);
      }
      inhoud.appendChild(m('p', 'kk-foto-bron', eigen ? 'Eigen foto.' : (zichtbaar ? 'Foto van de website.' : (versie === 'geen' && repo ? 'Geen foto (de foto van de website staat uit).' : 'Nog geen foto.'))));
      if (!o.kanWijzigen) {
        inhoud.appendChild(m('p', 'hulp', 'Een foto wijzigen kan pas als het script van de keuken is bijgewerkt.'));
        return;
      }
      var rij = m('div', 'kk-rij-knoppen');
      rij.appendChild(knop(zichtbaar ? 'Foto wijzigen' : 'Foto kiezen', zichtbaar ? '' : 'kk-geel', kies));
      if (eigen) {
        rij.appendChild(knop('Foto weghalen', 'kk-stil', function () {
          vraagZeker(repo ? 'Je eigen foto wordt gewist. Daarna staat de foto van de website er weer.' : 'Je eigen foto wordt gewist.',
            { actie: 'beheerFotoWeg' }, 'Foto weggehaald.');
        }));
        if (repo) rij.appendChild(knop('Helemaal geen foto', 'kk-stil', function () {
          vraagZeker('Je eigen foto wordt gewist en de foto van de website gaat uit.', { actie: 'beheerFotoGeen' }, 'Er staat nu geen foto meer bij ' + o.naam + '.');
        }));
      } else if (zichtbaar) {
        rij.appendChild(knop('Foto weghalen', 'kk-stil', function () { verstuur({ actie: 'beheerFotoGeen' }, 'Foto weggehaald.'); }));
      } else if (versie === 'geen' && repo) {
        rij.appendChild(knop('Foto van de website terugzetten', 'kk-stil', function () { verstuur({ actie: 'beheerFotoWeg' }, 'De foto van de website staat er weer.'); }));
      }
      inhoud.appendChild(rij);
      inhoud.appendChild(m('p', 'hulp', 'De foto wordt meteen bewaard, los van de knop Opslaan.'));
    }

    function vraagZeker(tekst, verzoek, gelukt) {
      meld('');
      leeg(inhoud);
      inhoud.appendChild(m('p', 'kk-foto-bron', tekst + ' Weet je het zeker?'));
      var rij = m('div', 'kk-rij-knoppen');
      var ja = knop('Ja, weghalen', 'kk-geel', function () { verstuur(verzoek, gelukt); });
      rij.appendChild(ja);
      rij.appendChild(knop('Nee', '', toonHuidig));
      inhoud.appendChild(rij);
      ja.focus();
    }

    function toonKeuze() {
      leeg(inhoud);
      var k = keuze;
      var vlak = canvas(800);
      vlak.className = 'kk-foto-canvas';
      vlak.tabIndex = 0;
      vlak.setAttribute('role', 'img');
      vlak.setAttribute('aria-label', 'Voorbeeld van de nieuwe foto. Verschuiven kan met slepen of de pijltjestoetsen.');
      var w = k.img.naturalWidth, h = k.img.naturalHeight;
      function deel() { return uitsnede(w, h, k.zoom, k.x, k.y); }
      function ververs() { teken(vlak, k.img, deel()); }
      // dx, dy in pixels van het voorbeeld: de foto schuift met de vinger mee
      function schuif(dx, dy) {
        var d = deel(), schaal = d.zijde / (vlak.clientWidth || 300);
        if (w > d.zijde) k.x = tussen(k.x - dx * schaal / (w - d.zijde), 0, 1);
        if (h > d.zijde) k.y = tussen(k.y - dy * schaal / (h - d.zijde), 0, 1);
        ververs();
      }
      var vorige = null;
      vlak.addEventListener('pointerdown', function (ev) {
        vorige = { x: ev.clientX, y: ev.clientY };
        if (vlak.setPointerCapture) vlak.setPointerCapture(ev.pointerId);
        ev.preventDefault();
      });
      vlak.addEventListener('pointermove', function (ev) {
        if (!vorige) return;
        schuif(ev.clientX - vorige.x, ev.clientY - vorige.y);
        vorige = { x: ev.clientX, y: ev.clientY };
      });
      function los() { vorige = null; }
      vlak.addEventListener('pointerup', los);
      vlak.addEventListener('pointercancel', los);
      vlak.addEventListener('keydown', function (ev) {
        var stap = { ArrowLeft: [20, 0], ArrowRight: [-20, 0], ArrowUp: [0, 20], ArrowDown: [0, -20] }[ev.key];
        if (stap) { ev.preventDefault(); schuif(stap[0], stap[1]); }
      });
      inhoud.appendChild(vlak);
      teller += 1;
      var zoomLabel = m('label', 'kk-foto-zoom', 'Inzoomen');
      var zoom = document.createElement('input');
      zoom.type = 'range'; zoom.min = '1'; zoom.max = String(MAX_ZOOM); zoom.step = '0.05'; zoom.value = String(k.zoom);
      zoom.id = 'foto-zoom-' + teller;
      zoomLabel.setAttribute('for', zoom.id);
      zoom.addEventListener('input', function () { k.zoom = Number(zoom.value); ververs(); });
      inhoud.appendChild(zoomLabel);
      inhoud.appendChild(zoom);
      inhoud.appendChild(m('p', 'hulp', 'Sleep de foto om de uitsnede te verschuiven.'));
      var rij = m('div', 'kk-rij-knoppen');
      var bewaar = knop('Foto bewaren', 'kk-geel', function () {
        var data = comprimeer(maker(k.img, deel()));
        if (!data) { meld('Deze foto kon niet verkleind worden. Kies een andere foto.'); return; }
        verstuur({ actie: 'beheerFotoOpslaan', data: data }, 'Foto bewaard.', data);
      });
      rij.appendChild(bewaar);
      rij.appendChild(knop('Andere foto', '', kies));
      rij.appendChild(knop('Annuleren', '', function () { keuze = null; meld(''); toonHuidig(); }));
      inhoud.appendChild(rij);
      ververs();
      bewaar.focus({ preventScroll: true });
      if (el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
    }

    toonHuidig();
    return {
      el: el,
      heeftKeuze: function () { return !!keuze; },
      meld: function (tekst) { meld(tekst); if (el.scrollIntoView) el.scrollIntoView({ block: 'nearest' }); }
    };
  }

  /* ---------- dialoog (vanuit de lijst) ---------- */

  function sluit() {
    if (!dialoog) return;
    var weg = dialoog, o = openOpties;
    dialoog = null; openOpties = null;
    if (weg.close && weg.open) weg.close();
    weg.parentNode.removeChild(weg);
    var terug = o && o.terugId && document.getElementById(o.terugId);
    if (terug) terug.focus({ preventScroll: true });
  }

  // opties als bij blok, plus terugId: het element dat na sluiten de focus krijgt
  function open(o) {
    sluit();
    openOpties = o;
    dialoog = m('dialog', 'foto-beheer-dialoog');
    dialoog.setAttribute('aria-label', 'Foto van ' + o.naam);
    var binnen = m('div', 'foto-beheer-binnen');
    binnen.appendChild(m('h2', 'kk-paneel-kop', o.naam));
    binnen.appendChild(blok(o).el);
    var rij = m('div', 'kk-rij-knoppen kk-foto-sluiten');
    rij.appendChild(knop('Sluiten', '', sluit));
    binnen.appendChild(rij);
    dialoog.appendChild(binnen);
    dialoog.addEventListener('cancel', function (ev) { ev.preventDefault(); sluit(); });
    dialoog.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') { ev.preventDefault(); sluit(); } });
    document.body.appendChild(dialoog);
    if (dialoog.showModal) dialoog.showModal(); else dialoog.setAttribute('open', '');
  }

  return { blok: blok, open: open, sluit: sluit, uitsnede: uitsnede, comprimeer: comprimeer };
})();
