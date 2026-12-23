# Pizza-avond Westvaartpark — ontwerp

Datum: 17 december 2026 · Avond: zaterdag 23 januari 2027

## Waarom en wat

Rienk en Edwin bakken op één avond pizza's voor de buurt, in de tuin van Rienk. Buren bestellen vooraf, kiezen een ophaalkwartier en betalen vooraf. Op de avond werken Rienk en Edwin vanaf een iPad in de keuken: ze zien wat er in welk kwartier de oven in moet, wie een dieetwens heeft en wie nog niet heeft betaald, en ze sturen met één knop een bericht.

**Gelukt als:** de ovens de hele avond goed gevuld zijn maar nooit overvol, elke dieetwens in de keuken opvalt, en jullie na afloop zonder gedoe weten wie er nog moet betalen.

**Niet-doelen:** bezorgen; zelf een pizza samenstellen; betalen met een directe iDEAL-koppeling; accounts voor buren.

**Anti-doelen (dan is het mislukt, ook als het technisch werkt):**
- meer pizza's in een kwartier dan de ovens aankunnen;
- een dieetwens die in de keuken over het hoofd wordt gezien;
- gezondheidsinformatie (allergie, dieet) in mails of logboeken.

## Randvoorwaarden

- Twee ovens, elk maximaal 2 pizza's tegelijk, liefst 1. Een pizza bakt in 90 seconden.
- Grens: zacht 2 pizza's per 90 seconden, hard 3. Per kwartier is dat **zacht 20, hard 30** pizza's.
- Menu: 6 pizza's met elk een eigen prijs (Margherita t/m Pizza Bambini). Namen en prijzen staan nog niet vast, dus ze komen in een instelbare lijst.
- Alleen afhalen.
- Vooraf betalen via **één open Tikkie**: de buur vult zelf het bedrag in.
- Alles in een **eigen, nieuw Google-account** (dus niet onswestvaartpark@gmail.com) en een **nieuw, eigen GitHub-project**.
- De rekenregels moeten later in versie 2.0 (Samen Doen) als bestelmodule terug te gebruiken zijn.
- Gratis diensten.

## Aanpakken

| Aanpak | Voordeel | Nadeel | Keuze |
|---|---|---|---|
| **A. Kopie van de Burendag-opzet**: webpagina op Cloudflare Pages, Google Apps Script als achterkant, een Google Sheet als opslag, met de rekenregels in een losse map | Bewezen opzet die we kennen; gratis; menu en tijden aanpasbaar in de Sheet | Twee onderdelen om online te zetten | **Gekozen** |
| B. Bouwen in het nieuwe platform Samen Doen | Meteen in versie 2.0 | Nog niet live, nog geen DPIA, geen bestel- of tijdvakfuncties; vertraagt het kasboek | Afgevallen |
| C. Google Formulier + Tikkie | Snel | Geen ovenplanning, geen keukenscherm, geen knoppen voor berichten | Afgevallen |

## Wat de buur ziet

Een bestelpagina, te openen via een QR-code op een flyer of een link in de buurt-app.

```
🍕 Pizza-avond Westvaartpark — za 23 januari
Margherita          € 9,00   [−] 0 [+]
...
Pizza Bambini       € 6,00   [−] 1 [+]
Echte dieetwens of allergie? [..............]
  (Verder passen we niets aan.)
Naam [....]  E-mail [....]  Telefoon [....]
Ophalen tussen:  ( ) 17:00–17:15  ( ) 17:15–17:30  ...
Totaal: € 24,00        [Bestellen]
```

- Er worden alleen kwartieren getoond waar de hele bestelling nog in past, gerekend met de zachte grens (20).
- Na het bestellen volgt een bedankpagina en een bevestigingsmail met:
  - het bestelnummer (bijvoorbeeld P-023);
  - de pizza's;
  - het ophaalkwartier;
  - het totaalbedrag;
  - de Tikkie-knop met de tekst "Betaal € 24,00 en zet je naam of P-023 erbij".
- De mail herhaalt de dieetwens niet. Er staat alleen "dieetwens doorgegeven".
- Wijzigen of annuleren gaat via een mailtje aan jullie. De keuken past de bestelling dan aan.

## Wat jullie zien (iPad in de keuken)

Een keukenscherm waar je inlogt met Google (alleen accounts op de lijst `Keukenleden` in de Sheet).

