// De scripts van de site, met een kleine nep-DOM.
const test = require('node:test'); const assert = require('node:assert/strict');
const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');
const { maakNepDom } = require('./hulp/nepdom.js');
const wortel = path.join(__dirname, '..');
const wacht = () => new Promise((r) => setImmediate(r));

/* ---------- foto's ---------- */

const FOTOBESTANDEN = ['extra-burrata', 'extra-parmaham', 'pizza-bambini', 'pizza-bianca-funghi-burrata', 'pizza-bianca-prosciutto',
  'pizza-margherita', 'pizza-pittige-salami', 'pizza-salsiccia', 'pizza-tonijn', 'pizza-vega'];

test('foto\'s: precies de gekoppelde productfoto\'s staan op de site', () => {
  const namen = fs.readdirSync(path.join(wortel, 'site', 'afbeeldingen')).filter((n) => /^(pizza|extra)-.*\.webp$/.test(n)).map((n) => n.slice(0, -5)).sort();
  assert.deepEqual(namen, FOTOBESTANDEN);
});

test('foto bij een extra: eigen alt-tekst en het onderschrift "Voorbeeld van een pizza met deze aftopping."', () => {
  const dom = maakNepDom({ globals: { FOTOS: FOTOBESTANDEN } });
  dom.laad(['site/foto.js'], ['Fotos']);
  const alt = { burrata: 'Witte pizza funghi met burrata en rucola', parmaham: 'Pizza met prosciutto crudo en rucola' };
  Object.keys(alt).forEach((id) => {
    const knop = dom.window.extraInfoKnop(id, id);
    assert.ok(knop, id);
    knop.click();
    const d = dom.body.querySelector('dialog');
    assert.equal(d.querySelector('.foto-plaat').alt, alt[id]);
    assert.equal(d.querySelector('.foto-plaat').src, 'afbeeldingen/extra-' + id + '.webp');
    assert.equal(d.querySelector('.foto-omschrijving').textContent, 'Voorbeeld van een pizza met deze aftopping.');
    d.removeAttribute('open');
  });
  assert.equal(dom.window.extraInfoKnop('onbekend', 'Onbekend'), null);
});

/* ---------- diersoort bij een extra ---------- */

test('een extra met een diersoort krijgt hetzelfde icoon als een pizza', () => {
  const dom = maakNepDom();
  const uit = dom.laad(['regels/geld.js', 'regels/hulp.js', 'regels/recepten.js', 'regels/dieren.js', 'regels/extras.js', 'site/iconen.js', 'site/extrakeuze.js'], ['ExtraKeuze', 'Iconen']);
  dom.window.Iconen = uit.Iconen;
  const doel = dom.el('vak');
  uit.ExtraKeuze.teken(doel, {
    pizza: { id: 'margherita', naam: 'Margherita', dieet: 'vega', allergenen: [] }, aantal: 1, keuzes: {}, voorvoegsel: 'x', onWissel() {},
    extras: [{ id: 'burrata', naam: 'Burrata', vraag: 'Burrata?', prijsCenten: 250, allergenen: [], dier: '' }, { id: 'parmaham', naam: 'Parmaham', vraag: 'Parmaham?', prijsCenten: 300, allergenen: [], dier: 'varken' }]
  });
  const iconen = doel.querySelectorAll('svg');
  assert.equal(iconen.length, 1);
  assert.equal(iconen[0].getAttribute('aria-label'), 'Varken');
});

/* ---------- wachtscherm en video ---------- */

function metOven(t, opties) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] });
  const dom = maakNepDom(opties);
  const { Oven } = dom.laad(['site/oven.js'], ['Oven']);
  return { dom, Oven, scherm: () => dom.body.querySelector('.oven-scherm'), live: () => dom.body.querySelector('.oven-live') };
}

