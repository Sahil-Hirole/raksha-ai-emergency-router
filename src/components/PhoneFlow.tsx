import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  HeartPulse,
  Hospital,
  MapPin,
  MessageSquare,
  Mic,
  MicOff,
  Phone,
  RefreshCw,
  Send,
  ShieldAlert,
  Smartphone,
  Vibrate,
} from 'lucide-react';
import { sendHospitalPreAlert } from '../lib/alertSync.ts';
import {
  buildFamilyAlertLinks,
  DEFAULT_BENGALURU_COORDS,
  getSimulatedHospitalsForSession,
  inferFirstAidTopic,
  rankHospitals,
  validateReportText,
} from '../lib/hospitalRouter.ts';
import {
  LANGUAGE_OPTIONS,
  SAMPLE_REPORTS,
  STATIC_FIRST_AID_GUIDES,
  UI_COPY,
} from '../lib/i18n.ts';
import type {
  BengaluruHospital,
  Coordinates,
  FirstAidTopic,
  FlowStep,
  HospitalAlert,
  LanguageCode,
  TriageRecord,
} from '../lib/types.ts';
import { LeafletRouteMap } from './LeafletRouteMap.tsx';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface WindowWithSpeech extends Window {
  SpeechRecognition?: new () => SpeechRecognitionLike;
  webkitSpeechRecognition?: new () => SpeechRecognitionLike;
}

