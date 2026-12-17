const test = require('node:test'); const assert = require('node:assert/strict');
const { laad } = require('./hulp/laad.js');
const { bezetting, vrijeKwartieren, pastInKwartier, volgendBestelnummer } =
  laad(['regels/hulp.js', 'regels/geld.js', 'regels/editie.js', 'regels/capaciteit.js']);

const editie = { eersteKwartier: '17:00', laatsteKwartier: '17:45', zachteGrens: 20, hardeGrens: 30 };

test('bezetting telt aantallen per kwartier en negeert geannuleerd', () => {
  const b = bezetting([
    { kwartier: '17:00', aantal: 3, status: 'besteld' },
    { kwartier: '17:00', aantal: 2, status: 'in de oven' },
    { kwartier: '17:15', aantal: 4, status: 'geannuleerd' },
    { kwartier: '17:30', aantal: 1, status: 'opgehaald' }
  ]);
  assert.deepEqual(b, { '17:00': 5, '17:30': 1 });
  assert.deepEqual(bezetting([]), {});
});
test('vrijeKwartieren: zacht en hard', () => {
  const bezet = { '17:00': 19, '17:15': 18, '17:30': 20 };
  assert.deepEqual(vrijeKwartieren(editie, bezet, 2, 'zacht'), ['17:15', '17:45']);
  assert.deepEqual(vrijeKwartieren(editie, bezet, 2, 'hard'), ['17:00', '17:15', '17:30', '17:45']);
  assert.deepEqual(vrijeKwartieren(editie, bezet, 1, 'zacht'), ['17:00', '17:15', '17:45']);
});
test('vrijeKwartieren: precies op de grens mag, erboven niet', () => {
  assert.deepEqual(vrijeKwartieren(editie, { '17:00': 18 }, 2, 'zacht'), ['17:00', '17:15', '17:30', '17:45']);
  assert.deepEqual(vrijeKwartieren(editie, { '17:00': 19 }, 2, 'zacht'), ['17:15', '17:30', '17:45']);
});
test('pastInKwartier', () => {
  assert.equal(pastInKwartier(editie, { '17:00': 19 }, '17:00', 1, 'zacht'), true);
  assert.equal(pastInKwartier(editie, { '17:00': 19 }, '17:00', 2, 'zacht'), false);
  assert.equal(pastInKwartier(editie, { '17:00': 19 }, '17:00', 2, 'hard'), true);
  assert.equal(pastInKwartier(editie, {}, '17:00', 20, 'zacht'), true);
  assert.equal(pastInKwartier(editie, {}, '18:00', 1, 'zacht'), false); // geen kwartier van deze editie
});
test('volgendBestelnummer', () => {
  assert.equal(volgendBestelnummer([]), 'P-001');
  assert.equal(volgendBestelnummer(['P-001', 'P-007']), 'P-008');
  assert.equal(volgendBestelnummer(['P-007', 'P-001']), 'P-008');
  assert.equal(volgendBestelnummer(['P-999']), 'P-1000');
  assert.equal(volgendBestelnummer(['P-1000']), 'P-1001');
  assert.equal(volgendBestelnummer(['rommel', '', null, 'P-002']), 'P-003');
});
