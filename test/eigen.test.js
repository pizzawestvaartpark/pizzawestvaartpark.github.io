const test = require('node:test'); const assert = require('node:assert/strict');
const { laadApp, maakNepDeps } = require('./hulp/nepdeps.js');
const { behandelPost, routeerPost_ } = laadApp();

const editieRij = (extra) => Object.assign({
  editie: '2027-01', actief: true, titel: 'Pizza-avond', datum: '2027-01-23', eersteKwartier: '17:00', laatsteKwartier: '17:45',
  bestellenTot: '2027-01-21 23:59', zachteGrens: 20, hardeGrens: 30, maxPerBestelling: 8,
  tikkieUrl: 'https://tikkie.me/pay/geheim', adres: 'Palmkool 31', contactEmail: 'pizza@example.nl'
}, extra);
const menu = [
  { editie: '2027-01', id: 'margherita', naam: 'Margherita', omschrijving: 'Tomaat', prijs: '9', uitgelicht: false, actief: true, volgorde: 1 },
  { editie: '2027-01', id: 'bambini', naam: 'Pizza bambini', omschrijving: 'Klein', prijs: '6,50', uitgelicht: true, actief: true, volgorde: 2 }
];
const ingredienten = [{ ingredient: 'pizzadeeg', eenheid: 'stuk', allergenen: 'gluten', opmerking: '' }];
const recepten = [
  { id: 'margherita', naam: 'Margherita', categorie: 'Klassiek', dieet: 'vega', omschrijving: 'Tomaat', ingredienten: 'pizzadeeg 1', actief: true },
  { id: 'bambini', naam: 'Pizza bambini', categorie: 'Kinderen', dieet: 'vega', omschrijving: 'Klein', ingredienten: 'pizzadeeg 1', actief: true }
];
const SITE = 'https://pizzawestvaartpark.github.io/';
const maak = (o) => maakNepDeps(Object.assign({ edities: [editieRij()], menu, ingredienten, recepten, instellingen: { siteUrl: SITE } }, o));
const invoer = (extra) => Object.assign({
  actie: 'bestellen', naam: 'Jansen', email: 'jan@example.nl', telefoon: '06 12345678', kwartier: '17:15', pizzas: { margherita: 2 }, dieetwens: 'notenallergie'
}, extra);
const post = (i, deps) => behandelPost(JSON.stringify(i), deps);
// plaatst een bestelling en geeft { nummer, sleutel } terug (de sleutel staat alleen in de mail)
const bestel = (deps, extra) => {
  const r = post(invoer(extra), deps);
  assert.equal(r.ok, true);
  const mail = deps.verstuurd[deps.verstuurd.length - 1];
  return { nummer: r.nummer, sleutel: /sleutel=([A-Za-z0-9_-]+)/.exec(mail.html)[1] };
};
const eigen = (actie, k, extra, deps) => post(Object.assign({ actie, nummer: k.nummer, sleutel: k.sleutel }, extra), deps);
const rij = (deps, nummer) => deps.opgeslagen.filter((b) => b.nummer === nummer)[0];

test('bekijken: eigen bestelling met menu, kwartieren zonder de eigen bestelling; geen e-mail of telefoon in het antwoord', () => {
  const deps = maak();
  const k = bestel(deps);
  const r = eigen('eigenBekijken', k, {}, deps);
  assert.equal(r.ok, true);
  assert.deepEqual(r.bestelling.pizzas, [{ id: 'margherita', naam: 'Margherita', aantal: 2, dieet: 'vega', dieren: [], pittig: false }]);
  assert.equal(r.bestelling.kwartier, '17:15'); assert.equal(r.bestelling.totaalTekst, '€ 18,00'); assert.equal(r.bestelling.dieetwens, 'notenallergie');
  assert.equal(r.kanWijzigen, true); assert.equal(r.editie.open, true);
  assert.equal(r.kwartieren.find((x) => x.kwartier === '17:15').vrij, 8); // de eigen 2 pizza's tellen niet mee; hooguit maxPerBestelling
  assert.equal(r.uitverkocht, false); assert.equal('resterend' in r, false);
  assert.deepEqual(r.menu[0].allergenen, ['Gluten']);
  const tekst = JSON.stringify(r);
  assert.ok(!tekst.includes('jan@example.nl') && !tekst.includes('0612345678') && !tekst.includes(k.sleutel));
});

