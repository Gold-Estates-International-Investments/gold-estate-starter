# Meta-advertenties in de PMS

Plan en werking van de module Meta Ads (PMS → Meta-advertenties en het blok "Meta-advertentie"
op elke woning). Beslist op 3 december 2026. Code: `src/lib/meta/`, migratie
`db/pms/086_meta_ads.sql`, tests `npm test`.

## 1. Wat de module doet

1. **Concepten maken vanuit een woning**: campagne + advertentieset + advertentie in het
   advertentieaccount van Gold Estates, **altijd gepauzeerd**. Aanzetten doet nooit de PMS.
2. **Herkomst van elke lead** bewaren (campagne, advertentieset, advertentie, Meta-formulier of
   UTM-codes), zodat elke verkoop terug te leiden is tot een campagne.
3. **GOAT**: status van het contact (bezichtiging, verkocht) ophalen en aan de lead koppelen.
4. **Conversions API**: gekwalificeerde leads en verkopen terugsturen naar Meta (dataset
   "GOAT | Gold Estates V1"), gehasht en alleen voor leads met toestemming.
5. **Dashboard** per campagne en per woning: uitgaven, leads, bezichtigingen, verkopen, kost per
   lead en kost per verkoop, voor **alle** campagnen van het account (alleen lezen).

### Drie varianten voor de testronde

| Variant        | Wat de lead doet                                                                         | Status                                                                             |
| -------------- | ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Landingspagina | tikt → pagina van de woning op onze site → formulier                                     | klaar                                                                              |
| Meta-formulier | tikt → formulier in Facebook/Instagram                                                   | klaar (formulier-ID nodig)                                                         |
| **WhatsApp**   | tikt → zit meteen in een WhatsApp-gesprek met de bot van XMS Messenger, zonder formulier | klaar in de PMS, **pas inzetten als de eerste twee niet volstaan** (Bruno, 3 dec.) |

WhatsApp-variant: zelfde campagne (OUTCOME_LEADS, HOUSING BE+NL, max. € 50/dag, gepauzeerd);
advertentieset met bestemming WHATSAPP en optimalisatie op gesprekken; knop "WhatsApp-bericht
sturen"; in WhatsApp staat al een openingszin klaar met de referentie van de woning
("Hallo! Ik heb interesse in woning GE_APP_… (Estepona). …"), zodat de bot weet over welke
woning het gaat. Gebouwd volgens de documentatie van Meta, **nog niet live getest**. Nodig vóór
de eerste test: db/pms/087 en de beslissingen in §9b.

## 2. Vaste regels (in de code afgedwongen, met tests: `src/lib/meta/rules.test.ts`)

- Nieuwe namen beginnen met `[PMS] `, bv. `[PMS] 350K - Appartementen - Estepona - Malaga`.
- De PMS past **alleen** campagnes aan waarvan de naam begint met `[PMS]` of `[PMS-BDT]`; al de
  rest is alleen-lezen. Ook advertentiesets en advertenties: de naam van hun campagne telt.
- Campagne **120251920916900389** ("GM | Awareness | Leads") wordt **nooit** aangepast, op ID,
  wat de naam ook is.
- Maximaal **€ 50 per dag** per campagne of advertentieset; hoger wordt geweigerd. Geen
  looptijdbudgetten.
- Speciale advertentiecategorie **HOUSING** met landen **BE en NL**; doel **OUTCOME_LEADS**.
- Doelgroep volgens de woningregels: leeftijd 18–65+, alle geslachten, geen postcodes, geen
  uitsluitingen, geen eigen of lookalike-doelgroepen, geen interesses; landen enkel BE en NL.
- **De PMS zet nooit iets aan.** Elke vraag met status ACTIVE wordt geweigerd, ook bij
  aanpassen. Aanzetten gebeurt na uitdrukkelijk akkoord van een mens: Bruno zegt "ja" tegen
  Claude via de Meta Ads-connector (of later een goedkeuringsknop die dat zelf vraagt).
- Wat de PMS wel mag aanpassen aan eigen `[PMS]`-campagnes: pauzeren, budget (≤ € 50), naam
  (blijft `[PMS]`).

Alle schrijfacties naar Meta lopen door één poort (`src/lib/meta/graph.server.ts`), die vóór
elke aanpassing de campagne bij Meta opvraagt en de regels toetst.

