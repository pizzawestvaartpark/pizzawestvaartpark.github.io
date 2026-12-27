// Tabbladen en voorbeeldgegevens. tabbladDefinities en voorbeeldRijen zijn puur (getest met Node);
// installeer en installeerTriggers raken Google en zijn dunne wrappers.

// Tekstkolommen: Sheets maakt van '17:15' een tijd en van '0612345678' een getal; deze kolommen blijven tekst.
function tabbladDefinities() {
  return [
    { naam: 'Edities', kolommen: ['editie', 'actief', 'titel', 'datum', 'eersteKwartier', 'laatsteKwartier', 'bestellenTot', 'zachteGrens', 'hardeGrens', 'maxPerBestelling', 'tikkieUrl', 'adres', 'contactEmail', 'maxPizzas'], tekstKolommen: ['editie', 'eersteKwartier', 'laatsteKwartier'] },
    { naam: 'Menu', kolommen: ['editie', 'id', 'naam', 'omschrijving', 'prijs', 'uitgelicht', 'actief', 'volgorde'], tekstKolommen: ['editie', 'id'] },
    { naam: 'Bestellingen', kolommen: ['editie', 'nummer', 'moment', 'naam', 'email', 'telefoon', 'kwartier', 'pizzas', 'aantal', 'totaalCenten', 'dieetwens', 'betaald', 'status', 'bron', 'bedanktVerstuurd', 'sleutelHash', 'herinnerdOp', 'interesse'], tekstKolommen: ['editie', 'nummer', 'moment', 'naam', 'email', 'telefoon', 'kwartier', 'pizzas', 'dieetwens', 'sleutelHash', 'herinnerdOp'] },
    { naam: 'Mailwachtrij', kolommen: ['moment', 'aan', 'onderwerp', 'tekst', 'status', 'fout', 'pogingen'], tekstKolommen: [] },
    { naam: 'Log', kolommen: ['moment', 'soort', 'nummer', 'melding'], tekstKolommen: [] },
    { naam: 'Keukenleden', kolommen: ['email', 'naam', 'actief'], tekstKolommen: ['email', 'naam'] },
    { naam: 'Instellingen', kolommen: ['sleutel', 'waarde'], tekstKolommen: ['sleutel', 'waarde'] },
    { naam: 'Ingredienten', kolommen: ['ingredient', 'eenheid', 'allergenen', 'opmerking'], tekstKolommen: ['ingredient', 'eenheid', 'allergenen', 'opmerking'] },
    { naam: 'Recepten', kolommen: ['id', 'naam', 'categorie', 'dieet', 'omschrijving', 'ingredienten', 'actief', 'dier', 'lijntjes'], tekstKolommen: ['id', 'naam', 'categorie', 'dieet', 'omschrijving', 'ingredienten', 'dier', 'lijntjes'] },
    { naam: 'Interesse', kolommen: ['email', 'naam', 'sinds', 'sleutelHash', 'actief'], tekstKolommen: ['email', 'naam', 'sinds', 'sleutelHash'] },
    { naam: 'Fotos', kolommen: ['soort', 'id', 'versie', 'deel', 'delen', 'lengte', 'data'], tekstKolommen: ['soort', 'id', 'versie', 'data'] }
  ];
}

// Instellingen die er altijd moeten zijn; ontbrekende worden bij installeer() toegevoegd (bestaande waarden blijven staan).
function standaardInstellingen() {
  return [
    { sleutel: 'oauthClientId', waarde: '' },
    { sleutel: 'siteUrl', waarde: 'https://pizzawestvaartpark.github.io/' }
  ];
}

// Kolommen uit `gewenst` die in de bestaande kop ontbreken, in de volgorde van `gewenst`. Spaties worden genegeerd.
function ontbrekendeKolommen(bestaand, gewenst) {
  var aanwezig = {};
  (bestaand || []).forEach(function (k) { aanwezig[String(k === undefined || k === null ? '' : k).trim()] = true; });
  return (gewenst || []).filter(function (k) { return !aanwezig[k]; });
}