test('verkeerde sleutel, onbekend nummer, ontbrekende velden en rare typen geven allemaal hetzelfde ONBEKEND', () => {
  const deps = maak();
  const k = bestel(deps);
  const onbekend = { ok: false, code: 'ONBEKEND' };
  for (const actie of ['eigenBekijken', 'eigenWijzigen', 'eigenAnnuleren']) {
    assert.deepEqual(eigen(actie, { nummer: k.nummer, sleutel: 'x'.repeat(24) }, {}, deps), onbekend, actie + ' verkeerde sleutel');
    assert.deepEqual(eigen(actie, { nummer: 'P-099', sleutel: k.sleutel }, {}, deps), onbekend, actie + ' ander nummer');
    assert.deepEqual(eigen(actie, { nummer: k.nummer, sleutel: '' }, {}, deps), onbekend);
    assert.deepEqual(eigen(actie, { nummer: k.nummer, sleutel: k.sleutel.slice(1) }, {}, deps), onbekend);
    assert.deepEqual(eigen(actie, { nummer: k.nummer, sleutel: 12345 }, {}, deps), onbekend);
    assert.deepEqual(eigen(actie, { nummer: { a: 1 }, sleutel: k.sleutel }, {}, deps), onbekend);
    assert.deepEqual(post({ actie }, deps), onbekend);
  }
  assert.equal(rij(deps, k.nummer).status, 'besteld');
});

test('bestelling zonder sleutelHash (keuken of oude rij) is nooit via een link te benaderen', () => {
  const deps = maak({ bestellingen: [{ editie: '2027-01', nummer: 'P-001', kwartier: '17:00', aantal: 1, status: 'besteld', pizzas: { margherita: 1 }, sleutelHash: '' }] });
  for (const sleutel of ['', 'x'.repeat(24), '0'.repeat(24)]) {
    assert.equal(post({ actie: 'eigenBekijken', nummer: 'P-001', sleutel }, deps).code, 'ONBEKEND');
  }
});

test('wijzigen: nieuwe pizza\'s, kwartier en dieetwens worden opgeslagen, mail met nieuwe gegevens en dezelfde link; de oude sleutel blijft werken', () => {
  const deps = maak();
  const k = bestel(deps);
  const r = eigen('eigenWijzigen', k, { pizzas: { bambini: 3 }, kwartier: '17:30', dieetwens: '' }, deps);
  assert.equal(r.ok, true); assert.equal(r.nummer, k.nummer); assert.equal(r.totaalCenten, 1950); assert.equal(r.kwartierLabel, '17:30–17:45');
  assert.equal(r.adres, 'Palmkool 31');
  const b = rij(deps, k.nummer);
  assert.deepEqual(b.pizzas, { bambini: 3 }); assert.equal(b.aantal, 3); assert.equal(b.totaalCenten, 1950); assert.equal(b.kwartier, '17:30'); assert.equal(b.dieetwens, '');
  assert.equal(b.naam, 'Jansen'); assert.equal(b.status, 'besteld');
  const mail = deps.verstuurd[deps.verstuurd.length - 1];
  assert.equal(mail.aan, 'jan@example.nl'); assert.match(mail.onderwerp, /gewijzigd/);
  assert.ok(mail.html.includes('3× Pizza bambini') && mail.html.includes('sleutel=' + k.sleutel));
  assert.equal(eigen('eigenBekijken', k, {}, deps).bestelling.aantal, 3);
});

test('wijzigen: weggelaten velden blijven zoals ze waren', () => {
  const deps = maak();
  const k = bestel(deps);
  assert.equal(eigen('eigenWijzigen', k, { kwartier: '17:45' }, deps).ok, true);
  const b = rij(deps, k.nummer);
  assert.equal(b.kwartier, '17:45'); assert.deepEqual(b.pizzas, { margherita: 2 }); assert.equal(b.dieetwens, 'notenallergie');
});

