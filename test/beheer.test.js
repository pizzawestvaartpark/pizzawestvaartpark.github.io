const test = require('node:test'); const assert = require('node:assert/strict');
const { laadApp, maakNepDeps } = require('./hulp/nepdeps.js');
const { behandelKeuken, behandelBeheer, routeerPost_ } = laadApp();

const editieRij = (extra) => Object.assign({
  editie: '2027-01', actief: true, titel: 'Pizza-avond', datum: '2027-01-23', eersteKwartier: '17:00', laatsteKwartier: '17:45',
  bestellenTot: '2027-01-21 23:59', zachteGrens: 20, hardeGrens: 30, maxPerBestelling: 8,
  tikkieUrl: 'https://tikkie.me/pay/geheim', adres: 'Palmkool 31', contactEmail: 'pizza@example.nl', maxPizzas: 40
}, extra);
const ingredienten = [
  { ingredient: 'pizzadeeg', eenheid: 'stuk', allergenen: 'gluten', opmerking: '' },
  { ingredient: 'fior di latte mozzarella', eenheid: 'g', allergenen: 'melk', opmerking: '' },
  { ingredient: 'basilicum', eenheid: 'g', allergenen: '', opmerking: '' },
  { ingredient: 'salami Milano', eenheid: 'g', allergenen: '', opmerking: 'etiket controleren' }
];
const recepten = [
  { id: 'margherita', naam: 'Margherita', categorie: 'Klassiek', dieet: 'vega', omschrijving: 'Tomaat', ingredienten: 'pizzadeeg 1; fior di latte mozzarella 100; basilicum 2', actief: true },
  { id: 'salami', naam: 'Salami', categorie: 'Klassiek', dieet: '', omschrijving: '', ingredienten: 'pizzadeeg 1; salami Milano 50', actief: true }
];
const menu = [
  { editie: '2027-01', id: 'margherita', naam: '', omschrijving: '', prijs: '9', uitgelicht: false, actief: true, volgorde: 1 },
  { editie: '2027-01', id: 'oud-ding', naam: 'Oud ding', omschrijving: 'Zonder recept', prijs: '8', uitgelicht: false, actief: true, volgorde: 2 }
];
const best = (extra) => Object.assign({
  editie: '2027-01', nummer: 'P-001', moment: '2027-01-10T12:00:00.000Z', naam: 'Jansen', email: 'jan@example.nl', telefoon: '0612345678',
  kwartier: '17:15', pizzas: { margherita: 2 }, aantal: 2, totaalCenten: 1800, dieetwens: '', betaald: false, status: 'besteld', bron: 'site', bedanktVerstuurd: false
}, extra);
const leden = () => [{ email: 'pizzawestvaartpark@gmail.com', naam: 'Beheer', actief: true }, { email: 'twee@example.nl', naam: 'Twee', actief: true }];
const maak = (o) => maakNepDeps(Object.assign({
  edities: [editieRij(), editieRij({ editie: '2027-03', actief: false, titel: 'Maart' })], menu, ingredienten, recepten, bestellingen: [best()], keukenleden: leden(),
  interesse: [{ email: 'a@example.nl', naam: 'A', sinds: '2027-01-01', sleutelHash: 'h1', actief: true }, { email: 'b@example.nl', naam: 'B', sinds: '2027-01-01', sleutelHash: 'h2', actief: false }]
}, o));
const sessies = new WeakMap();
const sessieVan = (deps) => { if (!sessies.has(deps)) sessies.set(deps, behandelKeuken({ actie: 'keukenInloggen', idToken: 'lokaal.lokaal.lokaal' }, deps).sessie); return sessies.get(deps); };
const doe = (actie, extra, deps) => behandelBeheer(Object.assign({ actie, sessie: sessieVan(deps) }, extra), deps);
const tab = (deps, naam) => deps.opslag.rijen(naam);
const rij = (deps, naam, veld, waarde) => tab(deps, naam).filter((r) => String(r[veld]) === waarde)[0];

const ALLE = [['beheerLees', {}], ['beheerEditieOpslaan', { editie: editieRij() }], ['beheerEditieActief', { editie: '2027-03' }], ['beheerGeenActief', {}], ['beheerReceptOpslaan', { recept: {} }],
  ['beheerReceptActief', { id: 'salami', actief: false }], ['beheerIngredientOpslaan', { ingredient: {} }], ['beheerIngredientVerwijderen', { ingredient: 'basilicum' }],
  ['beheerMenuOpslaan', { editie: '2027-01', regels: [] }], ['beheerLidOpslaan', { lid: { email: 'x@example.nl' } }], ['beheerLidActief', { email: 'twee@example.nl', actief: false }],
  ['beheerInteresseLijst', {}], ['keukenDashboard', {}], ['keukenHerinner', {}]];

test('alle beheeracties vereisen een geldige sessie en wijzigen dan niets', () => {
  const deps = maak();
  const voor = JSON.stringify([deps.tabellen, deps.opgeslagen]);
  ALLE.forEach(([actie, extra]) => {
    assert.equal(behandelBeheer(Object.assign({ actie }, extra), deps).code, 'SESSIE', actie);
    assert.equal(behandelBeheer(Object.assign({ actie, sessie: 'onzin.onzin' }, extra), deps).code, 'SESSIE', actie);
  });
  assert.equal(JSON.stringify([deps.tabellen, deps.opgeslagen]), voor);
  assert.equal(deps.verstuurd.length, 0);
  assert.equal(behandelBeheer({ actie: 'beheerOnbekend' }, deps).code, 'ONGELDIG');
  assert.equal(behandelBeheer(null, deps).code, 'ONGELDIG');
});

