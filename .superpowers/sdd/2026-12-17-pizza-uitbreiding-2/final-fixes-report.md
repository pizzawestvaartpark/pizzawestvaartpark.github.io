# Final fixes — Uitbreiding 2

Done: I-1, I-2, M-1, M-7, M-8 (switch-off part), M-13. `npm test`: 247/247.

- I-1: `menuUitRecepten` uses recipe naam/omschrijving whenever a recipe exists; Menu row text only for rows without a recipe. Kitchen Menu screen (`beheerLees`) also shows the recipe name.
- I-2: `allergenenOnzeker` per recipe/menu item (no recipe, unknown ingredient, empty ingredient list, or ingredient opmerking containing "etiket controleren"); `leesIngredienten` now keeps `opmerking`. Site shows "Allergenen: vraag het ons" instead of "Bevat:"; extra line under the menu.
- M-1: public config and UITVERKOCHT answers carry `uitverkocht: bool` only (also eigen page); `resterend` stays in the kitchen dashboard. Site: cap is `maxPerBestelling`; message "Er zijn niet genoeg pizza's meer voor deze bestelling. Kies er minder."
- M-7: kitchen overview and dashboard fall back to the recipe name (then id). Mails (sjablonen/eigen) not changed.
- M-8: new action `beheerGeenActief` (in the lock, idempotent) + button "Zet uit (geen actieve avond)" in Instellingen → Avonden. Draft-without-Tikkie validation not changed.
- M-13: `<meta name="referrer" content="no-referrer">`.

Parked: M-2, M-3, M-4, M-5, M-6, M-9, M-10, M-11, M-12 (deploy order), M-7 for mails, M-8 draft validation.
Deploy: needs clasp push + deploy (backend changed: public API shape).
