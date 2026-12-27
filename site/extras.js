// Extra's van het Avond-scherm: bakvolgorde, betalingen nalopen, herinnering voor de avond en het avondverslag. Alle data via textContent.
// Vereist: geld.js (centenNaarTekst, euroNaarCenten), regels/bakken.js, regels/betalingen.js. keuken.js roept Extras.init aan.
var Extras = (function () {
  var WEERGAVE_SLEUTEL = 'pizzaKeukenWeergave';
  var ctx = null;                  // { stuur, actie, sessieFout, melding, foutTekst, herteken }
  var weergave = 'lijst';          // 'lijst' | 'bakken'
  var betalingenOpen = false;
  var herinnering = null;          // null = dicht, anders het antwoord met de aantallen (of { laden: true })
  var herinneringBezig = false;

  try { if (localStorage.getItem(WEERGAVE_SLEUTEL) === 'bakken') weergave = 'bakken'; } catch (e) { /* dan de gewone lijst */ }

  function el(id) { return document.getElementById(id); }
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
  function bestellingWoord(n) { return n + (n === 1 ? ' bestelling' : ' bestellingen'); }

  /* ---------- bakvolgorde ---------- */

  function zetWeergave(w) {
    weergave = w;
    try { localStorage.setItem(WEERGAVE_SLEUTEL, w); } catch (e) { /* alleen onthouden tot de pagina sluit */ }
    ctx.herteken();
  }

  function tekenBakken(overzicht, nu) {
    var wortel = el('bakken');
    leeg(wortel);
    var lijst = bakOverzicht(overzicht.kwartieren);
    if (!lijst.length) { wortel.appendChild(m('p', 'kk-bak-leeg', 'Niets meer te bakken.')); return; }
    lijst.forEach(function (k) {
      var kaart = m('section', 'kk-bak-kaart' + (k.kwartier === nu ? ' kk-nu' : ''));
      var kop = m('div', 'kk-bak-kop');
      var h = m('h2', '', k.label.replace('–', ' – '));
      if (k.kwartier === nu) h.appendChild(m('span', 'kk-nu-label', 'Nu'));
      kop.appendChild(h);
      kop.appendChild(m('span', 'kk-bak-totaal', k.totaal + (k.totaal === 1 ? ' pizza' : ' pizza’s')));
      kaart.appendChild(kop);
      // dieetwensen eerst, zodat je ze ziet voor je begint
      k.dieet.forEach(function (d) {
        var blok = m('div', 'kk-bak-dieet');
        blok.setAttribute('role', 'note');
        var let_ = m('div', 'kk-bak-dieet-tekst');
        let_.appendChild(m('span', 'kk-waarschuwing', '⚠ '));
        let_.appendChild(document.createTextNode(d.nummer + ': ' + d.tekst));
        blok.appendChild(let_);
        blok.appendChild(m('div', 'kk-bak-dieet-pizzas', d.pizzas.map(function (p) { return p.aantal + '× ' + p.naam; }).join(', ')));
        kaart.appendChild(blok);
      });
      var ul = m('ul', 'kk-bak-soorten');
      k.soorten.forEach(function (s) {
        var li = m('li', 'kk-bak-soort');
        var vlam = m('img', 'kk-bak-vlam');
        vlam.src = vlamVan(s.id); vlam.alt = '';
        li.appendChild(vlam);
        var regel = m('div', 'kk-bak-regel');
        regel.appendChild(m('span', 'kk-bak-aantal', s.aantal + '×'));
        var naam = m('span', 'kk-bak-naam', s.naam);
        s.extras.forEach(function (x) { naam.appendChild(m('span', 'kk-bak-extra', '+ ' + x)); });
        if (s.extras.length) li.className += ' kk-met';
        regel.appendChild(naam);
        li.appendChild(regel);
        var nummers = m('div', 'kk-bak-nummers');
        s.bestellingen.forEach(function (b) {
          nummers.appendChild(m('span', 'kk-bak-nummer' + (b.dieet ? ' kk-let-op' : ''), (b.dieet ? '⚠ ' : '') + b.nummer + (b.aantal > 1 ? ' (' + b.aantal + ')' : '')));
        });
        li.appendChild(nummers);
        ul.appendChild(li);
      });
      kaart.appendChild(ul);
      wortel.appendChild(kaart);
    });
  }

  /* ---------- betalingen nalopen ---------- */

  function bestellingenUit(overzicht) {
    var uit = [];
    (overzicht ? overzicht.kwartieren : []).forEach(function (k) {
      k.bestellingen.forEach(function (b) {
        uit.push({ nummer: b.nummer, naam: b.naam, totaalCenten: euroNaarCenten(b.totaalTekst), betaald: b.betaald, status: b.status });
      });
    });
    return uit;
  }

  function wisBetalingen() {
    el('betalingen-tekst').value = '';
    leeg(el('betalingen-uitkomst'));
  }

  function tekenKoppelingen(betalingen, uitkomst) {
    var doel = el('betalingen-uitkomst');
    leeg(doel);
    if (!betalingen.length) {
      doel.appendChild(m('p', 'kk-betaal-leeg', 'Ik zie geen bedragen in deze tekst. Staat er bij elke betaling een bedrag, zoals € 18,00?'));
      return;
    }
    var vinkjes = [];
    var bevestig = knop('', 'kk-geel', function () {
      var nummers = vinkjes.filter(function (v) { return v.invoer.checked; }).map(function (v) { return v.nummer; });
      if (!nummers.length) return;
      ctx.actie({ actie: 'keukenBetaaldMeerdere', nummers: nummers }, function (a) {
        wisBetalingen();
        ctx.melding(bestellingWoord(a.gezet || 0) + ' op betaald gezet.', 'info');
      });
    });
    function telKnop() {
      var n = vinkjes.filter(function (v) { return v.invoer.checked; }).length;
      bevestig.textContent = 'Zet ' + bestellingWoord(n) + ' op betaald';
      bevestig.disabled = n === 0;
    }
    if (uitkomst.voorstellen.length) {
      doel.appendChild(m('h3', 'kk-kleinkop', 'Voorgestelde koppelingen'));
      doel.appendChild(m('p', 'hulp', '“Zeker” staat al aangevinkt. Kijk bij “controleren” zelf of het klopt en vink dan aan.'));
      var ul = m('ul', 'kk-betaal-lijst');
      uitkomst.voorstellen.forEach(function (v) {
        var li = m('li', '');
        var label = m('label', 'kk-betaal-rij ' + (v.zekerheid === 'zeker' ? 'kk-zeker' : 'kk-controleren'));
        var invoer = document.createElement('input');
        invoer.type = 'checkbox'; invoer.checked = v.zekerheid === 'zeker';
        invoer.addEventListener('change', telKnop);
        vinkjes.push({ invoer: invoer, nummer: v.nummer });
        label.appendChild(invoer);
        var tekst = m('span', 'kk-betaal-tekst');
        tekst.appendChild(m('span', 'kk-betaal-bron', (v.naam || 'Zonder naam') + ' · ' + centenNaarTekst(v.bedragCenten)));
        tekst.appendChild(m('span', 'kk-betaal-doel', '→ ' + v.nummer + ' ' + v.besteller + ' · ' + centenNaarTekst(v.orderCenten)));
        tekst.appendChild(m('span', 'kk-betaal-reden', v.reden));
        label.appendChild(tekst);
        label.appendChild(m('span', 'kk-betaal-zekerheid', v.zekerheid));
        li.appendChild(label);
        ul.appendChild(li);
      });
      doel.appendChild(ul);
      doel.appendChild(bevestig);
      telKnop();
    }
    if (uitkomst.overig.length) {
      doel.appendChild(m('h3', 'kk-kleinkop', 'Niet gekoppeld'));
      var over = m('ul', 'kk-betaal-overig');
      uitkomst.overig.forEach(function (o) {
        over.appendChild(m('li', '', (o.naam || 'Zonder naam') + ' · ' + centenNaarTekst(o.bedragCenten) + ' — ' + o.reden));
      });
      doel.appendChild(over);
    }
  }

  /* ---------- herinnering voor de avond ---------- */

  function tekenHerinnering() {
    var paneel = el('paneel-avond');
    paneel.hidden = !herinnering;
    var inhoud = el('avond-inhoud');
    leeg(inhoud);
    if (!herinnering) return;
    if (herinnering.laden) { inhoud.appendChild(m('p', '', 'Even tellen…')); return; }
    var n = herinnering.aantal;
    var bij = [];
    if (herinnering.alVerstuurd) bij.push(bestellingWoord(herinnering.alVerstuurd) + ' kreeg hem al');
    if (herinnering.zonderEmail) bij.push(bestellingWoord(herinnering.zonderEmail) + ' zonder e-mailadres');
    inhoud.appendChild(m('p', '', n ? 'Herinnering mailen voor ' + bestellingWoord(n) + '?' : 'Er is niemand meer om te herinneren.'));
    if (bij.length) inhoud.appendChild(m('p', 'hulp', 'Niet meegeteld: ' + bij.join(', ') + '.'));
    var rij = m('div', 'kk-rij-knoppen');
    if (n) rij.appendChild(knop('Ja, ' + n + ' versturen', 'kk-geel', verstuurHerinnering));
    rij.appendChild(knop(n ? 'Nee' : 'Sluiten', '', function () { herinnering = null; tekenHerinnering(); }));
    inhoud.appendChild(rij);
  }

  function vraagHerinnering(versturen, klaar) {
    if (herinneringBezig) return;
    herinneringBezig = true;
    var v = { actie: 'keukenAvondherinnering' };
    if (versturen) v.versturen = true;
    ctx.stuur(v).then(function (a) {
      herinneringBezig = false;
      if (ctx.sessieFout(a)) return;
      if (a && a.ok) { klaar(a); return; }
      herinnering = null; tekenHerinnering();
      ctx.melding(ctx.foutTekst(a), 'fout');
    }, function () {
      herinneringBezig = false;
      herinnering = null; tekenHerinnering();
      ctx.melding(versturen ? 'Geen verbinding; kijk later opnieuw hoeveel er nog moeten. Wie hem al kreeg, krijgt hem niet nog eens.' : 'Geen verbinding. Er is niets verstuurd.', 'fout');
    });
  }

  function verstuurHerinnering() {
    herinnering = { laden: true }; tekenHerinnering();
    vraagHerinnering(true, function (a) {
      herinnering = null; tekenHerinnering();
      var tekst = 'Herinnering verstuurd voor ' + bestellingWoord(a.verstuurd || 0) + '.';
      if (a.mislukt) tekst += ' Bij ' + a.mislukt + ' lukte het niet; die kun je nog eens proberen.';
      ctx.melding(tekst, a.mislukt ? 'waarschuwing' : 'info');
    });
  }

  /* ---------- avondverslag ---------- */

  function verslagInhoud(d) {
    var vak = m('div', 'kk-verslag-inhoud');
    vak.appendChild(m('h3', 'kk-kleinkop', 'Avondverslag ' + (d.titel || '') + (d.datum ? ' · ' + d.datum.split('-').reverse().join('-') : '')));
    var tabel = m('table', 'kk-tabel');
    function rij(links, rechts, klasse) {
      var tr = m('tr', klasse || '');
      tr.appendChild(m('td', '', links));
      tr.appendChild(m('td', 'kk-getal', rechts));
      tabel.appendChild(tr);
    }
    (d.perPizza || []).forEach(function (p) { rij(p.naam, p.aantal + '×'); });
    (d.perExtra || []).forEach(function (x) { rij('Extra: ' + x.naam + ' (' + centenNaarTekst(x.centen) + ')', x.aantal + '×'); });
    rij('Pizza’s totaal', String(d.verkocht), 'kk-som');
    rij('Omzet', centenNaarTekst(d.omzetCenten), 'kk-som');
    rij('Betaald', centenNaarTekst(d.ontvangenCenten));
    rij('Openstaand', centenNaarTekst(d.openCenten));
    rij('Drukste kwartier', d.drukstKwartier ? d.drukstKwartier.label.replace('–', ' – ') + ' (' + d.drukstKwartier.bezet + ' pizza’s)' : '–');
    vak.appendChild(tabel);
    return vak;
  }

  // Onder "Cijfers en inkooplijst". Geen namen: alleen aantallen en bedragen.
  function verslag(doel, d) {
    if (!d || !d.ok || d.editie === null) return;
    var sectie = m('section', 'kk-verslag');
    sectie.appendChild(verslagInhoud(d));
    sectie.appendChild(knop('Verslag afdrukken', '', function () {
      var vel = el('afdruk');
      leeg(vel);
      vel.appendChild(verslagInhoud(d));
      window.print();
    }));
    doel.appendChild(sectie);
  }

  /* ---------- samen ---------- */

  function teken(overzicht, nu, opAvond) {
    var heeft = !!(overzicht && overzicht.editie !== null && overzicht.editie !== undefined);
    // nieuwe knoppen alleen als het script ze al kent
    var extra = heeft && overzicht.extra === true;
    var bakken = heeft && weergave === 'bakken';
    el('kk-weergave').hidden = !heeft;
    el('weergave-lijst').setAttribute('aria-pressed', String(!bakken));
    el('weergave-bakken').setAttribute('aria-pressed', String(bakken));
    el('bakken').hidden = !bakken;
    el('kwartieren').hidden = !heeft || bakken;
    el('betalingen').hidden = !extra || bakken || !opAvond;
    el('knop-betalingen').setAttribute('aria-expanded', String(betalingenOpen));
    el('betalingen-inhoud').hidden = !betalingenOpen;
    el('knop-avond').hidden = !extra;
    if (!extra && herinnering) { herinnering = null; tekenHerinnering(); }
    if (bakken) tekenBakken(overzicht, nu);
  }

  function wis() {
    betalingenOpen = false; herinnering = null;
    wisBetalingen();
    tekenHerinnering();
    leeg(el('afdruk'));
  }

  function init(c) {
    ctx = c;
    el('weergave-lijst').addEventListener('click', function () { zetWeergave('lijst'); });
    el('weergave-bakken').addEventListener('click', function () { zetWeergave('bakken'); });
    el('knop-betalingen').addEventListener('click', function () {
      betalingenOpen = !betalingenOpen;
      if (!betalingenOpen) wisBetalingen();
      ctx.herteken();
    });
    el('betalingen-voorstel').addEventListener('click', function () {
      // alles gebeurt hier in de browser; de geplakte tekst wordt niet verstuurd
      var betalingen = leesBetalingen(el('betalingen-tekst').value);
      tekenKoppelingen(betalingen, stelKoppelingenVoor(betalingen, bestellingenUit(ctx.overzicht())));
    });
    el('betalingen-wis').addEventListener('click', wisBetalingen);
    el('knop-avond').addEventListener('click', function () {
      herinnering = { laden: true }; tekenHerinnering(); window.scrollTo(0, 0);
      vraagHerinnering(false, function (a) { herinnering = a; tekenHerinnering(); });
    });
  }

  return { init: init, teken: teken, verslag: verslag, wis: wis };
})();
