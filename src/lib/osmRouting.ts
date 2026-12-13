import { haversineDistanceKm } from './hospitalRouter.ts';
import type { BengaluruHospital, Coordinates } from './types.ts';

export const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];

export const OSRM_BASE_URL = 'https://router.project-osrm.org';

export interface OverpassElement {
  type: 'node' | 'way' | 'relation' | string;
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

export interface OsrmMetrics {
  distance_km: number;
  eta_minutes: number;
}

export interface OsrmRouteDetails {
  latLngs: [number, number][];
  distance_km: number;
  eta_minutes: number;
}

function stableHash(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

const SIMULATED_SPECIALTY_BUNDLES: string[][] = [
  ['cardiac', 'neurology', 'emergency'],
  ['trauma', 'orthopedics', 'emergency'],
  ['cardiac', 'trauma', 'pediatrics', 'emergency'],
  ['burns', 'trauma', 'emergency'],
  ['neurology', 'trauma', 'emergency'],
  ['pediatrics', 'cardiac', 'emergency'],
];

/**
 * Builds deterministic simulated beds & specialty tags for an OSM hospital
 * using available OSM tags/name hints plus a deterministic session hash.
 */
export function buildSimulatedAttributesForOsmHospital(
  id: string,
  name: string,
  tags: Record<string, string>,
  sessionSalt: string = 'session',
): { specialties: string[]; available_beds: number } {
  const hash = stableHash(`${sessionSalt}:${id}`);
  const available_beds = 1 + (hash % 8); // 1 to 8 simulated beds

  const detected = new Set<string>(['emergency']);
  const hintText = `${name} ${tags['healthcare:speciality'] ?? ''} ${tags.description ?? ''}`.toLowerCase();

  if (/(cardiac|heart|cardio|coronary)/.test(hintText)) detected.add('cardiac');
  if (/(trauma|accident|ortho|surgical|surgery|casualty)/.test(hintText)) detected.add('trauma');
  if (/(burn|plastic|fire)/.test(hintText)) detected.add('burns');
  if (/(neuro|stroke|brain|spine)/.test(hintText)) detected.add('neurology');
  if (/(child|pediatric|paediatric|kids|maternity|women)/.test(hintText)) detected.add('pediatrics');

  // Supplement with simulated multi-specialty emergency capabilities if sparse
  const bundle = SIMULATED_SPECIALTY_BUNDLES[hash % SIMULATED_SPECIALTY_BUNDLES.length];
  for (const spec of bundle) {
    if (detected.size >= 3) break;
    detected.add(spec);
  }

  return {
    specialties: Array.from(detected),
    available_beds,
  };
}

function pickInterestingOsmTags(tags: Record<string, string>): Record<string, string> {
  const keepKeys = [
    'emergency',
    'healthcare:speciality',
    'operator',
    'phone',
    'contact:phone',
    'addr:suburb',
    'addr:neighbourhood',
    'addr:street',
    'addr:city',
    'website',
  ];
  const out: Record<string, string> = {};
  for (const k of keepKeys) {
    const val = tags[k]?.trim();
    if (val) out[k] = val;
  }
  return out;
}

/**
 * Pure parser converting OpenStreetMap Overpass API elements into RakshaAI hospital records.
 * Deduplicates overlapping node/way entries and filters to within 10 km.
 */
export function parseOverpassHospitals(
  elements: OverpassElement[],
  userLat: number,
  userLng: number,
  maxRadiusKm: number = 10,
  sessionSalt: string = 'session',
): BengaluruHospital[] {
  const candidates: Array<{ hospital: BengaluruHospital; haversineKm: number }> = [];

  for (const el of elements) {
    const tags = el.tags ?? {};
    const name = (
      tags['name:en'] ||
      tags.name ||
      tags.official_name ||
      tags.short_name ||
      ''
    ).trim();
    if (!name) continue;

    const lat = typeof el.lat === 'number' ? el.lat : el.center?.lat;
    const lng = typeof el.lon === 'number' ? el.lon : el.center?.lon;
    if (typeof lat !== 'number' || typeof lng !== 'number') continue;

    const distKm = haversineDistanceKm(userLat, userLng, lat, lng);
    if (distKm > maxRadiusKm + 0.5) continue;

    const neighborhood = (
      tags['addr:neighbourhood'] ||
      tags['addr:suburb'] ||
      tags['addr:street'] ||
      tags['addr:city'] ||
      tags.operator ||
      'Nearby hospital'
    ).trim();

    const id = `osm-${el.type}-${el.id}`;
    const sim = buildSimulatedAttributesForOsmHospital(id, name, tags, sessionSalt);

    candidates.push({
      haversineKm: distKm,
      hospital: {
        id,
        name,
        neighborhood,
        lat,
        lng,
        specialties: sim.specialties,
        available_beds: sim.available_beds,
        source: 'osm',
        osm_tags: pickInterestingOsmTags(tags),
      },
    });
  }

  // Sort closest first before deduplicating
  candidates.sort((a, b) => a.haversineKm - b.haversineKm);

  const unique: BengaluruHospital[] = [];
  for (const entry of candidates) {
    const normName = entry.hospital.name.toLowerCase().replace(/[^a-z0-9]/g, '');
    const isDuplicate = unique.some((existing) => {
      const existingNorm = existing.name.toLowerCase().replace(/[^a-z0-9]/g, '');
      const sameName =
        normName === existingNorm ||
        (normName.length > 6 && existingNorm.includes(normName)) ||
        (existingNorm.length > 6 && normName.includes(existingNorm));
      const closeBy =
        haversineDistanceKm(
          existing.lat,
          existing.lng,
          entry.hospital.lat,
          entry.hospital.lng,
        ) < 0.3;
      return sameName && closeBy;
    });
    if (!isDuplicate) {
      unique.push(entry.hospital);
    }
    if (unique.length >= 12) break;
  }

  return unique;
}

/**
 * Pure converter for OSRM GeoJSON route coordinates ([lng, lat][]) -> Leaflet [lat, lng][].
 */
export function extractOsrmRouteLatLngs(
  coordinates: unknown,
): [number, number][] {
  if (!Array.isArray(coordinates)) return [];
  const points: [number, number][] = [];
  for (const pair of coordinates) {
    if (
      Array.isArray(pair) &&
      pair.length >= 2 &&
      typeof pair[0] === 'number' &&
      typeof pair[1] === 'number'
    ) {
      points.push([pair[1], pair[0]]);
    }
  }
  return points;
}

function getSessionSalt(): string {
  if (typeof window === 'undefined' || !window.sessionStorage) return 'session';
  const key = 'rakshaai_osm_sim_salt_v1';
  try {
    const existing = window.sessionStorage.getItem(key);
    if (existing) return existing;
    const fresh = Math.random().toString(36).slice(2, 8);
    window.sessionStorage.setItem(key, fresh);
    return fresh;
  } catch {
    return 'session';
  }
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<globalThis.Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function buildOverpassQuery(
  lat: number,
  lng: number,
  radiusMeters: number,
  nodesOnly: boolean,
): string {
  if (nodesOnly) {
    return (
      `[out:json][timeout:10];` +
      `node["amenity"="hospital"](around:${radiusMeters},${lat},${lng});` +
      `out center tags 40;`
    );
  }
  return (
    `[out:json][timeout:10];` +
    `(` +
    `node["amenity"="hospital"](around:${radiusMeters},${lat},${lng});` +
    `way["amenity"="hospital"](around:${radiusMeters},${lat},${lng});` +
    `relation["amenity"="hospital"](around:${radiusMeters},${lat},${lng});` +
    `);` +
    `out center tags 40;`
  );
}

/**
 * Queries OpenStreetMap Overpass API mirrors for amenity=hospital within 10 km.
 */
export async function fetchNearbyOverpassHospitals(
  lat: number,
  lng: number,
  radiusMeters: number = 10000,
): Promise<BengaluruHospital[]> {
  const fullQuery = buildOverpassQuery(lat, lng, radiusMeters, false);
  const nodeQuery = buildOverpassQuery(lat, lng, radiusMeters, true);

  const attempts: Array<{
    endpoint: string;
    query: string;
    timeoutMs: number;
    maxWorkerRetries: number;
  }> = [
    { endpoint: OVERPASS_ENDPOINTS[0], query: fullQuery, timeoutMs: 6000, maxWorkerRetries: 1 },
    { endpoint: OVERPASS_ENDPOINTS[1], query: nodeQuery, timeoutMs: 7500, maxWorkerRetries: 3 },
    { endpoint: OVERPASS_ENDPOINTS[2], query: fullQuery, timeoutMs: 6000, maxWorkerRetries: 1 },
  ];

  const sessionSalt = getSessionSalt();
  let lastError: unknown = null;

  for (const attempt of attempts) {
    for (let tryIdx = 0; tryIdx < attempt.maxWorkerRetries; tryIdx += 1) {
      try {
        const res = await fetchWithTimeout(
          attempt.endpoint,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
            body: `data=${encodeURIComponent(attempt.query)}`,
          },
          attempt.timeoutMs,
        );
        if (!res.ok) {
          throw new Error(`Overpass API returned ${res.status}`);
        }
        const rawText = await res.text();
        const trimmed = rawText.trim();
        if (!trimmed || trimmed.startsWith('<')) {
          lastError = new Error('Overpass mirror returned non-JSON response.');
          if (tryIdx + 1 < attempt.maxWorkerRetries) {
            await new Promise((resolve) => setTimeout(resolve, 250));
          }
          continue;
        }

        const data = JSON.parse(trimmed) as {
          elements?: OverpassElement[];
          error?: string;
          remark?: string;
        };
        if (data?.error) {
          throw new Error(data.error);
        }

        const parsed = parseOverpassHospitals(
          Array.isArray(data?.elements) ? data.elements : [],
          lat,
          lng,
          radiusMeters / 1000,
          sessionSalt,
        );
        if (parsed.length === 0) {
          throw new Error(data?.remark || 'No named hospitals found within 10 km.');
        }
        return parsed;
      } catch (err) {
        lastError = err;
        // Network failures, timeouts, HTTP errors, or JSON API errors break out to the next mirror
        break;
      }
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('Unable to reach OpenStreetMap Overpass API.');
}

/**
 * Computes driving distance (km) and ETA (minutes) for all candidate hospitals in one OSRM Table call.
 */
export async function fetchOsrmRouteMatrix(
  userCoords: Coordinates,
  hospitals: BengaluruHospital[],
): Promise<Record<string, OsrmMetrics>> {
  if (hospitals.length === 0) return {};

  const coordList = [
    `${userCoords.lng.toFixed(6)},${userCoords.lat.toFixed(6)}`,
    ...hospitals.map((h) => `${h.lng.toFixed(6)},${h.lat.toFixed(6)}`),
  ].join(';');

  const url = `${OSRM_BASE_URL}/table/v1/driving/${coordList}?sources=0&annotations=duration,distance`;
  const res = await fetchWithTimeout(url, { method: 'GET' }, 7000);
  if (!res.ok) {
    throw new Error(`OSRM routing API returned ${res.status}`);
  }

  const data = (await res.json()) as {
    code?: string;
    durations?: Array<Array<number | null>>;
    distances?: Array<Array<number | null>>;
  };

  if (data?.code !== 'Ok' || !Array.isArray(data.durations?.[0]) || !Array.isArray(data.distances?.[0])) {
    throw new Error('OSRM returned invalid distance matrix.');
  }

  const metricsById: Record<string, OsrmMetrics> = {};
  const durationsRow = data.durations[0];
  const distancesRow = data.distances[0];

  hospitals.forEach((hosp, index) => {
    const durSec = durationsRow[index + 1];
    const distMeters = distancesRow[index + 1];
    if (typeof durSec === 'number' && typeof distMeters === 'number' && Number.isFinite(durSec) && Number.isFinite(distMeters)) {
      metricsById[hosp.id] = {
        distance_km: Math.max(0.1, Math.round((distMeters / 1000) * 10) / 10),
        eta_minutes: Math.max(2, Math.round(durSec / 60)),
      };
    }
  });

  return metricsById;
}

/**
 * Fetches full road route polyline geometry + OSRM distance/ETA for the selected hospital.
 */
export async function fetchOsrmRouteGeometry(
  userCoords: Coordinates,
  hospital: BengaluruHospital,
): Promise<OsrmRouteDetails> {
  const url =
    `${OSRM_BASE_URL}/route/v1/driving/` +
    `${userCoords.lng.toFixed(6)},${userCoords.lat.toFixed(6)};` +
    `${hospital.lng.toFixed(6)},${hospital.lat.toFixed(6)}` +
    `?overview=full&geometries=geojson`;

  const res = await fetchWithTimeout(url, { method: 'GET' }, 7000);
  if (!res.ok) {
    throw new Error(`OSRM route request returned ${res.status}`);
  }

  const data = (await res.json()) as {
    code?: string;
    routes?: Array<{
      distance?: number;
      duration?: number;
      geometry?: { coordinates?: unknown };
    }>;
  };

  const firstRoute = data?.routes?.[0];
  if (data?.code !== 'Ok' || !firstRoute) {
    throw new Error('No drivable OSRM route found.');
  }

  const latLngs = extractOsrmRouteLatLngs(firstRoute.geometry?.coordinates);
  const distance_km =
    typeof firstRoute.distance === 'number'
      ? Math.max(0.1, Math.round((firstRoute.distance / 1000) * 10) / 10)
      : haversineDistanceKm(userCoords.lat, userCoords.lng, hospital.lat, hospital.lng);
  const eta_minutes =
    typeof firstRoute.duration === 'number'
      ? Math.max(2, Math.round(firstRoute.duration / 60))
      : Math.max(3, Math.round((distance_km / 22) * 60 + 2));

  return { latLngs, distance_km, eta_minutes };
}
