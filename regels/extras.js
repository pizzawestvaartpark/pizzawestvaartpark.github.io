// Extra's ("aftoppen"): per losse pizza, tegen meerprijs. Verwacht dat geld.js, hulp.js, recepten.js en dieren.js ook geladen zijn.
// De instellingen staan als JSON in tabblad Instellingen (sleutel 'extras'). Een bestelling bewaart per groep gelijke pizza's
// welke extra's erop gaan, met naam en prijs zoals die toen golden:
//   extras: [{ pizza: 'margherita', aantal: 1, extras: [{ id, naam, prijsCenten, dier }] }]
// Extra's tellen niet als pizza (grenzen, deegballen); de aantallen in `pizzas` blijven het totaal per pizza.

// De keuzes voor de diersoort van een extra: niets, of een dier uit de ene lijst in dieren.js.
function extraDieren_() { return [''].concat(DIEREN.map(function (d) { return d.sleutel; })); }

// Beginstand: uit en zonder prijs; de organisator vult de prijs zelf in.
var STANDAARD_EXTRAS = [
  { id: 'burrata', naam: 'Burrata', vraag: 'Aftoppen met burrata?', prijs: '', allergenen: ['melk'], dier: '', ingredienten: 'burrata 1', aan: false },
  { id: 'parmaham', naam: 'Italiaanse parmaham', vraag: 'Aftoppen met Italiaanse parmaham?', prijs: '', allergenen: [], dier: 'varken', ingredienten: 'Prosciutto Crudo 40', aan: false }
];

// JSON uit Instellingen -> [{ id, naam, vraag, prijs, prijsCenten (of null), allergenen, dier, ingredienten, aan }]. Leeg of kapot -> de beginstand.
function leesExtras(json) {
  var ruw = null;
  try { ruw = JSON.parse(String(json)); } catch (e) { ruw = null; }
  if (!Array.isArray(ruw)) ruw = STANDAARD_EXTRAS;
  var uit = [];
  ruw.forEach(function (x) {
    if (!x || typeof x !== 'object' || !x.id || !x.naam) return;
    var prijs = x.prijs === undefined || x.prijs === null ? '' : String(x.prijs);
    var centen = euroNaarCenten(prijs);
    uit.push({
      id: String(x.id), naam: String(x.naam), vraag: String(x.vraag || ''), prijs: prijs,
      prijsCenten: centen !== null && centen > 0 ? centen : null,
      allergenen: sorteerAllergenen_(Array.isArray(x.allergenen) ? x.allergenen : []),
      dier: extraDieren_().indexOf(x.dier) !== -1 ? x.dier : '',
      ingredienten: String(x.ingredienten || ''), aan: x.aan === true
    });
  });
  return uit;
}

function extraBestelbaar(x) { return !!x && x.aan === true && x.prijsCenten !== null && x.prijsCenten > 0; }

function extraOpId_(lijst, id) {
  var gevonden = null;
  (lijst || []).forEach(function (x) { if (x.id === id) gevonden = x; });
  return gevonden;
}

// Wat een bestaande bestelling al had, per extra: { id: { aantal, gegevens } }.
function extraGehad_(regels) {
  var uit = {};
  (regels || []).forEach(function (r) {
    (r.extras || []).forEach(function (x) {
      if (!uit[x.id]) uit[x.id] = { aantal: 0, gegevens: x };
      uit[x.id].aantal += r.aantal;
    });
  });
  return uit;
}

