// Vrijstaande foto's op de plank (afbeeldingen/plank-<id>.webp) met de plek van de ingrediënten, voor de grote pizza op de bestelpagina.
// Een punt: [naam, x, y (0 tot 1 op de foto), kant van de naam ('l' of 'r'), hoogte van de naam (0 tot 1), woord].
// Het punt verschijnt alleen als `woord` (of een van de woorden, met | ertussen) in de omschrijving van het recept staat: verandert het recept, dan verdwijnt het lijntje.
var PLANKEN = {
  'margherita': [['Fior di latte', .31, .34, 'l', .2, 'fior di latte'], ['San Marzano tomaat', .74, .33, 'r', .22, 'tomatensaus'], ['Basilicum', .64, .5, 'r', .66, 'basilicum']],
  'pittige-salami': [['Rode ui', .335, .36, 'l', .18, 'rode ui'], ['Basilicum', .41, .6, 'l', .7, 'basilicum'], ['Salame piccante', .7, .33, 'r', .22, 'salame|salami'], ['Fior di latte', .57, .62, 'r', .72, 'fior di latte']],
  'tonijn': [['Tonijn', .315, .32, 'l', .18, 'tonijn'], ['Fior di latte', .23, .53, 'l', .66, 'fior di latte'], ['Rode ui', .575, .3, 'r', .2, 'rode ui'], ['San Marzano tomaat', .71, .61, 'r', .72, 'tomatensaus']],
  'salsiccia': [['Rode ui', .275, .325, 'l', .18, 'rode ui'], ['Groene paprika', .27, .56, 'l', .7, 'groene paprika'], ['Salsiccia', .555, .325, 'r', .2, 'salsiccia|worst'], ['Fior di latte', .49, .52, 'r', .72, 'fior di latte']],
  'vega': [['Basilicum', .44, .37, 'l', .2, 'basilicum'], ['Kastanjechampignons', .4, .62, 'l', .72, 'champignons'], ['Groene paprika', .66, .39, 'r', .22, 'groene paprika'], ['Rode ui', .65, .57, 'r', .7, 'rode ui']],
  'bianca-prosciutto': [['Kastanjechampignons', .31, .49, 'l', .26, 'champignons'], ['Prosciutto Cotto', .39, .62, 'l', .72, 'prosciutto cotto|ham\\b'], ['Rode ui', .585, .21, 'r', .16, 'rode ui'], ['Mascarpone', .6, .5, 'r', .68, 'mascarpone']],
  'bambini': [['San Marzano tomaat', .39, .33, 'l', .22, 'tomatensaus'], ['Fior di latte', .52, .35, 'r', .24, 'fior di latte']]
};
