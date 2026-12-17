# Pizza-avond Westvaartpark Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Buren bestellen vooraf pizza's voor een pizza-avond (ophaalkwartier, dieetwens, open Tikkie); Rienk en Edwin draaien de avond vanaf een keukenscherm op de iPad.

**Architecture:** Statische site op GitHub Pages (`site/`) praat met een Google Apps Script-webapp (`apps-script/`) die een Google Sheet als opslag gebruikt — dezelfde opzet als burendag-westvaartpark. Alle rekenregels staan in `regels/` als pure functies zonder Google-afhankelijkheid; `scripts/sync.mjs` kopieert ze naar `apps-script/regels_<naam>.js` en `site/regels/<naam>.js`. Apps Script-handlers zijn puur met een `deps`-object en worden met Node getest; alleen dunne wrappers raken `SpreadsheetApp`, `MailApp`, `LockService`, `CacheService`.

**Tech Stack:** JavaScript zonder bundler (ES5-stijl `function`/`var` op het hoogste niveau in `regels/` en `apps-script/`, zodat Apps Script ze laadt), Node ≥ 20 `node --test`, `@google/clasp` 2.x, GitHub Actions (CI + Pages).

**Spec:** `docs/ontwerp/2026-12-17-pizza-avond-design.md`

**Voorbeeld voor patronen:** `/home/claude/burendag-westvaartpark` (alleen lezen). Over te nemen patronen: `test/hulp/laad.js` (laadt meerdere bestanden als één script), `scripts/sync.mjs`, `scripts/omgeving.mjs`, `apps-script/mail.js` (`verstuurMetWachtrij_`), `site/api.js` (POST als `text/plain`).

## Global Constraints

- Alle tekst voor gebruikers in het Nederlands; bedragen als `€ 9,00`; tijden als `17:15`.
- Bedragen intern altijd in **centen** (gehele getallen).
- Capaciteit per kwartier: **zacht 20**, **hard 30** pizza's (instelbaar per editie). De bestelpagina gebruikt de zachte grens, het keukenscherm de harde.
- Maximaal **8 pizza's per bestelling** (instelbaar per editie, kolom `maxPerBestelling`).
- Dieetwens: vrij tekstveld, max **200** tekens, één per bestelling. **Nooit** in een mail, logregel of foutmelding; de bevestigingsmail zegt alleen "Dieetwens doorgegeven: ja".
- Het adres (kolom `adres`, bv. "Palmkool 31") is openbaar: het staat op de bestelpagina, het bedankscherm en in de mails. (Besluit Rienk 17-12: het huisnummer hoeft niet verborgen te blijven; `adresKort`/`adresVolledig` vervallen.)
- Bestelnummer: `P-` + drie cijfers, oplopend per editie (`P-001`).
- Geen persoonsgegevens in `localStorage`. De keuken-sessiesleutel (zonder persoonsgegevens) mag in `localStorage` (`pizzaKeukenSessie`).
- Geen geheimen in de repo (repo wordt openbaar). Keukenleden, het OAuth-client-ID (openbaar) en de Tikkie-link staan in de Sheet; het sessiegeheim staat in de scripteigenschappen.
- Bestellingen worden **31 dagen** na de editiedatum verwijderd (dagelijkse trigger).
- Huisstijl (flyer): donkergroen `#163D2F`, rood `#B5271A`, geel `#F9C935`, lichtgroen labels `#9FCF86`, wit; koppen `Shrikhand`, tekst `Outfit` (Google Fonts). Pizza bambini (kolom `uitgelicht`) in een geel vlak met donkergroene tekst. Onder het menu: "Allergie? Geef het door bij je bestelling."
- Tijdzone `Europe/Amsterdam`.
- Commits: `git -c user.name="RaketPiraat" -c user.email="RaketPiraat@users.noreply.github.com" commit …`, elke commit direct pushen zodra er een remote is.

## Datamodel (Sheet)

