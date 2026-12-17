// Editieregels: leest de Edities-rij uit de Sheet. Verwacht dat hulp.js ook geladen is.

function tekstWaarde_(waarde) {
  return waarde === undefined || waarde === null ? '' : String(waarde).trim();
}

// Sheet-datum (Date of tekst) -> 'YYYY-MM-DD' in Amsterdamse tijd; anders ''.
function leesDatum_(waarde) {
  if (Object.prototype.toString.call(waarde) === '[object Date]') return isNaN(waarde.getTime()) ? '' : datumTekst(waarde);
  var t = tekstWaarde_(waarde);
  var iso = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(t);
  if (iso) return iso[1] + '-' + tweeCijfers_(+iso[2]) + '-' + tweeCijfers_(+iso[3]);
  var nl = /^(\d{1,2})-(\d{1,2})-(\d{4})$/.exec(t);
  if (nl) return nl[3] + '-' + tweeCijfers_(+nl[2]) + '-' + tweeCijfers_(+nl[1]);
  return '';
}

// Sheet-tijd (tekst 'HH:MM', Date of dagfractie) -> 'HH:MM'; onleesbaar blijft de oorspronkelijke tekst (zodat valideerEditie het meldt).
function leesTijd_(waarde) {
  if (Object.prototype.toString.call(waarde) === '[object Date]') return isNaN(waarde.getTime()) ? '' : tijdTekst(waarde);
  if (typeof waarde === 'number' && waarde >= 0 && waarde < 1) {
    var min = Math.round(waarde * 1440) % 1440;
    return tweeCijfers_(Math.floor(min / 60)) + ':' + tweeCijfers_(min % 60);
  }
  var t = tekstWaarde_(waarde);
  var m = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(t);
  return m ? tweeCijfers_(+m[1]) + ':' + m[2] : t;
}

// Sheet-moment (Date, of tekst als '2027-01-21 23:59' in Amsterdamse tijd) -> Date, of null.
function leesMoment_(waarde) {
  if (Object.prototype.toString.call(waarde) === '[object Date]') return isNaN(waarde.getTime()) ? null : waarde;
  var m = /^(\d{4}-\d{1,2}-\d{1,2})[ T](\d{1,2}:\d{2}(?::\d{2})?)$/.exec(tekstWaarde_(waarde));
  return m ? amsterdamNaarDate(m[1], m[2]) : null;
}

// rij: object met de kolomnamen van het tabblad Edities.
function leesEditie(rij) {
  var pin = rij.keukenPin;
  // een pincode als getal (0123 -> 123) weer aanvullen tot vier cijfers
  pin = typeof pin === 'number' ? ('0000' + pin).slice(-Math.max(4, String(pin).length)) : tekstWaarde_(pin);
  return {
    editie: tekstWaarde_(rij.editie),
    actief: leesJaNee(rij.actief, false),
    titel: tekstWaarde_(rij.titel),
    datum: leesDatum_(rij.datum),
    eersteKwartier: leesTijd_(rij.eersteKwartier),
    laatsteKwartier: leesTijd_(rij.laatsteKwartier),
    bestellenTot: leesMoment_(rij.bestellenTot),
    zachteGrens: leesGetal(rij.zachteGrens, 20),
    hardeGrens: leesGetal(rij.hardeGrens, 30),
    maxPerBestelling: leesGetal(rij.maxPerBestelling, 8),
    tikkieUrl: tekstWaarde_(rij.tikkieUrl),
    adresKort: tekstWaarde_(rij.adresKort),
    adresVolledig: tekstWaarde_(rij.adresVolledig),
    contactEmail: tekstWaarde_(rij.contactEmail),
    keukenPin: pin
  };
}

// 'HH:MM' -> minuten sinds middernacht, of null als het geen tijd op een kwartier is.
function kwartierMinuten_(tijd) {
  var m = /^(\d{2}):(\d{2})$/.exec(String(tijd));
  if (!m || +m[1] > 23 || +m[2] % 15 !== 0) return null;
  return +m[1] * 60 + +m[2];
}

// -> lijst Nederlandse meldingen; leeg als de editie klopt.
function valideerEditie(editie) {
  var f = [];
  if (!editie.datum) f.push('De datum van de pizza-avond ontbreekt of is onleesbaar.');
  if (!editie.bestellenTot) f.push('"Bestellen tot" ontbreekt of is onleesbaar (verwacht bijvoorbeeld 2027-01-21 23:59).');
  var eerste = kwartierMinuten_(editie.eersteKwartier);
  var laatste = kwartierMinuten_(editie.laatsteKwartier);
  if (eerste === null) f.push('Het eerste kwartier moet een tijd op een kwartier zijn, zoals 17:00.');
  if (laatste === null) f.push('Het laatste kwartier moet een tijd op een kwartier zijn, zoals 19:15.');
  if (eerste !== null && laatste !== null && laatste < eerste) f.push('Het laatste kwartier ligt voor het eerste kwartier.');
  if (editie.hardeGrens < editie.zachteGrens) f.push('De harde grens is lager dan de zachte grens.');
  if (!/^https:\/\//.test(editie.tikkieUrl || '')) f.push('De Tikkie-link ontbreekt of begint niet met https://.');
  if (!editie.adresKort) f.push('Het korte adres (zonder huisnummer) ontbreekt.');
  if (!editie.adresVolledig) f.push('Het volledige adres ontbreekt.');
  if (!editie.contactEmail) f.push('Het contact-e-mailadres ontbreekt.');
  if (!/^\d{4,}$/.test(editie.keukenPin || '')) f.push('De keukenpincode moet minstens 4 cijfers zijn.');
  return f;
}

// edities: gelezen edities (uit leesEditie). Geen actieve -> editie null; meer dan één -> de eerste plus een waarschuwing.
function kiesActieveEditie(edities) {
  var actief = (edities || []).filter(function (e) { return e && e.actief; });
  if (actief.length === 0) return { editie: null, waarschuwing: null };
  var waarschuwing = actief.length > 1
    ? 'Er staan ' + actief.length + ' edities op actief (' + actief.map(function (e) { return e.editie; }).join(', ') + '); de eerste wordt gebruikt.'
    : null;
  return { editie: actief[0], waarschuwing: waarschuwing };
}

// ['17:00', '17:15', ..., '19:15'] van eersteKwartier t/m laatsteKwartier.
function kwartieren(editie) {
  var van = kwartierMinuten_(editie.eersteKwartier);
  var tot = kwartierMinuten_(editie.laatsteKwartier);
  var lijst = [];
  if (van === null || tot === null) return lijst;
  for (var m = van; m <= tot; m += 15) lijst.push(tweeCijfers_(Math.floor(m / 60)) + ':' + tweeCijfers_(m % 60));
  return lijst;
}

// '17:15' -> '17:15–17:30'
function kwartierLabel(kwartier) {
  var m = kwartierMinuten_(kwartier);
  if (m === null) return String(kwartier);
  var einde = m + 15;
  return kwartier + '–' + tweeCijfers_(Math.floor(einde / 60) % 24) + ':' + tweeCijfers_(einde % 60);
}

// Mag er nog besteld worden? nu <= bestellenTot.
function bestellenOpen(editie, nu) {
  if (!editie || !editie.bestellenTot) return false;
  return nu.getTime() <= editie.bestellenTot.getTime();
}
