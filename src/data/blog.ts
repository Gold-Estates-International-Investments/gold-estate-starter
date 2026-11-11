/**
 * Blog articles ("Insights & news"), imported from gold-estates.com/news on 2026-11-11.
 * Only titles and intros live here (small, used by the overview and the homepage). The full
 * text of each article is in src/content/blog/<id>.json and is loaded on the server.
 * The newest articles exist in every language; older ones only in English.
 */
import { blogPath, type Locale } from "@/i18n";

export type BlogTopic = "invest" | "buying" | "regions" | "living" | "events";

export interface PostText {
  title: string;
  excerpt: string;
}

export interface BlogPost {
  id: number;
  /** ISO date (yyyy-mm-dd). */
  date: string;
  image: string;
  topic: BlogTopic;
  /** Title and intro per language; missing languages fall back (nl-be → nl → en). */
  text: Partial<Record<Locale, PostText>> & { en: PostText };
}

const SITE = "https://gold-estates.com";

/** Newest first. */
export const blogPosts: BlogPost[] = [
  {
    id: 503,
    date: "2024-03-28",
    image: `${SITE}/media/images/news/thumbnails/953f1e85e207193b39362a3bcadbabdd_800x400.jpg`,
    topic: "invest",
    text: {
      en: {
        title: "10 compelling reasons to buy property on the Costa del Sol",
        excerpt:
          "From climate to investment opportunities, these are the best reasons to buy property on Spain's Costa del Sol.",
      },
      nl: {
        title: "10 overtuigende redenen om vastgoed aan de Costa del Sol te kopen",
        excerpt:
          "Van klimaat tot investeringsopportuniteiten, dit zijn de beste redenen om vastgoed aan de Spaanse Costa del Sol te kopen.",
      },
      fr: {
        title: "10 raisons impérieuses d’acheter une propriété sur la Costa del Sol",
        excerpt:
          "Du climat aux opportunités d'investissement, ce sont les meilleures raisons d'acheter une propriété sur la Costa del Sol espagnole.",
      },
      es: {
        title: "10 razones de peso para comprar una propiedad en la Costa del Sol",
        excerpt:
          "Desde el clima hasta las oportunidades de inversión, estas son las mejores razones para comprar una propiedad en la Costa del Sol de España.",
      },
      de: {
        title: "10 überzeugende Gründe, eine Immobilie an der Costa del Sol zu kaufen",
        excerpt:
          "Vom Klima bis hin zu Investitionsmöglichkeiten: Dies sind die besten Gründe, Immobilien an der spanischen Costa del Sol zu kaufen.",
      },
      pl: {
        title: "10 przekonujących powodów, dla których warto kupić nieruchomość na Costa del Sol",
        excerpt:
          "Od klimatu po możliwości inwestycyjne – to najlepsze powody, dla których warto kupić nieruchomość na hiszpańskim wybrzeżu Costa del Sol.",
      },
    },
  },
  {
    id: 502,
    date: "2024-02-22",
    image: `${SITE}/media/images/news/thumbnails/974613b4673777b131d6f6ae0a0f0242_800x400.jpg`,
    topic: "regions",
    text: {
      en: {
        title:
          "Why Marbella is the best European travel destination of 2024: beautiful, sunny and extremely exclusive",
        excerpt:
          "Marbella, pearl on the Costa del Sol, has been named 'best European travel destination of 2024' by European Best Destination.",
      },
      nl: {
        title:
          "Waarom Marbella de beste Europese reisbestemming van 2024 is: mooi, zonnig en razend exclusief",
        excerpt:
          "Marbella, parel aan de Costa del Sol, is door European Best Destination uitgeroepen tot ‘beste Europese reisbestemming van 2024'.",
      },
      fr: {
        title:
          "Pourquoi Marbella est la meilleure destination de voyage européenne de 2024 : belle, ensoleillée et extrêmement exclusive",
        excerpt:
          "Marbella, perle de la Costa del Sol, a été nommée « meilleure destination de voyage européenne de 2024 » par European Best Destination.",
      },
      es: {
        title:
          "Por qué Marbella es el mejor destino turístico europeo de 2024: hermosa, soleada y extremadamente exclusiva",
        excerpt:
          "Marbella, perla de la Costa del Sol, ha sido nombrada 'mejor destino turístico europeo de 2024' por European Best Destination.",
      },
      de: {
        title:
          "Warum Marbella das beste europäische Reiseziel 2024 ist: wunderschön, sonnig und äußerst exklusiv",
        excerpt:
          "Marbella, die Perle an der Costa del Sol, wurde von European Best Destination zum „besten europäischen Reiseziel 2024“ gekürt.",
      },
      pl: {
        title:
          "Dlaczego Marbella jest najlepszym europejskim kierunkiem podróży w 2024 roku: piękna, słoneczna i niezwykle ekskluzywna",
        excerpt:
          "Marbella, perła na wybrzeżu Costa del Sol, została uznana przez European Best Destination za „najlepszy europejski cel podróży w 2024 roku”.",
      },
    },
  },
  {
    id: 501,
    date: "2024-01-02",
    image: `${SITE}/media/images/news/thumbnails/73d3456d70a56b3bdb60db62bfcd91da_800x400.jpg`,
    topic: "invest",
    text: {
      en: {
        title: "Real estate in Spain: trends and forecasts for 2024",
        excerpt:
          "With a sun-drenched climate, extensive beaches and a rich cultural heritage, Spain remains a magnet for international investors with a Mediterranean dream.",
      },
      nl: {
        title: "Vastgoed in Spanje: trends en prognoses voor 2024",
        excerpt:
          "Met een zonovergoten klimaat, uitgestrekte stranden en een rijk cultureel erfgoed blijft Spanje een magneet voor internationale investeerders met een medit",
      },
      fr: {
        title: "Immobilier en Espagne : tendances et prévisions pour 2024",
        excerpt:
          "Avec un climat ensoleillé, de vastes plages et un riche patrimoine culturel, l’Espagne reste un pôle d’attraction pour les investisseurs internationaux au",
      },
      es: {
        title: "Inmobiliaria en España: tendencias y previsiones para 2024",
        excerpt:
          "Con un clima bañado por el sol, extensas playas y un rico patrimonio cultural, España sigue siendo un imán para inversores internacionales con un sueño med",
      },
      de: {
        title: "Immobilien in Spanien: Trends und Prognosen für 2024",
        excerpt:
          "Mit einem sonnenverwöhnten Klima, ausgedehnten Stränden und einem reichen kulturellen Erbe bleibt Spanien ein Anziehungspunkt für internationale Investoren",
      },
      pl: {
        title: "Nieruchomości w Hiszpanii: trendy i prognozy na 2024 rok",
        excerpt:
          "Dzięki słonecznemu klimatowi, rozległym plażom i bogatemu dziedzictwu kulturowemu Hiszpania pozostaje magnesem dla międzynarodowych inwestorów mających śró",
      },
    },
  },
  {
    id: 500,
    date: "2023-12-19",
    image: `${SITE}/media/images/news/thumbnails/1616caf9a4ccd022558b4f6cfbab5491_800x400.jpg`,
    topic: "buying",
    text: {
      en: {
        title: "Your dream home in Spain: a step-by-step guide by Gold Estates",
        excerpt:
          "Do you dream of your own home under the Spanish sun? At Gold Estates you have come to the right place.",
      },
      nl: {
        title: "Uw droomwoning in Spanje: een stap-voor-stapgids door Gold Estates",
        excerpt:
          "U droomt van een eigen woonst onder de Spaanse zon? Bij Gold Estates bent u aan het juiste adres.",
      },
      fr: {
        title: "La maison de vos rêves en Espagne : un guide étape par étape de Gold Estates",
        excerpt:
          "Vous rêvez de votre propre maison sous le soleil espagnol ? Chez Gold Estates, vous êtes au bon endroit.",
      },
      es: {
        title: "La casa de tus sueños en España: una guía paso a paso de Gold Estates",
        excerpt:
          "¿Sueñas con tu propia casa bajo el sol español? En Gold Estates ha venido al lugar correcto.",
      },
      de: {
        title: "Ihr Traumhaus in Spanien: eine Schritt-für-Schritt-Anleitung von Gold Estates",
        excerpt:
          "Träumen Sie von einem eigenen Zuhause unter der spanischen Sonne? Bei Gold Estates sind Sie genau richtig.",
      },
      pl: {
        title: "Twój wymarzony dom w Hiszpanii: przewodnik krok po kroku autorstwa Gold Estates",
        excerpt:
          "Marzysz o własnym domu pod hiszpańskim słońcem? W Gold Estates trafiłeś we właściwe miejsce.",
      },
    },
  },
  {
    id: 499,
    date: "2023-11-17",
    image: `${SITE}/media/images/news/thumbnails/866020224e7578d2c1ab0668cf2cf0f2_800x400.jpg`,
    topic: "regions",
    text: {
      en: {
        title: "The ultimate guide to Torrevieja, an earthly paradise on the Costa Blanca",
        excerpt:
          "Torrevieja, a shining pearl on the Costa Blanca, is located on the sun-drenched southern coasts of Spain.",
      },
      nl: {
        title: "De ultieme gids voor Torrevieja, aards paradijs aan de Costa Blanca",
        excerpt:
          "Aan de zonovergoten zuidkusten van Spanje ligt Torrevieja, glimmende parel aan de Costa Blanca.",
      },
      "nl-be": {
        title: "De ultieme gids voor Torrevieja, aards paradijs aan de Costa Blanca",
        excerpt:
          "Aan de zonovergoten zuidkusten van Spanje ligt Torrevieja, glimmende parel aan de Costa Blanca.",
      },
      fr: {
        title: "Le guide ultime de Torrevieja, un paradis terrestre sur la Costa Blanca",
        excerpt:
          "Torrevieja, une perle scintillante de la Costa Blanca, est située sur les côtes sud ensoleillées de l'Espagne.",
      },
      es: {
        title: "La guía definitiva de Torrevieja, un paraíso terrenal en la Costa Blanca",
        excerpt:
          "Torrevieja, una perla brillante de la Costa Blanca, se encuentra en las soleadas costas del sur de España.",
      },
      de: {
        title:
          "Der ultimative Reiseführer für Torrevieja, ein irdisches Paradies an der Costa Blanca",
        excerpt:
          "Torrevieja, eine leuchtende Perle an der Costa Blanca, liegt an der sonnenverwöhnten Südküste Spaniens.",
      },
      pl: {
        title: "Kompletny przewodnik po Torrevieja, ziemskim raju na Costa Blanca",
        excerpt:
          "Torrevieja, lśniąca perła na wybrzeżu Costa Blanca, położona jest na skąpanym w słońcu południowym wybrzeżu Hiszpanii.",
      },
    },
  },
  {
    id: 52,
    date: "2023-10-13",
    image: `${SITE}/media/images/news/thumbnails/6241ac88593a57645dbecf28cbbbc4e3_800x400.jpg`,
    topic: "regions",
    text: {
      en: {
        title: "The ultimate guide to the Costa Cálida, the 'warm coast' of Murcia",
        excerpt:
          "Along the Spanish region of Murcia, the Costa Cálida stretches 250 kilometers along the Mediterranean Sea, a long stretch of golden sandy beaches.",
      },
      nl: {
        title: "De ultieme gids voor de Costa Cálida, de ‘warme kust’ van Murcia",
        excerpt:
          "Langs in de Spaanse regio Murcia strekt de Costa Cálida zich over 250 kilometer uit langs de Middellandse Zee, een lange strook van gouden zandstranden.",
      },
      fr: {
        title: "Le guide ultime de la Costa Cálida, la « côte chaude » de Murcie",
        excerpt:
          "Le long de la région espagnole de Murcie, la Costa Cálida s'étend sur 250 kilomètres le long de la mer Méditerranée, une longue étendue de plages de sable",
      },
      es: {
        title: "La guía definitiva de la Costa Cálida, la 'costa cálida' de Murcia",
        excerpt:
          "A lo largo de la región española de Murcia, la Costa Cálida se extiende a lo largo de 250 kilómetros a lo largo del mar Mediterráneo, una larga extensión d",
      },
      de: {
        title: "Der ultimative Führer zur Costa Cálida, der „warmen Küste“ Murcias",
        excerpt:
          "Entlang der spanischen Region Murcia erstreckt sich die Costa Cálida 250 Kilometer entlang des Mittelmeers, ein langer Abschnitt mit goldenen Sandstränden.",
      },
      pl: {
        title: "Najlepszy przewodnik po Costa Cálida, „ciepłym wybrzeżu” Murcji",
        excerpt:
          "Wzdłuż hiszpańskiego regionu Murcia, Costa Cálida rozciąga się na długości 250 kilometrów wzdłuż Morza Śródziemnego, tworząc długi odcinek złotych piaszczy",
      },
    },
  },
  {
    id: 26,
    date: "2023-09-07",
    image: `${SITE}/media/images/news/o_1h9pohtln1klaprli0l1hjqi81l.jpg`,
    topic: "regions",
    text: {
      en: {
        title:
          "Hiking in Tenerife: explore this ultimate hiking island of volcanoes, coastlines and laurel forests",
        excerpt:
          "The Canary archipelago is more than a bunch of lazy islands with paradisiacal beaches.",
      },
      nl: {
        title:
          "Wandelen op Tenerife: verken dit ultieme wandeleiland van vulkanen, kustlijnen en laurierbossen",
        excerpt:
          "De Canarische archipel is meer dan een stel luilekkereilanden met paradijselijke stranden.",
      },
    },
  },
  {
    id: 486,
    date: "2022-11-16",
    image: `${SITE}/media/images/news/bananas-2424320_1920-1024x682.jpg`,
    topic: "regions",
    text: {
      en: {
        title: "Tenerife is a paradise for foodies. These dishes are not to be missed.",
        excerpt:
          "Tenerife boasts a unique cuisine. You don't have to look far for the reason; a glance at the map will suffice.",
      },
    },
  },
  {
    id: 482,
    date: "2022-10-17",
    image: `${SITE}/media/images/news/Playa_de_Las_Teresitas_Tenerife-1024x768.jpg`,
    topic: "regions",
    text: {
      en: {
        title: "Life's a beach! These are the most beautiful beaches in Tenerife",
        excerpt:
          "As the largest island in the Canary Islands, Tenerife has 400 kilometers of coastline.",
      },
    },
  },
  {
    id: 330,
    date: "2022-09-22",
    image: `${SITE}/media/images/news/Tabernas-1024x490.jpg`,
    topic: "regions",
    text: {
      en: {
        title: "The wild side of Andalusia: discover the hinterland of the Costa del Sol",
        excerpt:
          "The Costa del Sol is rightly considered one of the most popular places in Europe for anyone who loves sun, sea and a touch of luxury.",
      },
    },
  },
  {
    id: 333,
    date: "2022-08-18",
    image: `${SITE}/media/images/news/svetlana-gumerova-b10CZze4JYw-unsplash-1024x560.jpg`,
    topic: "regions",
    text: {
      en: {
        title: "Welcome to Tenerife, the island of eternal spring",
        excerpt:
          "Aah, Tenerife! Who doesn't love this wonderful part of Europe with the climate of Africa?",
      },
    },
  },
  {
    id: 266,
    date: "2022-06-12",
    image: `${SITE}/media/images/news/villajoyosa-gfbd426c35_1920-1024x483.jpg`,
    topic: "regions",
    text: {
      en: {
        title: "Pure enjoyment in Villajoyosa, hidden pearl on the Costa Blanca",
        excerpt:
          "Half an hour's drive from Alicante, on the Mediterranean coast, you collide with the idyllic fishing village of Villajoyosa.",
      },
    },
  },
  {
    id: 268,
    date: "2022-06-09",
    image: `${SITE}/media/images/news/alicante-g3ad755e51_1920.jpg`,
    topic: "regions",
    text: {
      en: {
        title: "Six of the ten sunniest cities in Europe are in Spain",
        excerpt:
          "We have known it for some time, but now it has been officially confirmed once again: nowhere do sunbathers get their money's worth more than in Spain.",
      },
    },
  },
  {
    id: 270,
    date: "2022-05-19",
    image: `${SITE}/media/images/news/yeray-sanchez-joLupZtjfEM-unsplash-scaled.jpg`,
    topic: "living",
    text: {
      en: {
        title: "The ultimate Spanish bucket list: 25 things you must have done in Spain",
        excerpt:
          "Spain is an endlessly diverse country in terms of landscape, culture and cuisine.",
      },
    },
  },
  {
    id: 272,
    date: "2022-03-21",
    image: `${SITE}/media/images/news/michael-mogensen-5V4tePghO70-unsplash-scaled.jpg`,
    topic: "living",
    text: {
      en: {
        title: "7 ways to welcome spring in Spain",
        excerpt:
          "The days are lengthening, the mercury is shooting up and the flowers are coming into bloom.",
      },
    },
  },
  {
    id: 274,
    date: "2022-02-15",
    image: `${SITE}/media/images/news/Exclusieve-appartementen-met-een-bijzonder-mooi-uitzicht-Estepona7-thumb-11-1024x575.jpg`,
    topic: "invest",
    text: {
      en: {
        title:
          "Bigger, more luxurious and greener: these are the Spanish real estate trends for 2022",
        excerpt:
          "According to real estate analysts and trend watchers, residential properties in Spain will become larger, more luxurious and more energy efficient.",
      },
    },
  },
  {
    id: 277,
    date: "2022-01-11",
    image: `${SITE}/media/images/news/villajoyosa-gfbd426c35_1920-1024x483.jpg`,
    topic: "regions",
    text: {
      en: {
        title: "Welcome to Villajoyosa, the cheerful city on the Costa Blanca",
        excerpt: "Villajoyosa is one of the most picture-perfect places on Spain's Costa Blanca.",
      },
    },
  },
  {
    id: 276,
    date: "2021-12-11",
    image: `${SITE}/media/images/news/pexels-david-mcbee-1546168-1024x576.jpg`,
    topic: "buying",
    text: {
      en: {
        title:
          "Location, location, location: why nothing is more important than determining where you want to live",
        excerpt:
          "A golden rule states that there are three criteria that matter in real estate: location, location and more location.",
      },
    },
  },
  {
    id: 278,
    date: "2021-11-15",
    image: `${SITE}/media/images/news/nrd-D6Tu_L3chLE-unsplash-1024x768.jpg`,
    topic: "living",
    text: {
      en: {
        title: "Spending the winter in Spain saves you a lot of money",
        excerpt:
          "We have already told you that the cost of living in Spain is a lot lower than in Belgium.",
      },
    },
  },
  {
    id: 283,
    date: "2021-10-04",
    image: `${SITE}/media/images/news/la-rioja-herfst.jpg`,
    topic: "living",
    text: {
      en: {
        title: "Autumn in Spain: Autumn colors, stews and... lots of sun",
        excerpt:
          "Summer, winter and spring are also delicious or we would nominate autumn in Spain as the most beautiful season.",
      },
    },
  },
  {
    id: 282,
    date: "2021-09-01",
    image: `${SITE}/media/images/news/1200px-Pico_del_Veleta_Sierra_Nevada.jpg`,
    topic: "regions",
    text: {
      en: {
        title: "More than just beaches: 7 x beautiful nature in Andalusia",
        excerpt:
          "Admittedly, the beaches of the Costa de Sol are fantastic. But once you lift your chinstrap off the ground, there is much more to discover.",
      },
    },
  },
  {
    id: 288,
    date: "2021-07-06",
    image: `${SITE}/media/images/news/pexels-andrea-piacquadio-3785612-scaled-1.jpg`,
    topic: "buying",
    text: {
      en: {
        title:
          "Teleworking from Spain: is it allowed, what are the consequences and how do you get started?",
        excerpt:
          "In times of corona, we were forced to telecommute en masse. Mostly at home, but creatives got to work from their second residence in Spain. Why not?",
      },
    },
  },
  {
    id: 290,
    date: "2021-06-01",
    image: `${SITE}/media/images/news/renovatieplan-scaled-1.jpg`,
    topic: "buying",
    text: {
      en: {
        title: "Buying in Spain: new construction versus resale",
        excerpt:
          "A resale in Spain sometimes seems tempting. Mostly because of price: a used home often costs less than a new build.",
      },
    },
  },
  {
    id: 292,
    date: "2021-05-06",
    image: `${SITE}/media/images/news/investering-scaled-1.jpg`,
    topic: "invest",
    text: {
      en: {
        title: "Why there is no better investment than Spanish real estate",
        excerpt:
          "Even though the income from a savings account does not even earn you the salt on your French fries, we Belgians are all saving like crazy.",
      },
    },
  },
  {
    id: 294,
    date: "2021-04-09",
    image: `${SITE}/media/images/news/Playa_del_Moraig.jpg`,
    topic: "regions",
    text: {
      en: {
        title: "6 times dreaming away: the most beautiful beaches of the Costa Blanca",
        excerpt: "The Costa Blanca, or",
      },
    },
  },
  {
    id: 296,
    date: "2021-03-04",
    image: `${SITE}/media/images/news/vrouwen-op-het-strand-scaled-1.jpg`,
    topic: "buying",
    text: {
      en: {
        title: "Buying a second home in Spain in times of corona?",
        excerpt:
          "For the last year, that damn coronavirus has been turning our lives firmly upside down. There was also a lot of uncertainty for people with Spanish dreams.",
      },
    },
  },
  {
    id: 298,
    date: "2021-02-06",
    image: `${SITE}/media/images/news/huis-vs-appartement-scaled-1.jpg`,
    topic: "buying",
    text: {
      en: {
        title: "Advantages and disadvantages of house versus apartment in Spain",
        excerpt:
          "Before you can secure a spot under the Spanish sun, you need to make some decisions.",
      },
    },
  },
  {
    id: 300,
    date: "2021-01-06",
    image: `${SITE}/media/images/news/tapas-met-vrienden-scaled-1.jpg`,
    topic: "living",
    text: {
      en: {
        title: "10 tips for eating like a local in Spain",
        excerpt:
          "Some people fall with their culo in the butter olive oil. The Spanish, for example.",
      },
    },
  },
  {
    id: 302,
    date: "2020-12-03",
    image: `${SITE}/media/images/news/beste-steden-expats.png`,
    topic: "regions",
    text: {
      en: {
        title: "It's official: nowhere does an expat live better than on the Spanish costas",
        excerpt:
          "An expat lives nowhere better than in Valencia, Alicante or Málaga. Not coincidentally, all of them are cities on the Spanish costas.",
      },
    },
  },
  {
    id: 305,
    date: "2020-11-05",
    image: `${SITE}/media/images/news/spanje-dingen-om-te-ontdekken.jpg`,
    topic: "living",
    text: {
      en: {
        title: "9 times pure Spain to discover in 2021",
        excerpt:
          "Ask a layman about his idea of Spain and he will get no further than a string of clichés. Beautiful beaches, sun, sangria.",
      },
    },
  },
  {
    id: 304,
    date: "2020-10-12",
    image: `${SITE}/media/images/news/koppel-bankkaart-1024x683.jpg`,
    topic: "buying",
    text: {
      en: {
        title: "Opening a Spanish bank account: how to do it?",
        excerpt:
          "Of course, you tell everyone that you live in Spain on love, sun, sea and beach. But admit it, every now and then you need to tap some flaps too.",
      },
    },
  },
  {
    id: 308,
    date: "2020-08-24",
    image: `${SITE}/media/images/news/hittegolf-1024x681.jpg`,
    topic: "living",
    text: {
      en: {
        title: "How to keep your head cool in the Spanish heat",
        excerpt:
          "Spain is the sunniest place in Europe. Especially the south coast is bathed in sunlight, 300 to 320 days a year.",
      },
    },
  },
  {
    id: 310,
    date: "2020-07-27",
    image: `${SITE}/media/images/news/zonneschijn-1024x533.jpg`,
    topic: "regions",
    text: {
      en: {
        title: "In these 6 Spanish places the sun always shines",
        excerpt:
          "Six in ten working Flemings get outside for less than 15 minutes a day in the winter.",
      },
    },
  },
  {
    id: 312,
    date: "2020-06-25",
    image: `${SITE}/media/images/news/betonnen-muur-Belgische-kust-1024x576.jpg`,
    topic: "buying",
    text: {
      en: {
        title: "Buying a second home on the Belgian or Spanish coast: the ultimate comparison",
        excerpt:
          "You want to buy a second residence and one thing is certain: the first three items on your wish list are 'sun', 'sea' and 'beach'.",
      },
    },
  },
  {
    id: 318,
    date: "2020-05-27",
    image: `${SITE}/media/images/news/papierwerk-1024x683.jpg`,
    topic: "buying",
    text: {
      en: {
        title: "The NIE number: what is it, why do you need it and how should you apply for it?",
        excerpt:
          "As a tourist, sitting on your lazy butt on a beach in Spain, you can thankfully do so without papers, stamps or visas, thanks to the European Union.",
      },
    },
  },
  {
    id: 314,
    date: "2020-04-27",
    image: `${SITE}/media/images/news/valkuilen-van-spaans-vastgoed-1024x684.jpg`,
    topic: "buying",
    text: {
      en: {
        title: "Don't fall into these 5 pitfalls when buying Spanish property",
        excerpt:
          "You are in love with Spain, yes. Otherwise, you wouldn't be peeping here on this page.",
      },
    },
  },
  {
    id: 316,
    date: "2020-03-31",
    image: `${SITE}/media/images/news/kosten-Spaans-vastgoed-1024x678.jpg`,
    topic: "invest",
    text: {
      en: {
        title: "Investing in Spanish real estate? Keep in mind these costs",
        excerpt:
          "For years you have been spinning your nickel and finally you are ready to make your dream come true: a house on the Spanish costas.",
      },
    },
  },
  {
    id: 320,
    date: "2020-03-03",
    image: `${SITE}/media/images/news/35518763312_3b4d74d1d3_3k-1024x683.jpg`,
    topic: "regions",
    text: {
      en: {
        title: "The best addresses on the Spanish Costas for homesick Flemings",
        excerpt:
          "Yes, you have good reasons to live in or emigrate to Spain. And just to be clear, the drizzly weather and showers that fall on your neck every so often are",
      },
    },
  },
  {
    id: 322,
    date: "2020-01-21",
    image: `${SITE}/media/images/news/2020-1024x684.jpg`,
    topic: "invest",
    text: {
      en: {
        title: "Why 2020 is the ideal year to buy a second home in Spain",
        excerpt:
          "Some things never go out of style. Think The Beatles, fries with steak and leather jackets. And feel free to add the Spanish south coast to that list.",
      },
    },
  },
  {
    id: 324,
    date: "2019-12-23",
    image: `${SITE}/media/images/news/kerstmis-in-spanje-1024x683.jpg`,
    topic: "living",
    text: {
      en: {
        title: "Feliz Navidad: Christmas, New Year and Epiphany in Spain",
        excerpt:
          "Those who move to the sunny costas, or buy a second home there, sooner or later celebrate Christmas in Spain.",
      },
    },
  },
  {
    id: 326,
    date: "2019-11-29",
    image: `${SITE}/media/images/news/strand-1024x768.jpg`,
    topic: "regions",
    text: {
      en: {
        title: "10 reasons why it's GREAT to live in Orihuela-Costa",
        excerpt:
          "Aah, the Costa Blanca! More than 70 paradisiacal white beaches between Dénia and San Pedro del Pinatar.",
      },
    },
  },
  {
    id: 370,
    date: "2019-11-04",
    image: `${SITE}/media/images/news/menigte-1024x576.jpg`,
    topic: "living",
    text: {
      en: {
        title: "Becoming a Spaniard in 6 Steps: Spanish habits you are guaranteed to adopt",
        excerpt: "Those who move to Spain, or buy a second home there, will change willy-nilly.",
      },
    },
  },
  {
    id: 372,
    date: "2019-09-25",
    image: `${SITE}/media/images/news/familie-kijkt-buiten-tv-1024x683.jpg`,
    topic: "living",
    text: {
      en: {
        title: "Watching Belgian TV in Spain: guide and tips",
        excerpt: "Obviously, you want to know if Simmoneke from Home finally finds happiness.",
      },
    },
  },
  {
    id: 376,
    date: "2019-08-13",
    image: `${SITE}/media/images/news/lage-rente-1024x678.jpg`,
    topic: "invest",
    text: {
      en: {
        title: "8 reasons why investing in Spanish real estate in 2019 is an excellent idea",
        excerpt: "Once, René Froger sang about",
      },
    },
  },
  {
    id: 379,
    date: "2019-07-26",
    image: `${SITE}/media/images/news/29935e5.jpg`,
    topic: "invest",
    text: {
      en: {
        title:
          "Finance your dream home on the Spanish coast with your individual pension commitment",
        excerpt:
          "About enjoying an old age in Spain we have already extensively extolled on these pages.",
      },
    },
  },
  {
    id: 378,
    date: "2019-06-25",
    image: `${SITE}/media/images/news/Spaanse-kust-gezondste-plaats-1200x628-1-1024x536.jpg`,
    topic: "living",
    text: {
      en: {
        title: "Why Spain's southern coast is the healthiest place in the world",
        excerpt:
          "Spain is good for you. Before you accuse us of bias, we are not the only ones saying that.",
      },
    },
  },
  {
    id: 382,
    date: "2019-05-20",
    image: `${SITE}/media/images/news/adventure-beach-blue-386025-1024x683.jpg`,
    topic: "buying",
    text: {
      en: {
        title:
          "Step-by-step plan to import a Belgian car to Spain, including tips and cost estimate",
        excerpt:
          "Complete: cottage, garden,...? Little car! Granted, the bulk of Gold Estates' apartments and homes are within spitting distance of that lovely Mediterranea",
      },
    },
  },
  {
    id: 387,
    date: "2019-04-19",
    image: `${SITE}/media/images/news/thumbnail_Pasen-in-Spanje-1200x628px-1024x536.jpg`,
    topic: "living",
    text: {
      en: {
        title: "Easter in Spain: 10 things you need to know about Semana Santa",
        excerpt: "Gathering twigs of cat willow to make an Easter tree. Painting chicken eggs.",
      },
    },
  },
  {
    id: 390,
    date: "2019-04-13",
    image: `${SITE}/media/images/news/Costa-Blanca-markten.png`,
    topic: "regions",
    text: {
      en: {
        title: "Markets near Torrevieja",
        excerpt:
          "Nothing like visiting a typical Spanish market, Mercadillo in Spanish, while on vacation.",
      },
    },
  },
  {
    id: 394,
    date: "2019-03-19",
    image: `${SITE}/media/images/news/Costa-del-Sol-7-uitstapjes-1200x628-1-1024x536.png`,
    topic: "regions",
    text: {
      en: {
        title: "These 7 trips on the Costa del Sol are must-see experiences",
        excerpt:
          "We know, with 320 sunny days, it is tempting to never leave your beach chair on the Costa del Sol.",
      },
    },
  },
  {
    id: 396,
    date: "2019-02-20",
    image: `${SITE}/media/images/news/Met_pensioen_in_Spanje-1024x536.jpg`,
    topic: "living",
    text: {
      en: {
        title: "Retiring in Spain: all the benefits and concrete tips at a glance",
        excerpt: "Your joints creak every time you head out the door in the morning in winter.",
      },
    },
  },
  {
    id: 400,
    date: "2018-10-22",
    image: `${SITE}/media/images/news/spanje-vs-portugal-300x250.png`,
    topic: "buying",
    text: {
      en: {
        title: "A second residence in Spain or Portugal: the definitive comparative study",
        excerpt:
          "Admittedly, they are in a rather close embrace, there on the Iberian Peninsula. But that does not mean that Spain and Portugal belong to the same pot.",
      },
    },
  },
  {
    id: 403,
    date: "2018-09-26",
    image: `${SITE}/media/images/news/carrying-casual-cheerful-1162964-300x178.jpg`,
    topic: "living",
    text: {
      en: {
        title: "A Belgian community in Spain",
        excerpt:
          "If you plan to move to Spain, you can rest easy. You certainly won't be the only one!",
      },
    },
  },
  {
    id: 405,
    date: "2018-08-28",
    image: `${SITE}/media/images/news/matthew-bennett-425573-unsplash-1024x683.jpg`,
    topic: "living",
    text: {
      en: {
        title: "All the advantages of winter in Spain",
        excerpt:
          "Do you sometimes wonder why Spain is the ideal destination for so many tourists and visitors from all over the world?",
      },
    },
  },
];

