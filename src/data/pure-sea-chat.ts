/**
 * The questions that start a conversation on the Pure Sea page: the WhatsApp card that opens by
 * itself, the question under Brigitte's video and what happens after a request. A question is
 * never answered with yes or no: the visitor picks or tells. Every message opens with the name of
 * the penthouse (intro), because that is how our team recognises a Pure Sea lead in WhatsApp.
 */
import type { SocialStyle } from "@/components/pms/campaign-video";
import { contact } from "@/data/gold-estates";
import type { PureSeaLang } from "@/data/pure-sea";

type StyleKey = SocialStyle | "default";

export interface Question {
  q: string;
  /** The button and the sentence that goes into the message. */
  options: { label: string; say: string }[];
}

interface ChatCopy {
  intro: string;
  from: string;
  close: string;
  own: string;
  send: string;
  note: string;
  ask: Record<StyleKey, Question>;
  /** For someone who left the tab and comes back. */
  back: Question;
  tour: {
    title: Record<StyleKey, string>;
    text: string;
    play: string;
    chapters: { at: number; label: string }[];
    ask: Question;
  };
  next: { title: string; steps: string[] };
}

/** WhatsApp chat with the assistant (contact.botWhatsapp), with the message filled in. */
export const chatUrl = (text: string) =>
  `https://wa.me/${contact.botWhatsapp}?text=${encodeURIComponent(text)}`;

const media = (file: string) => `https://files.leadconnectorhq.com/file/${file}`;
export const TOUR_POSTER = media("6b2d147549195ed203c96009/pure-sea-307-lp-brigitte.webp");
/** Brigitte speaks Dutch; the English file carries English subtitles. */
export const TOUR_VIDEO: Record<PureSeaLang, string> = {
  nl: media("6b2d1476666e534257a0988f/pure-sea-307-lp-brigitte-nl.mp4"),
  en: media("6b2d1477aa436869efc8a9a6/pure-sea-307-lp-brigitte-en.mp4"),
};
/** The chapter where the video starts for each ad style (index in tour.chapters). */
export const TOUR_START: Record<StyleKey, number> = {
  default: 0,
  pioneer: 0,
  harmonizer: 1,
  analyst: 2,
  driver: 3,
};