// De rijen lezen we op positie: klopt de bestaande kop als voorvoegsel van de gewenste kolommen? (lege cellen achteraan tellen niet)
function kopKomtOvereen(bestaand, gewenst) {
  var kop = (bestaand || []).map(function (k) { return String(k === undefined || k === null ? '' : k).trim(); });
  while (kop.length && kop[kop.length - 1] === '') kop.pop();
  if (kop.length > gewenst.length) return false;
  for (var i = 0; i < kop.length; i++) if (kop[i] !== gewenst[i]) return false;
  return true;
}

// Instellingsrijen uit `gewenst` waarvan de sleutel nog niet in `rijen` staat.
function ontbrekendeInstellingen(rijen, gewenst) {
  var aanwezig = {};
  (rijen || []).forEach(function (r) { aanwezig[String(r.sleutel === undefined || r.sleutel === null ? '' : r.sleutel).trim()] = true; });
  return gewenst.filter(function (r) { return !aanwezig[r.sleutel]; });
}

// Ingrediënten van de startvulling: [naam, eenheid, allergenen, opmerking]. Hoeveelheden in de recepten zijn schattingen.
function startIngredienten_() {
  var etiket = 'etiket controleren';
  return [
    ['pizzadeeg', 'stuk', 'gluten', 'bolletje van 260 g'],
    ['klein pizzadeeg', 'stuk', 'gluten', 'bolletje van 200 g'],
    ['olijfolie', 'ml', '', ''],
    ['San Marzano tomatensaus', 'g', '', ''],
    ['fior di latte mozzarella', 'g', 'melk', ''],
    ['knoflook', 'g', '', ''],
    ['oregano', 'g', '', ''],
    ['basilicum', 'g', '', ''],
    ['gegrilde courgette', 'g', '', ''],
    ['honing', 'g', '', ''],
    ['Parmezaanse kaas', 'g', 'melk', 'Montello: microbieel stremsel, zonder lysozym (ei)'],
    ['rucola', 'g', '', ''],
    ['kastanjechampignons', 'g', '', ''],
    ['salami Milano', 'g', '', etiket],
    ['rode ui', 'g', '', ''],
    ['ricotta', 'g', 'melk', ''],
    ['salame piccante', 'g', '', etiket],
    ['groene peper', 'g', '', ''],
    ['hot honey', 'g', '', ''],
    ['Prosciutto Cotto', 'g', '', etiket],
    ['Prosciutto Crudo', 'g', '', ''],
    ['balsamicostroop', 'g', 'sulfiet', ''],
    ['gekruide kip', 'g', '', etiket],
    ['paprika', 'g', '', ''],
    ['gekruid rundergehakt', 'g', '', etiket],
    ['groene paprika', 'g', '', ''],
    ['truffelsalsa', 'g', '', ''],
    ['basilicumpesto', 'g', 'melk,noten', ''],
    ['zongedroogde tomaten', 'g', '', ''],
    ['crème fraîche met citroenrasp', 'g', 'melk', ''],
    ['groene asperges', 'g', '', ''],
    ['pancetta', 'g', '', ''],
    ['gekookt ei', 'stuk', 'ei', ''],
    ['Italiaanse salsiccia', 'g', '', etiket],
    ['friarielli', 'g', '', ''],
    ['pittige olie', 'ml', '', ''],
    ['burrata', 'stuk', 'melk', ''],
    ['tonijn', 'g', 'vis', ''],
    ['mascarpone', 'g', 'melk', ''],
    ['provolone', 'g', 'melk', '']
  ];
}

