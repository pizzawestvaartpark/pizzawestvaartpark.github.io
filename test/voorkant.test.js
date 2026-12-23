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