test('een uitgeschakeld lid verliest meteen de toegang', () => {
  const deps = maak();
  const s = sessieVan(deps);
  deps.tabellen.Keukenleden[0].actief = false;
  assert.equal(behandelBeheer({ actie: 'beheerLees', sessie: s }, deps).code, 'SESSIE');
});

test('routeerPost_ stuurt beheeracties, keukenDashboard en keukenHerinner naar beheer', () => {
  const deps = maak();
  const s = sessieVan(deps);
  assert.equal(routeerPost_(JSON.stringify({ actie: 'beheerLees', sessie: s }), deps).ok, true);
  assert.equal(routeerPost_(JSON.stringify({ actie: 'keukenDashboard', sessie: s }), deps).ok, true);
  assert.equal(routeerPost_(JSON.stringify({ actie: 'keukenHerinner', sessie: s }), deps).ok, true);
  assert.equal(routeerPost_(JSON.stringify({ actie: 'keukenOverzicht', sessie: s }), deps).ok, true);
});

test('alle schrijvende acties lopen in het slot, de leesacties niet', () => {
  const deps = maak();
  let diepte = 0; let gebruikt = 0;
  deps.metSlot = (fn) => { gebruikt++; diepte++; try { return fn(); } finally { diepte--; } };
  const ingeslot = [];
  const oud = deps.opslag.werkRijBij; const oudVoeg = deps.opslag.voegRijToe; const oudVerw = deps.opslag.verwijderRij;
  deps.opslag.werkRijBij = (...a) => { ingeslot.push(diepte); return oud(...a); };
  deps.opslag.voegRijToe = (...a) => { ingeslot.push(diepte); return oudVoeg(...a); };
  deps.opslag.verwijderRij = (...a) => { ingeslot.push(diepte); return oudVerw(...a); };
  doe('beheerEditieActief', { editie: '2027-03' }, deps);
  doe('beheerReceptOpslaan', { nieuw: true, recept: { id: 'nieuw-een', naam: 'Nieuw', categorie: 'Klassiek', dieet: '', ingredienten: 'basilicum 2' } }, deps);
  doe('beheerIngredientOpslaan', { nieuw: true, ingredient: { ingredient: 'kappertjes', eenheid: 'g', allergenen: [] } }, deps);
  doe('beheerIngredientVerwijderen', { ingredient: 'kappertjes' }, deps);
  doe('beheerMenuOpslaan', { editie: '2027-01', regels: [{ id: 'margherita', prijs: '10' }] }, deps);
  doe('beheerLidOpslaan', { lid: { email: 'drie@example.nl', naam: 'Drie' } }, deps);
  doe('beheerLidActief', { email: 'drie@example.nl', actief: false }, deps);
  doe('beheerReceptActief', { id: 'salami', actief: false }, deps);
  assert.ok(ingeslot.length >= 8 && ingeslot.every((d) => d >= 1), 'alle schrijfacties in het slot: ' + ingeslot);
  const voor = gebruikt;
  doe('beheerLees', {}, deps); doe('keukenDashboard', {}, deps); doe('beheerInteresseLijst', {}, deps);
  assert.equal(gebruikt, voor);
});

// ---- beheerLees ----

test('beheerLees: één antwoord met edities, recepten, ingrediënten, menu per editie, leden, interesse-aantal, allergenen en meldingen', () => {
  const deps = maak();
  const r = doe('beheerLees', {}, deps);
  assert.equal(r.ok, true);
  assert.equal(r.allergenen.length, 14);
  assert.deepEqual(r.allergenen[0], { sleutel: 'gluten', label: 'Gluten' });
  assert.deepEqual(r.categorieen, ['Klassiek', 'Deluxe special', 'Kinderen']);
  assert.equal(r.actieveEditie, '2027-01');
  assert.deepEqual(r.edities.map((e) => e.editie), ['2027-01', '2027-03']);
  const e = r.edities[0];
  assert.equal(e.bestellenTot, '2027-01-21 23:59'); assert.equal(e.datum, '2027-01-23'); assert.equal(e.maxPizzas, 40); assert.equal(e.actief, true);
  const m = r.recepten.filter((x) => x.id === 'margherita')[0];
  assert.equal(m.ingredienten, 'pizzadeeg 1; fior di latte mozzarella 100; basilicum 2');
  assert.deepEqual(m.allergenen, ['gluten', 'melk']);
  assert.deepEqual(m.regels[0], { ingredient: 'pizzadeeg', hoeveelheid: 1, bekend: true });
  const i = r.ingredienten.filter((x) => x.ingredient === 'salami Milano')[0];
  assert.equal(i.opmerking, 'etiket controleren'); assert.deepEqual(i.gebruiktIn, ['salami']);
  assert.deepEqual(r.menu['2027-01'].map((x) => [x.id, x.prijsCenten, x.receptBekend, x.naam]), [['margherita', 900, true, 'Margherita'], ['oud-ding', 800, false, 'Oud ding']]);
  assert.deepEqual(r.menu['2027-03'], []);
  assert.deepEqual(r.keukenleden.map((l) => [l.email, l.jij]), [['pizzawestvaartpark@gmail.com', true], ['twee@example.nl', false]]);
  assert.equal(r.interesseAantal, 1);
  assert.ok(r.meldingen.some((x) => /oud-ding/.test(x) && /receptenboek/.test(x)));
});

test('beheerLees werkt ook zonder actieve editie en met ontbrekende receptentabbladen', () => {
  const deps = maak({ edities: [editieRij({ actief: false })] });
  const r = doe('beheerLees', {}, deps);
  assert.equal(r.ok, true); assert.equal(r.actieveEditie, null);
  const kapot = maak();
  kapot.opslag.ingredienten = () => { throw new Error('geen tabblad'); };
  assert.equal(doe('beheerLees', {}, kapot).ok, true);
});

// ---- edities ----

