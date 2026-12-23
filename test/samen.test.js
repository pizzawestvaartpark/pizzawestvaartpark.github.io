// Gemelde punten na het samenvoegen van keuken-extras en menukaart, en de nieuwe recepten (server en regels).
const test = require('node:test'); const assert = require('node:assert/strict');
const fs = require('node:fs'); const path = require('node:path'); const crypto = require('node:crypto');
const { laadApp, maakNepDeps } = require('./hulp/nepdeps.js');
const app = laadApp();
const { behandelGet, behandelPost, behandelKeuken, voorbeeldRijen, leesIngredienten, leesRecepten } = app;
const wortel = path.join(__dirname, '..');
const beheer = (verzoek, deps) => app.routeerPost_(JSON.stringify(verzoek), deps);

const editieRij = {
  editie: '2027-01', actief: true, titel: 'Pizza-avond', datum: '2027-01-23', eersteKwartier: '17:00', laatsteKwartier: '17:45',
  bestellenTot: '2027-01-21 23:59', zachteGrens: 20, hardeGrens: 30, maxPerBestelling: 8, tikkieUrl: '', adres: 'Palmkool 31', contactEmail: 'pizza@example.nl'
};
const menu = [{ editie: '2027-01', id: 'margherita', naam: 'Margherita', omschrijving: '', prijs: '9', uitgelicht: false, actief: true, volgorde: 1 }];
const best = (extra) => Object.assign({
  editie: '2027-01', nummer: 'P-001', moment: '2027-01-10T12:00:00.000Z', naam: 'Jansen', email: 'jan@example.nl', telefoon: '0612345678',
  kwartier: '17:15', pizzas: { margherita: 2 }, aantal: 2, totaalCenten: 1800, dieetwens: '', betaald: false, status: 'besteld', bron: 'site'
}, extra);
const maak = (o) => maakNepDeps(Object.assign({ edities: [editieRij], menu }, o));
const sessieVan = (deps) => behandelKeuken({ actie: 'keukenInloggen', idToken: 'lokaal.lokaal.lokaal' }, deps).sessie;

test('config geeft per kwartier een status en verklapt niet hoeveel er nog past', () => {
  const deps = maak({ bestellingen: [
    best({ nummer: 'P-001', kwartier: '17:15', aantal: 10 }), best({ nummer: 'P-002', kwartier: '17:30', aantal: 19 }), best({ nummer: 'P-003', kwartier: '17:45', aantal: 20 })
  ] });
  const k = behandelGet({ actie: 'config' }, deps).kwartieren;
  assert.deepEqual(k.map((x) => x.status), ['rustig', 'druk', 'druk', 'vol']);
  // 'vrij' blijft bestaan voor pagina's uit de cache, maar zegt alleen nog vol of niet vol
  assert.deepEqual(k.map((x) => x.vrij), [8, 8, 8, 0]);
  assert.deepEqual(k.map((x) => x.drukte), ['rustig', 'druk', 'druk', 'druk']);
});

test('past de bestelling niet meer in het kwartier, dan zegt de server dat duidelijk', () => {
  const deps = maak({ bestellingen: [best({ aantal: 19 })] });
  const r = behandelPost(JSON.stringify({ actie: 'bestellen', naam: 'Piet', email: 'piet@example.nl', telefoon: '0611111111', kwartier: '17:15', pizzas: { margherita: 3 }, dieetwens: '' }), deps);
  assert.equal(r.code, 'VOL');
  assert.equal(r.melding, 'In dat kwartier is niet genoeg plek meer voor 3 pizza\'s. Kies een ander kwartier of minder pizza\'s.');
});

test('terugzetten en opnieuw de oven in stuurt de ovenmail niet nog een keer', () => {
  const deps = maak({ bestellingen: [best(), best({ nummer: 'P-002', email: 'twee@example.nl' })] });
  const sessie = sessieVan(deps);
  const doe = (actie, nummer) => behandelKeuken({ actie, sessie, nummer }, deps);
  doe('keukenOven', 'P-001'); doe('keukenTerug', 'P-001'); doe('keukenOven', 'P-001');
  assert.deepEqual(deps.verstuurd.map((m) => m.aan), ['jan@example.nl']);
  assert.equal(deps.opgeslagen[0].status, 'in de oven');
  doe('keukenOven', 'P-002');
  assert.deepEqual(deps.verstuurd.map((m) => m.aan), ['jan@example.nl', 'twee@example.nl']);
});

