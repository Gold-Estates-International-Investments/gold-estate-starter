# Stand van zaken en afspraken (Gold Estates)

Dit document is het geheugen over alle gesprekken heen. Elk nieuw gesprek met Claude leest het
eerst (zie `CLAUDE.md`). Werk het bij als er iets beslist of afgewerkt wordt: wat hier staat,
geldt. Laatste grote update: 4 december 2026 (SEO-fixes Search Console, snelheid).

## 1. Hoe we samenwerken

- **Altijd Nederlands** naar Bruno. Prompts voor andere systemen (AI Studio, scripts) mogen
  Engels, in een eigen blok, met uitleg in het Nederlands. Code en commits in het Engels.
- **Per onderwerp een nieuw, kort gesprek** (social, marktbarometer, SEO, leads, …). Lange
  gesprekken zijn veel duurder. Eén gesprek tegelijk laten werken aan dezelfde bestanden.
- **Werkwijze** (Bruno, 3 dec.): Claude doet alles wat kan (code, PR's samenvoegen na akkoord,
  connectoren); Bruno doet alleen wat Claude niet kan of mag: SQL + Publish in AI Studio,
  tokens/wachtwoorden zelf invullen, "ja" bij wat online gaat of geld kost. Elke taak eindigt met
  één kort lijstje "Jouw stappen" met kopieerblokken. In cloudsessies geen pagina's in de
  zijbalk (werkt daar niet). Niet-geheime ID's mogen in de code; alleen echte geheimen in
  Secrets.