## 3. Instellingen en geheimen

De ID's zijn niet geheim en staan in de code (`src/lib/meta/config.server.ts`); een secret met
dezelfde naam in AI Studio gaat voor, mocht er ooit iets veranderen. **In AI Studio → Secrets
hoeft alleen het token** (beslist door Bruno, 3 dec. 2026).

| Naam                     | Waarde                                                                                                                                         | Waar      |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| `META_SYSTEM_USER_TOKEN` | token van systeemgebruiker "XMS OS – API" (61575372540815). **Bruno maakt het zelf aan en zet het in AI Studio; nooit in de chat of de repo.** | AI Studio |
| `META_APP_SECRET`        | (optioneel) geheim van de app; dan stuurt de PMS `appsecret_proof` mee                                                                         | AI Studio |
| `META_CAPI_TEST_CODE`    | (optioneel) testcode uit Events Manager; events komen dan alleen bij "Test events"                                                             | AI Studio |
| `META_INSTAGRAM_ID`      | (optioneel) Instagram-account @goldestatesspain, voor advertenties ook op Instagram                                                            | AI Studio |
| `META_APP_ID`            | `1398512392213553` (app "XMS Marketing & Sales OS")                                                                                            | code      |
| `META_BUSINESS_ID`       | `1142932884712563`                                                                                                                             | code      |
| `META_AD_ACCOUNT_ID`     | `act_1329197531843839`                                                                                                                         | code      |
| `META_PAGE_ID`           | `984326594756154` (Gold Estates)                                                                                                               | code      |
| `META_DATASET_ID`        | `1045833471745308` ("GOAT \| Gold Estates V1", opgezocht 3 dec. 2026)                                                                          | code      |
| `META_GRAPH_VERSION`     | (optioneel) standaard `v23.0`                                                                                                                  | —         |

Zonder token draait de module in **demomodus** (zoals XMS Messenger): concepten worden alleen in
de PMS bewaard met gesimuleerde ID's, er gaat niets naar Meta, er komen geen cijfers binnen en er
gaan geen events naar de Conversions API. De PMS toont dat duidelijk bovenaan.

## 4. Hoe leads vandaag binnenkomen (nagekeken 3 dec. 2026)

| Bron                                 | Weg                                                           | Herkomst bewaard                                                                                                                                                      |
| ------------------------------------ | ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Formulieren op de website            | `sendLead` → tabel `leads` → HighLevel + XMS Messenger → GOAT | UTM (eerste bezoek), nu ook `fbclid`, `utm_id`, advertentieset en advertentie, `_fbp`/`_fbc`                                                                          |
| Meta-leadformulieren (instant forms) | rechtstreeks naar HighLevel/GOAT, **niet** in de PMS          | nieuw: de PMS haalt ze elke nacht op via de Graph API (`/{page}/leadgen_forms` → `/{form}/leads`), met campagne, advertentieset, advertentie, formulier en leadgen-ID |
| WhatsApp (XMS Messenger)             | in de hub, niet in de PMS                                     | nog niet (zie open punten)                                                                                                                                            |

Voor websiteleads uit advertenties krijgt elke PMS-advertentie deze URL-tags (Meta vult ze in):

```
utm_source=facebook&utm_medium=paid&utm_campaign={{campaign.name}}&utm_id={{campaign.id}}&fb_adset_id={{adset.id}}&fb_ad_id={{ad.id}}
```

**Advies**: zet dezelfde URL-tags op de bestaande campagnes (via de connector, met akkoord van
Bruno), anders zijn hun websiteleads alleen op `utm_campaign`/`fbclid` te herkennen.

Meta-formulierleads komen in `leads` met formulier `meta-leadform` en CRM-status `found`
(ze staan al in HighLevel via de eigen koppeling), zodat de nachtelijke herzending ze niet
dubbel naar HighLevel stuurt.

## 5. GOAT: van lead naar verkoop

De PMS leest elke nacht `get-all-leads` (docs/goat-api.md), zoekt per lead het contact op
e-mail of gsm en bewaart het GOAT-ID, de fase (`stage`) en de pipeline. Welke fase wat betekent,
staat vast in de code (`GOAT_STAGES` in `src/lib/meta/goat-sync.server.ts`, geen geheim):

