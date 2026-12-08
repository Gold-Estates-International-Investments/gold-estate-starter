# Planning: nachtelijke taken op de minuut (7 december 2026)

Beslist door Bruno. De planning van GitHub start taken uren te laat, soms midden op de dag
(de blogschrijver van maandag 04:13 startte om 14:08). Daarom zijn er nu twee lagen:

1. **cron-job.org is de klok.** Op het ingestelde uur (Brussel) roept het de GitHub-API
   `workflow_dispatch` op. Zo'n opdracht start GitHub binnen enkele seconden.
2. **Het nachtslot** (`.github/workflows/night-gate.yml`) staat op elke zware taak. Een late start
   van de oude GitHub-planning overdag doet niets. Draaide de taak die nacht al (via de klok),
   dan loopt ze niet nog eens.

Code: `src/lib/pms/planning.server.ts`, scherm PMS → **Planning** (`src/routes/pms-admin/planning.tsx`),
tabel `db/pms/091_planning.sql`, proefworkflow `.github/workflows/clock-test.yml`,
tests `src/lib/bun-tests/planning.test.ts` (`npm run test:links`).

## Wat het scherm toont

- **Per taak:**
  - het uur en of de taak aan staat (beide te wijzigen);
  - wanneer cron-job.org ze laatst startte en wanneer de volgende keer is;
  - **het echte resultaat in GitHub Actions** (gelukt, mislukt of bezig), met een link naar de run.
- **Hoeveel oproepen naar cron-job.org** er vandaag gedaan zijn. Het gratis plan laat er 100 per
  dag toe. De PMS stopt bij 80, de rest is reserve.
  - De lijst van cron-job.org wordt hoogstens om de 20 minuten opgehaald en in de database bewaard.
  - De geschiedenis van cron-job.org wordt nooit opgehaald. Het resultaat komt uit GitHub.
- **De vervaldatum van de GitHub-sleutel**: de sleutel is gemaakt zonder vervaldatum (keuze van
  Bruno). Heeft een latere sleutel wel een vervaldatum, dan toont het scherm die (GitHub stuurt ze
  mee) en staat er vanaf een maand vooraf een rode waarschuwing bovenaan.
- **Uren kiezen:** alleen 's nachts (22:00–06:59). Een uur overdag wordt geweigerd.

## Eenmalig instellen (Bruno)

Stap 1 en 2 zijn gedaan op 7 december 2026: het account op cron-job.org (tijdzone
Europe/Brussels) en beide sleutels bestaan. De GitHub-sleutel heeft geen vervaldatum.

### 1. GitHub-sleutel (fine-grained, ongeveer 5 minuten)

1. GitHub → je profielfoto → **Settings** → **Developer settings** → **Personal access tokens** →
   **Fine-grained tokens** → **Generate new token**.
2. **Token name:** `cron-job.org planning`.
3. **Expiration:** *No expiration* (gekozen op 7 december 2026). Kies je later toch een datum,
   dan toont Planning ze en waarschuwt het een maand vooraf.
4. **Resource owner:** Gold-Estates-International-Investments. Moet de organisatie fine-grained
   tokens nog goedkeuren, dan doet een eigenaar dat bij Settings → Personal access tokens.
5. **Repository access:** *Only select repositories* → `gold-estate-starter`.
6. **Permissions** → Repository permissions → **Actions: Read and write**. Verder niets
   (Metadata: Read-only zet GitHub er zelf bij).
7. **Generate token** en kopieer de sleutel. Plak hem nergens anders dan in stap 3.

### 2. cron-job.org (ongeveer 3 minuten)

1. Maak een gratis account op cron-job.org.
2. **Settings** → **API** → maak een API-sleutel aan en kopieer ze.

### 3. Beide als geheim in AI Studio

AI Studio → **Cloud** → **Secrets**:

- `CRONJOB_GITHUB_TOKEN` = de GitHub-sleutel uit stap 1
- `CRONJOB_API_KEY` = de API-sleutel uit stap 2

Niet verwarren met `GITHUB_DISPATCH_TOKEN`: dat is een andere, bestaande sleutel ("Gold Estates
PMS") waarmee de PMS het herschrijven van woningteksten start. Die blijft ongewijzigd.

Laat daarna in AI Studio uitvoeren: "Run the SQL file db/pms/091_planning.sql, unchanged.", en
klik **Publish**.

### 4. In de PMS → Planning

1. **Proef starten.** cron-job.org start 2 minuten later één keer de onschuldige taak
   "Clock test" in GitHub. Klik 3 minuten later op **GitHub opnieuw lezen**:
   - "gelukt": de sleutel komt correct aan bij GitHub.
   - Geen run: GitHub weigerde de sleutel. Controleer stap 1 (repository, Actions: Read and
     write) en de geheimen.

   Daarna **Proeftaak verwijderen** (ze vervalt ook vanzelf na 10 minuten).
2. **Ontbrekende taken aanmaken** (11 taken; de panden-import kwam erbij op 8 december 2026). cron-job.org laat 5 nieuwe taken per minuut toe:
   klik, wacht een minuut, klik opnieuw tot alles aangemaakt is.
3. cron-job.org mailt je als een start mislukt.

## Onderhoud

- **Nieuwe sleutel** (ingetrokken, gelekt of vervallen): maak een nieuwe (stap 1), vervang `CRONJOB_GITHUB_TOKEN` in AI Studio,
  klik **Publish**, en daarna in Planning op **Sleutel bijwerken**. Dat zet de nieuwe sleutel in
  alle taken.
- **Een taak tijdelijk stoppen:** vinkje "Aan" uitzetten in Planning.
- **De oude GitHub-planning** (`schedule:` in de workflows) blijft als reserve. Door het nachtslot
  loopt ze nooit overdag en nooit dubbel.

## Panden-import (8 december 2026)

De nachtelijke panden-import (`pms-import.yml`: partnerfeeds, Alnair Dubai, foto's, teksten,
sitemaps) stond bij de overstap op 7 december niet in de planning. Ze bleef op de planning van
GitHub, die vannacht pas overdag startte; het nachtslot sloeg die runs over en meldde "gelukt".
Zo kreeg de nacht van 7 op 8 december geen import. Nu:

- de taak **Panden-import** staat in Planning (03:03, modus `nightly` = alles wat een geplande
  run doet);
- `content_check` (na elke taak via Alerts) controleert dat elke actieve feed in de laatste 30 uur
  geïmporteerd werd. Zo niet: melding bovenaan de PMS en een mail aan de beheerders.
