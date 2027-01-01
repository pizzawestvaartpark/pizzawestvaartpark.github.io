// Publieke handlers: behandelGet (config) en behandelPost (bestellen). Puur met een deps-object, getest met Node.
// deps = { opslag: { edities, menuRijen, bestellingen(editie), voegBestellingToe(rij), werkBestellingBij, log(soort, nummer, melding) },
//          mailer: { stuur({aan, onderwerp, html}) }, nu(), metSlot(fn), cache: { lees(k), zet(k, v, sec) } }
// Uitbreiding 2: deps.opslag.{instelling, ingredienten, recepten, interesse, voegInteresseToe, werkInteresseBij}, deps.willekeurig(lengte) en deps.hashVol(tekst) (volledige SHA-256, hex).
// Vereist: alle bestanden in regels/, sjablonen.js, eigen.js (zelf wijzigen), sessie.js (sessieGelijk_). Logregels bevatten nooit naam, e-mail, telefoon of dieetwens.

// Schrijft een instellingsmelding hooguit één keer per uur in het logboek (de pagina wordt vaak opgevraagd).
function logInstelling_(deps, melding) {
  try {
    var sleutel = 'log:' + melding;
    if (deps.cache && deps.cache.lees(sleutel)) return;
    if (deps.cache) deps.cache.zet(sleutel, '1', 3600);
    deps.opslag.log('instelling', '', melding);
  } catch (e) { /* het logboek mag de pagina nooit breken */ }
}

// Leest een tabblad van het receptenboek; een ontbrekend tabblad (installeer nog niet gedraaid) breekt de pagina niet.
function leesRijenVeilig_(deps, naam, tabblad) {
  try {
    return deps.opslag[naam]();
  } catch (e) {
    logInstelling_(deps, 'Tabblad ' + tabblad + ' kon niet gelezen worden; voer installeer uit in het script.');
    return [];
  }
}

// -> { editie, pizzas, recepten } of null als er geen actieve editie is. Het menu komt uit menu + receptenboek (menuUitRecepten).
function leesActief_(deps) {
  var edities = deps.opslag.edities().map(leesEditie);
  var keuze = kiesActieveEditie(edities);
  if (keuze.waarschuwing) logInstelling_(deps, keuze.waarschuwing);
  if (!keuze.editie) return null;
  valideerEditie(keuze.editie).forEach(function (m) { logInstelling_(deps, 'Editie ' + keuze.editie.editie + ': ' + m); });
  var ingredienten = leesIngredienten(leesRijenVeilig_(deps, 'ingredienten', 'Ingredienten'));
  ingredienten.meldingen.forEach(function (m) { logInstelling_(deps, m); });
  var recepten = leesRecepten(leesRijenVeilig_(deps, 'recepten', 'Recepten'), ingredienten.lijst);
  recepten.meldingen.forEach(function (m) { logInstelling_(deps, m); });
  var menu = menuUitRecepten(deps.opslag.menuRijen(), recepten.recepten, keuze.editie.editie);
  menu.meldingen.forEach(function (m) { logInstelling_(deps, m); });
  return { editie: keuze.editie, pizzas: menu.pizzas, recepten: recepten.recepten, ingredienten: ingredienten.lijst, extras: leesExtrasVeilig_(deps) };
}

// Menu zoals de pagina het krijgt: allergenen als labels ('Gluten', 'Melk') in EU-14-volgorde.
function menuVoorPagina_(pizzas) {
  return pizzas.map(function (p) {
    var kopie = {};
    Object.keys(p).forEach(function (k) { kopie[k] = p[k]; });
    var gevraagd = {};
    (p.allergenen || []).forEach(function (a) { gevraagd[a] = true; });
    kopie.allergenen = ALLERGENEN.filter(function (a) { return gevraagd[a.sleutel]; }).map(function (a) { return a.label; });
    return kopie;
  });
}

// De extra's uit Instellingen; lukt lezen niet, dan geen extra's (bestellen blijft werken).
function leesExtrasVeilig_(deps) {
  try {
    return leesExtras(deps.opslag.instelling('extras'));
  } catch (e) {
    logInstelling_(deps, 'De extra\'s konden niet gelezen worden.');
    return [];
  }
}

// Extra zoals de pagina hem krijgt: allergenen als labels, zonder ingrediënten.
function extraVoorPagina_(x) {
  var namen = {};
  ALLERGENEN.forEach(function (a) { namen[a.sleutel] = a.label; });
  return {
    id: x.id, naam: x.naam, vraag: x.vraag, prijsCenten: x.prijsCenten,
    allergenen: x.allergenen.map(function (s) { return namen[s]; }), dier: x.dier
  };
}

