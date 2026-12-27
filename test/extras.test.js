const test = require('node:test'); const assert = require('node:assert/strict');
const { laadApp, maakNepDeps } = require('./hulp/nepdeps.js');
const app = laadApp();
const { routeerPost_, behandelGet, leesExtras, extraBestelbaar, controleerExtras, pizzaUitsplitsing, dieetMetExtras, inkooplijst, bestellingNaarRij_, rijNaarBestelling_, sjabloonBevestiging } = app;

const BURRATA = { id: 'burrata', naam: 'Burrata', vraag: 'Aftoppen met burrata?', prijs: '2,50', allergenen: ['melk'], dier: '', ingredienten: 'burrata 1', aan: true };
const PARMA = { id: 'parmaham', naam: 'Italiaanse parmaham', vraag: 'Aftoppen met Italiaanse parmaham?', prijs: '3', allergenen: [], dier: 'varken', ingredienten: 'Prosciutto Crudo 40', aan: true };
const defs = (...a) => leesExtras(JSON.stringify(a));
const editieRij = { editie: '2027-01', actief: true, titel: 'Pizza-avond', datum: '2027-01-23', eersteKwartier: '17:00', laatsteKwartier: '17:45',
  bestellenTot: '2027-01-21 23:59', zachteGrens: 20, hardeGrens: 30, maxPerBestelling: 8, tikkieUrl: 'https://tikkie.me/x', adres: 'Palmkool 31', contactEmail: 'p@example.nl' };
const menu = [{ editie: '2027-01', id: 'margherita', naam: 'Margherita', prijs: '9', actief: true, volgorde: 1 }];
const maak = (extras, o) => maakNepDeps(Object.assign({ edities: [editieRij], menu, instellingen: extras ? { extras: JSON.stringify(extras) } : {} }, o));
const bestel = (deps, extra) => routeerPost_(JSON.stringify(Object.assign({ actie: 'bestellen', naam: 'Buur', email: 'b@example.nl', telefoon: '0611111111', kwartier: '17:00', pizzas: { margherita: 2 } }, extra)), deps);
function doe(deps, actie, extra) {
  if (!deps.sessie) deps.sessie = routeerPost_(JSON.stringify({ actie: 'keukenInloggen', idToken: 'lokaal.lokaal.lokaal' }), deps).sessie;
  return routeerPost_(JSON.stringify(Object.assign({ actie, sessie: deps.sessie }, extra)), deps);
}
const metBurrata = { extras: [{ pizza: 'margherita', aantal: 1, extras: ['burrata'] }] };

test('standaard: burrata en parmaham, uit en zonder prijs, dus niet bestelbaar en niet op de site', () => {
  const l = leesExtras('');
  assert.deepEqual(l.map((x) => [x.id, x.aan, x.prijsCenten, extraBestelbaar(x)]), [['burrata', false, null, false], ['parmaham', false, null, false]]);
  assert.equal(l[1].dier, 'varken');
  assert.deepEqual(behandelGet({ actie: 'config' }, maak(null)).extras, []);
});

test('zonder geldige prijs nooit bestelbaar, ook als hij aan staat', () => {
  for (const prijs of ['', '0', '-1', 'abc']) {
    const x = Object.assign({}, BURRATA, { prijs });
    assert.equal(extraBestelbaar(defs(x)[0]), false, prijs);
    assert.equal(bestel(maak([x]), metBurrata).code, 'ONGELDIG', prijs);
  }
  assert.equal(bestel(maak([Object.assign({}, BURRATA, { aan: false })]), metBurrata).code, 'ONGELDIG');
});

test('config toont alleen bestelbare extras, met allergeenlabels en zonder ingredienten', () => {
  const r = behandelGet({ actie: 'config' }, maak([BURRATA, Object.assign({}, PARMA, { aan: false })]));
  assert.deepEqual(r.extras, [{ id: 'burrata', naam: 'Burrata', vraag: 'Aftoppen met burrata?', prijsCenten: 250, allergenen: ['Melk'], dier: '' }]);
});

test('bestellen: de server rekent de prijs uit, een meegestuurde prijs telt niet; extras tellen niet als pizza', () => {
  const deps = maak([BURRATA]);
  const r = bestel(deps, { extras: [{ pizza: 'margherita', aantal: 1, extras: ['burrata'], prijsCenten: 1 }], totaalCenten: 5 });
  assert.equal(r.totaalCenten, 2050);
  const b = deps.opgeslagen[0];
  assert.deepEqual(b.pizzas, { margherita: 2 });
  assert.equal(b.aantal, 2);
  assert.deepEqual(b.extras, [{ pizza: 'margherita', aantal: 1, extras: [{ id: 'burrata', naam: 'Burrata', prijsCenten: 250, dier: '' }] }]);
  assert.match(deps.verstuurd[0].html, /1× Margherita<\/li>/);
  assert.match(deps.verstuurd[0].html, /1× Margherita met Burrata \(\+ € 2,50\)/);
});

