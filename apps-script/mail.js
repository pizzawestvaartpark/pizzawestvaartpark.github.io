// Mail versturen met wachtrij. verstuurMetWachtrij_ is puur (getest met Node); de rest gebruikt MailApp en de Sheet.
// Een mail heeft de vorm { aan, onderwerp, html }. Vereist: opslag.js, setup.js.

// io = { quota(), stuur(mail), wachtrij(mail, fout), log(soort, nummer, melding) }.
// Gooit nooit: lukt versturen niet dan de wachtrij, lukt ook die niet dan een logregel (zonder adres of inhoud).
// Een mail met wachtrij:false (tijdgebonden, zoals "de pizza's gaan de oven in") komt nooit in de wachtrij: bij een fout alleen
// een logregel met soort en nummer (m.nummer).
function verstuurMetWachtrij_(m, io) {
  var fout = '';
  try {
    if (io.quota() <= 0) {
      fout = 'quota op';
    } else {
      io.stuur(m);
      return 'verstuurd';
    }
  } catch (e) {
    fout = String(e && e.message || e);
  }
  if (m.wachtrij === false) {
    try { io.log('mail', m.nummer || '', 'Mail kon niet worden verstuurd en wordt niet bewaard'); } catch (e4) { /* negeren */ }
    return 'mislukt';
  }
  try {
    io.wachtrij(m, fout);
    return 'wachtrij';
  } catch (e2) {
    try { io.log('mail', '', 'Mail kon niet worden verstuurd en ook niet in de wachtrij worden gezet'); } catch (e3) { /* negeren */ }
    return 'mislukt';
  }
}

function mailTekstVan_(html) {
  return String(html).replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|li|h\d)>/gi, '\n').replace(/<[^>]+>/g, '');
}

// Verstuurt een mail, of zet hem in Mailwachtrij als MailApp niet wil. Gooit nooit.
function verstuurMail_(mail) {
  return verstuurMetWachtrij_(mail, {
    quota: function () { return MailApp.getRemainingDailyQuota(); },
    stuur: function (x) { MailApp.sendEmail({ to: x.aan, subject: x.onderwerp, htmlBody: x.html, body: mailTekstVan_(x.html) }); },
    wachtrij: function (x, fout) {
      var blad = opslagBlad_('Mailwachtrij');
      blad.appendRow([new Date().toISOString(), veiligVoorSheet_(x.aan), x.onderwerp, x.html, 'wachtend', fout, 0]);
    },
    log: function (soort, nummer, melding) { maakSheetOpslag_().log(soort, nummer, melding); }
  });
}

var MAIL_PER_RONDE_ = 10;
var MAIL_MAX_POGINGEN_ = 3;

// uitkomst: 'verstuurd' | 'fout' | 'terug' (niet geprobeerd) -> { weg: true } of { status, pogingen }
function volgendeMailStatus_(uitkomst, pogingen) {
  if (uitkomst === 'verstuurd') return { weg: true };
  if (uitkomst === 'terug') return { status: 'wachtend', pogingen: pogingen };
  var n = pogingen + 1;
  return { status: n >= MAIL_MAX_POGINGEN_ ? 'mislukt' : 'wachtend', pogingen: n };
}

// Eén ronde van de wachtrij (puur, getest met Node). io = { claim(max) -> [{ sleutel, aan, onderwerp, html, pogingen }],
// quota(), stuur(item) (gooit bij een fout), afronden([{ sleutel, weg | status, pogingen }]) }.
// claim en afronden nemen zelf het slot; het versturen gebeurt hier, dus buiten het slot. -> aantal verstuurd.
function verwerkMailwachtrijMet_(io) {
  var items = io.claim(MAIL_PER_RONDE_);
  if (!items.length) return 0;
  var uitkomsten = [];
  var verstuurd = 0;
  items.forEach(function (item) {
    var uitkomst;
    if (io.quota() <= 0) {
      uitkomst = 'terug';
    } else {
      try { io.stuur(item); uitkomst = 'verstuurd'; verstuurd++; } catch (e) { uitkomst = 'fout'; }
    }
    var volgende = volgendeMailStatus_(uitkomst, Number(item.pogingen) || 0);
    volgende.sleutel = item.sleutel;
    uitkomsten.push(volgende);
  });
  io.afronden(uitkomsten);
  return verstuurd;
}

function mailSleutel_(rij) { return String(rij.moment) + '|' + String(rij.aan) + '|' + String(rij.onderwerp); }

function metMailSlot_(fn) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) throw new Error('slot bezet');
  try { return fn(); } finally { SpreadsheetApp.flush(); lock.releaseLock(); }
}

// Trigger (elk kwartier): verstuurt hooguit 10 wachtende mails. Het slot is alleen vast bij het claimen (status 'bezig')
// en bij het wegschrijven van de uitkomst; het versturen zelf gebeurt zonder slot, zodat bestellingen niet wachten.
function verwerkMailwachtrij() {
  var kolommen = kolommenVan_('Mailwachtrij');
  var kol = function (naam) { return kolommen.indexOf(naam) + 1; };
  try {
    return verwerkMailwachtrijMet_({
      claim: function (max) {
        return metMailSlot_(function () {
          var blad = opslagBlad_('Mailwachtrij');
          var rijen = blad.getDataRange().getValues().slice(1);
          var items = [];
          for (var i = 0; i < rijen.length && items.length < max; i++) {
            var rij = rijNaarObject_(kolommen, rijen[i]);
            if (rij.status !== 'wachtend') continue;
            blad.getRange(i + 2, kol('status')).setValue('bezig');
            items.push({ sleutel: mailSleutel_(rij), aan: leesVanSheet_(rij.aan), onderwerp: rij.onderwerp, html: rij.tekst, pogingen: Number(rij.pogingen) || 0 });
          }
          return items;
        });
      },
      quota: function () { return MailApp.getRemainingDailyQuota(); },
      stuur: function (item) { MailApp.sendEmail({ to: item.aan, subject: item.onderwerp, htmlBody: item.html, body: mailTekstVan_(item.html) }); },
      afronden: function (uitkomsten) {
        metMailSlot_(function () {
          var blad = opslagBlad_('Mailwachtrij');
          var rijen = blad.getDataRange().getValues().slice(1);
          var weg = [];
          uitkomsten.forEach(function (u) {
            // de rij opzoeken aan de hand van zijn inhoud: rijnummers kunnen zijn verschoven (opschonen)
            for (var i = 0; i < rijen.length; i++) {
              var rij = rijNaarObject_(kolommen, rijen[i]);
              if (rij.status !== 'bezig' || mailSleutel_(rij) !== u.sleutel) continue;
              rijen[i][kol('status') - 1] = 'klaar';
              if (u.weg) weg.push(i + 2);
              else {
                blad.getRange(i + 2, kol('status')).setValue(u.status);
                blad.getRange(i + 2, kol('pogingen')).setValue(u.pogingen);
                if (u.status === 'mislukt') blad.getRange(i + 2, kol('fout')).setValue('verzenden mislukt');
              }
              break;
            }
          });
          weg.sort(function (a, b) { return b - a; }).forEach(function (r) { blad.deleteRow(r); });
        });
      }
    });
  } catch (e) {
    return 0;
  }
}
