import { useRef, useState } from 'react';
import {
  Award,
  Download,
  Loader2,
  MapPin,
  Navigation,
  Plus,
  Search,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  buildAppleMapsUrl,
  buildGoogleMapsUrl,
  searchLocations,
} from '../services/geo';
import {
  computeBadges,
  createBackupJson,
  estimateRevealedAreaKm2,
  getExplorerRank,
  parseBackupJson,
} from '../services/storage';
import type {
  FogCircle,
  HomeLocation,
  MoodType,
  TransportMode,
  VisitedPlace,
} from '../types';

interface LogbookViewProps {
  home: HomeLocation;
  visits: VisitedPlace[];
  fogCircles: FogCircle[];
  onDeleteVisit: (id: string) => void;
  onQuickAddVisit: (loc: HomeLocation, category: MoodType, transport: TransportMode, note: string) => void;
  onImportBackup: (data: { home: HomeLocation; visits: VisitedPlace[]; fogCircles: FogCircle[] }) => void;
  onJumpToMap: (lat: number, lon: number, name: string) => void;
}

const TRANSPORT_EMOJI: Record<string, string> = {
  mopped: '🏍️ Mopped / Auto',
  rad: '🚲 Fahrrad',
  fuss: '🥾 Zu Fuß',
  oepnv: '🚆 Bahn / ÖPNV',
  auto_bahn: '🚗 Auto / Bahn',
};

const CATEGORY_LABEL: Record<MoodType, string> = {
  aussicht: '🏔️ Aussicht',
  kaffee: '☕ Kaffee & Kuchen',
  kultur: '🏛️ Kultur',
  unbekannt: '🧭 Entdeckung',
};

