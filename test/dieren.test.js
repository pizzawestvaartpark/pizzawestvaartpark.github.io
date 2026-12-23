const test = require('node:test'); const assert = require('node:assert/strict');
const { laadApp, maakNepDeps } = require('./hulp/nepdeps.js');
const app = laadApp();
const voor = (...namen) => app.stelDierenVoor(namen.map((ingredient) => ({ ingredient, hoeveelheid: 1 })));

test('voorstel: varken, rund, kip en vis uit de ingrediëntnamen', () => {
  for (const n of ['ham', 'Parmaham', 'salami Milano', 'salame piccante', 'Prosciutto Cotto', 'nduja', 'Italiaanse salsiccia', 'guanciale', 'pancetta']) assert.deepEqual(voor(n), ['varken'], n);
  for (const n of ['bresaola', 'gekruid rundergehakt', 'gehakt']) assert.deepEqual(voor(n), ['rund'], n);
  assert.deepEqual(voor('gekruide kip'), ['kip']);
  for (const n of ['ansjovis', 'tonijn', 'gerookte zalm']) assert.deepEqual(voor(n), ['vis'], n);
});

test('voorstel: geen valse treffers', () => {
  for (const n of ['kastanjechampignons', 'gehakte peterselie', 'kikkererwten', 'vegan salami', 'vegetarisch gehakt', 'pizzadeeg']) assert.deepEqual(voor(n), [], n);
  assert.deepEqual(voor('kipgehakt'), ['kip']);
  assert.deepEqual(voor('tonijn', 'kip', 'bresaola', 'ham', 'ham'), ['varken', 'rund', 'kip', 'vis']);
});

test('leesRecepten: zonder opgeslagen waarde geldt het voorstel; opgeslagen wint, ook "geen"', () => {
  const recept = (dier) => ({ id: 'x', naam: 'X', dieet: '', ingredienten: 'salami Milano 50', actief: true, dier });
  const lees = (dier) => app.leesRecepten([recept(dier)], []).recepten[0];
  for (const leeg of [undefined, '']) assert.deepEqual([lees(leeg).dieren, lees(leeg).dierenOpgeslagen], [['varken'], false]);
  assert.deepEqual([lees('rund').dieren, lees('rund').dierenOpgeslagen], [['rund'], true]);
  assert.deepEqual([lees('geen').dieren, lees('geen').dierenOpgeslagen], [[], true]);
  assert.deepEqual(lees('vis, varken,onzin').dieren, ['varken', 'vis']);
});

const basis = () => maakNepDeps({
  edities: [{ editie: '2027-01', actief: true, datum: '2027-01-23', eersteKwartier: '17:00', laatsteKwartier: '17:45', bestellenTot: '2027-01-21 23:59', adres: 'Straat 1' }],
  menu: [{ editie: '2027-01', id: 'salami', prijs: '9', actief: true, volgorde: 1 }],
  recepten: [{ id: 'salami', naam: 'Salami', dieet: '', ingredienten: 'salami Milano 50', actief: true }],
  ingredienten: [{ ingredient: 'salami Milano', eenheid: 'g' }]
});

test('publieke config geeft de dieren mee (ook het voorstel)', () => {
  assert.deepEqual(app.behandelGet({ actie: 'config' }, basis()).menu[0].dieren, ['varken']);
});

const sessie = (deps) => app.behandelKeuken({ actie: 'keukenInloggen', idToken: 'lokaal.lokaal.lokaal' }, deps).sessie;
const opslaan = (deps, extra) => app.behandelBeheer({
  actie: 'beheerReceptOpslaan', sessie: sessie(deps),
  recept: Object.assign({ id: 'salami', naam: 'Salami', dieet: '', ingredienten: 'salami Milano 50' }, extra)
}, deps);

test('recept opslaan bewaart de vinkjes; niets aangevinkt wordt "geen"; ontbrekend veld laat de waarde staan', () => {
  const deps = basis();
  const r = opslaan(deps, { dieren: ['vis', 'rund'] });
  assert.equal(deps.tabellen.Recepten[0].dier, 'rund,vis');
  assert.deepEqual([r.recepten[0].dieren, r.recepten[0].dierenOpgeslagen], [['rund', 'vis'], true]);
  opslaan(deps, {});
  assert.equal(deps.tabellen.Recepten[0].dier, 'rund,vis');
  opslaan(deps, { dieren: [] });
  assert.equal(deps.tabellen.Recepten[0].dier, 'geen');
});

test('recept opslaan: onbekende diersoort wordt geweigerd; vega met een dier geeft een waarschuwing', () => {
  const deps = basis();
  assert.equal(opslaan(deps, { dieren: ['paard'] }).code, 'ONGELDIG');
  const r = opslaan(deps, { dieet: 'vega', dieren: ['varken'] });
  assert.ok(r.waarschuwingen.some((w) => /vega.*varken/i.test(w)));
});

test('eigen bestelling geeft dieet en dieren per pizza', () => {
  const deps = basis();
  const sleutel = 'AbCdEfGhIjKlMnOpQrStUvWx';
  deps.opgeslagen.push({ editie: '2027-01', nummer: 'P-001', kwartier: '17:00', pizzas: { salami: 1 }, aantal: 1, totaalCenten: 900, status: 'besteld', sleutelHash: deps.hashVol(sleutel) });
  const r = app.behandelEigen({ actie: 'eigenBekijken', nummer: 'P-001', sleutel }, deps);
  assert.deepEqual(r.bestelling.pizzas[0].dieren, ['varken']);
});

