// Bakvolgorde: per kwartier de nog te bakken pizza's opgeteld per soort. Puur, voor het keukenscherm.

// kwartieren: uit het keukenoverzicht. Alleen status 'besteld' telt: in de oven, klaar, opgehaald en geannuleerd niet meer.
// -> [{ kwartier, label, totaal, soorten: [{ id, naam, aantal, metDieet, bestellingen: [{ nummer, aantal, dieet }] }], dieet: [{ nummer, tekst, pizzas }] }]
function bakOverzicht(kwartieren) {
  var uit = [];
  (kwartieren || []).forEach(function (k) {
    var soorten = [];
    var perNaam = {};
    var dieet = [];
    var totaal = 0;
    (k.bestellingen || []).forEach(function (b) {
      if (b.status !== 'besteld') return;
      var heeftDieet = !!b.dieetwens;
      if (heeftDieet) dieet.push({ nummer: b.nummer, tekst: b.dieetwens, pizzas: b.pizzas });
      (b.pizzas || []).forEach(function (p) {
        var aantal = Number(p.aantal) || 0;
        if (aantal <= 0) return;
        // een pizza met extra's is een eigen soort
        var extras = p.extras || [];
        var sleutel = [p.naam].concat(extras).join(' + ');
        var s = Object.prototype.hasOwnProperty.call(perNaam, sleutel) ? perNaam[sleutel] : null;
        if (!s) { s = perNaam[sleutel] = { naam: p.naam, extras: extras, aantal: 0, metDieet: 0, bestellingen: [] }; if (p.id) s.id = p.id; soorten.push(s); }
        s.aantal += aantal;
        if (heeftDieet) s.metDieet += aantal;
        s.bestellingen.push({ nummer: b.nummer, aantal: aantal, dieet: heeftDieet });
        totaal += aantal;
      });
    });
    if (!totaal) return;
    // dezelfde pizza onder elkaar: eerst op totaal per naam, dan zonder extra's voor met
    var perPizza = {};
    soorten.forEach(function (s) { perPizza[s.naam] = (perPizza[s.naam] || 0) + s.aantal; });
    soorten.sort(function (a, b) {
      return perPizza[b.naam] - perPizza[a.naam] || (a.naam < b.naam ? -1 : (a.naam > b.naam ? 1 : 0)) || a.extras.length - b.extras.length;
    });
    uit.push({ kwartier: k.kwartier, label: k.label, totaal: totaal, soorten: soorten, dieet: dieet });
  });
  return uit;
}
