const test = require('node:test'); const assert = require('node:assert/strict');
const { laadApp } = require('./hulp/nepdeps.js');
const { verstuurMetWachtrij_ } = laadApp();

const mail = { aan: 'jan@example.nl', onderwerp: 'Hoi', html: 'x' };
const io = (o) => { const u = { gelogd: [], wachtrij: [], verstuurd: [] };
  u.io = Object.assign({ quota: () => 10, stuur: (m) => u.verstuurd.push(m), wachtrij: (m, f) => u.wachtrij.push([m, f]), log: (s, n, t) => u.gelogd.push([s, n, t]) }, o);
  return u; };

test('versturen lukt', () => { const u = io(); assert.equal(verstuurMetWachtrij_(mail, u.io), 'verstuurd'); assert.equal(u.verstuurd.length, 1); });
test('quota op -> wachtrij', () => { const u = io({ quota: () => 0 }); assert.equal(verstuurMetWachtrij_(mail, u.io), 'wachtrij'); assert.equal(u.wachtrij[0][1], 'quota op'); });
test('stuurfout -> wachtrij', () => { const u = io({ stuur: () => { throw new Error('stuk'); } }); assert.equal(verstuurMetWachtrij_(mail, u.io), 'wachtrij'); });
test('wachtrij faalt ook -> mislukt, logregel zonder adres', () => {
  const u = io({ stuur: () => { throw new Error('Invalid email jan@example.nl'); }, wachtrij: () => { throw new Error('jan@example.nl'); } });
  assert.equal(verstuurMetWachtrij_(mail, u.io), 'mislukt');
  assert.ok(!JSON.stringify(u.gelogd).includes('jan@example.nl'));
});
