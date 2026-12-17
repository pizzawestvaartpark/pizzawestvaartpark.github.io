// In-memory deps voor de Apps Script-handlers, zodat ze zonder Google met Node getest worden.
const { laad } = require('./laad.js');

const BESTANDEN = [
  'regels/hulp.js', 'regels/geld.js', 'regels/editie.js', 'regels/menu.js', 'regels/capaciteit.js', 'regels/bestelling.js',
  'apps-script/setup.js', 'apps-script/opslag.js', 'apps-script/mail.js', 'apps-script/sjablonen.js', 'apps-script/publiek.js'
];

function laadApp() { return laad(BESTANDEN); }

function maakNepDeps(opties) {
  const o = opties || {};
  const rijen = (o.bestellingen || []).map((b) => Object.assign({}, b));
  const deps = {
    verstuurd: [],
    logregels: [],
    opgeslagen: rijen,
    nu: () => o.nu || new Date('2027-01-10T12:00:00Z'),
    metSlot: (fn) => fn(),
    cache: (() => { const m = {}; return { lees: (k) => (k in m ? m[k] : null), zet: (k, v) => { m[k] = v; } }; })(),
    mailer: { stuur: (mail) => { if (o.mailFout) throw new Error('mail stuk'); deps.verstuurd.push(mail); } },
    opslag: {
      edities: () => (o.edities || []).map((e) => Object.assign({}, e)),
      menuRijen: () => (o.menu || []).map((m) => Object.assign({}, m)),
      bestellingen: (editie) => rijen.filter((b) => b.editie === editie).map((b) => Object.assign({}, b)),
      voegBestellingToe: (rij) => { rijen.push(Object.assign({}, rij)); },
      werkBestellingBij: (editie, nummer, velden) => {
        rijen.forEach((b) => { if (b.editie === editie && b.nummer === nummer) Object.assign(b, velden); });
      },
      log: (soort, nummer, melding) => { deps.logregels.push({ soort, nummer, melding }); }
    }
  };
  return deps;
}

module.exports = { laadApp, maakNepDeps, BESTANDEN };
