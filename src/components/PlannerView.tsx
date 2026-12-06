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
    <div className="space-y-3.5">
      {/* Slim Live Weather Strip */}
      <section
        className={`rounded-2xl px-3.5 py-2.5 border transition ${
          advice?.tone === 'rain'
            ? 'bg-sky-50/80 border-sky-200/80'
            : advice?.tone === 'caution'
            ? 'bg-amber-50/80 border-amber-200/80'
            : 'bg-white/80 backdrop-blur-sm border-[#1F4E3D]/10'
        }`}
      >
        {weatherLoading && !weather ? (
          <div className="flex items-center gap-2 text-xs text-[#54635C]">
            <Loader2 className="w-4 h-4 animate-spin text-[#1F4E3D]" />
            <span>Live-Wetter für {home.name}…</span>
          </div>
        ) : weather && advice ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 min-w-0 text-xs sm:text-[13px]">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#1E2421]">
                <WeatherIcon icon={weather.icon} className="w-4 h-4 shrink-0" />
                <span>
                  {weather.temperature}°C · {weather.description}
                </span>
              </span>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#1F4E3D]/8 text-[#1F4E3D]">
                {advice.headline}
              </span>
              <span className="hidden md:inline text-[#1F4E3D]/25">·</span>
              <span className="inline-flex items-center gap-3 text-[11px] sm:text-xs text-[#5A6A63]">
                <span className="inline-flex items-center gap-1" title="Regenrisiko">
                  <Umbrella className="w-3.5 h-3.5 text-sky-600/80" />
                  <span>{weather.rainProbability}%</span>
                </span>
                <span className="inline-flex items-center gap-1" title="Wind">
                  <Wind className="w-3.5 h-3.5 text-[#1F4E3D]/70" />
                  <span>{weather.windSpeed} km/h</span>
                </span>
                {weather.sunset && (
                  <span className="inline-flex items-center gap-1" title="Sonnenuntergang">
                    <Sunset className="w-3.5 h-3.5 text-[#C86D3B]" />
                    <span>{weather.sunset} Uhr</span>
                  </span>
                )}
              </span>
            </div>

            <button
              type="button"
              onClick={() => onTogglePreferDry(!preferDry)}
              aria-pressed={preferDry}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition cursor-pointer shrink-0 ${
                preferDry
                  ? 'bg-[#1F4E3D] text-white border-[#1F4E3D] shadow-xs'
                  : 'bg-[#FAF7F2] text-[#4A5A53] border-[#1F4E3D]/15 hover:border-[#1F4E3D]/35'
              }`}
              title="Bei Regenwetter überdachte & trockene Ziele bevorzugen"
            >
              <Umbrella className="w-3 h-3" />
              <span>Trocken bevorzugen</span>
            </button>
          </div>
        ) : (
          <div className="text-xs text-[#54635C]">
            Wetterdaten aktuell nicht verfügbar – Ausflugs-Suche läuft normal weiter.
          </div>
        )}
      </section>

      {/* Compact Modern Filter & Action Bar */}
      <section className="bg-white/85 backdrop-blur-sm rounded-2xl p-3 sm:p-3.5 border border-[#1F4E3D]/12 shadow-xs space-y-2.5">
        {/* Row 1: Transport + Time Budget */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          {/* Transport Segmented Control */}
          <div className="flex items-center gap-2 min-w-0">
            <span className="hidden sm:inline text-[11px] font-semibold uppercase tracking-wider text-[#6D7B74] w-16 shrink-0">
              Womit
            </span>
            <div className="grid grid-cols-4 sm:inline-flex gap-1 p-1 rounded-xl bg-[#F4F0E8] border border-[#1F4E3D]/8 w-full sm:w-auto">
              {TRANSPORT_OPTIONS.map((opt) => {
                const active = transport === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeTransport(opt.id)}
                    title={opt.sub}
                    className={`inline-flex items-center justify-center gap-1.5 px-2 sm:px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#1F4E3D] text-white shadow-xs'
                        : 'text-[#4A5A53] hover:text-[#1E2421] hover:bg-white/60'
                    }`}
                  >
                    <span className="text-sm leading-none">{opt.emoji}</span>
                    <span className="truncate">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Time Budget Segmented Control + Radius Hint */}
          <div className="flex items-center justify-between lg:justify-end gap-2">
            <div className="flex items-center gap-2 flex-1 sm:flex-initial">
              <span className="hidden sm:inline text-[11px] font-semibold uppercase tracking-wider text-[#6D7B74] w-16 lg:w-auto shrink-0">
                Zeit
              </span>
              <div className="grid grid-cols-3 sm:inline-flex gap-1 p-1 rounded-xl bg-[#F4F0E8] border border-[#1F4E3D]/8 w-full sm:w-auto">
                {BUDGET_OPTIONS.map((opt) => {
                  const active = budget === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChangeBudget(opt.id)}
                      title={opt.sub}
                      className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-[#C86D3B] text-white shadow-xs'
                          : 'text-[#4A5A53] hover:text-[#1E2421] hover:bg-white/60'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
            <span
              className="hidden xl:inline-flex text-[11px] font-medium text-[#6D7B74] px-2 py-1 rounded-lg bg-[#FAF7F2] border border-[#1F4E3D]/8 whitespace-nowrap"
              title="Maximale Luftlinie für Hin- und Rückweg im Zeitlimit"
            >
              ≤ {radius.hardMaxKm.toString().replace('.', ',')} km
            </span>
          </div>
        </div>

        {/* Subtle Divider */}
        <div className="h-px bg-[#1F4E3D]/8" />

        {/* Row 2: Mood Pills + Compact Actions */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          {/* Mood Pills */}
          <div className="flex items-center gap-2 min-w-0">
            <span className="hidden sm:inline text-[11px] font-semibold uppercase tracking-wider text-[#6D7B74] w-16 shrink-0">
              Lust
            </span>
            <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-1.5 w-full sm:w-auto">
              {MOOD_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = mood === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeMood(opt.id)}
                    title={opt.sub}
                    className={`inline-flex items-center justify-center sm:justify-start gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#1F4E3D] text-white border-[#1F4E3D] shadow-xs'
                        : 'bg-[#FAF7F2] text-[#3F4E47] border-[#1F4E3D]/12 hover:border-[#1F4E3D]/35 hover:bg-white'
                    }`}
                  >
                    <Icon
                      className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-[#F1C76A]' : 'text-[#C86D3B]'}`}
                    />
                    <span className="truncate">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Compact Action Buttons */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onSearch(true)}
              disabled={loadingDestinations}
              className="flex-1 sm:flex-initial px-4 py-2 rounded-xl bg-[#1F4E3D] text-white font-semibold text-xs sm:text-[13px] inline-flex items-center justify-center gap-1.5 hover:bg-[#163B2E] active:scale-[0.98] transition shadow-xs disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              {loadingDestinations ? (
                <Loader2 className="w-4 h-4 animate-spin text-[#F1C76A]" />
              ) : (
                <Compass className="w-4 h-4 text-[#F1C76A]" />
              )}
              <span>{loadingDestinations ? 'Suche…' : 'Neuer Vorschlag'}</span>
            </button>

            <button
              type="button"
              onClick={onOpenWheel}
              className="px-3.5 py-2 rounded-xl bg-[#F1C76A]/90 text-[#1E2421] font-semibold text-xs sm:text-[13px] inline-flex items-center justify-center gap-1.5 hover:bg-[#E7B952] active:scale-[0.98] transition shadow-xs cursor-pointer whitespace-nowrap"
              title="Zufälliges Ziel am Überraschungs-Rad drehen"
            >
              <Dices className="w-4 h-4" />
              <span>Glücksrad</span>
            </button>
          </div>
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
