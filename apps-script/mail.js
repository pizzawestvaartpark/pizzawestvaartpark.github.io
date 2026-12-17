// Mail versturen met wachtrij. verstuurMetWachtrij_ is puur (getest met Node); de rest gebruikt MailApp en de Sheet.
// Een mail heeft de vorm { aan, onderwerp, html }. Vereist: opslag.js, setup.js.

// io = { quota(), stuur(mail), wachtrij(mail, fout), log(soort, nummer, melding) }.
// Gooit nooit: lukt versturen niet dan de wachtrij, lukt ook die niet dan een logregel (zonder adres of inhoud).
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
      blad.getRange(blad.getLastRow() + 1, 1, 1, 6).setValues([[new Date().toISOString(), veiligVoorSheet_(x.aan), x.onderwerp, x.html, 'wachtend', fout]]);
    },
    log: function (soort, nummer, melding) { maakSheetOpslag_().log(soort, nummer, melding); }
  });
}

// Trigger (elk kwartier): verstuurt wachtende mails tot de dagquota op is en verwijdert de verstuurde rijen.
function verwerkMailwachtrij() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return 0;
  try {
    var blad = opslagBlad_('Mailwachtrij');
    var kolommen = kolommenVan_('Mailwachtrij');
    var rijen = blad.getDataRange().getValues().slice(1);
    var verstuurd = [];
    try {
      for (var i = 0; i < rijen.length; i++) {
        if (MailApp.getRemainingDailyQuota() <= 0) break;
        var rij = rijNaarObject_(kolommen, rijen[i]);
        if (rij.status !== 'wachtend') continue;
        try {
          MailApp.sendEmail({ to: leesVanSheet_(rij.aan), subject: rij.onderwerp, htmlBody: rij.tekst, body: mailTekstVan_(rij.tekst) });
          verstuurd.push(i + 2);
        } catch (e) {
          blad.getRange(i + 2, kolommen.indexOf('fout') + 1).setValue('verzenden mislukt');
        }
      }
    } finally {
      // ook bij een fout halverwege gaan de verstuurde rijen weg: anders krijgt een buur dezelfde mail twee keer
      for (var j = verstuurd.length - 1; j >= 0; j--) blad.deleteRow(verstuurd[j]);
    }
    return verstuurd.length;
  } finally {
    lock.releaseLock();
  }
}
