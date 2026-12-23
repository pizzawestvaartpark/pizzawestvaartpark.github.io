// Foto's uploaden, weghalen en ophalen (apps-script/fotos.js).
const test = require('node:test'); const assert = require('node:assert/strict');
const { laadApp, maakNepDeps } = require('./hulp/nepdeps.js');
const app = laadApp();
const { routeerPost_, behandelGet, tabbladDefinities, maakSheetOpslag_ } = app;

const editieRij = { editie: '2027-01', actief: true, titel: 'Pizza-avond', datum: '2027-01-23', eersteKwartier: '17:00', laatsteKwartier: '17:45',
  bestellenTot: '2027-01-21 23:59', zachteGrens: 20, hardeGrens: 30, maxPerBestelling: 8, tikkieUrl: '', adres: 'Palmkool 31', contactEmail: 'pizza@example.nl' };
const recepten = [{ id: 'margherita', naam: 'Margherita', categorie: 'Klassiek', dieet: 'vega', omschrijving: '', ingredienten: 'pizzadeeg 1', actief: true }];
const menu = [{ editie: '2027-01', id: 'margherita', naam: '', omschrijving: '', prijs: '9', uitgelicht: false, actief: true, volgorde: 1 }];
const extras = JSON.stringify([{ id: 'burrata', naam: 'Burrata', vraag: '', prijs: '2,50', allergenen: ['melk'], dier: '', ingredienten: '', aan: true }]);
const maak = () => maakNepDeps({ edities: [editieRij], menu, recepten, instellingen: { extras } });

const dataUrl = (type, bytes) => 'data:image/' + type + ';base64,' + Buffer.from(bytes).toString('base64');
const jpeg = (n, vul) => dataUrl('jpeg', Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(n - 4, vul || 7)]));
const webp = (n) => dataUrl('webp', Buffer.concat([Buffer.from('RIFF\0\0\0\0WEBP'), Buffer.alloc(n - 12, 3)]));

function doe(deps, actie, extra) {
  if (!deps.sessie) deps.sessie = routeerPost_(JSON.stringify({ actie: 'keukenInloggen', idToken: 'lokaal.lokaal.lokaal' }), deps).sessie;
  return routeerPost_(JSON.stringify(Object.assign({ actie, sessie: deps.sessie }, extra)), deps);
}
const zet = (deps, data, soort, id) => doe(deps, 'beheerFotoOpslaan', { soort: soort || 'pizza', id: id || 'margherita', data });
const haal = (deps, soort, id, v) => behandelGet({ actie: 'foto', soort: soort || 'pizza', id: id || 'margherita', v: v || '' }, deps);
const config = (deps) => behandelGet({ actie: 'config' }, deps);

test('foto: zonder keukensessie niet uploaden, weghalen of uitzetten', () => {
  const deps = maak();
  for (const actie of ['beheerFotoOpslaan', 'beheerFotoWeg', 'beheerFotoGeen']) {
    const r = routeerPost_(JSON.stringify({ actie, soort: 'pizza', id: 'margherita', data: jpeg(100), sessie: 'x' }), deps);
    assert.equal(r.code, 'SESSIE');
  }
  assert.equal(deps.fotos.length, 0);
});

test('foto: uploaden, in de config alleen een korte versie, ophalen geeft dezelfde data-url', () => {
  const deps = maak();
  assert.equal(config(deps).menu[0].foto, undefined);
  const data = jpeg(90000);
  const r = zet(deps, data);
  assert.equal(r.ok, true);
  const v = r.fotos['pizza-margherita'];
  assert.match(v, /^[0-9a-f]{12}$/);
  const c = config(deps);
  assert.equal(c.menu[0].foto, v);
  assert.ok(JSON.stringify(c).length < 3000, 'de config bevat de foto niet');
  assert.ok(deps.fotos.length >= 3, 'in stukken');
  assert.ok(deps.fotos.every((x) => x.data.length < 50000 && !/^[=+\-@0-9]/.test(x.data)));
  assert.deepEqual(haal(deps, 'pizza', 'margherita', v), { ok: true, v, data });
  deps.cacheLeeg();
  assert.deepEqual(haal(deps, 'pizza', 'margherita', 'oud'), { ok: true, v, data });
  // tweede keer uit de cache: het tabblad wordt niet meer gelezen
  deps.opslag.fotoData = () => { throw new Error('niet uit de cache'); };
  assert.equal(haal(deps).data, data);
  assert.ok(deps.logregels.every((l) => !l.melding.includes('base64')));
});

