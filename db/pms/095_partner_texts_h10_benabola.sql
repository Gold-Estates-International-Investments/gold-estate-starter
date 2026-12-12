-- 095 (data): longer texts for the first two hotel partner pages, in Dutch, English and Spanish
-- (needs 093 and 094). Only facts checked on the hotels' own sites and our own services.
update public.link_prospects set
  page_intro = $t$Een hotel direct aan het strand van Guadalobón, tussen Estepona en Marbella: de uitvalsbasis die we aanraden aan wie met Gold Estates woningen komt bezichtigen in Estepona.$t$,
  page_body = $t$Wie een woning zoekt aan de Costa del Sol, bezichtigt zelden één adres. Meestal worden het twee of drie dagen met nieuwbouw in Estepona, een villa in de heuvels en een appartement richting Marbella. Dan helpt een vaste plek waar je 's avonds tot rust komt en van waar je 's ochtends snel op pad bent. Voor wie met Gold Estates een bezichtigingsreis naar Estepona plant, is dat het H10 Estepona Palace.

## Aan het strand, tussen Estepona en Marbella

Het H10 Estepona Palace ligt aan de Avenida del Carmen, direct aan het strand van Guadalobón, op ongeveer 1,5 km van de jachthaven van Estepona. Langs de strandboulevard wandel je naar de haven en naar het oude centrum met zijn witte straatjes. Via de kustweg ben je op weg naar Marbella, San Pedro de Alcántara en de golfbanen in het binnenland. Het is een ligging die rust geeft en je toch snel overal brengt.

## Het hotel

Het hotel heeft rechtstreekse toegang tot het strand, twee zwembaden waarvan één in de winter verwarmd is, een kinderbad en het Despacio Spa Centre van meer dan 1.000 m². Je eet in het buffetrestaurant Alborán of bij Thalassa aan het zwembad. Voor gezinnen is er de Daisy Club, met activiteiten voor kinderen van 4 tot 12 jaar: handig als ouders een bezichtiging doen en de kinderen liever in het hotel blijven.

## Estepona voor kopers

Estepona trekt veel kopers die de Costa del Sol zoeken in een rustiger tempo dan Marbella: een levendig centrum, een lange strandboulevard en nieuwbouwprojecten met zicht op zee of op de bergen. Op onze pagina over Estepona zie je de actuele cijfers uit ons aanbod: hoeveel woningen er te koop staan, de mediaanprijzen per soort woning en de nieuwste projecten. Onderaan deze pagina vind je alvast een selectie.

## Je bezichtigingsreis met Gold Estates

Gold Estates is een Belgisch, erkend makelaarskantoor met een team in België, Spanje en Dubai. Vooraf bespreek je met een adviseur je wensen en je budget, en maken we een selectie van woningen die echt bij je passen. Staat wat je zoekt niet online, dan zoekt je adviseur ook buiten het online aanbod en krijg je binnen twee werkdagen een shortlist.

Ter plaatse begeleidt een adviseur je bij de bezichtigingen, in het Nederlands of het Engels. Kies je een woning, dan begeleiden we je verder, van de reservering tot de oplevering en de sleutels. Zelf boek je alleen je vlucht en je verblijf. Logeer je in het H10 Estepona Palace, laat het ons weten: dan stemmen we de bezichtigingen af op je verblijf.

## Binnenkort: ons interview in het hotel

