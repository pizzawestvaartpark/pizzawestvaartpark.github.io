// Kopieert regels/*.js naar apps-script/regels_<naam>.js en site/regels/<naam>.js. Beide doelen staan in .gitignore.
import { copyFileSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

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
  return bestanden.length;
}

// Als script aangeroepen (npm run sync): de echte werkmap bijwerken.
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const aantal = synchroniseer(join(dirname(fileURLToPath(import.meta.url)), '..'));
  console.log(`${aantal} bestanden gekopieerd naar apps-script/ en site/regels/.`);
}
