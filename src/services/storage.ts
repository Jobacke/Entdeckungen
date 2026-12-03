import type { BadgeDef, FogCircle, HomeLocation, VisitedPlace } from '../types';
import { DEFAULT_HOME } from './geo';

const KEYS = {
  home: 'entdecker_home_v1',
  visits: 'entdecker_visits_v1',
  fog: 'entdecker_fog_v1',
  sound: 'entdecker_sound_v1',
};

export function loadHomeLocation(): HomeLocation {
  try {
    const raw = localStorage.getItem(KEYS.home);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (typeof parsed.lat === 'number' && typeof parsed.lon === 'number' && parsed.name) {
        // Migrate old v1.0.0 placeholder default automatically to 85579 Neubiberg
        if (parsed.name === 'Freiburg im Breisgau') {
          saveHomeLocation(DEFAULT_HOME);
          return DEFAULT_HOME;
        }
        return parsed;
      }
    }
  } catch {
    // ignore
  }
  return DEFAULT_HOME;
}

export function saveHomeLocation(home: HomeLocation): void {
  localStorage.setItem(KEYS.home, JSON.stringify(home));
}

export function loadVisitedPlaces(): VisitedPlace[] {
  try {
    const raw = localStorage.getItem(KEYS.visits);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return [];
}

export function saveVisitedPlaces(places: VisitedPlace[]): void {
  localStorage.setItem(KEYS.visits, JSON.stringify(places));
}

export function loadFogCircles(home: HomeLocation): FogCircle[] {
  try {
    const raw = localStorage.getItem(KEYS.fog);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        // Keep home-origin synced when default home migrated to Neubiberg
        const migrated = parsed.map((c: FogCircle) =>
          c.id === 'home-origin' && c.label === 'Freiburg im Breisgau'
            ? { ...c, lat: home.lat, lon: home.lon, label: home.name }
            : c
        );
        saveFogCircles(migrated);
        return migrated;
      }
    }
  } catch {
    // ignore
  }
  // Start with a cozy 4 km revealed home circle so the map starts alive
  const initial: FogCircle[] = [
    {
      id: 'home-origin',
      lat: home.lat,
      lon: home.lon,
      radiusKm: 4,
      createdAt: new Date().toISOString(),
      source: 'home',
      label: home.name,
    },
  ];
  saveFogCircles(initial);
  return initial;
}

export function saveFogCircles(circles: FogCircle[]): void {
  localStorage.setItem(KEYS.fog, JSON.stringify(circles));
}

export function loadSoundEnabled(): boolean {
  const raw = localStorage.getItem(KEYS.sound);
  return raw === null ? true : raw === 'true';
}

export function saveSoundEnabled(enabled: boolean): void {
  localStorage.setItem(KEYS.sound, String(enabled));
}

/** Compute approximate unique revealed area in km² using a quick Monte Carlo / grid union estimate */
export function estimateRevealedAreaKm2(circles: FogCircle[]): number {
  if (circles.length === 0) return 0;
  // Simple overlap-aware approximation: sum individual areas with mild overlap discount for close centers
  let total = 0;
  for (let i = 0; i < circles.length; i++) {
    const c = circles[i];
    const area = Math.PI * c.radiusKm * c.radiusKm;
    let overlapFactor = 1;
    for (let j = 0; j < i; j++) {
      const prev = circles[j];
      const dLat = (c.lat - prev.lat) * 111.32;
      const dLon = (c.lon - prev.lon) * 111.32 * Math.cos((c.lat * Math.PI) / 180);
      const dist = Math.hypot(dLat, dLon);
      if (dist < c.radiusKm + prev.radiusKm) {
        const ratio = Math.max(0, 1 - dist / (c.radiusKm + prev.radiusKm));
        overlapFactor *= 1 - ratio * 0.65;
      }
    }
    total += area * Math.max(0.08, overlapFactor);
  }
  return Math.round(total);
}

export function getExplorerRank(visitCount: number, areaKm2: number): {
  title: string;
  emoji: string;
  nextGoal: string;
} {
  if (visitCount >= 25 || areaKm2 >= 2500) {
    return { title: 'Landkarten-Legende', emoji: '👑', nextGoal: 'Du kennst jede Kurve & jeden Ausblick!' };
  }
  if (visitCount >= 12 || areaKm2 >= 1100) {
    return { title: 'Kurven- & Kompass-Meister', emoji: '🧭', nextGoal: 'Noch bis 25 Ziele zur Landkarten-Legende' };
  }
  if (visitCount >= 5 || areaKm2 >= 450) {
    return { title: 'Heimat-Pfadfinder', emoji: '🗺️', nextGoal: `Noch ${Math.max(1, 12 - visitCount)} Ziele bis zum Meister` };
  }
  if (visitCount >= 1) {
    return { title: 'Spontan-Entdecker', emoji: '🎒', nextGoal: `Noch ${Math.max(1, 5 - visitCount)} Ziele bis zum Heimat-Pfadfinder` };
  }
  return { title: 'Neugieriger Aufbrecher', emoji: '🌅', nextGoal: 'Rubbel dein erstes Ziel auf der Karte frei!' };
}