Begin januari 2027 plannen we in het hotel een video-interview met het management, voor deze pagina en ons YouTube-kanaal. Daarna vind je hier ook onze eigen beelden van het hotel. Kom je eerder naar Estepona? Laat het ons weten via het formulier onderaan of via de VIP-lijn.$t$,
  page_photos = $j$[{"alt": "H10 Estepona Palace aan het strand van Guadalobón (eigen beeld volgt)"}, {"alt": "Zwembad en tuin van het hotel (eigen beeld volgt, met toestemming van het hotel)"}, {"alt": "Interview met het management tijdens onze opnames in januari 2027 (beeld volgt)"}]$j$::jsonb,
  page_translations = jsonb_build_object(
    'en', jsonb_build_object(
      'title', $t$Recommended stay on the Costa del Sol: H10 Estepona Palace$t$,
      'intro', $t$A hotel right on Guadalobón beach, between Estepona and Marbella: the base we recommend to anyone coming to view homes in Estepona with Gold Estates.$t$,
      'body', $t$Few people looking for a home on the Costa del Sol view just one address. It usually takes two or three days: new builds in Estepona, a villa in the hills, an apartment towards Marbella. That is when a fixed base helps, somewhere to unwind in the evening and set off from quickly in the morning. For anyone planning a viewing trip to Estepona with Gold Estates, that base is the H10 Estepona Palace.

## On the beach, between Estepona and Marbella

The H10 Estepona Palace stands on Avenida del Carmen, right on Guadalobón beach, about 1.5 km from Estepona's marina. You can walk along the beach promenade to the harbour and to the old town with its white streets. The coast road takes you on to Marbella, San Pedro de Alcántara and the golf courses inland. It is a quiet location that still gets you everywhere fast.

## The hotel

The hotel has direct beach access, two pools (one heated in winter), a children's pool and the Despacio Spa Centre of more than 1,000 m². You eat at the Alborán buffet restaurant or at Thalassa by the pool. For families there is the Daisy Club, with activities for children aged 4 to 12: useful when parents go to a viewing and the children would rather stay at the hotel.

## Estepona for buyers

Estepona attracts many buyers who want the Costa del Sol at a calmer pace than Marbella: a lively centre, a long beach promenade and new developments with sea or mountain views. Our page on Estepona shows the current figures from our listings: how many homes are for sale, the median prices per kind of home and the latest developments. You will find a selection at the bottom of this page.

## Your viewing trip with Gold Estates

Gold Estates is a licensed Belgian estate agency with a team in Belgium, Spain and Dubai. Before you travel, you discuss your wishes and budget with an adviser, and we select homes that really suit you. If what you are looking for is not online, your adviser also searches beyond our online listings and sends you a shortlist within two working days.

On location an adviser goes with you to the viewings, in English or Dutch. Once you choose a home, we stay with you from the reservation to completion and the keys. All you book yourself is your flight and your stay. Staying at the H10 Estepona Palace? Let us know and we will plan the viewings around your stay.

## Coming soon: our interview at the hotel

In early January 2027 we plan a video interview with the management at the hotel, for this page and our YouTube channel. After that you will also find our own images of the hotel here. Coming to Estepona sooner? Let us know through the form below or the VIP line.$t$,
      'photos', $j$[{"alt": "H10 Estepona Palace on Guadalobón beach (our own image to follow)"}, {"alt": "The hotel's pool and garden (our own image to follow, with the hotel's permission)"}, {"alt": "Interview with the management during our filming in January 2027 (image to follow)"}]$j$::jsonb),
    'es', jsonb_build_object(
      'title', $t$Alojamiento recomendado en la Costa del Sol: H10 Estepona Palace$t$,
      'intro', $t$Un hotel frente a la playa de Guadalobón, entre Estepona y Marbella: la base que recomendamos a quien viene a ver viviendas en Estepona con Gold Estates.$t$,
      'body', $t$Quien busca vivienda en la Costa del Sol rara vez visita una sola dirección. Suelen ser dos o tres días: obra nueva en Estepona, una villa en las colinas, un apartamento hacia Marbella. Entonces ayuda tener un lugar fijo donde descansar por la noche y desde donde salir rápido por la mañana. Para quien planifica con Gold Estates un viaje de visitas a Estepona, ese lugar es el H10 Estepona Palace.

## En la playa, entre Estepona y Marbella

El H10 Estepona Palace está en la Avenida del Carmen, frente a la playa de Guadalobón, a unos 1,5 km del puerto deportivo de Estepona. Por el paseo marítimo llegas a pie al puerto y al casco antiguo, con sus calles blancas. Por la carretera de la costa sigues hacia Marbella, San Pedro de Alcántara y los campos de golf del interior. Es una ubicación tranquila que te lleva rápido a todas partes.

## El hotel

El hotel tiene acceso directo a la playa, dos piscinas (una climatizada en invierno), una piscina infantil y el Despacio Spa Centre de más de 1.000 m². Comes en el restaurante bufé Alborán o en Thalassa, junto a la piscina. Para familias está el Daisy Club, con actividades para niños de 4 a 12 años: práctico cuando los padres van a una visita y los niños prefieren quedarse en el hotel.

## Estepona para compradores

Estepona atrae a muchos compradores que buscan la Costa del Sol con un ritmo más tranquilo que Marbella: un centro animado, un largo paseo marítimo y promociones de obra nueva con vistas al mar o a la montaña. En nuestra página sobre Estepona ves las cifras actuales de nuestra oferta: cuántas viviendas hay en venta, los precios medianos por tipo de vivienda y las últimas promociones. Al final de esta página encontrarás una selección.

## Tu viaje de visitas con Gold Estates

Gold Estates es una agencia inmobiliaria belga acreditada, con equipo en Bélgica, España y Dubái. Antes de viajar hablas con un asesor sobre tus deseos y tu presupuesto, y seleccionamos viviendas que de verdad encajan contigo. Si lo que buscas no está en la web, tu asesor busca también fuera de nuestra oferta online y te envía una selección en dos días laborables.

Sobre el terreno, un asesor te acompaña en las visitas, en inglés o neerlandés. Cuando eliges una vivienda, seguimos a tu lado desde la reserva hasta la entrega de llaves. Tú solo reservas el vuelo y el alojamiento. ¿Te alojas en el H10 Estepona Palace? Dínoslo y organizamos las visitas en función de tu estancia.

## Próximamente: nuestra entrevista en el hotel

A principios de enero de 2027 tenemos previsto grabar en el hotel una entrevista en vídeo con la dirección, para esta página y nuestro canal de YouTube. Después encontrarás aquí también nuestras propias imágenes del hotel. ¿Vienes antes a Estepona? Escríbenos con el formulario de abajo o llama a la línea VIP.$t$,
      'photos', $j$[{"alt": "H10 Estepona Palace en la playa de Guadalobón (imagen propia próximamente)"}, {"alt": "Piscina y jardín del hotel (imagen propia próximamente, con permiso del hotel)"}, {"alt": "Entrevista con la dirección durante nuestra grabación en enero de 2027 (imagen próximamente)"}]$j$::jsonb)
  ),
  updated_at = now()
