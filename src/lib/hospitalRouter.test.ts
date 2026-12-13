import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFamilyAlertLinks,
  DEFAULT_BENGALURU_COORDS,
  estimateEtaMinutes,
  getSimulatedHospitalsForSession,
  haversineDistanceKm,
  inferFirstAidTopic,
  rankHospitals,
  sortHospitalAlerts,
  validateReportText,
} from './hospitalRouter.ts';
import {
  extractOsrmRouteLatLngs,
  parseOverpassHospitals,
  type OverpassElement,
} from './osmRouting.ts';
import {
  checkAvailableGeminiModels,
  formatGeminiTriageError,
  getConfiguredTriageModels,
  getTriageEnvironmentInfo,
  runEmergencyTriage,
  type GeminiClientLike,
} from './geminiTriage.ts';
import {
  checkSseSupport,
  isNoServerSyncStatus,
  resetSyncStateForTests,
} from './alertSync.ts';
import { buildOfflineFallbackTriage } from './offlineTriage.ts';
import type { HospitalAlert } from './types.ts';

test('validates emergency report text', () => {
  assert.equal(validateReportText('').valid, false);
  assert.equal(validateReportText('   ').valid, false);
  assert.equal(validateReportText('help').valid, false);
  assert.equal(validateReportText('Severe chest pain and sweating').valid, true);
  assert.equal(validateReportText('सीने में तेज दर्द').valid, true);
});

test('generates 7 Bengaluru simulated hospitals with stable deterministic beds when randomFn is fixed', () => {
  const hospitals = getSimulatedHospitalsForSession(() => 0.5);
  assert.equal(hospitals.length, 7);
  for (const h of hospitals) {
    assert.ok(h.available_beds >= 1);
    assert.ok(h.lat > 12.8 && h.lat < 13.2);
    assert.ok(h.lng > 77.4 && h.lng < 77.8);
    assert.equal(h.source, 'fallback');
  }
});

test('parses Overpass nodes and ways, deduplicates nearby entries, and attaches simulated beds/specialties', () => {
  const elements: OverpassElement[] = [
    {
      type: 'node',
      id: 101,
      lat: 12.975,
      lon: 77.598,
      tags: {
        name: 'Bengaluru Heart Institute',
        emergency: 'yes',
        'addr:suburb': 'Shivajinagar',
        phone: '+91 80 1234 5678',
      },
    },
    {
      // Duplicate way for same hospital within 100m
      type: 'way',
      id: 202,
      center: { lat: 12.9752, lon: 77.5982 },
      tags: {
        name: 'Bengaluru Heart Institute',
      },
    },
    {
      // Unnamed polygon should be skipped
      type: 'way',
      id: 303,
      center: { lat: 12.972, lon: 77.595 },
      tags: { amenity: 'hospital' },
    },
    {
      // Way > 10 km away should be excluded
      type: 'node',
      id: 404,
      lat: 13.15,
      lon: 77.75,
      tags: { name: 'Far Away Hospital' },
    },
    {
      type: 'way',
      id: 505,
      center: { lat: 12.968, lon: 77.602 },
      tags: {
        name: 'City Trauma Hospital',
        'addr:neighbourhood': 'Richmond Town',
      },
    },
  ];

  const parsed = parseOverpassHospitals(
    elements,
    DEFAULT_BENGALURU_COORDS.lat,
    DEFAULT_BENGALURU_COORDS.lng,
    10,
    'test-salt',
  );

  assert.equal(parsed.length, 2);
  const heart = parsed.find((h) => h.name === 'Bengaluru Heart Institute');
  assert.ok(heart);
  assert.equal(heart.source, 'osm');
  assert.equal(heart.neighborhood, 'Shivajinagar');
  assert.equal(heart.osm_tags?.emergency, 'yes');
  assert.ok(heart.specialties.includes('cardiac'));
  assert.ok(heart.available_beds >= 1 && heart.available_beds <= 8);
});

test('converts OSRM GeoJSON [lng, lat] coordinates to Leaflet [lat, lng]', () => {
  const latLngs = extractOsrmRouteLatLngs([
    [77.5946, 12.9716],
    [77.6012, 12.9781],
  ]);
  assert.deepEqual(latLngs, [
    [12.9716, 77.5946],
    [12.9781, 77.6012],
  ]);
});

