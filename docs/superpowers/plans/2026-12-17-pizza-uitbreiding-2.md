# Pizza-avond Uitbreiding 2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Receptenboek met ingrediënten/allergenen, maximum per avond, betaalherinnering, inkooplijst, zelf wijzigen/annuleren, interesse-lijst, live dashboard en WhatsApp-bericht — en alle beheer vanuit de keuken (hamburgermenu), zodat de Sheet alleen opslag is.

**Architecture:** Zelfde opzet als het basisplan (`docs/superpowers/plans/2026-12-17-pizza-avond.md`): pure regels in `regels/`, Apps Script-handlers met `deps` in `apps-script/`, statische site in `site/`. Nieuwe regels in nieuwe bestanden; bestaande gedrag blijft werken met de bestaande Sheet (migratie door `installeer()`).

**Spec:** `docs/ontwerp/2026-12-17-pizza-avond-design.md`, secties "Uitbreiding 2" en "Alles beheren vanuit de Keuken".

## Global Constraints
- Alle Global Constraints van het basisplan gelden (centen, Nederlands, geen dieetwens/e-mail/telefoon/naam in logs of foutmeldingen, geen geheimen in de repo, geen persoonsgegevens in localStorage, textContent i.p.v. innerHTML, Apps Script-compatibel ES5-script op het hoogste niveau, tests via `test/hulp/laad.js` met altijd `regels/hulp.js`).
- Alle schrijvende acties (publiek én keuken) in `deps.metSlot`.
- EU-14 allergenen, exact deze sleutels en labels: `gluten` Gluten, `schaaldieren` Schaaldieren, `ei` Ei, `vis` Vis, `pinda` Pinda, `soja` Soja, `melk` Melk, `noten` Noten, `selderij` Selderij, `mosterd` Mosterd, `sesam` Sesam, `sulfiet` Sulfiet, `lupine` Lupine, `weekdieren` Weekdieren.
- Bestaande Sheet mag geen data verliezen: `installeer()` voegt ontbrekende tabbladen en kolommen toe (achteraan), wist niets.
- Menu blijft achterwaarts compatibel: kolom `id` in Menu = recept-id. Een menuregel zonder bestaand recept gebruikt zijn eigen `naam`/`omschrijving` (geen allergenen, wel een instellingsmelding).
- Keukenleden: alleen `@`-adressen, kleine letters; de ingelogde gebruiker kan zichzelf niet verwijderen of deactiveren; er blijft altijd minstens één actief lid.

## Datamodel (nieuw/gewijzigd)
| Tabblad | Kolommen |
|---|---|
| `Ingredienten` (nieuw) | `ingredient`, `eenheid` (g/ml/stuk), `allergenen` (kommagescheiden sleutels), `opmerking` |
| `Recepten` (nieuw) | `id`, `naam`, `categorie` (Klassiek / Deluxe special / Kinderen), `dieet` (vegan / vega / leeg), `omschrijving`, `ingredienten` (bv. `pizzadeeg 1; San Marzano tomatensaus 80; fior di latte mozzarella 100`), `actief` |
| `Menu` | bestaand + niets nieuws; `id` verwijst naar `Recepten.id`; `naam`/`omschrijving` mogen leeg (dan uit recept) |
| `Edities` | + `maxPizzas` (leeg = geen maximum) |
| `Bestellingen` | + `sleutelHash`, `herinnerdOp` (ISO), `interesse` (TRUE/FALSE) |
| `Interesse` (nieuw) | `email`, `naam`, `sinds` (ISO), `sleutelHash`, `actief` |

Startvulling recepten/ingrediënten (in `setup.js`, alleen als de tabbladen leeg zijn): de 15 recepten uit het ontwerp-bericht van Rienk (zie bijlage onderaan) + `bambini` (Pizza bambini: kleine pizza met tomaat en mozzarella, categorie Kinderen, vega). Recept-id's: `marinara`, `margherita`, `dolce-verde`, `funghi`, `salami`, `diavola`, `prosciutto-funghi`, `prosciutto-crudo`, `pollo`, `gehakt`, `bianca-tartufo`, `pesto-pomodori`, `asperge-deluxe`, `salsiccia-friarielli`, `salsiccia-funghi-truffel`, `bambini`. Hoeveelheden zijn schattingen (pizzadeeg 1 stuk; saus 80 g; mozzarella 100 g; vlees 50 g; groente 40 g; kaas-topping 15 g; kruiden 2 g; sauzen/olie 10 g). Allergenen-startwaarden: pizzadeeg gluten; mozzarella/Parmezaanse kaas/ricotta/crème fraîche melk; basilicumpesto melk,noten; gekookt ei ei; balsamicostroop sulfiet; salami/salsiccia/gehakt/kip `opmerking: etiket controleren`. Overige: geen.

