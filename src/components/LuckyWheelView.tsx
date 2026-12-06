import { useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import { Dices, Loader2, RefreshCw, Sparkles, Volume2, VolumeX } from 'lucide-react';
import type {
  Destination,
  HomeLocation,
  MoodType,
  TimeBudget,
  TransportMode,
  VisitedPlace,
  WeatherInfo,
} from '../types';
import { playCelebrationChime, playWheelTick } from '../utils/sound';
import { DestinationCard } from './DestinationCard';

interface LuckyWheelViewProps {
  destinations: Destination[];
  home: HomeLocation;
  loading: boolean;
  transport: TransportMode;
  budget: TimeBudget;
  soundEnabled: boolean;
  visits: VisitedPlace[];
  onToggleSound: () => void;
  onRefreshWheel: (randomMood?: MoodType) => void;
  onShowOnMap: (dest: Destination) => void;
  onMarkVisited: (dest: Destination, destWeather: WeatherInfo | null) => void;
}

const SLICE_COLORS = [
  { bg: '#1F4E3D', text: '#FAF7F2' },
  { bg: '#C86D3B', text: '#FFFDF9' },
  { bg: '#D49A3A', text: '#1E2421' },
  { bg: '#386655', text: '#FAF7F2' },
  { bg: '#8E4A36', text: '#FFFDF9' },
  { bg: '#5B7C65', text: '#FAF7F2' },
  { bg: '#B57B2C', text: '#FFFDF9' },
  { bg: '#2B5B5E', text: '#FAF7F2' },
];

const MOODS: MoodType[] = ['aussicht', 'kaffee', 'kultur', 'unbekannt'];

function truncateLabel(name: string, maxLen = 17): string {
  if (name.length <= maxLen) return name;
  return `${name.slice(0, maxLen - 1).trim()}…`;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeSlice(cx: number, cy: number, r: number, startDeg: number, endDeg: number): string {
  const start = polarToCartesian(cx, cy, r, endDeg);
  const end = polarToCartesian(cx, cy, r, startDeg);
  const largeArc = endDeg - startDeg <= 180 ? '0' : '1';
  return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 0 ${end.x} ${end.y} Z`;
}

export function LuckyWheelView({
  destinations,
  home,
  loading,
  transport,
  budget,
  soundEnabled,
  visits,
  onToggleSound,
  onRefreshWheel,
  onShowOnMap,
  onMarkVisited,
}: LuckyWheelViewProps) {
  const wheelItems = useMemo(() => destinations.slice(0, 8), [destinations]);
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [winner, setWinner] = useState<Destination | null>(null);
  const [pointerBounce, setPointerBounce] = useState(false);

  const animRef = useRef<number | null>(null);
  const rotationRef = useRef(0);
  const lastSliceIdxRef = useRef(-1);
  const resultRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return () => {
      if (animRef.current) cancelAnimationFrame(animRef.current);
    };
  }, []);

  // Reset winner if destination list changes drastically
  useEffect(() => {
    if (winner && !wheelItems.some((w) => w.id === winner.id)) {
      setWinner(null);
    }
  }, [wheelItems, winner]);

  const count = Math.max(1, wheelItems.length);
  const sliceAngle = 360 / count;

  function spinWheel() {
    if (spinning || wheelItems.length === 0) return;

    setSpinning(true);
    setWinner(null);

    const startRot = rotationRef.current;
    // Choose a random winning slice and land cleanly inside it (away from border)
    const targetIndex = Math.floor(Math.random() * wheelItems.length);
    const sliceCenterFromTop = targetIndex * sliceAngle + sliceAngle / 2;
    const jitter = (Math.random() - 0.5) * sliceAngle * 0.55;
    // Pointer is at 0° (top). For sliceCenter to sit at 0°, wheel rotation mod 360 must equal (360 - sliceCenter)
    const desiredMod = (360 - (sliceCenterFromTop + jitter) + 360) % 360;
    const currentMod = ((startRot % 360) + 360) % 360;
    const deltaToDesired = (desiredMod - currentMod + 360) % 360;
    const fullSpins = (5 + Math.floor(Math.random() * 3)) * 360;
    const totalDelta = fullSpins + deltaToDesired;

    const duration = 4400;
    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / duration);
      // Quintic ease-out for silky realistic wheel deceleration
      const eased = 1 - Math.pow(1 - t, 4.2);
      const current = startRot + totalDelta * eased;
      rotationRef.current = current;
      setRotation(current);

      // Detect slice boundary crossing for tick sound & pointer flick
      const normalizedTop = ((360 - (current % 360)) + 360) % 360;
      const idx = Math.floor(normalizedTop / sliceAngle) % count;
      if (idx !== lastSliceIdxRef.current) {
        lastSliceIdxRef.current = idx;
        if (soundEnabled) playWheelTick();
        setPointerBounce(true);
        window.setTimeout(() => setPointerBounce(false), 65);
      }

      if (t < 1) {
        animRef.current = requestAnimationFrame(step);
      } else {
        setSpinning(false);
        const picked = wheelItems[targetIndex];
        setWinner(picked);
        if (soundEnabled) playCelebrationChime();
        if (navigator.vibrate) {
          try {
            navigator.vibrate([40, 30, 60]);
          } catch {
            // ignore
          }
        }
        confetti({
          particleCount: 65,
          spread: 70,
          origin: { y: 0.55 },
          colors: ['#1F4E3D', '#C86D3B', '#D49A3A', '#F1C76A', '#FAF7F2'],
        });
        setTimeout(() => {
          resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }, 180);
      }
    };

    animRef.current = requestAnimationFrame(step);
  }

  const isVisited = (dest: Destination) =>
    visits.some(
      (v) =>
        v.name.toLowerCase() === dest.name.toLowerCase() ||
        (Math.abs(v.lat - dest.lat) < 0.004 && Math.abs(v.lon - dest.lon) < 0.004)
    );

  return (
    <div className="space-y-5">
      {/* Intro & Controls */}
      <section className="bg-[#FFFDF9] rounded-3xl p-5 sm:p-6 border border-[#1F4E3D]/15 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#1E2421]">
              Das Überraschungs-Glücksrad
            </h2>
            <p className="text-xs sm:text-sm text-[#54635C]">
              Einfach drehen und dich spontan treiben lassen – alle Felder sind echte Ziele in deiner Nähe.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleSound}
              className="w-10 h-10 rounded-full bg-[#F7F3EB] border border-[#1F4E3D]/15 flex items-center justify-center text-[#1F4E3D] hover:bg-[#EFE9DC] cursor-pointer"
              title={soundEnabled ? 'Ton ausschalten' : 'Ton einschalten'}
              aria-label={soundEnabled ? 'Ton ausschalten' : 'Ton einschalten'}
            >
              {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => onRefreshWheel()}
              disabled={loading || spinning}
              className="px-3.5 py-2 rounded-full bg-[#F7F3EB] border border-[#1F4E3D]/15 text-xs font-semibold text-[#1F4E3D] flex items-center gap-1.5 hover:bg-[#EFE9DC] disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Neu mischen</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const rndMood = MOODS[Math.floor(Math.random() * MOODS.length)];
                onRefreshWheel(rndMood);
              }}
              disabled={loading || spinning}
              className="px-3.5 py-2 rounded-full bg-[#F1C76A]/35 border border-[#D49A3A]/50 text-xs font-bold text-[#7A4D0D] flex items-center gap-1.5 hover:bg-[#F1C76A]/55 disabled:opacity-50 cursor-pointer"
              title="Zufällige Laune + frische Ziele laden"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Zufalls-Mix</span>
            </button>
          </div>
        </div>

        {/* Wheel Stage */}
        {loading && wheelItems.length === 0 ? (
          <div className="py-16 text-center space-y-3">
            <Loader2 className="w-9 h-9 animate-spin text-[#1F4E3D] mx-auto" />
            <p className="text-sm text-[#54635C]">Bestücke dein Glücksrad mit echten Ausflugszielen…</p>
          </div>
        ) : (
          <div className="flex flex-col items-center">
            <div className="relative w-[310px] h-[310px] sm:w-[390px] sm:h-[390px] select-none my-2">
              {/* Top Pointer */}
              <div
                className="absolute -top-3 left-1/2 -translate-x-1/2 z-20 transition-transform duration-75"
                style={{
                  transform: `translateX(-50%) rotate(${pointerBounce ? '-14deg' : '0deg'})`,
                  transformOrigin: 'top center',
                }}
              >
                <svg width="38" height="44" viewBox="0 0 38 44" className="drop-shadow-md">
                  <path
                    d="M19 42 L4 10 C2 5 6 2 11 2 L27 2 C32 2 36 5 34 10 Z"
                    fill="#C86D3B"
                    stroke="#FAF7F2"
                    strokeWidth="3"
                  />
                  <circle cx="19" cy="12" r="4.5" fill="#F1C76A" />
                </svg>
              </div>

              {/* Rotating Wheel SVG */}
              <svg
                viewBox="0 0 400 400"
                className="w-full h-full drop-shadow-xl cursor-pointer"
                onClick={spinWheel}
                style={{ transform: `rotate(${rotation}deg)` }}
              >
                {/* Outer Brass Rim */}
                <circle cx="200" cy="200" r="196" fill="#2A3B34" stroke="#D49A3A" strokeWidth="7" />

                {/* Slices */}
                {wheelItems.map((item, idx) => {
                  const start = idx * sliceAngle;
                  const end = start + sliceAngle;
                  const mid = start + sliceAngle / 2;
                  const color = SLICE_COLORS[idx % SLICE_COLORS.length];
                  const path = describeSlice(200, 200, 184, start, end);
                  const peg = polarToCartesian(200, 200, 187, start);

                  return (
                    <g key={item.id}>
                      <path d={path} fill={color.bg} stroke="#FAF7F2" strokeWidth="2.5" />
                      {/* Label aligned radially outward */}
                      <g transform={`rotate(${mid - 90}, 200, 200)`}>
                        <text
                          x="368"
                          y="198"
                          textAnchor="end"
                          fill={color.text}
                          fontSize={wheelItems.length > 6 ? '12.5' : '14'}
                          fontWeight="700"
                          fontFamily="Plus Jakarta Sans, sans-serif"
                        >
                          {truncateLabel(item.name, wheelItems.length > 6 ? 15 : 18)}
                        </text>
                        <text
                          x="368"
                          y="213"
                          textAnchor="end"
                          fill={color.text}
                          opacity="0.85"
                          fontSize="10"
                          fontWeight="600"
                          fontFamily="Plus Jakarta Sans, sans-serif"
                        >
                          {item.distanceKm.toFixed(0)} km {item.isInFog ? '· ✨' : ''}
                        </text>
                      </g>
                      {/* Brass rim peg */}
                      <circle cx={peg.x} cy={peg.y} r="4.5" fill="#F1C76A" stroke="#1E2421" strokeWidth="1.2" />
                    </g>
                  );
                })}

                {/* Inner decorative ring */}
                <circle cx="200" cy="200" r="46" fill="#FAF7F2" stroke="#D49A3A" strokeWidth="5" />
              </svg>

              {/* Center Spin Button (stationary so text stays upright) */}
              <button
                type="button"
                onClick={spinWheel}
                disabled={spinning || wheelItems.length === 0}
                className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[78px] h-[78px] sm:w-[88px] sm:h-[88px] rounded-full bg-[#1F4E3D] text-[#FAF7F2] border-4 border-[#F1C76A] shadow-lg flex flex-col items-center justify-center hover:bg-[#163B2E] active:scale-95 transition disabled:opacity-80 cursor-pointer z-10"
              >
                <Dices className={`w-5 h-5 text-[#F1C76A] ${spinning ? 'animate-spin' : ''}`} />
                <span className="font-display font-bold text-xs sm:text-sm tracking-wide mt-0.5">
                  {spinning ? 'Läuft…' : 'Drehen!'}
                </span>
              </button>
            </div>

            {/* Big Accessible Spin Button underneath */}
            <button
              type="button"
              onClick={spinWheel}
              disabled={spinning || wheelItems.length === 0}
              className="mt-4 w-full sm:w-auto min-w-[260px] py-4 px-8 rounded-2xl bg-[#C86D3B] text-white font-bold text-base flex items-center justify-center gap-2.5 hover:bg-[#B25C2E] active:scale-[0.98] transition shadow-md disabled:opacity-60 cursor-pointer"
            >
              <Dices className="w-5 h-5" />
              <span>{spinning ? 'Das Rad entscheidet…' : 'Jetzt am Glücksrad drehen!'}</span>
            </button>
          </div>
        )}
      </section>

      {/* Winner Reveal */}
      {winner && (
        <div ref={resultRef} className="space-y-2 animate-fadeIn">
          <div className="flex items-center gap-2 px-2">
            <span className="text-xl">🎉</span>
            <h3 className="font-display text-lg font-bold text-[#1F4E3D]">
              Das Glücksrad hat entschieden:
            </h3>
          </div>
          <DestinationCard
            destination={winner}
            home={home}
            transport={transport}
            budget={budget}
            alreadyVisited={isVisited(winner)}
            onShowOnMap={onShowOnMap}
            onMarkVisited={onMarkVisited}
          />
        </div>
      )}
    </div>
  );
}
