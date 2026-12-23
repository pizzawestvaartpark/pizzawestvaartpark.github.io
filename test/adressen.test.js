const test = require('node:test'); const assert = require('node:assert/strict');
const { laadApp, maakNepDeps } = require('./hulp/nepdeps.js');
const app = laadApp();

const best = (nummer, email, extra) => Object.assign({ editie: '2027-01', nummer, moment: '2027-01-0' + nummer.slice(-1) + 'T10:00:00.000Z', naam: 'N' + nummer, email, telefoon: '061234567' + nummer.slice(-1) }, extra);
const int = (email, actief, naam) => ({ email, naam: naam || 'Int', sinds: '2027-01-01T00:00:00.000Z', sleutelHash: 'h' + email, actief });

test('dubbele adressen samengevoegd, hoofdletters genegeerd, nieuwste naam en telefoon', () => {
  const r = app.voegAdressenSamen([best('P-002', ' jan@x.nl ', { naam: 'Jan' }), best('P-001', 'Jan@x.nl')], [int('JAN@x.nl', true)]);
  assert.equal(r.length, 1);
  assert.deepEqual(r[0], { naam: 'Jan', email: 'jan@x.nl', telefoon: '0612345672', bestellingen: ['P-001', 'P-002'], interesselijst: true, mail: true });
});

test('afgemeld: geen mail; alleen-afgemeld staat niet in de tabel; zonder e-mailadres ook niet', () => {
  const r = app.voegAdressenSamen([best('P-001', 'a@x.nl'), best('P-002', '')], [int('a@x.nl', false), int('weg@x.nl', false), int('b@x.nl', true, 'Bea')]);
  assert.deepEqual(r.map((a) => [a.email, a.mail, a.interesselijst, a.bestellingen]), [['b@x.nl', true, true, []], ['a@x.nl', false, false, ['P-001']]]);
});

test('CSV: puntkomma, aanhalingstekens en bescherming tegen formules', () => {
  const csv = app.adressenCsv([{ naam: '=HYPERLINK("x")', email: '@a.nl', telefoon: '+316', bestellingen: ['P-001'], interesselijst: true, mail: true },
    { naam: ' \t-1;2', email: 'b@x.nl', telefoon: '', bestellingen: [], interesselijst: true, mail: false }]);
  const regels = csv.split('\r\n');
  assert.equal(regels[0], '"Naam";"E-mailadres";"Telefoon";"Bron";"Wil volgende keer mail"');
  assert.equal(regels[1], '"\'=HYPERLINK(""x"")";"\'@a.nl";"\'+316";"Bestelling P-001, interesselijst";"ja"');
  assert.match(regels[2], /^"' \t-1;2";/);
});

test('beheerAdressen: alleen met keukensessie, over alle avonden, zonder persoonsgegevens in het logboek', () => {
  const deps = maakNepDeps({
    edities: [{ editie: '2027-01' }, { editie: '2027-03' }],
    bestellingen: [best('P-001', 'a@x.nl'), best('P-002', 'c@x.nl', { editie: '2027-03' })],
    interesse: [int('b@x.nl', true)]
  });
  assert.equal(app.routeerPost_(JSON.stringify({ actie: 'beheerAdressen' }), deps).code, 'SESSIE');
  const sessie = app.behandelKeuken({ actie: 'keukenInloggen', idToken: 'lokaal.lokaal.lokaal' }, deps).sessie;
  const r = app.routeerPost_(JSON.stringify({ actie: 'beheerAdressen', sessie }), deps);
  assert.deepEqual(r.adressen.map((a) => a.email).sort(), ['a@x.nl', 'b@x.nl', 'c@x.nl']);
  assert.ok(!/@x\.nl|NP-00|0612/.test(JSON.stringify(deps.logregels)));
});
