/**
 * Privacy and cookie policy (all site languages; nl-be uses nl, fr-be uses fr). Based on the
 * policy of the old website, updated for the current controller, address, services and cookies.
 * Shown by src/components/legal/privacy-page.tsx at /privacy, /nl/privacy, /fr/confidentialite, …
 */
export interface PrivacyText {
  slug: string;
  title: string;
  updated: string;
  intro: string;
  sections: Array<{ h: string; html: string }>;
  cookieHead: string[];
  cookies: string[][];
}

export const PRIVACY: Record<"nl" | "en" | "fr" | "es" | "de" | "pl", PrivacyText> = {
  nl: {
    slug: "privacy",
    title: "Privacy- en cookiebeleid",
    updated: "Bijgewerkt op 29 november 2026",
    intro:
      "Gold Estates International Investments hecht veel belang aan je privacy. Hier lees je welke gegevens we via deze website verzamelen, waarom, hoe lang we ze bewaren en welke rechten je hebt.",
    sections: [
      {
        h: "1. Verwerkingsverantwoordelijke",
        html: '<p>Verantwoordelijk voor de verwerking van je persoonsgegevens via deze website is <strong>Costa Blanca Flamenca SL (CIF B-42544759), Calle Valentia 7, 03570 La Vila Joiosa (Alicante), Spanje</strong>, handelend onder de naam Gold Estates International Investments. Voor aankopen in Dubai werkt E S T E Properties L.L.C (Dubai) met ons samen en ontvangt het de gegevens die nodig zijn om je te begeleiden.</p><p>Contact voor privacyvragen: <a href="mailto:info@gold-estates.com">info@gold-estates.com</a>. We hebben geen functionaris voor gegevensbescherming (DPO) aangesteld.</p>',
      },
      {
        h: "2. Welke gegevens we verzamelen",
        html: "<ul><li><strong>Wat je zelf invult</strong> in een formulier: voornaam, achternaam, e-mail, gsm-nummer, je bericht, je interesse (Spanje, Dubai) en je favoriete woningen.</li><li><strong>Gegevens over je aanvraag</strong>: de taal van de site, de pagina waarop je het formulier verstuurde, hoe je op de site kwam (bv. via Google of een campagnelink) en je land en tijdzone (afgeleid uit je verbinding en je browser). Je IP-adres bewaren we niet; voor de spambeveiliging gebruiken we enkel een onomkeerbaar versleutelde vorm ervan.</li><li><strong>Gegevens via cookies</strong>, alleen met je toestemming (zie punt 8).</li></ul>",
      },
      {
        h: "3. Waarvoor we je gegevens gebruiken",
        html: '<ul><li>Je vraag beantwoorden, een bezichtiging plannen of je favorieten doorsturen.</li><li>Je als klant opvolgen en begeleiden bij een aankoop in Spanje of Dubai, per e-mail, telefoon of WhatsApp.</li><li>Onze website en ons aanbod verbeteren (statistieken, alleen met toestemming).</li><li>Relevante advertenties tonen (marketing, alleen met toestemming).</li><li>De website beveiligen tegen spam en misbruik.</li><li>Nadat je een formulier verstuurde en het toestemmingsvakje aanvinkte: wekelijks (op wisselende dagen) woningvoorstellen per e-mail of WhatsApp, met 3 tot 6 woningen die passen bij wat je op de site bekeek en zocht. Daarvoor bewaren we welke woningen en zoekopdrachten je bekeek (regio, type, prijs, slaapkamers). We bewaren ook welke toestemmingstekst je aanvinkte, in welke taal en wanneer. Uitschrijven kan altijd: met één klik via de link onderaan elke mail, of met een bericht naar <a href="mailto:info@gold-estates.com">info@gold-estates.com</a> (ook voor WhatsApp).</li></ul><p>We verkopen je gegevens nooit aan derden.</p>',
      },
      {
        h: "4. Rechtsgrond",
        html: "<p>We verwerken je gegevens op basis van je <strong>toestemming</strong> (het vinkje in het formulier en je keuze in de cookiebanner), om op jouw vraag <strong>stappen te zetten vóór een overeenkomst</strong> (bv. een bezichtiging of offerte), om te voldoen aan <strong>wettelijke verplichtingen</strong> (bv. boekhouding en antiwitwaswetgeving bij een aankoop) en op basis van ons <strong>gerechtvaardigd belang</strong> om de website te beveiligen. Je toestemming kun je altijd intrekken.</p>",
      },
      {
        h: "5. Met wie we gegevens delen",
        html: "<p>We werken met zorgvuldig gekozen dienstverleners die je gegevens alleen in onze opdracht verwerken:</p><ul><li><strong>HighLevel (LeadConnector)</strong>: ons klantenbeheersysteem (CRM) en de hosting van de website.</li><li><strong>XMS Messenger en WhatsApp (Meta)</strong>: interne melding van nieuwe aanvragen en opvolging via WhatsApp.</li><li><strong>Supabase</strong>: de database van ons vastgoedsysteem.</li><li><strong>Resend</strong>: het versturen van onze e-mails (favorieten, wekelijkse woningen), met de afleverstatus.</li><li><strong>Anthropic (Claude)</strong>: de digitale assistent in de chat op onze website, die je berichten leest om te antwoorden.</li><li><strong>Cloudflare</strong>: beveiliging (Turnstile) en snelle levering van de website.</li><li>Met je toestemming: <strong>Google</strong> (Tag Manager, Analytics, Ads), <strong>Meta</strong> (Facebook-pixel), <strong>Salespanel</strong> en de <strong>XMS datahub</strong> (zie punt 8).</li><li>Bij een aankoop: de notaris, advocaat, bank of projectontwikkelaar die nodig is voor je dossier, en overheden wanneer de wet dat vereist.</li></ul><p>Sommige van deze diensten zijn gevestigd buiten de Europese Economische Ruimte (onder meer in de Verenigde Staten). Die doorgifte gebeurt alleen met passende waarborgen, zoals het EU-VS Data Privacy Framework of de standaardcontractbepalingen van de Europese Commissie.</p>",
      },
      {
        h: "6. Hoe lang we je gegevens bewaren",
        html: "<p>We bewaren je gegevens zolang nodig is om je vraag te behandelen en je als (mogelijke) klant op te volgen, en ten hoogste <strong>3 jaar na ons laatste contact</strong>, tenzij een langere termijn wettelijk verplicht is (bv. de boekhoudkundige of fiscale bewaarplicht bij een aankoop). Daarna verwijderen of anonimiseren we ze.</p>",
      },
      {
        h: "7. Je rechten",
        html: '<p>Je hebt het recht om je gegevens in te zien, te laten verbeteren of verwijderen, de verwerking te laten beperken, bezwaar te maken, je gegevens over te dragen en je toestemming in te trekken. Stuur daarvoor een e-mail naar <a href="mailto:info@gold-estates.com">info@gold-estates.com</a>; we antwoorden binnen een maand. Ben je niet tevreden, dan kun je een klacht indienen bij de Spaanse toezichthouder (<em>Agencia Española de Protección de Datos</em>, aepd.es) of bij de toezichthouder in je eigen land; in België is dat de <em>Gegevensbeschermingsautoriteit</em> (gegevensbeschermingsautoriteit.be).</p>',
      },
      {
        h: "8. Cookies",
        html: "<p>Cookies en vergelijkbare technieken (opslag in je browser) zijn kleine bestanden die een website op je toestel bewaart. <strong>Noodzakelijke</strong> cookies zijn nodig om de site te laten werken en staan altijd aan. <strong>Statistiek</strong>- en <strong>marketing</strong>cookies laden pas nadat je daarvoor toestemming gaf in de cookiebanner. Je keuze wijzig je altijd via <em>Cookie-instellingen</em> onderaan elke pagina; cookies wissen kan via de instellingen van je browser.</p>",
      },
      {
        h: "9. Wijzigingen",
        html: "<p>We kunnen dit beleid aanpassen, bijvoorbeeld bij nieuwe wetgeving of nieuwe diensten. De datum bovenaan toont wanneer het laatst gewijzigd werd.</p>",
      },
    ],
    cookieHead: ["Naam", "Van", "Doel", "Bewaartermijn", "Soort"],
    cookies: [
      ["ge_lang", "Gold Estates", "Onthoudt de taal die je koos", "1 jaar", "Noodzakelijk"],
      ["ge_consent", "Gold Estates", "Onthoudt je cookiekeuze", "12 maanden", "Noodzakelijk"],
      [
        "ge.favorites.v1",
        "Gold Estates",
        "Je favoriete woningen (alleen in je browser)",
        "Tot je ze wist",
        "Noodzakelijk",
      ],
      [
        "ge.interest.v1",
        "Gold Estates",
        "Welke woningen en zoekopdrachten je bekeek, voor passende voorstellen; meegestuurd met een formulier of na een klik in onze wekelijkse mail",
        "Tot je ze wist",
        "Noodzakelijk",
      ],
      [
        "ge.visitor.v1",
        "Gold Estates",
        "Herkent je wanneer je via onze wekelijkse mail op de site komt, zodat de volgende mail bij je zoektocht past",
        "Tot je ze wist",
        "Noodzakelijk",
      ],
      [
        "ge-first-touch",
        "Gold Estates",
        "Hoe je op de site kwam (bron, campagne); alleen meegestuurd met een formulier",
        "Sessie",
        "Noodzakelijk",
      ],
      [
        "Cloudflare Turnstile",
        "Cloudflare",
        "Beveiliging van de formulieren tegen spam",
        "Sessie",
        "Noodzakelijk",
      ],
      [
        "__vibe_sid",
        "HighLevel",
        "Koppelt een verstuurd formulier aan je bezoek in ons CRM",
        "Sessie",
        "Noodzakelijk",
      ],
      [
        "_ga, _ga_*",
        "Google Analytics (Tag Manager)",
        "Anonieme bezoekstatistieken",
        "2 jaar",
        "Statistieken",
      ],
      ["_gcl_*", "Google Ads", "Resultaat van advertenties meten", "3 maanden", "Marketing"],
      [
        "_fbp, fr",
        "Meta (Facebook, Instagram)",
        "Advertenties tonen en meten",
        "3 maanden",
        "Marketing",
      ],
      ["Salespanel", "Salespanel", "Bezoek- en leadanalyse", "1 jaar", "Marketing"],
      ["XMS datahub", "XMS Marketing", "Bezoek- en leadanalyse", "1 jaar", "Marketing"],
    ],
  },
  en: {
    slug: "privacy",
    title: "Privacy and cookie policy",
    updated: "Updated on 29 November 2026",
    intro:
      "Gold Estates International Investments takes your privacy seriously. Here you can read which data we collect through this website, why, how long we keep it and what your rights are.",
    sections: [
      {
        h: "1. Data controller",
        html: '<p>The controller of your personal data processed through this website is <strong>Costa Blanca Flamenca SL (CIF B-42544759), Calle Valentia 7, 03570 La Vila Joiosa (Alicante), Spain</strong>, trading as Gold Estates International Investments. For purchases in Dubai, E S T E Properties L.L.C (Dubai) works with us and receives the data needed to assist you.</p><p>Privacy contact: <a href="mailto:info@gold-estates.com">info@gold-estates.com</a>. We have not appointed a data protection officer (DPO).</p>',
      },
      {
        h: "2. What data we collect",
        html: "<ul><li><strong>What you fill in</strong> on a form: first name, last name, email, mobile number, your message, your interest (Spain, Dubai) and your favourite homes.</li><li><strong>Data about your enquiry</strong>: the site language, the page you sent the form from, how you reached the site (e.g. via Google or a campaign link) and your country and time zone (derived from your connection and browser). We do not store your IP address; for spam protection we only use an irreversibly encrypted form of it.</li><li><strong>Data through cookies</strong>, only with your consent (see section 8).</li></ul>",
      },
      {
        h: "3. Why we use your data",
        html: '<ul><li>To answer your question, plan a viewing or send you your favourites.</li><li>To follow up and assist you with a purchase in Spain or Dubai, by email, phone or WhatsApp.</li><li>To improve our website and offer (statistics, only with consent).</li><li>To show relevant advertising (marketing, only with consent).</li><li>To protect the website against spam and abuse.</li><li>After you send a form and tick the consent box: weekly property suggestions (on varying days) by email or WhatsApp, with 3 to 6 homes that match what you viewed and searched for on the site. For this we store which homes and searches you viewed (region, type, price, bedrooms). We also keep which consent text you ticked, in which language and when. You can unsubscribe at any time: with one click via the link at the bottom of every mail, or with a message to <a href="mailto:info@gold-estates.com">info@gold-estates.com</a> (also for WhatsApp).</li></ul><p>We never sell your data to third parties.</p>',
      },
      {
        h: "4. Legal basis",
        html: "<p>We process your data on the basis of your <strong>consent</strong> (the box in the form and your choice in the cookie banner), to take <strong>steps at your request before entering into a contract</strong> (e.g. a viewing or quotation), to comply with <strong>legal obligations</strong> (e.g. accounting and anti-money-laundering rules when you buy) and on the basis of our <strong>legitimate interest</strong> in keeping the website secure. You can withdraw your consent at any time.</p>",
      },
      {
        h: "5. Who we share data with",
        html: "<p>We work with carefully selected service providers that process your data only on our instructions:</p><ul><li><strong>HighLevel (LeadConnector)</strong>: our customer management system (CRM) and website hosting.</li><li><strong>XMS Messenger and WhatsApp (Meta)</strong>: internal notification of new enquiries and follow-up via WhatsApp.</li><li><strong>Supabase</strong>: the database of our property system.</li><li><strong>Resend</strong>: sending our emails (favourites, weekly homes), with the delivery status.</li><li><strong>Anthropic (Claude)</strong>: the digital assistant in the chat on our website, which reads your messages in order to answer.</li><li><strong>Cloudflare</strong>: security (Turnstile) and fast delivery of the website.</li><li>With your consent: <strong>Google</strong> (Tag Manager, Analytics, Ads), <strong>Meta</strong> (Facebook pixel), <strong>Salespanel</strong> and the <strong>XMS datahub</strong> (see section 8).</li><li>When you buy: the notary, lawyer, bank or developer needed for your file, and public authorities where the law requires it.</li></ul><p>Some of these providers are located outside the European Economic Area (including the United States). Such transfers only take place with appropriate safeguards, such as the EU-US Data Privacy Framework or the European Commission's standard contractual clauses.</p>",
      },
      {
        h: "6. How long we keep your data",
        html: "<p>We keep your data as long as needed to handle your enquiry and to follow you up as a (prospective) client, and no longer than <strong>3 years after our last contact</strong>, unless a longer period is required by law (e.g. accounting or tax retention when you buy). After that we delete or anonymise it.</p>",
      },
      {
        h: "7. Your rights",
        html: '<p>You have the right to access your data, have it corrected or deleted, restrict its processing, object, receive your data (portability) and withdraw your consent. Email <a href="mailto:info@gold-estates.com">info@gold-estates.com</a>; we reply within one month. If you are not satisfied, you can lodge a complaint with the Spanish supervisory authority (<em>Agencia Española de Protección de Datos</em>, aepd.es) or with the authority in your own country.</p>',
      },
      {
        h: "8. Cookies",
        html: "<p>Cookies and similar techniques (storage in your browser) are small files a website keeps on your device. <strong>Necessary</strong> cookies make the site work and are always on. <strong>Statistics</strong> and <strong>marketing</strong> cookies only load after you have agreed in the cookie banner. You can change your choice at any time via <em>Cookie settings</em> at the bottom of every page, and delete cookies in your browser settings.</p>",
      },
      {
        h: "9. Changes",
        html: "<p>We may update this policy, for example because of new legislation or new services. The date at the top shows when it was last changed.</p>",
      },
    ],
    cookieHead: ["Name", "From", "Purpose", "Retention", "Type"],
    cookies: [
      ["ge_lang", "Gold Estates", "Remembers the language you chose", "1 year", "Necessary"],
      ["ge_consent", "Gold Estates", "Remembers your cookie choice", "12 months", "Necessary"],
      [
        "ge.favorites.v1",
        "Gold Estates",
        "Your favourite homes (only in your browser)",
        "Until you delete them",
        "Necessary",
      ],
      [
        "ge.interest.v1",
        "Gold Estates",
        "Which homes and searches you viewed, for matching suggestions; sent along with a form or after a click in our weekly mail",
        "Until you delete it",
        "Necessary",
      ],
      [
        "ge.visitor.v1",
        "Gold Estates",
        "Recognises you when you come to the site through our weekly mail, so the next mail matches your search",
        "Until you delete it",
        "Necessary",
      ],
      [
        "ge-first-touch",
        "Gold Estates",
        "How you reached the site (source, campaign); only sent with a form",
        "Session",
        "Necessary",
      ],
      [
        "Cloudflare Turnstile",
        "Cloudflare",
        "Protects the forms against spam",
        "Session",
        "Necessary",
      ],
      [
        "__vibe_sid",
        "HighLevel",
        "Links a sent form to your visit in our CRM",
        "Session",
        "Necessary",
      ],
      [
        "_ga, _ga_*",
        "Google Analytics (Tag Manager)",
        "Anonymous visit statistics",
        "2 years",
        "Statistics",
      ],
      ["_gcl_*", "Google Ads", "Measures advertising results", "3 months", "Marketing"],
      [
        "_fbp, fr",
        "Meta (Facebook, Instagram)",
        "Shows and measures advertising",
        "3 months",
        "Marketing",
      ],
      ["Salespanel", "Salespanel", "Visit and lead analysis", "1 year", "Marketing"],
      ["XMS datahub", "XMS Marketing", "Visit and lead analysis", "1 year", "Marketing"],
    ],
  },
  fr: {
    slug: "confidentialite",
    title: "Politique de confidentialité et de cookies",
    updated: "Mise à jour le 29 novembre 2026",
    intro:
      "Gold Estates International Investments accorde une grande importance à votre vie privée. Vous trouverez ici les données que nous collectons via ce site, pourquoi, combien de temps nous les conservons et quels sont vos droits.",
    sections: [
      {
        h: "1. Responsable du traitement",
        html: '<p>Le responsable du traitement de vos données personnelles via ce site est <strong>Costa Blanca Flamenca SL (CIF B-42544759), Calle Valentia 7, 03570 La Vila Joiosa (Alicante), Espagne</strong>, sous le nom commercial Gold Estates International Investments. Pour les achats à Dubaï, E S T E Properties L.L.C (Dubaï) collabore avec nous et reçoit les données nécessaires pour vous accompagner.</p><p>Contact vie privée : <a href="mailto:info@gold-estates.com">info@gold-estates.com</a>. Nous n\'avons pas désigné de délégué à la protection des données (DPO).</p>',
      },
      {
        h: "2. Quelles données nous collectons",
        html: "<ul><li><strong>Ce que vous remplissez</strong> dans un formulaire : prénom, nom, e-mail, numéro de portable, votre message, votre intérêt (Espagne, Dubaï) et vos biens favoris.</li><li><strong>Des données sur votre demande</strong> : la langue du site, la page d'où vous avez envoyé le formulaire, la manière dont vous êtes arrivé sur le site (p. ex. via Google ou un lien de campagne) ainsi que votre pays et votre fuseau horaire (déduits de votre connexion et de votre navigateur). Nous ne conservons pas votre adresse IP ; pour la protection anti-spam, nous n'utilisons qu'une forme chiffrée irréversible.</li><li><strong>Des données via les cookies</strong>, uniquement avec votre accord (voir point 8).</li></ul>",
      },
      {
        h: "3. Pourquoi nous utilisons vos données",
        html: '<ul><li>Répondre à votre question, organiser une visite ou vous envoyer vos favoris.</li><li>Vous suivre et vous accompagner lors d\'un achat en Espagne ou à Dubaï, par e-mail, téléphone ou WhatsApp.</li><li>Améliorer notre site et notre offre (statistiques, uniquement avec accord).</li><li>Afficher des publicités pertinentes (marketing, uniquement avec accord).</li><li>Protéger le site contre le spam et les abus.</li><li>Après l’envoi d’un formulaire et la case de consentement cochée : des propositions de biens hebdomadaires (à des jours variables) par e-mail ou WhatsApp, avec 3 à 6 biens correspondant à ce que vous avez consulté et recherché sur le site. Pour cela, nous conservons les biens et recherches consultés (région, type, prix, chambres). Nous conservons aussi le texte de consentement coché, dans quelle langue et quand. Désinscription possible à tout moment : en un clic via le lien en bas de chaque e-mail, ou par un message à <a href="mailto:info@gold-estates.com">info@gold-estates.com</a> (aussi pour WhatsApp).</li></ul><p>Nous ne vendons jamais vos données à des tiers.</p>',
      },
      {
        h: "4. Base juridique",
        html: "<p>Nous traitons vos données sur la base de votre <strong>consentement</strong> (la case du formulaire et votre choix dans la bannière cookies), pour prendre <strong>des mesures précontractuelles à votre demande</strong> (p. ex. une visite ou une offre), pour respecter nos <strong>obligations légales</strong> (p. ex. comptabilité et lutte contre le blanchiment lors d'un achat) et sur la base de notre <strong>intérêt légitime</strong> à sécuriser le site. Vous pouvez retirer votre consentement à tout moment.</p>",
      },
      {
        h: "5. Avec qui nous partageons vos données",
        html: "<p>Nous travaillons avec des prestataires soigneusement choisis, qui ne traitent vos données que sur nos instructions :</p><ul><li><strong>HighLevel (LeadConnector)</strong> : notre système de gestion clients (CRM) et l'hébergement du site.</li><li><strong>XMS Messenger et WhatsApp (Meta)</strong> : notification interne des nouvelles demandes et suivi via WhatsApp.</li><li><strong>Supabase</strong> : la base de données de notre système immobilier.</li><li><strong>Resend</strong> : l'envoi de nos e-mails (favoris, biens hebdomadaires), avec le statut de livraison.</li><li><strong>Anthropic (Claude)</strong> : l'assistant numérique du chat de notre site, qui lit vos messages pour y répondre.</li><li><strong>Cloudflare</strong> : sécurité (Turnstile) et diffusion rapide du site.</li><li>Avec votre accord : <strong>Google</strong> (Tag Manager, Analytics, Ads), <strong>Meta</strong> (pixel Facebook), <strong>Salespanel</strong> et le <strong>datahub XMS</strong> (voir point 8).</li><li>Lors d'un achat : le notaire, l'avocat, la banque ou le promoteur nécessaires à votre dossier, et les autorités lorsque la loi l'exige.</li></ul><p>Certains de ces prestataires sont établis hors de l'Espace économique européen (notamment aux États-Unis). Ces transferts n'ont lieu qu'avec des garanties appropriées, comme le cadre de protection des données UE-États-Unis ou les clauses contractuelles types de la Commission européenne.</p>",
      },
      {
        h: "6. Durée de conservation",
        html: "<p>Nous conservons vos données le temps nécessaire pour traiter votre demande et vous suivre en tant que client (potentiel), et au maximum <strong>3 ans après notre dernier contact</strong>, sauf si la loi impose un délai plus long (p. ex. conservation comptable ou fiscale lors d'un achat). Ensuite, nous les supprimons ou les anonymisons.</p>",
      },
      {
        h: "7. Vos droits",
        html: "<p>Vous avez le droit d'accéder à vos données, de les faire rectifier ou effacer, d'en limiter le traitement, de vous y opposer, de les recevoir (portabilité) et de retirer votre consentement. Écrivez à <a href=\"mailto:info@gold-estates.com\">info@gold-estates.com</a> ; nous répondons dans un délai d'un mois. Si vous n'êtes pas satisfait, vous pouvez introduire une plainte auprès de l'autorité espagnole (<em>Agencia Española de Protección de Datos</em>, aepd.es) ou de l'autorité de votre pays ; en Belgique, l'<em>Autorité de protection des données</em> (autoriteprotectiondonnees.be).</p>",
      },
      {
        h: "8. Cookies",
        html: "<p>Les cookies et techniques similaires (stockage dans votre navigateur) sont de petits fichiers qu'un site conserve sur votre appareil. Les cookies <strong>nécessaires</strong> font fonctionner le site et sont toujours actifs. Les cookies <strong>statistiques</strong> et <strong>marketing</strong> ne se chargent qu'après votre accord dans la bannière. Vous pouvez modifier votre choix à tout moment via <em>Paramètres des cookies</em> en bas de chaque page, et supprimer les cookies dans les réglages de votre navigateur.</p>",
      },
      {
        h: "9. Modifications",
        html: "<p>Nous pouvons modifier cette politique, par exemple en raison d'une nouvelle législation ou de nouveaux services. La date en haut indique la dernière mise à jour.</p>",
      },
    ],
    cookieHead: ["Nom", "Fournisseur", "Finalité", "Durée", "Type"],
    cookies: [
      ["ge_lang", "Gold Estates", "Mémorise la langue choisie", "1 an", "Nécessaire"],
      ["ge_consent", "Gold Estates", "Mémorise votre choix de cookies", "12 mois", "Nécessaire"],
      [
        "ge.favorites.v1",
        "Gold Estates",
        "Vos biens favoris (uniquement dans votre navigateur)",
        "Jusqu'à suppression",
        "Nécessaire",
      ],
      [
        "ge.interest.v1",
        "Gold Estates",
        "Les biens et recherches consultés, pour des suggestions adaptées ; envoyé avec un formulaire ou après un clic dans notre e-mail hebdomadaire",
        "Jusqu'à suppression",
        "Nécessaire",
      ],
      [
        "ge.visitor.v1",
        "Gold Estates",
        "Vous reconnaît lorsque vous arrivez via notre e-mail hebdomadaire, pour que le prochain e-mail suive votre recherche",
        "Jusqu'à suppression",
        "Nécessaire",
      ],
      [
        "ge-first-touch",
        "Gold Estates",
        "Comment vous êtes arrivé sur le site (source, campagne) ; envoyé seulement avec un formulaire",
        "Session",
        "Nécessaire",
      ],
      [
        "Cloudflare Turnstile",
        "Cloudflare",
        "Protection des formulaires contre le spam",
        "Session",
        "Nécessaire",
      ],
      [
        "__vibe_sid",
        "HighLevel",
        "Relie un formulaire envoyé à votre visite dans notre CRM",
        "Session",
        "Nécessaire",
      ],
      [
        "_ga, _ga_*",
        "Google Analytics (Tag Manager)",
        "Statistiques de visite anonymes",
        "2 ans",
        "Statistiques",
      ],
      ["_gcl_*", "Google Ads", "Mesure des résultats publicitaires", "3 mois", "Marketing"],
      [
        "_fbp, fr",
        "Meta (Facebook, Instagram)",
        "Affiche et mesure les publicités",
        "3 mois",
        "Marketing",
      ],
      ["Salespanel", "Salespanel", "Analyse des visites et des prospects", "1 an", "Marketing"],
      ["XMS datahub", "XMS Marketing", "Analyse des visites et des prospects", "1 an", "Marketing"],
    ],
  },
  es: {
    slug: "privacidad",
    title: "Política de privacidad y cookies",
    updated: "Actualizada el 29 de noviembre de 2026",
    intro:
      "Gold Estates International Investments se toma en serio su privacidad. Aquí puede leer qué datos recogemos a través de este sitio web, por qué, cuánto tiempo los conservamos y cuáles son sus derechos.",
    sections: [
      {
        h: "1. Responsable del tratamiento",
        html: '<p>El responsable del tratamiento de sus datos personales a través de este sitio web es <strong>Costa Blanca Flamenca SL (CIF B-42544759), Calle Valentia 7, 03570 La Vila Joiosa (Alicante), España</strong>, con el nombre comercial Gold Estates International Investments. Para compras en Dubái colabora con nosotros E S T E Properties L.L.C (Dubái), que recibe los datos necesarios para asesorarle.</p><p>Contacto de privacidad: <a href="mailto:info@gold-estates.com">info@gold-estates.com</a>. No hemos designado un delegado de protección de datos (DPO).</p>',
      },
      {
        h: "2. Qué datos recogemos",
        html: "<ul><li><strong>Lo que usted rellena</strong> en un formulario: nombre, apellidos, correo electrónico, número de móvil, su mensaje, su interés (España, Dubái) y sus viviendas favoritas.</li><li><strong>Datos sobre su consulta</strong>: el idioma del sitio, la página desde la que envió el formulario, cómo llegó al sitio (p. ej. a través de Google o de un enlace de campaña) y su país y zona horaria (deducidos de su conexión y su navegador). No guardamos su dirección IP; para la protección antispam solo usamos una forma cifrada irreversible.</li><li><strong>Datos a través de cookies</strong>, solo con su consentimiento (véase el punto 8).</li></ul>",
      },
      {
        h: "3. Para qué usamos sus datos",
        html: '<ul><li>Responder a su consulta, organizar una visita o enviarle sus favoritos.</li><li>Hacer el seguimiento y acompañarle en una compra en España o Dubái, por correo electrónico, teléfono o WhatsApp.</li><li>Mejorar nuestro sitio web y nuestra oferta (estadísticas, solo con consentimiento).</li><li>Mostrar publicidad relevante (marketing, solo con consentimiento).</li><li>Proteger el sitio web contra el spam y el abuso.</li><li>Tras enviar un formulario y marcar la casilla de consentimiento: propuestas semanales de viviendas (en días variables) por correo electrónico o WhatsApp, con 3 a 6 viviendas que encajan con lo que vio y buscó en el sitio. Para ello guardamos qué viviendas y búsquedas consultó (región, tipo, precio, dormitorios). También guardamos qué texto de consentimiento marcó, en qué idioma y cuándo. Puede darse de baja en cualquier momento: con un clic en el enlace al pie de cada correo, o con un mensaje a <a href="mailto:info@gold-estates.com">info@gold-estates.com</a> (también para WhatsApp).</li></ul><p>Nunca vendemos sus datos a terceros.</p>',
      },
      {
        h: "4. Base jurídica",
        html: "<p>Tratamos sus datos sobre la base de su <strong>consentimiento</strong> (la casilla del formulario y su elección en el banner de cookies), para aplicar <strong>medidas precontractuales a petición suya</strong> (p. ej. una visita o una oferta), para cumplir <strong>obligaciones legales</strong> (p. ej. contabilidad y prevención del blanqueo de capitales en una compra) y sobre la base de nuestro <strong>interés legítimo</strong> en proteger el sitio web. Puede retirar su consentimiento en cualquier momento.</p>",
      },
      {
        h: "5. Con quién compartimos sus datos",
        html: "<p>Trabajamos con proveedores cuidadosamente seleccionados que solo tratan sus datos siguiendo nuestras instrucciones:</p><ul><li><strong>HighLevel (LeadConnector)</strong>: nuestro sistema de gestión de clientes (CRM) y el alojamiento del sitio web.</li><li><strong>XMS Messenger y WhatsApp (Meta)</strong>: aviso interno de nuevas consultas y seguimiento por WhatsApp.</li><li><strong>Supabase</strong>: la base de datos de nuestro sistema inmobiliario.</li><li><strong>Resend</strong>: el envío de nuestros correos (favoritos, viviendas semanales), con el estado de entrega.</li><li><strong>Anthropic (Claude)</strong>: el asistente digital del chat de nuestro sitio web, que lee sus mensajes para responder.</li><li><strong>Cloudflare</strong>: seguridad (Turnstile) y entrega rápida del sitio web.</li><li>Con su consentimiento: <strong>Google</strong> (Tag Manager, Analytics, Ads), <strong>Meta</strong> (píxel de Facebook), <strong>Salespanel</strong> y el <strong>datahub de XMS</strong> (véase el punto 8).</li><li>En una compra: el notario, abogado, banco o promotor necesarios para su expediente, y las autoridades cuando la ley lo exija.</li></ul><p>Algunos de estos proveedores están establecidos fuera del Espacio Económico Europeo (entre otros, en Estados Unidos). Estas transferencias solo se realizan con garantías adecuadas, como el Marco de Privacidad de Datos UE-EE. UU. o las cláusulas contractuales tipo de la Comisión Europea.</p>",
      },
      {
        h: "6. Cuánto tiempo conservamos sus datos",
        html: "<p>Conservamos sus datos el tiempo necesario para atender su consulta y hacer el seguimiento como cliente (potencial), y como máximo <strong>3 años desde nuestro último contacto</strong>, salvo que la ley exija un plazo mayor (p. ej. conservación contable o fiscal en una compra). Después los eliminamos o anonimizamos.</p>",
      },
      {
        h: "7. Sus derechos",
        html: '<p>Tiene derecho a acceder a sus datos, rectificarlos o suprimirlos, limitar su tratamiento, oponerse, recibirlos (portabilidad) y retirar su consentimiento. Escriba a <a href="mailto:info@gold-estates.com">info@gold-estates.com</a>; respondemos en el plazo de un mes. Si no está satisfecho, puede presentar una reclamación ante la <em>Agencia Española de Protección de Datos</em> (aepd.es) o ante la autoridad de su país.</p>',
      },
      {
        h: "8. Cookies",
        html: "<p>Las cookies y técnicas similares (almacenamiento en su navegador) son pequeños archivos que un sitio web guarda en su dispositivo. Las cookies <strong>necesarias</strong> hacen funcionar el sitio y están siempre activas. Las cookies de <strong>estadísticas</strong> y <strong>marketing</strong> solo se cargan después de que usted lo acepte en el banner. Puede cambiar su elección en cualquier momento en <em>Configuración de cookies</em>, al pie de cada página, y borrar las cookies en la configuración de su navegador.</p>",
      },
      {
        h: "9. Cambios",
        html: "<p>Podemos modificar esta política, por ejemplo por nueva legislación o nuevos servicios. La fecha de arriba indica la última actualización.</p>",
      },
    ],
    cookieHead: ["Nombre", "Proveedor", "Finalidad", "Duración", "Tipo"],
    cookies: [
      ["ge_lang", "Gold Estates", "Recuerda el idioma elegido", "1 año", "Necesaria"],
      ["ge_consent", "Gold Estates", "Recuerda su elección de cookies", "12 meses", "Necesaria"],
      [
        "ge.favorites.v1",
        "Gold Estates",
        "Sus viviendas favoritas (solo en su navegador)",
        "Hasta que las borre",
        "Necesaria",
      ],
      [
        "ge.interest.v1",
        "Gold Estates",
        "Qué viviendas y búsquedas consultó, para propuestas adecuadas; se envía con un formulario o tras un clic en nuestro correo semanal",
        "Hasta que lo borre",
        "Necesaria",
      ],
      [
        "ge.visitor.v1",
        "Gold Estates",
        "Le reconoce cuando llega al sitio desde nuestro correo semanal, para que el siguiente correo siga su búsqueda",
        "Hasta que lo borre",
        "Necesaria",
      ],
      [
        "ge-first-touch",
        "Gold Estates",
        "Cómo llegó al sitio (fuente, campaña); solo se envía con un formulario",
        "Sesión",
        "Necesaria",
      ],
      [
        "Cloudflare Turnstile",
        "Cloudflare",
        "Protege los formularios contra el spam",
        "Sesión",
        "Necesaria",
      ],
      [
        "__vibe_sid",
        "HighLevel",
        "Vincula un formulario enviado a su visita en nuestro CRM",
        "Sesión",
        "Necesaria",
      ],
      [
        "_ga, _ga_*",
        "Google Analytics (Tag Manager)",
        "Estadísticas de visitas anónimas",
        "2 años",
        "Estadísticas",
      ],
      ["_gcl_*", "Google Ads", "Mide los resultados de los anuncios", "3 meses", "Marketing"],
      ["_fbp, fr", "Meta (Facebook, Instagram)", "Muestra y mide anuncios", "3 meses", "Marketing"],
      ["Salespanel", "Salespanel", "Análisis de visitas y contactos", "1 año", "Marketing"],
      ["XMS datahub", "XMS Marketing", "Análisis de visitas y contactos", "1 año", "Marketing"],
    ],
  },
  de: {
    slug: "datenschutz",
    title: "Datenschutz- und Cookie-Richtlinie",
    updated: "Aktualisiert am 29. November 2026",
    intro:
      "Gold Estates International Investments nimmt Ihre Privatsphäre ernst. Hier lesen Sie, welche Daten wir über diese Website erheben, warum, wie lange wir sie speichern und welche Rechte Sie haben.",
    sections: [
      {
        h: "1. Verantwortlicher",
        html: '<p>Verantwortlich für die Verarbeitung Ihrer personenbezogenen Daten über diese Website ist <strong>Costa Blanca Flamenca SL (CIF B-42544759), Calle Valentia 7, 03570 La Vila Joiosa (Alicante), Spanien</strong>, unter dem Handelsnamen Gold Estates International Investments. Für Käufe in Dubai arbeitet E S T E Properties L.L.C (Dubai) mit uns zusammen und erhält die Daten, die für Ihre Begleitung nötig sind.</p><p>Kontakt zum Datenschutz: <a href="mailto:info@gold-estates.com">info@gold-estates.com</a>. Wir haben keinen Datenschutzbeauftragten (DSB) benannt.</p>',
      },
      {
        h: "2. Welche Daten wir erheben",
        html: "<ul><li><strong>Was Sie ausfüllen</strong> in einem Formular: Vorname, Nachname, E-Mail, Handynummer, Ihre Nachricht, Ihr Interesse (Spanien, Dubai) und Ihre Favoriten.</li><li><strong>Daten zu Ihrer Anfrage</strong>: die Sprache der Website, die Seite, von der Sie das Formular gesendet haben, wie Sie auf die Website kamen (z. B. über Google oder einen Kampagnenlink) sowie Ihr Land und Ihre Zeitzone (abgeleitet aus Ihrer Verbindung und Ihrem Browser). Ihre IP-Adresse speichern wir nicht; für den Spamschutz verwenden wir nur eine unumkehrbar verschlüsselte Form.</li><li><strong>Daten über Cookies</strong>, nur mit Ihrer Einwilligung (siehe Punkt 8).</li></ul>",
      },
      {
        h: "3. Wofür wir Ihre Daten verwenden",
        html: '<ul><li>Ihre Frage beantworten, eine Besichtigung planen oder Ihnen Ihre Favoriten senden.</li><li>Sie als Kunde betreuen und beim Kauf in Spanien oder Dubai begleiten, per E-Mail, Telefon oder WhatsApp.</li><li>Unsere Website und unser Angebot verbessern (Statistik, nur mit Einwilligung).</li><li>Relevante Werbung zeigen (Marketing, nur mit Einwilligung).</li><li>Die Website vor Spam und Missbrauch schützen.</li><li>Nachdem Sie ein Formular gesendet und das Einwilligungsfeld angekreuzt haben: wöchentliche Immobilienvorschläge (an wechselnden Tagen) per E-Mail oder WhatsApp, mit 3 bis 6 Immobilien, die zu dem passen, was Sie auf der Website angesehen und gesucht haben. Dafür speichern wir, welche Immobilien und Suchen Sie angesehen haben (Region, Typ, Preis, Schlafzimmer). Wir speichern auch, welchen Einwilligungstext Sie angekreuzt haben, in welcher Sprache und wann. Abmeldung jederzeit möglich: mit einem Klick über den Link unten in jeder E-Mail oder mit einer Nachricht an <a href="mailto:info@gold-estates.com">info@gold-estates.com</a> (auch für WhatsApp).</li></ul><p>Wir verkaufen Ihre Daten niemals an Dritte.</p>',
      },
      {
        h: "4. Rechtsgrundlage",
        html: "<p>Wir verarbeiten Ihre Daten auf Grundlage Ihrer <strong>Einwilligung</strong> (das Kästchen im Formular und Ihre Wahl im Cookie-Banner), zur <strong>Durchführung vorvertraglicher Maßnahmen auf Ihre Anfrage</strong> (z. B. Besichtigung oder Angebot), zur Erfüllung <strong>rechtlicher Pflichten</strong> (z. B. Buchhaltung und Geldwäschegesetz beim Kauf) und auf Grundlage unseres <strong>berechtigten Interesses</strong> an der Sicherheit der Website. Sie können Ihre Einwilligung jederzeit widerrufen.</p>",
      },
      {
        h: "5. Mit wem wir Daten teilen",
        html: "<p>Wir arbeiten mit sorgfältig ausgewählten Dienstleistern, die Ihre Daten nur in unserem Auftrag verarbeiten:</p><ul><li><strong>HighLevel (LeadConnector)</strong>: unser Kundenverwaltungssystem (CRM) und das Hosting der Website.</li><li><strong>XMS Messenger und WhatsApp (Meta)</strong>: interne Benachrichtigung über neue Anfragen und Betreuung per WhatsApp.</li><li><strong>Supabase</strong>: die Datenbank unseres Immobiliensystems.</li><li><strong>Resend</strong>: der Versand unserer E-Mails (Favoriten, wöchentliche Immobilien), mit dem Zustellstatus.</li><li><strong>Anthropic (Claude)</strong>: der digitale Assistent im Chat unserer Website, der Ihre Nachrichten liest, um zu antworten.</li><li><strong>Cloudflare</strong>: Sicherheit (Turnstile) und schnelle Auslieferung der Website.</li><li>Mit Ihrer Einwilligung: <strong>Google</strong> (Tag Manager, Analytics, Ads), <strong>Meta</strong> (Facebook-Pixel), <strong>Salespanel</strong> und der <strong>XMS-Datahub</strong> (siehe Punkt 8).</li><li>Beim Kauf: Notar, Anwalt, Bank oder Bauträger, die für Ihre Akte nötig sind, sowie Behörden, wenn das Gesetz es verlangt.</li></ul><p>Einige dieser Dienstleister sitzen außerhalb des Europäischen Wirtschaftsraums (u. a. in den USA). Solche Übermittlungen erfolgen nur mit geeigneten Garantien, etwa dem EU-US Data Privacy Framework oder den Standardvertragsklauseln der Europäischen Kommission.</p>",
      },
      {
        h: "6. Speicherdauer",
        html: "<p>Wir speichern Ihre Daten so lange, wie es für die Bearbeitung Ihrer Anfrage und Ihre Betreuung als (möglicher) Kunde nötig ist, höchstens <strong>3 Jahre nach unserem letzten Kontakt</strong>, sofern das Gesetz keine längere Frist vorschreibt (z. B. buchhalterische oder steuerliche Aufbewahrung beim Kauf). Danach löschen oder anonymisieren wir sie.</p>",
      },
      {
        h: "7. Ihre Rechte",
        html: '<p>Sie haben das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung, Widerspruch, Datenübertragbarkeit und Widerruf Ihrer Einwilligung. Schreiben Sie an <a href="mailto:info@gold-estates.com">info@gold-estates.com</a>; wir antworten innerhalb eines Monats. Sind Sie nicht zufrieden, können Sie sich bei der spanischen Aufsichtsbehörde (<em>Agencia Española de Protección de Datos</em>, aepd.es) oder der Behörde in Ihrem Land beschweren.</p>',
      },
      {
        h: "8. Cookies",
        html: "<p>Cookies und ähnliche Techniken (Speicher in Ihrem Browser) sind kleine Dateien, die eine Website auf Ihrem Gerät ablegt. <strong>Notwendige</strong> Cookies sorgen dafür, dass die Website funktioniert, und sind immer aktiv. <strong>Statistik</strong>- und <strong>Marketing</strong>-Cookies werden erst geladen, nachdem Sie im Cookie-Banner zugestimmt haben. Ihre Wahl ändern Sie jederzeit über <em>Cookie-Einstellungen</em> unten auf jeder Seite; Cookies löschen Sie in den Einstellungen Ihres Browsers.</p>",
      },
      {
        h: "9. Änderungen",
        html: "<p>Wir können diese Richtlinie anpassen, etwa wegen neuer Gesetze oder neuer Dienste. Das Datum oben zeigt die letzte Änderung.</p>",
      },
    ],
    cookieHead: ["Name", "Anbieter", "Zweck", "Speicherdauer", "Art"],
    cookies: [
      ["ge_lang", "Gold Estates", "Merkt sich die gewählte Sprache", "1 Jahr", "Notwendig"],
      ["ge_consent", "Gold Estates", "Merkt sich Ihre Cookie-Auswahl", "12 Monate", "Notwendig"],
      [
        "ge.favorites.v1",
        "Gold Estates",
        "Ihre Favoriten (nur in Ihrem Browser)",
        "Bis Sie sie löschen",
        "Notwendig",
      ],
      [
        "ge.interest.v1",
        "Gold Estates",
        "Welche Immobilien und Suchen Sie angesehen haben, für passende Vorschläge; mit einem Formular oder nach einem Klick in unserer wöchentlichen E-Mail übermittelt",
        "Bis Sie es löschen",
        "Notwendig",
      ],
      [
        "ge.visitor.v1",
        "Gold Estates",
        "Erkennt Sie, wenn Sie über unsere wöchentliche E-Mail auf die Website kommen, damit die nächste E-Mail zu Ihrer Suche passt",
        "Bis Sie es löschen",
        "Notwendig",
      ],
      [
        "ge-first-touch",
        "Gold Estates",
        "Wie Sie auf die Website kamen (Quelle, Kampagne); nur mit einem Formular gesendet",
        "Sitzung",
        "Notwendig",
      ],
      [
        "Cloudflare Turnstile",
        "Cloudflare",
        "Schützt die Formulare vor Spam",
        "Sitzung",
        "Notwendig",
      ],
      [
        "__vibe_sid",
        "HighLevel",
        "Verknüpft ein gesendetes Formular mit Ihrem Besuch in unserem CRM",
        "Sitzung",
        "Notwendig",
      ],
      [
        "_ga, _ga_*",
        "Google Analytics (Tag Manager)",
        "Anonyme Besuchsstatistik",
        "2 Jahre",
        "Statistik",
      ],
      ["_gcl_*", "Google Ads", "Misst Werbeerfolge", "3 Monate", "Marketing"],
      [
        "_fbp, fr",
        "Meta (Facebook, Instagram)",
        "Zeigt und misst Werbung",
        "3 Monate",
        "Marketing",
      ],
      ["Salespanel", "Salespanel", "Besuchs- und Lead-Analyse", "1 Jahr", "Marketing"],
      ["XMS datahub", "XMS Marketing", "Besuchs- und Lead-Analyse", "1 Jahr", "Marketing"],
    ],
  },
  pl: {
    slug: "prywatnosc",
    title: "Polityka prywatności i plików cookie",
    updated: "Aktualizacja: 29 listopada 2026",
    intro:
      "Gold Estates International Investments dba o Twoją prywatność. Tutaj przeczytasz, jakie dane zbieramy za pośrednictwem tej strony, w jakim celu, jak długo je przechowujemy i jakie masz prawa.",
    sections: [
      {
        h: "1. Administrator danych",
        html: '<p>Administratorem Twoich danych osobowych przetwarzanych za pośrednictwem tej strony jest <strong>Costa Blanca Flamenca SL (CIF B-42544759), Calle Valentia 7, 03570 La Vila Joiosa (Alicante), Hiszpania</strong>, działająca pod nazwą handlową Gold Estates International Investments. Przy zakupach w Dubaju współpracuje z nami E S T E Properties L.L.C (Dubaj), która otrzymuje dane potrzebne do obsługi.</p><p>Kontakt w sprawach prywatności: <a href="mailto:info@gold-estates.com">info@gold-estates.com</a>. Nie wyznaczyliśmy inspektora ochrony danych (IOD).</p>',
      },
      {
        h: "2. Jakie dane zbieramy",
        html: "<ul><li><strong>Dane, które wpisujesz</strong> w formularzu: imię, nazwisko, e-mail, numer telefonu komórkowego, wiadomość, zainteresowanie (Hiszpania, Dubaj) i ulubione nieruchomości.</li><li><strong>Dane o zapytaniu</strong>: język strony, strona, z której wysłano formularz, sposób, w jaki trafiłeś na stronę (np. przez Google lub link z kampanii), a także kraj i strefa czasowa (ustalone na podstawie połączenia i przeglądarki). Nie przechowujemy adresu IP; do ochrony przed spamem używamy tylko jego nieodwracalnie zaszyfrowanej postaci.</li><li><strong>Dane z plików cookie</strong> — wyłącznie za Twoją zgodą (zob. pkt 8).</li></ul>",
      },
      {
        h: "3. W jakim celu używamy danych",
        html: '<ul><li>Aby odpowiedzieć na pytanie, umówić oglądanie lub wysłać Twoje ulubione.</li><li>Aby wspierać Cię przy zakupie w Hiszpanii lub Dubaju — e-mailem, telefonicznie lub przez WhatsApp.</li><li>Aby ulepszać stronę i ofertę (statystyki, tylko za zgodą).</li><li>Aby wyświetlać trafne reklamy (marketing, tylko za zgodą).</li><li>Aby chronić stronę przed spamem i nadużyciami.</li><li>Po wysłaniu formularza i zaznaczeniu pola zgody: cotygodniowe propozycje nieruchomości (w różne dni) e-mailem lub przez WhatsApp, z 3–6 nieruchomościami pasującymi do tego, co oglądałeś i wyszukiwałeś na stronie. W tym celu zapisujemy oglądane nieruchomości i wyszukiwania (region, typ, cena, sypialnie). Zapisujemy też, jaki tekst zgody zaznaczyłeś, w jakim języku i kiedy. Zrezygnować można w każdej chwili: jednym kliknięciem przez link na dole każdego e-maila lub wiadomością na <a href="mailto:info@gold-estates.com">info@gold-estates.com</a> (także dla WhatsApp).</li></ul><p>Nigdy nie sprzedajemy Twoich danych osobom trzecim.</p>',
      },
      {
        h: "4. Podstawa prawna",
        html: "<p>Przetwarzamy dane na podstawie Twojej <strong>zgody</strong> (pole w formularzu i wybór w banerze cookie), w celu <strong>podjęcia działań przed zawarciem umowy na Twoje żądanie</strong> (np. oglądanie lub oferta), w celu wypełnienia <strong>obowiązków prawnych</strong> (np. księgowość i przepisy o przeciwdziałaniu praniu pieniędzy przy zakupie) oraz na podstawie naszego <strong>prawnie uzasadnionego interesu</strong> w zabezpieczeniu strony. Zgodę możesz wycofać w każdej chwili.</p>",
      },
      {
        h: "5. Komu udostępniamy dane",
        html: "<p>Współpracujemy ze starannie wybranymi dostawcami, którzy przetwarzają dane wyłącznie na nasze polecenie:</p><ul><li><strong>HighLevel (LeadConnector)</strong>: nasz system CRM i hosting strony.</li><li><strong>XMS Messenger i WhatsApp (Meta)</strong>: wewnętrzne powiadomienia o nowych zapytaniach i kontakt przez WhatsApp.</li><li><strong>Supabase</strong>: baza danych naszego systemu nieruchomości.</li><li><strong>Resend</strong>: wysyłka naszych e-maili (ulubione, cotygodniowe nieruchomości) wraz ze statusem doręczenia.</li><li><strong>Anthropic (Claude)</strong>: cyfrowy asystent na czacie naszej strony, który czyta Twoje wiadomości, aby odpowiedzieć.</li><li><strong>Cloudflare</strong>: bezpieczeństwo (Turnstile) i szybkie dostarczanie strony.</li><li>Za Twoją zgodą: <strong>Google</strong> (Tag Manager, Analytics, Ads), <strong>Meta</strong> (piksel Facebooka), <strong>Salespanel</strong> i <strong>datahub XMS</strong> (zob. pkt 8).</li><li>Przy zakupie: notariusz, prawnik, bank lub deweloper potrzebni do sprawy oraz organy publiczne, gdy wymaga tego prawo.</li></ul><p>Niektórzy z tych dostawców mają siedzibę poza Europejskim Obszarem Gospodarczym (m.in. w USA). Takie przekazanie odbywa się wyłącznie z odpowiednimi zabezpieczeniami, np. w ramach EU-US Data Privacy Framework lub standardowych klauzul umownych Komisji Europejskiej.</p>",
      },
      {
        h: "6. Jak długo przechowujemy dane",
        html: "<p>Przechowujemy dane tak długo, jak jest to potrzebne do obsługi zapytania i kontaktu z Tobą jako (potencjalnym) klientem, nie dłużej niż <strong>3 lata od ostatniego kontaktu</strong>, chyba że prawo wymaga dłuższego okresu (np. przechowywanie dokumentów księgowych lub podatkowych przy zakupie). Następnie usuwamy je lub anonimizujemy.</p>",
      },
      {
        h: "7. Twoje prawa",
        html: '<p>Masz prawo dostępu do danych, ich sprostowania lub usunięcia, ograniczenia przetwarzania, sprzeciwu, przenoszenia danych oraz wycofania zgody. Napisz na <a href="mailto:info@gold-estates.com">info@gold-estates.com</a>; odpowiadamy w ciągu miesiąca. Jeśli nie jesteś zadowolony, możesz złożyć skargę do hiszpańskiego organu nadzorczego (<em>Agencia Española de Protección de Datos</em>, aepd.es) lub do organu w swoim kraju; w Polsce jest to Prezes UODO (uodo.gov.pl).</p>',
      },
      {
        h: "8. Pliki cookie",
        html: "<p>Pliki cookie i podobne techniki (pamięć przeglądarki) to małe pliki zapisywane przez stronę na Twoim urządzeniu. <strong>Niezbędne</strong> pliki cookie zapewniają działanie strony i są zawsze włączone. Pliki <strong>statystyczne</strong> i <strong>marketingowe</strong> ładują się dopiero po wyrażeniu zgody w banerze. Swój wybór możesz zmienić w każdej chwili przez <em>Ustawienia plików cookie</em> na dole każdej strony, a pliki cookie usunąć w ustawieniach przeglądarki.</p>",
      },
      {
        h: "9. Zmiany",
        html: "<p>Możemy zmieniać tę politykę, np. w związku z nowymi przepisami lub usługami. Data na górze pokazuje ostatnią zmianę.</p>",
      },
    ],
    cookieHead: ["Nazwa", "Dostawca", "Cel", "Okres", "Rodzaj"],
    cookies: [
      ["ge_lang", "Gold Estates", "Zapamiętuje wybrany język", "1 rok", "Niezbędne"],
      [
        "ge_consent",
        "Gold Estates",
        "Zapamiętuje wybór dotyczący cookie",
        "12 miesięcy",
        "Niezbędne",
      ],
      [
        "ge.favorites.v1",
        "Gold Estates",
        "Twoje ulubione nieruchomości (tylko w przeglądarce)",
        "Do usunięcia",
        "Niezbędne",
      ],
      [
        "ge.interest.v1",
        "Gold Estates",
        "Oglądane nieruchomości i wyszukiwania, do dopasowanych propozycji; wysyłane z formularzem lub po kliknięciu w naszym cotygodniowym e-mailu",
        "Do usunięcia",
        "Niezbędne",
      ],
      [
        "ge.visitor.v1",
        "Gold Estates",
        "Rozpoznaje Cię, gdy wchodzisz na stronę z naszego cotygodniowego e-maila, aby kolejny e-mail pasował do Twoich poszukiwań",
        "Do usunięcia",
        "Niezbędne",
      ],
      [
        "ge-first-touch",
        "Gold Estates",
        "Skąd trafiłeś na stronę (źródło, kampania); wysyłane tylko z formularzem",
        "Sesja",
        "Niezbędne",
      ],
      [
        "Cloudflare Turnstile",
        "Cloudflare",
        "Chroni formularze przed spamem",
        "Sesja",
        "Niezbędne",
      ],
      [
        "__vibe_sid",
        "HighLevel",
        "Łączy wysłany formularz z Twoją wizytą w naszym CRM",
        "Sesja",
        "Niezbędne",
      ],
      [
        "_ga, _ga_*",
        "Google Analytics (Tag Manager)",
        "Anonimowe statystyki odwiedzin",
        "2 lata",
        "Statystyki",
      ],
      ["_gcl_*", "Google Ads", "Mierzy wyniki reklam", "3 miesiące", "Marketing"],
      [
        "_fbp, fr",
        "Meta (Facebook, Instagram)",
        "Wyświetla i mierzy reklamy",
        "3 miesiące",
        "Marketing",
      ],
      ["Salespanel", "Salespanel", "Analiza odwiedzin i kontaktów", "1 rok", "Marketing"],
      ["XMS datahub", "XMS Marketing", "Analiza odwiedzin i kontaktów", "1 rok", "Marketing"],
    ],
  },
};
