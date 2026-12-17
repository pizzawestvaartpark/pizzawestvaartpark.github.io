// Laadt bestanden uit regels/ en apps-script/ als één script, zoals Apps Script ze zou laden.
// Ze draaien in de hoofdrealm (geen vm-context), zodat objecten het gewone Object.prototype hebben
// en assert.deepEqual tegen letterlijke objecten werkt.
const fs = require('node:fs');
const path = require('node:path');

const wortel = path.resolve(__dirname, '..', '..');

function laad(bestanden) {
  const bron = bestanden
    .map((bestand) => fs.readFileSync(path.resolve(wortel, bestand), 'utf8'))
    .join('\n');
  // namen op het hoogste niveau: regels die beginnen met `function naam(` of `var naam`
  const namen = new Set();
  for (const regel of bron.split('\n')) {
    const m = /^(?:function\s+([A-Za-z_$][\w$]*)\s*\(|var\s+([A-Za-z_$][\w$]*))/.exec(regel);
    if (m) namen.add(m[1] || m[2]);
  }
  return new Function(bron + '\nreturn {' + [...namen].join(', ') + '};')();
}

module.exports = { laad };
