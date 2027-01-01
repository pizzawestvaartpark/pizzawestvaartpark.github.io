// Kopieert regels/*.js naar apps-script/regels_<naam>.js en site/regels/<naam>.js. Beide doelen staan in .gitignore.
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Lijst van foto's die er echt zijn (pizza-<id>.webp en extra-<naam>.webp); de site toont alleen daarvoor een knop.
export function schrijfFotoLijst(map) {
  const namen = readdirSync(map).map((n) => /^((?:pizza|extra)-[a-z0-9-]+)\.webp$/.exec(n)).filter(Boolean).map((m) => m[1]).sort();
  schrijfAlsAnders(join(map, 'lijst.js'), `// Gemaakt door scripts/sync.mjs; niet met de hand wijzigen.\nvar FOTOS = ${JSON.stringify(namen)};\n`);
  return namen;
}

// Via een tijdelijk bestand en hernoemen, zodat een lezer nooit een half bestand ziet.
function schrijfAlsAnders(doel, inhoud) {
  const nieuw = Buffer.from(inhoud);
  if (existsSync(doel) && readFileSync(doel).equals(nieuw)) return;
  const tijdelijk = join(dirname(doel), '..', `.${process.pid}-${Math.random().toString(36).slice(2)}.tmp`);
  writeFileSync(tijdelijk, nieuw);
  renameSync(tijdelijk, doel);
}

export function synchroniseer(wortel) {
  const bron = join(wortel, 'regels');
  const scriptMap = join(wortel, 'apps-script');
  const siteMap = join(wortel, 'site', 'regels');

  mkdirSync(scriptMap, { recursive: true });
  mkdirSync(siteMap, { recursive: true });
  const bestanden = readdirSync(bron).filter((n) => n.endsWith('.js')).sort();
  // alleen verwijderde of hernoemde bestanden weg en alleen gewijzigde bestanden schrijven: tests die tegelijk lezen missen dan nooit iets
  for (const naam of readdirSync(scriptMap)) {
    if (naam.startsWith('regels_') && naam.endsWith('.js') && !bestanden.includes(naam.slice(7))) rmSync(join(scriptMap, naam));
  }
  for (const naam of readdirSync(siteMap)) {
    if (!bestanden.includes(naam)) rmSync(join(siteMap, naam), { recursive: true, force: true });
  }
  for (const naam of bestanden) {
    const inhoud = readFileSync(join(bron, naam));
    schrijfAlsAnders(join(scriptMap, 'regels_' + naam), inhoud);
    schrijfAlsAnders(join(siteMap, naam), inhoud);
  }
  const fotos = join(wortel, 'site', 'afbeeldingen');
  if (existsSync(fotos)) schrijfFotoLijst(fotos);
  return bestanden.length;
}

// Als script aangeroepen (npm run sync): de echte werkmap bijwerken.
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const aantal = synchroniseer(join(dirname(fileURLToPath(import.meta.url)), '..'));
  console.log(`${aantal} bestanden gekopieerd naar apps-script/ en site/regels/.`);
}
