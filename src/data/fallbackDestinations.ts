import type { MoodType } from '../types';

export interface CuratedSeed {
  name: string;
  lat: number;
  lon: number;
  category: MoodType;
  categoryLabel: string;
  description: string;
  isIndoorFriendly: boolean;
}

/**
 * Curated German highlights used as an instant offline / fallback layer
 * when live OpenStreetMap / Wikipedia queries return few results.
 */
export const CURATED_DESTINATIONS: CuratedSeed[] = [
  // Schwarzwald & Südwest
  {
    name: 'Schauinsland-Turm',
    lat: 47.912,
    lon: 7.8984,
    category: 'aussicht',
    categoryLabel: 'Aussichtsturm',
    description: 'Legendäre Kurvenstrecke und 1.284 m hoher Schwarzwaldgipfel mit Alpen- und Vogesenblick.',
    isIndoorFriendly: false,
  },
  {
    name: 'Kloster St. Peter im Schwarzwald',
    lat: 48.0165,
    lon: 8.0332,
    category: 'kultur',
    categoryLabel: 'Kloster & Barock',
    description: 'Prachtvolle Barockkirche und herrliche Lage hoch über dem Glottertal mit Traditionsgasthöfen.',
    isIndoorFriendly: true,
  },
  {
    name: 'Café Bergseestüble am Titisee',
    lat: 47.9012,
    lon: 8.1518,
    category: 'kaffee',
    categoryLabel: 'Kaffee & Kuchen',
    description: 'Schwarzwälder Kirschtorte genießen und gemütlich am Seeufer flanieren.',
    isIndoorFriendly: true,
  },
  {
    name: 'Kandel-Gipfel',
    lat: 48.0628,
    lon: 8.0114,
    category: 'aussicht',
    categoryLabel: 'Panoramagipfel',
    description: 'Beliebter Aussichtsgipfel über dem Elztal – traumhafte Auffahrt für Mopped und Rad.',
    isIndoorFriendly: false,
  },
  {
    name: 'Burgruine Hochburg Emmendingen',
    lat: 48.1173,
    lon: 7.8996,
    category: 'kultur',
    categoryLabel: 'Burgruine',
    description: 'Eine der größten Burgruinen Südbadens mit weitem Blick ins Rheintal.',
    isIndoorFriendly: false,
  },
  {
    name: 'Staufen im Breisgau – Altstadt & Burg',
    lat: 47.8819,
    lon: 7.7313,
    category: 'kaffee',
    categoryLabel: 'Altstadt & Café',
    description: 'Malerische Faust-Stadt mit berühmtem Café Decker und aussichtsreicher Burgruine.',
    isIndoorFriendly: true,
  },
  // Bayern, München-Süd & Alpenvorland (rund um Neubiberg)
  {
    name: 'Kugler Alm Oberhaching',
    lat: 48.0342,
    lon: 11.5767,
    category: 'kaffee',
    categoryLabel: 'Biergarten & Radler-Legende',
    description: 'Traditionsreicher Biergarten im Perlacher Forst – hier wurde angeblich das Radler erfunden! Ideal für Rad, Fuß oder kurze Runde.',
    isIndoorFriendly: true,
  },
  {
    name: 'Kloster Schäftlarn im Isartal',
    lat: 47.9776,
    lon: 11.4664,
    category: 'kultur',
    categoryLabel: 'Kloster & Isartal',
    description: 'Prachtvolle Rokoko-Klosterkirche im grünen Isartal mit Klosterbräustüberl für Kaffee, Kuchen oder Brotzeit.',
    isIndoorFriendly: true,
  },
  {
    name: 'Café am Tegernsee – Bräustüberl & Promenade',
    lat: 47.7077,
    lon: 11.7556,
    category: 'kaffee',
    categoryLabel: 'See & Einkehr',
    description: 'Herrliche Ausfahrt ins Oberland mit Bergblick, Seepromenade und gemütlichen Cafés direkt am Wasser.',
    isIndoorFriendly: true,
  },
  {
    name: 'Spitzingsee & Spitzingsattel',
    lat: 47.6665,
    lon: 11.8842,
    category: 'aussicht',
    categoryLabel: 'Bergpass & See',
    description: 'Kurvige Passauffahrt auf 1.127 m Höhe – Traumziel fürs Mopped und für einen gemütlichen Seespaziergang.',
    isIndoorFriendly: false,
  },
  {
    name: 'Sudelfeldpass & Speck-Alm',
    lat: 47.6744,
    lon: 12.0372,
    category: 'aussicht',
    categoryLabel: 'Mopped-Pass & Panorama',
    description: 'Eine der beliebtesten Motorrad- und Aussichtsstrecken Oberbayerns mit Kaiserschmarrn und Alpenblick.',
    isIndoorFriendly: false,
  },
  {
    name: 'Sylvensteinsee & Brücke',
    lat: 47.5775,
    lon: 11.5469,
    category: 'aussicht',
    categoryLabel: 'Fjord-See & Panorama',
    description: 'Smaragdgrüner Stausee im Isarwinkel – traumhafte Straßen durchs Jachenau- oder Isartal.',
    isIndoorFriendly: false,
  },
  {
    name: 'Bad Tölz – Historische Marktstraße',
    lat: 47.7604,
    lon: 11.5582,
    category: 'kultur',
    categoryLabel: 'Altstadt & Café',
    description: 'Lüftlmalerei, historische Bürgerhäuser und sonnige Cafés direkt über der Isar.',
    isIndoorFriendly: true,
  },
  {
    name: 'Kloster Andechs',
    lat: 47.9746,
    lon: 11.1825,
    category: 'kaffee',
    categoryLabel: 'Kloster & Biergarten',
    description: 'Der Heilige Berg über dem Ammersee – legendärer Ausflug mit Brotzeit, Kaffee & Panorama.',
    isIndoorFriendly: true,
  },
  {
    name: 'Walchensee & Kesselberg',
    lat: 47.5994,
    lon: 11.3452,
    category: 'aussicht',
    categoryLabel: 'Bergsee & Panorama',
    description: 'Türkisblaues Wasser vor alpiner Kulisse – ein Traum für Tagesausflüge.',
    isIndoorFriendly: false,
  },
  {
    name: 'Schloss Schleißheim',
    lat: 48.2484,
    lon: 11.5608,
    category: 'kultur',
    categoryLabel: 'Barockschloss',
    description: 'Prachtvolle Schlossanlage mit weitläufigem Hofgarten und gemütlichem Schlosscafé.',
    isIndoorFriendly: true,
  },
  // Stuttgart / Alb / Neckar
  {
    name: 'Burg Hohenneuffen',
    lat: 48.5554,
    lon: 9.3935,
    category: 'aussicht',
    categoryLabel: 'Burg & Aussicht',
    description: 'Mächtige Festungsruine am Albtrauf mit herrlicher Aussichtsterrasse und Einkehr.',
    isIndoorFriendly: false,
  },
  {
    name: 'Schloss Solitude',
    lat: 48.787,
    lon: 9.0842,
    category: 'kultur',
    categoryLabel: 'Rokoko-Schloss',
    description: 'Historisches Jagdschloss hoch über dem Stuttgarter Kessel mit Kaffeehaus in der Nähe.',
    isIndoorFriendly: true,
  },
  // Heidelberg / Odenwald / Pfalz
  {
    name: 'Königstuhl-Aussicht',
    lat: 49.404,
    lon: 8.7276,
    category: 'aussicht',
    categoryLabel: 'Aussichtspunkt',
    description: 'Blick weit über Neckartal, Heidelberg und die Rheinebene bis zum Pfälzerwald.',
    isIndoorFriendly: false,
  },
  {
    name: 'Burgfeste Dilsberg',
    lat: 49.4063,
    lon: 8.8313,
    category: 'kultur',
    categoryLabel: 'Historische Feste',
    description: 'Autofreies mittelalterliches Kleinod hoch über der Neckarschleife mit kleinen Cafés.',
    isIndoorFriendly: true,
  },
  // Rheinland / Köln / Eifel
  {
    name: 'Drachenfels im Siebengebirge',
    lat: 50.665,
    lon: 7.2097,
    category: 'aussicht',
    categoryLabel: 'Panorama & Burg',
    description: 'Sagenumwobener Rheinblick vom Plateau mit modernem Glaspavillon für Kaffee & Kuchen.',
    isIndoorFriendly: true,
  },
  {
    name: 'Schloss Augustusburg Brühl',
    lat: 50.8256,
    lon: 6.9102,
    category: 'kultur',
    categoryLabel: 'UNESCO-Schloss',
    description: 'Meisterwerk des Rokoko mit weitläufigem Schlosspark für entspannte Spaziergänge.',
    isIndoorFriendly: true,
  },
  // Rhein-Main / Taunus
  {
    name: 'Großer Feldberg im Taunus',
    lat: 50.2325,
    lon: 8.4573,
    category: 'aussicht',
    categoryLabel: 'Taunus-Gipfel',
    description: 'Höchster Gipfel im Taunus, beliebter Treffpunkt für Motorradfahrer und Wanderer.',
    isIndoorFriendly: false,
  },
  // Hamburg & Norden
  {
    name: 'Altes Land – Hofcafé & Elbdeich',
    lat: 53.5416,
    lon: 9.696,
    category: 'kaffee',
    categoryLabel: 'Hofcafé & Obstgärten',
    description: 'Zwischen Obstbäumen, Fachwerkhäusern und frischem Apfelkuchen direkt hinterm Deich.',
    isIndoorFriendly: true,
  },
  // Berlin & Brandenburg
  {
    name: 'Pfaueninsel & Wannsee',
    lat: 52.4342,
    lon: 13.128,
    category: 'kultur',
    categoryLabel: 'Insel & Schloss',
    description: 'Verwunschene Insel-Oase mit weißem Lustschloss, alten Eichen und freilaufenden Pfauen.',
    isIndoorFriendly: false,
  },
  // Sachsen / Dresden
  {
    name: 'Basteibrücke – Sächsische Schweiz',
    lat: 50.9619,
    lon: 14.0731,
    category: 'aussicht',
    categoryLabel: 'Felsenpanorama',
    description: 'Spektakuläre Sandsteinformationen hoch über der Elbe – unvergessliches Ausflugsziel.',
    isIndoorFriendly: false,
  },
];