interface DeviceMotionConstructorWithPermission {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

interface PhoneFlowProps {
  initialStep?: FlowStep;
  initialLanguage?: LanguageCode;
  onLanguageChange?: (lang: LanguageCode) => void;
  onBackToHero?: () => void;
  onNavigateDashboard: () => void;
}

const CONTACT_STORAGE_KEY = 'rakshaai_emergency_contact_v1';

export const PhoneFlow: React.FC<PhoneFlowProps> = ({
  initialStep = 'home',
  initialLanguage = 'en',
  onLanguageChange,
  onBackToHero,
  onNavigateDashboard,
}) => {
  const [step, setStep] = useState<FlowStep>(initialStep);
  const [language, setLanguage] = useState<LanguageCode>(initialLanguage);

  const handleSetLanguage = (nextLang: LanguageCode) => {
    setLanguage(nextLang);
    onLanguageChange?.(nextLang);
  };

  // Step 2: Report inputs
  const [reportText, setReportText] = useState('');
  const [patientName, setPatientName] = useState('');
  const [age, setAge] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [voiceFeedback, setVoiceFeedback] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  // Optional Shake-to-Report (DeviceMotion)
  const [shakeEnabled, setShakeEnabled] = useState(false);
  const [shakeNote, setShakeNote] = useState<string | null>(null);
  const lastShakeAtRef = useRef(0);

  // Step 3: AI Triage state
  const [isTriaging, setIsTriaging] = useState(false);
  const [triageError, setTriageError] = useState<string | null>(null);
  const [triageResult, setTriageResult] = useState<TriageRecord | null>(null);

  // Step 4: Hospitals & Geolocation
  const [hospitals] = useState<BengaluruHospital[]>(() =>
    getSimulatedHospitalsForSession(),
  );
  const [userCoords, setUserCoords] = useState<Coordinates>(DEFAULT_BENGALURU_COORDS);
  const [geoStatus, setGeoStatus] = useState<'default' | 'locating' | 'gps'>('default');
  const [selectedHospitalId, setSelectedHospitalId] = useState<string>('');

  // Step 5: Alerts
  const [emergencyContact, setEmergencyContact] = useState<string>(() => {
    try {
      return window.localStorage.getItem(CONTACT_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [familyAlertReady, setFamilyAlertReady] = useState(false);
  const [isSendingPreAlert, setIsSendingPreAlert] = useState(false);
  const [sentPreAlert, setSentPreAlert] = useState<HospitalAlert | null>(null);

  // Step 6: First Aid tab
  const [firstAidTopic, setFirstAidTopic] = useState<FirstAidTopic>('chest_pain');

  const copy = UI_COPY[language];

  useEffect(() => {
    try {
      window.localStorage.setItem(CONTACT_STORAGE_KEY, emergencyContact);
    } catch {
      // ignore storage failure
    }
  }, [emergencyContact]);

  // Cleanup speech recognition on unmount
  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  // DeviceMotion shake detector when enabled on Home screen
  useEffect(() => {
    if (!shakeEnabled || step !== 'home') return;

    const handleMotion = (event: DeviceMotionEvent) => {
      const acc = event.accelerationIncludingGravity;
      if (!acc) return;
      const magnitude = Math.sqrt(
        (acc.x ?? 0) ** 2 + (acc.y ?? 0) ** 2 + (acc.z ?? 0) ** 2,
      );
      const now = Date.now();
      if (magnitude > 24 && now - lastShakeAtRef.current > 1500) {
        lastShakeAtRef.current = now;
        setStep('report');
      }
    };

    window.addEventListener('devicemotion', handleMotion);
    return () => window.removeEventListener('devicemotion', handleMotion);
  }, [shakeEnabled, step]);

  // Request browser geolocation when entering Hospitals step
  useEffect(() => {
    if (step !== 'hospitals') return;
    if (!('geolocation' in navigator)) {
      setGeoStatus('default');
      return;
    }

    setGeoStatus('locating');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
        setGeoStatus('gps');
      },
      () => {
        setUserCoords(DEFAULT_BENGALURU_COORDS);
        setGeoStatus('default');
      },
      { enableHighAccuracy: true, timeout: 4500 },
    );
  }, [step]);

  const rankedHospitals = useMemo(() => {
    if (!triageResult) return [];
    return rankHospitals(hospitals, userCoords.lat, userCoords.lng, triageResult);
  }, [hospitals, triageResult, userCoords]);

  useEffect(() => {
    if (rankedHospitals.length > 0 && !selectedHospitalId) {
      setSelectedHospitalId(rankedHospitals[0].hospital.id);
    }
  }, [rankedHospitals, selectedHospitalId]);

  const selectedHospital = useMemo(() => {
    return (
      rankedHospitals.find((r) => r.hospital.id === selectedHospitalId) ??
      rankedHospitals[0] ??
      null
    );
  }, [rankedHospitals, selectedHospitalId]);

  const enableShakeToReport = async () => {
    setShakeNote(null);
    if (typeof window === 'undefined' || !('DeviceMotionEvent' in window)) {
      setShakeNote('Shake detection requires a mobile motion sensor.');
      return;
    }

    const dm = window.DeviceMotionEvent as unknown as DeviceMotionConstructorWithPermission;
    if (typeof dm.requestPermission === 'function') {
      try {
        const perm = await dm.requestPermission();
        if (perm !== 'granted') {
          setShakeNote('Motion permission was denied.');
          return;
        }
      } catch {
        setShakeNote('Could not request motion permission.');
        return;
      }
    }

    setShakeEnabled((prev) => !prev);
  };

  const toggleVoiceInput = () => {
    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }

    const w = window as unknown as WindowWithSpeech;
    const SpeechRec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SpeechRec) {
      setVoiceFeedback(
        'Microphone speech-to-text is unavailable in this browser. Use the text box or quick test reports below.',
      );
      return;
    }

    setVoiceFeedback(null);
    const activeLang =
      LANGUAGE_OPTIONS.find((l) => l.code === language)?.speechLang ?? 'en-IN';
    const recognition = new SpeechRec();
    recognition.lang = activeLang;
    recognition.interimResults = true;
    recognition.continuous = false;

    recognition.onresult = (event) => {
      let transcript = '';
      for (let i = 0; i < event.results.length; i += 1) {
        transcript += event.results[i][0].transcript + ' ';
      }
      setReportText(transcript.trim());
    };

    recognition.onerror = () => {
      setIsListening(false);
      setVoiceFeedback(
        'Microphone capture stopped. You can type or edit the description below.',
      );
    };

    recognition.onend = () => setIsListening(false);
    recognitionRef.current = recognition;
    setIsListening(true);
    recognition.start();
  };

  const runTriage = async (overrideText?: string, overrideName?: string, overrideAge?: string) => {
    const text = overrideText ?? reportText;
    const check = validateReportText(text);
    if (!check.valid) {
      setTriageError(check.reason ?? 'Please enter what happened.');
      return;
    }

    setTriageError(null);
    setIsTriaging(true);
    setStep('triage');

    try {
      const res = await fetch('/api/triage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          language,
          patient_name: (overrideName ?? patientName).trim(),
          age: (overrideAge ?? age).trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'AI triage failed.');
      }

      const triage = data.triage as TriageRecord;
      setTriageResult(triage);
      setSelectedHospitalId('');
      setSentPreAlert(null);
      setFirstAidTopic(inferFirstAidTopic(triage, text));
    } catch (err) {
      setTriageError(
        err instanceof Error ? err.message : 'Unable to analyze emergency right now.',
      );
    } finally {
      setIsTriaging(false);
    }
  };

