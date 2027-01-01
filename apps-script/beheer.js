// Beheer vanuit de keuken: receptenboek, ingrediënten, menu per avond, edities, keukenleden en interesselijst, plus het live dashboard
// en de betaalherinnering. Puur met een deps-object (zie publiek.js), getest met Node. Alles vereist een geldige keukensessie.
// Schrijvende acties lopen in deps.metSlot en werken per rij bij op sleutel (editie / id / ingredient / email); er wordt nooit een heel tabblad herschreven.
// Logregels bevatten alleen soort 'beheer' + actie + id (nooit e-mailadressen van leden of interesse).
// Vereist: alle bestanden in regels/, sjablonen.js, publiek.js, sessie.js, keuken.js (keukenSessieLid_, keukenMail_, keukenPizzaNaam_).

var BEHEER_ACTIES_ = ['beheerLees', 'beheerEditieOpslaan', 'beheerEditieActief', 'beheerGeenActief', 'beheerReceptOpslaan', 'beheerReceptActief',
  'beheerIngredientOpslaan', 'beheerIngredientVerwijderen', 'beheerMenuOpslaan', 'beheerLidOpslaan', 'beheerLidActief',
  'beheerInteresseLijst', 'beheerAdressen', 'beheerMailtekstOpslaan', 'beheerMailtekstVoorbeeld', 'beheerExtraOpslaan', 'beheerStartAanvullen', 'beheerFotoOpslaan', 'beheerFotoWeg', 'beheerFotoGeen', 'keukenDashboard', 'keukenHerinner'];

var BEHEER_ID_PATROON_ = /^[a-z0-9-]{2,40}$/;
var BEHEER_CATEGORIEEN_ = ['Klassiek', 'Deluxe special', 'Kinderen'];
var BEHEER_DIETEN_ = ['', 'vegan', 'vega'];
var BEHEER_EENHEDEN_ = ['g', 'ml', 'stuk'];
var BEHEER_HERINNER_MS_ = 12 * 3600 * 1000;

function beheerOngeldig_(fouten) { return { ok: false, code: 'ONGELDIG', fouten: fouten }; }

function beheerTekst_(w) { return typeof w === 'string' ? w.trim() : ''; }

function beheerLog_(deps, actie, id) {
  veiligLog_(deps, 'beheer', '', actie + (id ? ' ' + id : ''));
}

function beheerRijen_(deps, tabblad) {
  return deps.opslag.rijen(tabblad);
}

// ---- lezen ----

function beheerEditieNaarClient_(rij) {
  var e = leesEditie(rij);
  var tot = '';
  if (e.bestellenTot) tot = datumTekst(e.bestellenTot) + ' ' + tijdTekst(e.bestellenTot);
  return {
    editie: e.editie, actief: e.actief, titel: e.titel, datum: e.datum, eersteKwartier: e.eersteKwartier, laatsteKwartier: e.laatsteKwartier,
    bestellenTot: tot, zachteGrens: e.zachteGrens, hardeGrens: e.hardeGrens, maxPerBestelling: e.maxPerBestelling, maxPizzas: e.maxPizzas,
    tikkieUrl: e.tikkieUrl, adres: e.adres, contactEmail: e.contactEmail, meldingen: valideerEditie(e)
  };
}

// Alles wat de beheerschermen nodig hebben, in één antwoord (zie het rapport voor de vorm).
function beheerLees_(deps, lid) {
  var meldingen = [];
  var ingRijen = leesRijenVeilig_(deps, 'ingredienten', 'Ingredienten');
  var recRijen = leesRijenVeilig_(deps, 'recepten', 'Recepten');
  var ing = leesIngredienten(ingRijen);
  var rec = leesRecepten(recRijen, ing.lijst);
  ing.meldingen.forEach(function (m) { meldingen.push(m); });
  rec.meldingen.forEach(function (m) { meldingen.push(m); });

  var gebruikt = {};
  rec.recepten.forEach(function (r) {
    r.regels.forEach(function (regel) {
      var s = ingredientSleutel_(regel.ingredient);
      if (!gebruikt[s]) gebruikt[s] = [];
      if (gebruikt[s].indexOf(r.id) === -1) gebruikt[s].push(r.id);
    });
  });
  var opmerkingen = {};
  ingRijen.forEach(function (r) { opmerkingen[ingredientSleutel_(r.ingredient)] = tekstCel_(r.opmerking); });
  var ingredienten = ing.lijst.map(function (i) {
    return { ingredient: i.ingredient, eenheid: i.eenheid, allergenen: i.allergenen, opmerking: opmerkingen[i.sleutel] || '', gebruiktIn: gebruikt[i.sleutel] || [] };
  });
  var bekend = {};
  ing.lijst.forEach(function (i) { bekend[i.sleutel] = true; });
  var ruw = {};
  recRijen.forEach(function (r) { if (ruw[tekstCel_(r.id)] === undefined) ruw[tekstCel_(r.id)] = tekstCel_(r.ingredienten); });
  var recepten = rec.recepten.map(function (r) {
    return {
      id: r.id, naam: r.naam, categorie: r.categorie, dieet: r.dieet, dieren: r.dieren, dierenOpgeslagen: r.dierenOpgeslagen, pittig: r.pittig, pittigOpgeslagen: r.pittigOpgeslagen, omschrijving: r.omschrijving, actief: r.actief, allergenen: r.allergenen, lijntjes: r.lijntjes,
      ingredienten: ruw[r.id] || '',
      regels: r.regels.map(function (x) { return { ingredient: x.ingredient, hoeveelheid: x.hoeveelheid, bekend: !!bekend[ingredientSleutel_(x.ingredient)] }; })
    };
  });

  var edRijen = beheerRijen_(deps, 'Edities');
  var gelezen = edRijen.map(leesEditie);
  var keuze = kiesActieveEditie(gelezen);
  if (keuze.waarschuwing) meldingen.push(keuze.waarschuwing);
  var edities = edRijen.map(beheerEditieNaarClient_).filter(function (e) { return e.editie !== ''; });
  edities.forEach(function (e) { e.meldingen.forEach(function (m) { meldingen.push('Editie ' + e.editie + ': ' + m); }); });

  var menuRijen = beheerRijen_(deps, 'Menu');
  var menu = {};
  edities.forEach(function (e) {
    var regels = [];
    menuRijen.forEach(function (r, index) {
      if (tekstCel_(r.editie) !== e.editie || tekstCel_(r.id) === '') return;
      var id = tekstCel_(r.id);
      var vol = null;
      rec.recepten.forEach(function (x) { if (x.id === id) vol = x; });
      var volgorde = leesGetal(r.volgorde, null);
      regels.push({
        id: id, naam: vol ? vol.naam : (tekstCel_(r.naam) || id), prijsCenten: euroNaarCenten(r.prijs), uitgelicht: leesJaNee(r.uitgelicht, false),
        actief: leesJaNee(r.actief, false), volgorde: volgorde, receptBekend: vol !== null, _index: index
      });
    });
    regels.sort(function (a, b) {
      var va = a.volgorde === null ? Infinity : a.volgorde; var vb = b.volgorde === null ? Infinity : b.volgorde;
      return va === vb ? a._index - b._index : (va < vb ? -1 : 1);
    });
    regels.forEach(function (r) { delete r._index; });
    menu[e.editie] = regels;
  });
  if (keuze.editie) {
    menuUitRecepten(menuRijen, rec.recepten, keuze.editie.editie).meldingen.forEach(function (m) { meldingen.push(m); });
  }

  var leden = beheerRijen_(deps, 'Keukenleden').map(function (r) {
    return { email: tekstCel_(r.email).toLowerCase(), naam: tekstCel_(r.naam), actief: leesJaNee(r.actief, false) };
  }).filter(function (l) { return l.email !== ''; });
  leden.forEach(function (l) { l.jij = !!lid && l.email === beheerTekst_(lid.email).toLowerCase(); });

  var interesseAantal = 0;
  leesRijenVeilig_(deps, 'interesse', 'Interesse').forEach(function (i) { if (i.actief) interesseAantal++; });

  return {
    ok: true,
    allergenen: ALLERGENEN.map(function (a) { return { sleutel: a.sleutel, label: a.label }; }),
    categorieen: BEHEER_CATEGORIEEN_.slice(), dieten: ['vegan', 'vega'], eenheden: BEHEER_EENHEDEN_.slice(),
    actieveEditie: keuze.editie ? keuze.editie.editie : null,
    edities: edities, ingredienten: ingredienten, recepten: recepten, menu: menu, keukenleden: leden,
    interesseAantal: interesseAantal, fotos: fotoVersies_(deps), mailteksten: beheerMailteksten_(deps), extras: leesExtrasVeilig_(deps), dieren: extraDieren_(), startAanvulling: beheerStartNamen_(beheerStartOntbreekt_(deps)), meldingen: meldingen
  };
}