| Tabblad | Kolommen (rij 1 = kop, exact deze namen) |
|---|---|
| `Edities` | `editie` (bv. `2027-01`), `actief` (TRUE/FALSE), `titel`, `datum` (datumcel), `eersteKwartier` (`17:00`), `laatsteKwartier` (`19:15`, begin van het laatste kwartier), `bestellenTot` (datum+tijdcel), `zachteGrens`, `hardeGrens`, `maxPerBestelling`, `tikkieUrl`, `adres`, `contactEmail` |
| `Menu` | `editie`, `id` (bv. `margherita`), `naam`, `omschrijving`, `prijs` (euro, bv. `9` of `9,50`), `uitgelicht` (TRUE/FALSE), `actief` (TRUE/FALSE), `volgorde` |
| `Bestellingen` | `editie`, `nummer`, `moment` (ISO), `naam`, `email`, `telefoon`, `kwartier` (`17:15`), `pizzas` (JSON `{"margherita":2}`), `aantal`, `totaalCenten`, `dieetwens`, `betaald` (TRUE/FALSE), `status` (`besteld`/`in de oven`/`opgehaald`/`geannuleerd`), `bron` (`site`/`keuken`), `bedanktVerstuurd` (TRUE/FALSE) |
| `Mailwachtrij` | `moment`, `aan`, `onderwerp`, `tekst`, `status` (`wachtend`/`bezig`/`mislukt`), `fout`, `pogingen` (aantal mislukte pogingen; na 3 wordt de status `mislukt` en wordt de mail niet meer geprobeerd) |
| `Log` | `moment`, `soort`, `nummer`, `melding` (nooit dieetwens of e-mailadres) |
| `Keukenleden` | `email` (tekstkolom, vergeleken zonder hoofdletters en spaties), `naam` (tekstkolom), `actief` (TRUE/FALSE). Alleen deze Google-accounts komen in het keukenscherm; `installeer()` zet er één voorbeeldrij `pizzawestvaartpark@gmail.com` in. Persoonlijke adressen staan nooit in de repo. |
| `Instellingen` | `sleutel`, `waarde`; rij `oauthClientId` (het openbare OAuth-client-ID voor "Inloggen met Google") |

## Review Focus

1. Twee buren bestellen tegelijk het laatste plekje in een kwartier → de tweede krijgt `VOL` en een vers lijstje vrije kwartieren, nooit samen boven de grens (controle binnen het lock).
2. Editie zonder `actief`, of twee actief → pagina toont "Er is nu geen pizza-avond gepland" resp. de eerste actieve plus een logregel; nooit een crash.
3. Bestellen na `bestellenTot` (ook als de pagina nog openstond) → server weigert met `GESLOTEN`.
4. Prijs met komma in de Sheet (`9,50`), lege prijs of niet-getal → prijs 950; lege/foute prijs maakt de pizza onbestelbaar en geeft een instellingsmelding, geen NaN-totaal.
5. Keukenactie zonder geldige sessie, of met een sessie van een lid dat van de lijst `Keukenleden` is gehaald → `SESSIE`; nooit een overzicht of wijziging.

---

### Task 1: Projectskelet en geldregels

**Files:**
- Create: `package.json` (scripts: `test` = `node --test test/*.test.js`, `sync`, `lokaal`, `push:test`, `deploy:test`, `push:prod`, `deploy:prod`; devDependency `@google/clasp` `^2.4.2`), `.gitignore` (`node_modules/`, `.clasp.json`, `apps-script/regels_*.js`, `site/regels/`, `site/config.js`, `.superpowers/`), `README.md` (kort, Nederlands), `test/hulp/laad.js` (kopie Burendag), `scripts/sync.mjs` (bron `regels/`, doelen `apps-script/regels_<naam>.js` en `site/regels/<naam>.js`), `regels/geld.js`, `test/geld.test.js`, `.github/workflows/ci.yml` (node 20, `npm ci`, `npm run sync`, `npm test`)

