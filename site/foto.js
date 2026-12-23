// Foto's bij pizza's en extra's: een dialoog (klik op "i") en op een computer een voorbeeld bij hover of toetsenbordfocus.
// Alleen sleutels uit afbeeldingen/lijst.js (gemaakt uit de bestanden die er zijn) krijgen een knop; de foto laadt pas bij openen.
//
// Aanroep (ook voor extra's):
//   var knop = Fotos.knop({ sleutel: 'extra-burrata', naam: 'Burrata', omschrijving: 'optioneel', alt: 'optioneel' });
//   if (knop) ergens.appendChild(knop);          // null als er geen foto is
//   Fotos.hover(element, zelfdeInfo);            // optioneel: voorbeeld bij hover op een computer
// sleutel = bestandsnaam zonder .webp: 'pizza-<id>' of 'extra-<naam>'.
var Fotos = (function () {
  var ALT = { 'extra-burrata': 'Witte pizza funghi met burrata en rucola', 'extra-parmaham': 'Pizza met parmaham en rucola' };
  // de foto's bij extra's zijn een hele pizza; het onderschrift zegt dat het een voorbeeld is
  var VOORBEELD = 'Voorbeeld van een pizza met deze aftopping.';
  var ONDERSCHRIFT = { 'extra-burrata': VOORBEELD, 'extra-parmaham': VOORBEELD };
  var dialoog = null, plaat, kop, tekst;
  var terugNaar = null;
  var voorbeeld = null, voorbeeldTimer = null;
  var geenVoorbeeld = false; // na het sluiten van de dialoog krijgt de knop focus terug; dan niet meteen een voorbeeld

  function heeft(sleutel) { return typeof FOTOS !== 'undefined' && FOTOS.indexOf(sleutel) !== -1; }
  function computer() { return !!(window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches); }
  function m(naam, klasse, t) {
    var e = document.createElement(naam);
    if (klasse) e.className = klasse;
    if (t !== undefined) e.textContent = t;
    return e;
  }
  function altVan(info) { return info.alt || ALT[info.sleutel] || 'Foto van ' + info.naam; }
  function bron(info) { return 'afbeeldingen/' + info.sleutel + '.webp'; }

  // vierkant vak met foto, naam en omschrijving; de src wordt pas bij openen gezet
  function maakKaart(doel) {
    var img = m('img', 'foto-plaat'); img.width = 800; img.height = 800;
    var h = m('p', 'foto-naam'), p = m('p', 'foto-omschrijving');
    doel.appendChild(img); doel.appendChild(h); doel.appendChild(p);
    return { img: img, naam: h, omschrijving: p };
  }
  function vul(kaart, info) {
    kaart.img.alt = altVan(info);
    kaart.img.src = bron(info);
    kaart.naam.textContent = info.naam;
    var onder = info.omschrijving || ONDERSCHRIFT[info.sleutel] || '';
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
    var k = maakKaart(binnen); plaat = k.img; kop = k.naam; tekst = k.omschrijving;
    kop.id = 'foto-dialoog-naam';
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
    if (!heeft(info.sleutel)) return;
    verberg();
    if (!dialoog) bouw();
    vul({ img: plaat, naam: kop, omschrijving: tekst }, info);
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
    if (!heeft(info.sleutel)) return;
    element.addEventListener('mouseenter', function () {
      if (!computer()) return;
      verberg();
      voorbeeldTimer = setTimeout(function () { toonBij(element, info); }, 250);
    });
    element.addEventListener('mouseleave', verberg);
  }

  function knop(info) {
    if (!heeft(info.sleutel)) return null;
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

  return { heeft: heeft, open: open, knop: knop, hover: hover, sluit: sluit };
})();

// De "i"-knop bij een extra (zie extrakeuze.js); null als er geen foto van is.
window.extraInfoKnop = function (id, naam) { return Fotos.knop({ sleutel: 'extra-' + id, naam: naam }); };
