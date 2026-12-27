// De vlam met de pizzapunt die bij een pizza hoort (afbeeldingen/vlam-<id>.svg), voor "Gemaakt voor" en het bakoverzicht.
// Een nieuwe vlam: zet het bestand in afbeeldingen/ en voeg de id hier toe. Pizza's zonder eigen vlam krijgen de kale vlam.
var VLAMMEN = { 'margherita': 'margherita', 'pittige-salami': 'pittige-salami', 'diavola': 'pittige-salami', 'tonijn': 'tonijn', 'salsiccia': 'salsiccia',
  'vega': 'vega', 'bianca-prosciutto': 'bianca-prosciutto', 'prosciutto-funghi': 'bianca-prosciutto', 'marinara': 'marinara', 'bambini': 'bambini' };
function vlamVan(id) {
  return 'afbeeldingen/vlam' + (Object.prototype.hasOwnProperty.call(VLAMMEN, id) ? '-' + VLAMMEN[id] : '') + '.svg';
}
