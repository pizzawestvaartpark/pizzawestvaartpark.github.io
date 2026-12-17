// Sessie en Google-inlogbewijs (apps-script/sessie.js). Verzonnen gegevens, geen Google-diensten.
const test = require('node:test'); const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { laad } = require('./hulp/laad.js');
const s = laad(['regels/hulp.js', 'apps-script/sessie.js']);

const hmac = (t, g) => crypto.createHmac('sha256', g).update(t).digest('base64url');
const DAG = 24 * 3600 * 1000;
const T = 1800000000000;
const LEDEN = [{ email: 'a@example.nl', naam: 'A', actief: true }, { email: 'b@example.nl', naam: 'B', actief: true }];
const ok = (sleutel, nu, leden) => s.controleerSessie(sleutel, nu, 'geheim', hmac, leden || LEDEN);

test('een sessie is 29 dagen geldig en na 31 dagen niet meer', () => {
  const sleutel = s.maakSessie('a@example.nl', T, 'geheim', hmac);
  assert.deepEqual(ok(sleutel, T + 29 * DAG), { ok: true, lid: LEDEN[0] });
  assert.deepEqual(ok(sleutel, T + 31 * DAG), { ok: false });
});

test('de sessie bevat geen e-mailadres, alleen verval en een afgekorte hash van 16 tekens', () => {
  const sleutel = s.maakSessie('a@example.nl', T, 'geheim', hmac);
  const inhoud = JSON.parse(Buffer.from(sleutel.split('.')[0], 'base64url').toString());
  assert.deepEqual(Object.keys(inhoud).sort(), ['h', 'v']);
  assert.equal(inhoud.h.length, 16); assert.equal(inhoud.v, T + 30 * DAG);
  assert.ok(!sleutel.includes('example') && !Buffer.from(sleutel.split('.')[0], 'base64url').toString().includes('@'));
});

test('hoofdletters en spaties in het e-mailadres maken niet uit; de sessie hoort bij het juiste lid', () => {
  const sleutel = s.maakSessie('  B@Example.NL ', T, 'geheim', hmac);
  assert.equal(ok(sleutel, T + 1).lid.email, 'b@example.nl');
});

test('een andere handtekening of een ander geheim geeft ok:false', () => {
  const sleutel = s.maakSessie('a@example.nl', T, 'geheim', hmac);
  assert.deepEqual(s.controleerSessie(sleutel, T + 1, 'ander', hmac, LEDEN), { ok: false });
  const [p, h] = sleutel.split('.');
  const kapot = p + '.' + (h[0] === 'A' ? 'B' : 'A') + h.slice(1);
  assert.deepEqual(ok(kapot, T + 1), { ok: false });
});

test('een aangepaste inhoud met de oude handtekening wordt geweigerd', () => {
  const sleutel = s.maakSessie('a@example.nl', T, 'geheim', hmac);
  const h = sleutel.split('.')[1];
  const p = Buffer.from(JSON.stringify({ h: 'x'.repeat(16), v: T + 99 * DAG })).toString('base64url');
  assert.deepEqual(ok(p + '.' + h, T + 1), { ok: false });
});

test('een lid dat gedeactiveerd of van de lijst gehaald is, is meteen ongeldig', () => {
  const sleutel = s.maakSessie('a@example.nl', T, 'geheim', hmac);
  assert.equal(ok(sleutel, T + 1).ok, true);
  assert.deepEqual(ok(sleutel, T + 1, [{ email: 'a@example.nl', naam: 'A', actief: false }, LEDEN[1]]), { ok: false });
  assert.deepEqual(ok(sleutel, T + 1, [LEDEN[1]]), { ok: false });
  assert.deepEqual(ok(sleutel, T + 1, []), { ok: false });
  assert.deepEqual(ok(sleutel, T + 1, undefined), { ok: true, lid: LEDEN[0] });
  assert.deepEqual(s.controleerSessie(sleutel, T + 1, 'geheim', hmac, null), { ok: false });
});

test('misvormde sleutels geven ok:false zonder fout', () => {
  for (const x of ['', 'a.b.c', null, undefined, 42, {}, 'geenpunt', '.', 'a.']) assert.deepEqual(ok(x, T), { ok: false });
  const goed = (obj) => { const p = Buffer.from(JSON.stringify(obj)).toString('base64url'); return p + '.' + hmac(p, 'geheim'); };
  for (const obj of [{ h: 1, v: T + 5 }, { h: 'abc', v: 'x' }, { h: 'abc' }, [1], null, 'tekst', { e: 'a@example.nl', v: T + 5 }]) assert.deepEqual(ok(goed(obj), T), { ok: false });
  const p = Buffer.from('geen json').toString('base64url');
  assert.deepEqual(ok(p + '.' + hmac(p, 'geheim'), T), { ok: false });
  assert.deepEqual(ok('%%%.' + hmac('%%%', 'geheim'), T), { ok: false });
});

function claims(extra) {
  return Object.assign({ aud: 'client-1', iss: 'https://accounts.google.com', email: 'A@X.test', email_verified: 'true', exp: '2000', name: 'Testvoornaam' }, extra || {});
}

test('controleerInlogbewijs accepteert een goed bewijs en zet het e-mailadres in kleine letters', () => {
  assert.deepEqual(s.controleerInlogbewijs(claims(), 'client-1', 1000), { ok: true, email: 'a@x.test', naam: 'Testvoornaam' });
  assert.equal(s.controleerInlogbewijs(claims({ iss: 'accounts.google.com', email_verified: true, exp: 2000 }), 'client-1', 1000).ok, true);
  assert.equal(s.controleerInlogbewijs(claims({ name: undefined }), 'client-1', 1000).naam, '');
});

test('controleerInlogbewijs weigert verkeerde aud, iss, onbevestigd adres, verlopen exp en rommel', () => {
  const nee = (c, client) => s.controleerInlogbewijs(c, client === undefined ? 'client-1' : client, 1000);
  assert.equal(nee(claims({ aud: 'andere' })).ok, false);
  assert.equal(nee(claims({ iss: 'https://evil.example' })).ok, false);
  assert.match(nee(claims({ email_verified: 'false' })).melding, /niet bevestigd/);
  assert.match(nee(claims({ exp: '999' })).melding, /verlopen/);
  assert.match(nee(claims({ exp: '1000' })).melding, /verlopen/);
  assert.match(nee(claims({ exp: undefined })).melding, /verlopen/);
  assert.equal(nee(claims({ email: '  ' })).ok, false);
  assert.equal(nee(claims(), '').ok, false);
  for (const x of [null, undefined, 'tekst', 5]) assert.equal(nee(x).ok, false);
});
