// Keuken-API voor het iPad-scherm: inloggen met Google, overzicht en acties. Puur met een deps-object (zie publiek.js), getest met Node.
// Vereist: alle bestanden in regels/, sjablonen.js, publiek.js (leesActief_, veiligLog_, meldFout_, contactVan_), sessie.js.
// Het e-mailadres van de ingelogde, naam, telefoon, e-mailadres en dieetwens komen nooit in een logregel of foutantwoord;
// naam, telefoon en dieetwens staan wel in het overzicht (dat is voor de keuken).

var KEUKEN_ACTIES_ = ['keukenOverzicht', 'keukenBetaald', 'keukenOven', 'keukenOpgehaald', 'keukenAnnuleer', 'keukenToevoegen', 'keukenBedankt',
  'keukenKlaar', 'keukenBetaaldMeerdere', 'keukenAvondherinnering',
  'keukenTerug', 'keukenVerwijder'];

var KEUKEN_MELDING_GEEN_LID_ = 'Dit Google-account heeft geen toegang tot de keuken.';
var KEUKEN_MELDING_ONGELDIG_ = 'Het inlogbewijs is niet geldig. Log opnieuw in.';

// -> het ingelogde lid ({ email, naam, actief }) als de sessie klopt, anders null. Alleen lezen; geen slot nodig.
function keukenSessieLid_(verzoek, deps) {
  var s = controleerSessie(verzoek.sessie, deps.nu().getTime(), deps.geheim, deps.hmac, deps.leesKeukenleden());
  return s.ok ? s.lid : null;
}

// -> null als de sessie klopt, anders { ok:false, code:'SESSIE' }.
function keukenControleerSessie_(verzoek, deps) {
  return keukenSessieLid_(verzoek, deps) ? null : { ok: false, code: 'SESSIE', melding: 'Je bent niet ingelogd. Log in met Google.' };
}

// verzoek: { idToken } -> { ok:true, sessie, naam } of { ok:false, code:'SESSIE', melding }. Logt nooit het e-mailadres.
function keukenInloggen_(verzoek, deps) {
  if (!deps.clientId) {
    veiligLog_(deps, 'inloggen', '', 'fout: OAUTH_CLIENT_ID ontbreekt in tabblad Instellingen');
    return { ok: false, code: 'NIET_INGESTELD' };
  }
  var ongeldig = { ok: false, code: 'SESSIE', melding: KEUKEN_MELDING_ONGELDIG_ };
  if (typeof verzoek.idToken !== 'string' || verzoek.idToken === '') return ongeldig;
  // goedkope vormcontrole vóór de aanroep naar Google: drie base64url-delen, hoogstens 4096 tekens
  if (verzoek.idToken.length > 4096 || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(verzoek.idToken)) return ongeldig;
  var claims = deps.haalInlogbewijs(verzoek.idToken);
  if (claims === null || claims === undefined) return ongeldig;
  var controle = controleerInlogbewijs(claims, deps.clientId, Math.floor(deps.nu().getTime() / 1000));
  if (!controle.ok) return { ok: false, code: 'SESSIE', melding: controle.melding };
  var lid = null;
  deps.leesKeukenleden().forEach(function (l) { if (lid === null && l.actief && l.email === controle.email) lid = l; });
  if (lid === null) {
    veiligLog_(deps, 'inloggen', '', 'geweigerd');
    return { ok: false, code: 'SESSIE', melding: KEUKEN_MELDING_GEEN_LID_ };
  }
  veiligLog_(deps, 'inloggen', '', 'ok');
  return { ok: true, sessie: maakSessie(controle.email, deps.nu().getTime(), deps.geheim, deps.hmac), naam: lid.naam || controle.naam || '' };
}

// Naam uit het menu; valt terug op de receptnaam (pizza van het menu gehaald) en pas dan op de id.
function keukenPizzaNaam_(pizzas, id, recepten) {
  var naam = id;
  (recepten || []).forEach(function (r) { if (r.id === id && r.naam) naam = r.naam; });
  (pizzas || []).forEach(function (p) { if (p.id === id && p.naam) naam = p.naam; });
  return naam;
}

