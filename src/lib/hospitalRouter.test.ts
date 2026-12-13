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
import { formatGeminiTriageError } from './geminiTriage.ts';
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

test('formats Gemini 429 RESOURCE_EXHAUSTED and 503 timeout errors cleanly', () => {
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
  const formattedQuota = formatGeminiTriageError(quotaErr);
  assert.equal(formattedQuota.httpStatus, 429);
  assert.equal(formattedQuota.isQuotaError, true);
  assert.equal(formattedQuota.retryAfterSeconds, 5755);
  assert.ok(formattedQuota.message.includes('quota'));

  const timeoutFormatted = formatGeminiTriageError(new Error('503 Request timed out'));
  assert.equal(timeoutFormatted.httpStatus, 503);
  assert.equal(timeoutFormatted.isQuotaError, false);
  assert.ok(timeoutFormatted.message.includes('took too long'));
});
