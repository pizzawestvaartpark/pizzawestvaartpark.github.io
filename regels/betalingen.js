// Betalingen nalopen: leest een geplakte lijst uit Tikkie en stelt koppelingen met bestellingen voor. Verwacht dat geld.js ook geladen is.
// Draait in de browser van de keuken: de geplakte tekst gaat nergens heen en wordt niet bewaard of gelogd.

var BETAAL_STOPWOORDEN_ = ['van', 'de', 'den', 'der', 'het', 'ten', 'ter', 'te', 'en', 'familie', 'fam', 'buren', 'nr', 'mw', 'dhr', 'mevr', 'pizza', 'pizzas'];

// Datums en tijden eruit, zodat '12.01.2027' of '14:32' niet voor een bedrag wordt aangezien.
function betaalZonderDatum_(regel) {
  return regel
    .replace(/\b\d{4}-\d{2}-\d{2}\b/g, ' ')
    .replace(/\b\d{1,2}[-\/.]\d{1,2}[-\/.]\d{2,4}\b/g, ' ')
    .replace(/\b\d{1,2}:\d{2}(:\d{2})?\b/g, ' ')
    .replace(/\b\d{1,2}\s+(jan|feb|mrt|maart|apr|mei|jun|jul|aug|sep|okt|nov|dec)[a-z]*\.?(\s+\d{4})?(?![a-z])/gi, ' ');
}

// -> { centen, rest } : het bedrag in de regel (of null) en de regel zonder dat bedrag.
function betaalBedrag_(regel) {
  var patronen = [
    /(?:€|\beur\b)\s*\+?\s*(\d+(?:\.\d{3})*(?:,\d{1,2}|\.\d{1,2}(?!\d))?)(?:,-)?/i,
    /(\d+(?:[.,]\d{1,2})?)(?:,-)?\s*(?:€|\beuro\b|\beur\b)/i,
    /(?:^|[^\w.-])\+?(\d{1,4}[.,]\d{2})(?![\d.]\d)(?!\d)/,
    /(?:^|[^\w.,-])(\d{1,4}),-/,
    /(?:^|[;\t|])\s*(\d{1,3})\s*(?=[;\t|]|$)/
  ];
  for (var i = 0; i < patronen.length; i++) {
    var m = patronen[i].exec(regel);
    if (!m) continue;
    var centen = euroNaarCenten(m[1]);
    if (centen === null || centen <= 0) continue;
    return { centen: centen, rest: regel.slice(0, m.index) + ' ' + regel.slice(m.index + m[0].length) };
  }
  return { centen: null, rest: regel };
}

function betaalHeeftTekst_(t) {
  return /[a-z]/i.test(t.replace(/\b(heeft|betaalde|betaald|ontvangen|van|om|tikkie|ing|betaalverzoek|ideal|wero|vandaag|gisteren|ma|di|wo|do|vr|za|zo)\b/gi, ''));
}

// Hoort deze regel bij de betaling erboven (een omschrijving), in plaats van de naam van de volgende te zijn?
function betaalOmschrijving_(t) { return /\bp\s*[-–]?\s*\d+\b/i.test(t) || /pizza|omschrijving|bestelling/i.test(t); }

function betaalNummers_(tekst) {
  var re = /\bp\s*[-–]?\s*(\d{1,4})\b/gi;
  var uit = [];
  var m;
  while ((m = re.exec(tekst)) !== null) {
    var n = String(Number(m[1]));
    var nummer = 'P-' + ('00' + n).slice(-Math.max(3, n.length));
    if (uit.indexOf(nummer) === -1) uit.push(nummer);
  }
  return uit;
}

function betaalNaam_(regels) {
  for (var i = 0; i < regels.length; i++) {
    var t = regels[i].split(/[;\t|,]| [-–] /)[0]
      .replace(/\b(heeft|betaalde|betaald)\b.*$/i, '').replace(/\bp\s*[-–]?\s*\d+\b/gi, '').replace(/^[\s+:-]+|[\s+:-]+$/g, '');
    if (betaalHeeftTekst_(t)) return t.slice(0, 60);
  }
  return '';
}

