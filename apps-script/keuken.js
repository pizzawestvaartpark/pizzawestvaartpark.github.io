// Keuken-API voor het iPad-scherm: pincontrole, overzicht en acties. Puur met een deps-object (zie publiek.js), getest met Node.
// Vereist: alle bestanden in regels/, sjablonen.js, publiek.js (leesActief_, veiligLog_, meldFout_, contactVan_).
// De keukenpincode, naam, telefoon, e-mailadres en dieetwens komen nooit in een logregel of foutantwoord;
// naam, telefoon en dieetwens staan wel in het overzicht (dat is voor de keuken).

var KEUKEN_PIN_SLEUTEL_ = 'keukenpin:fouten';
var KEUKEN_PIN_MAX_FOUTEN_ = 5;
var KEUKEN_PIN_VENSTER_SEC_ = 600;

var KEUKEN_ACTIES_ = ['keukenOverzicht', 'keukenBetaald', 'keukenOven', 'keukenOpgehaald', 'keukenAnnuleer', 'keukenToevoegen', 'keukenBedankt'];

function keukenGelijk_(a, b) {
  if (a.length !== b.length) return false;
  var verschil = 0;
  for (var i = 0; i < a.length; i++) verschil |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return verschil === 0;
}

// De teller hoort bij de huidige pincode: een andere pin in de Sheet geeft een nieuwe teller (en heft dus een blokkade op).
function keukenSleutel_(editie, deps) {
  return KEUKEN_PIN_SLEUTEL_ + ':' + deps.hash(editie.keukenPin || '');
}

function keukenFouten_(deps, sleutel) {
  var n = Number(deps.cache.lees(sleutel));
  return isFinite(n) && n > 0 ? n : 0;
}

// -> null als de pin klopt, anders een foutantwoord ({code:'PIN'} of {code:'GEBLOKKEERD'}). De teller staat alleen op de server.
// Alles gebeurt binnen het slot: gelijktijdige pogingen komen na elkaar langs de teller, dus nooit meer dan 5 vergelijkingen per tijdvak.
function keukenControleerPin_(verzoek, editie, deps) {
  var sleutel = keukenSleutel_(editie, deps);
  var uitkomst = deps.metSlot(function () {
    var n = keukenFouten_(deps, sleutel);
    if (n >= KEUKEN_PIN_MAX_FOUTEN_) return { geblokkeerd: true };
    var ingevoerd = verzoek.pin === undefined || verzoek.pin === null ? '' : String(verzoek.pin).trim();
    var echt = editie.keukenPin || '';
    // een te korte pincode in de Sheet (minder dan 6 cijfers) opent de keuken nooit
    if (/^\d{6,}$/.test(echt) && ingevoerd !== '' && keukenGelijk_(ingevoerd, echt)) return { goed: true };
    n++;
    deps.cache.zet(sleutel, String(n), KEUKEN_PIN_VENSTER_SEC_);
    return { fouten: n };
  });
  if (uitkomst.goed) return null;
  if (uitkomst.geblokkeerd) return { ok: false, code: 'GEBLOKKEERD' };
  veiligLog_(deps, 'pin', '', 'Foute keukenpincode (' + uitkomst.fouten + ' in dit tijdvak)');
  return { ok: false, code: uitkomst.fouten >= KEUKEN_PIN_MAX_FOUTEN_ ? 'GEBLOKKEERD' : 'PIN' };
}

function keukenPizzaNaam_(pizzas, id) {
  var naam = id;
  (pizzas || []).forEach(function (p) { if (p.id === id && p.naam) naam = p.naam; });
  return naam;
}

