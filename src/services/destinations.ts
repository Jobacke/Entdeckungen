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
  /\b(bahnhof|haltestelle|s-bahn|u-bahn|liste der|bundesstraße|autobahn|straße\b|allee\b|wahlkreis|gymnasium|grundschule|realschule|berufsschule|universität|bibliothek|krankenhaus|klinik|klinikum|friedhof|strafvollzug|justizvollzug|sender |sendemast|umspannwerk|kläranlage|amtsgericht|landgericht|finanzamt|feuerwehr|stolpersteine|kulturdenkmale|baudenkmäler|naturdenkmale|gemeinderat|bürgermeister|hausgeräte|bank\b|gmbh|ag\b|charity club)\b/i;

function classifyWikiArticle(
  title: string,
  extract: string
): {
  category: MoodType;
  categoryLabel: string;
  isIndoorFriendly: boolean;
  score: number;
} | null {
  if (EXCLUDE_WIKI_PATTERNS.test(title)) return null;

  const titleLower = title.toLowerCase();
  const text = `${title} ${extract}`.toLowerCase();

  // Check explicit title signals first
  if (/(café|kaffeehaus|konditorei|biergarten|brauerei|gasthof|weingut|hofcafé|schenke|leiberheim|alm\b)/i.test(titleLower)) {
    return { category: 'kaffee', categoryLabel: 'Einkehr & Genuss', isIndoorFriendly: true, score: 3 };
  }
  if (/(burg\b|burgruine|schloss|kloster|abtei|museum|dom\b|münster|kapelle|festung|palais|residenz|basilika|kirche|ruine|fliegerhorst|maria im walde)/i.test(titleLower)) {
    const indoor = /(museum|schloss|kloster|abtei|dom|münster|kapelle|palais|residenz|basilika|kirche)/i.test(titleLower);
    return { category: 'kultur', categoryLabel: 'Kultur & Geschichte', isIndoorFriendly: indoor, score: 3 };
  }
  if (/(aussichtsturm|aussichtspunkt|turm\b|gipfel|berg\b|felsen|wasserfall|klamm|schlucht|hütte|pass\b|bastei|landschaftspark|wald\b|forst\b|park\b)/i.test(titleLower)) {
    return { category: 'aussicht', categoryLabel: 'Natur & Aussicht', isIndoorFriendly: false, score: 3 };
  }

  // Fallback to combined title + extract
  if (/(aussichtsturm|aussichtspunkt|gipfel|felsen|wasserfall|klamm|schlucht|panoram|hütte|passhöhe|bergsee|naturpark|landschaftspark|naherholung|waldgebiet)/i.test(text)) {
    return { category: 'aussicht', categoryLabel: 'Natur & Aussicht', isIndoorFriendly: false, score: 2 };
  }
  if (/(café|kaffeehaus|konditorei|biergarten|brauerei|gasthof|weingut|straußwirtschaft|hofcafé|klosterschenke|ausflugslokal|wirtshaus)/i.test(text)) {
    return { category: 'kaffee', categoryLabel: 'Einkehr & Genuss', isIndoorFriendly: true, score: 2 };
  }
  if (/(burg\b|burgruine|schloss|kloster|abtei|museum|altstadt|dom\b|münster|kapelle|festung|palais|residenz|basilika|freilichtmuseum|kirche)/i.test(text)) {
    const indoor = /(museum|schloss|kloster|abtei|dom|münster|kapelle|palais|residenz|basilika|kirche)/i.test(text);
    return { category: 'kultur', categoryLabel: 'Kultur & Geschichte', isIndoorFriendly: indoor, score: 2 };
  }
  if (/(see\b|weiher|park\b|garten\b|botanisch|therme|heilbad|kurpark|insel\b)/i.test(text)) {
    const indoor = /(therme|heilbad)/i.test(text);
    return { category: 'unbekannt', categoryLabel: 'Entdecker-Ort', isIndoorFriendly: indoor, score: 2 };
  }
  return { category: 'unbekannt', categoryLabel: 'Sehenswertes', isIndoorFriendly: false, score: 1 };
}

