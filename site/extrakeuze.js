// De keuze van extra's ("aftoppen") per losse pizza, voor de bestelpagina en "Bestelling toevoegen" in de keuken.
// Alle data via textContent. Vereist: geld.js (centenNaarTekst), regels/extras.js (dieetMetExtras).
// keuzes: { pizzaId: [ [extraId, ...], ... ] } met een lijst per losse pizza.
var ExtraKeuze = (function () {
  function m(naam, klasse, tekst) {
    var e = document.createElement(naam);
    if (klasse) e.className = klasse;
    if (tekst !== undefined && tekst !== null) e.textContent = tekst;
    return e;
  }

  // Zelfde lengte als het aantal pizza's: erbij is zonder extra, eraf gaat de laatste.
  function pas(keuzes, id, aantal) {
    var lijst = keuzes[id] || (keuzes[id] = []);
    while (lijst.length < aantal) lijst.push([]);
    lijst.length = aantal;
    return lijst;
  }

  function extraVan(extras, id) {
    var x = null;
    (extras || []).forEach(function (e) { if (e.id === id) x = e; });
    return x;
  }

  // -> [{ pizza, aantal: 1, extras }] voor het verzoek; de server voegt gelijke samen en rekent de prijs uit.
  function naarVerzoek(keuzes, aantallen) {
    var uit = [];
    Object.keys(aantallen).forEach(function (id) {
      (keuzes[id] || []).slice(0, aantallen[id]).forEach(function (ids) {
        if (ids.length) uit.push({ pizza: id, aantal: 1, extras: ids.slice() });
      });
    });
    return uit;
  }

  function centen(keuzes, aantallen, extras) {
    var som = 0;
    naarVerzoek(keuzes, aantallen).forEach(function (r) {
      r.extras.forEach(function (id) { var x = extraVan(extras, id); if (x) som += x.prijsCenten; });
    });
    return som;
  }

  // Van een bestaande bestelling ([{ pizza, aantal, extras: [id] }]) terug naar keuzes; pizza's zonder extra komen eerst.
  function uitBestelling(groepen, aantallen) {
    var keuzes = {};
    Object.keys(aantallen).forEach(function (id) {
      var met = [];
      (groepen || []).forEach(function (g) {
        if (g.pizza !== id) return;
        for (var i = 0; i < g.aantal; i++) met.push(g.extras.slice());
      });
      met = met.slice(0, aantallen[id]);
      var zonder = [];
      while (zonder.length + met.length < aantallen[id]) zonder.push([]);
      keuzes[id] = zonder.concat(met);
    });
    return keuzes;
  }

  // Tekent de keuzes van een pizza in `doel`. opties: { pizza: { id, naam, dieet, allergenen }, keuzes, aantal, extras, voorvoegsel, onWissel() }
  // Elke extra heeft een lege plek voor een "i"-knop: is er een functie window.extraInfoKnop(id, naam, foto), dan komt wat die teruggeeft daar.
  function teken(doel, o) {
    while (doel.firstChild) doel.removeChild(doel.firstChild);
    var lijst = pas(o.keuzes, o.pizza.id, o.aantal);
    doel.hidden = !o.aantal || !o.extras || !o.extras.length;
    if (doel.hidden) return;
    lijst.forEach(function (ids, i) {
      var blok = m('fieldset', 'extra-blok');
      blok.appendChild(m('legend', '', (o.aantal > 1 ? (i + 1) + 'e ' : '') + o.pizza.naam));
      var uitleg = m('p', 'extra-uitleg');
      function zetUitleg() {
        var gekozen = ids.map(function (id) { return extraVan(o.extras, id); }).filter(Boolean);
        var delen = [];
        var alle = (o.pizza.allergenen || []).slice();
        gekozen.forEach(function (x) { (x.allergenen || []).forEach(function (a) { if (alle.indexOf(a) === -1) alle.push(a); }); });
        if (gekozen.length && alle.length) delen.push('Met extra bevat deze pizza: ' + alle.join(', ') + '.');
        var dieet = dieetMetExtras(o.pizza.dieet, gekozen);
        if (dieet !== (o.pizza.dieet || '')) delen.push(dieet === 'vega' ? 'Niet meer vegan.' : 'Niet meer vegetarisch.');
        uitleg.textContent = delen.join(' ');
        uitleg.hidden = !delen.length;
      }
      o.extras.forEach(function (x) {
        var rij = m('div', 'extra-rij');
        var label = m('label', 'extra-keuze');
        var vak = document.createElement('input');
        vak.type = 'checkbox';
        vak.id = o.voorvoegsel + '-' + o.pizza.id + '-' + i + '-' + x.id;
        vak.checked = ids.indexOf(x.id) !== -1;
        vak.addEventListener('change', function () {
          var plek = ids.indexOf(x.id);
          if (vak.checked && plek === -1) ids.push(x.id);
          if (!vak.checked && plek !== -1) ids.splice(plek, 1);
          zetUitleg();
          o.onWissel();
        });
        label.appendChild(vak);
        var tekst = m('span', 'extra-tekst');
        var vraag = m('span', 'extra-vraag', x.vraag);
        var icoon = window.Iconen && window.Iconen.rij({ dieren: x.dier ? [x.dier] : [] });
        if (icoon) vraag.appendChild(icoon);
        tekst.appendChild(vraag);
        if (x.allergenen && x.allergenen.length) tekst.appendChild(m('span', 'extra-allergenen', 'Bevat: ' + x.allergenen.join(', ')));
        label.appendChild(tekst);
        label.appendChild(m('span', 'extra-prijs', '+ ' + centenNaarTekst(x.prijsCenten)));
        rij.appendChild(label);
        var info = m('span', 'extra-info');
        info.setAttribute('data-extra', x.id);
        if (typeof window.extraInfoKnop === 'function') {
          var knop = window.extraInfoKnop(x.id, x.naam, x.foto);
          if (knop) info.appendChild(knop);
        }
        rij.appendChild(info);
        blok.appendChild(rij);
      });
      zetUitleg();
      blok.appendChild(uitleg);
      doel.appendChild(blok);
    });
  }

  return { teken: teken, pas: pas, naarVerzoek: naarVerzoek, centen: centen, uitBestelling: uitBestelling };
})();
