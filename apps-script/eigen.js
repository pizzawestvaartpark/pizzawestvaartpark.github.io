// Zelf bekijken, wijzigen en annuleren via de persoonlijke link uit de bevestigingsmail, en afmelden van de interesselijst.
// Puur met een deps-object (zie publiek.js), getest met Node. Vereist: regels/, sjablonen.js, publiek.js (leesActief_, kwartierLijst_, menuVoorPagina_,
// siteUrlVan_, veiligLog_, meldFout_, drukTelling_, drukVerhoog_), sessie.js (sessieGelijk_ voor de constant-time vergelijking).
// De sleutel zelf wordt nergens gelogd of bewaard (alleen de SHA-256-hash staat in de Sheet). Logregels bevatten geen naam, e-mailadres, telefoon of dieetwens.
// Een onbekend nummer en een verkeerde sleutel geven hetzelfde antwoord (ONBEKEND).

var EIGEN_ACTIES_ = ['eigenBekijken', 'eigenWijzigen', 'eigenAnnuleren', 'afmelden'];
var EIGEN_DRUK_SLEUTEL_ = 'eigen:druk';
var EIGEN_DRUK_MAX_ = 30;
var EIGEN_NUL_HASH_ = '0000000000000000000000000000000000000000000000000000000000000000';

function eigenOnbekend_() { return { ok: false, code: 'ONBEKEND' }; }

// Gedeelde teller van alle eigen-acties (10 minuten, globaal). Telt elke poging, ook mislukte: dat remt het raden van sleutels.
// -> true als de aanvraag door mag.
function eigenMagDoor_(deps) {
  var druk = drukTelling_(deps, EIGEN_DRUK_SLEUTEL_);
  if (druk.aantal >= EIGEN_DRUK_MAX_) {
    veiligLog_(deps, 'druk', '', 'Te veel verzoeken via persoonlijke links in korte tijd; verzoek geweigerd');
    return false;
  }
  drukVerhoog_(deps, druk, EIGEN_DRUK_SLEUTEL_);
  return true;
}

// Is dit een geldige sleutel voor de hash? Altijd precies één hash en één constant-time vergelijking, ook bij een onbekend nummer of ontbrekende hash.
function eigenSleutelKlopt_(deps, sleutel, verwachteHash) {
  var vorm = typeof sleutel === 'string' && /^[A-Za-z0-9_-]{24}$/.test(sleutel);
  var hash = deps.hashVol(vorm ? sleutel : 'ongeldig');
  var verwacht = typeof verwachteHash === 'string' && /^[0-9a-f]{64}$/.test(verwachteHash) ? verwachteHash : EIGEN_NUL_HASH_;
  var gelijk = sessieGelijk_(hash, verwacht);
  return vorm && gelijk && verwacht !== EIGEN_NUL_HASH_;
}

// Zoekt de eigen bestelling in de actieve editie. -> { b, e, actief, anderen } of { fout }.
function eigenToegang_(invoer, deps) {
  var actief = leesActief_(deps);
  if (!actief) return { fout: { ok: false, code: 'GESLOTEN' } };
  var e = actief.editie;
  var nummer = typeof invoer.nummer === 'string' ? invoer.nummer.trim() : '';
  var alle = deps.opslag.bestellingen(e.editie);
  var gevonden = null;
  if (/^P-\d{1,6}$/.test(nummer)) alle.forEach(function (x) { if (x.nummer === nummer) gevonden = x; });
  if (!eigenSleutelKlopt_(deps, invoer.sleutel, gevonden ? gevonden.sleutelHash : '') || !gevonden) return { fout: eigenOnbekend_() };
  var anderen = alle.filter(function (x) { return x.nummer !== gevonden.nummer; });
  return { b: gevonden, e: e, actief: actief, anderen: anderen };
}

function eigenPizzaNaam_(t, id) {
  var naam = id;
  t.actief.pizzas.forEach(function (p) { if (p.id === id && p.naam) naam = p.naam; });
  if (naam === id) t.actief.recepten.forEach(function (r) { if (r.id === id && r.naam) naam = r.naam; });
  return naam;
}