// ---- recepten uit de startvulling ----

// Wat uit de startvulling nog niet in de Sheet staat. Een recept telt als aanwezig bij dezelfde code of dezelfde naam,
// een ingrediënt bij dezelfde naam (hoofdletters maken niet uit).
function beheerStartOntbreekt_(deps) {
  var start = voorbeeldRijen();
  var ids = {}, namen = {}, ingredienten = {};
  leesRijenVeilig_(deps, 'recepten', 'Recepten').forEach(function (r) {
    ids[tekstCel_(r.id)] = true;
    namen[tekstCel_(r.naam).toLowerCase()] = true;
  });
  leesRijenVeilig_(deps, 'ingredienten', 'Ingredienten').forEach(function (r) { ingredienten[ingredientSleutel_(r.ingredient)] = true; });
  return {
    recepten: start.Recepten.filter(function (r) { return !ids[r.id] && !namen[r.naam.toLowerCase()]; }),
    ingredienten: start.Ingredienten.filter(function (i) { return !ingredienten[ingredientSleutel_(i.ingredient)]; })
  };
}

function beheerStartNamen_(ontbreekt) {
  return {
    recepten: ontbreekt.recepten.map(function (r) { return r.naam; }),
    ingredienten: ontbreekt.ingredienten.map(function (i) { return i.ingredient; })
  };
}

// Voegt alleen toe: bestaande rijen blijven zoals ze zijn en er komt niets op het menu (dus uit en zonder prijs).
function beheerStartAanvullen_(deps, lid) {
  var ontbreekt = beheerStartOntbreekt_(deps);
  ontbreekt.ingredienten.forEach(function (i) { deps.opslag.voegRijToe('Ingredienten', i); });
  ontbreekt.recepten.forEach(function (r) { deps.opslag.voegRijToe('Recepten', r); });
  beheerLog_(deps, 'beheerStartAanvullen', ontbreekt.recepten.length + ' recepten, ' + ontbreekt.ingredienten.length + ' ingredienten');
  return beheerVers_(deps, lid, { toegevoegd: beheerStartNamen_(ontbreekt) });
}

// ---- extra's ----

// Een extra toevoegen of wijzigen (geen verwijderen: uitzetten). Alles staat als JSON onder de sleutel 'extras' in Instellingen.
function beheerExtraOpslaan_(verzoek, deps, lid) {
  var inv = verzoek.extra && typeof verzoek.extra === 'object' ? verzoek.extra : {};
  var fouten = {};
  var lijst = leesExtrasVeilig_(deps);
  var naam = beheerTekst_(inv.naam);
  if (naam.length < 2 || naam.length > 40) fouten.naam = 'Vul een naam in (2 tot 40 tekens).';
  var id = beheerTekst_(inv.id);
  var bestaand = id === '' ? null : extraOpId_(lijst, id);
  if (id !== '' && !bestaand) return { ok: false, code: 'ONBEKEND' };
  if (!bestaand) {
    id = naam.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
    if (!fouten.naam && !BEHEER_ID_PATROON_.test(id)) fouten.naam = 'Gebruik letters of cijfers in de naam.';
    else if (!fouten.naam && extraOpId_(lijst, id)) fouten.naam = 'Deze extra bestaat al.';
    if (lijst.length >= 10) fouten.naam = 'Er kunnen hoogstens 10 extra\'s zijn.';
  }
  var vraag = beheerTekst_(inv.vraag) || 'Aftoppen met ' + naam.toLowerCase() + '?';
  if (vraag.length > 80) fouten.vraag = 'De vraag is te lang (hoogstens 80 tekens).';
  var aan = inv.aan === true;
  var prijsTekst = beheerTekst_(inv.prijs);
  var centen = prijsTekst === '' ? null : euroNaarCenten(prijsTekst);
  if (prijsTekst !== '' && (centen === null || centen <= 0 || centen > 10000)) fouten.prijs = 'Vul een prijs in, zoals 2,50.';
  else if (aan && centen === null) fouten.prijs = 'Vul eerst een prijs in; zonder prijs kan de extra niet aan.';
  var dier = beheerTekst_(inv.dier);
  if (extraDieren_().indexOf(dier) === -1) fouten.dier = 'Kies een diersoort uit de lijst.';
  var allergenen = Array.isArray(inv.allergenen) ? inv.allergenen : [];
  var onbekend = [];
  allergenen = sorteerAllergenen_(allergenen.map(String), onbekend);
  if (onbekend.length) fouten.allergenen = 'Onbekend allergeen.';
  var ingredienten = beheerTekst_(inv.ingredienten);
  if (ingredienten.length > 200) fouten.ingredienten = 'Te lang (hoogstens 200 tekens).';
  if (Object.keys(fouten).length) return beheerOngeldig_(fouten);
  var nieuw = { id: id, naam: naam, vraag: vraag, prijs: centen === null ? '' : (centen / 100).toFixed(2).replace('.', ','), allergenen: allergenen, dier: dier, ingredienten: ingredienten, aan: aan };
  var uit = lijst.map(function (x) {
    return x.id === id ? nieuw : { id: x.id, naam: x.naam, vraag: x.vraag, prijs: x.prijs, allergenen: x.allergenen, dier: x.dier, ingredienten: x.ingredienten, aan: x.aan };
  });
  if (!bestaand) uit.push(nieuw);
  var waarde = JSON.stringify(uit);
  if (beheerRijen_(deps, 'Instellingen').some(function (r) { return tekstCel_(r.sleutel) === 'extras'; })) deps.opslag.werkRijBij('Instellingen', { sleutel: 'extras' }, { waarde: waarde });
  else deps.opslag.voegRijToe('Instellingen', { sleutel: 'extras', waarde: waarde });
  beheerLog_(deps, 'beheerExtraOpslaan', id);
  return beheerVers_(deps, lid, { opgeslagen: id });
}

