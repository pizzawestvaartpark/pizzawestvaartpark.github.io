// Inloggen met Google Identity Services (GIS) voor het keukenscherm (overgenomen van de Burendag-beheerpagina).
// OAUTH_CLIENT_ID komt uit config.js. Na een geslaagde login roept dit bijGelukt(antwoord) aan (doorgegeven aan inloggenTeken).
// Vereist: config.js, api.js (Api.stuur). Het script van Google wordt in keuken.html geladen met onload/onerror naar
// inloggenGisKlaar / inloggenGisFout. Alle tekst gaat via textContent.

var GIS_WACHT_MS = 10000;
var GIS_ADRES = 'https://accounts.google.com/gsi/client';
var TEKST_GIS_FOUT = 'Kan Google niet bereiken. Controleer je verbinding.';
var TEKST_INLOGGEN_FOUT = 'Inloggen lukt nu niet. Probeer het zo nog eens.';
var TEKST_NIET_INGESTELD = 'Inloggen is nog niet ingesteld.';

var inloggenStaat = { vak: null, gis: 'wacht', bezig: false, melding: '', timer: null, geinitialiseerd: false, bijGelukt: null };

function inloggenIsLokaal_() { return typeof LOKAAL !== 'undefined' && LOKAAL === true; }
function inloggenClientId_() { return typeof OAUTH_CLIENT_ID === 'string' ? OAUTH_CLIENT_ID : ''; }
function inloggenGisBeschikbaar_() { return !!(window.google && window.google.accounts && window.google.accounts.id); }

function inloggenMaak_(naam, klasse, tekst) {
  var e = document.createElement(naam);
  if (klasse) e.className = klasse;
  if (tekst !== undefined) e.textContent = tekst;
  return e;
}

function inloggenGisKlaar() {
  clearTimeout(inloggenStaat.timer);
  inloggenStaat.gis = 'wacht';
  inloggenTekenKnop_();
}

function inloggenGisFout() {
  clearTimeout(inloggenStaat.timer);
  inloggenStaat.gis = 'fout';
  inloggenTekenKnop_();
}

// Nog eens proberen: het script van Google opnieuw laden.
function inloggenGisOpnieuw_() {
  var oud = document.querySelectorAll('script[src^="' + GIS_ADRES + '"]');
  for (var i = 0; i < oud.length; i++) oud[i].parentNode.removeChild(oud[i]);
  inloggenStaat.gis = 'wacht';
  inloggenTekenKnop_();
  var s = document.createElement('script');
  s.src = GIS_ADRES; s.async = true; s.defer = true;
  s.onload = inloggenGisKlaar; s.onerror = inloggenGisFout;
  document.head.appendChild(s);
}

function inloggenZetMelding_(tekst) {
  inloggenStaat.melding = tekst || '';
  var vak = inloggenStaat.vak;
  if (!vak) return;
  var m = vak.querySelector('.inlog-melding');
  if (m) { m.textContent = inloggenStaat.melding; m.className = 'inlog-melding veldfout'; m.hidden = !inloggenStaat.melding; }
}

function inloggenZetBezig_(bezig) {
  inloggenStaat.bezig = bezig;
  var vak = inloggenStaat.vak;
  if (!vak) return;
  var status = vak.querySelector('.inlog-status'), knoppen = vak.querySelector('.inlog-knoppen');
  if (status) status.hidden = !bezig;
  if (knoppen) knoppen.hidden = bezig;
}

// Stuurt een inlogbewijs (of het lokale nep-bewijs) naar de webapp.
function inloggenVerstuur_(idToken, naFout) {
  inloggenZetMelding_('');
  inloggenZetBezig_(true);
  Api.stuur({ actie: 'keukenInloggen', idToken: idToken }).then(function (a) {
    if (a && a.ok === true && a.sessie) { inloggenStaat.bezig = false; inloggenStaat.bijGelukt(a); return; }
    inloggenZetBezig_(false);
    inloggenZetMelding_(a && a.code === 'NIET_INGESTELD' ? TEKST_NIET_INGESTELD : (a && a.code === 'SESSIE' && a.melding ? a.melding : TEKST_INLOGGEN_FOUT));
    if (naFout) naFout();
  }, function () {
    inloggenZetBezig_(false);
    inloggenZetMelding_('Geen verbinding. Controleer je verbinding en probeer het nog eens.');
    if (naFout) naFout();
  });
}

function inloggenBewijs_(antwoord) {
  if (inloggenStaat.bezig) return; // GIS kan de callback twee keer geven
  if (!antwoord || !antwoord.credential) { inloggenZetMelding_(TEKST_INLOGGEN_FOUT); return; }
  inloggenVerstuur_(antwoord.credential);
}