// -> overzicht voor het keukenscherm; zie het ontwerp. Geannuleerde bestellingen tellen niet mee, maar blijven zichtbaar.
function keukenOverzicht_(editie, pizzas, bestellingen) {
  var bezet = bezetting(bestellingen);
  var lijst = kwartieren(editie);
  bestellingen.forEach(function (b) { if (lijst.indexOf(b.kwartier) === -1) lijst.push(b.kwartier); });
  var totalen = { bestellingen: 0, pizzas: 0, ontvangenCenten: 0, openCenten: 0 };
  var nietBetaald = [];
  var gesorteerd = bestellingen.slice().sort(function (a, b) { return a.nummer < b.nummer ? -1 : (a.nummer > b.nummer ? 1 : 0); });
  var perKwartier = {};
  gesorteerd.forEach(function (b) {
    var actief = b.status !== 'geannuleerd';
    var k = perKwartier[b.kwartier] || (perKwartier[b.kwartier] = { teMaken: {}, bestellingen: [] });
    var regels = Object.keys(b.pizzas || {}).map(function (id) { return { naam: keukenPizzaNaam_(pizzas, id), aantal: b.pizzas[id] }; });
    if (actief) {
      // teMaken: alleen wat nog gebakken moet worden
      if (b.status === 'besteld') regels.forEach(function (r) { k.teMaken[r.naam] = (k.teMaken[r.naam] || 0) + r.aantal; });
      totalen.bestellingen++;
      totalen.pizzas += b.aantal;
      if (b.betaald) totalen.ontvangenCenten += b.totaalCenten; else totalen.openCenten += b.totaalCenten;
      if (!b.betaald) nietBetaald.push({ nummer: b.nummer, naam: b.naam, totaalTekst: centenNaarTekst(b.totaalCenten) });
    }
    k.bestellingen.push({
      nummer: b.nummer, naam: b.naam, telefoon: b.telefoon, aantal: b.aantal, pizzas: regels,
      totaalTekst: centenNaarTekst(b.totaalCenten), dieetwens: b.dieetwens, betaald: b.betaald, status: b.status, bron: b.bron
    });
  });
  return {
    ok: true, editie: editie.editie, titel: editie.titel, datum: editie.datum,
    kwartieren: lijst.map(function (kw) {
      var k = perKwartier[kw] || { teMaken: {}, bestellingen: [] };
      return {
        kwartier: kw, label: kwartierLabel(kw), bezet: bezet[kw] || 0, zacht: editie.zachteGrens, hard: editie.hardeGrens,
        teMaken: k.teMaken, bestellingen: k.bestellingen
      };
    }),
    nietBetaald: nietBetaald,
    totalen: totalen
  };
}

function keukenVers_(deps) {
  var actief = leesActief_(deps);
  if (!actief) return { ok: false, code: 'GEEN_EDITIE' };
  return keukenOverzicht_(actief.editie, actief.pizzas, deps.opslag.bestellingen(actief.editie.editie));
}

function keukenZoek_(bestellingen, nummer) {
  var gevonden = null;
  if (typeof nummer !== 'string') return null;
  bestellingen.forEach(function (b) { if (b.nummer === nummer.trim()) gevonden = b; });
  return gevonden;
}

// Mail aan de buur: geeft true terug als de mail is overgedragen aan de mailer (verstuurd of in de wachtrij).
function keukenMail_(deps, mail, aan, nummer) {
  if (!aan) return false;
  try {
    var uitkomst = deps.mailer.stuur({ aan: aan, onderwerp: mail.onderwerp, html: mail.html, wachtrij: mail.wachtrij, nummer: mail.nummer });
    return uitkomst !== 'mislukt';
  } catch (e) {
    meldFout_(deps, 'Mail voor ' + nummer + ' mislukt', e);
    return false;
  }
}