// dieet, diersoorten en pittig van een pizza, ook als die inmiddels van het menu is (voor de icoontjes)
function eigenKenmerk_(t, id) {
  var uit = { dieet: '', dieren: [], pittig: false };
  t.actief.recepten.forEach(function (r) { if (r.id === id) uit = { dieet: r.dieet, dieren: r.dieren, pittig: !!r.pittig }; });
  return uit;
}

function eigenMail_(deps, mail, aan, nummer) {
  try {
    deps.mailer.stuur({ aan: aan, onderwerp: mail.onderwerp, html: mail.html });
  } catch (fout) {
    meldFout_(deps, 'Mail over ' + nummer + ' mislukt', fout);
  }
}

function eigenBekijken_(invoer, deps) {
  var t = eigenToegang_(invoer, deps);
  if (t.fout) return t.fout;
  var b = t.b; var e = t.e;
  var open = bestellenOpen(e, deps.nu());
  var versies = fotoVersies_(deps);
  return {
    ok: true,
    bestelling: {
      nummer: b.nummer, naam: b.naam, kwartier: b.kwartier, kwartierLabel: kwartierLabel(b.kwartier),
      pizzas: Object.keys(b.pizzas || {}).map(function (id) { var k = eigenKenmerk_(t, id); return { id: id, naam: eigenPizzaNaam_(t, id), aantal: b.pizzas[id], dieet: k.dieet, dieren: k.dieren, pittig: k.pittig }; }),
      aantal: b.aantal, totaalCenten: b.totaalCenten, totaalTekst: centenNaarTekst(b.totaalCenten),
      dieetwens: b.dieetwens, betaald: b.betaald, status: b.status,
      extras: (b.extras || []).map(function (r) { return { pizza: r.pizza, aantal: r.aantal, extras: r.extras.map(function (x) { return x.id; }) }; }),
      // per pizza uitgesplitst, voor op het scherm
      regels: pizzaUitsplitsing(b).map(function (r) {
        var k = eigenKenmerk_(t, r.id);
        return {
          naam: eigenPizzaNaam_(t, r.id), aantal: r.aantal, extras: r.extras.map(function (x) { return x.naam; }),
          dieet: dieetMetExtras(k.dieet, r.extras), pittig: k.pittig, dieren: sorteerDieren_((k.dieren || []).concat(r.extras.map(function (x) { return x.dier; })))
        };
      })
    },
    editie: {
      titel: e.titel, datum: e.datum, adres: e.adres, contact: e.contactEmail, maxPerBestelling: e.maxPerBestelling,
      bestellenTot: e.bestellenTot ? e.bestellenTot.toISOString() : null, open: open
    },
    kanWijzigen: open && b.status === 'besteld',
    tikkieUrl: /^https:\/\//.test(e.tikkieUrl || '') ? e.tikkieUrl : '',
    // zonder de eigen bestelling: die komt vrij zodra de koper wijzigt
    menu: fotoVersieBij_(menuVoorPagina_(t.actief.pizzas), 'pizza', versies),
    extras: fotoVersieBij_(eigenExtras_(t), 'extra', versies),
    kwartieren: kwartierLijst_(e, t.anderen),
    uitverkocht: uitverkochtVan_(e, t.anderen)
  };
}

// Wat te kiezen is bij wijzigen: de bestelbare extra's, plus wat er al op deze bestelling zit (tegen de prijs van toen).
function eigenExtras_(t) {
  var gehad = extraGehad_(t.b.extras);
  var uit = [];
  var gezien = {};
  t.actief.extras.forEach(function (x) {
    var oud = Object.prototype.hasOwnProperty.call(gehad, x.id) ? gehad[x.id] : null;
    if (!extraBestelbaar(x) && !oud) return;
    var k = extraVoorPagina_(x);
    if (oud) { k.prijsCenten = oud.gegevens.prijsCenten; k.naam = oud.gegevens.naam; }
    gezien[x.id] = true;
    uit.push(k);
  });
  Object.keys(gehad).forEach(function (id) {
    var g = gehad[id].gegevens;
    if (!gezien[id]) uit.push({ id: id, naam: g.naam, vraag: 'Aftoppen met ' + g.naam + '?', prijsCenten: g.prijsCenten, allergenen: [], dier: g.dier || '' });
  });
  return uit;
}

