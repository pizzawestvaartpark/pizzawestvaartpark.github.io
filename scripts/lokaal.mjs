// Lokale ontwikkelserver: serveert site/ en een nep-API op /api met voorbeelddata. Geen extra npm-pakketten.
// Gebruik: npm run lokaal  (draait eerst npm run sync). Poort via PORT, standaard 8080.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const wortel = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const siteMap = path.join(wortel, 'site');
const { laadApp, maakNepDeps } = require(path.join(wortel, 'test', 'hulp', 'nepdeps.js'));
const app = laadApp();

const sha = (t) => crypto.createHash('sha256').update(t).digest('hex');
// Bekende sleutels voor de persoonlijke pagina's (alleen lokaal): ?bestelling=P-006&sleutel=SLEUTEL_P006
const SLEUTEL_P006 = 'AbCdEfGhIjKlMnOpQrStUvWx'; // onbetaald, te wijzigen/annuleren
const SLEUTEL_P002 = 'BetaaldBestelling0002xyz'; // betaald
const SLEUTEL_AFMELDEN = 'AfmeldenInteresse0001abc';
for (const k of [SLEUTEL_P006, SLEUTEL_P002, SLEUTEL_AFMELDEN]) if (k.length !== 24) throw new Error('sleutel moet 24 tekens zijn: ' + k);

// maxPizzas: leeg = geen maximum. Zet MAXPIZZAS=32 om de uitverkocht-melding te zien (er staan 32 pizza's in de voorbeeldbestellingen).
const extrasRij = process.env.EXTRAS ? JSON.stringify([{ id: "burrata", naam: "Burrata", vraag: "Aftoppen met burrata?", prijs: "1,50", allergenen: ["melk"], dier: "", ingredienten: "burrata 1", aan: true }, { id: "parmaham", naam: "Prosciutto Crudo", vraag: "Aftoppen met Prosciutto Crudo?", prijs: "2,00", allergenen: [], dier: "varken", ingredienten: "Prosciutto Crudo 40", aan: true }]) : "";
const maxPizzas = process.env.MAXPIZZAS === undefined ? '' : Number(process.env.MAXPIZZAS);
const editieRij = {
  editie: '2027-01', actief: !process.env.NOACTIEF, titel: 'Pizza-avond', datum: '2027-01-23', eersteKwartier: '17:00', laatsteKwartier: '19:15',
  bestellenTot: '2099-01-01 12:00', zachteGrens: 20, hardeGrens: 30, maxPerBestelling: 8, maxPizzas,
  tikkieUrl: 'https://tikkie.me/pay/voorbeeld', adres: 'Palmkool 31', contactEmail: 'pizzawestvaartpark@gmail.com'
};
// receptenboek en ingrediënten: de startvulling uit setup.js
const start = app.voorbeeldRijen();
// menu van de avond: een selectie uit het receptenboek (de rest van het receptenboek is alleen voor de keuken)
const prijzen = { 'Klassiek': '9', 'Deluxe special': '12', 'Kinderen': '6' };
const opHetMenu = ['margherita', 'pittige-salami', 'tonijn', 'salsiccia', 'vega', 'bianca-prosciutto', 'marinara', 'bambini'];
const menuRijen = opHetMenu.map((id, i) => {
  const r = start.Recepten.find((x) => x.id === id);
  return { editie: '2027-01', id, naam: '', omschrijving: '', prijs: prijzen[r.categorie], uitgelicht: id === 'bambini', actief: true, volgorde: i + 1 };
});
const bestelling = (nummer, naam, kwartier, pizzas, extra) => {
  const aantal = Object.values(pizzas).reduce((a, b) => a + b, 0);
  return Object.assign({
    editie: '2027-01', nummer, moment: '2027-01-05T10:00:00.000Z', naam, email: 'buur@example.nl', telefoon: '0612345678',
    kwartier, pizzas, aantal, totaalCenten: aantal * 900, dieetwens: '', betaald: false, status: 'besteld', bron: 'site', bedanktVerstuurd: false, sleutelHash: '', herinnerdOp: '', interesse: false
  }, extra || {});
};
const voorbeeldBestellingen = [
  bestelling('P-001', 'Familie De Vries', '17:00', { margherita: 4, bambini: 2 }),
  bestelling('P-002', 'Sanne Bakker', '17:15', { diavola: 3 }, { betaald: true }),
  bestelling('P-003', 'Jan Smit', '17:30', { margherita: 8, marinara: 4 }),
  bestelling('P-004', 'Buren nr 12', '17:30', { 'prosciutto-funghi': 6 }),
  bestelling('P-005', 'Els Willems', '17:30', { diavola: 1 }, { dieetwens: 'Glutenvrij graag' }),
  bestelling('P-006', 'Mieke Jansen', '18:00', { margherita: 2, funghi: 1, bambini: 1 }, { totaalCenten: 3300, dieetwens: 'Geen noten', sleutelHash: sha(SLEUTEL_P006), email: 'mieke@example.nl' })
];
voorbeeldBestellingen[1].sleutelHash = sha(SLEUTEL_P002);
const voorbeeldInteresse = [{ email: 'buur@example.nl', naam: 'Buur', sinds: '2027-01-05T10:00:00.000Z', sleutelHash: sha(SLEUTEL_AFMELDEN), actief: true }];

