import type { Coordinates, HomeLocation, TimeBudget, TransportMode } from '../types';

export const DEFAULT_HOME: HomeLocation = {
  name: 'Freiburg im Breisgau',
  region: 'Baden-Württemberg',
  country: 'Deutschland',
  lat: 47.999,
  lon: 7.8421,
};

export const QUICK_CITIES: HomeLocation[] = [
  { name: 'Freiburg im Breisgau', region: 'Baden-Württemberg', lat: 47.999, lon: 7.8421 },
  { name: 'München', region: 'Bayern', lat: 48.1351, lon: 11.582 },
  { name: 'Stuttgart', region: 'Baden-Württemberg', lat: 48.7758, lon: 9.1829 },
  { name: 'Heidelberg', region: 'Baden-Württemberg', lat: 49.3988, lon: 8.6724 },
  { name: 'Köln', region: 'Nordrhein-Westfalen', lat: 50.9375, lon: 6.9603 },
  { name: 'Frankfurt am Main', region: 'Hessen', lat: 50.1109, lon: 8.6821 },
  { name: 'Hamburg', region: 'Hamburg', lat: 53.5511, lon: 9.9937 },
  { name: 'Berlin', region: 'Berlin', lat: 52.52, lon: 13.405 },
  { name: 'Dresden', region: 'Sachsen', lat: 51.0504, lon: 13.7373 },
  { name: 'Nürnberg', region: 'Bayern', lat: 49.4521, lon: 11.0767 },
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

/** Radius range (minKm, maxKm) for one-way trip given transport & budget */
export function getRadiusRange(transport: TransportMode, budget: TimeBudget): { minKm: number; maxKm: number } {
  const table: Record<TransportMode, Record<TimeBudget, { minKm: number; maxKm: number }>> = {
    mopped: {
      '1h': { minKm: 8, maxKm: 28 },
      halbtag: { minKm: 22, maxKm: 75 },
      ganztag: { minKm: 55, maxKm: 155 },
    },
    rad: {
      '1h': { minKm: 2.5, maxKm: 9 },
      halbtag: { minKm: 8, maxKm: 26 },
      ganztag: { minKm: 20, maxKm: 52 },
    },
    fuss: {
      '1h': { minKm: 0.5, maxKm: 2.8 },
      halbtag: { minKm: 2, maxKm: 7.5 },
      ganztag: { minKm: 5, maxKm: 14 },
    },
    auto_bahn: {
      '1h': { minKm: 6, maxKm: 25 },
      halbtag: { minKm: 18, maxKm: 68 },
      ganztag: { minKm: 50, maxKm: 145 },
    },
  };
  return table[transport][budget];
}

/** Realistic one-way travel time estimate in minutes */
export function estimateTravelMinutes(distanceKm: number, transport: TransportMode): number {
  const roadFactor: Record<TransportMode, number> = {
    mopped: 1.32,
    rad: 1.25,
    fuss: 1.25,
    auto_bahn: 1.28,
  };
  const avgSpeedKmh: Record<TransportMode, number> = {
    mopped: 58,
    rad: 17,
    fuss: 4.5,
    auto_bahn: 62,
  };
  const routeKm = distanceKm * roadFactor[transport];
  return Math.max(4, Math.round((routeKm / avgSpeedKmh[transport]) * 60));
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