// Gedeelde controles voor wijzigen en annuleren. -> fout-antwoord of null.
function eigenWijzigbaar_(t, deps) {
  if (t.b.status === 'geannuleerd') return eigenOnbekend_();
  if (!bestellenOpen(t.e, deps.nu()) || t.b.status !== 'besteld') return { ok: false, code: 'GESLOTEN' };
  return null;
}

function eigenWijzigen_(invoer, deps) {
  var t = eigenToegang_(invoer, deps);
  if (t.fout) return t.fout;
  var b = t.b; var e = t.e;
  var dicht = eigenWijzigbaar_(t, deps);
  if (dicht) return dicht;
  // naam, e-mail en telefoon worden niet gewijzigd: vaste, geldige waarden voor de gedeelde controle
  var nieuwePizzas = invoer.pizzas === undefined ? b.pizzas : invoer.pizzas;
  var gecontroleerd = valideerBestelling({
    // zonder extra's in het verzoek (oudere pagina) blijven de bestaande staan, ingekort tot het nieuwe aantal pizza's
    extras: invoer.extras === undefined ? knipExtras(b.extras, nieuwePizzas).map(function (r) {
      return { pizza: r.pizza, aantal: r.aantal, extras: r.extras.map(function (x) { return x.id; }) };
    }) : invoer.extras,
    naam: 'Eigen bestelling', email: 'eigen@example.nl', telefoon: '0612345678',
    kwartier: invoer.kwartier === undefined ? b.kwartier : invoer.kwartier,
    pizzas: nieuwePizzas,
    dieetwens: invoer.dieetwens === undefined ? b.dieetwens : invoer.dieetwens
  }, e, t.actief.pizzas, t.actief.extras, b.extras);
  if (!gecontroleerd.ok) {
    var fouten = {};
    ['kwartier', 'pizzas', 'dieetwens'].forEach(function (k) { if (gecontroleerd.fouten[k]) fouten[k] = gecontroleerd.fouten[k]; });
    return { ok: false, code: 'ONGELDIG', fouten: fouten };
  }
  var n = gecontroleerd.bestelling;
  // kleiner worden in hetzelfde kwartier kan altijd; al het andere moet in de grenzen passen, zonder de eigen oude bestelling mee te tellen
  var kleiner = n.aantal <= b.aantal;
  var resterend = resterendePizzas(e, t.anderen);
  if (resterend !== null && n.aantal > resterend && !kleiner) {
    veiligLog_(deps, 'uitverkocht', b.nummer, 'Wijziging geweigerd: nog ' + resterend + ' pizza\'s beschikbaar');
    return { ok: false, code: 'UITVERKOCHT', uitverkocht: resterend === 0 };
  }
  if (!(kleiner && n.kwartier === b.kwartier) && !pastInKwartier(e, bezetting(t.anderen), n.kwartier, n.aantal, 'zacht')) {
    veiligLog_(deps, 'vol', b.nummer, 'Wijziging geweigerd: kwartier ' + n.kwartier + ' is vol voor ' + n.aantal + ' pizza\'s');
    return volAntwoord_(e, n.aantal, t.anderen);
  }
  if (b.betaald && n.totaalCenten !== b.totaalCenten) {
    veiligLog_(deps, 'eigen', b.nummer, 'Wijziging geweigerd: bestelling is al betaald');
    return { ok: false, code: 'BETAALD', contact: e.contactEmail };
  }
  var velden = { kwartier: n.kwartier, pizzas: n.pizzas, extras: n.extras, aantal: n.aantal, totaalCenten: n.totaalCenten, dieetwens: n.dieetwens };
  deps.opslag.werkBestellingBij(e.editie, b.nummer, velden);
  veiligLog_(deps, 'eigen', b.nummer, 'Bestelling gewijzigd: ' + n.aantal + ' pizza\'s in kwartier ' + n.kwartier);
  var nieuw = {};
  Object.keys(b).forEach(function (k) { nieuw[k] = b[k]; });
  Object.keys(velden).forEach(function (k) { nieuw[k] = velden[k]; });
  var mail = sjabloonWijziging(nieuw, e, t.actief.pizzas, { link: eigenLink_(siteUrlVan_(deps), b.nummer, invoer.sleutel), teksten: mailTekstenLaden_(deps) });
  if (b.email) eigenMail_(deps, mail, b.email, b.nummer);
  return {
    ok: true, nummer: b.nummer, totaalCenten: n.totaalCenten, totaalTekst: centenNaarTekst(n.totaalCenten), kwartierLabel: kwartierLabel(n.kwartier),
    adres: e.adres, tikkieUrl: /^https:\/\//.test(e.tikkieUrl || '') ? e.tikkieUrl : ''
  };
}