// WhatsApp-link met het bericht "je pizza gaat de oven in"; null zonder geldig 06-nummer.
function keukenWhatsapp_(b, editie) {
  return whatsappLink(b.telefoon, 'Hoi ' + b.naam + '! Je pizza\'s (' + b.nummer + ') gaan nu de oven in 🍕 Over een paar minuten liggen ze klaar bij ' + editie.adres + '.');
}

// WhatsApp-link met het bericht "je pizza's zijn klaar"; null zonder geldig 06-nummer.
function keukenWhatsappKlaar_(b, editie) {
  return whatsappLink(b.telefoon, 'Hoi ' + b.naam + '! Je pizza\'s (' + b.nummer + ') zijn klaar 🍕 Je kunt ze ophalen bij ' + editie.adres + '. Tot zo!');
}

// -> overzicht voor het keukenscherm; zie het ontwerp. Geannuleerde bestellingen tellen niet mee, maar blijven zichtbaar.
function keukenOverzicht_(editie, pizzas, bestellingen, recepten) {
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
    var regels = pizzaUitsplitsing(b).map(function (r) {
      return { id: r.id, naam: keukenPizzaNaam_(pizzas, r.id, recepten), aantal: r.aantal, extras: r.extras.map(function (x) { return x.naam; }) };
    });
    if (actief) {
      // teMaken: alleen wat nog gebakken moet worden
      if (b.status === 'besteld') regels.forEach(function (r) {
        var soort = [r.naam].concat(r.extras).join(' + ');
        k.teMaken[soort] = (k.teMaken[soort] || 0) + r.aantal;
      });
      totalen.bestellingen++;
      totalen.pizzas += b.aantal;
      if (b.betaald) totalen.ontvangenCenten += b.totaalCenten; else totalen.openCenten += b.totaalCenten;
      if (!b.betaald) nietBetaald.push({ nummer: b.nummer, naam: b.naam, totaalTekst: centenNaarTekst(b.totaalCenten) });
    }
    k.bestellingen.push({
      nummer: b.nummer, naam: b.naam, telefoon: b.telefoon, aantal: b.aantal, pizzas: regels,
      totaalTekst: centenNaarTekst(b.totaalCenten), dieetwens: b.dieetwens, betaald: b.betaald, status: b.status, bron: b.bron,
      whatsapp: actief ? keukenWhatsapp_(b, editie) : null, whatsappKlaar: actief ? keukenWhatsappKlaar_(b, editie) : null, herinnerdOp: b.herinnerdOp || ''
    });
  });
  return {
    ok: true, extra: true, editie: editie.editie, titel: editie.titel, datum: editie.datum,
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

// --- Teller bij de Tikkie-link ---
// Een gewone Tikkie is 2 weken geldig en kan 30 keer betaald worden. We tellen de bestellingen sinds de link voor het laatst wisselde
// en waarschuwen op tijd. Het systeem kan niet in Tikkie kijken: dit telt bestellingen, geen betalingen.
var TIKKIE_WAARSCHUW_AANTAL_ = 25;
var TIKKIE_WAARSCHUW_CENTEN_ = 200000;
var TIKKIE_WAARSCHUW_DAGEN_ = 12;
var TIKKIE_SLEUTEL_ = 'tikkie.sinds'; // in tabblad Instellingen: '<moment> <link>'

function tikkieIs_(editie) { return /^https:\/\/tikkie\.me\//.test(editie.tikkieUrl || ''); }

// Sinds wanneer staat deze link erin? '' als de bewaarde stand bij een andere link hoort.
function tikkieSinds_(editie, deps) {
  var m = /^(\S+) (\S+)$/.exec(leesInstelling_(deps.opslag.rijen('Instellingen'), TIKKIE_SLEUTEL_));
  return m && m[2] === editie.tikkieUrl ? m[1] : '';
}

// Onthoudt een nieuwe link met het moment van nu. Alleen binnen deps.metSlot aanroepen. Gooit nooit.
function tikkieNoteer_(editie, deps) {
  try {
    if (!tikkieIs_(editie) || tikkieSinds_(editie, deps)) return;
    var waarde = deps.nu().toISOString() + ' ' + editie.tikkieUrl;
    var bestaat = deps.opslag.rijen('Instellingen').some(function (r) { return String(r.sleutel).trim() === TIKKIE_SLEUTEL_; });
    if (bestaat) deps.opslag.werkRijBij('Instellingen', { sleutel: TIKKIE_SLEUTEL_ }, { waarde: waarde });
    else deps.opslag.voegRijToe('Instellingen', { sleutel: TIKKIE_SLEUTEL_, waarde: waarde });
  } catch (e) { meldFout_(deps, 'Tikkie-teller bijwerken mislukt', e); }
}

// -> { aantal, dagen, reden: '' | 'vol' | 'oud' }, of null zonder Tikkie-link (bijvoorbeeld bij een ING-betaalverzoek)
function tikkieStand_(editie, bestellingen, deps) {
  try {
    if (!tikkieIs_(editie)) return null;
    var sinds = Date.parse(tikkieSinds_(editie, deps));
    if (isNaN(sinds)) return { aantal: 0, dagen: 0, reden: '' };
    var aantal = 0, centen = 0;
    bestellingen.forEach(function (b) {
      if (b.status === 'geannuleerd' || !(Date.parse(b.moment) >= sinds)) return;
      aantal++; centen += b.totaalCenten;
    });
    var dagen = Math.floor((deps.nu().getTime() - sinds) / 86400000);
    return { aantal: aantal, dagen: dagen, reden: aantal >= TIKKIE_WAARSCHUW_AANTAL_ || centen >= TIKKIE_WAARSCHUW_CENTEN_ ? 'vol' : (dagen >= TIKKIE_WAARSCHUW_DAGEN_ ? 'oud' : '') };
  } catch (e) { meldFout_(deps, 'Tikkie-teller lezen mislukt', e); return null; }
}

// Mailt de organisatie een keer: bij precies de bestelling waarmee de grens bereikt wordt. Gooit nooit.
function tikkieMailAlsVol_(editie, vooraf, rij, deps) {
  try {
    var voor = tikkieStand_(editie, vooraf, deps);
    var na = tikkieStand_(editie, vooraf.concat([rij]), deps);
    if (!voor || !na || voor.reden === 'vol' || na.reden !== 'vol' || !editie.contactEmail) return;
    deps.mailer.stuur({
      aan: editie.contactEmail, onderwerp: 'Tijd voor een verse Tikkie',
      html: mailKader_('Tijd voor een verse Tikkie', '<p>Er zijn ' + na.aantal + ' bestellingen binnen sinds de laatste Tikkie. Na 30 betalingen werkt die niet meer.</p>' +
        '<p>Maak een nieuwe Tikkie zonder vast bedrag en plak de link in de keuken: menu, Instellingen, Betaallink.</p>')
    });
  } catch (e) { meldFout_(deps, 'Mail over de Tikkie mislukt', e); }
}

// Zonder actieve avond is de keuken gewoon open: een leeg overzicht (editie null).
function keukenLeegOverzicht_() {
  return { ok: true, editie: null, titel: '', datum: '', kwartieren: [], nietBetaald: [], totalen: { bestellingen: 0, pizzas: 0, ontvangenCenten: 0, openCenten: 0 } };
}

function keukenVers_(deps) {
  var actief = leesActief_(deps);
  if (!actief) return keukenLeegOverzicht_();
  var bestellingen = deps.opslag.bestellingen(actief.editie.editie);
  var uit = keukenOverzicht_(actief.editie, actief.pizzas, bestellingen, actief.recepten);
  uit.tikkie = tikkieStand_(actief.editie, bestellingen, deps);
  return uit;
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
      // een oven-mail is alleen nu nuttig: bij een fout niet in de wachtrij, alleen een logregel.
      // Na 'stap terug' niet nog een keer: wie de mail al kreeg staat in tabblad Instellingen.
      var sleutel = keukenOvenmailSleutel_(e.editie);
      var gehad = keukenNummers_(deps, sleutel);
      if (gehad.indexOf(b.nummer) === -1) {
        var oven = sjabloonOven(b, e, { teksten: mailTekstenLaden_(deps) });
        if (keukenMail_(deps, { onderwerp: oven.onderwerp, html: oven.html, wachtrij: false, nummer: b.nummer }, b.email, b.nummer)) {
          keukenBewaarNummers_(deps, sleutel, gehad.concat([b.nummer]));
        }
      }
    }
  } else if (nieuweStatus === 'klaar') {
    // geen mail: de keuken stuurt zelf een WhatsApp
    if (b.status === 'in de oven') {
      deps.opslag.werkBestellingBij(e.editie, b.nummer, { status: 'klaar' });
      veiligLog_(deps, 'keuken', b.nummer, 'Klaar om op te halen');
    }
  } else if (nieuweStatus === 'terug') {
    var vorige = KEUKEN_VORIGE_STATUS_[b.status];
    if (vorige) {
      deps.opslag.werkBestellingBij(e.editie, b.nummer, { status: vorige });
      veiligLog_(deps, 'keuken', b.nummer, 'Stap terug naar ' + vorige);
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

// Stap terug na per ongeluk drukken. Geen mail.
var KEUKEN_VORIGE_STATUS_ = { 'opgehaald': 'klaar', 'klaar': 'in de oven', 'in de oven': 'besteld', 'geannuleerd': 'besteld' };

// Het hoogste nummer dat ooit verwijderd is staat in tabblad Instellingen, zodat een nummer nooit terugkomt.
function keukenNummerSleutel_(editie) { return 'nummer.' + editie; }

// Volgende bestelnummer van een editie, ook rekening houdend met verwijderde bestellingen.
function volgendNummer_(deps, editie, bestaand) {
  var gehad = '';
  try { gehad = leesInstelling_(deps.opslag.rijen('Instellingen'), keukenNummerSleutel_(editie)); } catch (e) { gehad = ''; }
  return volgendBestelnummer(bestaand.map(function (x) { return x.nummer; }).concat([gehad]));
}

function keukenVerwijder_(invoer, deps) {
  var actief = leesActief_(deps);
  if (!actief) return { ok: false, code: 'GEEN_EDITIE' };
  var editie = actief.editie.editie;
  var alle = deps.opslag.bestellingen(editie);
  var b = keukenZoek_(alle, invoer.nummer);
  if (!b) return { ok: false, code: 'ONBEKEND' };
  // eerst het nummer vastleggen, dan pas verwijderen
  var sleutel = keukenNummerSleutel_(editie);
  var n = String(Number(volgendNummer_(deps, editie, alle).slice(2)) - 1);
  var hoogste = 'P-' + ('00' + n).slice(-Math.max(3, n.length));
  var bestaat = deps.opslag.rijen('Instellingen').some(function (r) { return String(r.sleutel).trim() === sleutel; });
  if (bestaat) deps.opslag.werkRijBij('Instellingen', { sleutel: sleutel }, { waarde: hoogste });
  else deps.opslag.voegRijToe('Instellingen', { sleutel: sleutel, waarde: hoogste });
  deps.opslag.verwijderBestelling(editie, b.nummer);
  veiligLog_(deps, 'keuken', b.nummer, 'Verwijderd');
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

// Na "Betalingen nalopen": zet de bevestigde bestellingen op betaald. Alleen bestelnummers komen binnen, nooit de geplakte tekst.
function keukenBetaaldMeerdere_(invoer, deps) {
  var nummers = invoer.nummers;
  if (!Array.isArray(nummers) || nummers.length < 1 || nummers.length > 500 ||
      !nummers.every(function (n) { return typeof n === 'string' && /^P-\d{1,6}$/.test(n); })) {
    return { ok: false, code: 'ONGELDIG', fouten: { nummers: 'Geef de bestelnummers die betaald zijn.' } };
  }
  var actief = leesActief_(deps);
  if (!actief) return { ok: false, code: 'GEEN_EDITIE' };
  var gezet = 0;
  deps.opslag.bestellingen(actief.editie.editie).forEach(function (b) {
    if (nummers.indexOf(b.nummer) === -1 || b.betaald || b.status === 'geannuleerd') return;
    deps.opslag.werkBestellingBij(actief.editie.editie, b.nummer, { betaald: true });
    veiligLog_(deps, 'keuken', b.nummer, 'Betaald gezet');
    gezet++;
  });
  var antwoord = keukenVers_(deps);
  if (antwoord.ok) antwoord.gezet = gezet;
  return antwoord;
}

// Wie de herinnering voor de avond of de ovenmail al kreeg staat als lijst bestelnummers in tabblad Instellingen (geen nieuwe kolom nodig).
function keukenOvenmailSleutel_(editie) { return 'ovenmail.' + editie; }
function keukenAvondSleutel_(editie) { return 'avondherinnering.' + editie; }

function keukenNummers_(deps, sleutel) {
  return leesInstelling_(deps.opslag.rijen('Instellingen'), sleutel).split(',').filter(function (n) { return n !== ''; });
}

function keukenBewaarNummers_(deps, sleutel, nummers) {
  var waarde = nummers.join(',');
  var bestaat = deps.opslag.rijen('Instellingen').some(function (r) { return String(r.sleutel).trim() === sleutel; });
  if (bestaat) deps.opslag.werkRijBij('Instellingen', { sleutel: sleutel }, { waarde: waarde });
  else deps.opslag.voegRijToe('Instellingen', { sleutel: sleutel, waarde: waarde });
}

// Herinnering voor de avond. Zonder versturen === true alleen tellen (voor de vraag "weet je het zeker?").
// Hooguit een keer per bestelling: onder het slot markeren, buiten het slot versturen, een mislukte mail weer vrijgeven.
function keukenAvondherinnering_(invoer, deps) {
  var actief = leesActief_(deps);
  if (!actief) return { ok: false, code: 'GEEN_EDITIE' };
  var e = actief.editie;
  var sleutel = keukenAvondSleutel_(e.editie);
  function kies() {
    var gehad = keukenNummers_(deps, sleutel);
    var uit = { lijst: [], gehad: gehad, zonderEmail: 0, alVerstuurd: 0 };
    deps.opslag.bestellingen(e.editie).forEach(function (b) {
      if (b.status !== 'besteld') return;
      if (gehad.indexOf(b.nummer) !== -1) uit.alVerstuurd++;
      else if (!b.email) uit.zonderEmail++;
      else uit.lijst.push(b);
    });
    return uit;
  }
  if (invoer.versturen !== true) {
    var telling = kies();
    return { ok: true, aantal: telling.lijst.length, zonderEmail: telling.zonderEmail, alVerstuurd: telling.alVerstuurd };
  }
  var teVersturen = deps.metSlot(function () {
    var k = kies();
    if (k.lijst.length) keukenBewaarNummers_(deps, sleutel, k.gehad.concat(k.lijst.map(function (b) { return b.nummer; })));
    return k.lijst;
  });
  var teksten = mailTekstenLaden_(deps);
  var mislukt = [];
  teVersturen.forEach(function (b) {
    try {
      if (!keukenMail_(deps, sjabloonAvond(b, e, actief.pizzas, { teksten: teksten }), b.email, b.nummer)) mislukt.push(b.nummer);
    } catch (fout) {
      meldFout_(deps, 'Herinnering voor de avond voor ' + b.nummer + ' mislukt', fout);
      mislukt.push(b.nummer);
    }
  });
  if (mislukt.length) {
    deps.metSlot(function () {
      keukenBewaarNummers_(deps, sleutel, keukenNummers_(deps, sleutel).filter(function (n) { return mislukt.indexOf(n) === -1; }));
    });
  }
  var verstuurd = teVersturen.length - mislukt.length;
  veiligLog_(deps, 'keuken', '', 'Herinneringen voor de avond: ' + verstuurd);
  return { ok: true, verstuurd: verstuurd, mislukt: mislukt.length };
}

// E-mail en telefoon zijn hier optioneel; de rest van de controle is die van de bestelpagina, met de harde grens en zonder bestellenTot.
function keukenToevoegen_(invoer, deps) {
  var actief = leesActief_(deps);
  if (!actief) return { ok: false, code: 'GEEN_EDITIE' };
  var e = actief.editie;
  var zonderEmail = tekstInvoer_(invoer.email) === '';
  var zonderTelefoon = tekstInvoer_(invoer.telefoon) === '';
  var gecontroleerd = valideerBestelling({
    naam: invoer.naam, kwartier: invoer.kwartier, pizzas: invoer.pizzas, extras: invoer.extras, dieetwens: invoer.dieetwens,
    email: zonderEmail ? 'geen@keuken.invalid' : invoer.email,
    telefoon: zonderTelefoon ? '0600000000' : invoer.telefoon
  }, e, actief.pizzas, actief.extras);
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
  var nummer = volgendNummer_(deps, e.editie, bestaand);
  var rij = {
    editie: e.editie, nummer: nummer, moment: deps.nu().toISOString(), naam: b.naam, email: b.email, telefoon: b.telefoon,
    kwartier: b.kwartier, pizzas: b.pizzas, extras: b.extras, aantal: b.aantal, totaalCenten: b.totaalCenten, dieetwens: b.dieetwens,
    betaald: false, status: 'besteld', bron: 'keuken', bedanktVerstuurd: false
  };
  deps.opslag.voegBestellingToe(rij);
  veiligLog_(deps, 'bestelling', nummer, b.aantal + ' pizza\'s in kwartier ' + b.kwartier + ' (keuken)');
  if (b.email) keukenMail_(deps, sjabloonBevestiging(rij, e, actief.pizzas, { teksten: mailTekstenLaden_(deps) }), b.email, nummer);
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
  var teksten = mailTekstenLaden_(deps);
  teVersturen.forEach(function (b) {
    // gelukt = overgedragen aan de mailer (verstuurd of in de wachtrij)
    if (!keukenMail_(deps, sjabloonBedankt(b, e, { teksten: teksten }), b.email, b.nummer)) mislukt.push(b.nummer);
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

// verzoek: { actie, sessie, ... } -> object. Gooit nooit.
function behandelKeuken(verzoek, deps) {
  try {
    if (!verzoek || typeof verzoek !== 'object' || (verzoek.actie !== 'keukenInloggen' && KEUKEN_ACTIES_.indexOf(verzoek.actie) === -1)) {
      return { ok: false, code: 'ONGELDIG', fouten: { actie: 'Onbekende actie.' } };
    }
    if (verzoek.actie === 'keukenInloggen') return keukenInloggen_(verzoek, deps);
    var sessieFout = keukenControleerSessie_(verzoek, deps);
    if (sessieFout) return sessieFout;
    var actie = verzoek.actie;
    if (actie === 'keukenOverzicht') {
      var nu = leesActief_(deps);
      // een link die buiten de keuken om gewisseld is (rechtstreeks in de Sheet) begint hier te tellen
      if (nu && tikkieIs_(nu.editie) && !tikkieSinds_(nu.editie, deps)) deps.metSlot(function () { tikkieNoteer_(nu.editie, deps); });
      return keukenVers_(deps);
    }
    if (!leesActief_(deps)) return { ok: false, code: 'GEEN_EDITIE' };
    if (actie === 'keukenBedankt') return keukenBedankt_(deps); // neemt zelf het slot, alleen waar nodig
    if (actie === 'keukenAvondherinnering') return keukenAvondherinnering_(verzoek, deps); // idem
    return deps.metSlot(function () {
      if (actie === 'keukenBetaald') return keukenBetaald_(verzoek, deps);
      if (actie === 'keukenBetaaldMeerdere') return keukenBetaaldMeerdere_(verzoek, deps);
      if (actie === 'keukenOven') return keukenStatus_(verzoek, deps, 'in de oven');
      if (actie === 'keukenKlaar') return keukenStatus_(verzoek, deps, 'klaar');
      if (actie === 'keukenTerug') return keukenStatus_(verzoek, deps, 'terug');
      if (actie === 'keukenVerwijder') return keukenVerwijder_(verzoek, deps);
      if (actie === 'keukenOpgehaald') return keukenStatus_(verzoek, deps, 'opgehaald');
      if (actie === 'keukenAnnuleer') return keukenStatus_(verzoek, deps, 'geannuleerd');
      return keukenToevoegen_(verzoek, deps);
    });
  } catch (fout) {
    meldFout_(deps, 'Fout in de keuken-API', fout);
    return { ok: false, code: 'FOUT', contact: contactVan_(deps) };
  }
}

// Eén ingang voor POST: beheeracties (beheer*, keukenDashboard, keukenHerinner) gaan naar beheer.js, acties die met "keuken" beginnen naar de keuken, de rest naar de bestelpagina.
function routeerPost_(tekst, deps) {
  var invoer = null;
  try { invoer = JSON.parse(tekst); } catch (e) { invoer = null; }
  if (invoer && typeof invoer === 'object' && BEHEER_ACTIES_.indexOf(invoer.actie) !== -1) return behandelBeheer(invoer, deps);
  if (invoer && typeof invoer === 'object' && typeof invoer.actie === 'string' && invoer.actie.indexOf('keuken') === 0) {
    return behandelKeuken(invoer, deps);
  }
  return behandelPost(tekst, deps);
}