- **Online zetten**: `main` synchroniseert met AI Studio. Een SQL-bestand laat Bruno uitvoeren
  in AI Studio met de prompt "Run the SQL file db/pms/0XX_….sql, unchanged.", daarna klikt hij
  **Publish**. Geef die prompt altijd letterlijk. Wat de site nodig heeft (nieuwe import-acties,
  pagina's), werkt pas na Publish: houd daar rekening mee bij de volgorde.
- **Nooit gepubliceerde git-geschiedenis herschrijven** (geen force push, rebase, amend).
- **Niets online zonder goedkeuring van een mens**: teksten komen als concept in de PMS.
- **Eerlijk melden**: zeggen wat getest is en wat niet; pdf's en pagina's nakijken zoals de
  gebruiker ze ziet (ook in Apple-pdf-lezers: geen doorzichtigheid in pdf's).
- **Design**: voor alles wat de gebruiker ziet de skill `impeccable` gebruiken; content via de
  skill `gold-estates-content` (huisstijl: commercieel, positief, hoek → CTA → waarde → CTA →
  aanbod; nooit dalingen als kop; geen concurrenten, geen commissie, geen promoties).
- **Zware jobs** (imports, grote herschrijvingen) alleen 's nachts (22:00–06:59 Brussel) of
  met akkoord.

## 2. Vaste regels

- Geheimen nooit in de repository of in de chat; ze staan in AI Studio (Secrets) of GitHub
  Secrets (o.a. `ANTHROPIC_API_KEY`, `IMPORT_TOKEN`, `GOAT_API_KEY`, `GHL_PRIVATE_TOKEN`).
- Persoonsgegevens (namen, e-mails, gsm's van leads) nooit in logboeken van GitHub-taken.
- Eén toestemmingsvakje op formulieren; de toestemming wordt per lead bewaard (db/pms/078).
- Het nummer **+32 460 25 68 49** is enkel om te **bellen**, niet voor WhatsApp.
- Bedrijfsgegevens: `docs/bedrijfsgegevens.md`. GOAT-endpoints: `docs/goat-api.md` (het
  GOAT-dashboard op gold-estates.vercel.app bestaat niet meer; nieuw adres vragen aan Goat
  Marketing).
- Cloudsessies (omgeving "Accenta") hebben netwerkgeheimen voor GOAT en GHL
  (services.leadconnectorhq.com, integratie "GHL alleen lezen"): de proxy voegt de sleutel toe,
  Claude ziet hem nooit. Claude gebruikt GHL alleen om te lezen en toont enkel totalen, geen
  namen of contactgegevens. Sleutel intrekken in GHL stopt alleen deze toegang.
- Regio's waar we actief zijn: Costa Blanca, Costa Cálida, Costa de Almería, Costa del Sol,
  Tenerife (Costa Adeje) en Dubai. Geen voorstellen of pagina's over andere regio's.

## 3. Het team (zoals in de pdf's en op naam van teksten)

- **Dubai**: Vanessa Aerens (specialist internationaal vastgoed, leidt Dubai, opent het
  magazine), Pieter Moyson (Sales Manager), Bruno Van Den Driessche (medeoprichter,
  International Sales), Joost Busschaert (titel voorlopig "Bedrijfsadviseur Dubai", te
  bevestigen; niet op de website, wel in de pdf).
- **Spanje**: Nicolas Devriendt (Sales Manager Spanje, leidt Spanje), Sylvia Vandenberghe
  (Sales Advisor), Vanessa Aerens (zaakvoerder).
- **Bruno De Troch** (oprichter) staat niet in de marktbarometers.
- Teksten op naam van een teamlid: alleen advies en mening, en laten nalezen.

## 4. Wat er draait (GitHub Actions)

| Taak                         | Wanneer                  | Model                   | Wat                                                                                                                         |
| ---------------------------- | ------------------------ | ----------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| PMS import (+ woningteksten) | elke nacht               | Opus (batch)            | feeds; nieuwe woningen herschrijven, max. 150/nacht                                                                         |
| Social planner               | elke nacht               | Opus                    | max. per week: FB 4, IG 4, LinkedIn 2, Google 1, Bruno's accounts 2; nooit 2 dagen na elkaar                                |
| Blogindeling (blog-targets)  | elke nacht               | Haiku                   | plaatsen/regio/soort per artikel                                                                                            |
| Blog-CTA's                   | op vraag/nacht           | Haiku                   | één vraag van de adviseur per artikel                                                                                       |
| Blogvernieuwing              | maandag                  | Opus (vertalen: Sonnet) | top 50 Search Console, 10/week; daarna enkel 1e maandag van de maand                                                        |
| Nieuwe blogs                 | maandag                  | Opus                    | concepten                                                                                                                   |
| Top 3 (page-boost)           | dinsdag                  | Opus                    | aanvulling onder pagina's op positie 4–20; NL/VL ×1,5, EN ×1,3, FR ×0,8; één pagina per zoekopdracht; nooit nieuwe pagina's |
| Gids-pdf's                   | elke nacht               | Sonnet                  | pdf's van gewijzigde gidsen                                                                                                 |
| Gidsen                       | 1e en 15e                | Opus                    | nieuwe gidsen                                                                                                               |
| SEO (Search Console)         | elke nacht               | Opus (ideeën)           | cijfers + wekelijkse ideeën                                                                                                 |
| Marktbarometer               | met de hand, maandelijks | Opus                    | Dubai en Spanje tegelijk; pdf + advertenties                                                                                |
| Wekelijkse mail              | dagelijks                | –                       | woningvoorstellen                                                                                                           |
| Meta ads                     | elke nacht               | –                       | cijfers alle campagnes, Meta-formulierleads, GOAT-fases, Conversions API; maakt of wijzigt nooit campagnes                  |

Kosten per taak: **PMS → Kosten** (db/pms/083). Elk script noteert verbruik via
`scripts/pms-import/usage.mjs`.

## 5. Belangrijke beslissingen

- **Woningteksten**: alleen herschrijven bij een echt nieuwe of echt gewijzigde tekst van de
  bron. Prijs, units of bouwvoortgang mogen nooit een nieuwe tekst uitlokken (fout in de
  Dubai-import, hersteld met de "v2:"-vingerafdruk en db/pms/084).
- **Modellen** (beslist door Bruno, 3 dec.): **Opus** voor social posts, Top 3, woningteksten,
  marktbarometer, gidsen, nieuwe blogs en onderzoek; **Sonnet** voor vertalingen en pdf-teksten;
  **Haiku** voor blog-CTA's en de blogindeling.
- **Social posts** worden nooit verwijderd, alleen verschoven (workflow "Social spread out").
- **Marktbarometer-pdf**: magazinelayout (report-pdf.mjs, magHtml), cover zwart-wit getint in
  de marktkleur, foto's met bewerking ingebakken, geen doorzichtigheid, auteur in een klein
  kader, "Bel ons".
- **XML-feeds voor makelaars** (`/feeds/<project>.xml`, bv. /feeds/iconic.xml, Kyero v3): altijd
  live uit de PMS, alleen beschikbare units (`?option=1` ook optie), en **alles wat de PMS heeft**:
  alle foto's, plannen, video en virtuele tour, prijs, oppervlaktes, energielabel, kenmerken,
  afstanden, oplevering, eigen teksten per taal + projecttekst. Nieuwe velden in de PMS horen
  er ook in (src/lib/project-feed.server.ts).
- **Unitnummering** van eigen projecten (GE-ICO_3 - 6.01, GE-PS 0.01, GE-BLR J6 …) is dé
  referentie van een projectunit: in het unit-overzicht, op de pagina van de unit (veld
  Referentie) en als `ref` in de XML-feed. De interne codes (GE_APP_…) zijn voor het gewone
  aanbod. In de PMS staat de nummering in het veld legacy_reference, altijd geschreven als
  "GE-ICO_2 - 5.07" (db/pms/085).
- **Units op projectpagina's**: standaard gesorteerd op onze nummering (oplopend, 4.01, 4.02 …,
  5.01); sorteren op prijs (laag/hoog) en filteren op beschikbaar / in optie / verkocht; de kop
  toont altijd "X van Y beschikbaar", en bij een filter hoeveel units getoond worden.
- **Testleads**: knop "Test" in PMS → Aanvragen; testen tellen nergens mee (db/pms/082).
- **Knoppen** breken nooit uit hun kader (min-height, tekst mag op twee regels).
- **Filterpaneel op de homepage**: de hero groeit mee als het paneel open is, anders werden
  slaapkamers, prijs, extra's en de knop afgeknipt op tablet/laptop (4 dec.).
- **SEO-fixes Search Console** (4 dec.): gemeente- en typepagina's zonder eigen pagina (geen
  tekst in src/data/areas of < 3 woningen; 31 gemeenten) geven een 301 naar de regiopagina in
  dezelfde taal; "In de buurt" linkt alleen nog naar gemeenten met een pagina. Oude adressen
  gaan in **één** 301 naar de definitieve pagina (server volgt de eigen 301's, src/server.ts).
  De root `/` is de Engelse pagina en x-default: altijd 200, nooit een taalomleiding op taal
  of locatie (alleen wie zelf een taal koos, cookie ge_lang, gaat naar die taal); bezoekers
  krijgen een taalsuggestie. Oude Mediaelx-paden (/modules/, *.php …) geven 410. `/…/null`
  → 301 naar het overzicht. Gidsen met een gewijzigde slug → 301. Controle:
  `node scripts/seo-check/check.mjs` (alle sitemap-URL's, voorbeelden, interne links).
- **Snelheid** (4 dec.): het platform (AI Studio) zet `no-cache` op elke HTML-pagina en
  verbiedt de Cloudflare-cache in de Worker. De site markeert openbare HTML nu met
  `Cloudflare-CDN-Cache-Control: s-maxage=300, stale-while-revalidate=86400` (niet voor
  /pms-admin, /api, previews, cookies). Werkt pas met een Cache Rule in Cloudflare (bij
  Bruno). Lettertype zelf gehost, hero-foto als AVIF met preload.
- **Foto's op de site** staan altijd op onze eigen site of in Supabase, nooit rechtstreeks van
  Unsplash of andere externe sites (de Dubai-foto op de homepage verdween zo, 3 dec.). De
  Dubai-projectfoto's (files.alnair.ae) zijn nog extern: verhuizen staat gepland, samen met
  een nachtelijke sitecontrole (kapotte foto's, knoppen, links).
- **Meta-advertenties** (3 dec., docs/meta-ads.md): app "XMS Marketing & Sales OS"
  (1398512392213553), systeemgebruiker "XMS OS – API", account act_1329197531843839, dataset
  "GOAT | Gold Estates V1" (1045833471745308). De PMS maakt alleen **gepauzeerde** concepten
  (naam `[PMS] …`, max. € 50/dag, HOUSING BE+NL, 18–65+), past alleen `[PMS]`/`[PMS-BDT]`-
  campagnes aan, raakt campagne 120251920916900389 nooit aan en zet **nooit** iets aan: dat doet
  Bruno met "ja" via de Meta Ads-connector. Alle campagnes zijn wel zichtbaar (PMS →
  Meta-advertenties). Zonder token: demomodus. Drie varianten: landingspagina, Meta-formulier en
  WhatsApp (gesprek met de bot, geen formulier); WhatsApp pas inzetten als de eerste twee niet
  volstaan. Beslissingen WhatsApp: docs/meta-ads.md §9b.

## 6. Lopende zaken

Bij Bruno:

- .be-domeinen (7 dec.): gold-estates.be en goldestates.be (DNS bij Neostrada, A-record
  31.186.169.41) tonen via https een fout (certificaat van group.totaalholding.nl) en een lege
  Neostrada-standaardpagina, geen omleiding. Advies: DNS naar Cloudflare en daar één Redirect
  Rule (301 → https://gold-estates.com/nl-be), of bij Neostrada SSL aanzetten voor de
  doorverwijzing. "golestates.be" bestaat niet (niet geregistreerd). Opgelost (7 dec.):
  gold-estates.be, goldestates.be en gold-estates.eu (met en zonder www) zijn extra domeinen
  in AI Studio. AI Studio zelf stuurt ze met een 301 naar gold-estates.com, pad en query
  behouden (getest via https). De regel in src/server.ts is alleen een vangnet.
- Cloudflare (zone gold-estates.com): Cache Rule "HTML aan de rand" (hostname gold-estates.com,
  niet /pms-admin*, /api*): Eligible for cache, Edge TTL "use cache-control header if present,
  bypass if not". En de WAF-regel die *.php / /modules/ met 403 blokkeert uitzetten of laten
  overslaan, anders ziet Google de 410 niet.
- Instagram → Facebook doordelen uitzetten voor Gold Estates (Accountcentrum).
- Testleads van 25 november als test markeren (PMS → Aanvragen, 30 dagen).
- Top 3-voorstellen nalezen en goedkeuren (PMS → SEO & Content → Top 3).
- Marktbarometers nalezen (vooral stukken op naam van teamleden); titel van Joost bevestigen;
  BRN van Vanessa voor Dubai-advertenties (en Trakheesi nakijken).
- Abonnement: Claude Pro is te klein; advies Max 20x met een limiet op extra verbruik.
- GOAT-dashboardadres opvragen bij Goat Marketing; API-sleutel uit het Google Doc halen of
  laten vernieuwen.
- Meta: db/pms/086_meta_ads.sql laten uitvoeren; token van "XMS OS – API" maken en als
  enige secret `META_SYSTEM_USER_TOKEN` in AI Studio zetten (de ID's staan in de code); daarna
  GitHub → Actions → "Meta ads" eenmaal met 90 dagen draaien.
- GOAT-fases staan in de code (hot lead + intake + infotrip = gekwalificeerd, Sold = verkoop);
  geen secrets meer nodig. Verkoopprijs, woning en herkomst komen uit GHL en de sheet
  "Commissies overzicht", niet uit GOAT.
- Conversions API: er loopt al een serverflow naar dataset "GOAT | Gold Estates V1"
  (INTAKE_BOOKED, INTAKE_DONE, INFOTRIP_BOOKED, SALE, LOST; vermoedelijk GHL-workflow
  "[BDT] GOAT2META => DYNAMIC CONVERSIONS"). De PMS-CAPI (QualifiedLead/Purchase) zou dezelfde
  momenten dubbel sturen. Beslissen: één eigenaar per event (advies: bestaande flow houden, PMS
  stuurt niets). Bruno: in GHL nakijken welke workflow deze events stuurt.

Bij Claude (voorgesteld of afgesproken, nog te doen):

- **Sitecontrole** (voorstel 4 dec., wacht op keuze van Bruno): nachtelijke Playwright-check
  zonder AI, resultaten in PMS → Sitecontrole (SQL wordt db/pms/088). GitHub Free: ±2.000
  min/maand, nu al ±1.500 gebruikt (+ Meta ads elke nacht); daarom advies: elke nacht 2 talen
  (±150–180 min/maand) + snelle check van alle Dubai-foto-URL's. Daarna Dubai-foto's
  (5.331, ±1,6 GB) naar Supabase via copy-images/shrink, en de 4 Unsplash-foto's in
  src/data/gold-estates.ts. Supabase-abonnement nakijken (gratis = 1 GB opslag).
- Conversie verhogen: brochure-download op woning- en projectpagina's, vaste knop op gsm,
  marktbarometer-aanbod op blogs/gidsen, meetoverzicht per pagina (bezoekers vs. leads).
- Advertentiebeelden Dubai opnieuw met de nieuwe kerncijfers; campagnedocument bijwerken.
- Trage databankvragen in de PMS aanpakken (tot 5 s).
- Meta-advertenties: eerste live test zodra het token er is (één concept, nakijken in Ads
  Manager); URL-tags op de bestaande campagnes voorstellen; WhatsApp-leads uit XMS in de PMS.
- Later: video-ecosysteem, WhatsApp-meldingen via XMS.