// Zet de knop van Google (of de melding en de herhaalknop) in het vak .inlog-google.
function inloggenTekenKnop_() {
  var vak = inloggenStaat.vak;
  var plek = vak && vak.isConnected ? vak.querySelector('.inlog-google') : null;
  if (!plek) return;
  clearTimeout(inloggenStaat.timer);
  while (plek.firstChild) plek.removeChild(plek.firstChild);
  if (inloggenClientId_() === '') {
    plek.appendChild(inloggenMaak_('p', 'inlog-uitleg-klein', TEKST_NIET_INGESTELD));
    return;
  }
  if (inloggenGisBeschikbaar_()) {
    try {
      if (!inloggenStaat.geinitialiseerd) {
        google.accounts.id.initialize({ client_id: inloggenClientId_(), callback: inloggenBewijs_, auto_select: false, use_fedcm_for_prompt: true });
        inloggenStaat.geinitialiseerd = true;
      }
      var breedte = Math.max(200, Math.min(400, Math.floor(plek.clientWidth || 300)));
      google.accounts.id.renderButton(plek, { type: 'standard', theme: 'outline', size: 'large', text: 'signin_with', shape: 'pill', locale: 'nl', width: breedte });
      return;
    } catch (fout) {
      inloggenStaat.gis = 'fout';
    }
  }
  if (inloggenStaat.gis === 'fout') {
    var blok = inloggenMaak_('div', 'inlog-gis-fout');
    blok.setAttribute('role', 'status');
    blok.appendChild(inloggenMaak_('p', '', TEKST_GIS_FOUT));
    var opnieuw = inloggenMaak_('button', 'knop knop-geel', 'Opnieuw proberen');
    opnieuw.type = 'button';
    opnieuw.addEventListener('click', inloggenGisOpnieuw_);
    blok.appendChild(opnieuw);
    plek.appendChild(blok);
    return;
  }
  // het script is nog onderweg: even wachten; komt het niet, dan de melding met herhaalknop
  var wacht = inloggenMaak_('p', 'inlog-wacht', 'Google wordt geladen…');
  wacht.setAttribute('role', 'status');
  plek.appendChild(wacht);
  inloggenStaat.timer = setTimeout(function () {
    if (!inloggenGisBeschikbaar_()) { inloggenStaat.gis = 'fout'; inloggenTekenKnop_(); }
  }, GIS_WACHT_MS);
}

// Vult het inlogscherm in `vak`. melding = tekst van het achterwerk of de pagina ("Je bent uitgelogd"). bijGelukt(antwoord) krijgt { sessie, naam }. neutraal = melding is geen fout (geen rode stijl).
function inloggenTeken(vak, melding, bijGelukt, neutraal) {
  inloggenStaat.vak = vak;
  inloggenStaat.bijGelukt = bijGelukt;
  inloggenStaat.melding = melding || '';
  inloggenStaat.bezig = false;
  while (vak.firstChild) vak.removeChild(vak.firstChild);
  var lokaal = inloggenIsLokaal_();
  var knoppen = inloggenMaak_('div', 'inlog-knoppen');
  if (lokaal) {
    // lokale testserver zonder Google: één knop met een nep-bewijs dat alleen de lokale server accepteert
    var knop = inloggenMaak_('button', 'knop knop-geel', 'Lokaal inloggen');
    knop.type = 'button'; knop.id = 'inlog-lokaal';
    knop.addEventListener('click', function () {
      knop.disabled = true;
      inloggenVerstuur_('lokaal.lokaal.lokaal', function () { knop.disabled = false; });
    });
    knoppen.appendChild(knop);
  } else {
    knoppen.appendChild(inloggenMaak_('div', 'inlog-google'));
  }
  vak.appendChild(inloggenMaak_('p', 'inlog-uitleg', 'Log in met een Google-account dat op de lijst van de keuken staat.'));
  vak.appendChild(knoppen);
  var status = inloggenMaak_('p', 'inlog-status', 'Bezig met inloggen…');
  status.setAttribute('role', 'status'); status.hidden = true;
  vak.appendChild(status);
  var m = inloggenMaak_('p', 'inlog-melding ' + (neutraal ? 'inlog-neutraal' : 'veldfout'), inloggenStaat.melding);
  m.setAttribute('role', 'alert'); m.hidden = !inloggenStaat.melding;
  vak.appendChild(m);
  if (!lokaal) inloggenTekenKnop_();
}

// Bij uitloggen: Google mag je niet meer stilletjes opnieuw inloggen.
function inloggenUitgelogd() {
  inloggenStaat.bezig = false;
  try { if (inloggenGisBeschikbaar_() && typeof google.accounts.id.disableAutoSelect === 'function') google.accounts.id.disableAutoSelect(); } catch (e) { /* niet erg */ }
}
