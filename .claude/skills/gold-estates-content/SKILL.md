---
name: gold-estates-content
description: Schrijft en vernieuwt alle content van Gold Estates (blogartikels, weetjes, gidsen, marktbarometers en andere pdf's, landingspagina's, social posts, advertenties, mails) in de huisstijl: commercieel, professioneel en positief, altijd met hoek → CTA → waarde → CTA → aanbod. Gebruik bij elk idee, voorbeeld of onderwerp dat content moet worden, en bij het nakijken van bestaande content.
---

# Gold Estates content

Elke tekst van Gold Estates volgt dezelfde huisstijl: `reference/huisstijl.md`. Lees die eerst,
helemaal. De automatische schrijvers (scripts/pms-import/*.mjs) gebruiken hetzelfde bestand, dus
wat je daar aanpast, geldt overal.

## Werkwijze

1. **Begrijp het idee.** Wat is het onderwerp, voor wie (Belgische of Nederlandse koper,
   investeerder, iemand die wil verhuizen), welke markt (Spanje, Dubai, beide), welk formaat?
   Een voorbeeld van een ander bedrijf: neem de opbouw en de toon over, nooit hun tekst, namen,
   cijfers of opmaak één op één.
2. **Kies het formaat** in `reference/formaten.md` (blog, gids, marktbarometer, landingspagina,
   social post, advertentie, mail). Volg de opbouw van dat formaat.
3. **Zoek de feiten** op officiële of erkende bronnen (zie huisstijl). Elk cijfer met bron en
   periode. Wat niet te verifiëren is, laat je weg.
4. **Kies de hoek**: wat wil de lezer weten, waar zit de kans? Schrijf de kop als belofte van
   waarde of als nieuwsgierige vraag, nooit als belofte van rendement.
5. **Schrijf** volgens het ritme hoek → CTA → waarde → CTA → aanbod.
6. **Controleer** met `reference/checklist.md`, punt voor punt. Herschrijf tot alles klopt.
7. **Lever op** zoals in `reference/formaten.md` per formaat staat (meestal als concept in de PMS,
   via de bestaande scripts en workflows). Niets gaat online zonder goedkeuring van een mens.

## Bestaande hulpmiddelen

- Blogartikels: `scripts/pms-import/write-blog.mjs` (workflow "Write blog"), vernieuwen:
  `blog-refresh.mjs`.
- Gidsen: `write-guide.mjs` + `guides.mjs` (vertalen en opslaan als concept).
- Marktbarometer: `write-report.mjs` (workflow "Market report"), pdf: `guide-pdf.mjs` +
  `report-pdf.mjs`, advertentiebeelden: `report-ads.mjs`.
- Social posts: `social-plan.mjs`.
- Landingspagina's: `src/components/landing/`.

Antwoord de gebruiker altijd in het Nederlands (zie CLAUDE.md).