## Review Focus
1. Wijzigen via de link terwijl het kwartier of de avond inmiddels vol is → wijziging geweigerd met nette melding; oude bestelling blijft ongewijzigd.
2. Recept verwijderd/gedeactiveerd terwijl het op het menu van een actieve avond staat → menuregel valt weg van de bestelpagina met instellingsmelding; bestaande bestellingen blijven leesbaar (naam uit bestelling-snapshot of id).
3. Ingrediëntenregel met typfout (`mozarella 100`, `basilicum`, `saus 80g`) → regel geaccepteerd waar mogelijk (`80g` → 80), onbekend ingrediënt geeft een melding in het receptenboek, geen crash.
4. Twee keukenleden bewerken tegelijk het menu → laatste schrijft wint, geen corrupte rijen (alles in het lock, per rij bijwerken op sleutel).
5. Betaalherinnering twee keer kort na elkaar → tweede keer 0 mails (12-uursregel).

---

### Task 10: Regels voor recepten, allergenen, inkoop, maximum en WhatsApp
**Files:** Create `regels/recepten.js`, `regels/inkoop.js`, `test/recepten.test.js`, `test/inkoop.test.js`; Modify `regels/editie.js` (+`maxPizzas`), `regels/capaciteit.js` (+`resterendePizzas`).
**Produces:**
- `ALLERGENEN` (lijst `{sleutel,label}` in EU-14-volgorde, exact zoals Global Constraints).
- `leesIngredienten(rijen) -> { lijst: [{ingredient, sleutel(lowercase getrimd), eenheid, allergenen:[sleutel]}], meldingen }`.
- `parseIngredientRegels(tekst) -> { regels: [{ingredient, hoeveelheid:number}], meldingen }` (`;`-gescheiden; laatste token getal, `80g`/`80 g`/`80,5` toegestaan; zonder getal → hoeveelheid 1 + melding).
- `leesRecepten(rijen, ingredienten) -> { recepten: [{id, naam, categorie, dieet, omschrijving, regels, allergenen:[sleutel], actief}], meldingen }` — allergenen = unie van ingrediënten, gesorteerd in EU-14-volgorde; onbekend ingrediënt → melding.
- `menuUitRecepten(menuRijen, recepten, editieCode) -> { pizzas: [{id, naam, omschrijving, prijsCenten, uitgelicht, categorie, dieet, allergenen}], meldingen }` (vervangt `leesMenu` als bron; `leesMenu` blijft bestaan en wordt hergebruikt voor prijs/volgorde/actief).
- `allergenenTekst(sleutels) -> 'Gluten, Melk'`.
- `inkooplijst(bestellingen, recepten) -> [{ingredient, eenheid, totaal}]` gesorteerd op naam, alleen niet-geannuleerd; + `deegballen(bestellingen) -> number`.
- `resterendePizzas(editie, bestellingen) -> number|null` (null zonder maximum).
- `whatsappLink(telefoon06, tekst) -> 'https://wa.me/316…?text=…'` (null zonder geldig 06-nummer).
- [ ] TDD met tests voor elke functie incl. Review Focus 3; commit "Regels: recepten, allergenen, inkoop, maximum, WhatsApp".