export function computeBadges(visits: VisitedPlace[], fogCircles: FogCircle[]): BadgeDef[] {
  const uniqueRegions = new Set(visits.map((v) => v.region).filter(Boolean));
  const kaffeeCount = visits.filter((v) => v.category === 'kaffee').length;
  const aussichtCount = visits.filter((v) => v.category === 'aussicht').length;
  const kulturCount = visits.filter((v) => v.category === 'kultur').length;
  const moppedCount = visits.filter((v) => v.transport === 'mopped').length;
  const rainyCount = visits.filter((v) => v.wasRainy).length;
  const area = estimateRevealedAreaKm2(fogCircles);

  return [
    {
      id: 'first-trip',
      title: 'Erster Ausflug',
      description: 'Deinen allerersten Ort besucht und freigerubbelt.',
      emoji: '🎉',
      unlocked: visits.length >= 1,
      progressText: `${Math.min(visits.length, 1)}/1`,
    },
    {
      id: 'kaffee-kenner',
      title: 'Kaffee- & Kuchen-Kenner',
      description: '3 gemütliche Einkehr- oder Café-Ziele entdeckt.',
      emoji: '☕',
      unlocked: kaffeeCount >= 3,
      progressText: `${Math.min(kaffeeCount, 3)}/3`,
    },
    {
      id: 'gipfelstuermer',
      title: 'Aussichts-Sammler',
      description: '3 Aussichtspunkte, Türme oder Panoramen besucht.',
      emoji: '🏔️',
      unlocked: aussichtCount >= 3,
      progressText: `${Math.min(aussichtCount, 3)}/3`,
    },
    {
      id: 'kulturfreund',
      title: 'Kultur-Entdecker',
      description: '3 Burgen, Schlösser, Klöster oder Museen erkundet.',
      emoji: '🏛️',
      unlocked: kulturCount >= 3,
      progressText: `${Math.min(kulturCount, 3)}/3`,
    },
    {
      id: 'kurvenkoenig',
      title: 'Mopped-Freiheit',
      description: '3 spontane Ausfahrten mit dem Mopped unternommen.',
      emoji: '🏍️',
      unlocked: moppedCount >= 3,
      progressText: `${Math.min(moppedCount, 3)}/3`,
    },
    {
      id: 'regionensammler',
      title: 'Regionen-Sammler',
      description: 'Orte in 3 verschiedenen Landkreisen oder Regionen besucht.',
      emoji: '🗺️',
      unlocked: uniqueRegions.size >= 3,
      progressText: `${Math.min(uniqueRegions.size, 3)}/3`,
    },
    {
      id: 'nebellichter',
      title: 'Nebel-Lichter',
      description: 'Mehr als 500 km² deiner persönlichen Karte freigerubbelt.',
      emoji: '✨',
      unlocked: area >= 500,
      progressText: `${Math.min(area, 500)}/500 km²`,
    },
    {
      id: 'regentrotzer',
      title: 'Kein Zucker-Entdecker',
      description: 'Auch bei Regenrisiko spontan losgezogen.',
      emoji: '☔',
      unlocked: rainyCount >= 1,
      progressText: `${Math.min(rainyCount, 1)}/1`,
    },
  ];
}

export interface BackupPayload {
  app: 'entdecker-karte';
  exportedAt: string;
  home: HomeLocation;
  visits: VisitedPlace[];
  fogCircles: FogCircle[];
}

export function createBackupJson(
  home: HomeLocation,
  visits: VisitedPlace[],
  fogCircles: FogCircle[]
): string {
  const payload: BackupPayload = {
    app: 'entdecker-karte',
    exportedAt: new Date().toISOString(),
    home,
    visits,
    fogCircles,
  };
  return JSON.stringify(payload, null, 2);
}

export function parseBackupJson(raw: string): BackupPayload {
  const data = JSON.parse(raw);
  if (data?.app !== 'entdecker-karte' || !Array.isArray(data.visits) || !Array.isArray(data.fogCircles)) {
    throw new Error('Diese Datei ist kein gültiges Entdecker-Karte-Backup.');
  }
  return data as BackupPayload;
}