test('wijzigen: ongeldige invoer geeft veldfouten zonder naam/e-mail/telefoon-fouten; bestelling blijft ongewijzigd', () => {
  const deps = maak();
  const k = bestel(deps);
  const r = eigen('eigenWijzigen', k, { pizzas: { margherita: 9 }, kwartier: '09:00' }, deps);
  assert.equal(r.code, 'ONGELDIG');
  assert.deepEqual(Object.keys(r.fouten).sort(), ['kwartier', 'pizzas']);
  assert.deepEqual(rij(deps, k.nummer).pizzas, { margherita: 2 });
});

test('Review Focus 1: kwartier vol bij wijzigen -> VOL met vers lijstje, oude bestelling ongewijzigd en geen mail', () => {
  const deps = maak({ bestellingen: [{ editie: '2027-01', nummer: 'P-900', kwartier: '17:30', aantal: 19, status: 'besteld', pizzas: {}, sleutelHash: '' }] });
  const k = bestel(deps);
  const mails = deps.verstuurd.length;
  const r = eigen('eigenWijzigen', k, { kwartier: '17:30' }, deps);
  assert.equal(r.code, 'VOL');
  assert.deepEqual(r.kwartieren.find((x) => x.kwartier === '17:30'), { kwartier: '17:30', label: '17:30–17:45', status: 'druk', vrij: 8, drukte: 'druk' });
  const b = rij(deps, k.nummer);
  assert.equal(b.kwartier, '17:15'); assert.equal(b.aantal, 2); assert.deepEqual(b.pizzas, { margherita: 2 });
  assert.equal(deps.verstuurd.length, mails);
});

test('capaciteit telt de eigen oude bestelling niet mee: precies de grens kan, één erover niet', () => {
  const deps = maak({ edities: [editieRij({ maxPerBestelling: 16, zachteGrens: 12, hardeGrens: 20 })] });
  const k = bestel(deps, { pizzas: { margherita: 8, bambini: 4 } });
  assert.equal(eigen('eigenWijzigen', k, { pizzas: { margherita: 6, bambini: 6 } }, deps).ok, true);
  assert.equal(eigen('eigenWijzigen', k, { pizzas: { margherita: 6, bambini: 7 } }, deps).code, 'VOL');
  assert.equal(rij(deps, k.nummer).aantal, 12);
});

test('kleiner worden in hetzelfde kwartier kan ook als anderen het kwartier al boven de grens hebben gebracht', () => {
  const deps = maak({ bestellingen: [{ editie: '2027-01', nummer: 'P-900', kwartier: '17:15', aantal: 22, status: 'besteld', pizzas: {}, sleutelHash: '' }] });
  const k = bestel(deps, { kwartier: '17:30' });
  deps.opslag.werkBestellingBij('2027-01', k.nummer, { kwartier: '17:15' });
  assert.equal(eigen('eigenWijzigen', k, { pizzas: { margherita: 1 } }, deps).ok, true);
  assert.equal(rij(deps, k.nummer).aantal, 1);
  assert.equal(eigen('eigenWijzigen', k, { pizzas: { margherita: 2 } }, deps).code, 'VOL');
});

test('maximum per avond: wijzigen telt de eigen oude bestelling niet mee; boven het maximum -> UITVERKOCHT, bestelling ongewijzigd', () => {
  const deps = maak({ edities: [editieRij({ maxPizzas: 5 })] });
  const k = bestel(deps, { pizzas: { margherita: 3 } });
  post(invoer({ pizzas: { margherita: 1 }, email: 'ander@example.nl', telefoon: '0655555555', kwartier: '17:00' }), deps);
  // totaal 4 van 5; eigen 3 -> maximaal 4 eigen
  assert.equal('resterend' in eigen('eigenBekijken', k, {}, deps), false);
  assert.deepEqual(eigen('eigenWijzigen', k, { pizzas: { margherita: 5 } }, deps), { ok: false, code: 'UITVERKOCHT', uitverkocht: false });
  assert.equal(rij(deps, k.nummer).aantal, 3);
  assert.equal(eigen('eigenWijzigen', k, { pizzas: { margherita: 4 } }, deps).ok, true);
});

