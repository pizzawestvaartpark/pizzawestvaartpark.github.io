const test = require('node:test'); const assert = require('node:assert/strict');
const { laad } = require('./hulp/laad.js');
const { leesEditie, valideerEditie, kiesActieveEditie, kwartieren, kwartierLabel, bestellenOpen, amsterdamNaarDate } =
  laad(['regels/hulp.js', 'regels/geld.js', 'regels/editie.js']);

const basis = () => ({
  editie: '2027-01', actief: true, titel: 'Pizza-avond', datum: '2027-01-23', eersteKwartier: '17:00', laatsteKwartier: '19:15',
  bestellenTot: '2027-01-21 23:59', tikkieUrl: 'https://tikkie.me/pay/abc', adres: 'Palmkool 31',
  contactEmail: 'pizza@example.nl', keukenPin: '482159'
});

test('leesEditie: defaults voor grenzen', () => {
  const e = leesEditie(basis());
  assert.equal(e.zachteGrens, 20);
  assert.equal(e.hardeGrens, 30);
  assert.equal(e.maxPerBestelling, 8);
});
test('leesEditie: getallen uit tekst of Sheet', () => {
  const e = leesEditie(Object.assign(basis(), { zachteGrens: '18', hardeGrens: 25, maxPerBestelling: '6' }));
  assert.deepEqual([e.zachteGrens, e.hardeGrens, e.maxPerBestelling], [18, 25, 6]);
});
test('leesEditie: strings blijven strings', () => {
  const e = leesEditie(basis());
  assert.equal(e.datum, '2027-01-23');
  assert.equal(e.eersteKwartier, '17:00');
  assert.equal(e.laatsteKwartier, '19:15');
  assert.equal(e.actief, true);
  assert.equal(e.keukenPin, '482159');
});
test('leesEditie: bestellenTot als Amsterdamse tijd (winter, UTC+1)', () => {
  assert.equal(leesEditie(basis()).bestellenTot.toISOString(), '2027-01-21T22:59:00.000Z');
});
test('leesEditie: bestellenTot als Amsterdamse tijd (zomer, UTC+2)', () => {
  const e = leesEditie(Object.assign(basis(), { bestellenTot: '2027-07-21 23:59' }));
  assert.equal(e.bestellenTot.toISOString(), '2027-07-21T21:59:00.000Z');
});
test('leesEditie: Date-objecten voor datum en tijden (Europe/Amsterdam)', () => {
  const e = leesEditie(Object.assign(basis(), {
    datum: new Date('2027-01-22T23:00:00Z'), // 23 januari 00:00 in Amsterdam
    eersteKwartier: amsterdamNaarDate('1899-12-30', '17:00'),
    laatsteKwartier: amsterdamNaarDate('1899-12-30', '19:15'),
    bestellenTot: new Date('2027-01-21T22:59:00Z')
  }));
  assert.equal(e.datum, '2027-01-23');
  assert.equal(e.eersteKwartier, '17:00');
  assert.equal(e.laatsteKwartier, '19:15');
  assert.equal(e.bestellenTot.toISOString(), '2027-01-21T22:59:00.000Z');
});
test('leesEditie: datum laat op de avond in UTC is nog dezelfde dag in Amsterdam', () => {
  assert.equal(leesEditie(Object.assign(basis(), { datum: new Date('2027-01-23T22:30:00Z') })).datum, '2027-01-23');
});
test('leesEditie: tijd als Date in zomertijd', () => {
  const e = leesEditie(Object.assign(basis(), { eersteKwartier: new Date('2027-07-10T15:00:00Z') }));
  assert.equal(e.eersteKwartier, '17:00');
});
test('leesEditie: booleans', () => {
  for (const [invoer, uitkomst] of [[true, true], [false, false], ['TRUE', true], ['FALSE', false], ['ja', true], ['nee', false], ['', false]]) {
    assert.equal(leesEditie(Object.assign(basis(), { actief: invoer })).actief, uitkomst, String(invoer));
  }
});
test('leesEditie: pincode als getal wordt niet aangevuld met nullen', () => {
  assert.equal(leesEditie(Object.assign(basis(), { keukenPin: 1234 })).keukenPin, '1234');
  assert.equal(leesEditie(Object.assign(basis(), { keukenPin: 482159 })).keukenPin, '482159');
});

