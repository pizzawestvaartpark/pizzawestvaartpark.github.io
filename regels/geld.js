// Geldregels: bedragen zijn intern altijd gehele centen.

// 950 -> "€ 9,50"; 123456 -> "€ 1.234,56"
function centenNaarTekst(centen) {
  var c = Math.round(Number(centen) || 0);
  var negatief = c < 0;
  c = Math.abs(c);
  var euro = String(Math.floor(c / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  var rest = ('0' + (c % 100)).slice(-2);
  return (negatief ? '-' : '') + '€ ' + euro + ',' + rest;
}

// 9 -> 900; "9,50" -> 950; "€ 9.50" -> 950. Leeg, geen getal of negatief -> null.
function euroNaarCenten(waarde) {
  var getal;
  if (typeof waarde === 'number') {
    getal = waarde;
  } else if (typeof waarde === 'string') {
    var tekst = waarde.replace(/€|\s/g, '');
    if (tekst === '') return null;
    // met komma: punten zijn duizendtallen; zonder komma: punt is decimaalteken
    if (tekst.indexOf(',') !== -1) tekst = tekst.replace(/\./g, '').replace(',', '.');
    if (!/^-?\d+(\.\d+)?$/.test(tekst)) return null;
    getal = Number(tekst);
  } else {
    return null;
  }
  if (!isFinite(getal) || getal < 0) return null;
  return Math.round(getal * 100);
}