test('wachtscherm: de korte video wordt pas geladen bij bereid(), stil, in een lus en inline', (t) => {
  const { dom, Oven, scherm } = metOven(t);
  assert.equal(dom.body.querySelectorAll('video').length, 0);
  Oven.bereid(); Oven.bereid();
  const videos = dom.body.querySelectorAll('video');
  assert.equal(videos.length, 1);
  assert.equal(videos[0].src, 'video/oven-kort.mp4');
  assert.equal(videos[0].muted, true); assert.equal(videos[0].loop, true);
  assert.ok(videos[0].hasAttribute('playsinline') && videos[0].hasAttribute('muted'));
  assert.equal(scherm().hidden, true);
});

test('wachtscherm: blijft minstens 2,5 seconden staan', (t) => {
  const { Oven, scherm } = metOven(t);
  let klaar = 0;
  Oven.toon();
  assert.equal(scherm().hidden, false);
  t.mock.timers.tick(1000);
  Oven.na(() => klaar++);
  t.mock.timers.tick(1499);
  assert.equal(klaar, 0); assert.equal(scherm().hidden, false);
  t.mock.timers.tick(1);
  assert.equal(klaar, 1); assert.equal(scherm().hidden, true);
});

test('wachtscherm: na een trage server direct door', (t) => {
  const { Oven, scherm } = metOven(t);
  let klaar = 0;
  Oven.toon(); t.mock.timers.tick(4000);
  Oven.na(() => klaar++); t.mock.timers.tick(0);
  assert.equal(klaar, 1); assert.equal(scherm().hidden, true);
});

test('wachtscherm: elke paar seconden een andere regel; schermlezers horen alleen dat de bestelling verstuurd wordt', (t) => {
  const { dom, Oven, live } = metOven(t);
  Oven.toon(); t.mock.timers.tick(100);
  const regel = () => dom.body.querySelector('.oven-regel').textContent;
  assert.equal(regel(), 'Nog even geduld. Jouw pizza maken we met liefde voor jou.');
  const gezien = new Set([regel()]);
  for (let i = 0; i < 5; i++) { t.mock.timers.tick(3200); gezien.add(regel()); assert.equal(live().textContent, 'Je bestelling wordt verstuurd'); }
  assert.ok(gezien.size >= 6, [...gezien].join(' | '));
  assert.equal(dom.body.querySelector('.oven-regel').getAttribute('aria-hidden'), 'true');
  assert.equal(live().getAttribute('aria-live'), 'polite');
  Oven.sluit();
  assert.equal(live().textContent, '');
});

for (const [naam, opties] of [['verminderde beweging', { reducedMotion: true }], ['databesparing', { saveData: true }]]) {
  test('wachtscherm bij ' + naam + ': posterfoto in plaats van video', (t) => {
    const { dom, Oven } = metOven(t, opties);
    Oven.toon();
    assert.equal(dom.body.querySelectorAll('video').length, 0);
    assert.equal(dom.body.querySelector('img').src, 'video/oven-poster.webp');
  });
}

test('wachtscherm: lukt de video niet, dan de poster; lukt die ook niet, dan alleen de kleur', (t) => {
  const { dom, Oven } = metOven(t);
  Oven.toon();
  dom.body.querySelector('video').dispatch('error');
  assert.equal(dom.body.querySelectorAll('video').length, 0);
  const img = dom.body.querySelector('img');
  assert.equal(img.src, 'video/oven-poster.webp');
  img.dispatch('error');
  assert.equal(dom.body.querySelectorAll('img').length, 0);
});

