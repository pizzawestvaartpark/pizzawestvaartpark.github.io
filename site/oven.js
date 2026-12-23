// De ovenvideo: een wachtscherm na "Bestellen" (korte video zonder geluid, in de vorm van een ovenmond) en op de bevestiging
// een kaart met de lange video met geluid. Alles van de eigen site, geen tracking. Lukt iets niet, dan blijft de poster
// of alleen de kleur over, zonder foutmelding. Alle tekst via textContent.
var Oven = (function () {
  var KORT = 'video/oven-kort.mp4';
  var LANG = 'video/oven-lang.mp4';
  var POSTER = 'video/oven-poster.webp';
  var LANG_MB = 14;            // grootte van de lange video (een test bewaakt dit)
  var MIN_MS = 2500;           // zo lang blijft het wachtscherm minstens staan (niet bij een fout)
  var REGEL_MS = 3200;
  var REGELS = [
    'Nog even geduld. Jouw pizza maken we met liefde voor jou.',
    'Rienk legt een blok hout op het vuur.',
    'Edwin rolt alvast zijn mouwen op.',
    'Het deeg doet nog even een dutje.',
    'De mozzarella kan haast niet wachten.',
    'De basilicum oefent zijn mooiste houding.',
    'Goede dingen beginnen met een goed vuurtje.'
  ];

  var scherm = null, live = null, mond = null, regel = null, video = null;
  var begin = 0, wissel = null, uitstel = null, terugNaar = null, stil = [];

  function m(naam, klasse, tekst) {
    var e = document.createElement(naam);
    if (klasse) e.className = klasse;
    if (tekst !== undefined) e.textContent = tekst;
    return e;
  }

  // liever geen bewegend beeld: verminderde beweging of databesparing
  function zuinig() {
    var rustig = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    var bespaar = !!(typeof navigator !== 'undefined' && navigator.connection && navigator.connection.saveData);
    return rustig || bespaar;
  }

  function posterBeeld(klasse) {
    var img = m('img', klasse);
    img.alt = '';
    img.addEventListener('error', function () { if (img.parentNode) img.parentNode.removeChild(img); });
    img.src = POSTER;
    return img;
  }

  function vervang(oud, nieuw) {
    var ouder = oud.parentNode;
    if (!ouder) return;
    ouder.removeChild(oud);
    ouder.appendChild(nieuw);
  }

  // Bouwt het (verborgen) wachtscherm en begint de korte video te laden. Pas aanroepen als iemand een pizza gekozen heeft.
  function bereid() {
    if (scherm) return;
    // de aankondiging voor schermlezers staat los en bestaat al vóór er iets in komt
    live = m('p', 'oven-live verborgen');
    live.setAttribute('role', 'status');
    live.setAttribute('aria-live', 'polite');
    scherm = m('div', 'oven-scherm');
    scherm.hidden = true;
    scherm.setAttribute('tabindex', '-1');
    mond = m('div', 'oven-mond');
    mond.setAttribute('aria-hidden', 'true');
    if (zuinig()) {
      mond.appendChild(posterBeeld('oven-beeld'));
    } else {
      video = m('video', 'oven-beeld');
      video.muted = true; video.loop = true; video.preload = 'auto';
      video.setAttribute('muted', '');
      video.setAttribute('loop', '');
      video.setAttribute('playsinline', '');
      video.setAttribute('poster', POSTER);
      video.addEventListener('error', function () {
        if (!video) return;
        vervang(video, posterBeeld('oven-beeld'));
        video = null;
      });
      video.src = KORT;
      mond.appendChild(video);
    }
    regel = m('p', 'oven-regel', REGELS[0]);
    regel.setAttribute('aria-hidden', 'true');
    scherm.appendChild(mond);
    scherm.appendChild(regel);
    document.body.appendChild(scherm);
    document.body.appendChild(live);
  }

  function speel(v) {
    var p;
    try { p = v.play(); } catch (e) { return; }
    // niet mogen afspelen (bv. energiebesparing): de poster blijft staan
    if (p && p.catch) p.catch(function () {});
  }

  // De rest van de pagina even buiten gebruik, zodat er niets twee keer verstuurd kan worden.
  function zetRest(uit) {
    if (uit) {
      stil = Array.prototype.filter.call(document.body.children, function (k) { return k !== scherm && k !== live && !k.hasAttribute('inert'); });
      stil.forEach(function (k) { k.setAttribute('inert', ''); });
    } else {
      stil.forEach(function (k) { k.removeAttribute('inert'); });
      stil = [];
    }
    if (uit) document.body.classList.add('oven-open'); else document.body.classList.remove('oven-open');
  }

  function toon() {
    bereid();
    if (uitstel) { clearTimeout(uitstel); uitstel = null; }
    if (wissel) clearInterval(wissel);
    begin = Date.now();
    var i = 0;
    regel.textContent = REGELS[0];
    wissel = setInterval(function () { i = (i + 1) % REGELS.length; regel.textContent = REGELS[i]; }, REGEL_MS);
    terugNaar = document.activeElement;
    scherm.hidden = false;
    zetRest(true);
    scherm.focus({ preventScroll: true });
    live.textContent = 'Je bestelling wordt verstuurd';
    if (video) speel(video);
  }

  // meteen weg (bij een fout, of na het uitwachten)
  function sluit() {
    if (wissel) { clearInterval(wissel); wissel = null; }
    if (uitstel) { clearTimeout(uitstel); uitstel = null; }
    if (!scherm || scherm.hidden) return;
    scherm.hidden = true;
    zetRest(false);
    live.textContent = '';
    if (video) video.pause();
    if (terugNaar && terugNaar.focus) terugNaar.focus({ preventScroll: true });
    terugNaar = null;
  }

  // Na een geslaagde bestelling: de rest van de 2,5 seconden uitzitten, dan sluiten en doorgaan.
  function na(klaar) {
    var rest = Math.max(0, MIN_MS - (Date.now() - begin));
    uitstel = setTimeout(function () { uitstel = null; sluit(); klaar(); }, rest);
  }

  // De kaart op de bevestiging. De lange video laadt pas na een tik; nooit vanzelf met geluid.
  function kaart(doel) {
    if (!doel) return;
    doel.textContent = '';
    var vak = m('section', 'oven-kaart');
    vak.appendChild(m('h3', 'oven-kaart-kop', 'Zet je geluid aan: 2 minuten knisperend vuur'));
    var plek = m('div', 'oven-speler');
    var knop = m('button', 'oven-speel');
    knop.type = 'button';
    knop.setAttribute('aria-label', 'Speel de video af: 2 minuten knisperend vuur, met geluid');
    knop.appendChild(posterBeeld('oven-poster'));
    var rond = m('span', 'oven-speel-rond');
    rond.setAttribute('aria-hidden', 'true');
    knop.appendChild(rond);
    knop.addEventListener('click', function () {
      var v = m('video', 'oven-lang');
      v.controls = true; v.preload = 'auto';
      v.setAttribute('controls', '');
      v.setAttribute('playsinline', '');
      v.setAttribute('poster', POSTER);
      v.setAttribute('aria-label', 'Pizza in de houtoven, 2 minuten');
      v.addEventListener('error', function () { vervang(v, posterBeeld('oven-poster')); });
      v.src = LANG;
      vervang(knop, v);
      speel(v);
      v.focus({ preventScroll: true });
    });
    plek.appendChild(knop);
    vak.appendChild(plek);
    vak.appendChild(m('p', 'oven-klein', 'Ongeveer ' + LANG_MB + ' MB. Handig om op wifi te kijken.'));
    doel.appendChild(vak);
  }

  return { bereid: bereid, toon: toon, sluit: sluit, na: na, kaart: kaart };
})();