**Interfaces:**
- Produces: `centenNaarTekst(centen: number) -> string` (`950` → `"€ 9,50"`, `900` → `"€ 9,00"`); `euroNaarCenten(waarde: number|string) -> number|null` (`9` → 900, `"9,50"` → 950, `"€ 9.50"` → 950, `""`/`"abc"`/negatief/`null` → null, afronden op hele centen).

- [ ] Step 1: Write failing tests in `test/geld.test.js` for exactly the examples above plus `centenNaarTekst(0) === "€ 0,00"` and `centenNaarTekst(123456) === "€ 1.234,56"`.
- [ ] Step 2: `npm test` → FAIL.
- [ ] Step 3: Implement `regels/geld.js`.
- [ ] Step 4: `npm run sync && npm test` → PASS.
- [ ] Step 5: Commit "Projectskelet en geldregels".

### Task 2: Editie- en menuregels

**Files:** Create `regels/editie.js`, `regels/menu.js`, `test/editie.test.js`, `test/menu.test.js`

**Interfaces:**
- Consumes: `euroNaarCenten`.
- Produces:
  - `leesEditie(rij: object) -> { editie, actief, titel, datum: 'YYYY-MM-DD', eersteKwartier, laatsteKwartier, bestellenTot: Date, zachteGrens, hardeGrens, maxPerBestelling, tikkieUrl, adres, contactEmail }` — rij komt uit de Sheet (Date-cellen of strings); getallen met defaults 20/30/8.
  - `valideerEditie(editie) -> string[]` (Nederlandse meldingen; fout bij: tijd niet `HH:MM` op een kwartier, laatste < eerste, harde < zachte, ontbrekende `tikkieUrl` niet beginnend met `https://`, ontbrekende `adres`/`contactEmail`).
  - `kiesActieveEditie(edities: object[]) -> { editie: object|null, waarschuwing: string|null }` (geen actieve → null; meer dan één → eerste + waarschuwing).
  - `kwartieren(editie) -> string[]` (`17:00`..`19:15` → `['17:00','17:15',…,'19:15']`).
  - `kwartierLabel(kwartier: string) -> string` (`'17:15'` → `'17:15–17:30'`).
  - `bestellenOpen(editie, nu: Date) -> boolean` (`nu <= bestellenTot`).
  - `leesMenu(rijen: object[], editie: string) -> { pizzas: Pizza[], meldingen: string[] }` met `Pizza = { id, naam, omschrijving, prijsCenten, uitgelicht }`, alleen deze editie en `actief`, gesorteerd op `volgorde`; rij met ongeldige prijs → overgeslagen + melding (Review Focus 4); dubbele `id` → tweede overgeslagen + melding.

- [ ] Step 1: Failing tests for: defaults, `kwartieren` example above, `kwartierLabel`, each `valideerEditie` melding, `kiesActieveEditie` (0/1/2 actief), `bestellenOpen` net voor/na `bestellenTot`, `leesMenu` met `"9,50"`, leeg, `"abc"`, andere editie, inactief, sortering, dubbele id.
- [ ] Step 2: FAIL. Step 3: implement. Step 4: PASS. Step 5: Commit "Editie- en menuregels".

### Task 3: Bestelling, capaciteit en bestelnummer

**Files:** Create `regels/bestelling.js`, `regels/capaciteit.js`, `test/bestelling.test.js`, `test/capaciteit.test.js`

