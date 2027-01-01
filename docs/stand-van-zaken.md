# Stand van zaken en afspraken (Gold Estates)

Dit document is het geheugen over alle gesprekken heen. Elk nieuw gesprek met Claude leest het
eerst (zie `CLAUDE.md`). Werk het bij als er iets beslist of afgewerkt wordt: wat hier staat,
geldt. Laatste grote update: 7 december 2026 (gemeentepagina's verrijkt, vaste URL's
woningen/projecten, SEO/AIO/GEO-basis, snelheid gsm);
eerder 4 december 2026 (formulieren sneller, SEO-fixes Search Console,
snelheid).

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
- **Bestandsgrootte** (26 dec.): AI Studio kan geen bestand boven ±800 regels / 30 KB wijzigen. Nieuwe
  code dus in eigen, kleine bestanden zetten; `import.server.ts` (2.750 regels) niet meer aanpassen.
- **Nooit gepubliceerde git-geschiedenis herschrijven** (geen force push, rebase, amend).
- **Volautomatisch publiceren (Bruno, 7 dec.; vervangt "niets online zonder goedkeuring")**:
  automatisch gemaakte teksten (blogs, gidsen, vernieuwingen, Top 3, gemeenteteksten, FAQ)
  gaan zonder menselijke goedkeuring en zonder vetovenster online, mits ze de automatische
  kwaliteitscontrole halen (feiten met bron, regel Meerwaarde, toegelaten regio's, geen
  overlap). Wat de controle niet haalt, blijft concept. **Ingebouwd 12 dec.** (Bruno: "ik wil
  zelf niets meer goedkeuren"): GitHub Action "Auto publish" (elke ochtend 05:47 UTC en met de
  hand), import-actie `auto_publish`, `src/lib/pms/auto-publish.server.ts`. Zet online:
  blogvernieuwingen, nieuwe artikels en gidsen van Claude (op hun geplande datum, op naam van
  Bruno De Troch), gemeenteteksten en Top 3. Controle: genoeg tekst, bronnen bij vernieuwingen,
  geen concurrenten/portalen, geen plaatshouders of redactienotities, alleen onze regio's in een
  nieuwe titel, volledig (alle talen, coverfoto). Wat niet slaagt, blijft concept met de reden
  in de samenvatting van de run. Partnerpagina's vallen er (nog) buiten.
  Uitzonderingen: advertenties met budget (blijven gepauzeerde concepten). Open: akkoord van
  Vanessa, Nicolas en Bruno VDD om automatisch onder hun naam te verschijnen (regel §3);
  zolang dat er niet is, staan automatisch gepubliceerde teksten op naam van Bruno De Troch.
- **Zelf meedenken (Bruno, 7 dec.)**: Claude meldt na elke taak ongevraagd wat er nog
  ontbreekt om de beste te zijn in SEO, AIO en GEO (en in UX/conversie), kort en gerangschikt
  op effect, en legt bij nieuwe onderwerpen zelf de sterkste concurrent ernaast. Niet wachten
  tot Bruno het ontdekt.
- **Meerwaarde (Bruno, 7 dec.)**: alles wat automatisch gemaakt wordt, moet echte meerwaarde
  hebben: een echte vraag van kopers beantwoorden, eigen gegevens (woningen, prijzen, vluchten)
  of lokale kennis toevoegen, feiten met bron, en duidelijk anders zijn dan wat al op de site staat.
  Geen tekst om de tekst. Bij twijfel liever niet publiceren. Ook als publiceren automatisch wordt.
