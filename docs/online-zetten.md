# Online zetten: de stappen voor Claude en Rienk

De site draait op GitHub Pages, de opslag in een Google Sheet met een Apps Script. Alles staat onder:

- GitHub: `pizzawestvaartpark/pizzawestvaartpark.github.io` (openbare repo; er staan geen geheimen in)
- Google-account: `pizzawestvaartpark@gmail.com`

Er zijn twee omgevingen: **test** (`https://pizzawestvaartpark.github.io/test/`) en **prod** (`https://pizzawestvaartpark.github.io/`). Elk heeft een eigen Sheet en een eigen Apps Script. Test eerst, prod daarna.

Zolang `apiUrl` in `omgeving/test.json` of `omgeving/prod.json` leeg is, laat de site "Binnenkort kun je hier pizza's bestellen." zien (en het keukenscherm "Nog niet gekoppeld."). Dat is de bedoeling voor de eerste keer online.

## 1. GitHub Pages aanzetten
1. Ga naar de repo op GitHub, dan **Settings** en dan **Pages**.
2. Kies bij **Source** de optie **GitHub Actions**.
3. Push naar `main`. De workflow "Pages" draait de tests, bouwt de site en zet hem online.
4. Controleer onder **Actions** dat de run groen is. Open daarna `https://pizzawestvaartpark.github.io/`. Je ziet de bestelpagina met "Binnenkort kun je hier pizza's bestellen."

## 2. Sheet en Apps Script maken (per omgeving, eerst test)
1. Log in bij Google als `pizzawestvaartpark@gmail.com`.
2. Maak een nieuwe Google Sheet. Noem hem "Pizza Westvaartpark TEST" (voor prod: "Pizza Westvaartpark").
3. Open in de Sheet **Extensies** en dan **Apps Script**. Je ziet een nieuw script-project. Kopieer uit de adresbalk het stuk tussen `/projects/` en `/edit`. Dat is het **scriptId**.
4. Zet de Apps Script API aan op `https://script.google.com/home/usersettings` (schakelaar "Google Apps Script API" aan).
5. Log clasp in met dit account: `npx clasp login`.
6. Zet de scriptId in `omgeving/test.json` (bij `scriptId`).
7. Stuur de code erheen: `npm run push:test`.

## 3. installeer() draaien
1. Ververs het Apps Script-venster in de browser. Je ziet nu de bestanden.
2. Kies bovenin de functie `installeer` en druk op **Uitvoeren**.
3. Geef toestemming als Google dat vraagt (kies "Geavanceerd" en dan "Doorgaan"; het is je eigen script).
4. Kijk in de Sheet. Er staan nu tabbladen `Edities`, `Menu`, `Bestellingen`, `Mailwachtrij`, `Log`, `Keukenleden`, `Instellingen`, `Ingredienten`, `Recepten` en `Interesse`, met voorbeeldgegevens in `Edities`, `Menu`, `Ingredienten`, `Recepten`, `Keukenleden` (alleen `pizzawestvaartpark@gmail.com`) en `Instellingen` (rij `oauthClientId`, nog leeg). Er staan ook twee triggers (Apps Script, links het klokje): `opschonen` (dagelijks) en `verwerkMailwachtrij` (elk kwartier).
5. Vul in `Edities` de echte gegevens in en zet `actief` op TRUE (zie `docs/handleiding-avond.md`).