where page_slug = 'h10-estepona-palace';

update public.link_prospects set
  page_intro = $t$Een viersterrenhotel in het hart van Puerto Banús, met zicht op de jachthaven: de plek die we aanraden aan wie met Gold Estates in Marbella woningen komt bezichtigen.$t$,
  page_body = $t$Wie in Marbella woningen komt bezichtigen, wil meer zien dan alleen de woning: de jachthaven, de restaurants, het leven rond Puerto Banús en de buurten in de heuvels van Nueva Andalucía. Dan helpt een hotel midden in die omgeving, van waar je elke dag snel op pad bent. Voor onze klanten in Marbella is dat Hotel Benabola.

## Midden in Puerto Banús

Hotel Benabola ligt aan de Calle Benabola, in het hart van Puerto Banús, met zicht op de jachthaven en de Middellandse Zee. De kades, de boetieks en de restaurants liggen op wandelafstand. Achter de haven begint Nueva Andalucía met zijn golfbanen, en via de kustweg ben je snel in het centrum van Marbella, in San Pedro de Alcántara of richting Estepona.

## Het hotel

Je kiest er tussen hotelkamers, suites, penthouses en appartementen met 1 tot 3 slaapkamers: handig als je met familie komt of wat langer blijft om rustig te kunnen kiezen. Het hotel heeft een eigen parking, een minimarkt en massages op aanvraag. Op het dak ligt de Sky Lounge, een terras met cocktails en uitzicht over Puerto Banús en de zee. Voor golfers heeft het hotel golfarrangementen, onder meer op Los Arqueros Golf.

## Marbella voor kopers

Marbella is voor veel kopers de bekendste naam aan de Costa del Sol: van appartementen bij de zee tot villa's in de heuvels, en veel nieuwbouw in de buurten rond Puerto Banús en Nueva Andalucía. Op onze pagina over Marbella zie je de actuele cijfers uit ons aanbod: hoeveel woningen er te koop staan, de mediaanprijzen per soort woning en de nieuwste projecten. Onderaan deze pagina vind je alvast een selectie.