test('beheerEditieOpslaan: bestaande editie wordt per rij bijgewerkt en actief blijft staan', () => {
  const deps = maak();
  const r = doe('beheerEditieOpslaan', { editie: editieRij({ titel: 'Nieuwe titel', maxPizzas: '', zachteGrens: '25', bestellenTot: '2027-01-22T20:30' }) }, deps);
  assert.equal(r.ok, true); assert.equal(r.opgeslagen, '2027-01');
  const x = rij(deps, 'Edities', 'editie', '2027-01');
  assert.equal(x.titel, 'Nieuwe titel'); assert.equal(x.maxPizzas, ''); assert.equal(x.zachteGrens, 25); assert.equal(x.bestellenTot, '2027-01-22 20:30'); assert.equal(x.actief, true);
  assert.equal(tab(deps, 'Edities').length, 2);
  assert.equal(r.edities[0].maxPizzas, null);
});

test('beheerEditieOpslaan: nieuwe editie krijgt actief FALSE; id moet kloppen en uniek zijn', () => {
  const deps = maak();
  const r = doe('beheerEditieOpslaan', { nieuw: true, editie: editieRij({ editie: '2027-05', titel: 'Mei', datum: '2027-05-15', bestellenTot: '2027-05-13 23:59' }) }, deps);
  assert.equal(r.ok, true);
  assert.equal(rij(deps, 'Edities', 'editie', '2027-05').actief, false);
  assert.equal(doe('beheerEditieOpslaan', { nieuw: true, editie: editieRij({ editie: '2027-05' }) }, deps).fouten.editie, 'Deze avond bestaat al.');
  assert.match(doe('beheerEditieOpslaan', { nieuw: true, editie: editieRij({ editie: 'A B' }) }, deps).fouten.editie, /kleine letters/);
  assert.match(doe('beheerEditieOpslaan', { nieuw: true, editie: editieRij({ editie: 'x' }) }, deps).fouten.editie, /2 tot 40/);
  assert.equal(doe('beheerEditieOpslaan', { editie: editieRij({ editie: 'bestaat-niet' }) }, deps).code, 'ONBEKEND');
});

test('beheerEditieOpslaan: fouten per veld in het Nederlands en niets opgeslagen', () => {
  const deps = maak();
  const voor = JSON.stringify(deps.tabellen.Edities);
  const r = doe('beheerEditieOpslaan', { editie: editieRij({ datum: 'morgen', bestellenTot: 'later', eersteKwartier: '17:10', laatsteKwartier: '', zachteGrens: 30, hardeGrens: 10, tikkieUrl: 'http://tikkie', adres: '', contactEmail: '', maxPizzas: 'veel', maxPerBestelling: 0 }) }, deps);
  assert.equal(r.ok, false); assert.equal(r.code, 'ONGELDIG');
  ['datum', 'bestellenTot', 'eersteKwartier', 'laatsteKwartier', 'hardeGrens', 'tikkieUrl', 'adres', 'contactEmail', 'maxPizzas', 'maxPerBestelling'].forEach((v) => assert.equal(typeof r.fouten[v], 'string', v));
  assert.match(r.fouten.tikkieUrl, /https/);
  assert.equal(JSON.stringify(deps.tabellen.Edities), voor);
});

test('beheerGeenActief: zet alle avonden uit; daarna is er geen actieve avond en blijft de keuken bereikbaar', () => {
  const deps = maak();
  const r = doe('beheerGeenActief', {}, deps);
  assert.equal(r.ok, true); assert.equal(r.actieveEditie, null);
  assert.equal(tab(deps, 'Edities').filter((e) => e.actief).length, 0);
  assert.equal(doe('keukenDashboard', {}, deps).editie, null);
  assert.equal(doe('beheerGeenActief', {}, deps).ok, true); // idempotent
});

test('beheerLees: menurij met recept toont de receptnaam, ook als de menurij een oude naam heeft (I-1)', () => {
  const deps = maak({ menu: [Object.assign({}, menu[0], { naam: 'Oude flyernaam' })] });
  assert.equal(doe('beheerLees', {}, deps).menu['2027-01'][0].naam, 'Margherita');
});

test('keukenDashboard en overzicht: pizza die van het menu is gehaald toont de receptnaam, anders de id (M-7)', () => {
  const deps = maak({ bestellingen: [best({ pizzas: { salami: 1, onbekend: 1 }, aantal: 2 })] });
  const d = doe('keukenDashboard', {}, deps);
  assert.deepEqual(d.perPizza.map((p) => p.naam).sort(), ['Salami', 'onbekend']);
  const o = behandelKeuken({ actie: 'keukenOverzicht', sessie: sessieVan(deps) }, deps);
  assert.deepEqual(o.kwartieren.filter((k) => k.bestellingen.length)[0].bestellingen[0].pizzas.map((p) => p.naam).sort(), ['Salami', 'onbekend']);
});

test('beheerEditieActief: precies één editie actief', () => {
  const deps = maak({ edities: [editieRij(), editieRij({ editie: '2027-03', actief: false }), editieRij({ editie: '2027-05', actief: true })] });
  const r = doe('beheerEditieActief', { editie: '2027-03' }, deps);
  assert.equal(r.ok, true); assert.equal(r.actieveEditie, '2027-03');
  assert.deepEqual(tab(deps, 'Edities').map((e) => [e.editie, e.actief]), [['2027-01', false], ['2027-03', true], ['2027-05', false]]);
  assert.equal(doe('beheerEditieActief', { editie: 'nee' }, deps).code, 'ONBEKEND');
  assert.equal(tab(deps, 'Edities').filter((e) => e.actief).length, 1);
});

// ---- recepten ----

