// Opslag in Google Sheets. De omzettingen (veiligVoorSheet_, bestellingNaarRij_, rijNaarBestelling_) zijn puur en getest;
// maakSheetOpslag_ is een dunne wrapper om SpreadsheetApp. Vereist: setup.js (tabbladDefinities), hulp.js, editie.js.

var OPSLAG_BESTELLING_TEKSTVELDEN_ = ['naam', 'email', 'telefoon', 'dieetwens'];

// Tekst die met = + - @ begint zou Sheets als formule lezen: voorkom dat met een apostrof.
function veiligVoorSheet_(waarde) {
  if (typeof waarde === 'string' && /^[=+\-@]/.test(waarde)) return "'" + waarde;
  return waarde;
}

// Omgekeerde van veiligVoorSheet_ (voor het geval de apostrof als tekst is bewaard).
function leesVanSheet_(waarde) {
  if (typeof waarde === 'string' && /^'[=+\-@]/.test(waarde)) return waarde.slice(1);
  return waarde;
}

// De Sheet van dit script: de gekoppelde Sheet, of anders die uit scripteigenschap SHEET_ID (een los script heeft geen actieve Sheet).
function pizzaSpreadsheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (ss) return ss;
  var id = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
  if (!id) throw new Error('Geen Sheet: zet scripteigenschap SHEET_ID');
  return SpreadsheetApp.openById(id);
}

function kolommenVan_(tabblad) {
  var gevonden = null;
  tabbladDefinities().forEach(function (d) { if (d.naam === tabblad) gevonden = d.kolommen; });
  return gevonden;
}

function tekstKolommenVan_(tabblad) {
  var gevonden = [];
  tabbladDefinities().forEach(function (d) { if (d.naam === tabblad) gevonden = d.tekstKolommen; });
  return gevonden;
}

function objectNaarRij_(kolommen, obj) {
  return kolommen.map(function (k) {
    var w = obj[k];
    return w === undefined || w === null ? '' : w;
  });
}

// Object -> rij voor een willekeurig tabblad: tekst tegen formules beschermd, objecten/lijsten als JSON, leeg blijft leeg.
function sheetRij_(kolommen, obj) {
  return kolommen.map(function (k) { return celWaarde_(obj[k]); });
}

function celWaarde_(w) {
  if (w === undefined || w === null) return '';
  if (typeof w === 'object' && Object.prototype.toString.call(w) !== '[object Date]') return JSON.stringify(w);
  return veiligVoorSheet_(w);
}

// Omgekeerde van sheetRij_ voor de tekstvelden (apostrof tegen formules weg); getallen en TRUE/FALSE blijven wat ze zijn.
function objectUitSheetRij_(kolommen, rij) {
  var o = rijNaarObject_(kolommen, rij);
  Object.keys(o).forEach(function (k) { o[k] = leesVanSheet_(o[k]); });
  return o;
}

// waarden: alle rijen van het tabblad inclusief de kop; sleutel: { kolom: waarde }. -> index in waarden (>= 1), of -1.
function vindRij_(kolommen, waarden, sleutel) {
  var velden = Object.keys(sleutel || {});
  if (velden.length === 0) return -1;
  var posities = velden.map(function (v) { return kolommen.indexOf(v); });
  if (posities.indexOf(-1) !== -1) return -1;
  for (var i = 1; i < waarden.length; i++) {
    var klopt = true;
    for (var j = 0; j < velden.length; j++) {
      var cel = waarden[i][posities[j]];
      if (String(leesVanSheet_(cel === undefined || cel === null ? '' : cel)).trim() !== String(sleutel[velden[j]]).trim()) { klopt = false; break; }
    }
    if (klopt) return i;
  }
  return -1;
}

function rijNaarObject_(kolommen, rij) {
  var o = {};
  for (var i = 0; i < kolommen.length; i++) o[kolommen[i]] = i < rij.length ? rij[i] : '';
  return o;
}

// De extra's staan bij de pizza's in dezelfde cel, onder de sleutel '_extras' (geen recept-id). Zonder extra's is de cel als vanouds.
function pizzasCel_(pizzas, extras) {
  var o = {};
  Object.keys(pizzas || {}).forEach(function (k) { o[k] = pizzas[k]; });
  if (extras && extras.length) o._extras = extras;
  return JSON.stringify(o);
}