// ---- mailteksten ----

// De mails voor het scherm: de geldende tekst (eigen of standaard), de standaard en of er een eigen tekst is.
function beheerMailteksten_(deps) {
  var eigen = mailTekstenLaden_(deps);
  return MAIL_SOORTEN_.map(function (d) {
    var k = mailKies_(d.soort, eigen);
    return {
      soort: d.soort, titel: d.titel, onderwerp: k.onderwerp, tekst: k.tekst,
      standaardOnderwerp: d.onderwerp, standaardTekst: d.tekst,
      aangepast: k.onderwerp !== d.onderwerp || k.tekst !== d.tekst
    };
  });
}

// verzoek -> { soort, onderwerp, tekst } (leeg = standaard) of { fouten }. Wijzigt niets.
function beheerMailtekstInvoer_(verzoek) {
  var soort = typeof verzoek.soort === 'string' ? verzoek.soort : '';
  var def = mailSoort_(soort);
  if (!def) return { fouten: { soort: 'Onbekende mail.' } };
  var onderwerp = verzoek.onderwerp === undefined || verzoek.onderwerp === null ? '' : verzoek.onderwerp;
  var tekst = verzoek.tekst === undefined || verzoek.tekst === null ? '' : verzoek.tekst;
  var fouten = mailControle_(onderwerp, tekst);
  if (Object.keys(fouten).length) return { fouten: fouten };
  return { soort: soort, def: def, onderwerp: onderwerp.trim(), tekst: mailNormaal_(tekst) };
}

// Bewaart onderwerp en tekst in Instellingen; gelijk aan de standaard of leeg wist de eigen tekst.
function beheerMailtekstOpslaan_(verzoek, deps, lid) {
  var inv = beheerMailtekstInvoer_(verzoek);
  if (inv.fouten) return beheerOngeldig_(inv.fouten);
  var rijen = beheerRijen_(deps, 'Instellingen');
  var waarden = { onderwerp: inv.onderwerp === inv.def.onderwerp ? '' : inv.onderwerp, tekst: inv.tekst === inv.def.tekst ? '' : inv.tekst };
  ['onderwerp', 'tekst'].forEach(function (veld) {
    var sleutel = 'mail.' + inv.soort + '.' + veld;
    var bestaat = false;
    rijen.forEach(function (r) { if (tekstCel_(r.sleutel) === sleutel) bestaat = true; });
    if (bestaat) deps.opslag.werkRijBij('Instellingen', { sleutel: sleutel }, { waarde: waarden[veld] });
    else if (waarden[veld] !== '') deps.opslag.voegRijToe('Instellingen', { sleutel: sleutel, waarde: waarden[veld] });
  });
  beheerLog_(deps, 'beheerMailtekstOpslaan', inv.soort);
  return beheerVers_(deps, lid, { opgeslagen: inv.soort });
}

// Voorbeeldbestelling voor het voorbeeld in de keuken: vaste gegevens, adres/datum/Tikkie van de actieve (of nieuwste) avond.
function beheerMailVoorbeeld_(verzoek, deps) {
  var inv = beheerMailtekstInvoer_(verzoek);
  if (inv.fouten) return beheerOngeldig_(inv.fouten);
  var edities = [];
  try { edities = deps.opslag.edities().map(leesEditie); } catch (fout) { edities = []; }
  var e = kiesActieveEditie(edities).editie;
  if (!e) edities.forEach(function (x) { if (x.editie && (e === null || e === undefined || String(x.datum) > String(e.datum))) e = x; });
  e = e || { adres: '', datum: '', tikkieUrl: '', contactEmail: '', eersteKwartier: '17:15' };
  var siteUrl = siteUrlVan_(deps);
  var b = {
    naam: 'Mieke', nummer: 'P-012', kwartier: e.eersteKwartier || '17:15', pizzas: { margherita: 2 }, aantal: 2, totaalCenten: 1800, dieetwens: ''
  };
  var teksten = {};
  teksten[inv.soort] = { onderwerp: inv.onderwerp, tekst: inv.tekst };
  var opties = { link: eigenLink_(siteUrl, b.nummer, 'VOORBEELD'), afmeldLink: afmeldLink_(siteUrl, 'VOORBEELD'), teksten: teksten };
  var pizzas = [{ id: 'margherita', naam: 'Margherita' }];
  var mail;
  if (inv.soort === 'bevestiging') mail = sjabloonBevestiging(b, e, pizzas, opties);
  else if (inv.soort === 'wijziging') mail = sjabloonWijziging(b, e, pizzas, opties);
  else if (inv.soort === 'annulering') mail = sjabloonAnnulering(b, e, opties);
  else if (inv.soort === 'oven') mail = sjabloonOven(b, e, opties);
  else if (inv.soort === 'bedankt') mail = sjabloonBedankt(b, e, opties);
  else if (inv.soort === 'avond') mail = sjabloonAvond(b, e, pizzas, opties);
  else mail = sjabloonHerinnering(b, e, opties);
  beheerLog_(deps, 'beheerMailtekstVoorbeeld', inv.soort);
  return { ok: true, onderwerp: mail.onderwerp, html: mail.html };
}

// Antwoord na een schrijvende actie: het verse beheeroverzicht plus wat er is opgeslagen.
function beheerVers_(deps, lid, extra) {
  var antwoord = beheerLees_(deps, lid);
  Object.keys(extra || {}).forEach(function (k) { antwoord[k] = extra[k]; });
  return antwoord;
}

// ---- edities ----

var BEHEER_EDITIE_MELDINGEN_ = [
  [/datum/i, 'datum'], [/Bestellen tot/, 'bestellenTot'], [/eerste kwartier moet/, 'eersteKwartier'], [/laatste kwartier moet/, 'laatsteKwartier'],
  [/laatste kwartier ligt/, 'laatsteKwartier'], [/harde grens/, 'hardeGrens'], [/betaallink/, 'tikkieUrl'], [/^Het adres ontbreekt/, 'adres'], [/e-mailadres/, 'contactEmail']
];

// valideerEditie-meldingen -> { veld: melding }
function beheerMeldingenNaarFouten_(meldingen) {
  var fouten = {};
  meldingen.forEach(function (melding) {
    var veld = 'algemeen';
    BEHEER_EDITIE_MELDINGEN_.forEach(function (t) { if (veld === 'algemeen' && t[0].test(melding)) veld = t[1]; });
    if (!fouten[veld]) fouten[veld] = melding;
  });
  return fouten;
}