## 3b. Inloggen met Google instellen (OAuth-client-ID)
Het keukenscherm logt in met Google. Daarvoor heb je een OAuth-client-ID nodig. Dat is **openbaar** (het staat in de pagina), dus het mag in de repo; er is geen client-secret nodig.
1. Ga naar `https://console.cloud.google.com/` en log in als `pizzawestvaartpark@gmail.com`. Maak een project "Pizza Westvaartpark".
2. Open **APIs en services**, dan **OAuth-toestemmingsscherm**. Kies gebruikerstype **Extern**, vul de app-naam "Pizza Westvaartpark" en het e-mailadres in, en sla op. Zet de status op **In productie** (anders werken alleen testgebruikers).
3. Open **Inloggegevens**, dan **Inloggegevens maken**, dan **OAuth-client-ID**. Kies als type **Webapplicatie**.
4. Zet bij **Geautoriseerde JavaScript-bronnen** deze twee: `https://pizzawestvaartpark.github.io` en `http://localhost:8080`. (Zonder slash achteraan; ook voor de testsite is dit dezelfde bron.) Laat de omleidings-URI's leeg.
5. Kopieer het **client-ID** (eindigt op `.apps.googleusercontent.com`).
6. Het client-ID in het tabblad `Instellingen` moet **precies gelijk** zijn aan `oauthClientId` in `omgeving/*.json`; anders weigert Google (of de server) het inlogbewijs. Zet het client-ID op twee plekken: in het tabblad `Instellingen` van de Sheet (rij `oauthClientId`, kolom `waarde`) en in `omgeving/test.json` of `omgeving/prod.json` bij `oauthClientId`. Commit en push het JSON-bestand; daarna staat het in `config.js` van de site.
7. Zet in het tabblad `Keukenleden` de Google-accounts die de keuken mogen openen (zie `docs/handleiding-avond.md`). Persoonlijke adressen komen dus alleen in de Sheet, nooit in de repo.
8. Open `https://pizzawestvaartpark.github.io/test/keuken.html`. Je ziet de knop "Inloggen met Google". Is `oauthClientId` leeg, dan staat er "Inloggen is nog niet ingesteld."

## 4. Uitrollen als webapp
1. In Apps Script: **Implementeren** en dan **Nieuwe implementatie**.
2. Kies als soort **Webapp**.
3. Zet **Uitvoeren als** op *Ik* (het pizza-account) en **Wie heeft toegang** op *Iedereen*.
4. Druk op **Implementeren**. Kopieer de **Webapp-URL** (eindigt op `/exec`) en het **implementatie-ID**.
5. Vul in `omgeving/test.json`: `deploymentId` en `apiUrl` (de URL). `scriptId` stond er al. `siteUrl` is al ingevuld. Er komen geen geheimen in deze bestanden; de `apiUrl` is publiek, want hij staat in de pagina.
6. Volgende keren dat de code verandert: `npm run deploy:test`. Dat werkt dezelfde implementatie bij, zodat de URL gelijk blijft.

## 5. Site bijwerken en testen
1. Commit en push de ingevulde `omgeving/test.json`. Wacht tot de Pages-run groen is.
2. Open `https://pizzawestvaartpark.github.io/test/`. Je ziet het menu uit de Sheet.
3. Bestel een pizza met je eigen e-mailadres. Je krijgt een bedankscherm en een bevestigingsmail (de mail kan tot 15 minuten duren).
4. Open `https://pizzawestvaartpark.github.io/test/keuken.html` en log in met Google (een account uit `Keukenleden`). De bestelling staat erin.
5. Probeer in het keukenscherm: betaald afvinken, "Gaat de oven in", "Opgehaald", annuleren en "Bedankmail naar iedereen".
6. Haal daarna de proefbestellingen uit de testSheet.

## 6. Productie
Doe stap 2 t/m 4 opnieuw, maar dan met een tweede Sheet en een tweede script, en met `omgeving/prod.json` en de opdrachten `push:prod` en `deploy:prod`. Commit en push. Controleer `https://pizzawestvaartpark.github.io/` en `https://pizzawestvaartpark.github.io/keuken.html`.

Het OAuth-client-ID uit stap 3b mag voor test en prod hetzelfde zijn. Het sessiegeheim (`SESSIE_GEHEIM`) maakt elk script zelf aan bij de eerste keer inloggen, en is dus per omgeving anders.

Is het script niet aan de Sheet gekoppeld (los script), zet dan in Projectinstellingen een scripteigenschap `SHEET_ID` met het ID van de Sheet (het stuk tussen `/d/` en `/edit` in de link).

