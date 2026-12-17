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

test('bestelling: sleutelHash, herinnerdOp en interesse worden bewaard; oude rijen zonder die kolommen blijven leesbaar', () => {
  const kolommen = tabbladDefinities().filter((t) => t.naam === 'Bestellingen')[0].kolommen;
  const hash = 'a'.repeat(64);
  const b = { editie: '2027-01', nummer: 'P-001', moment: '2027-01-10T12:00:00.000Z', naam: 'Jan', email: 'j@x.nl', telefoon: '0612345678', kwartier: '17:15',
    pizzas: { margherita: 1 }, aantal: 1, totaalCenten: 900, dieetwens: '', betaald: false, status: 'besteld', bron: 'site', bedanktVerstuurd: false,
    sleutelHash: hash, herinnerdOp: '2027-01-20T10:00:00.000Z', interesse: true };
  const rij = bestellingNaarRij_(b);
  assert.equal(rij[kolommen.indexOf('sleutelHash')], hash);
  assert.equal(rij[kolommen.indexOf('herinnerdOp')], '2027-01-20T10:00:00.000Z');
  assert.equal(rij[kolommen.indexOf('interesse')], true);
  const terug = rijNaarBestelling_(rij);
  assert.equal(terug.sleutelHash, hash); assert.equal(terug.herinnerdOp, '2027-01-20T10:00:00.000Z'); assert.equal(terug.interesse, true);
  // oude rij: 15 kolommen
  const oud = rijNaarBestelling_(rij.slice(0, 15));
  assert.equal(oud.sleutelHash, ''); assert.equal(oud.herinnerdOp, ''); assert.equal(oud.interesse, false);
  // zonder nieuwe velden in het object
  const kaal = bestellingNaarRij_(Object.assign({}, b, { sleutelHash: undefined, herinnerdOp: undefined, interesse: undefined }));
  assert.equal(kaal[kolommen.indexOf('sleutelHash')], '');
  // herinnerdOp als Date van Sheets
  const dt = rijNaarBestelling_(rij.map((w, i) => (i === kolommen.indexOf('herinnerdOp') ? new Date('2027-01-20T10:00:00Z') : w)));
  assert.equal(dt.herinnerdOp, '2027-01-20T10:00:00.000Z');
});

test('vindRij_: zoekt een rij op sleutelvelden (getrimd, als tekst), nooit de kop', () => {
  const { vindRij_ } = laadApp();
  const kolommen = ['id', 'naam', 'actief'];
  const waarden = [['id', 'naam', 'actief'], ['a', 'Eerste', true], [' b ', 'Tweede', true], [5, 'Vijf', false]];
  assert.equal(vindRij_(kolommen, waarden, { id: 'b' }), 2);
  assert.equal(vindRij_(kolommen, waarden, { id: '5' }), 3);
  assert.equal(vindRij_(kolommen, waarden, { id: 'id' }), -1);
  assert.equal(vindRij_(kolommen, waarden, { id: 'x' }), -1);
  assert.equal(vindRij_(kolommen, waarden, { id: 'a', naam: 'Tweede' }), -1);
  assert.equal(vindRij_(kolommen, waarden, { id: 'a', naam: 'Eerste' }), 1);
  assert.equal(vindRij_(kolommen, waarden, {}), -1);
  assert.equal(vindRij_(kolommen, waarden, { onbekend: 'a' }), -1);
});

test('sheetRij_: tekst tegen formules beschermd, objecten als JSON, lege velden leeg', () => {
  const { sheetRij_, objectUitSheetRij_ } = laadApp();
  const kolommen = ['id', 'naam', 'actief', 'extra'];
  assert.deepEqual(sheetRij_(kolommen, { id: 'a', naam: '=boom', actief: true }), ['a', "'=boom", true, '']);
  assert.deepEqual(sheetRij_(kolommen, { id: 'a', extra: { x: 1 } }), ['a', '', '', '{"x":1}']);
  assert.deepEqual(objectUitSheetRij_(kolommen, ['a', "'=boom", true]), { id: 'a', naam: '=boom', actief: true, extra: '' });
});

test('Interesse: rij <-> object; e-mail in kleine letters; actief als TRUE/FALSE; sinds als Date wordt ISO', () => {
  const { rijNaarInteresse_, interesseNaarRij_ } = laadApp();
  const i = rijNaarInteresse_([' Jan@X.nl ', 'Jan', new Date('2027-01-10T12:00:00Z'), 'h'.repeat(64), 'FALSE']);
  assert.deepEqual(i, { email: 'jan@x.nl', naam: 'Jan', sinds: '2027-01-10T12:00:00.000Z', sleutelHash: 'h'.repeat(64), actief: false });
  assert.deepEqual(rijNaarInteresse_(['a@b.nl']), { email: 'a@b.nl', naam: '', sinds: '', sleutelHash: '', actief: false });
  assert.deepEqual(interesseNaarRij_({ email: '+a@b.nl', naam: '=x', sinds: 's', sleutelHash: 'h', actief: true }), ["'+a@b.nl", "'=x", 's', 'h', true]);
});