- **Eerlijk melden**: zeggen wat getest is en wat niet; pdf's en pagina's nakijken zoals de
  gebruiker ze ziet (ook in Apple-pdf-lezers: geen doorzichtigheid in pdf's).
- **Design**: voor alles wat de gebruiker ziet de skill `impeccable` gebruiken; content via de
  skill `gold-estates-content` (huisstijl: commercieel, positief, hoek → CTA → waarde → CTA →
  aanbod; nooit dalingen als kop; geen concurrenten, geen commissie, geen promoties).
- **Zware jobs** (imports, grote herschrijvingen) alleen 's nachts (22:00–06:59 Brussel) of
  met akkoord.
- **Ook gesprekken starten overdag niets zwaars (Bruno, 7 dec.)**: een Claude-gesprek start
  tussen 07:00 en 21:59 geen zware taak met de hand, ook niet "om te controleren": imports,
  backfills, herschrijvingen, blogschrijver, blogvernieuwing, gidsen, vertalingen,
  gemeenteteksten, Top 3, SEO, social planner. Wel: inplannen voor de nacht (PMS → Planning of
  een geplande start na 22:00), of een kleine test van hoogstens 3 items. Overdag een zware run
  alleen als Bruno die ene run uitdrukkelijk vraagt; meld dan wat het kost en hoelang het duurt.

## 2. Vaste regels

- Geheimen nooit in de repository of in de chat; ze staan in AI Studio (Secrets) of GitHub
  Secrets (o.a. `ANTHROPIC_API_KEY`, `IMPORT_TOKEN`, `GOAT_API_KEY`, `GHL_PRIVATE_TOKEN`).
- Persoonsgegevens (namen, e-mails, gsm's van leads) nooit in logboeken van GitHub-taken.
- Eén toestemmingsvakje op formulieren; de toestemming wordt per lead bewaard (db/pms/078).
- Het nummer **+32 460 25 68 49** is enkel om te **bellen**, niet voor WhatsApp.
- Bedrijfsgegevens: `docs/bedrijfsgegevens.md`. GOAT-endpoints: `docs/goat-api.md`.
- **GHL-connector voor Claude** (claude.ai, Cowork, Claude Code): officiële URL
  `https://services.leadconnectorhq.com/mcp/anthropic/v2`, inloggen via OAuth (sub-account(s)
  kiezen bij het toestaan). Niet `/mcp/` (vraagt pit-sleutel + locationId-header) en niet
  `/mcp/openai/v2/` (voor ChatGPT). GHL location-id Gold Estates: 0fu8c2Te17KqLDYyr8RE.
  Gekoppeld op 5 dec. als "GHL MCP Connector" (werkt; agency-koppeling met 7 subaccounts, o.a.
  andere XMS-klanten: altijd locationId van Gold Estates gebruiken).
  Daarnaast (5 dec.) twee API-sleutelconnectors op `/mcp/`: "GHL Gold Estates (API-sleutel)"
  (subaccount-PIT + locationId-header) en "GHL Agency (API-sleutel)" (`/mcp/?account=agency`,
  agency-PIT). Beide getest: locatie, contacten en pipelines werken, met dezelfde 36 tools.
  De agency-sleutel geeft geen extra mogelijkheden maar wel toegang tot alle klanten: advies is
  enkel de subaccount-connector te houden.
- **GOAT (CRM van de verkoop)**: inloggen op **https://goldestate.salesgoat.ai/** (sinds 5 dec.;
  het oude gold-estates.vercel.app bestaat niet meer). API: n8n.srv1410779.hstgr.cloud/webhook/….
  **GOAT-connector voor Claude bestaat al in XMS Messenger** (niet opnieuw bouwen): adres
  `<XMS Messenger>/mcp` (zie XMS Messenger → Instellingen → Claude-connector), inloggen via
  OAuth met het XMS-wachtwoord. Twaalf tools: leads zoeken/oplijsten/stats, verkopers en teams
  (zonder tokens), lead aanmaken/wijzigen/archiveren, terugbelnotitie, verkopers beheren.
  GOAT-sleutel en archieffase staan in die instellingen; elk gebruik staat in het logboek.
  Gekoppeld in claude.ai als "GOAT MCP via XMS Messenger" en getest op 7 dec. (stats en
  lead opzoeken werken).
- Cloudsessies (omgeving "Accenta") hebben netwerkgeheimen voor GOAT en GHL
  (services.leadconnectorhq.com, integratie "GHL alleen lezen"): de proxy voegt de sleutel toe,
  Claude ziet hem nooit. Claude gebruikt GHL alleen om te lezen en toont enkel totalen, geen
  namen of contactgegevens. Sleutel intrekken in GHL stopt alleen deze toegang.
- Omgeving **"gold-estate-starter"** (de gewone omgeving voor deze repository, 5 dec.): beperkte
  lijst van 27 adressen (site, Supabase, feeds, Dubai-ontwikkelaars, GHL backend, Acumbamail,
  GOAT) + netwerkgeheimen voor Alnair en **GOAT** (n8n.srv1410779.hstgr.cloud, getest: 6.889
  contacten). Een nieuw geheim werkt in een lopend gesprek pas na een tijdje. Geheimen toevoegen
  via claude.ai in de browser ("Voeg geheim toe"); het scherm "Bewerk omgeving" op de iPad
  **niet opslaan**: dat zet de netwerktoegang op "Volledig".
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
| PMS import (+ woningteksten) | elke nacht               | Sonnet (batch)          | feeds; nieuwe woningen herschrijven, max. 150/nacht                                                                         |
| Social planner               | elke nacht               | Sonnet                  | max. per week: FB 4, IG 4, LinkedIn 2, Google 1, Bruno's accounts 2; nooit 2 dagen na elkaar                                |
| Blogindeling (blog-targets)  | elke nacht               | Haiku                   | plaatsen/regio/soort per artikel                                                                                            |
| Blog-CTA's                   | op vraag/nacht           | Haiku                   | één vraag van de adviseur per artikel                                                                                       |
| Blogvernieuwing              | maandag                  | Sonnet                  | top 50 Search Console, 10/week; daarna enkel 1e maandag van de maand                                                        |
| Nieuwe blogs                 | maandag                  | Opus                    | concepten; plan ma/wo/vr 09:00 steeds 3 weken vooruit (max. 6 per run), Spanje/Dubai volgens PMS → Blog                     |
| Top 3 (page-boost)           | dinsdag                  | Sonnet                  | aanvulling onder pagina's op positie 4–20; NL/VL ×1,5, EN ×1,3, FR ×0,8; één pagina per zoekopdracht; nooit nieuwe pagina's |
| Gids-pdf's                   | elke nacht               | Sonnet                  | pdf's van gewijzigde gidsen                                                                                                 |
| Gidsen                       | 1e van de maand          | Opus                    | nieuwe gidsen                                                                                                               |
| SEO (Search Console)         | elke nacht               | Opus (ideeën)           | cijfers + wekelijkse ideeën                                                                                                 |
| SEO data (dashboard)         | elke nacht 06:13         | –                       | IndexNow, sitemaps, indexcontrole, Bing, GA4, SE Ranking, uptime; maandag ook PageSpeed en top 10 acties                    |
| Marktbarometer               | met de hand, maandelijks | Opus                    | Dubai en Spanje tegelijk; pdf + advertenties                                                                                |
| Wekelijkse mail              | dagelijks                | –                       | woningvoorstellen                                                                                                           |
| Meta ads                     | elke nacht               | –                       | cijfers alle campagnes, Meta-formulierleads, GOAT-fases, Conversions API; maakt of wijzigt nooit campagnes                  |
| Gemeenteteksten (Town texts) | elke nacht 02:41         | Sonnet                  | redactionele blokken gemeente-/wijkpagina's, 8/nacht, meeste woningen eerst; concept in PMS → Gemeenten                     |

Doeladres (7 dec.): één regel in elke workflow: gekozen target > variabele IMPORT_TARGET > prod
(SITE_URL_PROD of https://gold-estates.com). Geen proef-oproep meer; "dev" alleen als je het kiest.
**Alerts** (`alerts.yml`): volgt de geplande taken via workflow_run (geen eigen cron); mislukt er
één, dan mail naar de PMS-admins (of pms_settings "alert_email") en een rode balk bovenaan de PMS,
hoogstens één mail per probleem per dag; een geslaagde run haalt de melding weg. Controleert ook
of er binnen 10 dagen een goedgekeurd artikel gepland staat. Meta ads wordt niet gevolgd.

Gemeten kosten (7 dec., eerste runs): nieuw artikel ±$3,2 (7 talen), blogupdate ±$4, gids ±$12.
**Blogartikels = één taak, oud en nieuw samen (12 dec., Bruno):** eerst de Search Console-top 50
vernieuwen (10/week, niets anders erbij); daarna alleen vernieuwen met een reden (kliks of
positie gedaald, een zoekkans waarop het artikel al gevonden wordt, of een jaar niet
bijgewerkt), max. 4/week, nooit 2× binnen 90 dagen. Nieuwe artikels alleen voor zoekkansen die
geen bestaand artikel dekt. Eén maandbudget: $30 (sinds 17 dec.; was $180 tijdens de top 50, daarna $60)
(`scripts/pms-import/blog-match.mjs`; BLOG_BUDGET_USD / BLOG_BUDGET_TOP50_USD). In PMS → Kosten
één regel "Blogartikels (oud en nieuw)". Gemeenteteksten stoppen vanzelf als alle gemeenten
met ≥3 woningen een tekst hebben; daarna stuurt Top 3 bij.

Kosten per taak: **PMS → Kosten** (db/pms/083). Elk script noteert verbruik via
`scripts/pms-import/usage.mjs`.

## 5. Belangrijke beslissingen

- **Woningteksten**: alleen herschrijven bij een echt nieuwe of echt gewijzigde tekst van de
  bron. Prijs, units of bouwvoortgang mogen nooit een nieuwe tekst uitlokken (fout in de
  Dubai-import, hersteld met de "v2:"-vingerafdruk en db/pms/084).
- **Modellen** (Bruno, 17 dec., besparingsplan; vervangt de keuze van 3 dec.): **Opus** alleen
  nog voor nieuwe blogs, gidsen en de marktbarometer; **Sonnet** voor social posts, Top 3,
  woningteksten, gemeente- en plaatsteksten, blogvernieuwing, vertalingen en pdf-teksten;
  **Haiku** voor blog-CTA's en de blogindeling.
- **Max-API-tegoed (Bruno, 21 dec.)**: $100/maand gekoppeld aan org XMS Marketing & Sales
  (volgend tegoed 5 jan.). Standaardplafond daarom $100/maand vanaf januari; december 2026
  eenmalig $439 ($339 al uitgegeven + tegoed). Onderstaande $120 is daarmee vervangen.
- **Maandplafond Claude (Bruno, 17 dec.)**: alle automatische Claude-taken samen max. **$120 per
  maand** (`scripts/pms-import/usage.mjs`, GitHub-variabele `CLAUDE_MONTH_CAP_USD`). Bereikt:
  taken stoppen netjes tot de 1e van de volgende maand en de PMS toont "Maandplafond Claude
  bereikt". Blogbudget (oud + nieuw) $30/maand. Grote eenmalige runs (alles vertalen,
  alles herschrijven) alleen na apart akkoord, met een tijdelijk hoger plafond.
  Uitzondering (Bruno, 17 dec.): de 8 hoofdtermpagina's (pillar-pages) draaien op Sonnet met een
  eigen budget van $50/maand (`CLAUDE_BUDGET_USD`, variabele `CLAUDE_PILLAR_BUDGET_USD`), los van de $120.
- **Claude via het Max-abonnement (Bruno, 21 dec.)**: alle nachttaken draaien via Claude Code
  (`claude -p`) op Bruno's Max-abonnement zodra GitHub-secret `CLAUDE_CODE_OAUTH_TOKEN` bestaat
  (`claude setup-token` op Bruno's Mac). Geen API-kosten; telt wel mee in de abonnementslimieten.
  Limiet bereikt: taak stopt netjes, PMS-melding "Limiet Claude-abonnement bereikt", rest volgt
  de volgende nacht. Terug naar de betaalde API: GitHub-variabele `LLM_BACKEND=api`. Code:
  `scripts/pms-import/subscription.mjs` (via `trackUsage`). Live-functies (YouTube in het PMS,
  leadprofiel XMS Messenger) blijven op de API.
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
- **Beschikbaarheid ICONIC** (15 dec.): de website is de bron voor beschikbaarheid en prijzen (sales gaat erop af). Stand 15 dec.: 13 van 68 beschikbaar (4.01–4.04, 7.04–7.06, 7.12, 7.15, 7.16, 6.05, 6.06, 7.11), via db/pms/105. iconic-tenerife.eu is een apart AI Studio-project met eigen, vaste cijfers: bij elke wijziging ook daar bijwerken.
- **Units op projectpagina's**: standaard gesorteerd op onze nummering (oplopend, 4.01, 4.02 …,
  5.01); sorteren op prijs (laag/hoog) en filteren op beschikbaar / in optie / verkocht; de kop
  toont altijd "X van Y beschikbaar", en bij een filter hoeveel units getoond worden.
- **Testleads**: knop "Test" in PMS → Aanvragen; testen tellen nergens mee (db/pms/082).
- **Knoppen** breken nooit uit hun kader (min-height, tekst mag op twee regels).
  Uitzondering: de knop in de kopbalk heeft geen min-height (anders steekt de hele rij 4 px
  onder de kopbalk uit, met lijntjes in de hero; 4 dec.).
- **Letterbord homepage**: alleen SPANJE en DUBAI (T&T Design als derde woord teruggedraaid
  op vraag van Bruno, 4 dec.).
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
  AI Studio, zie §6). Lettertype zelf gehost, hero-foto als AVIF met preload.