// Cel -> { pizzas, extras }
function leesPizzasCel_(waarde) {
  var ruw = leesJson_(waarde, {});
  var pizzas = {};
  Object.keys(ruw).forEach(function (k) { if (k !== '_extras') pizzas[k] = ruw[k]; });
  return { pizzas: pizzas, extras: Array.isArray(ruw._extras) ? ruw._extras : [] };
}

// Bestelling (object) -> rij in de volgorde van het tabblad Bestellingen. Tekstvelden van buren zijn tegen formules beschermd;
// kwartier, nummer en telefoon blijven tekst (de kolommen hebben tekstopmaak, zie setup.js en voegBestellingToe).
function bestellingNaarRij_(b) {
  var kolommen = kolommenVan_('Bestellingen');
  var kopie = {};
  Object.keys(b).forEach(function (k) { kopie[k] = b[k]; });
  kopie.pizzas = typeof b.pizzas === 'string' ? b.pizzas : pizzasCel_(b.pizzas, b.extras);
  OPSLAG_BESTELLING_TEKSTVELDEN_.forEach(function (k) { kopie[k] = veiligVoorSheet_(kopie[k]); });
  return objectNaarRij_(kolommen, kopie);
}

// Tijd uit de Sheet: tekst '17:15', Date (Sheets maakte er een tijd van) of dagfractie -> 'HH:MM'.
function leesKwartierCel_(waarde) {
  if (Object.prototype.toString.call(waarde) === '[object Date]') return isNaN(waarde.getTime()) ? '' : tijdTekst(waarde);
  if (typeof waarde === 'number' && waarde >= 0 && waarde < 1) {
    var min = Math.round(waarde * 1440) % 1440;
    return tweeCijfers_(Math.floor(min / 60)) + ':' + tweeCijfers_(min % 60);
  }
  return waarde === undefined || waarde === null ? '' : String(waarde).trim();
}

function leesJson_(waarde, standaard) {
  if (waarde && typeof waarde === 'object') return waarde;
  try {
    var v = JSON.parse(String(waarde));
    return v && typeof v === 'object' ? v : standaard;
  } catch (e) {
    return standaard;
  }
}

function rijNaarBestelling_(rij) {
  var o = rijNaarObject_(kolommenVan_('Bestellingen'), rij);
  var cel = leesPizzasCel_(o.pizzas);
  var moment = o.moment;
  if (Object.prototype.toString.call(moment) === '[object Date]') moment = isNaN(moment.getTime()) ? '' : moment.toISOString();
  return {
    editie: String(o.editie).trim(),
    nummer: String(o.nummer).trim(),
    moment: String(moment),
    naam: String(leesVanSheet_(o.naam)),
    email: String(leesVanSheet_(o.email)),
    telefoon: String(leesVanSheet_(o.telefoon)),
    kwartier: leesKwartierCel_(o.kwartier),
    pizzas: cel.pizzas,
    extras: cel.extras,
    aantal: leesGetal(o.aantal, 0),
    totaalCenten: leesGetal(o.totaalCenten, 0),
    dieetwens: String(leesVanSheet_(o.dieetwens)),
    betaald: leesJaNee(o.betaald, false),
    status: String(o.status).trim(),
    bron: String(o.bron).trim(),
    bedanktVerstuurd: leesJaNee(o.bedanktVerstuurd, false),
    sleutelHash: String(o.sleutelHash === undefined || o.sleutelHash === null ? '' : o.sleutelHash).trim(),
    herinnerdOp: isoCel_(o.herinnerdOp),
    interesse: leesJaNee(o.interesse, false)
  };
}

// Moment uit de Sheet (tekst of Date) -> ISO-tekst, of ''.
function isoCel_(waarde) {
  if (Object.prototype.toString.call(waarde) === '[object Date]') return isNaN(waarde.getTime()) ? '' : waarde.toISOString();
  return waarde === undefined || waarde === null ? '' : String(waarde).trim();
}

