const test = require('node:test'); const assert = require('node:assert/strict');
const { laad } = require('./hulp/laad.js');
const { bakOverzicht } = laad(['regels/bakken.js']);

const b = (nummer, status, pizzas, extra) => Object.assign({ nummer, status, dieetwens: '', pizzas: Object.entries(pizzas).map(([naam, aantal]) => ({ naam, aantal })) }, extra);

test('bakOverzicht telt per kwartier per soort op, met bestelnummers, meeste eerst', () => {
  const r = bakOverzicht([{ kwartier: '17:00', label: '17:00–17:15', bestellingen: [
    b('P-001', 'besteld', { Margherita: 3, Diavola: 1 }), b('P-002', 'besteld', { Margherita: 1 })] }]);
  assert.equal(r.length, 1);
  assert.equal(r[0].totaal, 5);
  assert.deepEqual(r[0].soorten.map((s) => [s.naam, s.aantal, s.bestellingen.map((x) => x.nummer + ':' + x.aantal)]),
    [['Margherita', 4, ['P-001:3', 'P-002:1']], ['Diavola', 1, ['P-001:1']]]);
});

test('bakOverzicht: in de oven, klaar, opgehaald en geannuleerd tellen niet mee; leeg kwartier verdwijnt', () => {
  const r = bakOverzicht([
    { kwartier: '17:00', label: 'a', bestellingen: ['in de oven', 'klaar', 'opgehaald', 'geannuleerd'].map((s, i) => b('P-00' + i, s, { Margherita: 1 }, { dieetwens: 'noten' })) },
    { kwartier: '17:15', label: 'b', bestellingen: [b('P-009', 'besteld', { Funghi: 2 })] }]);
  assert.deepEqual(r.map((k) => k.kwartier), ['17:15']);
});

test('bakOverzicht: dieetwensen staan apart met hun pizza\'s en zijn op het nummer gemarkeerd', () => {
  const r = bakOverzicht([{ kwartier: '17:00', label: 'a', bestellingen: [
    b('P-001', 'besteld', { Margherita: 1, Funghi: 2 }, { dieetwens: 'Glutenvrij' }), b('P-002', 'besteld', { Margherita: 1 })] }]);
  assert.deepEqual(r[0].dieet, [{ nummer: 'P-001', tekst: 'Glutenvrij', pizzas: [{ naam: 'Margherita', aantal: 1 }, { naam: 'Funghi', aantal: 2 }] }]);
  const marg = r[0].soorten.find((s) => s.naam === 'Margherita');
  assert.equal(marg.metDieet, 1);
  assert.deepEqual(marg.bestellingen.map((x) => x.dieet), [true, false]);
});

test('bakOverzicht: de id van de pizza gaat mee, voor de vlam in het bakoverzicht', () => {
  const r = bakOverzicht([{ kwartier: '17:00', label: 'a', bestellingen: [{ nummer: 'P-001', status: 'besteld', pizzas: [{ id: 'tonijn', naam: 'Tonno', aantal: 1 }] }] }]);
  assert.equal(r[0].soorten[0].id, 'tonijn');
});
