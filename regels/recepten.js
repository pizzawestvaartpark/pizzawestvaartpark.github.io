// Receptenregels: ingrediënten, recepten, allergenen en het menu uit recepten.
// Verwacht dat hulp.js, geld.js, menu.js en dieren.js ook geladen zijn.

var ALLERGENEN = [
  { sleutel: 'gluten', label: 'Gluten' },
  { sleutel: 'schaaldieren', label: 'Schaaldieren' },
  { sleutel: 'ei', label: 'Ei' },
  { sleutel: 'vis', label: 'Vis' },
  { sleutel: 'pinda', label: 'Pinda' },
  { sleutel: 'soja', label: 'Soja' },
  { sleutel: 'melk', label: 'Melk' },
  { sleutel: 'noten', label: 'Noten' },
  { sleutel: 'selderij', label: 'Selderij' },
  { sleutel: 'mosterd', label: 'Mosterd' },
  { sleutel: 'sesam', label: 'Sesam' },
  { sleutel: 'sulfiet', label: 'Sulfiet' },
  { sleutel: 'lupine', label: 'Lupine' },
  { sleutel: 'weekdieren', label: 'Weekdieren' }
];

function tekstCel_(waarde) {
  return waarde === undefined || waarde === null ? '' : String(waarde).trim();
}

// Naam -> vergelijkingssleutel: kleine letters, spaties getrimd en samengevoegd.
function ingredientSleutel_(naam) {
  return tekstCel_(naam).toLowerCase().replace(/\s+/g, ' ');
}

// Sleutels uniek en in EU-14-volgorde; onbekende sleutels worden in `onbekend` verzameld.
function sorteerAllergenen_(sleutels, onbekend) {
  var gevraagd = {};
  sleutels.forEach(function (s) { gevraagd[s] = true; });
  var uit = ALLERGENEN.filter(function (a) { return gevraagd[a.sleutel]; }).map(function (a) { return a.sleutel; });
  if (onbekend) {
    sleutels.forEach(function (s) {
      if (!ALLERGENEN.some(function (a) { return a.sleutel === s; }) && onbekend.indexOf(s) === -1) onbekend.push(s);
    });
  }
  return uit;
}

// rijen: objecten met de kolommen van het tabblad Ingredienten.
// -> { lijst: [{ ingredient, sleutel, eenheid, allergenen }], meldingen }
function leesIngredienten(rijen) {
  var lijst = [];
  var meldingen = [];
  var gezien = {};
  (rijen || []).forEach(function (rij) {
    var naam = tekstCel_(rij.ingredient);
    if (naam === '') {
      meldingen.push('Een ingrediënt zonder naam is overgeslagen.');
      return;
    }
    var sleutel = ingredientSleutel_(naam);
    if (gezien[sleutel]) {
      meldingen.push('Ingrediënt "' + naam + '" staat twee keer in de lijst; de tweede is overgeslagen.');
      return;
    }
    gezien[sleutel] = true;
    var ruw = tekstCel_(rij.allergenen).toLowerCase().split(',').map(function (s) { return s.trim(); }).filter(function (s) { return s !== ''; });
    var onbekend = [];
    var allergenen = sorteerAllergenen_(ruw, onbekend);
    onbekend.forEach(function (s) {
      meldingen.push('Ingrediënt "' + naam + '" heeft een onbekend allergeen "' + s + '"; dat is genegeerd.');
    });
    lijst.push({ ingredient: naam, sleutel: sleutel, eenheid: tekstCel_(rij.eenheid), allergenen: allergenen, opmerking: tekstCel_(rij.opmerking) });
  });
  return { lijst: lijst, meldingen: meldingen };
}

// 'pizzadeeg 1; saus 80g; basilicum' -> { regels: [{ ingredient, hoeveelheid }], meldingen }
function parseIngredientRegels(tekst) {
  var regels = [];
  var meldingen = [];
  tekstCel_(tekst).split(';').forEach(function (stuk) {
    stuk = stuk.trim();
    if (stuk === '') return;
    var m = /^(.*?)\s*(\d+(?:[.,]\d+)?)\s*(?:g|gr|gram|ml|stuk|stuks)?$/i.exec(stuk);
    if (m && m[1].trim() !== '') {
      regels.push({ ingredient: m[1].trim(), hoeveelheid: Number(m[2].replace(',', '.')) });
    } else if (m) {
      meldingen.push('De regel "' + stuk + '" heeft geen ingrediënt en is overgeslagen.');
    } else {
      regels.push({ ingredient: stuk, hoeveelheid: 1 });
      meldingen.push('Bij "' + stuk + '" staat geen hoeveelheid; 1 is aangenomen.');
    }
  });
  return { regels: regels, meldingen: meldingen };
}

// De cel 'lijntjes' van een recept: welke ingrediënten een lijntje op de foto krijgen. '' = nog niet gekozen (-> null), 'geen' = bewust geen,
// anders namen met ; ertussen. Een ingrediënt dat niet meer in het recept zit, telt niet mee.
function leesLijntjes(cel, regels) {
  var tekst = tekstCel_(cel);
  if (tekst === '') return null;
  var gekozen = {};
  tekst.split(';').forEach(function (n) { gekozen[ingredientSleutel_(n)] = true; });
  return (regels || []).map(function (r) { return r.ingredient; }).filter(function (n, i, alle) { return gekozen[ingredientSleutel_(n)] === true && alle.indexOf(n) === i; });
}

