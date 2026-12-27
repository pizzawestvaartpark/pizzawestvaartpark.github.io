const test = require('node:test'); const assert = require('node:assert/strict');
const { laadApp } = require('./hulp/nepdeps.js');
const { tabbladDefinities, voorbeeldRijen, leesEditie, valideerEditie, leesMenu, leesIngredienten, leesRecepten, menuUitRecepten, ontbrekendeKolommen, kopKomtOvereen, ontbrekendeInstellingen, standaardInstellingen } = laadApp();

test('tabbladkoppen komen exact overeen met het datamodel', () => {
  const d = {}; tabbladDefinities().forEach((t) => { d[t.naam] = t.kolommen; });
  assert.deepEqual(Object.keys(d), ['Edities', 'Menu', 'Bestellingen', 'Mailwachtrij', 'Log', 'Keukenleden', 'Instellingen', 'Ingredienten', 'Recepten', 'Interesse', 'Fotos']);
  assert.deepEqual(d.Edities, ['editie', 'actief', 'titel', 'datum', 'eersteKwartier', 'laatsteKwartier', 'bestellenTot', 'zachteGrens', 'hardeGrens', 'maxPerBestelling', 'tikkieUrl', 'adres', 'contactEmail', 'maxPizzas']);
  assert.deepEqual(d.Menu, ['editie', 'id', 'naam', 'omschrijving', 'prijs', 'uitgelicht', 'actief', 'volgorde']);
  assert.deepEqual(d.Bestellingen, ['editie', 'nummer', 'moment', 'naam', 'email', 'telefoon', 'kwartier', 'pizzas', 'aantal', 'totaalCenten', 'dieetwens', 'betaald', 'status', 'bron', 'bedanktVerstuurd', 'sleutelHash', 'herinnerdOp', 'interesse']);
  assert.deepEqual(d.Mailwachtrij, ['moment', 'aan', 'onderwerp', 'tekst', 'status', 'fout', 'pogingen']);
  assert.deepEqual(d.Log, ['moment', 'soort', 'nummer', 'melding']);
  assert.deepEqual(d.Keukenleden, ['email', 'naam', 'actief']);
  assert.deepEqual(d.Instellingen, ['sleutel', 'waarde']);
  assert.deepEqual(d.Ingredienten, ['ingredient', 'eenheid', 'allergenen', 'opmerking']);
  assert.deepEqual(d.Recepten, ['id', 'naam', 'categorie', 'dieet', 'omschrijving', 'ingredienten', 'actief', 'dier', 'lijntjes']);
  assert.deepEqual(d.Interesse, ['email', 'naam', 'sinds', 'sleutelHash', 'actief']);
});

test('tekstkolommen: tekstvelden van buren blijven tekst in de Sheet', () => {
  const b = tabbladDefinities().filter((t) => t.naam === 'Bestellingen')[0];
  ['naam', 'email', 'telefoon', 'dieetwens', 'kwartier', 'nummer'].forEach((k) => assert.ok(b.tekstKolommen.includes(k), k));
});

test('Keukenleden en Instellingen: tekstkolommen en voorbeeldrijen zonder persoonlijke adressen', () => {
  const t = {}; tabbladDefinities().forEach((x) => { t[x.naam] = x; });
  assert.deepEqual(t.Keukenleden.tekstKolommen, ['email', 'naam']);
  const v = voorbeeldRijen();
  assert.deepEqual(v.Keukenleden, [{ email: 'pizzawestvaartpark@gmail.com', naam: 'Beheer', actief: true }]);
  assert.deepEqual(v.Instellingen, [{ sleutel: 'oauthClientId', waarde: '' }, { sleutel: 'siteUrl', waarde: 'https://pizzawestvaartpark.github.io/' }]);
});

test('voorbeeldrijen: editie 2027-01 inactief en zes pizza\'s zonder prijs', () => {
  const v = voorbeeldRijen();
  assert.equal(v.Edities.length, 1);
  const e = v.Edities[0];
  assert.equal(e.editie, '2027-01'); assert.equal(e.actief, false); assert.equal(e.datum, '2027-01-23');
  assert.equal(e.eersteKwartier, '17:00'); assert.equal(e.laatsteKwartier, '19:15'); assert.equal(e.bestellenTot, '2027-01-21 23:59');
  assert.equal(e.adres, 'Palmkool 31'); assert.equal(e.tikkieUrl, '');
  assert.equal(leesEditie(e).bestellenTot.toISOString(), '2027-01-21T22:59:00.000Z');
  assert.equal(v.Menu.length, 6);
  v.Menu.forEach((m) => { assert.equal(m.prijs, ''); assert.equal(m.editie, '2027-01'); });
  assert.deepEqual(v.Menu.filter((m) => m.uitgelicht).map((m) => m.id), ['bambini']);
  // lege prijzen: alle pizza's onbestelbaar, met een melding per pizza
  assert.equal(leesMenu(v.Menu.map((m) => Object.assign({}, m, { actief: true })), '2027-01').meldingen.length, 6);
  // het voorbeeld is bruikbaar als begin: alleen de Tikkie-link ontbreekt
  assert.ok(valideerEditie(leesEditie(e)).length >= 1);
});

