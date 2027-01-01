// Beheerschermen van de keuken: Menu (receptenboek + menu van de avond in één lijst), Instellingen (avonden, keukenleden, interesse)
// en het cijferblok van het Avond-scherm. Alle data via textContent (geen innerHTML). Geen alert/confirm/prompt.
// Vereist: geld.js (centenNaarTekst niet nodig hier). keuken.js roept Beheer.init({ stuur, sessieFout, naar }) aan.
var Beheer = (function () {
  var ctx = null;
  var menuApi = null;              // { vuil(), waarschuw(ga) } van het open Menu-scherm
  var data = null;                 // laatste beheerLees-antwoord

  /* ---------- hulpjes ---------- */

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
    if (onClick) b.addEventListener('click', onClick);
    return b;
  }
  var teller = 0;
  function nieuweId(voorvoegsel) { teller += 1; return 'b-' + voorvoegsel + '-' + teller; }

  // Bericht-element (info/fout/waarschuwing/succes) dat je kunt zetten en wissen.
  function maakBericht() {
    var p = m('p', 'melding melding-info kk-bericht');
    p.setAttribute('role', 'status');
    p.hidden = true;
    return {
      el: p,
      zet: function (tekst, soort) {
        p.textContent = tekst || '';
        p.className = 'melding kk-bericht ' + (soort === 'fout' ? 'melding-fout' : (soort === 'waarschuwing' ? 'melding-waarschuwing' : (soort === 'succes' ? 'melding-succes' : 'melding-info')));
        p.hidden = !tekst;
      },
      wis: function () { p.hidden = true; p.textContent = ''; }
    };
  }

  // Label + invoer + veldfout. Geeft { wrap, invoer, fout(tekst) }.
  function veld(labelTekst, invoer, hulp, optioneel) {
    var wrap = m('div', 'veld');
    if (!invoer.id) invoer.id = nieuweId('v');
    var label = m('label', '', labelTekst);
    label.setAttribute('for', invoer.id);
    if (optioneel) label.appendChild(m('span', 'optioneel', ' (optioneel)'));
    wrap.appendChild(label);
    if (hulp) wrap.appendChild(m('p', 'hulp', hulp));
    wrap.appendChild(invoer);
    var f = m('p', 'veldfout'); f.setAttribute('role', 'alert'); f.hidden = true;
    f.id = invoer.id + '-fout';
    wrap.appendChild(f);
    return {
      wrap: wrap, invoer: invoer,
      fout: function (tekst) {
        f.textContent = tekst || ''; f.hidden = !tekst;
        if (tekst) { invoer.setAttribute('aria-invalid', 'true'); invoer.setAttribute('aria-describedby', f.id); }
        else { invoer.removeAttribute('aria-invalid'); invoer.removeAttribute('aria-describedby'); }
      }
    };
  }
  function tekstInvoer(type, waarde, extra) {
    var i = document.createElement('input');
    i.type = type; i.value = waarde === undefined || waarde === null ? '' : String(waarde);
    i.autocomplete = 'off';
    if (extra) Object.keys(extra).forEach(function (k) { i.setAttribute(k, extra[k]); });
    return i;
  }
  function vink(labelTekst, aan, onChange) {
    var l = m('label', 'vink-label kk-vink');
    var i = document.createElement('input');
    i.type = 'checkbox'; i.checked = !!aan;
    if (onChange) i.addEventListener('change', function () { onChange(i.checked); });
    l.appendChild(i);
    l.appendChild(m('span', '', labelTekst));
    return { label: l, invoer: i };
  }

  // Verzoek naar de server. Geeft altijd een antwoord-object (bij netwerkfout { ok:false, code:'NETWERK' }); null bij verlopen sessie.
  function vraag(object) {
    return ctx.stuur(object).then(function (a) {
      if (ctx.sessieFout(a)) return null;
      return a || { ok: false, code: 'FOUT' };
    }, function () { return { ok: false, code: 'NETWERK' }; });
  }
  function foutTekst(a) {
    if (a && a.code === 'GEEN_EDITIE') return 'Er staat nu geen pizza-avond op actief.';
    if (a && a.code === 'NETWERK') return 'Geen verbinding. Er is niets gewijzigd; probeer het opnieuw.';
    if (a && a.melding) return a.melding;
    if (a && a.code === 'ONGELDIG' && a.fouten) return Object.keys(a.fouten).map(function (k) { return a.fouten[k]; }).join(' ');
    if (a && a.code === 'ONBEKEND') return 'Dat bestaat niet (meer). Het scherm is ververst.';
    return 'Er ging iets mis.' + (a && a.contact ? ' Mail naar ' + a.contact + '.' : '');
  }
  function laad() {
    return vraag({ actie: 'beheerLees' }).then(function (a) {
      if (a && a.ok) data = a;
      return a;
    });
  }

  function allergeenLabels(sleutels) {
    var namen = {};
    (data.allergenen || []).forEach(function (x) { namen[x.sleutel] = x.label; });
    return (sleutels || []).map(function (s) { return namen[s] || s; });
  }
  function ingredientVan(naam) {
    var gevonden = null;
    (data.ingredienten || []).forEach(function (i) { if (i.ingredient.toLowerCase() === String(naam).toLowerCase()) gevonden = i; });
    return gevonden;
  }
  function euroTekst(centen) {
    if (typeof centen !== 'number') return '';
    return (centen / 100).toFixed(2).replace('.', ',');
  }
  function maakSlug(tekst) {
    return String(tekst).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  }
  function paneel(titel) {
    var s = m('section', 'kk-paneel kk-beheer-paneel');
    s.appendChild(m('h2', 'kk-paneel-kop', titel));
    return s;
  }

  /* ---------- foto's (foto.js en fotobeheer.js; een pagina uit de cache kent ze niet) ---------- */

  // na(): het scherm verversen na een wijziging
  function fotoOpties(sleutel, naam, na) {
    return {
      sleutel: sleutel, naam: naam, kanWijzigen: !!data.fotos, terugId: 'foto-' + sleutel,
      versie: function () { return data.fotos ? data.fotos[sleutel] : undefined; },
      vraag: function (verzoek) { return vraag(verzoek).then(function (a) { if (!a) FotoBeheer.sluit(); return a; }); },
      foutTekst: foutTekst,
      na: function (fotos) { data.fotos = fotos; if (na) na(); }
    };
  }

  // Achter de naam in een lijst: de "i" om de foto te bekijken (met "Foto wijzigen"), of "Foto toevoegen".
  function fotoInLijst(doel, sleutel, naam, omschrijving, na) {
    if (!window.Fotos || !window.FotoBeheer) return;
    function wijzig() { FotoBeheer.open(fotoOpties(sleutel, naam, na)); }
    var info = { sleutel: sleutel, naam: naam, omschrijving: omschrijving, versie: data.fotos ? data.fotos[sleutel] : undefined };
    if (data.fotos) info.actie = { tekst: 'Foto wijzigen', doe: wijzig };
    var b = Fotos.knop(info);
    if (!b && data.fotos) {
      b = knop('Foto toevoegen', 'kk-stil kk-foto-toevoegen', wijzig);
      b.setAttribute('aria-label', 'Foto toevoegen bij ' + naam);
    }
    if (!b) return;
    b.id = 'foto-' + sleutel;
    doel.appendChild(b);
  }

  // Het blok 'Foto' in een formulier; null als de pagina geen foto's kent.
  function fotoBlok(sleutel, naam) {
    return window.Fotos && window.FotoBeheer ? FotoBeheer.blok(fotoOpties(sleutel, naam)) : null;
  }
  function sluitFotos() {
    if (window.FotoBeheer) FotoBeheer.sluit();
    if (window.Fotos) Fotos.sluit();
  }

  /* ---------- allergenen-aanvinklijst ---------- */

  function allergenenKiezer(gekozen) {
    var set = {};
    (gekozen || []).forEach(function (s) { set[s] = true; });
    var fs = m('fieldset', 'veld kk-allergenen');
    fs.appendChild(m('legend', '', 'Allergenen'));
    var raster = m('div', 'kk-allergenen-raster');
    var vakjes = [];
    (data.allergenen || []).forEach(function (a) {
      var v = vink(a.label, !!set[a.sleutel]);
      v.invoer.value = a.sleutel;
      vakjes.push(v.invoer);
      raster.appendChild(v.label);
    });
    fs.appendChild(raster);
    return { el: fs, waarde: function () { return vakjes.filter(function (i) { return i.checked; }).map(function (i) { return i.value; }); } };
  }

  /* ---------- kleine formulier voor één ingrediënt (naam, eenheid, allergenen) ---------- */

  // bestaand = ingredient-object of null (nieuw). klaar(naam) na opslaan, annuleer() bij Annuleren.
  function ingredientFormulier(bestaand, klaar, annuleer) {
    var doos = m('div', 'kk-inline-form');
    doos.appendChild(m('h3', 'kk-kleinkop', bestaand ? 'Allergenen van ' + bestaand.ingredient : 'Nieuw ingrediënt'));
    var bericht = maakBericht();
    doos.appendChild(bericht.el);
    var naam = veld('Naam', tekstInvoer('text', bestaand ? bestaand.ingredient : '', { maxlength: '80' }));
    if (bestaand) { naam.invoer.readOnly = true; naam.invoer.setAttribute('aria-readonly', 'true'); }
    var eenheid = document.createElement('select');
    (data.eenheden || ['g', 'ml', 'stuk']).forEach(function (e) { var o = m('option', '', e); o.value = e; eenheid.appendChild(o); });
    eenheid.value = bestaand ? bestaand.eenheid : 'g';
    var ev = veld('Eenheid', eenheid);
    var kop = m('div', 'kk-twee');
    kop.appendChild(naam.wrap); kop.appendChild(ev.wrap);
    doos.appendChild(kop);
    var kiezer = allergenenKiezer(bestaand ? bestaand.allergenen : []);
    doos.appendChild(kiezer.el);
    var opm = veld('Opmerking', tekstInvoer('text', bestaand ? bestaand.opmerking : '', { maxlength: '200' }), null, true);
    doos.appendChild(opm.wrap);
    var rij = m('div', 'kk-rij-knoppen');
    var opslaan = knop('Ingrediënt opslaan', 'kk-geel');
    // Enter in dit blok slaat alleen het ingrediënt op, nooit het hele receptformulier eromheen
    doos.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter') { ev.preventDefault(); ev.stopPropagation(); if (!opslaan.disabled) opslaan.click(); }
    });
    rij.appendChild(opslaan);
    rij.appendChild(knop('Annuleren', '', function () { annuleer(); }));
    doos.appendChild(rij);
    opslaan.addEventListener('click', function () {
      [naam, ev, opm].forEach(function (x) { x.fout(''); });
      bericht.wis();
      opslaan.disabled = true;
      var ing = { ingredient: naam.invoer.value, eenheid: eenheid.value, allergenen: kiezer.waarde(), opmerking: opm.invoer.value };
      var verzoek = { actie: 'beheerIngredientOpslaan', ingredient: ing };
      if (!bestaand) verzoek.nieuw = true;
      vraag(verzoek).then(function (a) {
        opslaan.disabled = false;
        if (!a) return;
        if (a.ok) { data = a; klaar(ing.ingredient.trim()); return; }
        if (a.code === 'ONGELDIG' && a.fouten) {
          var overig = [];
          Object.keys(a.fouten).forEach(function (k) {
            if (k === 'ingredient') naam.fout(a.fouten[k]);
            else if (k === 'eenheid') ev.fout(a.fouten[k]);
            else if (k === 'opmerking') opm.fout(a.fouten[k]);
            else overig.push(a.fouten[k]);
          });
          if (overig.length) bericht.zet(overig.join(' '), 'fout');
          return;
        }
        bericht.zet(foutTekst(a), 'fout');
      });
    });
    return doos;
  }

  /* ================== SCHERM MENU ================== */

  var NIEUW_ING = '__nieuw';

  function tekenMenu(root) {
    sluitFotos();
    leeg(root);
    var st = { editie: '', rijen: [], vormOpen: false, focus: '', vuil: false, bezig: false, aanvullen: false };
    var kop = m('h2', 'kk-beheer-kop', 'Menu');
    root.appendChild(kop);
    var bericht = maakBericht();
    root.appendChild(bericht.el);
    var waarschuwing = m('div', 'melding melding-waarschuwing kk-waarschuwing-vak');
    waarschuwing.setAttribute('role', 'alert');
    waarschuwing.hidden = true;
    root.appendChild(waarschuwing);
    var inhoud = m('div', 'kk-menu-inhoud');
    root.appendChild(inhoud);
    var extraVak = m('div');
    root.appendChild(extraVak);

    // Niet-opgeslagen wijzigingen: eerst vragen voordat we van avond of scherm wisselen. ga() voert de wissel uit.
    function waarschuw(ga, terug) {
      leeg(waarschuwing);
      waarschuwing.appendChild(m('p', '', 'Je hebt niet-opgeslagen wijzigingen — eerst opslaan?'));
      var rij = m('div', 'kk-rij-knoppen');
      rij.appendChild(knop('Opslaan en doorgaan', 'kk-geel', function () {
        var op = document.getElementById('menu-opslaan');
        opslaan(op, function () { waarschuwing.hidden = true; ga(); });
      }));
      rij.appendChild(knop('Toch doorgaan', '', function () { st.vuil = false; waarschuwing.hidden = true; ga(); }));
      rij.appendChild(knop('Blijven', '', function () { waarschuwing.hidden = true; if (terug) terug(); }));
      waarschuwing.appendChild(rij);
      waarschuwing.hidden = false;
      window.scrollTo(0, 0);
    }
    menuApi = { vuil: function () { return st.vuil; }, waarschuw: waarschuw };

    function receptVan(id) {
      var r = null;
      (data.recepten || []).forEach(function (x) { if (x.id === id) r = x; });
      return r;
    }

    // Rijen opbouwen: eerst de menuregels van de gekozen avond (op volgorde), dan de overige recepten. behoud = vorige rijen (niet-opgeslagen keuzes blijven staan).
    function bouwRijen(behoud) {
      var oud = {}, volgorde = [];
      (behoud || []).forEach(function (r) { oud[r.id] = r; volgorde.push(r.id); });
      var menu = (data.menu && data.menu[st.editie]) || [];
      var perId = {};
      menu.forEach(function (x) { perId[x.id] = x; });
      var ids = [];
      if (behoud) {
        volgorde.forEach(function (id) { ids.push(id); });
        (data.recepten || []).forEach(function (r) { if (ids.indexOf(r.id) === -1) ids.push(r.id); });
      } else {
        menu.forEach(function (x) { ids.push(x.id); });
        (data.recepten || []).forEach(function (r) { if (ids.indexOf(r.id) === -1) ids.push(r.id); });
      }
      st.rijen = [];
      ids.forEach(function (id) {
        var r = receptVan(id), mr = perId[id];
        if (!r && !mr) return;       // recept verdwenen en niet meer op het menu
        var o = oud[id];
        st.rijen.push({
          id: id,
          naam: r ? r.naam : (mr ? mr.naam : id),
          bekend: !!r,
          aan: o ? o.aan : !!(mr && mr.actief),
          prijs: o ? o.prijs : (mr ? euroTekst(mr.prijsCenten) : ''),
          uitgelicht: o ? o.uitgelicht : !!(mr && mr.uitgelicht),
          fout: ''
        });
      });
    }

    function kiesEditie(code) {
      st.editie = code;
      bouwRijen(null);
    }

    function teken() {
      leeg(inhoud);
      if (st.vormOpen) return;
      var balk = m('div', 'kk-menu-balk');
      var sel = document.createElement('select');
      (data.edities || []).forEach(function (e) {
        var o = m('option', '', (e.titel || e.editie) + ' – ' + e.datum + (e.actief ? ' (actief)' : ''));
        o.value = e.editie; sel.appendChild(o);
      });
      sel.value = st.editie;
      sel.addEventListener('change', function () {
        var nieuw = sel.value;
        function wissel() { bericht.wis(); st.vuil = false; kiesEditie(nieuw); teken(); }
        if (st.vuil) waarschuw(wissel, function () { sel.value = st.editie; });
        else wissel();
      });
      var sv = veld('Avond', sel);
      sv.wrap.classList.add('kk-menu-avondkeuze');
      if (data.edities && data.edities.length) balk.appendChild(sv.wrap);
      balk.appendChild(knop('+ Nieuw recept', 'kk-geel', function () { openVorm(null); }));
      inhoud.appendChild(balk);

      if (!data.edities || !data.edities.length) {
        inhoud.appendChild(m('p', 'melding melding-waarschuwing', 'Er is nog geen avond. Maak er een aan bij Instellingen; dan kun je hier het menu kiezen.'));
      } else {
        inhoud.appendChild(m('p', 'kk-menu-uitleg', 'Kies welke pizza’s uit het receptenboek buren deze avond kunnen bestellen.'));
      }
      (data.meldingen || []).forEach(function (t) { inhoud.appendChild(m('p', 'melding melding-waarschuwing', t)); });
      var aanvulling = tekenAanvulling();
      if (aanvulling) inhoud.appendChild(aanvulling);

      var lijst = m('ul', 'kk-menu-lijst');
      st.rijen.forEach(function (r, i) { lijst.appendChild(tekenRij(r, i)); });
      if (!st.rijen.length) lijst.appendChild(m('li', 'kk-leeg', 'Het receptenboek is leeg. Voeg een recept toe.'));
      inhoud.appendChild(lijst);
      var legenda = Iconen.legenda(data.recepten);
      if (legenda) inhoud.appendChild(legenda);

      if (data.edities && data.edities.length) {
        var voet = m('div', 'kk-opslaanbalk');
        var op = knop('Opslaan', 'kk-geel', function () { opslaan(op); });
        op.id = 'menu-opslaan';
        voet.appendChild(op);
        voet.appendChild(m('span', 'kk-opslaan-tekst', 'Slaat de keuzes, prijzen en volgorde van deze avond op.'));
        inhoud.appendChild(voet);
      }
      if (st.focus) { var f = document.getElementById(st.focus); if (f) f.focus(); st.focus = ''; }
    }

    // Recepten uit de startvulling die nog niet in de Sheet staan (een oud script stuurt dit niet mee: dan geen knop).
    function tekenAanvulling() {
      var mist = data.startAanvulling;
      if (!mist || (!mist.recepten.length && !mist.ingredienten.length)) return null;
      var vak = m('div', 'kk-aanvulling');
      if (!st.aanvullen) {
        vak.appendChild(knop('Nieuwe recepten toevoegen', '', function () { st.aanvullen = true; st.focus = 'aanvullen-ja'; bericht.wis(); teken(); }));
        return vak;
      }
      function groep(titel, namen) {
        if (!namen.length) return;
        vak.appendChild(m('p', '', titel));
        var ul = m('ul');
        namen.forEach(function (n) { ul.appendChild(m('li', '', n)); });
        vak.appendChild(ul);
      }
      groep('Deze recepten komen erbij:', mist.recepten);
      groep('Deze ingrediënten komen erbij:', mist.ingredienten);
      vak.appendChild(m('p', 'hulp', 'Ze staan uit en hebben nog geen prijs. Wat je al hebt, blijft zoals het is. Controleer daarna de allergenen op de etiketten.'));
      var rij = m('div', 'kk-rij-knoppen');
      var ja = knop('Ja, toevoegen', 'kk-geel', function () {
        ja.disabled = true;
        vraag({ actie: 'beheerStartAanvullen' }).then(function (a) {
          ja.disabled = false;
          if (!a) return;
          if (!a.ok) { bericht.zet(foutTekst(a), 'fout'); window.scrollTo(0, 0); return; }
          data = a; st.aanvullen = false;
          bouwRijen(st.rijen); // niet-opgeslagen keuzes blijven staan
          teken();
          var n = a.toegevoegd.recepten.length;
          bericht.zet(n + (n === 1 ? ' recept' : ' recepten') + ' toegevoegd. Zet aan wat je wilt verkopen, vul een prijs in en kies Opslaan.', 'succes');
          window.scrollTo(0, 0);
        });
      });
      ja.id = 'aanvullen-ja';
      rij.appendChild(ja);
      rij.appendChild(knop('Annuleren', '', function () { st.aanvullen = false; teken(); }));
      vak.appendChild(rij);
      return vak;
    }

    function tekenRij(r, i) {
      var rec = receptVan(r.id);
      var inactief = rec && !rec.actief;
      var li = m('li', 'kk-menu-rij' + (r.aan ? ' kk-aan' : '') + (inactief ? ' kk-inactief' : ''));
      var tekst = m('div', 'kk-menu-tekst');
      var naam = m('div', 'kk-menu-naam', r.naam);
      var iconen = rec ? Iconen.rij(rec) : null;
      if (iconen) naam.appendChild(iconen);
      if (rec) fotoInLijst(naam, 'pizza-' + rec.id, rec.naam, rec.omschrijving, teken);
      if (inactief) naam.appendChild(m('span', 'kk-badge kk-badge-uit', 'Niet actief'));
      if (!r.bekend) naam.appendChild(m('span', 'kk-badge kk-badge-uit', 'Niet in receptenboek'));
      tekst.appendChild(naam);
      if (rec) {
        var al = allergeenLabels(rec.allergenen);
        tekst.appendChild(m('div', 'kk-menu-allergenen', al.length ? 'Allergenen: ' + al.join(', ') : 'Geen allergenen ingevuld'));
      }
      if (rec && !rec.dierenOpgeslagen && rec.dieren && (rec.dieren.length || !rec.dieet)) {
        tekst.appendChild(m('div', 'kk-dier-voorstel', 'Diersoort voorgesteld, controleer even (Bewerken → Opslaan).'));
      }
      if (rec && rec.dieet && rec.dieren && rec.dieren.length) tekst.appendChild(m('div', 'kk-instel-melding', dierWaarschuwing(rec.dieet, rec.dieren)));
      li.appendChild(tekst);

      var aan = vink('Op het menu', r.aan, function (w) {
        r.aan = w; r.fout = ''; st.vuil = true;
        st.focus = 'aan-' + r.id; teken();
        if (w && !r.prijs) { var p = document.getElementById('prijs-' + r.id); if (p) p.focus(); }
      });
      aan.invoer.id = 'aan-' + r.id;
      aan.invoer.disabled = !!inactief;
      aan.label.classList.add('kk-menu-schakelaar');
      li.appendChild(aan.label);

      var prijsWrap = m('div', 'kk-menu-prijs');
      prijsWrap.appendChild(m('span', 'kk-euro', '€'));
      var prijs = tekstInvoer('text', r.prijs, { inputmode: 'decimal', 'aria-label': 'Prijs van ' + r.naam + ' in euro', placeholder: r.aan ? '9,50' : '' });
      prijs.id = 'prijs-' + r.id;
      prijs.disabled = !r.aan;
      prijs.addEventListener('input', function () { r.prijs = prijs.value; r.fout = ''; st.vuil = true; var f = li.querySelector('.veldfout'); if (f) f.hidden = true; });
      prijsWrap.appendChild(prijs);
      li.appendChild(prijsWrap);

      var uit = vink('Uitgelicht', r.uitgelicht, function (w) { r.uitgelicht = w; st.vuil = true; });
      uit.label.classList.add('kk-menu-uitgelicht');
      uit.invoer.disabled = !r.aan;
      li.appendChild(uit.label);

      var acties = m('div', 'kk-menu-acties');
      var omhoog = knop('↑', 'kk-stil kk-pijl', function () { if (i > 0) { var t = st.rijen[i - 1]; st.rijen[i - 1] = r; st.rijen[i] = t; st.vuil = true; st.focus = 'omhoog-' + r.id; teken(); } });
      omhoog.id = 'omhoog-' + r.id; omhoog.setAttribute('aria-label', r.naam + ' hoger in het menu'); omhoog.disabled = i === 0;
      var omlaag = knop('↓', 'kk-stil kk-pijl', function () { if (i < st.rijen.length - 1) { var t = st.rijen[i + 1]; st.rijen[i + 1] = r; st.rijen[i] = t; st.vuil = true; st.focus = 'omlaag-' + r.id; teken(); } });
      omlaag.id = 'omlaag-' + r.id; omlaag.setAttribute('aria-label', r.naam + ' lager in het menu'); omlaag.disabled = i === st.rijen.length - 1;
      acties.appendChild(omhoog); acties.appendChild(omlaag);
      if (rec) {
        var b = knop('Bewerken', '', function () { openVorm(rec); });
        b.setAttribute('aria-label', 'Recept ' + r.naam + ' bewerken');
        acties.appendChild(b);
      }
      li.appendChild(acties);
      if (r.fout) { var f = m('p', 'veldfout kk-menu-fout', r.fout); f.setAttribute('role', 'alert'); li.appendChild(f); }
      return li;
    }

    function opslaan(knopEl, naKlaar) {
      if (st.bezig) return;
      bericht.wis();
      var verzonden = st.rijen.filter(function (r) { return r.aan; });
      st.rijen.forEach(function (r) { r.fout = ''; });
      var regels = verzonden.map(function (r, i) { return { id: r.id, prijs: r.prijs, uitgelicht: r.uitgelicht, actief: true, volgorde: i + 1 }; });
      st.bezig = true;
      if (knopEl) knopEl.disabled = true;
      vraag({ actie: 'beheerMenuOpslaan', editie: st.editie, regels: regels }).then(function (a) {
        st.bezig = false;
        if (knopEl) knopEl.disabled = false;
        if (!a) return;
        if (a.ok) {
          data = a; st.vuil = false;
          bouwRijen(st.rijen.map(function (r) { return r; }));
          teken();
          bericht.zet('Menu opgeslagen.', 'succes');
          window.scrollTo(0, 0);
          if (naKlaar) naKlaar();
          return;
        }
        if (a.code === 'ONGELDIG' && a.fouten) {
          var overig = [];
          Object.keys(a.fouten).forEach(function (k) {
            var mm = /^regels\.(\d+)\.(\w+)$/.exec(k);
            if (mm && verzonden[Number(mm[1])]) verzonden[Number(mm[1])].fout = a.fouten[k];
            else overig.push(a.fouten[k]);
          });
          teken();
          bericht.zet(overig.length ? overig.join(' ') : 'Controleer de prijzen hieronder.', 'fout');
          window.scrollTo(0, 0);
          return;
        }
        bericht.zet(foutTekst(a), 'fout');
        window.scrollTo(0, 0);
      });
    }

    /* ----- receptformulier ----- */

    function openVorm(recept) {
      st.vormOpen = true;
      extraVak.hidden = true;
      leeg(inhoud);
      inhoud.appendChild(receptFormulier(recept, function (waarschuwingen, tekst) {
        st.vormOpen = false; extraVak.hidden = false;
        bouwRijen(st.rijen);
        teken();
        window.scrollTo(0, 0);
        if (waarschuwingen && waarschuwingen.length) bericht.zet(tekst + ' ' + waarschuwingen.join(' '), 'waarschuwing');
        else bericht.zet(tekst, 'succes');
      }, function () { st.vormOpen = false; extraVak.hidden = false; teken(); window.scrollTo(0, 0); }));
      window.scrollTo(0, 0);
    }

    function start() {
      leeg(inhoud);
      inhoud.appendChild(m('p', 'melding melding-info', 'Laden…'));
      laad().then(function (a) {
        if (!a) return;
        if (!a.ok) {
          leeg(inhoud);
          inhoud.appendChild(m('p', 'melding melding-fout', foutTekst(a)));
          inhoud.appendChild(knop('Opnieuw proberen', 'kk-geel', start));
          return;
        }
        st.editie = data.actieveEditie || (data.edities && data.edities.length ? data.edities[0].editie : '');
        bouwRijen(null);
        teken();
        tekenExtras(extraVak);
      });
    }
    start();
  }

  /* ---------- extra's (aftoppen) ---------- */

  function tekenExtras(doel) {
    var bericht = maakBericht();
    var open = null;   // null = lijst, '' = nieuw, anders het id
    function teken() {
      leeg(doel);
      if (!data.extras) return;   // het script kent nog geen extra's
      var sectie = paneel('Aftoppen (extra’s)');
      doel.appendChild(sectie);
      sectie.appendChild(bericht.el);
      if (open !== null) {
        var x = null;
        data.extras.forEach(function (e) { if (e.id === open) x = e; });
        sectie.appendChild(formulier(x));
        return;
      }
      sectie.appendChild(m('p', 'hulp', 'Buren kunnen elke pizza hiermee laten aftoppen. Alleen een extra die aan staat en een prijs heeft, is te bestellen.'));
      var lijst = m('ul', 'kk-instel-lijst');
      data.extras.forEach(function (e) {
        var aan = e.aan && e.prijs;
        var li = m('li', 'kk-instel-rij' + (aan ? ' kk-aan' : ''));
        var t = m('div', 'kk-instel-tekst');
        var naam = m('div', 'kk-menu-naam', e.naam);
        naam.appendChild(m('span', 'kk-badge ' + (aan ? 'kk-badge-actief' : 'kk-badge-uit'), aan ? 'Aan' : 'Uit'));
        var icoon = Iconen.rij({ dieren: e.dier ? [e.dier] : [] });
        if (icoon) naam.insertBefore(icoon, naam.lastChild);
        fotoInLijst(naam, 'extra-' + e.id, e.naam, '', teken);
        t.appendChild(naam);
        t.appendChild(m('div', 'kk-menu-allergenen', (e.prijs ? '€ ' + e.prijs : 'Nog geen prijs') +
          (e.allergenen.length ? ' · ' + allergeenLabels(e.allergenen).join(', ') : '')));
        li.appendChild(t);
        var acties = m('div', 'kk-menu-acties');
        var b = knop('Bewerken', '', function () { open = e.id; bericht.wis(); teken(); });
        b.setAttribute('aria-label', e.naam + ' bewerken');
        acties.appendChild(b);
        li.appendChild(acties);
        lijst.appendChild(li);
      });
      sectie.appendChild(lijst);
      sectie.appendChild(knop('+ Nieuwe extra', '', function () { open = ''; bericht.wis(); teken(); }));
    }
    function formulier(x) {
      var vorm = m('form', 'kk-recept-form');
      vorm.noValidate = true;
      var velden = {
        naam: veld('Naam', tekstInvoer('text', x ? x.naam : '', { maxlength: '40' })),
        vraag: veld('Vraag op de bestelpagina', tekstInvoer('text', x ? x.vraag : '', { maxlength: '80', placeholder: 'Aftoppen met …?' }), null, true),
        prijs: veld('Prijs in euro', tekstInvoer('text', x ? x.prijs : '', { inputmode: 'decimal', placeholder: '2,50' }))
      };
      var dier = document.createElement('select');
      (data.dieren || ['']).forEach(function (d) { var o = m('option', '', d || 'geen'); o.value = d; dier.appendChild(o); });
      dier.value = x ? x.dier : '';
      velden.dier = veld('Diersoort', dier);
      velden.ingredienten = veld('Ingrediënten per portie', tekstInvoer('text', x ? x.ingredienten : '', { maxlength: '200' }),
        'Voor de inkooplijst, met hoeveelheid. Bijvoorbeeld: Prosciutto Crudo 40; rucola 10', true);
      ['naam', 'vraag', 'prijs', 'dier', 'ingredienten'].forEach(function (k) { vorm.appendChild(velden[k].wrap); });
      var foto = x ? fotoBlok('extra-' + x.id, x.naam) : null;
      if (foto) vorm.insertBefore(foto.el, velden.vraag.wrap);
      var kiezer = allergenenKiezer(x ? x.allergenen : []);
      vorm.appendChild(kiezer.el);
      var aan = vink('Aan (te bestellen)', x ? x.aan : false);
      vorm.appendChild(aan.label);
      var rij = m('div', 'kk-rij-knoppen kk-vorm-knoppen');
      var op = knop('Opslaan', 'kk-geel'); op.type = 'submit';
      rij.appendChild(op);
      rij.appendChild(knop('Annuleren', '', function () { open = null; bericht.wis(); teken(); }));
      vorm.appendChild(rij);
      vorm.addEventListener('submit', function (ev) {
        ev.preventDefault();
        Object.keys(velden).forEach(function (k) { velden[k].fout(''); });
        bericht.wis();
        if (foto && foto.heeftKeuze()) { foto.meld('Bewaar eerst de nieuwe foto, of kies Annuleren.'); return; }
        op.disabled = true;
        vraag({ actie: 'beheerExtraOpslaan', extra: {
          id: x ? x.id : '', naam: velden.naam.invoer.value, vraag: velden.vraag.invoer.value, prijs: velden.prijs.invoer.value,
          dier: dier.value, ingredienten: velden.ingredienten.invoer.value, allergenen: kiezer.waarde(), aan: aan.invoer.checked
        } }).then(function (a) {
          op.disabled = false;
          if (!a) return;
          if (a.ok) { data = a; open = null; bericht.zet('Opgeslagen.', 'succes'); teken(); return; }
          if (a.code === 'ONGELDIG' && a.fouten) {
            var overig = [];
            Object.keys(a.fouten).forEach(function (k) { if (velden[k]) velden[k].fout(a.fouten[k]); else overig.push(a.fouten[k]); });
            if (overig.length) bericht.zet(overig.join(' '), 'fout');
            return;
          }
          bericht.zet(foutTekst(a), 'fout');
        });
      });
      return vorm;
    }
    teken();
  }

  function dierWaarschuwing(dieet, dieren) {
    return '⚠ Dit recept staat op ' + dieet + ' maar ook op ' + dieren.map(function (d) { return Iconen.namen[d].toLowerCase(); }).join(', ') + '. Klopt dat?';
  }

  // Het receptformulier. klaar(waarschuwingen, tekst) na opslaan; annuleer() bij Annuleren.
  function receptFormulier(recept, klaar, annuleer) {
    var nieuw = !recept;
    var vorm = m('form', 'kk-paneel kk-recept-form');
    vorm.noValidate = true;
    vorm.appendChild(m('h2', 'kk-paneel-kop', nieuw ? 'Nieuw recept' : 'Recept bewerken'));
    var bericht = maakBericht();
    vorm.appendChild(bericht.el);

    var naam = veld('Naam', tekstInvoer('text', recept ? recept.naam : '', { maxlength: '80' }));
    var idVeld = null;
    var idAangepast = false;
    if (nieuw) {
      idVeld = veld('Code', tekstInvoer('text', '', { maxlength: '40', autocapitalize: 'none' }), 'Korte code in kleine letters, bijvoorbeeld quattro-formaggi. Kan later niet meer gewijzigd worden.');
      idVeld.invoer.addEventListener('input', function () { idAangepast = true; });
      naam.invoer.addEventListener('input', function () { if (!idAangepast) idVeld.invoer.value = maakSlug(naam.invoer.value); });
    }
    var dieet = document.createElement('select');
    [['', 'Geen (bevat vlees of vis)'], ['vega', 'Vega'], ['vegan', 'Vegan']].forEach(function (x) { var o = m('option', '', x[1]); o.value = x[0]; dieet.appendChild(o); });
    dieet.value = recept ? recept.dieet : '';
    var dv = veld('Dieet', dieet);
    var kopRij = m('div', 'kk-twee');
    kopRij.appendChild(naam.wrap);
    kopRij.appendChild(nieuw ? idVeld.wrap : dv.wrap);
    vorm.appendChild(kopRij);
    if (nieuw) vorm.appendChild(dv.wrap);

    var omschr = document.createElement('textarea');
    omschr.rows = 2; omschr.maxLength = 300; omschr.value = recept ? recept.omschrijving : '';
    var ov = veld('Omschrijving', omschr);
    vorm.appendChild(ov.wrap);

    var foto = nieuw ? null : fotoBlok('pizza-' + recept.id, recept.naam);
    if (foto) vorm.appendChild(foto.el);
    else if (nieuw) vorm.appendChild(m('p', 'hulp', 'Sla het recept eerst op; daarna kun je in de lijst een foto toevoegen.'));

    // ingrediëntregels
    var ingFs = m('fieldset', 'veld kk-ingredienten');
    ingFs.appendChild(m('legend', '', 'Ingrediënten'));
    var rijenBox = m('div', 'kk-ing-rijen');
    ingFs.appendChild(rijenBox);
    var ingFout = m('p', 'veldfout'); ingFout.setAttribute('role', 'alert'); ingFout.hidden = true;
    ingFs.appendChild(ingFout);
    var rijen = [];

    // Lijntjes op de foto: achter elk ingrediënt een vinkje. Kan alleen bij een pizza met een foto op de plank (daar is de plek van de ingrediënten bekend).
    var opPlank = !nieuw && typeof PLANKEN !== 'undefined' && !!PLANKEN[recept.id] && !(data.fotos || {})['pizza-' + recept.id];
    var lijnGekozen = !!(recept && recept.lijntjes); // eerder opgeslagen, of nu iets aangeklikt
    var lijnHulp = null;
    if (opPlank) {
      lijnHulp = m('p', 'hulp kk-lijn-hulp', '');
      lijnHulp.setAttribute('aria-live', 'polite');
      ingFs.insertBefore(lijnHulp, rijenBox);
    } else if (!nieuw) {
      ingFs.insertBefore(m('p', 'hulp kk-lijn-hulp', 'Lijntjes naar de ingrediënten kunnen alleen bij de foto’s op de houten plank, niet bij een eigen foto of een pizza zonder foto.'), rijenBox);
    }
    function lijnenAan() { return rijen.filter(function (r) { return r.lijn && r.lijn.checked && r.sel.value && r.sel.value !== NIEUW_ING; }); }
    function toonLijnen() {
      if (!opPlank) return;
      var n = lijnenAan().length;
      rijen.forEach(function (r) { r.lijn.disabled = !r.lijn.checked && n >= LIJNTJES_MAX; r.lijn.setAttribute('aria-label', 'Lijntje op de foto naar ' + (ingredientVan(r.sel.value) ? r.sel.value : 'dit ingrediënt')); r.lijn.parentNode.classList.toggle('kk-uit', r.lijn.disabled); });
      lijnHulp.textContent = 'Zet een vinkje bij wat een lijntje op de foto krijgt. ' + n + ' van de ' + LIJNTJES_MAX + ' gekozen' + (n >= LIJNTJES_MAX ? '. Haal er eerst een weg als je een andere wilt.' : '.');
    }

    function vulSelect(r, huidig) {
      var sel = r.sel;
      leeg(sel);
      var p = m('option', '', 'Kies ingrediënt…'); p.value = ''; sel.appendChild(p);
      var bekend = false;
      var lijst = (data.ingredienten || []).slice().sort(function (x, y) { return x.ingredient.localeCompare(y.ingredient, 'nl'); });
      lijst.forEach(function (i) {
        var o = m('option', '', i.ingredient); o.value = i.ingredient; sel.appendChild(o);
        if (i.ingredient === huidig) bekend = true;
      });
      if (huidig && !bekend) { var u = m('option', '', huidig + ' (onbekend)'); u.value = huidig; sel.appendChild(u); }
      var n = m('option', '', '+ Nieuw ingrediënt…'); n.value = NIEUW_ING; sel.appendChild(n);
      sel.value = huidig || '';
    }
    function eenheidTekst(r) {
      var i = ingredientVan(r.sel.value);
      r.eenheid.textContent = i ? i.eenheid : '';
      r.allerg.hidden = !i;
    }
    function sluitInline(r) { if (r.inline) { r.inline.parentNode.removeChild(r.inline); r.inline = null; } }
    function openInline(r, bestaand) {
      sluitInline(r);
      r.inline = ingredientFormulier(bestaand, function (naamOpgeslagen) {
        sluitInline(r);
        rijen.forEach(function (x) { var h = x === r ? naamOpgeslagen : x.sel.value; if (h === NIEUW_ING) h = ''; vulSelect(x, h); eenheidTekst(x); });
        r.vorigeWaarde = naamOpgeslagen;
        bericht.zet('Ingrediënt ' + naamOpgeslagen + ' opgeslagen.', 'succes');
      }, function () {
        sluitInline(r);
        if (r.sel.value === NIEUW_ING) { vulSelect(r, r.vorigeWaarde || ''); eenheidTekst(r); }
      });
      r.rij.parentNode.insertBefore(r.inline, r.rij.nextSibling);
      var eerste = r.inline.querySelector('input'); if (eerste && !bestaand) eerste.focus();
    }
    // begin: de opgeslagen vinkjes, anders wat er nu vanzelf op de bestelpagina staat
    var lijnVanzelf = opPlank && !recept.lijntjes ? lijntjesVan(recept.id, recept.omschrijving, null) : [];
    function lijnStart(ingredient) {
      if (!ingredient) return false;
      if (recept.lijntjes) return recept.lijntjes.indexOf(ingredient) !== -1;
      return lijnVanzelf.some(function (punt) { return new RegExp(punt[5]).test(ingredient.toLowerCase()); });
    }
    function voegRegelToe(ingredient, hoeveelheid) {
      var r = { vorigeWaarde: ingredient || '', inline: null };
      r.rij = m('div', 'kk-ing-rij');
      r.sel = document.createElement('select');
      r.sel.id = nieuweId('ing'); r.sel.setAttribute('aria-label', 'Ingrediënt');
      r.aantal = tekstInvoer('number', hoeveelheid === undefined ? '' : hoeveelheid, { min: '0', step: 'any', inputmode: 'decimal', 'aria-label': 'Hoeveelheid' });
      r.eenheid = m('span', 'kk-ing-eenheid', '');
      r.allerg = knop('allergenen', 'kk-stil kk-link', function () { var i = ingredientVan(r.sel.value); if (i) openInline(r, i); });
      r.allerg.setAttribute('aria-label', 'Allergenen van dit ingrediënt bewerken');
      var weg = knop('×', 'kk-stil kk-pijl', function () {
        sluitInline(r);
        rijen.splice(rijen.indexOf(r), 1);
        r.rij.parentNode.removeChild(r.rij);
        toonLijnen();
      });
      weg.setAttribute('aria-label', 'Regel verwijderen');
      r.sel.addEventListener('change', function () {
        if (r.sel.value === NIEUW_ING) { openInline(r, null); }
        else { sluitInline(r); r.vorigeWaarde = r.sel.value; eenheidTekst(r); }
      });
      if (opPlank) {
        var lijn = vink('Lijntje', lijnStart(ingredient), function () { lijnGekozen = true; toonLijnen(); });
        lijn.label.className += ' kk-lijn';
        r.rij.className += ' met-lijn';
        r.lijn = lijn.invoer;
        r.lijnLabel = lijn.label;
      }
      [r.sel, r.aantal, r.eenheid, r.lijnLabel, r.allerg, weg].filter(Boolean).forEach(function (x) { r.rij.appendChild(x); });
      rijenBox.appendChild(r.rij);
      rijen.push(r);
      vulSelect(r, ingredient || '');
      eenheidTekst(r);
      return r;
    }
    if (recept && recept.regels && recept.regels.length) recept.regels.forEach(function (x) { voegRegelToe(x.ingredient, x.hoeveelheid); });
    else voegRegelToe('', '');
    toonLijnen();
    vorm.addEventListener('change', toonLijnen);
    ingFs.appendChild(knop('+ Regel toevoegen', '', function () { var r = voegRegelToe('', ''); toonLijnen(); r.sel.focus(); }));
    vorm.appendChild(ingFs);

    // allergenen: alleen lezen (volgen uit de ingrediënten)
    var alTekst = m('p', 'kk-menu-allergenen kk-recept-allergenen');
    function toonAllergenen() {
      var set = {};
      rijen.forEach(function (r) { var i = ingredientVan(r.sel.value); if (i) i.allergenen.forEach(function (s) { set[s] = true; }); });
      var namen = allergeenLabels(Object.keys(set));
      var volgorde = (data.allergenen || []).map(function (x) { return x.label; });
      namen.sort(function (x, y) { return volgorde.indexOf(x) - volgorde.indexOf(y); });
      alTekst.textContent = 'Allergenen (volgen uit de ingrediënten): ' + (namen.length ? namen.join(', ') : 'geen');
    }
    toonAllergenen();
    vorm.addEventListener('change', toonAllergenen);
    vorm.appendChild(alTekst);

    // diersoort (voor de icoontjes): vinkjes; tot het opslaan een voorstel op basis van de ingrediënten
    var dierFs = m('fieldset', 'veld kk-dieren');
    dierFs.appendChild(m('legend', '', 'Icoontjes: vlees, vis of pittig'));
    var dierHint = m('p', 'kk-dier-voorstel', 'Voorgesteld, controleer even (sommige salami is rund).');
    dierFs.appendChild(dierHint);
    var dierRaster = m('div', 'kk-allergenen-raster');
    var dierAangepast = !!(recept && recept.dierenOpgeslagen);
    var dierVakjes = DIEREN.map(function (d) {
      var v = vink(d.label, !!recept && (recept.dieren || []).indexOf(d.sleutel) !== -1, function () { dierAangepast = true; });
      v.invoer.value = d.sleutel;
      dierRaster.appendChild(v.label);
      return v.invoer;
    });
    dierFs.appendChild(dierRaster);
    var pittigAangepast = !!(recept && recept.pittigOpgeslagen);
    var pittig = vink('Pittig (pepertje achter de naam)', !!(recept && recept.pittig), function () { pittigAangepast = true; });
    dierFs.appendChild(pittig.label);
    var dierLet = m('p', 'veldfout'); dierLet.setAttribute('role', 'alert');
    dierFs.appendChild(dierLet);
    vorm.appendChild(dierFs);
    function gekozenDieren() { return dierVakjes.filter(function (i) { return i.checked; }).map(function (i) { return i.value; }); }
    function toonDieren() {
      if (!dierAangepast) {
        var voorstel = stelDierenVoor(rijen.map(function (r) { return { ingredient: r.sel.value }; }));
        dierVakjes.forEach(function (i) { i.checked = voorstel.indexOf(i.value) !== -1; });
      }
      if (!pittigAangepast) pittig.invoer.checked = stelPittigVoor(rijen.map(function (r) { return { ingredient: r.sel.value }; }));
      dierHint.hidden = !!(recept && recept.dierenOpgeslagen);
      var botst = dieet.value && gekozenDieren().length;
      dierLet.textContent = botst ? dierWaarschuwing(dieet.value, gekozenDieren()) : '';
      dierLet.hidden = !botst;
    }
    toonDieren();
    vorm.addEventListener('change', toonDieren);

    var actief = vink('Recept is actief (kan op het menu gezet worden)', recept ? recept.actief : true);
    vorm.appendChild(actief.label);

    var knoppen = m('div', 'kk-rij-knoppen kk-vorm-knoppen');
    var opslaan = knop('Opslaan', 'kk-geel');
    opslaan.type = 'submit';
    knoppen.appendChild(opslaan);
    knoppen.appendChild(knop('Annuleren', '', function () { annuleer(); }));
    vorm.appendChild(knoppen);

    vorm.addEventListener('submit', function (ev) {
      ev.preventDefault();
      [naam, ov, dv].forEach(function (x) { x.fout(''); });
      if (idVeld) idVeld.fout('');
      ingFout.hidden = true; bericht.wis();
      if (foto && foto.heeftKeuze()) { foto.meld('Bewaar eerst de nieuwe foto, of kies Annuleren.'); return; }
      var regels = [];
      rijen.forEach(function (r) {
        if (!r.sel.value || r.sel.value === NIEUW_ING) return;
        var o = { ingredient: r.sel.value };
        if (String(r.aantal.value).trim() !== '') o.hoeveelheid = Number(String(r.aantal.value).replace(',', '.'));
        regels.push(o);
      });
      var r = {
        id: nieuw ? idVeld.invoer.value : recept.id, naam: naam.invoer.value,
        categorie: recept && recept.categorie ? recept.categorie : 'Klassiek', // categorieën worden nergens getoond; de kolom blijft ongewijzigd
        dieet: dieet.value, dieren: gekozenDieren(), pittig: pittig.invoer.checked, omschrijving: omschr.value, ingredienten: regels, actief: actief.invoer.checked
      };
      if (opPlank && lijnGekozen) r.lijntjes = lijnenAan().map(function (x) { return x.sel.value; });
      var verzoek = { actie: 'beheerReceptOpslaan', recept: r };
      if (nieuw) verzoek.nieuw = true;
      opslaan.disabled = true;
      vraag(verzoek).then(function (a) {
        opslaan.disabled = false;
        if (!a) return;
        if (a.ok) { data = a; klaar(a.waarschuwingen || [], 'Recept ' + r.naam.trim() + ' opgeslagen.'); return; }
        if (a.code === 'ONGELDIG' && a.fouten) {
          var overig = [];
          Object.keys(a.fouten).forEach(function (k) {
            if (k === 'naam') naam.fout(a.fouten[k]);
            else if (k === 'id' && idVeld) idVeld.fout(a.fouten[k]);
            else if (k === 'dieet') dv.fout(a.fouten[k]);
            else if (k === 'omschrijving') ov.fout(a.fouten[k]);
            else if (k === 'ingredienten') { ingFout.textContent = a.fouten[k]; ingFout.hidden = false; }
            else overig.push(a.fouten[k]);
          });
          if (overig.length) bericht.zet(overig.join(' '), 'fout');
          return;
        }
        bericht.zet(foutTekst(a), 'fout');
      });
    });
    return vorm;
  }

  /* ================== SCHERM INSTELLINGEN ================== */

  var EDITIE_VELDEN = [
    ['titel', 'Titel', 'text', {}],
    ['datum', 'Datum', 'date', {}],
    ['eersteKwartier', 'Eerste kwartier', 'time', { step: '900' }],
    ['laatsteKwartier', 'Laatste kwartier', 'time', { step: '900' }],
    ['bestellenTot', 'Bestellen kan tot', 'datetime-local', {}],
    ['zachteGrens', 'Zachte grens (pizza’s per kwartier)', 'number', { min: '1', step: '1' }],
    ['hardeGrens', 'Harde grens (pizza’s per kwartier)', 'number', { min: '1', step: '1' }],
    ['maxPerBestelling', 'Maximaal per bestelling', 'number', { min: '1', step: '1' }],
    ['maxPizzas', 'Maximum aantal pizza’s (optioneel)', 'number', { min: '1', step: '1' }, 'Laat leeg als je niet wilt begrenzen. Als dit aantal bereikt is, ziet de bestelpagina ‘Helaas, de pizza’s zijn op.’'],
    ['tikkieUrl', 'Betaallink (ING of Tikkie)', 'url', { inputmode: 'url' }],
    ['adres', 'Adres', 'text', {}],
    ['contactEmail', 'Contact e-mail', 'email', { inputmode: 'email' }]
  ];

  function tekenInstellingen(root) {
    menuApi = null;
    leeg(root);
    root.appendChild(m('h2', 'kk-beheer-kop', 'Instellingen'));
    var avonden = paneel('Avonden');
    var leden = paneel('Keukenleden');
    var interesse = paneel('Interesse');
    var mails = paneel('Mails');
    root.appendChild(avonden); root.appendChild(leden); root.appendChild(interesse); root.appendChild(mails);

    var avondenBericht = maakBericht();
    var ledenBericht = maakBericht();
    var interesseBericht = maakBericht();
    var mailsBericht = maakBericht();

    function tekenAlles() { tekenAvonden(); tekenLeden(); tekenInteresse(); tekenMails(); }

    /* ----- avonden ----- */
    var bewerk = null;      // null = lijst, { nieuw:bool, editie:obj }
    function tekenAvonden() {
      leeg(avonden);
      avonden.appendChild(m('h2', 'kk-paneel-kop', 'Avonden'));
      avonden.appendChild(avondenBericht.el);
      if (bewerk) { avonden.appendChild(editieFormulier()); return; }
      avonden.appendChild(m('p', 'hulp', 'Op één avond tegelijk kunnen buren bestellen: de avond die op actief staat.'));
      var lijst = m('ul', 'kk-instel-lijst');
      (data.edities || []).forEach(function (e) {
        var li = m('li', 'kk-instel-rij' + (e.actief ? ' kk-aan' : ''));
        var t = m('div', 'kk-instel-tekst');
        var naam = m('div', 'kk-menu-naam', (e.titel || e.editie) + ' – ' + e.datum);
        if (e.actief) naam.appendChild(m('span', 'kk-badge kk-badge-actief', 'Actief'));
        t.appendChild(naam);
        t.appendChild(m('div', 'kk-menu-allergenen', e.eersteKwartier + '–' + e.laatsteKwartier + ' · bestellen tot ' + e.bestellenTot + ' · code ' + e.editie + (e.maxPizzas ? ' · max ' + e.maxPizzas + ' pizza’s' : '')));
        (e.meldingen || []).forEach(function (x) { t.appendChild(m('div', 'kk-instel-melding', '⚠ ' + x)); });
        li.appendChild(t);
        var acties = m('div', 'kk-menu-acties');
        if (!e.actief) acties.appendChild(knop('Zet op actief', 'kk-geel', function () { zetActief(e); }));
        acties.appendChild(knop('Bewerken', '', function () { bewerk = { nieuw: false, editie: e }; avondenBericht.wis(); tekenAvonden(); }));
        li.appendChild(acties);
        lijst.appendChild(li);
      });
      if (!(data.edities || []).length) lijst.appendChild(m('li', 'kk-leeg', 'Er is nog geen avond.'));
      avonden.appendChild(lijst);
      var nieuw = knop('+ Nieuwe avond', '', function () { bewerk = { nieuw: true, editie: null }; avondenBericht.wis(); tekenAvonden(); });
      avonden.appendChild(nieuw);
      if ((data.edities || []).some(function (x) { return x.actief; })) {
        var uit = knop('Zet uit (geen actieve avond)', '', zetUit);
        uit.classList.add('kk-knop-uit');
        avonden.appendChild(uit);
      }
    }
    function zetUit() {
      avondenBericht.wis();
      vraag({ actie: 'beheerGeenActief' }).then(function (a) {
        if (!a) return;
        if (a.ok) { data = a; tekenAvonden(); avondenBericht.zet('Er is nu geen actieve avond: buren kunnen niet bestellen.', 'succes'); return; }
        avondenBericht.zet(foutTekst(a), 'fout');
      });
    }
    function zetActief(e) {
      avondenBericht.wis();
      vraag({ actie: 'beheerEditieActief', editie: e.editie }).then(function (a) {
        if (!a) return;
        if (a.ok) { data = a; tekenAvonden(); avondenBericht.zet('Avond ' + e.editie + ' staat nu op actief: buren kunnen bestellen.', 'succes'); return; }
        avondenBericht.zet(foutTekst(a), 'fout');
      });
    }
    function editieFormulier() {
      var e = bewerk.editie;
      var voorbeeld = e || (data.edities || []).filter(function (x) { return x.actief; })[0] || (data.edities || [])[0] || {};
      var vorm = m('form', 'kk-recept-form kk-editie-form');
      vorm.noValidate = true;
      vorm.appendChild(m('h3', 'kk-kleinkop', bewerk.nieuw ? 'Nieuwe avond' : 'Avond bewerken'));
      var bericht = maakBericht();
      vorm.appendChild(bericht.el);
      var velden = {};
      var raster = m('div', 'kk-editie-raster');
      var idV = null;
      if (bewerk.nieuw) {
        idV = veld('Code', tekstInvoer('text', '', { maxlength: '40', autocapitalize: 'none', placeholder: '2027-03' }), 'Kleine letters, cijfers en streepjes. Kan later niet gewijzigd worden.');
        raster.appendChild(idV.wrap);
      }
      var standaard = { titel: 'Pizza-avond', eersteKwartier: '17:00', laatsteKwartier: '19:15', zachteGrens: 20, hardeGrens: 30, maxPerBestelling: 8 };
      EDITIE_VELDEN.forEach(function (d) {
        var sleutel = d[0], waarde;
        if (e) waarde = e[sleutel];
        else if (standaard[sleutel] !== undefined) waarde = standaard[sleutel];
        else if (sleutel === 'adres' || sleutel === 'tikkieUrl' || sleutel === 'contactEmail') waarde = voorbeeld[sleutel];
        if (sleutel === 'bestellenTot' && waarde) waarde = String(waarde).replace(' ', 'T');
        if (waarde === null || waarde === undefined) waarde = '';
        var optioneel = sleutel === 'maxPizzas';
        var v = veld(optioneel ? 'Maximum aantal pizza’s' : d[1], tekstInvoer(d[2], waarde, d[3]), d[4], optioneel);
        if (sleutel === 'maxPizzas') v.wrap.classList.add('kk-breed');
        velden[sleutel] = v;
        raster.appendChild(v.wrap);
      });
      vorm.appendChild(raster);
      var rij = m('div', 'kk-rij-knoppen kk-vorm-knoppen');
      var op = knop('Opslaan', 'kk-geel'); op.type = 'submit';
      rij.appendChild(op);
      rij.appendChild(knop('Annuleren', '', function () { bewerk = null; tekenAvonden(); }));
      vorm.appendChild(rij);
      vorm.addEventListener('submit', function (ev) {
        ev.preventDefault();
        Object.keys(velden).forEach(function (k) { velden[k].fout(''); });
        if (idV) idV.fout('');
        bericht.wis();
        var o = {};
        EDITIE_VELDEN.forEach(function (d) {
          var w = velden[d[0]].invoer.value;
          if (d[2] === 'number') o[d[0]] = String(w).trim() === '' ? '' : Number(w);
          else o[d[0]] = w;
        });
        o.editie = bewerk.nieuw ? idV.invoer.value : e.editie;
        var verzoek = { actie: 'beheerEditieOpslaan', editie: o };
        if (bewerk.nieuw) verzoek.nieuw = true;
        op.disabled = true;
        vraag(verzoek).then(function (a) {
          op.disabled = false;
          if (!a) return;
          if (a.ok) { data = a; bewerk = null; tekenAvonden(); avondenBericht.zet('Avond ' + o.editie + ' opgeslagen.', 'succes'); return; }
          if (a.code === 'ONGELDIG' && a.fouten) {
            var overig = [];
            Object.keys(a.fouten).forEach(function (k) {
              if (k === 'editie' && idV) idV.fout(a.fouten[k]);
              else if (velden[k]) velden[k].fout(a.fouten[k]);
              else overig.push(a.fouten[k]);
            });
            if (overig.length) bericht.zet(overig.join(' '), 'fout');
            return;
          }
          bericht.zet(foutTekst(a), 'fout');
        });
      });
      return vorm;
    }

    /* ----- keukenleden ----- */
    function tekenLeden() {
      leeg(leden);
      leden.appendChild(m('h2', 'kk-paneel-kop', 'Keukenleden'));
      leden.appendChild(m('p', 'hulp', 'Wie met Google mag inloggen in de keuken.'));
      leden.appendChild(ledenBericht.el);
      var lijst = m('ul', 'kk-instel-lijst');
      (data.keukenleden || []).forEach(function (l) {
        var li = m('li', 'kk-instel-rij' + (l.actief ? '' : ' kk-inactief'));
        var t = m('div', 'kk-instel-tekst');
        var naam = m('div', 'kk-menu-naam', l.naam || l.email);
        if (l.jij) naam.appendChild(m('span', 'kk-badge', 'Jij'));
        naam.appendChild(m('span', 'kk-badge ' + (l.actief ? 'kk-badge-actief' : 'kk-badge-uit'), l.actief ? 'Actief' : 'Niet actief'));
        t.appendChild(naam);
        if (l.naam) t.appendChild(m('div', 'kk-menu-allergenen', l.email));
        li.appendChild(t);
        var acties = m('div', 'kk-menu-acties');
        var b = knop(l.actief ? 'Zet uit' : 'Zet aan', '', function () {
          ledenBericht.wis();
          vraag({ actie: 'beheerLidActief', email: l.email, actief: !l.actief }).then(function (a) {
            if (!a) return;
            if (a.ok) { data = a; tekenLeden(); return; }
            ledenBericht.zet(foutTekst(a), 'fout');
          });
        });
        acties.appendChild(b);
        li.appendChild(acties);
        lijst.appendChild(li);
      });
      leden.appendChild(lijst);

      var vorm = m('form', 'kk-lid-form');
      vorm.noValidate = true;
      var email = veld('E-mailadres (Google-account)', tekstInvoer('email', '', { inputmode: 'email', autocapitalize: 'none' }));
      var naam = veld('Naam', tekstInvoer('text', '', { maxlength: '80' }), null, true);
      var rij = m('div', 'kk-twee'); rij.appendChild(email.wrap); rij.appendChild(naam.wrap);
      vorm.appendChild(rij);
      var op = knop('Lid toevoegen', 'kk-geel'); op.type = 'submit';
      vorm.appendChild(op);
      vorm.addEventListener('submit', function (ev) {
        ev.preventDefault();
        email.fout(''); naam.fout(''); ledenBericht.wis();
        op.disabled = true;
        vraag({ actie: 'beheerLidOpslaan', lid: { email: email.invoer.value, naam: naam.invoer.value } }).then(function (a) {
          op.disabled = false;
          if (!a) return;
          if (a.ok) { data = a; tekenLeden(); ledenBericht.zet('Opgeslagen.', 'succes'); return; }
          if (a.code === 'ONGELDIG' && a.fouten) {
            var overig = [];
            Object.keys(a.fouten).forEach(function (k) {
              if (k === 'email') email.fout(a.fouten[k]); else if (k === 'naam') naam.fout(a.fouten[k]); else overig.push(a.fouten[k]);
            });
            if (overig.length) ledenBericht.zet(overig.join(' '), 'fout');
            return;
          }
          ledenBericht.zet(foutTekst(a), 'fout');
        });
      });
      leden.appendChild(vorm);
    }

    /* ----- interesse ----- */
    function tekenInteresse() {
      leeg(interesse);
      interesse.appendChild(m('h2', 'kk-paneel-kop', 'Interesse'));
      var n = data.interesseAantal || 0;
      interesse.appendChild(m('p', 'kk-interesse-aantal', n === 1 ? '1 buur wil horen over een volgende avond.' : n + ' buren willen horen over een volgende avond.'));
      interesse.appendChild(interesseBericht.el);
      var vak = m('div', 'kk-interesse-vak');
      var kopieer = knop('Kopieer e-mailadressen', 'kk-geel', function () {
        interesseBericht.wis(); leeg(vak);
        kopieer.disabled = true;
        vraag({ actie: 'beheerInteresseLijst' }).then(function (a) {
          kopieer.disabled = false;
          if (!a) return;
          if (!a.ok) { interesseBericht.zet(foutTekst(a), 'fout'); return; }
          var tekst = (a.emails || []).join(', ');
          if (!a.emails || !a.emails.length) { interesseBericht.zet('Er zijn nog geen e-mailadressen.', 'info'); return; }
          kopieerTekst(tekst, vak).then(function (gelukt) {
            if (gelukt) interesseBericht.zet(a.emails.length + ' e-mailadres' + (a.emails.length === 1 ? '' : 'sen') + ' gekopieerd. Plak ze in het Bcc-veld van je mail.', 'succes');
            else interesseBericht.zet('Kopiëren lukt hier niet automatisch. De adressen staan hieronder geselecteerd: kopieer ze met de hand.', 'waarschuwing');
          });
        });
      });
      interesse.appendChild(kopieer);
      interesse.appendChild(vak);
      interesse.appendChild(Adressen.blok({ vraag: vraag, foutTekst: foutTekst, kopieer: kopieerTekst }));
    }

    /* ----- mails ----- */
    var mailBewerk = null;  // null = lijst, anders de soort die open staat
    function tekenMails() {
      leeg(mails);
      mails.appendChild(m('h2', 'kk-paneel-kop', 'Mails'));
      mails.appendChild(mailsBericht.el);
      if (mailBewerk) {
        var open = null;
        (data.mailteksten || []).forEach(function (x) { if (x.soort === mailBewerk) open = x; });
        if (open) { mails.appendChild(mailFormulier(open)); return; }
        mailBewerk = null;
      }
      mails.appendChild(m('p', 'hulp', 'De mails die buren van ons krijgen. Je past het onderwerp en de tekst aan; de pizza’s, het bedrag en de links komen er altijd automatisch bij.'));
      var lijst = m('ul', 'kk-instel-lijst');
      (data.mailteksten || []).forEach(function (x) {
        var li = m('li', 'kk-instel-rij' + (x.aangepast ? ' kk-aan' : ''));
        var t = m('div', 'kk-instel-tekst');
        var naam = m('div', 'kk-menu-naam', x.titel);
        if (x.aangepast) naam.appendChild(m('span', 'kk-badge kk-badge-actief', 'Aangepast'));
        t.appendChild(naam);
        t.appendChild(m('div', 'kk-menu-allergenen', x.onderwerp));
        li.appendChild(t);
        var acties = m('div', 'kk-menu-acties');
        acties.appendChild(knop('Bewerken', '', function () { mailBewerk = x.soort; mailsBericht.wis(); tekenMails(); }));
        li.appendChild(acties);
        lijst.appendChild(li);
      });
      mails.appendChild(lijst);
    }
    function mailFormulier(x) {
      var vorm = m('form', 'kk-recept-form kk-mail-form');
      vorm.noValidate = true;
      vorm.appendChild(m('h3', 'kk-kleinkop', x.titel));
      var bericht = maakBericht();
      vorm.appendChild(bericht.el);
      var plaats = '{naam}, {nummer}, {totaal}, {ophalen}, {adres}, {datum}, {contact}';
      var onderwerp = veld('Onderwerp', tekstInvoer('text', x.onderwerp, { maxlength: '150', autocapitalize: 'sentences' }));
      var ta = document.createElement('textarea');
      ta.rows = 8; ta.value = x.tekst; ta.className = 'kk-mail-tekst'; ta.setAttribute('maxlength', '2000');
      var tekst = veld('Tekst', ta, 'Een lege regel start een nieuwe alinea. Je kunt deze plaatshouders gebruiken: ' + plaats + '.');
      vorm.appendChild(onderwerp.wrap);
      vorm.appendChild(tekst.wrap);
      vorm.appendChild(m('p', 'hulp kk-mail-noot', 'Onder je tekst komen automatisch: de pizza’s, het totaal, ophalen, betalen en de persoonlijke link.'));
      var voorbeeld = m('div', 'kk-mail-voorbeeld');
      voorbeeld.hidden = true;
      var rij = m('div', 'kk-rij-knoppen kk-vorm-knoppen');
      var bekijk = knop('Voorbeeld', '');
      var op = knop('Opslaan', 'kk-geel'); op.type = 'submit';
      var terug = knop('Standaardtekst terugzetten', '', function () {
        onderwerp.invoer.value = x.standaardOnderwerp; ta.value = x.standaardTekst;
        onderwerp.fout(''); tekst.fout(''); bericht.zet('De standaardtekst staat erin. Kies Opslaan om hem te bewaren.', 'info');
      });
      rij.appendChild(bekijk); rij.appendChild(op); rij.appendChild(terug);
      rij.appendChild(knop('Annuleren', '', function () { mailBewerk = null; tekenMails(); }));
      vorm.appendChild(rij);
      vorm.appendChild(voorbeeld);
      function invoerWaarden() { return { soort: x.soort, onderwerp: onderwerp.invoer.value, tekst: ta.value }; }
      function toonFouten(a) {
        if (a.code === 'ONGELDIG' && a.fouten) {
          var overig = [];
          Object.keys(a.fouten).forEach(function (k) {
            if (k === 'onderwerp') onderwerp.fout(a.fouten[k]); else if (k === 'tekst') tekst.fout(a.fouten[k]); else overig.push(a.fouten[k]);
          });
          if (overig.length) bericht.zet(overig.join(' '), 'fout');
          return;
        }
        bericht.zet(foutTekst(a), 'fout');
      }
      bekijk.addEventListener('click', function () {
        onderwerp.fout(''); tekst.fout(''); bericht.wis();
        bekijk.disabled = true;
        var v = invoerWaarden(); v.actie = 'beheerMailtekstVoorbeeld';
        vraag(v).then(function (a) {
          bekijk.disabled = false;
          if (!a) return;
          if (!a.ok) { voorbeeld.hidden = true; toonFouten(a); return; }
          leeg(voorbeeld);
          voorbeeld.appendChild(m('p', 'kk-mail-onderwerp', 'Onderwerp: ' + a.onderwerp));
          // de mail staat in een afgeschermd kader: geen scripts, geen formulieren, geen toegang tot deze pagina
          var kader = document.createElement('iframe');
          kader.setAttribute('sandbox', '');
          kader.setAttribute('title', 'Voorbeeld van de mail');
          kader.className = 'kk-mail-kader';
          kader.setAttribute('srcdoc', '<!doctype html><meta charset="utf-8"><body style="margin:12px;background:#fff">' + String(a.html));
          voorbeeld.appendChild(kader);
          voorbeeld.appendChild(m('p', 'hulp', 'Dit is een voorbeeld met een verzonnen bestelling (Mieke, P-012).'));
          voorbeeld.hidden = false;
        });
      });
      vorm.addEventListener('submit', function (ev) {
        ev.preventDefault();
        onderwerp.fout(''); tekst.fout(''); bericht.wis();
        op.disabled = true;
        var v = invoerWaarden(); v.actie = 'beheerMailtekstOpslaan';
        vraag(v).then(function (a) {
          op.disabled = false;
          if (!a) return;
          if (a.ok) { data = a; mailBewerk = null; tekenMails(); mailsBericht.zet('Opgeslagen: ' + x.titel + '.', 'succes'); return; }
          toonFouten(a);
        });
      });
      return vorm;
    }

    // true als gekopieerd. Lukt dat niet, dan komt er een geselecteerd tekstvak in 'vak'.
    function kopieerTekst(tekst, vak) {
      function terugval() {
        var ta = document.createElement('textarea');
        ta.value = tekst; ta.rows = 3; ta.readOnly = true; ta.className = 'kk-interesse-tekst';
        ta.setAttribute('aria-label', 'E-mailadressen');
        vak.appendChild(ta);
        ta.focus(); ta.select();
        var ok = false;
        try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
        if (ok) { vak.removeChild(ta); }
        return ok;
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        return navigator.clipboard.writeText(tekst).then(function () { return true; }, function () { return terugval(); });
      }
      return Promise.resolve(terugval());
    }

    function start() {
      leeg(avonden);
      avonden.appendChild(m('p', 'melding melding-info', 'Laden…'));
      laad().then(function (a) {
        if (!a) return;
        if (!a.ok) {
          leeg(avonden);
          avonden.appendChild(m('p', 'melding melding-fout', foutTekst(a)));
          avonden.appendChild(knop('Opnieuw proberen', 'kk-geel', start));
          return;
        }
        tekenAlles();
      });
    }
    start();
  }

  /* ================== CIJFERS (Avond-scherm) ================== */

  function getalTekst(x) {
    var r = Math.round(x * 10) / 10;
    return String(r).replace('.', ',');
  }
  function euro(c) { return typeof centenNaarTekst === 'function' ? centenNaarTekst(c) : String(c); }

  function tekenCijfers(doel, d) {
    leeg(doel);
    if (!d || !d.ok || d.editie === null) { doel.appendChild(m('p', 'kk-leeg', 'Nog geen cijfers.')); return; }
    var kaarten = m('div', 'kk-cijferkaarten');
    function kaart(label, waarde, extra) {
      var k = m('div', 'kk-cijferkaart');
      k.appendChild(m('div', 'kk-cijfer-label', label));
      k.appendChild(m('div', 'kk-cijfer-waarde', waarde));
      if (extra) k.appendChild(m('div', 'kk-cijfer-extra', extra));
      kaarten.appendChild(k);
    }
    kaart('Bestellingen', String(d.bestellingen));
    kaart('Pizza’s verkocht', d.maximum ? d.verkocht + ' / ' + d.maximum : String(d.verkocht), d.maximum ? 'nog ' + d.resterend + ' tot het maximum' : 'geen maximum ingesteld');
    kaart('Deegballen nodig', String(d.deegballen));
    kaart('Drukste kwartier', d.drukstKwartier ? d.drukstKwartier.label.replace('–', ' – ') : '–', d.drukstKwartier ? d.drukstKwartier.bezet + ' pizza’s' : '');
    doel.appendChild(kaarten);

    var kolommen = m('div', 'kk-cijferkolommen');
    var links = m('div', 'kk-cijferkolom');
    links.appendChild(m('h3', 'kk-kleinkop', 'Per kwartier'));
    var balken = m('ul', 'kk-balken');
    (d.perKwartier || []).forEach(function (k) {
      var li = m('li', 'kk-balkrij');
      li.appendChild(m('span', 'kk-balk-label', k.kwartier));
      var spoor = m('span', 'kk-balk-spoor');
      var vulling = m('span', 'kk-balk-vulling' + (k.bezet >= k.hard ? ' kk-vol' : (k.bezet > k.zacht ? ' kk-oranje' : '')));
      vulling.style.width = Math.min(100, k.hard ? (k.bezet / k.hard) * 100 : 0) + '%';
      spoor.appendChild(vulling);
      var streep = m('span', 'kk-balk-zacht');
      streep.style.left = Math.min(100, k.hard ? (k.zacht / k.hard) * 100 : 0) + '%';
      spoor.appendChild(streep);
      li.appendChild(spoor);
      li.appendChild(m('span', 'kk-balk-aantal', String(k.bezet)));
      balken.appendChild(li);
    });
    links.appendChild(balken);
    links.appendChild(m('p', 'kk-balk-uitleg', 'Balk = pizza’s t.o.v. de harde grens; streepje = zachte grens.'));
    kolommen.appendChild(links);

    var midden = m('div', 'kk-cijferkolom');
    midden.appendChild(m('h3', 'kk-kleinkop', 'Per pizza'));
    var pl = m('ul', 'kk-cijferlijst');
    (d.perPizza || []).forEach(function (p) {
      var li = m('li', '');
      li.appendChild(m('span', '', p.naam));
      li.appendChild(m('b', '', p.aantal + '×'));
      pl.appendChild(li);
    });
    if (!(d.perPizza || []).length) pl.appendChild(m('li', 'kk-leeg', 'Nog geen bestellingen.'));
    midden.appendChild(pl);
    if ((d.perExtra || []).length) {
      midden.appendChild(m('h3', 'kk-kleinkop kk-extra-kop', 'Extra’s'));
      var xl = m('ul', 'kk-cijferlijst');
      d.perExtra.forEach(function (x) {
        var li = m('li', '');
        li.appendChild(m('span', '', x.naam));
        li.appendChild(m('b', '', x.aantal + '×'));
        xl.appendChild(li);
      });
      midden.appendChild(xl);
    }
    kolommen.appendChild(midden);

    var rechts = m('div', 'kk-cijferkolom');
    rechts.appendChild(m('h3', 'kk-kleinkop', 'Inkooplijst'));
    if (!(d.inkooplijst || []).length) rechts.appendChild(m('p', 'kk-leeg', 'Niets in te kopen.'));
    else {
      var tabel = m('table', 'kk-tabel');
      var kop = m('tr');
      ['Ingrediënt', 'Totaal'].forEach(function (t) { var th = m('th', '', t); th.scope = 'col'; kop.appendChild(th); });
      var thead = m('thead'); thead.appendChild(kop); tabel.appendChild(thead);
      var tb = m('tbody');
      d.inkooplijst.forEach(function (i) {
        var tr = m('tr');
        tr.appendChild(m('td', '', i.ingredient));
        tr.appendChild(m('td', 'kk-getal', getalTekst(i.totaal) + ' ' + i.eenheid));
        tb.appendChild(tr);
      });
      tabel.appendChild(tb);
      rechts.appendChild(tabel);
    }
    kolommen.appendChild(rechts);
    doel.appendChild(kolommen);
    doel.appendChild(m('p', 'kk-balk-uitleg', 'Omzet ' + euro(d.omzetCenten) + ' · ontvangen ' + euro(d.ontvangenCenten) + ' · open ' + euro(d.openCenten)));
  }

  return {
    init: function (c) { ctx = c; },
    tekenMenu: tekenMenu,
    tekenInstellingen: tekenInstellingen,
    tekenCijfers: tekenCijfers,
    vuil: function () { return !!(menuApi && menuApi.vuil()); },
    waarschuw: function (ga, terug) { if (menuApi) menuApi.waarschuw(ga, terug); else ga(); },
    wis: function (root) { sluitFotos(); data = null; menuApi = null; leeg(root); }
  };
})();