test('GESLOTEN na bestellenTot voor wijzigen en annuleren; bekijken kan nog, met kanWijzigen false', () => {
  const deps = maak();
  const k = bestel(deps);
  const laat = maakNepDeps({ edities: [editieRij()], menu, ingredienten, recepten, bestellingen: deps.opgeslagen, nu: new Date('2027-01-22T12:00:00Z') });
  assert.deepEqual(eigen('eigenWijzigen', k, { kwartier: '17:30' }, laat), { ok: false, code: 'GESLOTEN' });
  assert.deepEqual(eigen('eigenAnnuleren', k, {}, laat), { ok: false, code: 'GESLOTEN' });
  const r = eigen('eigenBekijken', k, {}, laat);
  assert.equal(r.ok, true); assert.equal(r.kanWijzigen, false); assert.equal(r.editie.open, false);
  assert.equal(rij(laat, k.nummer).status, 'besteld');
});

test('zonder actieve editie: GESLOTEN', () => {
  const deps = maak({ edities: [editieRij({ actief: false })] });
  assert.equal(post({ actie: 'eigenBekijken', nummer: 'P-001', sleutel: 'x'.repeat(24) }, deps).code, 'GESLOTEN');
});

test('annuleren: status geannuleerd, capaciteit en maximum komen vrij, annuleringsmail, tweede keer is gewoon ok zonder tweede mail', () => {
  const deps = maak({ edities: [editieRij({ maxPizzas: 5 })] });
  const k = bestel(deps, { pizzas: { margherita: 5 } });
  const mails = deps.verstuurd.length;
  assert.deepEqual(eigen('eigenAnnuleren', k, {}, deps), { ok: true, nummer: k.nummer });
  assert.equal(rij(deps, k.nummer).status, 'geannuleerd');
  assert.equal(deps.verstuurd.length, mails + 1);
  assert.match(deps.verstuurd[mails].onderwerp, /geannuleerd/);
  assert.ok(!/sleutel=/.test(deps.verstuurd[mails].html));
  assert.equal(post(invoer({ pizzas: { margherita: 5 }, email: 'ander@example.nl', telefoon: '0655555555' }), deps).ok, true);
  const nog = eigen('eigenAnnuleren', k, {}, deps);
  assert.equal(nog.ok, true); assert.equal(nog.alGeannuleerd, true);
  assert.equal(deps.verstuurd.length, mails + 2); // alleen de nieuwe bestelling, geen tweede annuleringsmail
  assert.equal(eigen('eigenWijzigen', k, { kwartier: '17:30' }, deps).code, 'ONBEKEND');
});

test('betaald: annuleren geeft BETAALD met contact; wijzigen mag zolang het totaal gelijk blijft', () => {
  const deps = maak();
  const k = bestel(deps);
  deps.opslag.werkBestellingBij('2027-01', k.nummer, { betaald: true });
  assert.deepEqual(eigen('eigenAnnuleren', k, {}, deps), { ok: false, code: 'BETAALD', contact: 'pizza@example.nl' });
  assert.equal(rij(deps, k.nummer).status, 'besteld');
  assert.equal(eigen('eigenWijzigen', k, { pizzas: { margherita: 3 } }, deps).code, 'BETAALD');
  assert.equal(rij(deps, k.nummer).aantal, 2);
  assert.equal(eigen('eigenWijzigen', k, { kwartier: '17:45' }, deps).ok, true);
});