function keukenStatus_(invoer, deps, nieuweStatus) {
  var actief = leesActief_(deps);
  if (!actief) return { ok: false, code: 'GEEN_EDITIE' };
  var e = actief.editie;
  var b = keukenZoek_(deps.opslag.bestellingen(e.editie), invoer.nummer);
  if (!b) return { ok: false, code: 'ONBEKEND' };
  if (nieuweStatus === 'in de oven') {
    // alleen een bestelling die nog moet beginnen gaat de oven in; een tweede keer drukken doet niets (en stuurt geen mail)
    if (b.status === 'besteld') {
      deps.opslag.werkBestellingBij(e.editie, b.nummer, { status: 'in de oven' });
      veiligLog_(deps, 'keuken', b.nummer, 'Gaat de oven in');
      // een oven-mail is alleen nu nuttig: bij een fout niet in de wachtrij, alleen een logregel
      var oven = sjabloonOven(b, e);
      keukenMail_(deps, { onderwerp: oven.onderwerp, html: oven.html, wachtrij: false, nummer: b.nummer }, b.email, b.nummer);
    }
  } else if (nieuweStatus === 'opgehaald') {
    if (b.status !== 'geannuleerd' && b.status !== 'opgehaald') {
      deps.opslag.werkBestellingBij(e.editie, b.nummer, { status: 'opgehaald' });
      veiligLog_(deps, 'keuken', b.nummer, 'Opgehaald');
    }
  } else if (nieuweStatus === 'geannuleerd') {
    if (b.status !== 'geannuleerd') {
      deps.opslag.werkBestellingBij(e.editie, b.nummer, { status: 'geannuleerd' });
      veiligLog_(deps, 'keuken', b.nummer, 'Geannuleerd');
    }
  }
  return keukenVers_(deps);
}

function keukenBetaald_(invoer, deps) {
  if (typeof invoer.betaald !== 'boolean') return { ok: false, code: 'ONGELDIG', fouten: { betaald: 'Geef aan of de bestelling betaald is.' } };
  var actief = leesActief_(deps);
  if (!actief) return { ok: false, code: 'GEEN_EDITIE' };
  var b = keukenZoek_(deps.opslag.bestellingen(actief.editie.editie), invoer.nummer);
  if (!b) return { ok: false, code: 'ONBEKEND' };
  deps.opslag.werkBestellingBij(actief.editie.editie, b.nummer, { betaald: invoer.betaald });
  veiligLog_(deps, 'keuken', b.nummer, invoer.betaald ? 'Betaald gezet' : 'Betaald weggehaald');
  return keukenVers_(deps);
}

// E-mail en telefoon zijn hier optioneel; de rest van de controle is die van de bestelpagina, met de harde grens en zonder bestellenTot.
function keukenToevoegen_(invoer, deps) {
  var actief = leesActief_(deps);
  if (!actief) return { ok: false, code: 'GEEN_EDITIE' };
  var e = actief.editie;
  var zonderEmail = tekstInvoer_(invoer.email) === '';
  var zonderTelefoon = tekstInvoer_(invoer.telefoon) === '';
  var gecontroleerd = valideerBestelling({
    naam: invoer.naam, kwartier: invoer.kwartier, pizzas: invoer.pizzas, dieetwens: invoer.dieetwens,
    email: zonderEmail ? 'geen@keuken.invalid' : invoer.email,
    telefoon: zonderTelefoon ? '0600000000' : invoer.telefoon
  }, e, actief.pizzas);
  if (!gecontroleerd.ok) return { ok: false, code: 'ONGELDIG', fouten: gecontroleerd.fouten };
  var b = gecontroleerd.bestelling;
  if (zonderEmail) b.email = '';
  if (zonderTelefoon) b.telefoon = '';
  var bestaand = deps.opslag.bestellingen(e.editie);
  var bezet = bezetting(bestaand);
  if (!pastInKwartier(e, bezet, b.kwartier, b.aantal, 'hard')) {
    veiligLog_(deps, 'vol', '', 'Keuken: kwartier ' + b.kwartier + ' is vol voor ' + b.aantal + ' pizza\'s');
    var vrij = kwartieren(e).map(function (k) { return { kwartier: k, label: kwartierLabel(k), vrij: Math.max(0, e.hardeGrens - (bezet[k] || 0)) }; });
    return { ok: false, code: 'VOL', kwartieren: vrij };
  }
  var nummer = volgendBestelnummer(bestaand.map(function (x) { return x.nummer; }));
  var rij = {
    editie: e.editie, nummer: nummer, moment: deps.nu().toISOString(), naam: b.naam, email: b.email, telefoon: b.telefoon,
    kwartier: b.kwartier, pizzas: b.pizzas, aantal: b.aantal, totaalCenten: b.totaalCenten, dieetwens: b.dieetwens,
    betaald: false, status: 'besteld', bron: 'keuken', bedanktVerstuurd: false
  };
  deps.opslag.voegBestellingToe(rij);
  veiligLog_(deps, 'bestelling', nummer, b.aantal + ' pizza\'s in kwartier ' + b.kwartier + ' (keuken)');
  if (b.email) keukenMail_(deps, sjabloonBevestiging(rij, e, actief.pizzas), b.email, nummer);
  return keukenVers_(deps);
}

