const test = require('node:test'); const assert = require('node:assert/strict');
const { laadApp, maakNepDeps } = require('./hulp/nepdeps.js');
const { behandelKeuken, routeerPost_ } = laadApp();

const editieRij = (extra) => Object.assign({
  editie: '2027-01', actief: true, titel: 'Pizza-avond', datum: '2027-01-23', eersteKwartier: '17:00', laatsteKwartier: '17:45',
  bestellenTot: '2027-01-21 23:59', zachteGrens: 20, hardeGrens: 30, maxPerBestelling: 8,
  tikkieUrl: 'https://tikkie.me/pay/geheim', adres: 'Palmkool 31', contactEmail: 'pizza@example.nl'
}, extra);
const menu = [
  { editie: '2027-01', id: 'margherita', naam: 'Margherita', omschrijving: 'Tomaat', prijs: '9', uitgelicht: false, actief: true, volgorde: 1 },
  { editie: '2027-01', id: 'bambini', naam: 'Pizza bambini', omschrijving: 'Klein', prijs: '6,50', uitgelicht: true, actief: true, volgorde: 2 }
];
const best = (extra) => Object.assign({
  editie: '2027-01', nummer: 'P-001', moment: '2027-01-10T12:00:00.000Z', naam: 'Jansen', email: 'jan@example.nl', telefoon: '0612345678',
  kwartier: '17:15', pizzas: { margherita: 2 }, aantal: 2, totaalCenten: 1800, dieetwens: '', betaald: false, status: 'besteld', bron: 'site', bedanktVerstuurd: false
}, extra);
const maak = (o) => maakNepDeps(Object.assign({ edities: [editieRij()], menu, bestellingen: [best()] }, o));
const sessies = new WeakMap();
const sessieVan = (deps) => { if (!sessies.has(deps)) sessies.set(deps, behandelKeuken({ actie: 'keukenInloggen', idToken: 'lokaal.lokaal.lokaal' }, deps).sessie); return sessies.get(deps); };
const doe = (actie, extra, deps) => behandelKeuken(Object.assign({ actie, sessie: sessieVan(deps) }, extra), deps);
const rijVan = (deps, nummer) => deps.opgeslagen.filter((b) => b.nummer === nummer)[0];

const bewijs = (extra) => Object.assign({ aud: 'client-nep', iss: 'https://accounts.google.com', email: 'Buur@Example.nl', email_verified: 'true', exp: String(Math.floor(new Date('2027-01-10T12:00:00Z').getTime() / 1000) + 3600), name: 'Buur' }, extra);
const login = (deps, token) => behandelKeuken({ actie: 'keukenInloggen', idToken: token || 'lokaal.lokaal.lokaal' }, deps);
const ALLE_ACTIES = [['keukenOverzicht', {}], ['keukenBetaald', { nummer: 'P-001', betaald: true }], ['keukenOven', { nummer: 'P-001' }], ['keukenOpgehaald', { nummer: 'P-001' }],
  ['keukenAnnuleer', { nummer: 'P-001' }], ['keukenToevoegen', { naam: 'Aad', kwartier: '17:00', pizzas: { margherita: 1 } }], ['keukenBedankt', {}]];

test('inloggen: lid met een goed bewijs krijgt een sessie en naam; de sessie werkt', () => {
  const deps = maak({ keukenleden: [{ email: 'buur@example.nl', naam: 'Buurman', actief: true }], bewijzen: { 't1.t.t': bewijs() } });
  const r = login(deps, 't1.t.t');
  assert.equal(r.ok, true); assert.equal(r.naam, 'Buurman'); assert.equal(typeof r.sessie, 'string');
  assert.equal(behandelKeuken({ actie: 'keukenOverzicht', sessie: r.sessie }, deps).ok, true);
  assert.deepEqual(deps.logregels.filter((l) => l.soort === 'inloggen').map((l) => l.soort + ':' + l.melding), ['inloggen:ok']);
});

