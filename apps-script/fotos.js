// Foto's bij pizza's en extra's, geüpload vanuit de keuken. Puur met een deps-object (zie publiek.js), getest met Node.
// Opslag in tabblad Fotos: de data-url in stukken (een cel mag hoogstens 50.000 tekens bevatten), een rij per stuk.
// delen = 0 betekent "helemaal geen foto" (ook niet die van de website). Geen rijen = gewoon de foto van de website, als die er is.
// Een foto telt pas als alle stukken er staan; van meerdere complete foto's wint de onderste (laatst geschreven).

var FOTO_MAX_BYTES_ = 100 * 1024;       // de keuken verkleint tot ongeveer 90 kB
var FOTO_STUK_ = 45000;
var FOTO_MERK_ = '~';                   // voor elk stuk: zo leest Sheets een stuk nooit als formule of getal
var FOTO_VERSIES_SLEUTEL_ = 'foto:versies';
var FOTO_VERSIES_SEC_ = 300;
var FOTO_DATA_SEC_ = 21600;             // een versie verandert nooit van inhoud

function fotoSleutel_(soort, id) { return soort + '-' + id; }

function fotoGeldigeNaam_(soort, id) {
  return (soort === 'pizza' || soort === 'extra') && typeof id === 'string' && /^[a-z0-9-]{1,40}$/.test(id);
}

// Cache is alleen een versnelling: vol of te groot mag niets breken.
function fotoCacheLees_(deps, sleutel) {
  try { return deps.cache ? deps.cache.lees(sleutel) : null; } catch (e) { return null; }
}
function fotoCacheZet_(deps, sleutel, waarde, sec) {
  try { if (deps.cache) deps.cache.zet(sleutel, waarde, sec); } catch (e) { /* dan de volgende keer weer uit de Sheet */ }
}

// Rijen (zonder de data) -> { sleutel: { versie, rijen: [rij per deel] } }
function fotoStanden_(meta) {
  var groepen = {};
  meta.forEach(function (r) {
    var sleutel = fotoSleutel_(String(r.soort), String(r.id));
    var naam = sleutel + ' ' + String(r.versie);
    var g = groepen[naam] || (groepen[naam] = { sleutel: sleutel, versie: String(r.versie), delen: Number(r.delen), lengte: Number(r.lengte), rij: 0, stukken: [], aantal: 0 });
    var deel = Number(r.deel);
    if (deel >= 0 && deel < g.delen) {
      if (g.stukken[deel] === undefined) g.aantal++;
      g.stukken[deel] = r.rij;
    }
    if (r.rij > g.rij) g.rij = r.rij;
  });
  var uit = {};
  Object.keys(groepen).map(function (n) { return groepen[n]; }).sort(function (a, b) { return a.rij - b.rij; }).forEach(function (g) {
    if (g.aantal === g.delen) uit[g.sleutel] = g;
  });
  return uit;
}

function fotoVersiesUit_(standen) {
  var uit = {};
  Object.keys(standen).forEach(function (s) { uit[s] = standen[s].versie; });
  return uit;
}

// -> { 'pizza-margherita': versie of 'geen' }. Gooit nooit: zonder foto's werkt de bestelpagina gewoon.
function fotoVersies_(deps) {
  var tekst = fotoCacheLees_(deps, FOTO_VERSIES_SLEUTEL_);
  if (tekst) {
    try { return JSON.parse(tekst); } catch (e) { /* opnieuw lezen */ }
  }
  try {
    var uit = fotoVersiesUit_(fotoStanden_(deps.opslag.fotoMeta()));
    fotoCacheZet_(deps, FOTO_VERSIES_SLEUTEL_, JSON.stringify(uit), FOTO_VERSIES_SEC_);
    return uit;
  } catch (e) {
    logInstelling_(deps, 'Tabblad Fotos kon niet gelezen worden.');
    return {};
  }
}

// Zet bij elk menu-item of extra met een eigen keuze een korte 'foto' (versie of 'geen'); nooit de foto zelf.
function fotoVersieBij_(lijst, soort, versies) {
  lijst.forEach(function (x) {
    var v = versies[fotoSleutel_(soort, x.id)];
    if (v) x.foto = v;
  });
  return lijst;
}

// De data-url van een stand uit de Sheet. '' als hij niet klopt (half geschreven of met de hand veranderd).
function fotoData_(deps, sleutel, stand) {
  var stukken = stand.stukken.map(function (rij) { return String(deps.opslag.fotoData(rij)).slice(FOTO_MERK_.length); });
  var data = stukken.join('');
  if (data.length !== stand.lengte || deps.hashVol(data).slice(0, 12) !== stand.versie) return '';
  stukken.forEach(function (s, n) { fotoCacheZet_(deps, 'foto:' + sleutel + ':' + stand.versie + ':' + n, s, FOTO_DATA_SEC_); });
  return data;
}