- **Snelheid op gsm** (7 dec., SEO-gesprek onderwerp 1): de server zet de head in gsm-volgorde
  (src/lib/html-order.ts): de LCP-foto (fetchPriority high) direct na de CSS, lettertype en de
  ~56 modulepreloads onderaan de body (alle scripts blijven, hydratatie even snel). Kaartfoto's
  onder de vouw (home, regio, gelijkaardige woningen) laden lazy; alleen /aanbod laadt de
  eerste 2 meteen. Woningslider: foto 3+ pas na het laden. Menu en footer delen één
  gidsen-oproep (was 2× per pagina). Lokale meting (Lighthouse mobiel, met compressie):
  home LCP 5,0 → 2,4 s; aanbod/regio/woning gelijk (±2,0–2,3 s). Productie opnieuw meten na
  Publish. Homepage haalt nog maar de 3 getoonde artikels op (getHomeJournal), niet de hele
  blogindex. TTFB vanuit de VS is 0,24–1,3 s; de edge-cache mag van het platform niet (altijd
  MISS) en dat is niet te wijzigen, ook niet via AI Studio-support: geen Cloudflare-voorstellen
  meer doen.
- **Foto's op de site** staan altijd op onze eigen site of in Supabase, nooit rechtstreeks van
  Unsplash of andere externe sites (de Dubai-foto op de homepage verdween zo, 3 dec.). De
  woningfoto's van de feeds (66.648, waarvan Dubai/files.alnair.ae 5.331) zijn nog extern
  (via wsrv.nl): plan is ze allemaal naar eigen opslag te zetten; daarna is een aparte
  fotocontrole niet nodig.
- **Formulieren** (4 dec.): de server antwoordt "Bedankt" zodra de lead in `leads` staat;
  HighLevel, XMS, wekelijkse mail en bevestigingsmail volgen op de achtergrond
  (`ctx.waitUntil`, src/lib/background.server.ts); mislukt HighLevel, dan neemt de nachtelijke
  retry het over. Turnstile laadt zodra het formulier in beeld komt, max. 1,5 s wachten.
  Alleen honeypot, "te snel" (< 2,5 s) en > 2 links houden iets tegen. Limiet (vangnet):
  20/10 min en 50/dag, niet bevestigd 10/10 min; daarboven toch "Bedankt", bewaard met label
  **Limiet bereikt** (tag `limiet-bereikt`), niet naar CRM/XMS, nakijken in PMS → Aanvragen.
  Zelfde e-mail + formulier + pagina binnen 2 min = stil overgeslagen. Telefoon altijd E.164
  (src/lib/phone-e164.ts): land herkend aan cijfers en lengte, voor heel Europa + VAE
  (phone-countries.ts), samen met land van de bezoeker en taal. Lukt dat niet, dan vraagt het
  formulier één keer de landcode (phone-ask.ts); hetzelfde nummer opnieuw sturen gaat wel door.
  Reden: HighLevel zet +32 voor elk nummer zonder "+" (Roemeense lead, 25 dec.). GA4: `generate_lead` via dataLayer (alleen met toestemming
  statistieken; form, page_type, property_ref, language). GOAT-controle: eerst e-mail, dan
  telefoon; lege body = niet gevonden; verkoper staat in goat_note. Meetscript:
  scripts/forms/measure-forms.cjs (4G, headless): vóór ±5 s, na 1,74–2,25 s (21/21 gelukt);
  daarvan 1,5 s wachten op Turnstile (geeft een testbrowser nooit een token), server ±0,3 s.
  Testaanvragen gaan ook naar HighLevel, XMS en GOAT: daar zelf verwijderen.
- **Meta-advertenties** (3 dec., docs/meta-ads.md): app "XMS Marketing & Sales OS"
  (1398512392213553), systeemgebruiker "XMS OS – API", account act_1329197531843839, dataset
  "GOAT | Gold Estates V1" (1045833471745308). De PMS maakt alleen **gepauzeerde** concepten
  (naam `[PMS] …`, max. € 50/dag, HOUSING BE+NL, 18–65+), past alleen `[PMS]`/`[PMS-BDT]`-
  campagnes aan, raakt campagne 120251920916900389 nooit aan en zet **nooit** iets aan: dat doet
  Bruno met "ja" via de Meta Ads-connector. Alle campagnes zijn wel zichtbaar (PMS →
  Meta-advertenties). Zonder token: demomodus. Drie varianten: landingspagina, Meta-formulier en
  WhatsApp (gesprek met de bot, geen formulier); WhatsApp pas inzetten als de eerste twee niet
  volstaan. Beslissingen WhatsApp: docs/meta-ads.md §9b.

- **SEO/AIO/GEO-basis** (7 dec., na vergelijking met Directimo): menu linkt regio's en
  Dubai-wijken naar hun vaste pagina (niet meer naar zoekresultaten); footer heeft een kolom
  Regio's; menu, footer en favorieten gebruiken geen H2/H3 meer (alleen de pagina-inhoud);
  `/llms.txt` wordt automatisch opgebouwd uit regio's, gemeenten, gidsen en projecten
  (src/lib/llms.server.ts); robots.txt noemt ook Amazon, DuckDuckGo, Mistral, Meta, Apple;
  H1 homepage volledig ("… Spanje of Dubai", verborgen tekst achter het letterbord) en
  nieuwe meta description; gidsen tonen "Bijgewerkt <maand>" en hebben datePublished.
- **Vaste URL's woningen en projecten** (7 dec., docs/vaste-urls.md, db/pms/089): woning
  `/nl/aanbod/<referentie>/<zoekwoorden>` (bv. `ge-app-malag-i7683/nieuwbouw-appartement-estepona`),
  project `/nl/projecten/<sleutel>/<zoekwoorden>` (sleutel = unitnummering ge-blr, ge-ico-3, ge-ps,
  anders gp-<id>). Zoekwoorden alleen uit feiten (type, nieuwbouw/herverkoop, gemeente, Tenerife /
  Dubai-wijk), per taal opgeslagen in `property_urls`/`project_urls`, gemaakt bij binnenkomst
  (databasetrigger, alle imports en handmatig) en vast vanaf de eerste publicatie. Een
  herschreven titel verandert de URL nooit; alleen de knop "URL bijwerken" in de PMS (gelogd).
  Alle oude vormen (titeladres, oudere titel, alleen referentie, verkeerde woorden, Mediaelx,
  oude projectadressen) → precies één 301, query behouden. Woordenlijst in tabel `url_words`.
- **Auteurs** (7 dec., beslist door Bruno): elk artikel en elke gids staat op naam van een
  teamlid. Standaard **Bruno De Troch**; afwisselend **Bruno Van Den Driessche** (financieel:
  financiering, belastingen, kosten, investeren), **Vanessa Aerens** (makelaardij: NIE,
  notaris, contracten, vergunningen) en **Nicolas Devriendt** (sales en panden: nieuwbouw,
  herverkoop, kopen). Marktbarometers: Vanessa (Dubai), Nicolas (Spanje). Beslist op de titel
  (src/lib/pms/authors.ts); nieuwe concepten krijgen dit voorstel, goedkeuren zonder auteur
  kan niet (PMS → Blog). Bestaande 327 teksten zonder auteur: db/pms/088_assign_authors.sql
  (240 Bruno DT, 58 Nicolas, 24 Bruno VDD, 5 Vanessa). Op de site: "Door <naam>, <functie>"
  met foto en Person-schema, link naar de teampagina (/team, /nl-be/team, /fr/equipe,
  /es/equipo, /pl/zespol).
- **Gemeentepagina's verrijkt** (7 dec., db/pms/090): elke gemeente-/wijkpagina krijgt
  automatisch een **marktblok** (functie `area_market`: woningen, mediaanprijs, vanaf en mediaan
  €/m² per soort, % zeezicht / ≤ 1 km strand / zwembad, nieuwbouw vs herverkoop; geen blok onder
  5 woningen, een soort pas vanaf 3, een aandeel van 0 % wordt niet getoond) en Place-schema met
  coördinaten + cijfers als tekst. **Redactionele blokken** (inleiding, ligging en sfeer,
  bereikbaarheid, voordelen, goed om te weten, ideaal / minder geschikt voor, 5 vragen + FAQPage)
  in tabel `area_texts`, geschreven door de nachtelijke taak "Town texts"
  (scripts/pms-import/area-texts.mjs): alleen controleerbare feiten (luchthavens in vogelvlucht,
  geen prijzen/cijfers in de tekst), lijst "Te controleren" voor de redacteur. Goedkeuren in
  **PMS → Gemeenten**; de site toont de goedgekeurde tekst, anders src/data/areas. Een gemeente
  zonder tekst (nu 301) krijgt na goedkeuring een eigen pagina (MIN_HOMES = 3 blijft) en komt
  vanzelf in sitemap, llms.txt en "In de buurt".