```
17:15–17:30   12 / 20 pizza's      Te maken: 4× Margherita, 3× Salami, ...
 P-023  Jansen     2 pizza's   ⚠ GLUTENVRIJ    € 24  ✔ betaald   [Gaat de oven in] [Opgehaald]
 P-031  de Vries   3 pizza's                    € 31  ✖ open      [Betaald] [Gaat de oven in]
```

- **Per kwartier:**
  - de bestellingen;
  - de totalen per pizzasoort (handig voor het voorbereiden);
  - dieetwensen in het rood;
  - de betaalstatus.
- **Knoppen per bestelling:**
  - **Betaald**: afvinken na controle in Tikkie;
  - **Gaat de oven in**: stuurt de mail "je pizza's gaan nu de oven in";
  - **Opgehaald**: alleen een status, geen mail.
- **Knop "Bedankmail naar iedereen"**: stuurt "We hopen dat je het lekker vond" naar alle buren die hun pizza hebben opgehaald.
- **Lijst "Nog niet betaald"**, met naam, bestelnummer en bedrag.
- **Bestelling toevoegen** voor wie mondeling bestelt. Hier mag de keuken doorgaan tot de harde grens (30).

## Beheer in de Google Sheet

- **Tabblad Menu:** naam, prijs, korte omschrijving, aan/uit.
- **Tabblad Instellingen:**
  - datum;
  - eerste en laatste ophaalkwartier;
  - zachte en harde grens;
  - de Tikkie-link;
  - het moment waarop bestellen sluit;
  - de afzendernaam;
  - wie er in de keuken mag (tabblad `Keukenleden`).
- **Tabblad Bestellingen:** alles wat binnenkomt, ook leesbaar als reservekopie.

## Herbruikbaar voor versie 2.0

De rekenregels staan in een losse map (`regels/`) met gewone functies, zonder iets van Google:
- bestelling controleren;
- totaal in centen;
- ruimte per kwartier;
- bestelnummer.

Ze worden getest met Node, net als de `kern` van Samen Doen. In versie 2.0 kunnen ze één op één in `kern` worden opgenomen.

## Aanvullingen 17 december (na de flyer)

