/**
 * What the chat on the Pure Sea page says when Claude does not answer (no key, over the budget,
 * a failure). Facts from the dossier only, chosen on the visitor's words, and the same course as
 * the assistant: first acknowledge and talk, two or three times, and only then the details.
 */
import type { PureSeaLang } from "@/data/pure-sea";
import type { AssistantAnswer } from "@/lib/pure-sea-assistant";

type Text = Record<PureSeaLang, string>;

/** They ask for a viewing or a call themselves: no more questions first. */
const WANTS =
  /afspraak|bezichtig|bezoek|kom(en)? kijken|langskom|ter plaatse|bel me|contact|appointment|viewing|visit|in person|call me/i;

/** The first one that fits answers; the order matters. */
const TOPICS: [RegExp, Text][] = [
  [
    /garage|parke|parking|wagen|auto'?s?\b|\bcars?\b|laadpa|\bev\b/i,
    {
      nl: "Goede vraag, en het antwoord is ruim: een gesloten privégarage voor zes wagens, met berging, twee laadpunten en een poort van 4,2 meter breed.",
      en: "Good question, and the answer is generous: a closed private garage for six cars, with storage, two charging points and a door 4.2 metres wide.",
    },
  ],
  [
    /kosten|belasting|btw|notaris|\bcosts?\b|\btax|\bfees?\b/i,
    {
      nl: "Verstandig dat je daar meteen naar kijkt. De vraagprijs is € 2.200.000, met meubels en inrichting inbegrepen. De aankoopkosten en belastingen komen daar bovenop; een adviseur overloopt ze graag precies met je.",
      en: "Wise to look at that right away. The asking price is €2,200,000, furniture and interior included. Purchase costs and taxes come on top; an adviser will gladly go through them with you exactly.",
    },
  ],
  [
    /prijs|price|how much|hoeveel kost/i,
    {
      nl: "De vraagprijs is € 2.200.000, met meubels en inrichting inbegrepen. De aankoopkosten en belastingen komen daar bovenop.",
      en: "The asking price is €2,200,000, furniture and interior included. Purchase costs and taxes come on top.",
    },
  ],
  [
    /invest|rendement|verhuur|rental|\brent\b|yield/i,
    {
      nl: "Begrijpelijk dat je het ook zo bekijkt. Rendementen beloof ik niet, want die kan niemand vastleggen. Wat er wel staat: een volledig ingerichte duplex van 245 m² op 50 meter van het strand.",
      en: "It makes sense to look at it that way too. I do not promise returns, because nobody can. What is there: a fully furnished duplex of 245 m², 50 metres from the beach.",
    },
  ],
  [
    /kinder|kids|children/i,
    {
      nl: "Mooi, dan komt iedereen hier samen aan tafel. En 's avonds heeft iedereen zijn eigen plek: drie slaapkamers, elk met een eigen badkamer.",
      en: "Lovely, then everyone meets here at the table. And at night everyone has a place of their own: three bedrooms, each with its own bathroom.",
    },
  ],
  [
    /vriend|friends?\b/i,
    {
      nl: "Dat worden lange avonden. De open keuken heeft een marmeren eiland met zitbank, en je gasten slapen elk in een kamer met eigen badkamer.",
      en: "Those will be long evenings. The open kitchen has a marble island with bench seating, and your guests each sleep in a room with its own bathroom.",
    },
  ],
  [
    /partner|vrouw|\bman\b|\bwife\b|husband|samen|together|getwee/i,
    {
      nl: "Mooi, met zijn tweeën. De mastersuite ligt op de bovenste verdieping en schuift open naar jullie eigen solarium.",
      en: "Lovely, just the two of you. The master suite is on the upper level and slides open to your own solarium.",
    },
  ],
  [
    /solarium|sterren|\bstars\b/i,
    {
      nl: "Goede keuze. Het solarium is 80 m² en helemaal van jou, met de Middellandse Zee voor je. Vanuit de mastersuite stap je er zo op.",
      en: "Good choice. The solarium is 80 m² and entirely yours, with the Mediterranean in front of you. You step onto it straight from the master suite.",
    },
  ],
  [
    /sauna/i,
    {
      nl: "Dat begrijp ik. Je hebt hier een eigen sauna voor twee, met infrarood en een Finse kachel, en het strand ligt op 50 meter.",
      en: "I can see why. You have your own sauna for two here, with infrared and a Finnish stove, and the beach is 50 metres away.",
    },
  ],
  [
    /terras|terrace/i,
    {
      nl: "Ik zie het voor me. Het terras van 35 m² loopt langs de volledige gevel aan de zeekant, vlak naast de leefruimte.",
      en: "I can picture it. The 35 m² terrace runs along the entire sea-facing façade, right next to the living area.",
    },
  ],
  [
    /plannen|\bplans?\b|afmeting|oppervlak|vierkante|hoe groot|m²|\bm2\b|\bsizes?\b|how big/i,
    {
      nl: "Je begint bij het juiste. In totaal is het 245 m²: 130 m² wonen, 35 m² terras en 80 m² privésolarium, verdeeld over twee niveaus.",
      en: "You start in the right place. It is 245 m² in total: 130 m² of living area, a 35 m² terrace and an 80 m² private solarium, over two levels.",
    },
  ],
  [
    /afwerk|techn|keuken|domotica|materia|finish|system|kitchen/i,
    {
      nl: "Daar zie je het verschil. Gaggenau in de keuken, kranen van Gessi, natuursteen in de badkamers en domotica voor licht, rolluiken en temperatuur per zone.",
      en: "That is where you see the difference. Gaggenau in the kitchen, Gessi taps, natural stone bathrooms, and home automation for lighting, shutters and temperature per zone.",
    },
  ],
  [
    /slaapkamer|badkamer|bedroom|bathroom/i,
    {
      nl: "Er zijn drie slaapkamers, elk met een eigen badkamer. De mastersuite boven heeft ook een inloopdressing en een vrijstaand bad.",
      en: "There are three bedrooms, each with its own bathroom. The master suite upstairs also has a walk-in wardrobe and a freestanding bath.",
    },
  ],
  [
    /buurt|torres|omgeving|luchthaven|airport|\barea\b|nearby/i,
    {
      nl: "De ligging telt, daar heb je gelijk in. Playa El Torres ligt op 50 meter, de luchthaven Alicante-Elche op 51 km en ons kantoor in Villajoyosa op enkele minuten.",
      en: "Location matters, you are right. Playa El Torres is 50 metres away, Alicante-Elche airport 51 km, and our office in Villajoyosa a few minutes.",
    },
  ],
  [
    /uitzicht|\bview\b/i,
    {
      nl: "Dat snap ik helemaal. Je ziet de zee vanuit de leefruimte, vanaf het terras en vanaf je eigen solarium.",
      en: "I understand completely. You see the sea from the living area, from the terrace and from your own solarium.",
    },
  ],
  [
    /rust|privacy|mezelf|\bquiet|peace|my own/i,
    {
      nl: "Een plek waar niets moet, dat begrijp ik. Je zit op de bovenste verdieping, met een solarium van 80 m² dat enkel van jou is.",
      en: "A place where nothing has to happen, I understand that. You are on the top floor, with an 80 m² solarium that is yours alone.",
    },
  ],
  [
    /zwem|strand|\bzee\b|swim|\bsea\b|beach|koffie|coffee|zwembad|pool/i,
    {
      nl: "Een goed begin van de dag. Playa El Torres ligt op 50 meter, en tussen de pijnbomen is er ook een gedeeld zwembad.",
      en: "A good way to start the day. Playa El Torres is 50 metres away, and there is a shared pool among the pine trees too.",
    },
  ],
];

