import { useEffect, useState } from 'react';
import { Loader2, MapPin, Sparkles, Star, X } from 'lucide-react';
import { getRevealRadiusKm, reverseGeocode } from '../services/geo';
import type { Destination, MoodType, TransportMode, WeatherInfo } from '../types';

interface VisitModalProps {
  open: boolean;
  destination: Destination | null;
  transport: TransportMode;
  weather: WeatherInfo | null;
  onConfirm: (data: {
    name: string;
    lat: number;
    lon: number;
    category: MoodType;
    transport: TransportMode;
    note: string;
    rating: number;
    region?: string;
    state?: string;
    radiusKm: number;
    weatherSummary?: string;
    wasRainy?: boolean;
  }) => void;
  onClose: () => void;
}

export function VisitModal({
  open,
  destination,
  transport,
  weather,
  onConfirm,
  onClose,
}: VisitModalProps) {
  const [note, setNote] = useState('');
  const [rating, setRating] = useState(5);
  const [region, setRegion] = useState('');
  const [stateName, setStateName] = useState('');
  const [radiusKm, setRadiusKm] = useState(getRevealRadiusKm(transport));
  const [loadingRegion, setLoadingRegion] = useState(false);

  useEffect(() => {
    if (!open || !destination) return;
    setNote('');
    setRating(5);
    setRadiusKm(getRevealRadiusKm(transport));
    setRegion('');
    setStateName('');
    setLoadingRegion(true);

    reverseGeocode(destination.lat, destination.lon)
      .then((res) => {
        setRegion(res.region || res.name || '');
        setStateName(res.state || '');
      })
      .finally(() => setLoadingRegion(false));
  }, [open, destination, transport]);

  if (!open || !destination) return null;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!destination) return;
    onConfirm({
      name: destination.name,
      lat: destination.lat,
      lon: destination.lon,
      category: destination.category,
      transport,
      note: note.trim(),
      rating,
      region: region.trim() || undefined,
      state: stateName.trim() || undefined,
      radiusKm,
      weatherSummary: weather ? `${weather.temperature}°C, ${weather.description}` : undefined,
      wasRainy: weather ? weather.rainProbability >= 45 || weather.icon === 'rain' : false,
    });
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-[#FFFDF9] w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl shadow-2xl border border-[#1F4E3D]/15 overflow-hidden">
        <div className="px-5 py-4 bg-[#1F4E3D] text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-[#F1C76A]" />
            <h2 className="font-display text-lg font-bold">Ort freirubbeln!</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center hover:bg-white/25 cursor-pointer"
            aria-label="Schließen"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="p-3.5 rounded-2xl bg-[#F7F3EB] border border-[#1F4E3D]/10">
            <div className="font-display font-bold text-base text-[#1E2421]">{destination.name}</div>
            <div className="text-xs text-[#54635C] mt-0.5 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#C86D3B]" />
              {loadingRegion ? (
                <span className="inline-flex items-center gap-1">
                  <Loader2 className="w-3 h-3 animate-spin" /> Ermittle Landkreis / Region…
                </span>
              ) : (
                <span>
                  {[region, stateName].filter(Boolean).join(' · ') || 'Region wird gespeichert'}
                </span>
              )}
            </div>
          </div>

          {/* Rating */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold uppercase tracking-wider text-[#64746D] block">
              Wie hat es dir gefallen?
            </label>
            <div className="flex items-center gap-1.5">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setRating(n)}
                  className="p-1.5 rounded-xl hover:bg-[#F7F3EB] transition cursor-pointer"
                  aria-label={`${n} Sterne`}
                >
                  <Star
                    className={`w-7 h-7 ${
                      n <= rating ? 'fill-[#D49A3A] text-[#D49A3A]' : 'text-[#C6C1B5]'
                    }`}
                  />
                </button>
              ))}
            </div>
          </div>

          {/* Region Editable */}
          <div className="space-y-1">
            <label className="text-xs font-bold uppercase tracking-wider text-[#64746D] block">
              Landkreis / Region (für dein Sammelbuch)
            </label>
            <input
              type="text"
              value={region}
              onChange={(e) => setRegion(e.target.value)}
              placeholder="z. B. Landkreis Breisgau-Hochschwarzwald"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#1F4E3D]/20 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#1F4E3D]/30"
            />
          </div>

          {/* Reveal Radius Slider */}
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold uppercase tracking-wider text-[#64746D]">
                Freirubbel-Radius auf der Karte
              </label>
              <span className="text-xs font-bold text-[#1F4E3D]">{radiusKm} km</span>
            </div>
            <input
              type="range"
              min={2}
              max={15}
              step={1}
              value={radiusKm}
              onChange={(e) => setRadiusKm(Number(e.target.value))}
              className="w-full accent-[#1F4E3D]"
            />
          </div>

          {/* Note */}
          <div className="space-y-1">
            <label className="text-xs font-bold uppercase tracking-wider text-[#64746D] block">
              Kleine Erinnerung (optional)
            </label>
            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="z. B. Traumhafter Apfelstrudel, super Kurven ab dem Tal…"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#1F4E3D]/20 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#1F4E3D]/30"
            />
          </div>

          <button
            type="submit"
            className="w-full py-3.5 rounded-2xl bg-[#C86D3B] text-white font-bold text-base hover:bg-[#B25C2E] active:scale-[0.99] transition shadow-md cursor-pointer"
          >
            Speichern &amp; Nebel lichten ✨
          </button>
        </form>
      </div>
    </div>
  );
}