### Task 11: Opslag, migratie en publieke uitbreidingen
**Files:** Modify `apps-script/setup.js` (tabbladen/kolommen + startvulling, migratie zonder dataverlies), `apps-script/opslag.js` (lezen/schrijven nieuwe tabbladen, rij bijwerken op sleutel, rij toevoegen/verwijderen), `apps-script/publiek.js`, `apps-script/sjablonen.js`; Create `apps-script/eigen.js` (zelf wijzigen), tests.
- Config gebruikt `menuUitRecepten`; menu-items krijgen `categorie`, `dieet`, `allergenen` (labels). Config krijgt `resterend` (null of getal).
- Bestellen: `UITVERKOCHT` als aantal > resterend (in het lock). Optioneel veld `interesse:true` → rij in Interesse (dubbel e-mailadres: niet dubbel toevoegen) met eigen sleutel.
- Elke bestelling krijgt een sleutel (24 tekens, `deps.willekeurig()`), opgeslagen als `sleutelHash` (`deps.hash`). Bevestigingsmail bevat `{siteUrl}?bestelling={nummer}&sleutel={sleutel}` (siteUrl uit tabblad Instellingen, sleutel `siteUrl`; leeg → geen link).
- `eigenBekijken {nummer, sleutel}`, `eigenWijzigen {nummer, sleutel, pizzas, kwartier, dieetwens}`, `eigenAnnuleren {nummer, sleutel}` — sleutelcontrole constant-time op hash; fout → `ONBEKEND` (geen onderscheid tussen nummer/sleutel fout); na `bestellenTot` wijzigen/annuleren → `GESLOTEN`; capaciteit/maximum tellen de eigen oude bestelling niet mee; mail na wijziging/annulering; betaald + annuleren → `BETAALD` (melding contact).
- `afmelden {sleutel}` → Interesse-rij `actief` FALSE.
- Rate limit: eigen-acties max 30 per 10 min globaal (cache), anders `DRUK`.
- [ ] TDD incl. Review Focus 1 en 2; commit.

### Task 12: Keuken-API voor beheer, dashboard, herinnering
**Files:** Create `apps-script/beheer.js`, `test/beheer.test.js`; Modify `apps-script/keuken.js` (routing, WhatsApp-link in overzicht, herinnering).
- Alle acties vereisen een geldige sessie en lopen in het lock: `beheerLees` (alles voor de beheerschermen: edities, recepten, ingredienten, menu per editie, keukenleden, interesse-aantal, ALLERGENEN, meldingen), `beheerEditieOpslaan`, `beheerEditieActief {editie}` (precies één actief), `beheerReceptOpslaan`, `beheerReceptActief`, `beheerIngredientOpslaan`, `beheerIngredientVerwijderen` (geweigerd als in gebruik), `beheerMenuOpslaan {editie, regels:[{id, prijs, uitgelicht, actief, volgorde}]}`, `beheerLidOpslaan`, `beheerLidActief` (zelf/laatste actief → geweigerd), `beheerInteresseLijst` (e-mailadressen van actieve interesse), `keukenDashboard` (verkocht, maximum, omzetCenten, ontvangenCenten, openCenten, perPizza, perKwartier {bezet, zacht, hard}, inkooplijst, deegballen, drukstKwartier), `keukenHerinner` (Review Focus 5; antwoord `{ok, verstuurd}`).
- Validatie met dezelfde regels als de site (valideerEditie, parseIngredientRegels); fouten per veld terug; logregels alleen `beheer` + actie + id.
- `keukenOverzicht` krijgt per bestelling `whatsapp` (link of null) met tekst "Hoi {naam}! Je pizza's ({nummer}) gaan nu de oven in 🍕 Over een paar minuten liggen ze klaar bij {adres}." en per bestelling `herinnerdOp`.
- [ ] TDD incl. Review Focus 4 en 5; commit.

### Task 13: Bestelpagina-uitbreidingen
**Files:** Modify `site/index.html`, `site/bestellen.js`, `site/stijl.css`; Create `site/eigen.js` (of in bestellen.js).
- Per pizza: dieet-label (vegan/vega), allergenen "Bevat: Gluten, Melk"; groepering per categorie (Klassiek, Deluxe specials, Kinderen) met kleine koppen in de huisstijl.
- "Nog N pizza's beschikbaar" (≤ 20), "Uitverkocht" (0, formulier uit), melding `UITVERKOCHT`.
- Vinkje "Mail me als er weer een pizza-avond is" (standaard uit); privacyregel uitgebreid: "…Wil je bericht over een volgende avond, dan bewaren we je e-mailadres tot je je afmeldt."
- `?bestelling=…&sleutel=…` → scherm "Jouw bestelling" (bekijken, wijzigen met hetzelfde formulier vooringevuld, annuleren met bevestiging op het scherm). Na wijzigen de sleutel uit de adresbalk halen met `history.replaceState`. `?afmelden=…` → afmelden en bevestiging.
- Playwright-screenshots (390 en 1024 breed) via `npm run lokaal`; commit.

