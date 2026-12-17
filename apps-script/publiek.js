// Publieke handlers: behandelGet (config) en behandelPost (bestellen). Puur met een deps-object, getest met Node.
// deps = { opslag: { edities, menuRijen, bestellingen(editie), voegBestellingToe(rij), werkBestellingBij, log(soort, nummer, melding) },
//          mailer: { stuur({aan, onderwerp, html}) }, nu(), metSlot(fn), cache: { lees(k), zet(k, v, sec) } }
// Vereist: alle bestanden in regels/, sjablonen.js. Logregels bevatten nooit naam, e-mail, telefoon of dieetwens.

// Schrijft een instellingsmelding hooguit één keer per uur in het logboek (de pagina wordt vaak opgevraagd).
function logInstelling_(deps, melding) {
  try {
    var sleutel = 'log:' + melding;
    if (deps.cache && deps.cache.lees(sleutel)) return;
    if (deps.cache) deps.cache.zet(sleutel, '1', 3600);
    deps.opslag.log('instelling', '', melding);
  } catch (e) { /* het logboek mag de pagina nooit breken */ }
}

// -> { editie, pizzas, menuMeldingen } of null als er geen actieve editie is.
function leesActief_(deps) {
  var edities = deps.opslag.edities().map(leesEditie);
  var keuze = kiesActieveEditie(edities);
  if (keuze.waarschuwing) logInstelling_(deps, keuze.waarschuwing);
  if (!keuze.editie) return null;
  valideerEditie(keuze.editie).forEach(function (m) { logInstelling_(deps, 'Editie ' + keuze.editie.editie + ': ' + m); });
  var menu = leesMenu(deps.opslag.menuRijen(), keuze.editie.editie);
  menu.meldingen.forEach(function (m) { logInstelling_(deps, m); });
  return { editie: keuze.editie, pizzas: menu.pizzas };
}

// [{ kwartier, label, vrij }]: vrij = zachte grens min bezet, minimaal 0.
function kwartierLijst_(editie, bestellingen) {
  var bezet = bezetting(bestellingen);
  return kwartieren(editie).map(function (k) {
    return { kwartier: k, label: kwartierLabel(k), vrij: Math.max(0, editie.zachteGrens - (bezet[k] || 0)) };
  });
}

function contactVan_(deps) {
  try {
    var actief = kiesActieveEditie(deps.opslag.edities().map(leesEditie)).editie;
    return actief ? actief.contactEmail : '';
  } catch (e) { return ''; }
}

// Een logfout mag nooit een bestelling laten mislukken.
function veiligLog_(deps, soort, nummer, melding) {
  try { deps.opslag.log(soort, nummer, melding); } catch (e) { /* negeren */ }
}

function meldFout_(deps, wat, e) {
  try { deps.opslag.log('fout', '', wat + ' (' + String(e && e.name || 'Error') + ')'); } catch (e2) { /* negeren */ }
}

function behandelGet(params, deps) {
  try {
    if (!params || params.actie !== 'config') return { ok: false, code: 'ONGELDIG', fouten: { actie: 'Onbekende actie.' } };
    var actief = leesActief_(deps);
    if (!actief) return { ok: true, editie: null };
    var e = actief.editie;
    return {
      ok: true,
      editie: {
        editie: e.editie, titel: e.titel, datum: e.datum, adres: e.adres,
        bestellenTot: e.bestellenTot ? e.bestellenTot.toISOString() : null,
        open: bestellenOpen(e, deps.nu()) && kwartieren(e).length > 0,
        maxPerBestelling: e.maxPerBestelling
      },
      menu: actief.pizzas,
      kwartieren: kwartierLijst_(e, deps.opslag.bestellingen(e.editie))
    };
  } catch (fout) {
    meldFout_(deps, 'Fout bij ophalen van de pagina', fout);
    return { ok: false, code: 'FOUT', contact: contactVan_(deps) };
  }
}

function behandelPost(tekst, deps) {
  var invoer;
  try {
    invoer = JSON.parse(tekst);
  } catch (e) {
    meldFout_(deps, 'Verzoek was geen geldige JSON', e);
    return { ok: false, code: 'FOUT', contact: contactVan_(deps) };
  }
  try {
    if (!invoer || typeof invoer !== 'object' || invoer.actie !== 'bestellen') {
      return { ok: false, code: 'ONGELDIG', fouten: { actie: 'Onbekende actie.' } };
    }
    return deps.metSlot(function () { return bestel_(invoer, deps); });
  } catch (fout) {
    meldFout_(deps, 'Fout bij bestellen', fout);
    return { ok: false, code: 'FOUT', contact: contactVan_(deps) };
  }
}

var BESTEL_DRUK_SLEUTEL_ = 'bestel:druk';
var BESTEL_DRUK_MAX_ = 15;
var BESTEL_DRUK_VENSTER_MS_ = 10 * 60 * 1000;
var BESTEL_MAX_PER_CONTACT_ = 2;

