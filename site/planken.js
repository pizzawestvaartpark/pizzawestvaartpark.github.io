// Vrijstaande foto's op de plank (afbeeldingen/plank-<id>.webp) met de plek van de ingrediënten, voor de grote pizza op de bestelpagina.
// Een punt: [naam, x, y (0 tot 1 op de foto), kant van de naam ('l' of 'r'), hoogte van de naam (0 tot 1), woord, alleenGekozen].
// `woord` herkent het ingrediënt (| ertussen = een van de woorden). Zijn er in de keuken nog geen vinkjes gezet, dan verschijnt een punt als het woord
// in de omschrijving staat, behalve met alleenGekozen: die plek is er alleen voor wie het ingrediënt zelf aanvinkt.
var PLANKEN = {
  'margherita': [['Fior di latte', .31, .34, 'l', .2, 'fior di latte'], ['San Marzano tomaat', .74, .33, 'r', .22, 'tomatensaus'], ['Basilicum', .64, .5, 'r', .66, 'basilicum'], ['Parmezaanse kaas', .42, .64, 'l', .7, 'parmezaan']],
  'pittige-salami': [['Rode ui', .335, .36, 'l', .18, 'rode ui'], ['Basilicum', .41, .6, 'l', .7, 'basilicum'], ['Salame piccante', .7, .33, 'r', .22, 'salame|salami'], ['Fior di latte', .57, .62, 'r', .72, 'fior di latte'], ['San Marzano tomaat', .17, .52, 'l', .7, 'tomatensaus', 1], ['Parmezaanse kaas', .45, .45, 'l', .7, 'parmezaan', 1]],
  'tonijn': [['Tonijn', .315, .32, 'l', .18, 'tonijn'], ['Fior di latte', .23, .53, 'l', .66, 'fior di latte'], ['Rode ui', .575, .3, 'r', .2, 'rode ui'], ['San Marzano tomaat', .71, .61, 'r', .72, 'tomatensaus'], ['Parmezaanse kaas', .39, .23, 'l', .2, 'parmezaan', 1]],
  'salsiccia': [['Rode ui', .275, .325, 'l', .18, 'rode ui'], ['Groene paprika', .27, .56, 'l', .7, 'groene paprika'], ['Salsiccia', .555, .325, 'r', .2, 'salsiccia|worst'], ['Fior di latte', .49, .52, 'r', .72, 'fior di latte'], ['San Marzano tomaat', .5, .73, 'r', .72, 'tomatensaus', 1], ['Parmezaanse kaas', .43, .375, 'l', .7, 'parmezaan', 1]],
  'vega': [['Basilicum', .44, .37, 'l', .2, 'basilicum'], ['Kastanjechampignons', .4, .62, 'l', .72, 'champignons'], ['Groene paprika', .66, .39, 'r', .22, 'groene paprika'], ['Rode ui', .65, .57, 'r', .7, 'rode ui'], ['Fior di latte', .47, .24, 'l', .2, 'fior di latte', 1], ['San Marzano tomaat', .77, .455, 'r', .22, 'tomatensaus', 1], ['Parmezaanse kaas', .616, .34, 'r', .22, 'parmezaan', 1]],
  'bianca-prosciutto': [['Kastanjechampignons', .31, .49, 'l', .26, 'champignons'], ['Prosciutto Cotto', .39, .62, 'l', .72, 'prosciutto cotto|ham\\b'], ['Rode ui', .585, .21, 'r', .16, 'rode ui'], ['Mascarpone', .6, .5, 'r', .68, 'mascarpone'], ['Provolone', .43, .16, 'l', .2, 'provolone', 1], ['Parmezaanse kaas', .215, .375, 'l', .26, 'parmezaan', 1]],
  'bambini': [['San Marzano tomaat', .39, .33, 'l', .22, 'tomatensaus'], ['Fior di latte', .52, .35, 'r', .24, 'fior di latte'], ['Basilicum', .45, .62, 'l', .7, 'basilicum'], ['Parmezaanse kaas', .6, .49, 'r', .7, 'parmezaan']]
};
var LIJNTJES_MAX = 4; // meer namen passen niet naast een pizza op een telefoon

// De lijntjes bij een pizza. gekozen: namen van de aangevinkte ingrediënten, of null als er in de keuken nog niets gekozen is.
function lijntjesVan(id, omschrijving, gekozen) {
  var vast = Object.prototype.hasOwnProperty.call(PLANKEN, id) ? PLANKEN[id] : [];
  if (!vast.length) return [];
  function past(punt, tekst) { return new RegExp(punt[5]).test(String(tekst || '').toLowerCase()); }
  if (!gekozen) return vast.filter(function (punt) { return !punt[6] && past(punt, omschrijving); }).slice(0, LIJNTJES_MAX);
  // een ingrediënt zonder bekende plek op de foto wijst naar een vrije plek op de pizza
  var vrij = [[.5, .5], [.38, .48], [.6, .42], [.48, .33]];
  var punten = gekozen.slice(0, LIJNTJES_MAX).map(function (naam) {
    var raak = vast.filter(function (punt) { return past(punt, naam); })[0];
    if (raak) return raak;
    var plek = vrij.shift();
    return [naam.charAt(0).toUpperCase() + naam.slice(1), plek[0], plek[1], 'l', .2, ''];
  }).filter(function (punt, i, alle) { return alle.indexOf(punt) === i; });
  function hoek(p) { return p[3] + (p[4] < .5 ? 'b' : 'o'); }
  if (punten.every(function (p, i) { return punten.every(function (q, j) { return i === j || hoek(p) !== hoek(q); }); })) return punten;
  // Twee namen in dezelfde hoek: verdeel alles opnieuw, met de kortste lijntjes (die kruisen elkaar nooit).
  var hoeken = [['l', .2, .1, .05], ['r', .2, .9, .05], ['l', .7, .1, .95], ['r', .7, .9, .95]], beste = null, kortst = Infinity;
  (function verdeel(i, over, lengte, keus) {
    if (lengte >= kortst) return;
    if (i === punten.length) { kortst = lengte; beste = keus; return; }
    over.forEach(function (h, n) {
      var dx = punten[i][1] - h[2], dy = punten[i][2] - h[3];
      verdeel(i + 1, over.slice(0, n).concat(over.slice(n + 1)), lengte + Math.sqrt(dx * dx + dy * dy), keus.concat([h]));
    });
  })(0, hoeken, 0, []);
  return punten.map(function (p, i) { return [p[0], p[1], p[2], beste[i][0], beste[i][1], p[5]]; });
}
