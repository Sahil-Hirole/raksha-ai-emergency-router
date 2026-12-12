import { sortHospitalAlerts } from './hospitalRouter.ts';
import type { HospitalAlert } from './types.ts';

export const ALERTS_STORAGE_KEY = 'rakshaai_prealerts_v1';

export function readStoredAlerts(): HospitalAlert[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(ALERTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as HospitalAlert[];
    return Array.isArray(parsed) ? sortHospitalAlerts(parsed) : [];
  } catch {
    return [];
  }
}

export function writeStoredAlerts(alerts: HospitalAlert[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(
      ALERTS_STORAGE_KEY,
      JSON.stringify(sortHospitalAlerts(alerts)),
    );
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Dispatches a new pre-alert both to localStorage (for instant same-device storage events)
 * and to the Express backend (for SSE cross-device/tab sync).
 */
export async function sendHospitalPreAlert(alert: HospitalAlert): Promise<HospitalAlert[]> {
  const existing = readStoredAlerts().filter((a) => a.id !== alert.id);
  const nextLocal = sortHospitalAlerts([alert, ...existing]);
  writeStoredAlerts(nextLocal);

  try {
    const res = await fetch('/api/prealerts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ alert }),
    });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data?.alerts)) {
        const merged = mergeAlertLists(data.alerts as HospitalAlert[], nextLocal);
        writeStoredAlerts(merged);
        return merged;
      }
    }
  } catch {
    // Keep localStorage copy even if network is offline
  }

  return nextLocal;
}

export async function acknowledgeHospitalAlert(alertId: string): Promise<HospitalAlert[]> {
  const updatedLocal = readStoredAlerts().map((a) =>
    a.id === alertId
      ? { ...a, status: 'acknowledged' as const, acknowledged_at: new Date().toISOString() }
      : a,
  );
  writeStoredAlerts(updatedLocal);

  try {
    const res = await fetch(`/api/prealerts/${encodeURIComponent(alertId)}/acknowledge`, {
      method: 'POST',
    });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data?.alerts)) {
        const merged = mergeAlertLists(data.alerts as HospitalAlert[], updatedLocal);
        writeStoredAlerts(merged);
        return merged;
      }
    }
  } catch {
    // Fallback to local update
  }

  return sortHospitalAlerts(updatedLocal);
}

export async function clearAllHospitalAlerts(): Promise<void> {
  writeStoredAlerts([]);
  try {
    await fetch('/api/reset', { method: 'POST' });
  } catch {
    // ignore network failure
  }
}

export function mergeAlertLists(
  primary: HospitalAlert[],
  secondary: HospitalAlert[],
): HospitalAlert[] {
  const byId = new Map<string, HospitalAlert>();
  for (const item of secondary) {
    byId.set(item.id, item);
  }
  for (const item of primary) {
    const prev = byId.get(item.id);
    if (!prev || item.status === 'acknowledged') {
      byId.set(item.id, item);
    }
  }
  return sortHospitalAlerts(Array.from(byId.values()));
}

/**
 * Subscribes to both localStorage `storage` events (same-device tabs)
 * and server SSE `/api/events` (cross-device / server-backed sync).
 */
export function subscribeToAlerts(
  onUpdate: (alerts: HospitalAlert[]) => void,
  onConnectionChange?: (connected: boolean) => void,
): () => void {
  onUpdate(readStoredAlerts());

  fetch('/api/alerts')
    .then((res) => (res.ok ? res.json() : null))
    .then((data) => {
      if (Array.isArray(data?.alerts)) {
        const merged = mergeAlertLists(data.alerts as HospitalAlert[], readStoredAlerts());
        writeStoredAlerts(merged);
        onUpdate(merged);
      }
    })
    .catch(() => {
      // ignore initial fetch error
    });

  const handleStorage = (event: StorageEvent) => {
    if (event.key === ALERTS_STORAGE_KEY) {
      onUpdate(readStoredAlerts());
    }
  };
  window.addEventListener('storage', handleStorage);

  const source = new EventSource('/api/events');
  const handleSse = (event: MessageEvent) => {
    try {
      const data = JSON.parse(event.data);
      if (Array.isArray(data?.alerts)) {
        const serverList = data.alerts as HospitalAlert[];
        // If server was explicitly reset to empty, reflect reset when triggered by alerts_reset
        if (event.type === 'alerts_reset') {
          writeStoredAlerts([]);
          onUpdate([]);
          return;
        }
        const merged = mergeAlertLists(serverList, readStoredAlerts());
        writeStoredAlerts(merged);
        onUpdate(merged);
      }
    } catch {
      // ignore malformed payload
    }
  };

  source.onopen = () => onConnectionChange?.(true);
  source.onerror = () => onConnectionChange?.(false);
  source.addEventListener('alerts_update', handleSse);
  source.addEventListener('prealert_created', handleSse);
  source.addEventListener('prealert_acknowledged', handleSse);
  source.addEventListener('alerts_reset', handleSse);

  return () => {
    window.removeEventListener('storage', handleStorage);
    source.close();
  };
}