// Aantal bestellingen van de site in het lopende tijdvak van 10 minuten (vast venster; de teller staat als 'aantal|beginMs' in de cache).
function drukTelling_(deps) {
  var tekst = deps.cache.lees(BESTEL_DRUK_SLEUTEL_);
  var m = /^(\d+)\|(\d+)$/.exec(tekst || '');
  if (!m) return { aantal: 0, begin: deps.nu().getTime() };
  var begin = Number(m[2]);
  if (deps.nu().getTime() - begin >= BESTEL_DRUK_VENSTER_MS_) return { aantal: 0, begin: deps.nu().getTime() };
  return { aantal: Number(m[1]), begin: begin };
}

function drukVerhoog_(deps, telling) {
  var over = Math.max(1, Math.ceil((telling.begin + BESTEL_DRUK_VENSTER_MS_ - deps.nu().getTime()) / 1000));
  deps.cache.zet(BESTEL_DRUK_SLEUTEL_, (telling.aantal + 1) + '|' + telling.begin, over);
}

// Hoeveel niet-geannuleerde bestellingen heeft dit telefoonnummer of e-mailadres al? (hoogste van de twee)
function aantalVanDezeBuur_(bestaand, b) {
  var tel = 0; var mail = 0;
  bestaand.forEach(function (x) {
    if (x.status === 'geannuleerd') return;
    if (b.telefoon && x.telefoon === b.telefoon) tel++;
    if (b.email && String(x.email).toLowerCase() === b.email.toLowerCase()) mail++;
  });
  return Math.max(tel, mail);
}

// Draait binnen het slot: controle van de capaciteit en opslaan zijn één stap.
function bestel_(invoer, deps) {
  var actief = leesActief_(deps);
  if (!actief) return { ok: false, code: 'GESLOTEN' };
  var e = actief.editie;
  if (!bestellenOpen(e, deps.nu())) return { ok: false, code: 'GESLOTEN' };
  var gecontroleerd = valideerBestelling(invoer, e, actief.pizzas);
  if (!gecontroleerd.ok) return { ok: false, code: 'ONGELDIG', fouten: gecontroleerd.fouten };
  var b = gecontroleerd.bestelling;
  var druk = drukTelling_(deps);
  if (druk.aantal >= BESTEL_DRUK_MAX_) {
    veiligLog_(deps, 'druk', '', 'Te veel bestellingen in korte tijd; bestelling geweigerd');
    return { ok: false, code: 'DRUK' };
  }
  var bestaand = deps.opslag.bestellingen(e.editie);
  if (aantalVanDezeBuur_(bestaand, b) >= BESTEL_MAX_PER_CONTACT_) {
    veiligLog_(deps, 'dubbel', '', 'Bestelling geweigerd: al twee bestellingen op dit telefoonnummer of e-mailadres');
    return { ok: false, code: 'DUBBEL', contact: e.contactEmail };
  }
  var bezet = bezetting(bestaand);
  if (!pastInKwartier(e, bezet, b.kwartier, b.aantal, 'zacht')) {
    veiligLog_(deps, 'vol', '', 'Kwartier ' + b.kwartier + ' is vol voor ' + b.aantal + ' pizza\'s');
    return { ok: false, code: 'VOL', kwartieren: kwartierLijst_(e, bestaand) };
  }
  var nummer = volgendBestelnummer(bestaand.map(function (x) { return x.nummer; }));
  var rij = {
    editie: e.editie, nummer: nummer, moment: deps.nu().toISOString(), naam: b.naam, email: b.email, telefoon: b.telefoon,
    kwartier: b.kwartier, pizzas: b.pizzas, aantal: b.aantal, totaalCenten: b.totaalCenten, dieetwens: b.dieetwens,
    betaald: false, status: 'besteld', bron: 'site', bedanktVerstuurd: false
  };
  deps.opslag.voegBestellingToe(rij);
  drukVerhoog_(deps, druk);
  veiligLog_(deps, 'bestelling', nummer, b.aantal + ' pizza\'s in kwartier ' + b.kwartier);
  try {
    var mail = sjabloonBevestiging(rij, e, actief.pizzas);
    deps.mailer.stuur({ aan: b.email, onderwerp: mail.onderwerp, html: mail.html });
  } catch (mailFout) {
    meldFout_(deps, 'Bevestigingsmail voor ' + nummer + ' mislukt', mailFout);
  }
  return {
    ok: true, nummer: nummer, totaalCenten: b.totaalCenten, totaalTekst: centenNaarTekst(b.totaalCenten),
    kwartierLabel: kwartierLabel(b.kwartier), adres: e.adres, tikkieUrl: /^https:\/\//.test(e.tikkieUrl || '') ? e.tikkieUrl : ''
  };
}
