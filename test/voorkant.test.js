// De nieuwe voorkant: samenhang tussen pagina, planken en de keuze per losse pizza.
const test = require('node:test'); const assert = require('node:assert/strict');
const fs = require('node:fs'); const path = require('node:path');
const { maakNepDom } = require('./hulp/nepdom.js'); const { laadApp } = require('./hulp/nepdeps.js');
const wortel = path.join(__dirname, '..');
const lees = (n) => fs.readFileSync(path.join(wortel, 'site', n), 'utf8');

test('elke plank heeft een foto en elk punt hoort bij een ingrediënt van het recept', () => {
  const { PLANKEN } = maakNepDom().laad(['site/planken.js'], ['PLANKEN']);
  const recepten = laadApp().voorbeeldRijen().Recepten;
  for (const [id, punten] of Object.entries(PLANKEN)) {
    assert.ok(fs.existsSync(path.join(wortel, 'site', 'afbeeldingen', 'plank-' + id + '.webp')), id);
    const r = recepten.find((x) => x.id === id);
    assert.ok(r, id);
    for (const p of punten) assert.ok(new RegExp(p[5]).test(r.ingredienten.toLowerCase()), id + ': ' + p[0]);
  }
});

test('elk element dat de scripts van de bestelpagina zoeken, staat in de pagina', () => {
  const html = lees('index.html');
  const gemaakt = /^(aftoppen-naam$|pizza-kies|pizza-bevat|s-|fout-|kaart-)|-$/;
  for (const n of ['bestellen.js', 'eigen.js', 'scherm.js']) {
    for (const m of lees(n).matchAll(/(?:\bel|toon|zetTekst|zetLegenda|meld)\('([a-z-]+)'/g)) {
      if (!gemaakt.test(m[1])) assert.ok(html.includes('id="' + m[1] + '"'), n + ': ' + m[1]);
    }
  }
  const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length, 'geen dubbele id');
});

test('de pagina waarschuwt bij coeliakie en verwijst naar privacy', () => {
  assert.match(lees('index.html'), /Coeliakie of glutenallergie\? Bestel dan niet bij ons\./);
  assert.match(lees('index.html'), /href="privacy\.html"/);
});

test('lijntjes: zonder keuze wat vanzelf past, met keuze precies de aangevinkte ingrediënten, elk in een eigen hoek', () => {
  const { PLANKEN, lijntjesVan } = maakNepDom().laad(['site/planken.js'], ['PLANKEN', 'lijntjesVan']);
  const namen = (...a) => [...lijntjesVan(...a)].map((p) => p[0]);
  assert.deepEqual(namen('margherita', 'San Marzano tomatensaus, fior di latte mozzarella, basilicum, Parmezaanse kaas', null), ['Fior di latte', 'San Marzano tomaat', 'Basilicum', 'Parmezaanse kaas']);
  assert.deepEqual(namen('tonijn', 'tonijn, rode ui, Parmezaanse kaas', null), ['Tonijn', 'Rode ui']); // Parmezaan daar alleen als je hem aanvinkt
  assert.deepEqual(namen('tonijn', '', ['tonijn', 'Parmezaanse kaas']), ['Tonijn', 'Parmezaanse kaas']);
  assert.deepEqual(namen('tonijn', 'tonijn', []), []);
  assert.deepEqual(namen('bestaat-niet', 'tonijn', ['tonijn']), []);
  assert.deepEqual(namen('bambini', '', ['kappertjes']), ['Kappertjes']);
  const start = laadApp().voorbeeldRijen().Recepten;
  for (const id of Object.keys(PLANKEN)) {
    const ing = laadApp().parseIngredientRegels(start.find((r) => r.id === id).ingredienten).regels.map((r) => r.ingredient);
    for (let a = 0; a < ing.length; a++) for (let b = a + 1; b < ing.length; b++) for (let c = b + 1; c < ing.length; c++) for (let d = c + 1; d < ing.length; d++) {
      const punten = [...lijntjesVan(id, '', [ing[a], ing[b], ing[c], ing[d]])];
      assert.equal(punten.length, 4);
      assert.equal(new Set(punten.map((p) => p[3] + (p[4] < .5))).size, 4, id);
    }
  }
});