**Interfaces:**
- Consumes: Task 2 types.
- Produces:
  - `valideerBestelling(invoer, editie, pizzas: Pizza[]) -> { ok: true, bestelling: { naam, email, telefoon, kwartier, pizzas: {id: aantal}, aantal, totaalCenten, dieetwens } } | { ok: false, fouten: { veld: melding } }`. Regels: naam 2–80 tekens (getrimd); e-mail bevat één `@` en een punt erna, max 120; telefoon na weghalen van spaties/streepjes 10 cijfers beginnend met `06`, of `+316`/`00316` + 8 cijfers (opslaan als `06…`); aantallen gehele getallen 0–8, onbekende id → fout `pizzas`; totaal aantal 1..`maxPerBestelling`; kwartier moet in `kwartieren(editie)` zitten; dieetwens getrimd, max 200 (langer → fout `dieetwens`); totaal = som aantal × prijsCenten.
  - `bezetting(bestellingen: {kwartier, aantal, status}[]) -> { [kwartier]: aantal }` (geannuleerd telt niet).
  - `vrijeKwartieren(editie, bezet, aantal: number, grens: 'zacht'|'hard') -> string[]` (kwartieren waar `bezet + aantal <= grens`).
  - `pastInKwartier(editie, bezet, kwartier, aantal, grens) -> boolean`.
  - `volgendBestelnummer(nummers: string[]) -> string` (`[]` → `P-001`; `['P-001','P-007']` → `P-008`; boven 999 → `P-1000`).

- [ ] Step 1: Failing tests for elk validatiegeval hierboven (incl. `+31 6 1234 5678` → `0612345678`), totaal 2×950+1×600 = 2500, 9 pizza's → fout, `bezetting` met geannuleerde, `vrijeKwartieren` met bezet 19 + aantal 2 bij zacht → kwartier niet vrij, bij hard wel; `volgendBestelnummer` voorbeelden.
- [ ] Step 2–4: FAIL → implement → PASS. Step 5: Commit "Bestel- en capaciteitsregels".

### Task 4: Apps Script — opslag, setup en publieke webapp

**Files:** Create `apps-script/appsscript.json` (kopie Burendag, `Europe/Amsterdam`, webapp `USER_DEPLOYING`, `ANYONE_ANONYMOUS`), `apps-script/opslag.js`, `apps-script/setup.js`, `apps-script/mail.js`, `apps-script/sjablonen.js`, `apps-script/publiek.js`, `apps-script/webapp.js`, `test/hulp/nepdeps.js`, `test/publiek.test.js`, `test/sjablonen.test.js`

**Interfaces:**
- Consumes: alle `regels/`.
- Produces:
  - `deps = { opslag: { edities(): object[], menuRijen(): object[], bestellingen(editie): object[], voegBestellingToe(rij), werkBestellingBij(editie, nummer, velden), log(soort, nummer, melding) }, mailer: { stuur({aan, onderwerp, html}) }, nu(): Date, metSlot(fn), cache: { lees(k), zet(k, v, sec) } }`; `test/hulp/nepdeps.js` exporteert `maakNepDeps({ edities, menu, bestellingen }) -> deps` met in-memory opslag, verzamelde mails in `deps.verstuurd`, `metSlot` voert fn direct uit.
  - `behandelGet(params, deps) -> object`: `actie=config` → `{ ok: true, editie: { editie, titel, datum, adres, bestellenTot (ISO), open, maxPerBestelling }, menu: Pizza[], kwartieren: [{ kwartier, label, vrij: number }] }` (vrij = zachteGrens − bezet, min 0) of `{ ok: true, editie: null }`. Nooit `tikkieUrl` in config.
  - `behandelPost(tekst, deps) -> object`: `{ actie: 'bestellen', ... }` → binnen `deps.metSlot`: valideren, `GESLOTEN` als niet open, `VOL` + `kwartieren` (vers) als niet past met zachte grens, anders opslaan (`bron: 'site'`, `status: 'besteld'`, `betaald: false`), mail sturen, antwoord `{ ok: true, nummer, totaalCenten, totaalTekst, kwartierLabel, adres, tikkieUrl }`. Fouten: `{ ok: false, code: 'ONGELDIG', fouten }`, `{ ok:false, code:'GESLOTEN' }`, `{ ok:false, code:'VOL', kwartieren }`, `{ ok:false, code:'FOUT', contact }`. Elke onverwachte fout → `FOUT` + logregel zonder persoonsgegevens.
  - `sjabloonBevestiging(bestelling, editie, pizzas) -> { onderwerp, html }` — onderwerp `Je pizzabestelling P-023`; bevat nummer, pizza's met aantallen, kwartierlabel, `adres`, totaal, Tikkie-link met tekst `Betaal € 24,00 en zet je naam of P-023 erbij`, regel `Dieetwens doorgegeven: ja`/`nee`; alle invoer HTML-geëscaped.
  - `sjabloonOven(bestelling, editie)` (onderwerp `Je pizza's gaan nu de oven in`, met kwartier en adres) en `sjabloonBedankt(bestelling, editie)` (onderwerp `We hopen dat je het lekker vond`).
  - `setup.js`: `installeer()` maakt ontbrekende tabbladen met exacte koppen, vult bij lege `Edities`/`Menu` een voorbeeldeditie `2027-01` (datum 2027-01-23, 17:00–19:15, bestellenTot 2027-01-21 23:59, adres `Palmkool 31`, tikkieUrl leeg, actief FALSE) en de zes pizza's van de flyer met lege prijs; installeert dagelijkse trigger `opschonen`.
  - `webapp.js`: `doGet`/`doPost` dun, bouwen echte deps (LockService script-lock 10 s, `MailApp` via `verstuurMetWachtrij_` uit Burendag-patroon).

