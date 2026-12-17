# Pizza-avond Westvaartpark

Buren bestellen vooraf pizza's voor een pizza-avond (ophaalkwartier, dieetwens, open Tikkie). Statische site op GitHub Pages, opslag in een Google Sheet via Apps Script.

- `regels/` – pure rekenregels (geld, editie, menu, bestelling, capaciteit), zonder Google-afhankelijkheid
- `scripts/sync.mjs` – kopieert `regels/` naar `apps-script/` en `site/regels/` (niet in git)
- `test/` – tests met `node --test`

```
npm ci
npm run sync
npm test
```

Ontwerp: `docs/ontwerp/2026-12-17-pizza-avond-design.md`.

Online zetten: `docs/online-zetten.md`. Handleiding voor de avond zelf: `docs/handleiding-avond.md`.