test('foto: wijzigen vervangt de rijen; extra krijgt ook een versie', () => {
  const deps = maak();
  zet(deps, jpeg(90000, 1));
  const eerste = haal(deps).v;
  zet(deps, webp(500));
  const tweede = haal(deps);
  assert.notEqual(tweede.v, eerste);
  assert.equal(tweede.data, webp(500));
  assert.equal(deps.fotos.length, 1);
  assert.equal(zet(deps, webp(500)).ok, true); // nog eens dezelfde
  assert.equal(deps.fotos.length, 1);
  zet(deps, jpeg(200), 'extra', 'burrata');
  const c = config(deps);
  assert.equal(c.extras[0].foto, haal(deps, 'extra', 'burrata').v);
  assert.equal(c.menu[0].foto, tweede.v);
});

test('foto: weghalen en "helemaal geen foto"', () => {
  const deps = maak();
  zet(deps, jpeg(200));
  let r = doe(deps, 'beheerFotoGeen', { soort: 'pizza', id: 'margherita' });
  assert.deepEqual(r.fotos, { 'pizza-margherita': 'geen' });
  assert.equal(config(deps).menu[0].foto, 'geen');
  assert.equal(haal(deps).code, 'GEEN');
  r = doe(deps, 'beheerFotoWeg', { soort: 'pizza', id: 'margherita' });
  assert.deepEqual(r.fotos, {});
  assert.equal(config(deps).menu[0].foto, undefined);
  assert.equal(haal(deps).code, 'GEEN');
  assert.equal(deps.fotos.length, 0);
});

test('foto: server weigert onbekend recept, verkeerd type, te groot en kapotte base64', () => {
  const deps = maak();
  const goed = jpeg(200);
  const fout = [
    { id: 'bestaatniet' }, { soort: 'extra', id: 'margherita' }, { soort: 'Bestellingen' }, { id: '../x' },
    { data: undefined }, { data: 12 }, { data: '' },
    { data: dataUrl('png', Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0, 1, 2])) },
    { data: dataUrl('jpeg', Buffer.from('<svg onload=alert(1)></svg>')) },
    { data: goed.replace('image/jpeg', 'image/webp') }, { data: webp(100).replace('image/webp', 'image/jpeg') },
    { data: goed.replace('image/jpeg', 'text/html') },
    { data: goed + '!' }, { data: goed.slice(0, -1) }, { data: goed.slice(0, 60) + ' ' + goed.slice(61) },
    { data: jpeg(102401) }
  ];
  for (const f of fout) {
    const r = doe(deps, 'beheerFotoOpslaan', Object.assign({ soort: 'pizza', id: 'margherita', data: goed }, f));
    assert.equal(r.ok, false, JSON.stringify(f).slice(0, 80));
    assert.ok(r.code === 'ONGELDIG' || r.code === 'ONBEKEND', r.code);
  }
  assert.equal(deps.fotos.length, 0);
  assert.equal(zet(deps, jpeg(102400)).ok, true);
});

test('foto: opslaan en weghalen lopen onder het slot', () => {
  const deps = maak();
  let binnen = 0;
  deps.metSlot = (fn) => { binnen++; try { return fn(); } finally { binnen--; } };
  const oud = deps.opslag.fotoVoegToe;
  let gezien = 0;
  deps.opslag.fotoVoegToe = (rijen) => { assert.equal(binnen, 1); gezien++; oud(rijen); };
  zet(deps, jpeg(100));
  assert.equal(gezien, 1);
});

test('foto: een half geschreven of beschadigde foto wordt nooit getoond; de vorige blijft', () => {
  const deps = maak();
  zet(deps, jpeg(90000, 1));
  const oud = haal(deps);
  const alle = deps.opslag.fotoVoegToe;
  deps.opslag.fotoVoegToe = (rijen) => { alle(rijen.slice(0, 1)); throw new Error('schrijven stuk'); };
  assert.equal(zet(deps, jpeg(90000, 2)).ok, false);
  deps.cacheLeeg();
  assert.equal(haal(deps).v, oud.v);
  assert.equal(haal(deps).data, oud.data);
  assert.equal(config(deps).menu[0].foto, oud.v);
  // met de hand in een cel geknoeid: geen halve foto
  deps.fotos[1].data = deps.fotos[1].data.slice(0, 100);
  deps.cacheLeeg();
  assert.equal(haal(deps).ok, false);
});

test('foto ophalen: alleen foto\'s, niets uit andere tabbladen', () => {
  const deps = maak();
  zet(deps, jpeg(100));
  for (const p of [{ soort: 'Bestellingen' }, { soort: 'Instellingen', id: 'extras' }, { id: 'a b' }, { soort: '__proto__', id: 'constructor' }, { id: 'onbekend' }]) {
    const r = behandelGet(Object.assign({ actie: 'foto', soort: 'pizza', id: 'margherita' }, p), deps);
    assert.equal(r.ok, false);
    assert.deepEqual(Object.keys(r).sort(), ['code', 'ok']);
  }
});

test('foto: een kapot of ontbrekend tabblad breekt de bestelpagina niet', () => {
  const deps = maak();
  deps.opslag.fotoMeta = () => { throw new Error('stuk'); };
  const c = config(deps);
  assert.equal(c.ok, true);
  assert.equal(c.menu.length, 1);
  assert.equal(haal(deps).ok, false);
});