- **Meerdere avonden.** Dit is een pilot; er kunnen meer avonden komen. Elke avond is een *editie* met eigen datum, tijden, sluitmoment, menu, prijzen en Tikkie-link (tabblad Edities in de Sheet). Bestellingen horen bij een editie. De bestelpagina toont de editie die "actief" staat; staat er geen actief, dan toont ze "Er is nu geen pizza-avond gepland".
- **Huisstijl van de flyer.** Donkergroen (#163D2F), rood (#B5271A), geel (#F9C935), lichtgroen voor labels (#9FCF86), wit. Koppen in een dik schuin display-lettertype (Shrikhand), tekst in een rond schreefloos lettertype (Outfit), beide van Google Fonts. Pizza Bambini gemarkeerd in een geel vlak, net als op de flyer. Zin onder het menu: "Allergie? Geef het door bij je bestelling."
- **Menu zoals op de flyer:** Margherita, Marinara (vegan), Diavola, Prosciutto e funghi, Quattro formaggi, Pizza bambini, elk met omschrijving.
- **Adres openbaar.** Het afhaaladres (Palmkool 31) staat gewoon op de bestelpagina, de bedankpagina en in de mails; de flyer wordt daarop aangepast.
- **Webadres.** De bestelpagina komt op GitHub Pages: pizzawestvaartpark.github.io, via een gratis GitHub-organisatie "pizzawestvaartpark". GitHub Pages is gratis alleen voor openbare repo's, dus de repo is **openbaar**. Er staan geen geheimen in de code; keukenleden, OAuth-client-ID en Tikkie-link staan in de Sheet.
- **Google-account:** pizzawestvaartpark@gmail.com.

## Keuzes die ik heb gemaakt (graag even nakijken)

- Bestellen sluit **donderdag 21 januari om 23:59** (in te stellen).
- Ophaaltijden **17:00–19:30** als begin (in te stellen).
- Maximaal **8 pizza's per bestelling**.
- **Eén dieetwens-veld per bestelling**, niet per pizza.
- De repo komt in de organisatie: **pizzawestvaartpark/pizzawestvaartpark.github.io**, openbaar (zie hierboven).
- Een **test-** en een **live-versie**, net als bij de Burendag.
- Bestellingen worden **één maand na de avond** verwijderd.
- Bij betalen matchen jullie zelf op naam + bedrag in het Tikkie-overzicht. Het systeem toont daarvoor de lijst "Nog niet betaald".

## Wat Rienk nog moet regelen

1. Een nieuw Google-account aanmaken (bijvoorbeeld pizzawestvaartpark@gmail.com).
2. Een open Tikkie maken en de link doorgeven.
3. De menunamen en prijzen doorgeven. Dat mag later, ze staan in de Sheet.

## Uitbreiding 2 (17 december, avond)

Besluiten van Rienk: 1 max pizza's per avond, 2 receptenboek met ingrediënten en allergenen, 3 betaalherinnering, 4 inkooplijst, 5 zelf wijzigen/annuleren, 6 opt-in volgende avond, 7 real-time dashboard, 9 WhatsApp-bericht vanaf de iPad bij "Gaat de oven in". Geen testomgeving (8).

### Receptenboek (Sheet)
- **Ingredienten**: `ingredient`, `eenheid` (g/ml/stuk), `allergenen` (EU-14, kommagescheiden), `opmerking`. Eén regel per ingrediënt; allergenen staan dus één keer.
- **Recepten**: `id`, `naam`, `categorie` (Klassiek / Deluxe special / Kinderen), `dieet` (vegan / vega / leeg), `omschrijving` (tekst op de site), `ingredienten` (bv. `San Marzano tomatensaus 80; fior di latte mozzarella 100; basilicum 2`), `actief`.
- Deeg: elke pizza = 1 deegbal (vast ingrediënt "pizzadeeg", allergeen gluten), behalve als het recept zelf iets anders zegt.
- Allergenen van een pizza = vereniging van die van de ingrediënten. Op de site per pizza getoond ("Bevat: gluten, melk"); de lijst is een eerste opzet van Claude en moet op de etiketten gecontroleerd worden (tekst in de handleiding).
- **Menu** (per editie): `editie`, `recept`, `prijs`, `uitgelicht`, `actief`, `volgorde`, optioneel `naam`/`omschrijving` om het recept te overschrijven. Naam, omschrijving, dieet en allergenen komen uit het recept.
- Startvulling: alle 15 recepten van Rienk + Pizza bambini, hoeveelheden als schatting (te corrigeren).

### 1 Maximum per avond
- Edities krijgt `maxPizzas` (leeg = geen maximum). Telt alle niet-geannuleerde pizza's, ook keukenbestellingen. Bestelpagina toont bij ≤ 20 over "Nog N pizza's beschikbaar", bij 0 "Uitverkocht". Controle in het lock; nieuw antwoord `UITVERKOCHT`. De keuken mag erboven (melding, geen blokkade).

### 3 Betaalherinnering
- Knop in de keuken bij "Nog niet betaald": mailt iedereen die nog open staat (met e-mail) de Tikkie-link en het bedrag. Kolom `herinnerdOp`; niemand krijgt binnen 12 uur een tweede herinnering.

### 4 Inkooplijst
- Per ingrediënt: Σ (aantal pizza's van recept × hoeveelheid), plus aantal deegballen. Op het dashboard; telt niet-geannuleerde bestellingen.

### 5 Zelf wijzigen of annuleren
- Elke bestelling krijgt een geheime sleutel (willekeurig, 24 tekens; in de Sheet alleen de hash). De bevestigingsmail bevat een link `…/?bestelling=P-012&sleutel=…`.
- Daar ziet de buur zijn bestelling en kan hij tot `bestellenTot` pizza's/kwartier/dieetwens aanpassen of annuleren (capaciteit en maximum in het lock). Na `bestellenTot` alleen nog bekijken. Wijziging of annulering → bevestigingsmail. Betaalde bestellingen annuleren: melding "neem contact op voor terugbetaling".

### 6 Volgende pizza-avond
- Vinkje bij bestellen (standaard uit): "Mail me als er weer een pizza-avond is". Tabblad **Interesse** (`email`, `naam`, `sinds`, `sleutel-hash`). Blijft staan na de 31-dagen-opschoning; elke mail heeft een afmeldlink. Privacyregel op de site aangepast.

### 7 Dashboard
- `dashboard.html`, zelfde Google-login als de keuken, ververst elke 30 s: pizza's verkocht / maximum, omzet, ontvangen en open, per pizza aantallen, bezetting per kwartier (balkjes), inkooplijst, en na afloop drukste kwartier.

### 9 WhatsApp vanaf de iPad
- "Gaat de oven in" zet de status, stuurt de mail én opent WhatsApp (`https://wa.me/316…?text=…`) met: "Hoi {naam}! Je pizza's ({nummer}) gaan nu de oven in 🍕 Over een paar minuten liggen ze klaar bij {adres}." Jij tikt op verzenden. Zonder 06-nummer alleen de mail.

### Alles beheren vanuit de Keuken (besluit Rienk 17-12, 20:09)
De Sheet is alleen nog opslag; Rienk hoeft er niets in te doen. De keukenpagina (zelfde Google-login) krijgt een hamburgermenu met schermen:
- **Avond** — het bestaande keukenscherm (kwartieren, knoppen, WhatsApp, herinnering).
- **Dashboard** — live cijfers en inkooplijst (geen aparte pagina).
- **Menu van de avond** — recepten aan/uit zetten voor de gekozen avond, prijs, volgorde, uitgelicht.
- **Receptenboek** — recepten toevoegen, wijzigen, (de)activeren: naam, categorie, dieet, omschrijving, ingrediënten met hoeveelheid.
- **Ingrediënten** — naam, eenheid, allergenen (aanvinken uit de EU-14), opmerking.
- **Avonden** — edities aanmaken/wijzigen: datum, eerste/laatste kwartier, bestellen tot, zachte/harde grens, max per bestelling, max pizza's per avond, Tikkie-link, adres, contact; één avond op "actief" (bestellen open).
- **Keukenleden** — wie mag inloggen (e-mail, naam, actief). Je kunt jezelf niet verwijderen.
- **Interesse** — lijst van buren die een volgende avond willen horen; kopiëren van de e-mailadressen.
Alle wijzigingen lopen via de keuken-API (sessie verplicht, in het lock, gevalideerd, logregel zonder persoonsgegevens). De Sheet-tabbladen blijven leesbaar als reservekopie.

### Bijstellingen (Rienk 17-12, 20:33)
- De keuken (inloggen, beheerschermen, dashboard) werkt ook als er geen avond op actief staat; het Avond-scherm toont dan "Er staat nu geen pizza-avond op actief" met een knop naar Avonden.
- Categorieën worden nergens getoond (geen groepering op de bestelpagina, geen veld in het receptformulier); de kolom blijft ongebruikt.
- Het maximum per avond is alleen een optionele rem (Rienk draait de deegballen op basis van de bestellingen). De bestelpagina toont geen "nog N beschikbaar", alleen "Helaas, de pizza's zijn op." als de rem bereikt is.

## Mailteksten aanpassen

De keuken kan onder Instellingen → Mails van elk van de zes mails (bevestiging, wijziging, annulering, oven, bedankt, herinnering) het onderwerp en de vrije tekst aanpassen.

- **Opslag.** In het bestaande tabblad `Instellingen` (sleutel/waarde), met de sleutels `mail.<soort>.onderwerp` en `mail.<soort>.tekst`. Leeg of ontbrekend = de standaardtekst in `MAIL_SOORTEN_` (`apps-script/sjablonen.js`). Er is geen nieuw tabblad, dus geen `installeer` nodig. Opslaan van de standaardtekst of een lege waarde wist de aanpassing.
- **Wat vast blijft.** Onder de tekst komen altijd automatisch de pizza's, het totaal, ophalen + adres, de betaalregel met de Tikkie-link, de persoonlijke wijzig-link, de afmeldlink en "Dieetwens doorgegeven: ja/nee". De dieetwens zelf staat nooit in een mail. De kop in de mail ligt vast.
- **Plaatshouders.** `{naam}`, `{nummer}`, `{totaal}`, `{ophalen}`, `{adres}`, `{datum}` (bijv. "za 23 januari 2027") en `{contact}`. Een onbekende plaatshouder wordt bij opslaan geweigerd met een melding die de plaatshouder noemt. Onderwerp maximaal 150 tekens en één regel; tekst maximaal 2000 tekens.
- **Veiligheid.** De tekst en de ingevulde waarden worden HTML-geëscaped; een lege regel is een nieuwe alinea, een enkele regelovergang is `<br>`. Het onderwerp is gewone tekst (geen HTML). Gebruikers kunnen nooit HTML in een mail zetten.
- **Backend.** `beheerLees` geeft `mailteksten` (soort, titel, onderwerp, tekst, standaardOnderwerp, standaardTekst, aangepast). Nieuwe acties `beheerMailtekstOpslaan` en `beheerMailtekstVoorbeeld` (voorbeeld met een vaste bestelling van "Mieke", P-012; het scherm toont het in een `iframe` met `sandbox=""`). Beide vragen een keukensessie. De sjablonen krijgen de aanpassingen via `opties.teksten` (zie `mailTekstenLaden_(deps)`, eenmaal per aanroep); lukt lezen niet, dan gelden de standaardteksten en gaat de mail gewoon weg.
- **Verschillen met de oude mails.** Met de standaardteksten is de uitvoer gelijk aan die van voor deze wijziging, behalve: het bestelnummer in de tekst staat niet meer vet, en in de betaalherinnering staat "Al betaald? Dan kun je deze mail negeren." boven het bedrag en de betaalregel.
- **Uitrollen.** Eerst het Apps Script deployen, daarna pas Pages (het scherm gebruikt de nieuwe acties).

## Keukenuitbreidingen (23 december)

De drie keukenschermen en de regels hierboven blijven gelden. Er zijn geen nieuwe kolommen of tabbladen; `installeer` hoeft niet opnieuw. Volgorde van uitrollen: eerst Apps Script, dan de pagina's. Nieuwe knoppen verschijnen alleen als de server `extra: true` meestuurt.

- **Bakken** (`regels/bakken.js`): schakelaar op Avond; per kwartier opgeteld per soort en extra's-combinatie. Status in de oven, klaar, opgehaald en geannuleerd telt niet mee.
- **Klaar**: status `klaar` tussen `in de oven` en `opgehaald` (actie `keukenKlaar`), met wa.me-link.
- **Stap terug en verwijderen** (`keukenTerug`, `keukenVerwijder`): het hoogste verwijderde nummer staat in Instellingen `nummer.<editie>`, zodat nummers niet terugkomen.
- **Betalingen** (`regels/betalingen.js`): ontleden en koppelen gebeurt in de browser; alleen de bevestigde bestelnummers gaan naar de server (`keukenBetaaldMeerdere`).
- **Drukte**: zie "Kwartierstatus" hieronder.
- **Herinnering** (`keukenAvondherinnering`): voorbeeld met aantal, versturen alleen met `versturen: true`; verzonden nummers in Instellingen `avondherinnering.<editie>`.
- **Avondverslag**: onderdeel van Cijfers en inkooplijst, zonder namen.
- **Aftoppen** (`regels/extras.js`): definities als JSON in Instellingen `extras` (vaste id's `burrata`, `parmaham`; standaard uit, zonder prijs). Per bestelling staat de keuze met de toen geldende prijs in de cel `pizzas` onder `_extras`. De server rekent de prijs uit. Extra's tellen niet mee voor grenzen en deegballen, wel voor inkooplijst, allergenen en het vega-label. In `site/extrakeuze.js` is per extra een plek voor een "i"-knop (`window.extraInfoKnop(id, naam)`).

## Kaart: icoontjes, foto's, privacy, e-mailadressen (23 december)

### Icoontjes
- Achter de pizzanaam (bestelpagina, persoonlijke link, keuken → Menu): vega, vegan, varken, rund, kip, vis. Eigen SVG's (`site/iconen.js`), met legenda van alleen de iconen die voorkomen.
- Recepten krijgt achteraan de kolom `dier` (`varken,rund` / `geen` / leeg). Leeg = voorstel uit de ingrediëntnamen (`regels/dieren.js`); de keuken ziet dan "voorgesteld, controleer even", de bestelpagina toont het voorstel.
- Staat er een dier op, dan verschijnt geen blaadje, ook niet als het recept vega of vegan zegt; de keuken krijgt een waarschuwing.

### Foto's
- `site/afbeeldingen/pizza-<id>.webp` en `extra-<naam>.webp` (800×800). Omzetten: `python3 scripts/fotos.py <map>` (EXIF-draaiing, vierkant, alle metadata weg).
- `lijst.js` wordt door `npm run sync` uit de aanwezige bestanden gemaakt (niet in git); zonder foto geen knop.
- Knop "i" (44 px) opent een dialoog; op een computer ook een voorbeeld bij hover en toetsenbordfocus. Sluiten met Escape, kruis of tik ernaast; focus gaat terug.
- Voor extra's: `Fotos.knop({ sleutel: 'extra-burrata', naam: 'Burrata' })` geeft een knop of `null`.

### Privacy
- `site/privacy.html`, linkje onderaan de bestelpagina. Bij wijzigingen in wat we bewaren of wissen: tekst meeveranderen.

### E-mailadressen
- Keuken → Instellingen → Interesse, pas geladen na "Toon e-mailadressen" (actie `beheerAdressen`, sessie verplicht). Bestellingen van alle avonden plus actieve interesselijst, per adres samengevoegd (`regels/adressen.js`).
- Zoeken, "alleen wie mail wil", kopiëren (alleen de getoonde) en CSV met formulebescherming. "Wil mail" = nu actief op de interesselijst.

## Samenvoegen en ovenvideo (23 december)

### Kwartierstatus
- `config` en `eigenBekijken` geven per kwartier `status`: `rustig`, `druk` (vanaf de helft van de zachte grens) of `vol`. Niet hoeveel er nog past. Of een bestelling past beslist de server bij bestellen of wijzigen: `VOL` met een `melding`.
- Voor pagina's uit de cache blijven `drukte` en `vrij` bestaan; `vrij` is alleen nog 0 of het maximum per bestelling. Een nieuwe pagina werkt ook met een oud script (zonder `status`, dan `vrij`).

### Ovenmail
- Wie de ovenmail kreeg staat in Instellingen `ovenmail.<editie>`; na "stap terug" gaat hij niet nog eens. Een mislukte mail wordt wel opnieuw geprobeerd.

### Ovenvideo (`site/oven.js`)
- Wachtscherm na "Bestellen" (alleen nieuwe bestellingen): korte video zonder geluid in een lus, als ovenmond, met wisselende regels. Minstens 2,5 seconden; een fout haalt het meteen weg. Schermlezers horen alleen "Je bestelling wordt verstuurd".
- De korte video laadt pas na de eerste gekozen pizza. Bij verminderde beweging of databesparing alleen de poster. Lukt iets niet: poster of kleur.
- Bevestiging: nummer, bedrag en betaalknop bovenaan; daaronder de kaart met de lange video (laadt pas na een tik, gewone bediening van de browser).
- Bestanden in `site/video/`, gewoon via GitHub Pages; geen externe bron. Wordt de lange video vervangen, pas dan `LANG_MB` aan (een test bewaakt dat).

### Foto's
- Gekoppeld op recept-id: margherita, bambini, vega, tonijn, pittige-salami, bianca-prosciutto, salsiccia, bianca-funghi-burrata. Extra's burrata en parmaham met het onderschrift "Voorbeeld van een pizza met deze aftopping."
- `extraInfoKnop` (in `foto.js`) zet de "i" bij een extra. Een extra met een diersoort krijgt hetzelfde icoon; de diersoorten staan alleen in `regels/dieren.js`.

### Recepten uit de startvulling
- Actie `beheerStartAanvullen` (sessie, in het lock): voegt recepten (op code en naam) en ingrediënten (op naam) toe die ontbreken. Overschrijft niets en zet niets op het menu.

### Uitrollen
- `npm run bundel` maakt `dist/pizza-bundel.js` (niet in git) en toont de SHA-1.
- Eerst het Apps Script, daarna `installeer` (kolom `dier` in Recepten), dan de pagina's.

## Foto's uploaden vanuit de keuken (23 december)
- **Scherm** (`site/fotobeheer.js`): blok "Foto" bij recept en extra, en een dialoog vanuit de lijst in Menu. Uitsnede verschuiven en zoomen (1 tot 3 keer), vierkant 800 px, webp of jpeg (Safari), hooguit 90 kB: eerst de kwaliteit omlaag, dan kleiner (tot 400 px). Door het canvas gaan EXIF en locatie niet mee.
- **Opslag** (`apps-script/fotos.js`): tabblad `Fotos` (soort, id, versie, deel, delen, lengte, data), de data-url in stukken van 45.000 tekens met `~` ervoor. Het tabblad ontstaat bij de eerste foto; `installeer` is niet nodig. Versie = begin van de SHA-256 van de data-url. `delen` 0 (versie `geen`) = helemaal geen foto; geen rijen = de foto van de website.
- **Nooit half**: onder het slot eerst alle nieuwe rijen in één keer schrijven, dan de oude verwijderen. Een foto telt pas als alle delen er staan en lengte en hash kloppen.
- **Acties** (sessie verplicht): `beheerFotoOpslaan`, `beheerFotoGeen`, `beheerFotoWeg`. De server controleert recept of extra, webp/jpeg aan de eerste bytes, geldige base64 en hooguit 100 kB.
- **Publiek**: `config` (en `eigenBekijken`) geeft per pizza en extra alleen `foto` (versie of `geen`). De foto zelf komt met `GET ?actie=foto&soort=pizza|extra&id=..&v=..`, pas bij openen. CacheService: versielijst 5 minuten, de foto in stukken 6 uur.

