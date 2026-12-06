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
  budget: TimeBudget = 2.5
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

  // Find current hour index and look ahead based on time budget (hours)
  const hoursAhead = Math.max(2, Math.min(10, Math.ceil(budget + 1)));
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

export interface HourlyForecastPoint {
  timeIso: string;
  hourLabel: string;
  temperature: number;
  rainProbability: number;
  precipitationMm: number;
  windSpeed: number;
  icon: WeatherInfo['icon'];
  description: string;
  isNow: boolean;
}

export interface DailyForecastDay {
  dateIso: string;
  weekdayShort: string;
  dateLabel: string;
  tempMin: number;
  tempMax: number;
  rainProbabilityMax: number;
  precipitationSum: number;
  windSpeedMax: number;
  sunrise?: string;
  sunset?: string;
  uvIndexMax: number;
  icon: WeatherInfo['icon'];
  description: string;
  isToday: boolean;
}

export interface DetailedWeatherReport {
  current: {
    temperature: number;
    apparentTemperature: number;
    humidity: number;
    windSpeed: number;
    windGusts: number;
    cloudCover: number;
    description: string;
    icon: WeatherInfo['icon'];
    isDay: boolean;
    sunrise?: string;
    sunset?: string;
    uvIndexMax: number;
  };
  hourly: HourlyForecastPoint[];
  daily: DailyForecastDay[];
  bestWindowToday: {
    label: string;
    temp: number;
    rainProb: number;
    description: string;
  } | null;
  fetchedAt: number;
}

const detailedWeatherCache = new Map<string, DetailedWeatherReport>();

const WEEKDAYS_DE = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];