// invoer: [{ pizza, aantal, extras: [id] }]; pizzas: gecontroleerde { id: aantal }; defs: uit leesExtras; oud: extras van de bestelling die gewijzigd wordt.
// Prijzen komen nooit uit de invoer. -> { ok:true, regels, centen } of { ok:false, melding }.
function controleerExtras(invoer, pizzas, defs, oud) {
  var fout = { ok: false, melding: 'Er klopt iets niet met de extra\'s. Vernieuw de pagina en kies opnieuw.' };
  if (invoer === undefined || invoer === null) return { ok: true, regels: [], centen: 0 };
  if (!Array.isArray(invoer) || invoer.length > 50) return fout;
  var gehad = extraGehad_(oud);
  var perPizza = {};
  var gebruikt = {};
  var groepen = {};
  var volgorde = [];
  for (var i = 0; i < invoer.length; i++) {
    var r = invoer[i];
    if (!r || typeof r !== 'object' || typeof r.pizza !== 'string' || !Array.isArray(r.extras) || !r.extras.length) return fout;
    var n = r.aantal;
    if (typeof n !== 'number' || Math.floor(n) !== n || n < 1 || !Object.prototype.hasOwnProperty.call(pizzas, r.pizza)) return fout;
    perPizza[r.pizza] = (perPizza[r.pizza] || 0) + n;
    if (perPizza[r.pizza] > pizzas[r.pizza]) return fout;
    var ids = r.extras.slice().sort();
    var gekozen = [];
    for (var j = 0; j < ids.length; j++) {
      if (typeof ids[j] !== 'string' || (j > 0 && ids[j] === ids[j - 1])) return fout;
      var def = extraOpId_(defs, ids[j]);
      var eerder = Object.prototype.hasOwnProperty.call(gehad, ids[j]) ? gehad[ids[j]] : null;
      gebruikt[ids[j]] = (gebruikt[ids[j]] || 0) + n;
      if (!extraBestelbaar(def) && !(eerder && gebruikt[ids[j]] <= eerder.aantal)) {
        return { ok: false, melding: 'Een van de extra\'s is niet (meer) te bestellen. Vernieuw de pagina en kies opnieuw.' };
      }
      var bron = eerder ? eerder.gegevens : def;
      gekozen.push({ id: ids[j], naam: bron.naam, prijsCenten: bron.prijsCenten, dier: bron.dier || '' });
    }
    // volgorde zoals in de instellingen, zodat gelijke keuzes er hetzelfde uitzien
    gekozen.sort(function (a, b) { return extraPlek_(defs, a.id) - extraPlek_(defs, b.id); });
    var sleutel = r.pizza + '|' + ids.join('+');
    if (!groepen[sleutel]) { groepen[sleutel] = { pizza: r.pizza, aantal: 0, extras: gekozen }; volgorde.push(sleutel); }
    groepen[sleutel].aantal += n;
  }
  var regels = volgorde.map(function (k) { return groepen[k]; });
  return { ok: true, regels: regels, centen: extrasCenten(regels) };
}

function extraPlek_(defs, id) {
  for (var i = 0; i < (defs || []).length; i++) if (defs[i].id === id) return i;
  return 999;
}

function extrasCenten(regels) {
  var som = 0;
  (regels || []).forEach(function (r) { (r.extras || []).forEach(function (x) { som += r.aantal * (Number(x.prijsCenten) || 0); }); });
  return som;
}

// Bij minder pizza's: oude extra's inkorten tot wat er nog past.
function knipExtras(regels, pizzas) {
  var over = {};
  Object.keys(pizzas || {}).forEach(function (id) { over[id] = Number(pizzas[id]) || 0; });
  var uit = [];
  (regels || []).forEach(function (r) {
    var n = Math.min(r.aantal, over[r.pizza] || 0);
    if (n < 1) return;
    over[r.pizza] -= n;
    uit.push({ pizza: r.pizza, aantal: n, extras: r.extras });
  });
  return uit;
}

// -> [{ id, aantal, extras }] in de volgorde van `pizzas`: per pizza eerst zonder extra's, dan de groepen met extra's.
function pizzaUitsplitsing(bestelling) {
  var uit = [];
  var pizzas = (bestelling && bestelling.pizzas) || {};
  Object.keys(pizzas).forEach(function (id) {
    var met = [];
    var rest = Number(pizzas[id]) || 0;
    (bestelling.extras || []).forEach(function (r) {
      if (r.pizza !== id) return;
      var n = Math.min(r.aantal, rest);
      if (n < 1) return;
      rest -= n;
      met.push({ id: id, aantal: n, extras: r.extras });
    });
    if (rest > 0) uit.push({ id: id, aantal: rest, extras: [] });
    met.forEach(function (m) { uit.push(m); });
  });
  return uit;
}

// Wat blijft er over van 'vegan' / 'vega' met deze extra's erop?
function dieetMetExtras(dieet, extras) {
  var uit = dieet || '';
  (extras || []).forEach(function (x) {
    if (x.dier) uit = '';
    else if (uit === 'vegan' && (x.allergenen || []).some(function (a) { var s = String(a).toLowerCase(); return s === 'melk' || s === 'ei'; })) uit = 'vega';
  });
  return uit;
}
