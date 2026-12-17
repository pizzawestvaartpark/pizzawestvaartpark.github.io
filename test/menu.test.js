const test = require('node:test'); const assert = require('node:assert/strict');
const { laad } = require('./hulp/laad.js');
const { leesMenu } = laad(['regels/hulp.js', 'regels/geld.js', 'regels/menu.js']);

const rij = (o) => Object.assign({ editie: '2027-01', id: 'margherita', naam: 'Margherita', omschrijving: 'tomaat, mozzarella', prijs: 9, uitgelicht: false, actief: true, volgorde: 1 }, o);

test('prijs met komma wordt 950 centen', () => {
  const { pizzas, meldingen } = leesMenu([rij({ prijs: '9,50' })], '2027-01');
  assert.deepEqual(pizzas, [{ id: 'margherita', naam: 'Margherita', omschrijving: 'tomaat, mozzarella', prijsCenten: 950, uitgelicht: false }]);
  assert.deepEqual(meldingen, []);
});
test('lege of ongeldige prijs: overgeslagen met melding, geen NaN', () => {
  for (const prijs of ['', 'abc', null, undefined, -3]) {
    const { pizzas, meldingen } = leesMenu([rij({ prijs })], '2027-01');
    assert.deepEqual(pizzas, []);
    assert.equal(meldingen.length, 1);
    assert.match(meldingen[0], /margherita/);
    assert.match(meldingen[0], /prijs/);
  }
});
test('alleen deze editie en alleen actief', () => {
  const rijen = [rij({ id: 'a' }), rij({ id: 'b', editie: '2027-02' }), rij({ id: 'c', actief: false }), rij({ id: 'd', actief: 'FALSE' }), rij({ id: 'e', actief: 'ja' })];
  assert.deepEqual(leesMenu(rijen, '2027-01').pizzas.map((p) => p.id), ['a', 'e']);
});
test('inactieve rij met ongeldige prijs geeft geen melding', () => {
  assert.deepEqual(leesMenu([rij({ actief: false, prijs: 'abc' })], '2027-01').meldingen, []);
});
test('sorteert op volgorde, rijen zonder volgorde achteraan in sheetvolgorde', () => {
  const rijen = [rij({ id: 'c', volgorde: 3 }), rij({ id: 'x', volgorde: '' }), rij({ id: 'a', volgorde: 1 }), rij({ id: 'b', volgorde: '2' }), rij({ id: 'y', volgorde: '' })];
  assert.deepEqual(leesMenu(rijen, '2027-01').pizzas.map((p) => p.id), ['a', 'b', 'c', 'x', 'y']);
});
test('dubbele id: tweede overgeslagen met melding', () => {
  const { pizzas, meldingen } = leesMenu([rij({ naam: 'Eerste' }), rij({ naam: 'Tweede' })], '2027-01');
  assert.equal(pizzas.length, 1);
  assert.equal(pizzas[0].naam, 'Eerste');
  assert.equal(meldingen.length, 1);
  assert.match(meldingen[0], /margherita/);
});
test('uitgelicht als tekst en lege invoer', () => {
  assert.equal(leesMenu([rij({ uitgelicht: 'TRUE' })], '2027-01').pizzas[0].uitgelicht, true);
  assert.deepEqual(leesMenu([], '2027-01'), { pizzas: [], meldingen: [] });
  assert.deepEqual(leesMenu(undefined, '2027-01'), { pizzas: [], meldingen: [] });
});
test('rij zonder id wordt overgeslagen met melding', () => {
  const { pizzas, meldingen } = leesMenu([rij({ id: '' })], '2027-01');
  assert.deepEqual(pizzas, []);
  assert.equal(meldingen.length, 1);
});
