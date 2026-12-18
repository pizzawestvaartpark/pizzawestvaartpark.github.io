// Mailteksten. Alle invoer wordt HTML-geëscaped; de dieetwens zelf komt nooit in een mail.
// Vereist: geld.js (centenNaarTekst), editie.js (kwartierLabel).

function esc_(t) {
  return String(t === undefined || t === null ? '' : t)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function mailKader_(koptekst, inhoud) {
  return '<div style="font-family:Arial,Helvetica,sans-serif;color:#163D2F;max-width:520px">' +
    '<h2 style="color:#B5271A;margin:0 0 12px">' + esc_(koptekst) + '</h2>' + inhoud +
    '<p style="color:#555;font-size:13px;margin-top:24px">Pizza Westvaartpark</p></div>';
}

function pizzaRegels_(bestelling, pizzas) {
  var namen = {};
  (pizzas || []).forEach(function (p) { namen[p.id] = p.naam; });
  var regels = Object.keys(bestelling.pizzas || {}).map(function (id) {
    return '<li>' + esc_(bestelling.pizzas[id]) + '× ' + esc_(namen[id] || id) + '</li>';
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
  return '<p>Wil je iets wijzigen of annuleren? Gebruik <a href="' + esc_(link) + '" style="color:#B5271A;font-weight:bold">je persoonlijke link</a>. ' +
    'Deel die link niet: wie hem heeft, kan je bestelling wijzigen.</p>';
}

function afmeldBlok_(opties) {
  var link = opties && opties.afmeldLink ? String(opties.afmeldLink) : '';
  if (!/^https:\/\//.test(link)) return '';
  return '<p>Je staat op de lijst voor de volgende pizza-avond. Niet meer nodig? <a href="' + esc_(link) + '" style="color:#B5271A">Meld je af</a>.</p>';
}

// Betaalregel met de Tikkie-link als zichtbare url: een knop "Betaal" met een verborgen link lijkt voor spamfilters op phishing.
function tikkieBlok_(url, totaal, nummer) {
  return '<p>Betaal ' + esc_(totaal) + ' en zet je naam of ' + esc_(nummer) + ' erbij. Dat kan via Tikkie: ' +
    '<a href="' + esc_(url) + '" style="color:#B5271A">' + esc_(url) + '</a></p>';
}

// opties (optioneel): { link, afmeldLink } uit eigenLink_ en afmeldLink_.
function sjabloonBevestiging(bestelling, editie, pizzas, opties) {
  var totaal = centenNaarTekst(bestelling.totaalCenten);
  var betaal = '';
  if (/^https:\/\//.test(editie.tikkieUrl || '')) {
    betaal = tikkieBlok_(editie.tikkieUrl, totaal, bestelling.nummer);
  } else {
    betaal = '<p>Betaal ' + esc_(totaal) + ' en zet je naam of ' + esc_(bestelling.nummer) + ' erbij.</p>';
  }
  var inhoud =
    '<p>Hoi ' + esc_(bestelling.naam) + ', bedankt voor je bestelling! Je bestelnummer is <strong>' + esc_(bestelling.nummer) + '</strong>.</p>' +
    pizzaRegels_(bestelling, pizzas) +
    '<p>Totaal: <strong>' + esc_(totaal) + '</strong></p>' +
    '<p>Ophalen: <strong>' + esc_(kwartierLabel(bestelling.kwartier)) + '</strong> bij ' + esc_(editie.adres) + '</p>' +
    '<p>Dieetwens doorgegeven: ' + (bestelling.dieetwens ? 'ja' : 'nee') + '</p>' +
    betaal + eigenLinkBlok_(opties) + afmeldBlok_(opties);
  return { onderwerp: 'Je pizzabestelling ' + bestelling.nummer, html: mailKader_('Je pizzabestelling ' + bestelling.nummer, inhoud) };
}

// Na wijzigen via de persoonlijke link: de nieuwe gegevens. De dieetwens zelf komt ook hier niet in de mail.
function sjabloonWijziging(bestelling, editie, pizzas, opties) {
  var inhoud =
    '<p>Hoi ' + esc_(bestelling.naam) + ', je bestelling <strong>' + esc_(bestelling.nummer) + '</strong> is gewijzigd.</p>' +
    pizzaRegels_(bestelling, pizzas) +
    '<p>Totaal: <strong>' + esc_(centenNaarTekst(bestelling.totaalCenten)) + '</strong></p>' +
    '<p>Ophalen: <strong>' + esc_(kwartierLabel(bestelling.kwartier)) + '</strong> bij ' + esc_(editie.adres) + '</p>' +
    '<p>Dieetwens doorgegeven: ' + (bestelling.dieetwens ? 'ja' : 'nee') + '</p>' +
    eigenLinkBlok_(opties);
  return { onderwerp: 'Je pizzabestelling ' + bestelling.nummer + ' is gewijzigd', html: mailKader_('Je bestelling is gewijzigd', inhoud) };
}

function sjabloonAnnulering(bestelling, editie) {
  var inhoud = '<p>Hoi ' + esc_(bestelling.naam) + ', je bestelling <strong>' + esc_(bestelling.nummer) + '</strong> is geannuleerd.</p>' +
    '<p>Toch weer zin in pizza? Bestel gerust opnieuw' + (editie && editie.contactEmail ? ', of mail ons: ' + esc_(editie.contactEmail) : '') + '.</p>';
  return { onderwerp: 'Je pizzabestelling ' + bestelling.nummer + ' is geannuleerd', html: mailKader_('Je bestelling is geannuleerd', inhoud) };
}

function sjabloonOven(bestelling, editie) {
  var inhoud = '<p>Hoi ' + esc_(bestelling.naam) + ', je pizza\'s gaan nu de oven in.</p>' +
    '<p>Ophalen: <strong>' + esc_(kwartierLabel(bestelling.kwartier)) + '</strong> bij ' + esc_(editie.adres) + '</p>';
  return { onderwerp: 'Je pizza\'s gaan nu de oven in', html: mailKader_('Je pizza\'s gaan de oven in', inhoud) };
}

function sjabloonBedankt(bestelling, editie) {
  var inhoud = '<p>Hoi ' + esc_(bestelling.naam) + ', bedankt dat je kwam halen!</p>' +
    '<p>We hopen dat je het lekker vond. Vragen of opmerkingen? Mail ons gerust' +
    (editie && editie.contactEmail ? ': ' + esc_(editie.contactEmail) : '') + '.</p>';
  return { onderwerp: 'We hopen dat je het lekker vond', html: mailKader_('Smakelijk!', inhoud) };
}

// Herinnering aan een buur die nog niet betaald heeft: bedrag, nummer en (alleen bij een https-link) de Tikkie-link.
function sjabloonHerinnering(bestelling, editie) {
  var totaal = centenNaarTekst(bestelling.totaalCenten);
  var betaal = /^https:\/\//.test(editie.tikkieUrl || '')
    ? tikkieBlok_(editie.tikkieUrl, totaal, bestelling.nummer)
    : '<p>Betaal ' + esc_(totaal) + ' en zet je naam of ' + esc_(bestelling.nummer) + ' erbij.</p>';
  var inhoud = '<p>Hoi ' + esc_(bestelling.naam) + ', we hebben nog geen betaling ontvangen voor je pizza\'s (<strong>' + esc_(bestelling.nummer) + '</strong>).</p>' +
    '<p>Bedrag: <strong>' + esc_(totaal) + '</strong></p>' + betaal +
    '<p>Al betaald? Dan kun je deze mail negeren.</p>';
  return { onderwerp: 'Herinnering: betaal je pizza\'s ' + bestelling.nummer, html: mailKader_('Herinnering: betaal je pizza\'s', inhoud) };
}
