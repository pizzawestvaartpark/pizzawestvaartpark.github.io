const test = require('node:test'); const assert = require('node:assert/strict');
const { laadApp, maakNepDeps } = require('./hulp/nepdeps.js');
const { routeerPost_ } = laadApp();

const editieRij = { editie: '2027-01', actief: true, titel: 'Pizza-avond', datum: '2027-01-23', eersteKwartier: '17:00', laatsteKwartier: '17:45',
  bestellenTot: '2027-01-21 23:59', zachteGrens: 20, hardeGrens: 30, maxPerBestelling: 8, tikkieUrl: 'https://tikkie.me/x', adres: 'Palmkool 31', contactEmail: 'p@example.nl' };
const menu = [{ editie: '2027-01', id: 'margherita', naam: 'Margherita', prijs: '9', actief: true, volgorde: 1 }];
const best = (extra) => Object.assign({ editie: '2027-01', nummer: 'P-001', naam: 'Jansen', email: 'jan@example.nl', telefoon: '0612345678', kwartier: '17:15',
  pizzas: { margherita: 2 }, aantal: 2, totaalCenten: 1800, dieetwens: '', betaald: false, status: 'besteld', bron: 'site' }, extra);
const maak = (bestellingen) => maakNepDeps({ edities: [editieRij], menu, bestellingen });
function doe(deps, actie, extra) {
  if (!deps.sessie) deps.sessie = routeerPost_(JSON.stringify({ actie: 'keukenInloggen', idToken: 'lokaal.lokaal.lokaal' }), deps).sessie;
  return routeerPost_(JSON.stringify(Object.assign({ actie, sessie: deps.sessie }, extra)), deps);
}
const toevoegen = (deps) => doe(deps, 'keukenToevoegen', { naam: 'Aad', kwartier: '17:00', pizzas: { margherita: 1 } });

test('stap terug: opgehaald -> klaar -> in de oven -> besteld, en geannuleerd -> besteld; zonder mail', () => {
  const deps = maak([best({ status: 'opgehaald' }), best({ nummer: 'P-002', status: 'geannuleerd' })]);
  for (const verwacht of ['klaar', 'in de oven', 'besteld', 'besteld']) {
    assert.equal(doe(deps, 'keukenTerug', { nummer: 'P-001' }).ok, true);
    assert.equal(deps.opgeslagen[0].status, verwacht);
  }
  doe(deps, 'keukenTerug', { nummer: 'P-002' });
  assert.equal(deps.opgeslagen[1].status, 'besteld');
  assert.equal(deps.verstuurd.length, 0);
});

test('verwijderen kan in elke status, zonder mail, en capaciteit, cijfers en inkooplijst kloppen', () => {
  for (const status of ['besteld', 'in de oven', 'klaar', 'opgehaald', 'geannuleerd']) {
    const deps = maak([best({ status, betaald: true }), best({ nummer: 'P-002' })]);
    const r = doe(deps, 'keukenVerwijder', { nummer: 'P-001' });
    assert.equal(r.ok, true, status);
    assert.deepEqual(deps.opgeslagen.map((b) => b.nummer), ['P-002']);
    assert.equal(r.totalen.pizzas, 2);
    assert.equal(r.kwartieren.find((k) => k.kwartier === '17:15').bezet, 2);
    assert.equal(doe(deps, 'keukenDashboard').omzetCenten, 1800);
    assert.equal(deps.verstuurd.length, 0);
    assert.ok(!JSON.stringify(deps.logregels).includes('Jansen'));
  }
});

test('een verwijderd bestelnummer wordt nooit hergebruikt, ook niet het hoogste of het enige', () => {
  const deps = maak([best(), best({ nummer: 'P-002' })]);
  doe(deps, 'keukenVerwijder', { nummer: 'P-002' });
  toevoegen(deps);
  assert.deepEqual(deps.opgeslagen.map((b) => b.nummer), ['P-001', 'P-003']);
  doe(deps, 'keukenVerwijder', { nummer: 'P-003' });
  doe(deps, 'keukenVerwijder', { nummer: 'P-001' });
  const r = routeerPost_(JSON.stringify({ actie: 'bestellen', naam: 'Buur', email: 'b@example.nl', telefoon: '0611111111', kwartier: '17:00', pizzas: { margherita: 1 } }), deps);
  assert.equal(r.nummer, 'P-004');
});

test('verwijderen: onbekend nummer en zonder sessie doen niets', () => {
  const deps = maak([best()]);
  assert.equal(doe(deps, 'keukenVerwijder', { nummer: 'P-999' }).code, 'ONBEKEND');
  assert.equal(routeerPost_(JSON.stringify({ actie: 'keukenVerwijder', nummer: 'P-001' }), deps).code, 'SESSIE');
  assert.equal(deps.opgeslagen.length, 1);
});