test('beheerReceptOpslaan: nieuw recept met tekst; regels worden genormaliseerd, typfouten geven een waarschuwing', () => {
  const deps = maak();
  const r = doe('beheerReceptOpslaan', { nieuw: true, recept: { id: 'quattro', naam: ' Quattro ', categorie: 'Deluxe special', dieet: 'vega', omschrijving: 'Kaas', ingredienten: 'pizzadeeg; Mozarella 100; BASILICUM 2g; fior di latte mozzarella 80' } }, deps);
  assert.equal(r.ok, true);
  const x = rij(deps, 'Recepten', 'id', 'quattro');
  assert.equal(x.naam, 'Quattro'); assert.equal(x.actief, true);
  assert.equal(x.ingredienten, 'pizzadeeg 1; Mozarella 100; basilicum 2; fior di latte mozzarella 80');
  assert.ok(r.waarschuwingen.some((w) => /Mozarella/.test(w) && /ingrediëntenlijst/.test(w)));
  assert.ok(r.waarschuwingen.some((w) => /pizzadeeg/.test(w) && /hoeveelheid/.test(w)));
  assert.ok(r.meldingen.some((w) => /Mozarella/.test(w)));
});

test('beheerReceptOpslaan: lijst [{ingredient, hoeveelheid}] wordt de tekstvorm', () => {
  const deps = maak();
  const r = doe('beheerReceptOpslaan', { nieuw: true, recept: { id: 'lijst-een', naam: 'Lijst', categorie: 'Kinderen', dieet: '', ingredienten: [{ ingredient: 'pizzadeeg', hoeveelheid: 1 }, { ingredient: 'basilicum', hoeveelheid: '2,5' }] } }, deps);
  assert.equal(r.ok, true);
  assert.equal(rij(deps, 'Recepten', 'id', 'lijst-een').ingredienten, 'pizzadeeg 1; basilicum 2.5');
  const slecht = doe('beheerReceptOpslaan', { nieuw: true, recept: { id: 'lijst-twee', naam: 'L', categorie: 'Klassiek', ingredienten: [{ ingredient: '', hoeveelheid: 1 }] } }, deps);
  assert.equal(slecht.code, 'ONGELDIG'); assert.match(slecht.fouten.ingredienten, /Regel 1/);
  assert.equal(doe('beheerReceptOpslaan', { nieuw: true, recept: { id: 'lijst-drie', naam: 'L', categorie: 'Klassiek', ingredienten: [{ ingredient: 'basilicum', hoeveelheid: 0 }] } }, deps).code, 'ONGELDIG');
});

test('beheerReceptOpslaan: validatie van id, naam, categorie, dieet en ingrediënten', () => {
  const deps = maak();
  const r = doe('beheerReceptOpslaan', { nieuw: true, recept: { id: 'Margherita', naam: '', categorie: 'Pasta', dieet: 'pesco', ingredienten: '' } }, deps);
  assert.equal(r.code, 'ONGELDIG');
  ['id', 'naam', 'dieet', 'ingredienten'].forEach((v) => assert.equal(typeof r.fouten[v], 'string', v));
  assert.equal(doe('beheerReceptOpslaan', { nieuw: true, recept: { id: 'margherita', naam: 'x', categorie: 'Klassiek', ingredienten: 'basilicum 1' } }, deps).fouten.id, 'Dit id bestaat al.');
  assert.equal(doe('beheerReceptOpslaan', { recept: { id: 'bestaat-niet', naam: 'x', categorie: 'Klassiek', ingredienten: 'basilicum 1' } }, deps).code, 'ONBEKEND');
  assert.equal(tab(deps, 'Recepten').length, 2);
});

test('beheerReceptOpslaan: bestaand recept wordt in de rij bijgewerkt (id en actief blijven)', () => {
  const deps = maak();
  const r = doe('beheerReceptOpslaan', { recept: { id: 'salami', naam: 'Salami speciaal', categorie: 'Deluxe special', dieet: '', omschrijving: 'Nieuw', ingredienten: 'pizzadeeg 1; salami Milano 60' } }, deps);
  assert.equal(r.ok, true);
  const x = rij(deps, 'Recepten', 'id', 'salami');
  assert.equal(x.naam, 'Salami speciaal'); assert.equal(x.actief, true); assert.equal(x.ingredienten, 'pizzadeeg 1; salami Milano 60');
  assert.equal(tab(deps, 'Recepten').length, 2);
});

test('beheerReceptActief zet een recept aan of uit', () => {
  const deps = maak();
  assert.equal(doe('beheerReceptActief', { id: 'salami', actief: false }, deps).ok, true);
  assert.equal(rij(deps, 'Recepten', 'id', 'salami').actief, false);
  assert.equal(doe('beheerReceptActief', { id: 'salami', actief: 'ja' }, deps).code, 'ONGELDIG');
  assert.equal(doe('beheerReceptActief', { id: 'weg', actief: true }, deps).code, 'ONBEKEND');
});

// ---- ingrediënten ----

