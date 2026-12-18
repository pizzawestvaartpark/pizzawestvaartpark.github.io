const test = require('node:test'); const assert = require('node:assert/strict');
const { laadApp } = require('./hulp/nepdeps.js');
const { verstuurMetWachtrij_, verwerkMailwachtrijMet_, volgendeMailStatus_ } = laadApp();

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

test('wachtrij:false (oven-mail): mislukt versturen of quota op komt niet in de wachtrij; logregel met soort en nummer, zonder adres', () => {
  const oven = { aan: 'jan@example.nl', onderwerp: 'Oven', html: 'x', wachtrij: false, nummer: 'P-007' };
  const stuk = io({ stuur: () => { throw new Error('Invalid email jan@example.nl'); } });
  assert.equal(verstuurMetWachtrij_(oven, stuk.io), 'mislukt');
  assert.equal(stuk.wachtrij.length, 0);
  assert.deepEqual(stuk.gelogd.map((l) => [l[0], l[1]]), [['mail', 'P-007']]);
  assert.ok(!JSON.stringify(stuk.gelogd).includes('jan@example.nl'));
  const op = io({ quota: () => 0 });
  assert.equal(verstuurMetWachtrij_(oven, op.io), 'mislukt');
  assert.equal(op.wachtrij.length, 0);
  // lukt het wel, dan gewoon verstuurd
  const goed = io();
  assert.equal(verstuurMetWachtrij_(oven, goed.io), 'verstuurd');
});

test('volgendeMailStatus_: weg bij verstuurd, drie fouten -> mislukt', () => {
  assert.deepEqual(volgendeMailStatus_('verstuurd', 0), { weg: true });
  assert.deepEqual(volgendeMailStatus_('fout', 0), { status: 'wachtend', pogingen: 1 });
  assert.deepEqual(volgendeMailStatus_('fout', 1), { status: 'wachtend', pogingen: 2 });
  assert.deepEqual(volgendeMailStatus_('fout', 2), { status: 'mislukt', pogingen: 3 });
  assert.deepEqual(volgendeMailStatus_('terug', 2), { status: 'wachtend', pogingen: 2 });
});

const wachtIo = (items, o) => {
  const u = { stappen: [], verstuurd: [], afgerond: null };
  u.io = Object.assign({
    claim: (max) => { u.stappen.push('claim'); u.claimMax = max; return items.slice(0, max); },
    quota: () => 100,
    stuur: (i) => { u.stappen.push('stuur'); u.verstuurd.push(i.sleutel); },
    afronden: (r) => { u.stappen.push('afronden'); u.afgerond = r; }
  }, o);
  return u;
};
const wacht = (n, extra) => Array.from({ length: n }, (_, i) => Object.assign({ sleutel: 'k' + i, aan: 'a@example.nl', onderwerp: 'o', html: 'h', pogingen: 0 }, extra));

test('verwerkMailwachtrij: claimt hooguit 10, verstuurt buiten claim en afronden, meldt aantal', () => {
  const u = wachtIo(wacht(25));
  assert.equal(verwerkMailwachtrijMet_(u.io), 10);
  assert.equal(u.claimMax, 10);
  assert.equal(u.stappen[0], 'claim'); assert.equal(u.stappen[u.stappen.length - 1], 'afronden');
  assert.equal(u.stappen.filter((x) => x === 'stuur').length, 10);
  assert.equal(u.afgerond.length, 10);
  assert.ok(u.afgerond.every((r) => r.weg === true));
});

test('verwerkMailwachtrij: fout telt een poging, derde fout is mislukt; quota op geeft terug zonder poging', () => {
  const stuk = wachtIo([{ sleutel: 'a', pogingen: 0 }, { sleutel: 'b', pogingen: 2 }], { stuur: (i) => { throw new Error('stuk'); } });
  assert.equal(verwerkMailwachtrijMet_(stuk.io), 0);
  assert.deepEqual(stuk.afgerond.map((r) => [r.sleutel, r.status, r.pogingen]), [['a', 'wachtend', 1], ['b', 'mislukt', 3]]);
  const geenQuota = wachtIo([{ sleutel: 'a', pogingen: 1 }], { quota: () => 0 });
  assert.equal(verwerkMailwachtrijMet_(geenQuota.io), 0);
  assert.deepEqual(geenQuota.afgerond.map((r) => [r.sleutel, r.status, r.pogingen]), [['a', 'wachtend', 1]]);
  assert.equal(geenQuota.verstuurd.length, 0);
});

test('verwerkMailwachtrij: een fout bij afronden gooit niet door als er niets te doen was', () => {
  const leeg = wachtIo([]);
  assert.equal(verwerkMailwachtrijMet_(leeg.io), 0);
});

const { mailTekstVan_, mailOpties_ } = laadApp();
test('platte tekst houdt links en leest entiteiten terug', () => {
  const t = mailTekstVan_('<p>Gebruik <a href="https://x.nl/?a=1&amp;b=2" style="c">je link</a> &amp; zo&#39;n &euro;</p><ul><li>2× Margherita</li></ul>');
  assert.match(t, /je link \(https:\/\/x\.nl\/\?a=1&b=2\)/);
  assert.match(t, /& zo'n/);
  assert.match(t, /2× Margherita/);
  assert.doesNotMatch(t, /<|&amp;/);
});
test('mail heeft afzendernaam en platte tekst', () => {
  const o = mailOpties_({ aan: 'jan@example.nl', onderwerp: 'Hoi', html: '<p>Hoi</p>' });
  assert.equal(o.name, 'Pizza Westvaartpark'); assert.equal(o.to, 'jan@example.nl'); assert.equal(o.body.trim(), 'Hoi'); assert.equal(o.htmlBody, '<p>Hoi</p>');
});
