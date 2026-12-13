import type {
  BengaluruHospital,
  Coordinates,
  FirstAidTopic,
  HospitalAlert,
  RankedHospital,
  TriageResult,
  TriageSeverity,
} from './types.ts';

// Central Bengaluru (MG Road / Cubbon Park) fallback when browser geolocation is unavailable
export const DEFAULT_BENGALURU_COORDS: Coordinates = {
  lat: 12.9716,
  lng: 77.5946,
};

interface HospitalSeed {
  id: string;
  name: string;
  neighborhood: string;
  lat: number;
  lng: number;
  specialties: string[];
  minBeds: number;
  maxBeds: number;
}

export const BENGALURU_HOSPITAL_SEEDS: HospitalSeed[] = [
  {
    id: 'blr-st-marthas',
    name: "St. Martha's Hospital",
    neighborhood: 'Nrupathunga Rd',
    lat: 12.9652,
    lng: 77.5868,
    specialties: ['trauma', 'orthopedics', 'emergency'],
    minBeds: 2,
    maxBeds: 7,
  },
  {
    id: 'blr-fortis-cunningham',
    name: 'Fortis Hospital Cunningham Rd',
    neighborhood: 'Cunningham Rd',
    lat: 12.9889,
    lng: 77.5936,
    specialties: ['cardiac', 'neurology', 'emergency'],
    minBeds: 2,
    maxBeds: 6,
  },
  {
    id: 'blr-manipal-hal',
    name: 'Manipal Hospital HAL Old Airport Rd',
    neighborhood: 'Old Airport Rd',
    lat: 12.9592,
    lng: 77.648,
    specialties: ['cardiac', 'trauma', 'neurology', 'pediatrics', 'emergency'],
    minBeds: 3,
    maxBeds: 9,
  },
  {
    id: 'blr-st-johns',
    name: "St. John's Medical College Hospital",
    neighborhood: 'Koramangala',
    lat: 12.9296,
    lng: 77.6205,
    specialties: ['trauma', 'burns', 'pediatrics', 'emergency'],
    minBeds: 2,
    maxBeds: 8,
  },
  {
    id: 'blr-apollo-jayanagar',
    name: 'Apollo Specialty Hospital Jayanagar',
    neighborhood: 'Jayanagar 3rd Block',
    lat: 12.9311,
    lng: 77.5844,
    specialties: ['cardiac', 'neurology', 'emergency'],
    minBeds: 1,
    maxBeds: 5,
  },
  {
    id: 'blr-victoria-burns',
    name: 'Victoria Hospital Trauma & Burns Center',
    neighborhood: 'KR Market',
    lat: 12.9634,
    lng: 77.5736,
    specialties: ['burns', 'trauma', 'emergency'],
    minBeds: 3,
    maxBeds: 10,
  },
  {
    id: 'blr-ramaiah',
    name: 'M.S. Ramaiah Memorial Hospital',
    neighborhood: 'Mathikere',
    lat: 13.0285,
    lng: 77.5701,
    specialties: ['trauma', 'burns', 'pediatrics', 'cardiac', 'emergency'],
    minBeds: 2,
    maxBeds: 7,
  },
];

const SESSION_HOSPITALS_KEY = 'rakshaai_session_hospitals_v1';

/**
 * Generates simulated Bengaluru hospitals with bed counts stabilized per browser session.
 */
export function getSimulatedHospitalsForSession(
  randomFn: () => number = Math.random,
): BengaluruHospital[] {
  if (typeof window !== 'undefined' && window.sessionStorage) {
    try {
      const cached = window.sessionStorage.getItem(SESSION_HOSPITALS_KEY);
      if (cached) {
        const parsed = JSON.parse(cached) as BengaluruHospital[];
        if (Array.isArray(parsed) && parsed.length === BENGALURU_HOSPITAL_SEEDS.length) {
          return parsed;
        }
      }
    } catch {
      // Ignore storage read errors and generate fresh list
    }
  }

  const generated: BengaluruHospital[] = BENGALURU_HOSPITAL_SEEDS.map((seed) => {
    const span = seed.maxBeds - seed.minBeds + 1;
    const available_beds = seed.minBeds + Math.floor(randomFn() * span);
    return {
      id: seed.id,
      name: seed.name,
      neighborhood: seed.neighborhood,
      lat: seed.lat,
      lng: seed.lng,
      specialties: [...seed.specialties],
      available_beds,
      source: 'fallback',
    };
  });

  if (typeof window !== 'undefined' && window.sessionStorage) {
    try {
      window.sessionStorage.setItem(SESSION_HOSPITALS_KEY, JSON.stringify(generated));
    } catch {
      // Ignore storage write errors
    }
  }

  return generated;
}