// Recepten van de startvulling: [id, naam, categorie, dieet, ingrediëntenregel, dier]. De omschrijving is de lijst met toppings.
// dier leeg = voorstel uit de ingrediëntnamen (dieren.js).
function startRecepten_() {
  // hoeveelheden voor een bolletje van 260 g (27 à 28 cm); de bambini is een bolletje van 200 g (ongeveer 24 cm)
  // vaste volgorde: saus, Parmezaanse kaas, fior di latte mozzarella, basilicum en dan de rest
  return [
    ['marinara', 'Marinara', 'Klassiek', 'vegan', 'pizzadeeg 1; San Marzano tomatensaus 80; knoflook 3; oregano 0,5; olijfolie 6'],
    ['margherita', 'Margherita', 'Klassiek', 'vega', 'pizzadeeg 1; San Marzano tomatensaus 70; Parmezaanse kaas 15; fior di latte mozzarella 90; basilicum 2; olijfolie 6'],
    ['dolce-verde', 'Dolce Verde', 'Klassiek', 'vega', 'pizzadeeg 1; San Marzano tomatensaus 70; Parmezaanse kaas 15; fior di latte mozzarella 80; gegrilde courgette 40; honing 10; rucola 15; olijfolie 6'],
    ['funghi', 'Funghi', 'Klassiek', 'vega', 'pizzadeeg 1; San Marzano tomatensaus 70; fior di latte mozzarella 80; basilicum 2; kastanjechampignons 40; olijfolie 6'],
    ['salami', 'Salame Milano', 'Klassiek', '', 'pizzadeeg 1; San Marzano tomatensaus 70; fior di latte mozzarella 80; salami Milano 40; rode ui 20; ricotta 15; olijfolie 6'],
    ['diavola', 'Diavola', 'Klassiek', '', 'pizzadeeg 1; San Marzano tomatensaus 70; fior di latte mozzarella 80; salame piccante 40; groene peper 15; hot honey 10; olijfolie 6'],
    ['prosciutto-funghi', 'Prosciutto Cotto e Funghi', 'Klassiek', '', 'pizzadeeg 1; San Marzano tomatensaus 70; fior di latte mozzarella 80; Prosciutto Cotto 50; kastanjechampignons 40; olijfolie 6'],
    ['prosciutto-crudo', 'Prosciutto Crudo', 'Klassiek', '', 'pizzadeeg 1; San Marzano tomatensaus 70; Parmezaanse kaas 15; fior di latte mozzarella 80; Prosciutto Crudo 50; rucola 15; balsamicostroop 10; olijfolie 6'],
    ['pollo', 'Pollo', 'Klassiek', '', 'pizzadeeg 1; San Marzano tomatensaus 70; fior di latte mozzarella 80; gekruide kip 50; paprika 30; rode ui 20; olijfolie 6'],
    ['gehakt', 'Carne Macinata', 'Klassiek', '', 'pizzadeeg 1; San Marzano tomatensaus 70; fior di latte mozzarella 80; gekruid rundergehakt 50; rode ui 20; groene paprika 30; olijfolie 6'],
    ['bianca-tartufo', 'Bianca Tartufo e Funghi', 'Deluxe special', 'vega', 'pizzadeeg 1; ricotta 50; fior di latte mozzarella 80; kastanjechampignons 40; truffelsalsa 10; olijfolie 6'],
    ['pesto-pomodori', 'Pesto e Pomodori Secchi', 'Deluxe special', 'vega', 'pizzadeeg 1; basilicumpesto 40; Parmezaanse kaas 15; fior di latte mozzarella 80; basilicum 2; zongedroogde tomaten 40; ricotta 15; olijfolie 6'],
    ['asperge-deluxe', 'Asparagi', 'Deluxe special', '', 'pizzadeeg 1; crème fraîche met citroenrasp 50; Parmezaanse kaas 15; fior di latte mozzarella 80; groene asperges 40; pancetta 50; gekookt ei 1; olijfolie 6'],
    ['salsiccia-friarielli', 'Salsiccia e Friarielli', 'Deluxe special', '', 'pizzadeeg 1; Parmezaanse kaas 15; fior di latte mozzarella 80; Italiaanse salsiccia 50; friarielli 40; pittige olie 10; olijfolie 6'],
    ['salsiccia-funghi-truffel', 'Salsiccia, Funghi e Tartufo', 'Deluxe special', '', 'pizzadeeg 1; fior di latte mozzarella 80; Italiaanse salsiccia 50; kastanjechampignons 40; truffelsalsa 10; olijfolie 6'],
    ['bambini', 'Bambini', 'Kinderen', 'vega', 'klein pizzadeeg 1; San Marzano tomatensaus 50; Parmezaanse kaas 10; fior di latte mozzarella 60; basilicum 1; olijfolie 4'],
    ['vega', 'Giardino di Napoli', 'Klassiek', 'vega', 'pizzadeeg 1; San Marzano tomatensaus 70; Parmezaanse kaas 15; fior di latte mozzarella 80; basilicum 2; groene paprika 30; kastanjechampignons 30; rode ui 20; olijfolie 6'],
    ['tonijn', 'Tonno', 'Klassiek', '', 'pizzadeeg 1; San Marzano tomatensaus 70; Parmezaanse kaas 15; fior di latte mozzarella 80; basilicum 2; tonijn 50; rode ui 20; olijfolie 6', 'vis'],
    ['pittige-salami', 'Diavola alla Cipolla', 'Klassiek', '', 'pizzadeeg 1; San Marzano tomatensaus 70; Parmezaanse kaas 15; fior di latte mozzarella 80; basilicum 2; salame piccante 40; rode ui 20; olijfolie 6'],
    ['bianca-prosciutto', 'Prosciutto e Funghi', 'Klassiek', '', 'pizzadeeg 1; mascarpone 50; Parmezaanse kaas 15; provolone 50; kastanjechampignons 30; rode ui 20; Prosciutto Cotto 50; olijfolie 6', 'varken'],
    ['salsiccia', 'Salsiccia', 'Klassiek', '', 'pizzadeeg 1; San Marzano tomatensaus 70; Parmezaanse kaas 15; fior di latte mozzarella 80; Italiaanse salsiccia 50; rode ui 20; groene paprika 30; olijfolie 6', 'varken'],
    ['bianca-funghi-burrata', 'Bianca Funghi e Burrata', 'Deluxe special', 'vega', 'pizzadeeg 1; mascarpone 50; kastanjechampignons 40; burrata 1; rucola 15; olijfolie 6']
  ];
}