// Interesse-rij -> { email (kleine letters), naam, sinds (ISO), sleutelHash, actief }
function rijNaarInteresse_(rij) {
  var o = rijNaarObject_(kolommenVan_('Interesse'), rij);
  return {
    email: String(leesVanSheet_(o.email)).trim().toLowerCase(),
    naam: String(leesVanSheet_(o.naam)).trim(),
    sinds: isoCel_(o.sinds),
    sleutelHash: String(o.sleutelHash).trim(),
    actief: leesJaNee(o.actief, false)
  };
}

function interesseNaarRij_(i) {
  return sheetRij_(kolommenVan_('Interesse'), i);
}

// Rij van tabblad Keukenleden -> { email (kleine letters, getrimd), naam, actief }. De kolommen zijn tekst; een apostrof tegen formules wordt weggehaald.
function leesKeukenlid_(rij) {
  var o = rijNaarObject_(kolommenVan_('Keukenleden'), rij);
  return {
    email: String(leesVanSheet_(o.email)).trim().toLowerCase(),
    naam: String(leesVanSheet_(o.naam)).trim(),
    actief: leesJaNee(o.actief, false)
  };
}

// Rijen van het tabblad Keukenleden -> alleen rijen met een e-mailadres.
function leesKeukenleden_(rijen) {
  return rijen.map(leesKeukenlid_).filter(function (l) { return l.email !== ''; });
}

// Rijen van het tabblad Instellingen ({ sleutel, waarde }) -> waarde van de sleutel, of ''.
function leesInstelling_(rijen, sleutel) {
  var gevonden = '';
  rijen.forEach(function (r) {
    if (gevonden === '' && String(leesVanSheet_(r.sleutel)).trim() === sleutel) gevonden = String(leesVanSheet_(r.waarde)).trim();
  });
  return gevonden;
}

// Editie-aanwezig-check voor opschonen: namen van edities waarvan de datum meer dan 31 dagen geleden is.
function verlopenEdities_(editieRijen, nu) {
  var grens = 31 * 24 * 3600 * 1000;
  var namen = [];
  editieRijen.forEach(function (rij) {
    var e = leesEditie(rij);
    var dag = e.datum ? amsterdamNaarDate(e.datum, '23:59') : null;
    if (e.editie && dag && nu.getTime() - dag.getTime() > grens) namen.push(e.editie);
  });
  return namen;
}

// ---- Google-wrappers (niet met Node getest) ----

function opslagBlad_(naam) {
  var blad = pizzaSpreadsheet_().getSheetByName(naam);
  if (!blad) throw new Error('Tabblad ' + naam + ' ontbreekt; voer installeer uit.');
  return blad;
}

// Voegt een rij onderaan een tabblad toe; de tekstkolommen krijgen eerst tekstopmaak zodat '17:15' en '0612…' blijven zoals ingevoerd.
function voegRijOnderaan_(blad, naam, rij) {
  var kolommen = kolommenVan_(naam);
  var nieuw = blad.getLastRow() + 1;
  if (nieuw > blad.getMaxRows()) blad.insertRowsAfter(blad.getMaxRows(), 100);
  tekstKolommenVan_(naam).forEach(function (k) { blad.getRange(nieuw, kolommen.indexOf(k) + 1).setNumberFormat('@'); });
  blad.getRange(nieuw, 1, 1, kolommen.length).setValues([rij]);
}

// Een tabblad uit een oudere versie mist kolommen achteraan: vul die aan voor we schrijven (zelfde regels als installeer()).
function zorgVoorKolommen_(blad, naam) {
  var kolommen = kolommenVan_(naam);
  if (blad.getLastColumn() >= kolommen.length) return;
  var def = null;
  tabbladDefinities().forEach(function (d) { if (d.naam === naam) def = d; });
  migreerKop_(blad, def);
}

function opslagObjecten_(naam) {
  var kolommen = kolommenVan_(naam);
  var waarden = opslagBlad_(naam).getDataRange().getValues();
  return waarden.slice(1).map(function (rij) { return objectUitSheetRij_(kolommen, rij); });
}

function maakRijen_(tabblad) {
  var kolommen = kolommenVan_(tabblad);
  return opslagBlad_(tabblad).getDataRange().getValues().slice(1).map(function (rij) { return objectUitSheetRij_(kolommen, rij); });
}

