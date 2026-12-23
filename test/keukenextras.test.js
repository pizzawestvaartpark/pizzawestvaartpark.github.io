const test = require('node:test'); const assert = require('node:assert/strict');
const { laadApp, maakNepDeps } = require('./hulp/nepdeps.js');
const app = laadApp();
const { routeerPost_, behandelGet, sjabloonAnnulering, sjabloonBedankt } = app;

const editieRij = (extra) => Object.assign({
  editie: '2027-01', actief: true, titel: 'Pizza-avond', datum: '2027-01-23', eersteKwartier: '17:00', laatsteKwartier: '17:45',
  bestellenTot: '2027-01-21 23:59', zachteGrens: 20, hardeGrens: 30, maxPerBestelling: 8,
  tikkieUrl: 'https://tikkie.me/pay/x', adres: 'Palmkool 31', contactEmail: 'pizza@example.nl'
}, extra);
const menu = [{ editie: '2027-01', id: 'margherita', naam: 'Margherita', omschrijving: '', prijs: '9', uitgelicht: false, actief: true, volgorde: 1 }];
const best = (extra) => Object.assign({
  editie: '2027-01', nummer: 'P-001', moment: '2027-01-10T12:00:00.000Z', naam: 'Jansen', email: 'jan@example.nl', telefoon: '0612345678',
  kwartier: '17:15', pizzas: { margherita: 2 }, aantal: 2, totaalCenten: 1800, dieetwens: '', betaald: false, status: 'besteld', bron: 'site', bedanktVerstuurd: false
}, extra);
const maak = (o) => maakNepDeps(Object.assign({ edities: [editieRij()], menu, bestellingen: [best()] }, o));
function doe(deps, actie, extra) {
  if (!deps.sessie) deps.sessie = routeerPost_(JSON.stringify({ actie: 'keukenInloggen', idToken: 'lokaal.lokaal.lokaal' }), deps).sessie;
  return routeerPost_(JSON.stringify(Object.assign({ actie, sessie: deps.sessie }, extra)), deps);
}
const bestellingenVan = (r) => [].concat(...r.kwartieren.map((k) => k.bestellingen));

/* klaar om op te halen */
test('klaar: van in de oven naar klaar, zonder mail, daarna opgehaald', () => {
  const deps = maak({ bestellingen: [best({ status: 'in de oven' })] });
  const r = doe(deps, 'keukenKlaar', { nummer: 'P-001' });
  assert.equal(r.ok, true);
  assert.equal(deps.opgeslagen[0].status, 'klaar');
  assert.equal(deps.verstuurd.length, 0);
  assert.equal(doe(deps, 'keukenOpgehaald', { nummer: 'P-001' }).ok, true);
  assert.equal(deps.opgeslagen[0].status, 'opgehaald');
});

test('klaar: alleen vanuit de oven; besteld, opgehaald en geannuleerd blijven zoals ze zijn', () => {
  for (const status of ['besteld', 'opgehaald', 'geannuleerd']) {
    const deps = maak({ bestellingen: [best({ status })] });
    assert.equal(doe(deps, 'keukenKlaar', { nummer: 'P-001' }).ok, true);
    assert.equal(deps.opgeslagen[0].status, status);
  }
});

test('klaar: een klare bestelling telt niet in te maken, kan niet nog eens de oven in en kan geannuleerd worden', () => {
  const deps = maak({ bestellingen: [best({ status: 'klaar' })] });
  const r = doe(deps, 'keukenOven', { nummer: 'P-001' });
  assert.equal(deps.opgeslagen[0].status, 'klaar');
  assert.equal(deps.verstuurd.length, 0);
  assert.deepEqual(r.kwartieren.find((k) => k.kwartier === '17:15').teMaken, {});
  doe(deps, 'keukenAnnuleer', { nummer: 'P-001' });
  assert.equal(deps.opgeslagen[0].status, 'geannuleerd');
});

test('overzicht: whatsappKlaar met tekst, nummer en adres; null zonder 06-nummer', () => {
  const deps = maak({ bestellingen: [best(), best({ nummer: 'P-002', telefoon: '' })] });
  const [a, b] = bestellingenVan(doe(deps, 'keukenOverzicht'));
  assert.match(a.whatsappKlaar, /^https:\/\/wa\.me\/31612345678\?text=/);
  const tekst = decodeURIComponent(a.whatsappKlaar.split('text=')[1]);
  assert.match(tekst, /Jansen/); assert.match(tekst, /P-001/); assert.match(tekst, /klaar/); assert.match(tekst, /Palmkool 31/);
  assert.equal(b.whatsappKlaar, null);
});

/* betalingen */
test('betaaldMeerdere zet alleen de genoemde open bestellingen op betaald', () => {
  const deps = maak({ bestellingen: [best(), best({ nummer: 'P-002' }), best({ nummer: 'P-003', status: 'geannuleerd' }), best({ nummer: 'P-004', betaald: true })] });
  const r = doe(deps, 'keukenBetaaldMeerdere', { nummers: ['P-001', 'P-001', 'P-003', 'P-004', 'P-099'] });
  assert.equal(r.ok, true); assert.equal(r.gezet, 1);
  assert.deepEqual(deps.opgeslagen.map((b) => !!b.betaald), [true, false, false, true]);
});

test('betaaldMeerdere weigert onzin, en zonder sessie', () => {
  const deps = maak();
  for (const nummers of [undefined, 'P-001', [], [1], ['Jan Jansen'], new Array(501).fill('P-001')]) {
    assert.equal(doe(deps, 'keukenBetaaldMeerdere', { nummers }).code, 'ONGELDIG');
  }
  assert.equal(routeerPost_(JSON.stringify({ actie: 'keukenBetaaldMeerdere', nummers: ['P-001'] }), deps).code, 'SESSIE');
  assert.equal(deps.opgeslagen[0].betaald, false);
});