test('inloggen: e-mail wordt hoofdletter- en spatie-ongevoelig vergeleken; de naam valt terug op die van Google', () => {
  const deps = maak({ keukenleden: [{ email: 'buur@example.nl', naam: '', actief: true }], bewijzen: { 't1.t.t': bewijs({ email: ' BUUR@example.nl ' }) } });
  const r = login(deps, 't1.t.t');
  assert.equal(r.ok, true); assert.equal(r.naam, 'Buur');
});

test('inloggen: geen lid, niet-actief lid, onbekend bewijs en slecht bewijs worden geweigerd; het e-mailadres staat niet in het log', () => {
  const deps = maak({ keukenleden: [{ email: 'uit@example.nl', naam: 'Uit', actief: false }], bewijzen: { 't1.t.t': bewijs(), 't2.t.t': bewijs({ email: 'uit@example.nl' }), 't3.t.t': bewijs({ aud: 'andere' }), 't4.t.t': bewijs({ exp: '5' }) } });
  assert.deepEqual(login(deps, 't1.t.t'), { ok: false, code: 'SESSIE', melding: 'Dit Google-account heeft geen toegang tot de keuken.' });
  assert.equal(login(deps, 't2.t.t').melding, 'Dit Google-account heeft geen toegang tot de keuken.');
  assert.equal(login(deps, 't3.t.t').code, 'SESSIE');
  assert.match(login(deps, 't4.t.t').melding, /verlopen/);
  assert.equal(login(deps, 'onbekend').code, 'SESSIE');
  assert.equal(login(deps, '').code, 'SESSIE');
  assert.equal(behandelKeuken({ actie: 'keukenInloggen' }, deps).code, 'SESSIE');
  const log = JSON.stringify(deps.logregels);
  assert.ok(!log.includes('example.nl') && !log.includes('uit@'));
  assert.ok(deps.logregels.some((l) => l.soort === 'inloggen' && l.melding === 'geweigerd'));
});

test('inloggen zonder OAuth-client-ID in de Sheet geeft NIET_INGESTELD', () => {
  const deps = maak({ clientId: '' });
  assert.equal(login(deps).code, 'NIET_INGESTELD');
});

test('inloggen: een idToken van de verkeerde vorm of te lang gaat niet naar Google', () => {
  const deps = maak();
  let aanroepen = 0;
  deps.haalInlogbewijs = () => { aanroepen++; return null; };
  for (const t of ['a', 'a.b', 'a.b.c.d', 'a..c', 'a b.c.d', 'a.b.c!', 'x'.repeat(4100) + '.y.z', 42, null, {}]) {
    assert.equal(behandelKeuken({ actie: 'keukenInloggen', idToken: t }, deps).code, 'SESSIE', String(t).slice(0, 10));
  }
  assert.equal(aanroepen, 0);
  login(deps, 'aaa.bbb.ccc');
  assert.equal(aanroepen, 1);
});

test('elke keukenactie zonder, met een foute, een gewijzigde of een verlopen sessie geeft SESSIE en verandert niets', () => {
  const deps = maak();
  const goed = login(deps).sessie;
  const [p, h] = goed.split('.');
  const verlopen = maak({ nu: new Date('2027-03-01T12:00:00Z') });
  for (const [actie, extra] of ALLE_ACTIES) {
    for (const sessie of [undefined, '', 'rommel', goed + 'x', p + '.' + h.slice(1) + 'A', 42, null]) {
      const r = behandelKeuken(Object.assign({ actie, sessie }, extra), deps);
      assert.equal(r.code, 'SESSIE', actie + ' ' + String(sessie)); assert.equal(r.ok, false);
    }
    assert.equal(behandelKeuken(Object.assign({ actie, sessie: goed }, extra), verlopen).code, 'SESSIE', actie + ' verlopen');
  }
  assert.equal(deps.opgeslagen.length, 1); assert.equal(rijVan(deps, 'P-001').status, 'besteld'); assert.equal(rijVan(deps, 'P-001').betaald, false);
  assert.equal(deps.verstuurd.length, 0);
  // een pin van vroeger doet niets meer
  assert.equal(behandelKeuken({ actie: 'keukenOverzicht', pin: '482159' }, deps).code, 'SESSIE');
});