test('controle: meer extras dan pizzas, pizza die niet besteld is, onbekende of dubbele extra worden geweigerd', () => {
  const d = defs(BURRATA);
  const p = { margherita: 2 };
  for (const fout of [[{ pizza: 'margherita', aantal: 3, extras: ['burrata'] }], [{ pizza: 'marinara', aantal: 1, extras: ['burrata'] }],
    [{ pizza: 'margherita', aantal: 1, extras: ['truffel'] }], [{ pizza: 'margherita', aantal: 1, extras: ['burrata', 'burrata'] }],
    [{ pizza: 'margherita', aantal: -1, extras: ['burrata'] }], [{ pizza: 'margherita', aantal: 2, extras: ['burrata'] }, { pizza: 'margherita', aantal: 1, extras: ['burrata'] }], 'x', [null]]) {
    assert.equal(controleerExtras(fout, p, d, []).ok, false, JSON.stringify(fout));
  }
  assert.deepEqual(controleerExtras(undefined, p, d, []), { ok: true, regels: [], centen: 0 });
  const twee = controleerExtras([{ pizza: 'margherita', aantal: 1, extras: ['burrata'] }, { pizza: 'margherita', aantal: 1, extras: ['burrata'] }], p, d, []);
  assert.deepEqual([twee.regels.length, twee.regels[0].aantal, twee.centen], [1, 2, 500]);
});

test('een latere prijswijziging verandert niets; wijzigen houdt de oude prijs, ook als de extra intussen uit staat', () => {
  const deps = maak([BURRATA]);
  bestel(deps, metBurrata);
  const sleutel = /sleutel=([A-Za-z0-9]+)/.exec(deps.verstuurd[0].html);
  deps.tabellen.Instellingen[0].waarde = JSON.stringify([Object.assign({}, BURRATA, { prijs: '9', aan: false })]);
  const k = sleutel ? sleutel[1] : 'K1' + 'x'.repeat(22);
  const eigen = (actie, extra) => routeerPost_(JSON.stringify(Object.assign({ actie, nummer: 'P-001', sleutel: k }, extra)), deps);
  const bekeken = eigen('eigenBekijken');
  assert.equal(bekeken.bestelling.totaalCenten, 2050);
  assert.deepEqual(bekeken.extras.map((x) => [x.id, x.prijsCenten]), [['burrata', 250]]);
  assert.deepEqual(bekeken.bestelling.extras, [{ pizza: 'margherita', aantal: 1, extras: ['burrata'] }]);
  assert.equal(eigen('eigenWijzigen', { kwartier: '17:15' }).totaalCenten, 2050);
  assert.equal(deps.opgeslagen[0].extras[0].extras[0].prijsCenten, 250);
  // meer dan je had kan niet als de extra uit staat
  assert.equal(eigen('eigenWijzigen', { extras: [{ pizza: 'margherita', aantal: 2, extras: ['burrata'] }] }).code, 'ONGELDIG');
  assert.equal(eigen('eigenWijzigen', { extras: [] }).totaalCenten, 1800);
  assert.deepEqual(deps.opgeslagen[0].extras, []);
});

test('wijzigen met minder pizzas zonder extras mee te sturen: extras worden meegeknipt', () => {
  const deps = maak([BURRATA]);
  bestel(deps, { extras: [{ pizza: 'margherita', aantal: 2, extras: ['burrata'] }] });
  const r = routeerPost_(JSON.stringify({ actie: 'eigenWijzigen', nummer: 'P-001', sleutel: 'K1' + 'x'.repeat(22), pizzas: { margherita: 1 } }), deps);
  assert.equal(r.totaalCenten, 1150);
  assert.equal(deps.opgeslagen[0].extras[0].aantal, 1);
});

test('uitsplitsing: eerst zonder extra, dan de pizzas met extra; oude bestellingen zonder extras blijven werken', () => {
  const extra = [{ id: 'burrata', naam: 'Burrata', prijsCenten: 250, dier: '' }];
  assert.deepEqual(pizzaUitsplitsing({ pizzas: { margherita: 3, funghi: 1 }, extras: [{ pizza: 'margherita', aantal: 1, extras: extra }] }),
    [{ id: 'margherita', aantal: 2, extras: [] }, { id: 'margherita', aantal: 1, extras: extra }, { id: 'funghi', aantal: 1, extras: [] }]);
  assert.deepEqual(pizzaUitsplitsing({ pizzas: { margherita: 2 } }), [{ id: 'margherita', aantal: 2, extras: [] }]);
});

test('opslag: extras staan in de kolom pizzas (geen nieuwe kolom); oude rijen en rijen zonder extras blijven gelijk', () => {
  const b = { editie: '2027-01', nummer: 'P-001', pizzas: { margherita: 2 }, extras: [{ pizza: 'margherita', aantal: 1, extras: [{ id: 'burrata', naam: 'Burrata', prijsCenten: 250, dier: '' }] }] };
  const rij = bestellingNaarRij_(b);
  const zonder = bestellingNaarRij_({ editie: '2027-01', nummer: 'P-002', pizzas: { margherita: 2 }, extras: [] });
  assert.equal(rij.length, 18);
  assert.equal(zonder[7], '{"margherita":2}');
  const terug = rijNaarBestelling_(rij);
  assert.deepEqual(terug.pizzas, { margherita: 2 });
  assert.deepEqual(terug.extras, b.extras);
  assert.deepEqual(rijNaarBestelling_(zonder).extras, []);
});