### Task 14: Keuken met hamburgermenu en beheerschermen
**Files:** Modify `site/keuken.html`, `site/keuken.js`, `site/stijl.css`; Create `site/beheer.js` (schermen), eventueel `site/dashboard.js`.
- Hamburgermenu (knop linksboven, paneel met de schermen uit het ontwerp: Avond, Dashboard, Menu van de avond, Receptenboek, Ingrediënten, Avonden, Keukenleden, Interesse, Uitloggen). Huidig scherm in de URL-hash (`#dashboard`) zodat herladen op hetzelfde scherm blijft.
- Avond: bestaand scherm + "Gaat de oven in" opent ook `whatsapp`-link (window.open in de klik-handler) + knop "Stuur betaalherinnering" bij "Nog niet betaald" (bevestiging op het scherm, toon aantal verstuurd).
- Dashboard: kaarten + balkjes per kwartier (CSS) + inkooplijst-tabel, ververst elke 30 s.
- Beheerschermen: lijsten met "Bewerken"/"Nieuw", formulieren met veldfouten; allergenen als aanvinklijst; ingrediëntregels als herhaalbare rijen (ingrediënt kiezen uit lijst + hoeveelheid); Menu van de avond: per recept aan/uit, prijs, uitgelicht, volgorde (omhoog/omlaag).
- iPad-vriendelijk (tikvlakken ≥ 44 px), geen alert/confirm, alles via textContent.
- Playwright-screenshots van elk scherm via `npm run lokaal` (voorbeelddata met recepten); commit.

### Task 15: Docs en lokale voorbeelddata
**Files:** Modify `scripts/lokaal.mjs` (voorbeelddata recepten/ingrediënten/interesse), `docs/handleiding-avond.md` (alles via de keuken; allergenen controleren op etiket; WhatsApp-knop), `docs/online-zetten.md` (nieuwe versie van de implementatie; `siteUrl` in Instellingen).
- [ ] commit.

## Bijlage: recepten van Rienk (17-12)
Klassiek: Marinara (vegan) — San Marzano tomatensaus, knoflook, oregano · Margherita (vega) — San Marzano tomatensaus, fior di latte mozzarella, basilicum · Dolce Verde (vega) — tomatensaus, mozzarella, gegrilde courgette, honing, Parmezaanse kaas, rucola · Funghi (vega) — tomatensaus, mozzarella, kastanjechampignons, basilicum · Salami — tomatensaus, mozzarella, salami Milano, rode ui, ricotta · Diavola — tomatensaus, mozzarella, pikante salami, groene peper, hot honey · Prosciutto Cotto e Funghi — tomatensaus, mozzarella, Prosciutto Cotto (gekookte ham), kastanjechampignons · Prosciutto Crudo — tomatensaus, mozzarella, Prosciutto Crudo, rucola, Parmezaanse kaas, balsamicostroop · Pollo — tomatensaus, mozzarella, gekruide kip, paprika, rode ui · Gekruid gehakt — tomatensaus, mozzarella, gekruid rundergehakt, rode ui, groene paprika.
Deluxe specials: Bianca Tartufo e Funghi (vega) — ricotta, mozzarella, kastanjechampignons, truffelsalsa · Pesto e Pomodori Secchi (vega) — basilicumpesto, mozzarella, zongedroogde tomaten, ricotta, Parmezaanse kaas, basilicum · Asperge Deluxe — crème fraîche met citroenrasp, mozzarella, groene asperges, pancetta, gekookt ei, Parmezaanse kaas · Salsiccia e Friarielli — mozzarella, Italiaanse salsiccia (Napolitaanse worst), friarielli (Napolitaanse broccoli), Parmezaanse kaas, pittige olie · Salsiccia e Funghi Truffel — mozzarella, Italiaanse salsiccia, kastanjechampignons, truffelsalsa.
(Alle "tomatensaus" = San Marzano tomatensaus, alle "mozzarella" = fior di latte mozzarella.)