test('met een goede sessie werkt elke keukenactie', () => {
  for (const [actie, extra] of ALLE_ACTIES) {
    const deps = maak();
    assert.equal(doe(actie, extra, deps).ok, true, actie);
  }
});

test('sessie van een lid dat van de lijst is gehaald of gedeactiveerd werkt direct niet meer', () => {
  const leden = [{ email: 'pizzawestvaartpark@gmail.com', naam: 'Beheer', actief: true }];
  const deps = maak({ keukenleden: leden });
  const sessie = login(deps).sessie;
  assert.equal(behandelKeuken({ actie: 'keukenOverzicht', sessie }, deps).ok, true);
  leden[0].actief = false;
  deps.leesKeukenleden = () => leden.map((l) => Object.assign({}, l));
  assert.equal(behandelKeuken({ actie: 'keukenOverzicht', sessie }, deps).code, 'SESSIE');
  deps.leesKeukenleden = () => [];
  assert.equal(behandelKeuken({ actie: 'keukenOverzicht', sessie }, deps).code, 'SESSIE');
});

test('de sessiecontrole zelf neemt geen slot en de sessie bevat geen e-mailadres', () => {
  const deps = maak();
  const sessie = login(deps).sessie;
  doe('keukenOverzicht', {}, deps); // de eerste keer wordt de Tikkie-link onthouden (wel een slot)
  let sloten = 0;
  deps.metSlot = (fn) => { sloten++; return fn(); };
  doe('keukenOverzicht', {}, deps);
  assert.equal(sloten, 0);
  assert.ok(!Buffer.from(sessie.split('.')[0], 'base64url').toString().includes('pizzawestvaartpark'));
  assert.ok(!sessie.includes('pizzawestvaartpark'));
});

test('geen actieve editie en onbekende actie', () => {
  const geen = maak({ edities: [editieRij({ actief: false })] });
  const o = doe('keukenOverzicht', {}, geen);
  assert.equal(o.ok, true); assert.equal(o.editie, null); assert.deepEqual(o.kwartieren, []); assert.deepEqual(o.nietBetaald, []);
  assert.deepEqual(o.totalen, { bestellingen: 0, pizzas: 0, ontvangenCenten: 0, openCenten: 0 });
  [['keukenBetaald', { nummer: 'P-001', betaald: true }], ['keukenOven', { nummer: 'P-001' }], ['keukenOpgehaald', { nummer: 'P-001' }], ['keukenAnnuleer', { nummer: 'P-001' }],
    ['keukenToevoegen', { naam: 'Aad', kwartier: '17:00', pizzas: { margherita: 1 } }], ['keukenBedankt', {}]]
    .forEach(([a, x]) => assert.equal(doe(a, x, geen).code, 'GEEN_EDITIE', a));
  assert.equal(doe('keukenIets', {}, maak()).code, 'ONGELDIG');
});

