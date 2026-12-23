// In-memory deps voor de Apps Script-handlers, zodat ze zonder Google met Node getest worden.
const crypto = require('node:crypto');
const { laad } = require('./laad.js');

const BESTANDEN = [
  'regels/hulp.js', 'regels/geld.js', 'regels/editie.js', 'regels/menu.js', 'regels/capaciteit.js', 'regels/bestelling.js',
  'regels/recepten.js', 'regels/inkoop.js', 'regels/bakken.js', 'regels/betalingen.js', 'regels/dieren.js', 'regels/extras.js', 'regels/adressen.js',
  'apps-script/setup.js', 'apps-script/opslag.js', 'apps-script/mail.js', 'apps-script/sjablonen.js', 'apps-script/publiek.js',
  'apps-script/eigen.js', 'apps-script/sessie.js', 'apps-script/keuken.js', 'apps-script/beheer.js', 'apps-script/opschonen.js', 'apps-script/fotos.js'
];

function laadApp() { return laad(BESTANDEN); }

function maakNepDeps(opties) {
  const o = opties || {};
  const rijen = (o.bestellingen || []).map((b) => Object.assign({}, b));
  const cacheInhoud = {};
  let teller = 0;
  // in-memory tabbladen voor de nieuwe tabellen; de rijen zijn objecten met de kolomnamen van het tabblad
  const tabellen = {
    Ingredienten: (o.ingredienten || []).map((r) => Object.assign({}, r)),
    Recepten: (o.recepten || []).map((r) => Object.assign({}, r)),
    Interesse: (o.interesse || []).map((r) => Object.assign({}, r)),
    Edities: (o.edities || []).map((r) => Object.assign({}, r)),
    Menu: (o.menu || []).map((r) => Object.assign({}, r)),
    Instellingen: Object.keys(o.instellingen || {}).map((k) => ({ sleutel: k, waarde: o.instellingen[k] })),
    Keukenleden: (o.keukenleden || [{ email: 'pizzawestvaartpark@gmail.com', naam: 'Beheer', actief: true }]).map((r) => Object.assign({}, r))
  };
  const past = (rij, sleutel) => Object.keys(sleutel).every((k) => String(rij[k]) === String(sleutel[k]));
  const deps = {
    verstuurd: [],
    logregels: [],
    opgeslagen: rijen,
    nu: () => o.nu || new Date('2027-01-10T12:00:00Z'),
    metSlot: (fn) => fn(),
    hash: (tekst) => { let h = 7; for (const c of String(tekst)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h.toString(16); },
    // deterministisch: 'K1xxxx…', 'K2xxxx…' (de test leest de sleutel uit de mail); hashVol is echt SHA-256 (hex)
    willekeurig: (lengte) => ('K' + (++teller) + 'x'.repeat(lengte)).slice(0, lengte),
    hashVol: (tekst) => crypto.createHash('sha256').update(String(tekst)).digest('hex'),
    tabellen,
    // tabblad Fotos: rijnummer = index + 2
    fotos: [],
    cacheTtl: {},
    cacheLeeg: () => { Object.keys(cacheInhoud).forEach((k) => delete cacheInhoud[k]); },
    cache: { lees: (k) => (k in cacheInhoud ? cacheInhoud[k] : null), zet: (k, v, sec) => { cacheInhoud[k] = v; deps.cacheTtl[k] = sec; } },
    verwijderd: { bestellingen: [], mail: 0 },
    wachtrij: (o.mailwachtrij || []).map((m) => Object.assign({}, m)),
    // inloggen met Google: nep-bewijzen. 'lokaal.lokaal.lokaal' (drie delen, zoals een echt bewijs; alleen voor de lokale server en de tests) is het adres van de beheerder.
    clientId: o.clientId === undefined ? 'client-nep' : o.clientId,
    geheim: o.geheim || 'geheim-nep',
    hmac: (tekst, geheim) => crypto.createHmac('sha256', geheim).update(tekst).digest('base64url'),
    leesKeukenleden: () => tabellen.Keukenleden.map((l) => Object.assign({}, l)),
    haalInlogbewijs: (idToken) => {
      if (o.bewijzen && Object.prototype.hasOwnProperty.call(o.bewijzen, idToken)) return o.bewijzen[idToken];
      if (idToken === 'lokaal.lokaal.lokaal') {
        return { aud: deps.clientId, iss: 'https://accounts.google.com', email: 'pizzawestvaartpark@gmail.com', email_verified: 'true', exp: String(Math.floor(deps.nu().getTime() / 1000) + 3600), name: 'Beheer' };
      }
      return null;
    },
    mailer: { stuur: (mail) => { if (o.mailFout) throw new Error('mail stuk'); deps.verstuurd.push(mail); } },
    opslag: {
      fotoMeta: () => deps.fotos.map((r, i) => { const m = Object.assign({ rij: i + 2 }, r); delete m.data; return m; }),
      fotoData: (rij) => deps.fotos[rij - 2].data,
      fotoVoegToe: (nieuw) => { nieuw.forEach((r) => deps.fotos.push(Object.assign({}, r))); },
      fotoVerwijder: (rijen) => { rijen.slice().sort((a, b) => b - a).forEach((n) => deps.fotos.splice(n - 2, 1)); },
      instelling: (sleutel) => { const r = tabellen.Instellingen.find((x) => x.sleutel === sleutel); return r ? String(r.waarde) : ''; },
      ingredienten: () => tabellen.Ingredienten.map((r) => Object.assign({}, r)),
      recepten: () => tabellen.Recepten.map((r) => Object.assign({}, r)),
      interesse: () => tabellen.Interesse.map((r) => Object.assign({}, r)),
      voegInteresseToe: (rij) => { tabellen.Interesse.push(Object.assign({}, rij)); },
      werkInteresseBij: (sleutelHash, velden) => {
        const r = tabellen.Interesse.find((x) => x.sleutelHash === sleutelHash);
        if (!r) return false;
        Object.assign(r, velden);
        return true;
      },
      // generiek per tabblad: rijen, toevoegen, bijwerken en verwijderen op sleutel ({ kolom: waarde })
      rijen: (tabblad) => tabellen[tabblad].map((r) => Object.assign({}, r)),
      voegRijToe: (tabblad, rij) => { tabellen[tabblad].push(Object.assign({}, rij)); },
      werkRijBij: (tabblad, sleutel, velden) => {
        const r = tabellen[tabblad].find((x) => past(x, sleutel));
        if (!r) return false;
        Object.assign(r, velden);
        return true;
      },
      verwijderRij: (tabblad, sleutel) => {
        const i = tabellen[tabblad].findIndex((x) => past(x, sleutel));
        if (i === -1) return false;
        tabellen[tabblad].splice(i, 1);
        return true;
      },
      edities: () => tabellen.Edities.map((e) => Object.assign({}, e)),
      menuRijen: () => tabellen.Menu.map((m) => Object.assign({}, m)),
      bestellingen: (editie) => rijen.filter((b) => b.editie === editie).map((b) => Object.assign({}, b)),
      voegBestellingToe: (rij) => { rijen.push(Object.assign({}, rij)); },
      werkBestellingBij: (editie, nummer, velden) => {
        rijen.forEach((b) => { if (b.editie === editie && b.nummer === nummer) Object.assign(b, velden); });
      },
      verwijderBestelling: (editie, nummer) => {
        const i = rijen.findIndex((b) => b.editie === editie && b.nummer === nummer);
        if (i === -1) return false;
        rijen.splice(i, 1);
        return true;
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