test('Review Focus 2: recept gedeactiveerd na de bestelling: bekijken blijft leesbaar (naam uit receptenboek of id), wijzigen met dat recept wordt netjes geweigerd', () => {
  const deps = maak();
  const k = bestel(deps, { pizzas: { margherita: 1, bambini: 1 } });
  const nieuw = maak({
    bestellingen: deps.opgeslagen, recepten: [recepten[0], Object.assign({}, recepten[1], { actief: false })]
  });
  const r = eigen('eigenBekijken', k, {}, nieuw);
  assert.equal(r.ok, true);
  assert.deepEqual(r.bestelling.pizzas, [{ id: 'margherita', naam: 'Margherita', aantal: 1, dieet: 'vega', dieren: [], pittig: false }, { id: 'bambini', naam: 'Pizza bambini', aantal: 1, dieet: 'vega', dieren: [], pittig: false }]);
  assert.deepEqual(r.menu.map((p) => p.id), ['margherita']);
  assert.equal(eigen('eigenWijzigen', k, { dieetwens: 'x' }, nieuw).code, 'ONGELDIG');
  assert.equal(rij(nieuw, k.nummer).dieetwens, 'notenallergie');
  // helemaal weg uit het receptenboek en uit het menu: terugval op het id
  const kaal = maak({ bestellingen: deps.opgeslagen, recepten: [recepten[0]], menu: [menu[0]] });
  assert.equal(eigen('eigenBekijken', k, {}, kaal).bestelling.pizzas[1].naam, 'bambini');
  // annuleren werkt nog en de mail noemt het id
  assert.equal(eigen('eigenAnnuleren', k, {}, kaal).ok, true);
});

test('alle schrijvende eigen-acties lopen in het slot; bekijken niet', () => {
  const deps = maak();
  const k = bestel(deps);
  let slot = 0; const orig = deps.metSlot; deps.metSlot = (fn) => { slot++; return orig(fn); };
  eigen('eigenBekijken', k, {}, deps);
  assert.equal(slot, 0);
  eigen('eigenWijzigen', k, { kwartier: '17:30' }, deps);
  eigen('eigenAnnuleren', k, {}, deps);
  post({ actie: 'afmelden', sleutel: 'x'.repeat(24) }, deps);
  assert.equal(slot, 3);
});

test('rate limit: 30 eigen-acties per 10 minuten, daarna DRUK (ook voor mislukte pogingen); daarna weer vrij', () => {
  const deps = maak();
  const k = bestel(deps);
  for (let i = 0; i < 30; i++) assert.equal(eigen('eigenBekijken', { nummer: k.nummer, sleutel: 'x'.repeat(24) }, {}, deps).code, 'ONBEKEND');
  assert.deepEqual(eigen('eigenBekijken', k, {}, deps), { ok: false, code: 'DRUK' });
  assert.deepEqual(eigen('eigenAnnuleren', k, {}, deps), { ok: false, code: 'DRUK' });
  assert.deepEqual(post({ actie: 'afmelden', sleutel: 'x'.repeat(24) }, deps), { ok: false, code: 'DRUK' });
  assert.equal(rij(deps, k.nummer).status, 'besteld');
  assert.ok(deps.logregels.some((l) => l.soort === 'druk'));
  // bestellen heeft zijn eigen teller
  assert.equal(post(invoer({ email: 'ander@example.nl', telefoon: '0655555555' }), deps).ok, true);
  const later = maakNepDeps({ edities: [editieRij()], menu, bestellingen: deps.opgeslagen, nu: new Date('2027-01-10T12:11:00Z') });
  assert.equal(eigen('eigenBekijken', k, {}, later).ok, true);
});

test('afmelden: zet de Interesse-rij op niet actief; verkeerde of ontbrekende sleutel -> ONBEKEND; nog een keer afmelden blijft ok', () => {
  const deps = maak();
  post(invoer({ interesse: true }), deps);
  const afmeld = /afmelden=([A-Za-z0-9_-]+)/.exec(deps.verstuurd[0].html)[1];
  assert.deepEqual(post({ actie: 'afmelden', sleutel: 'y'.repeat(24) }, deps), { ok: false, code: 'ONBEKEND' });
  assert.deepEqual(post({ actie: 'afmelden' }, deps), { ok: false, code: 'ONBEKEND' });
  assert.equal(deps.opslag.interesse()[0].actief, true);
  assert.deepEqual(post({ actie: 'afmelden', sleutel: afmeld }, deps), { ok: true });
  assert.equal(deps.opslag.interesse()[0].actief, false);
  assert.deepEqual(post({ actie: 'afmelden', sleutel: afmeld }, deps), { ok: true });
  // de bestelsleutel is geen afmeldsleutel
  const k = { sleutel: /sleutel=([A-Za-z0-9_-]+)/.exec(deps.verstuurd[0].html)[1] };
  assert.equal(post({ actie: 'afmelden', sleutel: k.sleutel }, deps).code, 'ONBEKEND');
});

