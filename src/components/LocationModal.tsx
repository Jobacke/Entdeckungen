import { useState } from 'react';
import { Loader2, LocateFixed, MapPin, Search, X } from 'lucide-react';
import { getCurrentGpsPosition, QUICK_CITIES, reverseGeocode, searchLocations } from '../services/geo';
import type { HomeLocation } from '../types';

interface LocationModalProps {
  open: boolean;
  currentHome: HomeLocation;
  onSelect: (loc: HomeLocation) => void;
  onClose: () => void;
}

export function LocationModal({ open, currentHome, onSelect, onClose }: LocationModalProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<HomeLocation[]>([]);
  const [searching, setSearching] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    if (query.trim().length < 2) return;
    setError(null);
    setSearching(true);
    try {
      const found = await searchLocations(query);
      setResults(found);
      if (found.length === 0) {
        setError('Keinen Ort mit diesem Namen gefunden. Probiere eine andere Schreibweise.');
      }
    } catch {
      setError('Die Ortssuche ist gerade nicht erreichbar. Bitte wähle eine Stadt unten aus.');
    } finally {
      setSearching(false);
    }
  }

  async function handleGps() {
    setError(null);
    setGpsLoading(true);
    try {
      const coords = await getCurrentGpsPosition();
      const info = await reverseGeocode(coords.lat, coords.lon);
      onSelect({
        name: info.name,
        region: info.region || info.state,
        lat: coords.lat,
        lon: coords.lon,
        isGps: true,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'GPS-Standort konnte nicht ermittelt werden.');
    } finally {
      setGpsLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-[#FFFDF9] w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl shadow-2xl border border-[#1F4E3D]/15 max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-[#1F4E3D]/10 flex items-center justify-between bg-[#F7F3EB]">
          <div>
            <h2 className="font-display text-lg font-bold text-[#1E2421]">Dein Startpunkt</h2>
            <p className="text-xs text-[#54635C]">
              Aktuell: <span className="font-semibold text-[#1F4E3D]">{currentHome.name}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-white border border-[#1F4E3D]/15 flex items-center justify-center text-[#1E2421] hover:bg-[#EFE9DC] cursor-pointer"
            aria-label="Schließen"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {/* GPS Button */}
          <button
            type="button"
            onClick={handleGps}
            disabled={gpsLoading}
            className="w-full py-3.5 px-4 rounded-2xl bg-[#1F4E3D] text-white font-semibold flex items-center justify-center gap-2.5 hover:bg-[#173D30] active:scale-[0.99] transition shadow-sm disabled:opacity-60 cursor-pointer"
          >
            {gpsLoading ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <LocateFixed className="w-5 h-5 text-[#F1C76A]" />
            )}
            <span>{gpsLoading ? 'Standort wird ermittelt…' : 'Aktuellen GPS-Standort verwenden'}</span>
          </button>

          {/* City Search */}
          <form onSubmit={handleSearch} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#6B7A73] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Ort oder Stadt suchen (z. B. Bamberg, Passau…)"
                className="w-full pl-10 pr-3 py-3 rounded-2xl border border-[#1F4E3D]/20 bg-white text-sm text-[#1E2421] focus:outline-none focus:ring-2 focus:ring-[#1F4E3D]/30"
              />
            </div>
            <button
              type="submit"
              disabled={searching || query.trim().length < 2}
              className="px-4 py-3 rounded-2xl bg-[#C86D3B] text-white font-semibold text-sm hover:bg-[#B25C2E] disabled:opacity-50 cursor-pointer"
            >
              {searching ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Suchen'}
            </button>
          </form>

          {error && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs">
              {error}
            </div>
          )}

          {/* Search Results */}
          {results.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#64746D]">
                Suchergebnisse
              </p>
              <div className="divide-y divide-[#1F4E3D]/10 border border-[#1F4E3D]/15 rounded-2xl overflow-hidden bg-white">
                {results.map((r, i) => (
                  <button
                    key={`${r.name}-${r.lat}-${i}`}
                    type="button"
                    onClick={() => {
                      onSelect(r);
                      onClose();
                    }}
                    className="w-full px-4 py-3 text-left flex items-center justify-between hover:bg-[#F7F3EB] transition cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <MapPin className="w-4 h-4 text-[#C86D3B] shrink-0" />
                      <div className="min-w-0">
                        <div className="font-semibold text-sm text-[#1E2421] truncate">{r.name}</div>
                        {r.region && (
                          <div className="text-xs text-[#64746D] truncate">
                            {r.region}
                            {r.country ? `, ${r.country}` : ''}
                          </div>
                        )}
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-[#1F4E3D] shrink-0 ml-2">Wählen</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Quick City Presets */}
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#64746D]">
              Schnellauswahl
            </p>
            <div className="flex flex-wrap gap-2">
              {QUICK_CITIES.map((city) => {
                const active = city.name === currentHome.name;
                return (
                  <button
                    key={city.name}
                    type="button"
                    onClick={() => {
                      onSelect(city);
                      onClose();
                    }}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition cursor-pointer ${
                      active
                        ? 'bg-[#1F4E3D] text-white border-[#1F4E3D]'
                        : 'bg-white text-[#1E2421] border-[#1F4E3D]/20 hover:bg-[#F7F3EB]'
                    }`}
                  >
                    {city.name}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