// "Basis, topping, topping" uit een ingrediëntenregel, zonder hoeveelheden, deeg en olijfolie: dit is de omschrijving op de bestelpagina.
function omschrijvingUitRegel_(regel) {
  return regel.split(';').map(function (stuk) { return stuk.trim().replace(/\s+\d+(?:,\d+)?$/, ''); })
    .filter(function (naam) { return naam !== '' && ['pizzadeeg', 'klein pizzadeeg', 'olijfolie'].indexOf(naam) === -1; }).join(', ');
}

// Voorbeeldeditie en de zes pizza's van de flyer (prijzen leeg: die vult de organisator in).
function voorbeeldRijen() {
  var pizza = function (id, naam, omschrijving, uitgelicht, volgorde) {
    return { editie: '2027-01', id: id, naam: naam, omschrijving: omschrijving, prijs: '', uitgelicht: uitgelicht, actief: true, volgorde: volgorde };
  };
  return {
    Edities: [{
      editie: '2027-01', actief: false, titel: 'Pizza-avond Westvaartpark', datum: '2027-01-23',
      eersteKwartier: '17:00', laatsteKwartier: '19:15', bestellenTot: '2027-01-21 23:59',
      zachteGrens: 20, hardeGrens: 30, maxPerBestelling: 8, tikkieUrl: '', adres: 'Palmkool 31', contactEmail: ''
    }],
    Keukenleden: [{ email: 'pizzawestvaartpark@gmail.com', naam: 'Beheer', actief: true }],
    Instellingen: standaardInstellingen(),
    Ingredienten: startIngredienten_().map(function (i) { return { ingredient: i[0], eenheid: i[1], allergenen: i[2], opmerking: i[3] }; }),
    Recepten: startRecepten_().map(function (r) {
      return { id: r[0], naam: r[1], categorie: r[2], dieet: r[3], omschrijving: omschrijvingUitRegel_(r[4]), ingredienten: r[4], actief: true, dier: r[5] || '' };
    }),
    Menu: [
      pizza('margherita', 'Margherita', 'Tomaat, mozzarella, basilicum', false, 1),
      pizza('marinara', 'Marinara', 'Tomaat, knoflook, oregano (vegan)', false, 2),
      pizza('diavola', 'Diavola', 'Tomaat, mozzarella, pittige salami', false, 3),
      pizza('prosciutto-funghi', 'Prosciutto e funghi', 'Tomaat, mozzarella, ham, champignons', false, 4),
      pizza('quattro-formaggi', 'Quattro formaggi', 'Mozzarella, gorgonzola, provolone, Parmezaan', false, 5),
      pizza('bambini', 'Bambini', 'Kleine pizza met tomaat en mozzarella', true, 6)
    ]
  };
}