// rijen: tabblad Recepten; ingredienten: de `lijst` uit leesIngredienten.
// -> { recepten: [{ id, naam, categorie, dieet, omschrijving, regels, allergenen, actief }], meldingen }
function leesRecepten(rijen, ingredienten) {
  var recepten = [];
  var meldingen = [];
  var gezien = {};
  var perSleutel = {};
  (ingredienten || []).forEach(function (i) { perSleutel[i.sleutel || ingredientSleutel_(i.ingredient)] = i; });
  (rijen || []).forEach(function (rij) {
    var id = tekstCel_(rij.id);
    if (id === '') {
      meldingen.push('Een recept zonder id is overgeslagen.');
      return;
    }
    if (gezien[id]) {
      meldingen.push('Recept "' + id + '" staat twee keer in het receptenboek; de tweede is overgeslagen.');
      return;
    }
    gezien[id] = true;
    var naam = tekstCel_(rij.naam) || id;
    var geparst = parseIngredientRegels(rij.ingredienten);
    geparst.meldingen.forEach(function (m) { meldingen.push('Recept "' + naam + '": ' + m); });
    var sleutels = [];
    var onzeker = geparst.regels.length === 0;
    geparst.regels.forEach(function (regel) {
      var bekend = perSleutel[ingredientSleutel_(regel.ingredient)];
      if (!bekend) {
        onzeker = true;
        meldingen.push('Recept "' + naam + '": ingrediënt "' + regel.ingredient + '" staat niet in de ingrediëntenlijst.');
        return;
      }
      if (/etiket controleren/i.test(bekend.opmerking || '')) onzeker = true;
      bekend.allergenen.forEach(function (s) { sleutels.push(s); });
    });
    var opgeslagen = leesDieren(rij.dier);
    var pittig = leesPittig(rij.dier);
    recepten.push({
      dieren: opgeslagen || stelDierenVoor(geparst.regels),
      dierenOpgeslagen: opgeslagen !== null,
      pittig: pittig === null ? stelPittigVoor(geparst.regels) : pittig,
      pittigOpgeslagen: pittig !== null,
      id: id,
      naam: naam,
      categorie: tekstCel_(rij.categorie),
      dieet: tekstCel_(rij.dieet).toLowerCase(),
      omschrijving: tekstCel_(rij.omschrijving),
      regels: geparst.regels,
      lijntjes: leesLijntjes(rij.lijntjes, geparst.regels),
      allergenen: sorteerAllergenen_(sleutels),
      allergenenOnzeker: onzeker,
      actief: leesJaNee(rij.actief, true)
    });
  });
  return { recepten: recepten, meldingen: meldingen };
}

// Menu van een editie, aangevuld met receptgegevens. Bestaat er een recept met dezelfde id, dan gelden altijd de naam en omschrijving van het recept;
// de tekst in de Menu-rij telt alleen voor rijen zonder recept. Gebruikt leesMenu voor prijs, volgorde en actief.
// -> { pizzas: [{ id, naam, omschrijving, prijsCenten, uitgelicht, categorie, dieet, allergenen, allergenenOnzeker }], meldingen }
function menuUitRecepten(menuRijen, recepten, editieCode) {
  var basis = leesMenu(menuRijen, editieCode);
  var meldingen = basis.meldingen.slice();
  var perId = {};
  (recepten || []).forEach(function (r) { perId[r.id] = r; });
  var pizzas = [];
  basis.pizzas.forEach(function (p) {
    var r = Object.prototype.hasOwnProperty.call(perId, p.id) ? perId[p.id] : null;
    if (!r) {
      meldingen.push('Pizza "' + p.id + '" staat op het menu maar niet in het receptenboek; de eigen tekst wordt gebruikt, zonder allergenen.');
      pizzas.push({ id: p.id, naam: p.naam || p.id, omschrijving: p.omschrijving, prijsCenten: p.prijsCenten, uitgelicht: p.uitgelicht, categorie: '', dieet: '', dieren: [], pittig: false, lijntjes: null, allergenen: [], allergenenOnzeker: true });
      return;
    }
    if (!r.actief) {
      meldingen.push('Pizza "' + p.id + '" staat op het menu maar het recept is niet actief; de pizza is niet bestelbaar.');
      return;
    }
    pizzas.push({
      id: p.id,
      naam: r.naam,
      omschrijving: r.omschrijving,
      prijsCenten: p.prijsCenten,
      uitgelicht: p.uitgelicht,
      categorie: r.categorie,
      dieet: r.dieet,
      dieren: (r.dieren || []).slice(),
      pittig: !!r.pittig,
      lijntjes: r.lijntjes || null,
      allergenen: r.allergenen.slice(),
      allergenenOnzeker: !!r.allergenenOnzeker
    });
  });
  return { pizzas: pizzas, meldingen: meldingen };
}

// ['gluten', 'melk'] -> 'Gluten, Melk' (in EU-14-volgorde; onbekende sleutels genegeerd)
function allergenenTekst(sleutels) {
  var gevraagd = {};
  (sleutels || []).forEach(function (s) { gevraagd[s] = true; });
  return ALLERGENEN.filter(function (a) { return gevraagd[a.sleutel]; }).map(function (a) { return a.label; }).join(', ');
}
