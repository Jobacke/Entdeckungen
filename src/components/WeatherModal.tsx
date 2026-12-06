import { useEffect, useState } from 'react';
import {
  Cloud,
  Droplets,
  Loader2,
  RefreshCw,
  Sparkles,
  Sun,
  Sunrise,
  Sunset,
  Umbrella,
  Wind,
  X,
} from 'lucide-react';
import {
  fetchDetailedWeather,
  type DailyForecastDay,
  type DetailedWeatherReport,
} from '../services/weather';
import type { HomeLocation } from '../types';
import { WeatherIcon } from './WeatherIcon';

interface WeatherModalProps {
  open: boolean;
  home: HomeLocation;
  onClose: () => void;
}

interface ActivityRating {
  emoji: string;
  label: string;
  tone: 'good' | 'caution' | 'poor';
  note: string;
}

function getActivityRatings(report: DetailedWeatherReport): ActivityRating[] {
  const { temperature, windSpeed, windGusts } = report.current;
  const nextRain = Math.max(...report.hourly.slice(0, 6).map((h) => h.rainProbability), 0);

  const mopped: ActivityRating =
    temperature <= 2
      ? {
          emoji: '🏍️',
          label: 'Mopped / Auto',
          tone: 'caution',
          note: 'Frost-/Glättegefahr – fürs Auto ok, Mopped mit Vorsicht',
        }
      : nextRain >= 55 || windGusts >= 50
      ? {
          emoji: '🏍️',
          label: 'Mopped / Auto',
          tone: 'caution',
          note: nextRain >= 55 ? 'Nasse Straßen wahrscheinlich – eher Auto' : 'Kräftige Böen auf freien Strecken',
        }
      : {
          emoji: '🏍️',
          label: 'Mopped / Auto',
          tone: 'good',
          note: 'Trockene Bedingungen & gute Sicht',
        };

  const rad: ActivityRating =
    nextRain >= 55 || windSpeed >= 32
      ? {
          emoji: '🚲',
          label: 'Fahrrad',
          tone: 'poor',
          note: nextRain >= 55 ? 'Regenrisiko hoch' : 'Ordentlicher Gegenwind',
        }
      : temperature <= 4 || nextRain >= 30
      ? {
          emoji: '🚲',
          label: 'Fahrrad',
          tone: 'caution',
          note: temperature <= 4 ? 'Zwiebellook & Handschuhe einpacken' : 'Wechselhaft – leichte Jacke mitnehmen',
        }
      : {
          emoji: '🚲',
          label: 'Fahrrad',
          tone: 'good',
          note: 'Angenehmes Rollwetter',
        };

  const fuss: ActivityRating =
    nextRain >= 65
      ? {
          emoji: '🥾',
          label: 'Zu Fuß',
          tone: 'caution',
          note: 'Schirm oder Regenjacke empfehlenswert',
        }
      : {
          emoji: '🥾',
          label: 'Zu Fuß',
          tone: 'good',
          note:
            temperature <= 3
              ? 'Klare, frische Winterluft – warm anziehen'
              : 'Wunderbar zum Spazieren & Entdecken',
        };

  const oepnv: ActivityRating = {
    emoji: '🚆',
    label: 'Bahn / ÖPNV',
    tone: 'good',
    note: nextRain >= 45 ? 'Ideal heute – trocken ans Ziel' : 'Entspannt unterwegs ohne Parkplatzsuche',
  };

  return [mopped, rad, fuss, oepnv];
}

