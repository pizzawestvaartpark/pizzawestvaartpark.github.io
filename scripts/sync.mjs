// Kopieert regels/*.js naar apps-script/regels_<naam>.js en site/regels/<naam>.js. Beide doelen staan in .gitignore.
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Lijst van foto's die er echt zijn (pizza-<id>.webp en extra-<naam>.webp); de site toont alleen daarvoor een knop.
export function schrijfFotoLijst(map) {
  const namen = readdirSync(map).map((n) => /^((?:pizza|extra)-[a-z0-9-]+)\.webp$/.exec(n)).filter(Boolean).map((m) => m[1]).sort();
  writeFileSync(join(map, 'lijst.js'), `// Gemaakt door scripts/sync.mjs; niet met de hand wijzigen.\nvar FOTOS = ${JSON.stringify(namen)};\n`);
  return namen;
}

export function synchroniseer(wortel) {
  const bron = join(wortel, 'regels');
  const scriptMap = join(wortel, 'apps-script');
  const siteMap = join(wortel, 'site', 'regels');

  mkdirSync(scriptMap, { recursive: true });
  // oude kopieën weg, zodat een verwijderd of hernoemd bestand niet blijft hangen
  for (const naam of readdirSync(scriptMap)) {
    if (naam.startsWith('regels_') && naam.endsWith('.js')) rmSync(join(scriptMap, naam));
  }
  rmSync(siteMap, { recursive: true, force: true });
  mkdirSync(siteMap, { recursive: true });

  const bestanden = readdirSync(bron).filter((n) => n.endsWith('.js')).sort();
  for (const naam of bestanden) {
    copyFileSync(join(bron, naam), join(scriptMap, 'regels_' + naam));
    copyFileSync(join(bron, naam), join(siteMap, naam));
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
