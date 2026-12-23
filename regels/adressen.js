// E-mailadressen samenvoegen tot één tabel, en die als CSV. Puur; gebruikt door Apps Script én de keuken.

function adresTekst_(w) { return String(w === undefined || w === null ? '' : w).trim(); }

// bestellingen (alle avonden) + rijen van de interesselijst -> [{ naam, email, telefoon, bestellingen: [nummer], interesselijst, mail }]
// mail: alleen wie nu actief op de interesselijst staat. Wie zich afmeldde en nooit bestelde, komt niet in de tabel.
function voegAdressenSamen(bestellingen, interesse) {
  var perEmail = {};
  var lijst = [];
  function vind(email) {
    if (!perEmail[email]) {
      perEmail[email] = { naam: '', email: email, telefoon: '', bestellingen: [], interesselijst: false, mail: false };
      lijst.push(perEmail[email]);
    }
    return perEmail[email];
  }
  // oudste eerst, zodat de nieuwste naam en telefoon blijven staan
  (bestellingen || []).slice().sort(function (a, b) { return adresTekst_(a.moment) < adresTekst_(b.moment) ? -1 : (adresTekst_(a.moment) > adresTekst_(b.moment) ? 1 : 0); })
    .forEach(function (b) {
      var email = adresTekst_(b.email).toLowerCase();
      if (email === '') return;
      var a = vind(email);
      if (adresTekst_(b.naam)) a.naam = adresTekst_(b.naam);
      if (adresTekst_(b.telefoon)) a.telefoon = adresTekst_(b.telefoon);
      a.bestellingen.push(adresTekst_(b.nummer));
    });
  (interesse || []).forEach(function (i) {
    var email = adresTekst_(i.email).toLowerCase();
    var actief = i.actief === true || adresTekst_(i.actief).toLowerCase() === 'true';
    if (email === '' || !actief) return;
    var a = vind(email);
    a.interesselijst = true;
    a.mail = true;
    if (!a.naam) a.naam = adresTekst_(i.naam);
  });
  return lijst.sort(function (a, b) { return (a.naam || a.email).localeCompare(b.naam || b.email, 'nl'); });
}

function adresBron(a) {
  var delen = [];
  if (a.bestellingen.length) delen.push((a.bestellingen.length === 1 ? 'Bestelling ' : 'Bestellingen ') + a.bestellingen.join(', '));
  if (a.interesselijst) delen.push(delen.length ? 'interesselijst' : 'Interesselijst');
  return delen.join(', ');
}

// Een cel die (na spaties/tabs) met = + - @ begint, zou Excel als formule lezen: apostrof ervoor. Altijd tussen aanhalingstekens.
function csvCel_(w) {
  var t = String(w === undefined || w === null ? '' : w);
  if (/^[\s]*[=+\-@]/.test(t) || /^[\t\r\n]/.test(t)) t = "'" + t;
  return '"' + t.replace(/"/g, '""') + '"';
}

// Puntkomma als scheidingsteken: dat opent de Nederlandse Excel in kolommen.
function adressenCsv(adressen) {
  var regels = [['Naam', 'E-mailadres', 'Telefoon', 'Bron', 'Wil volgende keer mail']].concat((adressen || []).map(function (a) {
    return [a.naam, a.email, a.telefoon, adresBron(a), a.mail ? 'ja' : 'nee'];
  }));
  return regels.map(function (r) { return r.map(csvCel_).join(';'); }).join('\r\n') + '\r\n';
}
