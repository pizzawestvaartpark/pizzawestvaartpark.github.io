const test = require('node:test'); const assert = require('node:assert/strict');
const { laad } = require('./hulp/laad.js');
const { leesBetalingen, stelKoppelingenVoor } = laad(['regels/geld.js', 'regels/betalingen.js']);

const bedragen = (t) => leesBetalingen(t).map((x) => x.bedragCenten);
const o = (nummer, naam, totaalCenten, extra) => Object.assign({ nummer, naam, totaalCenten, betaald: false, status: 'besteld' }, extra);
const voor = (t, orders) => stelKoppelingenVoor(leesBetalingen(t), orders);
const kort = (r) => r.voorstellen.map((v) => [v.nummer, v.zekerheid]);

test('leesBetalingen: een betaling per regel in allerlei vormen', () => {
  const t = 'Jan Jansen € 18,00 P-012\nPiet de Vries;9;P 013\nEls Willems\t€9.50\tpizza\nKees,24.00,pizzas za\nAnja betaalde € 6,- 12-01-2027 14:32\nBo 12 euro';
  assert.deepEqual(bedragen(t), [1800, 900, 950, 2400, 600, 1200]);
  assert.deepEqual(leesBetalingen(t).map((x) => x.nummers), [['P-012'], ['P-013'], [], [], [], []]);
  assert.equal(leesBetalingen(t)[0].naam, 'Jan Jansen');
  assert.equal(leesBetalingen(t)[4].naam, 'Anja');
});

test('leesBetalingen: naam, bedrag en omschrijving op losse regels; datums en statusregels vallen weg', () => {
  const t = 'Jan Jansen\n€ 18,00\nP-012 pizza\n\nPiet de Vries\n€ 9,00\n\nEls\n€ 27,00\npizza P-3\nvandaag 14:32\nTotaal ontvangen: € 54,00';
  const r = leesBetalingen(t);
  assert.deepEqual(r.map((x) => [x.naam, x.bedragCenten, x.nummers]), [['Jan Jansen', 1800, ['P-012']], ['Piet de Vries', 900, []], ['Els', 2700, ['P-003']]]);
});

test('leesBetalingen: bedrag na de omschrijving, en bedrag bovenaan', () => {
  assert.deepEqual(leesBetalingen('Jan\nP-001\n€ 18,00\nPiet\nP-002\n€ 9,00').map((x) => [x.naam, x.nummers]), [['Jan', ['P-001']], ['Piet', ['P-002']]]);
  assert.deepEqual(leesBetalingen('€ 18,00\nJan\n€ 9,00\nPiet').map((x) => [x.naam, x.bedragCenten]), [['Jan', 1800], ['Piet', 900]]);
});

test('leesBetalingen: tekst zonder bedrag geeft niets', () => {
  assert.deepEqual(leesBetalingen('hallo\nPalmkool 31\nP-012'), []);
  assert.deepEqual(leesBetalingen(''), []);
  assert.deepEqual(leesBetalingen(null), []);
});

test('koppelen: bestelnummer met juist bedrag is zeker, afwijkend bedrag controleren', () => {
  const orders = [o('P-001', 'Jansen', 1800), o('P-002', 'Bakker', 2700)];
  assert.deepEqual(kort(voor('X € 18,00 p001\nY € 20,00 P-002', orders)), [['P-001', 'zeker'], ['P-002', 'controleren']]);
});

test('koppelen: volledige naam en bedrag is zeker; alleen achternaam controleren', () => {
  const orders = [o('P-001', 'Jan Jansen', 1800), o('P-002', 'Familie De Vries', 900), o('P-003', 'Sanne Bakker', 2700)];
  assert.deepEqual(kort(voor('JAN JANSEN € 18,00\nP. de Vries € 9,00\nS Bakker € 27,00', orders)), [['P-001', 'zeker'], ['P-002', 'controleren'], ['P-003', 'controleren']]);
});

test('koppelen: twee gelijke bestellingen is controleren; elke bestelling hooguit een keer', () => {
  const orders = [o('P-001', 'Jan Smit', 900), o('P-002', 'Jan Smit', 900)];
  const r = voor('Jan Smit € 9,00\nJan Smit € 9,00\nJan Smit € 9,00', orders);
  assert.deepEqual(r.voorstellen.map((v) => v.nummer), ['P-001', 'P-002']);
  assert.equal(r.voorstellen[0].zekerheid, 'controleren');
  assert.equal(r.overig.length, 1);
});

test('koppelen: al betaald en geannuleerd worden niet voorgesteld, en een al betaald nummer koppelt niet op naam door', () => {
  const orders = [o('P-001', 'Jan Smit', 900, { betaald: true }), o('P-002', 'Jan Smit', 900), o('P-003', 'Els Mol', 900, { status: 'geannuleerd' })];
  const r = voor('Jan Smit € 9,00 P-001\nEls Mol € 9,00', orders);
  assert.deepEqual(r.voorstellen, []);
  assert.match(r.overig[0].reden, /al op betaald/);
});

test('koppelen: onbekend nummer valt terug op naam, maar dan controleren', () => {
  assert.deepEqual(kort(voor('Jan Smit € 9,00 P-099', [o('P-002', 'Jan Smit', 900)])), [['P-002', 'controleren']]);
});

test('koppelen: een betaling voor twee bestellingen met beide nummers', () => {
  assert.deepEqual(kort(voor('Jan € 27,00 P-001 en P-002', [o('P-001', 'Jan', 900), o('P-002', 'Jan', 1800)])), [['P-001', 'controleren'], ['P-002', 'controleren']]);
});

test('koppelen: alleen het bedrag is niet genoeg', () => {
  const r = voor('Onbekend Persoon € 9,00', [o('P-001', 'Jan Smit', 900)]);
  assert.deepEqual(r.voorstellen, []);
  assert.equal(r.overig.length, 1);
});

test('leesBetalingen: woorden van een ING-betaalverzoek worden niet als naam gezien', () => {
  const r = leesBetalingen('Sanne de Vries\nING Betaalverzoek\n€ 9,00');
  assert.equal(r.length, 1); assert.match(r[0].naam, /Sanne/); assert.equal(r[0].bedragCenten, 900);
});