/* herinnering voor de avond */
const drie = () => [best(), best({ nummer: 'P-002', email: 'b@example.nl', betaald: true, kwartier: '17:30' }),
  best({ nummer: 'P-003', email: '' }), best({ nummer: 'P-004', status: 'geannuleerd' })];

test('avondherinnering: zonder versturen:true alleen de aantallen, er gaat niets uit', () => {
  const deps = maak({ bestellingen: drie() });
  const r = doe(deps, 'keukenAvondherinnering');
  assert.deepEqual([r.ok, r.aantal, r.zonderEmail, r.alVerstuurd], [true, 2, 1, 0]);
  assert.equal(doe(deps, 'keukenAvondherinnering', { versturen: 'ja' }).aantal, 2);
  assert.equal(deps.verstuurd.length, 0);
});

test('avondherinnering: tijd, adres, nummer en betaalstand; hooguit een keer per bestelling, ook voor wie later bestelt', () => {
  const deps = maak({ bestellingen: drie() });
  const r = doe(deps, 'keukenAvondherinnering', { versturen: true });
  assert.deepEqual([r.ok, r.verstuurd, r.mislukt], [true, 2, 0]);
  const [a, b] = deps.verstuurd;
  assert.equal(a.aan, 'jan@example.nl');
  for (const stuk of ['P-001', '17:15–17:30', 'Palmkool 31', '€ 18,00', 'tikkie.me']) assert.ok(a.html.includes(stuk), stuk);
  assert.ok(b.html.includes('al betaald') && !b.html.includes('tikkie.me'));
  assert.equal(doe(deps, 'keukenAvondherinnering', { versturen: true }).verstuurd, 0);
  assert.deepEqual(doe(deps, 'keukenAvondherinnering'), { ok: true, aantal: 0, zonderEmail: 1, alVerstuurd: 2 });
  deps.opgeslagen.push(best({ nummer: 'P-005' }));
  assert.equal(doe(deps, 'keukenAvondherinnering', { versturen: true }).verstuurd, 1);
  assert.equal(deps.verstuurd.length, 3);
  assert.equal(deps.tabellen.Instellingen.filter((x) => x.sleutel === 'avondherinnering.2027-01').length, 1);
  assert.ok(!JSON.stringify(deps.logregels).includes('example.nl'));
});

test('avondherinnering: een mislukte mail wordt niet als verstuurd onthouden', () => {
  const deps = maak({ mailFout: true });
  assert.deepEqual([doe(deps, 'keukenAvondherinnering', { versturen: true }).mislukt, doe(deps, 'keukenAvondherinnering').aantal], [1, 1]);
});

test('avondherinnering: in de oven of opgehaald krijgt niets; aangepaste tekst wordt gebruikt; nooit de dieetwens', () => {
  const deps = maak({ bestellingen: [best({ status: 'in de oven' }), best({ nummer: 'P-002', status: 'opgehaald' }), best({ nummer: 'P-003', dieetwens: 'geheimdieet' })],
    instellingen: { 'mail.avond.tekst': 'Tot snel {naam}!', 'mail.avond.onderwerp': 'Morgen {nummer}' } });
  assert.equal(doe(deps, 'keukenAvondherinnering', { versturen: true }).verstuurd, 1);
  assert.equal(deps.verstuurd[0].onderwerp, 'Morgen P-003');
  assert.ok(deps.verstuurd[0].html.includes('Tot snel Jansen!') && !deps.verstuurd[0].html.includes('geheimdieet'));
});

test('avondherinnering staat bij de aanpasbare mails, met voorbeeld', () => {
  const deps = maak();
  assert.ok(doe(deps, 'beheerLees').mailteksten.some((m) => m.soort === 'avond'));
  const v = doe(deps, 'beheerMailtekstVoorbeeld', { soort: 'avond', onderwerp: '', tekst: '' });
  assert.ok(v.ok && v.html.includes('P-012') && v.html.includes('Palmkool 31'));
});

/* contactadres leeg: standaardtekst zonder losse dubbele punt */
test('standaardteksten zonder contactadres lopen netjes af', () => {
  const e = editieRij({ contactEmail: '' });
  assert.match(sjabloonAnnulering(best(), e).html, /Bestel gerust opnieuw\.<\/p>/);
  assert.match(sjabloonBedankt(best(), e).html, /Mail ons gerust\.<\/p>|opmerkingen\?[^<]*\.<\/p>/);
  assert.doesNotMatch(sjabloonAnnulering(best(), e).html + sjabloonBedankt(best(), e).html, /: \./);
});

/* drukte */
test('config: rustig of druk per kwartier, vol blijft vol, en nooit meer ruimte dan een bestelling groot kan zijn', () => {
  const deps = maak({ bestellingen: [best({ aantal: 9, kwartier: '17:15' }), best({ nummer: 'P-002', aantal: 10, kwartier: '17:30' }), best({ nummer: 'P-003', aantal: 20, kwartier: '17:45' })] });
  const k = behandelGet({ actie: 'config' }, deps).kwartieren;
  assert.deepEqual(k.map((x) => x.drukte), ['rustig', 'rustig', 'druk', 'druk']);
  assert.deepEqual(k.map((x) => x.vrij), [8, 8, 8, 0]);
  assert.deepEqual(Object.keys(k[0]).sort(), ['drukte', 'kwartier', 'label', 'vrij']);
});
