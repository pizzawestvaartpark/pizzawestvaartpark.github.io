const test = require('node:test'); const assert = require('node:assert/strict');
const { laadApp, maakNepDeps } = require('./hulp/nepdeps.js');
const oud = require('./hulp/oude-mails.json');
const app = laadApp();
const { sjabloonBevestiging, sjabloonWijziging, sjabloonAnnulering, sjabloonOven, sjabloonBedankt, sjabloonHerinnering, mailControle_, datumNl_,
  mailTekstenLaden_, behandelBeheer, behandelKeuken, behandelPost } = app;

const editie = { editie: '2027-01', datum: '2027-01-23', adres: 'Palmkool 31', tikkieUrl: 'https://tikkie.me/pay/abc', contactEmail: 'pizza@example.nl' };
const pizzas = [{ id: 'margherita', naam: 'Margherita' }, { id: 'bambini', naam: 'Pizza <bambini>' }];
const bestelling = (extra) => Object.assign({
  nummer: 'P-023', naam: 'Jansen', kwartier: '17:15', pizzas: { margherita: 2, bambini: 1 }, totaalCenten: 2400, dieetwens: 'x'
}, extra);
const opties = { link: 'https://x.nl/?bestelling=P-023&sleutel=abc', afmeldLink: 'https://x.nl/?afmelden=zzz' };
const teksten = (soort, onderwerp, tekst) => ({ teksten: { [soort]: { onderwerp, tekst } } });

// ---- standaard = vorige uitvoer ----

