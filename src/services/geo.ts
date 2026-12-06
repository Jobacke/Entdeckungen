import type { Coordinates, HomeLocation, TimeBudget, TransportMode } from '../types';

export const DEFAULT_HOME: HomeLocation = {
  name: '85579 Neubiberg',
  region: 'Landkreis München',
  country: 'Deutschland',
  lat: 48.0771,
  lon: 11.65812,
};

export const QUICK_CITIES: HomeLocation[] = [
  { name: '85579 Neubiberg', region: 'Landkreis München', lat: 48.0771, lon: 11.65812 },
  { name: 'München', region: 'Bayern', lat: 48.1351, lon: 11.582 },
  { name: 'Bad Tölz', region: 'Bayern', lat: 47.7604, lon: 11.5567 },
  { name: 'Tegernsee', region: 'Bayern', lat: 47.7099, lon: 11.7568 },
  { name: 'Rosenheim', region: 'Bayern', lat: 47.8561, lon: 12.1289 },
  { name: 'Starnberg', region: 'Bayern', lat: 47.9972, lon: 11.3404 },
  { name: 'Augsburg', region: 'Bayern', lat: 48.3705, lon: 10.8978 },
  { name: 'Nürnberg', region: 'Bayern', lat: 49.4521, lon: 11.0767 },
  { name: 'Freiburg im Breisgau', region: 'Baden-Württemberg', lat: 47.999, lon: 7.8421 },
  { name: 'Stuttgart', region: 'Baden-Württemberg', lat: 48.7758, lon: 9.1829 },
];

