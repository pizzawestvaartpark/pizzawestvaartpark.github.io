// De foto's in de browser: welke foto telt, laden bij openen, uitsnede en verkleinen.
const test = require('node:test'); const assert = require('node:assert/strict');
const { maakNepDom } = require('./hulp/nepdom.js');
const wacht = () => new Promise((r) => setImmediate(r));

function fotos(antwoord, opties) {
  const gevraagd = [];
  const fetch = (url) => { gevraagd.push(url); return antwoord(url); };
  const dom = maakNepDom({ globals: Object.assign({ FOTOS: ['pizza-margherita'], API_URL: '/api', fetch }, opties) });
  const { Fotos } = dom.laad(['site/foto.js'], ['Fotos']);
  return { dom, Fotos, gevraagd, plaat: () => dom.body.querySelector('.foto-dialoog').querySelector('.foto-plaat') };
}
const ok = (data) => () => Promise.resolve({ json: () => Promise.resolve({ ok: true, v: 'abc', data }) });

test('foto-knop: geüploade foto wint van de repo, "geen" verbergt hem', () => {
  const { Fotos } = fotos(ok('data:image/webp;base64,AA=='));
  assert.ok(Fotos.knop({ sleutel: 'pizza-margherita', naam: 'M' }));
  assert.equal(Fotos.knop({ sleutel: 'pizza-margherita', naam: 'M', versie: 'geen' }), null);
  assert.equal(Fotos.knop({ sleutel: 'pizza-nieuw', naam: 'N' }), null);
  assert.ok(Fotos.knop({ sleutel: 'pizza-nieuw', naam: 'N', versie: 'abc' }));
});

test('foto: pas opgehaald bij openen, één keer, daarna uit het geheugen', async () => {
  const f = fotos(ok('data:image/webp;base64,AA=='));
  const info = { sleutel: 'pizza-margherita', naam: 'M', versie: 'abc' };
  const knop = f.Fotos.knop(info);
  assert.equal(f.gevraagd.length, 0);
  knop.click();
  assert.deepEqual(f.gevraagd, ['/api?actie=foto&soort=pizza&id=margherita&v=abc']);
  assert.match(f.dom.body.querySelector('.foto-dialoog').textContent, /Foto laden/);
  await wacht(); await wacht();
  assert.equal(f.plaat().src, 'data:image/webp;base64,AA==');
  assert.doesNotMatch(f.dom.body.querySelector('.foto-dialoog').textContent, /Foto laden/);
  f.Fotos.sluit(); knop.click(); await wacht();
  assert.equal(f.gevraagd.length, 1);
  assert.equal(f.plaat().src, 'data:image/webp;base64,AA==');
});

test('foto: mislukt ophalen geeft een melding en de volgende keer een nieuwe poging', async () => {
  let n = 0;
  const f = fotos(() => (++n === 1 ? Promise.reject(new Error('net')) : ok('data:image/jpeg;base64,AA==')()));
  const knop = f.Fotos.knop({ sleutel: 'pizza-nieuw', naam: 'N', versie: 'abc' });
  knop.click(); await wacht(); await wacht();
  assert.match(f.dom.body.querySelector('.foto-dialoog').textContent, /kon niet geladen worden/);
  f.Fotos.sluit(); knop.click(); await wacht(); await wacht();
  assert.equal(f.plaat().src, 'data:image/jpeg;base64,AA==');
});

test('foto: een laat antwoord komt niet bij een andere pizza terecht', async () => {
  let los;
  const f = fotos(() => new Promise((r) => { los = r; }));
  f.Fotos.knop({ sleutel: 'pizza-nieuw', naam: 'N', versie: 'abc' }).click();
  f.Fotos.sluit();
  f.Fotos.knop({ sleutel: 'pizza-margherita', naam: 'M' }).click();
  los({ json: () => Promise.resolve({ ok: true, v: 'abc', data: 'data:image/webp;base64,AA==' }) });
  await wacht(); await wacht();
  assert.equal(f.plaat().src, 'afbeeldingen/pizza-margherita.webp');
});

test('de "i" bij een extra volgt de versie uit de config', () => {
  const f = fotos(ok(''));
  assert.ok(f.dom.window.extraInfoKnop('burrata', 'Burrata', 'abc'));
  assert.equal(f.dom.window.extraInfoKnop('burrata', 'Burrata'), null);
});

/* ---------- uitsnede en verkleinen (keuken) ---------- */

const bewerk = () => maakNepDom().laad(['site/fotobeheer.js'], ['FotoBeheer']).FotoBeheer;

test('uitsnede: vierkant uit het midden, verschuiven en zoomen blijven binnen de foto', () => {
  const B = bewerk();
  assert.deepEqual(B.uitsnede(1200, 900, 1, 0.5, 0.5), { x: 150, y: 0, zijde: 900 });
  assert.deepEqual(B.uitsnede(900, 1200, 1, 0.5, 0.5), { x: 0, y: 150, zijde: 900 });
  assert.deepEqual(B.uitsnede(1200, 900, 1, 0, 1), { x: 0, y: 0, zijde: 900 });
  assert.deepEqual(B.uitsnede(1200, 900, 2, 1, 1), { x: 750, y: 450, zijde: 450 });
  assert.deepEqual(B.uitsnede(1200, 900, 9, -3, 7), { x: 0, y: 600, zijde: 300 });
});

// nep-canvas: de grootte hangt van zijde en kwaliteit af
const maker = (perPixel, webpKan, gezien) => (zijde, type, q) => {
  gezien.push([zijde, type, q]);
  const t = type === 'image/webp' && !webpKan ? 'image/png' : type;
  return 'data:' + t + ';base64,' + 'A'.repeat(Math.ceil(zijde * zijde * perPixel * q / 3) * 4);
};
const bytes = (u) => u.slice(u.indexOf(',') + 1).length * 3 / 4;

test('verkleinen: kwaliteit zakt tot het onder 90 kB zit, daarna pas kleiner', () => {
  const B = bewerk();
  let gezien = [];
  let u = B.comprimeer(maker(0.2, true, gezien));
  assert.ok(u.startsWith('data:image/webp') && bytes(u) <= 92160);
  assert.ok(gezien.length > 1 && gezien.every((g) => g[0] === 800));
  gezien = [];
  u = B.comprimeer(maker(1, true, gezien));
  assert.ok(u && bytes(u) <= 92160);
  assert.ok(gezien.at(-1)[0] < 800);
  assert.equal(B.comprimeer(maker(100, true, [])), '');
});

test('verkleinen: geen webp (Safari) dan jpeg', () => {
  const gezien = [];
  const u = bewerk().comprimeer(maker(0.05, false, gezien));
  assert.ok(u.startsWith('data:image/jpeg'));
});
