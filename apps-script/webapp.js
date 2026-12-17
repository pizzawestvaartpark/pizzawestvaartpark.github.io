// Webapp-eindpunt: doGet en doPost zijn dun; de logica staat in publiek.js (getest met Node).

function jsonUit_(antwoord) {
  return ContentService.createTextOutput(JSON.stringify(antwoord)).setMimeType(ContentService.MimeType.JSON);
}

// Kleine-letter hex van de SHA-256 van een tekst (UTF-8).
function sha256Hex_(tekst) {
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(tekst), Utilities.Charset.UTF_8);
  return bytes.map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
}

// URL-veilige willekeurige tekst van de gevraagde lengte (alleen 0-9 en a-f), uit Utilities.getUuid() (versie 4, uit een veilige generator).
// De vaste versie- en variantcijfers van een UUID worden weggelaten; 24 tekens zijn dan 96 bits.
function willekeurigApps_(lengte) {
  var uit = '';
  while (uit.length < lengte) {
    var u = Utilities.getUuid().replace(/-/g, '');
    uit += u.slice(0, 12) + u.slice(13, 16) + u.slice(17);
  }
  return uit.slice(0, lengte);
}

function maakDeps_() {
  var cache = CacheService.getScriptCache();
  var opslag = maakSheetOpslag_();
  var deps = {
    opslag: opslag,
    // Inloggen met Google (keuken): OAuth-client-ID uit tabblad Instellingen, geheim uit de scripteigenschappen; pas gelezen bij gebruik
    haalInlogbewijs: haalInlogbewijs_,
    hmac: hmacApps_,
    leesKeukenleden: function () { return opslag.keukenleden(); },
    mailer: { stuur: verstuurMail_ },
    nu: function () { return new Date(); },
    // korte hash (8 hex-tekens) van een tekst, voor in cachesleutels; de tekst zelf komt nergens terecht
    hash: function (tekst) { return sha256Hex_(tekst).slice(0, 8); },
    // volledige SHA-256 (hex, 64 tekens): voor de sleutelHash van persoonlijke links; willekeurig(n) maakt de sleutels zelf
    hashVol: sha256Hex_,
    willekeurig: willekeurigApps_,
    metSlot: function (fn) {
      var lock = LockService.getScriptLock();
      lock.waitLock(10000);
      try { return fn(); } finally { SpreadsheetApp.flush(); lock.releaseLock(); }
    },
    cache: { lees: function (k) { return cache.get(k.slice(0, 200)); }, zet: function (k, v, sec) { cache.put(k.slice(0, 200), v, sec); } }
  };
  Object.defineProperty(deps, 'clientId', { get: function () { return opslag.instelling('oauthClientId'); } });
  Object.defineProperty(deps, 'geheim', { get: function () { return sessieGeheim_(); } });
  return deps;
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
