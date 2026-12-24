/**
 * The questions that start a conversation on the Pure Sea page: the chat that opens by
 * itself, the question under Brigitte's video and what happens after a request. A question is
 * never answered with yes or no: the visitor picks or tells. Who goes on to WhatsApp opens with
 * the name of the penthouse (intro): that is how our team recognises a Pure Sea lead there.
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
  close: string;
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
  /** The conversation on the page with the digital assistant. */
  talk: {
    label: string;
    who: string;
    role: string;
    placeholder: string;
    send: string;
    thinking: string;
    note: string;
    privacy: string;
    whatsapp: string;
    failed: string;
    full: string;
    dossier: string;
    contact: string;
    contactNote: string;
    first: string;
    last: string;
    submit: string;
    /** The visitor's preference for an appointment; an adviser or the WhatsApp assistant books. */
    plan: {
      title: string;
      kind: string;
      kinds: { video: string; visit: string };
      day: string;
      part: string;
      parts: { morning: string; afternoon: string; evening: string };
      note: string;
      next: string;
      book: string;
      say: (wish: string, first: string) => string;
    };
    thanks: (first: string) => string;
    thanksPlan: (first: string, wish: string) => string;
    notSent: string;
  };
}

/** WhatsApp chat with the assistant (contact.botWhatsapp), with the message filled in. */
export const chatUrl = (text: string) =>
  `https://wa.me/${contact.botWhatsapp}?text=${encodeURIComponent(text)}`;

export interface TalkStart {
  /** The question the visitor answered, and the answer. Without them the chat simply opens. */
  q?: string;
  say?: string;
  source: string;
}
export const TALK_EVENT = "pz-talk";
/** Opens the chat (pure-sea-talk.tsx) from anywhere on the page. */
export const openTalk = (start: TalkStart) =>
  window.dispatchEvent(new CustomEvent<TalkStart>(TALK_EVENT, { detail: start }));

const media = (file: string) => `https://files.leadconnectorhq.com/file/${file}`;
export const TOUR_POSTER = media("6b2d147549195ed203c96009/pure-sea-307-lp-brigitte.webp");
/** Brigitte speaks Dutch; the English file carries English subtitles. */
export const TOUR_VIDEO: Record<PureSeaLang, string> = {
  nl: media("6b2d1acc64d9377c053d2ff4/pure-sea-307-lp-brigitte-nl-v2.mp4"),
  en: media("6b2d1acd64d9377c053d3064/pure-sea-307-lp-brigitte-en-v2.mp4"),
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
    close: "Sluit de chat",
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
    talk: {
      label: "Stel je vraag",
      who: "Gold Estates",
      role: "Digitale assistent",
      placeholder: "Typ je vraag of antwoord",
      send: "Verstuur",
      thinking: "De assistent typt",
      note: "Je chat met een digitale assistent. Die kan zich vergissen; een adviseur bevestigt alles.",
      privacy: "Privacy",
      whatsapp: "Liever via WhatsApp",
      failed:
        "Ik kan nu even niet antwoorden. Laat je gegevens achter, dan antwoordt een adviseur je persoonlijk.",
      full: "We hebben al veel besproken. Een adviseur neemt het graag persoonlijk van me over. Waar mag die je bereiken?",
      dossier: "Open het dossier",
      contact: "Waar mogen we je bereiken?",
      contactNote: "Een adviseur leest dit gesprek en neemt binnen 1 werkdag contact op.",
      first: "Voornaam",
      last: "Naam",
      submit: "Neem contact met me op",
      plan: {
        title: "Wat past jou het best?",
        kind: "Soort afspraak",
        kinds: { video: "Videogesprek", visit: "Bezichtiging ter plaatse" },
        day: "Voorkeursdag",
        part: "Moment",
        parts: { morning: "Voormiddag", afternoon: "Namiddag", evening: "Avond" },
        note: "Dit is je voorkeur. Een adviseur bevestigt het juiste uur.",
        next: "Verder",
        book: "Leg meteen een uur vast via WhatsApp",
        say: (wish, first) => `Ik wil graag een afspraak: ${wish}. Mijn naam is ${first}.`,
      },
      thanks: (first) =>
        `Dank je, ${first}. Een adviseur leest ons gesprek en neemt binnen 1 werkdag contact met je op. Wat wil je intussen nog weten?`,
      thanksPlan: (first, wish) =>
        `Dank je, ${first}. Je voorkeur: ${wish}. Een adviseur neemt binnen 1 werkdag contact op en bevestigt het uur. Wil je het nu al vastleggen, dan kan dat via WhatsApp.`,
      notSent: "Dat is niet aangekomen. Probeer het nog eens.",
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
    close: "Close the chat",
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
    talk: {
      label: "Ask your question",
      who: "Gold Estates",
      role: "Digital assistant",
      placeholder: "Type your question or answer",
      send: "Send",
      thinking: "The assistant is typing",
      note: "You are chatting with a digital assistant. It can make mistakes; an adviser confirms everything.",
      privacy: "Privacy",
      whatsapp: "Prefer WhatsApp",
      failed:
        "I cannot answer right now. Leave your details and an adviser will reply to you personally.",
      full: "We have covered a lot. An adviser will gladly take over from me in person. Where can they reach you?",
      dossier: "Open the dossier",
      contact: "Where can we reach you?",
      contactNote: "An adviser reads this conversation and contacts you within 1 working day.",
      first: "First name",
      last: "Last name",
      submit: "Contact me",
      plan: {
        title: "What suits you best?",
        kind: "Type of appointment",
        kinds: { video: "Video call", visit: "Viewing in person" },
        day: "Preferred day",
        part: "Time of day",
        parts: { morning: "Morning", afternoon: "Afternoon", evening: "Evening" },
        note: "This is your preference. An adviser confirms the exact time.",
        next: "Continue",
        book: "Set a time now on WhatsApp",
        say: (wish, first) => `I would like an appointment: ${wish}. My name is ${first}.`,
      },
      thanks: (first) =>
        `Thank you, ${first}. An adviser will read our conversation and contact you within 1 working day. What else would you like to know in the meantime?`,
      thanksPlan: (first, wish) =>
        `Thank you, ${first}. Your preference: ${wish}. An adviser contacts you within 1 working day and confirms the time. If you would rather set it now, you can do so on WhatsApp.`,
      notSent: "That did not arrive. Please try again.",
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