function beheerGetal_(w, min) {
  if (typeof w === 'boolean' || w === null || w === undefined || String(w).trim() === '') return null;
  var n = leesGetal(w, null);
  return n === null || n < min ? null : n;
}

// invoer.editie -> { rij, fouten } met de rij in de opslagvorm van tabblad Edities
function beheerEditieRij_(inv) {
  var fouten = {};
  var rij = {
    editie: beheerTekst_(inv.editie), titel: beheerTekst_(inv.titel), datum: beheerTekst_(inv.datum),
    eersteKwartier: beheerTekst_(inv.eersteKwartier), laatsteKwartier: beheerTekst_(inv.laatsteKwartier),
    tikkieUrl: beheerTekst_(inv.tikkieUrl), adres: beheerTekst_(inv.adres), contactEmail: beheerTekst_(inv.contactEmail)
  };
  var tot = beheerTekst_(inv.bestellenTot).replace('T', ' ');
  var m = /^(\d{4}-\d{2}-\d{2}) (\d{1,2}):(\d{2})$/.exec(tot);
  rij.bestellenTot = m ? m[1] + ' ' + tweeCijfers_(+m[2]) + ':' + m[3] : tot;
  if (amsterdamNaarDate(rij.datum, '12:00') === null || !/^\d{4}-\d{2}-\d{2}$/.test(rij.datum)) rij.datum = '';
  rij.zachteGrens = beheerGetal_(inv.zachteGrens, 1);
  rij.hardeGrens = beheerGetal_(inv.hardeGrens, 1);
  rij.maxPerBestelling = beheerGetal_(inv.maxPerBestelling, 1);
  var leeg = inv.maxPizzas === undefined || inv.maxPizzas === null || String(inv.maxPizzas).trim() === '';
  rij.maxPizzas = leeg ? '' : beheerGetal_(inv.maxPizzas, 1);
  if (rij.zachteGrens === null) fouten.zachteGrens = 'Vul een geheel getal van minstens 1 in.';
  if (rij.hardeGrens === null) fouten.hardeGrens = 'Vul een geheel getal van minstens 1 in.';
  if (rij.maxPerBestelling === null) fouten.maxPerBestelling = 'Vul een geheel getal van minstens 1 in.';
  if (rij.maxPizzas === null) fouten.maxPizzas = 'Laat leeg (geen maximum) of vul een geheel getal van minstens 1 in.';
  if (rij.titel.length > 100) fouten.titel = 'De titel is te lang (hoogstens 100 tekens).';
  if (rij.adres.length > 200) fouten.adres = 'Het adres is te lang.';
  var kopie = {};
  Object.keys(rij).forEach(function (k) { kopie[k] = rij[k]; });
  if (kopie.zachteGrens === null) kopie.zachteGrens = 20;
  if (kopie.hardeGrens === null) kopie.hardeGrens = 30;
  var e = leesEditie(kopie);
  var gemapt = beheerMeldingenNaarFouten_(valideerEditie(e));
  Object.keys(gemapt).forEach(function (k) { if (!fouten[k]) fouten[k] = gemapt[k]; });
  return { rij: rij, fouten: fouten };
}

function beheerEditieOpslaan_(verzoek, deps, lid) {
  var inv = verzoek.editie && typeof verzoek.editie === 'object' ? verzoek.editie : {};
  var r = beheerEditieRij_(inv);
  var bestaand = null;
  beheerRijen_(deps, 'Edities').forEach(function (x) { if (bestaand === null && tekstCel_(x.editie) === r.rij.editie) bestaand = x; });
  if (verzoek.nieuw === true) {
    if (!BEHEER_ID_PATROON_.test(r.rij.editie)) r.fouten.editie = 'Gebruik 2 tot 40 tekens: kleine letters, cijfers en streepjes (bijvoorbeeld 2027-03).';
    else if (bestaand) r.fouten.editie = 'Deze avond bestaat al.';
  }
  if (Object.keys(r.fouten).length) return beheerOngeldig_(r.fouten);
  if (verzoek.nieuw === true) {
    r.rij.actief = false;
    deps.opslag.voegRijToe('Edities', r.rij);
  } else {
    if (!bestaand) return { ok: false, code: 'ONBEKEND' };
    var velden = {};
    Object.keys(r.rij).forEach(function (k) { if (k !== 'editie') velden[k] = r.rij[k]; });
    deps.opslag.werkRijBij('Edities', { editie: tekstCel_(bestaand.editie) }, velden);
    if (leesJaNee(bestaand.actief, false)) tikkieNoteer_({ tikkieUrl: r.rij.tikkieUrl }, deps);
  }
  beheerLog_(deps, 'beheerEditieOpslaan', r.rij.editie);
  return beheerVers_(deps, lid, { opgeslagen: r.rij.editie });
}

function beheerEditieActief_(verzoek, deps, lid) {
  var id = beheerTekst_(verzoek.editie);
  var rijen = beheerRijen_(deps, 'Edities');
  var doel = null;
  rijen.forEach(function (x) { if (doel === null && id !== '' && tekstCel_(x.editie) === id) doel = x; });
  if (!doel) return { ok: false, code: 'ONBEKEND' };
  var meldingen = valideerEditie(leesEditie(doel));
  if (meldingen.length) return beheerOngeldig_(beheerMeldingenNaarFouten_(meldingen));
  // eerst de andere uit, dan deze aan: lezers buiten het slot zien nooit twee actieve avonden
  rijen.forEach(function (x) {
    var code = tekstCel_(x.editie);
    if (code !== '' && code !== id && leesJaNee(x.actief, false)) deps.opslag.werkRijBij('Edities', { editie: code }, { actief: false });
  });
  if (!leesJaNee(doel.actief, false)) deps.opslag.werkRijBij('Edities', { editie: id }, { actief: true });
  beheerLog_(deps, 'beheerEditieActief', id);
  return beheerVers_(deps, lid, { opgeslagen: id });
}

// Zet alle avonden uit: geen actieve avond (de keuken blijft gewoon bereikbaar, de bestelpagina toont dan niets).
function beheerGeenActief_(deps, lid) {
  beheerRijen_(deps, 'Edities').forEach(function (x) {
    var code = tekstCel_(x.editie);
    if (code !== '' && leesJaNee(x.actief, false)) deps.opslag.werkRijBij('Edities', { editie: code }, { actief: false });
  });
  beheerLog_(deps, 'beheerGeenActief', '');
  return beheerVers_(deps, lid, {});
}

// ---- recepten en ingrediënten ----

var BEHEER_LIJNTJES_MAX_ = 4; // gelijk aan LIJNTJES_MAX in site/planken.js

