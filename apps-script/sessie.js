// Sessie van het keukenscherm en controle van het Google-inlogbewijs (overgenomen van de Burendag-beheerpagina).
// De keuken logt in met Google; de webapp controleert het inlogbewijs en geeft een eigen, getekende sessiesleutel (30 dagen).
// De sleutel bevat geen persoonsgegevens: alleen een verlooptijd en een afgekorte hash van het e-mailadres.
// Pure functies hebben Node-tests (test/sessie.test.js); alleen de functies met _ aan het eind die Google-diensten gebruiken staan onder "Google-kant".

var SESSIE_DUUR_MS_ = 30 * 24 * 3600 * 1000;
var SESSIE_ALFABET_ = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

// Vergelijkt twee teksten in constante tijd (bij gelijke lengte).
function sessieGelijk_(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  var verschil = 0;
  for (var i = 0; i < a.length; i++) verschil |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return verschil === 0;
}

// UTF-8 bytes van een tekst (zonder Buffer of TextEncoder).
function sessieBytes_(tekst) {
  var uit = [];
  var s = unescape(encodeURIComponent(tekst));
  for (var i = 0; i < s.length; i++) uit.push(s.charCodeAt(i));
  return uit;
}

// base64url (zonder opvulling) van een tekst.
function sessieNaarB64_(tekst) {
  var b = sessieBytes_(tekst);
  var uit = '';
  for (var i = 0; i < b.length; i += 3) {
    var n = (b[i] << 16) | ((b[i + 1] || 0) << 8) | (b[i + 2] || 0);
    uit += SESSIE_ALFABET_.charAt((n >> 18) & 63) + SESSIE_ALFABET_.charAt((n >> 12) & 63);
    if (i + 1 < b.length) uit += SESSIE_ALFABET_.charAt((n >> 6) & 63);
    if (i + 2 < b.length) uit += SESSIE_ALFABET_.charAt(n & 63);
  }
  return uit;
}

// Tekst uit base64url; gooit een fout bij ongeldige tekens of ongeldige UTF-8 (de aanroeper vangt dat af).
function sessieVanB64_(b64) {
  if (typeof b64 !== 'string' || !/^[A-Za-z0-9_-]*$/.test(b64) || b64.length % 4 === 1) throw new Error('ongeldig');
  var s = '';
  var buffer = 0;
  var bits = 0;
  for (var i = 0; i < b64.length; i++) {
    buffer = (buffer << 6) | SESSIE_ALFABET_.indexOf(b64.charAt(i));
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      s += String.fromCharCode((buffer >> bits) & 255);
      buffer &= (1 << bits) - 1;
    }
  }
  return decodeURIComponent(escape(s));
}

// Eerste 16 tekens van HMAC('lid:' + e-mail, geheim): een stempel waarmee de sessie bij een lid hoort, zonder het adres te bevatten.
function sessieLidHash_(email, geheim, hmac) {
  return String(hmac('lid:' + String(email).trim().toLowerCase(), geheim)).slice(0, 16);
}

// Sessiesleutel: base64url(json {v, h}) + '.' + hmac(payload, geheim). hmac geeft base64url-tekst.
function maakSessie(email, nuMs, geheim, hmac) {
  var payload = sessieNaarB64_(JSON.stringify({ v: nuMs + SESSIE_DUUR_MS_, h: sessieLidHash_(email, geheim, hmac) }));
  return payload + '.' + hmac(payload, geheim);
}

// leden: [{ email (kleine letters), naam, actief }]. -> { ok: true, lid } alleen bij een goede handtekening, een nog niet
// verlopen sessie en een lid dat nu nog actief is; al het andere { ok: false }.
function controleerSessie(sleutel, nuMs, geheim, hmac, leden) {
  var weiger = { ok: false };
  try {
    if (typeof sleutel !== 'string') return weiger;
    var delen = sleutel.split('.');
    if (delen.length !== 2) return weiger;
    if (!sessieGelijk_(delen[1], hmac(delen[0], geheim))) return weiger;
    var inhoud = JSON.parse(sessieVanB64_(delen[0]));
    if (inhoud === null || typeof inhoud !== 'object' || Array.isArray(inhoud)) return weiger;
    if (typeof inhoud.h !== 'string' || typeof inhoud.v !== 'number' || !isFinite(inhoud.v)) return weiger;
    if (!(nuMs < inhoud.v)) return weiger;
    var gevonden = null;
    (leden || []).forEach(function (l) {
      if (gevonden === null && l && l.actief && sessieGelijk_(inhoud.h, sessieLidHash_(l.email, geheim, hmac))) gevonden = l;
    });
    return gevonden === null ? weiger : { ok: true, lid: gevonden };
  } catch (fout) {
    return weiger;
  }
}

// Controleert de velden die het tokeninfo-eindpunt van Google teruggeeft. nuSec = nu in seconden.
function controleerInlogbewijs(claims, clientId, nuSec) {
  var weiger = { ok: false, melding: 'Het inlogbewijs is niet geldig. Log opnieuw in.' };
  if (claims === null || typeof claims !== 'object' || typeof clientId !== 'string' || clientId === '') return weiger;
  if (claims.aud !== clientId) return weiger;
  if (claims.iss !== 'accounts.google.com' && claims.iss !== 'https://accounts.google.com') return weiger;
  if (claims.email_verified !== true && claims.email_verified !== 'true') return { ok: false, melding: 'Dit e-mailadres is niet bevestigd bij Google.' };
  var exp = Number(claims.exp);
  if (claims.exp === undefined || claims.exp === null || claims.exp === '' || !isFinite(exp) || !(exp > nuSec)) return { ok: false, melding: 'Het inlogbewijs is verlopen. Log opnieuw in.' };
  if (typeof claims.email !== 'string' || claims.email.trim() === '') return weiger;
  return { ok: true, email: claims.email.trim().toLowerCase(), naam: typeof claims.name === 'string' ? claims.name : '' };
}

// --- Google-kant ---

// Geheim voor de sessiesleutels (scripteigenschap SESSIE_GEHEIM); wordt aangemaakt als het ontbreekt.
function sessieGeheim_() {
  var eigenschappen = PropertiesService.getScriptProperties();
  var geheim = eigenschappen.getProperty('SESSIE_GEHEIM');
  if (!geheim) {
    geheim = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
    eigenschappen.setProperty('SESSIE_GEHEIM', geheim);
  }
  return geheim;
}

// HMAC-SHA256 als base64url-tekst zonder opvulling.
function hmacApps_(tekst, geheim) {
  return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(tekst, geheim)).replace(/=+$/, '');
}

// Vraagt Google om de velden van een inlogbewijs; null bij een fout of een afgekeurd bewijs.
function haalInlogbewijs_(idToken) {
  try {
    var antwoord = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(idToken), { method: 'get', muteHttpExceptions: true });
    if (antwoord.getResponseCode() !== 200) return null;
    return JSON.parse(antwoord.getContentText());
  } catch (fout) {
    return null;
  }
}