// TIKKIEVOL=1: 25 extra bestellingen sinds de laatste Tikkie, om de waarschuwing in de keuken te zien
const tikkieVol = !!process.env.TIKKIEVOL;
if (tikkieVol) for (let i = 10; i < 35; i++) voorbeeldBestellingen.push(bestelling('P-0' + i, 'Buur ' + i, '18:45', { margherita: 1 }, { moment: new Date().toISOString() }));

const deps = maakNepDeps({
  edities: [editieRij], menu: menuRijen, bestellingen: voorbeeldBestellingen, nu: undefined,
  ingredienten: start.Ingredienten, recepten: start.Recepten, interesse: voorbeeldInteresse, instellingen: Object.assign({ siteUrl: 'http://127.0.0.1:8080/' }, tikkieVol ? { 'tikkie.sinds': '2027-01-01T00:00:00.000Z https://tikkie.me/pay/voorbeeld' } : {}, extrasRij ? { extras: extrasRij } : {})
});
deps.nu = () => new Date();
// inloggen: de nep-haalInlogbewijs uit nepdeps.js accepteert het token 'lokaal' als pizzawestvaartpark@gmail.com (alleen in deze lokale server)
deps.clientId = 'lokaal';
deps.mailer.stuur = (mail) => { console.log(`[mail] aan ${mail.aan}: ${mail.onderwerp}`); };

const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.mp4': 'video/mp4', '.json': 'application/json' };

fs.writeFileSync(path.join(siteMap, 'config.js'), "var API_URL = '/api'; var OAUTH_CLIENT_ID = 'lokaal'; var LOKAAL = true;\n");

function json(res, status, object) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(object));
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/api') {
    if (req.method === 'GET') return json(res, 200, app.behandelGet(Object.fromEntries(url.searchParams), deps));
    if (req.method === 'POST') {
      let tekst = '';
      req.on('data', (d) => { tekst += d; if (tekst.length > 300000) req.destroy(); });
      req.on('end', () => json(res, 200, app.routeerPost_(tekst, deps)));
      return;
    }
    return json(res, 405, { ok: false });
  }
  let pad = decodeURIComponent(url.pathname);
  if (pad.endsWith('/')) pad += 'index.html';
  const bestand = path.normalize(path.join(siteMap, pad));
  if (!bestand.startsWith(siteMap + path.sep) || !fs.existsSync(bestand) || !fs.statSync(bestand).isFile()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('Niet gevonden');
  }
  const kop = { 'Content-Type': types[path.extname(bestand)] || 'application/octet-stream', 'Cache-Control': 'no-store', 'Accept-Ranges': 'bytes' };
  // Safari speelt video alleen af als de server deelverzoeken (Range) beantwoordt, zoals GitHub Pages doet
  const grootte = fs.statSync(bestand).size;
  const deel = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  if (deel && (deel[1] || deel[2])) {
    const van = deel[1] ? Number(deel[1]) : Math.max(0, grootte - Number(deel[2]));
    const tot = deel[1] && deel[2] ? Math.min(Number(deel[2]), grootte - 1) : grootte - 1;
    if (van > tot) { res.writeHead(416, { 'Content-Range': `bytes */${grootte}` }); return res.end(); }
    res.writeHead(206, Object.assign(kop, { 'Content-Range': `bytes ${van}-${tot}/${grootte}`, 'Content-Length': tot - van + 1 }));
    return fs.createReadStream(bestand, { start: van, end: tot }).pipe(res);
  }
  res.writeHead(200, Object.assign(kop, { 'Content-Length': grootte }));
  fs.createReadStream(bestand).pipe(res);
});

const poort = Number(process.env.PORT) || 8080;
server.listen(poort, '127.0.0.1', () => console.log(`Pizza-avond lokaal op http://localhost:${poort}  (keuken: knop "Lokaal inloggen")\nPersoonlijke pagina: /?bestelling=P-006&sleutel=${SLEUTEL_P006}  (betaald: P-002 / ${SLEUTEL_P002}); afmelden: /?afmelden=${SLEUTEL_AFMELDEN}`));
