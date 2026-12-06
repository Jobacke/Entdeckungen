import { ChevronDown, ChevronLeft, Compass, Loader2, MapPin } from 'lucide-react';
import type { HomeLocation, WeatherInfo } from '../types';
import { APP_NAME, APP_VERSION } from '../version';
import { WeatherIcon } from './WeatherIcon';

interface HeaderProps {
  home: HomeLocation;
  weather: WeatherInfo | null;
  weatherLoading: boolean;
  checkingUpdate: boolean;
  availableVersion: string | null;
  onCheckUpdate: () => void;
  onOpenWeather: () => void;
  onOpenLocation: () => void;
}

function formatCompactLocation(name: string): string {
  // On narrow iPhone screens, show "Neubiberg" instead of "85579 Neubiberg" so the title never clips
  return name.replace(/^\d{5}\s+/, '').trim() || name;
}

export function Header({
  home,
  weather,
  weatherLoading,
  checkingUpdate,
  availableVersion,
  onCheckUpdate,
  onOpenWeather,
  onOpenLocation,
}: HeaderProps) {
  const isEmbedded = typeof window !== 'undefined' && window.self !== window.top;
  const isInFreizeitBoard =
    typeof window !== 'undefined' &&
    !isEmbedded &&
    window.location.pathname.includes('/entdecker');
  const compactHome = formatCompactLocation(home.name);

  return (
    <header
      className={`sticky top-0 z-30 bg-[#1F4E3D] text-[#FAF7F2] shadow-md ${
        isEmbedded ? '' : 'safe-top'
      }`}
    >
      <div className="max-w-5xl mx-auto px-3 sm:px-4 py-2.5 sm:py-3 flex items-center justify-between gap-2 sm:gap-3">
        {/* Brand & Clickable Version Badge */}
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
          {isInFreizeitBoard && (
            <a
              href="../index.html"
              className="flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-full bg-[#FAF7F2]/12 hover:bg-[#FAF7F2]/20 active:scale-[0.97] border border-white/15 text-xs font-semibold text-[#FAF7F2] transition shrink-0"
              title="Zurück zum Freizeit-Board"
              aria-label="Zurück zum Freizeit-Board"
            >
              <ChevronLeft className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">Freizeit</span>
            </a>
          )}
          <div
            className={`${
              isInFreizeitBoard ? 'hidden sm:flex' : 'flex'
            } w-8 h-8 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl bg-[#FAF7F2]/12 border border-[#D49A3A]/50 items-center justify-center shrink-0`}
          >
            <Compass className="w-4 h-4 sm:w-6 sm:h-6 text-[#F1C76A]" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 sm:gap-2">
              <h1 className="font-display text-base sm:text-xl font-bold tracking-tight leading-none whitespace-nowrap">
                {APP_NAME}
              </h1>
              <button
                type="button"
                onClick={onCheckUpdate}
                disabled={checkingUpdate}
                className={`inline-flex items-center gap-1 text-[10px] sm:text-[11px] font-semibold px-1.5 sm:px-2 py-0.5 rounded-full border shrink-0 transition cursor-pointer active:scale-95 ${
                  availableVersion
                    ? 'bg-[#F1C76A] text-[#1E2421] border-[#F1C76A] shadow-xs'
                    : 'bg-[#D49A3A]/25 text-[#F6D78B] border-[#D49A3A]/40 hover:bg-[#D49A3A]/40'
                }`}
                title={
                  availableVersion
                    ? `Update auf v${availableVersion} verfügbar – tippen zum Laden`
                    : `Installierte Version v${APP_VERSION} (Tippen zum Prüfen auf Updates)`
                }
                aria-label="Auf neue App-Version prüfen"
              >
                {checkingUpdate ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : availableVersion ? (
                  <span className="w-1.5 h-1.5 rounded-full bg-[#1F4E3D] animate-pulse" />
                ) : null}
                <span>{availableVersion ? `Update v${availableVersion}` : `v${APP_VERSION}`}</span>
              </button>
            </div>
            <p className="hidden sm:block text-xs text-[#D8E5DF] truncate mt-0.5">
              Spontan-Ausflug &amp; Entdecker-Karte
            </p>
          </div>
        </div>

        {/* Location Pill + Live Weather Chip */}
        <div className="flex items-center gap-2 shrink-0">
          {weather && !weatherLoading && (
            <button
              type="button"
              onClick={onOpenWeather}
              className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FAF7F2]/10 hover:bg-[#FAF7F2]/20 active:scale-[0.98] border border-white/15 hover:border-[#F1C76A]/50 text-xs font-medium transition cursor-pointer"
              title={`${weather.description}, Regenrisiko ${weather.rainProbability}% – Klicken für ausführlichen 7-Tage-Wetterbericht`}
              aria-label="Ausführlichen Wetterbericht öffnen"
            >
              <WeatherIcon icon={weather.icon} className="w-4 h-4" />
              <span>{weather.temperature}°C</span>
              <span className="text-[#C4DBD1]">· {weather.rainProbability}% ☂️</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenLocation}
            className="flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-full bg-[#FAF7F2] text-[#1E2421] hover:bg-[#F1E9DA] active:scale-[0.98] transition text-xs sm:text-sm font-semibold shadow-sm max-w-[140px] sm:max-w-[230px] cursor-pointer"
            title={`Startort: ${home.name} (Tippen zum Ändern)`}
          >
            <MapPin className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#C86D3B] shrink-0" />
            <span className="truncate sm:hidden">{compactHome}</span>
            <span className="truncate hidden sm:inline">{home.name}</span>
            <ChevronDown className="w-3.5 h-3.5 text-[#1F4E3D]/70 shrink-0" />
          </button>
        </div>
      </div>
    </header>
  );
}
