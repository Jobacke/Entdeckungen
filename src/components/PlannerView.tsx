import { useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  Bike,
  Car,
  Coffee,
  Compass,
  Dices,
  Footprints,
  Landmark,
  Loader2,
  Mountain,
  RefreshCw,
  Sparkles,
  Sunset,
  Umbrella,
  Wind,
} from 'lucide-react';
import { getRadiusRange } from '../services/geo';
import { getWeatherAdvice } from '../services/weather';
import type {
  Destination,
  HomeLocation,
  MoodType,
  TimeBudget,
  TransportMode,
  VisitedPlace,
  WeatherInfo,
} from '../types';
import { DestinationCard } from './DestinationCard';
import { WeatherIcon } from './WeatherIcon';

interface PlannerViewProps {
  home: HomeLocation;
  weather: WeatherInfo | null;
  weatherLoading: boolean;
  transport: TransportMode;
  budget: TimeBudget;
  mood: MoodType;
  preferDry: boolean;
  destinations: Destination[];
  currentIndex: number;
  loadingDestinations: boolean;
  visits: VisitedPlace[];
  onChangeTransport: (t: TransportMode) => void;
  onChangeBudget: (b: TimeBudget) => void;
  onChangeMood: (m: MoodType) => void;
  onTogglePreferDry: (v: boolean) => void;
  onSearch: (forceRefresh?: boolean) => void;
  onSelectIndex: (idx: number) => void;
  onOpenWheel: () => void;
  onShowOnMap: (dest: Destination) => void;
  onMarkVisited: (dest: Destination, destWeather: WeatherInfo | null) => void;
}

const TRANSPORT_OPTIONS: Array<{
  id: TransportMode;
  label: string;
  sub: string;
  emoji: string;
  icon: typeof Bike;
}> = [
  { id: 'mopped', label: 'Mopped', sub: 'Kurven & Freiheit', emoji: '🏍️', icon: Compass },
  { id: 'rad', label: 'Fahrrad', sub: 'Rad & E-Bike', emoji: '🚲', icon: Bike },
  { id: 'fuss', label: 'Zu Fuß', sub: 'Spazieren & Wandern', emoji: '🥾', icon: Footprints },
  { id: 'auto_bahn', label: 'Auto / Bahn', sub: 'Entspannt ans Ziel', emoji: '🚗', icon: Car },
];

const BUDGET_OPTIONS: Array<{ id: TimeBudget; label: string; sub: string }> = [
  { id: '1h', label: '1 Stunde', sub: 'Kurz raus' },
  { id: 'halbtag', label: 'Halbtag', sub: '2–4 Std.' },
  { id: 'ganztag', label: 'Ganztag', sub: 'Tagesausflug' },
];

const MOOD_OPTIONS: Array<{
  id: MoodType;
  label: string;
  sub: string;
  icon: typeof Mountain;
}> = [
  { id: 'aussicht', label: 'Aussicht', sub: 'Türme, Gipfel, Blick', icon: Mountain },
  { id: 'kaffee', label: 'Kaffee & Kuchen', sub: 'Cafés & Biergärten', icon: Coffee },
  { id: 'kultur', label: 'Kultur', sub: 'Burgen, Klöster, Museen', icon: Landmark },
  { id: 'unbekannt', label: 'Noch nie gewesen', sub: 'Direkt in den Nebel!', icon: Sparkles },
];

type SortOrder = 'best' | 'distance' | 'fog';