// De Sheet-wrapper met een nep-SpreadsheetApp: een tabblad Recepten van vóór de kolom "dier" krijgt de kop er vanzelf bij.
function nepBlad(rijen) {
  const data = rijen.map((r) => r.slice());
  const breed = () => Math.max(0, ...data.map((r) => r.length));
  const bereik = (r, k, h = 1, b = 1) => {
    const o = {
      getValues: () => Array.from({ length: h }, (_, i) => Array.from({ length: b }, (_, j) => (data[r - 1 + i] || [])[k - 1 + j] ?? '')),
      setValues: (w) => { w.forEach((rij, i) => rij.forEach((v, j) => { (data[r - 1 + i] = data[r - 1 + i] || [])[k - 1 + j] = v; })); return o; },
      setValue: (v) => { (data[r - 1] = data[r - 1] || [])[k - 1] = v; },
      setFontWeight: () => o, setNumberFormat: () => o
    };
    return o;
  };
  return { data, getLastColumn: breed, getLastRow: () => data.length, getMaxColumns: () => 26, getMaxRows: () => 100, getRange: bereik, getDataRange: () => bereik(1, 1, data.length, breed()) };
}

test('Sheet zonder kolom dier: lezen werkt, schrijven zet eerst de kop erbij', () => {
  const blad = nepBlad([['id', 'naam', 'categorie', 'dieet', 'omschrijving', 'ingredienten', 'actief'], ['salami', 'Salami', '', '', '', 'salami 1', true]]);
  global.SpreadsheetApp = { getActiveSpreadsheet: () => ({ getSheetByName: () => blad }) };
  try {
    const opslag = app.maakSheetOpslag_();
    assert.equal(opslag.recepten()[0].dier, '');
    opslag.werkRijBij('Recepten', { id: 'salami' }, { dier: 'varken' });
    assert.equal(blad.data[0][7], 'dier');
    assert.equal(blad.data[1][7], 'varken');
    assert.equal(blad.data[1][1], 'Salami');
  } finally { delete global.SpreadsheetApp; }
});

test('pittig: voorstel uit de ingrediënten, opgeslagen keuze wint, dieren blijven gelijk', () => {
  const p = (...n) => app.stelPittigVoor(n.map((ingredient) => ({ ingredient })));
  for (const n of ['pikante salami', 'salame piccante', 'pittige olie', "'nduja", 'hot honey', 'chilivlokken']) assert.equal(p(n), true, n);
  for (const n of ['salami Milano', 'groene paprika', 'groene peper', 'zwarte peper']) assert.equal(p(n), false, n);
  const lees = (dier) => app.leesRecepten([{ id: 'x', naam: 'X', dieet: '', ingredienten: 'pikante salami 50', actief: true, dier }], []).recepten[0];
  assert.deepEqual([lees('').pittig, lees('').pittigOpgeslagen], [true, false]);
  assert.deepEqual([lees('varken').pittig, lees('varken').pittigOpgeslagen], [true, false]);
  assert.deepEqual([lees('varken,mild').pittig, lees('varken,mild').dieren], [false, ['varken']]);
  assert.deepEqual([lees('geen,pittig').pittig, lees('geen,pittig').dieren], [true, []]);
});

test('pittig opslaan: aan, uit, en een oude keukenpagina laat de keuze staan', () => {
  const deps = basis();
  opslaan(deps, { dieren: ['varken'], pittig: true });
  assert.equal(deps.tabellen.Recepten[0].dier, 'varken,pittig');
  assert.equal(app.behandelGet({ actie: 'config' }, deps).menu[0].pittig, true);
  opslaan(deps, { dieren: ['rund'] });
  assert.equal(deps.tabellen.Recepten[0].dier, 'rund,pittig');
  opslaan(deps, { dieren: [], pittig: false });
  assert.equal(deps.tabellen.Recepten[0].dier, 'geen,mild');
});

test('lijntjes opslaan: gekozen, geen, te veel, en een oude keukenpagina laat de keuze staan', () => {
  const deps = basis();
  const naam = app.parseIngredientRegels(deps.tabellen.Recepten[0].ingredienten).regels[0].ingredient;
  const menu = () => app.behandelGet({ actie: 'config' }, deps).menu[0].lijntjes;
  assert.equal(menu(), null);
  opslaan(deps, { lijntjes: [naam, 'zit er niet in'] });
  assert.equal(deps.tabellen.Recepten[0].lijntjes, naam);
  assert.deepEqual(menu(), [naam]);
  opslaan(deps, {});
  assert.deepEqual(menu(), [naam]);
  opslaan(deps, { lijntjes: [] });
  assert.equal(deps.tabellen.Recepten[0].lijntjes, 'geen');
  assert.deepEqual(menu(), []);
  const r = opslaan(deps, { lijntjes: ['a', 'b', 'c', 'd', 'e'] });
  if (r) assert.ok(r.fouten.lijntjes);
  assert.equal(deps.tabellen.Recepten[0].lijntjes, 'geen');
});
