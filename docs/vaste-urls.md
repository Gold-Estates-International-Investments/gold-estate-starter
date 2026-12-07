# Vaste URL's voor woningen en projecten (7 december 2026)

Beslist door Bruno, gebouwd in `db/pms/089_fixed_urls.sql` en de sitecode.

## Formaat

- Woning: `/<taal>/<woningen-woord>/<referentie>/<zoekwoorden>`
  - `/nl/aanbod/ge-app-malag-i7683/nieuwbouw-appartement-estepona`
  - `/properties/ge-app-malag-i7683/new-build-apartment-estepona`
  - `/de/immobilien/ge-app-malag-i7683/neubau-wohnung-estepona`
  - `/fr/biens/ge-app-malag-i7683/appartement-neuf-estepona`
- Project: `/<taal>/<projecten-woord>/<projectsleutel>/<zoekwoorden>`
  - `/nl/projecten/ge-blr/blue-line-residence-nieuwbouw-benidorm`

## Regels

- Eerste deel = vaste sleutel: de volledige referentie (`GE_APP_MALAG_I7683` →
  `ge-app-malag-i7683`), of bij een project onze unitnummering (`GE-BLR` → `ge-blr`,
  `GE-ICO_3` → `ge-ico-3`, `GE-PS` → `ge-ps`); een project zonder unitnummering krijgt `gp-<id>`.
- Tweede deel = alleen feiten in de taal van de pagina: type, nieuwbouw/herverkoop (als het in de
  data staat), gemeente; op Tenerife + `tenerife`, in Dubai de wijk + `dubai`. Geen kenmerken,
  prijzen of slaapkamers. Max. 6 woorden en 60 tekens (eerst valt het eiland/"dubai" weg, dan
  woorden achteraan de plaats). Speciale tekens: œ → oe, æ → ae, ß → ss, ł → l, ñ → n, accenten weg.
- Project: projectnaam + nieuwbouwwoord + gemeente (gemeente valt weg als de naam te lang is of
  de gemeente al in de naam staat).
- De zoekwoorden staan in `property_urls` / `project_urls` (per taal, met datum `fixed_at`).
  Ze worden gemaakt zodra een woning of project binnenkomt (elke import en handmatig, via een
  databasetrigger), volgen de feiten zolang het nog niet gepubliceerd is, en liggen vast vanaf
  de eerste publicatie. Een herschreven titel of tekst verandert de URL nooit.
- Alleen de knop **URL bijwerken** (PMS → pand of project) maakt nieuwe zoekwoorden, als een
  feit fout was of echt veranderde. Wordt gelogd in `property_changes` (actie `url_updated`).
- Alles na de sleutel dat niet klopt (oude titel, oudere titel, niets, verkeerde woorden) krijgt
  precies één 301 naar het vaste adres, met de querystring (utm, gv) erbij. Oude Mediaelx-links
  gaan rechtstreeks naar het vaste adres. Oude projectadressen ook.
- Woordenlijst wijzigen kan in de tabel `url_words`; dat geldt alleen voor nieuwe woningen.

## Woordenlijst (basis / nieuwbouw / herverkoop)

fr-be gebruikt de Franse woorden.

| Soort                          | nl                                                               | nl-be                                                        | en                                                 |
| ------------------------------ | ---------------------------------------------------------------- | ------------------------------------------------------------ | -------------------------------------------------- |
| appartement                    | appartement / nieuwbouw-appartement / appartement-bestaande-bouw | appartement / nieuwbouw-appartement / appartement-herverkoop | apartment / new-build-apartment / resale-apartment |
| penthouse                      | penthouse / nieuwbouw-penthouse / penthouse-bestaande-bouw       | penthouse / nieuwbouw-penthouse / penthouse-herverkoop       | penthouse / new-build-penthouse / resale-penthouse |
| villa                          | villa / nieuwbouw-villa / villa-bestaande-bouw                   | villa / nieuwbouw-villa / villa-herverkoop                   | villa / new-build-villa / resale-villa             |
| rijwoning (townhouse, adosado) | geschakelde-woning / nieuwbouw-… / …-bestaande-bouw              | rijwoning / nieuwbouw-rijwoning / rijwoning-herverkoop       | townhouse / new-build-townhouse / resale-townhouse |
| halfopen (pareado)             | twee-onder-een-kap                                               | halfopen-woning                                              | semi-detached-house                                |
| quad                           | geschakelde-woning                                               | koppelwoning                                                 | quad-house                                         |
| bungalow                       | bungalow                                                         | bungalow                                                     | bungalow                                           |
| duplex                         | duplex                                                           | duplex                                                       | duplex                                             |
| gelijkvloers                   | benedenwoning                                                    | gelijkvloers-appartement                                     | ground-floor-apartment                             |
| studio                         | studio                                                           | studio                                                       | studio                                             |
| finca                          | finca                                                            | finca                                                        | country-house                                      |
| bouwgrond                      | bouwgrond                                                        | bouwgrond                                                    | plot                                               |
| handelspand                    | bedrijfspand                                                     | handelspand                                                  | commercial-property                                |
| kantoor                        | kantoor                                                          | kantoor                                                      | office                                             |
| garage                         | garage                                                           | garage                                                       | garage                                             |
| overig                         | woning / nieuwbouwwoning / woning-bestaande-bouw                 | woning / nieuwbouwwoning / woning-herverkoop                 | property / new-build-property / resale-property    |
| project                        | nieuwbouw                                                        | nieuwbouw                                                    | new-build                                          |