export function validateReportText(text: string): { valid: boolean; reason?: string } {
  const trimmed = text.trim();
  if (!trimmed) {
    return {
      valid: false,
      reason: 'Please speak or type what is happening before continuing.',
    };
  }
  if (trimmed.length < 5) {
    return {
      valid: false,
      reason: 'Please describe the symptoms or injury in a few more words.',
    };
  }
  return { valid: true };
}

/**
 * Great-circle Haversine distance in kilometers between two coordinates.
 */
export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

/**
 * Estimates urban Bengaluru ambulance travel time in minutes.
 */
export function estimateEtaMinutes(distanceKm: number): number {
  // ~22 km/h effective urban emergency transit + 2 min dispatch buffer
  return Math.max(3, Math.round((distanceKm / 22) * 60 + 2));
}

function specialtyMatches(hospitalSpecialties: string[], requiredSpecialty: string): boolean {
  const req = requiredSpecialty.toLowerCase();
  const normalizedHosp = hospitalSpecialties.map((s) => s.toLowerCase());

  if (normalizedHosp.some((s) => req.includes(s) || s.includes(req))) {
    return true;
  }
  if (
    (req.includes('heart') || req.includes('cardio') || req.includes('chest')) &&
    normalizedHosp.includes('cardiac')
  ) {
    return true;
  }
  if (
    (req.includes('burn') || req.includes('fire') || req.includes('scald')) &&
    normalizedHosp.includes('burns')
  ) {
    return true;
  }
  if (
    (req.includes('accident') ||
      req.includes('fracture') ||
      req.includes('bleed') ||
      req.includes('ortho') ||
      req.includes('injury')) &&
    normalizedHosp.includes('trauma')
  ) {
    return true;
  }
  if (
    (req.includes('stroke') || req.includes('seizure') || req.includes('head')) &&
    normalizedHosp.includes('neurology')
  ) {
    return true;
  }
  if (
    (req.includes('child') || req.includes('infant') || req.includes('nicu')) &&
    normalizedHosp.includes('pediatrics')
  ) {
    return true;
  }
  return false;
}

/**
 * Ranks hospitals by ETA (OSRM when available, else estimated), simulated specialty match,
 * and simulated bed availability.
 */
export function rankHospitals(
  hospitals: BengaluruHospital[],
  userLat: number,
  userLng: number,
  triage: Pick<TriageResult, 'required_specialty' | 'severity'>,
  osrmMetricsById: Record<string, { distance_km: number; eta_minutes: number }> = {},
): RankedHospital[] {
  const results = hospitals.map((hospital): RankedHospital => {
    const osrm = osrmMetricsById[hospital.id];
    const distance_km =
      osrm?.distance_km ?? haversineDistanceKm(userLat, userLng, hospital.lat, hospital.lng);
    const eta_minutes = osrm?.eta_minutes ?? estimateEtaMinutes(distance_km);
    const routing_source = osrm ? 'osrm' : 'estimated';

    const matched = specialtyMatches(hospital.specialties, triage.required_specialty);

    // ETA score (0..45): shorter road ETA scores higher
    const etaScore = Math.max(0, 45 - eta_minutes * 1.5);

    // Simulated specialty match score (0..40)
    const specialtyScore = matched ? 40 : 12;

    // Simulated bed availability score (0..15)
    const bedScore =
      hospital.available_beds <= 0
        ? 0
        : Math.min(15, 5 + hospital.available_beds * 2);

    const score = Math.round(etaScore + specialtyScore + bedScore);

    const whyParts: string[] = [];
    whyParts.push(
      matched
        ? `${triage.required_specialty} ready (Simulated)`
        : 'General emergency care (Simulated)',
    );
    whyParts.push(
      `${hospital.available_beds} ${hospital.available_beds === 1 ? 'bed' : 'beds'} (Simulated)`,
    );
    whyParts.push(`${eta_minutes} min / ${distance_km.toFixed(1)} km`);

    return {
      hospital,
      distance_km,
      eta_minutes,
      score,
      specialty_matched: matched,
      why_this_hospital: whyParts.join(' · '),
      routing_source,
    };
  });

  return results.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.eta_minutes !== b.eta_minutes) return a.eta_minutes - b.eta_minutes;
    return a.distance_km - b.distance_km;
  });
}