// Ingrediëntenregels uit tekst of lijst -> { tekst, waarschuwingen } of { fout }. De tekst is de vaste opslagvorm "naam hoeveelheid; ...".
function beheerRegelsTekst_(waarde, bekendeNamen) {
  var tekst = '';
  if (Object.prototype.toString.call(waarde) === '[object Array]') {
    var delen = [];
    for (var i = 0; i < waarde.length; i++) {
      var x = waarde[i];
      var naam = x && typeof x.ingredient === 'string' ? x.ingredient.trim() : '';
      var aantal = x ? Number(String(x.hoeveelheid).replace(',', '.')) : NaN;
      if (naam === '' || naam.indexOf(';') !== -1) return { fout: 'Regel ' + (i + 1) + ': vul een ingrediënt in (zonder puntkomma).' };
      if (/\d$/.test(naam)) return { fout: 'Regel ' + (i + 1) + ': de naam van een ingrediënt mag niet eindigen op een cijfer.' };
      if (!isFinite(aantal) || aantal <= 0) return { fout: 'Regel ' + (i + 1) + ': vul een hoeveelheid groter dan 0 in.' };
      delen.push(naam + ' ' + String(aantal));
    }
    tekst = delen.join('; ');
  } else if (typeof waarde === 'string') {
    tekst = waarde;
  } else {
    return { fout: 'Vul de ingrediënten in.' };
  }
  var geparst = parseIngredientRegels(tekst);
  if (geparst.regels.length === 0) return { fout: 'Vul minstens één ingrediënt in.' };
  var waarschuwingen = geparst.meldingen.slice();
  var uit = geparst.regels.map(function (r) {
    var s = ingredientSleutel_(r.ingredient);
    var naam = r.ingredient;
    if (bekendeNamen[s]) naam = bekendeNamen[s];
    else waarschuwingen.push('Ingrediënt "' + r.ingredient + '" staat niet in de ingrediëntenlijst.');
    return naam + ' ' + String(r.hoeveelheid);
  });
  return { tekst: uit.join('; '), waarschuwingen: waarschuwingen };
}

function beheerBekendeNamen_(deps) {
  var namen = {};
  leesIngredienten(leesRijenVeilig_(deps, 'ingredienten', 'Ingredienten')).lijst.forEach(function (i) { namen[i.sleutel] = i.ingredient; });
  return namen;
}

// Aangevinkte diersoorten -> celwaarde: '' = niet meegestuurd, 'geen' = niets aangevinkt, null = ongeldig.
function beheerDierCel_(waarde) {
  if (waarde === undefined || waarde === null) return '';
  if (Object.prototype.toString.call(waarde) !== '[object Array]') return null;
  var alle = DIEREN.map(function (d) { return d.sleutel; });
  if (waarde.some(function (s) { return alle.indexOf(s) === -1; })) return null;
  return sorteerDieren_(waarde).join(',') || 'geen';
}

function beheerReceptOpslaan_(verzoek, deps, lid) {
  var inv = verzoek.recept && typeof verzoek.recept === 'object' ? verzoek.recept : {};
  var fouten = {};
  var id = beheerTekst_(inv.id);
  var rijen = beheerRijen_(deps, 'Recepten');
  var bestaand = null;
  rijen.forEach(function (x) { if (bestaand === null && tekstCel_(x.id) === id) bestaand = x; });
  if (verzoek.nieuw === true) {
    if (!BEHEER_ID_PATROON_.test(id)) fouten.id = 'Gebruik 2 tot 40 tekens: kleine letters, cijfers en streepjes (bijvoorbeeld margherita).';
    else if (bestaand) fouten.id = 'Dit id bestaat al.';
  } else if (!bestaand) {
    return { ok: false, code: 'ONBEKEND' };
  }
  var naam = beheerTekst_(inv.naam);
  if (naam === '') fouten.naam = 'Vul een naam in.';
  else if (naam.length > 80) fouten.naam = 'De naam is te lang (hoogstens 80 tekens).';
  // categorieën worden niet meer gebruikt: optioneel; leeg laten bewaart een bestaande waarde
  var categorie = inv.categorie === undefined || inv.categorie === null ? (bestaand ? tekstCel_(bestaand.categorie) : '') : beheerTekst_(inv.categorie);
  if (categorie.length > 40) fouten.categorie = 'De categorie is te lang (hoogstens 40 tekens).';
  var dieet = beheerTekst_(inv.dieet).toLowerCase();
  if (BEHEER_DIETEN_.indexOf(dieet) === -1) fouten.dieet = 'Kies vegan, vega of laat leeg.';
  var omschrijving = beheerTekst_(inv.omschrijving);
  if (omschrijving.length > 300) fouten.omschrijving = 'De omschrijving is te lang (hoogstens 300 tekens).';
  var regels = beheerRegelsTekst_(inv.ingredienten, beheerBekendeNamen_(deps));
  if (regels.fout) fouten.ingredienten = regels.fout;
  var dier = beheerDierCel_(inv.dieren);
  if (dier === null) fouten.dieren = 'Onbekende diersoort.';
  // welke ingrediënten een lijntje op de foto krijgen; niet meegestuurd = de keuze blijft staan
  var lijntjes = null;
  if (inv.lijntjes !== undefined && inv.lijntjes !== null) {
    if (Object.prototype.toString.call(inv.lijntjes) !== '[object Array]' || inv.lijntjes.length > BEHEER_LIJNTJES_MAX_ || inv.lijntjes.some(function (n) { return typeof n !== 'string'; })) {
      fouten.lijntjes = 'Kies hoogstens ' + BEHEER_LIJNTJES_MAX_ + ' lijntjes.';
    } else if (!regels.fout) {
      lijntjes = inv.lijntjes.length ? leesLijntjes(inv.lijntjes.join(';'), parseIngredientRegels(regels.tekst).regels) || [] : [];
    }
  }
  if (Object.keys(fouten).length) return beheerOngeldig_(fouten);
  var actief = inv.actief === undefined ? (bestaand ? leesJaNee(bestaand.actief, true) : true) : inv.actief === true;
  var velden = { naam: naam, categorie: categorie, dieet: dieet, omschrijving: omschrijving, ingredienten: regels.tekst, actief: actief };
  if (lijntjes !== null) velden.lijntjes = lijntjes.join('; ') || 'geen';
  if (dier !== '') {
    // pittig gaat mee in dezelfde cel; een oude keukenpagina stuurt het niet mee en laat de keuze staan
    var pittig = typeof inv.pittig === 'boolean' ? inv.pittig : leesPittig(bestaand ? bestaand.dier : '');
    if (pittig !== null) dier += pittig ? ',pittig' : ',mild';
    velden.dier = dier;
  } // dieren niet meegestuurd (heel oude keukenpagina): de hele cel blijft staan
  var waarschuwingen = regels.waarschuwingen;
  var dieren = leesDieren(dier !== '' ? dier : (bestaand ? bestaand.dier : '')) || [];
  if (dieet !== '' && dieren.length) waarschuwingen.push('Let op: dit recept staat op ' + dieet + ' maar ook op ' + dieren.join(', ') + '.');
  if (bestaand) {
    deps.opslag.werkRijBij('Recepten', { id: tekstCel_(bestaand.id) }, velden);
  } else {
    velden.id = id;
    deps.opslag.voegRijToe('Recepten', velden);
  }
  beheerLog_(deps, 'beheerReceptOpslaan', id);
  return beheerVers_(deps, lid, { opgeslagen: id, waarschuwingen: waarschuwingen });
}

