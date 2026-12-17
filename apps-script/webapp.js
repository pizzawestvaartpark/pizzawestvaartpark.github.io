// Webapp-eindpunt: doGet en doPost zijn dun; de logica staat in publiek.js (getest met Node).

function jsonUit_(antwoord) {
  return ContentService.createTextOutput(JSON.stringify(antwoord)).setMimeType(ContentService.MimeType.JSON);
}

function maakDeps_() {
  var cache = CacheService.getScriptCache();
  return {
    opslag: maakSheetOpslag_(),
    mailer: { stuur: verstuurMail_ },
    nu: function () { return new Date(); },
    metSlot: function (fn) {
      var lock = LockService.getScriptLock();
      lock.waitLock(10000);
      try { return fn(); } finally { SpreadsheetApp.flush(); lock.releaseLock(); }
    },
    cache: { lees: function (k) { return cache.get(k.slice(0, 200)); }, zet: function (k, v, sec) { cache.put(k.slice(0, 200), v, sec); } }
  };
}

function doGet(e) {
  try {
    return jsonUit_(behandelGet((e && e.parameter) || {}, maakDeps_()));
  } catch (fout) {
    return jsonUit_({ ok: false, code: 'FOUT', contact: '' });
  }
}

// De site stuurt de POST als text/plain (geen preflight); de inhoud is JSON. Acties die met "keuken" beginnen gaan naar behandelKeuken.
function doPost(e) {
  try {
    return jsonUit_(routeerPost_(e && e.postData ? e.postData.contents : '', maakDeps_()));
  } catch (fout) {
    return jsonUit_({ ok: false, code: 'FOUT', contact: '' });
  }
}
