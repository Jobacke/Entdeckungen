import type { Destination, HomeLocation, TransportMode } from '../types';

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function slugifyFilename(name: string): string {
  return (
    name
      .replace(/ä/g, 'ae')
      .replace(/ö/g, 'oe')
      .replace(/ü/g, 'ue')
      .replace(/Ä/g, 'Ae')
      .replace(/Ö/g, 'Oe')
      .replace(/Ü/g, 'Ue')
      .replace(/ß/g, 'ss')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'ausflug'
  );
}

async function fetchOsrmRoutePoints(
  origin: Pick<HomeLocation, 'lat' | 'lon'>,
  dest: Pick<Destination, 'lat' | 'lon'>,
  transport: TransportMode
): Promise<Array<[number, number]> | null> {
  const profile = transport === 'rad' ? 'cycling' : transport === 'fuss' ? 'foot' : 'driving';
  const url =
    `https://router.project-osrm.org/route/v1/${profile}/` +
    `${origin.lon.toFixed(6)},${origin.lat.toFixed(6)};${dest.lon.toFixed(6)},${dest.lat.toFixed(6)}` +
    `?overview=full&geometries=geojson`;

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 5500);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    const data = await res.json();
    const coords: unknown = data?.routes?.[0]?.geometry?.coordinates;
    if (!Array.isArray(coords) || coords.length < 2) return null;
    return coords
      .filter((c): c is [number, number] => Array.isArray(c) && c.length >= 2)
      .map(([lon, lat]) => [Number(lat), Number(lon)]);
  } catch {
    return null;
  } finally {
    window.clearTimeout(timeout);
  }
}

