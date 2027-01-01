const test = require('node:test'); const assert = require('node:assert/strict');
const { laadApp, maakNepDeps } = require('./hulp/nepdeps.js');
const { behandelKeuken, behandelBeheer, behandelPost } = laadApp();

const editie = (extra) => Object.assign({
  editie: '2027-01', actief: true, titel: 'Pizza-avond', datum: '2027-01-23', eersteKwartier: '17:00', laatsteKwartier: '20:45',
  bestellenTot: '2027-01-21 23:59', zachteGrens: 200, hardeGrens: 300, maxPerBestelling: 8,
  tikkieUrl: 'https://tikkie.me/pay/een', adres: 'Palmkool 31', contactEmail: 'pizza@example.nl'
}, extra);
const menu = [{ editie: '2027-01', id: 'margherita', naam: 'Margherita', omschrijving: 'Tomaat', prijs: '9', actief: true, volgorde: 1 }];
const best = (n, extra) => Object.assign({
  editie: '2027-01', nummer: 'P-' + String(n).padStart(3, '0'), moment: '2027-01-05T12:00:00.000Z', naam: 'Buur', email: 'b' + n + '@example.nl', telefoon: '',
  kwartier: '17:15', pizzas: { margherita: 1 }, aantal: 1, totaalCenten: 900, betaald: false, status: 'besteld', bron: 'site'
}, extra);
const SINDS = { 'tikkie.sinds': '2027-01-04T12:00:00.000Z https://tikkie.me/pay/een' };
const maak = (aantal, o) => maakNepDeps(Object.assign({ edities: [editie()], menu, instellingen: SINDS, bestellingen: Array.from({ length: aantal }, (_, i) => best(i + 1)) }, o));
const doe = (deps, actie, extra) => {
  const sessie = behandelKeuken({ actie: 'keukenInloggen', idToken: 'lokaal.lokaal.lokaal' }, deps).sessie;
  return (/^beheer/.test(actie) ? behandelBeheer : behandelKeuken)(Object.assign({ actie, sessie }, extra), deps);
};
const stand = (deps) => doe(deps, 'keukenOverzicht').tikkie;
const bestel = (deps, n) => behandelPost(JSON.stringify({ actie: 'bestellen', naam: 'Nieuw', email: 'nieuw' + n + '@example.nl', telefoon: '06 1234567' + n, kwartier: '17:30', pizzas: { margherita: 1 }, dieetwens: '' }), deps);
const tikkieMails = (deps) => deps.verstuurd.filter((m) => /verse Tikkie/.test(m.onderwerp));

test('tikkie: 24 bestellingen geen waarschuwing, 25 wel', () => {
  assert.deepEqual(stand(maak(24)), { aantal: 24, dagen: 6, reden: '' });
  assert.deepEqual(stand(maak(25)), { aantal: 25, dagen: 6, reden: 'vol' });
});
test('tikkie: geannuleerd en van voor deze link telt niet mee', () => {
  const deps = maak(0, { bestellingen: [best(1), best(2, { status: 'geannuleerd' }), best(3, { moment: '2027-01-03T12:00:00.000Z' })] });
  assert.equal(stand(deps).aantal, 1);
});
test('tikkie: waarschuwt bij een hoog bedrag en na 12 dagen', () => {
  assert.equal(stand(maak(0, { bestellingen: [best(1, { totaalCenten: 200000 })] })).reden, 'vol');
  assert.equal(stand(maak(0, { nu: new Date('2027-01-16T12:00:00Z') })).reden, 'oud');
  assert.equal(stand(maak(0, { nu: new Date('2027-01-16T11:59:00Z') })).reden, '');
});
test('tikkie: een nieuwe link begint opnieuw, ook rechtstreeks in de Sheet', () => {
  const deps = maak(25);
  deps.tabellen.Edities[0].tikkieUrl = 'https://tikkie.me/pay/twee';
  assert.deepEqual(stand(deps), { aantal: 0, dagen: 0, reden: '' });
  assert.equal(deps.tabellen.Instellingen.filter((r) => r.sleutel === 'tikkie.sinds').length, 1);
});
test('tikkie: opslaan in Instellingen zet de teller meteen op nul; dezelfde link niet', () => {
  const deps = maak(25);
  const waarde = () => deps.tabellen.Instellingen.find((r) => r.sleutel === 'tikkie.sinds').waarde;
  assert.equal(doe(deps, 'beheerEditieOpslaan', { editie: editie() }).ok, true);
  assert.equal(waarde(), SINDS['tikkie.sinds']);
  assert.equal(doe(deps, 'beheerEditieOpslaan', { editie: editie({ tikkieUrl: 'https://tikkie.me/pay/twee' }) }).ok, true);
  assert.match(waarde(), /pay\/twee$/);
});
test('tikkie: geen teller bij een andere betaallink', () => {
  assert.equal(stand(maak(25, { edities: [editie({ tikkieUrl: 'https://www.ing.nl/payreq/m/x' })] })), null);
});
test('tikkie: precies een mail bij de 25e bestelling', () => {
  const deps = maak(23);
  assert.equal(bestel(deps, 1).ok, true); assert.equal(tikkieMails(deps).length, 0);
  assert.equal(bestel(deps, 2).ok, true); assert.equal(tikkieMails(deps).length, 1);
  assert.equal(bestel(deps, 3).ok, true); assert.equal(tikkieMails(deps).length, 1);
});
test('tikkie: de eerste bestelling na een nieuwe link telt zelf mee; een kapotte teller breekt bestellen niet', () => {
  const deps = maak(0, { instellingen: {} });
  let t = Date.parse('2027-01-10T12:00:00Z'); deps.nu = () => new Date(t += 5);
  assert.equal(bestel(deps, 1).ok, true);
  assert.equal(stand(deps).aantal, 1);
  const stuk = maak(0, { instellingen: {} });
  const echt = stuk.opslag.voegRijToe;
  stuk.opslag.voegRijToe = (tab, r) => { if (r.sleutel === 'tikkie.sinds') throw new Error('stuk'); return echt(tab, r); };
  assert.equal(bestel(stuk, 1).ok, true);
});