test('beheerIngredientOpslaan: nieuw, bijwerken, allergenen als lijst of tekst, validatie', () => {
  const deps = maak();
  assert.equal(doe('beheerIngredientOpslaan', { nieuw: true, ingredient: { ingredient: 'pesto', eenheid: 'g', allergenen: ['noten', 'melk', 'melk'], opmerking: 'let op' } }, deps).ok, true);
  assert.deepEqual(rij(deps, 'Ingredienten', 'ingredient', 'pesto'), { ingredient: 'pesto', eenheid: 'g', allergenen: 'melk,noten', opmerking: 'let op' });
  assert.equal(doe('beheerIngredientOpslaan', { ingredient: { ingredient: 'PESTO', eenheid: 'ml', allergenen: 'soja, sesam' } }, deps).ok, true);
  const bij = rij(deps, 'Ingredienten', 'ingredient', 'pesto');
  assert.equal(bij.eenheid, 'ml'); assert.equal(bij.allergenen, 'soja,sesam'); assert.equal(bij.opmerking, '');
  assert.equal(tab(deps, 'Ingredienten').length, 5);
  assert.equal(doe('beheerIngredientOpslaan', { nieuw: true, ingredient: { ingredient: 'pesto', eenheid: 'g' } }, deps).fouten.ingredient, 'Dit ingrediënt staat al in de lijst.');
  const slecht = doe('beheerIngredientOpslaan', { nieuw: true, ingredient: { ingredient: '', eenheid: 'kilo', allergenen: 'lactose' } }, deps);
  ['ingredient', 'eenheid', 'allergenen'].forEach((v) => assert.equal(typeof slecht.fouten[v], 'string', v));
  assert.equal(doe('beheerIngredientOpslaan', { nieuw: true, ingredient: { ingredient: 'a; b', eenheid: 'g' } }, deps).code, 'ONGELDIG');
  assert.equal(doe('beheerIngredientOpslaan', { ingredient: { ingredient: 'bestaat niet', eenheid: 'g' } }, deps).code, 'ONBEKEND');
});

test('beheerIngredientVerwijderen: geweigerd als een recept het gebruikt (ook een inactief recept), anders weg', () => {
  const deps = maak();
  const nee = doe('beheerIngredientVerwijderen', { ingredient: 'Basilicum' }, deps);
  assert.equal(nee.ok, false); assert.equal(nee.code, 'IN_GEBRUIK'); assert.deepEqual(nee.recepten, ['Margherita']);
  assert.equal(tab(deps, 'Ingredienten').length, 4);
  doe('beheerReceptActief', { id: 'margherita', actief: false }, deps);
  assert.equal(doe('beheerIngredientVerwijderen', { ingredient: 'basilicum' }, deps).code, 'IN_GEBRUIK');
  doe('beheerIngredientOpslaan', { nieuw: true, ingredient: { ingredient: 'kappertjes', eenheid: 'g' } }, deps);
  assert.equal(doe('beheerIngredientVerwijderen', { ingredient: 'kappertjes' }, deps).ok, true);
  assert.equal(tab(deps, 'Ingredienten').length, 4);
  assert.equal(doe('beheerIngredientVerwijderen', { ingredient: 'kappertjes' }, deps).code, 'ONBEKEND');
});

// ---- menu ----

test('beheerMenuOpslaan: regels per rij bijwerken, nieuwe toevoegen, ontbrekende van het menu af; eigen tekst blijft', () => {
  const deps = maak();
  const r = doe('beheerMenuOpslaan', { editie: '2027-01', regels: [{ id: 'salami', prijs: '10,50', uitgelicht: true }, { id: 'margherita', prijs: 9.5, actief: true, volgorde: 5 }] }, deps);
  assert.equal(r.ok, true);
  const rijen = tab(deps, 'Menu');
  assert.equal(rijen.length, 3);
  const s = rij(deps, 'Menu', 'id', 'salami');
  assert.deepEqual([s.editie, s.prijs, s.uitgelicht, s.actief, s.volgorde, s.naam], ['2027-01', 10.5, true, true, 1, '']);
  const m = rij(deps, 'Menu', 'id', 'margherita');
  assert.deepEqual([m.prijs, m.volgorde], [9.5, 5]);
  assert.equal(rij(deps, 'Menu', 'id', 'oud-ding').actief, false);
  assert.equal(rij(deps, 'Menu', 'id', 'oud-ding').naam, 'Oud ding');
  assert.deepEqual(r.menu['2027-01'].filter((x) => x.actief).map((x) => [x.id, x.prijsCenten]), [['salami', 1050], ['margherita', 950]]);
  // en het menu werkt voor de bestelpagina
  assert.equal(doe('keukenDashboard', {}, deps).ok, true);
});

test('beheerMenuOpslaan: bestaande regel zonder recept mag blijven; onbekend recept, dubbel en prijs worden geweigerd', () => {
  const deps = maak();
  assert.equal(doe('beheerMenuOpslaan', { editie: '2027-01', regels: [{ id: 'oud-ding', prijs: '8' }] }, deps).ok, true);
  const voor = JSON.stringify(deps.tabellen.Menu);
  const r = doe('beheerMenuOpslaan', { editie: '2027-01', regels: [{ id: 'bestaat-niet', prijs: '9' }, { id: 'salami', prijs: 'gratis' }, { id: 'salami', prijs: '9' }] }, deps);
  assert.equal(r.code, 'ONGELDIG');
  assert.equal(typeof r.fouten['regels.0.id'], 'string'); assert.equal(typeof r.fouten['regels.1.prijs'], 'string'); assert.equal(typeof r.fouten['regels.2.id'], 'string');
  assert.equal(JSON.stringify(deps.tabellen.Menu), voor);
  assert.equal(doe('beheerMenuOpslaan', { editie: 'weg', regels: [] }, deps).code, 'ONBEKEND');
  assert.equal(doe('beheerMenuOpslaan', { editie: '2027-01', regels: 'x' }, deps).code, 'ONGELDIG');
});