test('ranks hospitals by OSRM ETA, simulated specialty match, and simulated beds', () => {
  const hospitals = getSimulatedHospitalsForSession(() => 0.5);
  const osrmMetrics: Record<string, { distance_km: number; eta_minutes: number }> = {};
  for (const h of hospitals) {
    osrmMetrics[h.id] = { distance_km: 3.4, eta_minutes: 9 };
  }

  const ranked = rankHospitals(
    hospitals,
    DEFAULT_BENGALURU_COORDS.lat,
    DEFAULT_BENGALURU_COORDS.lng,
    { required_specialty: 'Cardiac', severity: 'critical' },
    osrmMetrics,
  );

  assert.equal(ranked[0].specialty_matched, true);
  assert.equal(ranked[0].routing_source, 'osrm');
  assert.equal(ranked[0].eta_minutes, 9);
  assert.ok(ranked[0].hospital.specialties.includes('cardiac'));
  assert.ok(ranked[0].why_this_hospital.includes('(Simulated)'));

  const singleBedHospital = { ...hospitals[0], available_beds: 1 };
  const singleRanked = rankHospitals(
    [singleBedHospital],
    DEFAULT_BENGALURU_COORDS.lat,
    DEFAULT_BENGALURU_COORDS.lng,
    { required_specialty: 'Trauma', severity: 'serious' },
  );
  assert.ok(singleRanked[0].why_this_hospital.includes('1 bed (Simulated)'));
});

test('calculates reasonable Bengaluru Haversine distance and ETA', () => {
  const dist = haversineDistanceKm(12.9716, 77.5946, 12.9592, 77.648);
  assert.ok(dist > 4 && dist < 8);
  const eta = estimateEtaMinutes(dist);
  assert.ok(eta >= 10 && eta <= 30);
});

test('infers matching static first aid topic across categories and languages', () => {
  assert.equal(
    inferFirstAidTopic({
      likely_category: 'possible cardiac emergency',
      required_specialty: 'Cardiac',
      symptoms: ['chest tightness'],
    }),
    'chest_pain',
  );
  assert.equal(
    inferFirstAidTopic({
      likely_category: 'possible thermal burn',
      required_specialty: 'Burns',
      symptoms: ['hot oil scald on arm'],
    }),
    'burns',
  );
  assert.equal(
    inferFirstAidTopic({
      likely_category: 'possible severe bleeding trauma',
      required_specialty: 'Trauma',
      symptoms: ['deep leg cut'],
    }),
    'bleeding',
  );
  assert.equal(
    inferFirstAidTopic({
      likely_category: 'possible airway obstruction',
      required_specialty: 'Emergency',
      symptoms: ['choking on food'],
    }),
    'choking',
  );
});

test('builds WhatsApp and SMS family alert links with Google Maps coordinates', () => {
  const links = buildFamilyAlertLinks({
    phone: '+91 98765 43210',
    patientName: 'Ramesh',
    severity: 'critical',
    hospitalName: 'Fortis Hospital Cunningham Rd',
    etaMinutes: 8,
    lat: 12.9716,
    lng: 77.5946,
  });

  assert.equal(links.hasPhone, true);
  assert.ok(links.whatsappUrl.startsWith('https://wa.me/919876543210?text='));
  assert.ok(links.smsUrl.startsWith('sms:+919876543210?body='));
  assert.ok(decodeURIComponent(links.whatsappUrl).includes('https://www.google.com/maps?q=12.97160,77.59460'));
});

