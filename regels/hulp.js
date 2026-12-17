// Kleine hulpfuncties voor het lezen van Sheet-waarden (Sheets levert Date-objecten, getallen, booleans of tekst).

var TIJDZONE = 'Europe/Amsterdam';

// true/false, 'TRUE'/'FALSE', 'ja'/'nee' (ook 'waar', 'yes', '1') -> boolean. Onbekend of leeg -> standaard.
function leesJaNee(waarde, standaard) {
  if (waarde === true || waarde === false) return waarde;
  if (typeof waarde === 'number') return waarde !== 0;
  if (typeof waarde === 'string') {
    var t = waarde.trim().toLowerCase();
    if (t === 'true' || t === 'ja' || t === 'waar' || t === 'yes' || t === '1') return true;
    if (t === 'false' || t === 'nee' || t === 'onwaar' || t === 'no' || t === '0') return false;
  }
  return standaard === undefined ? false : standaard;
}

// Geheel getal uit getal of tekst; anders de standaardwaarde.
function leesGetal(waarde, standaard) {
  if (typeof waarde === 'string') waarde = waarde.trim().replace(',', '.');
  if (waarde === '' || waarde === null || waarde === undefined || typeof waarde === 'boolean') return standaard;
  var n = Number(waarde);
  return isFinite(n) ? Math.round(n) : standaard;
}

// Onderdelen (jaar, maand, dag, uur, minuut, seconde) van een moment in Amsterdamse tijd.
function amsterdamOnderdelen(datum) {
  var f = new Intl.DateTimeFormat('en-GB', {
    timeZone: TIJDZONE, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
  });
  var o = {};
  f.formatToParts(datum).forEach(function (p) { o[p.type] = Number(p.value); });
  return { jaar: o.year, maand: o.month, dag: o.day, uur: o.hour % 24, minuut: o.minute, seconde: o.second };
}

function tweeCijfers_(n) { return ('0' + n).slice(-2); }

// Date -> 'YYYY-MM-DD' in Amsterdamse tijd.
function datumTekst(datum) {
  var o = amsterdamOnderdelen(datum);
  return ('000' + o.jaar).slice(-4) + '-' + tweeCijfers_(o.maand) + '-' + tweeCijfers_(o.dag);
}

// Date -> 'HH:MM' in Amsterdamse tijd (afgerond op hele minuten; Sheets-tijdcellen hebben soms losse seconden).
function tijdTekst(datum) {
  var o = amsterdamOnderdelen(datum);
  var minuten = o.uur * 60 + o.minuut + (o.seconde >= 30 ? 1 : 0);
  minuten = minuten % 1440;
  return tweeCijfers_(Math.floor(minuten / 60)) + ':' + tweeCijfers_(minuten % 60);
}

// Amsterdamse lokale datum ('YYYY-MM-DD') en tijd ('HH:MM' of 'HH:MM:SS') -> Date. Ongeldig -> null.
function amsterdamNaarDate(datum, tijd) {
  var d = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(String(datum).trim());
  var t = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(String(tijd).trim());
  if (!d || !t) return null;
  var gok = Date.UTC(+d[1], +d[2] - 1, +d[3], +t[1], +t[2], +(t[3] || 0));
  // verschil tussen Amsterdam en UTC op dat moment, twee keer bijstellen voor de zomertijdgrens
  var uitkomst = gok;
  for (var i = 0; i < 2; i++) {
    var o = amsterdamOnderdelen(new Date(uitkomst));
    var alsUtc = Date.UTC(o.jaar, o.maand - 1, o.dag, o.uur, o.minuut, o.seconde);
    uitkomst = uitkomst - (alsUtc - gok);
  }
  var datumUit = new Date(uitkomst);
  return isNaN(datumUit.getTime()) ? null : datumUit;
}
