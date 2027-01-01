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
  var huidig = '';    // de pizza op het grote scherm
  var laatste = '';   // de pizza die in het overzicht het laatst is toegevoegd: die kun je daar meteen aftoppen
  var proef = {};     // { pizzaId: [extraId, ...] } aangetikt voordat de pizza besteld is
  var wijzigOpties = null; // { origineel:{aantal,kwartier}, verstuur(data)->Promise, klaar(antwoord), terug() }

  function el(id) { return document.getElementById(id); }
  function toon(id, waar) {
    el(id).hidden = !waar;
    if (id === 'bestel' && document.body.classList) document.body.classList[waar ? 'add' : 'remove']('vk-open');
    if (waar && (id === 'eigen' || id === 'afgemeld')) scherm(id, { wissel: true });
    if (waar && id === 'bedankt') scherm(id);
  }
  // de schermen staan in scherm.js; zonder dat bestand (tests) gebeurt er niets
  function scherm(naam, opties) { if (window.Scherm) window.Scherm.toon(naam, opties); }
  function plaatsPizza() { if (window.Scherm) window.Scherm.meet(); }

  function zetTekst(id, tekst) { el(id).textContent = tekst; }

  function maakEl(naam, klasse, tekst) {
    var e = document.createElement(naam);
    if (klasse) e.className = klasse;
    if (tekst !== undefined) e.textContent = tekst;
    return e;
  }

  // '2027-01-23' -> 'za 23 januari'
  function datumVoluit(iso, kort) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
    if (!m) return String(iso || '');
    var d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0));
    return new Intl.DateTimeFormat('nl-NL', { weekday: kort === false ? 'long' : 'short', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(d);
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
    scherm('avond', { wissel: true });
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

  function meervoud(n) { return n + (n === 1 ? ' pizza' : ' pizza\'s'); }
  function pizzaVan(id) { return config.menu.filter(function (p) { return p.id === id; })[0] || null; }
  function extraVan(id) { return (config.extras || []).filter(function (x) { return x.id === id; })[0] || null; }

  // De foto in een rondje: eerst een eigen foto uit de keuken, dan de vrijstaande plank, dan de foto van de website, anders een lege plank.
  function maakBeeld(p) {
    var vak = maakEl('span', 'vk-beeld');
    var sleutel = 'pizza-' + p.id, eigenFoto = p.foto && p.foto !== 'geen';
    var plank = !p.foto && typeof PLANKEN !== 'undefined' && PLANKEN[p.id];
    if (!plank && !eigenFoto && !(window.Fotos && window.Fotos.heeft(sleutel, p.foto))) {
      vak.className += ' vk-leeg';
      vak.appendChild(maakEl('span', '', 'Foto volgt'));
      return vak;
    }
    if (!plank) vak.className += ' vk-rond';
    var img = document.createElement('img');
    img.alt = ''; img.width = 840; img.height = 840; img.draggable = false;
    vak.appendChild(img);
    if (plank) img.src = 'afbeeldingen/plank-' + p.id + '.webp';
    else window.Fotos.zetFoto(img, maakEl('p'), sleutel, p.foto); // het tekstje bij laden tonen we hier niet
    return vak;
  }

  function maakKnop(klasse, tekst, label, doe) {
    var k = maakEl('button', klasse, tekst);
    k.type = 'button';
    if (label) k.setAttribute('aria-label', label);
    k.addEventListener('click', doe);
    return k;
  }

  // het overzicht met alle pizza's, en de balk onderaan
  function tekenMenu() {
    var lijst = el('menu');
    lijst.textContent = '';
    config.menu.forEach(function (p) {
      var li = maakEl('li', bestelbaar(p) ? '' : 'onbestelbaar');
      var tegel = maakKnop('vk-tegel', undefined, '', function () { openPizza(p.id, true); });
      tegel.id = 'tegel-' + p.id;
      tegel.appendChild(maakBeeld(p));
      tegel.appendChild(maakEl('b', '', p.naam));
      var onder = maakEl('span', 'vk-onderregel', bestelbaar(p) ? centenNaarTekst(p.prijsCenten) : 'Prijs volgt');
      var iconen = window.Iconen && Iconen.rij(p);
      if (iconen) onder.appendChild(iconen);
      tegel.appendChild(onder);
      var met = maakEl('span', 'vk-met'); met.id = 'met-' + p.id; met.hidden = true;
      tegel.appendChild(met);
      li.appendChild(tegel);
      if (bestelbaar(p)) {
        var teller = maakEl('div', 'vk-erbij');
        var min = maakKnop('', '−', 'Eén ' + p.naam + ' minder', function () { wijzig(p.id, -1); });
        min.id = 'min-' + p.id;
        var aantal = maakEl('span', '', '0');
        aantal.id = 'aantal-' + p.id;
        aantal.setAttribute('role', 'status');
        var plus = maakKnop('', '+', p.naam + ' op je bestelling zetten', function () { delete proef[p.id]; laatste = p.id; wijzig(p.id, 1); });
        plus.id = 'plus-' + p.id;
        teller.appendChild(min); teller.appendChild(aantal); teller.appendChild(plus);
        li.appendChild(teller);
      }
      lijst.appendChild(li);
    });
    zetLegenda('menu-legenda', config.menu.concat((config.extras || []).map(function (x) { return { dieren: x.dier ? [x.dier] : [] }; })));
    tekenKaart();
    huidig = pizzaVan(huidig) ? huidig : (config.menu[0] || {}).id || '';
    tekenPizza();
    ververs();
  }

  function kaartKnop(id, naam, onder, doe) {
    var k = maakKnop('', undefined, '', doe);
    k.id = 'kaart-' + id;
    var regel = maakEl('span', '', naam);
    k.appendChild(regel);
    k.appendChild(maakEl('small', '', onder));
    el('kaart').appendChild(k);
    return regel;
  }
  function tekenKaart() {
    el('kaart').textContent = '';
    kaartKnop(':avond', 'De avond', datumVoluit(config.editie.datum), function () { ga('avond'); });
    kaartKnop(':alle', 'Alle pizza\'s', config.menu.length + (config.menu.length === 1 ? ' soort' : ' soorten'), function () { ga('alle'); });
    config.menu.forEach(function (p) {
      var teller = maakEl('i', '', '');
      teller.id = 'kaartaantal-' + p.id;
      teller.hidden = true;
      kaartKnop(p.id, p.naam, bestelbaar(p) ? centenNaarTekst(p.prijsCenten) : '–', function () { openPizza(p.id); }).appendChild(teller);
    });
  }
  function zetKaart(naam) {
    var nu = naam === 'pizza' ? huidig : ':' + naam;
    Array.prototype.forEach.call(el('kaart').children, function (k) {
      var aan = k.id === 'kaart-' + nu;
      k.setAttribute('aria-current', String(aan));
      if (aan && window.Scherm) window.Scherm.balkNaar(k);
    });
  }

  /* ---------- schermen ---------- */

  function plankVan(id) { var t = el('tegel-' + id); return t && t.firstChild; }

  // van scherm wisselen; tussen het overzicht en de grote pizza groeit of krimpt de plank mee
  function ga(naam, opties) {
    if (!window.Scherm) return;
    var o = opties || {}, was = window.Scherm.nu(), van = null;
    if (was === 'pizza' && naam === 'alle') van = el('bord').getBoundingClientRect();
    if (was === 'alle' && naam === 'pizza') van = plankVan(huidig).getBoundingClientRect();
    wisFout('pizzas');
    window.Scherm.toon(naam, { stil: o.stil, stand: naam === 'pizza' ? huidig : '' });
    zetKaart(naam);
    if (naam === 'af') toonGekozenTijd();
    if (van && naam === 'pizza') window.Scherm.groei(el('bord'), van);
    if (van && naam === 'alle') {
      var doel = plankVan(huidig);
      if (doel.scrollIntoView) doel.scrollIntoView({ block: 'nearest' });
      window.Scherm.groei(doel, van);
    }
  }

  function openPizza(id) {
    if (!pizzaVan(id)) return;
    var zelfde = huidig === id;
    huidig = id;
    if (!zelfde) tekenPizza();
    ga('pizza');
  }

  // de grote pizza met de lijntjes
  function tekenPizza() {
    var p = pizzaVan(huidig), podium = el('podium'), bord = el('bord');
    if (!p) return;
    Array.prototype.forEach.call(podium.querySelectorAll('.vk-punt'), function (t) { podium.removeChild(t); });
    // de vorige foto draait weg, de nieuwe draait erin
    var oud = bord.querySelectorAll('.vk-beeld');
    Array.prototype.forEach.call(oud, function (b) { b.classList.add('weg'); setTimeout(function () { if (b.parentNode) b.parentNode.removeChild(b); }, 700); });
    var beeld = maakBeeld(p);
    beeld.classList.add('nieuw');
    bord.appendChild(beeld);
    if (window.requestAnimationFrame) window.requestAnimationFrame(function () { window.requestAnimationFrame(function () { beeld.classList.remove('nieuw'); }); }); else beeld.classList.remove('nieuw');
    var punten = !p.foto && typeof lijntjesVan === 'function' ? lijntjesVan(p.id, p.omschrijving, p.lijntjes) : [];
    punten.forEach(function (punt) {
      var t = maakEl('span', 'vk-punt', punt[0]);
      t.punt = punt;
      t.setAttribute('aria-hidden', 'true'); // dezelfde ingrediënten staan in de omschrijving
      podium.appendChild(t);
    });

    var v = el('verhaal');
    v.textContent = '';
    var naam = maakEl('div', 'vk-naam');
    naam.appendChild(maakEl('h1', '', p.naam));
    var iconen = window.Iconen && Iconen.legenda([p]);
    if (iconen) naam.appendChild(iconen);
    v.appendChild(naam);
    if (p.omschrijving) v.appendChild(maakEl('p', '', (p.categorie === 'Kinderen' ? 'Een kleinere pizza met ' : /tomatensaus/i.test(p.omschrijving) ? '' : 'Pizza bianca met ') + p.omschrijving + '.'));
    var bevat = maakEl('p', 'vk-bevat'); bevat.id = 'pizza-bevat'; v.appendChild(bevat);
    var kies = maakEl('div', 'vk-kies'); kies.id = 'pizza-kies'; v.appendChild(kies);
    tekenKeuze();
    plaatsPizza();
  }

  // Knop voor één extra op één losse pizza (`ids` = de extra's van die pizza). hoeveelste: bij meer dezelfde pizza's zonder prijs, dat past beter.
  function maakChip(x, ids, voorvoegsel, hoeveelste) {
    var aan = ids.indexOf(x.id) !== -1, prijs = ' ' + centenNaarTekst(x.prijsCenten);
    var chip = maakEl('span', 'vk-chip' + (aan ? ' aan' : ''));
    var k = maakKnop('', x.naam.replace(/^Italiaanse p/, 'P') + (hoeveelste ? '' : prijs), hoeveelste ? x.naam + ' op de ' + hoeveelste + 'e,' + prijs : '', function () {
      var plek = ids.indexOf(x.id);
      if (plek === -1) ids.push(x.id); else ids.splice(plek, 1);
      wisFout('pizzas');
      ververs();
      var weer = el(k.id);
      if (weer && weer.focus) weer.focus({ preventScroll: true });
    });
    k.id = voorvoegsel + '-' + x.id;
    k.setAttribute('aria-pressed', String(aan));
    chip.appendChild(k);
    var info = typeof window.extraInfoKnop === 'function' && window.extraInfoKnop(x.id, x.naam, x.foto);
    if (info) chip.appendChild(info);
    return chip;
  }

  // In het overzicht: aftoppen van de pizza die je net met + hebt toegevoegd, en bij elke tegel wat erop komt.
  function tekenAftoppen() {
    config.menu.forEach(function (p) {
      var namen = [];
      (aantallen[p.id] ? ExtraKeuze.pas(keuzes, p.id, aantallen[p.id]) : []).forEach(function (ids) {
        ids.forEach(function (id) { var x = extraVan(id), nm = x && x.naam.replace(/^Italiaanse /, '').toLowerCase(); if (nm && namen.indexOf(nm) === -1) namen.push(nm); });
      });
      zetTekst('met-' + p.id, namen.length ? 'met ' + namen.join(' en ') : '');
      el('met-' + p.id).hidden = !namen.length;
    });
    var vak = el('aftoppen'), p = pizzaVan(laatste), n = p ? aantallen[p.id] || 0 : 0;
    vak.textContent = '';
    vak.hidden = !n || !(config.extras || []).length;
    if (vak.hidden) return;
    var titel = maakEl('p', '', (n > 1 ? n + 'e ' : '') + p.naam + ' aftoppen?');
    titel.id = 'aftoppen-naam';
    vak.appendChild(titel);
    var rij = maakEl('div', 'vk-extra'), ids = ExtraKeuze.pas(keuzes, p.id, n)[n - 1];
    config.extras.forEach(function (x) { rij.appendChild(maakChip(x, ids, 'top', 0)); });
    vak.appendChild(rij);
  }

  // extra's, prijs en teller van de grote pizza; elke losse pizza heeft zijn eigen extra's
  function tekenKeuze() {
    var p = pizzaVan(huidig);
    if (!p) return;
    var n = aantallen[p.id] || 0;
    var lijst = n ? ExtraKeuze.pas(keuzes, p.id, n) : [proef[p.id] || (proef[p.id] = [])];
    var gekozen = [];
    lijst.forEach(function (ids) { ids.forEach(function (id) { var x = extraVan(id); if (x && gekozen.indexOf(x) === -1) gekozen.push(x); }); });

    // allergenen en dieet, met de gekozen extra's erbij
    var alle = (p.allergenen || []).slice(), basis = alle.length, zin;
    gekozen.forEach(function (x) { (x.allergenen || []).forEach(function (a) { if (alle.indexOf(a) === -1) alle.push(a); }); });
    if (p.allergenenOnzeker === true) zin = 'Allergenen: vraag het ons.';
    else zin = alle.length ? 'Bevat' + (alle.length > basis ? ' met je extra' : '') + ': ' + alle.join(', ').toLowerCase() + '.' : '';
    var dieet = dieetMetExtras(p.dieet, gekozen);
    if (dieet !== (p.dieet || '')) zin += dieet === 'vega' ? ' Met je extra niet meer vegan.' : ' Met je extra niet meer vegetarisch.';
    zetTekst('pizza-bevat', zin.trim());

    var vak = el('pizza-kies');
    vak.textContent = '';
    if (!bestelbaar(p)) { vak.appendChild(maakEl('strong', 'vk-prijs', 'Prijs volgt')); return; }
    if ((config.extras || []).length) {
      var extras = maakEl('div', 'vk-extras');
      lijst.forEach(function (ids, i) {
        var rij = maakEl('div', 'vk-extra');
        rij.setAttribute('role', 'group');
        rij.setAttribute('aria-label', 'Extra\'s voor ' + (n > 1 ? 'pizza ' + (i + 1) : p.naam));
        if (n > 1) rij.appendChild(maakEl('span', 'vk-hoeveelste', (i + 1) + 'e'));
        config.extras.forEach(function (x) { rij.appendChild(maakChip(x, ids, 'extra-' + i, n > 1 ? i + 1 : 0)); });
        extras.appendChild(rij);
      });
      vak.appendChild(extras);
    }
    var som = Math.max(1, n) * p.prijsCenten;
    lijst.forEach(function (ids) { ids.forEach(function (id) { var x = extraVan(id); if (x) som += x.prijsCenten; }); });
    var koop = maakEl('div', 'vk-koop');
    var prijs = maakEl('strong', 'vk-prijs', centenNaarTekst(som));
    if (n > 1) prijs.appendChild(maakEl('small', '', 'voor ' + n));
    koop.appendChild(prijs);
    function erbij() {
      if (!n && totaalAantal() < limiet()) { keuzes[p.id] = [proef[p.id] || []]; delete proef[p.id]; }
      wijzig(p.id, 1);
    }
    if (!n) koop.appendChild(maakKnop('vk-geel', 'Deze wil ik', '', erbij));
    else {
      var teller = maakEl('div', 'vk-teller');
      teller.appendChild(maakKnop('', '−', 'Eén minder', function () { wijzig(p.id, -1); }));
      var b = maakEl('b', '', String(n)); b.setAttribute('role', 'status'); teller.appendChild(b);
      teller.appendChild(maakKnop('', '+', 'Eén meer', erbij));
      koop.appendChild(teller);
    }
    vak.appendChild(koop);
  }

  function wijzig(id, delta) {
    var nieuw = (aantallen[id] || 0) + delta;
    if (nieuw < 0) return;
    if (delta > 0 && totaalAantal() >= limiet()) {
      toonFout('pizzas', 'Je kunt maximaal ' + meervoud(limiet()) + ' per keer bestellen.');
      return;
    }
    wisFout('pizzas');
    if (nieuw === 0) { delete aantallen[id]; delete keuzes[id]; } else { aantallen[id] = nieuw; ExtraKeuze.pas(keuzes, id, nieuw); }
    ververs();
    // de korte ovenvideo pas ophalen als iemand echt gaat bestellen
    if (delta > 0 && modus === 'nieuw' && window.Oven) window.Oven.bereid();
  }

  function ververs() {
    var totaal = totaalAantal();
    config.menu.forEach(function (p) {
      var n = aantallen[p.id] || 0;
      if (bestelbaar(p)) {
        zetTekst('aantal-' + p.id, String(n));
        el('aantal-' + p.id).hidden = !n;
        el('min-' + p.id).hidden = !n;
      }
      zetTekst('kaartaantal-' + p.id, n ? String(n) : '');
      el('kaartaantal-' + p.id).hidden = !n;
    });
    var bedrag = centenNaarTekst(totaalCenten());
    zetTekst('totaal', bedrag);
    var pil = el('pil');
    pil.textContent = totaal ? 'Verder' : 'Nog leeg';
    pil.className = 'vk-pil' + (totaal ? ' vol' : '');
    if (totaal) { pil.appendChild(maakEl('span', 'smal', ' (' + totaal + ')')); pil.appendChild(maakEl('span', 'breed', ' met ' + meervoud(totaal) + ', ' + bedrag)); }
    zetTekst('verder', 'Verder met ' + meervoud(totaal) + ', ' + bedrag);
    el('voet-verder').hidden = !totaal;
    if (document.body.classList) document.body.classList[totaal ? 'add' : 'remove']('vk-gevuld');
    tekenKeuze();
    tekenAftoppen();
    tekenBon();
    tekenKwartieren();
    zetBestelknop();
    plaatsPizza();
  }

  // wat je besteld hebt, naast het formulier; gelijke pizza's op één regel
  function tekenBon() {
    var bon = el('bon');
    bon.textContent = '';
    if (!totaalAantal()) { bon.appendChild(maakEl('p', '', 'Je hebt nog geen pizza gekozen.')); return; }
    config.menu.forEach(function (p) {
      var groepen = [];
      (aantallen[p.id] ? ExtraKeuze.pas(keuzes, p.id, aantallen[p.id]) : []).forEach(function (ids) {
        var sleutel = ids.slice().sort().join();
        var g = groepen.filter(function (x) { return x.sleutel === sleutel; })[0];
        if (g) g.aantal++; else groepen.push({ sleutel: sleutel, aantal: 1, extras: ids.map(extraVan).filter(Boolean) });
      });
      groepen.forEach(function (g) {
        var rij = maakEl('div', 'vk-bonregel'), links = maakEl('span', '', g.aantal + '× ' + p.naam), per = p.prijsCenten;
        g.extras.forEach(function (x) { per += x.prijsCenten; });
        if (g.extras.length) links.appendChild(maakEl('small', '', 'met ' + g.extras.map(function (x) { return x.naam; }).join(' en ')));
        rij.appendChild(links);
        rij.appendChild(maakEl('span', '', centenNaarTekst(g.aantal * per)));
        bon.appendChild(rij);
      });
    });
  }

  /* ---------- ophaaltijden op het draaiwiel ---------- */

  function tijdVan(k) { return k.label.split('–')[0]; }
  function kwartierVan(id) { return config.kwartieren.filter(function (k) { return k.kwartier === id; })[0] || null; }

  function kiesTijd(k) { gekozenKwartier = k ? k.kwartier : ''; if (k) wisFout('kwartier'); toonGekozenTijd(); }

  function toonGekozenTijd() {
    var k = kwartierVan(gekozenKwartier), rij = el('kwartieren');
    config.kwartieren.forEach(function (q, j) { var i = rij.children[j] && rij.children[j].querySelector('input'); if (i) i.checked = q.kwartier === gekozenKwartier; });
    zetTekst('kwartier-gekozen', k ? 'Ophalen tussen ' + k.label.replace('–', ' en ') + ' uur' : 'Draai aan de tijden of tik er een aan');
    zetBestelknop();
  }

  function tekenKwartieren() {
    var rij = el('kwartieren'), nodig = Math.max(1, totaalAantal()), kiesbaar = false, opnieuw = rij.children.length !== config.kwartieren.length;
    if (opnieuw) rij.textContent = '';
    config.kwartieren.forEach(function (k, j) {
      var past = kwartierPast(k, nodig);
      if (past) kiesbaar = true;
      if (gekozenKwartier === k.kwartier && !past) gekozenKwartier = '';
      if (opnieuw) {
        var label = maakEl('label', 'vk-tijd'), invoer = document.createElement('input');
        invoer.type = 'radio'; invoer.name = 'kwartier'; invoer.value = k.kwartier;
        invoer.setAttribute('aria-label', k.label.replace('–', ' tot ') + ' uur');
        invoer.addEventListener('change', function () { kiesTijd(config.kwartieren[j]); if (window.Scherm) window.Scherm.zetWiel(j, true); });
        var span = maakEl('span');
        span.appendChild(maakEl('u')); span.appendChild(maakEl('b', '', tijdVan(k))); span.appendChild(maakEl('small'));
        label.appendChild(invoer); label.appendChild(span);
        rij.appendChild(label);
      }
      var l = rij.children[j];
      l.querySelector('input').disabled = !past;
      l.querySelector('small').textContent = !past ? 'vol' : k.drukte === 'druk' || k.drukte === 'rustig' ? k.drukte : '';
    });
    if (opnieuw && window.Scherm) {
      // begin bij de gekozen tijd, anders zo dat er links net geen lege plek is
      var plek = 0;
      config.kwartieren.forEach(function (k, j) { if (k.kwartier === gekozenKwartier) plek = j; });
      window.Scherm.zetWiel(plek || Math.min(Math.max(2, Math.floor(window.innerWidth / 168)), Math.floor((config.kwartieren.length - 1) / 2)), false);
    }
    var hint = el('kwartier-hint');
    hint.hidden = kiesbaar;
    hint.textContent = kiesbaar ? '' : totaalAantal() > 1 ? 'Er is geen tijd meer met plek voor zoveel pizza\'s. Kies minder pizza\'s.' : 'Helaas, alle tijden zijn vol.';
    toonGekozenTijd();
  }

  // Er draait een tijd naar het midden. Is die vol, dan draait het wiel na een moment door naar de dichtstbijzijnde vrije tijd.
  var laatsteKant = 1;
  function tijdInMidden(j, kant, stil) {
    var nodig = Math.max(1, totaalAantal()), k = config.kwartieren[j];
    if (kant) laatsteKant = kant;
    if (!k) return;
    if (kwartierPast(k, nodig)) { kiesTijd(k); return; }
    kiesTijd(null);
    if (!stil) return;
    for (var d = 1; d < config.kwartieren.length; d++) {
      var plekken = [j + d * laatsteKant, j - d * laatsteKant];
      for (var i = 0; i < 2; i++) {
        var q = config.kwartieren[plekken[i]];
        if (q && kwartierPast(q, nodig)) { kiesTijd(q); window.Scherm.zetWiel(plekken[i], true); return; }
      }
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
    ['pizzas', 'kwartier', 'naam', 'telefoon', 'email', 'dieetwens'].forEach(function (veld) {
      if (fouten[veld]) {
        toonFout(veld, fouten[veld]);
        if (!eerste) eerste = veld;
      }
    });
    var overig = Object.keys(fouten).filter(function (v) { return ['pizzas', 'kwartier', 'naam', 'telefoon', 'email', 'dieetwens'].indexOf(v) === -1; });
    if (overig.length) toonFout('algemeen', fouten[overig[0]]);
    if (eerste) {
      if (eerste === 'pizzas') { ga('alle'); toonFout('pizzas', fouten.pizzas); return; } // ga() wist de melding
      ga('af');
      var doel = el(eerste) || el('kwartieren');
      var boven = (eerste === 'kwartier' ? el('fout-kwartier') : doel);
      if (boven.scrollIntoView) boven.scrollIntoView({ block: 'center' });
      if (eerste !== 'kwartier' && doel.focus) doel.focus({ preventScroll: true });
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
    var dag = datumVoluit(e.datum, false);
    zetTekst('feit-wanneer', dag.charAt(0).toUpperCase() + dag.slice(1));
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
    zetKaart('avond');
    el('foto-dank').src = 'afbeeldingen/samen-dank.webp';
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

  function knopTekst() {
    if (!totaalAantal()) return 'Kies eerst een pizza';
    var k = kwartierVan(gekozenKwartier);
    if (!k) return 'Kies een ophaaltijd';
    return modus === 'wijzig' ? 'Wijziging opslaan, ' + centenNaarTekst(totaalCenten()) : 'Bestel voor ' + tijdVan(k) + ', ' + centenNaarTekst(totaalCenten());
  }
  function zetBestelknop() { if (!verstuurt) zetTekst('bestelknop', knopTekst()); }

  // eerst een pizza en een tijd; de rest controleert de server
  function bestelTik(ev) {
    if (verstuurt) return;
    if (!totaalAantal()) { ev.preventDefault(); ga('alle'); return; }
    if (!kwartierVan(gekozenKwartier)) {
      ev.preventDefault();
      toonFout('kwartier', 'Kies eerst hoe laat je langskomt.');
      el('s-af').scrollTop = 0;
    }
  }

  function zetVerstuurt(waar) {
    verstuurt = waar;
    var knop = el('bestelknop');
    knop.disabled = waar;
    knop.textContent = waar ? 'Even geduld…' : knopTekst();
  }

  // "Gemaakt voor": de naam van het formulier in handschrift, met de vlam van de pizza die het vaakst besteld is
  function toonSticker() {
    var naam = el('naam').value.trim().replace(/\s+/g, ' '), meeste = '';
    var schrijfbaar = /^[ -~]*$/.test(naam); // het handschrift heeft geen letters met accenten
    if (naam.length > (schrijfbaar ? 22 : 10)) naam = naam.split(' ')[0].slice(0, 22);
    config.menu.forEach(function (p) { if ((aantallen[p.id] || 0) > (aantallen[meeste] || 0)) meeste = p.id; });
    var b = el('dank-naam');
    b.textContent = naam;
    b.className = schrijfbaar ? '' : 'zonder-handschrift';
    if (b.style) b.style.fontSize = Math.min(54, Math.round((b.className ? 250 : 420) / Math.max(1, naam.length))) + 'px';
    if (typeof vlamVan === 'function') el('dank-vlam').src = vlamVan(meeste);
  }

  function toonBedankt(a) {
    zetTekst('bedankt-nummer', a.nummer);
    zetTekst('bedankt-kwartier', a.kwartierLabel.replace('–', ' – ') + ' uur');
    zetTekst('bedankt-adres', a.adres || '');
    zetTekst('bedankt-totaal', a.totaalTekst);
    var link = el('tikkie');
    link.textContent = 'Betaal ' + a.totaalTekst;
    if (typeof a.tikkieUrl === 'string' && /^https:\/\//.test(a.tikkieUrl)) { link.href = a.tikkieUrl; link.hidden = false; } else { link.hidden = true; }
    zetTekst('tikkie-uitleg', link.hidden ? 'Betaallink volgt per e-mail.' :
      /^https:\/\/tikkie\.me\//.test(a.tikkieUrl) ? 'Vul zelf ' + a.totaalTekst + ' in en zet ' + a.nummer + ' bij ‘Berichtje toevoegen’.' :
        'Zet je naam of ' + a.nummer + ' erbij.');
    toonSticker();
    toon('bestel', false);
    toon('bedankt', true);
    if (window.Scherm) window.Scherm.vergrendel();
    if (window.Oven) window.Oven.kaart(el('bedankt-video'));
    var b = el('bedankt');
    b.focus({ preventScroll: true });
  }

  function verwerk(a) {
    if (a && a.ok) { if (modus === 'wijzig') wijzigOpties.klaar(a); else toonBedankt(a); return; }
    var code = a && a.code;
    if (code === 'ONGELDIG') { toonFouten(a.fouten || {}); return; }
    if (code === 'GESLOTEN') {
      if (modus === 'wijzig') { toonFout('algemeen', 'Bestellen is gesloten; wijzigen kan niet meer. Mail ons als er iets is.'); return; }
      toon('bestel', false);
      toonStatus('Bestellen is gesloten.');
      scherm('avond');
      return;
    }
    if (code === 'UITVERKOCHT') {
      config.uitverkocht = a.uitverkocht === true;
      if (config.uitverkocht && modus === 'nieuw') { toonUitverkocht(); return; }
      var m = el('melding-vol');
      m.textContent = config.uitverkocht ? 'Helaas, de pizza\'s zijn op.' : 'Er zijn niet genoeg pizza\'s meer voor deze bestelling. Kies er minder.';
      m.hidden = false;
      tekenMenu(); // houdt de gekozen aantallen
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
    zetTekst('alle-kop', 'Wat wil je veranderen?');
    el('kwartieren').textContent = ''; // het wiel opnieuw, bij de gekozen tijd
    toon('wijzig-terug', true);
    zetVerstuurt(false);
    toon('bestel', true);
    tekenMenu();
    ga('alle');
    if (kwijt) toonFout('pizzas', 'Niet alle pizza\'s uit je bestelling staan nog op het menu. Kies opnieuw.');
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
  el('bestelknop').addEventListener('click', bestelTik);
  el('kies').addEventListener('click', function () { ga('alle'); });
  el('verder').addEventListener('click', function () { ga('af'); });
  el('pil').addEventListener('click', function () { ga('af'); });
  Array.prototype.forEach.call(document.querySelectorAll('[data-stap]'), function (k) {
    k.addEventListener('click', function () { if (config && !el('bestel').hidden) ga(k.getAttribute('data-stap')); });
  });
  if (window.Scherm) {
    window.Scherm.koppel({
      wissel: function (naam, stand) { // de terugknop van de telefoon
        if (naam === 'eigen' || naam === 'afgemeld') { if (modus === 'wijzig') wijzigOpties.terug(); else scherm(naam, { stil: true }); return; }
        if (el('bestel').hidden) return;
        if (naam === 'pizza' && pizzaVan(stand) && stand !== huidig) { huidig = stand; tekenPizza(); }
        ga(naam, { stil: true });
      },
      veeg: function (kant) {
        var j = config.menu.map(function (p) { return p.id; }).indexOf(huidig);
        openPizza(config.menu[(j + kant + config.menu.length) % config.menu.length].id);
      },
      tijd: tijdInMidden
    });
  }
  ['naam', 'email', 'telefoon', 'dieetwens'].forEach(function (v) { el(v).addEventListener('input', function () { wisFout(v); }); });
  laad();
})();