// tekst -> [{ naam, bedragCenten, tekst, nummers }]. Een regel met bedrag en tekst staat op zichzelf; losse regels worden rond het bedrag gegroepeerd.
function leesBetalingen(tekst) {
  var regels = [];
  String(tekst === undefined || tekst === null ? '' : tekst).split(/\r\n|\r|\n/).forEach(function (ruw) {
    var r = ruw.trim();
    if (!r || /^totaal\b/i.test(r)) return;
    var x = betaalBedrag_(betaalZonderDatum_(r));
    var rest = x.rest.replace(/ {2,}/g, ' ').trim();
    if (x.centen === null && !betaalHeeftTekst_(rest) && !betaalNummers_(rest).length) return; // datum, tijd of statusregel
    regels.push({ centen: x.centen, tekst: rest, los: x.centen !== null && !betaalHeeftTekst_(rest) });
  });
  var bedragen = [];
  regels.forEach(function (r, i) { if (r.centen !== null) bedragen.push(i); });
  if (!bedragen.length) return [];
  var bedragEerst = regels[0].los;
  var groepen = bedragen.map(function (i) { return { centen: regels[i].centen, voor: [], na: [], eigen: regels[i].tekst }; });
  regels.slice(0, bedragen[0]).forEach(function (r) { groepen[0].voor.push(r.tekst); });
  bedragen.forEach(function (i, g) {
    var eind = g + 1 < bedragen.length ? bedragen[g + 1] : regels.length;
    var volgendeLos = g + 1 < bedragen.length && regels[eind].los;
    var bijDeze = true;
    regels.slice(i + 1, eind).forEach(function (r) {
      if (bijDeze && volgendeLos && !bedragEerst && !betaalOmschrijving_(r.tekst)) bijDeze = false;
      if (bijDeze) groepen[g].na.push(r.tekst); else groepen[g + 1].voor.push(r.tekst);
    });
  });
  return groepen.map(function (g) {
    var alle = g.voor.concat([g.eigen], g.na).filter(function (t) { return t !== ''; });
    var samen = alle.join(' ; ');
    return { naam: betaalNaam_(alle), bedragCenten: g.centen, tekst: samen, nummers: betaalNummers_(samen) };
  });
}

function betaalWoorden_(t) {
  return String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^a-z0-9]+/)
    .filter(function (w) { return w !== '' && !/^\d+$/.test(w) && BETAAL_STOPWOORDEN_.indexOf(w) === -1; });
}

// 'vol' = de hele naam (minstens twee woorden, of precies de naam van de betaler), 'deels' = een woord van 3 letters of meer, '' = niets.
function betaalNaamPast_(besteller, betaling) {
  var namen = betaalWoorden_(besteller);
  if (!namen.length) return '';
  var woorden = betaalWoorden_(betaling.tekst);
  var alle = namen.every(function (w) { return woorden.indexOf(w) !== -1; });
  if (alle && (namen.length >= 2 || betaalWoorden_(betaling.naam).join(' ') === namen[0])) return 'vol';
  return namen.some(function (w) { return w.length >= 3 && woorden.indexOf(w) !== -1; }) ? 'deels' : '';
}