test('videokaart: niets geladen tot de tik; dan de lange video met geluid en bediening', (t) => {
  const { dom, Oven } = metOven(t);
  const doel = dom.el('bedankt-video');
  Oven.kaart(doel);
  assert.equal(doel.querySelectorAll('video').length, 0);
  assert.match(doel.textContent, /Zet je geluid aan: 2 minuten knisperend vuur/);
  const mb = Math.round(fs.statSync(path.join(wortel, 'site', 'video', 'oven-lang.mp4')).size / 1e6);
  assert.match(doel.textContent, new RegExp('Ongeveer ' + mb + ' MB'));
  doel.querySelector('button').click();
  const v = doel.querySelector('video');
  assert.equal(v.src, 'video/oven-lang.mp4');
  assert.equal(v.controls, true);
  assert.equal(v.muted || false, false);
  assert.ok(v.hasAttribute('playsinline'));
  assert.equal(v.gespeeld, 1);
  v.dispatch('error');
  assert.equal(doel.querySelectorAll('video').length, 0);
  assert.equal(doel.querySelector('img').src, 'video/oven-poster.webp');
});

/* ---------- bestelpagina ---------- */

const config = (kwartieren) => ({
  ok: true,
  editie: { editie: '2027-01', titel: 'Pizza-avond', datum: '2027-01-23', adres: 'Palmkool 31', open: true, maxPerBestelling: 8 },
  menu: [{ id: 'margherita', naam: 'Margherita', prijsCenten: 900, allergenen: [], dieren: [], dieet: 'vega' }], extras: [], kwartieren, uitverkocht: false
});
const KW = [{ kwartier: '17:00', label: '17:00–17:15', status: 'rustig', vrij: 8, drukte: 'rustig' }, { kwartier: '17:15', label: '17:15–17:30', status: 'vol', vrij: 0, drukte: 'druk' }];

async function pagina(t, antwoord, kwartieren) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] });
  const verzonden = [];
  const Api = { haalConfig: () => Promise.resolve(config(kwartieren || KW)), stuur: (o) => { verzonden.push(o); return antwoord(o); } };
  const dom = maakNepDom({ globals: { Api, API_URL: '/api' } });
  const uit = dom.laad(['regels/hulp.js', 'regels/geld.js', 'regels/recepten.js', 'regels/dieren.js', 'regels/extras.js', 'site/extrakeuze.js', 'site/oven.js'], ['Oven']);
  dom.window.Oven = uit.Oven;
  // bestellen.js gebruikt dezelfde regels als hierboven
  dom.laad(['regels/hulp.js', 'regels/geld.js', 'regels/recepten.js', 'regels/dieren.js', 'regels/extras.js', 'site/extrakeuze.js', 'site/bestellen.js'], []);
  await wacht();
  return {
    dom, verzonden,
    radios: () => dom.el('kwartieren').querySelectorAll('input'),
    bestel: () => dom.el('formulier').dispatch('submit'),
    scherm: () => dom.body.querySelector('.oven-scherm'),
    plus: () => dom.el('plus-margherita').click()
  };
}
const goed = { ok: true, nummer: 'P-009', totaalTekst: '€ 9,00', kwartierLabel: '17:00–17:15', adres: 'Palmkool 31', tikkieUrl: 'https://tikkie.me/x' };

test('bestelpagina: de status bepaalt welk kwartier te kiezen is', async (t) => {
  const p = await pagina(t, () => new Promise(() => {}));
  assert.deepEqual(p.radios().map((r) => r.disabled), [false, true]);
});

test('bestelpagina: een oud script zonder status werkt nog met vrij', async (t) => {
  const p = await pagina(t, () => new Promise(() => {}), [{ kwartier: '17:00', label: '17:00–17:15', vrij: 1 }]);
  p.plus();
  assert.deepEqual(p.radios().map((r) => r.disabled), [false]);
  p.plus();
  assert.deepEqual(p.radios().map((r) => r.disabled), [true]);
});

