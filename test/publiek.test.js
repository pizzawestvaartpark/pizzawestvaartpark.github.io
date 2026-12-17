const test = require('node:test'); const assert = require('node:assert/strict');
const { laadApp, maakNepDeps } = require('./hulp/nepdeps.js');
const { behandelGet, behandelPost } = laadApp();

const editieRij = (extra) => Object.assign({
  editie: '2027-01', actief: true, titel: 'Pizza-avond', datum: '2027-01-23', eersteKwartier: '17:00', laatsteKwartier: '17:45',
  bestellenTot: '2027-01-21 23:59', zachteGrens: 20, hardeGrens: 30, maxPerBestelling: 8,
  tikkieUrl: 'https://tikkie.me/pay/geheim', adres: 'Palmkool 31', contactEmail: 'pizza@example.nl', keukenPin: '482159'
}, extra);
const menu = [
  { editie: '2027-01', id: 'margherita', naam: 'Margherita', omschrijving: 'Tomaat', prijs: '9', uitgelicht: false, actief: true, volgorde: 1 },
  { editie: '2027-01', id: 'bambini', naam: 'Pizza bambini', omschrijving: 'Klein', prijs: '6,50', uitgelicht: true, actief: true, volgorde: 2 }
];
const maak = (o) => maakNepDeps(Object.assign({ edities: [editieRij()], menu }, o));
const invoer = (extra) => Object.assign({
  actie: 'bestellen', naam: 'Jansen', email: 'jan@example.nl', telefoon: '06 12345678', kwartier: '17:15',
  pizzas: { margherita: 2 }, dieetwens: ''
}, extra);
const post = (i, deps) => behandelPost(JSON.stringify(i), deps);

test('config zonder actieve editie', () => {
  const deps = maak({ edities: [editieRij({ actief: false })] });
  assert.deepEqual(behandelGet({ actie: 'config' }, deps), { ok: true, editie: null });
});

test('config: twee actief -> eerste plus logregel', () => {
  const deps = maak({ edities: [editieRij(), editieRij({ editie: '2027-02' })] });
  const r = behandelGet({ actie: 'config' }, deps);
  assert.equal(r.editie.editie, '2027-01');
  assert.ok(deps.logregels.some((l) => l.soort === 'instelling'));
});

test('config toont adres, menu en vrije kwartieren, nooit pin of Tikkie-link', () => {
  const deps = maak({ bestellingen: [{ editie: '2027-01', nummer: 'P-001', kwartier: '17:00', aantal: 5, status: 'besteld' }] });
  const r = behandelGet({ actie: 'config' }, deps);
  assert.equal(r.ok, true);
  assert.equal(r.editie.adres, 'Palmkool 31');
  assert.equal(r.editie.open, true);
  assert.equal(r.editie.maxPerBestelling, 8);
  assert.equal(r.editie.bestellenTot, '2027-01-21T22:59:00.000Z');
  assert.deepEqual(r.menu.map((p) => [p.id, p.prijsCenten]), [['margherita', 900], ['bambini', 650]]);
  assert.deepEqual(r.kwartieren[0], { kwartier: '17:00', label: '17:00–17:15', vrij: 15 });
  assert.equal(r.kwartieren.length, 4);
  const tekst = JSON.stringify(r);
  assert.ok(!tekst.includes('482159') && !tekst.includes('geheim') && !tekst.includes('keukenPin') && !tekst.includes('tikkieUrl'));
});

test('config: gesloten na bestellenTot; ongeldige prijs geeft instellingslog, geen crash', () => {
  const deps = maak({ nu: new Date('2027-01-22T12:00:00Z'), menu: menu.concat([{ editie: '2027-01', id: 'x', naam: 'X', prijs: 'abc', actief: true, volgorde: 3 }]) });
  const r = behandelGet({ actie: 'config' }, deps);
  assert.equal(r.editie.open, false);
  assert.equal(r.menu.length, 2);
  assert.ok(deps.logregels.some((l) => l.soort === 'instelling' && /"x"/.test(l.melding)));
});