/** Query German Wikipedia geosearch around a point (max radius 10km) with extracts & thumbnails */
async function fetchWikipediaRing(center: Coordinates, radiusM: number, limit = 22): Promise<RawCandidate[]> {
  const clamped = Math.max(800, Math.min(10000, Math.round(radiusM)));
  const url =
    `https://de.wikipedia.org/w/api.php?action=query&generator=geosearch` +
    `&ggscoord=${center.lat.toFixed(5)}|${center.lon.toFixed(5)}` +
    `&ggsradius=${clamped}&ggslimit=${limit}` +
    `&prop=coordinates|pageimages|extracts|info` +
    `&inprop=url&pithumbsize=640&exintro=1&explaintext=1&exsentences=2` +
    `&format=json&origin=*`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6000);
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
          'Ein interessantes Ziel direkt in deiner Umgebung – ideal für eine spontane Entdeckungstour.',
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

/**
 * Reliable hyper-local OpenStreetMap search via Nominatim bounded viewbox.
 * Strictly stays inside the exact bounding box of hardMaxKm — great for walking (1h) & cycling!
 */
async function fetchNominatimBoundedPois(
  origin: Coordinates,
  radiusKm: number,
  mood: MoodType
): Promise<RawCandidate[]> {
  const dLat = radiusKm / 111.32;
  const dLon = radiusKm / (111.32 * Math.max(0.2, Math.cos((origin.lat * Math.PI) / 180)));
  const viewbox = `${(origin.lon - dLon).toFixed(5)},${(origin.lat + dLat).toFixed(5)},${(origin.lon + dLon).toFixed(5)},${(origin.lat - dLat).toFixed(5)}`;

  const querySpecs: Record<MoodType, Array<{ q: string; cat: MoodType; label: string; indoor: boolean }>> = {
    kaffee: [
      { q: 'cafe', cat: 'kaffee', label: 'Café', indoor: true },
      { q: 'biergarten', cat: 'kaffee', label: 'Biergarten & Einkehr', indoor: false },
      { q: 'konditorei', cat: 'kaffee', label: 'Konditorei & Café', indoor: true },
    ],
    aussicht: [
      { q: 'aussichtspunkt', cat: 'aussicht', label: 'Aussichtspunkt', indoor: false },
      { q: 'park', cat: 'aussicht', label: 'Park & Natur', indoor: false },
      { q: 'biergarten', cat: 'kaffee', label: 'Biergarten & Natur', indoor: false },
    ],
    kultur: [
      { q: 'museum', cat: 'kultur', label: 'Museum', indoor: true },
      { q: 'kirche', cat: 'kultur', label: 'Kirche & Kultur', indoor: true },
      { q: 'schloss', cat: 'kultur', label: 'Schloss & Geschichte', indoor: true },
    ],
    unbekannt: [
      { q: 'park', cat: 'aussicht', label: 'Park & Spaziergang', indoor: false },
      { q: 'cafe', cat: 'kaffee', label: 'Café in der Nähe', indoor: true },
      { q: 'biergarten', cat: 'kaffee', label: 'Biergarten', indoor: false },
    ],
  };

  const specs = querySpecs[mood];
  const results: RawCandidate[] = [];

  await Promise.all(
    specs.map(async (spec) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      try {
        const url =
          `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(spec.q)}` +
          `&format=jsonv2&bounded=1&viewbox=${viewbox}&limit=10&accept-language=de&addressdetails=1`;
        const res = await fetch(url, {
          headers: { Accept: 'application/json' },
          signal: controller.signal,
        });
        clearTimeout(timer);
        if (!res.ok) return;
        const rows = (await res.json()) as Array<{
          place_id: number;
          name?: string;
          display_name?: string;
          lat: string;
          lon: string;
          class?: string;
          type?: string;
          address?: Record<string, string>;
        }>;
        for (const r of rows) {
          const lat = Number(r.lat);
          const lon = Number(r.lon);
          const name = (r.name || '').trim();
          if (!name || !Number.isFinite(lat) || !Number.isFinite(lon)) continue;
          // Skip generic street/highway/residential hits
          if (r.class === 'highway' || r.type === 'residential' || r.type === 'parking') continue;
          // Skip bare town names for park query if identical to city
          if (spec.q === 'park' && (r.class === 'boundary' || r.type === 'administrative')) continue;

          const addr = r.address || {};
          const city = addr.village || addr.town || addr.suburb || addr.city || '';
          const street = addr.road ? `${addr.road}${addr.house_number ? ' ' + addr.house_number : ''}` : '';
          const address = [street, city].filter(Boolean).join(', ') || undefined;

          let desc = `Schönes Ziel in ${city || 'deiner direkten Umgebung'} – ideal für einen spontanen Abstecher.`;
          if (spec.cat === 'kaffee') {
            desc = city
              ? `Gemütliche Einkehr in ${city} – perfekt für eine Pause bei Kaffee, Kuchen oder einer kleinen Stärkung.`
              : 'Gemütliche Einkehr direkt in Reichweite für eine entspannte Pause.';
          } else if (spec.cat === 'aussicht') {
            desc = city
              ? `Grüne Auszeit & frische Luft in ${city} – entspannt erreichbar im gewählten Zeitbudget.`
              : 'Natur, Grünflächen und frische Luft direkt in Reichweite.';
          } else if (spec.cat === 'kultur') {
            desc = city
              ? `Kultur- und Geschichtsziel in ${city} – lohnt sich für einen entspannten Spaziergang oder Abstecher.`
              : 'Kulturelles Ziel direkt in deiner Nähe.';
          }

          results.push({
            id: `nom-${r.place_id}`,
            name,
            lat,
            lon,
            category: spec.cat,
            categoryLabel: spec.label,
            description: desc,
            address,
            source: 'osm',
            isIndoorFriendly: spec.indoor,
          });
        }
      } catch {
        clearTimeout(timer);
      }
    })
  );

  return results;
}

