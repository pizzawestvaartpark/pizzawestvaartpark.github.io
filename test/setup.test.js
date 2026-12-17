const test = require('node:test'); const assert = require('node:assert/strict');
const { laadApp } = require('./hulp/nepdeps.js');
const { tabbladDefinities, voorbeeldRijen, leesEditie, valideerEditie, leesMenu } = laadApp();

test('tabbladkoppen komen exact overeen met het datamodel', () => {
  const d = {}; tabbladDefinities().forEach((t) => { d[t.naam] = t.kolommen; });
  assert.deepEqual(Object.keys(d), ['Edities', 'Menu', 'Bestellingen', 'Mailwachtrij', 'Log', 'Keukenleden', 'Instellingen']);
  assert.deepEqual(d.Edities, ['editie', 'actief', 'titel', 'datum', 'eersteKwartier', 'laatsteKwartier', 'bestellenTot', 'zachteGrens', 'hardeGrens', 'maxPerBestelling', 'tikkieUrl', 'adres', 'contactEmail']);
  assert.deepEqual(d.Menu, ['editie', 'id', 'naam', 'omschrijving', 'prijs', 'uitgelicht', 'actief', 'volgorde']);
  assert.deepEqual(d.Bestellingen, ['editie', 'nummer', 'moment', 'naam', 'email', 'telefoon', 'kwartier', 'pizzas', 'aantal', 'totaalCenten', 'dieetwens', 'betaald', 'status', 'bron', 'bedanktVerstuurd']);
  assert.deepEqual(d.Mailwachtrij, ['moment', 'aan', 'onderwerp', 'tekst', 'status', 'fout', 'pogingen']);
  assert.deepEqual(d.Log, ['moment', 'soort', 'nummer', 'melding']);
  assert.deepEqual(d.Keukenleden, ['email', 'naam', 'actief']);
  assert.deepEqual(d.Instellingen, ['sleutel', 'waarde']);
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
  assert.deepEqual(v.Instellingen, [{ sleutel: 'oauthClientId', waarde: '' }]);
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