test('config: onbekende actie en kapotte opslag', () => {
  assert.equal(behandelGet({ actie: 'wat' }, maak()).ok, false);
  const deps = maak(); deps.opslag.edities = () => { throw new Error('boem'); };
  const r = behandelGet({ actie: 'config' }, deps);
  assert.equal(r.ok, false); assert.equal(r.code, 'FOUT');
});

test('geslaagde bestelling: rij, mail en antwoord met adres', () => {
  const deps = maak();
  const r = post(invoer({ dieetwens: 'glutenvrij' }), deps);
  assert.deepEqual(r, {
    ok: true, nummer: 'P-001', totaalCenten: 1800, totaalTekst: '€ 18,00', kwartierLabel: '17:15–17:30',
    adres: 'Palmkool 31', tikkieUrl: 'https://tikkie.me/pay/geheim'
  });
  assert.equal(deps.opgeslagen.length, 1);
  const rij = deps.opgeslagen[0];
  assert.equal(rij.editie, '2027-01'); assert.equal(rij.nummer, 'P-001'); assert.equal(rij.bron, 'site');
  assert.equal(rij.status, 'besteld'); assert.equal(rij.betaald, false); assert.equal(rij.bedanktVerstuurd, false);
  assert.equal(rij.telefoon, '0612345678'); assert.equal(rij.aantal, 2); assert.equal(rij.totaalCenten, 1800);
  assert.equal(rij.dieetwens, 'glutenvrij'); assert.deepEqual(rij.pizzas, { margherita: 2 });
  assert.equal(deps.verstuurd.length, 1);
  assert.equal(deps.verstuurd[0].aan, 'jan@example.nl');
  assert.equal(deps.verstuurd[0].onderwerp, 'Je pizzabestelling P-001');
  assert.match(deps.verstuurd[0].html, /Palmkool 31/);
});

test('mail bevat geen dieetwens-tekst maar wel "Dieetwens doorgegeven: ja"', () => {
  const deps = maak();
  post(invoer({ dieetwens: 'notenallergie' }), deps);
  assert.ok(!deps.verstuurd[0].html.includes('notenallergie'));
  assert.match(deps.verstuurd[0].html, /Dieetwens doorgegeven: ja/);
});

test('bestelnummers lopen op', () => {
  const deps = maak();
  assert.equal(post(invoer(), deps).nummer, 'P-001');
  assert.equal(post(invoer({ kwartier: '17:30' }), deps).nummer, 'P-002');
});

test('GESLOTEN na bestellenTot en zonder actieve editie', () => {
  assert.deepEqual(post(invoer(), maak({ nu: new Date('2027-01-22T00:00:00Z') })), { ok: false, code: 'GESLOTEN' });
  const deps = maak({ edities: [editieRij({ actief: false })] });
  assert.equal(post(invoer(), deps).code, 'GESLOTEN');
  assert.equal(deps.opgeslagen.length, 0);
});

test('ONGELDIG geeft veldfouten zonder iets op te slaan', () => {
  const deps = maak();
  const r = post(invoer({ naam: '' }), deps);
  assert.equal(r.ok, false); assert.equal(r.code, 'ONGELDIG'); assert.ok(r.fouten.naam);
  assert.equal(deps.opgeslagen.length, 0); assert.equal(deps.verstuurd.length, 0);
});

test('VOL als bezet 19 en bestelling van 2, met vers lijstje', () => {
  const deps = maak({ bestellingen: [{ editie: '2027-01', nummer: 'P-001', kwartier: '17:15', aantal: 19, status: 'besteld' }] });
  const r = post(invoer(), deps);
  assert.equal(r.ok, false); assert.equal(r.code, 'VOL');
  assert.deepEqual(r.kwartieren.find((k) => k.kwartier === '17:15'), { kwartier: '17:15', label: '17:15–17:30', vrij: 1 });
  assert.equal(deps.opgeslagen.length, 1);
});

