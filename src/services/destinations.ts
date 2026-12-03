import { CURATED_DESTINATIONS } from '../data/fallbackDestinations';
import type {
  Coordinates,
  Destination,
  FogCircle,
  MoodType,
  TimeBudget,
  TransportMode,
} from '../types';
import {
  bearingDegrees,
  compassDirectionDe,
  estimateTravelMinutes,
  getRadiusRange,
  haversineKm,
} from './geo';

/** Check whether a coordinate is still covered by Fog of War */
export function isPointInFog(point: Coordinates, fogCircles: FogCircle[]): boolean {
  for (const c of fogCircles) {
    if (haversineKm(point, { lat: c.lat, lon: c.lon }) <= c.radiusKm) {
      return false;
    }
  }
  return true;
}

/** Offset a lat/lon by distanceKm and bearingDeg */
function offsetPoint(origin: Coordinates, distanceKm: number, bearingDeg: number): Coordinates {
  const R = 6371;
  const brng = (bearingDeg * Math.PI) / 180;
  const lat1 = (origin.lat * Math.PI) / 180;
  const lon1 = (origin.lon * Math.PI) / 180;
  const dByR = distanceKm / R;

  const lat2 = Math.asin(
    Math.sin(lat1) * Math.cos(dByR) + Math.cos(lat1) * Math.sin(dByR) * Math.cos(brng)
  );
  const lon2 =
    lon1 +
    Math.atan2(
      Math.sin(brng) * Math.sin(dByR) * Math.cos(lat1),
      Math.cos(dByR) - Math.sin(lat1) * Math.sin(lat2)
    );

  return {
    lat: (lat2 * 180) / Math.PI,
    lon: (lon2 * 180) / Math.PI,
  };
}

interface RawCandidate {
  id: string;
  name: string;
  lat: number;
  lon: number;
  category: MoodType;
  categoryLabel: string;
  subType?: string;
  description: string;
  imageUrl?: string;
  wikipediaUrl?: string;
  website?: string;
  openingHours?: string;
  elevation?: string;
  address?: string;
  source: 'osm' | 'wikipedia' | 'curated';
  isIndoorFriendly: boolean;
}

const EXCLUDE_WIKI_PATTERNS =
  /\b(bahnhof|haltestelle|liste der|bundesstraße|autobahn|wahlkreis|gymnasium|grundschule|realschule|berufsschule|krankenhaus|klinikum|friedhof|strafvollzug|justizvollzug|sender |sendemast|umspannwerk|kläranlage|amtsgericht|landgericht|finanzamt|rathausplatz|feuerwehr|stolpersteine|kulturdenkmale|baudenkmäler|naturdenkmale|gemeinderat|bürgermeister)\b/i;