- **Actielijst SEO/AIO/GEO** (nog te doen, in deze volgorde):
  1. **Alle gemeentepagina's** (beslist door Bruno: alle, niet alleen de top 20; 140 met tekst +
     31 zonder tekst die nu een 301 krijgen). (a) Een automatisch marktblok uit de database:
     aantal woningen, mediaanprijs en prijs per m² per type, aandeel zeezicht/zwembad,
     nieuwbouw vs herverkoop. (b) Redactionele blokken per gemeente in alle talen: ligging en
     sfeer, bereikbaarheid (luchthaven), voordelen, aandachtspunten, geschikt voor / niet
     geschikt voor, 4–5 vragen met FAQPage-schema, Place-schema met coördinaten. Geschreven
     door Opus (skill gold-estates-content, alleen controleerbare feiten), vertaald door
     Sonnet, 's nachts als **concept** in een nieuwe tabel (area_texts) met een PMS-scherm
     "Gemeenten" om na te lezen en goed te keuren; de site leest goedgekeurde teksten, anders
     de huidige tekst uit src/data/areas.
  2. FAQ-blok op de homepage (FAQPage), eerst ter goedkeuring.
  3. Eén kennishub (Gidsen, Marktrapporten, Nieuws) met themapagina's.
  4. Vergelijkingsgidsen als concept (Spanje vs Dubai, nieuwbouw vs herverkoop, Costa Blanca
     vs Costa del Sol).
  5. Eigen audit van Claude: schema op woningpagina's (Offer/prijs), ~~47 modulepreloads
     (snelheid)~~ (7 dec. gedaan, zie Snelheid op gsm), IndexNow voor Bing/ChatGPT, merkgegevens overal gelijk (Google-profiel,
     LinkedIn, sameAs), bio en LinkedIn per teamlid (blog_authors.bio_i18n, linkedin_url).
  6. Rendementscalculator; beslissen over indexering van vertaalde woningpagina's.
  7. **Einddoel: SEO/AIO/GEO-autopilot in de PMS** (7 dec.): maandelijkse lus meten (GSC, Bing,
     AI-zichtbaarheid, Common Crawl, snelheid) → analyse door Claude → voorstellen → één
     goedkeuringsscherm → publiceren → opnieuw meten → maandrapport per mail; max. ±1 u/maand
     werk voor Bruno. Publiceren gebeurt volautomatisch (beslissing 7 dec., zie §1), per tekst
     via een automatische kwaliteitspoort; wie zakt, blijft concept. Tot de lus klaar is,
     werkt de huidige goedkeuring in de PMS. Talen: nu niets op
     noindex; over ±4 weken indexering, klikken en leads per taal meten, dan beslist Bruno over
     nl/nl-be en fr/fr-be.