- [ ] Step 1: Failing tests (via `laad` + `maakNepDeps`): config zonder actieve editie; config verbergt `tikkieUrl`; geslaagde bestelling (opslag-rij, mail naar buur, antwoord bevat `adres`); mail bevat geen dieetwens-tekst maar wel "Dieetwens doorgegeven: ja"; `GESLOTEN`; `VOL` als bezet 19 en bestelling van 2 (Review Focus 1: twee opeenvolgende bestellingen van 10 in een kwartier met bezet 0 → tweede ok tot precies 20, derde `VOL`); ongeldige JSON → `FOUT`; HTML-escape van naam `<b>`; logregels bevatten nooit e-mail of dieetwens.
- [ ] Step 2–4: FAIL → implement → PASS. Step 5: Commit "Apps Script: opslag, setup en bestellen".

### Task 5: Apps Script — keuken-API en opschonen

**Files:** Create `apps-script/keuken.js`, `apps-script/opschonen.js`, `test/keuken.test.js`, `test/opschonen.test.js`; Modify `apps-script/webapp.js` (route `actie` beginnend met `keuken`).

**Interfaces:**
- Consumes: Task 4 deps en sjablonen.
- Produces: `behandelKeuken(verzoek: { actie, sessie, ... }, deps) -> object`.
  - Sessiecontrole (zie Task 9); fout → `{ ok:false, code:'SESSIE' }`.
  - `keukenOverzicht` → `{ ok:true, editie, kwartieren: [{ kwartier, label, bezet, zacht, hard, teMaken: {pizzaNaam: aantal}, bestellingen: [{ nummer, naam, telefoon, aantal, pizzas: [{naam, aantal}], totaalTekst, dieetwens, betaald, status, bron }] }], nietBetaald: [{ nummer, naam, totaalTekst }], totalen: { bestellingen, pizzas, ontvangenCenten, openCenten } }` (geannuleerde bestellingen niet in teMaken/bezet/totalen, wel zichtbaar met status).
  - `keukenBetaald {nummer, betaald: boolean}`, `keukenOven {nummer}` (status `in de oven` + oven-mail), `keukenOpgehaald {nummer}`, `keukenAnnuleer {nummer}`, `keukenToevoegen { naam, email?, telefoon?, kwartier, pizzas, dieetwens }` (zelfde validatie, maar e-mail en telefoon optioneel, harde grens, mag na `bestellenTot`, `bron: 'keuken'`, bevestigingsmail alleen als e-mail is ingevuld), `keukenBedankt` (bedankmail naar alle `opgehaald` met e-mail en `bedanktVerstuurd` FALSE; zet vlag; antwoord `{ ok:true, verstuurd: n }`). Elke actie antwoordt met het nieuwe `keukenOverzicht`.
  - `opschonen(deps)` verwijdert bestellingen (en mailwachtrij-rijen ouder dan 31 dagen) van edities waarvan `datum` + 31 dagen < nu; opslag krijgt `verwijderBestellingen(editie)`.

