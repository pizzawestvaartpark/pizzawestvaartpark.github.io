const test = require('node:test'); const assert = require('node:assert/strict');
const { laadApp, maakNepDeps } = require('./hulp/nepdeps.js');
const { behandelKeuken, routeerPost_ } = laadApp();

const editieRij = (extra) => Object.assign({
  editie: '2027-01', actief: true, titel: 'Pizza-avond', datum: '2027-01-23', eersteKwartier: '17:00', laatsteKwartier: '17:45',
  bestellenTot: '2027-01-21 23:59', zachteGrens: 20, hardeGrens: 30, maxPerBestelling: 8,
  tikkieUrl: 'https://tikkie.me/pay/geheim', adres: 'Palmkool 31', contactEmail: 'pizza@example.nl', keukenPin: '482159'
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
const doe = (actie, extra, deps) => behandelKeuken(Object.assign({ actie, pin: '482159' }, extra), deps);
const rijVan = (deps, nummer) => deps.opgeslagen.filter((b) => b.nummer === nummer)[0];

test('pin: fout -> PIN, goed -> overzicht, 5 fouten -> GEBLOKKEERD ook bij juiste pin', () => {
  const deps = maak();
  assert.equal(doe('keukenOverzicht', { pin: '9999' }, deps).code, 'PIN');
  assert.equal(doe('keukenOverzicht', { pin: '' }, deps).code, 'PIN');
  assert.equal(doe('keukenOverzicht', { pin: ' 482159 ' }, deps).ok, true);
  assert.equal(doe('keukenOverzicht', { pin: 482159 }, deps).ok, true);
  assert.equal(doe('keukenOverzicht', { pin: '1111' }, deps).code, 'PIN');
  assert.equal(doe('keukenOverzicht', { pin: '2222' }, deps).code, 'PIN');
  assert.equal(doe('keukenOverzicht', { pin: '3333' }, deps).code, 'GEBLOKKEERD');
  assert.equal(doe('keukenOverzicht', {}, deps).code, 'GEBLOKKEERD');
  const sleutel = 'keukenpin:fouten:' + deps.hash('482159');
  assert.equal(deps.cacheTtl[sleutel], 600);
  // de client kan de teller niet terugzetten
  assert.equal(doe('keukenOverzicht', { reset: true, fouten: 0, [sleutel]: 0 }, deps).code, 'GEBLOKKEERD');
  // na afloop van het venster werkt de juiste pin weer
  deps.cacheLeeg();
  assert.equal(doe('keukenOverzicht', {}, deps).ok, true);
});

test('pin: teller wordt binnen het slot gelezen en gezet, ook bij parallelle pogingen', () => {
  const deps = maak();
  let binnen = false;
  const lees = deps.cache.lees; const zet = deps.cache.zet;
  const fout = [];
  deps.cache.lees = (k) => { if (k.indexOf('keukenpin') === 0 && !binnen) fout.push('lees ' + k); return lees(k); };
  deps.cache.zet = (k, v, s) => { if (k.indexOf('keukenpin') === 0 && !binnen) fout.push('zet ' + k); return zet(k, v, s); };
  deps.metSlot = (fn) => { binnen = true; try { return fn(); } finally { binnen = false; } };
  for (let i = 0; i < 30; i++) doe('keukenOverzicht', { pin: String(100000 + i) }, deps);
  assert.deepEqual(fout, []);
  // na 5 fouten wordt er niet meer vergeleken: ook de juiste pin komt niet door
  assert.equal(doe('keukenOverzicht', {}, deps).code, 'GEBLOKKEERD');
  assert.equal(deps.logregels.filter((l) => l.soort === 'pin').length, 5);
});

test('pin: de pincode in de Sheet veranderen heft een blokkade op', () => {
  const deps = maak();
  for (let i = 0; i < 5; i++) doe('keukenOverzicht', { pin: '000000' }, deps);
  assert.equal(doe('keukenOverzicht', {}, deps).code, 'GEBLOKKEERD');
  deps.opslag.edities = () => [editieRij({ keukenPin: '777888' })];
  assert.equal(doe('keukenOverzicht', { pin: '777888' }, deps).ok, true);
  // de oude pin werkt niet meer
  assert.equal(doe('keukenOverzicht', { pin: '482159' }, deps).code, 'PIN');
});

test('pin: nooit gelogd; lege pincode in de Sheet laat niemand binnen', () => {
  const deps = maak();
  doe('keukenOverzicht', { pin: '9876' }, deps);
  assert.ok(!JSON.stringify(deps.logregels).includes('9876'));
  const leeg = maak({ edities: [editieRij({ keukenPin: '' })] });
  assert.equal(doe('keukenOverzicht', { pin: '' }, leeg).code, 'PIN');
});

test('pin: een te korte pincode in de Sheet laat niemand binnen', () => {
  const kort = maak({ edities: [editieRij({ keukenPin: '1234' })] });
  assert.equal(doe('keukenOverzicht', { pin: '1234' }, kort).code, 'PIN');
});

test('geen actieve editie en onbekende actie', () => {
  const geen = maak({ edities: [editieRij({ actief: false })] });
  assert.equal(doe('keukenOverzicht', {}, geen).ok, false);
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
  assert.deepEqual(eerste.pizzas, [{ naam: 'Margherita', aantal: 2 }]);
  assert.equal(r.kwartieren[0].bezet, 0); assert.deepEqual(r.kwartieren[0].teMaken, {});
  assert.equal(r.kwartieren[0].bestellingen[0].status, 'geannuleerd');
  assert.deepEqual(r.nietBetaald, [{ nummer: 'P-002', naam: 'De Vries', totaalTekst: '€ 22,00' }]);
  assert.deepEqual(r.totalen, { bestellingen: 2, pizzas: 5, ontvangenCenten: 1800, openCenten: 2200 });
  const tekst = JSON.stringify(r);
  assert.ok(!tekst.includes('482159') && !tekst.includes('geheim'));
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
  assert.equal(teller, 6); // per actie: pincontrole + actie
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
  const k = routeerPost_(JSON.stringify({ actie: 'keukenOverzicht', pin: '482159' }), deps);
  assert.equal(k.ok, true); assert.ok(k.kwartieren);
  assert.equal(routeerPost_(JSON.stringify({ actie: 'keukenOverzicht', pin: 'x' }), deps).code, 'PIN');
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