| Soort        | fr (en fr-be)                                       | de                                                     | es                                                              | pl                                                             |
| ------------ | --------------------------------------------------- | ------------------------------------------------------ | --------------------------------------------------------------- | -------------------------------------------------------------- |
| appartement  | appartement / appartement-neuf / appartement-ancien | wohnung / neubau-wohnung / wohnung-wiederverkauf       | apartamento / apartamento-obra-nueva / apartamento-segunda-mano | apartament / nowy-apartament / apartament-z-drugiej-reki       |
| penthouse    | penthouse / penthouse-neuf / penthouse-ancien       | penthouse / neubau-penthouse / penthouse-wiederverkauf | atico / atico-obra-nueva / atico-segunda-mano                   | penthouse / nowy-penthouse / penthouse-z-drugiej-reki          |
| villa        | villa / villa-neuve / villa-ancienne                | villa / neubau-villa / villa-wiederverkauf             | villa / villa-obra-nueva / villa-segunda-mano                   | willa / nowa-willa / willa-z-drugiej-reki                      |
| rijwoning    | maison-mitoyenne (-neuve / -ancienne)               | reihenhaus                                             | adosado                                                         | szeregowiec                                                    |
| halfopen     | maison-jumelee                                      | doppelhaushaelfte                                      | pareado                                                         | blizniak                                                       |
| quad         | maison-jumelee                                      | reihenhaus                                             | quad                                                            | szeregowiec                                                    |
| bungalow     | bungalow                                            | bungalow                                               | bungalow                                                        | bungalow                                                       |
| duplex       | duplex                                              | maisonette                                             | duplex                                                          | dupleks                                                        |
| gelijkvloers | rez-de-jardin                                       | erdgeschosswohnung                                     | planta-baja                                                     | apartament-na-parterze                                         |
| studio       | studio                                              | studio                                                 | estudio                                                         | kawalerka                                                      |
| finca        | maison-de-campagne                                  | finca                                                  | finca                                                           | dom-wiejski                                                    |
| bouwgrond    | terrain                                             | grundstueck                                            | parcela                                                         | dzialka                                                        |
| handelspand  | local-commercial                                    | gewerbeimmobilie                                       | local-comercial                                                 | lokal-uzytkowy                                                 |
| kantoor      | bureau                                              | buero                                                  | oficina                                                         | biuro                                                          |
| garage       | garage                                              | garage                                                 | garaje                                                          | garaz                                                          |
| overig       | logement / logement-neuf / logement-ancien          | immobilie / neubau-immobilie / immobilie-wiederverkauf | vivienda / vivienda-obra-nueva / vivienda-segunda-mano          | nieruchomosc / nowa-nieruchomosc / nieruchomosc-z-drugiej-reki |
| project      | programme-neuf                                      | neubau                                                 | obra-nueva                                                      | nowa-inwestycja                                                |

Volgorde nieuwbouw/herverkoop: nl, nl-be, en, de en pl "nieuw" vóór het type, herverkoop erna
(nl/nl-be/de) of ervoor (en); fr en es altijd na het type, met het juiste geslacht in het Frans
en Pools. De volledige lijst (ook de vormen met … hierboven) staat in `db/pms/089_fixed_urls.sql`.

## Controle

- `node scripts/seo-check/check.mjs` (deel 6): formaat van alle sitemap-URL's, per taal 20
  woningen en 5 projecten (pagina + canonical + hreflang, referentie alleen, oudere titel,
  verkeerde zoekwoorden, projectsleutel alleen), de 248 titeladressen van vóór de omzetting
  (`title-urls-sample.txt`) en de oude Mediaelx-links: telkens precies één 301. Woningen die
  sinds de vorige run een andere URL kregen, worden gemeld (`fixed-urls-snapshot.json`).
- `npm run test:links`: test die faalt als een herschreven titel de URL, canonical of hreflang
  van een woning verandert.
