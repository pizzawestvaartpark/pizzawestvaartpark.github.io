// Icoontjes achter de pizzanaam (vega, vegan, varken, rund, kip, vis): eigen tekeningen als inline SVG. Geen innerHTML.
var Iconen = (function () {
  var NS = 'http://www.w3.org/2000/svg';
  var GROEN = '#163D2F', ROOD = '#B5271A', GEEL = '#F9C935', LICHT = '#9FCF86', WIT = '#fff';
  // de dieren komen uit de ene lijst in regels/dieren.js (vóór dit bestand laden); hier alleen de tekeningen
  var NAMEN = { vega: 'Vegetarisch', vegan: 'Vegan' };
  var VOLGORDE = ['vega', 'vegan'];
  (typeof DIEREN !== 'undefined' ? DIEREN : []).forEach(function (d) { NAMEN[d.sleutel] = d.label; VOLGORDE.push(d.sleutel); });

  // elk icoon: rond plaatje van 24 bij 24; [tag, attributen]
  function vlak(d, kleur) { return ['path', { d: d, fill: kleur }]; }
  function lijn(d, kleur, dik) { return ['path', { d: d, fill: 'none', stroke: kleur, 'stroke-width': dik, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }]; }
  function stip(cx, cy, r, kleur) { return ['circle', { cx: cx, cy: cy, r: r, fill: kleur }]; }
  function ovaal(cx, cy, rx, ry, kleur) { return ['ellipse', { cx: cx, cy: cy, rx: rx, ry: ry, fill: kleur }]; }
  function schijf(kleur, rand) { return ['circle', { cx: 12, cy: 12, r: 11.25, fill: kleur, stroke: rand, 'stroke-width': 1.5 }]; }

  var TEKENINGEN = {
    vega: [schijf(LICHT, GROEN),
      vlak('M19 5C10.5 4.5 5.5 9 6.5 17.5 15 18.5 19.5 14 19 5Z', GROEN),
      lijn('M5 19.5C8 15 11.5 11.5 15.5 8.5', LICHT, 1.4)],
    vegan: [schijf(GROEN, LICHT),
      lijn('M5.5 8.5L11 18.5L15 11', WIT, 3),
      vlak('M13.5 11.5C12.5 6.5 15.5 3.5 20.5 4.5 21 9.5 18 12 13.5 11.5Z', LICHT)],
    varken: [schijf(WIT, ROOD),
      vlak('M4.5 4.5L11 6.5L6 11.5Z', ROOD), vlak('M19.5 4.5L13 6.5L18 11.5Z', ROOD),
      stip(12, 13, 7.5, ROOD), ovaal(12, 15.5, 4.6, 3.3, WIT),
      ovaal(10.4, 15.5, 0.9, 1.4, ROOD), ovaal(13.6, 15.5, 0.9, 1.4, ROOD),
      stip(9, 10.5, 1, WIT), stip(15, 10.5, 1, WIT)],
    rund: [schijf(WIT, GROEN),
      lijn('M8.5 8.5C5 8.8 3.5 6.5 4.8 4', GROEN, 1.8), lijn('M15.5 8.5C19 8.8 20.5 6.5 19.2 4', GROEN, 1.8),
      ovaal(4.8, 11.5, 2.7, 1.6, GROEN), ovaal(19.2, 11.5, 2.7, 1.6, GROEN),
      vlak('M7.5 8C9 6.8 15 6.8 16.5 8L15.8 17H8.2Z', GROEN), ovaal(12, 17, 5.2, 3.7, GEEL),
      stip(10.2, 17, 1, GROEN), stip(13.8, 17, 1, GROEN),
      stip(9.6, 11, 1, WIT), stip(14.4, 11, 1, WIT)],
    kip: [schijf(GEEL, GROEN),
      vlak('M3.5 9.5L7 8.5C9 11 12 11.5 14 10 13.5 7 15 6 17 6 19 6 19.8 7.5 19.5 9.5 19.5 15 16.5 17.5 12 17.5 7 17.5 4 14.5 3.5 9.5Z', GROEN),
      vlak('M15 6.3C14.5 4 16 3.3 16.8 4.6 17.4 2.8 19.6 3.6 18.8 5.4 20 5.3 20.3 6.6 19 7.6Z', ROOD),
      vlak('M19.3 8L22.5 9.3L19.3 10.8Z', ROOD),
      stip(17.2, 8.5, 0.9, WIT),
      lijn('M10 17.5V20.5M13.5 17.5V20.5', GROEN, 1.5)],
    vis: [schijf(WIT, GROEN),
      vlak('M2.8 7.5L9 12L2.8 16.5Z', GROEN),
      vlak('M7 12C9.5 7 13.5 6 16 6.8 19 7.8 20.8 10 21.5 12 20.8 14 19 16.2 16 17.2 13.5 18 9.5 17 7 12Z', GROEN),
      stip(17.3, 10.5, 1.2, WIT), lijn('M14 9C12.8 11 12.8 13 14 15', WIT, 1.2)]
  };

  function maakSvg(sleutel, decoratief) {
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('class', 'icoon');
    svg.setAttribute('focusable', 'false');
    if (decoratief) svg.setAttribute('aria-hidden', 'true');
    else {
      svg.setAttribute('role', 'img');
      svg.setAttribute('aria-label', NAMEN[sleutel]);
      var titel = document.createElementNS(NS, 'title');
      titel.textContent = NAMEN[sleutel];
      svg.appendChild(titel);
    }
    TEKENINGEN[sleutel].forEach(function (v) {
      var e = document.createElementNS(NS, v[0]);
      Object.keys(v[1]).forEach(function (k) { e.setAttribute(k, v[1][k]); });
      svg.appendChild(e);
    });
    return svg;
  }

  // Welke iconen horen bij deze pizza? Zit er een dier op, dan nooit ook een blaadje (ook niet als het recept 'vega' zegt).
  function voor(pizza) {
    var dieren = (pizza && pizza.dieren || []).filter(function (d) { return TEKENINGEN[d]; });
    if (dieren.length) return dieren;
    var dieet = pizza && pizza.dieet;
    return dieet === 'vega' || dieet === 'vegan' ? [dieet] : [];
  }

  // span met de iconen van één pizza, of null
  function rij(pizza) {
    var sleutels = voor(pizza);
    if (!sleutels.length) return null;
    var span = document.createElement('span');
    span.className = 'icoonrij';
    sleutels.forEach(function (s) { span.appendChild(maakSvg(s)); });
    return span;
  }

  // kleine legenda met alleen de iconen die bij deze pizza's voorkomen, of null
  function legenda(pizzas) {
    var heeft = {};
    (pizzas || []).forEach(function (p) { voor(p).forEach(function (s) { heeft[s] = true; }); });
    var sleutels = VOLGORDE.filter(function (s) { return heeft[s]; });
    if (!sleutels.length) return null;
    var ul = document.createElement('ul');
    ul.className = 'legenda';
    ul.setAttribute('aria-label', 'Uitleg van de icoontjes');
    sleutels.forEach(function (s) {
      var li = document.createElement('li');
      li.appendChild(maakSvg(s, true));
      var t = document.createElement('span');
      t.textContent = NAMEN[s];
      li.appendChild(t);
      ul.appendChild(li);
    });
    return ul;
  }

  return { voor: voor, rij: rij, legenda: legenda, namen: NAMEN };
})();