test('Review Focus 4: twee leden bewerken kort na elkaar het menu: laatste wint, geen dubbele of kapotte rijen', () => {
  const deps = maak();
  const a = { editie: '2027-01', regels: [{ id: 'margherita', prijs: '9' }, { id: 'salami', prijs: '11' }] };
  const b = { editie: '2027-01', regels: [{ id: 'margherita', prijs: '12' }, { id: 'salami', prijs: '11', uitgelicht: true }] };
  doe('beheerMenuOpslaan', a, deps); doe('beheerMenuOpslaan', b, deps);
  const rijen = tab(deps, 'Menu').filter((m) => m.editie === '2027-01');
  assert.equal(rijen.length, 3);
  assert.equal(new Set(rijen.map((m) => m.id)).size, 3);
  assert.equal(rij(deps, 'Menu', 'id', 'margherita').prijs, 12);
  assert.equal(rij(deps, 'Menu', 'id', 'salami').uitgelicht, true);
  // en recepten: twee bewerkingen van hetzelfde recept geven nog steeds één rij
  const recept = (naam) => ({ recept: { id: 'salami', naam, categorie: 'Klassiek', ingredienten: 'pizzadeeg 1' } });
  doe('beheerReceptOpslaan', recept('Eerste'), deps); doe('beheerReceptOpslaan', recept('Tweede'), deps);
  assert.equal(tab(deps, 'Recepten').filter((r) => r.id === 'salami').length, 1);
  assert.equal(rij(deps, 'Recepten', 'id', 'salami').naam, 'Tweede');
});

// ---- keukenleden ----

test('beheerLidOpslaan: nieuw lid (kleine letters, actief), bestaand lid krijgt een nieuwe naam, ongeldig adres geweigerd', () => {
  const deps = maak();
  assert.equal(doe('beheerLidOpslaan', { lid: { email: ' Drie@Example.NL ', naam: 'Drie' } }, deps).ok, true);
  assert.deepEqual(rij(deps, 'Keukenleden', 'naam', 'Drie'), { email: 'drie@example.nl', naam: 'Drie', actief: true });
  doe('beheerLidOpslaan', { lid: { email: 'DRIE@example.nl', naam: 'Derde' } }, deps);
  assert.equal(tab(deps, 'Keukenleden').length, 3);
  assert.equal(rij(deps, 'Keukenleden', 'email', 'drie@example.nl').naam, 'Derde');
  assert.equal(doe('beheerLidOpslaan', { lid: { email: 'geen-adres', naam: 'x' } }, deps).code, 'ONGELDIG');
  assert.equal(doe('beheerLidOpslaan', { lid: { email: '', naam: 'x' } }, deps).code, 'ONGELDIG');
});

test('beheerLidActief: jezelf en het laatste actieve lid zijn niet uit te zetten; een ander wel, en weer aan', () => {
  const deps = maak();
  const zelf = doe('beheerLidActief', { email: 'PizzaWestvaartpark@gmail.com', actief: false }, deps);
  assert.equal(zelf.ok, false); assert.equal(zelf.code, 'NIET_TOEGESTAAN');
  assert.equal(rij(deps, 'Keukenleden', 'naam', 'Beheer').actief, true);
  assert.equal(doe('beheerLidActief', { email: 'twee@example.nl', actief: false }, deps).ok, true);
  assert.equal(rij(deps, 'Keukenleden', 'naam', 'Twee').actief, false);
  assert.equal(doe('beheerLidActief', { email: 'twee@example.nl', actief: true }, deps).ok, true);
  assert.equal(rij(deps, 'Keukenleden', 'naam', 'Twee').actief, true);
  assert.equal(doe('beheerLidActief', { email: 'weg@example.nl', actief: false }, deps).code, 'ONBEKEND');
  assert.equal(doe('beheerLidActief', { email: 'twee@example.nl', actief: 'nee' }, deps).code, 'ONGELDIG');
});

test('beheerLidActief: het laatste actieve lid blijft, ook als de aanroeper een ander lid is', () => {
  const deps = maak({ keukenleden: [{ email: 'pizzawestvaartpark@gmail.com', naam: 'Beheer', actief: true }, { email: 'twee@example.nl', naam: 'Twee', actief: false }] });
  // het enige actieve lid is de aanroeper: dat is "jezelf"; een inactief lid uitzetten mag altijd en verandert niets aan het aantal
  assert.equal(doe('beheerLidActief', { email: 'twee@example.nl', actief: false }, deps).ok, true);
  assert.equal(doe('beheerLidActief', { email: 'pizzawestvaartpark@gmail.com', actief: false }, deps).code, 'NIET_TOEGESTAAN');
});

// ---- interesse ----

test('beheerInteresseLijst geeft alleen actieve e-mailadressen, en het log bevat ze niet', () => {
  const deps = maak();
  const r = doe('beheerInteresseLijst', {}, deps);
  assert.deepEqual(r, { ok: true, emails: ['a@example.nl'], aantal: 1 });
  assert.ok(!JSON.stringify(deps.logregels).includes('example.nl'));
});

// ---- logs ----

test('logregels van beheer bevatten alleen soort, actie en id: geen e-mail, naam of telefoon', () => {
  const deps = maak();
  doe('beheerLidOpslaan', { lid: { email: 'geheim@example.nl', naam: 'Geheime Naam' } }, deps);
  doe('beheerLidActief', { email: 'geheim@example.nl', actief: false }, deps);
  doe('beheerInteresseLijst', {}, deps);
  doe('beheerReceptOpslaan', { nieuw: true, recept: { id: 'log-test', naam: 'Log', categorie: 'Klassiek', ingredienten: 'basilicum 1' } }, deps);
  doe('keukenHerinner', {}, deps);
  const log = deps.logregels.filter((l) => l.soort === 'beheer');
  assert.deepEqual(log.map((l) => l.melding), ['beheerLidOpslaan', 'beheerLidActief', 'beheerInteresseLijst', 'beheerReceptOpslaan log-test', 'keukenHerinner']);
  const alles = JSON.stringify(deps.logregels);
  ['example.nl', 'Geheime', 'jan@', 'Jansen', '0612345678'].forEach((s) => assert.ok(!alles.includes(s), s));
});

// ---- dashboard ----

