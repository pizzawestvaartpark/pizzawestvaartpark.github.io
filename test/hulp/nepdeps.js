// In-memory deps voor de Apps Script-handlers, zodat ze zonder Google met Node getest worden.
const { laad } = require('./laad.js');

const BESTANDEN = [
  'regels/hulp.js', 'regels/geld.js', 'regels/editie.js', 'regels/menu.js', 'regels/capaciteit.js', 'regels/bestelling.js',
  'apps-script/setup.js', 'apps-script/opslag.js', 'apps-script/mail.js', 'apps-script/sjablonen.js', 'apps-script/publiek.js',
  'apps-script/keuken.js', 'apps-script/opschonen.js'
];

function laadApp() { return laad(BESTANDEN); }

function maakNepDeps(opties) {
  const o = opties || {};
  const rijen = (o.bestellingen || []).map((b) => Object.assign({}, b));
  const cacheInhoud = {};
  const deps = {
    verstuurd: [],
    logregels: [],
    opgeslagen: rijen,
    nu: () => o.nu || new Date('2027-01-10T12:00:00Z'),
    metSlot: (fn) => fn(),
    hash: (tekst) => { let h = 7; for (const c of String(tekst)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h.toString(16); },
    cacheTtl: {},
    cacheLeeg: () => { Object.keys(cacheInhoud).forEach((k) => delete cacheInhoud[k]); },
    cache: { lees: (k) => (k in cacheInhoud ? cacheInhoud[k] : null), zet: (k, v, sec) => { cacheInhoud[k] = v; deps.cacheTtl[k] = sec; } },
    verwijderd: { bestellingen: [], mail: 0 },
    wachtrij: (o.mailwachtrij || []).map((m) => Object.assign({}, m)),
    mailer: { stuur: (mail) => { if (o.mailFout) throw new Error('mail stuk'); deps.verstuurd.push(mail); } },
    opslag: {
      edities: () => (o.edities || []).map((e) => Object.assign({}, e)),
      menuRijen: () => (o.menu || []).map((m) => Object.assign({}, m)),
      bestellingen: (editie) => rijen.filter((b) => b.editie === editie).map((b) => Object.assign({}, b)),
      voegBestellingToe: (rij) => { rijen.push(Object.assign({}, rij)); },
      werkBestellingBij: (editie, nummer, velden) => {
        rijen.forEach((b) => { if (b.editie === editie && b.nummer === nummer) Object.assign(b, velden); });
      },
      verwijderBestellingen: (editie) => {
        let n = 0;
        for (let i = rijen.length - 1; i >= 0; i--) if (rijen[i].editie === editie) { rijen.splice(i, 1); n++; }
        deps.verwijderd.bestellingen.push(editie);
        return n;
      },
      verwijderMailwachtrijOuderDan: (grens) => {
        const voor = deps.wachtrij.length;
        deps.wachtrij = deps.wachtrij.filter((m) => !(new Date(m.moment).getTime() < grens.getTime()));
        return voor - deps.wachtrij.length;
      },
      log: (soort, nummer, melding) => { deps.logregels.push({ soort, nummer, melding }); }
    }
  };
  return deps;
}

module.exports = { laadApp, maakNepDeps, BESTANDEN };