const NOT_KNOWN: Text = {
  nl: "Dat wil ik je juist vertellen, dus dat laat ik liever een adviseur voor je uitzoeken dan dat ik gok.",
  en: "I want to get that right for you, so I would rather have an adviser find out than guess.",
};
const HEARD: Text = {
  nl: "Dat begrijp ik, en het is goed om te weten.",
  en: "I understand, and that is good to know.",
};

/** One at a time, as long as the visitor has not told it already. */
const QUESTIONS: { told: RegExp; q: Text; choices: Record<PureSeaLang, string[]> }[] = [
  {
    told: /kinder|kids|children|vriend|friend|partner|vrouw|wife|husband|samen|together|mezelf|my own/i,
    q: {
      nl: "Met wie zie jij jezelf hier vooral?",
      en: "Who do you mostly see yourself here with?",
    },
    choices: {
      nl: ["Met mijn partner", "Met kinderen of kleinkinderen", "Met vrienden"],
      en: ["With my partner", "With children or grandchildren", "With friends"],
    },
  },
  {
    told: /rust en|uitzicht|afwerking|quiet and|\bview\b|finishes/i,
    q: { nl: "Wat telt voor jou het zwaarst?", en: "What matters most to you?" },
    choices: {
      nl: ["Rust en privacy", "Het uitzicht op zee", "De afwerking"],
      en: ["Quiet and privacy", "The view of the sea", "The finishes"],
    },
  },
  {
    told: /weekend|vakantie|lange periode|heel het jaar|holiday|long stays|all year/i,
    q: {
      nl: "Hoe zou je hier het liefst tijd doorbrengen?",
      en: "How would you like to spend time here?",
    },
    choices: {
      nl: ["Lange weekends", "Hele vakanties", "Een groot deel van het jaar"],
      en: ["Long weekends", "Whole holidays", "A large part of the year"],
    },
  },
];