export async function buildDestinationGpx(
  origin: Pick<HomeLocation, 'name' | 'lat' | 'lon'>,
  dest: Pick<Destination, 'name' | 'lat' | 'lon' | 'categoryLabel' | 'description'>,
  transport: TransportMode
): Promise<{ gpxXml: string; filename: string; sizeKb: string; routed: boolean }> {
  const routePoints = await fetchOsrmRoutePoints(origin, dest, transport);
  const points: Array<[number, number]> =
    routePoints && routePoints.length >= 2
      ? routePoints
      : [
          [origin.lat, origin.lon],
          [dest.lat, dest.lon],
        ];

  const modeLabel =
    transport === 'mopped' ? 'Mopped-Auto' : transport === 'rad' ? 'Fahrrad' : 'Zu-Fuss';

  const trackName = `${origin.name} → ${dest.name}`;
  const nowIso = new Date().toISOString();

  const trkptsXml = points
    .map(([lat, lon]) => `      <trkpt lat="${lat.toFixed(6)}" lon="${lon.toFixed(6)}"></trkpt>`)
    .join('\n');

  const gpxXml = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Wohin heute? – Freizeit-Board" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata>
    <name>${escapeXml(trackName)}</name>
    <desc>${escapeXml(`${dest.categoryLabel} · ${dest.description}`)}</desc>
    <time>${nowIso}</time>
  </metadata>
  <wpt lat="${origin.lat.toFixed(6)}" lon="${origin.lon.toFixed(6)}">
    <name>${escapeXml(`Start: ${origin.name}`)}</name>
  </wpt>
  <wpt lat="${dest.lat.toFixed(6)}" lon="${dest.lon.toFixed(6)}">
    <name>${escapeXml(dest.name)}</name>
    <desc>${escapeXml(dest.categoryLabel)}</desc>
  </wpt>
  <trk>
    <name>${escapeXml(trackName)}</name>
    <type>${escapeXml(modeLabel)}</type>
    <trkseg>
${trkptsXml}
    </trkseg>
  </trk>
</gpx>
`;

  const filename = `${slugifyFilename(dest.name)}-${modeLabel.toLowerCase()}.gpx`;
  const sizeKb = (new TextEncoder().encode(gpxXml).length / 1024).toFixed(1);
  return { gpxXml, filename, sizeKb, routed: Boolean(routePoints && routePoints.length >= 2) };
}

export interface GpxDownloadResult {
  ok: boolean;
  aborted?: boolean;
  needsExportDialog?: boolean;
  method?: 'picker' | 'share' | 'download';
  filename: string;
  sizeKb: string;
  gpxXml: string;
  safariUrl: string;
}

export function buildSafariAutoGpxUrl(
  origin: Pick<HomeLocation, 'name' | 'lat' | 'lon'>,
  dest: Pick<Destination, 'name' | 'lat' | 'lon' | 'categoryLabel'>,
  transport: TransportMode
): string {
  const params = new URLSearchParams({
    auto_gpx: '1',
    olat: origin.lat.toFixed(6),
    olon: origin.lon.toFixed(6),
    oname: origin.name.slice(0, 60),
    dlat: dest.lat.toFixed(6),
    dlon: dest.lon.toFixed(6),
    dname: dest.name.slice(0, 80),
    dcat: dest.categoryLabel.slice(0, 40),
    mode: transport,
  });
  const base = window.location.origin + window.location.pathname;
  return `${base}?${params.toString()}`;
}

export async function downloadDestinationGpx(
  origin: Pick<HomeLocation, 'name' | 'lat' | 'lon'>,
  dest: Pick<Destination, 'name' | 'lat' | 'lon' | 'categoryLabel' | 'description'>,
  transport: TransportMode,
  forceDirectDownload = false
): Promise<GpxDownloadResult> {
  const { gpxXml, filename, sizeKb } = await buildDestinationGpx(origin, dest, transport);
  const safariUrl = buildSafariAutoGpxUrl(origin, dest, transport);
  const blob = new Blob([gpxXml], { type: 'application/gpx+xml;charset=utf-8' });

  const ua = navigator.userAgent || '';
  const isIOS =
    /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
  const nav = navigator as Navigator & { standalone?: boolean };
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches || nav.standalone === true;

  // 1. Native Save File Picker (Chrome / Edge Desktop)
  const winPicker = window as Window & {
    showSaveFilePicker?: (opts: unknown) => Promise<{
      createWritable: () => Promise<{ write: (data: Blob) => Promise<void>; close: () => Promise<void> }>;
    }>;
  };
  if (!forceDirectDownload && typeof winPicker.showSaveFilePicker === 'function') {
    try {
      const handle = await winPicker.showSaveFilePicker({
        suggestedName: filename,
        types: [{ description: 'GPX Navi-Route', accept: { 'application/gpx+xml': ['.gpx'] } }],
      });
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      return { ok: true, method: 'picker', filename, sizeKb, gpxXml, safariUrl };
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') {
        return { ok: false, aborted: true, filename, sizeKb, gpxXml, safariUrl };
      }
    }
  }

  // 2. iPhone / iPad: Native iOS Share Sheet ("In Dateien sichern", Komoot, Calimoto, TomTom)
  if (isIOS) {
    try {
      const file = new File([gpxXml], filename, { type: 'application/gpx+xml' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: filename, text: `GPX-Route: ${dest.name}` });
        return { ok: true, method: 'share', filename, sizeKb, gpxXml, safariUrl };
      }
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') {
        return { ok: false, aborted: true, filename, sizeKb, gpxXml, safariUrl };
      }
    }
  }

  // 3. macOS Standalone Web-App (WKWebView does not always report display-mode:standalone and blocks blob: downloads!)
  //    Match Kurvenchronik's proven check: on macOS without showSaveFilePicker, show clean Safari handoff dialog!
  const isMacDesktop = /Macintosh/i.test(ua) && !isIOS;
  if (
    !forceDirectDownload &&
    isMacDesktop &&
    (isStandalone || typeof winPicker.showSaveFilePicker !== 'function')
  ) {
    return {
      ok: false,
      needsExportDialog: true,
      filename,
      sizeKb,
      gpxXml,
      safariUrl,
    };
  }

  // 4. Direct Browser Download (Safari via ?auto_gpx=1, Firefox, Chrome -> saves directly to ~/Downloads!)
  const blobUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 4000);

  return { ok: true, method: 'download', filename, sizeKb, gpxXml, safariUrl };
}