export function LogbookView({
  home,
  visits,
  fogCircles,
  onDeleteVisit,
  onQuickAddVisit,
  onImportBackup,
  onJumpToMap,
}: LogbookViewProps) {
  const [showAddForm, setShowAddForm] = useState(false);
  const [placeQuery, setPlaceQuery] = useState('');
  const [placeResults, setPlaceResults] = useState<HomeLocation[]>([]);
  const [selectedLoc, setSelectedLoc] = useState<HomeLocation | null>(null);
  const [searching, setSearching] = useState(false);
  const [addCategory, setAddCategory] = useState<MoodType>('aussicht');
  const [addTransport, setAddTransport] = useState<TransportMode>('mopped');
  const [addNote, setAddNote] = useState('');
  const [backupNotice, setBackupNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const areaKm2 = estimateRevealedAreaKm2(fogCircles);
  const rank = getExplorerRank(visits.length, areaKm2);
  const badges = computeBadges(visits, fogCircles);
  const unlockedCount = badges.filter((b) => b.unlocked).length;

  const collectedRegions = Array.from(
    new Set(visits.map((v) => v.region).filter((r): r is string => Boolean(r)))
  ).sort((a, b) => a.localeCompare(b, 'de'));

  async function handleSearchPlace(e: React.FormEvent) {
    e.preventDefault();
    if (placeQuery.trim().length < 2) return;
    setSearching(true);
    try {
      const res = await searchLocations(placeQuery);
      setPlaceResults(res);
    } finally {
      setSearching(false);
    }
  }

  function handleSaveManual() {
    if (!selectedLoc) return;
    onQuickAddVisit(selectedLoc, addCategory, addTransport, addNote.trim());
    setSelectedLoc(null);
    setPlaceQuery('');
    setPlaceResults([]);
    setAddNote('');
    setShowAddForm(false);
  }

  function handleExport() {
    const json = createBackupJson(home, visits, fogCircles);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `entdecker-karte-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupNotice('Backup heruntergeladen! Damit kannst du deine Karte jederzeit sichern oder aufs neue Handy übernehmen.');
  }

  function handleImportFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = parseBackupJson(String(reader.result || ''));
        onImportBackup({
          home: parsed.home,
          visits: parsed.visits,
          fogCircles: parsed.fogCircles,
        });
        setBackupNotice(`Backup geladen: ${parsed.visits.length} besuchte Orte wiederhergestellt!`);
      } catch (err) {
        setBackupNotice(err instanceof Error ? err.message : 'Datei konnte nicht gelesen werden.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  }

  return (
    <div className="space-y-5">
      {/* Summary Header */}
      <section className="bg-[#1F4E3D] text-[#FAF7F2] rounded-3xl p-5 sm:p-6 shadow-md">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-14 h-14 rounded-2xl bg-white/12 border border-[#F1C76A]/40 text-3xl flex items-center justify-center shrink-0">
              {rank.emoji}
            </div>
            <div>
              <div className="text-xs font-semibold text-[#F1C76A] uppercase tracking-wider">
                Persönliches Sammelbuch
              </div>
              <h2 className="font-display text-2xl font-bold">{rank.title}</h2>
              <p className="text-xs sm:text-sm text-[#D4E6DE] mt-0.5">
                {visits.length} {visits.length === 1 ? 'besuchtes Ziel' : 'besuchte Ziele'} ·{' '}
                {collectedRegions.length} {collectedRegions.length === 1 ? 'Region' : 'Regionen'} ·{' '}
                {areaKm2.toLocaleString('de-DE')} km² freigerubbelt
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="px-4 py-3 rounded-2xl bg-[#F1C76A] text-[#1E2421] font-bold text-sm flex items-center justify-center gap-2 hover:bg-[#E7B952] transition cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Ort nachtragen</span>
          </button>
        </div>
      </section>

      {/* Optional Manual Place Add Form */}
      {showAddForm && (
        <section className="bg-[#FFFDF9] rounded-3xl p-5 border border-[#C86D3B]/30 shadow-sm space-y-4">
          <h3 className="font-display text-lg font-bold text-[#1E2421]">
            Bereits besuchten Ort nachtragen &amp; freirubbeln
          </h3>

          <form onSubmit={handleSearchPlace} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#64746D] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={placeQuery}
                onChange={(e) => setPlaceQuery(e.target.value)}
                placeholder="Ortsname suchen (z. B. Rothenburg, Feldberg, Konstanz…)"
                className="w-full pl-10 pr-3 py-2.5 rounded-xl border border-[#1F4E3D]/20 bg-white text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={searching}
              className="px-4 py-2.5 rounded-xl bg-[#1F4E3D] text-white font-semibold text-sm cursor-pointer"
            >
              {searching ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Suchen'}
            </button>
          </form>

          {placeResults.length > 0 && !selectedLoc && (
            <div className="divide-y divide-[#1F4E3D]/10 border border-[#1F4E3D]/15 rounded-2xl overflow-hidden bg-white">
              {placeResults.slice(0, 5).map((r, i) => (
                <button
                  key={`${r.name}-${i}`}
                  type="button"
                  onClick={() => setSelectedLoc(r)}
                  className="w-full px-4 py-2.5 text-left flex items-center justify-between hover:bg-[#F7F3EB] cursor-pointer"
                >
                  <div>
                    <div className="font-semibold text-sm">{r.name}</div>
                    {r.region && <div className="text-xs text-[#64746D]">{r.region}</div>}
                  </div>
                  <span className="text-xs font-bold text-[#C86D3B]">Auswählen</span>
                </button>
              ))}
            </div>
          )}

          {selectedLoc && (
            <div className="space-y-3 p-4 rounded-2xl bg-[#F7F3EB]">
              <div className="flex items-center justify-between">
                <div className="font-bold text-sm text-[#1F4E3D]">
                  📍 {selectedLoc.name} {selectedLoc.region ? `(${selectedLoc.region})` : ''}
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedLoc(null)}
                  className="text-xs text-[#64746D] underline cursor-pointer"
                >
                  Ändern
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <select
                  value={addCategory}
                  onChange={(e) => setAddCategory(e.target.value as MoodType)}
                  className="px-3 py-2 rounded-xl border border-[#1F4E3D]/20 bg-white text-sm"
                >
                  <option value="aussicht">🏔️ Aussicht</option>
                  <option value="kaffee">☕ Kaffee &amp; Kuchen</option>
                  <option value="kultur">🏛️ Kultur</option>
                  <option value="unbekannt">🧭 Entdeckung</option>
                </select>
                <select
                  value={addTransport}
                  onChange={(e) => setAddTransport(e.target.value as TransportMode)}
                  className="px-3 py-2 rounded-xl border border-[#1F4E3D]/20 bg-white text-sm"
                >
                  <option value="mopped">🏍️ Mopped / Auto</option>
                  <option value="rad">🚲 Fahrrad</option>
                  <option value="fuss">🥾 Zu Fuß</option>
                  <option value="oepnv">🚆 Bahn / ÖPNV</option>
                </select>
              </div>

              <input
                type="text"
                value={addNote}
                onChange={(e) => setAddNote(e.target.value)}
                placeholder="Kurze Erinnerung (optional)"
                className="w-full px-3 py-2 rounded-xl border border-[#1F4E3D]/20 bg-white text-sm"
              />

              <button
                type="button"
                onClick={handleSaveManual}
                className="w-full py-3 rounded-xl bg-[#C86D3B] text-white font-bold text-sm hover:bg-[#B25C2E] cursor-pointer"
              >
                Ins Sammelbuch &amp; Karte freirubbeln ✨
              </button>
            </div>
          )}
        </section>
      )}

      {/* Collected Landkreise / Regions */}
      <section className="bg-[#FFFDF9] rounded-3xl p-5 border border-[#1F4E3D]/15 shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-lg font-bold text-[#1E2421]">
            Gesammelte Regionen &amp; Landkreise
          </h3>
          <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-[#F7F3EB] text-[#1F4E3D]">
            {collectedRegions.length} gesammelt
          </span>
        </div>

        {collectedRegions.length === 0 ? (
          <p className="text-sm text-[#54635C]">
            Noch keine Regionen gestempelt – sobald du dein erstes Ausflugsziel freirubbelst, erscheint der Landkreis hier!
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {collectedRegions.map((reg) => (
              <span
                key={reg}
                className="px-3 py-1.5 rounded-full bg-[#F1E9DA] border border-[#D49A3A]/40 text-xs font-bold text-[#1F4E3D] flex items-center gap-1.5"
              >
                <MapPin className="w-3.5 h-3.5 text-[#C86D3B]" />
                {reg}
              </span>
            ))}
          </div>
        )}
      </section>

      {/* Badges */}
      <section className="bg-[#FFFDF9] rounded-3xl p-5 border border-[#1F4E3D]/15 shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-lg font-bold text-[#1E2421] flex items-center gap-2">
            <Award className="w-5 h-5 text-[#D49A3A]" />
            <span>Entdecker-Abzeichen</span>
          </h3>
          <span className="text-xs font-bold text-[#54635C]">
            {unlockedCount} / {badges.length} frei
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {badges.map((b) => (
            <div
              key={b.id}
              className={`p-3.5 rounded-2xl border transition ${
                b.unlocked
                  ? 'bg-[#F7F3EB] border-[#D49A3A]/50 shadow-xs'
                  : 'bg-neutral-50/70 border-neutral-200 opacity-60'
              }`}
            >
              <div className="flex items-center justify-between mb-1">
                <span className={`text-2xl ${b.unlocked ? '' : 'grayscale'}`}>{b.emoji}</span>
                {b.progressText && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white text-[#54635C] border border-[#1F4E3D]/10">
                    {b.progressText}
                  </span>
                )}
              </div>
              <div className="font-bold text-xs sm:text-sm text-[#1E2421] leading-tight">
                {b.title}
              </div>
              <p className="text-[11px] text-[#54635C] mt-1 leading-snug">{b.description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Visited Places Timeline */}
      <section className="bg-[#FFFDF9] rounded-3xl p-5 border border-[#1F4E3D]/15 shadow-xs space-y-3">
        <h3 className="font-display text-lg font-bold text-[#1E2421]">
          Besuchte Orte ({visits.length})
        </h3>

        {visits.length === 0 ? (
          <div className="p-8 rounded-2xl bg-[#F7F3EB] text-center space-y-2">
            <div className="text-3xl">🧭</div>
            <p className="font-semibold text-sm text-[#1E2421]">Dein Tagebuch wartet auf den ersten Eintrag</p>
            <p className="text-xs text-[#54635C]">
              Wähle unter „Wohin heute?“ oder am „Glücksrad“ ein Ziel aus und tippe nach dem Ausflug auf „Dort gewesen – Karte freirubbeln!“.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {visits.map((v) => {
              const dateStr = new Date(v.visitedAt).toLocaleDateString('de-DE', {
                weekday: 'short',
                day: '2-digit',
                month: 'long',
                year: 'numeric',
              });
              return (
                <div
                  key={v.id}
                  className="p-4 rounded-2xl bg-[#FAF7F2] border border-[#1F4E3D]/12 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="font-display font-bold text-base text-[#1E2421]">{v.name}</h4>
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#54635C] mt-0.5">
                        <span>{dateStr}</span>
                        <span>·</span>
                        <span>{TRANSPORT_EMOJI[v.transport]}</span>
                        <span>·</span>
                        <span>{CATEGORY_LABEL[v.category]}</span>
                        {v.region && (
                          <>
                            <span>·</span>
                            <span className="font-semibold text-[#1F4E3D]">{v.region}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-0.5 shrink-0">
                      {Array.from({ length: v.rating }).map((_, idx) => (
                        <Star key={idx} className="w-3.5 h-3.5 fill-[#D49A3A] text-[#D49A3A]" />
                      ))}
                    </div>
                  </div>

                  {v.note && (
                    <p className="text-sm text-[#2D3832] bg-white px-3.5 py-2 rounded-xl border border-[#1F4E3D]/10 italic">
                      „{v.note}“
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                      <button
                        type="button"
                        onClick={() => onJumpToMap(v.lat, v.lon, v.name)}
                        className="px-2.5 py-1.5 rounded-lg bg-white border border-[#1F4E3D]/15 text-[#1F4E3D] hover:bg-[#EFE9DC] cursor-pointer"
                      >
                        Auf Karte zeigen
                      </button>
                      <a
                        href={buildAppleMapsUrl(v.lat, v.lon, v.name, v.transport)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1.5 rounded-lg bg-white border border-[#1F4E3D]/15 text-[#1E2421] inline-flex items-center gap-1 hover:bg-[#EFE9DC]"
                      >
                        <Navigation className="w-3 h-3" /> Apple
                      </a>
                      <a
                        href={buildGoogleMapsUrl(v.lat, v.lon, v.transport)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1.5 rounded-lg bg-white border border-[#1F4E3D]/15 text-[#C86D3B] inline-flex items-center gap-1 hover:bg-[#EFE9DC]"
                      >
                        <Navigation className="w-3 h-3" /> Google
                      </a>
                    </div>

                    <button
                      type="button"
                      onClick={() => onDeleteVisit(v.id)}
                      className="p-1.5 rounded-lg text-[#7A8881] hover:text-red-700 hover:bg-red-50 transition cursor-pointer"
                      title="Eintrag löschen"
                      aria-label="Eintrag löschen"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Backup Export / Import */}
      <section className="bg-[#FFFDF9] rounded-3xl p-5 border border-[#1F4E3D]/15 shadow-xs space-y-3">
        <div>
          <h3 className="font-display text-base font-bold text-[#1E2421]">
            Entdecker-Karte sichern &amp; übertragen
          </h3>
          <p className="text-xs text-[#54635C]">
            Deine Daten liegen privat direkt auf deinem Gerät. Mit einem Backup kannst du deine Karte jederzeit zwischen iPhone und Computer austauschen.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={handleExport}
            className="px-4 py-2.5 rounded-xl bg-[#1F4E3D] text-white text-xs sm:text-sm font-semibold flex items-center gap-2 hover:bg-[#163B2E] cursor-pointer"
          >
            <Download className="w-4 h-4 text-[#F1C76A]" />
            <span>Backup speichern (JSON)</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="px-4 py-2.5 rounded-xl bg-[#F7F3EB] text-[#1E2421] border border-[#1F4E3D]/20 text-xs sm:text-sm font-semibold flex items-center gap-2 hover:bg-[#EFE9DC] cursor-pointer"
          >
            <Upload className="w-4 h-4 text-[#C86D3B]" />
            <span>Backup laden</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            onChange={handleImportFile}
            className="hidden"
          />
        </div>

        {backupNotice && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-medium">
            {backupNotice}
          </div>
        )}
      </section>
    </div>
  );
}
