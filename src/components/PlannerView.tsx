import { useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  Bike,
  Coffee,
  Compass,
  Dices,
  Footprints,
  Landmark,
  Loader2,
  Mountain,
  PanelRightClose,
  PanelRightOpen,
  Sparkles,
  Sunset,
  TrainFront,
  Umbrella,
  Wind,
  X,
} from 'lucide-react';
import { formatHoursDe, formatMinutes, getRadiusRange } from '../services/geo';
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
  { id: 'mopped', label: 'Mopped / Auto', sub: 'Mopped & Auto · Kurven & Landstraße', emoji: '🏍️', icon: Compass },
  { id: 'rad', label: 'Fahrrad', sub: 'Rad & E-Bike', emoji: '🚲', icon: Bike },
  { id: 'fuss', label: 'Zu Fuß', sub: 'Spazieren & Wandern', emoji: '🥾', icon: Footprints },
  { id: 'oepnv', label: 'Bahn / ÖPNV', sub: 'S-Bahn, Zug & Bus (inkl. Wege-/Wartezeit)', emoji: '🚆', icon: TrainFront },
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

          {/* Kurvenchronik-Style Time Budget Slider */}
          <div className="flex items-center gap-2.5 flex-1 lg:max-w-[360px]">
            <span className="hidden sm:inline text-[11px] font-semibold uppercase tracking-wider text-[#6D7B74] w-16 lg:w-auto shrink-0">
              Zeit
            </span>
            <div className="flex items-center gap-2.5 flex-1 px-3 py-1.5 rounded-xl bg-[#F4F0E8] border border-[#1F4E3D]/8">
              <span className="text-xs font-bold text-[#C86D3B] tabular-nums whitespace-nowrap min-w-[50px]">
                {formatHoursDe(budget)}
              </span>
              <input
                type="range"
                min={0.5}
                max={8}
                step={0.5}
                value={budget}
                onChange={(e) => onChangeBudget(parseFloat(e.target.value))}
                aria-label="Ausflugszeit hin und zurück in Stunden"
                title={`Hin & zurück: ${formatMinutes(radius.minRoundTripMin)} bis ${formatMinutes(radius.maxRoundTripMin)}`}
                className="flex-1 h-1.5 accent-[#C86D3B] cursor-pointer"
              />
              <span
                className="text-[11px] font-medium text-[#5A6A63] tabular-nums whitespace-nowrap"
                title={`Strikter Entfernungs-Korridor (Luftlinie einfach) für Hin & zurück ${formatMinutes(radius.minRoundTripMin)} – ${formatMinutes(radius.maxRoundTripMin)}`}
              >
                {radius.hardMinKm.toFixed(1).replace('.', ',')}–{radius.hardMaxKm.toFixed(1).replace('.', ',')} km
              </span>
            </div>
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
          {/* Compact Sort & Side-List Control Bar */}
          {sortedDestinations.length > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <span className="text-xs font-semibold text-[#54635C] inline-flex items-center gap-1.5">
                <ArrowUpDown className="w-3.5 h-3.5 text-[#1F4E3D]" />
                <span>{sortedDestinations.length} passende Ziele</span>
              </span>
              <div className="flex flex-wrap items-center gap-2">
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

                <button
                  type="button"
                  onClick={() => setShowAlternatives((s) => !s)}
                  aria-expanded={showAlternatives}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition cursor-pointer shadow-xs ${
                    showAlternatives
                      ? 'bg-[#1F4E3D] text-white border-[#1F4E3D]'
                      : 'bg-[#FFFDF9] text-[#1F4E3D] border-[#1F4E3D]/20 hover:bg-[#F7F3EB]'
                  }`}
                  title={showAlternatives ? 'Zielliste einklappen' : 'Alle gefilterten Ziele seitlich aufklappen'}
                >
                  {showAlternatives ? (
                    <PanelRightClose className="w-3.5 h-3.5 text-[#F1C76A]" />
                  ) : (
                    <PanelRightOpen className="w-3.5 h-3.5 text-[#C86D3B]" />
                  )}
                  <span>Liste ({sortedDestinations.length})</span>
                </button>
              </div>
            </div>
          )}

          {/* Destination Card + Optional Collapsible Side List */}
          <div
            className={
              showAlternatives && sortedDestinations.length > 1
                ? 'grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_310px] gap-4 items-start'
                : ''
            }
          >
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

            {showAlternatives && sortedDestinations.length > 1 && (
              <aside
                aria-label="Alle gefilterten Ziele"
                className="bg-[#FFFDF9] rounded-3xl border border-[#1F4E3D]/15 shadow-sm overflow-hidden lg:sticky lg:top-[132px]"
              >
                <div className="px-4 py-3 border-b border-[#1F4E3D]/10 flex items-center justify-between gap-2 bg-[#FAF7F2]/80">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#1E2421]">
                      Alle {sortedDestinations.length} Ziele
                    </div>
                    <div className="text-[11px] text-[#64746D]">
                      Tippen zum direkten Wechseln
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAlternatives(false)}
                    className="w-7 h-7 rounded-full hover:bg-[#1F4E3D]/10 text-[#54635C] flex items-center justify-center transition cursor-pointer"
                    title="Liste schließen"
                    aria-label="Liste schließen"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="divide-y divide-[#1F4E3D]/8 max-h-[380px] lg:max-h-[540px] overflow-y-auto">
                  {sortedDestinations.map((d, idx) => {
                    const active = idx === safeIndex;
                    return (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => {
                          onSelectIndex(idx);
                          if (window.innerWidth < 1024) {
                            activeCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                          }
                        }}
                        className={`w-full px-3.5 py-2.5 text-left flex items-start gap-2.5 transition cursor-pointer border-l-[3px] ${
                          active
                            ? 'bg-[#1F4E3D]/8 border-l-[#1F4E3D]'
                            : 'border-l-transparent hover:bg-[#FAF7F2]'
                        }`}
                      >
                        <span
                          className={`text-[11px] font-bold tabular-nums w-6 pt-0.5 shrink-0 ${
                            active ? 'text-[#1F4E3D]' : 'text-[#819089]'
                          }`}
                        >
                          #{idx + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`text-xs sm:text-[13px] truncate ${
                                active ? 'font-bold text-[#1F4E3D]' : 'font-semibold text-[#1E2421]'
                              }`}
                            >
                              {d.name}
                            </span>
                            {d.isInFog && (
                              <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-[#D49A3A]/20 text-[#8A5A12] font-bold shrink-0">
                                Nebel
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[#64746D] truncate mt-0.5">
                            {d.distanceKm.toFixed(1).replace('.', ',')} km · {formatMinutes(d.estimatedMinutes * 2)} hin &amp; zurück
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </aside>
            )}
          </div>
        </div>
      ) : (
        <div className="bg-[#FFFDF9] rounded-3xl p-8 border border-[#1F4E3D]/15 text-center space-y-3">
          <div className="text-3xl">🧭</div>
          <p className="font-display text-lg font-bold text-[#1E2421]">
            Keine passenden Ziele im Korridor {radius.hardMinKm.toFixed(1).replace('.', ',')}–{radius.hardMaxKm.toFixed(1).replace('.', ',')} km gefunden
          </p>
          <p className="text-sm text-[#54635C] max-w-md mx-auto">
            Für {formatHoursDe(budget)} (Hin &amp; zurück {formatMinutes(radius.minRoundTripMin)} – {formatMinutes(radius.maxRoundTripMin)}) zeigen wir strikt nur passende Ziele an – nichts deutlich Kürzeres oder Längeres. Schiebe den Zeitregler etwas weiter oder wechsle Laune / Verkehrsmittel.
          </p>
        </div>
      )}
    </div>
  );
}
