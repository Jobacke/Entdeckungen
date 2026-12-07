import { useCallback, useEffect, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import { BookOpen, Compass, Dices, Map as MapIcon } from 'lucide-react';
import { ExplorerMapView } from './components/ExplorerMapView';
import { Header } from './components/Header';
import { LocationModal } from './components/LocationModal';
import { LogbookView } from './components/LogbookView';
import { LuckyWheelView } from './components/LuckyWheelView';
import { PlannerView } from './components/PlannerView';
import { VisitModal } from './components/VisitModal';
import { WeatherModal } from './components/WeatherModal';
import { findDestinations } from './services/destinations';
import { getRevealRadiusKm } from './services/geo';
import { downloadDestinationGpx } from './services/gpx';
import {
  loadFogCircles,
  loadHomeLocation,
  loadSoundEnabled,
  loadVisitedPlaces,
  saveFogCircles,
  saveHomeLocation,
  saveSoundEnabled,
  saveVisitedPlaces,
} from './services/storage';
import { fetchLiveWeather } from './services/weather';
import type {
  AppTab,
  Destination,
  FogCircle,
  HomeLocation,
  MoodType,
  TimeBudget,
  TransportMode,
  VisitedPlace,
  WeatherInfo,
} from './types';
import { playCelebrationChime } from './utils/sound';
import { APP_NAME, APP_VERSION } from './version';

const NAV_ITEMS: Array<{ id: AppTab; label: string; shortLabel: string; icon: typeof Compass }> = [
  { id: 'planen', label: 'Wohin heute?', shortLabel: 'Planen', icon: Compass },
  { id: 'gluecksrad', label: 'Glücksrad', shortLabel: 'Glücksrad', icon: Dices },
  { id: 'karte', label: 'Entdecker-Karte', shortLabel: 'Karte', icon: MapIcon },
  { id: 'tagebuch', label: 'Sammelbuch', shortLabel: 'Sammelbuch', icon: BookOpen },
];

function getInitialTab(): AppTab {
  try {
    const param = new URLSearchParams(window.location.search).get('tab');
    if (param === 'planen' || param === 'gluecksrad' || param === 'karte' || param === 'tagebuch') {
      return param;
    }
  } catch {
    // ignore
  }
  return 'planen';
}

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>(() => getInitialTab());
  const [home, setHome] = useState<HomeLocation>(() => loadHomeLocation());
  const [visits, setVisits] = useState<VisitedPlace[]>(() => loadVisitedPlaces());
  const [fogCircles, setFogCircles] = useState<FogCircle[]>(() => loadFogCircles(loadHomeLocation()));
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => loadSoundEnabled());

  const [transport, setTransport] = useState<TransportMode>('mopped');
  const [budget, setBudget] = useState<TimeBudget>(2.5);
  const [mood, setMood] = useState<MoodType>('aussicht');
  const [preferDry, setPreferDry] = useState<boolean>(false);

  const [weather, setWeather] = useState<WeatherInfo | null>(null);
  const [weatherLoading, setWeatherLoading] = useState<boolean>(true);

  const [destinations, setDestinations] = useState<Destination[]>([]);
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [loadingDestinations, setLoadingDestinations] = useState<boolean>(true);
  const searchSeqRef = useRef<number>(0);

  const [locationModalOpen, setLocationModalOpen] = useState<boolean>(false);
  const [weatherModalOpen, setWeatherModalOpen] = useState<boolean>(() => {
    try {
      return new URLSearchParams(window.location.search).get('weather') === '1';
    } catch {
      return false;
    }
  });
  const [weatherOverrideHome] = useState<HomeLocation | null>(() => {
    try {
      const p = new URLSearchParams(window.location.search);
      const lat = parseFloat(p.get('lat') || '');
      const lon = parseFloat(p.get('lon') || '');
      const city = p.get('city');
      if (p.get('weather') === '1' && Number.isFinite(lat) && Number.isFinite(lon) && city) {
        return { lat, lon, name: city };
      }
    } catch {
      // ignore
    }
    return null;
  });
  const [focusedDestination, setFocusedDestination] = useState<Destination | null>(null);
  const [visitModalState, setVisitModalState] = useState<{
    open: boolean;
    dest: Destination | null;
    weather: WeatherInfo | null;
  }>({ open: false, dest: null, weather: null });
  const [toast, setToast] = useState<string | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState<boolean>(false);
  const [availableVersion, setAvailableVersion] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3600);
  }, []);

  const applyAppUpdate = useCallback(async () => {
    try {
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(
          keys.filter((k) => k.startsWith('entdecker-karte-')).map((k) => caches.delete(k))
        );
      }
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(
          regs.map(async (reg) => {
            if (reg.waiting) reg.waiting.postMessage('skipWaiting');
            await reg.update().catch(() => {});
          })
        );
      }
    } catch {
      // ignore cache errors and reload anyway
    }
    window.location.reload();
  }, []);

  const checkForAppUpdate = useCallback(
    async (manual = false) => {
      if (manual && availableVersion) {
        showToast(`Lade Version v${availableVersion}…`);
        await applyAppUpdate();
        return;
      }
      if (manual) setCheckingUpdate(true);
      try {
        const res = await fetch(`./version.json?t=${Date.now()}`, { cache: 'no-store' });
        if (!res.ok) throw new Error('version check failed');
        const data = (await res.json()) as { version?: string };
        const remoteVer = typeof data.version === 'string' ? data.version.trim() : '';
        if (remoteVer && remoteVer !== APP_VERSION) {
          setAvailableVersion(remoteVer);
          if (manual) {
            showToast(`Neue Version v${remoteVer} gefunden – wird geladen…`);
            window.setTimeout(() => {
              void applyAppUpdate();
            }, 600);
          }
        } else {
          setAvailableVersion(null);
          if (manual) {
            showToast(`✓ Wohin heute? v${APP_VERSION} ist aktuell!`);
          }
        }
      } catch {
        if (manual) {
          showToast(`Installiert: v${APP_VERSION} (Update-Check offline nicht möglich)`);
        }
      } finally {
        if (manual) setCheckingUpdate(false);
      }
    },
    [availableVersion, applyAppUpdate, showToast]
  );

  useEffect(() => {
    void checkForAppUpdate(false);
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void checkForAppUpdate(false);
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [checkForAppUpdate]);

  // Handle macOS Safari GPX download handoff (?auto_gpx=1&...)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('auto_gpx') !== '1') return;
    const olat = Number(params.get('olat'));
    const olon = Number(params.get('olon'));
    const dlat = Number(params.get('dlat'));
    const dlon = Number(params.get('dlon'));
    if (!Number.isFinite(olat) || !Number.isFinite(olon) || !Number.isFinite(dlat) || !Number.isFinite(dlon)) {
      return;
    }
    const modeParam = params.get('mode');
    const mode: TransportMode =
      modeParam === 'rad' || modeParam === 'fuss' || modeParam === 'mopped' ? modeParam : 'mopped';
    const oname = params.get('oname') || 'Start';
    const dname = params.get('dname') || 'Ausflugsziel';
    const dcat = params.get('dcat') || 'Ausflug';

    window.history.replaceState(null, '', window.location.pathname);
    void downloadDestinationGpx(
      { name: oname, lat: olat, lon: olon },
      { name: dname, lat: dlat, lon: dlon, categoryLabel: dcat, description: dname },
      mode,
      true
    ).then((res) => {
      if (res.ok) {
        showToast(`✓ GPX gespeichert (${res.filename})!`);
      }
    });
  }, [showToast]);

  // Load live weather whenever home or time budget changes
  useEffect(() => {
    let active = true;
    setWeatherLoading(true);
    fetchLiveWeather(home.lat, home.lon, budget)
      .then((w) => {
        if (!active) return;
        setWeather(w);
        if (w.rainProbability >= 55) {
          setPreferDry(true);
        }
      })
      .catch(() => {
        if (active) setWeather(null);
      })
      .finally(() => {
        if (active) setWeatherLoading(false);
      });
    return () => {
      active = false;
    };
  }, [home.lat, home.lon, budget]);

  // Search destinations when filters or home change (with strict race-condition guard!)
  const runDestinationSearch = useCallback(
    async (opts?: { forceRefresh?: boolean; overrideMood?: MoodType }) => {
      const mySeq = ++searchSeqRef.current;
      const targetMood = opts?.overrideMood ?? mood;
      setLoadingDestinations(true);
      setDestinations([]);
      setCurrentIndex(0);
      try {
        const list = await findDestinations({
          origin: { lat: home.lat, lon: home.lon },
          transport,
          budget,
          mood: targetMood,
          fogCircles,
          preferDry,
          forceRefresh: opts?.forceRefresh,
        });
        // Discard stale responses from an earlier transport/budget selection
        if (mySeq !== searchSeqRef.current) return;
        setDestinations(list);
        setCurrentIndex(0);
      } finally {
        if (mySeq === searchSeqRef.current) {
          setLoadingDestinations(false);
        }
      }
    },
    [home.lat, home.lon, transport, budget, mood, fogCircles, preferDry]
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      runDestinationSearch();
    }, 220);
    return () => window.clearTimeout(timer);
    // Intentionally omit fogCircles from auto-re-fetch loop so scratching doesn't spam API
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [home.lat, home.lon, transport, budget, mood, preferDry]);

  function handleSelectHome(newHome: HomeLocation) {
    setHome(newHome);
    saveHomeLocation(newHome);
    // Ensure a cozy revealed circle around new home base
    setFogCircles((prev) => {
      const filtered = prev.filter((c) => c.id !== 'home-origin');
      const next: FogCircle[] = [
        {
          id: 'home-origin',
          lat: newHome.lat,
          lon: newHome.lon,
          radiusKm: 4,
          createdAt: new Date().toISOString(),
          source: 'home',
          label: newHome.name,
        },
        ...filtered,
      ];
      saveFogCircles(next);
      return next;
    });
    showToast(`Startpunkt geändert: ${newHome.name}`);
  }

  function handleToggleSound() {
    setSoundEnabled((prev) => {
      const next = !prev;
      saveSoundEnabled(next);
      return next;
    });
  }

  function handleConfirmVisit(data: {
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
  }) {
    const id = `visit-${Date.now()}`;
    const newVisit: VisitedPlace = {
      id,
      name: data.name,
      lat: data.lat,
      lon: data.lon,
      visitedAt: new Date().toISOString(),
      category: data.category,
      transport: data.transport,
      note: data.note,
      rating: data.rating,
      region: data.region,
      state: data.state,
      weatherSummary: data.weatherSummary,
      wasRainy: data.wasRainy,
      radiusKm: data.radiusKm,
    };

    const nextVisits = [newVisit, ...visits];
    setVisits(nextVisits);
    saveVisitedPlaces(nextVisits);

    const newFog: FogCircle = {
      id: `fog-${id}`,
      lat: data.lat,
      lon: data.lon,
      radiusKm: data.radiusKm,
      createdAt: new Date().toISOString(),
      source: 'visit',
      label: data.name,
    };
    const nextFog = [...fogCircles, newFog];
    setFogCircles(nextFog);
    saveFogCircles(nextFog);

    setVisitModalState({ open: false, dest: null, weather: null });
    if (soundEnabled) playCelebrationChime();
    confetti({
      particleCount: 55,
      spread: 65,
      origin: { y: 0.6 },
      colors: ['#1F4E3D', '#C86D3B', '#D49A3A', '#F1C76A'],
    });
    showToast(`✨ „${data.name}“ freigerubbelt und im Sammelbuch gespeichert!`);
  }

  function handleAddScratchCircle(circle: FogCircle) {
    setFogCircles((prev) => {
      const next = [...prev, circle];
      saveFogCircles(next);
      return next;
    });
  }

  function handleUndoLastScratch() {
    setFogCircles((prev) => {
      const idx = [...prev].reverse().findIndex((c) => c.source === 'scratch');
      if (idx < 0) return prev;
      const realIdx = prev.length - 1 - idx;
      const next = [...prev.slice(0, realIdx), ...prev.slice(realIdx + 1)];
      saveFogCircles(next);
      return next;
    });
  }

  function handleGpsCheckIn(data: {
    name: string;
    lat: number;
    lon: number;
    region?: string;
    state?: string;
  }) {
    const id = `gps-${Date.now()}`;
    const r = getRevealRadiusKm(transport);
    const newVisit: VisitedPlace = {
      id,
      name: data.name,
      lat: data.lat,
      lon: data.lon,
      visitedAt: new Date().toISOString(),
      category: 'unbekannt',
      transport,
      note: 'Unterwegs per GPS freigerubbelt',
      rating: 5,
      region: data.region,
      state: data.state,
      radiusKm: r,
    };
    const nextVisits = [newVisit, ...visits];
    setVisits(nextVisits);
    saveVisitedPlaces(nextVisits);

    const nextFog: FogCircle[] = [
      ...fogCircles,
      {
        id: `fog-${id}`,
        lat: data.lat,
        lon: data.lon,
        radiusKm: r,
        createdAt: new Date().toISOString(),
        source: 'gps',
        label: data.name,
      },
    ];
    setFogCircles(nextFog);
    saveFogCircles(nextFog);
    if (soundEnabled) playCelebrationChime();
    confetti({ particleCount: 45, spread: 60, origin: { y: 0.6 } });
  }

  function handleQuickAddVisit(
    loc: HomeLocation,
    category: MoodType,
    tr: TransportMode,
    note: string
  ) {
    const id = `manual-${Date.now()}`;
    const r = getRevealRadiusKm(tr);
    const newVisit: VisitedPlace = {
      id,
      name: loc.name,
      lat: loc.lat,
      lon: loc.lon,
      visitedAt: new Date().toISOString(),
      category,
      transport: tr,
      note,
      rating: 5,
      region: loc.region,
      radiusKm: r,
    };
    const nextVisits = [newVisit, ...visits];
    setVisits(nextVisits);
    saveVisitedPlaces(nextVisits);

    const nextFog: FogCircle[] = [
      ...fogCircles,
      {
        id: `fog-${id}`,
        lat: loc.lat,
        lon: loc.lon,
        radiusKm: r,
        createdAt: new Date().toISOString(),
        source: 'visit',
        label: loc.name,
      },
    ];
    setFogCircles(nextFog);
    saveFogCircles(nextFog);
    showToast(`✨ ${loc.name} wurde auf deiner Karte freigerubbelt!`);
  }

  function handleDeleteVisit(id: string) {
    const nextVisits = visits.filter((v) => v.id !== id);
    setVisits(nextVisits);
    saveVisitedPlaces(nextVisits);
    const nextFog = fogCircles.filter((c) => c.id !== `fog-${id}`);
    setFogCircles(nextFog);
    saveFogCircles(nextFog);
    showToast('Eintrag aus dem Sammelbuch entfernt.');
  }

  function handleImportBackup(data: {
    home: HomeLocation;
    visits: VisitedPlace[];
    fogCircles: FogCircle[];
  }) {
    setHome(data.home);
    setVisits(data.visits);
    setFogCircles(data.fogCircles);
    saveHomeLocation(data.home);
    saveVisitedPlaces(data.visits);
    saveFogCircles(data.fogCircles);
  }

  function handleShowOnMap(dest: Destination) {
    setFocusedDestination(dest);
    setActiveTab('karte');
  }

  return (
    <div className="min-h-screen bg-atlas-paper flex flex-col">
      <Header
        home={home}
        weather={weather}
        weatherLoading={weatherLoading}
        checkingUpdate={checkingUpdate}
        availableVersion={availableVersion}
        onCheckUpdate={() => void checkForAppUpdate(true)}
        onOpenWeather={() => setWeatherModalOpen(true)}
        onOpenLocation={() => setLocationModalOpen(true)}
      />

      {availableVersion && (
        <button
          type="button"
          onClick={() => void applyAppUpdate()}
          className="w-full bg-[#F1C76A] hover:bg-[#E7B952] text-[#1E2421] text-xs sm:text-sm font-semibold py-2 px-4 text-center transition cursor-pointer shadow-xs"
        >
          🔄 Neue Version <strong>v{availableVersion}</strong> verfügbar – <u>hier tippen zum sofortigen Laden</u>
        </button>
      )}

      {/* Desktop Top Navigation */}
      <nav className="hidden sm:block bg-[#FFFDF9]/90 backdrop-blur-sm border-b border-[#1F4E3D]/12 sticky top-[64px] z-20">
        <div className="max-w-5xl mx-auto px-4 flex items-center gap-1.5 py-2">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`px-4 py-2.5 rounded-2xl text-sm font-bold flex items-center gap-2 transition cursor-pointer ${
                  active
                    ? 'bg-[#1F4E3D] text-white shadow-sm'
                    : 'text-[#3D4C45] hover:bg-[#F1E9DA]'
                }`}
              >
                <Icon className={`w-4 h-4 ${active ? 'text-[#F1C76A]' : 'text-[#C86D3B]'}`} />
                <span>{item.label}</span>
                {item.id === 'tagebuch' && visits.length > 0 && (
                  <span
                    className={`text-[11px] px-1.5 py-0.5 rounded-full ${
                      active ? 'bg-white/20 text-white' : 'bg-[#1F4E3D]/10 text-[#1F4E3D]'
                    }`}
                  >
                    {visits.length}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Main Content */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 py-5 pb-28 sm:pb-10">
        {activeTab === 'planen' && (
          <PlannerView
            home={home}
            weather={weather}
            weatherLoading={weatherLoading}
            transport={transport}
            budget={budget}
            mood={mood}
            preferDry={preferDry}
            destinations={destinations}
            currentIndex={currentIndex}
            loadingDestinations={loadingDestinations}
            visits={visits}
            onChangeTransport={setTransport}
            onChangeBudget={setBudget}
            onChangeMood={setMood}
            onTogglePreferDry={setPreferDry}
            onSearch={(force) => runDestinationSearch({ forceRefresh: force })}
            onSelectIndex={setCurrentIndex}
            onOpenWheel={() => setActiveTab('gluecksrad')}
            onShowOnMap={handleShowOnMap}
            onMarkVisited={(dest, destWeather) =>
              setVisitModalState({ open: true, dest, weather: destWeather ?? weather })
            }
            onOpenWeather={() => setWeatherModalOpen(true)}
          />
        )}

        {activeTab === 'gluecksrad' && (
          <LuckyWheelView
            destinations={destinations}
            home={home}
            loading={loadingDestinations}
            transport={transport}
            budget={budget}
            soundEnabled={soundEnabled}
            visits={visits}
            onToggleSound={handleToggleSound}
            onRefreshWheel={(randomMood) => {
              if (randomMood) setMood(randomMood);
              runDestinationSearch({ forceRefresh: true, overrideMood: randomMood });
            }}
            onShowOnMap={handleShowOnMap}
            onMarkVisited={(dest, destWeather) =>
              setVisitModalState({ open: true, dest, weather: destWeather ?? weather })
            }
          />
        )}

        {activeTab === 'karte' && (
          <ExplorerMapView
            home={home}
            fogCircles={fogCircles}
            visits={visits}
            focusedDestination={focusedDestination}
            transport={transport}
            onAddScratchCircle={handleAddScratchCircle}
            onUndoLastScratch={handleUndoLastScratch}
            onGpsCheckIn={handleGpsCheckIn}
            onMarkDestinationVisited={(dest) =>
              setVisitModalState({ open: true, dest, weather })
            }
          />
        )}

        {activeTab === 'tagebuch' && (
          <LogbookView
            home={home}
            visits={visits}
            fogCircles={fogCircles}
            onDeleteVisit={handleDeleteVisit}
            onQuickAddVisit={handleQuickAddVisit}
            onImportBackup={handleImportBackup}
            onJumpToMap={(lat, lon, name) => {
              setFocusedDestination({
                id: `jump-${Date.now()}`,
                name,
                lat,
                lon,
                category: 'unbekannt',
                categoryLabel: 'Besuchter Ort',
                description: '',
                source: 'curated',
                distanceKm: 0,
                bearingDeg: 0,
                compassDir: '',
                estimatedMinutes: 0,
                isIndoorFriendly: false,
              });
              setActiveTab('karte');
            }}
          />
        )}
      </main>

      {/* Footer with visible version number */}
      <footer className="hidden sm:block border-t border-[#1F4E3D]/10 bg-[#FFFDF9]/80 py-4 text-center text-xs text-[#64746D]">
        <span>
          {APP_NAME} · Spontan-Ausflugs-Glücksrad &amp; Entdecker-Karte ·{' '}
          <strong className="text-[#1F4E3D]">v{APP_VERSION}</strong> · Live-Wetter via Open-Meteo &amp; Kartendaten via OpenStreetMap / Wikipedia
        </span>
      </footer>

      {/* Mobile Bottom Tab Bar */}
      <nav className="sm:hidden fixed bottom-0 left-0 right-0 z-30 bg-[#FFFDF9]/95 backdrop-blur-md border-t border-[#1F4E3D]/15 shadow-[0_-4px_20px_rgba(0,0,0,0.06)] safe-bottom">
        <div className="grid grid-cols-4 px-2 pt-2">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex flex-col items-center justify-center py-1.5 rounded-2xl transition cursor-pointer ${
                  active ? 'text-[#1F4E3D]' : 'text-[#6D7B74]'
                }`}
              >
                <div
                  className={`p-1.5 rounded-xl transition ${
                    active ? 'bg-[#1F4E3D] text-[#F1C76A]' : ''
                  }`}
                >
                  <Icon className="w-5 h-5" />
                </div>
                <span className={`text-[11px] mt-0.5 ${active ? 'font-bold' : 'font-medium'}`}>
                  {item.shortLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-24 sm:bottom-6 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-2xl bg-[#1E2421] text-[#FAF7F2] text-xs sm:text-sm font-semibold shadow-xl border border-[#F1C76A]/30 max-w-[90vw] text-center">
          {toast}
        </div>
      )}

      {/* Modals */}
      <LocationModal
        open={locationModalOpen}
        currentHome={home}
        onSelect={handleSelectHome}
        onClose={() => setLocationModalOpen(false)}
      />

      <WeatherModal
        open={weatherModalOpen}
        home={weatherOverrideHome ?? home}
        onClose={() => {
          setWeatherModalOpen(false);
          try {
            const u = new URL(window.location.href);
            if (u.searchParams.has('weather')) {
              u.searchParams.delete('weather');
              u.searchParams.delete('lat');
              u.searchParams.delete('lon');
              u.searchParams.delete('city');
              window.history.replaceState(null, '', u.pathname + u.search + u.hash);
            }
          } catch {
            // ignore
          }
        }}
      />

      <VisitModal
        open={visitModalState.open}
        destination={visitModalState.dest}
        transport={transport}
        weather={visitModalState.weather}
        onConfirm={handleConfirmVisit}
        onClose={() => setVisitModalState({ open: false, dest: null, weather: null })}
      />
    </div>
  );
}
