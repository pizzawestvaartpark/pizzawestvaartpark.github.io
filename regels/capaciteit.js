// Capaciteitsregels per kwartier. Verwacht dat editie.js (kwartieren) ook geladen is.

// bestellingen: [{ kwartier, aantal, status }] -> { '17:00': 5, ... }; geannuleerde bestellingen tellen niet mee.
function bezetting(bestellingen) {
  var bezet = {};
  (bestellingen || []).forEach(function (b) {
    if (!b || b.status === 'geannuleerd') return;
    bezet[b.kwartier] = (bezet[b.kwartier] || 0) + (Number(b.aantal) || 0);
  });
  return bezet;
}

// grens: 'zacht' (bestelpagina) of 'hard' (keukenscherm)
function grensWaarde_(editie, grens) {
  return grens === 'hard' ? editie.hardeGrens : editie.zachteGrens;
}

// Kwartieren waar bezet + aantal binnen de grens blijft.
function vrijeKwartieren(editie, bezet, aantal, grens) {
  var max = grensWaarde_(editie, grens);
  return kwartieren(editie).filter(function (kwartier) {
    return (bezet[kwartier] || 0) + aantal <= max;
  });
}

function pastInKwartier(editie, bezet, kwartier, aantal, grens) {
  return vrijeKwartieren(editie, bezet, aantal, grens).indexOf(kwartier) !== -1;
}

// ['P-001', 'P-007'] -> 'P-008'; leeg -> 'P-001'; na P-999 gewoon door (P-1000).
function volgendBestelnummer(nummers) {
  var hoogste = 0;
  (nummers || []).forEach(function (nummer) {
    var m = /^P-(\d+)$/.exec(String(nummer === undefined || nummer === null ? '' : nummer).trim());
    if (m && Number(m[1]) > hoogste) hoogste = Number(m[1]);
  });
  return 'P-' + ('00' + (hoogste + 1)).slice(-Math.max(3, String(hoogste + 1).length));
}

// Aantal pizza's in niet-geannuleerde bestellingen.
function totaalPizzas_(bestellingen) {
  var totaal = 0;
  (bestellingen || []).forEach(function (b) {
    if (!b || b.status === 'geannuleerd') return;
    totaal += Number(b.aantal) || 0;
  });
  return totaal;
}

// Nog beschikbare pizza's; null als de editie geen maximum heeft.
function resterendePizzas(editie, bestellingen) {
  if (!editie || editie.maxPizzas === null || editie.maxPizzas === undefined) return null;
  return Math.max(0, editie.maxPizzas - totaalPizzas_(bestellingen));
}
