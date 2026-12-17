# Handleiding pizza-avond (voor Rienk en Edwin)

## Voor de avond: de Sheet invullen
Open de Google Sheet van de pizza-avond. Je werkt in twee tabbladen.

**Tabblad Edities** (één rij per avond)
- `titel`, `datum`, `adres` (Palmkool 31) en `contactEmail`.
- `eersteKwartier` en `laatsteKwartier`: wanneer mensen kunnen afhalen (bijvoorbeeld 17:00 en 19:15).
- `bestellenTot`: tot wanneer er besteld kan worden.
- `tikkieUrl`: de link van de open Tikkie. Plak hem daar. Begint met `https://`.
- `zachteGrens` en `hardeGrens`: hoeveel pizza's per kwartier (normaal 20 en 30). `maxPerBestelling`: normaal 8.
- Zet `actief` op **TRUE**. Er mag maar één rij actief zijn.

**Tabblad Menu** (één rij per pizza)
- `naam`, `omschrijving` en `prijs` in euro's (`9` of `9,50`).
- `uitgelicht` TRUE geeft de pizza een geel vlak (de bambini).
- `actief` FALSE haalt een pizza van het menu.
- `volgorde`: het cijfer bepaalt de volgorde.
- Het veld `editie` moet bij elke pizza dezelfde code zijn als in het tabblad Edities.

Open daarna de bestelpagina en kijk of alles klopt.

## Het keukenscherm op de iPad
1. Open in Safari: `https://pizzawestvaartpark.github.io/keuken.html`
2. Tik op het deelicoon (vierkantje met pijl) en dan op **Zet op beginscherm**. Daarna kun je hem openen als een app.
3. Tik op **Inloggen met Google** en kies je account. Je blijft 30 dagen ingelogd. Staat je account niet op de lijst, dan zie je "Dit Google-account heeft geen toegang tot de keuken." Met **Uitloggen** (bovenaan) log je weer uit.
4. Zet de iPad op de lader en zet de automatische vergrendeling uit (Instellingen, Beeldscherm en helderheid).

## Iemand toevoegen of weghalen (tabblad Keukenleden)
1. Open de Sheet en ga naar het tabblad `Keukenleden`.
2. Zet op een nieuwe rij het Gmail- of Google-adres bij `email` (met of zonder hoofdletters, dat maakt niet uit) en een naam bij `naam`.
3. Zet `actief` op **TRUE**. De persoon kan nu inloggen; dat kan meteen.
4. Weghalen: zet `actief` op **FALSE** (of verwijder de rij). Wie al ingelogd was, wordt bij de eerstvolgende actie uitgelogd.
5. iPad kwijt? Zet de persoon in `Keukenleden` op `actief` FALSE: die iPad komt er direct niet meer in. Wil je echt iedereen uitloggen, verwijder dan de scripteigenschap `SESSIE_GEHEIM` in Apps Script (Projectinstellingen); er komt vanzelf een nieuwe en iedereen moet opnieuw inloggen.
6. Zet nooit persoonlijke adressen in de repo of in een chat; ze horen alleen in de Sheet.

## Betalingen afvinken
1. Open de Tikkie-app of de Tikkie-pagina. Daar zie je wie betaald heeft.
2. Tik in het keukenscherm op **Nog niet betaald**. Je ziet een lijst.
3. Zoek de naam en het bedrag uit de Tikkie in de lijst. Of gebruik het bestelnummer (P-001) als de betaler dat erbij zette.
4. Tik op **Betaald** bij die bestelling. Klopt het toch niet? Tik op **Toch niet betaald**.

## Wat de knoppen doen
- **Betaald** / **Toch niet betaald**: zet het vinkje voor betaling aan of uit.
- **Gaat de oven in**: de bestelling staat nu in de oven.
- **Opgehaald**: de buur heeft de pizza's meegenomen.
- **Annuleer**: de bestelling vervalt. Je moet even bevestigen.
- **Nog niet betaald**: toont alleen wie nog niet betaald heeft.
- **Bestelling toevoegen**: voor iemand die ter plekke bestelt of belt. Kies pizza's en een kwartier.
- **Bedankmail naar iedereen**: zie hieronder.

Bovenaan staan de totalen: aantal bestellingen, pizza's, ontvangen en nog open bedrag.

## Veel bestellingen tegelijk annuleren
Is er een stapel nepbestellingen binnengekomen? Dat kan sneller in de Sheet dan op de iPad.
1. Open het tabblad **Bestellingen**.
2. Zet in de kolom `status` van elke nepbestelling **geannuleerd** (kopieer de cel naar beneden).
3. Geannuleerde bestellingen tellen niet meer mee voor de plekken per kwartier, voor de totalen en voor de limiet van twee bestellingen per telefoonnummer of e-mailadres.

De site laat per telefoonnummer en per e-mailadres maximaal twee bestellingen toe en maximaal 15 bestellingen per 10 minuten. Wil iemand echt meer bestellen, voeg dat dan toe met **Bestelling toevoegen** op het keukenscherm; die limiet geldt daar niet.

## De bedankmail
De dag erna: druk op **Bedankmail naar iedereen** en bevestig met **Ja, versturen**. Iedereen die zijn pizza's heeft opgehaald en een e-mailadres heeft opgegeven, krijgt een bedankmail. Niemand krijgt hem twee keer.

## Opruimen
Bestellingen worden automatisch **31 dagen na de avond** verwijderd uit de Sheet. Daar hoef je niets voor te doen.

## Een nieuwe avond maken
1. Tabblad **Edities**: maak een nieuwe rij, bijvoorbeeld met `editie` `2027-02`. Vul alle velden in.
2. Tabblad **Menu**: maak de pizza's voor de nieuwe avond. Kopieer de oude menurijen, zet de nieuwe editiecode in de kolom `editie` en pas prijzen aan.
3. Zet de nieuwe rij op `actief` **TRUE** en de oude rij op **FALSE**.
4. Open de bestelpagina en kijk of hij klopt. De flyer en de QR-code blijven hetzelfde.