function getDayBadge(day: DailyForecastDay): { label: string; cls: string } {
  if (day.rainProbabilityMax >= 60 || day.precipitationSum >= 4) {
    return { label: 'Nass', cls: 'bg-sky-100 text-sky-800 border-sky-200' };
  }
  if (day.windSpeedMax >= 38) {
    return { label: 'Windig', cls: 'bg-amber-100 text-amber-800 border-amber-200' };
  }
  if (day.tempMax <= 2) {
    return { label: 'Kalt', cls: 'bg-indigo-50 text-indigo-800 border-indigo-200' };
  }
  if (day.rainProbabilityMax <= 20 && day.tempMax >= 12) {
    return { label: 'Top', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' };
  }
  return { label: 'Gut', cls: 'bg-[#1F4E3D]/10 text-[#1F4E3D] border-[#1F4E3D]/15' };
}

export function WeatherModal({ open, home, onClose }: WeatherModalProps) {
  const [report, setReport] = useState<DetailedWeatherReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    setError(null);
    fetchDetailedWeather(home.lat, home.lon)
      .then((r) => {
        if (active) setReport(r);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Wetterdaten nicht verfügbar.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, home.lat, home.lon]);

  if (!open) return null;

  async function handleRefresh() {
    setLoading(true);
    setError(null);
    try {
      const r = await fetchDetailedWeather(home.lat, home.lon, true);
      setReport(r);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Aktualisierung fehlgeschlagen.');
    } finally {
      setLoading(false);
    }
  }

  const weekMin = report ? Math.min(...report.daily.map((d) => d.tempMin)) : 0;
  const weekMax = report ? Math.max(...report.daily.map((d) => d.tempMax)) : 10;
  const weekSpan = Math.max(1, weekMax - weekMin);
  const ratings = report ? getActivityRatings(report) : [];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-[#FAF7F2] w-full sm:max-w-2xl rounded-t-3xl sm:rounded-3xl shadow-2xl border border-[#1F4E3D]/15 max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#1F4E3D]/10 flex items-center justify-between bg-[#1F4E3D] text-[#FAF7F2]">
          <div className="min-w-0">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#F1C76A]">
              Ausflugs-Wetterbericht
            </div>
            <h2 className="font-display text-lg font-bold truncate">{home.name}</h2>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleRefresh}
              disabled={loading}
              className="w-8 h-8 rounded-full bg-white/12 hover:bg-white/20 flex items-center justify-center transition cursor-pointer disabled:opacity-50"
              title="Wetterdaten aktualisieren"
              aria-label="Wetterdaten aktualisieren"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-white/12 hover:bg-white/20 flex items-center justify-center transition cursor-pointer"
              aria-label="Schließen"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
          {loading && !report ? (
            <div className="py-12 text-center space-y-2.5 text-sm text-[#54635C]">
              <Loader2 className="w-7 h-7 animate-spin text-[#1F4E3D] mx-auto" />
              <p>Stelle individuellen Wetterbericht für {home.name} zusammen…</p>
            </div>
          ) : error && !report ? (
            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-sm">
              {error}
            </div>
          ) : report ? (
            <>
              {/* Current Hero + Compact Metrics */}
              <div className="bg-white rounded-2xl p-4 border border-[#1F4E3D]/12 shadow-xs space-y-3.5">
                <div className="flex items-center justify-between gap-4 flex-wrap">
                  <div className="flex items-center gap-3.5">
                    <div className="w-14 h-14 rounded-2xl bg-[#F7F3EB] border border-[#1F4E3D]/10 flex items-center justify-center shrink-0">
                      <WeatherIcon icon={report.current.icon} className="w-8 h-8" />
                    </div>
                    <div>
                      <div className="flex items-baseline gap-2">
                        <span className="font-display text-3xl sm:text-4xl font-bold text-[#1E2421] leading-none">
                          {report.current.temperature}°C
                        </span>
                        <span className="text-xs font-medium text-[#64746D]">
                          gefühlt {report.current.apparentTemperature}°C
                        </span>
                      </div>
                      <p className="text-sm font-semibold text-[#1F4E3D] mt-1">
                        {report.current.description}
                      </p>
                    </div>
                  </div>

                  {report.bestWindowToday && (
                    <div className="px-3 py-2 rounded-xl bg-[#1F4E3D]/8 border border-[#1F4E3D]/15 text-xs">
                      <div className="font-bold text-[#1F4E3D] flex items-center gap-1">
                        <Sparkles className="w-3.5 h-3.5 text-[#C86D3B]" />
                        <span>Bestes Zeitfenster</span>
                      </div>
                      <div className="text-[#1E2421] font-semibold mt-0.5">
                        {report.bestWindowToday.label}
                      </div>
                      <div className="text-[11px] text-[#54635C]">
                        ca. {report.bestWindowToday.temp}°C · {report.bestWindowToday.rainProb}% ☂️ ·{' '}
                        {report.bestWindowToday.description}
                      </div>
                    </div>
                  )}
                </div>

                {/* 4 Telemetry Tiles */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                  <div className="px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#1F4E3D]/8">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[#6D7B74] flex items-center gap-1">
                      <Wind className="w-3 h-3 text-[#1F4E3D]" /> Wind / Böen
                    </div>
                    <div className="text-xs sm:text-sm font-bold text-[#1E2421] mt-0.5">
                      {report.current.windSpeed} / {report.current.windGusts} km/h
                    </div>
                  </div>
                  <div className="px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#1F4E3D]/8">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[#6D7B74] flex items-center gap-1">
                      <Droplets className="w-3 h-3 text-sky-600" /> Luftfeuchte
                    </div>
                    <div className="text-xs sm:text-sm font-bold text-[#1E2421] mt-0.5">
                      {report.current.humidity}%
                    </div>
                  </div>
                  <div className="px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#1F4E3D]/8">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[#6D7B74] flex items-center gap-1">
                      <Sunrise className="w-3 h-3 text-[#C86D3B]" /> Tageslicht
                    </div>
                    <div className="text-xs sm:text-sm font-bold text-[#1E2421] mt-0.5 flex items-center gap-1">
                      <span>{report.current.sunrise ?? '–'}</span>
                      <span className="text-[#819089]">–</span>
                      <span>{report.current.sunset ?? '–'}</span>
                    </div>
                  </div>
                  <div className="px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#1F4E3D]/8">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[#6D7B74] flex items-center gap-1">
                      <Cloud className="w-3 h-3 text-[#54635C]" /> Wolken · UV
                    </div>
                    <div className="text-xs sm:text-sm font-bold text-[#1E2421] mt-0.5 flex items-center gap-1.5">
                      <span>{report.current.cloudCover}%</span>
                      <span className="text-[#819089]">·</span>
                      <span className="inline-flex items-center gap-0.5">
                        <Sun className="w-3 h-3 text-amber-500" /> {report.current.uvIndexMax}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Tailored Activity Suitability */}
              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#5A6A63] px-0.5">
                  Ausflugs-Einschätzung für heute
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {ratings.map((r) => (
                    <div
                      key={r.label}
                      className="bg-white rounded-2xl px-3.5 py-2.5 border border-[#1F4E3D]/10 flex items-start gap-2.5"
                    >
                      <span className="text-lg leading-none mt-0.5">{r.emoji}</span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold text-[#1E2421]">{r.label}</span>
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              r.tone === 'good'
                                ? 'bg-emerald-500'
                                : r.tone === 'caution'
                                ? 'bg-amber-500'
                                : 'bg-sky-500'
                            }`}
                          />
                        </div>
                        <p className="text-[11px] text-[#54635C] mt-0.5 leading-snug">{r.note}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* 24-Hour Horizontal Strip */}
              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#5A6A63] px-0.5">
                  Stündlicher Verlauf (nächste 24 Std.)
                </h3>
                <div className="bg-white rounded-2xl p-2.5 border border-[#1F4E3D]/10 overflow-x-auto">
                  <div className="flex gap-1.5 min-w-max">
                    {report.hourly.map((h) => (
                      <div
                        key={h.timeIso}
                        className={`w-16 px-2 py-2 rounded-xl text-center flex flex-col items-center gap-1 border ${
                          h.isNow
                            ? 'bg-[#1F4E3D] text-white border-[#1F4E3D]'
                            : 'bg-[#FAF7F2]/80 text-[#1E2421] border-[#1F4E3D]/8'
                        }`}
                        title={`${h.hourLabel}: ${h.temperature}°C, ${h.description}, ${h.rainProbability}% Regen, ${h.windSpeed} km/h Wind`}
                      >
                        <span
                          className={`text-[10px] font-bold ${
                            h.isNow ? 'text-[#F1C76A]' : 'text-[#64746D]'
                          }`}
                        >
                          {h.hourLabel}
                        </span>
                        <WeatherIcon icon={h.icon} className="w-4 h-4" />
                        <span className="text-xs font-bold tabular-nums">{h.temperature}°</span>
                        <span
                          className={`text-[10px] tabular-nums inline-flex items-center gap-0.5 ${
                            h.isNow
                              ? 'text-sky-200'
                              : h.rainProbability >= 35
                              ? 'text-sky-700 font-semibold'
                              : 'text-[#819089]'
                          }`}
                        >
                          <Umbrella className="w-2.5 h-2.5" />
                          {h.rainProbability}%
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* 7-Day Forecast */}
              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#5A6A63] px-0.5">
                  Kommende 7 Tage
                </h3>
                <div className="bg-white rounded-2xl border border-[#1F4E3D]/10 divide-y divide-[#1F4E3D]/8 overflow-hidden">
                  {report.daily.map((d) => {
                    const leftPct = ((d.tempMin - weekMin) / weekSpan) * 100;
                    const widthPct = Math.max(10, ((d.tempMax - d.tempMin) / weekSpan) * 100);
                    const badge = getDayBadge(d);
                    return (
                      <div
                        key={d.dateIso}
                        className={`px-3.5 py-2.5 flex items-center justify-between gap-2 sm:gap-3 text-xs ${
                          d.isToday ? 'bg-[#F7F3EB]/70' : ''
                        }`}
                      >
                        {/* Day & Date */}
                        <div className="w-20 sm:w-24 shrink-0">
                          <div className="font-bold text-[#1E2421]">{d.weekdayShort}</div>
                          <div className="text-[10px] text-[#6D7B74]">{d.dateLabel}</div>
                        </div>

                        {/* Icon + Rain */}
                        <div className="flex items-center gap-2 w-20 sm:w-28 shrink-0">
                          <WeatherIcon icon={d.icon} className="w-4 h-4 shrink-0" />
                          <div className="min-w-0">
                            <div className="text-[11px] font-medium text-sky-700 tabular-nums">
                              {d.rainProbabilityMax}% ☂️
                            </div>
                            <div className="hidden sm:block text-[10px] text-[#6D7B74] truncate">
                              {d.description}
                            </div>
                          </div>
                        </div>

                        {/* Temperature Range Bar */}
                        <div className="flex items-center gap-2 flex-1 max-w-[180px]">
                          <span className="text-[11px] font-semibold text-[#64746D] tabular-nums w-7 text-right">
                            {d.tempMin}°
                          </span>
                          <div className="flex-1 h-1.5 rounded-full bg-[#EFE9DC] relative overflow-hidden">
                            <div
                              className="absolute top-0 bottom-0 rounded-full bg-gradient-to-r from-[#38bdf8] via-[#1F4E3D] to-[#C86D3B]"
                              style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                            />
                          </div>
                          <span className="text-[11px] font-bold text-[#1E2421] tabular-nums w-7">
                            {d.tempMax}°
                          </span>
                        </div>

                        {/* Suitability Badge */}
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between text-[11px] text-[#7A8882] pt-1">
                <span className="inline-flex items-center gap-1">
                  <Sunset className="w-3.5 h-3.5 text-[#C86D3B]" />
                  Live-Daten via Open-Meteo (DWD ICON-D2 / ECMWF)
                </span>
                <span>
                  Stand: {new Date(report.fetchedAt).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr
                </span>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