test('twee keer 10 in een leeg kwartier mag, de derde is VOL', () => {
  const deps = maak({ edities: [editieRij({ maxPerBestelling: 10 })] });
  const tien = { margherita: 5, bambini: 5 };
  assert.equal(post(invoer({ pizzas: tien }), deps).ok, true);
  assert.equal(post(invoer({ pizzas: tien }), deps).ok, true);
  const derde = post(invoer({ pizzas: { margherita: 1 }, email: 'derde@example.nl', telefoon: '0644444444' }), deps);
  assert.equal(derde.code, 'VOL');
  assert.equal(derde.kwartieren.find((k) => k.kwartier === '17:15').vrij, 0);
});

test('ongeldige JSON, onbekende actie en onverwachte fout geven FOUT zonder persoonsgegevens in het log', () => {
  const deps = maak();
  const a = behandelPost('{kapot jan@example.nl', deps);
  assert.equal(a.ok, false); assert.equal(a.code, 'FOUT');
  assert.equal(behandelPost(JSON.stringify({ actie: 'iets' }), deps).ok, false);
  deps.opslag.voegBestellingToe = () => { throw new Error('quota voor jan@example.nl'); };
  const r = post(invoer({ dieetwens: 'notenallergie' }), deps);
  assert.equal(r.code, 'FOUT'); assert.equal(r.contact, 'pizza@example.nl');
  assert.ok(deps.logregels.some((l) => l.soort === 'fout'));
});

test('mailfout laat de bestelling niet mislukken', () => {
  const deps = maak({ mailFout: true });
  const r = post(invoer(), deps);
  assert.equal(r.ok, true); assert.equal(deps.opgeslagen.length, 1);
});

test('naam met HTML wordt in de mail geëscaped', () => {
  const deps = maak();
  post(invoer({ naam: '<b>Jan</b>' }), deps);
  assert.ok(!deps.verstuurd[0].html.includes('<b>Jan'));
  assert.match(deps.verstuurd[0].html, /&lt;b&gt;Jan&lt;\/b&gt;/);
});

test('logregels bevatten nooit e-mail, telefoon, naam of dieetwens', () => {
  const deps = maak({ bestellingen: [{ editie: '2027-01', nummer: 'P-001', kwartier: '17:15', aantal: 20, status: 'besteld' }] });
  const geheim = { naam: 'Geheimnaam', email: 'geheim@example.nl', telefoon: '0687654321', dieetwens: 'pindageheim' };
  post(invoer(geheim), deps); // VOL
  post(invoer(Object.assign({}, geheim, { kwartier: '17:30' })), deps); // ok
  post(invoer(Object.assign({}, geheim, { email: 'x' })), deps); // ongeldig
  deps.opslag.voegBestellingToe = () => { throw new Error('Geheimnaam geheim@example.nl'); };
  post(invoer(Object.assign({}, geheim, { kwartier: '17:45' })), deps);
  const log = JSON.stringify(deps.logregels);
  for (const s of ['Geheimnaam', 'geheim@example.nl', '0687654321', 'pindageheim']) assert.ok(!log.includes(s), s);
  assert.ok(deps.logregels.length >= 2);
});

test('een kapotte log() laat een geslaagde bestelling niet mislukken; mail gaat uit', () => {
  const deps = maak();
  deps.opslag.log = () => { throw new Error('Log vol'); };
  const r = post(invoer(), deps);
  assert.equal(r.ok, true); assert.equal(r.nummer, 'P-001');
  assert.equal(deps.verstuurd.length, 1);
});

test('een kapotte log() maakt VOL geen FOUT', () => {
  const deps = maak({ bestellingen: [{ editie: '2027-01', nummer: 'P-001', kwartier: '17:15', aantal: 20, status: 'besteld' }] });
  deps.opslag.log = () => { throw new Error('Log vol'); };
  assert.equal(post(invoer(), deps).code, 'VOL');
});

test('bestelantwoord geeft alleen een https-Tikkie-link terug', () => {
  const deps = maak({ edities: [editieRij({ tikkieUrl: 'javascript:alert(1)' })] });
  const r = post(invoer(), deps);
  assert.equal(r.ok, true);
  assert.equal(r.tikkieUrl, '');
});