test('migratie: nieuwe kolommen staan achteraan, dus de bestaande volgorde blijft gelijk', () => {
  const d = {}; tabbladDefinities().forEach((t) => { d[t.naam] = t.kolommen; });
  const oudEdities = ['editie', 'actief', 'titel', 'datum', 'eersteKwartier', 'laatsteKwartier', 'bestellenTot', 'zachteGrens', 'hardeGrens', 'maxPerBestelling', 'tikkieUrl', 'adres', 'contactEmail'];
  assert.deepEqual(ontbrekendeKolommen(oudEdities, d.Edities), ['maxPizzas']);
  assert.ok(kopKomtOvereen(oudEdities, d.Edities.slice(0, 13)));
  const oudBestellingen = d.Bestellingen.slice(0, 15);
  assert.deepEqual(ontbrekendeKolommen(oudBestellingen, d.Bestellingen), ['sleutelHash', 'herinnerdOp', 'interesse']);
  assert.deepEqual(d.Bestellingen.slice(0, 15), oudBestellingen);
});

test('ontbrekendeKolommen: alles aanwezig, lege kop, spaties en volgorde van de gewenste kolommen', () => {
  assert.deepEqual(ontbrekendeKolommen(['a', 'b'], ['a', 'b']), []);
  assert.deepEqual(ontbrekendeKolommen([], ['a', 'b']), ['a', 'b']);
  assert.deepEqual(ontbrekendeKolommen(['a', ' b ', ''], ['a', 'b', 'c', 'd']), ['c', 'd']);
  assert.deepEqual(ontbrekendeKolommen(['b'], ['a', 'b', 'c']), ['a', 'c']);
  assert.deepEqual(ontbrekendeKolommen(undefined, ['a']), ['a']);
});

test('kopKomtOvereen: de bestaande kop is een voorvoegsel van de gewenste kolommen (positioneel lezen blijft kloppen)', () => {
  assert.equal(kopKomtOvereen(['a', 'b'], ['a', 'b', 'c']), true);
  assert.equal(kopKomtOvereen(['a', 'b', 'c'], ['a', 'b', 'c']), true);
  assert.equal(kopKomtOvereen(['a', '', ''], ['a', 'b']), true);
  assert.equal(kopKomtOvereen(['b', 'a'], ['a', 'b']), false);
  assert.equal(kopKomtOvereen(['a', 'x'], ['a', 'b']), false);
});

test('ontbrekendeInstellingen: voegt siteUrl toe als die ontbreekt en laat bestaande waarden ongemoeid', () => {
  assert.deepEqual(standaardInstellingen().map((r) => r.sleutel), ['oauthClientId', 'siteUrl']);
  assert.deepEqual(ontbrekendeInstellingen([{ sleutel: 'oauthClientId', waarde: 'abc' }], standaardInstellingen()),
    [{ sleutel: 'siteUrl', waarde: 'https://pizzawestvaartpark.github.io/' }]);
  assert.deepEqual(ontbrekendeInstellingen([{ sleutel: ' siteUrl ', waarde: '' }, { sleutel: 'oauthClientId', waarde: '' }], standaardInstellingen()), []);
  assert.equal(ontbrekendeInstellingen([], standaardInstellingen()).length, 2);
});