export async function fetchDetailedWeather(
  lat: number,
  lon: number,
  forceRefresh = false
): Promise<DetailedWeatherReport> {
  const key = `${lat.toFixed(2)}_${lon.toFixed(2)}`;
  const cached = detailedWeatherCache.get(key);
  if (!forceRefresh && cached && Date.now() - cached.fetchedAt < 10 * 60 * 1000) {
    return cached;
  }

  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}` +
    `&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,cloud_cover,wind_speed_10m,wind_gusts_10m,is_day` +
    `&hourly=temperature_2m,precipitation_probability,precipitation,weather_code,wind_speed_10m` +
    `&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_sum,precipitation_probability_max,wind_speed_10m_max` +
    `&forecast_days=7&timezone=auto`;

  const res = await fetch(url);
  if (!res.ok) throw new Error('Ausführlicher Wetterbericht konnte nicht geladen werden');
  const data = await res.json();

  const current = data.current || {};
  const hourly = data.hourly || {};
  const daily = data.daily || {};

  const curDecoded = decodeWmoCode(Number(current.weather_code ?? 2));
  const nowIsoPrefix = typeof current.time === 'string' ? current.time.slice(0, 13) : '';

  const hTimes: string[] = Array.isArray(hourly.time) ? hourly.time : [];
  let startIdx = hTimes.findIndex((t) => t.startsWith(nowIsoPrefix));
  if (startIdx < 0) startIdx = new Date().getHours();

  const hourlyPoints: HourlyForecastPoint[] = [];
  for (let i = startIdx; i < Math.min(hTimes.length, startIdx + 24); i++) {
    const iso = hTimes[i];
    const hourStr = iso && iso.includes('T') ? iso.split('T')[1].slice(0, 5) : `${i % 24}:00`;
    const dec = decodeWmoCode(Number(hourly.weather_code?.[i] ?? 2));
    hourlyPoints.push({
      timeIso: iso,
      hourLabel: i === startIdx ? 'Jetzt' : hourStr,
      temperature: Math.round(Number(hourly.temperature_2m?.[i] ?? 0)),
      rainProbability: Math.round(Number(hourly.precipitation_probability?.[i] ?? 0)),
      precipitationMm: Math.round(Number(hourly.precipitation?.[i] ?? 0) * 10) / 10,
      windSpeed: Math.round(Number(hourly.wind_speed_10m?.[i] ?? 0)),
      icon: dec.icon,
      description: dec.description,
      isNow: i === startIdx,
    });
  }

  // Find best 3-hour daytime window in the upcoming 24h (between 08:00 and 19:00)
  let bestWindowToday: DetailedWeatherReport['bestWindowToday'] = null;
  let bestScore = -Infinity;
  for (let i = 0; i <= hourlyPoints.length - 3; i++) {
    const slice = hourlyPoints.slice(i, i + 3);
    const firstHour = Number(slice[0].timeIso.split('T')[1]?.slice(0, 2) ?? 12);
    if (firstHour < 8 || firstHour > 17) continue;
    const avgTemp = slice.reduce((acc, p) => acc + p.temperature, 0) / 3;
    const maxRain = Math.max(...slice.map((p) => p.rainProbability));
    const avgWind = slice.reduce((acc, p) => acc + p.windSpeed, 0) / 3;
    const score = (100 - maxRain) * 2 + avgTemp * 1.6 - avgWind * 0.6;
    if (score > bestScore) {
      bestScore = score;
      const startH = slice[0].timeIso.split('T')[1]?.slice(0, 5) ?? slice[0].hourLabel;
      const endHourNum = (firstHour + 3) % 24;
      const endH = `${String(endHourNum).padStart(2, '0')}:00`;
      const isTomorrow = slice[0].timeIso.slice(0, 10) !== hTimes[startIdx]?.slice(0, 10);
      bestWindowToday = {
        label: `${isTomorrow ? 'Morgen ' : ''}${startH} – ${endH} Uhr`,
        temp: Math.round(avgTemp),
        rainProb: maxRain,
        description: slice[1].description,
      };
    }
  }

  const dTimes: string[] = Array.isArray(daily.time) ? daily.time : [];
  const dailyList: DailyForecastDay[] = dTimes.map((iso, idx) => {
    const [y, m, d] = iso.split('-').map(Number);
    const dt = new Date(y, (m || 1) - 1, d || 1);
    const dec = decodeWmoCode(Number(daily.weather_code?.[idx] ?? 2));
    const srRaw: string | undefined = daily.sunrise?.[idx];
    const ssRaw: string | undefined = daily.sunset?.[idx];
    return {
      dateIso: iso,
      weekdayShort: idx === 0 ? 'Heute' : idx === 1 ? 'Morgen' : WEEKDAYS_DE[dt.getDay()],
      dateLabel: `${String(d || 1).padStart(2, '0')}.${String(m || 1).padStart(2, '0')}.`,
      tempMin: Math.round(Number(daily.temperature_2m_min?.[idx] ?? 0)),
      tempMax: Math.round(Number(daily.temperature_2m_max?.[idx] ?? 0)),
      rainProbabilityMax: Math.round(Number(daily.precipitation_probability_max?.[idx] ?? 0)),
      precipitationSum: Math.round(Number(daily.precipitation_sum?.[idx] ?? 0) * 10) / 10,
      windSpeedMax: Math.round(Number(daily.wind_speed_10m_max?.[idx] ?? 0)),
      sunrise: srRaw && srRaw.includes('T') ? srRaw.split('T')[1].slice(0, 5) : undefined,
      sunset: ssRaw && ssRaw.includes('T') ? ssRaw.split('T')[1].slice(0, 5) : undefined,
      uvIndexMax: Math.round(Number(daily.uv_index_max?.[idx] ?? 0)),
      icon: dec.icon,
      description: dec.description,
      isToday: idx === 0,
    };
  });

  const report: DetailedWeatherReport = {
    current: {
      temperature: Math.round(Number(current.temperature_2m ?? 0)),
      apparentTemperature: Math.round(Number(current.apparent_temperature ?? 0)),
      humidity: Math.round(Number(current.relative_humidity_2m ?? 0)),
      windSpeed: Math.round(Number(current.wind_speed_10m ?? 0)),
      windGusts: Math.round(Number(current.wind_gusts_10m ?? 0)),
      cloudCover: Math.round(Number(current.cloud_cover ?? 0)),
      description: curDecoded.description,
      icon: curDecoded.icon,
      isDay: current.is_day !== 0,
      sunrise: dailyList[0]?.sunrise,
      sunset: dailyList[0]?.sunset,
      uvIndexMax: dailyList[0]?.uvIndexMax ?? 0,
    },
    hourly: hourlyPoints,
    daily: dailyList,
    bestWindowToday,
    fetchedAt: Date.now(),
  };

  detailedWeatherCache.set(key, report);
  return report;
}
