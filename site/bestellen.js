// Bestelpagina: haalt de config op, toont menu en formulier, verstuurt de bestelling. Geen localStorage.
// Het formulier wordt ook gebruikt door eigen.js (bestelling wijzigen via de persoonlijke link) via window.Bestel.
(function () {
  var config = null;
  var aantallen = {}; // { pizzaId: aantal }
  var keuzes = {};    // extra's per losse pizza, zie extrakeuze.js
  var gekozenKwartier = '';
  var verstuurt = false;
  var tevol = {};     // { kwartier: aantal } waarvoor de server 'vol' zei
  var modus = 'nieuw'; // 'nieuw' of 'wijzig' (persoonlijke link)
  var wijzigOpties = null; // { origineel:{aantal,kwartier}, verstuur(data)->Promise, klaar(antwoord), terug() }

  function el(id) { return document.getElementById(id); }
  function toon(id, waar) { el(id).hidden = !waar; }

  function zetTekst(id, tekst) { el(id).textContent = tekst; }

  function maakEl(naam, klasse, tekst) {
    var e = document.createElement(naam);
    if (klasse) e.className = klasse;
    if (tekst !== undefined) e.textContent = tekst;
    return e;
  }

  // '2027-01-23' -> 'zaterdag 23 januari'
  function datumVoluit(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
    if (!m) return String(iso || '');
    var d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0));
    return new Intl.DateTimeFormat('nl-NL', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(d);
  }

  function tweeCijfers(n) { return ('0' + n).slice(-2); }

  // eerste kwartier t/m einde van het laatste kwartier, uit de labels '17:15–17:30'
  function afhaalVenster(kwartieren) {
    if (!kwartieren.length) return '';
    var van = kwartieren[0].label.split('–')[0];
    var delen = kwartieren[kwartieren.length - 1].label.split('–');
    var tot = delen.length > 1 ? delen[1] : delen[0];
    return van + ' en ' + tot + ' uur';
  }

  function totaalAantal() {
    var n = 0;
    Object.keys(aantallen).forEach(function (id) { n += aantallen[id]; });
    return n;
  }

  function totaalCenten() {
    var c = 0;
    config.menu.forEach(function (p) { c += (aantallen[p.id] || 0) * p.prijsCenten; });
    return c + ExtraKeuze.centen(keuzes, aantallen, config.extras);
  }

  function bestelbaar(p) { return typeof p.prijsCenten === 'number' && isFinite(p.prijsCenten); }

  // Het maximum is een stopknop van de organisator; de bezoeker krijgt nooit een aantal te zien, alleen 'op' (uitverkocht).
  function uitverkocht() { return config.uitverkocht === true; }

  // Hoeveel pizza's mag deze bestelling hoogstens bevatten: alleen de rem per bestelling; de server bewaakt de rest.
  function limiet() { return config.editie.maxPerBestelling; }

  // Een nieuw script geeft een status per kwartier (of het past beslist de server bij bestellen), een ouder script het aantal vrije plekken.
  function kwartierPast(k, nodig) {
    var past = k.status ? k.status !== 'vol' && !(tevol[k.kwartier] && nodig >= tevol[k.kwartier]) : k.vrij >= nodig;
    if (past) return true;
    return modus === 'wijzig' && !!wijzigOpties && !!wijzigOpties.origineel && k.kwartier === wijzigOpties.origineel.kwartier && nodig <= wijzigOpties.origineel.aantal;
  }

  function toonUitverkocht() {
    var u = el('uitverkocht');
    u.textContent = 'Helaas, de pizza\'s zijn op.';
    u.hidden = false;
    toon('bestel', false);
  }

  /* ---------- weergave ---------- */

  // legenda onder de kaart (ook op de persoonlijke pagina)
  function zetLegenda(id, pizzas) {
    var vak = el(id);
    if (!vak || !window.Iconen) return;
    vak.textContent = '';
    var l = Iconen.legenda(pizzas);
    if (l) vak.appendChild(l);
  }

  function tekenMenu() {
    var lijst = el('menu');
    lijst.textContent = '';
    config.menu.forEach(function (p) {
      var li = maakEl('li', 'rij' + (p.uitgelicht ? ' uitgelicht' : '') + (bestelbaar(p) ? '' : ' onbestelbaar'));
      var tekst = maakEl('div', 'rij-tekst');
      var naamRegel = maakEl('div', 'rij-naam', p.naam);
      var iconen = window.Iconen && Iconen.rij(p);
      if (iconen) naamRegel.appendChild(iconen);
      var foto = { sleutel: 'pizza-' + p.id, naam: p.naam, omschrijving: p.omschrijving, versie: p.foto };
      var fotoKnop = window.Fotos && Fotos.knop(foto);
      if (fotoKnop) naamRegel.appendChild(fotoKnop);
      if (window.Fotos) Fotos.hover(tekst, foto);
      tekst.appendChild(naamRegel);
      if (p.omschrijving) tekst.appendChild(maakEl('div', 'rij-omschrijving', p.omschrijving));
      if (p.allergenenOnzeker === true) tekst.appendChild(maakEl('div', 'rij-allergenen', 'Allergenen: vraag het ons'));
      else if (p.allergenen && p.allergenen.length) tekst.appendChild(maakEl('div', 'rij-allergenen', 'Bevat: ' + p.allergenen.join(', ')));
      li.appendChild(tekst);
      li.appendChild(maakEl('div', 'rij-prijs', bestelbaar(p) ? centenNaarTekst(p.prijsCenten) : '–'));

      var teller = maakEl('div', 'rij-teller');
      var min = maakEl('button', 'teller-knop', '−');
      min.type = 'button';
      min.setAttribute('aria-label', 'Eén ' + p.naam + ' minder');
      var aantal = maakEl('span', 'teller-aantal', '0');
      aantal.id = 'aantal-' + p.id;
      aantal.setAttribute('role', 'status');
      aantal.setAttribute('aria-label', 'Aantal ' + p.naam);
      var plus = maakEl('button', 'teller-knop', '+');
      plus.type = 'button';
      plus.id = 'plus-' + p.id;
      plus.setAttribute('aria-label', 'Eén ' + p.naam + ' meer');
      min.id = 'min-' + p.id;
      if (!bestelbaar(p)) { min.disabled = true; plus.disabled = true; }
      min.addEventListener('click', function () { wijzig(p.id, -1); });
      plus.addEventListener('click', function () { wijzig(p.id, 1); });
      teller.appendChild(min); teller.appendChild(aantal); teller.appendChild(plus);
      li.appendChild(teller);
      var extraVak = maakEl('div', 'rij-extras');
      extraVak.id = 'extras-' + p.id;
      extraVak.hidden = true;
      li.appendChild(extraVak);
      lijst.appendChild(li);
    });
    zetLegenda('menu-legenda', config.menu.concat((config.extras || []).map(function (x) { return { dieren: x.dier ? [x.dier] : [] }; })));
    ververs();
  }

  function wijzig(id, delta) {
    var nu = aantallen[id] || 0;
    var nieuw = nu + delta;
    if (nieuw < 0) return;
    if (delta > 0 && totaalAantal() >= limiet()) {
      if (limiet() < config.editie.maxPerBestelling) {
        toonFout('pizzas', 'Meer pizza\'s kunnen we helaas niet meer bakken.');
      } else {
        toonFout('pizzas', 'Je kunt maximaal ' + config.editie.maxPerBestelling + ' pizza\'s per bestelling bestellen.');
      }
      return;
    }
    wisFout('pizzas');
    if (nieuw === 0) delete aantallen[id]; else aantallen[id] = nieuw;
    ververs();
    // de korte ovenvideo pas ophalen als iemand echt gaat bestellen
    if (delta > 0 && modus === 'nieuw' && window.Oven) window.Oven.bereid();
  }

  function ververs() {
    var totaal = totaalAantal();
    var max = limiet();
    config.menu.forEach(function (p) {
      zetTekst('aantal-' + p.id, String(aantallen[p.id] || 0));
      el('min-' + p.id).disabled = !bestelbaar(p) || !(aantallen[p.id] > 0);
      el('plus-' + p.id).disabled = !bestelbaar(p) || totaal >= max;
      ExtraKeuze.teken(el('extras-' + p.id), {
        pizza: p, aantal: aantallen[p.id] || 0, keuzes: keuzes, extras: config.extras, voorvoegsel: 'x',
        onWissel: function () { wisFout('pizzas'); zetTekst('totaal', centenNaarTekst(totaalCenten())); }
      });
    });
    zetTekst('totaal', centenNaarTekst(totaalCenten()));
    tekenKwartieren();
  }

  function tekenKwartieren() {
    var rij = el('kwartieren');
    var nodig = Math.max(1, totaalAantal());
    var kiesbaar = false;
    rij.textContent = '';
    config.kwartieren.forEach(function (k) {
      var past = kwartierPast(k, nodig);
      if (past) kiesbaar = true;
      if (gekozenKwartier === k.kwartier && !past) gekozenKwartier = '';
      var label = maakEl('label', 'kwartier-keuze');
      var invoer = document.createElement('input');
      invoer.type = 'radio'; invoer.name = 'kwartier'; invoer.value = k.kwartier;
      invoer.disabled = !past; invoer.checked = gekozenKwartier === k.kwartier;
      invoer.addEventListener('change', function () { gekozenKwartier = k.kwartier; wisFout('kwartier'); });
      var tekst = maakEl('span', '', k.label.replace('–', ' – '));
      if (!past) tekst.title = 'Te vol voor ' + nodig + (nodig === 1 ? ' pizza' : ' pizza\'s');
      else if (k.drukte === 'rustig' || k.drukte === 'druk') tekst.appendChild(maakEl('small', 'kwartier-drukte ' + k.drukte, k.drukte));
      label.appendChild(invoer); label.appendChild(tekst);
      rij.appendChild(label);
    });
    var hint = el('kwartier-hint');
    if (!kiesbaar) {
      hint.textContent = totaalAantal() > 1 ? 'Er is geen kwartier meer met plek voor zoveel pizza\'s. Probeer minder pizza\'s te bestellen.' : 'Helaas, alle kwartieren zijn vol.';
      hint.hidden = false;
    } else if (config.kwartieren.some(function (k) { return !kwartierPast(k, nodig); })) {
      hint.textContent = 'Doorgestreepte kwartieren hebben geen plek meer voor jouw bestelling.';
      hint.hidden = false;
    } else {
      hint.hidden = true;
    }
  }

  function toonFout(veld, tekst) {
    var p = el('fout-' + veld);
    if (!p) return;
    p.textContent = tekst; p.hidden = false;
    var invoer = el(veld);
    if (invoer && invoer.setAttribute) invoer.setAttribute('aria-invalid', 'true');
  }
  function wisFout(veld) {
    var p = el('fout-' + veld);
    if (p) { p.hidden = true; p.textContent = ''; }
    var invoer = el(veld);
    if (invoer && invoer.removeAttribute) invoer.removeAttribute('aria-invalid');
  }
  function wisAlleFouten() {
    ['pizzas', 'dieetwens', 'naam', 'email', 'telefoon', 'kwartier', 'algemeen'].forEach(wisFout);
    toon('melding-vol', false);
  }

  function toonFouten(fouten) {
    var eerste = null;
    ['pizzas', 'naam', 'email', 'telefoon', 'kwartier', 'dieetwens'].forEach(function (veld) {
      if (fouten[veld]) {
        toonFout(veld, fouten[veld]);
        if (!eerste) eerste = veld;
      }
    });
    var overig = Object.keys(fouten).filter(function (v) { return ['pizzas', 'naam', 'email', 'telefoon', 'kwartier', 'dieetwens'].indexOf(v) === -1; });
    if (overig.length) toonFout('algemeen', fouten[overig[0]]);
    if (eerste) {
      var doel = el(eerste) || el('kwartieren');
      var boven = (eerste === 'kwartier' || eerste === 'pizzas' ? el('fout-' + eerste) : doel);
      if (boven.scrollIntoView) boven.scrollIntoView({ block: 'center' });
      if (eerste !== 'kwartier' && eerste !== 'pizzas' && doel.focus) doel.focus({ preventScroll: true });
    }
  }

  function toonStatus(tekst) {
    var s = el('status');
    s.textContent = tekst; s.hidden = !tekst;
  }
  function toonContactFout(tekst, contact) {
    var p = el('status-fout');
    p.textContent = '';
    p.appendChild(document.createTextNode(tekst));
    if (contact) {
      p.appendChild(document.createTextNode(' Mail naar '));
      var a = document.createElement('a');
      a.href = 'mailto:' + encodeURIComponent(contact); a.textContent = contact; a.style.color = 'inherit';
      p.appendChild(a);
      p.appendChild(document.createTextNode('.'));
    }
    p.hidden = false;
  }

  /* ---------- opstarten ---------- */

  function vulFeiten(c) {
    var e = c.editie;
    zetTekst('feit-wanneer', datumVoluit(e.datum));
    zetTekst('feit-afhalen', afhaalVenster(c.kwartieren || []));
    zetTekst('feit-waar', e.adres || '');
    toon('feiten', true);
    if (e.titel) document.title = e.titel + ' – Pizza Westvaartpark';
  }

  function toonConfig(c) {
    config = c;
    config.menu = c.menu || [];
    config.kwartieren = c.kwartieren || [];
    vulFeiten(config);
    toonStatus('');
    if (!c.editie.open) {
      toonStatus('Bestellen is gesloten.');
      toon('bestel', false);
      return;
    }
    if (uitverkocht() && modus !== 'wijzig') { toonUitverkocht(); return; }
    toon('bestel', true);
    tekenMenu();
  }

  function laad() {
    if (/(^|[?&])(bestelling|afmelden)=/.test(window.location.search)) return; // eigen.js neemt het over
    if (!API_URL) {
      toonStatus('Binnenkort kun je hier pizza\'s bestellen.');
      return;
    }
    Api.haalConfig().then(function (c) {
      if (!c || !c.ok) {
        toonStatus('');
        toonContactFout('Er ging iets mis bij het laden van de pagina.', c && c.contact);
        return;
      }
      if (!c.editie) {
        toonStatus('Er is nu geen pizza-avond gepland.');
        return;
      }
      toonConfig(c);
    }).catch(function () {
      toonStatus('');
      toonContactFout('De pagina kon niet geladen worden. Controleer je verbinding en probeer het opnieuw.');
    });
  }

  /* ---------- bestellen ---------- */

  function verzoek() {
    var v = {
      actie: 'bestellen',
      naam: el('naam').value, email: el('email').value, telefoon: el('telefoon').value,
      kwartier: gekozenKwartier, pizzas: JSON.parse(JSON.stringify(aantallen)), dieetwens: el('dieetwens').value
    };
    if (config.extras) v.extras = ExtraKeuze.naarVerzoek(keuzes, aantallen);
    if (el('interesse').checked) v.interesse = true;
    return v;
  }

  function knopTekst() { return modus === 'wijzig' ? 'Wijziging opslaan' : 'Bestellen'; }

  function zetVerstuurt(waar) {
    verstuurt = waar;
    var knop = el('bestelknop');
    knop.disabled = waar;
    knop.textContent = waar ? 'Even geduld…' : knopTekst();
  }

  function toonBedankt(a) {
    zetTekst('bedankt-nummer', a.nummer);
    zetTekst('bedankt-kwartier', a.kwartierLabel.replace('–', ' – ') + ' uur');
    zetTekst('bedankt-adres', a.adres || '');
    zetTekst('bedankt-totaal', a.totaalTekst);
    var link = el('tikkie');
    link.textContent = 'Betaal ' + a.totaalTekst + ' met Tikkie';
    if (typeof a.tikkieUrl === 'string' && /^https:\/\//.test(a.tikkieUrl)) { link.href = a.tikkieUrl; link.hidden = false; } else { link.hidden = true; }
    zetTekst('tikkie-uitleg', link.hidden ? 'Betaallink volgt per e-mail.' : 'Zet je naam of ' + a.nummer + ' erbij.');
    toon('bestel', false);
    toon('bedankt', true);
    if (window.Oven) window.Oven.kaart(el('bedankt-video'));
    var b = el('bedankt');
    b.focus({ preventScroll: true });
    b.scrollIntoView({ block: 'start' });
  }

  function verwerk(a) {
    if (a && a.ok) { if (modus === 'wijzig') wijzigOpties.klaar(a); else toonBedankt(a); return; }
    var code = a && a.code;
    if (code === 'ONGELDIG') { toonFouten(a.fouten || {}); return; }
    if (code === 'GESLOTEN') {
      if (modus === 'wijzig') { toonFout('algemeen', 'Bestellen is gesloten; wijzigen kan niet meer. Mail ons als er iets is.'); return; }
      toon('bestel', false);
      toonStatus('Bestellen is gesloten.');
      window.scrollTo(0, 0);
      return;
    }
    if (code === 'UITVERKOCHT') {
      config.uitverkocht = a.uitverkocht === true;
      if (config.uitverkocht && modus === 'nieuw') { toonUitverkocht(); window.scrollTo(0, 0); return; }
      var m = el('melding-vol');
      m.textContent = config.uitverkocht ? 'Helaas, de pizza\'s zijn op.' : 'Er zijn niet genoeg pizza\'s meer voor deze bestelling. Kies er minder.';
      m.hidden = false;
      tekenMenu(); // houdt de gekozen aantallen; 'plus' wordt begrensd door de nieuwe grens
      m.scrollIntoView({ block: 'center' });
      return;
    }
    if (code === 'BETAALD') {
      toonFout('algemeen', 'Je hebt al betaald. Mail ons als je iets wilt veranderen, dan regelen we het terugbetalen.');
      return;
    }
    if (code === 'ONBEKEND') {
      toonFout('algemeen', 'Deze link klopt niet (meer). Kijk in je bevestigingsmail of mail ons.');
      return;
    }
    if (code === 'VOL') {
      if (a.kwartieren) config.kwartieren = a.kwartieren;
      if (gekozenKwartier) tevol[gekozenKwartier] = totaalAantal();
      gekozenKwartier = '';
      var melding = el('melding-vol');
      melding.textContent = a.melding || 'In dat kwartier is niet genoeg plek meer. Kies een ander kwartier of minder pizza\'s.';
      melding.hidden = false;
      tekenKwartieren();
      melding.scrollIntoView({ block: 'center' });
      return;
    }
    if (code === 'DRUK') {
      toonFout('algemeen', 'Het is even erg druk. Probeer het over een paar minuten opnieuw.');
      return;
    }
    if (code === 'DUBBEL') {
      toonFout('algemeen', 'Je hebt al twee bestellingen geplaatst. Wil je iets wijzigen? Mail naar ' + ((a && a.contact) || 'ons') + '.');
      return;
    }
    toonFout('algemeen', 'Er ging iets mis, je bestelling is niet verstuurd.' + (a && a.contact ? ' Mail naar ' + a.contact + '.' : ''));
  }

  function verstuur(ev) {
    ev.preventDefault();
    if (verstuurt) return;
    wisAlleFouten();
    zetVerstuurt(true);
    var belofte = modus === 'wijzig' ? wijzigOpties.verstuur({ pizzas: JSON.parse(JSON.stringify(aantallen)), extras: config.extras ? ExtraKeuze.naarVerzoek(keuzes, aantallen) : undefined, kwartier: gekozenKwartier, dieetwens: el('dieetwens').value }) : Api.stuur(verzoek());
    // wachtscherm met de ovenvideo: alleen bij een nieuwe bestelling; een fout haalt het meteen weg
    var oven = modus === 'nieuw' && window.Oven ? window.Oven : null;
    if (oven) oven.toon();
    function verwerkVeilig(a) {
      try { verwerk(a); } catch (e) {
        if (a && a.ok && a.nummer) {
          toonFout('algemeen', 'Je bestelling is ontvangen als ' + a.nummer + ', maar het scherm kon niet getoond worden. Je krijgt een bevestiging per e-mail.');
        } else {
          toonFout('algemeen', 'Er ging iets mis bij het tonen van het antwoord. Probeer het opnieuw.');
        }
      }
      zetVerstuurt(false);
    }
    belofte.then(function (a) {
      if (!oven) { verwerkVeilig(a); return; }
      if (a && a.ok) { oven.na(function () { verwerkVeilig(a); }); return; }
      oven.sluit();
      verwerkVeilig(a);
    }, function () {
      if (oven) oven.sluit();
      toonFout('algemeen', modus === 'wijzig' ? 'We weten niet zeker of je wijziging is aangekomen. Open je persoonlijke link opnieuw om te zien hoe je bestelling er nu uitziet.' : 'We weten niet zeker of je bestelling is aangekomen. Kijk in je mail of je een bevestiging hebt gekregen voordat je opnieuw bestelt.');
      zetVerstuurt(false);
    });
  }

  // Voor eigen.js: het formulier voorinvullen en gebruiken om een bestaande bestelling te wijzigen.
  function startWijzigen(c, begin, opties) {
    modus = 'wijzig';
    wijzigOpties = opties;
    config = c;
    config.menu = c.menu || [];
    config.kwartieren = c.kwartieren || [];
    aantallen = {};
    var ids = {};
    config.menu.forEach(function (p) { ids[p.id] = true; });
    var kwijt = false;
    Object.keys(begin.pizzas).forEach(function (id) { if (ids[id]) aantallen[id] = begin.pizzas[id]; else kwijt = true; });
    gekozenKwartier = begin.kwartier;
    keuzes = ExtraKeuze.uitBestelling(begin.extras, aantallen);
    el('dieetwens').value = begin.dieetwens || '';
    wisAlleFouten();
    Array.prototype.forEach.call(document.querySelectorAll('.alleen-nieuw'), function (n) { n.hidden = true; });
    zetTekst('gegevens-kop', 'Wijzig je bestelling');
    toon('wijzig-terug', true);
    zetVerstuurt(false);
    var m = el('melding-vol');
    if (kwijt) { m.textContent = 'Niet alle pizza\'s uit je bestelling staan nog op het menu. Kies opnieuw.'; m.hidden = false; }
    toon('bestel', true);
    tekenMenu();
    el('bestel').scrollIntoView({ block: 'start' });
  }
  function stopWijzigen() {
    modus = 'nieuw'; wijzigOpties = null;
    toon('bestel', false);
    Array.prototype.forEach.call(document.querySelectorAll('.alleen-nieuw'), function (n) { n.hidden = false; });
    toon('wijzig-terug', false);
  }
  el('wijzig-terug').addEventListener('click', function () { if (wijzigOpties) wijzigOpties.terug(); });
  window.Bestel = {
    el: el, toon: toon, zetTekst: zetTekst, maakEl: maakEl, toonStatus: toonStatus, toonContactFout: toonContactFout,
    vulFeiten: vulFeiten, zetLegenda: zetLegenda, startWijzigen: startWijzigen, stopWijzigen: stopWijzigen
  };

  el('formulier').addEventListener('submit', verstuur);
  ['naam', 'email', 'telefoon', 'dieetwens'].forEach(function (v) { el(v).addEventListener('input', function () { wisFout(v); }); });
  laad();
})();
