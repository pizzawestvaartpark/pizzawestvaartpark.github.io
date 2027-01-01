// Mailteksten. Alle invoer wordt HTML-geëscaped; de dieetwens zelf komt nooit in een mail.
// Vereist: geld.js (centenNaarTekst), extras.js (pizzaUitsplitsing), editie.js (kwartierLabel), hulp.js (amsterdamNaarDate), opslag.js (leesInstelling_).
// Aanpasbare delen: per mail het onderwerp en de vrije tekst (Instellingen: mail.<soort>.onderwerp / mail.<soort>.tekst).
// De vaste blokken (pizza's, totaal, ophalen, betalen, persoonlijke link, afmeldlink, dieetwens-ja/nee) komen altijd automatisch onder de tekst.

function esc_(t) {
  return String(t === undefined || t === null ? '' : t)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function mailKader_(koptekst, inhoud) {
  return '<div style="font-family:Arial,Helvetica,sans-serif;color:#163D2F;max-width:520px">' +
    '<h2 style="background-color:#163D2F;color:#ffffff;margin:0 0 16px;padding:16px 20px">' + esc_(koptekst) + '</h2>' + inhoud +
    '<p style="color:#555;font-size:13px;margin-top:24px">Pizza Westvaartpark</p></div>';
}

function pizzaRegels_(bestelling, pizzas) {
  var namen = {};
  (pizzas || []).forEach(function (p) { namen[p.id] = p.naam; });
  var regels = pizzaUitsplitsing(bestelling).map(function (r) {
    var met = r.extras.map(function (x) { return esc_(x.naam) + ' (+ ' + esc_(centenNaarTekst(x.prijsCenten)) + ')'; });
    return '<li>' + esc_(r.aantal) + '× ' + esc_(namen[r.id] || r.id) + (met.length ? ' met ' + met.join(' en ') : '') + '</li>';
  });
  return '<ul style="padding-left:20px">' + regels.join('') + '</ul>';
}

// Basis-URL van de site + query. siteUrl moet met https:// beginnen, anders '' (dan geen link in de mail).
function siteLink_(siteUrl, query) {
  var basis = String(siteUrl === undefined || siteUrl === null ? '' : siteUrl).trim();
  if (!/^https:\/\//.test(basis)) return '';
  return basis + (basis.indexOf('?') === -1 ? '?' : '&') + query;
}

// Persoonlijke link van een bestelling: {siteUrl}?bestelling={nummer}&sleutel={sleutel}. De sleutel komt nergens anders terecht dan in de mail.
function eigenLink_(siteUrl, nummer, sleutel) {
  return siteLink_(siteUrl, 'bestelling=' + encodeURIComponent(nummer) + '&sleutel=' + encodeURIComponent(sleutel));
}

function afmeldLink_(siteUrl, sleutel) {
  return siteLink_(siteUrl, 'afmelden=' + encodeURIComponent(sleutel));
}

// Alinea met de persoonlijke link; leeg als er geen (https-)link is.
function eigenLinkBlok_(opties) {
  var link = opties && opties.link ? String(opties.link) : '';
  if (!/^https:\/\//.test(link)) return '';
  return '<p>Wil je iets wijzigen of annuleren? Gebruik <a href="' + esc_(link) + '" style="color:#163D2F;font-weight:bold">je persoonlijke link</a>. ' +
    'Deel die link niet: wie hem heeft, kan je bestelling wijzigen.</p>';
}

function afmeldBlok_(opties) {
  var link = opties && opties.afmeldLink ? String(opties.afmeldLink) : '';
  if (!/^https:\/\//.test(link)) return '';
  return '<p>Je staat op de lijst voor de volgende pizza-avond. Niet meer nodig? <a href="' + esc_(link) + '" style="color:#163D2F">Meld je af</a>.</p>';
}

// Betaalregel met de Tikkie-link als zichtbare url: een knop "Betaal" met een verborgen link lijkt voor spamfilters op phishing.
function tikkieBlok_(url, totaal, nummer) {
  return '<p>Betaal ' + esc_(totaal) + ' en zet je naam of ' + esc_(nummer) + ' erbij. Dat kan via deze betaallink: ' +
    '<a href="' + esc_(url) + '" style="color:#163D2F">' + esc_(url) + '</a></p>';
}

// ---- aanpasbare mailteksten ----

var MAIL_PLAATSHOUDERS_ = ['naam', 'nummer', 'totaal', 'ophalen', 'adres', 'datum', 'contact'];
var MAIL_MAX_ONDERWERP_ = 150;
var MAIL_MAX_TEKST_ = 2000;

// De mails met hun standaardonderwerp en -tekst (de huidige tekst zonder de vaste blokken).
var MAIL_SOORTEN_ = [
  { soort: 'bevestiging', titel: 'Bevestiging van de bestelling', onderwerp: 'Je pizzabestelling {nummer}',
    tekst: 'Hoi {naam}, bedankt voor je bestelling! Je bestelnummer is {nummer}.' },
  { soort: 'wijziging', titel: 'Bestelling gewijzigd', onderwerp: 'Je pizzabestelling {nummer} is gewijzigd',
    tekst: 'Hoi {naam}, je bestelling {nummer} is gewijzigd.' },
  { soort: 'annulering', titel: 'Bestelling geannuleerd', onderwerp: 'Je pizzabestelling {nummer} is geannuleerd',
    tekst: 'Hoi {naam}, je bestelling {nummer} is geannuleerd.\n\nToch weer zin in pizza? Bestel gerust opnieuw, of mail ons: {contact}.',
    zonderContact: 'Hoi {naam}, je bestelling {nummer} is geannuleerd.\n\nToch weer zin in pizza? Bestel gerust opnieuw.' },
  { soort: 'oven', titel: 'Pizza\'s gaan de oven in', onderwerp: 'Je pizza\'s gaan nu de oven in',
    tekst: 'Hoi {naam}, je pizza\'s gaan nu de oven in.' },
  { soort: 'bedankt', titel: 'Bedankt na het ophalen', onderwerp: 'We hopen dat je het lekker vond',
    tekst: 'Hoi {naam}, bedankt dat je kwam halen!\n\nWe hopen dat je het lekker vond. Vragen of opmerkingen? Mail ons gerust: {contact}.',
    zonderContact: 'Hoi {naam}, bedankt dat je kwam halen!\n\nWe hopen dat je het lekker vond. Vragen of opmerkingen? Mail ons gerust.' },
  { soort: 'herinnering', titel: 'Betaalherinnering', onderwerp: 'Herinnering: betaal je pizza\'s {nummer}',
    tekst: 'Hoi {naam}, we hebben nog geen betaling ontvangen voor je pizza\'s ({nummer}).\n\nAl betaald? Dan kun je deze mail negeren.' },
  { soort: 'avond', titel: 'Herinnering voor de avond', onderwerp: 'Binnenkort pizza! Je bestelling {nummer}',
    tekst: 'Hoi {naam}, nog even en het is zover: {datum} bakken we je pizza\'s. Tot dan!' }
];

// De kop in de mail zelf ligt vast.
var MAIL_KOPPEN_ = {
  bevestiging: function (b) { return 'Je pizzabestelling ' + b.nummer; },
  wijziging: function () { return 'Je bestelling is gewijzigd'; },
  annulering: function () { return 'Je bestelling is geannuleerd'; },
  oven: function () { return 'Je pizza\'s gaan de oven in'; },
  bedankt: function () { return 'Smakelijk!'; },
  herinnering: function () { return 'Herinnering: betaal je pizza\'s'; },
  avond: function () { return 'Tot snel op de pizza-avond'; }
};

function mailSoort_(soort) {
  var gevonden = null;
  MAIL_SOORTEN_.forEach(function (d) { if (d.soort === soort) gevonden = d; });
  return gevonden;
}

function mailNormaal_(tekst) {
  return String(tekst === undefined || tekst === null ? '' : tekst).replace(/\r\n?/g, '\n').trim();
}

function mailPlaatshoudersLijst_() {
  return MAIL_PLAATSHOUDERS_.map(function (p) { return '{' + p + '}'; }).join(', ');
}

// Eerste onbekende plaatshouder in de tekst, of ''.
function mailOnbekendeVan_(tekst) {
  var re = /\{([^{}\n]*)\}/g;
  var m;
  while ((m = re.exec(tekst)) !== null) {
    if (MAIL_PLAATSHOUDERS_.indexOf(m[1]) === -1) return m[0];
  }
  return '';
}

// Controle bij opslaan en voorbeeld -> { fouten } ({} als alles klopt). Leeg mag: dat is de standaardtekst.
function mailControle_(onderwerp, tekst) {
  var fouten = {};
  if (typeof onderwerp !== 'string') fouten.onderwerp = 'Het onderwerp moet tekst zijn.';
  else if (/[\r\n]/.test(onderwerp)) fouten.onderwerp = 'Het onderwerp mag maar één regel zijn.';
  else if (onderwerp.trim().length > MAIL_MAX_ONDERWERP_) fouten.onderwerp = 'Het onderwerp is te lang (hoogstens ' + MAIL_MAX_ONDERWERP_ + ' tekens).';
  else {
    var o = mailOnbekendeVan_(onderwerp);
    if (o) fouten.onderwerp = 'Onbekende plaatshouder ' + o + '. Gebruik alleen: ' + mailPlaatshoudersLijst_() + '.';
  }
  if (typeof tekst !== 'string') fouten.tekst = 'De tekst moet tekst zijn.';
  else if (mailNormaal_(tekst).length > MAIL_MAX_TEKST_) fouten.tekst = 'De tekst is te lang (hoogstens ' + MAIL_MAX_TEKST_ + ' tekens).';
  else {
    var t = mailOnbekendeVan_(tekst);
    if (t) fouten.tekst = 'Onbekende plaatshouder ' + t + '. Gebruik alleen: ' + mailPlaatshoudersLijst_() + '.';
  }
  return fouten;
}

var MAIL_MAANDEN_ = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];
var MAIL_DAGEN_ = ['zo', 'ma', 'di', 'wo', 'do', 'vr', 'za'];

// 'YYYY-MM-DD' -> 'za 23 januari 2027'; leeg of ongeldig -> ''.
function datumNl_(datum) {
  var m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(String(datum === undefined || datum === null ? '' : datum).trim());
  if (!m || amsterdamNaarDate(m[0], '12:00') === null) return '';
  var dag = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).getUTCDay();
  return MAIL_DAGEN_[dag] + ' ' + (+m[3]) + ' ' + MAIL_MAANDEN_[+m[2] - 1] + ' ' + m[1];
}

// Waarden voor de plaatshouders (ruwe tekst, nog niet geëscaped).
function mailWaarden_(bestelling, editie) {
  var e = editie || {};
  return {
    naam: String(bestelling.naam === undefined || bestelling.naam === null ? '' : bestelling.naam),
    nummer: String(bestelling.nummer === undefined || bestelling.nummer === null ? '' : bestelling.nummer),
    totaal: centenNaarTekst(bestelling.totaalCenten || 0),
    ophalen: kwartierLabel(bestelling.kwartier),
    adres: String(e.adres || ''),
    datum: datumNl_(e.datum),
    contact: String(e.contactEmail || '')
  };
}

// Vult de plaatshouders in; onbekende blijven staan zoals ze zijn. Zonder escapen: gebruik voor het onderwerp (gewone tekst).
function mailVul_(tekst, waarden) {
  return String(tekst).replace(/\{([^{}\n]*)\}/g, function (hele, naam) {
    return Object.prototype.hasOwnProperty.call(waarden, naam) ? waarden[naam] : hele;
  });
}

// Vrije tekst -> HTML: alles geëscaped (ook de ingevulde waarden), lege regel = nieuwe alinea, enkele regelovergang = <br>.
function mailTekstNaarHtml_(tekst, waarden) {
  var normaal = mailNormaal_(tekst);
  if (normaal === '') return '';
  return normaal.split(/\n[ \t]*\n\s*/).map(function (alinea) {
    var veilig = esc_(alinea).replace(/\{([^{}\n]*)\}/g, function (hele, naam) {
      return Object.prototype.hasOwnProperty.call(waarden, naam) ? esc_(waarden[naam]) : hele;
    });
    return '<p>' + veilig.split('\n').join('<br>') + '</p>';
  }).join('');
}

// Onderwerp en tekst van een soort: de aangepaste waarden uit teksten[soort] (leeg = standaard).
function mailKies_(soort, teksten) {
  var def = mailSoort_(soort);
  var eigen = teksten && typeof teksten === 'object' && teksten[soort] && typeof teksten[soort] === 'object' ? teksten[soort] : {};
  var onderwerp = typeof eigen.onderwerp === 'string' ? eigen.onderwerp.replace(/[\r\n]+/g, ' ').trim() : '';
  var tekst = typeof eigen.tekst === 'string' ? mailNormaal_(eigen.tekst) : '';
  return { onderwerp: onderwerp === '' ? def.onderwerp : onderwerp, tekst: tekst === '' ? def.tekst : tekst };
}

// Onderwerp en vrije tekst zijn aanpasbaar; `blokken` (HTML) komt altijd onder de tekst. Een lege eigen tekst geeft de standaardtekst.
function mailBouw_(soort, bestelling, editie, opties, blokken) {
  var gekozen = mailKies_(soort, opties && opties.teksten);
  var waarden = mailWaarden_(bestelling, editie);
  // zonder contactadres geen standaardzin die op ': .' eindigt
  var def = mailSoort_(soort);
  if (!waarden.contact && def.zonderContact && gekozen.tekst === def.tekst) gekozen.tekst = def.zonderContact;
  var onderwerp = mailVul_(gekozen.onderwerp, waarden).replace(/[\r\n]+/g, ' ').trim();
  var inhoud = mailTekstNaarHtml_(gekozen.tekst, waarden) + blokken;
  return { onderwerp: onderwerp, html: mailKader_(MAIL_KOPPEN_[soort](bestelling), inhoud) };
}

// Alle aangepaste teksten uit Instellingen: { soort: { onderwerp, tekst } } (alleen ingevulde waarden).
// Gooit nooit: lukt lezen niet, dan {} en dus de standaardteksten; een mail mislukt hier nooit door.
function mailTekstenLaden_(deps) {
  var uit = {};
  try {
    var rijen = deps.opslag.rijen('Instellingen');
    MAIL_SOORTEN_.forEach(function (d) {
      var o = leesInstelling_(rijen, 'mail.' + d.soort + '.onderwerp');
      var t = leesInstelling_(rijen, 'mail.' + d.soort + '.tekst');
      if (o !== '' || t !== '') uit[d.soort] = { onderwerp: o, tekst: t };
    });
  } catch (fout) {
    return {};
  }
  return uit;
}

// ---- de mails ----

function ophalenBlok_(bestelling, editie) {
  return '<p>Ophalen: <strong>' + esc_(kwartierLabel(bestelling.kwartier)) + '</strong> bij ' + esc_(editie.adres) + '</p>';
}

function dieetBlok_(bestelling) {
  return '<p>Dieetwens doorgegeven: ' + (bestelling.dieetwens ? 'ja' : 'nee') + '</p>';
}

function betaalBlok_(bestelling, editie, totaal) {
  if (/^https:\/\//.test(editie.tikkieUrl || '')) return tikkieBlok_(editie.tikkieUrl, totaal, bestelling.nummer);
  return '<p>Betaal ' + esc_(totaal) + ' en zet je naam of ' + esc_(bestelling.nummer) + ' erbij.</p>';
}

// opties (optioneel): { link, afmeldLink, teksten } uit eigenLink_, afmeldLink_ en mailTekstenLaden_.
function sjabloonBevestiging(bestelling, editie, pizzas, opties) {
  var totaal = centenNaarTekst(bestelling.totaalCenten);
  var blokken = pizzaRegels_(bestelling, pizzas) +
    '<p>Totaal: <strong>' + esc_(totaal) + '</strong></p>' +
    ophalenBlok_(bestelling, editie) + dieetBlok_(bestelling) +
    betaalBlok_(bestelling, editie, totaal) + eigenLinkBlok_(opties) + afmeldBlok_(opties);
  return mailBouw_('bevestiging', bestelling, editie, opties, blokken);
}

// Na wijzigen via de persoonlijke link: de nieuwe gegevens. De dieetwens zelf komt ook hier niet in de mail.
function sjabloonWijziging(bestelling, editie, pizzas, opties) {
  var blokken = pizzaRegels_(bestelling, pizzas) +
    '<p>Totaal: <strong>' + esc_(centenNaarTekst(bestelling.totaalCenten)) + '</strong></p>' +
    ophalenBlok_(bestelling, editie) + dieetBlok_(bestelling) + eigenLinkBlok_(opties);
  return mailBouw_('wijziging', bestelling, editie, opties, blokken);
}

function sjabloonAnnulering(bestelling, editie, opties) {
  return mailBouw_('annulering', bestelling, editie, opties, '');
}

function sjabloonOven(bestelling, editie, opties) {
  return mailBouw_('oven', bestelling, editie, opties, ophalenBlok_(bestelling, editie));
}

function sjabloonBedankt(bestelling, editie, opties) {
  return mailBouw_('bedankt', bestelling, editie, opties, '');
}

// Herinnering aan een buur die nog niet betaald heeft: bedrag, nummer en (alleen bij een https-link) de Tikkie-link.
function sjabloonHerinnering(bestelling, editie, opties) {
  var totaal = centenNaarTekst(bestelling.totaalCenten);
  var blokken = '<p>Bedrag: <strong>' + esc_(totaal) + '</strong></p>' + betaalBlok_(bestelling, editie, totaal);
  return mailBouw_('herinnering', bestelling, editie, opties, blokken);
}

// Herinnering voor de avond: tijd, adres, bestelnummer en of er nog betaald moet worden.
function sjabloonAvond(bestelling, editie, pizzas, opties) {
  var totaal = centenNaarTekst(bestelling.totaalCenten);
  var blokken = '<p>Bestelnummer: <strong>' + esc_(bestelling.nummer) + '</strong></p>' + pizzaRegels_(bestelling, pizzas) +
    ophalenBlok_(bestelling, editie) +
    (bestelling.betaald ? '<p>Je hebt al betaald. Dank je wel!</p>' : '<p>Nog te betalen: <strong>' + esc_(totaal) + '</strong></p>' + betaalBlok_(bestelling, editie, totaal));
  return mailBouw_('avond', bestelling, editie, opties, blokken);
}
