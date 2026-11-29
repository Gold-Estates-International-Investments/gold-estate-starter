# Formaten

Per formaat: de opbouw, de lengte, de CTA's en waar het naartoe gaat. Alles komt eerst als
concept in de PMS (PMS → Blog); online pas na goedkeuring.

## Blogartikel / weetje

- 900–1.600 woorden. Kop: hoek of vraag, met de zoekterm.
- Inleiding van 2–3 zinnen met het antwoord meteen; dan heldere h2's.
- Halverwege: de site zet zelf het woningalertblok (plaatsen uit het artikel).
- Einde: korte samenvatting; de site voegt de passende CTA en woningen toe.
- 3–5 veelgestelde vragen. Bronnen onderaan.
- Opleveren: `write-blog.mjs` (workflow "Write blog") of als concept via de PMS.

## Gids

- 2.500–5.000 woorden, praktisch, stap voor stap. Kop: wat de lezer na het lezen kan.
- Elke sectie eindigt met wat het voor de lezer betekent.
- In de pdf komen er vanzelf een rekenvoorbeeld, een stappenlijst, een kostenoverzicht en
  "Jouw situatie" bij.
- Opleveren: JSON in `scripts/pms-import/guides/<key>.json`, dan `guides.mjs <key>`.

## Marktbarometer (kwartaal- of maandmagazine per markt)

Opbouw (zie `write-report.mjs`):
1. Cover: titel, editie, kop (hoek), foto, badge ("8 gouden tips").
2. Voorwoord van Bruno De Troch, met foto, en "In deze editie".
3. De markt: positieve inleiding, 4 sterke cijfers, grafiek, populairste wijken of plaatsen.
4. Wat wij verwachten: 4 factoren, "In het kort".
5. Waar je geld het hardst werkt: 3 plaatsen met instapprijs, prijs per m² en gemeten rendement.
6. Twee opties naast elkaar (bv. Dubai Islands en Palm Jumeirah; Costa Blanca en Costa del Sol).
7. Uit de praktijk: column van de specialist (Dubai: Vanessa Aerens; Spanje: Nicolas Devriendt).
8. Acht gouden regels van een collega (Dubai: Pieter Moyson; Spanje: Sylvia Vandenberghe).
9. Golden Visa (Dubai) of kosten, NIE en verhuur (Spanje).
10. Drie projecten uit ons aanbod (uit de PMS).
11. Agenda van de komende maanden.
12. Vooruitblik van Bruno Van Den Driessche.
13. Vragen, bronnen, "Ook interessant: de andere markt".
14. Achterkant: het team, de 3 stappen, het contact.
Landingspagina, cover en advertenties gebruiken dezelfde kop en 3 kerncijfers (hoeken die een
investeerder wil weten, nooit een daling).

## Landingspagina (campagne)

- Geen menu. Links de hoek en 3 kerncijfers, rechts meteen het formulier.
- Daarna: wat je krijgt, de specialist, wat klanten zeggen, erkenningen, opnieuw de knop.

## Social post

- Hoek in de eerste zin, 2–4 korte alinea's, CTA met link, uitnodiging om te volgen.
- Instagram: link in bio; LinkedIn: zakelijker; Bruno's eigen account: in zijn stem (ik-vorm,
  boerenzoon en bouwman, recht voor de raap, met een zachte kern).

## Advertentie (Meta)

- Beeld: kop + 3 kerncijfers + knop. Primaire tekst A (cijfers), B (specialist), C (kort).
- Altijd een gratis aanbod (marktbarometer, gids, gesprek), nooit een korting.