test('valideerEditie: goede editie geeft geen meldingen', () => {
  assert.deepEqual(valideerEditie(leesEditie(basis())), []);
});
test('valideerEditie: elke fout geeft een melding', () => {
  const fout = (wijziging) => valideerEditie(leesEditie(Object.assign(basis(), wijziging)));
  assert.match(fout({ eersteKwartier: '17:10' }).join('|'), /eerste kwartier/);
  assert.match(fout({ eersteKwartier: '5 uur' }).join('|'), /eerste kwartier/);
  assert.match(fout({ laatsteKwartier: '19:20' }).join('|'), /laatste kwartier/);
  assert.match(fout({ laatsteKwartier: '16:45' }).join('|'), /ligt voor/);
  assert.match(fout({ zachteGrens: 30, hardeGrens: 20 }).join('|'), /harde grens/);
  assert.match(fout({ tikkieUrl: '' }).join('|'), /Tikkie/);
  assert.match(fout({ tikkieUrl: 'http://tikkie.me/x' }).join('|'), /Tikkie/);
  assert.match(fout({ adres: '' }).join('|'), /Het adres ontbreekt\./);
  assert.match(fout({ contactEmail: '' }).join('|'), /e-mail/);
  assert.match(fout({ keukenPin: '123' }).join('|'), /pincode/);
  assert.match(fout({ keukenPin: '4821' }).join('|'), /minstens 6 cijfers/);
  assert.match(fout({ keukenPin: '12345' }).join('|'), /pincode/);
  assert.match(fout({ keukenPin: '12345a' }).join('|'), /pincode/);
  assert.deepEqual(fout({ keukenPin: '123456' }), []);
  assert.match(fout({ keukenPin: '' }).join('|'), /pincode/);
  assert.match(fout({ bestellenTot: '' }).join('|'), /Bestellen tot/);
  assert.match(fout({ datum: '' }).join('|'), /datum/);
});

test('kiesActieveEditie: 0, 1 en 2 actief', () => {
  const a = leesEditie(Object.assign(basis(), { editie: 'a', actief: false }));
  const b = leesEditie(Object.assign(basis(), { editie: 'b' }));
  const c = leesEditie(Object.assign(basis(), { editie: 'c' }));
  assert.deepEqual(kiesActieveEditie([a]), { editie: null, waarschuwing: null });
  assert.deepEqual(kiesActieveEditie([]), { editie: null, waarschuwing: null });
  assert.deepEqual(kiesActieveEditie([a, b]), { editie: b, waarschuwing: null });
  const twee = kiesActieveEditie([a, b, c]);
  assert.equal(twee.editie, b);
  assert.match(twee.waarschuwing, /b, c/);
});

test('kwartieren en kwartierLabel', () => {
  assert.deepEqual(kwartieren({ eersteKwartier: '17:00', laatsteKwartier: '19:15' }),
    ['17:00', '17:15', '17:30', '17:45', '18:00', '18:15', '18:30', '18:45', '19:00', '19:15']);
  assert.deepEqual(kwartieren({ eersteKwartier: '17:00', laatsteKwartier: '17:00' }), ['17:00']);
  assert.deepEqual(kwartieren({ eersteKwartier: 'x', laatsteKwartier: '17:00' }), []);
  assert.equal(kwartierLabel('17:15'), '17:15–17:30');
  assert.equal(kwartierLabel('17:45'), '17:45–18:00');
  assert.equal(kwartierLabel('19:15'), '19:15–19:30');
});

test('bestellenOpen: net voor, op en net na bestellenTot', () => {
  const e = leesEditie(basis()); // 2027-01-21 23:59 Amsterdam = 22:59:00Z
  assert.equal(bestellenOpen(e, new Date('2027-01-21T22:58:59Z')), true);
  assert.equal(bestellenOpen(e, new Date('2027-01-21T22:59:00Z')), true);
  assert.equal(bestellenOpen(e, new Date('2027-01-21T22:59:01Z')), false);
  assert.equal(bestellenOpen(Object.assign({}, e, { bestellenTot: null }), new Date('2027-01-01T00:00:00Z')), false);
});