function classifyWikiArticle(title: string, extract: string): {
  category: MoodType;
  categoryLabel: string;
  isIndoorFriendly: boolean;
  score: number;
} | null {
  if (EXCLUDE_WIKI_PATTERNS.test(title)) return null;

  const titleLower = title.toLowerCase();
  const text = `${title} ${extract}`.toLowerCase();

  // Check explicit title signals first so e.g. "Kloster Alspach" is always Kultur, not Aussicht
  if (/(café|kaffeehaus|konditorei|biergarten|brauerei|gasthof|weingut|hofcafé|schenke)/i.test(titleLower)) {
    return { category: 'kaffee', categoryLabel: 'Einkehr & Genuss', isIndoorFriendly: true, score: 3 };
  }
  if (/(burg\b|burgruine|schloss|kloster|abtei|museum|dom\b|münster|kapelle|festung|palais|residenz|basilika|kirche|ruine)/i.test(titleLower)) {
    const indoor = /(museum|schloss|kloster|abtei|dom|münster|kapelle|palais|residenz|basilika|kirche)/i.test(titleLower);
    return { category: 'kultur', categoryLabel: 'Kultur & Geschichte', isIndoorFriendly: indoor, score: 3 };
  }
  if (/(aussichtsturm|aussichtspunkt|turm\b|gipfel|berg\b|felsen|wasserfall|klamm|schlucht|hütte|pass\b|bastei)/i.test(titleLower)) {
    return { category: 'aussicht', categoryLabel: 'Aussicht & Natur', isIndoorFriendly: false, score: 3 };
  }

  // Fallback to combined title + extract
  if (/(aussichtsturm|aussichtspunkt|gipfel|felsen|wasserfall|klamm|schlucht|panoram|hütte|passhöhe|bergsee|naturpark)/i.test(text)) {
    return { category: 'aussicht', categoryLabel: 'Aussicht & Natur', isIndoorFriendly: false, score: 2 };
  }
  if (/(café|kaffeehaus|konditorei|biergarten|brauerei|gasthof|weingut|straußwirtschaft|hofcafé|klosterschenke|ausflugslokal)/i.test(text)) {
    return { category: 'kaffee', categoryLabel: 'Einkehr & Genuss', isIndoorFriendly: true, score: 2 };
  }
  if (/(burg\b|burgruine|schloss|kloster|abtei|museum|altstadt|dom\b|münster|kapelle|festung|palais|residenz|basilika|freilichtmuseum)/i.test(text)) {
    const indoor = /(museum|schloss|kloster|abtei|dom|münster|kapelle|palais|residenz|basilika)/i.test(text);
    return { category: 'kultur', categoryLabel: 'Kultur & Geschichte', isIndoorFriendly: indoor, score: 2 };
  }
  if (/(see\b|weiher|park\b|garten\b|botanisch|therme|heilbad|kurpark|insel\b)/i.test(text)) {
    const indoor = /(therme|heilbad)/i.test(text);
    return { category: 'unbekannt', categoryLabel: 'Entdecker-Ort', isIndoorFriendly: indoor, score: 2 };
  }
  return { category: 'unbekannt', categoryLabel: 'Sehenswertes', isIndoorFriendly: false, score: 1 };
}

/** Query German Wikipedia geosearch around a point (max radius 10km) with extracts & thumbnails */
async function fetchWikipediaRing(center: Coordinates, radiusM: number, limit = 18): Promise<RawCandidate[]> {
  const clamped = Math.max(1000, Math.min(10000, Math.round(radiusM)));
  const url =
    `https://de.wikipedia.org/w/api.php?action=query&generator=geosearch` +
    `&ggscoord=${center.lat.toFixed(5)}|${center.lon.toFixed(5)}` +
    `&ggsradius=${clamped}&ggslimit=${limit}` +
    `&prop=coordinates|pageimages|extracts|info` +
    `&inprop=url&pithumbsize=640&exintro=1&explaintext=1&exsentences=2` +
    `&format=json&origin=*`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6500);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return [];
    const data = await res.json();
    const pages = data?.query?.pages;
    if (!pages) return [];

    const results: RawCandidate[] = [];
    for (const page of Object.values(pages) as Array<{
      pageid: number;
      title: string;
      extract?: string;
      fullurl?: string;
      thumbnail?: { source: string };
      coordinates?: Array<{ lat: number; lon: number }>;
    }>) {
      const coord = page.coordinates?.[0];
      if (!coord || !page.title) continue;
      const extract = (page.extract || '').trim();
      const cls = classifyWikiArticle(page.title, extract);
      if (!cls) continue;

      results.push({
        id: `wiki-${page.pageid}`,
        name: page.title,
        lat: coord.lat,
        lon: coord.lon,
        category: cls.category,
        categoryLabel: cls.categoryLabel,
        description:
          extract ||
          'Ein spannendes Ausflugsziel in deiner Region – ideal für eine spontane Entdeckungstour.',
        imageUrl: page.thumbnail?.source,
        wikipediaUrl: page.fullurl,
        source: 'wikipedia',
        isIndoorFriendly: cls.isIndoorFriendly,
      });
    }
    return results;
  } catch {
    return [];
  } finally {
    clearTimeout(timeout);
  }
}