test('bestelpagina: VOL toont de melding van de server en blokkeert dat kwartier voor zoveel pizza\'s', async (t) => {
  const p = await pagina(t, () => Promise.resolve({ ok: false, code: 'VOL', melding: 'Past niet meer.', kwartieren: KW }));
  p.plus(); p.plus();
  p.radios()[0].dispatch('change');
  p.bestel(); await wacht(); await wacht();
  assert.equal(p.dom.el('melding-vol').textContent, 'Past niet meer.');
  assert.equal(p.scherm().hidden, true);
  assert.equal(p.radios()[0].disabled, true);
  p.dom.el('min-margherita').click();
  assert.equal(p.radios()[0].disabled, false);
});

test('bestelpagina: korte video pas na de eerste pizza; wachtscherm bij Bestellen, niet dubbel versturen, bevestiging na 2,5 s', async (t) => {
  let los;
  const p = await pagina(t, () => new Promise((r) => { los = r; }));
  assert.equal(p.dom.body.querySelectorAll('video').length, 0);
  p.plus();
  assert.equal(p.dom.body.querySelectorAll('video').length, 1);
  p.bestel(); p.bestel();
  assert.equal(p.verzonden.length, 1);
  assert.equal(p.scherm().hidden, false);
  los(goed); await wacht(); await wacht();
  p.bestel();
  assert.equal(p.verzonden.length, 1, 'ook tijdens het uitwachten niet nog eens');
  assert.equal(p.scherm().hidden, false);
  t.mock.timers.tick(2500); await wacht();
  assert.equal(p.scherm().hidden, true);
  assert.equal(p.dom.el('bedankt').hidden, false);
  assert.equal(p.dom.el('bedankt-nummer').textContent, 'P-009');
  assert.match(p.dom.el('bedankt-video').textContent, /knisperend vuur/);
});

for (const [naam, antwoord] of [
  ['een fout van de server', () => Promise.resolve({ ok: false, code: 'ONGELDIG', fouten: { naam: 'Vul je naam in.' } })],
  ['geen verbinding', () => Promise.reject(new Error('net'))],
  ['een onbekende fout', () => Promise.resolve({ ok: false, code: 'FOUT' })]
]) {
  test('bestelpagina: ' + naam + ' verschijnt meteen, het formulier blijft ingevuld', async (t) => {
    const p = await pagina(t, antwoord);
    p.plus();
    p.dom.el('naam').value = 'Mieke';
    p.bestel(); await wacht(); await wacht();
    assert.equal(p.scherm().hidden, true);
    assert.equal(p.dom.el('naam').value, 'Mieke');
    assert.equal(p.dom.el('aantal-margherita').textContent, '1');
    assert.equal(p.dom.el('bestelknop').disabled, false);
    assert.ok(p.dom.el('fout-naam').textContent || p.dom.el('fout-algemeen').textContent);
  });
}

/* ---------- site ---------- */

test('bevestiging: nummer, bedrag en betaalknop staan vóór de rest', () => {
  const html = fs.readFileSync(path.join(wortel, 'site', 'index.html'), 'utf8');
  const vak = html.slice(html.indexOf('<section id="bedankt"'));
  const plek = ['id="bedankt-nummer"', 'id="bedankt-totaal"', 'id="tikkie"', 'id="bedankt-kwartier"', 'id="bedankt-video"'].map((s) => vak.indexOf(s));
  assert.ok(plek.every((p) => p > 0), plek.join());
  assert.deepEqual(plek, [...plek].sort((a, b) => a - b));
});

test('video\'s en poster worden door de Pages-bouw meegenomen', async () => {
  const { bouwPages } = await import('../scripts/bouw-pages.mjs');
  const uit = fs.mkdtempSync(path.join(os.tmpdir(), 'pages-'));
  try {
    bouwPages(wortel, uit);
    for (const n of ['oven-kort.mp4', 'oven-lang.mp4', 'oven-poster.webp']) {
      for (const m of ['', 'test']) assert.equal(fs.statSync(path.join(uit, m, 'video', n)).size, fs.statSync(path.join(wortel, 'site', 'video', n)).size);
    }
  } finally { fs.rmSync(uit, { recursive: true, force: true }); }
});
