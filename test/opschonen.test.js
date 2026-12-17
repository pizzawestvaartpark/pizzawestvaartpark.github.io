const test = require('node:test'); const assert = require('node:assert/strict');
const { laadApp, maakNepDeps } = require('./hulp/nepdeps.js');
const { opschonenMet_ } = laadApp();

const ed = (editie, datum) => ({ editie, actief: false, titel: 't', datum, eersteKwartier: '17:00', laatsteKwartier: '17:45', bestellenTot: '2027-01-21 23:59' });
const b = (editie, nummer) => ({ editie, nummer, kwartier: '17:00', aantal: 1, status: 'besteld' });
const maak = (nu) => maakNepDeps({
  nu: new Date(nu),
  edities: [ed('oud', '2027-01-23'), ed('nieuw', '2027-03-20')],
  bestellingen: [b('oud', 'P-001'), b('oud', 'P-002'), b('nieuw', 'P-001')],
  mailwachtrij: [{ moment: '2027-01-01T10:00:00.000Z', aan: 'a' }, { moment: '2027-02-20T10:00:00.000Z', aan: 'b' }, { moment: 'onleesbaar', aan: 'c' }]
});

test('dag 32 na de editiedatum: bestellingen en oude mailwachtrij weg', () => {
  const deps = maak('2027-02-24T12:00:00Z'); // 2027-01-23 + 32 dagen
  const r = opschonenMet_(deps);
  assert.equal(r.bestellingen, 2);
  assert.deepEqual(deps.opgeslagen.map((x) => x.editie), ['nieuw']);
  assert.deepEqual(deps.wachtrij.map((m) => m.aan), ['b', 'c']); // ouder dan 31 dagen weg; onleesbaar blijft staan
  assert.equal(r.mail, 1);
  assert.ok(deps.logregels.some((l) => l.soort === 'opschonen' && !/\bP-00/.test(l.melding)));
});

test('dag 30: niets verwijderd uit bestellingen', () => {
  const deps = maak('2027-02-22T12:00:00Z');
  const r = opschonenMet_(deps);
  assert.equal(r.bestellingen, 0);
  assert.equal(deps.opgeslagen.length, 3);
});

test('opschonen draait in het slot en gooit nooit', () => {
  const deps = maak('2027-02-24T12:00:00Z');
  let slot = 0; deps.metSlot = (fn) => { slot++; return fn(); };
  opschonenMet_(deps);
  assert.equal(slot, 1);
  const stuk = maak('2027-02-24T12:00:00Z'); stuk.opslag.edities = () => { throw new Error('x'); };
  assert.doesNotThrow(() => opschonenMet_(stuk));
});
