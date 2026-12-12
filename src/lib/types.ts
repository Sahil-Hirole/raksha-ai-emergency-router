export type LanguageCode = 'en' | 'hi' | 'kn' | 'te';

export type TriageSeverity = 'critical' | 'serious' | 'moderate';

export type FirstAidTopic = 'chest_pain' | 'bleeding' | 'burns' | 'choking';

export interface TriageResult {
  patient_name: string;
  age: string;
  symptoms: string[];
  severity: TriageSeverity;
  likely_category: string;
  required_specialty: string;
  suggested_equipment: string[];
  recommended_action: string;
  english_summary: string;
}

export interface TriageRecord extends TriageResult {
  id: string;
  language: LanguageCode;
  raw_report: string;
  created_at: string;
}

export interface Coordinates {
  lat: number;
  lng: number;
}

export interface BengaluruHospital {
  id: string;
  name: string;
  neighborhood: string;
  lat: number;
  lng: number;
  specialties: string[];
  available_beds: number;
}

export interface RankedHospital {
  hospital: BengaluruHospital;
  distance_km: number;
  eta_minutes: number;
  score: number;
  specialty_matched: boolean;
  why_this_hospital: string;
}

export type AlertStatus = 'incoming' | 'acknowledged';

export interface HospitalAlert {
  id: string;
  triage: TriageRecord;
  hospital_id: string;
  hospital_name: string;
  eta_minutes: number;
  distance_km: number;
  user_coords: Coordinates;
  status: AlertStatus;
  sent_at: string;
  acknowledged_at: string | null;
}

export type FlowStep = 'home' | 'report' | 'triage' | 'hospitals' | 'alerts' | 'first_aid';