- **E-mailhandtekeningen** (14 dec., Bruno): PMS-pagina `/pms-admin/email-signatures`
  (db/pms/100). Elk teamlid vult zelf functie en telefoon in, ziet het voorbeeld en kopieert
  de handtekening (exacte kopie van Bruno's Gmail-handtekening, src/lib/email-signature.ts).
  Wie geen PMS-rol heeft, ziet alleen deze pagina (Gebruikers → rol "Alleen
  e-mailhandtekening"). Bruno De Troch: vijflandenbord, de rest SPAIN · DUBAI
  (`public/email/signature-board-spain-dubai.gif`). Functies in de seed zijn voorstellen;
  telefoonnummers staan nooit in de repo, alleen in de database.
- **Rollen en rechten** (14 dec., Bruno; db/pms/102): rollen blijven (Beheerder, Medewerker,
  Agent, geen rol = alleen e-mailhandtekening). Daarbovenop geeft een beheerder in PMS →
  Gebruikers → "Rechten" losse rechten per persoon: Kosten, Planning, Handtekeningen van het
  team, Teamleden aanmaken (met toegestane GOAT-rollen, nooit super_admin). Een beheerder mag
  alles. Nieuw recht = één regel in `src/lib/pms/permissions.ts` + de controle waar het geldt
  (`assertPermission`, `private.has_permission`). Eigenaar (pms_bootstrap_admins, Bruno) kan
  nooit zijn beheerdersrol, actief-status of account verliezen (database weigert). XMS
  Messenger leest wie teamleden mag aanmaken via `GET /api/pms/team-create-access` en maakt
  een PMS-login zonder rol via `POST /api/pms/team-account` (sleutel TEAM_ACCESS_TOKEN in
  beide projecten).
- **Vertrek van een teamlid** (24 dec.): XMS Messenger zet een PMS-login uit en weer aan via
  `POST /api/pms/team-login` (zelfde sleutel; niets wordt verwijderd, een eigenaar kan nooit uit).
  Beslist: wat gratis is blijft 90 dagen terug te zetten, het betalende Google-account gaat weg na
  een apart ja per persoon. Uitvoering en logboek staan in xms-messenger (`src/server/vertrek.ts`).
- **Wie mag blokkeren** (29 dec., Bruno: "Ik wil dat zelf kunnen beheren"): PMS → Beheer → Wie mag
  blokkeren, alleen voor de eigenaar. Bruno laat zelf personen toe of haalt ze weg; dat werkt meteen,
  ook voor iemand zonder PMS-login. De lijst staat in XMS Messenger (`src/server/vertrek-rechten.ts`,
  `xms_teamlid_access.vertrek`). Wie alleen dit recht heeft, kan geen teamleden aanmaken. Een
  Google-account verwijderen blijft enkel voor Bruno. Eerst XMS Messenger publiceren, dan het PMS.
- **Drive-toegangen** (24 dec., Bruno: "Ja, bouw de pagina"): PMS → Beheer → Drive-toegangen, alleen
  voor de eigenaar (`src/lib/pms/owner.ts`, ook andere beheerders zien ze niet). Open links en
  personen van zijn vier Google-accounts, met een logboek van 90 dagen om alles terug te zetten.
  Lezen en wijzigen gebeurt in XMS Messenger (`src/server/drive-toegang.ts`, bestaande
  Google-koppeling); de browser krijgt daarvoor een toegangsbewijs van 10 minuten, getekend met
  TEAM_ACCESS_TOKEN. Eigen Drives van collega's staan er nog niet in. LIVE sinds 24 dec.
  Tab Personen (Bruno, 24 dec.): meerdere personen aanvinken en samen overal weghalen, met één
  overzicht; open links op dezelfde bestanden gaan standaard mee dicht.
- **Uitnodigingslink eigenaar** (24 dec.): een link voor een nieuw wachtwoord op het account van de
  eigenaar kan alleen de eigenaar zelf nog maken.
- **Grootte serverbundel** (7 dec.): 3,8 MB, gecomprimeerd 1,1 MB (Cloudflare-limiet 3 MB gratis,
  10 MB betaald). Grootste delen zijn de gemeenteteksten in src/data/areas (dubai 240 KB,
  costa-blanca-south 186 KB …); die verhuizen later naar de database (area_texts).

- **Contentmix en ritme** (Bruno, 7 dec.): alles wat automatisch gemaakt of gepost wordt (nieuwe
  artikels, blogupdates, gidsen, socialposts op alle kanalen, ook Bruno's accounts en Google
  Business) volgt **60% Spanje / 40% Dubai**, geteld over 4 weken met wat al online of gepland
  staat. Instelbaar in PMS → Blog (pms_settings "content_mix"; geen SQL). Gemeenteteksten vallen
  erbuiten. Binnen Spanje verdeeld over de regio's. Nieuwe artikels: ma, wo, vr om 09:00, nooit 2
  op één dag (ook niet in een reeks), plan altijd 3 weken vooruit; ze blijven concept tot
  goedkeuring. Social: zonder nieuw artikel of gids een woning, ook 60/40. Regels in
  `src/lib/content-mix.ts` (+ test die faalt bij meer dan 10 procentpunt afwijking).

- **SEO-gegevens: SE Ranking** (Bruno, 7 dec.): gekozen boven Semrush/Ahrefs/DataForSEO, vooral
  voor AI-zichtbaarheid (ChatGPT, Perplexity, Gemini, AI Overviews, AI Mode) via de API. Start met
  de gratis proef (14 dagen, 100k credits). Claude bouwt de maandmeting op de proefsleutel, meet
  het echte verbruik per stap (credits vóór/na, 0-credit-oproep `/v1/account/subscription`) en
  geeft vóór het einde van de proef het verbruik per maand + advies Wallet ($50/250k, verloopt
  nooit) of abonnement. Sleutel: GitHub-secret `SERANKING_API_KEY`.
  Ingesteld door Bruno (7 dec.): project gold-estates.com (id 13314305), 7 zoekmachines, 30
  zoekwoorden in 5 groepen, concurrenten hipestates.com, azull.info, hihomes.es,
  spaansvastgoed.be, uniqestates.be; SE Visible met 10 prompts (ChatGPT, AI Overviews, AI Mode,
  Brussel). **Regel: de SE Ranking- en UptimeRobot-connector alleen lezen; niets wijzigen zonder
  akkoord van Bruno; API-credits bijhouden** (100.000 tot 21 dec.; stand bij start: 100.000).
  **21 dec.: Bruno betaalt SE Ranking NIET en wil geen andere betaalde tool.** Data
  geëxporteerd (Drive "Management en aandeelhouders" › SE Ranking export 21 dec 2026,
  project-files/seo/se-ranking-export/). Zonder werkende sleutel vult de nachttaak de
  positietabel gratis uit Search Console (`gscpos`, PR 85). AI-zichtbaarheid: geen gratis
  automatische vervanging; laatste meting blijft staan. Trend merk/niet-merk: seo-data.yml met
  sources=gsctrend (alleen totalen in het openbare log).
  **Doel (Bruno, 21 dec.): 60 ORGANISCHE leads/maand; advertenties tellen niet mee.**
  Versnelling: interne links naar de hoofdtermgidsen in alle Nederlandse teksten (autolinks,
  PILLAR_TERMS) en dubbele blogartikels van de oude site (zelfde titel, ander nummer) sturen met
  een 301 naar het laagste nummer.
  UptimeRobot: monitor https://gold-estates.com/nl, 5 min, mail bij uitval (7 dec.).

- **SEO- en Site Health-dashboard** (Bruno, 7 dec.): één dashboard in de PMS op eigen data.
  Elke bron is een GitHub-taak (gestart via cron-job.org/PMS → Planning) die via
  `/api/pms/import` in de database schrijft; de PMS leest alleen uit de database, geen
  API-oproepen vanuit de live site. Bronnen: SE Ranking, UptimeRobot, Search Console + GA4 (één
  serviceaccount, alleen lezen), Bing Webmaster, GOAT + formulieren, PageSpeed/CrUX. Leads per
  pagina (GA4 `generate_lead` + leads.page) en per zoekwoord (schatting via GSC-klikken); elke
  maandag 10 acties gericht op 50 leads/maand. Secrets in GitHub: `SERANKING_API_KEY`,
  `UPTIMEROBOT_API_KEY`, `GOOGLE_SERVICE_ACCOUNT_JSON`, variabele `GA4_PROPERTY_ID`,
  `BING_WEBMASTER_API_KEY`, `GOAT_API_KEY`, `PAGESPEED_API_KEY` (alle gezet door Bruno, 7 dec.;
  serviceaccount gsc-reader@gold-estates-pms: Search Console "Volledig", GA4 "Kijker").
  **Sitemaps wél automatisch indienen** (Bruno, 7 dec.): alleen sitemap-indienen + lezen, alleen
  bij wijziging, max. 1×/dag, elk indienen gelogd; nooit de Google Indexing API.
  **Gebouwd (7 dec., SQL `db/pms/092_seo_dashboard.sql`, taak `seo-data.yml`, scripts
  `scripts/seo-data/`, PMS → SEO → tab Dashboard).** Elke run van elke bron komt in `seo_runs`
  met samenvatting en link naar de GitHub-run, zichtbaar in het dashboard onder "Bronnen":
  1. IndexNow: sleutelbestand `public/d13a24da13faf3b79b26a5a653184936.txt`; nieuwe/gewijzigde
     sitemap-URL's (36.279 URL's), max. 10.000 per nacht.
  2. Sitemaps → Search Console: sitemap.xml + RSS-feeds (nl-be, nl, fr-be, en), alleen bij
     wijziging, max. 1×/dag; fouten/waarschuwingen per sitemap opgeslagen.
  3. RSS: `/rss.xml?lang=…` (50 nieuwste artikels per taal), link in de blogpagina's.
  4. Indexcontrole: URL Inspection API, 400 URL's/nacht (eerst pagina's/artikels/gidsen, dan
     woningen); melding als artikels of gidsen 7+ dagen niet geïndexeerd zijn.
  5. Bing Webmaster: verkeer per dag, zoektermen, pagina's, crawl.
  6. GA4 (property 413907999): sessies per landingspagina en kanaal, `generate_lead` per
     landingspagina/kanaal/pagina (laatste 4 dagen per nacht; eenmalig 90 dagen met days=90).
  7. PageSpeed (mobiel, 15 pagina's) + CrUX (gsm en computer): maandag.
  8. SE Ranking: posities (Project API) + SE Visible (merk en per prompt). Gebruikt het
     abonnement, **0 API-credits** (saldo vóór/na wordt elke run bewaard). De "126 zoekwoorden"
     = 30 zoekwoorden over 7 zoekmachines opgeteld (geen fout).
  9. UptimeRobot (gisteren: % online, ms, onderbrekingen) + https-certificaat (melding vanaf
     14 dagen voor het verloopt).
  10. GSC-prestaties: de taak "SEO" haalt nu zelf op met `GOOGLE_SERVICE_ACCOUNT_JSON` (actie
      `gsc_save_rows`); zonder dat secret nog via de site zoals vroeger.
  11. Leads: per pagina (leads.page + GSC + GA4) en per zoekwoord (schatting: organische leads
      van een pagina verdeeld volgens klikaandeel); organisch = bron-tag google/bing/ai.
  12. Dashboard + top 10 acties (maandag): titel, inhoud, snelheid, AI-vermelding, indexering,
      gerangschikt op geschatte extra leads; doel 50 leads/maand met tempo deze maand.
      Planning: taak "SEO-data (dashboard)" om 06:13 (na SEO om 05:41), elke nacht.
- **Connector "Gold Estates PMS"** (Bruno akkoord, 7 dec.): eigen MCP-server op de site, alleen
  lezen uit de database (geen persoonsgegevens van leads, logboek), zodat elke chat (cloud,
  Claude Code, lokaal, gsm) de SEO-, lead- en site-health-cijfers kan opvragen, ook als Bruno's
  computer uit staat. Na het dashboard.

- **Partnermails: eerst het beroep controleren** (Bruno, 23 dec.): OpenStreetMap zette
  asesorías (Castro Jurado, Germán Sáez) en een makelaar (Rosaleda) bij de advocaten, en de mail
  noemde hen "law firm". Nu kijkt `scripts/outreach/verify.mjs` vóór de eerste mail de eigen
  website en het Google-bedrijfsprofiel na (Places API (New), binnen de gratis hoeveelheid).
  Bij twijfel geen mail: de plek komt in PMS → SEO → Links op "Te contacteren", met de reden.

- **Partnermails: wie antwoordt, krijgt een antwoord** (Bruno, 26 dec.): geen standaardherinnering
  meer, maar een antwoord op maat en daarna een opvolging (7, 14 en 30 dagen na onze laatste mail),
  tot de link er staat. Bij "neen" of "later" geen opvolging. Het script leest nu de hele mailbox
  (ook archief en prullenbak) en herkent ook antwoorden vanaf een ander adres. Het
  antwoord komt als concept in Gmail en Bruno verstuurt het zelf; de opvolgmails vertrekken
  automatisch (keuze van Bruno, 26 dec.), behalve naar wie op de stoplijst staat. Code:
  `scripts/outreach/conversations.mjs` en `replies.mjs`, tabel `db/pms/108`.

- **Partnerlinks: doel en kortingen** (Bruno, 26 dec.): minstens 1 link per 10 tot 20 mails, ongeveer
  5 nieuwe links per maand; anders sturen we de strategie bij. De mails vragen één makkelijke
  actie: een kant-en-klare zin met onze link plakken (`scripts/outreach/texts.mjs`, Spaans voor
  Spanje, Engels voor Dubai). PMS → SEO → Links toont de stand per maand en per soort; op de 1e
  staat die in het dagrapport. Kortingen van partners staan in `partner_benefits` (db/pms/109),
  voor de Goldcard; pas promoten als de partner dat goedvindt.

## 6. Lopende zaken

**Shortlinks op goldestat.es** (14 dec., Bruno): eigen shortlinkdienst in PMS → Shortlinks
(db/pms/104, recht "shortlinks"), ter vervanging van Rebrandly (gratis plan, certificaat van
goldestat.es al jaren verlopen). Klikken met land, toestel, bron, taal, QR, bots apart; geen IP.
AI Studio stuurt extra domeinen met 301 naar gold-estates.com, dus goldestat.es/pieter komt aan
als gold-estates.com/pieter: een adres zonder pagina wordt als shortlink geprobeerd (een echte
pagina wint altijd). Codes op naam zijn publiek: nooit een inloglink; uitnodigingen via
goldestat.es/u/<code>. LIVE sinds 14 dec. (PR 28, SQL 104). DNS omgezet op 18 dec.: bij
Vimexx staan nu alleen A @ 162.159.140.166 en CNAME www vibe.ludicrous.cloud (Rebrandly-records
weg), en goldestat.es en www.goldestat.es zijn in AI Studio gekoppeld. Alle 10 links werken: de 7
uit Rebrandly (SQL 104), pieter, en de WhatsApp-groepslinks groep en join (18 dec. via het PMS
toegevoegd). Bruno besliste op 18 dec.: het PMS houdt alleen goldestat.es. shrtt.link en qrco.be
krijgen een eigen shortlinkdienst in XMS Messenger (aparte thread). go.shrtt.link is in gebruik
(formulier achter goldestat.es/onboarding).
Automatische posts op Facebook en LinkedIn (1 jan. 2027, Bruno): elke nieuwe post krijgt een eigen
shortlink, bv. goldestat.es/zeker-kopen-plan-spanje, met de volledige link met UTM-codes erachter
(`src/lib/pms/social-links.server.ts`, tag "socialpost"). Bestaande codes worden nooit overschreven
(-2, -3, …). Instagram en Google Business hebben geen link in de tekst.
Interne notities in posts (1 jan. 2027: "Opmerking voor de beheerder" stond online op Instagram):
`src/lib/pms/social-text.ts` knipt ze weg en weigert een tekst met een losse link; de planner
schrijft dan de volgende nacht een nieuwe. Mag nooit meer online komen.

**Eigen eerste reactie onder socialposts** (gebouwd 1 jan 2027, Bruno keurt elke reactie eerst goed, beslist 1 jan): de planner schrijft
per post een reactie met een vraag (Facebook en LinkedIn ook de link), na te kijken in PMS → SEO & Content →
Social. Plaatsing 12 tot 50 minuten of later na de post via HighLevel (`src/lib/pms/social-comments.server.ts`,
`db/pms/110`, taak "Eigen reacties onder posts"). Antwoorden op
reacties van anderen: elk uur opgehaald, Claude schrijft een voorstel dat naar een WhatsApp-gesprek
leidt, iemand drukt op Plaatsen (`src/lib/pms/social-replies.server.ts`). Niet op Google en niet op
LinkedIn-profielen. In posts, reacties en antwoorden staan uitsluitend shortlinks (Bruno, 1 jan).

**Link-in-bio-pagina** (1 jan. 2027, Bruno akkoord): gold-estates.com/links vervangt Linktree in de
Instagram-bio. Toont vanzelf de 4 laatste Instagram-posts (tabel social_posts) en vaste knoppen;
niet in Google. Kliks tellen per post (sp-…) en per knop (utm_campaign bio-…). Code:
`src/lib/bio-page.ts`, `src/lib/bio-page.server.ts`, `src/routes/links.ts`.

**SEO/AIO/GEO-actielijst** (7 dec., uit vergelijking met directimo.com; nog niets uitgevoerd,
Bruno kiest wat eerst). Eerst 1, 3 en 8, daarna 2 en 5:

1. Menu: regio's linken naar `/properties?q=…` en Dubai-wijken naar `/#results`; vervangen door
   de vaste regiopagina's (`/regios/…`), zodat Google ze volgt.
2. Regio- en gemeentepagina's verrijken (top 10-20 eerst): kenmerken, markt en gemiddelde prijs
   per type, lifestyle, voordelen, aandachtspunten, **geschikt voor / niet geschikt voor**
   (kopersprofielen), highlights, Place/GeoCoordinates-schema.
3. llms.txt uitbreiden: wanneer wel/niet bij ons, alle gidsen, marktbarometers en regio's met URL,
   FAQ, korte uitleg voor AI-agenten; automatisch vernieuwen.
4. Eén kennishub i.p.v. "Guides" + "Insights & news": submenu Gidsen, Marktrapporten, Nieuws,
   Rekentools, met themapagina's. Menulabel mag merkgericht ("Kenniscentrum"/"Intelligence"),
   H1 en titel blijven beschrijvend.
5. Gidsen: zichtbaar "Gepubliceerd · Bijgewerkt · Cijfers gecontroleerd op <maand>",
   `datePublished` in de schema, auteur als Person (Bruno, functie, LinkedIn).
6. Teampagina `/team` met Person-schema per adviseur.
7. Homepage: H1 is onvolledig ("Your next address is in"), algemene meta description, FAQ-blok
   met FAQPage-schema toevoegen.
8. Menu en favorietenlade geven op elke pagina H2/H3 ("Mijn favorieten", "Spanje", "Dubai",
   "Gidsen"): geen koppen maken.
9. Footer: kolommen Regio's, Diensten, Kennis, Bedrijf + slotregel wie we zijn en voor wie.
10. Vergelijkingsartikels (Spanje vs Dubai, nieuwbouw vs herverkoop, Gold Estates vs portaal).
11. Gratis rendementscalculator.
12. robots.txt: ook Amzn-SearchBot, DuckAssistBot, MistralAI-User/-Index, Meta-ExternalAgent.

Bij Bruno:

- GTM: tag GA4-event `generate_lead` (trigger: aangepaste gebeurtenis generate_lead, parameters
  form, page_type, property_ref, language) publiceren; daarna in GA4 als belangrijke gebeurtenis.
- GHL: nakijken welke workflow een tweede GOAT-contact met bron "Media ELX" maakt (vermoedelijk
  op de tag "new lead mediaelx 2" of het formulier-event van de site); niets aangepast door Claude.
- .be-domeinen (7 dec.): gold-estates.be en goldestates.be (DNS bij Neostrada, A-record
  31.186.169.41) tonen via https een fout (certificaat van group.totaalholding.nl) en een lege
  Neostrada-standaardpagina, geen omleiding. Advies: DNS naar Cloudflare en daar één Redirect
  Rule (301 → https://gold-estates.com/nl-be), of bij Neostrada SSL aanzetten voor de
  doorverwijzing. "golestates.be" bestaat niet (niet geregistreerd). Opgelost (7 dec.):
  gold-estates.be, goldestates.be en gold-estates.eu (met en zonder www) zijn extra domeinen
  in AI Studio. AI Studio zelf stuurt ze met een 301 naar gold-estates.com, pad en query
  behouden (getest via https). De regel in src/server.ts is alleen een vangnet.
- **Vaste URL's live** (7 dec.): SQL 089 uitgevoerd, live. Controle 13:37: 31.296
  woningadressen (3.912 × 8 talen) in het nieuwe formaat, 968 doorverwijstests en 690 oude
  adressen in orde. Nog: sitemaps opnieuw indienen in Search Console (na de laatste Publish).
  Losse punten uit dezelfde controle: artikel 313 (fr-be) linkt naar
  `www.gold-estates.be/corona-deal` zonder https (404; link uit de tekst halen); artikel 269
  bestaat alleen in het Frans (hreflang alleen fr, de checker meldt dat): wordt vertaald.
- **Blog vertalen** (7 dec., beslist door Bruno: artikel 269 in alle talen): GitHub Action
  "Blog translate" (scripts/pms-import/blog-translate.mjs, Sonnet) voegt alleen ontbrekende
  talen toe aan online artikels, zonder bestaande tekst te wijzigen; meteen online (vertaling
  van een goedgekeurde tekst). Invoer: nummers zoals in het adres (`269`) of `missing` (alle
  artikels met een ontbrekende taal, max. `limit`). Bloglinks met woorden van een andere taal
  worden bij het tonen naar het juiste adres gezet (geen 301).
  **Uitgevoerd 7 dec.** (Bruno: "JA", alle artikels): 2 runs, 299 artikels, 1.713 vertalingen,
  kosten $107,96. Open: #467 mist nog Frans (vertaling telkens te kort, 2× geprobeerd); #31 (ICONIC × BMW Meerschman, bijna geen tekst → niet vertaalbaar,
  blijft alleen in het Engels; eventueel zelf aanvullen of offline halen).
- **Planning nachtelijke taken (7 dec.)**: GitHub startte geplande taken tot 10 uur te laat
  (overdag). Nu: nachtslot op alle zware workflows (night-gate.yml, op main) + cron-job.org als
  klok via workflow_dispatch, te beheren in PMS → Planning (docs/planning.md, db/pms/091).
  **In gebruik** (bevestigd door Bruno): alle nachttaken, ook Town texts, starten stipt via
  cron-job.org, met het nachtslot als vangnet. Workflows samenvoegen is daarvoor niet nodig.
  GitHub-minuten binnen de gratis hoeveelheid ($0 gefactureerd in december).
- Cloudflare (rechtgezet 7 dec.): Bruno heeft **geen eigen Cloudflare-zone** voor
  gold-estates.com. De DNS staat bij Neostrada (A-record 162.159.140.166 = Cloudflare van AI
  Studio); WAF en cache zijn van het platform. De 403 op /modules/property/save_web.php?id=…
  (274 oude adressen) komt van die WAF en is niet door ons te wijzigen: Google laat ze
  vanzelf vallen, weinig impact. Edge-cache van HTML: alleen via AI Studio-support (vragen of
  ze Cloudflare-CDN-Cache-Control respecteren) of door de DNS naar een eigen Cloudflare-zone
  te verhuizen (groter werk). Meting 7 dec. (vanuit de VS): startpagina 0,9–1,0 s, blog 0,37 s.
  Het platform overschrijft onze cache-control naar no-cache en weigert de Cache API ("This
  Worker is not permitted to access the default cache"); alleen ons geheugencache werkt.
  Beslist 7 dec.: geen supportvraag (Cloudflare is niet aan te passen). De 403's laten we
  liggen (oude knoppen, geen waarde). Snelheid lossen we op in onze code: startpagina haalt
  nu de hele blogindex op voor 3 artikels; startgegevens (regio-aantallen, vluchten,
  uitgelicht) vooraf klaarzetten als één pakket; minder modulepreloads. Herhaalde meting
  startpagina 0,24–0,85 s, blog 0,32 s, robots.txt 0,18 s (basis).

- Instagram → Facebook doordelen uitzetten voor Gold Estates (Accountcentrum).
- Testleads van 25 november als test markeren (PMS → Aanvragen, 30 dagen).
- Top 3-voorstellen nalezen en goedkeuren (PMS → SEO & Content → Top 3).
- Marktbarometers nalezen (vooral stukken op naam van teamleden); titel van Joost bevestigen;
  BRN van Vanessa voor Dubai-advertenties (en Trakheesi nakijken).
- Abonnement: Claude Pro is te klein; advies Max 20x met een limiet op extra verbruik.
- GOAT-API-sleutel uit het Google Doc halen of laten vernieuwen.
- Goat Marketing: een veiligheidspunt in hun API melden (details in het projectgeheugen, niet in de repo).
- Meta: SQL 086 en 087 zijn uitgevoerd (3 dec., door AI Studio bevestigd); token van "XMS OS – API" maken en als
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

- **Woningimport stilgevallen 7–14 dec.** (vastgesteld 14 dec.): na 7 dec. 04:17 UTC geen enkele
  geslaagde import (9 dec. mislukt, daarna alleen overdag gestart en door het nachtslot
  overgeslagen). Sinds 14 dec. start cron-job.org de import (PMS → Planning, 22:17). Nu ook een
  melding als een actieve feed 30 uur geen geslaagde import had (alerts.server.ts, feedCheck), en
  de nachtelijke run doet weer Dubai (Alnair) en op maandag de SEO-ideeën.
- **Testregel leads ruimer** (Bruno, 14 dec., db/pms/101): ook "test" met een cijfer overal in
  naam of adres (test6, paginatest5), goldestates.*, brosjkie.*, brunointeresse.* en nepnummers
  (123456789, 7 dezelfde cijfers, 447700900). Uitkomst 9 dec.: sinds de nieuwe site 3 echte
  websiteleads, alle 3 in GOAT; de rest waren tests.

Bij Claude (voorgesteld of afgesproken, nog te doen):

- **Gemeenteteksten**: na SQL 090 + samenvoegen + Publish de test op Villajoyosa en Business
  Bay draaien (workflow "Town texts", handmatig), daarna nachtelijk verder. Daarna
  `node scripts/seo-check/check.mjs` draaien.

- **Alnair opgezegd** (Bruno, 18 dec., komt later terug): Dubai-foto's van files.alnair.ae naar
  eigen opslag via PMS → Feeds, knop "Foto's kopiëren" (GitHub Actions draaien niet: geen
  betalend account; de workflowmodus "alnair-photos" bestaat ook nog); daarna
  feed "Dubai – Alnair" in PMS → Feeds op inactief: alnair.mjs slaat dan over, geen 30-uur-melding.
  De Dubai-woningen blijven online maar worden niet meer bijgewerkt (prijs, beschikbaarheid).
  Terug aanzetten = feed weer actief + sleutel ALNAIR_API_KEY in AI Studio.
- **Foto's naar eigen opslag** (Dubai: zie Alnair hierboven; Spanje wacht op "ja" van Bruno): eerst Dubai (5.331, ±1,6 GB), dan
  Spanje (±61.000, ±18–20 GB) via copy-images/shrink; nieuwe foto's mee in de nachtelijke
  import, foto's van verdwenen woningen ook uit de opslag; de 4 Unsplash-foto's in
  src/data/gold-estates.ts (alleen reservevulling). Eerst Supabase-abonnement nakijken
  (gratis = 1 GB opslag). Sitecontrole (knoppen, links, JS-fouten) voorlopig niet bouwen;
  later eventueel wekelijks.
- Conversie verhogen: brochure-download op woning- en projectpagina's, vaste knop op gsm,
  marktbarometer-aanbod op blogs/gidsen, meetoverzicht per pagina (bezoekers vs. leads).
- Advertentiebeelden Dubai opnieuw met de nieuwe kerncijfers; campagnedocument bijwerken.
- Trage databankvragen in de PMS aanpakken (tot 5 s).
- Meta-advertenties: eerste live test zodra het token er is (één concept, nakijken in Ads
  Manager); URL-tags op de bestaande campagnes voorstellen; WhatsApp-leads uit XMS in de PMS.
- Later: video-ecosysteem, WhatsApp-meldingen via XMS.

## Aanmeldflow nieuwe medewerkers (17 dec. 2026)

- Bruno, Nicolas en Thijmen (toegangslijst in XMS Messenger, geen PMS-login nodig) zeggen in
  Claude "create member" / "new member" (skill create-member + connector XMS Messenger, werkt ook
  met een gratis Claude-account).
- Link gold-estates.com/aanmelden/<link>, 7 dagen geldig, autosave, noindex; SQL db/pms/106.
- Na insturen: GHL-contact (bestaande velden General Info / Recruitment) en mail naar wie de link
  maakte (+ secret TEAMLID_NOTIFY, optioneel). Geen tags en geen GHL-workflows (Bruno, 17 dec.):
  Claude regelt alles via XMS Messenger en het PMS.
- Goedkeuren door eender wie van de drie, met verplicht GOAT-rol en team; daarna Workspace, GOAT,
  PMS-login (gsm en functie al in de handtekening, wachtwoordlink in de welkomstmail).
- 17 dec (test Bruno): "create member" maakt meteen een link (alleen voornaam vragen, niet eerst aanmeldingen zoeken). Afwerken via knop "Afwerken in Claude" in de meldingsmail (opent claude.ai met "Werk aanmelding <id> af").

## Campagne-vragenlijst per regio (17 dec. 2026)

- CB Noord live: /nl-be/vragenlijst/costa-blanca-noord (Directimo-stijl, PR #36–#44). Na versturen gaat
  de bezoeker naar /nl-be/aanbod met een zoekfilter uit de antwoorden.
- CTA-kaarten tussen de woningkaarten (PR #45): na de 4e woning, dan elke 6. Na de vragenlijst: kaart
  van de verkoper die GOAT toewees (foto, WhatsApp, gesprek). Gewone site: selectie op maat + meezoeken.
- Open: manier van agendaboeking (keuze Bruno) en WhatsApp-nummer van de GOAT-bot.
- Afspraken via de GOAT WhatsApp-bot (+31 85 401 2041), elke CTA-kaart 2 knoppen (PR #48, #50). Video:
  eigen look met kustlijnkaart, echte foto's, geluid als WAV op iPhone (PR #51, #52).
- Meta-kosten (Bruno, 18 dec): PMS → Meta-advertenties → Kosten toont live alle advertentie- en
  WhatsApp-accounts van beide business managers per maand (docs/meta-ads.md §10). Billit-koppeling
  voor Meta-facturen: route nog te kiezen (kaartbetaling = geen factuur-pdf via de API).
- Meta-campagne per sociale stijl (Bruno, 17 dec): 4 adsets PIONEER/DRIVER/HARMONIZER/ANALYST, elk 10
  video's (src/lib/questionnaire.server.ts variants), 5 teksten/koppen/beschrijvingen/knoppen
  (src/data/campaign-ads.ts). Nakijken: /pms-admin/meta/nakijken. Live pas na Bruno's akkoord; Meta-
  concept CAMP/48 = campagne 120253467349710389. Video's renderen: workflow campaign-videos.yml →
  bucket campaign-videos. Stijl van de lead: utm_content → GHL-tag stijl-<stijl> + regel in GOAT-notitie.
- Video's herwerkt (Bruno, 17 dec: "te hard op elkaar"): 10 verschillende videostijlen
  (src/components/pms/campaign-video-layouts.ts: kaart, carrousel, volledig scherm, feed, swipen, quiz,
  prijsteller, polaroids, WhatsApp-chat, nieuwsflash), sociale stijl zichtbaar vanaf frame 0 (eigen
  kleur, badge, haakzin, knoptekst) en pulserende knop. Render start alleen nog door een request-bestand
  op main (niet op een werkbranch). Nog: Bruno's akkoord → hernieuwde render → video's in Meta-concept
  vervangen → pas live na zijn akkoord.
- Meta Lead-matchkwaliteit (Bruno, 21 dec): de vragenlijst stuurt de pixel-Lead nu met advanced
  matching (e-mail, telefoon, naam, external_id) en een event-ID; de server stuurt dezelfde Lead
  via de Conversions API met gehashte gegevens (zelfde event-ID, Meta ontdubbelt). Alleen met
  marketingtoestemming en niet voor tests. Nakijken in Events Manager: matchscore Lead (was 7,8).
- Meta telt minder leads dan GHL/GOAT (Bruno, 30 dec): wie de marketingcookies niet aanvaardt, wordt
  niet aan Meta gemeld, in de vragenlijst, het Pure Sea-formulier én de chat. Nu: Lead vanuit elk
  formulier na een Meta-advertentie, en een tag per lead met de reden (docs/meta-ads.md §6). Echte
  aantallen altijd uit GHL/GOAT/PMS halen.
- Eén verplicht vakje per formulier, nooit een tweede (Bruno, 30 dec). Of dat vakje ook volstaat om
  de lead aan Meta te melden, hangt af van de nieuwe tekst: pas live na Bruno's akkoord.
- Een lead met een fout gsm-nummer (00000000) moet altijd in GOAT komen, want mailen kan nog (Bruno,
  30 dec). De formulieren vragen één keer om het nummer na te kijken en laten de lead daarna door.

## YouTube-kanaal en leadbron (Bruno, 23 dec. 2026)

- Kanaal: youtube.com/@GoldEstates. Links op het kanaal gebruiken utm_source=youtube,
  utm_medium=social, utm_campaign=kanaal, ook naar de vragenlijst die op Meta draait.
- Bron van een lead = de laatste campagnelink van dit bezoek. Wie eerst via Facebook kwam en nu via
  YouTube, is overal een YouTube-lead (PMS-aanvragen, GHL, notitie in GOAT, WhatsApp-melding).
- Gezichten op camera: Pieter, Brigitte, Rosanna en Vanessa. Charlie doet niet meer mee.

## Campagne Pure Sea Penthouse 3.07 (Bruno, 24 dec. 2026)

- Landingspagina: /en/lp/pure-sea-penthouse en /nl-be/lp/pure-sea-penthouse (teksten in
  src/data/pure-sea.ts, scherm in src/components/landing/pure-sea-landing.tsx). De prijs staat overal
  vooraan. Dossiers en foto's van de pagina staan in de GHL-mediabibliotheek (AI Studio neemt geen binaire bestanden over); adressen in src/data/pure-sea.ts. Eigen CSS: src/pure-sea.css.
- Formulier (Bruno, 24 dec): budget is de eerste vraag, met drie routes. Past: form-vragenlijst-pure-sea,
  "PURE SEA-LEAD". Hoger: form-vragenlijst-pure-sea-hoger-budget, "PURE SEA-LEAD, HOGER BUDGET", ook Las
  Colinas en VAPF tonen. Lager: warme route, form-vragenlijst-pure-sea-ander-budget, "GEWONE LEAD".
- Wie een bezichtiging kiest, gaat naar de WhatsApp-bot met Pure Sea Penthouse 3.07 in het bericht. Knop: "Plan mijn bezoek via WhatsApp"
  (Bruno, 24 dec: de bot stuurt zelf op een bezoek).
- Nooit "home cinema" schrijven (Bruno): het is een tv van 65 inch die uit het plafond schuift.
- Meta: elke lead stuurt Lead; past het budget, dan ook PureSeaQualifiedLead (eigen gebeurtenis, om
  later op te sturen als er genoeg volume is).
- Advertenties in het Engels, 4 stijlen met elk 10 video's, 5 teksten, koppen, beschrijvingen en knoppen.
  Niets live zonder Bruno's akkoord.
- LIVE sinds 24 dec 2026, 13:20 (Bruno: "Ztt de campagne maar live"): Meta-campagne 120253585298580389, 4 adsets van
  € 12,50 per dag (PIONEER, DRIVER, HARMONIZER, ANALYST), EU + VK, Zwitserland, Noorwegen, IJsland, tot 3 jan 2027 14:00,
  speciale categorie HOUSING, enkel feed. In Ads Manager de browser-add-on op "Geen" laten: Meta stelt
  daar zelf een Expresformulier voor, en dan lopen leads niet via onze pagina.
- Formulier: het dossier opent meteen na verzenden, de aanvraag gaat intussen naar GHL en GOAT ("Verstuur
  opnieuw" als het misgaat). WhatsApp-bubbel naar de GOAT-bot op de pagina.
- Chat op de pagina zelf (Bruno, 24 dec: bezoekers mogen de pagina niet verlaten). Live sinds 24 dec (PR 100).
  De chat springt na 25 seconden één keer per bezoek open met een keuzevraag of open vraag per gedragsstijl, nooit ja/nee en
  nooit over het formulier (src/data/pure-sea-chat.ts, scherm pure-sea-talk.tsx). Een digitale assistent (Claude) antwoordt
  enkel met de feiten in src/lib/pure-sea-assistant.ts. Contactgegevens in de chat worden een lead met het hele gesprek:
  form-vragenlijst-pure-sea-chat, "PURE SEA-LEAD via de chat". WhatsApp blijft een keuze; dat bericht begint altijd met Pure
  Sea Penthouse 3.07 (enkel daaraan zijn die leads in GOAT te herkennen).
- Opbouw van het gesprek (Bruno, 24 dec): eerst 2 tot 3 keer heen en weer (erkennen in de woorden van de klant, één beeld of
  feit, een vraag die verder gaat), dan pas de gegevens. Vraagt iemand zelf een bezoek, dan meteen. Overtuigen gebeurt eerlijk.
  Antwoordt Claude niet, dan neemt src/lib/pure-sea-script.ts over met vaste antwoorden volgens dezelfde opbouw.
- Afspraak in de chat (Bruno, 24 dec): de klant kiest GEEN dag of uur; Aisha bepaalt wanneer en met wie. Altijd eerst de
  contactgegevens als lead (ook voor WhatsApp en het dossier), daarna de knop naar Aisha. Boekt zij niet, dan plant de verkoper.
- De Claude-sleutel van de website geldt voor de hele organisatie: ANTHROPIC_WORKSPACE_ID moet in de Secrets van AI Studio staan.
- Kosten van de chat: vast plafond van $ 1 per dag voor alle bezoekers samen (DAY_BUDGET_USD in src/lib/site-chat.server.ts),
  taak "chat-pure-sea" in PMS → Kosten; 40 berichten per bezoeker per dag. Zonder sleutel ANTHROPIC_API_KEY of boven het
  plafond toont de chat het contactformulier en WhatsApp.
- De GOAT-bot kan niet op onze pagina antwoorden zolang Goat Marketing geen functie opent om berichten te sturen en te lezen.
- Video van Brigitte op de pagina: titel en startpunt volgen de gedragsstijl van de advertentie. De Engelse versie heeft
  Engelse ondertitels. Slotbeeld met het huidige logo (het oude eindigde op "Sun Investments | Spain"). De andere negen presentatievideo's (FINAL_SCRIPT 1-9) gaan niet over 3.07.
- Dossier-pdf v3 (Bruno): op elke pagina een subtiele, klikbare uitnodiging naar de WhatsApp-bot; bellen
  staat er enkel klein bij. Bouwscript: /mnt/project-files/campagnes/pure-sea-307/folder/cta.py.

## Openbare logboeken en verzendlogboek (30 dec 2026)

- De repo is openbaar, dus de logboeken van de taken ook: daar komen nooit namen of mailadressen in, alleen aantallen en id's (PR 122). De 38 oude logboeken van dagrapport, partnermails en testmail zijn gewist (akkoord Bruno).
- Wie welke partnermail kreeg, staat in het PMS achter de login: SEO & Content → Links → "Verzendlogboek van de partnermails".

## Dagoverzicht (Bruno, 29 dec 2026)

- PMS-dashboard, blok "Per dag": per kalenderdag (0 tot 24 uur, 7 dagen) wat online ging, de woningimport per dag en welke taken
  mislukten of niet startten. Tellingen komen uit de database, taken uit GitHub (`src/lib/pms/day-overview.server.ts`).
- Het WhatsApp-dagrapport van 18:00 begint met twee regels over de laatste 24 uur: content en panden.
- "Slechte vertalingen herschrijven" draait op de klok (01:27). Een taak die GitHub zelf te laat start, slaat zichzelf over en meldt
  toch "gelukt": nieuwe nachttaken dus altijd in `TASKS` (`src/lib/pms/planning-tasks.ts`) zetten.
