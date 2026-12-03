import type { TimeBudget, WeatherInfo } from '../types';

function decodeWmoCode(code: number): { description: string; icon: WeatherInfo['icon'] } {
  if (code === 0) return { description: 'Klar & sonnig', icon: 'sun' };
  if (code === 1) return { description: 'Überwiegend sonnig', icon: 'sun' };
  if (code === 2) return { description: 'Leicht bewölkt', icon: 'partly-cloudy' };
  if (code === 3) return { description: 'Bewölkt', icon: 'cloudy' };
  if (code === 45 || code === 48) return { description: 'Neblig', icon: 'fog' };
  if (code >= 51 && code <= 57) return { description: 'Nieselregen', icon: 'drizzle' };
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) {
    return { description: code >= 63 || code >= 81 ? 'Kräftiger Regen' : 'Leichter Regen', icon: 'rain' };
  }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return { description: 'Schneefall', icon: 'snow' };
  }
  if (code >= 95) return { description: 'Gewitter', icon: 'storm' };
  return { description: 'Wechselhaft', icon: 'partly-cloudy' };
}

const weatherCache = new Map<string, WeatherInfo>();

export async function fetchLiveWeather(
  lat: number,
  lon: number,
  budget: TimeBudget = 'halbtag'
): Promise<WeatherInfo> {
  const key = `${lat.toFixed(2)}_${lon.toFixed(2)}_${budget}`;
  const cached = weatherCache.get(key);
  if (cached && Date.now() - cached.fetchedAt < 10 * 60 * 1000) {
    return cached;
  }

  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}` +
    `&current=temperature_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m,is_day` +
    `&hourly=precipitation_probability,precipitation` +
    `&daily=sunset` +
    `&forecast_days=1&timezone=auto`;

  const res = await fetch(url);
  if (!res.ok) throw new Error('Wetterdaten konnten nicht geladen werden');
  const data = await res.json();

  const current = data.current || {};
  const hourly = data.hourly || {};
  const daily = data.daily || {};

  // Find current hour index and look ahead based on time budget
  const hoursAhead = budget === '1h' ? 2 : budget === 'halbtag' ? 5 : 8;
  const nowIsoPrefix = typeof current.time === 'string' ? current.time.slice(0, 13) : '';
  const times: string[] = Array.isArray(hourly.time) ? hourly.time : [];
  let startIdx = times.findIndex((t) => t.startsWith(nowIsoPrefix));
  if (startIdx < 0) startIdx = new Date().getHours();

  const probs: number[] = Array.isArray(hourly.precipitation_probability)
    ? hourly.precipitation_probability.slice(startIdx, startIdx + hoursAhead)
    : [];
  const maxRainProb = probs.length > 0 ? Math.max(...probs.map((p) => Number(p) || 0)) : 0;

  const sunsetRaw: string | undefined = Array.isArray(daily.sunset) ? daily.sunset[0] : undefined;
  const sunset = sunsetRaw && sunsetRaw.includes('T') ? sunsetRaw.split('T')[1].slice(0, 5) : undefined;

  const decoded = decodeWmoCode(Number(current.weather_code ?? 2));
  const info: WeatherInfo = {
    temperature: Math.round(Number(current.temperature_2m ?? 12)),
    apparentTemperature: Math.round(Number(current.apparent_temperature ?? 11)),
    windSpeed: Math.round(Number(current.wind_speed_10m ?? 8)),
    weatherCode: Number(current.weather_code ?? 2),
    description: decoded.description,
    icon: decoded.icon,
    rainProbability: Math.round(maxRainProb),
    precipitationMm: Number(current.precipitation ?? 0),
    sunset,
    isDay: current.is_day !== 0,
    fetchedAt: Date.now(),
  };

  weatherCache.set(key, info);
  return info;
}

export function getWeatherAdvice(weather: WeatherInfo): {
  tone: 'good' | 'caution' | 'rain';
  headline: string;
  tip: string;
} {
  if (weather.rainProbability >= 55 || weather.icon === 'rain' || weather.icon === 'storm') {
    return {
      tone: 'rain',
      headline: `Regenrisiko ${weather.rainProbability}% – lieber trocken planen`,
      tip: 'Wir bevorzugen gemütliche Cafés, Museen & wetterfeste Einkehr-Ziele für dich.',
    };
  }
  if (weather.rainProbability >= 30 || weather.windSpeed >= 32 || weather.icon === 'drizzle') {
    return {
      tone: 'caution',
      headline: `Wechselhaft (${weather.rainProbability}% Regenrisiko)`,
      tip: weather.windSpeed >= 32
        ? 'Etwas windig heute – Jacke einpacken, besonders auf Mopped oder Rad.'
        : 'Ein Schirm oder eine Regenjacke im Gepäck schadet heute nicht.',
    };
  }
  return {
    tone: 'good',
    headline: 'Bestes Entdecker-Wetter!',
    tip: weather.sunset
      ? `Trocken & angenehm – Sonnenuntergang heute um ${weather.sunset} Uhr.`
      : 'Raus an die frische Luft – die Bedingungen sehen super aus!',
  };
}