test('overzicht: teMaken per pizzanaam, dieetwens erin, geannuleerd telt niet mee', () => {
  const deps = maak({ bestellingen: [
    best({ nummer: 'P-001', pizzas: { margherita: 2 }, aantal: 2, totaalCenten: 1800, dieetwens: 'geen noten', betaald: true }),
    best({ nummer: 'P-002', naam: 'De Vries', kwartier: '17:15', pizzas: { margherita: 1, bambini: 2 }, aantal: 3, totaalCenten: 2200 }),
    best({ nummer: 'P-003', kwartier: '17:00', pizzas: { bambini: 4 }, aantal: 4, totaalCenten: 2600, status: 'geannuleerd' })
  ] });
  const r = doe('keukenOverzicht', {}, deps);
  assert.equal(r.ok, true); assert.equal(r.editie, '2027-01');
  assert.deepEqual(r.kwartieren.map((k) => k.kwartier), ['17:00', '17:15', '17:30', '17:45']);
  const k = r.kwartieren[1];
  assert.equal(k.label, '17:15–17:30'); assert.equal(k.bezet, 5); assert.equal(k.zacht, 20); assert.equal(k.hard, 30);
  assert.deepEqual(k.teMaken, { Margherita: 3, 'Pizza bambini': 2 });
  assert.equal(k.bestellingen.length, 2);
  const eerste = k.bestellingen[0];
  assert.equal(eerste.dieetwens, 'geen noten'); assert.equal(eerste.telefoon, '0612345678'); assert.equal(eerste.totaalTekst, '€ 18,00');
  assert.deepEqual(eerste.pizzas, [{ id: 'margherita', naam: 'Margherita', aantal: 2, extras: [] }]);
  assert.equal(r.kwartieren[0].bezet, 0); assert.deepEqual(r.kwartieren[0].teMaken, {});
  assert.equal(r.kwartieren[0].bestellingen[0].status, 'geannuleerd');
  assert.deepEqual(r.nietBetaald, [{ nummer: 'P-002', naam: 'De Vries', totaalTekst: '€ 22,00' }]);
  assert.deepEqual(r.totalen, { bestellingen: 2, pizzas: 5, ontvangenCenten: 1800, openCenten: 2200 });
  const tekst = JSON.stringify(r);
  assert.ok(!tekst.includes('geheim'));
});

test('betaald, opgehaald en annuleren geven het nieuwe overzicht', () => {
  const deps = maak();
  let r = doe('keukenBetaald', { nummer: 'P-001', betaald: true }, deps);
  assert.equal(rijVan(deps, 'P-001').betaald, true); assert.equal(r.totalen.ontvangenCenten, 1800);
  r = doe('keukenBetaald', { nummer: 'P-001', betaald: false }, deps);
  assert.equal(rijVan(deps, 'P-001').betaald, false); assert.equal(r.totalen.openCenten, 1800);
  assert.equal(doe('keukenBetaald', { nummer: 'P-001', betaald: 'ja' }, deps).code, 'ONGELDIG');
  doe('keukenOpgehaald', { nummer: 'P-001' }, deps);
  assert.equal(rijVan(deps, 'P-001').status, 'opgehaald');
  r = doe('keukenAnnuleer', { nummer: 'P-001' }, deps);
  assert.equal(rijVan(deps, 'P-001').status, 'geannuleerd'); assert.equal(r.totalen.bestellingen, 0);
  assert.equal(doe('keukenOpgehaald', { nummer: 'P-999' }, deps).code, 'ONBEKEND');
  assert.equal(doe('keukenOpgehaald', {}, deps).code, 'ONBEKEND');
});

test('oven: status gezet en één mail; dubbel drukken stuurt geen tweede', () => {
  const deps = maak();
  const r = doe('keukenOven', { nummer: 'P-001' }, deps);
  assert.equal(r.ok, true);
  assert.equal(rijVan(deps, 'P-001').status, 'in de oven');
  assert.equal(deps.verstuurd.length, 1);
  assert.equal(deps.verstuurd[0].aan, 'jan@example.nl');
  assert.match(deps.verstuurd[0].onderwerp, /oven/);
  doe('keukenOven', { nummer: 'P-001' }, deps);
  assert.equal(deps.verstuurd.length, 1);
  // een opgehaalde bestelling gaat niet terug naar de oven
  doe('keukenOpgehaald', { nummer: 'P-001' }, deps);
  doe('keukenOven', { nummer: 'P-001' }, deps);
  assert.equal(rijVan(deps, 'P-001').status, 'opgehaald'); assert.equal(deps.verstuurd.length, 1);
});

