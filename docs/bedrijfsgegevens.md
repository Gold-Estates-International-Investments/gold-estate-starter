# Bedrijfsgegevens Gold Estates

**Handelsnaam:** Gold Estates International Investments (vroeger "Gold Estates, Sun Investments Spain";
die oude naam niet meer gebruiken). Publieke pagina: /nl/wettelijke-informatie (src/components/legal/legal-page.tsx).

Vaste zakelijke gegevens, voor de website en voor AI-assistenten die aan dit project werken.
Geen persoonsgegevens hier (namen van eigenaars, privé-telefoons, e-mails): de originele
documenten bewaart Gold Estates zelf (Google Drive).

## Spanje

- Kantoor: Calle Valentia 7, 03570 La Vila Joiosa (Alicante), Spanje
- Telefoon website: +32 460 25 68 49 (België, ook voor alle andere landen) · +31 970 102 87 895 (Nederland) — beide naar de voicemail (Vlaams en Nederlands); src/lib/phone.ts · info@gold-estates.com

## België – BIV-erkenning

Op de website staat **geen Belgisch adres** en geen Belgische vennootschap meer (er is geen Belgische
vennootschap meer verbonden aan Gold Estates): geen Belgisch adres en geen KBO/btw-nummer; wel het BIV-nummer, toezicht en verzekering.

Bron: biv-legale-informatie.gold-estates.com (gelezen 16-11-2026).

- Handelsnaam: Gold Estates · Vennootschap: **Company 13 bv**
- Zetel: Moeistraat 22a, 9830 Sint-Martens-Latem, België
- Ondernemingsnummer (KBO): **0839.481.946** · btw: **BE0839.481.946**
- Beroepstitel: **vastgoedmakelaar-bemiddelaar**, BIV-erkenningsnummer **509647**, erkend in België
- Toezicht: Beroepsinstituut van Vastgoedmakelaars (BIV), Luxemburgstraat 16 B, 1000 Brussel,
  +32 2 505 38 50, info@biv.be — onderworpen aan de BIV-plichtenleer (deontologische code)
- BA-verzekering en borgstelling: AXA Belgium, polis **730.390.160**

## Spanje – Costa Blanca Flamenca SL (oude site, colofon/privacy)

- Handelsnaam Gold Estates · CIF **B-42544759**
- Op de oude site nog met het oude adres (Torres Quevedo 10, Alicante); kantoor nu Calle Valentia 7,
  La Vila Joiosa. Bevoegde rechtbank volgens de oude colofon: Elche, Spaans recht.
- **API-certificering, RAICV 3400** (Registro de Agentes de Intermediación Inmobiliaria de la Comunitat Valenciana).

## Dubai – E S T E Properties L.L.C

- Rechtsvorm: Limited Liability Company (LLC), Dubai
- Activiteit: Real Estate Buying & Selling Brokerage (actief)
- Handelsvergunning (DET Dubai): **1030116**
  - uitgegeven 07-02-2022, **vervalt 06-02-2027**
  - vernieuwen: vergunningnummer per sms naar 6969 (du / Etisalat) voor de betaalopdracht
- Handelsregister: 1909927 · Dubai Chamber (DCCI): 447001
- Vennoten: 2, elk 50 % (beiden manager, Belgische nationaliteit)
- **Kantooradres:** Office 1-345, Bin Dasmal Building 1, Al Quoz Industrial First (plot 55-0),
  Dubai, Verenigde Arabische Emiraten
  - Makani-nummer: 20676 81987 · DM-perceel (affection plan): 364-595
  - DEWA premise nr.: 364013567 · oppervlakte 10 m² (kantoor, commercieel gebruik)
- Huurcontract kantoor (Ejari): nr. 0120260909003573, geregistreerd 09-09-2026
  - looptijd 09-09-2026 tot **08-09-2027**, AED 10.000 per jaar
  - beheer: Riser Real Estate L.L.C (vergunning 1153715)
- **RERA-examencertificaat** van de makelaar van E S T E Properties (Real Estate Regulatory
  Agency, Dubai): jaarlijks examen vastgoedmakelaar 2026 gehaald (77 %), certificaat
  **102484**, uitgegeven 24-09-2026, **geldig tot 24-09-2027** (elk jaar opnieuw). Dit is het
  examen, nog niet de BRN-kaart. Origineel (met naam en Emirates ID): bij Gold Estates (Drive,
  map ESTE Properties); niet in deze repository.
- **ORN** (RERA Office Registration Number, kantoor E S T E Properties): **29201**
- Nog te bezorgen: BRN van de makelaars; die moet samen met het ORN op
  Dubai-advertenties staan.

_Bijgewerkt: 18-11-2026 (handelsvergunning, Ejari-huurcontract, BIV-pagina, colofon van de oude site, RERA-examencertificaat, ORN)._

## E-mail vanuit de website (sinds 25-11-2026)

- Verzending via **Resend** (resend.com), domein **contact.gold-estates.com** (regio Ireland, eu-west-1),
  DNS-regels op het subdomein `contact` (DKIM `resend._domainkey.contact`, CNAME `rsend.contact`,
  `send.contact`). De gewone mail van info@gold-estates.com (MX) is daar los van.
- Secrets in AI Studio: `RESEND_API_KEY`, `MAIL_FROM` = `Gold Estates <info@contact.gold-estates.com>`,
  `MAIL_REPLY_TO` = `info@gold-estates.com` (antwoorden en BCC-kopie gaan daarheen).
- Code: `src/lib/mail.server.ts`. Nu in gebruik: de favorietenmail (lijst met foto, prijs en link).
- Wekelijkse/marketingmails later op een apart subdomein (bv. nieuws.gold-estates.com), met eigen
  toestemming en uitschrijflink.