  const handleSendPreAlert = async () => {
    if (!triageResult || !selectedHospital) return;
    setIsSendingPreAlert(true);
    try {
      const alert: HospitalAlert = {
        id: `ALT-${Math.floor(1000 + Math.random() * 9000)}`,
        triage: triageResult,
        hospital_id: selectedHospital.hospital.id,
        hospital_name: selectedHospital.hospital.name,
        eta_minutes: selectedHospital.eta_minutes,
        distance_km: selectedHospital.distance_km,
        user_coords: userCoords,
        status: 'incoming',
        sent_at: new Date().toISOString(),
        acknowledged_at: null,
      };
      await sendHospitalPreAlert(alert);
      setSentPreAlert(alert);
    } finally {
      setIsSendingPreAlert(false);
    }
  };

  const familyLinks = useMemo(() => {
    return buildFamilyAlertLinks({
      phone: emergencyContact,
      patientName: triageResult?.patient_name ?? patientName,
      severity: triageResult?.severity ?? 'serious',
      hospitalName: selectedHospital?.hospital.name ?? 'Nearest Bengaluru ER',
      etaMinutes: selectedHospital?.eta_minutes ?? 10,
      lat: userCoords.lat,
      lng: userCoords.lng,
    });
  }, [emergencyContact, patientName, selectedHospital, triageResult, userCoords]);

  const stepOrder: FlowStep[] = [
    'home',
    'report',
    'triage',
    'hospitals',
    'alerts',
    'first_aid',
  ];
  const stepIndex = stepOrder.indexOf(step);

  const goBack = () => {
    if (step === 'report' && onBackToHero) {
      onBackToHero();
      return;
    }
    if (step === 'home' && onBackToHero) {
      onBackToHero();
      return;
    }
    if (stepIndex > 0) {
      setStep(stepOrder[stepIndex - 1]);
    }
  };

  const activeGuide = STATIC_FIRST_AID_GUIDES[firstAidTopic];