export function PlannerView({
  home,
  weather,
  weatherLoading,
  transport,
  budget,
  mood,
  preferDry,
  destinations,
  currentIndex,
  loadingDestinations,
  visits,
  onChangeTransport,
  onChangeBudget,
  onChangeMood,
  onTogglePreferDry,
  onSearch,
  onSelectIndex,
  onOpenWheel,
  onShowOnMap,
  onMarkVisited,
}: PlannerViewProps) {
  const [showAlternatives, setShowAlternatives] = useState(false);
  const [sortOrder, setSortOrder] = useState<SortOrder>('best');
  const activeCardRef = useRef<HTMLDivElement | null>(null);
  const advice = weather ? getWeatherAdvice(weather) : null;
  const radius = getRadiusRange(transport, budget);

  const sortedDestinations = useMemo(() => {
    if (sortOrder === 'best') return destinations;
    const copy = [...destinations];
    if (sortOrder === 'distance') {
      copy.sort((a, b) => a.distanceKm - b.distanceKm);
    } else if (sortOrder === 'fog') {
      copy.sort((a, b) => {
        const fogDiff = (b.isInFog ? 1 : 0) - (a.isInFog ? 1 : 0);
        return fogDiff !== 0 ? fogDiff : a.distanceKm - b.distanceKm;
      });
    }
    return copy;
  }, [destinations, sortOrder]);

  const safeIndex = sortedDestinations.length > 0 ? Math.min(currentIndex, sortedDestinations.length - 1) : 0;
  const currentDest = sortedDestinations[safeIndex] || null;

  const isVisited = (dest: Destination) =>
    visits.some(
      (v) =>
        v.name.toLowerCase() === dest.name.toLowerCase() ||
        (Math.abs(v.lat - dest.lat) < 0.004 && Math.abs(v.lon - dest.lon) < 0.004)
    );

  return (
    <div className="space-y-5">
      {/* Live Weather Banner */}
      <section
        className={`rounded-3xl p-4 sm:p-5 border shadow-xs transition ${
          advice?.tone === 'rain'
            ? 'bg-sky-50/90 border-sky-200'
            : advice?.tone === 'caution'
            ? 'bg-amber-50/90 border-amber-200'
            : 'bg-[#FFFDF9] border-[#1F4E3D]/15'
        }`}
      >
        {weatherLoading && !weather ? (
          <div className="flex items-center gap-3 text-sm text-[#54635C]">
            <Loader2 className="w-5 h-5 animate-spin text-[#1F4E3D]" />
            <span>Live-Wetter für {home.name} wird geprüft…</span>
          </div>
        ) : weather && advice ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-white border border-[#1F4E3D]/10 shadow-xs flex items-center justify-center shrink-0">
                <WeatherIcon icon={weather.icon} className="w-7 h-7" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-display font-bold text-base sm:text-lg text-[#1E2421]">
                    {weather.temperature}°C · {weather.description}
                  </span>
                  <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-white/80 border border-[#1F4E3D]/15 text-[#1F4E3D]">
                    {advice.headline}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-[#4A5A53] mt-0.5">{advice.tip}</p>
                <div className="flex flex-wrap items-center gap-3 mt-1.5 text-xs text-[#5A6A63]">
                  <span className="inline-flex items-center gap-1">
                    <Umbrella className="w-3.5 h-3.5 text-sky-600" />
                    Regenrisiko: <strong>{weather.rainProbability}%</strong>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Wind className="w-3.5 h-3.5 text-[#1F4E3D]" />
                    Wind: <strong>{weather.windSpeed} km/h</strong>
                  </span>
                  {weather.sunset && (
                    <span className="inline-flex items-center gap-1">
                      <Sunset className="w-3.5 h-3.5 text-[#C86D3B]" />
                      Sonnenuntergang: <strong>{weather.sunset} Uhr</strong>
                    </span>
                  )}
                </div>
              </div>
            </div>

            <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-white border border-[#1F4E3D]/15 text-xs font-semibold text-[#1E2421] shrink-0 cursor-pointer select-none self-start sm:self-center">
              <input
                type="checkbox"
                checked={preferDry}
                onChange={(e) => onTogglePreferDry(e.target.checked)}
                className="w-4 h-4 accent-[#1F4E3D] rounded"
              />
              <span>☔ Trockene Ziele bevorzugen</span>
            </label>
          </div>
        ) : (
          <div className="text-sm text-[#54635C]">
            Wetterdaten aktuell nicht verfügbar – die Ausflugs-Suche klappt trotzdem!
          </div>
        )}
      </section>

      {/* 3-Step Quick Selector Card */}
      <section className="bg-[#FFFDF9] rounded-3xl p-5 sm:p-6 border border-[#1F4E3D]/15 shadow-sm space-y-5">
        {/* Step 1: Transport */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base sm:text-lg font-bold text-[#1E2421]">
              1. Womit geht&apos;s heute los?
            </h2>
            <span className="text-xs font-medium text-[#64746D]">
              Max. {radius.hardMaxKm.toString().replace('.', ',')} km Luftlinie (Hin &amp; zurück im Zeitlimit)
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {TRANSPORT_OPTIONS.map((opt) => {
              const active = transport === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeTransport(opt.id)}
                  className={`p-3.5 rounded-2xl border text-left transition active:scale-[0.98] cursor-pointer ${
                    active
                      ? 'bg-[#1F4E3D] text-white border-[#1F4E3D] shadow-md'
                      : 'bg-[#FAF7F2] text-[#1E2421] border-[#1F4E3D]/15 hover:border-[#1F4E3D]/40'
                  }`}
                >
                  <div className="text-2xl leading-none mb-1.5">{opt.emoji}</div>
                  <div className="font-bold text-sm">{opt.label}</div>
                  <div className={`text-[11px] mt-0.5 ${active ? 'text-[#D4E6DE]' : 'text-[#64746D]'}`}>
                    {opt.sub}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Step 2: Time Budget */}
        <div className="space-y-2.5">
          <h2 className="font-display text-base sm:text-lg font-bold text-[#1E2421]">
            2. Wie viel Zeit hast du?
          </h2>
          <div className="grid grid-cols-3 gap-2.5">
            {BUDGET_OPTIONS.map((opt) => {
              const active = budget === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeBudget(opt.id)}
                  className={`py-3 px-3 rounded-2xl border text-center transition active:scale-[0.98] cursor-pointer ${
                    active
                      ? 'bg-[#C86D3B] text-white border-[#C86D3B] shadow-md'
                      : 'bg-[#FAF7F2] text-[#1E2421] border-[#1F4E3D]/15 hover:border-[#C86D3B]/40'
                  }`}
                >
                  <div className="font-bold text-sm sm:text-base">{opt.label}</div>
                  <div className={`text-[11px] mt-0.5 ${active ? 'text-orange-100' : 'text-[#64746D]'}`}>
                    {opt.sub}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Step 3: Mood */}
        <div className="space-y-2.5">
          <h2 className="font-display text-base sm:text-lg font-bold text-[#1E2421]">
            3. Worauf hast du Lust?
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {MOOD_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const active = mood === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeMood(opt.id)}
                  className={`p-3.5 rounded-2xl border text-left transition active:scale-[0.98] cursor-pointer ${
                    active
                      ? 'bg-[#1F4E3D] text-white border-[#1F4E3D] shadow-md'
                      : 'bg-[#FAF7F2] text-[#1E2421] border-[#1F4E3D]/15 hover:border-[#1F4E3D]/40'
                  }`}
                >
                  <Icon
                    className={`w-5 h-5 mb-1.5 ${active ? 'text-[#F1C76A]' : 'text-[#C86D3B]'}`}
                  />
                  <div className="font-bold text-sm leading-tight">{opt.label}</div>
                  <div className={`text-[11px] mt-0.5 ${active ? 'text-[#D4E6DE]' : 'text-[#64746D]'}`}>
                    {opt.sub}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Primary Action Bar */}
        <div className="pt-1 flex flex-col sm:flex-row gap-2.5">
          <button
            type="button"
            onClick={() => onSearch(true)}
            disabled={loadingDestinations}
            className="flex-1 py-4 px-5 rounded-2xl bg-[#1F4E3D] text-white font-bold text-base flex items-center justify-center gap-2.5 hover:bg-[#163B2E] active:scale-[0.99] transition shadow-md disabled:opacity-60 cursor-pointer"
          >
            {loadingDestinations ? (
              <Loader2 className="w-5 h-5 animate-spin text-[#F1C76A]" />
            ) : (
              <Compass className="w-5 h-5 text-[#F1C76A]" />
            )}
            <span>
              {loadingDestinations ? 'Suche frische Ausflugsziele…' : 'Neuen Vorschlag zaubern'}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenWheel}
            className="py-4 px-5 rounded-2xl bg-[#F1C76A] text-[#1E2421] font-bold text-base flex items-center justify-center gap-2 hover:bg-[#E7B952] active:scale-[0.99] transition shadow-sm cursor-pointer"
          >
            <Dices className="w-5 h-5" />
            <span>Überraschungs-Rad</span>
          </button>
        </div>
      </section>

      {/* Active Recommendation */}
      {loadingDestinations && !currentDest ? (
        <div className="bg-[#FFFDF9] rounded-3xl p-10 border border-[#1F4E3D]/15 text-center space-y-3">
          <Loader2 className="w-9 h-9 animate-spin text-[#1F4E3D] mx-auto" />
          <p className="font-display text-lg font-bold text-[#1E2421]">
            Stöbere rund um {home.name}…
          </p>
          <p className="text-sm text-[#54635C]">
            Prüfe Aussichten, Cafés, Burgen und unentdeckte Ecken im Umkreis von {radius.minKm}–{radius.maxKm} km.
          </p>
        </div>
      ) : currentDest ? (
        <div ref={activeCardRef} className="space-y-3 scroll-mt-24">
          {/* Compact Sort Control Bar */}
          {sortedDestinations.length > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <span className="text-xs font-semibold text-[#54635C] inline-flex items-center gap-1.5">
                <ArrowUpDown className="w-3.5 h-3.5 text-[#1F4E3D]" />
                <span>{sortedDestinations.length} passende Ziele · Sortierung:</span>
              </span>
              <div className="inline-flex items-center gap-1 p-1 rounded-full bg-[#FFFDF9] border border-[#1F4E3D]/15 shadow-xs">
                {(
                  [
                    { id: 'best', label: '✨ Beste Tipps' },
                    { id: 'distance', label: '📏 Entfernung' },
                    { id: 'fog', label: '🌫️ Noch im Nebel' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setSortOrder(opt.id);
                      onSelectIndex(0);
                    }}
                    className={`px-2.5 py-1 rounded-full text-xs font-bold transition cursor-pointer ${
                      sortOrder === opt.id
                        ? 'bg-[#1F4E3D] text-white shadow-xs'
                        : 'text-[#4A5A53] hover:bg-[#F7F3EB]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <DestinationCard
            destination={currentDest}
            transport={transport}
            budget={budget}
            alreadyVisited={isVisited(currentDest)}
            index={safeIndex}
            total={sortedDestinations.length}
            onPrev={() =>
              onSelectIndex((safeIndex - 1 + sortedDestinations.length) % sortedDestinations.length)
            }
            onNext={() => onSelectIndex((safeIndex + 1) % sortedDestinations.length)}
            onShowOnMap={onShowOnMap}
            onMarkVisited={onMarkVisited}
          />

          {/* Quick Alternative Picks */}
          {sortedDestinations.length > 1 && (
            <div className="bg-[#FFFDF9] rounded-2xl border border-[#1F4E3D]/12 overflow-hidden">
              <button
                type="button"
                onClick={() => setShowAlternatives((s) => !s)}
                className="w-full px-4 py-3 flex items-center justify-between text-xs sm:text-sm font-semibold text-[#1F4E3D] hover:bg-[#F7F3EB] transition cursor-pointer"
              >
                <span>
                  Alle {sortedDestinations.length} gefundenen Ziele in der Liste anzeigen
                </span>
                <RefreshCw className={`w-4 h-4 transition-transform ${showAlternatives ? 'rotate-180' : ''}`} />
              </button>

              {showAlternatives && (
                <div className="divide-y divide-[#1F4E3D]/10 border-t border-[#1F4E3D]/10 max-h-[420px] overflow-y-auto">
                  {sortedDestinations.map((d, idx) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => {
                        onSelectIndex(idx);
                        activeCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }}
                      className={`w-full px-4 py-3 text-left flex items-center justify-between gap-3 transition cursor-pointer ${
                        idx === safeIndex ? 'bg-[#F1E9DA]' : 'hover:bg-[#FAF7F2]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="text-xs font-bold text-[#64746D] w-7 shrink-0">
                          #{idx + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="font-semibold text-sm text-[#1E2421] truncate flex items-center gap-1.5">
                            <span>{d.name}</span>
                            {d.isInFog && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[#D49A3A]/25 text-[#8A5A12] font-bold shrink-0">
                                Nebel
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-[#64746D]">
                            {d.categoryLabel} · {d.distanceKm.toFixed(1).replace('.', ',')} km {d.compassDir}
                          </div>
                        </div>
                      </div>
                      <span className="text-xs font-bold text-[#1F4E3D] shrink-0">
                        {idx === safeIndex ? 'Aktiv' : 'Ansehen'}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="bg-[#FFFDF9] rounded-3xl p-8 border border-[#1F4E3D]/15 text-center space-y-3">
          <div className="text-3xl">🧭</div>
          <p className="font-display text-lg font-bold text-[#1E2421]">
            Keine passenden Ziele innerhalb von {radius.hardMaxKm.toString().replace('.', ',')} km gefunden
          </p>
          <p className="text-sm text-[#54635C] max-w-md mx-auto">
            Für dein gewähltes Zeitbudget und Verkehrsmittel schlagen wir bewusst keine zu weit entfernten Orte vor. Wähle eine andere Laune, etwas mehr Zeitbudget (z. B. Halbtag) oder das Fahrrad.
          </p>
        </div>
      )}
    </div>
  );
}
