// Inkoop-, maximum- en WhatsApp-regels. Verwacht dat recepten.js, bestelling.js (leesTelefoon_) en hulp.js ook geladen zijn.

// bestellingen: [{ pizzas: { receptId: aantal }, status }]; recepten uit leesRecepten; ingredienten (optioneel) = `lijst` uit leesIngredienten.
// -> [{ ingredient, eenheid, totaal }] op naam gesorteerd; geannuleerde bestellingen tellen niet mee.
function inkooplijst(bestellingen, recepten, ingredienten) {
  var perRecept = {};
  (recepten || []).forEach(function (r) { perRecept[r.id] = r; });
  var perIngredient = {};
  (ingredienten || []).forEach(function (i) { perIngredient[i.sleutel || ingredientSleutel_(i.ingredient)] = i; });
  var totalen = {};
  (bestellingen || []).forEach(function (b) {
    if (!b || b.status === 'geannuleerd' || !b.pizzas || typeof b.pizzas !== 'object') return;
    Object.keys(b.pizzas).forEach(function (id) {
      var n = Number(b.pizzas[id]) || 0;
      if (n <= 0 || !Object.prototype.hasOwnProperty.call(perRecept, id)) return;
      perRecept[id].regels.forEach(function (regel) {
        var sleutel = ingredientSleutel_(regel.ingredient);
        var bekend = perIngredient[sleutel] || null;
        if (!totalen[sleutel]) totalen[sleutel] = { ingredient: bekend ? bekend.ingredient : regel.ingredient, eenheid: bekend ? bekend.eenheid : '', totaal: 0, sleutel: sleutel };
        totalen[sleutel].totaal += regel.hoeveelheid * n;
      });
    });
  });
  return Object.keys(totalen).map(function (k) { return totalen[k]; })
    .sort(function (a, b) { return a.sleutel < b.sleutel ? -1 : (a.sleutel > b.sleutel ? 1 : 0); })
    .map(function (t) { return { ingredient: t.ingredient, eenheid: t.eenheid, totaal: Math.round(t.totaal * 100) / 100 }; });
}

// Aantal deegballen = aantal pizza's in niet-geannuleerde bestellingen.
function deegballen(bestellingen) {
  var totaal = 0;
  (bestellingen || []).forEach(function (b) {
    if (!b || b.status === 'geannuleerd') return;
    totaal += Number(b.aantal) || 0;
  });
  return totaal;
}

// '06 12345678' + tekst -> 'https://wa.me/31612345678?text=…'; geen geldig 06-nummer -> null.
function whatsappLink(telefoon06, tekst) {
  var nummer = leesTelefoon_(telefoon06);
  if (nummer === null) return null;
  return 'https://wa.me/31' + nummer.slice(1) + '?text=' + encodeURIComponent(tekst === undefined || tekst === null ? '' : String(tekst));
}
