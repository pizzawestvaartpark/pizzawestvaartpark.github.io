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