/** Hand-picked articles for the homepage, in this order. */
export const featuredPostIds = [503, 501, 500];

export const featuredPosts = featuredPostIds
  .map((id) => blogPosts.find((p) => p.id === id))
  .filter((p): p is BlogPost => Boolean(p));

/** Language actually used for a post: the requested one, else Dutch for Flemish, else English. */
export function postLocale(post: BlogPost, code: Locale): Locale {
  if (post.text[code]) return code;
  if (code === "nl-be" && post.text.nl) return "nl";
  return "en";
}

export const postText = (post: BlogPost, code: Locale): PostText =>
  post.text[postLocale(post, code)] ?? post.text.en;

export const findPost = (id: number) => blogPosts.find((p) => p.id === id);

/** Article URL: /nl/blog/503-10-overtuigende-redenen-om-vastgoed-aan-de-costa-del-sol */
export const postPath = (code: Locale, post: BlogPost) =>
  `${blogPath(code)}/${post.id}-${postSlug(postText(post, code).title)}`;

/** Title as URL words, cut at a whole word (max. ~60 characters). */
function postSlug(title: string) {
  const words = title
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/ł/g, "l")
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  let slug = "";
  for (const w of words) {
    const next = slug ? `${slug}-${w}` : w;
    if (next.length > 60) break;
    slug = next;
  }
  return slug;
}

/** Article id from a URL slug ("503-10-overtuigende-…" → 503). */
export const postIdFromSlug = (slug: string) => {
  const m = slug.match(/^(\d{1,6})(?:-|$)/);
  return m ? Number(m[1]) : undefined;
};
