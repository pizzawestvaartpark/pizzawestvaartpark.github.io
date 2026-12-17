// Menuregels: leest de Menu-rijen uit de Sheet. Verwacht dat geld.js en hulp.js ook geladen zijn.

// rijen: objecten met de kolomnamen uit het tabblad Menu; editie: bv. '2027-01'.
// -> { pizzas: [{ id, naam, omschrijving, prijsCenten, uitgelicht }], meldingen: [tekst] }
function leesMenu(rijen, editie) {
  var pizzas = [];
  var meldingen = [];
  var gezien = {};
  (rijen || []).forEach(function (rij, index) {
    if (String(rij.editie === undefined || rij.editie === null ? '' : rij.editie).trim() !== String(editie).trim()) return;
    if (!leesJaNee(rij.actief, false)) return;
    var id = String(rij.id === undefined || rij.id === null ? '' : rij.id).trim();
    if (id === '') {
      meldingen.push('Een menuregel zonder id is overgeslagen.');
      return;
    }
    if (gezien[id]) {
      meldingen.push('Pizza "' + id + '" staat twee keer in het menu; de tweede is overgeslagen.');
      return;
    }
    var prijsCenten = euroNaarCenten(rij.prijs);
    if (prijsCenten === null) {
      meldingen.push('Pizza "' + id + '" heeft geen geldige prijs en is daarom niet bestelbaar.');
      return;
    }
    gezien[id] = true;
    var volgorde = leesGetal(rij.volgorde, null);
    pizzas.push({
      pizza: {
        id: id,
        naam: String(rij.naam === undefined || rij.naam === null ? '' : rij.naam).trim(),
        omschrijving: String(rij.omschrijving === undefined || rij.omschrijving === null ? '' : rij.omschrijving).trim(),
        prijsCenten: prijsCenten,
        uitgelicht: leesJaNee(rij.uitgelicht, false)
      },
      volgorde: volgorde === null ? Infinity : volgorde,
      index: index
    });
  });
  pizzas.sort(function (a, b) { return a.volgorde === b.volgorde ? a.index - b.index : (a.volgorde < b.volgorde ? -1 : 1); });
  return { pizzas: pizzas.map(function (p) { return p.pizza; }), meldingen: meldingen };
}