// Publiek alleen ja/nee: het exacte aantal blijft intern (resterendePizzas).
function uitverkochtVan_(editie, bestellingen) {
  var r = resterendePizzas(editie, bestellingen);
  return r !== null && r <= 0;
}

// siteUrl uit tabblad Instellingen; '' als die ontbreekt of niet te lezen is.
function siteUrlVan_(deps) {
  try { return deps.opslag.instelling('siteUrl') || ''; } catch (e) { return ''; }
}

// [{ kwartier, label, status, vrij, drukte }]. status = 'rustig', 'druk' (vanaf de helft van de zachte grens) of 'vol'.
// Er staat niet in hoeveel er nog past; of een bestelling past beslist de server bij het bestellen.
// vrij en drukte zijn er voor pagina's uit de cache: vrij is alleen nog 0 (vol) of het maximum per bestelling.
function kwartierLijst_(editie, bestellingen) {
  var bezet = bezetting(bestellingen);
  return kwartieren(editie).map(function (k) {
    var n = bezet[k] || 0;
    var drukte = n * 2 >= editie.zachteGrens ? 'druk' : 'rustig';
    var vol = n >= editie.zachteGrens;
    return { kwartier: k, label: kwartierLabel(k), status: vol ? 'vol' : drukte, vrij: vol ? 0 : editie.maxPerBestelling, drukte: drukte };
  });
}

