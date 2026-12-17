const test = require('node:test'); const assert = require('node:assert/strict');
const { laad } = require('./hulp/laad.js');
const { centenNaarTekst, euroNaarCenten } = laad(['regels/geld.js']);

test('centenNaarTekst', () => {
  assert.equal(centenNaarTekst(950), '€ 9,50');
  assert.equal(centenNaarTekst(900), '€ 9,00');
  assert.equal(centenNaarTekst(0), '€ 0,00');
  assert.equal(centenNaarTekst(123456), '€ 1.234,56');
});
test('euroNaarCenten', () => {
  assert.equal(euroNaarCenten(9), 900);
  assert.equal(euroNaarCenten('9,50'), 950);
  assert.equal(euroNaarCenten('€ 9.50'), 950);
  assert.equal(euroNaarCenten(9.5), 950);
  assert.equal(euroNaarCenten('9'), 900);
  assert.equal(euroNaarCenten(0), 0);
  assert.equal(euroNaarCenten('9,999'), 1000);
});
test('euroNaarCenten geeft null bij ongeldige invoer', () => {
  assert.equal(euroNaarCenten(''), null);
  assert.equal(euroNaarCenten('abc'), null);
  assert.equal(euroNaarCenten(-1), null);
  assert.equal(euroNaarCenten('-2,50'), null);
  assert.equal(euroNaarCenten(null), null);
  assert.equal(euroNaarCenten(undefined), null);
  assert.equal(euroNaarCenten(NaN), null);
});
