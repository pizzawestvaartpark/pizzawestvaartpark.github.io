// Blok "E-mailadressen" (Instellingen → Interesse): tabel met zoeken, filter, kopiëren en CSV. Wordt pas geladen na openen.
// Alle data via textContent. Vereist: regels/adressen.js (adresBron, adressenCsv).
var Adressen = (function () {
  function m(naam, klasse, tekst) {
    var e = document.createElement(naam);
    if (klasse) e.className = klasse;
    if (tekst !== undefined && tekst !== null) e.textContent = tekst;
    return e;
  }
  function knop(tekst, klasse, onClick) {
    var b = m('button', 'kk-knop ' + (klasse || ''), tekst);
    b.type = 'button';
    b.addEventListener('click', onClick);
    return b;
  }
  function leeg(e) { while (e.firstChild) e.removeChild(e.firstChild); }

  // h: { vraag(object) -> Promise, foutTekst(antwoord), kopieer(tekst, vak) -> Promise<bool> }
  function blok(h) {
    var doos = m('div', 'kk-adressen');
    doos.appendChild(m('h3', 'kk-kleinkop', 'E-mailadressen'));
    doos.appendChild(m('p', 'hulp', 'Adressen van gewone bestellingen zijn alleen voor die bestelling bedoeld. Een uitnodiging voor een volgende avond mag alleen naar wie zich heeft aangemeld.'));
    var bericht = m('p', 'melding melding-info kk-bericht');
    bericht.setAttribute('role', 'status');
    bericht.hidden = true;
    function meld(tekst, soort) {
      bericht.textContent = tekst || '';
      bericht.className = 'melding kk-bericht melding-' + (soort || 'info');
      bericht.hidden = !tekst;
    }
    var inhoud = m('div', '');
    var open = false;
    var toon = knop('Toon e-mailadressen', '', function () {
      if (open) { open = false; leeg(inhoud); meld(''); toon.textContent = 'Toon e-mailadressen'; toon.setAttribute('aria-expanded', 'false'); return; }
      meld('');
      toon.disabled = true;
      h.vraag({ actie: 'beheerAdressen' }).then(function (a) {
        toon.disabled = false;
        if (!a) return;
        if (!a.ok) { meld(h.foutTekst(a), 'fout'); return; }
        open = true;
        toon.textContent = 'Verberg e-mailadressen';
        toon.setAttribute('aria-expanded', 'true');
        tekenLijst(a.adressen || []);
      });
    });
    toon.setAttribute('aria-expanded', 'false');
    doos.appendChild(toon);
    doos.appendChild(bericht);
    doos.appendChild(inhoud);

    function tekenLijst(alle) {
      leeg(inhoud);
      var zoek = document.createElement('input');
      zoek.type = 'search'; zoek.className = 'kk-zoek'; zoek.autocomplete = 'off';
      zoek.setAttribute('aria-label', 'Zoek op naam, e-mailadres, telefoon of bestelnummer');
      zoek.placeholder = 'Zoek naam, adres of nummer';
      var filterLabel = m('label', 'vink-label kk-vink');
      var filter = document.createElement('input'); filter.type = 'checkbox';
      filterLabel.appendChild(filter);
      filterLabel.appendChild(m('span', '', 'Alleen wie mail wil'));
      var vak = m('div', 'kk-interesse-vak');
      var aantal = m('p', 'kk-adres-aantal'); aantal.setAttribute('aria-live', 'polite');
      var tabelVak = m('div', 'kk-adres-vak');

      function getoond() {
        var q = zoek.value.trim().toLowerCase();
        return alle.filter(function (a) {
          if (filter.checked && !a.mail) return false;
          return !q || [a.naam, a.email, a.telefoon, adresBron(a)].join(' ').toLowerCase().indexOf(q) !== -1;
        });
      }

      var kopieer = knop('Kopieer adressen', 'kk-geel', function () {
        var lijst = getoond();
        leeg(vak); meld('');
        if (!lijst.length) return;
        h.kopieer(lijst.map(function (a) { return a.email; }).join(', '), vak).then(function (gelukt) {
          var zonder = lijst.filter(function (a) { return !a.mail; }).length;
          var waarschuwing = zonder ? ' Let op: ' + zonder + ' hiervan heeft zich niet aangemeld; stuur die geen uitnodiging.' : '';
          if (gelukt) meld(lijst.length + (lijst.length === 1 ? ' adres' : ' adressen') + ' gekopieerd. Gebruik het Bcc-veld van je mail.' + waarschuwing, zonder ? 'waarschuwing' : 'succes');
          else meld('Kopiëren lukt hier niet automatisch. De adressen staan hieronder geselecteerd: kopieer ze met de hand.' + waarschuwing, 'waarschuwing');
        });
      });
      var csv = knop('CSV downloaden', '', function () {
        var blob = new Blob(['\uFEFF' + adressenCsv(getoond())], { type: 'text/csv;charset=utf-8' });
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'pizza-e-mailadressen.csv';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 60000);
      });

      function ververs() {
        var lijst = getoond();
        aantal.textContent = lijst.length + ' van ' + alle.length + (alle.length === 1 ? ' adres' : ' adressen');
        kopieer.disabled = !lijst.length;
        csv.disabled = !lijst.length;
        leeg(tabelVak); leeg(vak);
        if (!lijst.length) { tabelVak.appendChild(m('p', 'kk-leeg', 'Geen adressen.')); return; }
        var tabel = m('table', 'kk-adres-tabel');
        var kop = m('tr', '');
        var koppen = ['Naam', 'E-mailadres', 'Telefoon', 'Bron', 'Wil mail'];
        koppen.forEach(function (t) { var th = m('th', '', t); th.scope = 'col'; kop.appendChild(th); });
        var thead = m('thead', ''); thead.appendChild(kop); tabel.appendChild(thead);
        var tb = m('tbody', '');
        lijst.forEach(function (a) {
          var tr = m('tr', '');
          [a.naam || '–', a.email, a.telefoon || '–', adresBron(a), a.mail ? 'Ja' : 'Nee'].forEach(function (w, i) {
            var td = m('td', '', w);
            td.setAttribute('data-kop', koppen[i]);
            tr.appendChild(td);
          });
          tb.appendChild(tr);
        });
        tabel.appendChild(tb);
        tabelVak.appendChild(tabel);
      }

      var balk = m('div', 'kk-adres-balk');
      balk.appendChild(zoek); balk.appendChild(filterLabel);
      var knoppen = m('div', 'kk-rij-knoppen');
      knoppen.appendChild(kopieer); knoppen.appendChild(csv);
      [balk, knoppen, vak, aantal, tabelVak].forEach(function (x) { inhoud.appendChild(x); });
      zoek.addEventListener('input', ververs);
      filter.addEventListener('change', ververs);
      ververs();
    }
    return doos;
  }

  return { blok: blok };
})();