test('startvulling: 22 recepten met de afgesproken id\'s, zonder één melding en met de afgesproken allergenen', () => {
  const v = voorbeeldRijen();
  assert.deepEqual(v.Recepten.map((r) => r.id), ['marinara', 'margherita', 'dolce-verde', 'funghi', 'salami', 'diavola', 'prosciutto-funghi', 'prosciutto-crudo', 'pollo', 'gehakt',
    'bianca-tartufo', 'pesto-pomodori', 'asperge-deluxe', 'salsiccia-friarielli', 'salsiccia-funghi-truffel', 'bambini',
    'vega', 'tonijn', 'pittige-salami', 'bianca-prosciutto', 'salsiccia', 'bianca-funghi-burrata']);
  const ing = leesIngredienten(v.Ingredienten);
  assert.deepEqual(ing.meldingen, []);
  const rec = leesRecepten(v.Recepten, ing.lijst);
  assert.deepEqual(rec.meldingen, []);
  const perId = {}; rec.recepten.forEach((r) => { perId[r.id] = r; });
  assert.equal(perId.marinara.dieet, 'vegan'); assert.equal(perId.margherita.dieet, 'vega'); assert.equal(perId.salami.dieet, '');
  assert.equal(perId.bambini.categorie, 'Kinderen'); assert.equal(perId.bambini.dieet, 'vega');
  assert.equal(perId['bianca-tartufo'].categorie, 'Deluxe special'); assert.equal(perId.funghi.categorie, 'Klassiek');
  assert.deepEqual(perId.marinara.allergenen, ['gluten']);
  assert.deepEqual(perId.margherita.allergenen, ['gluten', 'melk']);
  assert.deepEqual(perId['pesto-pomodori'].allergenen, ['gluten', 'melk', 'noten']);
  assert.deepEqual(perId['asperge-deluxe'].allergenen, ['gluten', 'ei', 'melk']);
  assert.deepEqual(perId['prosciutto-crudo'].allergenen, ['gluten', 'melk', 'sulfiet']);
  const opm = {}; ing.lijst.forEach((i) => { opm[i.ingredient] = i; });
  assert.ok(rec.recepten.every((r) => r.actief));
  assert.equal(v.Ingredienten.filter((i) => i.opmerking === 'etiket controleren').length, 6);
  assert.ok(v.Ingredienten.every((i) => ['g', 'ml', 'stuk'].includes(i.eenheid)));
  assert.deepEqual(perId.bambini.regels.map((r) => [r.ingredient, r.hoeveelheid]), [['klein pizzadeeg', 1], ['San Marzano tomatensaus', 50], ['Parmezaanse kaas', 10], ['fior di latte mozzarella', 60], ['basilicum', 1], ['olijfolie', 4]]);
  assert.deepEqual(perId.bambini.allergenen, ['gluten', 'melk']); assert.equal(perId.marinara.omschrijving, 'San Marzano tomatensaus, knoflook, oregano');
  assert.deepEqual(perId.margherita.regels, [{ ingredient: 'pizzadeeg', hoeveelheid: 1 }, { ingredient: 'San Marzano tomatensaus', hoeveelheid: 70 }, { ingredient: 'Parmezaanse kaas', hoeveelheid: 15 }, { ingredient: 'fior di latte mozzarella', hoeveelheid: 90 }, { ingredient: 'basilicum', hoeveelheid: 2 }, { ingredient: 'olijfolie', hoeveelheid: 6 }]);
});

test('startvulling: menu en recepten sluiten aan; quattro-formaggi houdt zijn eigen tekst', () => {
  const v = voorbeeldRijen();
  const ing = leesIngredienten(v.Ingredienten);
  const rec = leesRecepten(v.Recepten, ing.lijst);
  const menu = menuUitRecepten(v.Menu.map((m) => Object.assign({}, m, { prijs: '9', actief: true })), rec.recepten, '2027-01');
  assert.equal(menu.pizzas.length, 6);
  assert.deepEqual(menu.meldingen.length, 1);
  assert.ok(menu.meldingen[0].includes('quattro-formaggi'));
  assert.deepEqual(menu.pizzas.filter((p) => p.id === 'quattro-formaggi')[0].allergenen, []);
  assert.deepEqual(v.Interesse || [], []);
});

// Nep-tabblad met alleen de kopregel: genoeg om te zien dat migreerKop_ achteraan aanvult en niets anders aanraakt.
const nepBlad = (kop, maxKolommen) => {
  const blad = { kop: kop.slice(), schrijfacties: [], max: maxKolommen || kop.length };
  blad.getLastColumn = () => { let n = blad.kop.length; while (n > 0 && blad.kop[n - 1] === '') n--; return n; };
  blad.getMaxColumns = () => blad.max;
  blad.insertColumnsAfter = (na, aantal) => { blad.max += aantal; };
  blad.getRange = (rij, kol, hoogte, breedte) => ({
    getValues: () => [blad.kop.slice(kol - 1, kol - 1 + breedte)],
    setValues: (w) => { blad.schrijfacties.push([rij, kol, w[0].length]); w[0].forEach((x, i) => { blad.kop[kol - 1 + i] = x; }); return { setFontWeight: () => {} }; }
  });
  return blad;
};

test('migreerKop_: oud tabblad krijgt alleen de nieuwe kolommen achteraan; bestaande kolommen worden niet aangeraakt', () => {
  const { migreerKop_ } = laadApp();
  const def = tabbladDefinities().filter((t) => t.naam === 'Bestellingen')[0];
  const blad = nepBlad(def.kolommen.slice(0, 15), 15);
  assert.deepEqual(migreerKop_(blad, def), ['sleutelHash', 'herinnerdOp', 'interesse']);
  assert.deepEqual(blad.kop, def.kolommen);
  assert.deepEqual(blad.schrijfacties, [[1, 16, 3]]);
  assert.equal(blad.max, 18);
  // nog een keer: niets te doen
  assert.deepEqual(migreerKop_(blad, def), []);
  assert.equal(blad.schrijfacties.length, 1);
});

test('migreerKop_: leeg tabblad krijgt de hele kop; een kop in een andere volgorde wordt geweigerd zonder iets te schrijven', () => {
  const { migreerKop_ } = laadApp();
  const def = tabbladDefinities().filter((t) => t.naam === 'Interesse')[0];
  const leeg = nepBlad([], 26);
  assert.deepEqual(migreerKop_(leeg, def), def.kolommen);
  assert.deepEqual(leeg.kop, def.kolommen);
  const door = nepBlad(['naam', 'email'], 2);
  assert.throws(() => migreerKop_(door, def), /andere volgorde/);
  assert.deepEqual(door.kop, ['naam', 'email']);
  assert.equal(door.schrijfacties.length, 0);
});
