const test = require('node:test'); const assert = require('node:assert/strict');
const { laad } = require('./hulp/laad.js');
const { ALLERGENEN, leesIngredienten, parseIngredientRegels, leesRecepten, menuUitRecepten, allergenenTekst } =
  laad(['regels/hulp.js', 'regels/geld.js', 'regels/menu.js', 'regels/recepten.js', 'regels/dieren.js']);

const ing = (o) => Object.assign({ ingredient: 'Pizzadeeg', eenheid: 'stuk', allergenen: 'gluten', opmerking: '' }, o);
const basisIng = () => leesIngredienten([
  ing({}),
  ing({ ingredient: 'fior di latte mozzarella', eenheid: 'g', allergenen: 'melk' }),
  ing({ ingredient: 'basilicumpesto', eenheid: 'g', allergenen: 'noten, melk' }),
  ing({ ingredient: 'basilicum', eenheid: 'g', allergenen: '' })
]).lijst;

test('ALLERGENEN: EU-14 in de vaste volgorde', () => {
  assert.deepEqual(ALLERGENEN.map((a) => a.sleutel), ['gluten', 'schaaldieren', 'ei', 'vis', 'pinda', 'soja', 'melk', 'noten', 'selderij', 'mosterd', 'sesam', 'sulfiet', 'lupine', 'weekdieren']);
  assert.equal(ALLERGENEN[0].label, 'Gluten');
  assert.equal(ALLERGENEN[13].label, 'Weekdieren');
});

test('allergenenTekst', () => {
  assert.equal(allergenenTekst(['gluten', 'melk']), 'Gluten, Melk');
  assert.equal(allergenenTekst([]), '');
  assert.equal(allergenenTekst(['onbekend', 'ei']), 'Ei');
});

test('leesIngredienten: sleutel, eenheid, allergenen in EU-volgorde', () => {
  const { lijst, meldingen } = leesIngredienten([ing({ ingredient: '  Basilicumpesto ', eenheid: 'g', allergenen: 'noten, melk' })]);
  assert.deepEqual(lijst, [{ ingredient: 'Basilicumpesto', sleutel: 'basilicumpesto', eenheid: 'g', allergenen: ['melk', 'noten'], opmerking: '' }]);
  assert.deepEqual(meldingen, []);
});
test('leesIngredienten: onbekend allergeen, dubbel en leeg geven meldingen', () => {
  const { lijst, meldingen } = leesIngredienten([ing({ allergenen: 'gluten,kiwi' }), ing({ ingredient: 'PIZZADEEG' }), ing({ ingredient: '' })]);
  assert.equal(lijst.length, 1);
  assert.deepEqual(lijst[0].allergenen, ['gluten']);
  assert.equal(meldingen.length, 3);
  assert.match(meldingen[0], /kiwi/);
});
test('leesIngredienten: lege invoer', () => {
  assert.deepEqual(leesIngredienten(undefined), { lijst: [], meldingen: [] });
});

test('parseIngredientRegels: gewone regels', () => {
  const r = parseIngredientRegels('pizzadeeg 1; San Marzano tomatensaus 80; fior di latte mozzarella 100');
  assert.deepEqual(r.regels, [
    { ingredient: 'pizzadeeg', hoeveelheid: 1 },
    { ingredient: 'San Marzano tomatensaus', hoeveelheid: 80 },
    { ingredient: 'fior di latte mozzarella', hoeveelheid: 100 }
  ]);
  assert.deepEqual(r.meldingen, []);
});
test('parseIngredientRegels: 80g, 80 g, 80,5 en eenheid stuks', () => {
  const r = parseIngredientRegels('saus 80g; kaas 15 g; ui 80,5; ei 2 stuks');
  assert.deepEqual(r.regels.map((x) => x.hoeveelheid), [80, 15, 80.5, 2]);
  assert.deepEqual(r.regels.map((x) => x.ingredient), ['saus', 'kaas', 'ui', 'ei']);
  assert.deepEqual(r.meldingen, []);
});
test('parseIngredientRegels: zonder getal wordt 1 met melding (Review Focus 3)', () => {
  const r = parseIngredientRegels('basilicum');
  assert.deepEqual(r.regels, [{ ingredient: 'basilicum', hoeveelheid: 1 }]);
  assert.equal(r.meldingen.length, 1);
  assert.match(r.meldingen[0], /basilicum/);
});
test('parseIngredientRegels: leeg, lege stukken en alleen een getal crashen niet', () => {
  assert.deepEqual(parseIngredientRegels(''), { regels: [], meldingen: [] });
  assert.deepEqual(parseIngredientRegels(null), { regels: [], meldingen: [] });
  const r = parseIngredientRegels('; ;80;kaas 10;');
  assert.deepEqual(r.regels, [{ ingredient: 'kaas', hoeveelheid: 10 }]);
  assert.equal(r.meldingen.length, 1);
});

