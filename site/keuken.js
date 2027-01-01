// Keukenscherm voor de iPad. Inloggen met Google (zie inloggen.js); de sessiesleutel (geen persoonsgegevens) staat in localStorage. Alle data via textContent (geen innerHTML).
(function () {
  var SLEUTEL = 'pizzaKeukenSessie';
  var VERVERS_MS = 30000;
  var sessieSleutel = '';
  var overzicht = null;
  var config = null;            // publieke config: menu en maximum per bestelling (voor "toevoegen")
  var bezig = false;            // een actie is onderweg
  var annuleerNummer = '';      // bestelling waarvoor de annuleer-bevestiging open staat
  var verwijderNummer = '';     // idem voor verwijderen
  var bedanktVraag = false;
  var onbetaaldOpen = false;
  var toevoegenOpen = false;
  var aantallen = {};
  var keuzes = {};              // extra's per losse pizza bij "toevoegen"
  var gekozenKwartier = '';
  var eersteKeer = true;
  var timer = null;
  var seq = 0;                  // volgnummer van verzoeken: alleen het nieuwste antwoord wordt getoond
  var verversBezig = false;
  var scherm = 'avond';         // 'avond' | 'menu' | 'instellingen' (staat in location.hash)
  var SCHERMEN = [['avond', 'Avond'], ['menu', 'Menu'], ['instellingen', 'Instellingen']];
  var menuOpen = false;
  var dash = null;              // laatste keukenDashboard-antwoord
  var cijfersOpen = false;
  var herinnerVraag = false;

  function el(id) { return document.getElementById(id); }
  function maakEl(naam, klasse, tekst) {
    var e = document.createElement(naam);
    if (klasse) e.className = klasse;
    if (tekst !== undefined) e.textContent = tekst;
    return e;
  }
  function leeg(e) { while (e.firstChild) e.removeChild(e.firstChild); }
  function toon(id, waar) { el(id).hidden = !waar; }
  function sessie(actie, waarde) {
    try {
      if (actie === 'zet') localStorage.setItem(SLEUTEL, waarde);
      else if (actie === 'wis') localStorage.removeItem(SLEUTEL);
      else return localStorage.getItem(SLEUTEL) || '';
    } catch (e) { /* localStorage niet beschikbaar: dan blijft de sessie alleen in het geheugen */ }
    return '';
  }

  /* ---------- verbinding ---------- */

  function stuur(object) {
    var o = {};
    Object.keys(object).forEach(function (k) { o[k] = object[k]; });
    o.sessie = sessieSleutel;
    return Api.stuur(o);
  }

  function naarInlogScherm(melding, neutraal) {
    sessieSleutel = ''; sessie('wis');
    overzicht = null; dash = null; vorigScherm = '';
    Beheer.wis(el('scherm-beheer')); menuOpen = false;
    Extras.wis();
    if (timer) { clearInterval(timer); timer = null; }
    toon('app', false); toon('laad-scherm', false); toon('inlog-scherm', true);
    inloggenTeken(el('inlog-vak'), melding || '', function (a) {
      toon('inlog-scherm', false); toon('laad-scherm', true);
      el('laad-tekst').textContent = 'Laden…'; el('laad-knop').hidden = true;
      probeerSessie(a.sessie, true);
    }, neutraal);
  }

  // true (en terug naar het inlogscherm) als de server de sessie niet meer goedkeurt
  function sessieFout(a) {
    if (a && a.code === 'SESSIE') { naarInlogScherm('Je sessie is verlopen of je hebt geen toegang meer. Log opnieuw in.'); return true; }
    return false;
  }

  function melding(tekst, soort) {
    var m = el('kk-melding');
    m.textContent = tekst || '';
    m.className = 'melding ' + (soort === 'fout' ? 'melding-fout' : (soort === 'waarschuwing' ? 'melding-waarschuwing' : 'melding-info'));
    m.hidden = !tekst;
  }

  function foutTekst(a) {
    if (a && a.code === 'GEEN_EDITIE') return 'Er staat nu geen pizza-avond op actief.';
    if (a && a.code === 'ONBEKEND') return 'Die bestelling bestaat niet meer. Het overzicht is ververst.';
    return 'Er ging iets mis.' + (a && a.contact ? ' Mail naar ' + a.contact + '.' : '');
  }

  // Verwerkt een antwoord met een overzicht; geeft true als het gelukt is.
  function neemOver(a) {
    if (sessieFout(a)) return false;
    if (a && a.ok && a.kwartieren) {
      overzicht = a;
      melding('');
      teken();
      return true;
    }
    return false;
  }

  function actie(object, naGelukt) {
    if (bezig) return;
    bezig = true; teken();
    var nr = ++seq;
    stuur(object).then(function (a) {
      bezig = false;
      if (nr !== seq) return;
      if (neemOver(a)) { if (naGelukt) naGelukt(a); return; }
      if (a && a.code === 'SESSIE') return;
      melding(foutTekst(a), 'fout');
      teken();
    }, function () {
      bezig = false;
      melding('Geen verbinding. Er is niets gewijzigd; probeer het opnieuw.', 'fout');
      teken();
    });
  }

  function ververs() {
    if (bezig || verversBezig || !sessieSleutel) return;
    verversBezig = true;
    var nr = ++seq;
    stuur({ actie: 'keukenOverzicht' }).then(function (a) {
      verversBezig = false;
      if (bezig || nr !== seq) return;
      haalDash();
      if (neemOver(a)) { toon('kk-voet', true); return; }
      if (a && a.code === 'SESSIE') return;
      melding(foutTekst(a), 'fout');
    }, function () {
      verversBezig = false;
      if (nr !== seq) return;
      melding('Geen verbinding; dit is het laatste overzicht. Ik blijf het proberen.', 'waarschuwing');
    });
  }

  function haalDash() {
    if (!sessieSleutel) return;
    stuur({ actie: 'keukenDashboard' }).then(function (a) {
      if (sessieFout(a)) return;
      if (a && a.ok) { dash = a; tekenStrip(); tekenCijfers(); }
      else if (a && a.code === 'GEEN_EDITIE') { dash = null; tekenStrip(); tekenCijfers(); }
    }, function () { /* het volgende verversmoment probeert het opnieuw */ });
  }

  function tekenCijfers() {
    var heeft = !!(overzicht && overzicht.editie !== null && overzicht.editie !== undefined);
    toon('cijfers', heeft && scherm === 'avond');
    el('knop-cijfers').setAttribute('aria-expanded', String(cijfersOpen));
    toon('cijfers-inhoud', cijfersOpen);
    if (cijfersOpen && dash) { Beheer.tekenCijfers(el('cijfers-inhoud'), dash); Extras.verslag(el('cijfers-inhoud'), dash); }
  }

  // Compacte strook bovenaan: pizza's (verkocht / maximum), omzet, ontvangen, open.
  function tekenStrip() {
    if (!overzicht) return;
    var t = overzicht.totalen;
    var verkocht = dash && dash.ok && dash.editie !== null ? dash.verkocht : t.pizzas;
    var max = dash && dash.ok && dash.maximum ? dash.maximum : null;
    el('tot-pizzas').textContent = max ? verkocht + ' / ' + max : String(verkocht);
    el('tot-omzet').textContent = centenNaarTekst(t.ontvangenCenten + t.openCenten);
    el('tot-ontvangen').textContent = centenNaarTekst(t.ontvangenCenten);
    el('tot-open').textContent = centenNaarTekst(t.openCenten);
  }

  /* ---------- tijd ---------- */

  function nuAmsterdam() {
    var override = /[?&]nu=([0-9T:\-]+)/.exec(location.search); // alleen voor testen: ?nu=2027-01-23T17:20
    if (override) { var p = override[1].split('T'); return { datum: p[0], minuten: tijdMinuten(p[1]) }; }
    var d = {};
    new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Amsterdam', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date()).forEach(function (p) { d[p.type] = p.value; });
    return { datum: d.year + '-' + d.month + '-' + d.day, minuten: Number(d.hour) * 60 + Number(d.minute) };
  }
  function tijdMinuten(t) {
    var m = /^(\d{1,2}):(\d{2})/.exec(String(t || ''));
    return m ? Number(m[1]) * 60 + Number(m[2]) : -1;
  }
  function huidigKwartier() {
    if (!overzicht) return '';
    var nu = nuAmsterdam();
    if (String(overzicht.datum || '').slice(0, 10) !== nu.datum) return '';
    var gevonden = '';
    overzicht.kwartieren.forEach(function (k) {
      var start = tijdMinuten(k.kwartier);
      if (start >= 0 && nu.minuten >= start && nu.minuten < start + 15) gevonden = k.kwartier;
    });
    return gevonden;
  }

  /* ---------- tekenen ---------- */

  // Pizza's van een bestelling; een pizza met extra valt op.
  function pizzaRegels(regels) {
    var vak = maakEl('span', 'kk-pizzas');
    regels.forEach(function (r, i) {
      var met = r.extras && r.extras.length;
      var tekst = r.aantal + '× ' + r.naam + (met ? ' + ' + r.extras.join(' + ') : '');
      if (i) vak.appendChild(document.createTextNode(met ? ' ' : ', '));
      vak.appendChild(maakEl('span', met ? 'kk-met-extra' : '', tekst));
    });
    return vak;
  }

  function knop(tekst, klasse, onClick) {
    var b = maakEl('button', 'kk-knop ' + (klasse || ''), tekst);
    b.type = 'button';
    b.disabled = bezig;
    b.addEventListener('click', onClick);
    return b;
  }

  function tekenBestelling(b) {
    var klasse = 'kk-bestelling' + (b.status === 'geannuleerd' ? ' kk-geannuleerd' : (b.status === 'in de oven' || b.status === 'opgehaald' ? ' kk-grijs' : (b.status === 'klaar' ? ' kk-klaar' : '')));
    var li = maakEl('li', klasse);
    var info = maakEl('div', 'kk-info');
    info.appendChild(maakEl('span', 'kk-nummer', b.nummer));
    var naam = maakEl('span', 'kk-naam', b.naam);
    if (b.telefoon) naam.appendChild(maakEl('span', 'kk-tel', b.telefoon));
    info.appendChild(naam);
    info.appendChild(maakEl('span', 'kk-totaal', b.totaalTekst));
    info.appendChild(maakEl('span', 'kk-betaald ' + (b.betaald ? 'ja' : 'nee'), b.betaald ? '✔ betaald' : '✖ niet betaald'));
    info.appendChild(pizzaRegels(b.pizzas));
    li.appendChild(info);

    if (b.status !== 'besteld') {
      var st = maakEl('div', 'kk-status', b.status === 'klaar' ? 'klaar om op te halen' : b.status);
      st.style.marginTop = '4px';
      li.appendChild(st);
    }
    if (b.dieetwens && b.status !== 'geannuleerd') {
      var d = maakEl('div', 'kk-dieet');
      d.setAttribute('role', 'note');
      d.appendChild(maakEl('span', 'kk-waarschuwing', '⚠'));
      d.appendChild(maakEl('span', '', b.dieetwens));
      li.appendChild(d);
    }

    if (verwijderNummer === b.nummer) {
      var w = maakEl('div', 'kk-bevestig-rij');
      w.setAttribute('role', 'alertdialog');
      w.appendChild(maakEl('p', '', 'Bestelling ' + b.nummer + ' van ' + b.naam + ' helemaal verwijderen? Er gaat geen mail uit en dit kan niet terug.'));
      if (b.betaald) w.appendChild(maakEl('p', 'kk-let-betaald', '⚠ Er is al betaald (' + b.totaalTekst + '). Betaal dat zelf terug.'));
      w.appendChild(knop('Ja, verwijder', 'kk-rood', function () {
        verwijderNummer = '';
        actie({ actie: 'keukenVerwijder', nummer: b.nummer }, function () { melding('Bestelling ' + b.nummer + ' is verwijderd.', 'info'); });
      }));
      w.appendChild(knop('Nee, laat staan', '', function () { verwijderNummer = ''; teken(); }));
      li.appendChild(w);
      return li;
    }

    // stap terug en verwijderen kunnen in elke status (alleen als het script ze kent)
    function voegHerstelToe(doel) {
      if (!overzicht.extra) return;
      var herstel = maakEl('div', 'kk-herstel');
      if (b.status !== 'besteld') herstel.appendChild(knop('Stap terug', 'kk-stil', function () { actie({ actie: 'keukenTerug', nummer: b.nummer }); }));
      if (b.status !== 'geannuleerd' && b.status !== 'opgehaald') herstel.appendChild(knop('Annuleer', 'kk-stil', function () { annuleerNummer = b.nummer; verwijderNummer = ''; teken(); }));
      herstel.appendChild(knop('Verwijderen', 'kk-stil', function () { verwijderNummer = b.nummer; annuleerNummer = ''; teken(); }));
      doel.appendChild(herstel);
    }

    if (b.status === 'geannuleerd') {
      var alleen = maakEl('div', 'kk-bestelling-acties');
      voegHerstelToe(alleen);
      li.appendChild(alleen);
      return li;
    }

    if (annuleerNummer === b.nummer) {
      var v = maakEl('div', 'kk-bevestig-rij');
      v.appendChild(maakEl('p', '', 'Bestelling ' + b.nummer + ' van ' + b.naam + ' annuleren?'));
      v.appendChild(knop('Ja, annuleer', 'kk-geel', function () {
        annuleerNummer = '';
        actie({ actie: 'keukenAnnuleer', nummer: b.nummer });
      }));
      v.appendChild(knop('Nee, laat staan', '', function () { annuleerNummer = ''; teken(); }));
      li.appendChild(v);
      return li;
    }

    var acties = maakEl('div', 'kk-bestelling-acties');
    if (!b.betaald) {
      acties.appendChild(knop('Betaald', 'kk-geel', function () { actie({ actie: 'keukenBetaald', nummer: b.nummer, betaald: true }); }));
    } else {
      acties.appendChild(knop('Toch niet betaald', 'kk-stil', function () { actie({ actie: 'keukenBetaald', nummer: b.nummer, betaald: false }); }));
    }
    if (b.status === 'besteld') {
      acties.appendChild(knop('Gaat de oven in', '', function () {
        // WhatsApp openen vóór de API-aanroep, binnen de klik (anders blokkeert Safari op de iPad het nieuwe tabblad)
        if (b.whatsapp && /^https:\/\/wa\.me\//.test(b.whatsapp)) window.open(b.whatsapp, '_blank', 'noopener');
        actie({ actie: 'keukenOven', nummer: b.nummer });
      }));
    }
    var klaarLink = b.whatsappKlaar && /^https:\/\/wa\.me\//.test(b.whatsappKlaar) ? b.whatsappKlaar : '';
    if (b.status === 'in de oven' && overzicht.extra) {
      acties.appendChild(knop(klaarLink ? 'Klaar + WhatsApp' : 'Klaar om op te halen', 'kk-geel', function () {
        if (klaarLink) window.open(klaarLink, '_blank', 'noopener');   // binnen de klik, zie hierboven
        actie({ actie: 'keukenKlaar', nummer: b.nummer });
      }));
    }
    if (b.status === 'klaar' && klaarLink) {
      acties.appendChild(knop('WhatsApp opnieuw', '', function () { window.open(klaarLink, '_blank', 'noopener'); }));
    }
    if (b.status === 'besteld' || b.status === 'in de oven' || b.status === 'klaar') {
      acties.appendChild(knop('Opgehaald', '', function () { actie({ actie: 'keukenOpgehaald', nummer: b.nummer }); }));
      if (!overzicht.extra) acties.appendChild(knop('Annuleer', 'kk-stil kk-sluit', function () { annuleerNummer = b.nummer; teken(); }));
    }
    voegHerstelToe(acties);
    li.appendChild(acties);
    return li;
  }

  function tekenKaart(k, nu) {
    var kaart = maakEl('section', 'kk-kaart' + (k.kwartier === nu ? ' kk-nu' : ''));
    kaart.id = 'kw-' + k.kwartier.replace(':', '');
    var kop = maakEl('div', 'kk-kaart-kop');
    var h = maakEl('h2', '', k.label.replace('–', ' – '));
    if (k.kwartier === nu) h.appendChild(maakEl('span', 'kk-nu-label', 'Nu'));
    kop.appendChild(h);
    var klasse = k.bezet >= k.hard ? 'kk-bezet kk-vol' : (k.bezet > k.zacht ? 'kk-bezet kk-oranje' : 'kk-bezet');
    var chip = maakEl('span', klasse, k.bezet + ' / ' + k.zacht);
    chip.title = 'Pizza’s in dit kwartier / zachte grens (harde grens ' + k.hard + ')';
    kop.appendChild(chip);
    kaart.appendChild(kop);

    var teMaken = Object.keys(k.teMaken || {}).map(function (n) { return k.teMaken[n] + '× ' + n; });
    var t = maakEl('p', 'kk-temaken');
    t.appendChild(maakEl('span', 'kk-label', 'Te maken:'));
    t.appendChild(document.createTextNode(teMaken.length ? teMaken.join(' · ') : (k.bestellingen.length ? 'niets meer' : '–')));
    kaart.appendChild(t);

    if (!k.bestellingen.length) {
      kaart.appendChild(maakEl('p', 'kk-leeg', 'Nog geen bestellingen.'));
      return kaart;
    }
    var lijst = maakEl('ul', 'kk-bestellingen');
    var volgorde = k.bestellingen.map(function (b, i) { return { b: b, i: i }; });
    volgorde.sort(function (x, y) {
      var gx = x.b.status === 'geannuleerd' ? 1 : 0, gy = y.b.status === 'geannuleerd' ? 1 : 0;
      return gx - gy || x.i - y.i;
    });
    volgorde.forEach(function (x) { lijst.appendChild(tekenBestelling(x.b)); });
    kaart.appendChild(lijst);
    return kaart;
  }

  function teken() {
    if (!overzicht) return;
    var y = window.pageYOffset;
    var t = overzicht.totalen;
    var geenAvond = overzicht.editie === null || overzicht.editie === undefined;
    tekenStrip();
    toon('geen-avond', geenAvond);
    toon('balk-avond', !geenAvond && scherm === 'avond');
    toon('kk-werk', !geenAvond);
    var tk = overzicht.tikkie;
    toon('tikkie-vak', !!(tk && tk.reden));
    toon('tikkie-teller', !!tk);
    if (tk) {
      el('tikkie-reden').textContent = tk.reden === 'oud'
        ? 'De link staat er al ' + tk.dagen + ' dagen in. Na 14 dagen werkt hij niet meer.'
        : 'Er zijn ' + tk.aantal + ' bestellingen sinds de laatste. Na 30 betalingen werkt hij niet meer.';
      el('tikkie-teller').textContent = 'Sinds de laatste Tikkie: ' + tk.aantal + (tk.aantal === 1 ? ' bestelling.' : ' bestellingen.') + ' Vanaf 25 waarschuwen we.';
    }
    tekenCijfers();
    if (geenAvond) { onbetaaldOpen = false; toevoegenOpen = false; bedanktVraag = false; document.title = 'Keuken – Pizza Westvaartpark'; }
    if (overzicht.titel) document.title = 'Keuken – ' + overzicht.titel;

    el('knop-onbetaald').setAttribute('aria-expanded', String(onbetaaldOpen));
    el('knop-toevoegen').setAttribute('aria-expanded', String(toevoegenOpen));
    el('knop-bedankt').disabled = bezig;
    toon('paneel-onbetaald', onbetaaldOpen);
    toon('paneel-bedankt', bedanktVraag);
    toon('paneel-toevoegen', toevoegenOpen);
    toon('herinner-vak', overzicht.nietBetaald.length > 0);
    toon('herinner-vraag', herinnerVraag && overzicht.nietBetaald.length > 0);
    el('knop-herinner').hidden = herinnerVraag;
    el('knop-herinner').disabled = bezig;

    var ul = el('onbetaald-lijst');
    leeg(ul);
    if (!overzicht.nietBetaald.length) ul.appendChild(maakEl('li', '', 'Iedereen heeft betaald.'));
    overzicht.nietBetaald.forEach(function (n) {
      var li = maakEl('li');
      li.appendChild(maakEl('b', '', n.nummer));
      li.appendChild(document.createTextNode(' ' + n.naam + ' – ' + n.totaalTekst));
      ul.appendChild(li);
    });

    var nu = huidigKwartier();
    var wortel = el('kwartieren');
    leeg(wortel);
    overzicht.kwartieren.forEach(function (k) { wortel.appendChild(tekenKaart(k, nu)); });
    if (toevoegenOpen) tekenToevoegenKwartieren();
    Extras.teken(overzicht, nu, scherm === 'avond');

    var opnieuw = new Date();
    toon('kk-voet', !geenAvond);
    el('kk-voet').textContent = 'Ververst om ' + ('0' + opnieuw.getHours()).slice(-2) + ':' + ('0' + opnieuw.getMinutes()).slice(-2) + ' · wordt elke 30 seconden bijgewerkt';

    if (eersteKeer) {
      eersteKeer = false;
      if (nu) {
        var kaart = document.getElementById('kw-' + nu.replace(':', ''));
        if (kaart) kaart.scrollIntoView({ block: 'start' });
      }
    } else if (window.pageYOffset !== y) {
      window.scrollTo(0, y);
    }
  }

  /* ---------- bestelling toevoegen ---------- */

  function bestelbaar(p) { return typeof p.prijsCenten === 'number' && isFinite(p.prijsCenten); }
  function totaalAantal() { var n = 0; Object.keys(aantallen).forEach(function (id) { n += aantallen[id]; }); return n; }
  function maxPerBestelling() { return config && config.editie && config.editie.maxPerBestelling ? config.editie.maxPerBestelling : 8; }

  function tekenToevoegenMenu() {
    var lijst = el('t-menu');
    leeg(lijst);
    if (!config) { lijst.appendChild(maakEl('li', 'hulp', 'Het menu wordt geladen…')); return; }
    config.menu.forEach(function (p) {
      var li = maakEl('li', 'rij' + (p.uitgelicht ? ' uitgelicht' : '') + (bestelbaar(p) ? '' : ' onbestelbaar'));
      var tekst = maakEl('div', 'rij-tekst');
      tekst.appendChild(maakEl('div', 'rij-naam', p.naam));
      if (p.omschrijving) tekst.appendChild(maakEl('div', 'rij-omschrijving', p.omschrijving));
      li.appendChild(tekst);
      li.appendChild(maakEl('div', 'rij-prijs', bestelbaar(p) ? centenNaarTekst(p.prijsCenten) : '–'));
      var teller = maakEl('div', 'rij-teller');
      var min = maakEl('button', 'teller-knop', '−'); min.type = 'button'; min.id = 't-min-' + p.id;
      min.setAttribute('aria-label', 'Eén ' + p.naam + ' minder');
      var aantal = maakEl('span', 'teller-aantal', '0'); aantal.id = 't-aantal-' + p.id;
      var plus = maakEl('button', 'teller-knop', '+'); plus.type = 'button'; plus.id = 't-plus-' + p.id;
      plus.setAttribute('aria-label', 'Eén ' + p.naam + ' meer');
      min.addEventListener('click', function () { wijzig(p.id, -1); });
      plus.addEventListener('click', function () { wijzig(p.id, 1); });
      teller.appendChild(min); teller.appendChild(aantal); teller.appendChild(plus);
      li.appendChild(teller);
      var extraVak = maakEl('div', 'rij-extras'); extraVak.id = 't-extras-' + p.id; extraVak.hidden = true;
      li.appendChild(extraVak);
      lijst.appendChild(li);
    });
    verversToevoegen();
  }

  function wijzig(id, delta) {
    var nieuw = (aantallen[id] || 0) + delta;
    if (nieuw < 0) return;
    if (delta > 0 && totaalAantal() >= maxPerBestelling()) {
      toonFout('pizzas', 'Maximaal ' + maxPerBestelling() + ' pizza’s per bestelling.');
      return;
    }
    wisFout('pizzas');
    if (nieuw === 0) delete aantallen[id]; else aantallen[id] = nieuw;
    verversToevoegen();
  }

  function verversToevoegen() {
    if (!config) return;
    var totaal = totaalAantal();
    config.menu.forEach(function (p) {
      var n = aantallen[p.id] || 0;
      var a = el('t-aantal-' + p.id); if (a) a.textContent = String(n);
      var mi = el('t-min-' + p.id); if (mi) mi.disabled = !bestelbaar(p) || !(n > 0);
      var pl = el('t-plus-' + p.id); if (pl) pl.disabled = !bestelbaar(p) || totaal >= maxPerBestelling();
      var vak = el('t-extras-' + p.id);
      if (vak) ExtraKeuze.teken(vak, { pizza: p, aantal: n, keuzes: keuzes, extras: config.extras, voorvoegsel: 't', onWissel: toevoegenTotaal });
    });
    toevoegenTotaal();
    tekenToevoegenKwartieren();
  }

  function toevoegenTotaal() {
    var cent = ExtraKeuze.centen(keuzes, aantallen, config.extras);
    config.menu.forEach(function (p) { if (bestelbaar(p)) cent += (aantallen[p.id] || 0) * p.prijsCenten; });
    el('t-totaal').textContent = centenNaarTekst(cent);
  }

  function tekenToevoegenKwartieren() {
    var rij = el('t-kwartieren');
    leeg(rij);
    if (!overzicht) return;
    var nodig = Math.max(1, totaalAantal());
    overzicht.kwartieren.forEach(function (k) {
      var past = k.hard - k.bezet >= nodig;
      if (gekozenKwartier === k.kwartier && !past) gekozenKwartier = '';
      var label = maakEl('label', 'kwartier-keuze');
      var invoer = document.createElement('input');
      invoer.type = 'radio'; invoer.name = 't-kwartier'; invoer.value = k.kwartier;
      invoer.disabled = !past; invoer.checked = gekozenKwartier === k.kwartier;
      invoer.addEventListener('change', function () { gekozenKwartier = k.kwartier; wisFout('kwartier'); });
      var tekst = maakEl('span', '', k.kwartier + ' (' + k.bezet + '/' + k.hard + ')');
      label.appendChild(invoer); label.appendChild(tekst);
      rij.appendChild(label);
    });
  }

  function toonFout(veld, tekst) {
    var p = el('fout-t-' + veld);
    if (!p) return;
    p.textContent = tekst; p.hidden = false;
  }
  function wisFout(veld) {
    var p = el('fout-t-' + veld);
    if (p) { p.hidden = true; p.textContent = ''; }
  }
  function wisAlleFouten() { ['pizzas', 'naam', 'email', 'telefoon', 'kwartier', 'dieetwens', 'algemeen'].forEach(wisFout); }

  function leegToevoegen() {
    aantallen = {}; keuzes = {}; gekozenKwartier = '';
    ['t-naam', 't-telefoon', 't-email', 't-dieetwens'].forEach(function (id) { el(id).value = ''; });
    wisAlleFouten();
    tekenToevoegenMenu();
  }

  function openToevoegen() {
    toevoegenOpen = true; bedanktVraag = false; onbetaaldOpen = false;
    teken();
    laadConfig();   // elke keer: menu, prijzen en extra's kunnen net gewijzigd zijn
    window.scrollTo(0, 0);
    el('t-naam').focus({ preventScroll: true });
  }

  function laadConfig() {
    Api.haalConfig().then(function (c) {
      if (c && c.ok && c.editie) { config = c; config.menu = c.menu || []; tekenToevoegenMenu(); }
      else toonFout('algemeen', 'Het menu kon niet geladen worden.');
    }, function () { toonFout('algemeen', 'Het menu kon niet geladen worden (geen verbinding).'); });
  }

  function verstuurToevoegen(ev) {
    ev.preventDefault();
    if (bezig) return;
    wisAlleFouten();
    var aantalGekozen = totaalAantal();
    if (aantalGekozen < 1) { toonFout('pizzas', 'Kies minstens 1 pizza.'); return; }
    if (aantalGekozen > maxPerBestelling()) { toonFout('pizzas', 'Maximaal ' + maxPerBestelling() + ' pizza’s per bestelling.'); return; }
    var verzoek = {
      actie: 'keukenToevoegen', naam: el('t-naam').value, email: el('t-email').value, telefoon: el('t-telefoon').value,
      kwartier: gekozenKwartier, pizzas: JSON.parse(JSON.stringify(aantallen)), dieetwens: el('t-dieetwens').value
    };
    if (config && config.extras) verzoek.extras = ExtraKeuze.naarVerzoek(keuzes, aantallen);
    bezig = true; el('t-knop').disabled = true;
    var nr = ++seq;
    stuur(verzoek).then(function (a) {
      bezig = false; el('t-knop').disabled = false;
      if (nr !== seq && a && a.ok) { ververs(); }
      if (neemOver(a)) {
        toevoegenOpen = false; leegToevoegen(); teken();
        melding('Bestelling toegevoegd.', 'info');
        return;
      }
      if (a && a.code === 'SESSIE') return;
      if (a && a.code === 'ONGELDIG') {
        var fouten = a.fouten || {}, overig = '';
        Object.keys(fouten).forEach(function (v) {
          if (['pizzas', 'naam', 'email', 'telefoon', 'kwartier', 'dieetwens'].indexOf(v) !== -1) toonFout(v, fouten[v]); else overig = fouten[v];
        });
        if (overig) toonFout('algemeen', overig);
        return;
      }
      if (a && a.code === 'VOL') {
        gekozenKwartier = '';
        toonFout('kwartier', 'Dat kwartier zit vol (harde grens). Kies een ander kwartier.');
        ververs();
        return;
      }
      toonFout('algemeen', foutTekst(a));
    }, function () {
      bezig = false; el('t-knop').disabled = false;
      toonFout('algemeen', 'Geen verbinding. De bestelling is niet toegevoegd.');
    });
  }

  /* ---------- opstarten ---------- */

  // Laden mislukt om een andere reden dan de sessie: sessie houden en opnieuw laten proberen.
  function laadFout(tekst, kandidaat) {
    toon('inlog-scherm', false); toon('app', false); toon('laad-scherm', true);
    el('laad-tekst').textContent = tekst;
    el('laad-knop').hidden = false;
    el('laad-knop').onclick = function () { el('laad-knop').hidden = true; el('laad-tekst').textContent = 'Laden…'; probeerSessie(kandidaat, false); };
  }

  function probeerSessie(kandidaat, naInloggen) {
    sessieSleutel = kandidaat;
    stuur({ actie: 'keukenOverzicht' }).then(function (a) {
      if (a && a.ok && a.kwartieren) {
        sessie('zet', sessieSleutel);
        toon('laad-scherm', false);
        toon('inlog-scherm', false); toon('app', true);
        eersteKeer = true;
        neemOver(a);
        haalDash();
        toonScherm();
        if (timer) clearInterval(timer);
        timer = setInterval(ververs, VERVERS_MS);
        return;
      }
      if (sessieFout(a)) return;
      if (naInloggen) sessie('zet', sessieSleutel); // ingelogd, maar het overzicht laden mislukt: sessie bewaren voor "Opnieuw proberen"
      laadFout(foutTekst(a), kandidaat);
    }, function () {
      if (naInloggen) sessie('zet', sessieSleutel);
      laadFout('Geen verbinding.', kandidaat);
    });
  }

  /* ---------- hamburgermenu en schermen ---------- */

  function uitloggen() {
    inloggenUitgelogd();
    naarInlogScherm('Je bent uitgelogd.', true);
  }

  function schermUitHash() {
    var h = String(location.hash || '').replace(/^#/, '');
    for (var i = 0; i < SCHERMEN.length; i++) if (SCHERMEN[i][0] === h) return h;
    return 'avond';
  }

  function sluitMenu() {
    menuOpen = false;
    toon('kk-menu', false); toon('kk-menu-doek', false);
    el('knop-menu').setAttribute('aria-expanded', 'false');
  }
  function tekenMenuPaneel() {
    var nav = el('kk-menu');
    leeg(nav);
    var ul = maakEl('ul', 'kk-menu-lijst-nav');
    SCHERMEN.forEach(function (x) {
      var li = maakEl('li');
      var a = maakEl('a', 'kk-menu-item' + (x[0] === scherm ? ' kk-huidig' : ''), x[1]);
      a.href = '#' + x[0];
      if (x[0] === scherm) a.setAttribute('aria-current', 'page');
      a.addEventListener('click', function () { sluitMenu(); });
      li.appendChild(a);
      ul.appendChild(li);
    });
    var lu = maakEl('li');
    var uit = maakEl('button', 'kk-menu-item kk-menu-uit', 'Uitloggen');
    uit.type = 'button';
    uit.addEventListener('click', function () { sluitMenu(); uitloggen(); });
    lu.appendChild(uit); ul.appendChild(lu);
    nav.appendChild(ul);
  }
  function zetMenu(open) {
    menuOpen = open;
    if (open) tekenMenuPaneel();
    toon('kk-menu', open); toon('kk-menu-doek', open);
    el('knop-menu').setAttribute('aria-expanded', String(open));
    if (open) { var eerste = el('kk-menu').querySelector('a'); if (eerste) eerste.focus(); }
  }

  var vorigScherm = '';
  function toonScherm() {
    if (!sessieSleutel || el('app').hidden) return;
    scherm = schermUitHash();
    var naam = '';
    SCHERMEN.forEach(function (x) { if (x[0] === scherm) naam = x[1]; });
    el('kk-schermnaam').textContent = scherm === 'avond' ? '' : naam;
    toon('scherm-avond', scherm === 'avond');
    toon('scherm-beheer', scherm !== 'avond');
    sluitMenu();
    if (scherm !== vorigScherm) {
      if (scherm === 'menu') Beheer.tekenMenu(el('scherm-beheer'));
      else if (scherm === 'instellingen') Beheer.tekenInstellingen(el('scherm-beheer'));
      else Beheer.wis(el('scherm-beheer'));
      window.scrollTo(0, 0);
    }
    vorigScherm = scherm;
    if (overzicht) teken();
    if (scherm === 'avond') { ververs(); haalDash(); }  // wijzigingen in Menu of Instellingen direct zichtbaar
  }

  Beheer.init({ stuur: stuur, sessieFout: sessieFout });
  Extras.init({ stuur: stuur, actie: actie, sessieFout: sessieFout, melding: melding, foutTekst: foutTekst, herteken: teken, overzicht: function () { return overzicht; } });
  var negeerHash = false;
  window.addEventListener('hashchange', function () {
    if (negeerHash) { negeerHash = false; return; }
    var doel = schermUitHash();
    // niet-opgeslagen menuwijzigingen: terug naar het Menu en eerst vragen
    if (vorigScherm === 'menu' && doel !== 'menu' && Beheer.vuil()) {
      negeerHash = true; location.hash = '#menu'; sluitMenu();
      Beheer.waarschuw(function () { location.hash = '#' + doel; });
      return;
    }
    vorigScherm = ''; toonScherm();
  });
  el('knop-menu').addEventListener('click', function () { zetMenu(!menuOpen); });
  el('kk-menu-doek').addEventListener('click', function () { zetMenu(false); el('knop-menu').focus(); });
  document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && menuOpen) { zetMenu(false); el('knop-menu').focus(); } });
  el('knop-tikkie').addEventListener('click', function () { location.hash = '#instellingen'; });
  el('knop-naar-instellingen').addEventListener('click', function () { location.hash = '#instellingen'; });
  el('knop-cijfers').addEventListener('click', function () { cijfersOpen = !cijfersOpen; tekenCijfers(); });

  // betaalherinnering
  el('knop-herinner').addEventListener('click', function () { herinnerVraag = true; teken(); });
  el('herinner-nee').addEventListener('click', function () { herinnerVraag = false; teken(); });
  el('herinner-ja').addEventListener('click', function () {
    herinnerVraag = false;
    if (bezig) return;
    bezig = true; teken();
    stuur({ actie: 'keukenHerinner' }).then(function (a) {
      bezig = false;
      if (sessieFout(a)) return;
      if (a && a.ok) {
        var n = a.verstuurd || 0, mis = a.mislukt || 0;
        var tekst = n === 0
          ? 'Geen herinneringen verstuurd: wie nog moet betalen kreeg de afgelopen 12 uur al een herinnering of heeft geen e-mailadres.'
          : 'Betaalherinnering verstuurd naar ' + n + (n === 1 ? ' bestelling.' : ' bestellingen.');
        if (mis) tekst += ' Bij ' + mis + ' lukte het versturen niet.';
        melding(tekst, mis ? 'waarschuwing' : 'info');

      } else melding(foutTekst(a), 'fout');
      teken();
    }, function () {
      bezig = false;
      melding('Geen verbinding. Er is niets verstuurd; probeer het opnieuw.', 'fout');
      teken();
    });
  });

  el('knop-onbetaald').addEventListener('click', function () { onbetaaldOpen = !onbetaaldOpen; teken(); });
  el('knop-toevoegen').addEventListener('click', function () {
    if (toevoegenOpen) { toevoegenOpen = false; teken(); } else openToevoegen();
  });
  el('t-annuleer').addEventListener('click', function () { toevoegenOpen = false; teken(); });
  el('knop-bedankt').addEventListener('click', function () { bedanktVraag = true; teken(); window.scrollTo(0, 0); });
  el('bedankt-nee').addEventListener('click', function () { bedanktVraag = false; teken(); });
  el('bedankt-ja').addEventListener('click', function () {
    bedanktVraag = false;
    actie({ actie: 'keukenBedankt' }, function (a) {
      var n = a.verstuurd || 0;
      melding(n === 0 ? 'Geen bedankmails verstuurd: er is niemand om te bedanken (opgehaald, met e-mailadres).' : 'Bedankmail verstuurd naar ' + n + (n === 1 ? ' bestelling.' : ' bestellingen.'), 'info');
    });
  });
  el('toevoegen-formulier').addEventListener('submit', verstuurToevoegen);
  ['t-naam', 't-email', 't-telefoon', 't-dieetwens'].forEach(function (id) {
    el(id).addEventListener('input', function () { wisFout(id.slice(2)); });
  });

  var opgeslagen = sessie('lees');
  if (!API_URL) {
    toon('inlog-scherm', false); toon('app', false); toon('laad-scherm', true);
    el('laad-tekst').textContent = 'Nog niet gekoppeld.';
    el('laad-knop').hidden = true;
  } else if (opgeslagen) { toon('laad-scherm', true); probeerSessie(opgeslagen, false); }
  else naarInlogScherm('');
})();