function beheerReceptActief_(verzoek, deps, lid) {
  var id = beheerTekst_(verzoek.id);
  if (typeof verzoek.actief !== 'boolean') return beheerOngeldig_({ actief: 'Geef aan of het recept actief is.' });
  if (!deps.opslag.werkRijBij('Recepten', { id: id }, { actief: verzoek.actief })) return { ok: false, code: 'ONBEKEND' };
  beheerLog_(deps, 'beheerReceptActief', id);
  return beheerVers_(deps, lid, { opgeslagen: id });
}

function beheerIngredientOpslaan_(verzoek, deps, lid) {
  var inv = verzoek.ingredient && typeof verzoek.ingredient === 'object' ? verzoek.ingredient : {};
  var fouten = {};
  var naam = beheerTekst_(inv.ingredient).replace(/\s+/g, ' ');
  var bestaand = null;
  beheerRijen_(deps, 'Ingredienten').forEach(function (x) { if (bestaand === null && ingredientSleutel_(x.ingredient) === ingredientSleutel_(naam) && naam !== '') bestaand = x; });
  if (naam === '') fouten.ingredient = 'Vul een naam in.';
  else if (naam.length > 80 || naam.indexOf(';') !== -1) fouten.ingredient = 'Gebruik een naam van hoogstens 80 tekens, zonder puntkomma.';
  else if (/\d$/.test(naam)) fouten.ingredient = 'De naam mag niet eindigen op een cijfer (dat leest het receptenboek als hoeveelheid).';
  else if (verzoek.nieuw === true && bestaand) fouten.ingredient = 'Dit ingrediënt staat al in de lijst.';
  else if (verzoek.nieuw !== true && !bestaand) return { ok: false, code: 'ONBEKEND' };
  var eenheid = beheerTekst_(inv.eenheid);
  if (BEHEER_EENHEDEN_.indexOf(eenheid) === -1) fouten.eenheid = 'Kies g, ml of stuk.';
  var ruw = Object.prototype.toString.call(inv.allergenen) === '[object Array]' ? inv.allergenen : String(inv.allergenen || '').split(',');
  ruw = ruw.map(function (s) { return String(s).trim().toLowerCase(); }).filter(function (s) { return s !== ''; });
  var onbekend = [];
  var allergenen = sorteerAllergenen_(ruw, onbekend);
  if (onbekend.length) fouten.allergenen = 'Onbekend allergeen: ' + onbekend.join(', ') + '.';
  var opmerking = beheerTekst_(inv.opmerking);
  if (opmerking.length > 200) fouten.opmerking = 'De opmerking is te lang (hoogstens 200 tekens).';
  if (Object.keys(fouten).length) return beheerOngeldig_(fouten);
  var velden = { eenheid: eenheid, allergenen: allergenen.join(','), opmerking: opmerking };
  if (bestaand) {
    deps.opslag.werkRijBij('Ingredienten', { ingredient: tekstCel_(bestaand.ingredient) }, velden);
  } else {
    velden.ingredient = naam;
    deps.opslag.voegRijToe('Ingredienten', velden);
  }
  beheerLog_(deps, 'beheerIngredientOpslaan', naam);
  return beheerVers_(deps, lid, { opgeslagen: naam });
}

function beheerIngredientVerwijderen_(verzoek, deps, lid) {
  var naam = beheerTekst_(verzoek.ingredient);
  var rij = null;
  beheerRijen_(deps, 'Ingredienten').forEach(function (x) { if (rij === null && naam !== '' && ingredientSleutel_(x.ingredient) === ingredientSleutel_(naam)) rij = x; });
  if (!rij) return { ok: false, code: 'ONBEKEND' };
  var gebruiktDoor = [];
  beheerRijen_(deps, 'Recepten').forEach(function (r) {
    var wel = parseIngredientRegels(r.ingredienten).regels.some(function (x) { return ingredientSleutel_(x.ingredient) === ingredientSleutel_(naam); });
    if (wel) gebruiktDoor.push(tekstCel_(r.naam) || tekstCel_(r.id));
  });
  if (gebruiktDoor.length) {
    return { ok: false, code: 'IN_GEBRUIK', melding: 'Dit ingrediënt wordt nog gebruikt door: ' + gebruiktDoor.join(', ') + '.', recepten: gebruiktDoor };
  }
  deps.opslag.verwijderRij('Ingredienten', { ingredient: tekstCel_(rij.ingredient) });
  beheerLog_(deps, 'beheerIngredientVerwijderen', naam);
  return beheerVers_(deps, lid, { opgeslagen: naam });
}

// ---- menu per avond ----

function beheerMenuOpslaan_(verzoek, deps, lid) {
  var editie = beheerTekst_(verzoek.editie);
  var bestaandeEditie = beheerRijen_(deps, 'Edities').some(function (x) { return editie !== '' && tekstCel_(x.editie) === editie; });
  if (!bestaandeEditie) return { ok: false, code: 'ONBEKEND' };
  if (Object.prototype.toString.call(verzoek.regels) !== '[object Array]' || verzoek.regels.length > 100) {
    return beheerOngeldig_({ regels: 'Geef het menu als lijst (hoogstens 100 regels).' });
  }
  var menuRijen = beheerRijen_(deps, 'Menu').filter(function (r) { return tekstCel_(r.editie) === editie; });
  var recepten = {};
  beheerRijen_(deps, 'Recepten').forEach(function (r) { recepten[tekstCel_(r.id)] = true; });
  var fouten = {};
  var gezien = {};
  var nieuw = [];
  verzoek.regels.forEach(function (r, i) {
    var sleutel = 'regels.' + i + '.';
    r = r && typeof r === 'object' ? r : {};
    var id = beheerTekst_(r.id);
    var bestond = menuRijen.some(function (m) { return tekstCel_(m.id) === id; });
    if (id === '' || (!recepten[id] && !bestond)) fouten[sleutel + 'id'] = 'Deze pizza staat niet in het receptenboek.';
    else if (gezien[id]) fouten[sleutel + 'id'] = 'Deze pizza staat twee keer in het menu.';
    gezien[id] = true;
    var cent = typeof r.prijsCenten === 'number' && isFinite(r.prijsCenten) && r.prijsCenten >= 0 ? Math.round(r.prijsCenten) : euroNaarCenten(r.prijs);
    if (cent === null || cent > 100000) fouten[sleutel + 'prijs'] = 'Vul een prijs in, zoals 9,50.';
    var volgorde = r.volgorde === undefined || r.volgorde === null || r.volgorde === '' ? i + 1 : leesGetal(r.volgorde, null);
    if (volgorde === null) fouten[sleutel + 'volgorde'] = 'De volgorde moet een getal zijn.';
    nieuw.push({ id: id, prijs: cent === null ? '' : cent / 100, uitgelicht: r.uitgelicht === true, actief: r.actief !== false, volgorde: volgorde });
  });
  if (Object.keys(fouten).length) return beheerOngeldig_(fouten);
  nieuw.forEach(function (n) {
    var velden = { prijs: n.prijs, uitgelicht: n.uitgelicht, actief: n.actief, volgorde: n.volgorde };
    var rijBestaand = menuRijen.filter(function (m) { return tekstCel_(m.id) === n.id; })[0];
    if (rijBestaand) {
      deps.opslag.werkRijBij('Menu', { editie: editie, id: n.id }, velden);
    } else {
      velden.editie = editie; velden.id = n.id; velden.naam = ''; velden.omschrijving = '';
      deps.opslag.voegRijToe('Menu', velden);
    }
  });
  // wat niet meer in de lijst staat, gaat van het menu af (inactief, niet verwijderd)
  menuRijen.forEach(function (m) {
    var id = tekstCel_(m.id);
    if (!gezien[id] && leesJaNee(m.actief, false)) deps.opslag.werkRijBij('Menu', { editie: editie, id: id }, { actief: false });
  });
  beheerLog_(deps, 'beheerMenuOpslaan', editie);
  return beheerVers_(deps, lid, { opgeslagen: editie });
}