- [ ] Step 1: Failing tests: sessie goed/fout/verlopen (Review Focus 5); overzicht-teMaken telt pizza's per naam; dieetwens zit in overzicht; oven-mail verstuurd en status gezet; dubbel op "Gaat de oven in" stuurt geen tweede mail; toevoegen zonder e-mail geen mail; toevoegen tot 30 ok, 31 `VOL`; bedankt twee keer → tweede `verstuurd: 0`; opschonen op dag 32 wel, dag 30 niet.
- [ ] Step 2–4: FAIL → implement → PASS. Step 5: Commit "Keuken-API en opschonen".

### Task 6: Bestelpagina in huisstijl

**Files:** Create `site/index.html`, `site/stijl.css`, `site/api.js` (patroon Burendag: GET config, POST `text/plain`), `site/bestellen.js`, `site/afbeeldingen/pizza.svg` (eenvoudige eigen illustratie: pizza met punt eruit, in de flyerkleuren), `scripts/lokaal.mjs` (Node-server op poort 8080: serveert `site/`, en `/api` roept `behandelGet`/`behandelPost`/`behandelKeuken` aan met `maakNepDeps` + voorbeelddata met prijzen; schrijft een `site/config.js` met `API_URL = '/api'`).

**Gedrag (mobiel eerst, 360–430 px breed, ook netjes op iPad):**
- Kop zoals de flyer: groot geel "Pizza" / "Westvaartpark" in Shrikhand op donkergroen, intro "Authentieke Napolitaanse pizza's, gebakken door je buren Rienk en Edwin.", labels in lichtgroen: Wanneer (dag+datum voluit, bv. "zaterdag 23 januari"), Afhalen tussen (eerste–einde laatste kwartier), Waar (`adres`).
- Rode band "Pizza's van Rienk en Edwin" (Shrikhand, geel). Menu op donkergroen: naam, omschrijving, prijs, `[−] n [+]`; uitgelicht-pizza in geel vlak. "Allergie? Geef het door bij je bestelling."
- Formulier: dieetwens ("Echte dieetwens of allergie? Verder passen we niets aan."), naam, e-mail, telefoon, ophaalkwartier als knoppen (alleen kwartieren met `vrij >= aantal`), lopend totaal, knop "Bestellen".
- Na bestellen: bedankscherm met nummer, kwartier, adres, totaal, grote gele knop "Betaal € 24,00 met Tikkie" (opent `tikkieUrl`), tekst "Zet je naam of P-023 erbij". Bij `VOL`: melding + vernieuwde kwartieren; bij `GESLOTEN`: "Bestellen is gesloten."; geen editie: "Er is nu geen pizza-avond gepland."; bij `FOUT`: contact-e-mail tonen.
- Fouten per veld onder het veld. Knop uit tijdens versturen (geen dubbele bestelling). Geen `localStorage`.

- [ ] Step 1: `npm run lokaal`; open `http://localhost:8080` in een headless browser (Playwright via `npx playwright` of de beschikbare browser), maak screenshots op 390×844 en 1024×1366 van: menu, formulier met fout, bedankscherm, VOL-melding.
- [ ] Step 2: Controleer de screenshots tegen de flyer (kleuren, lettertypes, geel vlak); los afwijkingen op.
- [ ] Step 3: Commit "Bestelpagina in huisstijl".

### Task 7: Keukenscherm

**Files:** Create `site/keuken.html`, `site/keuken.js` (zelfde `stijl.css`, aanvullende klassen).

