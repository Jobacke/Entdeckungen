import { useCallback, useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import {
  Eraser,
  Eye,
  EyeOff,
  Home,
  Layers,
  Loader2,
  LocateFixed,
  Sparkles,
  Undo2,
} from 'lucide-react';
import {
  buildAppleMapsUrl,
  buildGoogleMapsUrl,
  getCurrentGpsPosition,
  haversineKm,
  reverseGeocode,
} from '../services/geo';
import { estimateRevealedAreaKm2, getExplorerRank } from '../services/storage';
import type {
  Destination,
  FogCircle,
  HomeLocation,
  TransportMode,
  VisitedPlace,
} from '../types';

interface ExplorerMapViewProps {
  home: HomeLocation;
  fogCircles: FogCircle[];
  visits: VisitedPlace[];
  focusedDestination: Destination | null;
  transport: TransportMode;
  onAddScratchCircle: (circle: FogCircle) => void;
  onUndoLastScratch: () => void;
  onGpsCheckIn: (data: {
    name: string;
    lat: number;
    lon: number;
    region?: string;
    state?: string;
  }) => void;
  onMarkDestinationVisited: (dest: Destination) => void;
}

type MapStyleId = 'osm_de' | 'topo' | 'osm';

const TILE_LAYERS: Record<
  MapStyleId,
  { name: string; url: string; attribution: string; maxZoom: number }
> = {
  osm_de: {
    name: 'Atlas DE',
    url: 'https://tile.openstreetmap.de/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap-Mitwirkende',
    maxZoom: 18,
  },
  topo: {
    name: 'Topo / Natur',
    url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap &copy; OpenTopoMap',
    maxZoom: 17,
  },
  osm: {
    name: 'Klassisch',
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap-Mitwirkende',
    maxZoom: 19,
  },
};

export function ExplorerMapView({
  home,
  fogCircles,
  visits,
  focusedDestination,
  transport,
  onAddScratchCircle,
  onUndoLastScratch,
  onGpsCheckIn,
  onMarkDestinationVisited,
}: ExplorerMapViewProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [mapStyle, setMapStyle] = useState<MapStyleId>('osm_de');
  const [fogEnabled, setFogEnabled] = useState(true);
  const [scratchMode, setScratchMode] = useState(false);
  const [brushKm, setBrushKm] = useState<number>(6);
  const [gpsCheckingIn, setGpsCheckingIn] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const isScratchingRef = useRef(false);
  const lastScratchLatLonRef = useRef<{ lat: number; lon: number } | null>(null);
  const fogCirclesRef = useRef(fogCircles);
  fogCirclesRef.current = fogCircles;
  const fogEnabledRef = useRef(fogEnabled);
  fogEnabledRef.current = fogEnabled;

  const areaKm2 = estimateRevealedAreaKm2(fogCircles);
  const uniqueRegions = new Set(visits.map((v) => v.region).filter(Boolean)).size;
  const rank = getExplorerRank(visits.length, areaKm2);
  const hasScratchToUndo = fogCircles.some((c) => c.source === 'scratch');

  // Redraw Fog-of-War HTML5 Canvas aligned to Leaflet projection
  const drawFog = useCallback(() => {
    const map = mapRef.current;
    const canvas = canvasRef.current;
    if (!map || !canvas) return;

    const size = map.getSize();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(size.x * dpr) || canvas.height !== Math.round(size.y * dpr)) {
      canvas.width = Math.round(size.x * dpr);
      canvas.height = Math.round(size.y * dpr);
      canvas.style.width = `${size.x}px`;
      canvas.style.height = `${size.y}px`;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size.x, size.y);

    if (!fogEnabledRef.current) return;

    // 1. Atmospheric warm dark parchment-pine fog blanket
    ctx.fillStyle = 'rgba(26, 46, 39, 0.72)';
    ctx.fillRect(0, 0, size.x, size.y);

    // Subtle cartographic dot texture on fog
    ctx.fillStyle = 'rgba(241, 199, 106, 0.08)';
    const step = 28;
    for (let x = 14; x < size.x; x += step) {
      for (let y = 14; y < size.y; y += step) {
        ctx.fillRect(x, y, 1.5, 1.5);
      }
    }

    // Helper: meters to pixels at a given latitude
    const zoom = map.getZoom();
    const metersPerPixel = (lat: number) =>
      (40075016.686 * Math.abs(Math.cos((lat * Math.PI) / 180))) / Math.pow(2, zoom + 8);

    // 2. Punch out revealed circles with soft feathered edges
    ctx.globalCompositeOperation = 'destination-out';
    for (const c of fogCirclesRef.current) {
      const pt = map.latLngToContainerPoint([c.lat, c.lon]);
      const rPx = Math.max(14, (c.radiusKm * 1000) / metersPerPixel(c.lat));
      if (pt.x + rPx < -50 || pt.x - rPx > size.x + 50 || pt.y + rPx < -50 || pt.y - rPx > size.y + 50) {
        continue;
      }
      const grad = ctx.createRadialGradient(pt.x, pt.y, rPx * 0.58, pt.x, pt.y, rPx);
      grad.addColorStop(0, 'rgba(0, 0, 0, 1)');
      grad.addColorStop(0.8, 'rgba(0, 0, 0, 0.92)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, rPx, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Subtle golden explorer rim around visited & home circles
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = 'rgba(241, 199, 106, 0.42)';
    ctx.lineWidth = 1.6;
    for (const c of fogCirclesRef.current) {
      if (c.source === 'scratch') continue;
      const pt = map.latLngToContainerPoint([c.lat, c.lon]);
      const rPx = Math.max(14, (c.radiusKm * 1000) / metersPerPixel(c.lat));
      if (pt.x + rPx < -50 || pt.x - rPx > size.x + 50 || pt.y + rPx < -50 || pt.y - rPx > size.y + 50) {
        continue;
      }
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, rPx * 0.94, 0, Math.PI * 2);
      ctx.stroke();
    }
  }, []);

  // Initialize Leaflet map
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [home.lat, home.lon],
      zoom: 10,
      zoomControl: true,
    });

    const layerCfg = TILE_LAYERS.osm_de;
    const tileLayer = L.tileLayer(layerCfg.url, {
      attribution: layerCfg.attribution,
      maxZoom: layerCfg.maxZoom,
    }).addTo(map);

    const markersGroup = L.layerGroup().addTo(map);

    mapRef.current = map;
    tileLayerRef.current = tileLayer;
    markersLayerRef.current = markersGroup;

    map.on('move zoom resize viewreset', drawFog);
    setTimeout(() => {
      map.invalidateSize();
      drawFog();
    }, 120);

    return () => {
      map.off('move zoom resize viewreset', drawFog);
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      markersLayerRef.current = null;
    };
  }, [drawFog]);

  // Update tile layer on style switch
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }
    const cfg = TILE_LAYERS[mapStyle];
    tileLayerRef.current = L.tileLayer(cfg.url, {
      attribution: cfg.attribution,
      maxZoom: cfg.maxZoom,
    }).addTo(map);
  }, [mapStyle]);

  // Redraw fog when circles or toggle change
  useEffect(() => {
    drawFog();
  }, [fogCircles, fogEnabled, drawFog]);

  // Toggle Leaflet pan/zoom while scratching
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (scratchMode) {
      map.dragging.disable();
      map.doubleClickZoom.disable();
    } else {
      map.dragging.enable();
      map.doubleClickZoom.enable();
    }
  }, [scratchMode]);

  // Pan to focused destination when coming from Planner / Wheel
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusedDestination) return;
    map.setView([focusedDestination.lat, focusedDestination.lon], 11, { animate: true });
  }, [focusedDestination]);

  // Render Markers (Home, Visited Places, Focused Destination)
  useEffect(() => {
    const group = markersLayerRef.current;
    if (!group) return;
    group.clearLayers();

    // Home marker
    const homeIcon = L.divIcon({
      className: '',
      html: `<div style="width:32px;height:32px;border-radius:999px;background:#1F4E3D;border:3px solid #FAF7F2;box-shadow:0 3px 10px rgba(0,0,0,0.3);display:flex;align-items:center;justify-content:center;color:#F1C76A;font-size:15px;">🏠</div>`,
      iconSize: [32, 32],
      iconAnchor: [16, 16],
    });
    L.marker([home.lat, home.lon], { icon: homeIcon })
      .bindPopup(
        `<div style="font-size:13px;"><strong>Startpunkt: ${home.name}</strong><br/><span style="color:#54635C;">Dein Heimat-Kompass</span></div>`
      )
      .addTo(group);

    // Visited markers (Gold collector pins)
    for (const v of visits) {
      const visitIcon = L.divIcon({
        className: '',
        html: `<div style="width:28px;height:28px;border-radius:999px;background:#D49A3A;border:2.5px solid #FAF7F2;box-shadow:0 3px 8px rgba(0,0,0,0.28);display:flex;align-items:center;justify-content:center;color:#1E2421;font-size:13px;font-weight:700;">★</div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      });
      const dateStr = new Date(v.visitedAt).toLocaleDateString('de-DE');
      const apple = buildAppleMapsUrl(v.lat, v.lon, v.name, v.transport);
      const google = buildGoogleMapsUrl(v.lat, v.lon, v.transport);
      const stars = '★'.repeat(v.rating);

      L.marker([v.lat, v.lon], { icon: visitIcon })
        .bindPopup(
          `<div style="min-width:190px;font-size:13px;line-height:1.4;">
            <div style="font-weight:700;color:#1E2421;font-size:14px;">${v.name}</div>
            <div style="color:#B57B2C;font-size:12px;">${stars} · ${dateStr}</div>
            ${v.region ? `<div style="color:#54635C;font-size:11px;margin-top:2px;">📍 ${v.region}</div>` : ''}
            ${v.note ? `<div style="margin-top:6px;padding:6px 8px;background:#F7F3EB;border-radius:8px;font-size:12px;">„${v.note}“</div>` : ''}
            <div style="margin-top:8px;display:flex;gap:8px;font-size:12px;font-weight:600;">
              <a href="${apple}" target="_blank" rel="noopener" style="color:#1F4E3D;">Apple Karten</a>
              <span>·</span>
              <a href="${google}" target="_blank" rel="noopener" style="color:#C86D3B;">Google Maps</a>
            </div>
          </div>`
        )
        .addTo(group);
    }

    // Focused destination marker (pulsing terracotta pin)
    if (focusedDestination) {
      const focusIcon = L.divIcon({
        className: '',
        html: `<div class="marker-pulse" style="position:relative;width:34px;height:34px;border-radius:999px;background:#C86D3B;border:3px solid #FAF7F2;box-shadow:0 4px 12px rgba(0,0,0,0.35);display:flex;align-items:center;justify-content:center;color:white;font-size:16px;">🧭</div>`,
        iconSize: [34, 34],
        iconAnchor: [17, 17],
      });
      const marker = L.marker([focusedDestination.lat, focusedDestination.lon], {
        icon: focusIcon,
        zIndexOffset: 500,
      }).addTo(group);

      const apple = buildAppleMapsUrl(
        focusedDestination.lat,
        focusedDestination.lon,
        focusedDestination.name,
        transport
      );
      const google = buildGoogleMapsUrl(focusedDestination.lat, focusedDestination.lon, transport);

      marker.bindPopup(
        `<div style="min-width:200px;font-size:13px;line-height:1.4;">
          <div style="font-size:11px;font-weight:700;color:#C86D3B;text-transform:uppercase;">Aktueller Vorschlag</div>
          <div style="font-weight:700;color:#1E2421;font-size:14px;margin-top:2px;">${focusedDestination.name}</div>
          <div style="color:#54635C;font-size:12px;">${focusedDestination.distanceKm.toFixed(1).replace('.', ',')} km ${focusedDestination.compassDir}</div>
          <div style="margin-top:8px;display:flex;gap:8px;font-size:12px;font-weight:600;">
            <a href="${apple}" target="_blank" rel="noopener" style="color:#1F4E3D;">Apple Karten</a>
            <span>·</span>
            <a href="${google}" target="_blank" rel="noopener" style="color:#C86D3B;">Google Maps</a>
          </div>
        </div>`
      );
      marker.openPopup();
    }
  }, [home, visits, focusedDestination, transport]);

  // Scratch pointer handlers on canvas
  function scratchAtClientPos(clientX: number, clientY: number) {
    const map = mapRef.current;
    const canvas = canvasRef.current;
    if (!map || !canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const latlng = map.containerPointToLatLng([x, y]);

    const prev = lastScratchLatLonRef.current;
    if (prev && haversineKm(prev, { lat: latlng.lat, lon: latlng.lng }) < brushKm * 0.42) {
      return;
    }
    lastScratchLatLonRef.current = { lat: latlng.lat, lon: latlng.lng };
    onAddScratchCircle({
      id: `scratch-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      lat: latlng.lat,
      lon: latlng.lng,
      radiusKm: brushKm,
      createdAt: new Date().toISOString(),
      source: 'scratch',
    });
  }

  async function handleLiveGpsCheckIn() {
    setStatusMsg(null);
    setGpsCheckingIn(true);
    try {
      const coords = await getCurrentGpsPosition();
      const info = await reverseGeocode(coords.lat, coords.lon);
      onGpsCheckIn({
        name: info.name,
        lat: coords.lat,
        lon: coords.lon,
        region: info.region,
        state: info.state,
      });
      mapRef.current?.setView([coords.lat, coords.lon], 12, { animate: true });
      setStatusMsg(`✨ Eingecheckt in ${info.name}${info.region ? ` (${info.region})` : ''} – Nebel gelichtet!`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'GPS Check-in fehlgeschlagen.');
    } finally {
      setGpsCheckingIn(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Explorer Stats Banner */}
      <section className="bg-[#FFFDF9] rounded-3xl p-4 sm:p-5 border border-[#1F4E3D]/15 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-[#1F4E3D] text-2xl flex items-center justify-center shadow-xs shrink-0">
              {rank.emoji}
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#C86D3B]">
                Dein Entdecker-Rang
              </div>
              <h2 className="font-display text-lg sm:text-xl font-bold text-[#1E2421] leading-tight">
                {rank.title}
              </h2>
              <p className="text-xs text-[#54635C]">{rank.nextGoal}</p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            <div className="px-3 py-2 rounded-2xl bg-[#F7F3EB] text-center">
              <div className="font-display font-bold text-base sm:text-lg text-[#1F4E3D]">
                {areaKm2.toLocaleString('de-DE')}
              </div>
              <div className="text-[10px] sm:text-[11px] text-[#54635C] font-medium">km² entdeckt</div>
            </div>
            <div className="px-3 py-2 rounded-2xl bg-[#F7F3EB] text-center">
              <div className="font-display font-bold text-base sm:text-lg text-[#C86D3B]">
                {visits.length}
              </div>
              <div className="text-[10px] sm:text-[11px] text-[#54635C] font-medium">
                {visits.length === 1 ? 'Ziel' : 'Ziele'}
              </div>
            </div>
            <div className="px-3 py-2 rounded-2xl bg-[#F7F3EB] text-center">
              <div className="font-display font-bold text-base sm:text-lg text-[#8A5A12]">
                {uniqueRegions}
              </div>
              <div className="text-[10px] sm:text-[11px] text-[#54635C] font-medium">
                {uniqueRegions === 1 ? 'Region' : 'Regionen'}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Map Toolbar */}
      <section className="bg-[#FFFDF9] rounded-3xl border border-[#1F4E3D]/15 shadow-md overflow-hidden">
        <div className="p-3 sm:p-4 bg-[#F7F3EB] border-b border-[#1F4E3D]/10 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {/* Scratch Mode Toggle */}
            <button
              type="button"
              onClick={() => setScratchMode((s) => !s)}
              className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-1.5 transition cursor-pointer ${
                scratchMode
                  ? 'bg-[#C86D3B] text-white shadow-sm ring-2 ring-[#C86D3B]/30'
                  : 'bg-white text-[#1E2421] border border-[#1F4E3D]/20 hover:bg-[#EFE9DC]'
              }`}
            >
              <Eraser className="w-4 h-4" />
              <span>{scratchMode ? 'Rubbel-Modus aktiv (streichen!)' : 'Freirubbeln'}</span>
            </button>

            {scratchMode && (
              <div className="flex items-center gap-1 bg-white px-2 py-1 rounded-xl border border-[#1F4E3D]/15 text-xs">
                <span className="text-[#54635C] px-1">Pinsel:</span>
                {[3, 6, 12].map((km) => (
                  <button
                    key={km}
                    type="button"
                    onClick={() => setBrushKm(km)}
                    className={`px-2 py-1 rounded-lg font-bold cursor-pointer ${
                      brushKm === km ? 'bg-[#1F4E3D] text-white' : 'text-[#1E2421] hover:bg-[#F7F3EB]'
                    }`}
                  >
                    {km} km
                  </button>
                ))}
              </div>
            )}

            {hasScratchToUndo && (
              <button
                type="button"
                onClick={onUndoLastScratch}
                className="px-3 py-2 rounded-xl bg-white text-[#54635C] border border-[#1F4E3D]/15 text-xs font-semibold flex items-center gap-1 hover:bg-[#EFE9DC] cursor-pointer"
                title="Letzten Rubbel-Punkt rückgängig machen"
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Rückgängig</span>
              </button>
            )}

            {/* Live GPS Check-in */}
            <button
              type="button"
              onClick={handleLiveGpsCheckIn}
              disabled={gpsCheckingIn}
              className="px-3.5 py-2 rounded-xl bg-[#1F4E3D] text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 hover:bg-[#163B2E] disabled:opacity-60 cursor-pointer"
            >
              {gpsCheckingIn ? (
                <Loader2 className="w-4 h-4 animate-spin text-[#F1C76A]" />
              ) : (
                <LocateFixed className="w-4 h-4 text-[#F1C76A]" />
              )}
              <span>Hier bin ich! (GPS)</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            {/* Fog On/Off */}
            <button
              type="button"
              onClick={() => setFogEnabled((f) => !f)}
              className={`px-3 py-2 rounded-xl text-xs font-semibold border flex items-center gap-1.5 cursor-pointer ${
                fogEnabled
                  ? 'bg-white text-[#1F4E3D] border-[#1F4E3D]/20'
                  : 'bg-[#1E2421] text-white border-[#1E2421]'
              }`}
              title="Nebel des Krieges ein- oder ausblenden"
            >
              {fogEnabled ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              <span>{fogEnabled ? 'Nebel an' : 'Nebel aus'}</span>
            </button>

            {/* Map Style Cycle */}
            <button
              type="button"
              onClick={() =>
                setMapStyle((prev) => (prev === 'osm_de' ? 'topo' : prev === 'topo' ? 'osm' : 'osm_de'))
              }
              className="px-3 py-2 rounded-xl bg-white text-[#1E2421] border border-[#1F4E3D]/20 text-xs font-semibold flex items-center gap-1.5 hover:bg-[#EFE9DC] cursor-pointer"
              title="Kartenstil wechseln (Atlas / Topo / Klassisch)"
            >
              <Layers className="w-3.5 h-3.5 text-[#C86D3B]" />
              <span>{TILE_LAYERS[mapStyle].name}</span>
            </button>

            {/* Center Home */}
            <button
              type="button"
              onClick={() => mapRef.current?.setView([home.lat, home.lon], 10, { animate: true })}
              className="w-9 h-9 rounded-xl bg-white text-[#1F4E3D] border border-[#1F4E3D]/20 flex items-center justify-center hover:bg-[#EFE9DC] cursor-pointer"
              title={`Zurück zu ${home.name}`}
              aria-label="Auf Startort zentrieren"
            >
              <Home className="w-4 h-4" />
            </button>
          </div>
        </div>

        {statusMsg && (
          <div className="px-4 py-2.5 bg-emerald-50 border-b border-emerald-200 text-emerald-900 text-xs sm:text-sm font-medium">
            {statusMsg}
          </div>
        )}

        {scratchMode && (
          <div className="px-4 py-2 bg-[#C86D3B]/10 border-b border-[#C86D3B]/20 text-[#8A3F1B] text-xs font-medium">
            ✨ Streiche mit Finger oder Maus über Orte, an denen du schon warst, um den Nebel freizurubbeln. Tippe danach erneut auf „Rubbel-Modus aktiv“, um die Karte wieder zu verschieben.
          </div>
        )}

        {/* Map + Fog Canvas Container */}
        <div className="relative h-[58vh] min-h-[400px] max-h-[640px] w-full">
          <div ref={mapContainerRef} className="w-full h-full z-0" />
          <canvas
            ref={canvasRef}
            onPointerDown={(e) => {
              if (!scratchMode) return;
              isScratchingRef.current = true;
              lastScratchLatLonRef.current = null;
              e.currentTarget.setPointerCapture(e.pointerId);
              scratchAtClientPos(e.clientX, e.clientY);
            }}
            onPointerMove={(e) => {
              if (!scratchMode || !isScratchingRef.current) return;
              scratchAtClientPos(e.clientX, e.clientY);
            }}
            onPointerUp={() => {
              isScratchingRef.current = false;
              lastScratchLatLonRef.current = null;
            }}
            onPointerCancel={() => {
              isScratchingRef.current = false;
              lastScratchLatLonRef.current = null;
            }}
            className={`absolute inset-0 z-[400] ${
              scratchMode ? 'pointer-events-auto cursor-crosshair touch-none' : 'pointer-events-none'
            }`}
          />

          {/* Quick Reveal Button if a focused destination is active */}
          {focusedDestination && (
            <div className="absolute bottom-4 left-4 right-4 sm:right-auto z-[450] flex items-center gap-2">
              <button
                type="button"
                onClick={() => onMarkDestinationVisited(focusedDestination)}
                className="px-4 py-2.5 rounded-2xl bg-[#C86D3B] text-white font-bold text-xs sm:text-sm shadow-lg flex items-center gap-2 hover:bg-[#B25C2E] cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-[#F1C76A]" />
                <span>„{focusedDestination.name}“ als besucht freirubbeln</span>
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
