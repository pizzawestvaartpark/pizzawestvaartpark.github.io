// Voegt alle regels- en apps-script-bestanden in vaste volgorde samen tot één bestand (dist/pizza-bundel.js, niet in git)
// en toont de SHA-1. Volgorde: regels/hulp.js eerst, dan de andere regels, dan apps-script met webapp.js als laatste.
// appsscript.json (het manifest) hoort er niet in. Gebruik: npm run bundel
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export function bundelBestanden(wortel) {
  // regels_*.js in apps-script/ zijn de kopieën van npm run sync: niet nog een keer meenemen
  const lijst = (map) => readdirSync(join(wortel, map)).filter((n) => n.endsWith('.js') && !n.startsWith('regels_')).sort().map((n) => `${map}/${n}`);
  const eerst = 'regels/hulp.js';
  const laatst = 'apps-script/webapp.js';
  return [eerst, ...[...lijst('regels'), ...lijst('apps-script')].filter((n) => n !== eerst && n !== laatst), laatst];
}

export function maakBundel(wortel) {
  const tekst = bundelBestanden(wortel).map((b) => `// ===== ${b} =====\n${readFileSync(join(wortel, b), 'utf8')}`).join('\n');
  return { tekst, sha1: createHash('sha1').update(tekst).digest('hex') };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const wortel = join(dirname(fileURLToPath(import.meta.url)), '..');
  const { tekst, sha1 } = maakBundel(wortel);
  mkdirSync(join(wortel, 'dist'), { recursive: true });
  const uit = join(wortel, 'dist', 'pizza-bundel.js');
  writeFileSync(uit, tekst);
  console.log(`${bundelBestanden(wortel).length} bestanden -> ${uit}\nSHA-1 ${sha1}`);
}