test('keukenDashboard: verkocht, maximum, omzet, ontvangen, open, per pizza, per kwartier, inkoop, deegballen en drukste kwartier', () => {
  const deps = maak({ bestellingen: [
    best(),
    best({ nummer: 'P-002', kwartier: '17:30', pizzas: { margherita: 1, salami: 3 }, aantal: 4, totaalCenten: 3600, betaald: true }),
    best({ nummer: 'P-003', kwartier: '17:30', pizzas: { salami: 5 }, aantal: 5, totaalCenten: 4500, status: 'geannuleerd' }),
    best({ nummer: 'P-004', editie: '2027-03' })
  ] });
  const d = doe('keukenDashboard', {}, deps);
  assert.equal(d.ok, true); assert.equal(d.editie, '2027-01');
  assert.equal(d.verkocht, 6); assert.equal(d.maximum, 40); assert.equal(d.resterend, 34); assert.equal(d.bestellingen, 2);
  assert.equal(d.omzetCenten, 5400); assert.equal(d.ontvangenCenten, 3600); assert.equal(d.openCenten, 1800);
  assert.deepEqual(d.perPizza, [{ id: 'margherita', naam: 'Margherita', aantal: 3 }, { id: 'salami', naam: 'Salami', aantal: 3 }]);
  assert.deepEqual(d.perKwartier.map((k) => [k.kwartier, k.bezet, k.zacht, k.hard]), [['17:00', 0, 20, 30], ['17:15', 2, 20, 30], ['17:30', 4, 20, 30], ['17:45', 0, 20, 30]]);
  assert.deepEqual(d.drukstKwartier, { kwartier: '17:30', label: '17:30–17:45', bezet: 4 });
  assert.equal(d.deegballen, 6);
  assert.deepEqual(d.inkooplijst.filter((i) => i.ingredient === 'pizzadeeg' || i.ingredient === 'salami Milano'), [{ ingredient: 'pizzadeeg', eenheid: 'stuk', totaal: 6 }, { ingredient: 'salami Milano', eenheid: 'g', totaal: 150 }]);
  assert.equal(typeof d.bijgewerktOp, 'string');
});

test('keukenDashboard: zonder maximum is maximum null; zonder bestellingen geen drukste kwartier; zonder editie GEEN_EDITIE', () => {
  const deps = maak({ edities: [editieRij({ maxPizzas: '' })], bestellingen: [] });
  const d = doe('keukenDashboard', {}, deps);
  assert.equal(d.maximum, null); assert.equal(d.resterend, null); assert.equal(d.drukstKwartier, null); assert.equal(d.verkocht, 0); assert.deepEqual(d.inkooplijst, []);
  const geen = doe('keukenDashboard', {}, maak({ edities: [editieRij({ actief: false })] }));
  assert.equal(geen.ok, true); assert.equal(geen.editie, null); assert.equal(geen.verkocht, 0); assert.equal(geen.maximum, null);
  assert.deepEqual([geen.perPizza, geen.perKwartier, geen.inkooplijst], [[], [], []]); assert.equal(geen.drukstKwartier, null);
});

test('zonder actieve editie werken alle beheeracties; categorie is optioneel', () => {
  const deps = maak({ edities: [editieRij({ actief: false })] });
  const l = doe('beheerLees', {}, deps);
  assert.equal(l.ok, true); assert.equal(l.actieveEditie, null);
  assert.equal(doe('beheerReceptOpslaan', { nieuw: true, recept: { id: 'zonder-cat', naam: 'Z', dieet: '', ingredienten: 'basilicum 1' } }, deps).ok, true);
  assert.equal(rij(deps, 'Recepten', 'id', 'zonder-cat').categorie, '');
  doe('beheerReceptOpslaan', { recept: { id: 'salami', naam: 'Salami', ingredienten: 'pizzadeeg 1' } }, deps);
  assert.equal(rij(deps, 'Recepten', 'id', 'salami').categorie, 'Klassiek');
  assert.equal(doe('beheerEditieActief', { editie: '2027-01' }, deps).actieveEditie, '2027-01');
  assert.equal(doe('beheerInteresseLijst', {}, deps).ok, true);
  assert.equal(doe('beheerMenuOpslaan', { editie: '2027-01', regels: [{ id: 'salami', prijs: '9' }] }, deps).ok, true);
  assert.equal(doe('beheerLidOpslaan', { lid: { email: 'x@example.nl', naam: 'X' } }, deps).ok, true);
  assert.equal(doe('keukenHerinner', {}, maak({ edities: [editieRij({ actief: false })] })).code, 'GEEN_EDITIE');
});

test('beheerEditieActief weigert een editie met fouten; keukenHerinner weigert een niet-tekst nummer', () => {
  const deps = maak({ edities: [editieRij(), editieRij({ editie: '2027-03', actief: false, tikkieUrl: '', adres: '' })] });
  const r = doe('beheerEditieActief', { editie: '2027-03' }, deps);
  assert.equal(r.code, 'ONGELDIG'); assert.equal(typeof r.fouten.tikkieUrl, 'string'); assert.equal(typeof r.fouten.adres, 'string');
  assert.deepEqual(tab(deps, 'Edities').map((e) => e.actief), [true, false]);
  [5, [], {}, true].forEach((n) => assert.equal(doe('keukenHerinner', { nummer: n }, deps).code, 'ONGELDIG'));
  assert.equal(deps.verstuurd.length, 0);
  assert.equal(doe('keukenHerinner', { nummer: null }, deps).verstuurd, 1);
});

test('maxPizzas leeg = geen maximum bij opslaan en in het dashboard', () => {
  const deps = maak();
  doe('beheerEditieOpslaan', { editie: editieRij({ maxPizzas: null }) }, deps);
  assert.equal(doe('keukenDashboard', {}, deps).maximum, null);
});

// ---- herinnering ----

