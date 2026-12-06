export type TransportMode = 'mopped' | 'rad' | 'fuss' | 'auto_bahn';

/** Round-trip travel time budget in hours (e.g. 0.5 .. 8.0 in 0.5h steps) */
export type TimeBudget = number;

export type MoodType = 'aussicht' | 'kaffee' | 'kultur' | 'unbekannt';

export type AppTab = 'planen' | 'gluecksrad' | 'karte' | 'tagebuch';

export interface Coordinates {
  lat: number;
  lon: number;
}

export interface HomeLocation extends Coordinates {
  name: string;
  region?: string;
  country?: string;
  isGps?: boolean;
}

export interface WeatherInfo {
  temperature: number;
  apparentTemperature: number;
  windSpeed: number;
  weatherCode: number;
  description: string;
  icon: 'sun' | 'partly-cloudy' | 'cloudy' | 'fog' | 'drizzle' | 'rain' | 'snow' | 'storm';
  rainProbability: number; // max probability in relevant next hours (0-100)
  precipitationMm: number;
  sunset?: string; // HH:MM
  isDay: boolean;
  fetchedAt: number;
}

export interface Destination {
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
  distanceKm: number;
  bearingDeg: number;
  compassDir: string;
  estimatedMinutes: number;
  isIndoorFriendly: boolean;
  isInFog?: boolean;
}

export interface FogCircle {
  id: string;
  lat: number;
  lon: number;
  radiusKm: number;
  createdAt: string;
  source: 'visit' | 'scratch' | 'gps' | 'home';
  label?: string;
}

export interface VisitedPlace {
  id: string;
  name: string;
  lat: number;
  lon: number;
  visitedAt: string; // ISO string
  category: MoodType;
  transport: TransportMode;
  note: string;
  rating: number; // 1-5
  region?: string; // Landkreis / Stadt
  state?: string; // Bundesland
  weatherSummary?: string;
  wasRainy?: boolean;
  radiusKm: number;
}

export interface BadgeDef {
  id: string;
  title: string;
  description: string;
  emoji: string;
  unlocked: boolean;
  progressText?: string;
}
