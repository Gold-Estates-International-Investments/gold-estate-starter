-- 056: Pure Sea penthouse 3.07 (GE_PEN_ALICA_I7383) as on its landing page
-- (ontdek.gold-estates.com/pure-sea) and in the dossier: facts, 9 photos from the landing page
-- (the earlier photos stay, hidden), featured on the homepage, new texts in 7 languages
-- (locked: the automatic rewrite never replaces them). A function gives the property page its
-- video (properties.video_url, PMS field "Video-URL"). Safe to run more than once.

update public.properties
set price = 2200000,
    bedrooms = 3,
    bathrooms = 3,
    built_m2 = 130,
    terrace_m2 = 35,
    solarium_m2 = 80,
    featured = true,
    published = true,
    sold = false,
    reserved = false,
    archived_at = null
where reference = 'GE_PEN_ALICA_I7383';

-- Photos: the landing page's photos of the finished home first, the three impressions last.
-- The earlier photos (copies of the old site's) stay, hidden and after them: PMS can show them again.
update public.property_images
set hidden = true, position = position + 100
where property_id = (select id from public.properties where reference = 'GE_PEN_ALICA_I7383')
  and source_url not like 'https://ontdek.gold-estates.com/%'
  and position < 100;
delete from public.property_images
where property_id = (select id from public.properties where reference = 'GE_PEN_ALICA_I7383')
  and source_url like 'https://ontdek.gold-estates.com/%';

insert into public.property_images (property_id, position, source_url, alt_i18n)
select p.id, i.pos, 'https://ontdek.gold-estates.com/pure-sea/' || i.file, i.alt
from public.properties p
cross join (values
  (0, 'terras-zeezicht-2000.webp', '{"nl-be":"Terras met zicht op de Middellandse Zee","nl":"Terras met zicht op de Middellandse Zee","en":"Terrace overlooking the Mediterranean","fr":"Terrasse face à la Méditerranée","es":"Terraza con vistas al Mediterráneo","de":"Terrasse mit Blick aufs Mittelmeer","pl":"Taras z widokiem na Morze Śródziemne"}'::jsonb),
  (1, 'woonkamer-zeezicht-1200.webp', '{"nl-be":"Woonkamer met zeezicht","nl":"Woonkamer met zeezicht","en":"Living room with sea view","fr":"Salon avec vue sur la mer","es":"Salón con vistas al mar","de":"Wohnzimmer mit Meerblick","pl":"Salon z widokiem na morze"}'::jsonb),
  (2, 'eethoek-keukeneiland-1200.webp', '{"nl-be":"Marmeren keukeneiland met zitbank","nl":"Marmeren keukeneiland met zitbank","en":"Marble kitchen island with bench","fr":"Îlot de cuisine en marbre avec banquette","es":"Isla de cocina de mármol con banco","de":"Kochinsel aus Marmor mit Sitzbank","pl":"Marmurowa wyspa kuchenna z ławą"}'::jsonb),
  (3, 'gang-marmeren-trap-1200.webp', '{"nl-be":"Marmeren trap","nl":"Marmeren trap","en":"Marble staircase","fr":"Escalier en marbre","es":"Escalera de mármol","de":"Marmortreppe","pl":"Marmurowe schody"}'::jsonb),
  (4, 'houten-maatwerk-1200.webp', '{"nl-be":"Houten maatwerk","nl":"Houten maatwerk","en":"Bespoke woodwork","fr":"Menuiserie sur mesure","es":"Carpintería a medida","de":"Holzarbeiten nach Maß","pl":"Drewniana zabudowa na wymiar"}'::jsonb),
  (5, 'badkamer-1200.webp', '{"nl-be":"Badkamer in natuursteen","nl":"Badkamer in natuursteen","en":"Natural stone bathroom","fr":"Salle de bains en pierre naturelle","es":"Baño de piedra natural","de":"Bad aus Naturstein","pl":"Łazienka z kamienia naturalnego"}'::jsonb),
  (6, 'woonkamer-eetkamer-1600.webp', '{"nl-be":"Woon- en eetkamer (visualisatie)","nl":"Woon- en eetkamer (visualisatie)","en":"Living and dining room (impression)","fr":"Séjour et salle à manger (visualisation)","es":"Salón comedor (recreación)","de":"Wohn- und Essbereich (Visualisierung)","pl":"Salon z jadalnią (wizualizacja)"}'::jsonb),
  (7, 'mastersuite-1600.webp', '{"nl-be":"Mastersuite (visualisatie)","nl":"Mastersuite (visualisatie)","en":"Master suite (impression)","fr":"Suite parentale (visualisation)","es":"Suite principal (recreación)","de":"Mastersuite (Visualisierung)","pl":"Główna sypialnia (wizualizacja)"}'::jsonb),
  (8, 'slaapkamer-1600.webp', '{"nl-be":"Slaapkamer met eigen badkamer (visualisatie)","nl":"Slaapkamer met eigen badkamer (visualisatie)","en":"Bedroom with en-suite (impression)","fr":"Chambre avec salle de bains (visualisation)","es":"Dormitorio con baño (recreación)","de":"Schlafzimmer mit Bad (Visualisierung)","pl":"Sypialnia z łazienką (wizualizacja)"}'::jsonb)
) as i(pos, file, alt)
where p.reference = 'GE_PEN_ALICA_I7383';

-- Texts in every language: only facts from the landing page and the dossier.
with t (locale, title, seo_title, seo_description, description) as (
  values
  ('nl-be',
   $t$Pure Sea Penthouse 3.07: de mooiste penthouse van de Costa Blanca$t$,
   $t$Pure Sea Penthouse 3.07 aan Playa El Torres, Villajoyosa | Gold Estates$t$,
   $t$Duplexpenthouse op 50 m van Playa El Torres: 245 m², 3 slaapkamers met eigen badkamer, terras van 35 m², solarium van 80 m², sauna en privégarage voor 6 wagens.$t$,
   $t$<p>Wij noemen Pure Sea Penthouse 3.07 zonder aarzelen de mooiste penthouse van de Costa Blanca. De duplex ligt op de hoogste verdieping van Pure Sea, op 50 meter van Playa El Torres in Villajoyosa, en kreeg een interieur dat volledig op maat werd ontworpen: marmer en natuursteen, eik en houten maatwerk, en een afwerking tot in het kleinste detail.</p>
<h3>Wonen op twee niveaus</h3>
<p>Op het benedenniveau komt u binnen in een inkomhal met gastentoilet en een sauna voor twee personen (infrarood en Finse kachel). De open keuken met marmeren eiland en zitbank, met een aparte berging, loopt over in de eet- en zithoek langs de glazen gevel. Twee gastenkamers hebben elk een eigen badkamer, en het terras loopt over de volledige zeegevel. Boven ligt de mastersuite achter een schuifdeur, met een badkamer met vrijstaand bad en dubbele lavabo, een inloopdressing en een eigen solarium.</p>
<ul>
<li>245 m² in totaal, waarvan 130 m² woonruimte</li>
<li>Terras van 35 m² en solarium van 80 m², met zicht op de Middellandse Zee</li>
<li>3 slaapkamers, elk met eigen badkamer, plus gastentoilet en sauna</li>
<li>Keuken met Gaggenau-toestellen, kranen van Gessi in Metalgun, verlichting van DARK</li>
<li>Domotica voor verlichting, rolluiken, temperatuur per zone en scènes, met twee touchscreens van 10 duim, app en video-intercom</li>
<li>Sony OLED-tv van 65 duim in het plafond, Dolby Atmos-thuisbioscoop, Bluesound multiroom en Bowers en Wilkins-luidsprekers buiten</li>
<li>Airco per kamer met warmtepomp, schuiframen met dubbel veiligheidsglas, elektrische rolluiken en glazen balustrades</li>
</ul>
<h3>Een garage zonder gelijke</h3>
<p>Aan het einde van de ondergrondse parking ligt een eigen garage met 6 parkeerplaatsen, 2 laadpunten, een poort van 4,2 meter hoog en ruimte voor motoren, fietsen en berging.</p>
<h3>De ligging</h3>
<p>Het strand ligt op 50 meter, Terra Natura op 10 km en de luchthaven van Alicante-Elche op 51 km, met rechtstreekse vluchten naar België en Nederland. Plan een bezoek en ontdek de penthouse zelf.</p>$t$),
  ('nl',
   $t$Pure Sea Penthouse 3.07: het mooiste penthouse van de Costa Blanca$t$,
   $t$Pure Sea Penthouse 3.07 aan Playa El Torres, Villajoyosa | Gold Estates$t$,
   $t$Duplexpenthouse op 50 m van Playa El Torres: 245 m², 3 slaapkamers met eigen badkamer, terras van 35 m², solarium van 80 m², sauna en privégarage voor 6 auto’s.$t$,
   $t$<p>Wij noemen Pure Sea Penthouse 3.07 zonder aarzelen het mooiste penthouse van de Costa Blanca. De duplex ligt op de hoogste verdieping van Pure Sea, op 50 meter van Playa El Torres in Villajoyosa, en kreeg een interieur dat volledig op maat is ontworpen: marmer en natuursteen, eiken en houten maatwerk, en een afwerking tot in het kleinste detail.</p>
<h3>Wonen op twee niveaus</h3>
<p>Op de benedenverdieping komt u binnen in een hal met gastentoilet en een sauna voor twee personen (infrarood en Finse kachel). De open keuken met marmeren eiland en zitbank, met een aparte bijkeuken, loopt over in de eet- en zithoek langs de glazen gevel. Twee gastenkamers hebben elk een eigen badkamer, en het terras loopt over de volledige zeegevel. Boven ligt de mastersuite achter een schuifdeur, met een badkamer met vrijstaand bad en dubbele wastafel, een inloopkast en een eigen solarium.</p>
<ul>
<li>245 m² in totaal, waarvan 130 m² woonruimte</li>
<li>Terras van 35 m² en solarium van 80 m², met uitzicht op de Middellandse Zee</li>
<li>3 slaapkamers, elk met eigen badkamer, plus gastentoilet en sauna</li>
<li>Keuken met Gaggenau-apparatuur, kranen van Gessi in Metalgun, verlichting van DARK</li>
<li>Domotica voor verlichting, rolluiken, temperatuur per zone en scènes, met twee touchscreens van 10 inch, app en video-intercom</li>
<li>Sony OLED-tv van 65 inch in het plafond, Dolby Atmos-thuisbioscoop, Bluesound multiroom en Bowers en Wilkins-speakers buiten</li>
<li>Airco per kamer met warmtepomp, schuifpuien met dubbel veiligheidsglas, elektrische rolluiken en glazen balustrades</li>
</ul>
<h3>Een garage zonder weerga</h3>
<p>Aan het einde van de ondergrondse parkeergarage ligt een eigen garage met 6 parkeerplaatsen, 2 laadpunten, een deur van 4,2 meter hoog en ruimte voor motoren, fietsen en opslag.</p>
<h3>De ligging</h3>
<p>Het strand ligt op 50 meter, Terra Natura op 10 km en de luchthaven van Alicante-Elche op 51 km, met rechtstreekse vluchten naar Nederland en België. Plan een bezichtiging en ontdek het penthouse zelf.</p>$t$),
  ('en',
   $t$Pure Sea Penthouse 3.07: the finest penthouse on the Costa Blanca$t$,
   $t$Pure Sea Penthouse 3.07 on Playa El Torres, Villajoyosa | Gold Estates$t$,
   $t$Duplex penthouse 50 m from Playa El Torres: 245 m², 3 bedrooms each with its own bathroom, 35 m² terrace, 80 m² solarium, sauna and a private 6-car garage.$t$,
   $t$<p>We have no hesitation in calling Pure Sea Penthouse 3.07 the finest penthouse on the Costa Blanca. The duplex occupies the top floor of Pure Sea, 50 metres from Playa El Torres in Villajoyosa, and was given a fully bespoke interior: marble and natural stone, oak and custom woodwork, finished down to the smallest detail.</p>
<h3>Living on two levels</h3>
<p>On the lower level, you enter a hall with a guest toilet and a sauna for two (infrared and Finnish stove). The open kitchen with its marble island and bench, plus a separate utility room, flows into the dining and seating area along the glass façade. Two guest bedrooms each have their own bathroom, and the terrace runs along the entire sea-facing façade. Upstairs, the master suite lies behind a sliding door, with a bathroom with freestanding bath and double basin, a walk-in dressing room and a private solarium.</p>
<ul>
<li>245 m² in total, of which 130 m² living space</li>
<li>35 m² terrace and 80 m² solarium overlooking the Mediterranean</li>
<li>3 bedrooms, each with its own bathroom, plus guest toilet and sauna</li>
<li>Gaggenau kitchen appliances, Gessi taps in Metalgun, lighting by DARK</li>
<li>Home automation for lighting, shutters, temperature per zone and scenes, with two 10-inch touchscreens, app and video intercom</li>
<li>65-inch Sony OLED TV in the ceiling, Dolby Atmos home cinema, Bluesound multiroom and Bowers and Wilkins outdoor speakers</li>
<li>Ducted heat-pump air conditioning per room, sliding doors with double safety glass, electric shutters and glass balustrades</li>
</ul>
<h3>A garage like no other</h3>
<p>At the end of the underground car park is a private garage with 6 parking spaces, 2 chargers, a 4.2-metre-high door and room for motorbikes, bikes and storage.</p>
<h3>The location</h3>
<p>The beach is 50 metres away, Terra Natura 10 km and Alicante-Elche airport 51 km, with direct flights across Europe. Book a viewing and see the penthouse for yourself.</p>$t$),
  ('fr',
   $t$Pure Sea Penthouse 3.07 : le plus beau penthouse de la Costa Blanca$t$,
   $t$Pure Sea Penthouse 3.07 à Playa El Torres, Villajoyosa | Gold Estates$t$,
   $t$Penthouse en duplex à 50 m de Playa El Torres : 245 m², 3 chambres avec salle de bains, terrasse de 35 m², solarium de 80 m², sauna et garage privé pour 6 voitures.$t$,
   $t$<p>Nous n’hésitons pas à le dire : Pure Sea Penthouse 3.07 est le plus beau penthouse de la Costa Blanca. Ce duplex occupe le dernier étage de Pure Sea, à 50 mètres de Playa El Torres à Villajoyosa, et a reçu un intérieur entièrement conçu sur mesure : marbre et pierre naturelle, chêne et menuiserie sur mesure, avec une finition soignée jusque dans les moindres détails.</p>
<h3>Vivre sur deux niveaux</h3>
<p>Au niveau inférieur, vous entrez dans un hall avec toilettes d’invités et un sauna pour deux personnes (infrarouge et poêle finlandais). La cuisine ouverte, avec îlot en marbre et banquette ainsi qu’une buanderie, se prolonge par le coin repas et le salon le long de la façade vitrée. Deux chambres d’amis disposent chacune de leur propre salle de bains, et la terrasse longe toute la façade côté mer. À l’étage, la suite parentale se trouve derrière une porte coulissante, avec une salle de bains avec baignoire îlot et double vasque, un dressing et un solarium privé.</p>
<ul>
<li>245 m² au total, dont 130 m² habitables</li>
<li>Terrasse de 35 m² et solarium de 80 m² face à la Méditerranée</li>
<li>3 chambres, chacune avec sa salle de bains, plus toilettes d’invités et sauna</li>
<li>Cuisine équipée Gaggenau, robinetterie Gessi en Metalgun, éclairage DARK</li>
<li>Domotique pour l’éclairage, les volets, la température par zone et les scénarios, avec deux écrans tactiles de 10 pouces, application et visiophone</li>
<li>Téléviseur Sony OLED de 65 pouces au plafond, home cinéma Dolby Atmos, multiroom Bluesound et enceintes extérieures Bowers et Wilkins</li>
<li>Climatisation gainable par pièce avec pompe à chaleur, baies coulissantes en double vitrage de sécurité, volets électriques et garde-corps en verre</li>
</ul>
<h3>Un garage hors du commun</h3>
<p>Au bout du parking souterrain se trouve un garage privé avec 6 places, 2 bornes de recharge, une porte de 4,2 mètres de haut et de la place pour motos, vélos et rangement.</p>
<h3>L’emplacement</h3>
<p>La plage est à 50 mètres, Terra Natura à 10 km et l’aéroport d’Alicante-Elche à 51 km, avec des vols directs vers la Belgique et la France. Planifiez une visite et découvrez ce penthouse par vous-même.</p>$t$),
  ('es',
   $t$Pure Sea Ático 3.07: el ático más bonito de la Costa Blanca$t$,
   $t$Pure Sea Ático 3.07 en Playa El Torres, Villajoyosa | Gold Estates$t$,
   $t$Ático dúplex a 50 m de Playa El Torres: 245 m², 3 dormitorios con baño propio, terraza de 35 m², solárium de 80 m², sauna y garaje privado para 6 coches.$t$,
   $t$<p>Lo decimos sin dudar: Pure Sea Ático 3.07 es el ático más bonito de la Costa Blanca. El dúplex ocupa la planta más alta de Pure Sea, a 50 metros de Playa El Torres en Villajoyosa, y cuenta con un interior diseñado totalmente a medida: mármol y piedra natural, roble y carpintería a medida, con acabados cuidados hasta el último detalle.</p>
<h3>Vivir en dos niveles</h3>
<p>En la planta inferior se entra a un recibidor con aseo de cortesía y una sauna para dos personas (infrarrojos y estufa finlandesa). La cocina abierta con isla de mármol y banco, con lavadero aparte, se une al comedor y la zona de estar junto a la fachada de cristal. Dos dormitorios de invitados tienen cada uno su propio baño, y la terraza recorre toda la fachada al mar. Arriba, la suite principal se encuentra tras una puerta corredera, con un baño con bañera exenta y doble lavabo, vestidor y solárium privado.</p>
<ul>
<li>245 m² en total, de los cuales 130 m² de vivienda</li>
<li>Terraza de 35 m² y solárium de 80 m² con vistas al Mediterráneo</li>
<li>3 dormitorios, cada uno con baño propio, además de aseo de cortesía y sauna</li>
<li>Cocina con electrodomésticos Gaggenau, grifería Gessi en Metalgun, iluminación de DARK</li>
<li>Domótica para iluminación, persianas, temperatura por zonas y escenas, con dos pantallas táctiles de 10 pulgadas, app y videoportero</li>
<li>Televisor Sony OLED de 65 pulgadas en el techo, cine en casa Dolby Atmos, multiroom Bluesound y altavoces exteriores Bowers y Wilkins</li>
<li>Climatización por conductos con bomba de calor en cada estancia, correderas con doble vidrio de seguridad, persianas eléctricas y barandillas de cristal</li>
</ul>
<h3>Un garaje sin igual</h3>
<p>Al final del aparcamiento subterráneo hay un garaje privado con 6 plazas, 2 cargadores, una puerta de 4,2 metros de altura y espacio para motos, bicicletas y trastero.</p>
<h3>La ubicación</h3>
<p>La playa está a 50 metros, Terra Natura a 10 km y el aeropuerto de Alicante-Elche a 51 km, con vuelos directos a toda Europa. Reserve una visita y descubra el ático en persona.</p>$t$),
  ('de',
   $t$Pure Sea Penthouse 3.07: das schönste Penthouse der Costa Blanca$t$,
   $t$Pure Sea Penthouse 3.07 an der Playa El Torres, Villajoyosa | Gold Estates$t$,
   $t$Duplex-Penthouse 50 m von der Playa El Torres: 245 m², 3 Schlafzimmer mit eigenem Bad, 35 m² Terrasse, 80 m² Solarium, Sauna und Privatgarage für 6 Autos.$t$,
   $t$<p>Wir sagen es ohne Zögern: Pure Sea Penthouse 3.07 ist das schönste Penthouse der Costa Blanca. Die Duplex-Wohnung liegt im obersten Geschoss von Pure Sea, 50 Meter von der Playa El Torres in Villajoyosa entfernt, und erhielt ein komplett maßgefertigtes Interieur: Marmor und Naturstein, Eiche und Holzarbeiten nach Maß, bis ins kleinste Detail vollendet.</p>
<h3>Wohnen auf zwei Ebenen</h3>
<p>Auf der unteren Ebene betreten Sie eine Diele mit Gäste-WC und einer Sauna für zwei Personen (Infrarot und finnischer Ofen). Die offene Küche mit Marmorinsel und Sitzbank sowie separatem Hauswirtschaftsraum geht in den Ess- und Wohnbereich entlang der Glasfront über. Zwei Gästezimmer haben jeweils ein eigenes Bad, und die Terrasse verläuft über die gesamte Meeresfront. Oben liegt die Mastersuite hinter einer Schiebetür, mit Bad mit freistehender Wanne und Doppelwaschtisch, begehbarem Ankleidezimmer und eigenem Solarium.</p>
<ul>
<li>245 m² insgesamt, davon 130 m² Wohnfläche</li>
<li>35 m² Terrasse und 80 m² Solarium mit Blick aufs Mittelmeer</li>
<li>3 Schlafzimmer, jedes mit eigenem Bad, dazu Gäste-WC und Sauna</li>
<li>Küche mit Gaggenau-Geräten, Armaturen von Gessi in Metalgun, Beleuchtung von DARK</li>
<li>Hausautomation für Licht, Rollläden, Temperatur pro Zone und Szenen, mit zwei 10-Zoll-Touchscreens, App und Video-Gegensprechanlage</li>
<li>65-Zoll-Sony-OLED-TV in der Decke, Dolby-Atmos-Heimkino, Bluesound-Multiroom und Außenlautsprecher von Bowers und Wilkins</li>
<li>Kanal-Klimaanlage mit Wärmepumpe in jedem Raum, Schiebetüren mit doppeltem Sicherheitsglas, elektrische Rollläden und Glasbrüstungen</li>
</ul>
<h3>Eine Garage ohnegleichen</h3>
<p>Am Ende der Tiefgarage liegt eine private Garage mit 6 Stellplätzen, 2 Ladestationen, einem 4,2 Meter hohen Tor und Platz für Motorräder, Fahrräder und Stauraum.</p>
<h3>Die Lage</h3>
<p>Der Strand liegt 50 Meter entfernt, Terra Natura 10 km und der Flughafen Alicante-Elche 51 km, mit Direktflügen nach Deutschland. Vereinbaren Sie eine Besichtigung und erleben Sie das Penthouse selbst.</p>$t$),
  ('pl',
   $t$Pure Sea Penthouse 3.07: najpiękniejszy penthouse na Costa Blanca$t$,
   $t$Pure Sea Penthouse 3.07 przy Playa El Torres, Villajoyosa | Gold Estates$t$,
   $t$Dwupoziomowy penthouse 50 m od Playa El Torres: 245 m², 3 sypialnie z łazienkami, taras 35 m², solarium 80 m², sauna i prywatny garaż na 6 samochodów.$t$,
   $t$<p>Mówimy to bez wahania: Pure Sea Penthouse 3.07 to najpiękniejszy penthouse na Costa Blanca. Dwupoziomowy apartament zajmuje najwyższe piętro Pure Sea, 50 metrów od plaży Playa El Torres w Villajoyosie, a jego wnętrze zaprojektowano w całości na wymiar: marmur i kamień naturalny, dąb i stolarka na zamówienie, wykończone w najdrobniejszych szczegółach.</p>
<h3>Życie na dwóch poziomach</h3>
<p>Na dolnym poziomie wchodzi się do holu z toaletą dla gości i sauną dla dwóch osób (podczerwień i piec fiński). Otwarta kuchnia z marmurową wyspą i ławą oraz osobnym pomieszczeniem gospodarczym przechodzi w jadalnię i strefę wypoczynku wzdłuż przeszklonej fasady. Dwie sypialnie dla gości mają własne łazienki, a taras biegnie wzdłuż całej fasady od strony morza. Na górze, za przesuwnymi drzwiami, znajduje się główna sypialnia z łazienką z wolnostojącą wanną i podwójną umywalką, garderobą i prywatnym solarium.</p>
<ul>
<li>245 m² łącznie, w tym 130 m² powierzchni mieszkalnej</li>
<li>Taras 35 m² i solarium 80 m² z widokiem na Morze Śródziemne</li>
<li>3 sypialnie, każda z własną łazienką, a także toaleta dla gości i sauna</li>
<li>Kuchnia ze sprzętem Gaggenau, armatura Gessi w wykończeniu Metalgun, oświetlenie DARK</li>
<li>Inteligentny dom: oświetlenie, rolety, temperatura w strefach i sceny, dwa 10-calowe ekrany dotykowe, aplikacja i wideodomofon</li>
<li>65-calowy telewizor Sony OLED w suficie, kino domowe Dolby Atmos, multiroom Bluesound i głośniki zewnętrzne Bowers i Wilkins</li>
<li>Klimatyzacja kanałowa z pompą ciepła w każdym pomieszczeniu, drzwi przesuwne z podwójnym szkłem bezpiecznym, elektryczne rolety i szklane balustrady</li>
</ul>
<h3>Garaż jak żaden inny</h3>
<p>Na końcu podziemnego parkingu znajduje się prywatny garaż z 6 miejscami, 2 ładowarkami, bramą o wysokości 4,2 metra oraz miejscem na motocykle, rowery i schowek.</p>
<h3>Lokalizacja</h3>
<p>Plaża jest 50 metrów dalej, Terra Natura 10 km, a lotnisko Alicante-Elche 51 km, z bezpośrednimi lotami do Polski. Umów się na wizytę i zobacz ten penthouse na własne oczy.</p>$t$)
)
insert into public.property_translations
  (property_id, locale, title, seo_title, seo_description, description, origin, locked)
select p.id, t.locale, t.title, t.seo_title, t.seo_description, t.description, 'manual', true
from t
join public.properties p on p.reference = 'GE_PEN_ALICA_I7383'
on conflict (property_id, locale) do update
set title = excluded.title,
    seo_title = excluded.seo_title,
    seo_description = excluded.seo_description,
    description = excluded.description,
    origin = 'manual',
    locked = true;

-- The video of a home (PMS field "Video-URL"), for the property page.
create or replace function public.property_video(_reference text)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select nullif(trim(p.video_url), '')
  from public.properties p
  where p.reference = _reference and p.published and p.archived_at is null
$$;
revoke all on function public.property_video(text) from public;
grant execute on function public.property_video(text) to anon, authenticated, service_role;
