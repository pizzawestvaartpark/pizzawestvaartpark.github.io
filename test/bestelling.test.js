const test = require('node:test'); const assert = require('node:assert/strict');
const { laad } = require('./hulp/laad.js');
const { valideerBestelling } = laad(['regels/hulp.js', 'regels/geld.js', 'regels/editie.js', 'regels/bestelling.js']);

const editie = { eersteKwartier: '17:00', laatsteKwartier: '19:15', zachteGrens: 20, hardeGrens: 30, maxPerBestelling: 8 };
const pizzas = [
  { id: 'margherita', naam: 'Margherita', omschrijving: '', prijsCenten: 950, uitgelicht: false },
  { id: 'bambini', naam: 'Bambini', omschrijving: '', prijsCenten: 600, uitgelicht: true },
  { id: 'salami', naam: 'Salami', omschrijving: '', prijsCenten: 1050, uitgelicht: false }
];
const invoer = (o) => Object.assign({ naam: 'Jan Jansen', email: 'jan@example.nl', telefoon: '0612345678', kwartier: '17:15', pizzas: { margherita: 2, bambini: 1 }, dieetwens: '' }, o);
const fouten = (o) => { const r = valideerBestelling(invoer(o), editie, pizzas); assert.equal(r.ok, false); return r.fouten; };

test('geldige bestelling en totaal 2×950 + 1×600 = 2500', () => {
  const r = valideerBestelling(invoer(), editie, pizzas);
  assert.equal(r.ok, true);
  assert.deepEqual(r.bestelling, {
    naam: 'Jan Jansen', email: 'jan@example.nl', telefoon: '0612345678', kwartier: '17:15',
    pizzas: { margherita: 2, bambini: 1 }, extras: [], aantal: 3, totaalCenten: 2500, dieetwens: ''
  });
});
test('aantal 0 valt weg uit het resultaat', () => {
  const r = valideerBestelling(invoer({ pizzas: { margherita: 1, salami: 0 } }), editie, pizzas);
  assert.deepEqual(r.bestelling.pizzas, { margherita: 1 });
});
test('naam: 2–80 tekens, getrimd', () => {
  assert.ok(fouten({ naam: 'J' }).naam);
  assert.ok(fouten({ naam: '  A ' }).naam);
  assert.ok(fouten({ naam: '' }).naam);
  assert.ok(fouten({ naam: 'x'.repeat(81) }).naam);
  assert.equal(valideerBestelling(invoer({ naam: '  Jo  ' }), editie, pizzas).bestelling.naam, 'Jo');
  assert.equal(valideerBestelling(invoer({ naam: 'x'.repeat(80) }), editie, pizzas).ok, true);
});
test('e-mail', () => {
  for (const mail of ['', 'jan', 'jan@', 'jan@example', 'a@b@c.nl', '@example.nl', 'jan@.', 'jan @example.nl', 'a,b@example.nl', 'a@b.nl,c@d.nl', 'a;b@example.nl', 'a@b.nl;c@d.nl', 'jan@exa mple.nl', '<jan>@example.nl', 'a@' + 'x'.repeat(120) + '.nl']) {
    assert.ok(fouten({ email: mail }).email, mail);
  }
  assert.equal(valideerBestelling(invoer({ email: ' jan@example.nl ' }), editie, pizzas).bestelling.email, 'jan@example.nl');
});
test('telefoon: varianten worden 06…', () => {
  for (const tel of ['0612345678', '06 1234 5678', '06-12345678', '+31 6 1234 5678', '+31612345678', '0031612345678', '00316-12345678']) {
    const r = valideerBestelling(invoer({ telefoon: tel }), editie, pizzas);
    assert.equal(r.ok, true, tel);
    assert.equal(r.bestelling.telefoon, '0612345678', tel);
  }
});
test('telefoon: ongeldig', () => {
  for (const tel of ['', '0201234567', '061234567', '06123456789', '+31 20 123 4567', 'zes', '0612345678x']) {
    assert.ok(fouten({ telefoon: tel }).telefoon, tel);
  }
});
test('aantallen: geheel 0–8, onbekende id', () => {
  assert.ok(fouten({ pizzas: { margherita: 1.5 } }).pizzas);
  assert.ok(fouten({ pizzas: { margherita: -1 } }).pizzas);
  assert.ok(fouten({ pizzas: { margherita: 'veel' } }).pizzas);
  assert.ok(fouten({ pizzas: { margherita: 9 } }).pizzas);
  assert.ok(fouten({ pizzas: { onbekend: 1 } }).pizzas);
  assert.ok(fouten({ pizzas: null }).pizzas);
  assert.equal(valideerBestelling(invoer({ pizzas: { margherita: '2' } }), editie, pizzas).bestelling.aantal, 2);
});
test('totaal aantal: minstens 1, hoogstens maxPerBestelling', () => {
  assert.ok(fouten({ pizzas: {} }).pizzas);
  assert.ok(fouten({ pizzas: { margherita: 0 } }).pizzas);
  assert.ok(fouten({ pizzas: { margherita: 5, bambini: 4 } }).pizzas); // 9 pizza's
  assert.equal(valideerBestelling(invoer({ pizzas: { margherita: 5, bambini: 3 } }), editie, pizzas).ok, true);
  const ruim = Object.assign({}, editie, { maxPerBestelling: 4 });
  assert.equal(valideerBestelling(invoer({ pizzas: { margherita: 5 } }), ruim, pizzas).ok, false);
});
test('kwartier moet bij de editie horen', () => {
  assert.ok(fouten({ kwartier: '16:45' }).kwartier);
  assert.ok(fouten({ kwartier: '17:10' }).kwartier);
  assert.ok(fouten({ kwartier: '' }).kwartier);
  assert.equal(valideerBestelling(invoer({ kwartier: '19:15' }), editie, pizzas).ok, true);
});
test('dieetwens: getrimd, max 200', () => {
  assert.equal(valideerBestelling(invoer({ dieetwens: '  geen gluten ' }), editie, pizzas).bestelling.dieetwens, 'geen gluten');
  assert.equal(valideerBestelling(invoer({ dieetwens: 'x'.repeat(200) }), editie, pizzas).ok, true);
  assert.ok(fouten({ dieetwens: 'x'.repeat(201) }).dieetwens);
  assert.equal(valideerBestelling(invoer({ dieetwens: undefined }), editie, pizzas).bestelling.dieetwens, '');
});
test('foutmeldingen bevatten nooit de dieetwens of het e-mailadres', () => {
  const geheim = 'notenallergie-' + 'x'.repeat(200);
  const r = valideerBestelling(invoer({ dieetwens: geheim, email: 'geheim-adres', naam: '' }), editie, pizzas);
  assert.equal(r.ok, false);
  const tekst = JSON.stringify(r.fouten);
  assert.ok(!tekst.includes('notenallergie') && !tekst.includes('geheim-adres'));
});
test('meerdere fouten tegelijk', () => {
  const f = fouten({ naam: '', email: 'x', telefoon: '1' });
  assert.deepEqual(Object.keys(f).sort(), ['email', 'naam', 'telefoon']);
});
test('foutmeldingen echoën een ongeldig e-mailadres of een te lange dieetwens niet (alle velden tegelijk fout)', () => {
  const r = valideerBestelling(invoer({ email: 'pietje@@geheim.nl', dieetwens: 'pindageheim'.repeat(30), telefoon: 'geheim-tel', naam: '' }), editie, pizzas);
  const tekst = JSON.stringify(r.fouten);
  for (const s of ['pietje', 'geheim.nl', 'pindageheim', 'geheim-tel']) assert.ok(!tekst.includes(s), s);
});
