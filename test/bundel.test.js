const test = require('node:test'); const assert = require('node:assert/strict');
const fs = require('node:fs'); const path = require('node:path'); const crypto = require('node:crypto');
const wortel = path.join(__dirname, '..');
const bron = () => ['regels', 'apps-script'].flatMap((m) => fs.readdirSync(path.join(wortel, m))
  .filter((n) => n.endsWith('.js') && !n.startsWith('regels_')).map((n) => m + '/' + n));

test('bundel: alle regels- en apps-script-bestanden precies één keer, hulp eerst en webapp laatst', async () => {
  const { bundelBestanden, maakBundel } = await import('../scripts/bundel.mjs');
  const lijst = bundelBestanden(wortel);
  assert.deepEqual([...lijst].sort(), bron().sort());
  assert.equal(lijst[0], 'regels/hulp.js');
  assert.equal(lijst.at(-1), 'apps-script/webapp.js');
  const b = maakBundel(wortel);
  for (const bestand of lijst) assert.ok(b.tekst.includes(fs.readFileSync(path.join(wortel, bestand), 'utf8')), bestand);
  assert.equal(b.sha1, crypto.createHash('sha1').update(b.tekst).digest('hex'));
  assert.equal(maakBundel(wortel).sha1, b.sha1);
  // moet als één script te laden zijn
  assert.doesNotThrow(() => new Function(b.tekst + '\nreturn [behandelPost, doPost, installeer, DIEREN, extraDieren_];')());
});

test('geen twee functies op het hoogste niveau met dezelfde naam', () => {
  const waar = {};
  for (const bestand of bron()) {
    for (const m of fs.readFileSync(path.join(wortel, bestand), 'utf8').matchAll(/^(?:async\s+)?function\s+([A-Za-z_$][\w$]*)|^var\s+([A-Za-z_$][\w$]*)/gm)) {
      const naam = m[1] || m[2];
      (waar[naam] = waar[naam] || []).push(bestand);
    }
  }
  assert.deepEqual(Object.entries(waar).filter(([, b]) => b.length > 1), []);
});