test('oven zonder e-mail of met kapotte mailer: status gezet, geen crash', () => {
  const zonder = maak({ bestellingen: [best({ email: '' })] });
  assert.equal(doe('keukenOven', { nummer: 'P-001' }, zonder).ok, true);
  assert.equal(zonder.verstuurd.length, 0);
  const stuk = maak({ mailFout: true });
  assert.equal(doe('keukenOven', { nummer: 'P-001' }, stuk).ok, true);
  assert.equal(rijVan(stuk, 'P-001').status, 'in de oven');
});

test('toevoegen zonder e-mail: opgeslagen als keuken, geen mail', () => {
  const deps = maak();
  const r = doe('keukenToevoegen', { naam: 'Buurman', kwartier: '17:30', pizzas: { margherita: 1 }, dieetwens: 'noten' }, deps);
  assert.equal(r.ok, true);
  const rij = rijVan(deps, 'P-002');
  assert.equal(rij.bron, 'keuken'); assert.equal(rij.email, ''); assert.equal(rij.telefoon, ''); assert.equal(rij.totaalCenten, 900);
  assert.equal(rij.status, 'besteld'); assert.equal(rij.betaald, false); assert.equal(rij.bedanktVerstuurd, false);
  assert.equal(deps.verstuurd.length, 0);
  assert.ok(!JSON.stringify(deps.logregels).includes('noten'));
  assert.equal(r.kwartieren[2].bestellingen[0].nummer, 'P-002');
});

test('toevoegen met e-mail stuurt een bevestiging; ongeldige invoer wordt geweigerd zonder de waarden te herhalen', () => {
  const deps = maak();
  assert.equal(doe('keukenToevoegen', { naam: 'Buur', email: 'buur@example.nl', kwartier: '17:30', pizzas: { margherita: 1 } }, deps).ok, true);
  assert.equal(deps.verstuurd.length, 1); assert.equal(deps.verstuurd[0].aan, 'buur@example.nl');
  const fout = doe('keukenToevoegen', { naam: 'Buur', email: 'kapot-adres', telefoon: '12', kwartier: '18:30', pizzas: {}, dieetwens: 'x'.repeat(201) }, deps);
  assert.equal(fout.code, 'ONGELDIG');
  assert.ok(fout.fouten.email && fout.fouten.telefoon && fout.fouten.kwartier && fout.fouten.pizzas && fout.fouten.dieetwens);
  assert.ok(!JSON.stringify(fout).includes('kapot-adres'));
  assert.equal(deps.opgeslagen.length, 2);
});

test('toevoegen: harde grens 30 ok, 31 VOL; ook na bestellenTot', () => {
  const deps = maak({ nu: new Date('2027-01-23T16:00:00Z'), bestellingen: [best({ aantal: 22, pizzas: { margherita: 22 } })] });
  const ok = doe('keukenToevoegen', { naam: 'Aad', kwartier: '17:15', pizzas: { margherita: 8 } }, deps);
  assert.equal(ok.ok, true);
  assert.equal(ok.kwartieren[1].bezet, 30);
  const vol = doe('keukenToevoegen', { naam: 'Bea', kwartier: '17:15', pizzas: { margherita: 1 } }, deps);
  assert.equal(vol.code, 'VOL');
  assert.ok(vol.kwartieren.every((k) => k.kwartier !== '17:15' || k.vrij === 0));
  assert.equal(deps.opgeslagen.length, 2);
});

test('toevoegen draait binnen het slot', () => {
  const deps = maak();
  let binnen = false; let teller = 0;
  deps.metSlot = (fn) => { binnen = true; teller++; try { return fn(); } finally { binnen = false; } };
  const voeg = deps.opslag.voegBestellingToe;
  let tijdensSchrijven = null;
  deps.opslag.voegBestellingToe = (r) => { tijdensSchrijven = binnen; voeg(r); };
  doe('keukenToevoegen', { naam: 'Aad', kwartier: '17:00', pizzas: { margherita: 1 } }, deps);
  assert.equal(tijdensSchrijven, true);
  doe('keukenOven', { nummer: 'P-001' }, deps); doe('keukenBetaald', { nummer: 'P-001', betaald: true }, deps);
  assert.equal(teller, 3); // per actie één slot; de sessiecontrole neemt er geen
});

