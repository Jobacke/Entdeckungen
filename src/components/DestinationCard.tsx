import { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  Map as MapIcon,
  Mountain,
  Navigation,
  RefreshCw,
  Sparkles,
  Umbrella,
  Wind,
  X,
} from 'lucide-react';
import {
  buildAppleMapsUrl,
  buildGoogleMapsUrl,
  formatMinutes,
} from '../services/geo';
import { downloadDestinationGpx, type GpxDownloadResult } from '../services/gpx';
import { fetchLiveWeather } from '../services/weather';
import type { Destination, HomeLocation, TimeBudget, TransportMode, WeatherInfo } from '../types';
import { WeatherIcon } from './WeatherIcon';

interface DestinationCardProps {
  destination: Destination;
  home: HomeLocation;
  transport: TransportMode;
  budget: TimeBudget;
  alreadyVisited: boolean;
  index?: number;
  total?: number;
  onPrev?: () => void;
  onNext?: () => void;
  onShowOnMap: (dest: Destination) => void;
  onMarkVisited: (dest: Destination, destWeather: WeatherInfo | null) => void;
}

const TRANSPORT_LABEL: Record<TransportMode, string> = {
  mopped: 'mit Mopped / Auto',
  rad: 'mit dem Rad',
  fuss: 'zu Fuß',
  oepnv: 'mit Bahn / ÖPNV',
};

