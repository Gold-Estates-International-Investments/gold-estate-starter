/**
 * Follow-up series after the campaign questionnaire (Bruno, 17 Dec 2026): 6 mails over 20 days
 * per social style, sent in the name of the seller GOAT assigns. The series stops when GOAT has
 * an intake planned (tag intake-gepland in GHL), on a reply or an unsubscribe. Concept: Bruno
 * reviews the layout in PMS → Meta → Opvolgmails before anything is built in GHL.
 *
 * Placeholders: {voornaam}, {verkoper}, {aantal}, {regio}.
 */
import type { SocialStyle } from "@/components/pms/campaign-video";

export type MailCta = { label: string; to: "selectie" | "whatsapp" };

export interface FollowupMail {
  day: number;
  subject: string;
  greeting: string;
  paras: string[];
  list?: { ordered?: boolean; items: string[] };
  after?: string[];
  /** Show the search summary and the best matching homes. */
  homes?: boolean;
  cta: MailCta;
}

const S = (label: string): MailCta => ({ label, to: "selectie" });
const W = (label: string): MailCta => ({ label, to: "whatsapp" });

const COSTS_SOURCE = "De prijzen in je selectie zijn zonder belastingen en aankoopkosten.";

export const FOLLOWUP_MAILS: Record<SocialStyle, FollowupMail[]> = {
  pioneer: [
    {
      day: 0,
      subject: "{voornaam}, jouw {aantal} woningen aan de {regio} staan klaar",
      greeting: "Hoi {voornaam},",
      paras: [
        "Ik ben {verkoper}, jouw vaste adviseur bij Gold Estates | International Investments. Jouw selectie staat klaar: {aantal} nieuwbouwwoningen die passen bij wat je zocht.",
      ],
      homes: true,
      after: [
        "Zie je er eentje die je hart sneller doet slaan? Stuur me een WhatsApp en ik vertel je in 10 minuten alles wat niet in de advertentie staat.",
      ],
      cta: S("Bekijk jouw selectie"),
    },
    {
      day: 2,
      subject: "Van droom naar sleutel in 5 stappen",
      greeting: "Hoi {voornaam},",
      paras: [
        "Een woning aan de {regio} kopen klinkt groot, maar het pad is helder: kiezen, reserveren, notaris, bouw volgen, sleutels. Bij elke stap sta ik naast je, in het Nederlands.",
        "Zin om te ontdekken hoe snel jouw stap kan gaan? Plan een kort gesprek in.",
      ],
      cta: W("Plan een gesprek"),
    },
    {
      day: 5,
      subject: "We bouwen zelf, en dat merk je",
      greeting: "Hoi {voornaam},",
      paras: [
        "We zijn geen gewone makelaar. We bouwden zelf Blue Line Residence, Gran Mirador en Pure Sea in Villajoyosa en zijn nu bezig met Iconic op Tenerife. Ondertussen vonden al meer dan 500 kopers via ons hun woning.",
        "Die ervaring gebruik ik om voor jou de parels eruit te halen.",
      ],
      homes: true,
      cta: S("Bekijk je selectie opnieuw"),
    },
    {
      day: 9,
      subject: "Eerlijk is eerlijk: dit kost het meer dan de prijs",
      greeting: "Hoi {voornaam},",
      paras: [
        `${COSTS_SOURCE} Hoeveel dat voor jou wordt, hangt af van je situatie. Daarvoor brengen we je in contact met een notaris of fiscalist, zodat je vooraf weet waar je staat.`,
        "Geen verrassingen achteraf, daar staan we voor. Afspraak is afspraak.",
      ],
      cta: W("Vraag het me via WhatsApp"),
    },
    {
      day: 14,
      subject: "Kom het zelf voelen",
      greeting: "Hoi {voornaam},",
      paras: [
        "Foto's zijn mooi, maar de zon op je gezicht en het zicht vanaf je terras zeggen meer. Tijdens een bezoek ter plaatse tonen we je de woningen uit jouw selectie en de buurt eromheen.",
        "Zullen we samen een datum zoeken?",
      ],
      homes: true,
      cta: W("Plan je bezoek"),
    },
    {
      day: 20,
      subject: "Zal ik je dossier sluiten, {voornaam}?",
      greeting: "Hoi {voornaam},",
      paras: [
        "Ik hoorde nog niets van je, dus misschien is het nu niet het juiste moment. Helemaal oké.",
        "Wil je dat ik jouw selectie blijf volgen en je verwittig als er iets nieuws bijkomt dat past? Stuur me dan gewoon 'ja'. Anders sluit ik je dossier en laat ik je met rust.",
      ],
      cta: W("Ja, hou me op de hoogte"),
    },
  ],
  harmonizer: [
    {
      day: 0,
      subject: "Je selectie aan de {regio}, rustig te bekijken",
      greeting: "Dag {voornaam},",
      paras: [
        "Fijn dat je de vragenlijst invulde. Ik ben {verkoper} en ik begeleid je bij Gold Estates | International Investments. Op basis van jouw antwoorden passen {aantal} nieuwbouwwoningen bij wat je zoekt.",
      ],
      homes: true,
      after: ["Neem gerust je tijd. Heb je een vraag, hoe klein ook, stuur me dan een berichtje."],
      cta: S("Bekijk je selectie"),
    },
    {
      day: 2,
      subject: "Hoe kopen in Spanje gaat, zonder zorgen",
      greeting: "Dag {voornaam},",
      paras: [
        "Veel mensen vragen me: is dat niet ingewikkeld, kopen in het buitenland? Het gaat in vijf rustige stappen: kiezen, reserveren, notaris, de bouw volgen en de sleutels. Je hebt één vaste adviseur die Nederlands spreekt, van de eerste vraag tot na de sleutels.",
        "Wil je het eens rustig overlopen? Dan bel ik je op een moment dat jou past.",
      ],
      cta: W("Kies een moment"),
    },
    {
      day: 5,
      subject: "Wie er al voor je ging",
      greeting: "Dag {voornaam},",
      paras: [
        "Meer dan 500 kopers vonden via ons hun woning in Spanje, waarvan meer dan 100 in Villajoyosa. We bouwden ook zelf, zoals Blue Line Residence, Gran Mirador en Pure Sea. Op Google geven klanten ons 4,8 op 5 (81 reviews, stand 14 december 2026).",
        "Je staat er dus niet alleen voor.",
      ],
      homes: true,
      cta: S("Bekijk je selectie opnieuw"),
    },
    {
      day: 9,
      subject: "Wat je best vooraf weet",
      greeting: "Dag {voornaam},",
      paras: [
        `Ik vertel liever alles vooraf. ${COSTS_SOURCE} Hoeveel dat voor jou wordt, rekent een notaris of fiscalist samen met je uit. Wij brengen je met hen in contact.`,
        "Zo weet je precies waar je aan begint, zonder verrassingen.",
      ],
      cta: W("Vraag het me gerust"),
    },
    {
      day: 14,
      subject: "Samen gaan kijken?",
      greeting: "Dag {voornaam},",
      paras: [
        "Sommige mensen willen eerst de streek voelen voor ze iets beslissen. Dat begrijp ik heel goed. Tijdens een bezoek ter plaatse tonen we je de woningen uit je selectie, de buurt en de winkels om de hoek, in je eigen tempo.",
        "Zullen we eens kijken wanneer het jou zou passen?",
      ],
      homes: true,
      cta: W("Plan een bezoek"),
    },
    {
      day: 20,
      subject: "Ik laat je met rust, tenzij…",
      greeting: "Dag {voornaam},",
      paras: [
        "Ik wil je niet blijven storen. Misschien is het nu niet het moment, en dat is helemaal oké.",
        "Zal ik je verwittigen als er een nieuwe woning bijkomt die bij je past? Stuur me dan gewoon 'graag'. Anders sluit ik je dossier.",
      ],
      cta: W("Graag, hou me op de hoogte"),
    },
  ],
  driver: [
    {
      day: 0,
      subject: "{aantal} woningen die voldoen aan jouw criteria",
      greeting: "{voornaam},",
      paras: [
        "Jouw shortlist aan de {regio}: {aantal} nieuwbouwwoningen die passen bij jouw gebied, budget en wensen.",
      ],
      homes: true,
      after: [
        "Ik ben {verkoper}, je vaste contact bij Gold Estates | International Investments. Wil je de beste 3 met mij overlopen? 15 minuten volstaat.",
      ],
      cta: S("Bekijk de shortlist"),
    },
    {
      day: 2,
      subject: "Het traject in 5 stappen",
      greeting: "{voornaam},",
      paras: [],
      list: {
        ordered: true,
        items: [
          "Keuze uit je shortlist",
          "Reservatie van de unit",
          "Notaris in Spanje",
          "Bouw volgen met updates",
          "Oplevering en sleutels",
        ],
      },
      after: ["Je hebt één aanspreekpunt van begin tot einde. Antwoord binnen 1 werkdag."],
      cta: W("Start met stap 1"),
    },
    {
      day: 5,
      subject: "Track record",
      greeting: "{voornaam},",
      paras: [],
      list: {
        items: [
          "Meer dan 500 woningen verkocht, waarvan meer dan 100 in Villajoyosa",
          "Zelf gebouwd: Blue Line Residence, Gran Mirador, Pure Sea; nu Iconic op Tenerife",
          "Google: 4,8 op 5, 81 reviews (stand 14 december 2026)",
        ],
      },
      homes: true,
      cta: S("Bekijk je shortlist"),
    },
    {
      day: 9,
      subject: "De totale kost, niet alleen de prijs",
      greeting: "{voornaam},",
      paras: [
        `${COSTS_SOURCE} Je totale kost hangt af van je situatie. Een notaris of fiscalist rekent die vooraf voor je uit; wij leggen het contact.`,
        "Zo beslis je op basis van het volledige plaatje.",
      ],
      cta: W("Vraag het contact aan"),
    },
    {
      day: 14,
      subject: "Bezichtiging plannen",
      greeting: "{voornaam},",
      paras: [
        "Wie snel wil beslissen, gaat ter plaatse kijken. We plannen de woningen van je shortlist efficiënt na elkaar, met de verkoper erbij.",
        "Geef me twee data die je passen.",
      ],
      homes: true,
      cta: W("Plan je bezichtiging"),
    },
    {
      day: 20,
      subject: "Dossier sluiten?",
      greeting: "{voornaam},",
      paras: [
        "Ik kreeg geen reactie meer. Ik sluit je dossier op het einde van deze week, tenzij je laat weten dat je verder wilt.",
      ],
      cta: W("Ik wil verder"),
    },
  ],
  analyst: [
    {
      day: 0,
      subject: "Jouw selectie: {aantal} woningen, met prijzen en plannen",
      greeting: "Goedendag {voornaam},",
      paras: [
        "Op basis van je antwoorden (gebied, type, slaapkamers, budget en wensen) passen {aantal} nieuwbouwwoningen in ons aanbod aan de {regio}. Per woning vind je prijs, oppervlakte, ligging en de plannen waar beschikbaar.",
      ],
      homes: true,
      after: [
        "Ik ben {verkoper} van Gold Estates | International Investments. Heb je vragen over een specifieke woning, dan zoek ik de details voor je op.",
      ],
      cta: S("Bekijk de selectie"),
    },
    {
      day: 2,
      subject: "Het aankoopproces stap voor stap",
      greeting: "Goedendag {voornaam},",
      paras: [],
      list: {
        ordered: true,
        items: [
          "Selectie en vergelijking van de woningen, met plannen en technische fiche",
          "Reservatie van de gekozen unit",
          "Koopcontract en akte bij de Spaanse notaris",
          "Opvolging van de bouw, met updates per fase",
          "Oplevering, controle en sleutels",
        ],
      },
      after: [
        "Voor juridische en fiscale vragen verwijzen we je naar een notaris, advocaat of fiscalist. Wil je een stap uitgebreider bekijken?",
      ],
      cta: W("Plan een gesprek"),
    },
    {
      day: 5,
      subject: "Wie we zijn, in feiten",
      greeting: "Goedendag {voornaam},",
      paras: [],
      list: {
        items: [
          "Eigen projecten: Blue Line Residence (2018-2021), Gran Mirador in Mutxamel (2019-2023), Pure Sea in Villajoyosa (2022-2024); lopend: Iconic op Tenerife",
          "Meer dan 500 woningen verkocht, waarvan meer dan 100 in Villajoyosa",
          "Google-score 4,8 op 5 op basis van 81 reviews (stand 14 december 2026)",
          "Enkel nieuwbouw en off-plan, geen bestaande woningen",
        ],
      },
      homes: true,
      cta: S("Bekijk de selectie"),
    },
    {
      day: 9,
      subject: "Totale aankoopkost: waar je rekening mee houdt",
      greeting: "Goedendag {voornaam},",
      paras: [
        `${COSTS_SOURCE} Welke belastingen en kosten voor jou gelden, hangt af van je situatie en van de woning. Een notaris of fiscalist kan dat vooraf exact berekenen. Op vraag brengen we je met hen in contact.`,
      ],
      cta: W("Vraag een contact aan"),
    },
    {
      day: 14,
      subject: "Ter plaatse vergelijken",
      greeting: "Goedendag {voornaam},",
      paras: [
        "Plannen en foto's geven veel informatie, maar oriëntatie, geluid en afwerking zie je best ter plaatse. We stellen een programma op met de woningen uit je selectie, zodat je ze naast elkaar kunt vergelijken.",
        "Welke periode komt voor jou in aanmerking?",
      ],
      homes: true,
      cta: W("Plan een bezoek"),
    },
    {
      day: 20,
      subject: "Je selectie bewaren of afsluiten?",
      greeting: "Goedendag {voornaam},",
      paras: [
        "Ik heb nog geen reactie ontvangen. Wil je dat ik je selectie bewaar en je verwittig wanneer er een woning bijkomt die aan je criteria voldoet? Laat het me weten. Zonder reactie sluit ik je dossier.",
      ],
      cta: W("Selectie bewaren"),
    },
  ],
};