test('vega: met vlees of vis geen vega meer; vegan met melk wordt vega', () => {
  assert.equal(dieetMetExtras('vega', [{ dier: 'varken' }]), '');
  assert.equal(dieetMetExtras('vega', [{ dier: '', allergenen: ['melk'] }]), 'vega');
  assert.equal(dieetMetExtras('vegan', [{ dier: '', allergenen: ['melk'] }]), 'vega');
  assert.equal(dieetMetExtras('vegan', [{ dier: '', allergenen: ['Melk'] }]), 'vega');
  assert.equal(dieetMetExtras('vegan', []), 'vegan');
  assert.equal(dieetMetExtras('', [{ dier: '' }]), '');
});

test('inkooplijst telt de ingredienten van extras mee, niet de deegballen', () => {
  const lijst = inkooplijst([{ pizzas: {}, extras: [{ pizza: 'm', aantal: 3, extras: [{ id: 'burrata' }, { id: 'parmaham' }] }], status: 'besteld' }], [], [], defs(BURRATA, PARMA));
  assert.deepEqual(lijst.map((x) => [x.ingredient, x.totaal]), [['burrata', 3], ['Prosciutto Crudo', 120]]);
});

test('keuken: overzicht, toevoegen en dashboard tonen de extras', () => {
  const deps = maak([BURRATA, PARMA]);
  const r = doe(deps, 'keukenToevoegen', { naam: 'Aad', kwartier: '17:00', pizzas: { margherita: 2 }, extras: [{ pizza: 'margherita', aantal: 1, extras: ['burrata', 'parmaham'] }] });
  assert.equal(r.ok, true);
  const k = r.kwartieren.find((x) => x.kwartier === '17:00');
  assert.deepEqual(k.bestellingen[0].pizzas, [{ id: 'margherita', naam: 'Margherita', aantal: 1, extras: [] }, { id: 'margherita', naam: 'Margherita', aantal: 1, extras: ['Burrata', 'Italiaanse parmaham'] }]);
  assert.deepEqual(k.teMaken, { 'Margherita': 1, 'Margherita + Burrata + Italiaanse parmaham': 1 });
  assert.equal(k.bezet, 2);
  assert.equal(k.bestellingen[0].totaalTekst, '€ 23,50');
  const d = doe(deps, 'keukenDashboard');
  assert.deepEqual(d.perExtra, [{ naam: 'Burrata', aantal: 1, centen: 250 }, { naam: 'Italiaanse parmaham', aantal: 1, centen: 300 }]);
  assert.equal(d.verkocht, 2); assert.equal(d.deegballen, 2); assert.equal(d.omzetCenten, 2350);
  assert.ok(d.inkooplijst.some((x) => x.ingredient === 'burrata' && x.totaal === 1));
});

test('beheer: extra opslaan, nieuwe extra, prijs verplicht om aan te zetten, sessie verplicht', () => {
  const deps = maak(null);
  assert.equal(doe(deps, 'beheerLees').extras.length, 2);
  const zonder = doe(deps, 'beheerExtraOpslaan', { extra: Object.assign({}, BURRATA, { prijs: '' }) });
  assert.equal(zonder.code, 'ONGELDIG'); assert.ok(zonder.fouten.prijs);
  const r = doe(deps, 'beheerExtraOpslaan', { extra: BURRATA });
  assert.equal(r.ok, true);
  assert.deepEqual(r.extras.map((x) => [x.id, x.aan, x.prijs]), [['burrata', true, '2,50'], ['parmaham', false, '']]);
  const nieuw = doe(deps, 'beheerExtraOpslaan', { extra: { naam: 'Rucola', vraag: '', prijs: '1', allergenen: [], dier: '', ingredienten: 'rucola 15', aan: true } });
  assert.deepEqual([nieuw.extras[2].id, nieuw.extras[2].vraag], ['rucola', 'Aftoppen met rucola?']);
  assert.equal(doe(deps, 'beheerExtraOpslaan', { extra: { naam: 'Rucola', prijs: '1' } }).code, 'ONGELDIG');
  for (const fout of [{ naam: '' }, { naam: 'X y', dier: 'paard' }, { naam: 'X y', allergenen: ['lucht'] }, { naam: 'X y', prijs: 'veel' }]) {
    assert.equal(doe(deps, 'beheerExtraOpslaan', { extra: fout }).code, 'ONGELDIG', JSON.stringify(fout));
  }
  assert.equal(deps.tabellen.Instellingen.filter((x) => x.sleutel === 'extras').length, 1);
  assert.equal(routeerPost_(JSON.stringify({ actie: 'beheerExtraOpslaan', extra: BURRATA }), deps).code, 'SESSIE');
});