function volAntwoord_(editie, aantal, bestellingen) {
  return {
    ok: false, code: 'VOL', kwartieren: kwartierLijst_(editie, bestellingen),
    melding: 'In dat kwartier is niet genoeg plek meer voor ' + aantal + (aantal === 1 ? ' pizza' : ' pizza\'s') + '. Kies een ander kwartier of minder pizza\'s.'
  };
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
    if (params && params.actie === 'foto') return fotoOphalen_(params, deps);
    if (!params || params.actie !== 'config') return { ok: false, code: 'ONGELDIG', fouten: { actie: 'Onbekende actie.' } };
    var actief = leesActief_(deps);
    if (!actief) return { ok: true, editie: null };
    var e = actief.editie;
    var bestellingen = deps.opslag.bestellingen(e.editie);
    var versies = fotoVersies_(deps);
    return {
      ok: true,
      editie: {
        editie: e.editie, titel: e.titel, datum: e.datum, adres: e.adres,
        bestellenTot: e.bestellenTot ? e.bestellenTot.toISOString() : null,
        open: bestellenOpen(e, deps.nu()) && kwartieren(e).length > 0,
        maxPerBestelling: e.maxPerBestelling
      },
      menu: fotoVersieBij_(menuVoorPagina_(actief.pizzas), 'pizza', versies),
      extras: fotoVersieBij_(actief.extras.filter(extraBestelbaar).map(extraVoorPagina_), 'extra', versies),
      kwartieren: kwartierLijst_(e, bestellingen),
      uitverkocht: uitverkochtVan_(e, bestellingen)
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
    if (invoer && typeof invoer === 'object' && EIGEN_ACTIES_.indexOf(invoer.actie) !== -1) return behandelEigen(invoer, deps);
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
function drukTelling_(deps, cacheSleutel) {
  var tekst = deps.cache.lees(cacheSleutel || BESTEL_DRUK_SLEUTEL_);
  var m = /^(\d+)\|(\d+)$/.exec(tekst || '');
  if (!m) return { aantal: 0, begin: deps.nu().getTime() };
  var begin = Number(m[2]);
  if (deps.nu().getTime() - begin >= BESTEL_DRUK_VENSTER_MS_) return { aantal: 0, begin: deps.nu().getTime() };
  return { aantal: Number(m[1]), begin: begin };
}

function drukVerhoog_(deps, telling, cacheSleutel) {
  var over = Math.max(1, Math.ceil((telling.begin + BESTEL_DRUK_VENSTER_MS_ - deps.nu().getTime()) / 1000));
  deps.cache.zet(cacheSleutel || BESTEL_DRUK_SLEUTEL_, (telling.aantal + 1) + '|' + telling.begin, over);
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
  var gecontroleerd = valideerBestelling(invoer, e, actief.pizzas, actief.extras);
  if (!gecontroleerd.ok) return { ok: false, code: 'ONGELDIG', fouten: gecontroleerd.fouten };
  var b = gecontroleerd.bestelling;
  var druk = drukTelling_(deps);
  if (druk.aantal >= BESTEL_DRUK_MAX_) {
    veiligLog_(deps, 'druk', '', 'Te veel bestellingen in korte tijd; bestelling geweigerd');
    return { ok: false, code: 'DRUK' };
  }
  var bestaand = deps.opslag.bestellingen(e.editie);
  var resterend = resterendePizzas(e, bestaand);
  if (resterend !== null && b.aantal > resterend) {
    veiligLog_(deps, 'uitverkocht', '', 'Bestelling van ' + b.aantal + ' pizza\'s geweigerd: nog ' + resterend + ' beschikbaar');
    return { ok: false, code: 'UITVERKOCHT', uitverkocht: resterend === 0 };
  }
  if (aantalVanDezeBuur_(bestaand, b) >= BESTEL_MAX_PER_CONTACT_) {
    veiligLog_(deps, 'dubbel', '', 'Bestelling geweigerd: al twee bestellingen op dit telefoonnummer of e-mailadres');
    return { ok: false, code: 'DUBBEL', contact: e.contactEmail };
  }
  var bezet = bezetting(bestaand);
  if (!pastInKwartier(e, bezet, b.kwartier, b.aantal, 'zacht')) {
    veiligLog_(deps, 'vol', '', 'Kwartier ' + b.kwartier + ' is vol voor ' + b.aantal + ' pizza\'s');
    return volAntwoord_(e, b.aantal, bestaand);
  }
  var nummer = volgendNummer_(deps, e.editie, bestaand);
  // persoonlijke sleutel: alleen de hash wordt bewaard; de sleutel zelf staat alleen in de bevestigingsmail
  var sleutel = deps.willekeurig(24);
  tikkieNoteer_(e, deps); // vóór het moment van de bestelling, zodat deze zelf ook meetelt
  var rij = {
    editie: e.editie, nummer: nummer, moment: deps.nu().toISOString(), naam: b.naam, email: b.email, telefoon: b.telefoon,
    kwartier: b.kwartier, pizzas: b.pizzas, extras: b.extras, aantal: b.aantal, totaalCenten: b.totaalCenten, dieetwens: b.dieetwens,
    betaald: false, status: 'besteld', bron: 'site', bedanktVerstuurd: false,
    sleutelHash: deps.hashVol(sleutel), herinnerdOp: '', interesse: invoer.interesse === true
  };
  deps.opslag.voegBestellingToe(rij);
  tikkieMailAlsVol_(e, bestaand, rij, deps);
  drukVerhoog_(deps, druk);
  veiligLog_(deps, 'bestelling', nummer, b.aantal + ' pizza\'s in kwartier ' + b.kwartier);
  var siteUrl = siteUrlVan_(deps);
  var afmeldSleutel = rij.interesse ? interesseToevoegen_(deps, b) : '';
  try {
    var mail = sjabloonBevestiging(rij, e, actief.pizzas, {
      link: eigenLink_(siteUrl, nummer, sleutel),
      afmeldLink: afmeldSleutel ? afmeldLink_(siteUrl, afmeldSleutel) : '',
      teksten: mailTekstenLaden_(deps)
    });
    deps.mailer.stuur({ aan: b.email, onderwerp: mail.onderwerp, html: mail.html });
  } catch (mailFout) {
    meldFout_(deps, 'Bevestigingsmail voor ' + nummer + ' mislukt', mailFout);
  }
  return {
    ok: true, nummer: nummer, totaalCenten: b.totaalCenten, totaalTekst: centenNaarTekst(b.totaalCenten),
    kwartierLabel: kwartierLabel(b.kwartier), adres: e.adres, tikkieUrl: /^https:\/\//.test(e.tikkieUrl || '') ? e.tikkieUrl : ''
  };
}

// Zet de koper op de interesselijst (alleen na een expliciet vinkje). Een adres dat al actief op de lijst staat wordt niet dubbel toegevoegd;
// een eerder afgemeld adres wordt weer actief. -> afmeldsleutel voor in de mail, of '' (al actief of mislukt). Een fout breekt de bestelling nooit.
function interesseToevoegen_(deps, b) {
  try {
    var email = b.email.toLowerCase();
    var bestaand = null;
    deps.opslag.interesse().forEach(function (i) { if (bestaand === null && i.email === email) bestaand = i; });
    if (bestaand && bestaand.actief) return '';
    var sleutel = deps.willekeurig(24);
    var hash = deps.hashVol(sleutel);
    var sinds = deps.nu().toISOString();
    if (bestaand && bestaand.sleutelHash) {
      deps.opslag.werkInteresseBij(bestaand.sleutelHash, { actief: true, sinds: sinds, sleutelHash: hash, naam: b.naam });
    } else {
      deps.opslag.voegInteresseToe({ email: email, naam: b.naam, sinds: sinds, sleutelHash: hash, actief: true });
    }
    veiligLog_(deps, 'interesse', '', 'Aangemeld voor de volgende pizza-avond');
    return sleutel;
  } catch (fout) {
    meldFout_(deps, 'Aanmelden voor de interesselijst mislukt', fout);
    return '';
  }
}
