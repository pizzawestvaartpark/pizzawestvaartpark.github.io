// Bestelregels: controleert wat een buur op de bestelpagina invult. Verwacht dat geld.js, hulp.js en editie.js ook geladen zijn.
// De foutmeldingen bevatten nooit de ingevulde waarden (zeker niet dieetwens of e-mailadres).

var MAX_PER_REGEL = 8;
var MAX_DIEETWENS = 200;

function tekstInvoer_(waarde) {
  return typeof waarde === 'string' ? waarde.trim() : '';
}

// -> '06…' of null
function leesTelefoon_(waarde) {
  var t = tekstInvoer_(waarde).replace(/[\s-]/g, '');
  var m = /^06(\d{8})$/.exec(t) || /^\+316(\d{8})$/.exec(t) || /^00316(\d{8})$/.exec(t);
  return m ? '06' + m[1] : null;
}

function geldigEmail_(t) {
  if (t.length === 0 || t.length > 120 || /[\s,;<>"()]/.test(t)) return false;
  var delen = t.split('@');
  if (delen.length !== 2 || delen[0] === '') return false;
  var domein = delen[1];
  var punt = domein.indexOf('.');
  // minstens één teken voor de punt en één na de laatste punt
  return punt > 0 && domein.charAt(domein.length - 1) !== '.';
}

// invoer: { naam, email, telefoon, kwartier, pizzas: { id: aantal }, extras (zie extras.js), dieetwens }
// extraDefs en oudeExtras zijn optioneel (extras.js moet dan geladen zijn).
// -> { ok: true, bestelling: {...} } of { ok: false, fouten: { veld: melding } }
function valideerBestelling(invoer, editie, pizzas, extraDefs, oudeExtras) {
  invoer = invoer || {};
  var fouten = {};

  var naam = tekstInvoer_(invoer.naam);
  if (naam.length < 2 || naam.length > 80) fouten.naam = 'Vul je naam in (2 tot 80 tekens).';

  var email = tekstInvoer_(invoer.email);
  if (!geldigEmail_(email)) fouten.email = 'Vul een geldig e-mailadres in.';

  var telefoon = leesTelefoon_(invoer.telefoon);
  if (telefoon === null) fouten.telefoon = 'Vul een mobiel nummer in, zoals 06 12345678.';

  var kwartier = tekstInvoer_(invoer.kwartier);
  if (kwartieren(editie).indexOf(kwartier) === -1) fouten.kwartier = 'Kies een ophaalkwartier.';

  var dieetwens = tekstInvoer_(invoer.dieetwens);
  if (dieetwens.length > MAX_DIEETWENS) fouten.dieetwens = 'De dieetwens mag hooguit ' + MAX_DIEETWENS + ' tekens zijn.';

  var gekozen = {};
  var aantal = 0;
  var totaalCenten = 0;
  var pizzaFout = null;
  var gevraagd = invoer.pizzas;
  if (!gevraagd || typeof gevraagd !== 'object' || Array.isArray(gevraagd)) {
    pizzaFout = 'Kies minstens één pizza.';
  } else {
    Object.keys(gevraagd).forEach(function (id) {
      if (pizzaFout) return;
      var pizza = null;
      (pizzas || []).forEach(function (p) { if (p.id === id) pizza = p; });
      if (!pizza) { pizzaFout = 'Een van de gekozen pizza\'s staat niet (meer) op het menu.'; return; }
      var ruw = gevraagd[id];
      var n = typeof ruw === 'number' ? ruw : (typeof ruw === 'string' && /^\d+$/.test(ruw.trim()) ? Number(ruw.trim()) : NaN);
      if (!isFinite(n) || Math.floor(n) !== n || n < 0 || n > MAX_PER_REGEL) {
        pizzaFout = 'Kies per pizza een aantal van 0 tot ' + MAX_PER_REGEL + '.';
        return;
      }
      if (n > 0) {
        gekozen[id] = n;
        aantal += n;
        totaalCenten += n * pizza.prijsCenten;
      }
    });
    if (!pizzaFout && aantal < 1) pizzaFout = 'Kies minstens één pizza.';
    if (!pizzaFout && aantal > editie.maxPerBestelling) pizzaFout = 'Je kunt maximaal ' + editie.maxPerBestelling + ' pizza\'s per bestelling bestellen.';
  }
  if (pizzaFout) fouten.pizzas = pizzaFout;

  var extras = [];
  if (!pizzaFout && invoer.extras !== undefined && invoer.extras !== null) {
    var gecontroleerd = controleerExtras(invoer.extras, gekozen, extraDefs || [], oudeExtras || []);
    if (gecontroleerd.ok) { extras = gecontroleerd.regels; totaalCenten += gecontroleerd.centen; }
    else fouten.pizzas = gecontroleerd.melding;
  }

  if (Object.keys(fouten).length > 0) return { ok: false, fouten: fouten };
  return {
    ok: true,
    bestelling: {
      naam: naam, email: email, telefoon: telefoon, kwartier: kwartier,
      pizzas: gekozen, extras: extras, aantal: aantal, totaalCenten: totaalCenten, dieetwens: dieetwens
    }
  };
}
