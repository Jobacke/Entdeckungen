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
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ß/g, 'ss')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'ausflug';
}

async function fetchOsrmRoutePoints(
  origin: HomeLocation,
  dest: Destination,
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
    // GeoJSON is [lon, lat] -> convert to [lat, lon]
    return coords
      .filter((c): c is [number, number] => Array.isArray(c) && c.length >= 2)
      .map(([lon, lat]) => [Number(lat), Number(lon)]);
  } catch {
    return null;
  } finally {
    window.clearTimeout(timeout);
  }
}

export async function downloadDestinationGpx(
  origin: HomeLocation,
  dest: Destination,
  transport: TransportMode
): Promise<{ routed: boolean; filename: string }> {
  const routePoints = await fetchOsrmRoutePoints(origin, dest, transport);
  const points: Array<[number, number]> =
    routePoints && routePoints.length >= 2
      ? routePoints
      : [
          [origin.lat, origin.lon],
          [dest.lat, dest.lon],
        ];

  const modeLabel =
    transport === 'mopped'
      ? 'Mopped-Auto'
      : transport === 'rad'
      ? 'Fahrrad'
      : 'Zu-Fuss';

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
  const blob = new Blob([gpxXml], { type: 'application/gpx+xml;charset=utf-8' });
  const blobUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 4000);

  return { routed: Boolean(routePoints && routePoints.length >= 2), filename };
}
