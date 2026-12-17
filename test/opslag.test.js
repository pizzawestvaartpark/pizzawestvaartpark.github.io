const test = require('node:test'); const assert = require('node:assert/strict');
const { laadApp } = require('./hulp/nepdeps.js');
const { veiligVoorSheet_, leesVanSheet_, bestellingNaarRij_, rijNaarBestelling_, tabbladDefinities } = laadApp();

test('formule-injectie: tekst die met = + - @ begint krijgt een apostrof', () => {
  for (const t of ['=SOM(A1)', '+31', '-1', '@x', '=HYPERLINK("http://x")']) {
    assert.equal(veiligVoorSheet_(t), "'" + t);
    assert.equal(leesVanSheet_("'" + t), t);
  }
  assert.equal(veiligVoorSheet_('Jan'), 'Jan');
  assert.equal(leesVanSheet_('Jan'), 'Jan');
  assert.equal(leesVanSheet_("'t Hart"), "'t Hart");
  assert.equal(veiligVoorSheet_(5), 5);
});

test('bestellingNaarRij_ beschermt tekstvelden en volgt de kolomvolgorde van het tabblad', () => {
  const kolommen = tabbladDefinities().filter((t) => t.naam === 'Bestellingen')[0].kolommen;
  const b = { editie: '2027-01', nummer: 'P-001', moment: '2027-01-10T12:00:00.000Z', naam: '=cmd', email: '+a@b.nl', telefoon: '0612345678',
    kwartier: '17:15', pizzas: { margherita: 2 }, aantal: 2, totaalCenten: 1800, dieetwens: '@x', betaald: false, status: 'besteld', bron: 'site', bedanktVerstuurd: false };
  const rij = bestellingNaarRij_(b);
  assert.equal(rij.length, kolommen.length);
  assert.equal(rij[kolommen.indexOf('naam')], "'=cmd");
  assert.equal(rij[kolommen.indexOf('email')], "'+a@b.nl");
  assert.equal(rij[kolommen.indexOf('dieetwens')], "'@x");
  assert.equal(rij[kolommen.indexOf('kwartier')], '17:15');
  assert.equal(rij[kolommen.indexOf('pizzas')], '{"margherita":2}');
  const terug = rijNaarBestelling_(rij);
  assert.equal(terug.naam, '=cmd'); assert.equal(terug.dieetwens, '@x'); assert.deepEqual(terug.pizzas, { margherita: 2 });
  assert.equal(terug.betaald, false); assert.equal(terug.aantal, 2);
});

test('rijNaarBestelling_: kwartier als Date of dagfractie van Sheets, kapotte pizzas-JSON, betaald als tekst', () => {
  const kolommen = tabbladDefinities().filter((t) => t.naam === 'Bestellingen')[0].kolommen;
  const maakRij = (v) => kolommen.map((k) => (k in v ? v[k] : ''));
  // 17:15 Amsterdam in januari = 16:15 UTC
  const a = rijNaarBestelling_(maakRij({ kwartier: new Date('2027-01-10T16:15:00Z'), pizzas: 'kapot{', betaald: 'TRUE', aantal: '3', nummer: 'P-002' }));
  assert.equal(a.kwartier, '17:15'); assert.deepEqual(a.pizzas, {}); assert.equal(a.betaald, true); assert.equal(a.aantal, 3);
  const b = rijNaarBestelling_(maakRij({ kwartier: 17.25 / 24 }));
  assert.equal(b.kwartier, '17:15');
});

test('verlopenEdities_: 31 dagen na de editiedatum', () => {
  const { verlopenEdities_ } = laadApp();
  const rijen = [{ editie: 'oud', datum: '2027-01-23' }, { editie: 'nieuw', datum: '2027-02-20' }];
  assert.deepEqual(verlopenEdities_(rijen, new Date('2027-02-25T04:00:00Z')), ['oud']);
  assert.deepEqual(verlopenEdities_(rijen, new Date('2027-02-23T04:00:00Z')), []);
});

test('Keukenleden: e-mail getrimd en in kleine letters, formule-apostrof weg, actief als TRUE/FALSE; lege adressen vallen weg', () => {
  const { leesKeukenleden_, leesInstelling_ } = laadApp();
  const leden = leesKeukenleden_([[' Beheer@Example.nl ', 'Beheer', true], ["'=x@example.nl", "'=Naam", 'FALSE'], ['', 'Leeg', true], ['ander@example.nl', 'Ander', '']]);
  assert.deepEqual(leden, [
    { email: 'beheer@example.nl', naam: 'Beheer', actief: true },
    { email: '=x@example.nl', naam: '=Naam', actief: false },
    { email: 'ander@example.nl', naam: 'Ander', actief: false }
  ]);
  assert.equal(leesInstelling_([{ sleutel: 'iets', waarde: 'x' }, { sleutel: ' oauthClientId ', waarde: ' abc.apps.googleusercontent.com ' }], 'oauthClientId'), 'abc.apps.googleusercontent.com');
  assert.equal(leesInstelling_([], 'oauthClientId'), '');
});