// Publiek: GET ?actie=foto&soort=pizza|extra&id=..&v=..  -> { ok, v, data }. Altijd de huidige foto; v is er alleen voor de browser.
function fotoOphalen_(params, deps) {
  var soort = params.soort, id = params.id;
  if (!fotoGeldigeNaam_(soort, id)) return { ok: false, code: 'ONGELDIG' };
  var sleutel = fotoSleutel_(soort, id);
  var versie = fotoVersies_(deps)[sleutel];
  if (!versie || versie === 'geen') return { ok: false, code: 'GEEN' };
  var basis = 'foto:' + sleutel + ':' + versie + ':';
  // eerst de cache: dan hoeft het tabblad niet gelezen te worden
  var aantal = Number(fotoCacheLees_(deps, basis + 'n'));
  var stukken = [];
  for (var i = 0; i < aantal; i++) {
    var stuk = fotoCacheLees_(deps, basis + i);
    if (!stuk) break;
    stukken.push(stuk);
  }
  if (aantal && stukken.length === aantal) return { ok: true, v: versie, data: stukken.join('') };
  try {
    var stand = fotoStanden_(deps.opslag.fotoMeta())[sleutel];
    if (!stand || !stand.delen) return { ok: false, code: 'GEEN' };
    var data = fotoData_(deps, sleutel, stand);
    if (!data) return { ok: false, code: 'FOUT' };
    fotoCacheZet_(deps, 'foto:' + sleutel + ':' + stand.versie + ':n', String(stand.delen), FOTO_DATA_SEC_);
    return { ok: true, v: stand.versie, data: data };
  } catch (e) {
    meldFout_(deps, 'Foto ophalen mislukt', e);
    return { ok: false, code: 'FOUT' };
  }
}

/* ---------- uploaden en weghalen (keuken; de sessie is al gecontroleerd, binnen het slot) ---------- */

// De eerste bytes van een base64-tekst, als getallen.
function fotoBeginBytes_(basis64) {
  var tekens = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  var uit = [], buffer = 0, bits = 0;
  for (var i = 0; i < 16 && i < basis64.length; i++) {
    var n = tekens.indexOf(basis64.charAt(i));
    if (n === -1) break;
    buffer = ((buffer << 6) | n) & 0xffff;
    bits += 6;
    if (bits >= 8) { bits -= 8; uit.push((buffer >> bits) & 255); }
  }
  return uit;
}

// -> '' als de data-url een webp of jpeg van toegestane grootte is, anders de melding. Kijkt naar de echte beginbytes.
function fotoControle_(data) {
  var onleesbaar = 'Dit is geen geldige foto.';
  var teGroot = 'De foto is te groot.';
  if (typeof data !== 'string') return onleesbaar;
  if (data.length > FOTO_MAX_BYTES_ * 2) return teGroot;
  var m = /^data:image\/(webp|jpeg);base64,/.exec(data);
  if (!m) return onleesbaar;
  var inhoud = data.slice(m[0].length);
  if (inhoud.length < 16 || inhoud.length % 4 !== 0 || !/^[A-Za-z0-9+\/]+={0,2}$/.test(inhoud)) return onleesbaar;
  var bytes = inhoud.length / 4 * 3 - (inhoud.slice(-2) === '==' ? 2 : (inhoud.slice(-1) === '=' ? 1 : 0));
  if (bytes > FOTO_MAX_BYTES_) return teGroot;
  var b = fotoBeginBytes_(inhoud);
  var tekst = String.fromCharCode.apply(null, b);
  var klopt = m[1] === 'jpeg'
    ? b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff
    : tekst.slice(0, 4) === 'RIFF' && tekst.slice(8, 12) === 'WEBP';
  return klopt ? '' : onleesbaar;
}

function fotoBestaat_(deps, soort, id) {
  if (soort === 'extra') return !!extraOpId_(leesExtrasVeilig_(deps), id);
  return deps.opslag.rijen('Recepten').some(function (r) { return String(r.id).trim() === id; });
}

// Nieuwe rijen eerst, dan pas de oude weg: zo is er altijd een complete foto. data '' en delen 0 = helemaal geen foto.
function fotoVervang_(deps, soort, id, rijen) {
  var oud = deps.opslag.fotoMeta().filter(function (r) { return String(r.soort) === soort && String(r.id) === id; }).map(function (r) { return r.rij; });
  if (rijen.length) deps.opslag.fotoVoegToe(rijen);
  if (oud.length) deps.opslag.fotoVerwijder(oud);
}

// verzoek: { actie: 'beheerFotoOpslaan' | 'beheerFotoGeen' | 'beheerFotoWeg', soort, id, data } -> { ok, fotos: versies }
function beheerFoto_(verzoek, deps) {
  var soort = verzoek.soort, id = verzoek.id;
  if (!fotoGeldigeNaam_(soort, id)) return beheerOngeldig_({ foto: 'Onbekende pizza of extra.' });
  if (!fotoBestaat_(deps, soort, id)) return { ok: false, code: 'ONBEKEND' };
  var rijen = [];
  if (verzoek.actie === 'beheerFotoOpslaan') {
    var fout = fotoControle_(verzoek.data);
    if (fout) return beheerOngeldig_({ foto: fout });
    var data = verzoek.data;
    var versie = deps.hashVol(data).slice(0, 12);
    var delen = Math.ceil(data.length / FOTO_STUK_);
    for (var i = 0; i < delen; i++) {
      rijen.push({ soort: soort, id: id, versie: versie, deel: i, delen: delen, lengte: data.length, data: FOTO_MERK_ + data.slice(i * FOTO_STUK_, (i + 1) * FOTO_STUK_) });
    }
  } else if (verzoek.actie === 'beheerFotoGeen') {
    rijen.push({ soort: soort, id: id, versie: 'geen', deel: 0, delen: 0, lengte: 0, data: '' });
  }
  fotoVervang_(deps, soort, id, rijen);
  var versies = fotoVersiesUit_(fotoStanden_(deps.opslag.fotoMeta()));
  fotoCacheZet_(deps, FOTO_VERSIES_SLEUTEL_, JSON.stringify(versies), FOTO_VERSIES_SEC_);
  beheerLog_(deps, verzoek.actie, fotoSleutel_(soort, id));
  return { ok: true, fotos: versies };
}