// ---- keukenleden ----

function beheerLidOpslaan_(verzoek, deps, lid) {
  var inv = verzoek.lid && typeof verzoek.lid === 'object' ? verzoek.lid : {};
  var fouten = {};
  var email = beheerTekst_(inv.email).toLowerCase();
  if (!geldigEmail_(email)) fouten.email = 'Vul een geldig e-mailadres in.';
  var naam = beheerTekst_(inv.naam);
  if (naam.length > 80) fouten.naam = 'De naam is te lang (hoogstens 80 tekens).';
  if (Object.keys(fouten).length) return beheerOngeldig_(fouten);
  var bestaand = null;
  beheerRijen_(deps, 'Keukenleden').forEach(function (x) { if (bestaand === null && tekstCel_(x.email).toLowerCase() === email) bestaand = x; });
  if (bestaand) deps.opslag.werkRijBij('Keukenleden', { email: tekstCel_(bestaand.email) }, { naam: naam });
  else deps.opslag.voegRijToe('Keukenleden', { email: email, naam: naam, actief: true });
  beheerLog_(deps, 'beheerLidOpslaan', '');
  return beheerVers_(deps, lid);
}

function beheerLidActief_(verzoek, deps, lid) {
  var email = beheerTekst_(verzoek.email).toLowerCase();
  if (typeof verzoek.actief !== 'boolean') return beheerOngeldig_({ actief: 'Geef aan of het lid actief is.' });
  var rijen = beheerRijen_(deps, 'Keukenleden');
  var rij = null;
  rijen.forEach(function (x) { if (rij === null && email !== '' && tekstCel_(x.email).toLowerCase() === email) rij = x; });
  if (!rij) return { ok: false, code: 'ONBEKEND' };
  if (verzoek.actief === false) {
    if (lid && beheerTekst_(lid.email).toLowerCase() === email) return { ok: false, code: 'NIET_TOEGESTAAN', melding: 'Je kunt jezelf niet uitzetten.' };
    var anderen = 0;
    rijen.forEach(function (x) { if (tekstCel_(x.email).toLowerCase() !== email && tekstCel_(x.email) !== '' && leesJaNee(x.actief, false)) anderen++; });
    if (anderen === 0) return { ok: false, code: 'NIET_TOEGESTAAN', melding: 'Er moet minstens één actief keukenlid blijven.' };
  }
  deps.opslag.werkRijBij('Keukenleden', { email: tekstCel_(rij.email) }, { actief: verzoek.actief });
  beheerLog_(deps, 'beheerLidActief', '');
  return beheerVers_(deps, lid);
}

// ---- interesse ----

function beheerInteresseLijst_(deps) {
  var lijst = [];
  leesRijenVeilig_(deps, 'interesse', 'Interesse').forEach(function (i) { if (i.actief && i.email) lijst.push(i.email); });
  beheerLog_(deps, 'beheerInteresseLijst', '');
  return { ok: true, emails: lijst, aantal: lijst.length };
}

// Alle bekende e-mailadressen (bestellingen van alle avonden + interesselijst), dubbele samengevoegd.
function beheerAdressen_(deps) {
  var bestellingen = [];
  var gezien = {};
  deps.opslag.edities().map(leesEditie).forEach(function (e) {
    if (e.editie === '' || gezien[e.editie]) return;
    gezien[e.editie] = true;
    bestellingen = bestellingen.concat(deps.opslag.bestellingen(e.editie));
  });
  var adressen = voegAdressenSamen(bestellingen, leesRijenVeilig_(deps, 'interesse', 'Interesse'));
  beheerLog_(deps, 'beheerAdressen', '');
  return { ok: true, adressen: adressen };
}

// ---- dashboard ----

function beheerPizzaNaam_(actief, id) {
  return keukenPizzaNaam_(actief.pizzas, id, actief.recepten);
}

function keukenDashboard_(deps) {
  var actief = leesActief_(deps);
  if (!actief) {
    return {
      ok: true, editie: null, titel: '', datum: '', bijgewerktOp: deps.nu().toISOString(), bestellingen: 0, verkocht: 0, maximum: null, resterend: null,
      omzetCenten: 0, ontvangenCenten: 0, openCenten: 0, perPizza: [], perExtra: [], perKwartier: [], drukstKwartier: null, inkooplijst: [], deegballen: 0
    };
  }
  var e = actief.editie;
  var alle = deps.opslag.bestellingen(e.editie);
  var levend = alle.filter(function (b) { return b.status !== 'geannuleerd'; });
  var omzet = 0; var ontvangen = 0;
  levend.forEach(function (b) {
    var c = Number(b.totaalCenten) || 0;
    omzet += c;
    if (b.betaald) ontvangen += c;
  });
  var perId = {};
  levend.forEach(function (b) {
    Object.keys(b.pizzas || {}).forEach(function (id) { perId[id] = (perId[id] || 0) + (Number(b.pizzas[id]) || 0); });
  });
  var perPizza = Object.keys(perId).map(function (id) { return { id: id, naam: beheerPizzaNaam_(actief, id), aantal: perId[id] }; })
    .sort(function (a, b) { return b.aantal - a.aantal || (a.naam < b.naam ? -1 : (a.naam > b.naam ? 1 : 0)); });
  var extraPerId = {};
  var extraVolgorde = [];
  levend.forEach(function (b) {
    (b.extras || []).forEach(function (r) {
      r.extras.forEach(function (x) {
        if (!extraPerId[x.id]) { extraPerId[x.id] = { naam: x.naam, aantal: 0, centen: 0 }; extraVolgorde.push(x.id); }
        extraPerId[x.id].aantal += r.aantal;
        extraPerId[x.id].centen += r.aantal * x.prijsCenten;
      });
    });
  });
  var perExtra = extraVolgorde.map(function (id) { return extraPerId[id]; }).sort(function (a, b) { return b.aantal - a.aantal || (a.naam < b.naam ? -1 : 1); });
  var bezet = bezetting(alle);
  var lijst = kwartieren(e);
  alle.forEach(function (b) { if (lijst.indexOf(b.kwartier) === -1 && bezet[b.kwartier]) lijst.push(b.kwartier); });
  lijst.sort();
  var perKwartier = lijst.map(function (k) { return { kwartier: k, label: kwartierLabel(k), bezet: bezet[k] || 0, zacht: e.zachteGrens, hard: e.hardeGrens }; });
  var drukst = null;
  perKwartier.forEach(function (k) { if (k.bezet > 0 && (drukst === null || k.bezet > drukst.bezet)) drukst = { kwartier: k.kwartier, label: k.label, bezet: k.bezet }; });
  var verkocht = totaalPizzas_(alle);
  return {
    ok: true, editie: e.editie, titel: e.titel, datum: e.datum, bijgewerktOp: deps.nu().toISOString(),
    bestellingen: levend.length, verkocht: verkocht, maximum: e.maxPizzas === null || e.maxPizzas === undefined ? null : e.maxPizzas,
    resterend: resterendePizzas(e, alle),
    omzetCenten: omzet, ontvangenCenten: ontvangen, openCenten: omzet - ontvangen,
    perPizza: perPizza, perExtra: perExtra, perKwartier: perKwartier, drukstKwartier: drukst,
    inkooplijst: inkooplijst(alle, actief.recepten, actief.ingredienten, actief.extras), deegballen: deegballen(alle)
  };
}