const HAND_OVER: Text = {
  nl: "Zo krijg ik een goed beeld van wat je zoekt. Op foto's zie je veel, maar zo'n plek moet je voelen. Een adviseur toont je graag precies wat voor jou telt. Waar mogen we je bereiken?",
  en: "That gives me a good picture of what you are looking for. Photos show a lot, but a place like this you have to feel. An adviser will gladly show you exactly what matters to you. Where can we reach you?",
};
const REACH: Text = {
  nl: "Waar mogen we je bereiken, dan vertelt een adviseur je er alles over?",
  en: "Where can we reach you, so an adviser can tell you all about it?",
};
const VISIT: Text = {
  nl: "Graag. Zo'n plek moet je zelf ervaren. Laat hier even je gegevens achter, daarna kies je meteen je moment.",
  en: "With pleasure. A place like this you have to experience yourself. Leave your details here, and then you pick your time straight away.",
};
const LATER: Text = {
  nl: "Een adviseur heeft je gegevens en gaat er persoonlijk met je op in.",
  en: "An adviser has your details and will go into it with you personally.",
};

/** `said`: everything the visitor wrote so far, the newest last. */
export function scriptedAnswer(lang: PureSeaLang, said: string[], sent: boolean): AssistantAnswer {
  const now = said.at(-1) ?? "";
  const about = TOPICS.find(([re]) => re.test(now))?.[1][lang];
  if (sent) return { reply: about ?? LATER[lang], choices: [], show: "none" };
  if (WANTS.test(now)) return { reply: VISIT[lang], choices: [], show: "contact" };
  const heard = about ?? (now.includes("?") ? NOT_KNOWN : HEARD)[lang];
  const open = (words: string[]) => QUESTIONS.filter((x) => !x.told.test(words.join("\n")));
  // Never the same question twice in a row.
  const before = said.length > 1 ? open(said.slice(0, -1))[0] : undefined;
  const next = said.length < 3 ? open(said).find((x) => x !== before) : undefined;
  if (!next)
    return {
      reply: `${heard} ${said.length > 3 ? REACH[lang] : HAND_OVER[lang]}`,
      choices: [],
      show: "contact",
    };
  return {
    reply: `${heard} ${next.q[lang]}`,
    choices: next.choices[lang],
    show: "none",
  };
}