/**
 * Infers which static first-aid guide best matches the triage output and raw report.
 */
export function inferFirstAidTopic(
  triage: Pick<TriageResult, 'likely_category' | 'required_specialty' | 'symptoms'> | null,
  rawReport: string = '',
): FirstAidTopic {
  const haystack = [
    triage?.likely_category ?? '',
    triage?.required_specialty ?? '',
    ...(triage?.symptoms ?? []),
    rawReport,
  ]
    .join(' ')
    .toLowerCase();

  if (
    /(chok|airway|swallow|breath.*block|गला|दम घुट|उसिराट|గొంతు)/.test(haystack)
  ) {
    return 'choking';
  }
  if (
    /(burn|fire|scald|acid|जल|आग|सुट्ट|ಬೆಂಕಿ|కాలిన)/.test(haystack)
  ) {
    return 'burns';
  }
  if (
    /(bleed|blood|cut|wound|fracture|crash|accident|trauma|खून|रक्त|चोट|रक्तस्राव|ರಕ್ತ|ಗಾಯ|రక్తం|గాయం)/.test(
      haystack,
    )
  ) {
    return 'bleeding';
  }
  return 'chest_pain';
}

export function buildFamilyAlertLinks(params: {
  phone: string;
  patientName: string;
  severity: TriageSeverity;
  hospitalName: string;
  etaMinutes: number;
  lat: number;
  lng: number;
}): { whatsappUrl: string; smsUrl: string; messageBody: string; hasPhone: boolean } {
  const digits = params.phone.replace(/[^\d+]/g, '');
  const waDigits = params.phone.replace(/\D/g, '');
  const patientLabel = params.patientName.trim() || 'Emergency patient';
  const mapsUrl = `https://www.google.com/maps?q=${params.lat.toFixed(5)},${params.lng.toFixed(5)}`;

  const messageBody =
    `RAKSHA AI EMERGENCY ALERT: ${patientLabel} (${params.severity.toUpperCase()}). ` +
    `Heading to ${params.hospitalName} (ETA ~${params.etaMinutes} min). ` +
    `Live location: ${mapsUrl}`;

  const encoded = encodeURIComponent(messageBody);
  const whatsappUrl = waDigits
    ? `https://wa.me/${waDigits}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`;
  const smsUrl = digits ? `sms:${digits}?body=${encoded}` : `sms:?body=${encoded}`;

  return {
    whatsappUrl,
    smsUrl,
    messageBody,
    hasPhone: waDigits.length >= 7,
  };
}

const SEVERITY_PRIORITY: Record<TriageSeverity, number> = {
  critical: 0,
  serious: 1,
  moderate: 2,
};

export function sortHospitalAlerts(alerts: HospitalAlert[]): HospitalAlert[] {
  return [...alerts].sort((a, b) => {
    const sevDiff =
      SEVERITY_PRIORITY[a.triage.severity] - SEVERITY_PRIORITY[b.triage.severity];
    if (sevDiff !== 0) return sevDiff;
    if (a.eta_minutes !== b.eta_minutes) return a.eta_minutes - b.eta_minutes;
    return new Date(b.sent_at).getTime() - new Date(a.sent_at).getTime();
  });
}