| GOAT                                                       | Mijlpaal in de PMS                         | Naar Meta (CAPI) |
| ---------------------------------------------------------- | ------------------------------------------ | ---------------- |
| fase _Hot Leads_, pipeline _Intake_ (o.a. _Intake Booked_) | gekwalificeerd                             | `QualifiedLead`  |
| pipeline _Infotrip_ (o.a. _Trip booked_)                   | bezichtiging (telt ook als gekwalificeerd) | `QualifiedLead`  |
| fase _Sold_                                                | verkocht                                   | `Purchase`       |

Hot lead, intake en infotrip vormen samen één signaal voor Meta. Hernoemt GOAT een fase, dan kan
een secret met dezelfde naam (`GOAT_QUALIFIED_STAGES`, `GOAT_VIEWING_STAGES`, `GOAT_SALE_STAGES`)
de lijst tijdelijk overschrijven. In de PMS kan een medewerker een lead ook met de hand op
"bezichtiging" of "verkocht" zetten (met verkoopprijs); dat wordt nooit overschreven.

**Nodig van Goat Marketing** (de documentatie zegt het niet):

1. Het antwoordformaat van `get-all-leads` en `find-contact` (welk veld is het ID, de fase, de
   status, de toegewezen medewerker). De PMS leest nu tolerant `id`/`contact_id`, `stage`,
   `status`, `email`, `phone` en `updated_at`; dat moet bevestigd worden.
2. De lijst van fases (pipeline) en welke fase "bezichtiging gepland/gedaan", "gekwalificeerd"
   en "verkocht/gereserveerd" betekent.
3. Een veld voor de **verkoop**: datum, verkoopprijs en welke woning (referentie). Bestaat dat
   niet, dan graag toevoegen; anders blijft het handwerk in de PMS.
4. Liefst `get-all-leads` met een filter "gewijzigd sinds" (nu komt telkens alles mee).
5. Of GOAT de Meta-herkomst (campagne/advertentie/leadgen-ID) van formulierleads bewaart; dan
   kan de koppeling ook in de andere richting.

## 6. Conversions API

Elke nacht (na de GOAT-ronde) stuurt de PMS voor leads **met toestemming** (`consent_at`
ingevuld, db/pms/078) en die geen test zijn:

- `QualifiedLead` wanneer de lead gekwalificeerd of een bezichtiging werd;
- `Purchase` (met waarde in euro indien bekend) bij een verkoop.

Gehasht (SHA-256, genormaliseerd): e-mail, gsm, voornaam, achternaam, land. Daarnaast `fbc`
(uit `fbclid` of de `_fbc`-cookie), `fbp` en voor formulierleads de Meta `lead_id`. Elk event
heeft een vast `event_id` (`pms-lead-<id>-<event>`), zodat Meta dubbels weggooit. Meta aanvaardt
events tot 7 dagen oud; oudere worden als `too_old` genoteerd en niet verstuurd.

**Lead van de website** (`sendWebLead`, meteen bij het versturen): elke vragenlijst en de chat van
Pure Sea, en sinds 30 dec. elk ander formulier als de bezoeker via een Meta-advertentie kwam. Eén
Lead per bezoek. Enkel met toestemming: marketingcookies aanvaard, of het optionele vakje in de
campagneformulieren aangevinkt (`src/components/meta-consent.tsx`, enkel getoond aan wie via Meta
kwam en de marketingcookies niet aanvaardde). Meta telt dus nooit gegarandeerd alle leads; het juiste
aantal staat in GHL, GOAT en PMS → Meta. Per lead zegt een tag waarom Meta ze wel of niet kent:
`meta-toestemming`, `meta-cookies-geweigerd` of `meta-geen-cookiekeuze`.

Meta-formulierleads hebben geen toestemmingstekst in de PMS en worden dus **niet** verstuurd.
Wil Bruno dat wel: in elk Meta-formulier een eigen toestemmingsvakje zetten; dan kan de PMS dat
antwoord bewaren (open punt).

## 7. Dashboard

PMS → **Meta-advertenties**: alle campagnes van het account (eigen `[PMS]`-campagnes met een
label, de rest alleen-lezen), met uitgaven, leads volgens Meta, leads in de PMS,
bezichtigingen, verkopen, kost per lead en kost per verkoop, voor 7/30/90 dagen. Daaronder de
concepten die op goedkeuring wachten en per woning dezelfde cijfers. Op de pagina van een woning
staat een blok om een concept te maken en de cijfers van die woning.