// Werkt de gegeven velden bij in de eerste rij die bij de sleutel past; andere cellen blijven staan. -> gelukt (false: geen rij gevonden)
function werkRijBij_(tabblad, sleutel, velden) {
  var blad = opslagBlad_(tabblad);
  var kolommen = kolommenVan_(tabblad);
  var i = vindRij_(kolommen, blad.getDataRange().getValues(), sleutel);
  if (i === -1) return false;
  if (tabblad === 'Recepten') zorgVoorKolommen_(blad, tabblad); // kolom 'dier' bestaat pas na installeer
  Object.keys(velden).forEach(function (k) {
    var kol = kolommen.indexOf(k);
    if (kol !== -1) blad.getRange(i + 1, kol + 1).setValue(celWaarde_(velden[k]));
  });
  return true;
}

/* Tabblad Fotos (zie fotos.js): wordt vanzelf gemaakt bij de eerste foto, zonder installeer. */

function fotoBladMaken_() {
  var ss = pizzaSpreadsheet_();
  var blad = ss.getSheetByName('Fotos') || ss.insertSheet('Fotos');
  var def = null;
  tabbladDefinities().forEach(function (d) { if (d.naam === 'Fotos') def = d; });
  if (blad.getLastRow() === 0) {
    migreerKop_(blad, def);
    blad.setFrozenRows(1);
  }
  return blad;
}

// Alle kolommen behalve de data (die is groot), met het rijnummer erbij.
function fotoMeta_() {
  var blad = pizzaSpreadsheet_().getSheetByName('Fotos');
  if (!blad || blad.getLastRow() < 2) return [];
  var kolommen = kolommenVan_('Fotos').slice(0, -1);
  return blad.getRange(2, 1, blad.getLastRow() - 1, kolommen.length).getValues().map(function (r, i) {
    var o = rijNaarObject_(kolommen, r);
    o.rij = i + 2;
    return o;
  });
}

function fotoVoegToe_(rijen) {
  var blad = fotoBladMaken_();
  var kolommen = kolommenVan_('Fotos');
  var eerste = blad.getLastRow() + 1;
  var tekort = eerste + rijen.length - 1 - blad.getMaxRows();
  if (tekort > 0) blad.insertRowsAfter(blad.getMaxRows(), tekort + 20);
  tekstKolommenVan_('Fotos').forEach(function (k) { blad.getRange(eerste, kolommen.indexOf(k) + 1, rijen.length, 1).setNumberFormat('@'); });
  // in één keer schrijven
  blad.getRange(eerste, 1, rijen.length, kolommen.length).setValues(rijen.map(function (o) { return objectNaarRij_(kolommen, o); }));
}

function fotoVerwijder_(nummers) {
  var blad = opslagBlad_('Fotos');
  // Sheets weigert het verwijderen van alle niet-vastgezette rijen: eerst ruimte maken
  if (blad.getMaxRows() - nummers.length < 2) blad.insertRowsAfter(blad.getMaxRows(), 20);
  nummers.slice().sort(function (a, b) { return b - a; }).forEach(function (n) { blad.deleteRow(n); });
}