  return (
    <div className="min-h-screen bg-[#E2E8F0] py-0 sm:py-6 px-0 sm:px-4 flex flex-col items-center">
      {/* Mobile-First Shell (max-width 430px centered on desktop) */}
      <div className="w-full max-w-[430px] min-h-screen sm:min-h-[780px] bg-[#F8FAFC] text-[#0F172A] sm:rounded-[28px] sm:border sm:border-slate-300 sm:shadow-xl overflow-hidden flex flex-col">
        {/* Top Prototype Safety Banner */}
        <div className="bg-[#0F172A] text-white px-4 py-2.5 flex items-center justify-between gap-2">
          <p className="text-[11px] leading-snug text-slate-200">
            {copy.prototypeBanner}
          </p>
          <a
            href="tel:112"
            className="min-h-[36px] px-2.5 rounded-lg bg-[#E11D48] hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            <Phone className="w-3.5 h-3.5" aria-hidden="true" />
            {copy.call112}
          </a>
        </div>

        {/* App Navigation Header */}
        <header className="bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {(step !== 'home' || Boolean(onBackToHero)) && (
              <button
                type="button"
                onClick={goBack}
                aria-label={copy.backBtn}
                className="min-h-[44px] min-w-[44px] -ml-2 rounded-xl hover:bg-slate-100 inline-flex items-center justify-center text-[#0F172A]"
              >
                <ArrowLeft className="w-5 h-5" aria-hidden="true" />
              </button>
            )}
            <div className="min-w-0">
              <span className="font-display text-lg font-bold text-[#0F172A] block leading-tight">
                {copy.appName}
              </span>
              <span className="text-[11px] text-slate-500 block truncate">
                {copy.tagline}
              </span>
            </div>
          </div>

          <a
            href="/hospital"
            onClick={(e) => {
              e.preventDefault();
              onNavigateDashboard();
            }}
            className="min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-[#0F172A] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Hospital className="w-3.5 h-3.5 text-[#E11D48]" aria-hidden="true" />
            Dashboard
          </a>
        </header>

        {/* Step Indicator Strip (when inside active flow) */}
        {step !== 'home' && (
          <nav
            aria-label="Emergency response steps"
            className="bg-white border-b border-slate-200 px-4 py-2 flex items-center justify-between text-[11px] font-medium"
          >
            {[
              { id: 'report', label: '1. Report' },
              { id: 'triage', label: '2. Triage' },
              { id: 'hospitals', label: '3. Route' },
              { id: 'alerts', label: '4. Alerts' },
              { id: 'first_aid', label: '5. Aid' },
            ].map((item, idx) => {
              const targetIdx = idx + 1;
              const isCurrent = step === item.id;
              const isReachable =
                item.id === 'report' ||
                item.id === 'first_aid' ||
                (triageResult !== null && targetIdx <= 4);

              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={!isReachable}
                  onClick={() => isReachable && setStep(item.id as FlowStep)}
                  className={`px-2 py-1 rounded-md whitespace-nowrap transition-colors ${
                    isCurrent
                      ? 'bg-[#0F172A] text-white font-semibold'
                      : isReachable
                        ? 'text-slate-700 hover:bg-slate-100'
                        : 'text-slate-400 cursor-not-allowed'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
        )}

        {/* Main Step Viewport */}
        <main className="flex-1 p-4 space-y-5 overflow-y-auto">
          {/* 1. HOME */}
          {step === 'home' && (
            <div className="space-y-5" data-testid="screen-home">
              {/* Language Selector */}
              <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
                <span className="text-xs font-semibold text-slate-600 block">
                  Select Language / भाषा / ಭಾಷೆ / భాష
                </span>
                <div
                  role="group"
                  aria-label="Language selector"
                  className="grid grid-cols-2 gap-2"
                >
                  {LANGUAGE_OPTIONS.map((opt) => (
                    <button
                      key={opt.code}
                      type="button"
                      onClick={() => handleSetLanguage(opt.code)}
                      className={`min-h-[48px] px-3 py-2 rounded-xl border text-left transition-colors ${
                        language === opt.code
                          ? 'bg-[#0F172A] border-[#0F172A] text-white'
                          : 'bg-[#F8FAFC] border-slate-200 text-[#0F172A] hover:bg-slate-100'
                      }`}
                    >
                      <span className="block text-sm font-bold">{opt.nativeLabel}</span>
                      <span
                        className={`block text-[11px] ${
                          language === opt.code ? 'text-slate-300' : 'text-slate-500'
                        }`}
                      >
                        {opt.englishLabel}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Primary Large Red Emergency CTA */}
              <button
                type="button"
                onClick={() => setStep('report')}
                className="w-full min-h-[84px] rounded-2xl bg-[#E11D48] hover:bg-rose-700 active:scale-[0.99] text-white px-6 py-5 shadow-md flex items-center justify-between gap-4 transition-all cursor-pointer"
              >
                <div className="text-left">
                  <span className="block font-display text-xl font-bold tracking-tight">
                    {copy.reportEmergencyBtn}
                  </span>
                  <span className="block text-xs text-rose-100 mt-0.5">
                    Voice or text · AI triage · Hospital route
                  </span>
                </div>
                <ShieldAlert className="w-8 h-8 shrink-0" aria-hidden="true" />
              </button>

              {/* Optional Shake-to-Report & Hospital Dashboard links */}
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={enableShakeToReport}
                  className={`w-full min-h-[48px] px-4 py-3 rounded-xl border text-sm font-semibold flex items-center justify-between gap-2 transition-colors ${
                    shakeEnabled
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                      : 'bg-white border-slate-200 text-[#0F172A] hover:bg-slate-50'
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    <Vibrate className="w-4 h-4 text-[#E11D48]" aria-hidden="true" />
                    {shakeEnabled ? copy.shakeEnabled : copy.shakeLabel}
                  </span>
                  <span className="text-xs font-mono">
                    {shakeEnabled ? 'ON' : 'OFF'}
                  </span>
                </button>

                {shakeNote && (
                  <p className="text-xs text-slate-600 px-1">{shakeNote}</p>
                )}

                <a
                  href="/hospital"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[48px] px-4 py-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-semibold text-[#0F172A] flex items-center justify-between gap-2"
                >
                  <span className="inline-flex items-center gap-2">
                    <Smartphone className="w-4 h-4 text-slate-600" aria-hidden="true" />
                    {copy.openDashboardLink} (New Tab)
                  </span>
                  <ExternalLink className="w-4 h-4 text-slate-400" aria-hidden="true" />
                </a>

                <button
                  type="button"
                  onClick={() => setStep('first_aid')}
                  className="w-full min-h-[48px] px-4 py-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-semibold text-[#0F172A] flex items-center justify-between gap-2"
                >
                  <span className="inline-flex items-center gap-2">
                    <HeartPulse className="w-4 h-4 text-[#E11D48]" aria-hidden="true" />
                    {copy.whileYouWaitBtn}
                  </span>
                  <ArrowRight className="w-4 h-4 text-slate-400" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}

          {/* 2. REPORT */}
          {step === 'report' && (
            <div className="space-y-4" data-testid="screen-report">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h1 className="font-display text-2xl font-bold text-[#0F172A]">
                    {copy.reportHeading}
                  </h1>
                  <p className="text-sm text-slate-600 mt-0.5">{copy.reportSubheading}</p>
                </div>
              </div>

              {/* Compact Language Selector */}
              <div
                role="group"
                aria-label="Report language selector"
                className="grid grid-cols-4 gap-1.5"
              >
                {LANGUAGE_OPTIONS.map((opt) => (
                  <button
                    key={opt.code}
                    type="button"
                    onClick={() => handleSetLanguage(opt.code)}
                    className={`min-h-[38px] px-2 py-1 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap truncate ${
                      language === opt.code
                        ? 'bg-[#0F172A] border-[#0F172A] text-white'
                        : 'bg-white border-slate-200 text-[#0F172A] hover:bg-slate-100'
                    }`}
                  >
                    {opt.nativeLabel}
                  </button>
                ))}
              </div>

              {/* Large Microphone Button */}
              <button
                type="button"
                onClick={toggleVoiceInput}
                className={`w-full min-h-[60px] rounded-2xl px-4 py-3 font-semibold text-base inline-flex items-center justify-center gap-2.5 transition-colors cursor-pointer ${
                  isListening
                    ? 'bg-[#E11D48] text-white'
                    : 'bg-[#0F172A] hover:bg-slate-800 text-white'
                }`}
              >
                {isListening ? (
                  <>
                    <MicOff className="w-5 h-5" aria-hidden="true" />
                    {copy.micStop}
                  </>
                ) : (
                  <>
                    <Mic className="w-5 h-5" aria-hidden="true" />
                    {copy.micStart} (
                    {LANGUAGE_OPTIONS.find((l) => l.code === language)?.nativeLabel})
                  </>
                )}
              </button>

              {voiceFeedback && (
                <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                  {voiceFeedback}
                </p>
              )}

              {/* Textarea Fallback */}
              <div className="space-y-1.5">
                <label
                  htmlFor="raksha-report-text"
                  className="text-xs font-semibold text-slate-700 block"
                >
                  Emergency Description
                </label>
                <textarea
                  id="raksha-report-text"
                  rows={4}
                  value={reportText}
                  onChange={(e) => setReportText(e.target.value)}
                  placeholder={copy.reportPlaceholder}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-base text-[#0F172A] placeholder:text-slate-400 focus:outline-2 focus:outline-[#E11D48]"
                />
              </div>

              {/* Optional Patient Name & Age */}
              <div className="grid grid-cols-3 gap-2.5">
                <div className="col-span-2 space-y-1">
                  <label
                    htmlFor="raksha-patient-name"
                    className="text-xs font-semibold text-slate-700 block"
                  >
                    {copy.patientNameLabel}
                  </label>
                  <input
                    id="raksha-patient-name"
                    type="text"
                    value={patientName}
                    onChange={(e) => setPatientName(e.target.value)}
                    placeholder="e.g. Ramesh"
                    className="w-full min-h-[46px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-[#0F172A]"
                  />
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor="raksha-patient-age"
                    className="text-xs font-semibold text-slate-700 block"
                  >
                    {copy.ageLabel}
                  </label>
                  <input
                    id="raksha-patient-age"
                    type="text"
                    inputMode="numeric"
                    value={age}
                    onChange={(e) => setAge(e.target.value)}
                    placeholder="58"
                    className="w-full min-h-[46px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-[#0F172A]"
                  />
                </div>
              </div>

              {/* Quick Language-Specific Test Presets */}
              <div className="space-y-2">
                <span className="text-xs font-semibold text-slate-500 block">
                  {copy.quickPresetLabel}
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {SAMPLE_REPORTS[language].map((sample) => (
                    <button
                      key={sample.id}
                      type="button"
                      onClick={() => {
                        setReportText(sample.text);
                        setPatientName(sample.patientName);
                        setAge(sample.age);
                        runTriage(sample.text, sample.patientName, sample.age);
                      }}
                      className="min-h-[48px] px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-left text-xs font-semibold text-[#0F172A]"
                    >
                      {sample.label}
                    </button>
                  ))}
                </div>
              </div>

              {triageError && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-900"
                >
                  {triageError}
                </div>
              )}

              <button
                type="button"
                disabled={isTriaging}
                onClick={() => runTriage()}
                className="w-full min-h-[56px] rounded-2xl bg-[#E11D48] hover:bg-rose-700 disabled:bg-rose-400 text-white font-bold text-base inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {isTriaging ? copy.triagingBtn : copy.submitTriageBtn}
                <ArrowRight className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
          )}

          {/* 3. AI TRIAGE SUMMARY */}
          {step === 'triage' && (
            <div className="space-y-4" data-testid="screen-triage">
              <div className="flex items-center justify-between">
                <h1 className="font-display text-2xl font-bold text-[#0F172A]">
                  {copy.triageHeading}
                </h1>
              </div>

              {isTriaging && (
                <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
                  <div className="h-5 w-32 bg-slate-200 rounded animate-pulse" />
                  <div className="h-7 w-3/4 bg-slate-200 rounded animate-pulse" />
                  <div className="h-16 w-full bg-slate-100 rounded animate-pulse" />
                  <p className="text-xs text-slate-600">{copy.triagingBtn}</p>
                </div>
              )}

              {!isTriaging && triageError && (
                <div
                  role="alert"
                  className="bg-white rounded-2xl border border-rose-200 p-5 space-y-4"
                >
                  <div className="flex items-start gap-2.5 text-rose-900">
                    <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-[#E11D48]" />
                    <div className="space-y-1">
                      <p className="text-sm font-bold">Could not complete AI triage</p>
                      <p className="text-xs text-rose-800">{triageError}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => runTriage()}
                    className="w-full min-h-[48px] rounded-xl bg-[#0F172A] text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
                  >
                    <RefreshCw className="w-4 h-4" aria-hidden="true" />
                    {copy.retryBtn}
                  </button>
                </div>
              )}

              {!isTriaging && triageResult && (
                <div className="space-y-4">
                  <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-4">
                    {/* Severity Badge + Patient Meta */}
                    <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold ${
                          triageResult.severity === 'critical'
                            ? 'bg-rose-100 text-[#E11D48]'
                            : triageResult.severity === 'serious'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        <ShieldAlert className="w-4 h-4" aria-hidden="true" />
                        {copy.severityLabels[triageResult.severity]}
                      </span>
                      <span className="text-xs text-slate-600 font-medium">
                        {triageResult.patient_name} · {triageResult.age}
                      </span>
                    </div>

                    <div>
                      <span className="text-[11px] font-semibold text-slate-500 block">
                        Possible Category
                      </span>
                      <h2 className="text-lg font-bold text-[#0F172A]">
                        {triageResult.likely_category}
                      </h2>
                    </div>

                    <div className="space-y-1">
                      <span className="text-[11px] font-semibold text-slate-500 block">
                        Reported Symptoms
                      </span>
                      <p className="text-sm text-slate-800">
                        {triageResult.symptoms.join(' · ')}
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-3 bg-[#F8FAFC] rounded-xl p-3 border border-slate-200 text-xs">
                      <div>
                        <span className="text-slate-500 block">Suggested Specialty</span>
                        <span className="font-bold text-[#0F172A]">
                          {triageResult.required_specialty}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Suggested Equipment</span>
                        <span className="font-semibold text-[#0F172A]">
                          {triageResult.suggested_equipment.join(', ')}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <span className="text-[11px] font-semibold text-slate-500 block">
                        Suggested Immediate Action
                      </span>
                      <p className="text-sm text-[#0F172A] leading-relaxed">
                        {triageResult.recommended_action}
                      </p>
                    </div>

                    <div className="pt-2 border-t border-slate-100 space-y-1">
                      <span className="text-[11px] font-semibold text-slate-500 block">
                        Hospital Handoff Summary (English)
                      </span>
                      <p className="text-xs text-slate-700 leading-relaxed">
                        {triageResult.english_summary}
                      </p>
                    </div>

                    <p className="text-[11px] font-semibold text-slate-500 pt-1">
                      {copy.aiDisclaimer}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setStep('hospitals')}
                    className="w-full min-h-[56px] rounded-2xl bg-[#E11D48] hover:bg-rose-700 text-white font-bold text-base inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {copy.findHospitalsBtn}
                    <ArrowRight className="w-5 h-5" aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>
          )}

          {/* 4. HOSPITAL RANKING & LEAFLET ROUTE */}
          {step === 'hospitals' && triageResult && (
            <div className="space-y-4" data-testid="screen-hospitals">
              <div className="space-y-1">
                <h1 className="font-display text-2xl font-bold text-[#0F172A]">
                  {copy.hospitalsHeading}
                </h1>
                <p className="text-xs text-slate-600 flex items-center gap-1.5 flex-wrap">
                  <MapPin className="w-3.5 h-3.5 text-[#E11D48]" aria-hidden="true" />
                  <span>
                    {geoStatus === 'gps'
                      ? 'Using your GPS location'
                      : 'Using default Bengaluru location (MG Road)'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{copy.simulatedNote}</span>
                </p>
              </div>

              <LeafletRouteMap
                userCoords={userCoords}
                rankedHospitals={rankedHospitals}
                selectedHospitalId={selectedHospital?.hospital.id ?? ''}
                onSelectHospital={setSelectedHospitalId}
              />

              {/* Top 3 Ranked Hospitals */}
              <div className="space-y-2.5" data-testid="top-3-hospitals">
                {rankedHospitals.slice(0, 3).map((item, idx) => {
                  const isSelected = selectedHospital?.hospital.id === item.hospital.id;
                  return (
                    <button
                      key={item.hospital.id}
                      type="button"
                      onClick={() => setSelectedHospitalId(item.hospital.id)}
                      className={`w-full text-left rounded-2xl border p-3.5 transition-colors space-y-1.5 ${
                        isSelected
                          ? 'bg-rose-50/70 border-[#E11D48]'
                          : 'bg-white border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="text-xs font-mono font-bold text-[#E11D48]">
                            #{idx + 1} Recommended
                          </span>
                          <h2 className="text-sm font-bold text-[#0F172A]">
                            {item.hospital.name}
                          </h2>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="block text-sm font-mono tabular-nums font-bold text-[#0F172A]">
                            {item.eta_minutes} min
                          </span>
                          <span className="block text-[11px] font-mono tabular-nums text-slate-500">
                            {item.distance_km.toFixed(1)} km · {item.hospital.available_beds} beds
                          </span>
                        </div>
                      </div>
                      <p className="text-xs text-slate-700">
                        <strong className="font-semibold">Why this hospital:</strong>{' '}
                        {item.why_this_hospital}
                      </p>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setStep('alerts')}
                className="w-full min-h-[56px] rounded-2xl bg-[#0F172A] hover:bg-slate-800 text-white font-bold text-base inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {copy.nextAlertsBtn}
                <ArrowRight className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
          )}

          {/* 5. ALERTS (Family + Hospital Pre-Alert) */}
          {step === 'alerts' && triageResult && selectedHospital && (
            <div className="space-y-4" data-testid="screen-alerts">
              <div>
                <h1 className="font-display text-2xl font-bold text-[#0F172A]">
                  {copy.alertsHeading}
                </h1>
                <p className="text-xs text-slate-600 mt-0.5">
                  Target: {selectedHospital.hospital.name} · ETA {selectedHospital.eta_minutes} min (Simulated data)
                </p>
              </div>

              {/* Family Emergency Contact Card */}
              <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
                <label
                  htmlFor="family-contact-input"
                  className="text-xs font-bold text-[#0F172A] block"
                >
                  {copy.contactLabel}
                </label>
                <input
                  id="family-contact-input"
                  type="tel"
                  value={emergencyContact}
                  onChange={(e) => setEmergencyContact(e.target.value)}
                  placeholder={copy.contactPlaceholder}
                  className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-[#F8FAFC] px-3.5 text-base font-mono text-[#0F172A]"
                />

                <button
                  type="button"
                  onClick={() => setFamilyAlertReady(true)}
                  className="w-full min-h-[52px] rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <MessageSquare className="w-4 h-4" aria-hidden="true" />
                  {copy.alertFamilyBtn}
                </button>

                {(familyAlertReady || emergencyContact.trim().length >= 7) && (
                  <div className="space-y-2 pt-2 border-t border-slate-100">
                    <p className="text-[11px] text-slate-600 bg-slate-50 rounded-lg p-2.5 border border-slate-200">
                      {familyLinks.messageBody}
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <a
                        href={familyLinks.whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[46px] rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                      >
                        WhatsApp Alert
                        <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                      </a>
                      <a
                        href={familyLinks.smsUrl}
                        className="min-h-[46px] rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                      >
                        SMS Alert
                        <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                      </a>
                    </div>
                  </div>
                )}
              </div>

              {/* Hospital Pre-Alert Card */}
              <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
                <div className="space-y-0.5">
                  <h2 className="text-sm font-bold text-[#0F172A]">
                    Hospital ER Pre-Alert
                  </h2>
                  <p className="text-xs text-slate-600">
                    Streams English clinical summary, required equipment, and ETA live to the Hospital Dashboard.
                  </p>
                </div>

                {sentPreAlert ? (
                  <div
                    data-testid="prealert-sent-banner"
                    className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 space-y-2 text-xs text-emerald-900"
                  >
                    <div className="flex items-center gap-1.5 font-bold">
                      <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                      {copy.preAlertSentLabel} ({sentPreAlert.id})
                    </div>
                    <a
                      href="/hospital"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold underline"
                    >
                      View live on Hospital Dashboard
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={isSendingPreAlert}
                    onClick={handleSendPreAlert}
                    className="w-full min-h-[54px] rounded-xl bg-[#E11D48] hover:bg-rose-700 disabled:bg-rose-400 text-white font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Send className="w-4 h-4" aria-hidden="true" />
                    {isSendingPreAlert ? 'Sending Pre-Alert...' : copy.sendPreAlertBtn}
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setStep('first_aid')}
                className="w-full min-h-[54px] rounded-2xl border border-slate-300 bg-white hover:bg-slate-50 text-[#0F172A] font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <HeartPulse className="w-4 h-4 text-[#E11D48]" aria-hidden="true" />
                {copy.whileYouWaitBtn}
              </button>
            </div>
          )}

          {/* 6. STATIC FIRST AID GUIDANCE ("While you wait") */}
          {step === 'first_aid' && (
            <div className="space-y-4" data-testid="screen-first-aid">
              <div>
                <h1 className="font-display text-2xl font-bold text-[#0F172A]">
                  {copy.firstAidHeading}
                </h1>
                <p className="text-xs text-slate-600 mt-0.5">{copy.staticGuideNote}</p>
              </div>

              {/* 4 Static Guide Tabs */}
              <div
                role="tablist"
                aria-label="First aid topics"
                className="grid grid-cols-2 gap-1.5 bg-slate-200 p-1 rounded-xl"
              >
                {(['chest_pain', 'bleeding', 'burns', 'choking'] as FirstAidTopic[]).map(
                  (topicKey) => {
                    const guide = STATIC_FIRST_AID_GUIDES[topicKey];
                    const active = firstAidTopic === topicKey;
                    return (
                      <button
                        key={topicKey}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setFirstAidTopic(topicKey)}
                        className={`min-h-[42px] px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                          active
                            ? 'bg-white text-[#0F172A] shadow-2xs'
                            : 'text-slate-700 hover:text-[#0F172A]'
                        }`}
                      >
                        {guide.titles[language]}
                      </button>
                    );
                  },
                )}
              </div>

              {/* Active Static First Aid Card */}
              <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-4">
                <h2 className="text-base font-bold text-[#0F172A]">
                  {activeGuide.titles[language]}
                </h2>

                <ol className="space-y-2.5 text-sm text-slate-800 list-decimal pl-5">
                  {activeGuide.steps[language].map((line, i) => (
                    <li key={i} className="leading-relaxed">
                      {line}
                    </li>
                  ))}
                </ol>

                <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-950">
                  <strong className="font-bold">Important:</strong>{' '}
                  {activeGuide.avoid[language]}
                </div>

                <a
                  href="tel:112"
                  className="w-full min-h-[54px] rounded-xl bg-[#E11D48] hover:bg-rose-700 text-white font-bold text-base inline-flex items-center justify-center gap-2"
                >
                  <Phone className="w-5 h-5" aria-hidden="true" />
                  {copy.call112}
                </a>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};