const bestAl = (nummer, extra) => Object.assign({
  editie: '2027-01', nummer, moment: '2027-01-10T12:00:00.000Z', naam: 'Oud', email: 'oud@example.nl', telefoon: '0699999999',
  kwartier: '17:00', pizzas: { margherita: 1 }, aantal: 1, totaalCenten: 900, dieetwens: '', betaald: false, status: 'besteld', bron: 'site', bedanktVerstuurd: false
}, extra);

test('DRUK: na 15 bestellingen in 10 minuten wordt de volgende geweigerd, nergens opgeslagen', () => {
  const deps = maak();
  for (let i = 0; i < 15; i++) {
    const r = post(invoer({ naam: 'Buur ' + i, email: 'b' + i + '@example.nl', telefoon: '06' + String(10000000 + i), pizzas: { margherita: 1 }, kwartier: ['17:00', '17:15', '17:30', '17:45'][i % 4] }), deps);
    assert.equal(r.ok, true, 'bestelling ' + i);
  }
  const r = post(invoer({ naam: 'Nr 16', email: 'zestien@example.nl', telefoon: '0655555555' }), deps);
  assert.deepEqual(r, { ok: false, code: 'DRUK' });
  assert.equal(deps.opgeslagen.length, 15);
  // na 10 minuten mag het weer
  deps.nu = () => new Date('2027-01-10T12:10:01Z');
  assert.equal(post(invoer({ naam: 'Nr 16', email: 'zestien@example.nl', telefoon: '0655555555' }), deps).ok, true);
});

test('DRUK: geweigerde bestellingen tellen niet mee', () => {
  const deps = maak();
  for (let i = 0; i < 20; i++) post(invoer({ naam: '' }), deps);
  assert.equal(post(invoer(), deps).ok, true);
});

test('DUBBEL: maximaal twee bestellingen per telefoon en per e-mail, geannuleerde tellen niet', () => {
  const deps = maak({ bestellingen: [bestAl('P-001', { telefoon: '0612345678', email: 'a@example.nl' }), bestAl('P-002', { telefoon: '0611111111', email: 'JAN@example.nl' }), bestAl('P-003', { telefoon: '0611111111', email: 'x@example.nl', status: 'geannuleerd' })] });
  // telefoon 0612345678 komt één keer voor: mag
  assert.equal(post(invoer({ email: 'nieuw@example.nl' }), deps).ok, true);
  // nu twee keer: derde geweigerd
  const r = post(invoer({ email: 'weer@example.nl' }), deps);
  assert.equal(r.code, 'DUBBEL'); assert.equal(r.ok, false); assert.equal(r.contact, 'pizza@example.nl');
  assert.equal(deps.opgeslagen.length, 4);
  // e-mail (hoofdletterongevoelig): één bestaand + één nieuw mag, daarna niet meer
  assert.equal(post(invoer({ email: 'jan@example.nl', telefoon: '0622222222' }), deps).ok, true);
  assert.equal(post(invoer({ email: 'Jan@Example.nl', telefoon: '0633333333' }), deps).code, 'DUBBEL');
  // geannuleerde bestellingen tellen niet mee: twee annuleren maakt ruimte
  deps.opgeslagen.forEach((b) => { if (b.telefoon === '0612345678') b.status = 'geannuleerd'; });
  assert.equal(post(invoer({ email: 'weer@example.nl' }), deps).ok, true);
});

test('DRUK en DUBBEL worden binnen het slot gecontroleerd, vóór het opslaan', () => {
  const deps = maak({ bestellingen: [bestAl('P-001', { telefoon: '0612345678' }), bestAl('P-002', { telefoon: '0612345678' })] });
  let binnen = false; const fout = [];
  deps.metSlot = (fn) => { binnen = true; try { return fn(); } finally { binnen = false; } };
  const lees = deps.cache.lees;
  deps.cache.lees = (k) => { if (!binnen) fout.push(k); return lees(k); };
  assert.equal(post(invoer(), deps).code, 'DUBBEL');
  assert.deepEqual(fout.filter((k) => k.indexOf('log:') !== 0), []);
});