**Gedrag (iPad liggend, 1366×1024, grote tikvlakken ≥ 44 px):**
- Inlogscherm (Google, zie Task 9); sessie in `localStorage`; bij `SESSIE` terug naar het inlogscherm.
- Bovenbalk: totalen (bestellingen, pizza's, ontvangen, open), knoppen "Nog niet betaald", "Bestelling toevoegen", "Bedankmail naar iedereen" (met bevestigingsvraag op het scherm zelf, geen `alert`/`confirm`).
- Per kwartier een kaart: label, `bezet / zacht` (oranje boven zacht, rood op hard), "Te maken: 4× Margherita …", per bestelling rij met nummer, naam, pizza's, totaal, dieetwens in rood vlak met ⚠, betaald ✔/✖, knoppen Betaald/Gaat de oven in/Opgehaald, en "Annuleer" (met bevestiging op het scherm). Kwartier dat nu loopt bovenaan uitgelicht; elke 30 s verversen.
- "Bestelling toevoegen": zelfde menu + kwartierkeuze met harde grens, e-mail/telefoon optioneel.

- [ ] Step 1: Via `npm run lokaal` screenshots van inloggen, overzicht met dieetwens, toevoegen-scherm; klik Betaald en Gaat de oven in en controleer dat het overzicht bijwerkt.
- [ ] Step 2: Commit "Keukenscherm".

### Task 8: Online zetten (GitHub Pages en clasp)

**Files:** Create `scripts/omgeving.mjs` (als Burendag, maar schrijft alleen `.clasp.json` en `site/config.js`), `omgeving/test.json` en `omgeving/prod.json` (`{ scriptId, deploymentId, apiUrl, siteUrl }`, ingevuld zodra bekend — apiUrl is publiek), `.github/workflows/pages.yml` (bij push op `main`: `npm ci`, `npm run sync`, `npm test`, bouw `_site/` = `site/` met prod-config en `_site/test/` = `site/` met test-config, deploy met `actions/deploy-pages`), `docs/online-zetten.md` (stappen in gewone taal, incl. QR-code naar `https://pizzawestvaartpark.github.io`), `docs/handleiding-avond.md` (Sheet invullen, editie actief zetten, keukenscherm op de iPad, Tikkie afvinken).

- [ ] Step 1: Workflow lokaal droog controleren (`node scripts/omgeving.mjs test` schrijft config; `_site` bouwstap als npm-script `bouw:pages`).
- [ ] Step 2: Commit "Online zetten".
- [ ] Step 3 (controller, met Rienk): organisatie + repo aanmaken, Pages aanzetten, Sheet + script aanmaken onder pizzawestvaartpark@gmail.com, `installeer()` draaien, twee deployments (test/prod), omgeving-bestanden vullen, eindtest op test-URL.

### Task 9: Keuken inloggen met Google (vervangt de pincode)

Besluit Rienk 17-12: de keuken werkt zoals de Burendag-beheerpagina — "Inloggen met Google", alleen adressen op een lijst in de Sheet, 30 dagen ingelogd. De pincode vervalt volledig.

**Bron om over te nemen (alleen lezen):** `/home/claude/burendag-westvaartpark/apps-script/sessie.js` (maakSessie, controleerSessie, controleerInlogbewijs, sessieGeheim_, hmacApps_, haalInlogbewijs_, base64url-helpers), `apps-script/beheer.js` (`beheerInloggen_`), `beheer/inloggen.js` (Google Identity Services-knop) en de bijbehorende tests in `test/`.

**Files:** Create `apps-script/sessie.js`, `site/inloggen.js`, `test/sessie.test.js`; Modify `apps-script/keuken.js`, `apps-script/setup.js`, `apps-script/webapp.js`, `regels/editie.js`, `site/keuken.html`, `site/keuken.js`, `scripts/omgeving.mjs`, `scripts/bouw-pages.mjs`, `scripts/lokaal.mjs`, `omgeving/*.json`, `docs/online-zetten.md`, `docs/handleiding-avond.md`, tests.

**Interfaces / regels:**
- Nieuw tabblad `Keukenleden` met kolommen `email`, `naam`, `actief`. `installeer()` maakt het aan met één voorbeeldrij `pizzawestvaartpark@gmail.com`, `Beheer`, TRUE. Persoonlijke adressen staan nooit in de repo; die zet de beheerder in de Sheet.
- Nieuw tabblad `Instellingen` met kolommen `sleutel`, `waarde`; rij `oauthClientId`. Het OAuth-client-ID is openbaar; het staat ook in `omgeving/*.json` (`oauthClientId`) en komt via `config.js` (`var OAUTH_CLIENT_ID = …`) in de site.
- `keukenInloggen { idToken }` → Google tokeninfo (`deps.haalInlogbewijs`) → `controleerInlogbewijs(claims, clientId, nuSec)` → e-mail moet een actief keukenlid zijn → `{ ok:true, sessie, naam }`; anders `{ ok:false, code:'SESSIE', melding }`. Melding voor een onbekend adres: "Dit Google-account heeft geen toegang tot de keuken."
- **Sessie zonder persoonsgegevens:** `sessie = base64url(JSON{ v: vervalMs, h: hashVanEmail }) + '.' + hmac`, met `hashVanEmail` = eerste 16 tekens van HMAC(email, geheim). `controleerSessie` controleert hmac (constant-time), verval (30 dagen) en dat `h` hoort bij een **nu nog actief** keukenlid (zo werkt iemand van de lijst halen meteen). Geheim in scripteigenschap `SESSIE_GEHEIM` (aangemaakt als het ontbreekt).
- Elke andere keukenactie vraagt `sessie` i.p.v. `pin`; fout → `{ ok:false, code:'SESSIE' }`. Pin-logica, `keukenPin`-kolom, pin-validatie en de pin-teller verdwijnen (ook uit `Edities`, de datamodeltabel en de docs).
- Logregels: `inloggen` + `ok`/`geweigerd`, zonder e-mailadres.
- Site: `keuken.html` laadt `https://accounts.google.com/gsi/client`; `site/inloggen.js` toont de Google-knop; sessie in `localStorage` onder `pizzaKeukenSessie` (bevat geen persoonsgegevens; mag); bij `SESSIE` → sessie wissen en inlogscherm. Knop "Uitloggen" in de bovenbalk. Lege `OAUTH_CLIENT_ID` → "Inloggen is nog niet ingesteld." Lege `API_URL` blijft "Nog niet gekoppeld.".
- `lokaal.mjs`: geen Google; een knop "Lokaal inloggen" die `keukenInloggen` aanroept met een nep-idToken die de nep-`haalInlogbewijs` accepteert voor `pizzawestvaartpark@gmail.com` (alleen in de lokale server).
- **Docs:** `online-zetten.md` krijgt de stappen voor het OAuth-client-ID (Google Cloud Console onder pizzawestvaartpark@gmail.com, OAuth-toestemmingsscherm "Extern", type "Webapplicatie", geautoriseerde JavaScript-bronnen `https://pizzawestvaartpark.github.io` en `http://localhost:8080`); `handleiding-avond.md` legt uit hoe je iemand toevoegt aan `Keukenleden`.

- [ ] Step 1: Tests (Node) voor: maakSessie/controleerSessie (geldig, verlopen, gewijzigd, lid gedeactiveerd → ongeldig), controleerInlogbewijs (aud, iss, email_verified, exp), keukenInloggen (lid ok, geen lid geweigerd, geen e-mail in log), elke keukenactie zonder/met foute sessie → `SESSIE`, met goede sessie → ok. Oude pin-tests weg.
- [ ] Step 2–4: FAIL → implement → PASS; Playwright-check met `npm run lokaal`: lokaal inloggen, overzicht, uitloggen.
- [ ] Step 5: Commit "Keuken: inloggen met Google".
