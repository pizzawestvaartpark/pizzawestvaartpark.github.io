const test = require('node:test'); const assert = require('node:assert/strict');
const { laad } = require('./hulp/laad.js');
const { inkooplijst, deegballen, resterendePizzas, whatsappLink, leesEditie, leesIngredienten, leesRecepten } =
  laad(['regels/hulp.js', 'regels/geld.js', 'regels/editie.js', 'regels/menu.js', 'regels/bestelling.js', 'regels/capaciteit.js', 'regels/recepten.js', 'regels/dieren.js', 'regels/inkoop.js']);

const ingredienten = leesIngredienten([
  { ingredient: 'pizzadeeg', eenheid: 'stuk', allergenen: 'gluten' },
  { ingredient: 'Fior di latte mozzarella', eenheid: 'g', allergenen: 'melk' },
  { ingredient: 'basilicum', eenheid: 'g', allergenen: '' }]).lijst;
const recepten = leesRecepten([
  { id: 'marg', naam: 'Margherita', ingredienten: 'pizzadeeg 1; fior di latte mozzarella 100; basilicum 2', actief: true },
  { id: 'funghi', naam: 'Funghi', ingredienten: 'Pizzadeeg 1; fior di latte mozzarella 100; champignons 40', actief: true }], ingredienten).recepten;
const best = (o) => Object.assign({ kwartier: '17:00', aantal: 3, status: 'nieuw', pizzas: { marg: 2, funghi: 1 } }, o);

test('inkooplijst: totalen per ingrediënt, gesorteerd op naam, eenheid uit ingrediëntenlijst', () => {
  const lijst = inkooplijst([best({}), best({ pizzas: { marg: 1 }, aantal: 1 })], recepten, ingredienten);
  assert.deepEqual(lijst, [
    { ingredient: 'basilicum', eenheid: 'g', totaal: 6 },
    { ingredient: 'champignons', eenheid: '', totaal: 40 },
    { ingredient: 'Fior di latte mozzarella', eenheid: 'g', totaal: 400 },
    { ingredient: 'pizzadeeg', eenheid: 'stuk', totaal: 4 }]);
});
test('inkooplijst: geannuleerd telt niet mee, onbekend recept wordt overgeslagen, lege invoer', () => {
  assert.deepEqual(inkooplijst([best({ status: 'geannuleerd' })], recepten, ingredienten), []);
  assert.deepEqual(inkooplijst([best({ pizzas: { weg: 3 } })], recepten, ingredienten), []);
  assert.deepEqual(inkooplijst(undefined, undefined), []);
  assert.deepEqual(inkooplijst([best({ pizzas: undefined })], recepten, ingredienten), []);
});
test('inkooplijst: zonder ingrediëntenlijst is eenheid leeg', () => {
  assert.equal(inkooplijst([best({})], recepten)[0].eenheid, '');
});
test('inkooplijst: hoeveelheden met komma blijven exact opgeteld', () => {
  const r = leesRecepten([{ id: 'x', naam: 'X', ingredienten: 'kaas 0,5', actief: true }], []).recepten;
  assert.equal(inkooplijst([best({ pizzas: { x: 3 } })], r)[0].totaal, 1.5);
});

test('deegballen: totaal pizza\'s in niet-geannuleerde bestellingen', () => {
  assert.equal(deegballen([best({ aantal: 3 }), best({ aantal: 2 }), best({ aantal: 9, status: 'geannuleerd' })]), 5);
  assert.equal(deegballen([]), 0);
  assert.equal(deegballen(undefined), 0);
});

const editieRij = (o) => Object.assign({ editie: '2027-01', actief: true, datum: '2027-01-23', eersteKwartier: '17:00', laatsteKwartier: '19:15', bestellenTot: '2027-01-21 23:59' }, o);
test('leesEditie: maxPizzas leeg = null, anders getal', () => {
  assert.equal(leesEditie(editieRij({})).maxPizzas, null);
  assert.equal(leesEditie(editieRij({ maxPizzas: '' })).maxPizzas, null);
  assert.equal(leesEditie(editieRij({ maxPizzas: '40' })).maxPizzas, 40);
  assert.equal(leesEditie(editieRij({ maxPizzas: 25 })).maxPizzas, 25);
});
test('resterendePizzas: null zonder maximum, telt niet-geannuleerd, nooit onder 0', () => {
  assert.equal(resterendePizzas({ maxPizzas: null }, [best({})]), null);
  assert.equal(resterendePizzas({}, [best({})]), null);
  assert.equal(resterendePizzas({ maxPizzas: 10 }, [best({ aantal: 3 }), best({ aantal: 4 }), best({ aantal: 9, status: 'geannuleerd' })]), 3);
  assert.equal(resterendePizzas({ maxPizzas: 5 }, [best({ aantal: 8 })]), 0);
  assert.equal(resterendePizzas({ maxPizzas: 5 }, undefined), 5);
});

test('whatsappLink: 06-nummer wordt wa.me/316…, tekst url-encoded', () => {
  assert.equal(whatsappLink('06 12345678', 'Hoi Jan! 🍕 & meer'),
    'https://wa.me/31612345678?text=' + encodeURIComponent('Hoi Jan! 🍕 & meer'));
  assert.equal(whatsappLink('+31612345678', 'x'), 'https://wa.me/31612345678?text=x');
});
test('whatsappLink: ongeldig of leeg nummer geeft null', () => {
  for (const t of ['', 'abc', '0201234567', null, undefined, 612345678]) assert.equal(whatsappLink(t, 'x'), null);
});
