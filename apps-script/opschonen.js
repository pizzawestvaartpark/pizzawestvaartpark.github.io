// Opschonen: bestellingen van edities die meer dan 31 dagen geleden waren en oude regels in de Mailwachtrij verdwijnen.
// opschonenMet_ is puur met een deps-object (getest met Node); opschonen() is de dagelijkse trigger.
// Vereist: opslag.js (verlopenEdities_), publiek.js (veiligLog_, meldFout_).
// deps.opslag: edities(), verwijderBestellingen(editie) -> aantal, verwijderMailwachtrijOuderDan(grens: Date) -> aantal, log(...).

var OPSCHOON_DAGEN_ = 31;

// Is deze Mailwachtrij-moment (Date of ISO-tekst) ouder dan de grens? Onleesbaar blijft staan.
function mailOuderDan_(moment, grens) {
  var t = Object.prototype.toString.call(moment) === '[object Date]' ? moment.getTime() : Date.parse(String(moment));
  return !isNaN(t) && t < grens.getTime();
}

// -> { bestellingen, mail }. Gooit nooit.
function opschonenMet_(deps) {
  var resultaat = { bestellingen: 0, mail: 0 };
  try {
    var nu = deps.nu();
    var namen = verlopenEdities_(deps.opslag.edities(), nu);
    deps.metSlot(function () {
      namen.forEach(function (editie) { resultaat.bestellingen += deps.opslag.verwijderBestellingen(editie) || 0; });
      resultaat.mail = deps.opslag.verwijderMailwachtrijOuderDan(new Date(nu.getTime() - OPSCHOON_DAGEN_ * 24 * 3600 * 1000)) || 0;
    });
    if (resultaat.bestellingen > 0 || resultaat.mail > 0) {
      veiligLog_(deps, 'opschonen', '', resultaat.bestellingen + ' oude bestellingen en ' + resultaat.mail + ' oude wachtrijmails verwijderd');
    }
  } catch (e) {
    meldFout_(deps, 'Opschonen mislukt', e);
  }
  return resultaat;
}

// Dagelijkse trigger (zie installeerTriggers).
function opschonen() {
  return opschonenMet_(maakDeps_());
}