De cijfers komen elke nacht binnen (GitHub-taak "Meta ads", actie `meta_sync`) en met de knop
"Nu bijwerken". Het is een lichte taak (een paar oproepen), dus ook overdag toegestaan.

## 8. Stappen (afgewerkt in deze PR)

1. Instellingen en demomodus — `src/lib/meta/config.server.ts`.
2. Regels en concepten — `rules.ts` (+ tests), `graph.server.ts`, `campaigns.server.ts`.
3. Herkomst van leads — `attribution.ts`, `lead-context.ts`, `leads.server.ts`, `leadgen.server.ts`.
4. GOAT — `goat-sync.server.ts`.
5. Conversions API — `capi.ts`, `capi.server.ts`.
6. Dashboard — `insights.server.ts`, `meta.functions.ts`, `/pms-admin/meta`, blok op de woning.

## 9b. Beslissingen voor de WhatsApp-variant (Bruno)

1. **Nummer**: welk WhatsApp Business-nummer van XMS Messenger koppelen we aan de pagina Gold
   Estates? (Niet +32 460 25 68 49: dat is alleen om te bellen.)
2. **Wat de bot vraagt**: naam, e-mail, budget, regio, en één toestemmingsvraag (nodig om de lead
   naar de Conversions API en de wekelijkse mail te mogen sturen)?
3. **Herkomst in de PMS**: Meta geeft bij het eerste bericht mee uit welke advertentie het gesprek
   komt (advertentie-ID en `ctwa_clid`). XMS Messenger moet dat doorgeven aan de PMS; dat is een
   aanpassing in het XMS-project, niet in deze repository. Zonder dat zie je in het dashboard wel
   de gesprekken volgens Meta, maar geen leads, bezichtigingen of verkopen per WhatsApp-campagne.
4. **Overnemen door een adviseur**: wanneer neemt een mens het gesprek over (meteen, na de
   vragen, alleen tijdens kantooruren)?
5. **Openingszin en taal**: standaard Nederlands met de referentie; ook Franstalig voor België?

## 9. Open punten

- Bruno: token van "XMS OS – API" maken en als `META_SYSTEM_USER_TOKEN` in AI Studio zetten
  (rechten: ads_management, ads_read, leads_retrieval, pages_read_engagement,
  pages_manage_ads, business_management).
- Goat Marketing: zie §5.
- Eerste live test: één concept maken, in Ads Manager nakijken (blijft gepauzeerd), pas dan aan.
- Advertentiebeeld gaat nu als link naar de hoofdfoto mee (`picture`); bij een weigering van
  Meta eerst uploaden naar `/adimages` (nog niet live getest: er is nog geen token).
- WhatsApp-leads uit XMS Messenger in de PMS (later).

## 10. Meta-kosten (PMS → Meta-advertenties → Kosten, 18 dec. 2026)

Pagina `/pms-admin/meta/kosten` (`src/lib/meta/costs.server.ts`), recht "Kosten bekijken".
Live bij Meta opgevraagd, alleen lezen, niets bewaard:

- **Advertentieaccounts**: alle accounts van de business managers XMS Marketing and Sales
  (1142932884712563) en Gold Estates, Sun Investments (984331501422330), eigen én gedeelde
  (`owned_ad_accounts`, `client_ad_accounts`), met uitgaven per maand (insights), open saldo en
  betaalmiddel. Extra business managers: secret `META_COST_BUSINESS_IDS` (komma's).
- **WhatsApp**: alle WhatsApp Business-accounts van die business managers, kosten per maand en
  per categorie (marketing, utility, …) via `pricing_analytics`.
- **Maandfacturen** (`business_invoices`, met pdf): alleen als Meta het bedrijf maandelijks
  factureert. Bij betaling met kaart bestaan er alleen ontvangstbewijzen in de Billing Hub; die
  geeft de Graph API niet als pdf.

Het token van "XMS OS – API" heeft daarvoor nodig: `ads_read`, `business_management`,
`whatsapp_business_management`, en alle advertentie- en WhatsApp-accounts toegewezen als asset.
Wat het token niet mag lezen, staat onderaan de pagina als opmerking.