test('sorts hospital dashboard alerts by severity first then shortest ETA', () => {
  const baseTriage = {
    id: 't1',
    patient_name: 'A',
    age: '45',
    symptoms: ['pain'],
    likely_category: 'possible issue',
    required_specialty: 'Emergency',
    suggested_equipment: ['Monitor'],
    recommended_action: 'Wait safely',
    english_summary: 'Summary',
    language: 'en' as const,
    raw_report: 'raw',
    created_at: '2026-12-12T00:00:00Z',
  };

  const alerts: HospitalAlert[] = [
    {
      id: 'a-mod',
      triage: { ...baseTriage, severity: 'moderate' },
      hospital_id: 'h1',
      hospital_name: 'H1',
      eta_minutes: 4,
      distance_km: 1,
      user_coords: DEFAULT_BENGALURU_COORDS,
      status: 'incoming',
      sent_at: '2026-12-12T00:00:00Z',
      acknowledged_at: null,
    },
    {
      id: 'a-crit-slow',
      triage: { ...baseTriage, severity: 'critical' },
      hospital_id: 'h1',
      hospital_name: 'H1',
      eta_minutes: 15,
      distance_km: 5,
      user_coords: DEFAULT_BENGALURU_COORDS,
      status: 'incoming',
      sent_at: '2026-12-12T00:01:00Z',
      acknowledged_at: null,
    },
    {
      id: 'a-crit-fast',
      triage: { ...baseTriage, severity: 'critical' },
      hospital_id: 'h1',
      hospital_name: 'H1',
      eta_minutes: 6,
      distance_km: 2,
      user_coords: DEFAULT_BENGALURU_COORDS,
      status: 'incoming',
      sent_at: '2026-12-12T00:02:00Z',
      acknowledged_at: null,
    },
    {
      id: 'a-ser',
      triage: { ...baseTriage, severity: 'serious' },
      hospital_id: 'h1',
      hospital_name: 'H1',
      eta_minutes: 5,
      distance_km: 2,
      user_coords: DEFAULT_BENGALURU_COORDS,
      status: 'incoming',
      sent_at: '2026-12-12T00:03:00Z',
      acknowledged_at: null,
    },
  ];

  const sorted = sortHospitalAlerts(alerts);
  assert.deepEqual(
    sorted.map((s) => s.id),
    ['a-crit-fast', 'a-crit-slow', 'a-ser', 'a-mod'],
  );
});

test('formats Gemini errors into distinct categories (invalid_key, quota, model_not_found, timeout, network)', () => {
  const quotaErr = new Error(
    JSON.stringify({
      error: {
        code: 429,
        status: 'RESOURCE_EXHAUSTED',
        message: 'You exceeded your current quota',
        details: [{ retryDelay: '5755s' }],
      },
    }),
  );
  const formattedQuota = formatGeminiTriageError(quotaErr, 'gemini-3.5-flash-lite');
  assert.equal(formattedQuota.category, 'quota');
  assert.equal(formattedQuota.httpStatus, 429);
  assert.equal(formattedQuota.isQuotaError, true);
  assert.equal(formattedQuota.retryAfterSeconds, 5755);
  assert.ok(formattedQuota.message.includes('quota'));

  const modelNotFound = formatGeminiTriageError(
    Object.assign(new Error('models/foo is not found for API version v1beta'), { status: 404 }),
    'foo',
  );
  assert.equal(modelNotFound.category, 'model_not_found');
  assert.equal(modelNotFound.httpStatus, 404);
  assert.equal(modelNotFound.isModelError, true);

  const timeoutFormatted = formatGeminiTriageError(new Error('503 Request timed out'));
  assert.equal(timeoutFormatted.category, 'timeout');
  assert.equal(timeoutFormatted.httpStatus, 504);
  assert.equal(timeoutFormatted.isQuotaError, false);
  assert.ok(timeoutFormatted.message.includes('timed out'));

  const authFormatted = formatGeminiTriageError(
    Object.assign(new Error('API key invalid'), { status: 401 }),
  );
  assert.equal(authFormatted.category, 'invalid_key');
  assert.equal(authFormatted.httpStatus, 401);
  assert.equal(authFormatted.isAuthError, true);

  const forbiddenFormatted = formatGeminiTriageError(
    Object.assign(new Error('PERMISSION_DENIED'), { status: 403 }),
  );
  assert.equal(forbiddenFormatted.category, 'invalid_key');
  assert.equal(forbiddenFormatted.httpStatus, 403);
  assert.equal(forbiddenFormatted.isAuthError, true);

  const networkFormatted = formatGeminiTriageError(new TypeError('fetch failed'));
  assert.equal(networkFormatted.category, 'network');
  assert.equal(networkFormatted.httpStatus, 502);
});

