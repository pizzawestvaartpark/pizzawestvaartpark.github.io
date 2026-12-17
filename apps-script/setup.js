// Tabbladen en voorbeeldgegevens. tabbladDefinities en voorbeeldRijen zijn puur (getest met Node);
// installeer en installeerTriggers raken Google en zijn dunne wrappers.

// Tekstkolommen: Sheets maakt van '17:15' een tijd en van '0612345678' een getal; deze kolommen blijven tekst.
function tabbladDefinities() {
  return [
    { naam: 'Edities', kolommen: ['editie', 'actief', 'titel', 'datum', 'eersteKwartier', 'laatsteKwartier', 'bestellenTot', 'zachteGrens', 'hardeGrens', 'maxPerBestelling', 'tikkieUrl', 'adres', 'contactEmail'], tekstKolommen: ['editie', 'eersteKwartier', 'laatsteKwartier'] },
    { naam: 'Menu', kolommen: ['editie', 'id', 'naam', 'omschrijving', 'prijs', 'uitgelicht', 'actief', 'volgorde'], tekstKolommen: ['editie', 'id'] },
    { naam: 'Bestellingen', kolommen: ['editie', 'nummer', 'moment', 'naam', 'email', 'telefoon', 'kwartier', 'pizzas', 'aantal', 'totaalCenten', 'dieetwens', 'betaald', 'status', 'bron', 'bedanktVerstuurd'], tekstKolommen: ['editie', 'nummer', 'moment', 'naam', 'email', 'telefoon', 'kwartier', 'pizzas', 'dieetwens'] },
    { naam: 'Mailwachtrij', kolommen: ['moment', 'aan', 'onderwerp', 'tekst', 'status', 'fout', 'pogingen'], tekstKolommen: [] },
    { naam: 'Log', kolommen: ['moment', 'soort', 'nummer', 'melding'], tekstKolommen: [] },
    { naam: 'Keukenleden', kolommen: ['email', 'naam', 'actief'], tekstKolommen: ['email', 'naam'] },
    { naam: 'Instellingen', kolommen: ['sleutel', 'waarde'], tekstKolommen: ['sleutel', 'waarde'] }
  ];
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
    Instellingen: [{ sleutel: 'oauthClientId', waarde: '' }],
    Menu: [
      pizza('margherita', 'Margherita', 'Tomaat, mozzarella, basilicum', false, 1),
      pizza('marinara', 'Marinara', 'Tomaat, knoflook, oregano (vegan)', false, 2),
      pizza('diavola', 'Diavola', 'Tomaat, mozzarella, pittige salami', false, 3),
      pizza('prosciutto-funghi', 'Prosciutto e funghi', 'Tomaat, mozzarella, ham, champignons', false, 4),
      pizza('quattro-formaggi', 'Quattro formaggi', 'Mozzarella, gorgonzola, provolone, Parmezaan', false, 5),
      pizza('bambini', 'Pizza bambini', 'Kleine pizza met tomaat en mozzarella', true, 6)
    ]
  };
}

// Maakt ontbrekende tabbladen met de juiste koppen, vult voorbeeldgegevens bij lege Edities/Menu en zet de triggers.
// Veilig om nog eens te draaien: bestaande tabbladen en gegevens blijven staan.
function installeer() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  ss.setSpreadsheetTimeZone(TIJDZONE);
  var voorbeeld = voorbeeldRijen();
  tabbladDefinities().forEach(function (def) {
    var blad = ss.getSheetByName(def.naam);
    if (!blad) blad = ss.insertSheet(def.naam);
    var kop = blad.getRange(1, 1, 1, def.kolommen.length);
    kop.setValues([def.kolommen]).setFontWeight('bold');
    blad.setFrozenRows(1);
    def.tekstKolommen.forEach(function (k) {
      blad.getRange(1, def.kolommen.indexOf(k) + 1, blad.getMaxRows(), 1).setNumberFormat('@');
    });
    if (voorbeeld[def.naam] && blad.getLastRow() < 2) {
      var rijen = voorbeeld[def.naam].map(function (o) { return objectNaarRij_(def.kolommen, o); });
      blad.getRange(2, 1, rijen.length, def.kolommen.length).setValues(rijen);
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