const recept = (o) => Object.assign({ id: 'margherita', naam: 'Margherita', categorie: 'Klassiek', dieet: 'vega', omschrijving: 'tomaat', ingredienten: 'pizzadeeg 1; fior di latte mozzarella 100; basilicum 2', actief: true }, o);

test('leesRecepten: allergenen = unie, EU-volgorde; meldt niets bij bekende ingrediënten', () => {
  const { recepten, meldingen } = leesRecepten([recept({ ingredienten: 'basilicumpesto 10; pizzadeeg 1; fior di latte mozzarella 100' })], basisIng());
  assert.equal(recepten.length, 1);
  assert.deepEqual(recepten[0].allergenen, ['gluten', 'melk', 'noten']);
  assert.deepEqual(recepten[0].regels, [
    { ingredient: 'basilicumpesto', hoeveelheid: 10 }, { ingredient: 'pizzadeeg', hoeveelheid: 1 }, { ingredient: 'fior di latte mozzarella', hoeveelheid: 100 }]);
  assert.equal(recepten[0].actief, true);
  assert.deepEqual(meldingen, []);
});
test('leesRecepten: matching is hoofdletter- en spatie-ongevoelig', () => {
  const { recepten, meldingen } = leesRecepten([recept({ ingredienten: '  PIZZADEEG  1' })], basisIng());
  assert.deepEqual(recepten[0].allergenen, ['gluten']);
  assert.deepEqual(meldingen, []);
});
test('leesRecepten: typfout geeft melding, geen crash, rest blijft (Review Focus 3)', () => {
  const { recepten, meldingen } = leesRecepten([recept({ ingredienten: 'pizzadeeg 1; mozarella 100; saus 80g; basilicum' })], basisIng());
  assert.equal(recepten.length, 1);
  assert.deepEqual(recepten[0].regels.map((r) => r.hoeveelheid), [1, 100, 80, 1]);
  assert.deepEqual(recepten[0].allergenen, ['gluten']);
  const tekst = meldingen.join('|');
  assert.match(tekst, /mozarella/); assert.match(tekst, /saus/);
  assert.match(tekst, /Margherita/);
  assert.doesNotMatch(tekst, /pizzadeeg/);
});
test('leesRecepten: actief standaard aan, FALSE uit; zonder id of dubbel overgeslagen', () => {
  const { recepten, meldingen } = leesRecepten([
    recept({ id: 'a', actief: '' }), recept({ id: 'b', actief: 'FALSE' }), recept({ id: '' }), recept({ id: 'a' })], basisIng());
  assert.deepEqual(recepten.map((r) => [r.id, r.actief]), [['a', true], ['b', false]]);
  assert.equal(meldingen.filter((m) => /overgeslagen/.test(m)).length, 2);
});
test('leesRecepten: lege invoer en onbekende ingrediëntenlijst', () => {
  assert.deepEqual(leesRecepten(undefined, undefined), { recepten: [], meldingen: [] });
  const r = leesRecepten([recept({})], undefined);
  assert.equal(r.recepten.length, 1);
});

const menurij = (o) => Object.assign({ editie: '2027-01', id: 'margherita', naam: '', omschrijving: '', prijs: 9, uitgelicht: false, actief: true, volgorde: 1 }, o);
const recs = () => leesRecepten([
  recept({}),
  recept({ id: 'pesto', naam: 'Pesto', categorie: 'Deluxe special', omschrijving: 'pesto!', ingredienten: 'basilicumpesto 10; pizzadeeg 1' }),
  recept({ id: 'weg', naam: 'Weg', actief: false })], basisIng()).recepten;

