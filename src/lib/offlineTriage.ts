import type { LanguageCode, TriageRecord, TriageSeverity } from './types.ts';

interface OfflineRule {
  id:
    | 'chest_pain'
    | 'stroke'
    | 'unconscious'
    | 'breathing'
    | 'bleeding'
    | 'burns'
    | 'accident'
    | 'general';
  pattern: RegExp;
  severity: TriageSeverity;
  required_specialty: string;
  suggested_equipment: string[];
  likely_category: string;
  symptoms: string[];
  recommended_action: string;
  english_summary: string;
}

const OFFLINE_RULES: OfflineRule[] = [
  {
    id: 'chest_pain',
    pattern:
      /(chest\s*pain|chest\s*tight|heart\s*attack|cardiac|angina|left\s*arm|palpitat|सीने|छाती|दिल|ಎದೆ|ಹೃದಯ|ఛాతీ|గుండె)/i,
    severity: 'critical',
    required_specialty: 'Cardiac',
    suggested_equipment: ['ECG', 'Oxygen', 'Cardiac Monitor', 'Defibrillator'],
    likely_category: 'possible cardiac emergency',
    symptoms: ['reported chest pain or cardiac symptoms', 'possible acute distress'],
    recommended_action:
      'Keep the person resting upright, loosen tight clothing, and proceed urgently to a cardiac-capable ER or call 112.',
    english_summary:
      'Offline rule-based triage (AI unavailable): report mentions possible chest pain or cardiac symptoms requiring urgent ECG and cardiac evaluation.',
  },
  {
    id: 'stroke',
    pattern:
      /(stroke|slurred\s*speech|face\s*droop|facial\s*droop|arm\s*weak|one\s*side\s*weak|paralysis|numbness|confusion|sudden\s*vision|लकवा|सुन्न|पार्श्व|ಪಾರ್ಶ್ವವಾಯು|ಮರಗಟ್ಟುವಿಕೆ|పక్షవాతం)/i,
    severity: 'critical',
    required_specialty: 'Neurology',
    suggested_equipment: ['CT Scanner', 'Stroke Bay', 'Oxygen', 'Vital Signs Monitor'],
    likely_category: 'possible stroke or neurological emergency',
    symptoms: ['reported stroke-like neurological symptoms'],
    recommended_action:
      'Note the exact time symptoms started, keep the person lying safely on their side if drowsy, do not give food or water, and rush to a stroke-ready ER.',
    english_summary:
      'Offline rule-based triage (AI unavailable): report indicates possible stroke symptoms requiring immediate neuroimaging and neurology evaluation.',
  },
  {
    id: 'unconscious',
    pattern:
      /(unconscious|unresponsive|not\s*responding|passed\s*out|fainted|collapsed|coma|बेहोश|अचेत|ಪ್ರಜ್ಞೆ\s*ತಪ್ಪಿ|ಪ್ರಜ್ಞಾಹೀನ|స్పృహ\s*తప్పి|అపస్మారక)/i,
    severity: 'critical',
    required_specialty: 'Emergency',
    suggested_equipment: ['Resuscitation Bay', 'Oxygen', 'Airway Kit', 'Vital Signs Monitor'],
    likely_category: 'possible loss of consciousness',
    symptoms: ['reported unresponsiveness or collapse'],
    recommended_action:
      'Check breathing, place in the recovery position if breathing normally, and call 112 or transport immediately to an emergency department.',
    english_summary:
      'Offline rule-based triage (AI unavailable): patient reported as unconscious or unresponsive, requiring immediate airway and resuscitation assessment.',
  },
  {
    id: 'breathing',
    pattern:
      /(breath|shortness\s*of\s*breath|dyspnea|chok|airway|asthma|wheez|suffocat|can'?t\s*breathe|सांस|दम|गला|उसिराट|ಉಸಿರು|శ్వాస|గొంతు)/i,
    severity: 'critical',
    required_specialty: 'Emergency',
    suggested_equipment: ['Oxygen', 'Pulse Oximeter', 'Nebulizer', 'Airway Kit'],
    likely_category: 'possible breathing difficulty',
    symptoms: ['reported breathing difficulty or airway distress'],
    recommended_action:
      'Help the person sit upright, loosen tight clothing around the neck/chest, and seek immediate emergency airway care or call 112.',
    english_summary:
      'Offline rule-based triage (AI unavailable): report indicates possible breathing difficulty or airway compromise requiring immediate oxygen and respiratory evaluation.',
  },
  {
    id: 'bleeding',
    pattern:
      /(bleed|blood|hemorrhag|cut|wound|laceration|खून|रक्त|ರಕ್ತ|రక్తం)/i,
    severity: 'serious',
    required_specialty: 'Trauma',
    suggested_equipment: ['Trauma Bay', 'IV Fluids', 'Compression Dressing', 'Blood Typing'],
    likely_category: 'possible acute bleeding or wound',
    symptoms: ['reported active bleeding or open wound'],
    recommended_action:
      'Apply firm, continuous direct pressure with a clean cloth to any bleeding site and transport promptly to a trauma ER.',
    english_summary:
      'Offline rule-based triage (AI unavailable): report indicates possible acute bleeding requiring rapid wound control and trauma stabilization.',
  },
  {
    id: 'burns',
    pattern:
      /(burn|scald|fire|flame|acid|chemical\s*burn|steam|जल|आग|झुलस|ಬೆಂಕಿ|ಸುಟ್ಟ|కాలిన|మంట)/i,
    severity: 'serious',
    required_specialty: 'Burns',
    suggested_equipment: ['Burn Dressing Kit', 'IV Fluids', 'Sterile Sheets', 'Analgesia'],
    likely_category: 'possible thermal or chemical burn',
    symptoms: ['reported burn injury'],
    recommended_action:
      'Cool the burn area gently with cool running water for 20 minutes (no ice or ointments) and proceed to a burn-equipped ER.',
    english_summary:
      'Offline rule-based triage (AI unavailable): report mentions possible thermal or chemical burn requiring sterile wound management and fluid assessment.',
  },
  {
    id: 'accident',
    pattern:
      /(accident|crash|collision|fracture|trauma|injury|fall|hit\s*by|दोपहिया|दुर्घटना|चोट|ಅಪಘಾತ|ಗಾಯ|ప్రమాదం|గాయం)/i,
    severity: 'serious',
    required_specialty: 'Trauma',
    suggested_equipment: ['Trauma Bay', 'X-Ray / CT', 'Splints', 'IV Fluids'],
    likely_category: 'possible accident or physical trauma',
    symptoms: ['reported accident or physical injury'],
    recommended_action:
      'Keep the head and neck still if a fall or road crash occurred, control any visible bleeding, and move promptly to a trauma center.',
    english_summary:
      'Offline rule-based triage (AI unavailable): report indicates possible road accident or blunt trauma requiring trauma bay evaluation.',
  },
];

const GENERAL_FALLBACK_RULE: OfflineRule = {
  id: 'general',
  pattern: /.*/,
  severity: 'serious',
  required_specialty: 'Emergency',
  suggested_equipment: ['Emergency Triage Bay', 'Vital Signs Monitor', 'IV Access'],
  likely_category: 'possible acute medical emergency',
  symptoms: ['acute symptoms reported'],
  recommended_action:
    'Stay with the patient, monitor breathing and responsiveness, and proceed promptly to the nearest emergency department or call 112.',
  english_summary:
    'Offline rule-based triage (AI unavailable): acute symptoms reported while AI triage was unavailable; immediate clinician triage recommended.',
};

/**
 * Deterministic rule-based fallback triage for offline/AI-unavailable resilience.
 * Always tagged with `is_offline_fallback: true` and labeled "Offline rule-based triage (AI unavailable)".
 */
export function buildOfflineFallbackTriage(params: {
  text: string;
  language: LanguageCode;
  patientName?: string;
  age?: string;
}): TriageRecord {
  const trimmedText = params.text.trim();
  const lower = trimmedText.toLowerCase();

  const matched =
    OFFLINE_RULES.find((rule) => rule.pattern.test(lower)) ?? GENERAL_FALLBACK_RULE;

  let severity: TriageSeverity = matched.severity;
  if (
    (matched.id === 'bleeding' || matched.id === 'accident') &&
    /(heavy|severe|unconscious|faint|profuse|arterial|crash|accident|head|बहुत|गंभीर|ಪ್ರಜ್ಞೆ|తీవ్ర)/i.test(
      lower,
    )
  ) {
    severity = 'critical';
  } else if (
    matched.id === 'burns' &&
    /(severe|face|chest|large|chemical|unconscious|electric)/i.test(lower)
  ) {
    severity = 'critical';
  }

  return {
    id: `OFFLINE-${Date.now().toString(36).toUpperCase()}`,
    patient_name: params.patientName?.trim() || 'Unknown Patient',
    age: params.age?.trim() || 'Not specified',
    symptoms: matched.symptoms,
    severity,
    likely_category: matched.likely_category,
    required_specialty: matched.required_specialty,
    suggested_equipment: matched.suggested_equipment,
    recommended_action: matched.recommended_action,
    english_summary: `${matched.english_summary} Patient report: "${trimmedText.slice(0, 160)}"`,
    language: params.language,
    raw_report: trimmedText,
    created_at: new Date().toISOString(),
    is_offline_fallback: true,
  };
}