export function DestinationCard({
  destination,
  home,
  transport,
  budget,
  alreadyVisited,
  index,
  total,
  onPrev,
  onNext,
  onShowOnMap,
  onMarkVisited,
}: DestinationCardProps) {
  const [destWeather, setDestWeather] = useState<WeatherInfo | null>(null);
  const [gpxLoading, setGpxLoading] = useState(false);
  const [gpxModal, setGpxModal] = useState<GpxDownloadResult | null>(null);
  const [gpxCopied, setGpxCopied] = useState(false);
  const touchStartXRef = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    setDestWeather(null);
    fetchLiveWeather(destination.lat, destination.lon, budget)
      .then((w) => {
        if (active) setDestWeather(w);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [destination.lat, destination.lon, budget]);

  const appleUrl = buildAppleMapsUrl(destination.lat, destination.lon, destination.name, transport);
  const googleUrl = buildGoogleMapsUrl(destination.lat, destination.lon, transport);
  const supportsGpx = transport === 'mopped' || transport === 'rad' || transport === 'fuss';

  async function handleDownloadGpx() {
    if (gpxLoading) return;
    setGpxLoading(true);
    try {
      const res = await downloadDestinationGpx(home, destination, transport);
      if (res.needsExportDialog) {
        setGpxCopied(false);
        setGpxModal(res);
      }
    } finally {
      setGpxLoading(false);
    }
  }

  return (
    <article className="bg-[#FFFDF9] rounded-3xl border border-[#1F4E3D]/15 shadow-lg overflow-hidden">
      {/* Top Visual Banner (supports swipe left/right on touch devices) */}
      <div
        className="relative h-44 sm:h-52 bg-gradient-to-br from-[#1F4E3D] via-[#275C48] to-[#C86D3B] overflow-hidden"
        onTouchStart={(e) => {
          touchStartXRef.current = e.touches[0]?.clientX ?? null;
        }}
        onTouchEnd={(e) => {
          if (touchStartXRef.current === null) return;
          const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
          const dx = endX - touchStartXRef.current;
          touchStartXRef.current = null;
          if (Math.abs(dx) < 42) return;
          if (dx < 0 && onNext) onNext();
          else if (dx > 0 && onPrev) onPrev();
        }}
      >
        {destination.imageUrl ? (
          <>
            <img
              src={destination.imageUrl}
              alt={destination.name}
              className="w-full h-full object-cover"
              loading="lazy"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-black/15" />
          </>
        ) : (
          <div className="absolute inset-0 flex items-center justify-center opacity-15">
            <Compass className="w-40 h-40 text-[#F1C76A]" />
          </div>
        )}

        {/* Top Badges */}
        <div className="absolute top-3.5 left-3.5 right-3.5 flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-3 py-1 rounded-full bg-white/95 text-[#1F4E3D] text-xs font-bold shadow-sm">
              {destination.categoryLabel}
            </span>
            {destination.isInFog && !alreadyVisited ? (
              <span className="px-3 py-1 rounded-full bg-[#D49A3A] text-[#1E2421] text-xs font-bold shadow-sm flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5" />
                Neu – noch im Nebel!
              </span>
            ) : alreadyVisited ? (
              <span className="px-3 py-1 rounded-full bg-emerald-600 text-white text-xs font-bold shadow-sm flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Schon entdeckt
              </span>
            ) : null}
          </div>

          {typeof index === 'number' && typeof total === 'number' && total > 1 && (
            <div
              className="inline-flex items-center gap-1 p-1 rounded-full bg-black/55 backdrop-blur-md border border-white/20 text-white shadow-md"
              role="group"
              aria-label="Vorschläge durchblättern"
            >
              {onPrev && (
                <button
                  type="button"
                  onClick={onPrev}
                  className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/30 active:scale-95 flex items-center justify-center transition cursor-pointer"
                  title="Vorheriger Tipp"
                  aria-label="Vorheriger Tipp"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={onNext}
                className="px-2 py-1 text-xs font-bold tracking-wide hover:text-[#F1C76A] transition cursor-pointer select-none"
                title="Zum nächsten Tipp wechseln"
              >
                Tipp {index + 1} / {total}
              </button>
              {onNext && (
                <button
                  type="button"
                  onClick={onNext}
                  className="w-8 h-8 rounded-full bg-[#F1C76A] text-[#1E2421] hover:bg-[#F6D78B] active:scale-95 flex items-center justify-center transition shadow-xs cursor-pointer"
                  title="Nächster Tipp"
                  aria-label="Nächster Tipp"
                >
                  <ChevronRight className="w-4 h-4 stroke-[2.6]" />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Title Overlay */}
        <div className="absolute bottom-3.5 left-4 right-4 text-white">
          <h3 className="font-display text-2xl sm:text-3xl font-bold leading-tight drop-shadow-sm">
            {destination.name}
          </h3>
          {destination.address && (
            <p className="text-xs sm:text-sm text-white/85 mt-0.5 truncate">{destination.address}</p>
          )}
        </div>
      </div>

      {/* Body */}
      <div className="p-5 sm:p-6 space-y-5">
        {/* Key Metrics Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          <div className="p-3 rounded-2xl bg-[#F7F3EB] border border-[#1F4E3D]/10">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64746D] flex items-center gap-1">
              <Compass className="w-3.5 h-3.5 text-[#C86D3B]" />
              Entfernung
            </div>
            <div className="text-base font-bold text-[#1E2421] mt-0.5">
              {destination.distanceKm.toFixed(1).replace('.', ',')} km
            </div>
            <div className="text-xs text-[#54635C] capitalize">{destination.compassDir}</div>
          </div>

          <div className="p-3 rounded-2xl bg-[#F7F3EB] border border-[#1F4E3D]/10">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64746D] flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-[#1F4E3D]" />
              Zeitbedarf
            </div>
            <div className="text-base font-bold text-[#1E2421] mt-0.5">
              {formatMinutes(destination.estimatedMinutes)} <span className="text-xs font-medium text-[#54635C]">hin</span>
            </div>
            <div className="text-xs text-[#54635C]">
              Hin &amp; zurück {formatMinutes(destination.estimatedMinutes * 2)} · {TRANSPORT_LABEL[transport]}
            </div>
          </div>

          <div className="col-span-2 sm:col-span-1 p-3 rounded-2xl bg-[#F7F3EB] border border-[#1F4E3D]/10">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64746D] flex items-center gap-1">
              <Umbrella className="w-3.5 h-3.5 text-sky-600" />
              Wetter am Ziel
            </div>
            {destWeather ? (
              <>
                <div className="text-base font-bold text-[#1E2421] mt-0.5 flex items-center gap-1.5">
                  <WeatherIcon icon={destWeather.icon} className="w-4 h-4" />
                  <span>{destWeather.temperature}°C</span>
                  <span className="text-xs font-semibold text-sky-700">
                    ({destWeather.rainProbability}% ☂️)
                  </span>
                </div>
                <div className="text-xs text-[#54635C] flex items-center gap-1.5 truncate">
                  <span>{destWeather.description}</span>
                  <span>·</span>
                  <span className="inline-flex items-center gap-0.5">
                    <Wind className="w-3 h-3" /> {destWeather.windSpeed} km/h
                  </span>
                </div>
              </>
            ) : (
              <div className="text-xs text-[#64746D] mt-1">Wird geladen…</div>
            )}
          </div>
        </div>

        {/* Description & Meta */}
        <div className="space-y-2">
          <p className="text-sm sm:text-base text-[#2D3832] leading-relaxed">
            {destination.description}
          </p>

          <div className="flex flex-wrap items-center gap-3 text-xs text-[#54635C]">
            {destination.elevation && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#F7F3EB]">
                <Mountain className="w-3.5 h-3.5 text-[#1F4E3D]" /> Höhe: {destination.elevation}
              </span>
            )}
            {destination.openingHours && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#F7F3EB]">
                <Clock className="w-3.5 h-3.5 text-[#1F4E3D]" /> {destination.openingHours}
              </span>
            )}
            {destination.isIndoorFriendly && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky-50 text-sky-800 border border-sky-200/70 font-medium">
                ☔ Wetterfest / Einkehr
              </span>
            )}
            {destination.wikipediaUrl && (
              <a
                href={destination.wikipediaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[#1F4E3D] font-semibold hover:underline"
              >
                Mehr bei Wikipedia <ExternalLink className="w-3 h-3" />
              </a>
            )}
            {destination.website && (
              <a
                href={destination.website}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[#1F4E3D] font-semibold hover:underline"
              >
                Website <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        </div>

        {/* Direct Navigation CTA Buttons (Apple Maps, Google Maps & GPX Download) */}
        <div className="space-y-2.5">
          <div className="text-xs font-bold uppercase tracking-wider text-[#64746D]">
            Direkt-Start Navigation
          </div>
          <div
            className={`grid grid-cols-1 ${
              supportsGpx ? 'sm:grid-cols-3' : 'sm:grid-cols-2'
            } gap-2.5`}
          >
            <a
              href={appleUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="py-3.5 px-4 rounded-2xl bg-[#1E2421] text-white font-semibold text-sm flex items-center justify-center gap-2 hover:bg-black active:scale-[0.99] transition shadow-sm"
            >
              <Navigation className="w-4 h-4 text-[#F1C76A] shrink-0" />
              <span>{supportsGpx ? 'Apple Karten' : 'In Apple Karten starten'}</span>
            </a>

            <a
              href={googleUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="py-3.5 px-4 rounded-2xl bg-[#1F4E3D] text-white font-semibold text-sm flex items-center justify-center gap-2 hover:bg-[#163B2E] active:scale-[0.99] transition shadow-sm"
            >
              <Navigation className="w-4 h-4 text-[#F1C76A] shrink-0" />
              <span>{supportsGpx ? 'Google Maps' : 'In Google Maps starten'}</span>
            </a>

            {supportsGpx && (
              <button
                type="button"
                onClick={() => void handleDownloadGpx()}
                disabled={gpxLoading}
                className="py-3.5 px-4 rounded-2xl bg-[#F7F3EB] text-[#1F4E3D] border border-[#1F4E3D]/25 font-semibold text-sm flex items-center justify-center gap-2 hover:bg-[#EFE9DC] active:scale-[0.99] transition shadow-xs disabled:opacity-60 cursor-pointer"
                title="GPX-Route (inkl. Start, Ziel & Straßen-/Radweg-Track) für Calimoto, Kurviger, Komoot, Garmin & RideLink herunterladen"
              >
                {gpxLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin text-[#C86D3B] shrink-0" />
                ) : (
                  <Download className="w-4 h-4 text-[#C86D3B] shrink-0" />
                )}
                <span>{gpxLoading ? 'Erstelle GPX…' : 'GPX laden'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Action Row: Reveal Fog / Show on Map / Next */}
        <div className="pt-2 border-t border-[#1F4E3D]/10 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onMarkVisited(destination, destWeather)}
            className="flex-1 min-w-[200px] py-3 px-4 rounded-2xl bg-[#C86D3B] text-white font-bold text-sm flex items-center justify-center gap-2 hover:bg-[#B25C2E] active:scale-[0.99] transition shadow-sm cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            <span>{alreadyVisited ? 'Erneut eintragen & Notiz' : 'Dort gewesen – Karte freirubbeln!'}</span>
          </button>

          <button
            type="button"
            onClick={() => onShowOnMap(destination)}
            className="py-3 px-4 rounded-2xl bg-[#F7F3EB] text-[#1F4E3D] border border-[#1F4E3D]/20 font-semibold text-sm flex items-center justify-center gap-1.5 hover:bg-[#EFE9DC] transition cursor-pointer"
          >
            <MapIcon className="w-4 h-4" />
            <span>Auf Karte</span>
          </button>

          {onNext && (
            <button
              type="button"
              onClick={onNext}
              className="py-3 px-4 rounded-2xl bg-white text-[#1E2421] border border-[#1F4E3D]/20 font-semibold text-sm flex items-center justify-center gap-1.5 hover:bg-[#F7F3EB] transition cursor-pointer"
            >
              <RefreshCw className="w-4 h-4 text-[#C86D3B]" />
              <span>Anderer Tipp</span>
            </button>
          )}
        </div>
      </div>

      {/* macOS Standalone Web-App GPX Export Dialog */}
      {gpxModal && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setGpxModal(null);
          }}
        >
          <div className="bg-[#FFFDF9] w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl shadow-2xl border border-[#1F4E3D]/15 overflow-hidden">
            <div className="px-5 py-4 border-b border-[#1F4E3D]/10 flex items-center justify-between bg-[#F7F3EB]">
              <div className="min-w-0">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#C86D3B]">
                  GPX-Route bereit ({gpxModal.sizeKb} KB)
                </div>
                <h4 className="font-display text-base font-bold text-[#1E2421] truncate">
                  {gpxModal.filename}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setGpxModal(null)}
                className="w-8 h-8 rounded-full bg-white border border-[#1F4E3D]/15 flex items-center justify-center text-[#1E2421] hover:bg-[#EFE9DC] cursor-pointer shrink-0"
                aria-label="Schließen"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3">
              <p className="text-xs text-[#54635C] leading-relaxed">
                macOS Web-Apps erlauben keinen direkten Dateidownload. Ein Klick lädt die GPX-Route direkt über Safari in deinen <strong>Downloads</strong>-Ordner:
              </p>

              <a
                href={gpxModal.safariUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setGpxModal(null)}
                className="w-full py-3.5 px-4 rounded-2xl bg-[#1F4E3D] text-white font-semibold text-sm flex items-center justify-center gap-2 hover:bg-[#163B2E] active:scale-[0.99] transition shadow-sm"
              >
                <Download className="w-4 h-4 text-[#F1C76A]" />
                <span>In Safari herunterladen (~/Downloads)</span>
              </a>

              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(gpxModal.gpxXml);
                    setGpxCopied(true);
                  } catch {
                    // ignore clipboard errors
                  }
                }}
                className="w-full py-3 px-4 rounded-2xl bg-[#F7F3EB] text-[#1E2421] border border-[#1F4E3D]/15 font-semibold text-xs flex items-center justify-center gap-2 hover:bg-[#EFE9DC] transition cursor-pointer"
              >
                {gpxCopied ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-600" />
                    <span>GPX-Code in Zwischenablage kopiert</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4 text-[#54635C]" />
                    <span>GPX-Code in Zwischenablage kopieren</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </article>
  );
}