// Bedankmails: onder het slot worden de bestellingen verzameld en gemarkeerd; de mails zelf gaan buiten het slot de deur uit
// (versturen duurt ~1 s per mail). Mislukt een mail, dan gaat de vlag achteraf (weer onder het slot) terug.
function keukenBedankt_(deps) {
  var actief = leesActief_(deps);
  if (!actief) return { ok: false, code: 'GEEN_EDITIE' };
  var e = actief.editie;
  var teVersturen = deps.metSlot(function () {
    var lijst = deps.opslag.bestellingen(e.editie).filter(function (b) { return b.status === 'opgehaald' && b.email && !b.bedanktVerstuurd; });
    lijst.forEach(function (b) { deps.opslag.werkBestellingBij(e.editie, b.nummer, { bedanktVerstuurd: true }); });
    return lijst;
  });
  var mislukt = [];
  teVersturen.forEach(function (b) {
    // gelukt = overgedragen aan de mailer (verstuurd of in de wachtrij)
    if (!keukenMail_(deps, sjabloonBedankt(b, e), b.email, b.nummer)) mislukt.push(b.nummer);
  });
  if (mislukt.length) {
    deps.metSlot(function () {
      mislukt.forEach(function (nummer) { deps.opslag.werkBestellingBij(e.editie, nummer, { bedanktVerstuurd: false }); });
    });
  }
  var verstuurd = teVersturen.length - mislukt.length;
  veiligLog_(deps, 'keuken', '', 'Bedankmails: ' + verstuurd);
  var antwoord = keukenVers_(deps);
  if (antwoord.ok) antwoord.verstuurd = verstuurd;
  return antwoord;
}

// verzoek: { actie, pin, ... } -> object. Gooit nooit.
function behandelKeuken(verzoek, deps) {
  try {
    if (!verzoek || typeof verzoek !== 'object' || KEUKEN_ACTIES_.indexOf(verzoek.actie) === -1) {
      return { ok: false, code: 'ONGELDIG', fouten: { actie: 'Onbekende actie.' } };
    }
    var actief = leesActief_(deps);
    if (!actief) return { ok: false, code: 'GEEN_EDITIE' };
    var pinFout = keukenControleerPin_(verzoek, actief.editie, deps);
    if (pinFout) return pinFout;
    var actie = verzoek.actie;
    if (actie === 'keukenOverzicht') return keukenVers_(deps);
    if (actie === 'keukenBedankt') return keukenBedankt_(deps); // neemt zelf het slot, alleen waar nodig
    return deps.metSlot(function () {
      if (actie === 'keukenBetaald') return keukenBetaald_(verzoek, deps);
      if (actie === 'keukenOven') return keukenStatus_(verzoek, deps, 'in de oven');
      if (actie === 'keukenOpgehaald') return keukenStatus_(verzoek, deps, 'opgehaald');
      if (actie === 'keukenAnnuleer') return keukenStatus_(verzoek, deps, 'geannuleerd');
      return keukenToevoegen_(verzoek, deps);
    });
  } catch (fout) {
    meldFout_(deps, 'Fout in de keuken-API', fout);
    return { ok: false, code: 'FOUT', contact: contactVan_(deps) };
  }
}

// Eén ingang voor POST: acties die met "keuken" beginnen gaan naar de keuken, de rest naar de bestelpagina.
function routeerPost_(tekst, deps) {
  var invoer = null;
  try { invoer = JSON.parse(tekst); } catch (e) { invoer = null; }
  if (invoer && typeof invoer === 'object' && typeof invoer.actie === 'string' && invoer.actie.indexOf('keuken') === 0) {
    return behandelKeuken(invoer, deps);
  }
  return behandelPost(tekst, deps);
}