// Zorgt dat de kop van een tabblad alle kolommen heeft: een leeg tabblad krijgt de volledige kop, een bestaand tabblad krijgt alleen de
// ontbrekende kolommen achteraan. Niets wordt gewist of verplaatst. Gooit als de bestaande kop in een andere volgorde staat
// (de rijen worden op positie gelezen). -> lijst van toegevoegde kolommen.
function migreerKop_(blad, def) {
  var breed = blad.getLastColumn();
  var kop = breed > 0 ? blad.getRange(1, 1, 1, breed).getValues()[0].map(function (k) { return String(k).trim(); }) : [];
  if (!kopKomtOvereen(kop, def.kolommen)) {
    throw new Error('Tabblad ' + def.naam + ' heeft de kolommen in een andere volgorde dan verwacht (' + def.kolommen.join(', ') + '); pas de kop handmatig aan.');
  }
  while (kop.length && kop[kop.length - 1] === '') kop.pop();
  var ontbreekt = ontbrekendeKolommen(kop, def.kolommen);
  if (ontbreekt.length === 0) return [];
  var begin = kop.length + 1;
  if (begin + ontbreekt.length - 1 > blad.getMaxColumns()) blad.insertColumnsAfter(blad.getMaxColumns(), begin + ontbreekt.length - 1 - blad.getMaxColumns());
  blad.getRange(1, begin, 1, ontbreekt.length).setValues([ontbreekt]).setFontWeight('bold');
  return ontbreekt;
}

// Maakt ontbrekende tabbladen en kolommen, vult voorbeeldgegevens bij lege tabbladen (Edities, Menu, Ingredienten, Recepten, ...),
// voegt ontbrekende instellingen toe en zet de triggers. Veilig om nog eens te draaien: bestaande tabbladen en gegevens blijven staan.
function installeer() {
  var ss = pizzaSpreadsheet_();
  ss.setSpreadsheetTimeZone(TIJDZONE);
  var voorbeeld = voorbeeldRijen();
  tabbladDefinities().forEach(function (def) {
    var blad = ss.getSheetByName(def.naam);
    if (!blad) blad = ss.insertSheet(def.naam);
    migreerKop_(blad, def);
    blad.setFrozenRows(1);
    def.tekstKolommen.forEach(function (k) {
      blad.getRange(1, def.kolommen.indexOf(k) + 1, blad.getMaxRows(), 1).setNumberFormat('@');
    });
    var rijen = null;
    if (def.naam === 'Instellingen') {
      var bestaand = blad.getLastRow() < 2 ? [] : blad.getRange(2, 1, blad.getLastRow() - 1, def.kolommen.length).getValues()
        .map(function (r) { return rijNaarObject_(def.kolommen, r); });
      rijen = ontbrekendeInstellingen(bestaand, standaardInstellingen());
    } else if (voorbeeld[def.naam] && blad.getLastRow() < 2) {
      rijen = voorbeeld[def.naam];
    }
    if (rijen && rijen.length) {
      var waarden = rijen.map(function (o) { return objectNaarRij_(def.kolommen, o); });
      var eerste = Math.max(2, blad.getLastRow() + 1);
      if (eerste + waarden.length - 1 > blad.getMaxRows()) blad.insertRowsAfter(blad.getMaxRows(), eerste + waarden.length - 1 - blad.getMaxRows());
      blad.getRange(eerste, 1, waarden.length, def.kolommen.length).setValues(waarden);
    }
  });
  var leeg = ss.getSheetByName('Sheet1') || ss.getSheetByName('Blad1');
  if (leeg && leeg.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(leeg);
  installeerTriggers();
}

// Eén trigger per taak: opschonen (dagelijks) en verwerkMailwachtrij (elk kwartier).
function installeerTriggers() {
  var eigen = ['opschonen', 'verwerkMailwachtrij'];
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (eigen.indexOf(t.getHandlerFunction()) !== -1) ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('opschonen').timeBased().everyDays(1).atHour(4).create();
  ScriptApp.newTrigger('verwerkMailwachtrij').timeBased().everyMinutes(15).create();
}