test('uses gemini-3.5-flash-lite and gemini-4-hydrogen defaults and supports env overrides', () => {
  const prevPrimary = process.env.GEMINI_MODEL_PRIMARY;
  const prevFallback = process.env.GEMINI_MODEL_FALLBACK;
  delete process.env.GEMINI_MODEL_PRIMARY;
  delete process.env.GEMINI_MODEL_FALLBACK;
  assert.deepEqual(getConfiguredTriageModels(), ['gemini-3.5-flash-lite', 'gemini-4-hydrogen']);

  process.env.GEMINI_MODEL_PRIMARY = 'gemini-4-hydrogen';
  process.env.GEMINI_MODEL_FALLBACK = 'gemini-3.5-flash-lite';
  assert.deepEqual(getConfiguredTriageModels(), ['gemini-4-hydrogen', 'gemini-3.5-flash-lite']);

  const envInfo = getTriageEnvironmentInfo();
  assert.equal(envInfo.modelPrimary, 'gemini-4-hydrogen');
  assert.equal(envInfo.modelFallback, 'gemini-3.5-flash-lite');

  if (prevPrimary === undefined) delete process.env.GEMINI_MODEL_PRIMARY;
  else process.env.GEMINI_MODEL_PRIMARY = prevPrimary;
  if (prevFallback === undefined) delete process.env.GEMINI_MODEL_FALLBACK;
  else process.env.GEMINI_MODEL_FALLBACK = prevFallback;
});