## Bezichtigen met Gold Estates

Gold Estates is een Belgisch, erkend makelaarskantoor met een team in België, Spanje en Dubai. Voor je vertrekt, overloop je met een adviseur wat je zoekt en wat je wilt uitgeven. Op basis daarvan stellen we een programma samen met woningen die passen. Zoek je iets wat niet online staat, dan zoekt je adviseur ook buiten het online aanbod en krijg je binnen twee werkdagen een shortlist.

In Marbella gaat een adviseur met je mee naar de bezichtigingen, in het Nederlands of het Engels. Vind je de juiste woning, dan begeleiden we je van de reservering tot de oplevering en de sleutels. Jij boekt alleen je vlucht en je verblijf. Logeer je in Hotel Benabola, laat het ons weten: dan plannen we de bezichtigingen rond je verblijf.

## Oud en nieuw in Puerto Banús

Rond de jaarwisseling verblijft ons team in Hotel Benabola. We maken er eigen beelden en plannen een interview met het management, voor deze pagina en ons YouTube-kanaal. Kom je in die periode ook naar Marbella? Laat het ons weten via het formulier onderaan of via de VIP-lijn.$t$,
  page_photos = $j$[{"alt": "Hotel Benabola in Puerto Banús (eigen beeld volgt)"}, {"alt": "Uitzicht vanaf de Sky Lounge over de jachthaven (eigen beeld volgt, met toestemming van het hotel)"}, {"alt": "Interview met het management tijdens onze opnames (beeld volgt)"}]$j$::jsonb,
  page_translations = jsonb_build_object(
    'en', jsonb_build_object(
      'title', $t$Recommended stay in Marbella: Hotel Benabola in Puerto Banús$t$,
      'intro', $t$A four-star hotel in the heart of Puerto Banús, overlooking the marina: the place we recommend to anyone coming to view homes in Marbella with Gold Estates.$t$,
      'body', $t$Anyone viewing homes in Marbella wants to see more than the home itself: the marina, the restaurants, life around Puerto Banús and the neighbourhoods in the hills of Nueva Andalucía. A hotel right in the middle of it all, from which you set off quickly every day, makes that easy. For our clients in Marbella, that hotel is Hotel Benabola.

## In the heart of Puerto Banús

Hotel Benabola stands on Calle Benabola, in the heart of Puerto Banús, overlooking the marina and the Mediterranean. The quays, boutiques and restaurants are within walking distance. Behind the harbour Nueva Andalucía begins with its golf courses, and the coast road takes you quickly to central Marbella, San Pedro de Alcántara or towards Estepona.

## The hotel

You choose between hotel rooms, suites, penthouses and apartments with 1 to 3 bedrooms: useful when you come with family or stay a little longer to choose at ease. The hotel has private parking, a minimarket and massages on request. On the roof is the Sky Lounge, a terrace with cocktails and views over Puerto Banús and the sea. For golfers the hotel offers golf packages, including at Los Arqueros Golf.

## Marbella for buyers

For many buyers Marbella is the best-known name on the Costa del Sol: from apartments by the sea to villas in the hills, with many new developments around Puerto Banús and Nueva Andalucía. Our page on Marbella shows the current figures from our listings: how many homes are for sale, the median prices per kind of home and the latest developments. You will find a selection at the bottom of this page.

## Viewing with Gold Estates

Gold Estates is a licensed Belgian estate agency with a team in Belgium, Spain and Dubai. Before you leave, you go through what you are looking for and what you want to spend with an adviser. From that we put together a programme of homes that fit. Looking for something that is not online? Your adviser also searches beyond our online listings and sends you a shortlist within two working days.

In Marbella an adviser comes with you to the viewings, in English or Dutch. Once you find the right home, we guide you from the reservation to completion and the keys. You only book your flight and your stay. Staying at Hotel Benabola? Let us know and we will plan the viewings around your stay.

## New Year in Puerto Banús

Around the turn of the year our team stays at Hotel Benabola. We will take our own images and plan an interview with the management, for this page and our YouTube channel. Coming to Marbella around then too? Let us know through the form below or the VIP line.$t$,
      'photos', $j$[{"alt": "Hotel Benabola in Puerto Banús (our own image to follow)"}, {"alt": "View from the Sky Lounge over the marina (our own image to follow, with the hotel's permission)"}, {"alt": "Interview with the management during our filming (image to follow)"}]$j$::jsonb),
    'es', jsonb_build_object(
      'title', $t$Alojamiento recomendado en Marbella: Hotel Benabola en Puerto Banús$t$,
      'intro', $t$Un hotel de cuatro estrellas en el corazón de Puerto Banús, con vistas al puerto deportivo: el lugar que recomendamos a quien viene a ver viviendas en Marbella con Gold Estates.$t$,
      'body', $t$Quien viene a ver viviendas en Marbella quiere conocer algo más que la vivienda: el puerto deportivo, los restaurantes, la vida en Puerto Banús y los barrios en las colinas de Nueva Andalucía. Ayuda alojarse en un hotel en medio de todo ello, desde donde salir rápido cada día. Para nuestros clientes en Marbella, ese hotel es el Hotel Benabola.

## En el corazón de Puerto Banús

El Hotel Benabola está en la calle Benabola, en el corazón de Puerto Banús, con vistas al puerto deportivo y al Mediterráneo. Los muelles, las boutiques y los restaurantes están a un paseo. Detrás del puerto empieza Nueva Andalucía con sus campos de golf, y por la carretera de la costa llegas pronto al centro de Marbella, a San Pedro de Alcántara o hacia Estepona.

## El hotel

Puedes elegir entre habitaciones, suites, áticos y apartamentos de 1 a 3 dormitorios: práctico si vienes en familia o te quedas algo más para decidir con calma. El hotel tiene parking propio, un minimarket y masajes bajo petición. En la azotea está el Sky Lounge, una terraza con cócteles y vistas sobre Puerto Banús y el mar. Para golfistas, el hotel ofrece paquetes de golf, entre otros en Los Arqueros Golf.

## Marbella para compradores

Para muchos compradores, Marbella es el nombre más conocido de la Costa del Sol: desde apartamentos junto al mar hasta villas en las colinas, con mucha obra nueva en los barrios de Puerto Banús y Nueva Andalucía. En nuestra página sobre Marbella ves las cifras actuales de nuestra oferta: cuántas viviendas hay en venta, los precios medianos por tipo de vivienda y las últimas promociones. Al final de esta página encontrarás una selección.

## Visitas con Gold Estates

Gold Estates es una agencia inmobiliaria belga acreditada, con equipo en Bélgica, España y Dubái. Antes de viajar repasas con un asesor lo que buscas y lo que quieres invertir. Con eso preparamos un programa de viviendas que encajan. ¿Buscas algo que no está en la web? Tu asesor busca también fuera de nuestra oferta online y te envía una selección en dos días laborables.

En Marbella, un asesor te acompaña a las visitas, en inglés o neerlandés. Cuando encuentras la vivienda adecuada, te acompañamos desde la reserva hasta la entrega de llaves. Tú solo reservas el vuelo y el alojamiento. ¿Te alojas en el Hotel Benabola? Dínoslo y organizamos las visitas en función de tu estancia.

## Fin de año en Puerto Banús

Durante el cambio de año nuestro equipo se aloja en el Hotel Benabola. Haremos nuestras propias imágenes y tenemos prevista una entrevista con la dirección, para esta página y nuestro canal de YouTube. ¿Vienes a Marbella en esas fechas? Escríbenos con el formulario de abajo o llama a la línea VIP.$t$,
      'photos', $j$[{"alt": "Hotel Benabola en Puerto Banús (imagen propia próximamente)"}, {"alt": "Vistas desde el Sky Lounge sobre el puerto deportivo (imagen propia próximamente, con permiso del hotel)"}, {"alt": "Entrevista con la dirección durante nuestra grabación (imagen próximamente)"}]$j$::jsonb)
  ),
  updated_at = now()
where page_slug = 'hotel-benabola-marbella';