test('bedankt: mail naar opgehaald met e-mail, vlag gezet, tweede keer 0', () => {
  const deps = maak({ bestellingen: [
    best({ nummer: 'P-001', status: 'opgehaald' }),
    best({ nummer: 'P-002', status: 'opgehaald', email: '' }),
    best({ nummer: 'P-003', status: 'besteld' }),
    best({ nummer: 'P-004', status: 'opgehaald', bedanktVerstuurd: true }),
    best({ nummer: 'P-005', status: 'geannuleerd' })
  ] });
  const r = doe('keukenBedankt', {}, deps);
  assert.equal(r.ok, true); assert.equal(r.verstuurd, 1); assert.ok(r.kwartieren);
  assert.equal(deps.verstuurd.length, 1);
  assert.equal(rijVan(deps, 'P-001').bedanktVerstuurd, true);
  assert.equal(rijVan(deps, 'P-003').bedanktVerstuurd, false);
  assert.equal(doe('keukenBedankt', {}, deps).verstuurd, 0);
  assert.equal(deps.verstuurd.length, 1);
});

test('bedankt: mislukte mail zet de vlag niet', () => {
  const deps = maak({ mailFout: true, bestellingen: [best({ status: 'opgehaald' })] });
  assert.equal(doe('keukenBedankt', {}, deps).verstuurd, 0);
  assert.equal(rijVan(deps, 'P-001').bedanktVerstuurd, false);
  const mislukt = maak({ bestellingen: [best({ status: 'opgehaald' })] });
  mislukt.mailer.stuur = () => 'mislukt';
  assert.equal(doe('keukenBedankt', {}, mislukt).verstuurd, 0);
  assert.equal(rijVan(mislukt, 'P-001').bedanktVerstuurd, false);
});

test('logregels en foutantwoorden bevatten nooit dieetwens, naam, telefoon of e-mail', () => {
  const deps = maak({ bestellingen: [best({ dieetwens: 'pindaallergie' })] });
  doe('keukenOven', { nummer: 'P-001' }, deps); doe('keukenOpgehaald', { nummer: 'P-001' }, deps); doe('keukenBedankt', {}, deps);
  doe('keukenToevoegen', { naam: 'Geheimnaam', telefoon: '0687654321', kwartier: '17:00', pizzas: { margherita: 1 }, dieetwens: 'gluten' }, deps);
  const fout = doe('keukenToevoegen', { naam: 'Geheimnaam', telefoon: '0687654321', kwartier: '17:00', pizzas: { margherita: 99 }, dieetwens: 'gluten' }, deps);
  const alles = JSON.stringify(deps.logregels) + JSON.stringify(fout);
  for (const w of ['pindaallergie', 'gluten', 'Geheimnaam', '0687654321', 'jan@example.nl', 'Jansen']) assert.ok(!alles.includes(w), w);
  const stuk = maak(); stuk.opslag.bestellingen = () => { throw new Error('boem Jansen'); };
  const f2 = doe('keukenOverzicht', {}, stuk);
  assert.equal(f2.code, 'FOUT'); assert.ok(!JSON.stringify(f2).includes('Jansen'));
  assert.ok(!JSON.stringify(stuk.logregels).includes('Jansen'));
});