/** Query OpenStreetMap Overpass for cafes, viewpoints, castles, biergartens */
async function fetchOverpassPoints(
  center: Coordinates,
  radiusMeters: number,
  mood: MoodType
): Promise<RawCandidate[]> {
  // Keep Overpass radius reasonable so query finishes fast
  const r = Math.min(28000, Math.max(2500, Math.round(radiusMeters)));
  let filters = '';

  if (mood === 'kaffee') {
    filters = `
      node["amenity"="cafe"]["name"](around:${r},${center.lat},${center.lon});
      node["amenity"="biergarten"]["name"](around:${r},${center.lat},${center.lon});
      node["shop"="pastry"]["name"](around:${r},${center.lat},${center.lon});
      node["shop"="farm"]["name"](around:${r},${center.lat},${center.lon});
    `;
  } else if (mood === 'aussicht') {
    filters = `
      node["tourism"="viewpoint"]["name"](around:${r},${center.lat},${center.lon});
      node["man_made"="tower"]["tower:type"="observation"]["name"](around:${r},${center.lat},${center.lon});
      node["natural"="peak"]["name"](around:${r},${center.lat},${center.lon});
    `;
  } else if (mood === 'kultur') {
    filters = `
      node["historic"="castle"]["name"](around:${r},${center.lat},${center.lon});
      node["tourism"="museum"]["name"](around:${r},${center.lat},${center.lon});
      node["historic"="monastery"]["name"](around:${r},${center.lat},${center.lon});
      node["historic"="ruins"]["name"](around:${r},${center.lat},${center.lon});
    `;
  } else {
    filters = `
      node["tourism"="viewpoint"]["name"](around:${r},${center.lat},${center.lon});
      node["amenity"="biergarten"]["name"](around:${r},${center.lat},${center.lon});
      node["historic"="castle"]["name"](around:${r},${center.lat},${center.lon});
      node["amenity"="cafe"]["name"](around:${r},${center.lat},${center.lon});
    `;
  }

  const query = `[out:json][timeout:6];(${filters});out body 45;`;
  const endpoints = [
    'https://overpass-api.de/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter',
  ];

  for (const endpoint of endpoints) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5500);
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        body: `data=${encodeURIComponent(query)}`,
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!res.ok) continue;
      const json = await res.json();
      const elements = Array.isArray(json.elements) ? json.elements : [];

      return elements
        .filter((el: { lat?: number; lon?: number; tags?: { name?: string } }) => el.lat && el.lon && el.tags?.name)
        .map((el: { id: number; lat: number; lon: number; tags: Record<string, string> }) => {
          const tags = el.tags;
          let category: MoodType = mood === 'unbekannt' ? 'unbekannt' : mood;
          let categoryLabel = 'Ausflugsziel';
          let isIndoorFriendly = false;

          if (tags.amenity === 'cafe' || tags.shop === 'pastry') {
            category = 'kaffee';
            categoryLabel = tags.shop === 'pastry' ? 'Konditorei & Café' : 'Café';
            isIndoorFriendly = true;
          } else if (tags.amenity === 'biergarten') {
            category = 'kaffee';
            categoryLabel = 'Biergarten & Einkehr';
            isIndoorFriendly = false;
          } else if (tags.shop === 'farm') {
            category = 'kaffee';
            categoryLabel = 'Hofladen & Hofcafé';
            isIndoorFriendly = true;
          } else if (tags.tourism === 'viewpoint' || tags['tower:type'] === 'observation') {
            category = 'aussicht';
            categoryLabel = tags['tower:type'] === 'observation' ? 'Aussichtsturm' : 'Aussichtspunkt';
          } else if (tags.natural === 'peak') {
            category = 'aussicht';
            categoryLabel = 'Gipfel & Panorama';
          } else if (tags.tourism === 'museum') {
            category = 'kultur';
            categoryLabel = 'Museum';
            isIndoorFriendly = true;
          } else if (tags.historic === 'castle' || tags.historic === 'ruins') {
            category = 'kultur';
            categoryLabel = tags.historic === 'ruins' ? 'Burgruine' : 'Burg & Schloss';
            isIndoorFriendly = tags.historic === 'castle';
          } else if (tags.historic === 'monastery') {
            category = 'kultur';
            categoryLabel = 'Kloster';
            isIndoorFriendly = true;
          }

          const city = tags['addr:city'] || tags['addr:village'] || '';
          const street = tags['addr:street']
            ? `${tags['addr:street']}${tags['addr:housenumber'] ? ' ' + tags['addr:housenumber'] : ''}`
            : '';
          const address = [street, city].filter(Boolean).join(', ') || undefined;

          const descParts: string[] = [];
          if (tags.description) {
            descParts.push(tags.description);
          } else if (category === 'kaffee') {
            descParts.push(
              city
                ? `Gemütliche Einkehr in ${city} – ideal für eine Pause bei Kaffee, Kuchen oder einer kleinen Stärkung.`
                : 'Beliebte Einkehr für eine entspannte Pause bei Kaffee & Kuchen.'
            );
          } else if (category === 'aussicht') {
            descParts.push(
              tags.ele
                ? `Aussichtspunkt auf ${tags.ele} m Höhe – ideal zum Durchatmen und Landschaft genießen.`
                : 'Schöner Aussichtspunkt in der Region – perfekt für einen spontanen Stopp.'
            );
          } else {
            descParts.push(
              city
                ? `Kulturelles Ziel in ${city} – lohnt sich für einen entspannten Entdecker-Abstecher.`
                : 'Sehenswerter Kultur- und Geschichtsort in deiner Umgebung.'
            );
          }

          return {
            id: `osm-${el.id}`,
            name: tags.name,
            lat: el.lat,
            lon: el.lon,
            category,
            categoryLabel,
            description: descParts.join(' '),
            website: tags.website || tags['contact:website'],
            openingHours: tags.opening_hours,
            elevation: tags.ele ? `${tags.ele} m` : undefined,
            address,
            source: 'osm' as const,
            isIndoorFriendly,
          };
        });
    } catch {
      clearTimeout(timer);
      continue;
    }
  }
  return [];
}