// De enige verschillen met de oude mails: de kleuren van de huisstijl, het nummer staat niet meer vet, apostrofs als &#39; en in de herinnering staat "Al betaald?" boven de vaste blokken.
const oudNaarNieuw = (html) => html.replace(/<strong>P-023<\/strong>/g, 'P-023').replace(/'/g, '&#39;')
  .replace('<h2 style="color:#B5271A;margin:0 0 12px">', '<h2 style="background-color:#163D2F;color:#ffffff;margin:0 0 16px;padding:16px 20px">').replace(/#B5271A/g, '#163D2F').replace('Dat kan via Tikkie:', 'Dat kan via deze betaallink:');
const alineas = (html) => html.split('<p').sort();

test('standaardteksten geven dezelfde mails als voorheen', () => {
  const nieuw = {
    bevestiging: sjabloonBevestiging(bestelling(), editie, pizzas, opties),
    bevestigingKaal: sjabloonBevestiging(bestelling(), Object.assign({}, editie, { tikkieUrl: '' }), pizzas),
    wijziging: sjabloonWijziging(bestelling(), editie, pizzas, opties),
    annulering: sjabloonAnnulering(bestelling(), editie),
    oven: sjabloonOven(bestelling(), editie),
    bedankt: sjabloonBedankt(bestelling(), editie),
    herinnering: sjabloonHerinnering(bestelling(), editie),
    herinneringKaal: sjabloonHerinnering(bestelling(), Object.assign({}, editie, { tikkieUrl: '' }))
  };
  Object.keys(nieuw).forEach((k) => {
    assert.equal(nieuw[k].onderwerp, oud[k].onderwerp, k + ' onderwerp');
    if (k.startsWith('herinnering')) assert.deepEqual(alineas(nieuw[k].html), alineas(oudNaarNieuw(oud[k].html)), k);
    else assert.equal(nieuw[k].html, oudNaarNieuw(oud[k].html), k);
  });
});

// ---- plaatshouders en escapen ----

test('plaatshouders in onderwerp en tekst; alinea\'s en regelafbrekingen', () => {
  const m = sjabloonBevestiging(bestelling(), editie, pizzas, teksten('bevestiging', 'Pizza voor {naam} op {datum}',
    'Dag {naam}!\nNummer {nummer}, totaal {totaal}.\n\nOphalen {ophalen} bij {adres}. Mail {contact}.'));
  assert.equal(m.onderwerp, 'Pizza voor Jansen op za 23 januari 2027');
  assert.ok(m.html.includes('<p>Dag Jansen!<br>Nummer P-023, totaal € 24,00.</p>'));
  assert.ok(m.html.includes('<p>Ophalen 17:15–17:30 bij Palmkool 31. Mail pizza@example.nl.</p>'));
});

test('geen HTML van de gebruiker: <script> in de tekst en <b> in de naam worden geëscaped', () => {
  const m = sjabloonBevestiging(bestelling({ naam: '<b>Piet</b>' }), editie, pizzas,
    teksten('bevestiging', 'Hoi {naam}', 'Hallo {naam} <script>alert(1)</script> <a href="x">link</a>'));
  assert.ok(!m.html.includes('<script') && !m.html.includes('<b>') && !m.html.includes('<a href="x"'));
  assert.ok(m.html.includes('Hallo &lt;b&gt;Piet&lt;/b&gt; &lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(m.html.includes('<p>Hallo'));
  assert.equal(m.onderwerp, 'Hoi <b>Piet</b>'); // het onderwerp is gewone tekst, geen HTML
});

test('een waarde die zelf een plaatshouder bevat wordt niet nogmaals ingevuld', () => {
  const m = sjabloonOven(bestelling({ naam: '{nummer}' }), editie, teksten('oven', '', 'Hoi {naam}'));
  assert.ok(m.html.includes('<p>Hoi {nummer}</p>'));
});

test('de dieetwens zelf komt nooit in een mail', () => {
  const b = bestelling({ dieetwens: 'pindageheim' });
  [sjabloonBevestiging(b, editie, pizzas, opties), sjabloonWijziging(b, editie, pizzas, opties), sjabloonOven(b, editie), sjabloonHerinnering(b, editie)]
    .forEach((m) => assert.ok(!m.html.includes('pindageheim')));
});

test('vaste blokken staan er altijd, ook bij een lege of afwijkende tekst', () => {
  const b = bestelling();
  const alles = { link: opties.link, afmeldLink: opties.afmeldLink, teksten: { bevestiging: { onderwerp: '', tekst: '' } } };
  const m = sjabloonBevestiging(b, editie, pizzas, alles);
  for (const t of ['2× Margherita', 'Totaal: <strong>€ 24,00', 'Ophalen: <strong>17:15–17:30</strong> bij Palmkool 31', 'Dieetwens doorgegeven: ja',
    'Betaal € 24,00', 'https://tikkie.me/pay/abc', 'je persoonlijke link', 'sleutel=abc', 'Meld je af', 'afmelden=zzz']) assert.ok(m.html.includes(t), t);
  const eigen = sjabloonBevestiging(b, editie, pizzas, Object.assign({}, alles, teksten('bevestiging', 'X', 'Alleen dit.')));
  for (const t of ['Alleen dit.', '2× Margherita', 'https://tikkie.me/pay/abc', 'sleutel=abc', 'afmelden=zzz', 'Dieetwens doorgegeven']) assert.ok(eigen.html.includes(t), t);
  assert.ok(eigen.html.indexOf('Alleen dit.') < eigen.html.indexOf('2× Margherita'));
  assert.ok(sjabloonWijziging(b, editie, pizzas, Object.assign({}, opties, teksten('wijziging', '', ' '))).html.includes('Dieetwens doorgegeven'));
  assert.ok(sjabloonOven(b, editie, teksten('oven', '', '')).html.includes('Ophalen:'));
  assert.ok(sjabloonHerinnering(b, editie, teksten('herinnering', '', '')).html.includes('Bedrag: <strong>€ 24,00'));
  assert.ok(sjabloonHerinnering(b, editie, teksten('herinnering', '', '')).html.includes('https://tikkie.me/pay/abc'));
});

test('een lege override of een onbekend soort valt terug op de standaard', () => {
  const m = sjabloonOven(bestelling(), editie, { teksten: { oven: { onderwerp: '  ', tekst: '' }, anders: 'x' } });
  assert.equal(m.onderwerp, 'Je pizza\'s gaan nu de oven in');
  assert.ok(m.html.includes('Hoi Jansen'));
  assert.equal(sjabloonOven(bestelling(), editie, { teksten: null }).onderwerp, 'Je pizza\'s gaan nu de oven in');
});

test('datumNl_: Nederlandse datum', () => {
  assert.equal(datumNl_('2027-01-23'), 'za 23 januari 2027');
  assert.equal(datumNl_('2027-03-01'), 'ma 1 maart 2027');
  assert.equal(datumNl_(''), '');
  assert.equal(datumNl_('onzin'), '');
});

// ---- controle ----

test('onbekende plaatshouder wordt geweigerd met de naam; lengtes en regeleinden', () => {
  assert.deepEqual(mailControle_('Hoi {naam}', 'Dag {naam} {nummer}'), {});
  assert.deepEqual(mailControle_('', ''), {});
  assert.match(mailControle_('Hoi {voornaam}', '').onderwerp, /\{voornaam\}/);
  assert.match(mailControle_('', 'Dag {Naam}').tekst, /\{Naam\}/);
  assert.match(mailControle_('a'.repeat(151), '').onderwerp, /te lang/);
  assert.deepEqual(mailControle_('a'.repeat(150), 'b'.repeat(2000)), {});
  assert.match(mailControle_('', 'b'.repeat(2001)).tekst, /te lang/);
  assert.match(mailControle_('regel 1\nregel 2', '').onderwerp, /één regel/);
  assert.ok(mailControle_(5, 6).onderwerp && mailControle_(5, 6).tekst);
});

// ---- beheer ----

const editieRij = (extra) => Object.assign({
  editie: '2027-01', actief: true, titel: 'Pizza-avond', datum: '2027-01-23', eersteKwartier: '17:00', laatsteKwartier: '17:45',
  bestellenTot: '2027-01-21 23:59', zachteGrens: 20, hardeGrens: 30, maxPerBestelling: 8,
  tikkieUrl: 'https://tikkie.me/pay/geheim', adres: 'Palmkool 31', contactEmail: 'pizza@example.nl'
}, extra);
const menu = [
  { editie: '2027-01', id: 'margherita', naam: 'Margherita', omschrijving: '', prijs: '9', uitgelicht: false, actief: true, volgorde: 1 }
];
const best = (extra) => Object.assign({
  editie: '2027-01', nummer: 'P-001', moment: '2027-01-10T12:00:00.000Z', naam: 'Jansen', email: 'jan@example.nl', telefoon: '0612345678',
  kwartier: '17:15', pizzas: { margherita: 2 }, aantal: 2, totaalCenten: 1800, dieetwens: '', betaald: false, status: 'besteld', bron: 'site', bedanktVerstuurd: false
}, extra);
const maak = (o) => maakNepDeps(Object.assign({ edities: [editieRij()], menu, bestellingen: [best()] }, o));
const sessieVan = (deps) => behandelKeuken({ actie: 'keukenInloggen', idToken: 'lokaal.lokaal.lokaal' }, deps).sessie;
const doe = (actie, extra, deps, sessie) => behandelBeheer(Object.assign({ actie, sessie: sessie || sessieVan(deps) }, extra), deps);
const instelling = (deps, sleutel) => (deps.tabellen.Instellingen.filter((r) => r.sleutel === sleutel)[0] || {}).waarde;

test('beheerLees: zeven mails met standaard en aangepast-vlag', () => {
  const deps = maak();
  const r = doe('beheerLees', {}, deps);
  assert.deepEqual(r.mailteksten.map((m) => m.soort), ['bevestiging', 'wijziging', 'annulering', 'oven', 'bedankt', 'herinnering', 'avond']);
  const b = r.mailteksten[0];
  assert.equal(b.titel, 'Bevestiging van de bestelling');
  assert.equal(b.aangepast, false);
  assert.equal(b.onderwerp, 'Je pizzabestelling {nummer}');
  assert.equal(b.tekst, 'Hoi {naam}, bedankt voor je bestelling! Je bestelnummer is {nummer}.');
  assert.equal(b.standaardTekst, b.tekst); assert.equal(b.standaardOnderwerp, b.onderwerp);
  assert.ok(r.mailteksten.every((m) => m.aangepast === false));
});

test('opslaan: bewaart in Instellingen en beheerLees toont het als aangepast; standaard of leeg wist de override', () => {
  const deps = maak();
  const r = doe('beheerMailtekstOpslaan', { soort: 'oven', onderwerp: 'Oven aan, {naam}!', tekst: 'Hé {naam}\n\nStraks lekker.' }, deps);
  assert.equal(r.ok, true); assert.equal(r.opgeslagen, 'oven');
  assert.equal(instelling(deps, 'mail.oven.onderwerp'), 'Oven aan, {naam}!');
  assert.equal(instelling(deps, 'mail.oven.tekst'), 'Hé {naam}\n\nStraks lekker.');
  const oven = r.mailteksten.filter((m) => m.soort === 'oven')[0];
  assert.equal(oven.aangepast, true); assert.equal(oven.onderwerp, 'Oven aan, {naam}!');
  assert.equal(oven.standaardOnderwerp, 'Je pizza\'s gaan nu de oven in');
  assert.equal(r.mailteksten.filter((m) => m.aangepast).length, 1);
  // opnieuw opslaan werkt de bestaande rij bij (geen dubbele rijen)
  doe('beheerMailtekstOpslaan', { soort: 'oven', onderwerp: 'Oven aan', tekst: 'Hé {naam}' }, deps);
  assert.equal(deps.tabellen.Instellingen.filter((x) => x.sleutel === 'mail.oven.onderwerp').length, 1);
  assert.equal(instelling(deps, 'mail.oven.onderwerp'), 'Oven aan');
  // gelijk aan de standaard: de override verdwijnt
  const s = doe('beheerMailtekstOpslaan', { soort: 'oven', onderwerp: 'Je pizza\'s gaan nu de oven in', tekst: 'Hoi {naam}, je pizza\'s gaan nu de oven in.' }, deps);
  assert.equal(instelling(deps, 'mail.oven.onderwerp'), ''); assert.equal(instelling(deps, 'mail.oven.tekst'), '');
  assert.equal(s.mailteksten.filter((m) => m.soort === 'oven')[0].aangepast, false);
  // leeg wist ook
  doe('beheerMailtekstOpslaan', { soort: 'bedankt', onderwerp: 'X', tekst: 'Y' }, deps);
  doe('beheerMailtekstOpslaan', { soort: 'bedankt', onderwerp: '', tekst: '' }, deps);
  assert.equal(instelling(deps, 'mail.bedankt.tekst'), '');
  // en leeg opslaan zonder bestaande rij maakt geen rijen
  const voor = deps.tabellen.Instellingen.length;
  doe('beheerMailtekstOpslaan', { soort: 'wijziging', onderwerp: '', tekst: '' }, deps);
  assert.equal(deps.tabellen.Instellingen.length, voor);
});

test('opslaan: ongeldig geeft ONGELDIG met fouten per veld en schrijft niets; geen persoonsgegevens in de log', () => {
  const deps = maak();
  const r = doe('beheerMailtekstOpslaan', { soort: 'oven', onderwerp: 'Hoi {voornaam}', tekst: 'x'.repeat(2001) }, deps);
  assert.equal(r.ok, false); assert.equal(r.code, 'ONGELDIG');
  assert.match(r.fouten.onderwerp, /\{voornaam\}/); assert.match(r.fouten.tekst, /te lang/);
  assert.equal(deps.tabellen.Instellingen.length, 0);
  assert.equal(doe('beheerMailtekstOpslaan', { soort: 'onzin', onderwerp: '', tekst: '' }, deps).code, 'ONGELDIG');
  assert.equal(doe('beheerMailtekstOpslaan', { soort: 'oven', onderwerp: 'a\nb', tekst: '' }, deps).fouten.onderwerp.length > 0, true);
  doe('beheerMailtekstOpslaan', { soort: 'oven', onderwerp: 'Geheim onderwerp', tekst: 'Geheime tekst' }, deps);
  assert.ok(deps.logregels.some((l) => l.soort === 'beheer' && /beheerMailtekstOpslaan oven/.test(l.melding)));
  assert.ok(!JSON.stringify(deps.logregels).includes('Geheim'));
});

test('voorbeeld: vast voorbeeldbestelling, geëscaped, schrijft niets', () => {
  const deps = maak({ instellingen: { siteUrl: 'https://x.nl/' } });
  const voor = JSON.stringify(deps.tabellen);
  const r = doe('beheerMailtekstVoorbeeld', { soort: 'bevestiging', onderwerp: 'Hoi {naam} {nummer}', tekst: 'Dag {naam}, {datum} bij {adres} <script>x</script>' }, deps);
  assert.equal(r.ok, true);
  assert.equal(r.onderwerp, 'Hoi Mieke P-012');
  assert.ok(r.html.includes('Dag Mieke, za 23 januari 2027 bij Palmkool 31 &lt;script&gt;x&lt;/script&gt;'));
  assert.ok(r.html.includes('2× Margherita') && r.html.includes('https://tikkie.me/pay/geheim') && r.html.includes('sleutel=VOORBEELD'));
  assert.ok(!r.html.includes('<script'));
  assert.equal(JSON.stringify(deps.tabellen), voor);
  assert.equal(deps.verstuurd.length, 0);
  // leeg = standaardtekst; alle soorten werken
  ['bevestiging', 'wijziging', 'annulering', 'oven', 'bedankt', 'herinnering'].forEach((soort) => {
    const v = doe('beheerMailtekstVoorbeeld', { soort, onderwerp: '', tekst: '' }, deps);
    assert.equal(v.ok, true, soort); assert.ok(v.html.includes('Hoi Mieke'), soort);
  });
  const fout = doe('beheerMailtekstVoorbeeld', { soort: 'oven', onderwerp: '', tekst: '{foutje}' }, deps);
  assert.equal(fout.code, 'ONGELDIG'); assert.match(fout.fouten.tekst, /\{foutje\}/);
});

test('voorbeeld zonder actieve avond gebruikt de nieuwste', () => {
  const deps = maak({ edities: [editieRij({ actief: false, adres: 'Oud 1', datum: '2026-01-10', editie: '2026-01' }), editieRij({ actief: false, adres: 'Nieuw 2' })] });
  const r = doe('beheerMailtekstVoorbeeld', { soort: 'oven', onderwerp: '', tekst: '' }, deps);
  assert.ok(r.html.includes('Nieuw 2') && !r.html.includes('Oud 1'));
});

test('de nieuwe acties vereisen een keukensessie en wijzigen dan niets', () => {
  const deps = maak();
  const voor = JSON.stringify(deps.tabellen);
  ['beheerMailtekstOpslaan', 'beheerMailtekstVoorbeeld'].forEach((actie) => {
    assert.equal(behandelBeheer({ actie, soort: 'oven', onderwerp: 'X', tekst: 'Y' }, deps).code, 'SESSIE');
    assert.equal(behandelBeheer({ actie, sessie: 'onzin.onzin', soort: 'oven', onderwerp: 'X', tekst: 'Y' }, deps).code, 'SESSIE');
    // ook via de gewone POST-ingang
    assert.equal(app.routeerPost_(JSON.stringify({ actie, soort: 'oven' }), deps).code, 'SESSIE');
  });
  assert.equal(JSON.stringify(deps.tabellen), voor);
});

// ---- aanroepers gebruiken de override ----

test('publiek: de bevestiging gebruikt de aangepaste tekst; vaste blokken blijven', () => {
  const deps = maak({ bestellingen: [], instellingen: { siteUrl: 'https://x.nl/', 'mail.bevestiging.onderwerp': 'Dank {naam}, {nummer}', 'mail.bevestiging.tekst': 'Lekker bezig, {naam}!' } });
  const r = (app.routeerPost_(JSON.stringify({ actie: 'bestellen', naam: 'Jansen', email: 'jan@example.nl', telefoon: '06 12345678', kwartier: '17:15', pizzas: { margherita: 2 }, dieetwens: '' }), deps));
  assert.equal(r.ok, true);
  assert.equal(deps.verstuurd.length, 1);
  assert.equal(deps.verstuurd[0].onderwerp, 'Dank Jansen, P-001');
  assert.ok(deps.verstuurd[0].html.includes('<p>Lekker bezig, Jansen!</p>'));
  assert.ok(deps.verstuurd[0].html.includes('2× Margherita') && deps.verstuurd[0].html.includes('sleutel='));
});

test('keuken: de oven-mail gebruikt de aangepaste tekst', () => {
  const deps = maak();
  doe('beheerMailtekstOpslaan', { soort: 'oven', onderwerp: 'Hij is aan', tekst: 'Pizza komt eraan, {naam}.' }, deps);
  const r = behandelKeuken({ actie: 'keukenOven', sessie: sessieVan(deps), nummer: 'P-001' }, deps);
  assert.equal(r.ok, true);
  assert.equal(deps.verstuurd.length, 1);
  assert.equal(deps.verstuurd[0].onderwerp, 'Hij is aan');
  assert.ok(deps.verstuurd[0].html.includes('<p>Pizza komt eraan, Jansen.</p>') && deps.verstuurd[0].html.includes('Ophalen:'));
});

test('keuken: bedankt en herinnering gebruiken de override; annuleren en wijzigen via de eigen pagina ook', () => {
  const deps = maak({ bestellingen: [best({ status: 'opgehaald' }), best({ nummer: 'P-002', betaald: false })] });
  doe('beheerMailtekstOpslaan', { soort: 'bedankt', onderwerp: 'Merci', tekst: 'Tot de volgende, {naam}.' }, deps);
  doe('beheerMailtekstOpslaan', { soort: 'herinnering', onderwerp: 'Betaal even {nummer}', tekst: 'Niet vergeten, {naam}.' }, deps);
  behandelKeuken({ actie: 'keukenBedankt', sessie: sessieVan(deps) }, deps);
  assert.ok(deps.verstuurd.some((m) => m.onderwerp === 'Merci' && m.html.includes('Tot de volgende, Jansen.')));
  doe('keukenHerinner', { nummer: 'P-002' }, deps);
  assert.ok(deps.verstuurd.some((m) => m.onderwerp === 'Betaal even P-002' && m.html.includes('Niet vergeten, Jansen.') && m.html.includes('Bedrag:')));
});

test('lezen mislukt: standaardteksten, de mail gaat gewoon weg', () => {
  const deps = maak({ bestellingen: [] });
  const echt = deps.opslag.rijen;
  deps.opslag.rijen = (t) => { if (t === 'Instellingen') throw new Error('Sheet stuk'); return echt(t); };
  assert.deepEqual(mailTekstenLaden_(deps), {});
  const r = (app.routeerPost_(JSON.stringify({ actie: 'bestellen', naam: 'Jansen', email: 'jan@example.nl', telefoon: '06 12345678', kwartier: '17:15', pizzas: { margherita: 2 }, dieetwens: '' }), deps));
  assert.equal(r.ok, true);
  assert.equal(deps.verstuurd[0].onderwerp, 'Je pizzabestelling P-001');
});
