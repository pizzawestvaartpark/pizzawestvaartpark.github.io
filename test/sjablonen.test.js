const test = require('node:test'); const assert = require('node:assert/strict');
const { laadApp } = require('./hulp/nepdeps.js');
const { sjabloonBevestiging, sjabloonOven, sjabloonBedankt } = laadApp();

const editie = { editie: '2027-01', titel: 'Pizza-avond', datum: '2027-01-23', adres: 'Palmkool 31', tikkieUrl: 'https://tikkie.me/pay/abc', contactEmail: 'pizza@example.nl' };
const pizzas = [{ id: 'margherita', naam: 'Margherita', prijsCenten: 900 }, { id: 'bambini', naam: 'Pizza <bambini>', prijsCenten: 600 }];
const bestelling = (extra) => Object.assign({
  nummer: 'P-023', naam: 'Jansen', email: 'jan@example.nl', kwartier: '17:15', pizzas: { margherita: 2, bambini: 1 },
  aantal: 3, totaalCenten: 2400, dieetwens: ''
}, extra);

test('bevestiging: onderwerp, nummer, pizza\'s, kwartier, adres, totaal en Tikkie-tekst', () => {
  const m = sjabloonBevestiging(bestelling(), editie, pizzas);
  assert.equal(m.onderwerp, 'Je pizzabestelling P-023');
  for (const t of ['P-023', '2× Margherita', '1× Pizza &lt;bambini&gt;', '17:15–17:30', 'Palmkool 31', '€ 24,00',
    'Betaal € 24,00 en zet je naam of P-023 erbij', 'https://tikkie.me/pay/abc', 'Dieetwens doorgegeven: nee']) {
    assert.ok(m.html.includes(t), t);
  }
});

test('bevestiging: dieetwens ja zonder de tekst zelf; invoer geëscaped', () => {
  const m = sjabloonBevestiging(bestelling({ dieetwens: 'pinda<script>', naam: '<i>x</i>' }), editie, pizzas);
  assert.ok(m.html.includes('Dieetwens doorgegeven: ja'));
  assert.ok(!m.html.includes('pinda') && !m.html.includes('<i>x') && m.html.includes('&lt;i&gt;x'));
});

test('bevestiging: zonder Tikkie-link geen betaalregel met link; geen javascript:-links', () => {
  const m = sjabloonBevestiging(bestelling(), Object.assign({}, editie, { tikkieUrl: 'javascript:alert(1)' }), pizzas);
  assert.ok(!m.html.includes('javascript:'));
});

test('oven- en bedankmail', () => {
  const o = sjabloonOven(bestelling(), editie);
  assert.equal(o.onderwerp, 'Je pizza\'s gaan nu de oven in');
  assert.ok(o.html.includes('17:15–17:30') && o.html.includes('Palmkool 31'));
  const b = sjabloonBedankt(bestelling({ naam: '<b>' }), editie);
  assert.equal(b.onderwerp, 'We hopen dat je het lekker vond');
  assert.ok(!b.html.includes('<b>'));
});