// ---- betaalherinnering ----

// Herinnering voor bestellingen die nog niet betaald zijn (niet geannuleerd, met e-mailadres, niet herinnerd in de laatste 12 uur).
// Onder het slot worden ze gemarkeerd (herinnerdOp = nu); de mails gaan buiten het slot de deur uit; een mislukte mail zet de oude waarde terug.
// verzoek.nummer (optioneel): alleen die bestelling.
function keukenHerinner_(verzoek, deps) {
  var actief = leesActief_(deps);
  if (!actief) return { ok: false, code: 'GEEN_EDITIE' };
  var e = actief.editie;
  if (verzoek.nummer !== undefined && verzoek.nummer !== null && typeof verzoek.nummer !== 'string') return beheerOngeldig_({ nummer: 'Geef een bestelnummer als tekst.' });
  var nummer = typeof verzoek.nummer === 'string' ? verzoek.nummer.trim() : '';
  var nu = deps.nu();
  var teVersturen = deps.metSlot(function () {
    var alle = deps.opslag.bestellingen(e.editie);
    if (nummer !== '' && !alle.some(function (b) { return b.nummer === nummer; })) return null;
    var lijst = alle.filter(function (b) {
      if (b.status === 'geannuleerd' || b.betaald || !b.email) return false;
      if (nummer !== '' && b.nummer !== nummer) return false;
      var eerder = Date.parse(b.herinnerdOp);
      return isNaN(eerder) || nu.getTime() - eerder >= BEHEER_HERINNER_MS_;
    });
    var gemarkeerd = lijst.map(function (b) { return { b: b, eerder: b.herinnerdOp || '' }; });
    lijst.forEach(function (b) { deps.opslag.werkBestellingBij(e.editie, b.nummer, { herinnerdOp: nu.toISOString() }); });
    return gemarkeerd;
  });
  if (teVersturen === null) return { ok: false, code: 'ONBEKEND' };
  var mislukt = [];
  var teksten = mailTekstenLaden_(deps);
  teVersturen.forEach(function (g) {
    try {
      if (!keukenMail_(deps, sjabloonHerinnering(g.b, e, { teksten: teksten }), g.b.email, g.b.nummer)) mislukt.push(g);
    } catch (fout) {
      meldFout_(deps, 'Herinnering voor ' + g.b.nummer + ' mislukt', fout);
      mislukt.push(g);
    }
  });
  if (mislukt.length) {
    deps.metSlot(function () {
      mislukt.forEach(function (g) { deps.opslag.werkBestellingBij(e.editie, g.b.nummer, { herinnerdOp: g.eerder }); });
    });
  }
  beheerLog_(deps, 'keukenHerinner', nummer);
  return { ok: true, verstuurd: teVersturen.length - mislukt.length, mislukt: mislukt.length };
}

// ---- ingang ----

// verzoek: { actie, sessie, ... } -> object. Gooit nooit.
function behandelBeheer(verzoek, deps) {
  try {
    if (!verzoek || typeof verzoek !== 'object' || BEHEER_ACTIES_.indexOf(verzoek.actie) === -1) {
      return { ok: false, code: 'ONGELDIG', fouten: { actie: 'Onbekende actie.' } };
    }
    var lid = keukenSessieLid_(verzoek, deps);
    if (lid === null) return { ok: false, code: 'SESSIE', melding: 'Je bent niet ingelogd. Log in met Google.' };
    var actie = verzoek.actie;
    // alleen lezen: geen slot nodig (zoals keukenOverzicht)
    if (actie === 'beheerLees') return beheerLees_(deps, lid);
    if (actie === 'beheerInteresseLijst') return beheerInteresseLijst_(deps);
    if (actie === 'beheerAdressen') return beheerAdressen_(deps);
    if (actie === 'beheerMailtekstVoorbeeld') return beheerMailVoorbeeld_(verzoek, deps);
    if (actie === 'keukenDashboard') return keukenDashboard_(deps);
    if (actie === 'keukenHerinner') return keukenHerinner_(verzoek, deps); // neemt zelf het slot, alleen waar nodig
    return deps.metSlot(function () {
      if (actie === 'beheerFotoOpslaan' || actie === 'beheerFotoWeg' || actie === 'beheerFotoGeen') return beheerFoto_(verzoek, deps);
      if (actie === 'beheerEditieOpslaan') return beheerEditieOpslaan_(verzoek, deps, lid);
      if (actie === 'beheerEditieActief') return beheerEditieActief_(verzoek, deps, lid);
      if (actie === 'beheerGeenActief') return beheerGeenActief_(deps, lid);
      if (actie === 'beheerReceptOpslaan') return beheerReceptOpslaan_(verzoek, deps, lid);
      if (actie === 'beheerReceptActief') return beheerReceptActief_(verzoek, deps, lid);
      if (actie === 'beheerIngredientOpslaan') return beheerIngredientOpslaan_(verzoek, deps, lid);
      if (actie === 'beheerIngredientVerwijderen') return beheerIngredientVerwijderen_(verzoek, deps, lid);
      if (actie === 'beheerMenuOpslaan') return beheerMenuOpslaan_(verzoek, deps, lid);
      if (actie === 'beheerLidOpslaan') return beheerLidOpslaan_(verzoek, deps, lid);
      if (actie === 'beheerStartAanvullen') return beheerStartAanvullen_(deps, lid);
      if (actie === 'beheerExtraOpslaan') return beheerExtraOpslaan_(verzoek, deps, lid);
      if (actie === 'beheerMailtekstOpslaan') return beheerMailtekstOpslaan_(verzoek, deps, lid);
      return beheerLidActief_(verzoek, deps, lid);
    });
  } catch (fout) {
    meldFout_(deps, 'Fout in de beheer-API', fout);
    return { ok: false, code: 'FOUT', contact: contactVan_(deps) };
  }
}
