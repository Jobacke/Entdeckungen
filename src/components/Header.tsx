import { Compass, MapPin, ChevronDown } from 'lucide-react';
import type { HomeLocation, WeatherInfo } from '../types';
import { APP_NAME, APP_VERSION } from '../version';
import { WeatherIcon } from './WeatherIcon';

interface HeaderProps {
  home: HomeLocation;
  weather: WeatherInfo | null;
  weatherLoading: boolean;
  onOpenLocation: () => void;
}

export function Header({ home, weather, weatherLoading, onOpenLocation }: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 bg-[#1F4E3D] text-[#FAF7F2] shadow-md safe-top">
      <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
        {/* Brand & Visible Version */}
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-[#FAF7F2]/12 border border-[#D49A3A]/50 flex items-center justify-center shrink-0">
            <Compass className="w-6 h-6 text-[#F1C76A]" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="font-display text-lg sm:text-xl font-bold tracking-tight leading-none truncate">
                {APP_NAME}
              </h1>
              <span
                className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#D49A3A]/25 text-[#F6D78B] border border-[#D49A3A]/40 shrink-0"
                title={`Aktuelle App-Version v${APP_VERSION}`}
              >
                v{APP_VERSION}
              </span>
            </div>
            <p className="text-[11px] sm:text-xs text-[#D8E5DF] truncate mt-0.5">
              Spontan-Ausflug &amp; Entdecker-Karte
            </p>
          </div>
        </div>

        {/* Location Pill + Live Weather Chip */}
        <div className="flex items-center gap-2 shrink-0">
          {weather && !weatherLoading && (
            <div
              className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FAF7F2]/10 border border-white/15 text-xs font-medium"
              title={`${weather.description}, Regenrisiko ${weather.rainProbability}%`}
            >
              <WeatherIcon icon={weather.icon} className="w-4 h-4" />
              <span>{weather.temperature}°C</span>
              <span className="text-[#C4DBD1]">· {weather.rainProbability}% ☂️</span>
            </div>
          )}

          <button
            type="button"
            onClick={onOpenLocation}
            className="flex items-center gap-1.5 px-3 py-2 rounded-full bg-[#FAF7F2] text-[#1E2421] hover:bg-[#F1E9DA] active:scale-[0.98] transition text-xs sm:text-sm font-semibold shadow-sm max-w-[170px] sm:max-w-[230px] cursor-pointer"
            title="Startort ändern oder GPS verwenden"
          >
            <MapPin className="w-4 h-4 text-[#C86D3B] shrink-0" />
            <span className="truncate">{home.name}</span>
            <ChevronDown className="w-3.5 h-3.5 text-[#1F4E3D]/70 shrink-0" />
          </button>
        </div>
      </div>
    </header>
  );
}
