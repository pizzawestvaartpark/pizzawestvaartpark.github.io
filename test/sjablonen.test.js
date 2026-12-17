const test = require('node:test'); const assert = require('node:assert/strict');
const { laadApp } = require('./hulp/nepdeps.js');
const { sjabloonBevestiging, sjabloonOven, sjabloonBedankt, sjabloonWijziging, sjabloonAnnulering, eigenLink_ } = laadApp();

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

test('bevestiging met opties: wijzig-link en afmeldlink, geëscaped; zonder opties ongewijzigd', () => {
  const link = 'https://x.nl/?bestelling=P-023&sleutel=abc';
  const m = sjabloonBevestiging(bestelling(), editie, pizzas, { link, afmeldLink: 'https://x.nl/?afmelden=zzz' });
  assert.ok(m.html.includes('href="https://x.nl/?bestelling=P-023&amp;sleutel=abc"'));
  assert.ok(m.html.includes('href="https://x.nl/?afmelden=zzz"'));
  const kaal = sjabloonBevestiging(bestelling(), editie, pizzas);
  assert.ok(!/sleutel|afmelden|wijzigen/.test(kaal.html));
  const fout = sjabloonBevestiging(bestelling(), editie, pizzas, { link: 'javascript:alert(1)' });
  assert.ok(!fout.html.includes('javascript:'));
});

test('wijziging: nieuwe gegevens, link; annulering: bevestiging zonder link; pizza zonder naam valt terug op het id', () => {
  const link = 'https://x.nl/?bestelling=P-023&sleutel=abc';
  const w = sjabloonWijziging(bestelling({ pizzas: { margherita: 1, oud: 2 } }), editie, pizzas, { link });
  assert.equal(w.onderwerp, 'Je pizzabestelling P-023 is gewijzigd');
  for (const t of ['P-023', '1× Margherita', '2× oud', '17:15–17:30', 'Palmkool 31', 'Dieetwens doorgegeven: nee', 'sleutel=abc']) assert.ok(w.html.includes(t), t);
  const a = sjabloonAnnulering(bestelling(), editie);
  assert.equal(a.onderwerp, 'Je pizzabestelling P-023 is geannuleerd');
  assert.ok(a.html.includes('P-023') && a.html.includes('geannuleerd'));
  assert.ok(!/sleutel/.test(a.html));
  const x = sjabloonAnnulering(bestelling({ naam: '<b>' }), editie);
  assert.ok(!x.html.includes('<b>'));
});

test('eigenLink_: alleen https, encodeURIComponent, ? of & afhankelijk van de siteUrl', () => {
  assert.equal(eigenLink_('https://x.nl/', 'P-001', 'abc'), 'https://x.nl/?bestelling=P-001&sleutel=abc');
});
