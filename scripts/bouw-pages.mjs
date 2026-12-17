// Bouwt de GitHub Pages-map: <uit>/ = site/ met prod-config, <uit>/test/ = site/ met test-config.
// Gebruik: node scripts/bouw-pages.mjs [uitmap]   (standaard _site)
// oauthClientId (openbaar OAuth-client-ID voor "Inloggen met Google" op de keuken) komt als OAUTH_CLIENT_ID in config.js. LOKAAL wordt hier nooit gezet.
// apiUrl leeg: toch bouwen; de pagina toont dan "Binnenkort ..." (zie site/bestellen.js en keuken.js).
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { synchroniseer } from './sync.mjs';

export function bouwPages(wortel, uit) {
  synchroniseer(wortel);
  rmSync(uit, { recursive: true, force: true });
  const doelen = { prod: uit, test: join(uit, 'test') };
  // eerst test-map weg uit de bron-kopie: we kopiëren site/ naar beide doelen
  for (const naam of ['prod', 'test']) {
    const bestand = join(wortel, 'omgeving', naam + '.json');
    if (!existsSync(bestand)) throw new Error(`omgeving/${naam}.json ontbreekt.`);
    const o = JSON.parse(readFileSync(bestand, 'utf8'));
    mkdirSync(doelen[naam], { recursive: true });
    cpSync(join(wortel, 'site'), doelen[naam], { recursive: true, filter: (p) => !p.endsWith('config.js') || dirname(p) !== join(wortel, 'site') });
    writeFileSync(join(doelen[naam], 'config.js'),
      `var API_URL = ${JSON.stringify(o.apiUrl || '')}; var SITE_URL = ${JSON.stringify(o.siteUrl || '')}; var OAUTH_CLIENT_ID = ${JSON.stringify(o.oauthClientId || '')};\n`);
  }
  // de testsite hoort niet in zoekmachines (en buren stuiten er niet per ongeluk op)
  const testMap = join(uit, 'test');
  for (const naam of readdirSync(testMap).filter((n) => n.endsWith('.html'))) {
    const pad = join(testMap, naam);
    const html = readFileSync(pad, 'utf8');
    if (/name="robots"[^>]*noindex/i.test(html)) continue;
    if (!/<head[^>]*>/i.test(html)) throw new Error(`${naam} heeft geen <head>.`);
    writeFileSync(pad, html.replace(/<head([^>]*)>/i, '<head$1>\n  <meta name="robots" content="noindex">'));
  }
  writeFileSync(join(uit, '.nojekyll'), '');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const wortel = join(dirname(fileURLToPath(import.meta.url)), '..');
  const uit = process.argv[2] ? resolve(process.argv[2]) : join(wortel, '_site');
  bouwPages(wortel, uit);
  console.log(`Pages gebouwd in ${uit} (prod) en ${join(uit, 'test')} (test).`);
}
