// Persoonlijke pagina's: ?bestelling=P-001&sleutel=… (jouw bestelling bekijken, wijzigen, annuleren) en ?afmelden=… (interesselijst).
// De sleutel staat alleen in een JS-variabele: direct na het lezen halen we hem met history.replaceState uit de adresbalk. Geen localStorage.
(function () {
  var B = window.Bestel;
  if (!B) return;
  var el = B.el;
  var params = new URLSearchParams(window.location.search);
  var nummer = params.get('bestelling');
  var sleutelBest = params.get('sleutel');
  var afmeldSleutel = params.get('afmelden');
  if (nummer === null && afmeldSleutel === null) return;

  var huidig = null; // laatste antwoord van eigenBekijken
  var tikkie = '';
  var bezig = false;

  // sleutel direct uit de adresbalk (en uit de terug-geschiedenis van deze pagina)
  try { window.history.replaceState(null, '', window.location.pathname); } catch (e) { /* oudere browsers: niets aan te doen */ }

  function meld(id, tekst) {
    var p = el(id);
    p.textContent = tekst || '';
    p.hidden = !tekst;
  }

  function contactRegel(contact) {
    var p = el('eigen-contact');
    p.textContent = '';
    if (contact) {
      p.appendChild(document.createTextNode('Vragen? Mail naar '));
      var a = document.createElement('a');
      a.href = 'mailto:' + encodeURIComponent(contact); a.textContent = contact; a.style.color = 'inherit';
      p.appendChild(a);
      p.appendChild(document.createTextNode('.'));
    }
  }

  function toonFoutElders(a) {
    var code = a && a.code;
    if (code === 'ONBEKEND') return 'Deze link klopt niet (meer). Kijk in je bevestigingsmail of mail ons.';
    if (code === 'GESLOTEN') return 'Bestellen is gesloten; wijzigen kan niet meer. Mail ons als er iets is.';
    if (code === 'BETAALD') return 'Je hebt al betaald. Mail ons als je iets wilt veranderen, dan regelen we het terugbetalen.';
    if (code === 'DRUK') return 'Het is even erg druk. Probeer het over een paar minuten opnieuw.';
    return 'Er ging iets mis. Probeer het later opnieuw.' + (a && a.contact ? ' Mail naar ' + a.contact + '.' : '');
  }

  function laadFout(a) {
    B.toon('eigen', false); B.toon('bestel', false);
    B.toonStatus('');
    var p = el('status-fout');
    p.textContent = toonFoutElders(a);
    p.hidden = false;
  }

  function bekijk() {
    return Api.stuur({ actie: 'eigenBekijken', nummer: nummer, sleutel: sleutelBest });
  }

  function tekenSamenvatting(a) {
    huidig = a;
    if (typeof a.tikkieUrl === 'string') tikkie = a.tikkieUrl;
    var b = a.bestelling;
    B.zetTekst('eigen-nummer', b.nummer);
    B.zetTekst('eigen-naam', b.naam);
    var lijst = el('eigen-pizzas');
    lijst.textContent = '';
    var regels = b.regels || b.pizzas;
    regels.forEach(function (p) {
      var li = B.maakEl('li', '', p.aantal + '× ' + p.naam + (p.extras && p.extras.length ? ' met ' + p.extras.join(' en ') : ''));
      var iconen = window.Iconen && Iconen.rij(p);
      if (iconen) li.appendChild(iconen);
      lijst.appendChild(li);
    });
    B.zetLegenda('eigen-legenda', regels);
    B.zetTekst('eigen-kwartier', b.kwartierLabel.replace('–', ' – ') + ' uur');
    B.zetTekst('eigen-totaal', b.totaalTekst);
    B.zetTekst('eigen-betaald', b.betaald ? 'Ja, bedankt!' : 'Nog niet');
    B.zetTekst('eigen-dieet', b.dieetwens || '');
    el('eigen-dieet-rij').hidden = !b.dieetwens;
    var geannuleerd = b.status === 'geannuleerd';
    el('eigen-geannuleerd').hidden = !geannuleerd;
    var link = el('eigen-tikkie');
    if (!geannuleerd && !b.betaald && /^https:\/\//.test(tikkie)) {
      link.href = tikkie; link.textContent = 'Betaal ' + b.totaalTekst + ' met Tikkie'; link.hidden = false;
    } else { link.hidden = true; }
    var kan = !!a.kanWijzigen && !geannuleerd;
    el('eigen-acties').hidden = !kan;
    var uitleg = el('eigen-gesloten');
    if (!kan && !geannuleerd) {
      uitleg.textContent = 'Bestellen is gesloten; wijzigen kan niet meer. Mail ons als er iets is.';
      uitleg.hidden = false;
    } else { uitleg.textContent = ''; uitleg.hidden = true; }
    el('eigen-bevestig').hidden = true;
    contactRegel(a.editie && a.editie.contact);
    B.vulFeiten({ editie: a.editie, kwartieren: a.kwartieren });
    B.toon('bestel', false);
    B.toon('eigen', true);
  }

  function naarBoven() {
    var s = el('eigen');
    s.focus({ preventScroll: true });
    s.scrollIntoView({ block: 'start' });
  }

  function start() {
    if (!API_URL) { B.toonStatus('Binnenkort kun je hier pizza\'s bestellen.'); return; }
    B.toonStatus('Even laden…');
    if (!nummer || !sleutelBest) { B.toonStatus(''); laadFout({ code: 'ONBEKEND' }); return; }
    bekijk().then(function (a) {
      B.toonStatus('');
      if (!a || !a.ok) { laadFout(a); return; }
      tekenSamenvatting(a);
      naarBoven();
    }).catch(function () {
      B.toonStatus('');
      B.toonContactFout('De pagina kon niet geladen worden. Controleer je verbinding en probeer het opnieuw.');
    });
  }

  /* ---------- wijzigen ---------- */

  function opWijzig() {
    if (!huidig) return;
    meld('eigen-melding', ''); meld('eigen-fout', '');
    var b = huidig.bestelling;
    var begin = { pizzas: {}, extras: b.extras, kwartier: b.kwartier, dieetwens: b.dieetwens };
    b.pizzas.forEach(function (p) { begin.pizzas[p.id] = p.aantal; });
    B.toon('eigen', false);
    B.startWijzigen({ editie: huidig.editie, menu: huidig.menu, extras: huidig.extras, kwartieren: huidig.kwartieren, uitverkocht: huidig.uitverkocht }, begin, {
      origineel: { aantal: b.aantal, kwartier: b.kwartier },
      verstuur: function (data) {
        return Api.stuur({ actie: 'eigenWijzigen', nummer: nummer, sleutel: sleutelBest, pizzas: data.pizzas, extras: data.extras, kwartier: data.kwartier, dieetwens: data.dieetwens });
      },
      klaar: function (a) {
        if (typeof a.tikkieUrl === 'string') tikkie = a.tikkieUrl;
        B.stopWijzigen();
        bekijk().then(function (nieuw) {
          if (nieuw && nieuw.ok) tekenSamenvatting(nieuw);
          else B.toon('eigen', true);
          meld('eigen-melding', 'Gelukt! Je bestelling is gewijzigd. Je krijgt een bevestiging per e-mail.');
          naarBoven();
        }).catch(function () {
          B.toon('eigen', true);
          meld('eigen-melding', 'Gelukt! Je bestelling is gewijzigd. Je krijgt een bevestiging per e-mail.');
          naarBoven();
        });
      },
      terug: function () {
        B.stopWijzigen();
        B.toon('eigen', true);
        naarBoven();
      }
    });
  }

  /* ---------- annuleren (met bevestiging op het scherm) ---------- */

  function vraagAnnuleren() {
    meld('eigen-melding', ''); meld('eigen-fout', '');
    var n = huidig.bestelling.nummer;
    B.zetTekst('eigen-bevestig-tekst', 'Weet je zeker dat je bestelling ' + n + ' wilt annuleren? Dit kan niet ongedaan gemaakt worden.');
    el('eigen-bevestig').hidden = false;
    el('eigen-acties').hidden = true;
    el('eigen-bevestig').focus({ preventScroll: true });
    el('eigen-bevestig').scrollIntoView({ block: 'center' });
  }

  function nietAnnuleren() {
    el('eigen-bevestig').hidden = true;
    el('eigen-acties').hidden = !huidig.kanWijzigen;
    el('eigen-annuleer').focus();
  }

  function doeAnnuleren() {
    if (bezig) return;
    bezig = true;
    el('eigen-annuleer-ja').disabled = true;
    Api.stuur({ actie: 'eigenAnnuleren', nummer: nummer, sleutel: sleutelBest }).then(function (a) {
      if (a && a.ok) {
        huidig.bestelling.status = 'geannuleerd';
        huidig.kanWijzigen = false;
        tekenSamenvatting(huidig);
        meld('eigen-melding', 'Je bestelling is geannuleerd. Je krijgt een bevestiging per e-mail.');
      } else {
        el('eigen-bevestig').hidden = true;
        el('eigen-acties').hidden = !huidig.kanWijzigen;
        meld('eigen-fout', toonFoutElders(a));
      }
    }, function () {
      el('eigen-bevestig').hidden = true;
      el('eigen-acties').hidden = !huidig.kanWijzigen;
      meld('eigen-fout', 'We weten niet zeker of het annuleren is gelukt. Laad de pagina opnieuw via de link in je mail.');
    }).then(function () { bezig = false; el('eigen-annuleer-ja').disabled = false; });
  }

  /* ---------- afmelden ---------- */

  function afmelden() {
    var s = el('afgemeld');
    var knop = el('afgemeld-knop');
    function toonTekst(t, metKnop) {
      B.toonStatus('');
      B.zetTekst('afgemeld-tekst', t);
      knop.hidden = !metKnop;
      B.toon('bestel', false);
      B.toon('afgemeld', true);
      s.focus({ preventScroll: true });
    }
    if (!API_URL) { B.toonStatus('Binnenkort kun je hier pizza\'s bestellen.'); return; }
    // niets versturen bij het laden (mailscanners): pas de klik meldt af
    toonTekst('Wil je geen bericht meer over volgende pizza-avonden?', true);
    knop.addEventListener('click', function () {
      if (bezig) return;
      bezig = true; knop.disabled = true;
      Api.stuur({ actie: 'afmelden', sleutel: afmeldSleutel }).then(function (a) {
        if (a && a.ok) toonTekst('Je bent afgemeld. We mailen je niet meer over een volgende pizza-avond.', false);
        else if (a && a.code === 'DRUK') toonTekst('Het is even erg druk. Probeer het over een paar minuten opnieuw.', true);
        else toonTekst('Deze afmeldlink klopt niet (meer). Mail ons als je geen berichten meer wilt.', false);
      }, function () {
        toonTekst('Afmelden is niet gelukt. Controleer je verbinding en probeer het opnieuw.', true);
      }).then(function () { bezig = false; knop.disabled = false; });
    });
  }

  el('eigen-wijzig').addEventListener('click', opWijzig);
  el('eigen-annuleer').addEventListener('click', vraagAnnuleren);
  el('eigen-annuleer-nee').addEventListener('click', nietAnnuleren);
  el('eigen-annuleer-ja').addEventListener('click', doeAnnuleren);

  if (afmeldSleutel !== null && nummer === null) afmelden(); else start();
})();