## 7. De QR-code voor de flyer
1. Maak een QR-code voor precies `https://pizzawestvaartpark.github.io` met een gratis QR-generator (kies een *statische* code, geen abonnement, geen doorverwijsdienst).
2. Download hem als SVG of als PNG van minstens 1000 pixels breed.
3. Zet hem op de flyer, minstens 3 cm breed, met witte rand eromheen.
4. Scan hem met twee telefoons van papier. Je moet op de bestelpagina komen.

## Nieuwe versie van het script online zetten
Voor Claude en wie het beheert. Doe dit na elke wijziging in `regels/` of `apps-script/`. De Sheet en de site hoeven dan niet opnieuw ingesteld te worden; de URL van de webapp blijft gelijk.

**Met de repo (aanbevolen)**
1. `npm test` moet groen zijn.
2. `npm run push:test`, daarna `npm run deploy:test`. Voor prod: `npm run push:prod` en `npm run deploy:prod`. Beide opdrachten draaien eerst `npm run sync`. Die kopieert `regels/*.js` naar `apps-script/regels_*.js`; die kopieën staan niet in git.
3. `deploy` werkt de bestaande implementatie bij naar een nieuwe versie. Het deployment-ID uit `omgeving/*.json` blijft gelijk, dus de webapp-URL ook.

**Handmatig in de Apps Script-editor** (alleen als clasp niet werkt)
1. Draai eerst `npm run sync`, zodat de `regels_*.js`-bestanden in `apps-script/` bestaan.
2. Zet de bestanden in deze volgorde in de editor, elk als eigen bestand (of samengevoegd in één `Code.gs` in dezelfde volgorde):
   - regels: `regels_hulp`, `regels_geld`, `regels_editie`, `regels_menu`, `regels_capaciteit`, `regels_bestelling`, `regels_recepten`, `regels_inkoop`
   - apps-script: `opslag`, `sjablonen`, `mail`, `publiek`, `sessie`, `eigen`, `keuken`, `beheer`, `opschonen`, `setup`, `webapp`

   Het manifest `appsscript.json` hoort ook bij het project. Wijzig het alleen als de tijdzone of de webapp-instellingen veranderen.
3. Sla op.
4. Ga naar **Implementeren**, dan **Implementaties beheren**. Kies de bestaande implementatie, tik op het potlood (**Bewerken**), zet **Versie** op **Nieuwe versie** en druk op **Implementeren**. De URL (eindigt op `/exec`) blijft gelijk.

**Daarna, in beide gevallen**
1. Als de update nieuwe tabbladen of kolommen toevoegt: kies in de editor de functie `installeer` en druk op **Uitvoeren**. Die voegt ontbrekende tabbladen en kolommen toe (achteraan) en wist niets. Doe dit één keer na elke update die iets toevoegt.
2. Controleer de keuken en de bestelpagina op de testsite voordat je prod aanraakt.

**Instellingen die bij het script horen**
- Tabblad `Instellingen`, rij `siteUrl`: de link die in de mails en op de persoonlijke bestelpagina komt. Op de testsite moet dat `https://pizzawestvaartpark.github.io/test/` zijn. `installeer()` zet bij een nieuwe Sheet de productie-URL als standaard; bij een bestaande waarde verandert er niets.
- Scripteigenschap `SHEET_ID` (Projectinstellingen, Scripteigenschappen): alleen nodig als het script niet aan de Sheet is gekoppeld. Het ID is het stuk tussen `/d/` en `/edit` in de link van de Sheet.

## Als er iets misgaat
- **Pagina blijft op "Binnenkort..."**: `apiUrl` in `omgeving/prod.json` is leeg, of je hebt niet gepusht.
- **Pagina meldt "kon niet geladen worden"**: de webapp staat niet op "Iedereen", of je gebruikt een oude implementatie-URL.
- **Wijziging in het script is niet zichtbaar**: je hebt wel `push` gedaan maar niet `deploy`.