test('keukenHerinner: alleen niet-betaalde, niet-geannuleerde bestellingen met e-mail; mail met bedrag en Tikkie', () => {
  const deps = maak({ bestellingen: [
    best(), best({ nummer: 'P-002', betaald: true }), best({ nummer: 'P-003', status: 'geannuleerd' }), best({ nummer: 'P-004', email: '' }),
    best({ nummer: 'P-005', email: 'piet@example.nl', status: 'opgehaald', totaalCenten: 950 })
  ] });
  const r = doe('keukenHerinner', {}, deps);
  assert.deepEqual(r, { ok: true, verstuurd: 2, mislukt: 0 });
  assert.deepEqual(deps.verstuurd.map((m) => m.aan).sort(), ['jan@example.nl', 'piet@example.nl']);
  const m = deps.verstuurd.filter((x) => x.aan === 'piet@example.nl')[0];
  assert.equal(m.onderwerp, 'Herinnering: betaal je pizza\'s P-005');
  assert.match(m.html, /€ 9,50/); assert.match(m.html, /https:\/\/tikkie\.me\/pay\/geheim/);
  assert.equal(deps.opgeslagen.filter((b) => b.herinnerdOp).length, 2);
  assert.equal(deps.opgeslagen.filter((b) => b.nummer === 'P-002')[0].herinnerdOp, undefined);
});

test('keukenHerinner zonder https-link in de editie laat de link weg', () => {
  const deps = maak({ edities: [editieRij({ tikkieUrl: 'javascript:alert(1)' })] });
  assert.equal(doe('keukenHerinner', {}, deps).verstuurd, 1);
  assert.ok(!/href/.test(deps.verstuurd[0].html)); assert.ok(!/javascript/.test(deps.verstuurd[0].html));
});

test('Review Focus 5: tweede herinnering kort na de eerste verstuurt 0 mails; na 12 uur weer wel', () => {
  let nu = new Date('2027-01-10T12:00:00Z');
  const deps = maak();
  deps.nu = () => nu;
  assert.equal(doe('keukenHerinner', {}, deps).verstuurd, 1);
  assert.equal(doe('keukenHerinner', {}, deps).verstuurd, 0);
  nu = new Date('2027-01-10T23:59:00Z');
  assert.equal(doe('keukenHerinner', {}, deps).verstuurd, 0);
  nu = new Date('2027-01-11T00:00:00Z');
  assert.equal(doe('keukenHerinner', {}, deps).verstuurd, 1);
  assert.equal(deps.verstuurd.length, 2);
});

test('keukenHerinner: mislukte mail zet herinnerdOp terug zodat opnieuw proberen kan; verzonden mails buiten het slot', () => {
  const deps = maak({ mailFout: true });
  let inSlot = 0; let mailInSlot = false;
  deps.metSlot = (fn) => { inSlot++; try { return fn(); } finally { inSlot--; } };
  const stuur = deps.mailer.stuur;
  deps.mailer.stuur = (m) => { if (inSlot > 0) mailInSlot = true; return stuur(m); };
  const r = doe('keukenHerinner', {}, deps);
  assert.deepEqual(r, { ok: true, verstuurd: 0, mislukt: 1 });
  assert.equal(mailInSlot, false);
  assert.ok(!deps.opgeslagen[0].herinnerdOp);
  const gewoon = maak();
  let slot2 = 0; let binnen = false;
  gewoon.metSlot = (fn) => { slot2++; try { return fn(); } finally { slot2--; } };
  const s2 = gewoon.mailer.stuur;
  gewoon.mailer.stuur = (m) => { if (slot2 > 0) binnen = true; return s2(m); };
  assert.equal(doe('keukenHerinner', {}, gewoon).verstuurd, 1);
  assert.equal(binnen, false);
});

test('keukenHerinner met nummer: alleen die bestelling; onbekend nummer geeft ONBEKEND', () => {
  const deps = maak({ bestellingen: [best(), best({ nummer: 'P-002', email: 'piet@example.nl' })] });
  assert.equal(doe('keukenHerinner', { nummer: 'P-002' }, deps).verstuurd, 1);
  assert.deepEqual(deps.verstuurd.map((m) => m.aan), ['piet@example.nl']);
  assert.equal(doe('keukenHerinner', { nummer: 'P-099' }, deps).code, 'ONBEKEND');
  assert.equal(doe('keukenHerinner', {}, maak({ edities: [editieRij({ actief: false })] })).code, 'GEEN_EDITIE');
});

// ---- keukenOverzicht: whatsapp en herinnerdOp ----

test('keukenOverzicht: per bestelling een WhatsApp-link (of null) en herinnerdOp', () => {
  const deps = maak({ bestellingen: [
    best({ herinnerdOp: '2027-01-10T11:00:00.000Z' }), best({ nummer: 'P-002', telefoon: '' }), best({ nummer: 'P-003', status: 'geannuleerd' })
  ] });
  const o = behandelKeuken({ actie: 'keukenOverzicht', sessie: sessieVan(deps) }, deps);
  const lijst = o.kwartieren.filter((k) => k.kwartier === '17:15')[0].bestellingen;
  const b1 = lijst.filter((b) => b.nummer === 'P-001')[0];
  assert.equal(b1.whatsapp, 'https://wa.me/31612345678?text=' + encodeURIComponent('Hoi Jansen! Je pizza\'s (P-001) gaan nu de oven in 🍕 Over een paar minuten liggen ze klaar bij Palmkool 31.'));
  assert.equal(b1.herinnerdOp, '2027-01-10T11:00:00.000Z');
  assert.equal(lijst.filter((b) => b.nummer === 'P-002')[0].whatsapp, null);
  assert.equal(lijst.filter((b) => b.nummer === 'P-003')[0].whatsapp, null);
  assert.equal(lijst.filter((b) => b.nummer === 'P-002')[0].herinnerdOp, '');
});