test('beheerLees geeft de foto-versies aan de keuken', () => {
  const deps = maak();
  assert.deepEqual(doe(deps, 'beheerLees').fotos, {});
  zet(deps, jpeg(100));
  assert.match(doe(deps, 'beheerLees').fotos['pizza-margherita'], /^[0-9a-f]{12}$/);
});

test('persoonlijke pagina: menu en extra\'s krijgen dezelfde foto-versies', () => {
  const deps = maak();
  const sleutel = 'abcdefghijklmnopqrstuvwx';
  deps.opslag.voegBestellingToe({ editie: '2027-01', nummer: 'P-001', naam: 'J', kwartier: '17:15', pizzas: { margherita: 1 }, extras: [], aantal: 1, totaalCenten: 900, status: 'besteld', betaald: false, sleutelHash: deps.hashVol(sleutel) });
  zet(deps, jpeg(100));
  zet(deps, webp(100), 'extra', 'burrata');
  const r = routeerPost_(JSON.stringify({ actie: 'eigenBekijken', nummer: 'P-001', sleutel }), deps);
  assert.equal(r.ok, true);
  assert.equal(r.menu[0].foto, haal(deps).v);
  assert.equal(r.extras[0].foto, haal(deps, 'extra', 'burrata').v);
});

/* ---------- het tabblad in de Sheet ---------- */

// Genoeg van SpreadsheetApp om te zien dat het tabblad vanzelf ontstaat en goed gevuld wordt.
function nepSpreadsheet() {
  const bladen = {};
  const maakBlad = (naam) => {
    const rijen = []; let max = 3; const tekst = {};
    const blad = {
      naam, rijen, tekst,
      getLastRow: () => rijen.length, getLastColumn: () => (rijen[0] ? rijen[0].length : 0),
      getMaxRows: () => max, getMaxColumns: () => 26, setFrozenRows() {},
      insertRowsAfter: (na, n) => { max += n; }, insertColumnsAfter() {},
      deleteRow: (n) => { assert.ok(max > 2, 'niet alle rijen verwijderen'); rijen.splice(n - 1, 1); max--; },
      getRange: (r, k, h, b) => {
        const hoog = h || 1, breed = b || 1;
        const bereik = {
          getValues: () => Array.from({ length: hoog }, (_, i) => Array.from({ length: breed }, (_, j) => (rijen[r - 1 + i] || [])[k - 1 + j] ?? '')),
          setValues: (w) => { assert.ok(r + hoog - 1 <= max, 'buiten het blad'); w.forEach((rij, i) => { const doel = rijen[r - 1 + i] || (rijen[r - 1 + i] = []); rij.forEach((x, j) => { doel[k - 1 + j] = x; }); }); return bereik; },
          setNumberFormat: (f) => { if (f === '@') tekst[k] = true; return bereik; },
          setFontWeight: () => bereik
        };
        return bereik;
      }
    };
    return blad;
  };
  return { bladen, getSheetByName: (n) => bladen[n] || null, insertSheet: (n) => (bladen[n] = maakBlad(n)) };
}

test('tabblad Fotos staat in de definities en wordt bij de eerste foto vanzelf gemaakt', () => {
  const def = tabbladDefinities().filter((t) => t.naam === 'Fotos')[0];
  assert.deepEqual(def.kolommen, ['soort', 'id', 'versie', 'deel', 'delen', 'lengte', 'data']);
  const ss = nepSpreadsheet();
  globalThis.SpreadsheetApp = { getActiveSpreadsheet: () => ss, flush() {} };
  try {
    const opslag = maakSheetOpslag_();
    assert.deepEqual(opslag.fotoMeta(), []);
    assert.equal(ss.bladen.Fotos, undefined, 'lezen maakt niets aan');
    const rij = (deel) => ({ soort: 'pizza', id: 'margherita', versie: '123e45678901', deel, delen: 5, lengte: 10, data: '~ab' });
    opslag.fotoVoegToe([0, 1, 2, 3, 4].map(rij));
    assert.deepEqual(ss.bladen.Fotos.rijen[0], def.kolommen);
    assert.deepEqual(Object.keys(ss.bladen.Fotos.tekst).map(Number).sort(), [1, 2, 3, 7]);
    const meta = opslag.fotoMeta();
    assert.deepEqual(meta.map((m) => [m.rij, m.deel, m.versie]), [[2, 0, '123e45678901'], [3, 1, '123e45678901'], [4, 2, '123e45678901'], [5, 3, '123e45678901'], [6, 4, '123e45678901']]);
    assert.equal(opslag.fotoData(2), '~ab');
    opslag.fotoVerwijder([2, 3, 4, 5, 6]);
    assert.deepEqual(opslag.fotoMeta(), []);
  } finally { delete globalThis.SpreadsheetApp; }
});
