// Gebruik: node scripts/omgeving.mjs <test|prod> [push|deploy]
// Schrijft .clasp.json uit omgeving/<naam>.json ({ scriptId, deploymentId, apiUrl, siteUrl, oauthClientId }).
// Met push: npx clasp push -f. Met deploy: npx clasp deploy -i <deploymentId> -d <naam>.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const wortel = join(dirname(fileURLToPath(import.meta.url)), '..');
const [naam, opdracht] = process.argv.slice(2);

function stop(melding) {
  console.error(melding);
  process.exit(1);
}

if (!naam || !['test', 'prod'].includes(naam) || (opdracht !== undefined && !['push', 'deploy'].includes(opdracht))) {
  stop('Gebruik: node scripts/omgeving.mjs <test|prod> [push|deploy]');
}

const bestand = join(wortel, 'omgeving', naam + '.json');
if (!existsSync(bestand)) stop(`Het bestand omgeving/${naam}.json ontbreekt.`);

let instellingen;
try {
  instellingen = JSON.parse(readFileSync(bestand, 'utf8'));
} catch (fout) {
  stop(`Het bestand omgeving/${naam}.json is geen geldige JSON: ${fout.message}`);
}
// oauthClientId is voor de site (scripts/bouw-pages.mjs); hier alleen controleren dat het tekst is.
if (instellingen.oauthClientId !== undefined && typeof instellingen.oauthClientId !== 'string') stop(`In omgeving/${naam}.json moet oauthClientId tekst zijn.`);
const nodig = ['scriptId'].concat(opdracht === 'deploy' ? ['deploymentId'] : []);
const ontbreekt = nodig.filter((k) => !instellingen[k]);
if (ontbreekt.length > 0) stop(`In omgeving/${naam}.json ontbreekt: ${ontbreekt.join(', ')}.`);

writeFileSync(join(wortel, '.clasp.json'), JSON.stringify({ scriptId: instellingen.scriptId, rootDir: 'apps-script' }, null, 2) + '\n');
console.log(`Omgeving ${naam}: .clasp.json geschreven.`);

if (opdracht) {
  const args = opdracht === 'push'
    ? ['clasp', 'push', '-f']
    : ['clasp', 'deploy', '-i', instellingen.deploymentId, '-d', naam];
  const r = spawnSync('npx', args, { cwd: wortel, stdio: 'inherit', shell: process.platform === 'win32' });
  process.exit(r.status === null ? 1 : r.status);
}