function maakSheetOpslag_() {
  return {
    fotoMeta: fotoMeta_,
    fotoData: function (rij) { return opslagBlad_('Fotos').getRange(rij, kolommenVan_('Fotos').length).getValues()[0][0]; },
    fotoVoegToe: fotoVoegToe_,
    fotoVerwijder: fotoVerwijder_,
    edities: function () { return opslagObjecten_('Edities'); },
    menuRijen: function () { return opslagObjecten_('Menu'); },
    keukenleden: function () { return leesKeukenleden_(opslagBlad_('Keukenleden').getDataRange().getValues().slice(1)); },
    instelling: function (sleutel) { return leesInstelling_(opslagObjecten_('Instellingen'), sleutel); },
    ingredienten: function () { return maakRijen_('Ingredienten'); },
    recepten: function () { return maakRijen_('Recepten'); },
    interesse: function () {
      return opslagBlad_('Interesse').getDataRange().getValues().slice(1).map(rijNaarInteresse_).filter(function (i) { return i.email !== ''; });
    },
    voegInteresseToe: function (i) { voegRijOnderaan_(opslagBlad_('Interesse'), 'Interesse', interesseNaarRij_(i)); },
    werkInteresseBij: function (sleutelHash, velden) { return werkRijBij_('Interesse', { sleutelHash: sleutelHash }, velden); },
    // Generiek per tabblad voor het beheer vanuit de keuken: alles op sleutel ({ kolom: waarde }); de aanroeper houdt het slot vast.
    rijen: function (tabblad) { return maakRijen_(tabblad); },
    voegRijToe: function (tabblad, rij) {
      var blad = opslagBlad_(tabblad);
      if (tabblad === 'Recepten') zorgVoorKolommen_(blad, tabblad);
      voegRijOnderaan_(blad, tabblad, sheetRij_(kolommenVan_(tabblad), rij));
    },
    werkRijBij: function (tabblad, sleutel, velden) { return werkRijBij_(tabblad, sleutel, velden); },
    verwijderRij: function (tabblad, sleutel) {
      var blad = opslagBlad_(tabblad);
      var i = vindRij_(kolommenVan_(tabblad), blad.getDataRange().getValues(), sleutel);
      if (i === -1) return false;
      blad.deleteRow(i + 1);
      return true;
    },
    bestellingen: function (editie) {
      return opslagBlad_('Bestellingen').getDataRange().getValues().slice(1)
        .map(rijNaarBestelling_).filter(function (b) { return b.editie === editie; });
    },
    voegBestellingToe: function (bestelling) {
      var blad = opslagBlad_('Bestellingen');
      zorgVoorKolommen_(blad, 'Bestellingen');
      voegRijOnderaan_(blad, 'Bestellingen', bestellingNaarRij_(bestelling));
    },
    werkBestellingBij: function (editie, nummer, velden) {
      var blad = opslagBlad_('Bestellingen');
      var kolommen = kolommenVan_('Bestellingen');
      var waarden = blad.getDataRange().getValues();
      for (var i = 1; i < waarden.length; i++) {
        if (String(waarden[i][0]).trim() === editie && String(waarden[i][1]).trim() === nummer) {
          // pizza's en extra's delen een cel: samen wegschrijven
          if (velden.pizzas !== undefined || velden.extras !== undefined) {
            var kolPizzas = kolommen.indexOf('pizzas');
            var huidig = leesPizzasCel_(waarden[i][kolPizzas]);
            blad.getRange(i + 1, kolPizzas + 1).setValue(pizzasCel_(velden.pizzas !== undefined ? velden.pizzas : huidig.pizzas, velden.extras !== undefined ? velden.extras : huidig.extras));
          }
          Object.keys(velden).forEach(function (k) {
            if (k === 'pizzas' || k === 'extras') return;
            var kol = kolommen.indexOf(k);
            if (kol === -1) return;
            blad.getRange(i + 1, kol + 1).setValue(celWaarde_(velden[k]));
          });
          return true;
        }
      }
      return false;
    },
    // Verwijdert een bestelling (keuken, "Verwijderen"). -> gelukt
    verwijderBestelling: function (editie, nummer) {
      var blad = opslagBlad_('Bestellingen');
      var i = vindRij_(kolommenVan_('Bestellingen'), blad.getDataRange().getValues(), { editie: editie, nummer: nummer });
      if (i === -1) return false;
      blad.deleteRow(i + 1);
      return true;
    },
    // Verwijdert alle bestellingen van een editie (opschonen); -> aantal rijen.
    verwijderBestellingen: function (editie) {
      var blad = opslagBlad_('Bestellingen');
      var waarden = blad.getDataRange().getValues();
      var weg = 0;
      for (var i = waarden.length - 1; i >= 1; i--) {
        if (String(waarden[i][0]).trim() === editie) { blad.deleteRow(i + 1); weg++; }
      }
      return weg;
    },
    // Verwijdert Mailwachtrij-rijen met een moment vóór de grens (opschonen); -> aantal rijen.
    verwijderMailwachtrijOuderDan: function (grens) {
      var blad = opslagBlad_('Mailwachtrij');
      var waarden = blad.getDataRange().getValues();
      var weg = 0;
      for (var i = waarden.length - 1; i >= 1; i--) {
        if (mailOuderDan_(waarden[i][0], grens)) { blad.deleteRow(i + 1); weg++; }
      }
      return weg;
    },
    log: function (soort, nummer, melding) {
      var blad = opslagBlad_('Log');
      blad.appendRow([new Date().toISOString(), soort, nummer || '', melding]);
    }
  };
}