test('menuUitRecepten: vult naam, omschrijving, categorie, dieet en allergenen uit het recept', () => {
  const { pizzas, meldingen } = menuUitRecepten([menurij({ prijs: '9,50', uitgelicht: true })], recs(), '2027-01');
  assert.deepEqual(pizzas, [{ id: 'margherita', naam: 'Margherita', omschrijving: 'tomaat', prijsCenten: 950, uitgelicht: true, categorie: 'Klassiek', dieet: 'vega', dieren: [], pittig: false, lijntjes: null, allergenen: ['gluten', 'melk'], allergenenOnzeker: false }]);
  assert.deepEqual(meldingen, []);
});
test('menuUitRecepten: bij een bestaand recept gelden naam en omschrijving van het recept, niet die van de menurij (I-1)', () => {
  const { pizzas } = menuUitRecepten([menurij({ naam: 'Oude flyernaam', omschrijving: 'oude flyertekst' })], recs(), '2027-01');
  assert.equal(pizzas[0].naam, 'Margherita');
  assert.equal(pizzas[0].omschrijving, 'tomaat');
  assert.equal(pizzas[0].categorie, 'Klassiek');
});
test('menuUitRecepten: id zonder recept houdt eigen tekst, geen allergenen, melding', () => {
  const { pizzas, meldingen } = menuUitRecepten([menurij({ id: 'oud', naam: 'Oude pizza', omschrijving: 'ouderwets' })], recs(), '2027-01');
  assert.equal(pizzas.length, 1);
  assert.equal(pizzas[0].naam, 'Oude pizza');
  assert.equal(pizzas[0].omschrijving, 'ouderwets');
  assert.deepEqual(pizzas[0].allergenen, []);
  assert.equal(pizzas[0].allergenenOnzeker, true);
  assert.equal(pizzas[0].prijsCenten, 900);
  assert.equal(meldingen.length, 1);
  assert.match(meldingen[0], /oud/);
});
test('menuUitRecepten: gedeactiveerd recept valt weg met melding (Review Focus 2)', () => {
  const { pizzas, meldingen } = menuUitRecepten([menurij({ id: 'weg' }), menurij({ id: 'pesto', volgorde: 2 })], recs(), '2027-01');
  assert.deepEqual(pizzas.map((p) => p.id), ['pesto']);
  assert.equal(meldingen.length, 1);
  assert.match(meldingen[0], /weg/);
});
test('menuUitRecepten: hergebruikt leesMenu (editie, actief, volgorde, prijs-melding)', () => {
  const rijen = [menurij({ id: 'pesto', volgorde: 2 }), menurij({ volgorde: 1 }), menurij({ editie: '2027-02' }), menurij({ id: 'x', actief: false }), menurij({ id: 'pesto', prijs: '' })];
  const { pizzas, meldingen } = menuUitRecepten(rijen, recs(), '2027-01');
  assert.deepEqual(pizzas.map((p) => p.id), ['margherita', 'pesto']);
  assert.equal(meldingen.length, 1);
});
test('menuUitRecepten: lege invoer', () => {
  assert.deepEqual(menuUitRecepten(undefined, undefined, '2027-01'), { pizzas: [], meldingen: [] });
});

test('allergenenOnzeker: onbekend ingrediënt, "etiket controleren" en lege receptregels maken het recept onzeker (I-2)', () => {
  const ingr = leesIngredienten([
    ing({ ingredient: 'pizzadeeg' }), ing({ ingredient: 'salami', allergenen: '', opmerking: 'Etiket controleren' }), ing({ ingredient: 'basilicum', allergenen: '', opmerking: 'vers' })]).lijst;
  const { recepten } = leesRecepten([
    recept({ id: 'ok', ingredienten: 'pizzadeeg 1; basilicum 2' }),
    recept({ id: 'typo', ingredienten: 'pizzadeeg 1; mozarella 100' }),
    recept({ id: 'etiket', ingredienten: 'pizzadeeg 1; salami 50' }),
    recept({ id: 'leeg', ingredienten: '' })], ingr);
  assert.deepEqual(recepten.map((r) => [r.id, r.allergenenOnzeker]), [['ok', false], ['typo', true], ['etiket', true], ['leeg', true]]);
  const { pizzas } = menuUitRecepten([menurij({ id: 'etiket' }), menurij({ id: 'ok', volgorde: 2 })], recepten, '2027-01');
  assert.deepEqual(pizzas.map((p) => p.allergenenOnzeker), [true, false]);
});
