import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Laptop,
  RotateCcw,
  ShieldAlert,
  Smartphone,
} from 'lucide-react';
import {
  acknowledgeHospitalAlert,
  clearAllHospitalAlerts,
  subscribeToAlerts,
} from '../lib/alertSync.ts';
import { getSimulatedHospitalsForSession } from '../lib/hospitalRouter.ts';
import type { BengaluruHospital, HospitalAlert } from '../lib/types.ts';

interface HospitalDashboardPageProps {
  onNavigatePhone: () => void;
}

function formatCountdown(sentAtIso: string, etaMinutes: number, nowMs: number): string {
  const targetMs = new Date(sentAtIso).getTime() + etaMinutes * 60 * 1000;
  const remainingSec = Math.max(0, Math.floor((targetMs - nowMs) / 1000));
  const mins = Math.floor(remainingSec / 60);
  const secs = remainingSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const HospitalDashboardPage: React.FC<HospitalDashboardPageProps> = ({
  onNavigatePhone,
}) => {
  const [alerts, setAlerts] = useState<HospitalAlert[]>([]);
  const [sseConnected, setSseConnected] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [hospitals] = useState<BengaluruHospital[]>(() =>
    getSimulatedHospitalsForSession(),
  );

  // Subscribe to real-time alerts via localStorage storage events + server SSE
  useEffect(() => {
    const unsubscribe = subscribeToAlerts(setAlerts, setSseConnected);
    return unsubscribe;
  }, []);

  // Tick ETA countdown every second
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const criticalCount = alerts.filter((a) => a.triage.severity === 'critical').length;
  const incomingCount = alerts.filter((a) => a.status === 'incoming').length;

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex flex-col">
      {/* Laptop Top Bar */}
      <header className="bg-[#0F172A] text-white px-6 py-4 border-b border-slate-800">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#E11D48] flex items-center justify-center shrink-0">
              <Laptop className="w-5 h-5 text-white" aria-hidden="true" />
            </div>
            <div>
              <span className="font-display text-lg font-bold tracking-tight block leading-none">
                RakshaAI Hospital Dashboard
              </span>
              <span className="text-xs text-slate-300 mt-1 block">
                Live ER Intake · Sorted by Severity then ETA · Simulated Bengaluru Network
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => clearAllHospitalAlerts()}
              className="min-h-[40px] px-3.5 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Clear Queue
            </button>
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                onNavigatePhone();
              }}
              className="min-h-[40px] px-4 rounded-xl bg-[#E11D48] hover:bg-rose-700 text-xs font-bold text-white inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
              Phone View
            </a>
          </div>
        </div>
      </header>

      {/* Main Laptop Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-6 space-y-6">
        {/* Top Summary Strip */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <span className="text-xs text-slate-500 block">Active Pre-Alerts</span>
            <span
              data-testid="dashboard-total-alerts"
              className="text-2xl font-mono tabular-nums font-bold text-[#0F172A] mt-1 block"
            >
              {alerts.length}
            </span>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <span className="text-xs text-slate-500 block">Critical Cases</span>
            <span className="text-2xl font-mono tabular-nums font-bold text-[#E11D48] mt-1 block">
              {criticalCount}
            </span>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <span className="text-xs text-slate-500 block">Awaiting Bay Prep</span>
            <span className="text-2xl font-mono tabular-nums font-bold text-amber-700 mt-1 block">
              {incomingCount}
            </span>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <span className="text-xs text-slate-500 block">Sync Channel</span>
            <span className="text-sm font-semibold text-emerald-700 mt-2 block">
              {sseConnected ? 'Live SSE + Storage Sync' : 'Local Storage Sync'}
            </span>
          </div>
        </div>

        {/* Incoming Patient Queue */}
        <section aria-label="Incoming emergency patients" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="font-display text-xl font-bold text-[#0F172A]">
              Incoming Emergency Queue
            </h1>
            <span className="text-xs text-slate-500">
              Prototype: hospital data is simulated
            </span>
          </div>

          {alerts.length === 0 ? (
            <div
              data-testid="dashboard-empty"
              className="bg-white rounded-2xl border border-dashed border-slate-300 p-8 text-center space-y-2"
            >
              <p className="text-base font-bold text-[#0F172A]">
                No incoming pre-alerts yet
              </p>
              <p className="text-sm text-slate-600 max-w-lg mx-auto">
                Submit an emergency report on the Phone View and tap{' '}
                <strong>Send Pre-Alert to Hospital</strong>. Incoming cases will appear here instantaneously sorted by severity and ETA.
              </p>
            </div>
          ) : (
            <div className="space-y-3" data-testid="dashboard-alert-list">
              {alerts.map((alert) => {
                const countdown = formatCountdown(
                  alert.sent_at,
                  alert.eta_minutes,
                  nowMs,
                );
                const sev = alert.triage.severity;
                return (
                  <article
                    key={alert.id}
                    className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4 pb-3 border-b border-slate-100">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 text-xs text-slate-500 flex-wrap">
                          <span className="font-mono font-bold text-[#0F172A]">
                            {alert.id}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            Patient: <strong className="text-[#0F172A]">{alert.triage.patient_name}</strong> ({alert.triage.age})
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>Destination: {alert.hospital_name}</span>
                          <span aria-hidden="true">·</span>
                          <span>Language: {alert.triage.language.toUpperCase()}</span>
                          {alert.triage.is_offline_fallback && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-semibold text-amber-800">
                                Offline triage (AI unavailable)
                              </span>
                            </>
                          )}
                        </div>
                        <h2 className="text-lg font-bold text-[#0F172A]">
                          {alert.triage.required_specialty} — {alert.triage.likely_category}
                        </h2>
                      </div>

                      <div className="flex items-center gap-4 shrink-0">
                        <span
                          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold uppercase ${
                            sev === 'critical'
                              ? 'bg-rose-100 text-[#E11D48]'
                              : sev === 'serious'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          <ShieldAlert className="w-4 h-4" aria-hidden="true" />
                          {sev}
                        </span>

                        <div className="text-right">
                          <span className="text-[11px] text-slate-500 block">
                            ETA Countdown
                          </span>
                          <span className="text-lg font-mono tabular-nums font-bold text-[#0F172A] inline-flex items-center gap-1">
                            <Clock className="w-4 h-4 text-[#E11D48]" aria-hidden="true" />
                            {countdown}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-sm">
                      <div className="lg:col-span-2 space-y-2">
                        <div>
                          <span className="text-xs font-bold text-slate-500 block">
                            English Clinical Summary
                          </span>
                          <p className="text-[#0F172A] leading-relaxed mt-0.5">
                            {alert.triage.english_summary}
                          </p>
                        </div>
                        <div className="text-xs text-slate-600">
                          <strong className="text-slate-800">Symptoms:</strong>{' '}
                          {alert.triage.symptoms.join(' · ')}
                        </div>
                      </div>

                      <div className="bg-[#F8FAFC] rounded-xl border border-slate-200 p-3.5 space-y-2 text-xs">
                        <div>
                          <span className="text-slate-500 font-semibold block">
                            Specialty Needed
                          </span>
                          <span className="font-bold text-[#0F172A]">
                            {alert.triage.required_specialty}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 font-semibold block">
                            Suggested Equipment
                          </span>
                          <span className="font-medium text-[#0F172A]">
                            {alert.triage.suggested_equipment.join(', ')}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 font-semibold block">
                            Distance & Initial ETA
                          </span>
                          <span className="font-mono tabular-nums text-[#0F172A]">
                            {alert.distance_km.toFixed(1)} km · {alert.eta_minutes} min
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-3">
                      <span className="text-xs text-slate-500">
                        AI assistance only, not a diagnosis · Simulated hospital routing
                      </span>

                      {alert.status === 'acknowledged' ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                          <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                          ER Team Notified & Bay Prepared
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => acknowledgeHospitalAlert(alert.id)}
                          className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
                        >
                          Acknowledge & Prep Bay
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Simulated Bengaluru Hospital Network Reference */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-[#0F172A]">
              Simulated Bengaluru Hospital Network
            </h2>
            <span className="text-xs text-slate-500">
              Bed counts stabilized per session
            </span>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-slate-200 text-slate-600">
                  <th className="py-2.5 px-4 font-semibold">Hospital</th>
                  <th className="py-2.5 px-4 font-semibold">Area</th>
                  <th className="py-2.5 px-4 font-semibold">Specialties</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Simulated Beds</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {hospitals.map((h) => (
                  <tr key={h.id}>
                    <td className="py-2.5 px-4 font-semibold text-[#0F172A]">{h.name}</td>
                    <td className="py-2.5 px-4 text-slate-600">{h.neighborhood}</td>
                    <td className="py-2.5 px-4 text-slate-600">
                      {h.specialties.join(', ')}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-bold text-[#0F172A]">
                      {h.available_beds}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
};
