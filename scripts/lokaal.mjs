// Lokale ontwikkelserver: serveert site/ en een nep-API op /api met voorbeelddata. Geen extra npm-pakketten.
// Gebruik: npm run lokaal  (draait eerst npm run sync). Poort via PORT, standaard 8080.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const wortel = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const siteMap = path.join(wortel, 'site');
const { laadApp, maakNepDeps } = require(path.join(wortel, 'test', 'hulp', 'nepdeps.js'));
const app = laadApp();

const editieRij = {
  editie: '2027-01', actief: true, titel: 'Pizza-avond', datum: '2027-01-23', eersteKwartier: '17:00', laatsteKwartier: '19:15',
  bestellenTot: '2099-01-01 12:00', zachteGrens: 20, hardeGrens: 30, maxPerBestelling: 8,
  tikkieUrl: 'https://tikkie.me/pay/voorbeeld', adres: 'Palmkool 31', contactEmail: 'pizzawestvaartpark@gmail.com'
};
const menuRijen = [
  ['margherita', 'Margherita', 'Tomaat, mozzarella, basilicum', '9', false],
  ['marinara', 'Marinara', 'Tomaat, knoflook, oregano (vegan)', '8', false],
  ['diavola', 'Diavola', 'Tomaat, mozzarella, pittige salami', '11', false],
  ['prosciutto-funghi', 'Prosciutto e funghi', 'Tomaat, mozzarella, ham, champignons', '12', false],
  ['quattro-formaggi', 'Quattro formaggi', 'Mozzarella, gorgonzola, provolone, Parmezaan', '12', false],
  ['bambini', 'Pizza bambini', 'Kleine pizza met tomaat en mozzarella', '6', true]
].map(([id, naam, omschrijving, prijs, uitgelicht], i) => ({
  editie: '2027-01', id, naam, omschrijving, prijs, uitgelicht, actief: true, volgorde: i + 1
}));
const bestelling = (nummer, naam, kwartier, pizzas, extra) => {
  const aantal = Object.values(pizzas).reduce((a, b) => a + b, 0);
  return Object.assign({
    editie: '2027-01', nummer, moment: '2027-01-05T10:00:00.000Z', naam, email: 'buur@example.nl', telefoon: '0612345678',
    kwartier, pizzas, aantal, totaalCenten: aantal * 900, dieetwens: '', betaald: false, status: 'besteld', bron: 'site', bedanktVerstuurd: false
  }, extra || {});
};
const voorbeeldBestellingen = [
  bestelling('P-001', 'Familie De Vries', '17:00', { margherita: 4, bambini: 2 }),
  bestelling('P-002', 'Sanne Bakker', '17:15', { diavola: 3 }, { betaald: true }),
  bestelling('P-003', 'Jan Smit', '17:30', { margherita: 8, marinara: 4 }),
  bestelling('P-004', 'Buren nr 12', '17:30', { 'prosciutto-funghi': 6 }),
  bestelling('P-005', 'Els Willems', '17:30', { diavola: 1 }, { dieetwens: 'Glutenvrij graag' })
];

const deps = maakNepDeps({ edities: [editieRij], menu: menuRijen, bestellingen: voorbeeldBestellingen, nu: undefined });
deps.nu = () => new Date();
// inloggen: de nep-haalInlogbewijs uit nepdeps.js accepteert het token 'lokaal' als pizzawestvaartpark@gmail.com (alleen in deze lokale server)
deps.clientId = 'lokaal';
deps.mailer.stuur = (mail) => { console.log(`[mail] aan ${mail.aan}: ${mail.onderwerp}`); };

const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json' };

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
      req.on('data', (d) => { tekst += d; if (tekst.length > 100000) req.destroy(); });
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
  res.writeHead(200, { 'Content-Type': types[path.extname(bestand)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(bestand).pipe(res);
});

const poort = Number(process.env.PORT) || 8080;
server.listen(poort, '127.0.0.1', () => console.log(`Pizza-avond lokaal op http://localhost:${poort}  (keuken: knop "Lokaal inloggen")`));