const poolCache = new Map<string, { timestamp: number; items: Destination[] }>();

export async function findDestinations(params: {
  origin: Coordinates;
  transport: TransportMode;
  budget: TimeBudget;
  mood: MoodType;
  fogCircles: FogCircle[];
  preferDry?: boolean;
  forceRefresh?: boolean;
}): Promise<Destination[]> {
  const { origin, transport, budget, mood, fogCircles, preferDry = false, forceRefresh = false } = params;
  const { minKm, maxKm } = getRadiusRange(transport, budget);
  const cacheKey = `${origin.lat.toFixed(2)}_${origin.lon.toFixed(2)}_${transport}_${budget}_${mood}`;

  let candidates: RawCandidate[] = [];
  const cached = poolCache.get(cacheKey);

  if (!forceRefresh && cached && Date.now() - cached.timestamp < 15 * 60 * 1000) {
    // Re-evaluate fog status & rain preference on cached destinations
    return rankDestinations(cached.items, fogCircles, mood, preferDry);
  }

  // Build smart search centers covering the desired distance ring
  const midKm = (minKm + maxKm) * 0.5;
  const wikiPromises: Promise<RawCandidate[]>[] = [];

  if (maxKm <= 12) {
    wikiPromises.push(fetchWikipediaRing(origin, maxKm * 1000, 25));
  } else {
    // Pick 4 compass rings at midKm (slightly randomized angle so refreshes discover new corners!)
    const baseAngle = forceRefresh ? Math.floor(Math.random() * 90) : 25;
    for (let i = 0; i < 4; i++) {
      const pt = offsetPoint(origin, midKm, baseAngle + i * 90);
      wikiPromises.push(fetchWikipediaRing(pt, 10000, 14));
    }
  }

  // Overpass query centered on origin (for short/medium) or a shifted sample point (for long trips)
  const osmCenter =
    maxKm <= 35 ? origin : offsetPoint(origin, Math.min(midKm * 0.75, 45), (Math.random() * 360));
  const osmRadiusM = Math.min(maxKm * 1000, 26000);
  const osmPromise = fetchOverpassPoints(osmCenter, osmRadiusM, mood);

  const [osmRes, ...wikiRes] = await Promise.all([osmPromise, ...wikiPromises]);
  candidates = [...osmRes, ...wikiRes.flat()];

  // Add curated highlights that match the distance range (or nearby)
  for (const seed of CURATED_DESTINATIONS) {
    const d = haversineKm(origin, seed);
    if (d >= Math.max(0.5, minKm * 0.5) && d <= maxKm * 1.35) {
      candidates.push({
        id: `curated-${seed.name.toLowerCase().replace(/[^a-z0-9]/g, '-')}`,
        name: seed.name,
        lat: seed.lat,
        lon: seed.lon,
        category: seed.category,
        categoryLabel: seed.categoryLabel,
        description: seed.description,
        source: 'curated',
        isIndoorFriendly: seed.isIndoorFriendly,
      });
    }
  }

  // Deduplicate by normalized name & proximity
  const seenNames = new Set<string>();
  const enriched: Destination[] = [];

  for (const raw of candidates) {
    const norm = raw.name.trim().toLowerCase();
    if (seenNames.has(norm)) continue;
    const dist = haversineKm(origin, raw);
    // Allow generous bounds if few results exist, tighten later in ranking
    if (dist < Math.max(0.3, minKm * 0.45) || dist > maxKm * 1.45) continue;

    seenNames.add(norm);
    const brng = bearingDegrees(origin, raw);
    enriched.push({
      ...raw,
      distanceKm: Math.round(dist * 10) / 10,
      bearingDeg: Math.round(brng),
      compassDir: compassDirectionDe(brng),
      estimatedMinutes: estimateTravelMinutes(dist, transport),
      isInFog: isPointInFog(raw, fogCircles),
    });
  }

  // Fallback: if offline or remote region yielded zero results, synthesize nearest curated destinations
  if (enriched.length === 0) {
    const nearestCurated = CURATED_DESTINATIONS.map((seed) => {
      const dist = haversineKm(origin, seed);
      const brng = bearingDegrees(origin, seed);
      return {
        id: `curated-${seed.name.toLowerCase().replace(/[^a-z0-9]/g, '-')}`,
        name: seed.name,
        lat: seed.lat,
        lon: seed.lon,
        category: seed.category,
        categoryLabel: seed.categoryLabel,
        description: seed.description,
        source: 'curated' as const,
        isIndoorFriendly: seed.isIndoorFriendly,
        distanceKm: Math.round(dist * 10) / 10,
        bearingDeg: Math.round(brng),
        compassDir: compassDirectionDe(brng),
        estimatedMinutes: estimateTravelMinutes(dist, transport),
        isInFog: isPointInFog(seed, fogCircles),
      };
    })
      .sort((a, b) => a.distanceKm - b.distanceKm)
      .slice(0, 8);
    return rankDestinations(nearestCurated, fogCircles, mood, preferDry);
  }

  poolCache.set(cacheKey, { timestamp: Date.now(), items: enriched });
  return rankDestinations(enriched, fogCircles, mood, preferDry);
}

function rankDestinations(
  items: Destination[],
  fogCircles: FogCircle[],
  mood: MoodType,
  preferDry: boolean
): Destination[] {
  const scored = items.map((item) => {
    const inFog = isPointInFog(item, fogCircles);
    let score = Math.random() * 2.5; // slight organic freshness

    // Mood match
    if (mood === 'unbekannt') {
      if (inFog) score += 8;
      else score -= 4;
    } else if (item.category === mood) {
      score += 7;
    }

    // Novelty bonus for undiscovered areas
    if (inFog) score += 2.2;

    // Rich content bonus (image, curated, detailed description)
    if (item.imageUrl) score += 2.2;
    if (item.source === 'curated') score += 1.5;
    if (item.description.length > 70) score += 1;

    // Rain / weather awareness
    if (preferDry) {
      if (item.isIndoorFriendly) score += 5.5;
      else score -= 2;
    }

    return { dest: { ...item, isInFog: inFog }, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.map((s) => s.dest);
}