// bestellingen: [{ nummer, naam, totaalCenten, betaald, status }]
// -> { voorstellen: [{ naam, bedragCenten, nummer, besteller, orderCenten, zekerheid: 'zeker'|'controleren', reden }], overig: [{ naam, bedragCenten, reden }] }
// Eerst op bestelnummer, dan naam plus bedrag. Een bestelling wordt hooguit een keer voorgesteld; een bedrag alleen is nooit genoeg.
function stelKoppelingenVoor(betalingen, bestellingen) {
  var levend = (bestellingen || []).filter(function (b) { return b.status !== 'geannuleerd'; });
  var perNummer = {};
  levend.forEach(function (b) { perNummer[b.nummer] = b; });
  var bezet = {};
  var uitkomst = (betalingen || []).map(function () { return null; });
  var redenen = [];
  function vrij(b) { return !b.betaald && !bezet[b.nummer]; }
  function koppel(i, b, zekerheid, reden) {
    var x = betalingen[i];
    bezet[b.nummer] = true;
    if (!uitkomst[i]) uitkomst[i] = [];
    uitkomst[i].push({ naam: x.naam, bedragCenten: x.bedragCenten, nummer: b.nummer, besteller: b.naam, orderCenten: b.totaalCenten, zekerheid: zekerheid, reden: reden });
  }

  // 1. bestelnummer
  (betalingen || []).forEach(function (x, i) {
    var bekend = x.nummers.filter(function (n) { return !!perNummer[n]; }).map(function (n) { return perNummer[n]; });
    if (!bekend.length) return;
    var open = bekend.filter(vrij);
    if (!open.length) {
      redenen[i] = bekend[0].betaald ? bekend[0].nummer + ' staat al op betaald.' : bekend[0].nummer + ' is al aan een andere betaling gekoppeld.';
      return;
    }
    var som = open.reduce(function (s, b) { return s + b.totaalCenten; }, 0);
    if (open.length > 1 && som === x.bedragCenten) {
      open.forEach(function (b) { koppel(i, b, 'controleren', 'Een betaling voor ' + open.length + ' bestellingen.'); });
      return;
    }
    var b = open.filter(function (y) { return y.totaalCenten === x.bedragCenten; })[0] || open[0];
    var klopt = b.totaalCenten === x.bedragCenten && x.nummers.length === 1;
    koppel(i, b, klopt ? 'zeker' : 'controleren', klopt ? 'Bestelnummer en bedrag kloppen.' :
      (b.totaalCenten === x.bedragCenten ? 'Meer dan een bestelnummer genoemd.' : 'Bestelnummer klopt, bedrag wijkt af.'));
  });

  // 2. naam plus bedrag: eerst de hele naam, dan een deel ervan
  ['vol', 'deels'].forEach(function (soort) {
    (betalingen || []).forEach(function (x, i) {
      if (uitkomst[i] || redenen[i]) return;
      var past = levend.filter(function (b) { return vrij(b) && b.totaalCenten === x.bedragCenten && betaalNaamPast_(b.naam, x) === soort; });
      if (!past.length) return;
      var onbekendNummer = x.nummers.length > 0;
      var zeker = soort === 'vol' && past.length === 1 && !onbekendNummer;
      var reden = past.length > 1 ? 'Meer bestellingen passen bij deze naam en dit bedrag.' :
        (onbekendNummer ? 'Naam en bedrag kloppen, maar het bestelnummer bestaat niet.' :
          (soort === 'vol' ? 'Naam en bedrag kloppen.' : 'Bedrag klopt, naam lijkt erop.'));
      koppel(i, past[0], zeker ? 'zeker' : 'controleren', reden);
    });
  });

  // 3. hele naam, ander bedrag: alleen als er maar een bestelling bij past
  (betalingen || []).forEach(function (x, i) {
    if (uitkomst[i] || redenen[i]) return;
    var past = levend.filter(function (b) { return vrij(b) && betaalNaamPast_(b.naam, x) === 'vol'; });
    if (past.length === 1) koppel(i, past[0], 'controleren', 'Naam klopt, bedrag wijkt af.');
  });

  var voorstellen = [];
  var overig = [];
  (betalingen || []).forEach(function (x, i) {
    if (uitkomst[i]) uitkomst[i].forEach(function (v) { voorstellen.push(v); });
    else overig.push({ naam: x.naam, bedragCenten: x.bedragCenten, reden: redenen[i] || 'Geen passende open bestelling gevonden.' });
  });
  return { voorstellen: voorstellen, overig: overig };
}