test('routeerPost_: keuken-acties naar de keuken, rest naar bestellen', () => {
  const deps = maak();
  const i = routeerPost_(JSON.stringify({ actie: 'keukenInloggen', idToken: 'lokaal.lokaal.lokaal' }), deps);
  assert.equal(i.ok, true);
  const k = routeerPost_(JSON.stringify({ actie: 'keukenOverzicht', sessie: i.sessie }), deps);
  assert.equal(k.ok, true); assert.ok(k.kwartieren);
  assert.equal(routeerPost_(JSON.stringify({ actie: 'keukenOverzicht', sessie: 'x' }), deps).code, 'SESSIE');
  const b = routeerPost_(JSON.stringify({ actie: 'bestellen' }), deps);
  assert.equal(b.code, 'ONGELDIG');
  assert.equal(routeerPost_('kapot{', deps).code, 'FOUT');
});

test('teMaken telt alleen besteld; bezet en totalen alle niet-geannuleerde', () => {
  const deps = maak({ bestellingen: [
    best({ nummer: 'P-001', status: 'besteld', pizzas: { margherita: 1 }, aantal: 1 }),
    best({ nummer: 'P-002', status: 'in de oven', pizzas: { margherita: 2 }, aantal: 2 }),
    best({ nummer: 'P-003', status: 'opgehaald', pizzas: { margherita: 4 }, aantal: 4 }),
    best({ nummer: 'P-004', status: 'geannuleerd', pizzas: { margherita: 8 }, aantal: 8 })
  ] });
  const r = doe('keukenOverzicht', {}, deps);
  const k = r.kwartieren[1];
  assert.deepEqual(k.teMaken, { Margherita: 1 });
  assert.equal(k.bezet, 7);
  assert.equal(r.totalen.bestellingen, 3); assert.equal(r.totalen.pizzas, 7);
  assert.equal(k.bestellingen.length, 4);
});

test('oven-mail: wordt niet in de wachtrij gezet; een fout bij versturen laat de actie slagen', () => {
  const deps = maak();
  doe('keukenOven', { nummer: 'P-001' }, deps);
  assert.equal(deps.verstuurd[0].wachtrij, false);
  assert.equal(deps.verstuurd[0].nummer, 'P-001');
  const stuk = maak({ mailFout: true });
  const r = doe('keukenOven', { nummer: 'P-001' }, stuk);
  assert.equal(r.ok, true);
  assert.equal(rijVan(stuk, 'P-001').status, 'in de oven');
  assert.ok(stuk.logregels.some((l) => l.soort === 'fout' && /P-001/.test(l.melding)));
  assert.ok(!JSON.stringify(stuk.logregels).includes('jan@example.nl'));
});

test('bedankt: mails worden buiten het slot verstuurd, markeren en terugzetten binnen het slot', () => {
  const deps = maak({ bestellingen: [best({ nummer: 'P-001', status: 'opgehaald' }), best({ nummer: 'P-002', status: 'opgehaald', email: 'twee@example.nl' })] });
  let binnen = false; const fout = [];
  deps.metSlot = (fn) => { binnen = true; try { return fn(); } finally { binnen = false; } };
  const zet = deps.opslag.werkBestellingBij;
  deps.opslag.werkBestellingBij = (e, n, v) => { if (!binnen) fout.push('bij ' + n); return zet(e, n, v); };
  const stuur = deps.mailer.stuur;
  deps.mailer.stuur = (m) => { if (binnen) fout.push('stuur'); if (m.aan === 'twee@example.nl') throw new Error('stuk'); return stuur(m); };
  const r = doe('keukenBedankt', {}, deps);
  assert.deepEqual(fout, []);
  assert.equal(r.verstuurd, 1);
  assert.equal(rijVan(deps, 'P-001').bedanktVerstuurd, true);
  // mislukt: vlag weer terug, dus een volgende keer wordt hij opnieuw geprobeerd
  assert.equal(rijVan(deps, 'P-002').bedanktVerstuurd, false);
  deps.mailer.stuur = stuur;
  assert.equal(doe('keukenBedankt', {}, deps).verstuurd, 1);
  assert.equal(rijVan(deps, 'P-002').bedanktVerstuurd, true);
});