/** Haversine distance in km */
export function haversineKm(a: Coordinates, b: Coordinates): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLon = ((b.lon - a.lon) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const sinDLat = Math.sin(dLat / 2);
  const sinDLon = Math.sin(dLon / 2);
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLon * sinDLon;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Bearing in degrees (0 = North, 90 = East) */
export function bearingDegrees(a: Coordinates, b: Coordinates): number {
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const dLon = ((b.lon - a.lon) * Math.PI) / 180;
  const y = Math.sin(dLon) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

export function compassDirectionDe(deg: number): string {
  const dirs = [
    'nördlich',
    'nordöstlich',
    'östlich',
    'südöstlich',
    'südlich',
    'südwestlich',
    'westlich',
    'nordwestlich',
  ];
  const idx = Math.round(deg / 45) % 8;
  return dirs[idx];
}

export const TRANSPORT_ROAD_FACTOR: Record<TransportMode, number> = {
  mopped: 1.32,
  rad: 1.25,
  fuss: 1.25,
  auto_bahn: 1.28,
};

export const TRANSPORT_AVG_SPEED_KMH: Record<TransportMode, number> = {
  mopped: 58,
  rad: 17,
  fuss: 4.5,
  auto_bahn: 62,
};

/** Format hours in German style, e.g. 0.5 -> "0,5 Std.", 2 -> "2 Std.", 2.5 -> "2,5 Std." */
export function formatHoursDe(hours: number): string {
  const rounded = Math.round(hours * 10) / 10;
  return `${Number.isInteger(rounded) ? rounded : rounded.toString().replace('.', ',')} Std.`;
}

/**
 * Ironclad round-trip travel time window (Hin- & Rückweg) for a chosen budget in hours.
 * Example: 2.5h (150 min) -> strictly [98 min (1h 38m), 168 min (2h 48m)].
 * Never returns 25-min strolls or 4-hour hikes for a 2.5h target!
 */
export function getTimeBoundsMinutes(budgetHours: TimeBudget): {
  targetRoundTripMin: number;
  minRoundTripMin: number;
  maxRoundTripMin: number;
} {
  const clampedHours = Math.max(0.5, Math.min(8, budgetHours));
  const targetRoundTripMin = Math.round(clampedHours * 60);
  const minRatio = clampedHours <= 0.5 ? 0.55 : 0.65;
  const maxRatio = clampedHours <= 0.5 ? 1.15 : 1.12;
  const minRoundTripMin = Math.max(12, Math.round(targetRoundTripMin * minRatio));
  const maxRoundTripMin = Math.round(targetRoundTripMin * maxRatio);
  return { targetRoundTripMin, minRoundTripMin, maxRoundTripMin };
}

/**
 * Strictly realistic one-way crow-flies radius range for a ROUND-TRIP (Hin- & Rückweg)
 * derived directly from the exact same speed & roadFactor used by estimateTravelMinutes().
 */
export function getRadiusRange(
  transport: TransportMode,
  budget: TimeBudget
): {
  minKm: number;
  maxKm: number;
  hardMinKm: number;
  hardMaxKm: number;
  targetRoundTripMin: number;
  minRoundTripMin: number;
  maxRoundTripMin: number;
} {
  const { targetRoundTripMin, minRoundTripMin, maxRoundTripMin } = getTimeBoundsMinutes(budget);
  // Straight-line effective km/h = avgSpeed / roadFactor
  const effectiveKmh = TRANSPORT_AVG_SPEED_KMH[transport] / TRANSPORT_ROAD_FACTOR[transport];
  // One-way distance = (roundTripMin / 2) / 60 * effectiveKmh
  const roundTo1 = (v: number) => Math.max(0.2, Math.round(v * 10) / 10);

  const hardMinKm = roundTo1((minRoundTripMin / 120) * effectiveKmh);
  const hardMaxKm = roundTo1((maxRoundTripMin / 120) * effectiveKmh);
  const minKm = roundTo1(((targetRoundTripMin * 0.8) / 120) * effectiveKmh);
  const maxKm = roundTo1(((targetRoundTripMin * 1.05) / 120) * effectiveKmh);

  return {
    minKm,
    maxKm,
    hardMinKm,
    hardMaxKm,
    targetRoundTripMin,
    minRoundTripMin,
    maxRoundTripMin,
  };
}

/** Realistic one-way travel time estimate in minutes */
export function estimateTravelMinutes(distanceKm: number, transport: TransportMode): number {
  const routeKm = distanceKm * TRANSPORT_ROAD_FACTOR[transport];
  return Math.max(4, Math.round((routeKm / TRANSPORT_AVG_SPEED_KMH[transport]) * 60));
}

export function formatMinutes(mins: number): string {
  if (mins < 60) return `ca. ${mins} Min.`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m === 0 ? `ca. ${h} Std.` : `ca. ${h} Std. ${m} Min.`;
}

/** Recommended Fog-of-War reveal radius in km depending on transport */
export function getRevealRadiusKm(transport: TransportMode): number {
  switch (transport) {
    case 'fuss':
      return 3;
    case 'rad':
      return 5;
    case 'mopped':
      return 8;
    case 'auto_bahn':
      return 7;
  }
}

export function buildAppleMapsUrl(lat: number, lon: number, name: string, transport: TransportMode): string {
  const dirflg = transport === 'fuss' ? 'w' : transport === 'rad' ? 'w' : 'd';
  const q = encodeURIComponent(name);
  return `https://maps.apple.com/?daddr=${lat.toFixed(6)},${lon.toFixed(6)}&q=${q}&dirflg=${dirflg}`;
}

export function buildGoogleMapsUrl(lat: number, lon: number, transport: TransportMode): string {
  const modeMap: Record<TransportMode, string> = {
    mopped: 'driving',
    rad: 'bicycling',
    fuss: 'walking',
    auto_bahn: 'driving',
  };
  return `https://www.google.com/maps/dir/?api=1&destination=${lat.toFixed(6)},${lon.toFixed(6)}&travelmode=${modeMap[transport]}`;
}

/** Search cities via Open-Meteo Geocoding API (free, no key, fast, German language) */
export async function searchLocations(query: string): Promise<HomeLocation[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(trimmed)}&count=8&language=de&format=json`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('Ortssuche fehlgeschlagen');
  const data = await res.json();
  if (!Array.isArray(data.results)) return [];
  return data.results.map((r: {
    name: string;
    admin1?: string;
    admin2?: string;
    country?: string;
    latitude: number;
    longitude: number;
  }) => ({
    name: r.name,
    region: r.admin2 || r.admin1 || r.country,
    country: r.country,
    lat: r.latitude,
    lon: r.longitude,
  }));
}

/** Reverse geocode coordinates into place name, Landkreis/Region, Bundesland */
export async function reverseGeocode(lat: number, lon: number): Promise<{
  name: string;
  region?: string;
  state?: string;
}> {
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat.toFixed(5)}&lon=${lon.toFixed(5)}&accept-language=de&zoom=12`;
    const res = await fetch(url, {
      headers: {
        Accept: 'application/json',
      },
    });
    if (!res.ok) throw new Error('Nominatim unavailable');
    const data = await res.json();
    const addr = data.address || {};
    const name =
      addr.village ||
      addr.town ||
      addr.city ||
      addr.municipality ||
      addr.suburb ||
      data.name ||
      'Mein Standort';
    const region = addr.county || addr.state_district || addr.city || addr.town;
    const state = addr.state;
    return { name, region, state };
  } catch {
    return { name: `${lat.toFixed(3)}°N, ${lon.toFixed(3)}°E` };
  }
}

/** Request browser GPS location */
export function getCurrentGpsPosition(): Promise<Coordinates> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('Standortbestimmung wird von diesem Browser nicht unterstützt.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lon: pos.coords.longitude }),
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          reject(new Error('Standortzugriff wurde nicht erlaubt. Du kannst deinen Ort stattdessen eintippen.'));
        } else {
          reject(new Error('Standort konnte gerade nicht ermittelt werden.'));
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  });
}