export const PURE_SEA_CHAT: Record<PureSeaLang, ChatCopy> = {
  nl: {
    intro: "Hallo, ik bekijk Pure Sea Penthouse 3.07 in Villajoyosa (€ 2.200.000).",
    from: "Gold Estates op WhatsApp",
    close: "Sluit deze vraag",
    own: "Of vertel het zelf",
    send: "Verstuur via WhatsApp",
    note: "Je antwoord opent in WhatsApp.",
    ask: {
      default: {
        q: "Wat zou jij hier als eerste doen?",
        options: [
          {
            label: "Koffie op het solarium",
            say: "Ik zou hier als eerste koffie drinken op het solarium.",
          },
          { label: "Zwemmen in zee", say: "Ik zou hier als eerste gaan zwemmen in zee." },
          { label: "De sauna uitproberen", say: "Ik zou hier als eerste de sauna uitproberen." },
        ],
      },
      pioneer: {
        q: "Stel, het is je eerste avond in 3.07. Waar vinden we je?",
        options: [
          {
            label: "Op het solarium, onder de sterren",
            say: "Mijn eerste avond zou ik op het solarium zitten, onder de sterren.",
          },
          {
            label: "Op het terras, met zicht op zee",
            say: "Mijn eerste avond zou ik op het terras zitten, met zicht op zee.",
          },
          {
            label: "In de sauna, na een duik in zee",
            say: "Mijn eerste avond zou ik in de sauna zitten, na een duik in zee.",
          },
        ],
      },
      driver: {
        q: "Wat moet dit penthouse voor jou vooral zijn?",
        options: [
          { label: "Een plek voor mezelf", say: "Ik zoek vooral een plek voor mezelf." },
          { label: "Een investering", say: "Ik zoek vooral een investering." },
          {
            label: "Een mix van de twee",
            say: "Ik zoek een mix: zelf genieten en investeren.",
          },
        ],
      },
      harmonizer: {
        q: "Met wie zit jij hier als eerste aan tafel?",
        options: [
          {
            label: "Met mijn partner",
            say: "Ik zou hier als eerste met mijn partner aan tafel zitten.",
          },
          {
            label: "Met kinderen of kleinkinderen",
            say: "Ik zou hier als eerste met kinderen of kleinkinderen aan tafel zitten.",
          },
          { label: "Met vrienden", say: "Ik zou hier als eerste met vrienden aan tafel zitten." },
        ],
      },
      analyst: {
        q: "Wat wil jij als eerste precies weten?",
        options: [
          {
            label: "De plannen en afmetingen",
            say: "Ik wil graag meer weten over de plannen en de afmetingen.",
          },
          {
            label: "Wat er bovenop de prijs komt",
            say: "Ik wil graag weten welke kosten er bovenop de prijs komen.",
          },
          {
            label: "De technieken en afwerking",
            say: "Ik wil graag meer weten over de technieken en de afwerking.",
          },
        ],
      },
    },
    back: {
      q: "Fijn dat je terug bent. Wat wil je zien voor je beslist?",
      options: [
        {
          label: "Het penthouse, ter plaatse",
          say: "Ik wil het penthouse graag ter plaatse zien. Welke momenten zijn er?",
        },
        { label: "De plannen, op papier", say: "Ik wil graag eerst de plannen bekijken." },
        {
          label: "De buurt rond Playa El Torres",
          say: "Ik wil graag meer weten over de buurt rond Playa El Torres.",
        },
      ],
    },
    tour: {
      title: {
        default: "Loop mee met Brigitte",
        pioneer: "Brigitte neemt je mee naar buiten",
        driver: "Met Brigitte meteen naar de master",
        harmonizer: "Brigitte toont waar iedereen slaapt",
        analyst: "Met Brigitte langs elk detail",
      },
      text: "Brigitte is onze regiospecialist voor de Costa Blanca. In één minuut toont ze je 3.07, van terras tot inloopdressing. Kies waar je begint.",
      play: "Speel de video af",
      chapters: [
        { at: 0, label: "Terrassen en uitzicht" },
        { at: 20, label: "Slaapkamers en sauna" },
        { at: 28.9, label: "Hout, keuken en marmer" },
        { at: 43.4, label: "Mastersuite en solarium" },
      ],
      ask: {
        q: "Op welk terras zit jij het eerst?",
        options: [
          {
            label: "Het terras aan zee",
            say: "Ik zou als eerste op het terras aan zee gaan zitten.",
          },
          { label: "Het solarium", say: "Ik zou als eerste op het solarium gaan zitten." },
        ],
      },
    },
    next: {
      title: "Zo gaat het verder",
      steps: [
        "Je dossier opent meteen, met alle plannen.",
        "Een adviseur neemt binnen 1 werkdag contact op.",
        "Jij kiest of en wanneer je komt kijken.",
      ],
    },
  },
  en: {
    intro: "Hello, I am looking at Pure Sea Penthouse 3.07 in Villajoyosa (€2,200,000).",
    from: "Gold Estates on WhatsApp",
    close: "Close this question",
    own: "Or tell us yourself",
    send: "Send on WhatsApp",
    note: "Your answer opens in WhatsApp.",
    ask: {
      default: {
        q: "What would you do here first?",
        options: [
          {
            label: "Coffee on the solarium",
            say: "The first thing I would do here is have coffee on the solarium.",
          },
          {
            label: "Swim in the sea",
            say: "The first thing I would do here is swim in the sea.",
          },
          { label: "Try the sauna", say: "The first thing I would do here is try the sauna." },
        ],
      },
      pioneer: {
        q: "Picture your first evening in 3.07. Where do we find you?",
        options: [
          {
            label: "On the solarium, under the stars",
            say: "I would spend my first evening on the solarium, under the stars.",
          },
          {
            label: "On the terrace, facing the sea",
            say: "I would spend my first evening on the terrace, facing the sea.",
          },
          {
            label: "In the sauna, after a swim",
            say: "I would spend my first evening in the sauna, after a swim in the sea.",
          },
        ],
      },
      driver: {
        q: "What should this penthouse be for you, first of all?",
        options: [
          { label: "A place of my own", say: "I am looking for a place of my own, first of all." },
          { label: "An investment", say: "I am looking for an investment, first of all." },
          {
            label: "A mix of both",
            say: "I am looking for a mix: a place to enjoy and an investment.",
          },
        ],
      },
      harmonizer: {
        q: "Who joins you at the table here first?",
        options: [
          {
            label: "My partner",
            say: "My partner would be the first to join me at the table here.",
          },
          {
            label: "Children or grandchildren",
            say: "My children or grandchildren would be the first to join me at the table here.",
          },
          { label: "Friends", say: "Friends would be the first to join me at the table here." },
        ],
      },
      analyst: {
        q: "What would you like to know exactly, first of all?",
        options: [
          {
            label: "The floor plans and sizes",
            say: "I would like to know more about the floor plans and sizes.",
          },
          {
            label: "What comes on top of the price",
            say: "I would like to know which costs come on top of the price.",
          },
          {
            label: "The systems and finishes",
            say: "I would like to know more about the systems and finishes.",
          },
        ],
      },
    },
    back: {
      q: "Good to have you back. What do you want to see before you decide?",
      options: [
        {
          label: "The penthouse, in person",
          say: "I would like to see the penthouse in person. Which times are available?",
        },
        { label: "The plans, on paper", say: "I would like to look at the floor plans first." },
        {
          label: "The area around Playa El Torres",
          say: "I would like to know more about the area around Playa El Torres.",
        },
      ],
    },
    tour: {
      title: {
        default: "Take the tour with Brigitte",
        pioneer: "Brigitte takes you outside first",
        driver: "Straight to the master suite with Brigitte",
        harmonizer: "Brigitte shows you where everyone sleeps",
        analyst: "Every detail, with Brigitte",
      },
      text: "Brigitte is our Costa Blanca specialist. In one minute she shows you 3.07, from terrace to walk-in wardrobe. She speaks Dutch, with English subtitles. Choose where to start.",
      play: "Play the video",
      chapters: [
        { at: 0, label: "Terraces and view" },
        { at: 20, label: "Bedrooms and sauna" },
        { at: 28.9, label: "Wood, kitchen and marble" },
        { at: 43.4, label: "Master suite and solarium" },
      ],
      ask: {
        q: "Which terrace would you sit on first?",
        options: [
          {
            label: "The sea terrace",
            say: "The first place I would sit is the sea terrace.",
          },
          { label: "The solarium", say: "The first place I would sit is the solarium." },
        ],
      },
    },
    next: {
      title: "What happens next",
      steps: [
        "Your dossier opens straight away, with every floor plan.",
        "An adviser contacts you within 1 working day.",
        "You decide if and when you come and see it.",
      ],
    },
  },
};