test('reports missing_key only when GEMINI_API_KEY is absent and tries fallback model when primary returns not found', async () => {
  const prevKey = process.env.GEMINI_API_KEY;
  const prevPrimary = process.env.GEMINI_MODEL_PRIMARY;
  const prevFallback = process.env.GEMINI_MODEL_FALLBACK;

  try {
    delete process.env.GEMINI_API_KEY;
    const missingRes = await runEmergencyTriage({ text: 'Severe chest pain', language: 'en' });
    assert.equal(missingRes.status, 200);
    assert.ok('errorCategory' in missingRes.payload && missingRes.payload.errorCategory === 'missing_key');
    assert.ok('triage' in missingRes.payload && missingRes.payload.triage.is_offline_fallback === true);

    const missingModels = await checkAvailableGeminiModels();
    assert.deepEqual(missingModels.payload, { keyPresent: false });

    process.env.GEMINI_API_KEY = 'fake-test-key-should-never-echo';
    process.env.GEMINI_MODEL_PRIMARY = 'retired-primary-model';
    process.env.GEMINI_MODEL_FALLBACK = 'gemini-4-hydrogen';

    const attempted: string[] = [];
    const mockClientSuccessOnFallback: GeminiClientLike = {
      models: {
        async generateContent({ model }) {
          attempted.push(model);
          if (model === 'retired-primary-model') {
            throw Object.assign(new Error('models/retired-primary-model is not found'), { status: 404 });
          }
          return {
            text: JSON.stringify({
              patient_name: 'Ramesh',
              age: '58',
              symptoms: ['chest pain'],
              severity: 'critical',
              likely_category: 'possible cardiac emergency',
              required_specialty: 'Cardiac',
              suggested_equipment: ['ECG'],
              recommended_action: 'Go to ER',
              english_summary: 'Possible cardiac emergency.',
            }),
          };
        },
        async list() {
          return (async function* () {
            yield { name: 'models/gemini-4-hydrogen' };
          })();
        },
      },
    };

    const fallbackSuccess = await runEmergencyTriage(
      { text: 'Severe chest pain', language: 'en' },
      { client: mockClientSuccessOnFallback },
    );
    assert.deepEqual(attempted, ['retired-primary-model', 'gemini-4-hydrogen']);
    assert.ok('triage' in fallbackSuccess.payload);
    assert.equal(fallbackSuccess.payload.triage.is_offline_fallback, false);

    const modelsCheck = await checkAvailableGeminiModels({ client: mockClientSuccessOnFallback });
    assert.equal(modelsCheck.payload.keyPresent, true);
    assert.equal(modelsCheck.payload.primaryAvailable, false);
    assert.equal(modelsCheck.payload.fallbackAvailable, true);
    assert.ok(!JSON.stringify(modelsCheck.payload).includes('fake-test-key-should-never-echo'));

    const mockClientBothNotFound: GeminiClientLike = {
      models: {
        async generateContent({ model }) {
          throw Object.assign(new Error(`models/${model} is not found`), { status: 404 });
        },
      },
    };
    const offlineAfterBoth = await runEmergencyTriage(
      { text: 'Severe chest pain', language: 'en' },
      { client: mockClientBothNotFound },
    );
    assert.ok('triage' in offlineAfterBoth.payload);
    assert.equal(offlineAfterBoth.payload.triage.is_offline_fallback, true);
    assert.equal(offlineAfterBoth.payload.errorCategory, 'model_not_found');
  } finally {
    if (prevKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevKey;
    if (prevPrimary === undefined) delete process.env.GEMINI_MODEL_PRIMARY;
    else process.env.GEMINI_MODEL_PRIMARY = prevPrimary;
    if (prevFallback === undefined) delete process.env.GEMINI_MODEL_FALLBACK;
    else process.env.GEMINI_MODEL_FALLBACK = prevFallback;
  }
});

test('builds rule-based offline fallback triage across chest pain, bleeding, burns, breathing, accident, unconscious, and stroke symptoms', () => {
  const chest = buildOfflineFallbackTriage({
    text: 'Severe chest pain radiating to left arm',
    language: 'en',
    patientName: 'Ramesh',
    age: '58',
  });
  assert.equal(chest.is_offline_fallback, true);
  assert.equal(chest.severity, 'critical');
  assert.equal(chest.required_specialty, 'Cardiac');
  assert.ok(chest.english_summary.startsWith('Offline Rule-Based Triage'));

  const stroke = buildOfflineFallbackTriage({
    text: 'Sudden slurred speech and facial droop',
    language: 'en',
  });
  assert.equal(stroke.is_offline_fallback, true);
  assert.equal(stroke.severity, 'critical');
  assert.equal(stroke.required_specialty, 'Neurology');

  const unconscious = buildOfflineFallbackTriage({
    text: 'Patient collapsed and is unconscious',
    language: 'en',
  });
  assert.equal(unconscious.is_offline_fallback, true);
  assert.equal(unconscious.severity, 'critical');
  assert.equal(unconscious.required_specialty, 'Emergency');

  const breathing = buildOfflineFallbackTriage({
    text: 'Sudden breathing difficulty and wheezing',
    language: 'en',
  });
  assert.equal(breathing.is_offline_fallback, true);
  assert.equal(breathing.severity, 'critical');
  assert.equal(breathing.required_specialty, 'Emergency');
  assert.ok(breathing.likely_category.includes('breathing'));

  const bleeding = buildOfflineFallbackTriage({
    text: 'Heavy bleeding from leg cut in accident',
    language: 'en',
  });
  assert.equal(bleeding.is_offline_fallback, true);
  assert.equal(bleeding.severity, 'critical');
  assert.equal(bleeding.required_specialty, 'Trauma');

  const accident = buildOfflineFallbackTriage({
    text: 'Bike crash with leg fracture',
    language: 'en',
  });
  assert.equal(accident.is_offline_fallback, true);
  assert.equal(accident.severity, 'critical');
  assert.equal(accident.required_specialty, 'Trauma');

  const burns = buildOfflineFallbackTriage({
    text: 'Hot oil burn on forearm',
    language: 'en',
  });
  assert.equal(burns.is_offline_fallback, true);
  assert.equal(burns.severity, 'serious');
  assert.equal(burns.required_specialty, 'Burns');
});

test('treats 404 and 501 responses silently as no server sync available', async () => {
  assert.equal(isNoServerSyncStatus(404), true);
  assert.equal(isNoServerSyncStatus(501), true);
  assert.equal(isNoServerSyncStatus(200), false);

  resetSyncStateForTests();
  const sseFalse404 = await checkSseSupport(async () => new Response(null, { status: 404 }));
  assert.equal(sseFalse404, false);

  resetSyncStateForTests();
  const sseFalseVercel = await checkSseSupport(async () =>
    Response.json({ ok: true, sse: false }, { status: 200 }),
  );
  assert.equal(sseFalseVercel, false);

  resetSyncStateForTests();
  const sseTrueNode = await checkSseSupport(async () =>
    Response.json({ ok: true, sse: true }, { status: 200 }),
  );
  assert.equal(sseTrueNode, true);
  resetSyncStateForTests();
});