test('logregels bevatten nooit de sleutel, naam, e-mailadres, telefoon of dieetwens', () => {
  const deps = maak();
  post(invoer({ interesse: true }), deps);
  const k = { nummer: 'P-001', sleutel: /sleutel=([A-Za-z0-9_-]+)/.exec(deps.verstuurd[0].html)[1] };
  const afmeld = /afmelden=([A-Za-z0-9_-]+)/.exec(deps.verstuurd[0].html)[1];
  eigen('eigenWijzigen', k, { kwartier: '17:30', dieetwens: 'pindaallergie' }, deps);
  eigen('eigenWijzigen', k, { kwartier: '09:00' }, deps);
  eigen('eigenAnnuleren', k, {}, deps);
  post({ actie: 'afmelden', sleutel: afmeld }, deps);
  deps.mailer.stuur = () => { throw new Error('mail stuk voor jan@example.nl'); };
  eigen('eigenWijzigen', k, { kwartier: '17:30' }, deps);
  const tekst = JSON.stringify(deps.logregels);
  for (const verboden of [k.sleutel, afmeld, 'Jansen', 'jan@example.nl', '0612345678', 'pindaallergie', 'notenallergie']) assert.ok(!tekst.includes(verboden), verboden);
  assert.ok(deps.logregels.some((l) => l.soort === 'eigen'));
});

test('mailfout bij wijzigen laat de wijziging staan', () => {
  const deps = maak();
  const k = bestel(deps);
  deps.mailer.stuur = () => { throw new Error('stuk'); };
  assert.equal(eigen('eigenWijzigen', k, { kwartier: '17:30' }, deps).ok, true);
  assert.equal(rij(deps, k.nummer).kwartier, '17:30');
});

test('zonder siteUrl bevat de wijzigingsmail geen link; routeerPost_ stuurt eigen-acties naar de publieke kant', () => {
  const deps = maak();
  const k = bestel(deps);
  deps.opslag.instelling = () => '';
  eigen('eigenWijzigen', k, { kwartier: '17:30' }, deps);
  assert.ok(!/sleutel=/.test(deps.verstuurd[deps.verstuurd.length - 1].html));
  assert.equal(routeerPost_(JSON.stringify({ actie: 'eigenBekijken', nummer: k.nummer, sleutel: k.sleutel }), deps).ok, true);
});

test('een onverwachte fout geeft FOUT zonder gegevens in het antwoord of het log', () => {
  const deps = maak();
  const k = bestel(deps);
  deps.opslag.werkBestellingBij = () => { throw new Error('boem jan@example.nl'); };
  const r = eigen('eigenWijzigen', k, { kwartier: '17:30' }, deps);
  assert.equal(r.code, 'FOUT');
  assert.ok(!JSON.stringify(r).includes('jan@example.nl'));
  assert.ok(!JSON.stringify(deps.logregels).includes('jan@example.nl'));
});

test('bekijken: geeft de Tikkie-link terug (alleen https), ook voor een onbetaalde bestelling', () => {
  const deps = maak();
  const k = bestel(deps);
  assert.equal(eigen('eigenBekijken', k, {}, deps).tikkieUrl, 'https://tikkie.me/pay/geheim');
  const slecht = maak({ edities: [editieRij({ tikkieUrl: 'http://tikkie.me/pay/x' })] });
  const k2 = bestel(slecht);
  assert.equal(eigen('eigenBekijken', k2, {}, slecht).tikkieUrl, '');
});