function eigenAnnuleren_(invoer, deps) {
  var t = eigenToegang_(invoer, deps);
  if (t.fout) return t.fout;
  var b = t.b; var e = t.e;
  if (b.status === 'geannuleerd') return { ok: true, nummer: b.nummer, alGeannuleerd: true };
  var dicht = eigenWijzigbaar_(t, deps);
  if (dicht) return dicht;
  if (b.betaald) {
    veiligLog_(deps, 'eigen', b.nummer, 'Annuleren geweigerd: bestelling is al betaald');
    return { ok: false, code: 'BETAALD', contact: e.contactEmail };
  }
  deps.opslag.werkBestellingBij(e.editie, b.nummer, { status: 'geannuleerd' });
  veiligLog_(deps, 'eigen', b.nummer, 'Bestelling geannuleerd door de koper');
  if (b.email) eigenMail_(deps, sjabloonAnnulering(b, e, { teksten: mailTekstenLaden_(deps) }), b.email, b.nummer);
  return { ok: true, nummer: b.nummer };
}

function eigenAfmelden_(invoer, deps) {
  var sleutel = invoer.sleutel;
  var gevonden = null;
  var vorm = typeof sleutel === 'string' && /^[A-Za-z0-9_-]{24}$/.test(sleutel);
  var hash = deps.hashVol(vorm ? sleutel : 'ongeldig');
  deps.opslag.interesse().forEach(function (i) {
    // elke rij wordt vergeleken (constant-time per vergelijking), ook na een treffer
    if (sessieGelijk_(hash, i.sleutelHash) && vorm) gevonden = i;
  });
  if (!gevonden) return eigenOnbekend_();
  if (gevonden.actief) deps.opslag.werkInteresseBij(gevonden.sleutelHash, { actief: false });
  veiligLog_(deps, 'interesse', '', 'Afgemeld van de interesselijst');
  return { ok: true };
}

// invoer: { actie, ... } met een actie uit EIGEN_ACTIES_. Gooit nooit naar buiten (behandelPost vangt fouten op).
// Schrijvende acties lopen in het slot; bekijken leest alleen.
function behandelEigen(invoer, deps) {
  if (invoer.actie === 'eigenBekijken') {
    if (!eigenMagDoor_(deps)) return { ok: false, code: 'DRUK' };
    return eigenBekijken_(invoer, deps);
  }
  return deps.metSlot(function () {
    if (!eigenMagDoor_(deps)) return { ok: false, code: 'DRUK' };
    if (invoer.actie === 'eigenWijzigen') return eigenWijzigen_(invoer, deps);
    if (invoer.actie === 'eigenAnnuleren') return eigenAnnuleren_(invoer, deps);
    return eigenAfmelden_(invoer, deps);
  });
}
