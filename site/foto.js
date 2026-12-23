// Foto's bij pizza's en extra's: een dialoog (klik op "i") en op een computer een voorbeeld bij hover of toetsenbordfocus.
// Een knop komt er bij een foto uit afbeeldingen/lijst.js (de website) of een geüploade foto (info.versie, uit de config); de foto laadt pas bij openen.
// info.versie: ongezet = de foto van de website, 'geen' = helemaal geen foto, anders een geüploade foto (die wint).
//
// Aanroep (ook voor extra's):
//   var knop = Fotos.knop({ sleutel: 'extra-burrata', naam: 'Burrata', omschrijving: 'optioneel', alt: 'optioneel', versie: 'optioneel' });
//   info.actie = { tekst, doe() } geeft een extra knop in de dialoog (keuken: "Foto wijzigen").
//   if (knop) ergens.appendChild(knop);          // null als er geen foto is
//   Fotos.hover(element, zelfdeInfo);            // optioneel: voorbeeld bij hover op een computer
// sleutel = bestandsnaam zonder .webp: 'pizza-<id>' of 'extra-<naam>'.
var Fotos = (function () {
  var ALT = { 'extra-burrata': 'Witte pizza funghi met burrata en rucola', 'extra-parmaham': 'Pizza met prosciutto crudo en rucola' };
  // de foto's bij extra's zijn een hele pizza; het onderschrift zegt dat het een voorbeeld is
  var VOORBEELD = 'Voorbeeld van een pizza met deze aftopping.';
  var ONDERSCHRIFT = { 'extra-burrata': VOORBEELD, 'extra-parmaham': VOORBEELD };
  var dialoog = null, kaart = null, actieKnop = null, actie = null;
  var geheugen = {};   // opgehaalde foto's: 'sleutel versie' -> data-url
  var terugNaar = null;
  var voorbeeld = null, voorbeeldTimer = null;
  var geenVoorbeeld = false; // na het sluiten van de dialoog krijgt de knop focus terug; dan niet meteen een voorbeeld

  function inRepo(sleutel) { return typeof FOTOS !== 'undefined' && FOTOS.indexOf(sleutel) !== -1; }
  function heeft(sleutel, versie) { return versie === 'geen' ? false : (!!versie || inRepo(sleutel)); }
  function computer() { return !!(window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches); }
  function m(naam, klasse, t) {
    var e = document.createElement(naam);
    if (klasse) e.className = klasse;
    if (t !== undefined) e.textContent = t;
    return e;
  }
  // een eigen foto kan iets anders tonen dan de vaste omschrijving bij de foto van de website
  function altVan(info) { return info.alt || (!info.versie && ALT[info.sleutel]) || 'Foto van ' + info.naam; }
  function bron(sleutel) { return 'afbeeldingen/' + sleutel + '.webp'; }

  function onthoud(sleutel, versie, data) { geheugen[sleutel + ' ' + versie] = data; }

  // Een geüploade foto ophalen (één keer; daarna uit het geheugen). -> Promise met de data-url
  function haal(sleutel, versie) {
    var streep = sleutel.indexOf('-');
    var url = API_URL + (API_URL.indexOf('?') === -1 ? '?' : '&') + 'actie=foto&soort=' + sleutel.slice(0, streep) +
      '&id=' + encodeURIComponent(sleutel.slice(streep + 1)) + '&v=' + encodeURIComponent(versie);
    return fetch(url, { method: 'GET' }).then(function (a) { return a.json(); }).then(function (a) {
      if (!a || !a.ok || !/^data:image\/(webp|jpeg);base64,/.test(a.data)) throw new Error(a && a.code === 'GEEN' ? 'GEEN' : 'FOUT');
      onthoud(sleutel, versie, a.data);
      return a.data;
    });
  }

  // Zet de juiste foto in img; status (een <p>) zegt wat er gebeurt. img.fotoVraag voorkomt dat een laat antwoord bij een andere foto komt.
  function zetFoto(img, status, sleutel, versie) {
    var vraag = sleutel + ' ' + (versie || '');
    img.fotoVraag = vraag;
    status.textContent = '';
    status.hidden = true;
    if (!versie) { img.src = bron(sleutel); return; }
    if (geheugen[vraag]) { img.src = geheugen[vraag]; return; }
    img.removeAttribute('src');
    status.textContent = 'Foto laden…';
    status.hidden = false;
    haal(sleutel, versie).then(function (data) {
      if (img.fotoVraag !== vraag) return;
      img.src = data;
      status.textContent = '';
      status.hidden = true;
    }, function (e) {
      if (img.fotoVraag !== vraag) return;
      status.textContent = e && e.message === 'GEEN' ? 'Deze foto is er niet meer.' : 'De foto kon niet geladen worden. Probeer het straks nog eens.';
    });
  }

  // vierkant vak met foto, naam en omschrijving; de src wordt pas bij openen gezet
  function maakKaart(doel) {
    var vak = m('div', 'foto-vlak');
    var img = m('img', 'foto-plaat'); img.width = 800; img.height = 800;
    var status = m('p', 'foto-status'); status.setAttribute('role', 'status'); status.hidden = true;
    vak.appendChild(img); vak.appendChild(status);
    var h = m('p', 'foto-naam'), p = m('p', 'foto-omschrijving');
    doel.appendChild(vak); doel.appendChild(h); doel.appendChild(p);
    return { img: img, status: status, naam: h, omschrijving: p };
  }
  function vul(kaart, info) {
    kaart.img.alt = altVan(info);
    zetFoto(kaart.img, kaart.status, info.sleutel, info.versie);
    kaart.naam.textContent = info.naam;
    var onder = info.omschrijving || (!info.versie && ONDERSCHRIFT[info.sleutel]) || (info.sleutel.indexOf('extra-') === 0 ? VOORBEELD : '');
    kaart.omschrijving.textContent = onder;
    kaart.omschrijving.hidden = !onder;
  }

  function sluit() {
    if (!dialoog || !dialoog.hasAttribute('open')) return;
    geenVoorbeeld = true; // de dialoog geeft zelf al focus terug voordat 'close' komt
    if (dialoog.close) dialoog.close(); else { dialoog.removeAttribute('open'); naSluiten(); }
  }
  function naSluiten() {
    var doel = terugNaar; terugNaar = null;
    if (!doel) { geenVoorbeeld = false; return; }
    geenVoorbeeld = true;
    doel.focus({ preventScroll: true });
    geenVoorbeeld = false;
  }

  function bouw() {
    dialoog = m('dialog', 'foto-dialoog');
    var binnen = m('div', 'foto-kaart');
    var kruis = m('button', 'foto-sluit', '×');
    kruis.type = 'button';
    kruis.setAttribute('aria-label', 'Sluiten');
    kruis.addEventListener('click', sluit);
    binnen.appendChild(kruis);
    kaart = maakKaart(binnen);
    kaart.naam.id = 'foto-dialoog-naam';
    actieKnop = m('button', 'foto-actie');
    actieKnop.type = 'button';
    actieKnop.addEventListener('click', function () { var doe = actie; sluit(); if (doe) doe.doe(); });
    binnen.appendChild(actieKnop);
    dialoog.setAttribute('aria-labelledby', 'foto-dialoog-naam');
    dialoog.appendChild(binnen);
    // tik naast de kaart: het klikdoel is dan de dialoog zelf (de achtergrond)
    dialoog.addEventListener('click', function (ev) { if (ev.target === dialoog) sluit(); });
    dialoog.addEventListener('close', naSluiten);
    dialoog.addEventListener('cancel', function () { geenVoorbeeld = true; }); // bv. de terugknop op Android
    dialoog.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') { ev.preventDefault(); sluit(); } });
    document.body.appendChild(dialoog);
  }

  function open(info, opener) {
    if (!heeft(info.sleutel, info.versie)) return;
    verberg();
    if (!dialoog) bouw();
    vul(kaart, info);
    actie = info.actie || null;
    actieKnop.textContent = actie ? actie.tekst : '';
    actieKnop.hidden = !actie;
    terugNaar = opener || document.activeElement;
    if (dialoog.showModal) dialoog.showModal(); else dialoog.setAttribute('open', '');
    dialoog.querySelector('.foto-sluit').focus();
  }

  /* ---------- voorbeeld bij hover en focus (computer) ---------- */

  function verberg() {
    if (voorbeeldTimer) { clearTimeout(voorbeeldTimer); voorbeeldTimer = null; }
    if (voorbeeld) voorbeeld.vak.hidden = true;
  }
  function toonBij(element, info) {
    if (dialoog && dialoog.hasAttribute('open')) return;
    if (!voorbeeld) {
      var vak = m('div', 'foto-voorbeeld');
      vak.setAttribute('aria-hidden', 'true'); // de knop opent dezelfde inhoud als dialoog
      voorbeeld = maakKaart(vak);
      voorbeeld.vak = vak;
      document.body.appendChild(vak);
    }
    vul(voorbeeld, info);
    var v = voorbeeld.vak;
    v.hidden = false;
    var r = element.getBoundingClientRect();
    var b = v.offsetWidth, h = v.offsetHeight || 380;
    // rechts naast het element als het past, anders eronder of erboven; altijd binnen het venster
    var links = r.right + 16, boven = r.top + r.height / 2 - h / 2;
    if (links + b > window.innerWidth - 8) {
      links = Math.min(r.left, window.innerWidth - b - 8);
      boven = r.bottom + 8 + h <= window.innerHeight ? r.bottom + 8 : r.top - h - 8;
    }
    v.style.left = Math.max(8, links) + 'px';
    v.style.top = Math.max(8, Math.min(boven, window.innerHeight - h - 8)) + 'px';
  }

  function hover(element, info) {
    if (!heeft(info.sleutel, info.versie)) return;
    element.addEventListener('mouseenter', function () {
      if (!computer()) return;
      verberg();
      voorbeeldTimer = setTimeout(function () { toonBij(element, info); }, 250);
    });
    element.addEventListener('mouseleave', verberg);
  }

  function knop(info) {
    if (!heeft(info.sleutel, info.versie)) return null;
    var b = m('button', 'foto-knop');
    b.type = 'button';
    b.setAttribute('aria-label', 'Foto van ' + info.naam + ' bekijken');
    b.setAttribute('aria-haspopup', 'dialog');
    var rondje = m('span', 'foto-i', 'i'); rondje.setAttribute('aria-hidden', 'true');
    b.appendChild(rondje);
    // ook als de knop in een <label> staat (extra's) mag een klik het vinkje niet omzetten
    b.addEventListener('click', function (ev) { ev.preventDefault(); ev.stopPropagation(); open(info, b); });
    b.addEventListener('focus', function () {
      var zichtbaar = true;
      try { zichtbaar = b.matches(':focus-visible'); } catch (e) { /* oudere browser */ }
      if (!geenVoorbeeld && zichtbaar && computer()) toonBij(b, info);
    });
    b.addEventListener('blur', verberg);
    return b;
  }

  document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') verberg(); });
  window.addEventListener('scroll', verberg, { passive: true });

  return { heeft: heeft, inRepo: inRepo, open: open, knop: knop, hover: hover, sluit: sluit, zetFoto: zetFoto, onthoud: onthoud };
})();

// De "i"-knop bij een extra (zie extrakeuze.js); null als er geen foto van is.
window.extraInfoKnop = function (id, naam, versie) { return Fotos.knop({ sleutel: 'extra-' + id, naam: naam, versie: versie }); };