test('mislukte ovenmail: na terugzetten wordt hij alsnog verstuurd', () => {
  const deps = maak({ bestellingen: [best()] });
  const sessie = sessieVan(deps);
  const echt = deps.mailer.stuur;
  deps.mailer.stuur = () => 'mislukt';
  behandelKeuken({ actie: 'keukenOven', sessie, nummer: 'P-001' }, deps);
  behandelKeuken({ actie: 'keukenTerug', sessie, nummer: 'P-001' }, deps);
  deps.mailer.stuur = echt;
  behandelKeuken({ actie: 'keukenOven', sessie, nummer: 'P-001' }, deps);
  assert.equal(deps.verstuurd.length, 1);
});

test('startvulling: burrata als ingrediënt per stuk met melk', () => {
  const rij = voorbeeldRijen().Ingredienten.find((i) => i.ingredient === 'burrata');
  assert.deepEqual(rij, { ingredient: 'burrata', eenheid: 'stuk', allergenen: 'melk', opmerking: '' });
});

test('er is maar één lijst van diersoorten (regels/dieren.js)', () => {
  const bestanden = ['regels', 'apps-script', 'site'].flatMap((m) => fs.readdirSync(path.join(wortel, m))
    .filter((n) => n.endsWith('.js') && !n.startsWith('regels_') && n !== 'config.js').map((n) => path.join(m, n)));
  const metLijst = bestanden.filter((b) => /['"]varken['"]\s*,\s*['"]rund['"]/.test(fs.readFileSync(path.join(wortel, b), 'utf8')));
  assert.deepEqual(metLijst, []);
  assert.deepEqual(app.extraDieren_(), [''].concat(app.DIEREN.map((d) => d.sleutel)));
});

test('eigen bestelling: per regel dieet en diersoorten inclusief de extra\'s', () => {
  const deps = maak({
    recepten: voorbeeldRijen().Recepten, ingredienten: voorbeeldRijen().Ingredienten,
    bestellingen: [best({
      sleutelHash: crypto.createHash('sha256').update('AbCdEfGhIjKlMnOpQrStUvWx').digest('hex'),
      extras: [{ pizza: 'margherita', aantal: 1, extras: [{ id: 'parmaham', naam: 'Parmaham', prijsCenten: 300, dier: 'varken' }] }]
    })]
  });
  const r = behandelPost(JSON.stringify({ actie: 'eigenBekijken', nummer: 'P-001', sleutel: 'AbCdEfGhIjKlMnOpQrStUvWx' }), deps);
  assert.deepEqual(r.bestelling.regels.map((x) => [x.extras, x.dieet, x.dieren]), [[[], 'vega', []], [['Parmaham'], '', ['varken']]]);
});

/* ---------- nieuwe recepten uit de startvulling ---------- */

const NIEUW = [
  ['vega', 'Giardino di Napoli', 'vega', [], ['San Marzano tomatensaus', 'fior di latte mozzarella', 'basilicum', 'groene paprika', 'kastanjechampignons', 'rode ui', 'Parmezaanse kaas']],
  ['tonijn', 'Tonno', '', ['vis'], ['San Marzano tomatensaus', 'fior di latte mozzarella', 'basilicum', 'tonijn', 'rode ui', 'Parmezaanse kaas']],
  ['pittige-salami', 'Diavola alla Cipolla', '', ['varken'], ['San Marzano tomatensaus', 'fior di latte mozzarella', 'basilicum', 'salame piccante', 'rode ui', 'Parmezaanse kaas']],
  ['bianca-prosciutto', 'Prosciutto e Funghi', '', ['varken'], ['mascarpone', 'provolone', 'kastanjechampignons', 'rode ui', 'Prosciutto Cotto', 'Parmezaanse kaas']],
  ['salsiccia', 'Salsiccia', '', ['varken'], ['San Marzano tomatensaus', 'fior di latte mozzarella', 'Italiaanse salsiccia', 'rode ui', 'groene paprika', 'Parmezaanse kaas']],
  ['bianca-funghi-burrata', 'Bianca Funghi e Burrata', 'vega', [], ['mascarpone', 'kastanjechampignons', 'burrata', 'rucola']]
];

test('startvulling: de zes nieuwe recepten met hun ingrediënten, dieet en diersoort', () => {
  const v = voorbeeldRijen();
  const ing = leesIngredienten(v.Ingredienten);
  const rec = leesRecepten(v.Recepten, ing.lijst);
  assert.deepEqual(rec.meldingen, []); assert.deepEqual(ing.meldingen, []);
  for (const [id, naam, dieet, dieren, namen] of NIEUW) {
    const r = rec.recepten.find((x) => x.id === id);
    assert.ok(r, id);
    assert.deepEqual([r.naam, r.dieet, r.dieren, r.regels.map((x) => x.ingredient)], [naam, dieet, dieren, ['pizzadeeg', ...namen, 'olijfolie']], id);
  }
  // diersoort als vinkje; bij de pittige salami alleen een voorstel
  assert.deepEqual(NIEUW.map(([id]) => rec.recepten.find((x) => x.id === id).dierenOpgeslagen), [false, true, false, true, true, false]);
  const van = (n) => v.Ingredienten.find((i) => i.ingredient === n);
  assert.deepEqual(['mascarpone', 'provolone', 'burrata', 'tonijn'].map((n) => van(n).allergenen), ['melk', 'melk', 'melk', 'vis']);
  for (const n of ['Prosciutto Cotto', 'Italiaanse salsiccia']) assert.equal(van(n).opmerking, 'etiket controleren');
});

// een Sheet van vóór deze uitbreiding, met eigen aanpassingen
function gevuldeSheet() {
  const v = voorbeeldRijen();
  const nieuwIds = NIEUW.map((n) => n[0]);
  const nieuwIng = ['burrata', 'tonijn', 'mascarpone', 'provolone'];
  const recepten = v.Recepten.filter((r) => !nieuwIds.includes(r.id));
  recepten[0] = Object.assign({}, recepten[0], { naam: 'Onze Marinara', actief: false });
  recepten.push({ id: 'vega', naam: 'Zelfgemaakte vega', categorie: '', dieet: 'vega', omschrijving: 'eigen', ingredienten: 'pizzadeeg 1', actief: true, dier: '' });
  const ingredienten = v.Ingredienten.filter((i) => !nieuwIng.includes(i.ingredient));
  ingredienten.push({ ingredient: 'Mascarpone', eenheid: 'g', allergenen: 'melk,soja', opmerking: 'eigen' });
  return maakNepDeps({ edities: [editieRij], menu, recepten, ingredienten });
}

test('beheerLees noemt wat er uit de startvulling ontbreekt', () => {
  const deps = gevuldeSheet();
  const r = beheer({ actie: 'beheerLees', sessie: sessieVan(deps) }, deps);
  assert.deepEqual(r.startAanvulling, {
    recepten: ['Tonno', 'Diavola alla Cipolla', 'Prosciutto e Funghi', 'Salsiccia', 'Bianca Funghi e Burrata'],
    ingredienten: ['burrata', 'tonijn', 'provolone']
  });
});

test('nieuwe recepten toevoegen: alleen wat ontbreekt, niets overschreven, niet op het menu; een tweede keer doet niets', () => {
  const deps = gevuldeSheet();
  const sessie = sessieVan(deps);
  const voor = JSON.parse(JSON.stringify({ r: deps.tabellen.Recepten, i: deps.tabellen.Ingredienten, m: deps.tabellen.Menu }));
  const r = beheer({ actie: 'beheerStartAanvullen', sessie }, deps);
  assert.equal(r.ok, true);
  assert.equal(r.toegevoegd.recepten.length, 5); assert.equal(r.toegevoegd.ingredienten.length, 3);
  assert.deepEqual(deps.tabellen.Recepten.slice(0, voor.r.length), voor.r);
  assert.deepEqual(deps.tabellen.Ingredienten.slice(0, voor.i.length), voor.i);
  assert.deepEqual(deps.tabellen.Menu, voor.m);
  assert.deepEqual(r.startAanvulling, { recepten: [], ingredienten: [] });
  // de bestaande Mascarpone van de organisator blijft de enige
  assert.equal(deps.tabellen.Ingredienten.filter((i) => i.ingredient.toLowerCase() === 'mascarpone').length, 1);
  const tweede = beheer({ actie: 'beheerStartAanvullen', sessie }, deps);
  assert.deepEqual(tweede.toegevoegd, { recepten: [], ingredienten: [] });
  assert.equal(deps.tabellen.Recepten.length, voor.r.length + 5);
});

test('nieuwe recepten toevoegen kan niet zonder inloggen', () => {
  const deps = gevuldeSheet();
  const n = deps.tabellen.Recepten.length;
  assert.equal(beheer({ actie: 'beheerStartAanvullen' }, deps).code, 'SESSIE');
  assert.equal(deps.tabellen.Recepten.length, n);
});

test('prosciutto cotto en salsiccia: allergenen gelden als onzeker tot het etiket gecontroleerd is', () => {
  const v = voorbeeldRijen();
  const rec = leesRecepten(v.Recepten, leesIngredienten(v.Ingredienten).lijst).recepten;
  for (const id of ['bianca-prosciutto', 'salsiccia']) assert.equal(rec.find((r) => r.id === id).allergenenOnzeker, true, id);
  assert.equal(rec.find((r) => r.id === 'bianca-funghi-burrata').allergenenOnzeker, false);
});
