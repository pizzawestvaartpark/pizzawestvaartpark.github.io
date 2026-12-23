// Welke dieren zitten er op een pizza? Voor de icoontjes op de kaart. Puur; gebruikt door Apps Script én de keuken.
// Een voorstel uit de ingrediëntnamen is geen zekerheid (sommige salami is rund): de keuken slaat de juiste vinkjes op.

var DIEREN = [
  { sleutel: 'varken', label: 'Varken' },
  { sleutel: 'rund', label: 'Rund' },
  { sleutel: 'kip', label: 'Kip' },
  { sleutel: 'vis', label: 'Vis' }
];

// 'ham\b' vangt ook 'parmaham' maar niet 'champignon'; 'gehakt\b' niet 'gehakte peterselie'.
var DIER_PATRONEN_ = {
  varken: /varken|ham\b|salami|salame|prosciutto|nduja|salsiccia|guanciale|pancetta/,
  rund: /rund|bresaola|gehakt\b/,
  kip: /\bkip/,
  vis: /ansjovis|tonijn|zalm/
};

// Sleutels uniek en in vaste volgorde; onbekende worden genegeerd.
function sorteerDieren_(sleutels) {
  return DIEREN.map(function (d) { return d.sleutel; }).filter(function (s) { return (sleutels || []).indexOf(s) !== -1; });
}

// regels: [{ ingredient }] -> ['varken', ...]
function stelDierenVoor(regels) {
  var gevonden = [];
  (regels || []).forEach(function (r) {
    var naam = String((r && r.ingredient) || '').toLowerCase();
    if (/vega|veget|plantaardig/.test(naam)) return;
    DIEREN.forEach(function (d) {
      if (!DIER_PATRONEN_[d.sleutel].test(naam)) return;
      // 'kipgehakt' en 'varkensgehakt' zijn geen rund
      if (d.sleutel === 'rund' && /(kip|varkens)gehakt/.test(naam)) return;
      // 'kipsalami' en 'runderham' zijn geen varken
      if (d.sleutel === 'varken' && !/varken/.test(naam) && /(kip|kalkoen|rund)/.test(naam)) return;
      gevonden.push(d.sleutel);
    });
  });
  return sorteerDieren_(gevonden);
}

// De cel 'dier' van een recept: '' = nog niet opgeslagen (-> null), 'geen' = bewust niets, anders 'varken,rund'.
function leesDieren(tekst) {
  var t = String(tekst === undefined || tekst === null ? '' : tekst).trim().toLowerCase();
  if (t === '') return null;
  return sorteerDieren_(t.split(',').map(function (s) { return s.trim(); }));
}

// Pittig staat in dezelfde cel: 'varken,pittig' of 'geen,mild'. Zonder een van beide is er nog niets gekozen (-> null).
function leesPittig(tekst) {
  var delen = String(tekst === undefined || tekst === null ? '' : tekst).toLowerCase().split(',').map(function (s) { return s.trim(); });
  if (delen.indexOf('pittig') !== -1) return true;
  if (delen.indexOf('mild') !== -1) return false;
  return null;
}

// regels: [{ ingredient }] -> true als er iets pittigs in zit
function stelPittigVoor(regels) {
  return (regels || []).some(function (r) {
    return /pikant|piccant|pittig|nduja|chil+i|peperoncin|jalape|hot honey/.test(String((r && r.ingredient) || '').toLowerCase());
  });
}