/** Optional Overpass bonus query (nodes + ways via `nwr` + `out center`), strictly non-blocking */
async function fetchOverpassPoints(
  center: Coordinates,
  radiusMeters: number,
  mood: MoodType
): Promise<RawCandidate[]> {
  const r = Math.min(25000, Math.max(1200, Math.round(radiusMeters)));
  let filters = '';

  if (mood === 'kaffee') {
    filters = `
      nwr["amenity"~"^(cafe|biergarten|ice_cream)$"]["name"](around:${r},${center.lat},${center.lon});
      nwr["shop"~"^(pastry|farm)$"]["name"](around:${r},${center.lat},${center.lon});
    `;
  } else if (mood === 'aussicht') {
    filters = `
      nwr["tourism"="viewpoint"]["name"](around:${r},${center.lat},${center.lon});
      nwr["man_made"="tower"]["tower:type"="observation"]["name"](around:${r},${center.lat},${center.lon});
      nwr["natural"="peak"]["name"](around:${r},${center.lat},${center.lon});
      nwr["leisure"~"^(park|nature_reserve)$"]["name"](around:${r},${center.lat},${center.lon});
    `;
  } else if (mood === 'kultur') {
    filters = `
      nwr["historic"~"^(castle|monastery|ruins|memorial)$"]["name"](around:${r},${center.lat},${center.lon});
      nwr["tourism"="museum"]["name"](around:${r},${center.lat},${center.lon});
    `;
  } else {
    filters = `
      nwr["tourism"="viewpoint"]["name"](around:${r},${center.lat},${center.lon});
      nwr["amenity"="biergarten"]["name"](around:${r},${center.lat},${center.lon});
      nwr["leisure"="park"]["name"](around:${r},${center.lat},${center.lon});
      nwr["historic"="castle"]["name"](around:${r},${center.lat},${center.lon});
    `;
  }

  const query = `[out:json][timeout:5];(${filters});out center 35;`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  try {
    const res = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      body: `data=${encodeURIComponent(query)}`,
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return [];
    const json = await res.json();
    const elements = Array.isArray(json.elements) ? json.elements : [];

    return elements
      .map((el: { id: number; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> }): RawCandidate | null => {
        const lat = el.lat ?? el.center?.lat;
        const lon = el.lon ?? el.center?.lon;
        const tags = el.tags || {};
        if (!lat || !lon || !tags.name) return null;

        let category: MoodType = mood === 'unbekannt' ? 'unbekannt' : mood;
        let categoryLabel = 'Ausflugsziel';
        let isIndoorFriendly = false;

        if (tags.amenity === 'cafe' || tags.amenity === 'ice_cream' || tags.shop === 'pastry') {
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
        } else if (tags.leisure === 'park' || tags.leisure === 'nature_reserve') {
          category = 'aussicht';
          categoryLabel = 'Park & Natur';
        } else if (tags.tourism === 'museum') {
          category = 'kultur';
          categoryLabel = 'Museum';
          isIndoorFriendly = true;
        } else if (tags.historic) {
          category = 'kultur';
          categoryLabel = tags.historic === 'monastery' ? 'Kloster' : 'Geschichte & Kultur';
          isIndoorFriendly = tags.historic === 'castle' || tags.historic === 'monastery';
        }

        const city = tags['addr:city'] || tags['addr:village'] || '';
        const street = tags['addr:street']
          ? `${tags['addr:street']}${tags['addr:housenumber'] ? ' ' + tags['addr:housenumber'] : ''}`
          : '';
        const address = [street, city].filter(Boolean).join(', ') || undefined;

        return {
          id: `osm-${el.id}`,
          name: tags.name,
          lat,
          lon,
          category,
          categoryLabel,
          description:
            tags.description ||
            (city
              ? `${categoryLabel} in ${city} – ideal passend für dein gewähltes Zeitbudget.`
              : `${categoryLabel} in deiner direkten Reichweite.`),
          website: tags.website || tags['contact:website'],
          openingHours: tags.opening_hours,
          elevation: tags.ele ? `${tags.ele} m` : undefined,
          address,
          source: 'osm' as const,
          isIndoorFriendly,
        };
      })
      .filter((x: RawCandidate | null): x is RawCandidate => x !== null);
  } catch {
    clearTimeout(timer);
    return [];
  }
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
  const {
    minKm,
    maxKm,
    hardMinKm,
    hardMaxKm,
    targetRoundTripMin,
    minRoundTripMin,
    maxRoundTripMin,
  } = getRadiusRange(transport, budget);
  const cacheKey = `${origin.lat.toFixed(3)}_${origin.lon.toFixed(3)}_${transport}_${budget.toFixed(1)}_${mood}`;

  const cached = poolCache.get(cacheKey);
  if (!forceRefresh && cached && Date.now() - cached.timestamp < 15 * 60 * 1000) {
    const strictCached = cached.items.filter((d) => {
      const rt = d.estimatedMinutes * 2;
      return rt >= minRoundTripMin && rt <= maxRoundTripMin;
    });
    return rankDestinations(
      strictCached,
      fogCircles,
      mood,
      preferDry,
      minKm,
      maxKm,
      targetRoundTripMin
    );
  }

  // 1. Wikipedia rings strictly sized to fit inside hardMaxKm
  const wikiPromises: Promise<RawCandidate[]>[] = [];
  if (hardMaxKm <= 10) {
    wikiPromises.push(fetchWikipediaRing(origin, hardMaxKm * 1000, 30));
  } else {
    const midKm = (minKm + maxKm) * 0.5;
    const baseAngle = forceRefresh ? Math.floor(Math.random() * 90) : 25;
    const ringRadiusM = Math.min(10000, Math.round((maxKm - minKm) * 550));
    for (let i = 0; i < 4; i++) {
      const pt = offsetPoint(origin, midKm, baseAngle + i * 90);
      wikiPromises.push(fetchWikipediaRing(pt, ringRadiusM, 14));
    }
  }

  // 2. Nominatim bounded search (especially awesome for short/medium radii <= 30 km!)
  const nomPromise =
    hardMaxKm <= 35
      ? fetchNominatimBoundedPois(origin, hardMaxKm, mood)
      : Promise.resolve<RawCandidate[]>([]);

  // 3. Optional Overpass query inside exact radius
  const osmCenter =
    hardMaxKm <= 28
      ? origin
      : offsetPoint(origin, Math.min((minKm + maxKm) * 0.5, 45), Math.random() * 360);
  const osmRadiusM = Math.min(hardMaxKm * 1000, 24000);
  const osmPromise = fetchOverpassPoints(osmCenter, osmRadiusM, mood);

  const [nomRes, osmRes, ...wikiRes] = await Promise.all([nomPromise, osmPromise, ...wikiPromises]);
  const candidates: RawCandidate[] = [...nomRes, ...osmRes, ...wikiRes.flat()];

  // 4. Add curated highlights ONLY if they are strictly within [hardMinKm, hardMaxKm]!
  for (const seed of CURATED_DESTINATIONS) {
    const d = haversineKm(origin, seed);
    if (d >= hardMinKm && d <= hardMaxKm) {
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

  // 5. Deduplicate & apply IRONCLAD round-trip time gate [minRoundTripMin, maxRoundTripMin]
  const seenNames = new Set<string>();
  const enriched: Destination[] = [];

  for (const raw of candidates) {
    const norm = raw.name.trim().toLowerCase();
    if (seenNames.has(norm)) continue;
    const dist = haversineKm(origin, raw);

    // STRICT HARD CAP: Enforce exact round-trip travel time window (e.g. 2.5h -> 1h 38m .. 2h 48m)
    const oneWayMin = estimateTravelMinutes(dist, transport);
    const roundTripMin = oneWayMin * 2;
    if (roundTripMin < minRoundTripMin || roundTripMin > maxRoundTripMin) continue;

    // For Bahn / ÖPNV, skip pure motorcycle pass / remote mountain-pass entries
    if (
      transport === 'oepnv' &&
      /\b(mopped-pass|passstraße|passhöhe)\b/i.test(`${raw.categoryLabel} ${raw.name}`)
    ) {
      continue;
    }

    // For short walking/cycling radii, skip bare municipality/village articles ("Neubiberg ist eine Gemeinde...")
    if (
      hardMaxKm <= 6 &&
      raw.source === 'wikipedia' &&
      /\bist eine (gemeinde|stadt|markt)|ist ein (ortsteil|stadtteil|gemeindeteil)\b/i.test(raw.description)
    ) {
      continue;
    }

    seenNames.add(norm);
    const brng = bearingDegrees(origin, raw);
    enriched.push({
      ...raw,
      distanceKm: Math.round(dist * 10) / 10,
      bearingDeg: Math.round(brng),
      compassDir: compassDirectionDe(brng),
      estimatedMinutes: oneWayMin,
      isInFog: isPointInFog(raw, fogCircles),
    });
  }

  if (enriched.length > 0) {
    poolCache.set(cacheKey, { timestamp: Date.now(), items: enriched });
  }
  return rankDestinations(enriched, fogCircles, mood, preferDry, minKm, maxKm, targetRoundTripMin);
}

function rankDestinations(
  items: Destination[],
  fogCircles: FogCircle[],
  mood: MoodType,
  preferDry: boolean,
  idealMinKm: number,
  idealMaxKm: number,
  targetRoundTripMin: number
): Destination[] {
  const withFog = items.map((item) => ({
    ...item,
    isInFog: isPointInFog(item, fogCircles),
  }));

  // Enforce strict mood filter whenever matching destinations exist in the time window
  let pool = withFog;
  if (mood === 'unbekannt') {
    const fogOnly = withFog.filter((d) => d.isInFog);
    if (fogOnly.length > 0) pool = fogOnly;
  } else {
    const exactMood = withFog.filter((d) => d.category === mood);
    if (exactMood.length > 0) pool = exactMood;
  }

  // If "Trocken bevorzugen" is active and indoor-friendly options exist, filter to them
  if (preferDry) {
    const dryPool = pool.filter((d) => d.isIndoorFriendly);
    if (dryPool.length > 0) pool = dryPool;
  }

  const scored = pool.map((item) => {
    const inFog = Boolean(item.isInFog);
    let score = Math.random() * 2.0;

    // Prefer destinations closest to the exact target round-trip duration
    const rtDiffRatio = Math.abs(item.estimatedMinutes * 2 - targetRoundTripMin) / Math.max(30, targetRoundTripMin);
    score += Math.max(0, 4.5 - rtDiffRatio * 10);

    // Prefer destinations inside the sweet spot [idealMinKm, idealMaxKm]
    if (item.distanceKm >= idealMinKm && item.distanceKm <= idealMaxKm) {
      score += 2.5;
    }

    // Mood match
    if (mood === 'unbekannt') {
      if (inFog) score += 10;
      else score -= 3;
    } else if (item.category === mood) {
      score += 14;
    } else {
      score -= 3;
    }

    // Novelty bonus for undiscovered areas
    if (inFog) score += 2.0;

    // Rich content bonus
    if (item.imageUrl) score += 2.4;
    if (item.source === 'curated') score += 1.8;
    if (item.description.length > 75) score += 1;

    // Rain / weather awareness
    if (preferDry) {
      if (item.isIndoorFriendly) score += 5.5;
      else score -= 2;
    }

    return { dest: item, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.map((s) => s.dest);
}
