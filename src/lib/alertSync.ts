import { sortHospitalAlerts } from './hospitalRouter.ts';
import type { HospitalAlert } from './types.ts';

export const ALERTS_STORAGE_KEY = 'rakshaai_prealerts_v1';
const BROADCAST_CHANNEL_NAME = 'rakshaai_alerts_sync';

let cachedSseSupport: boolean | null = null;
let pendingSseCheck: Promise<boolean> | null = null;

export function isNoServerSyncStatus(status: number): boolean {
  return status === 404 || status === 501;
}

export function resetSyncStateForTests(): void {
  cachedSseSupport = null;
  pendingSseCheck = null;
}

function disableServerSync(
  onConnectionChange?: (connected: boolean) => void,
  source?: EventSource | null,
): void {
  cachedSseSupport = false;
  pendingSseCheck = null;
  source?.close();
  onConnectionChange?.(false);
}

export async function checkSseSupport(
  fetchImpl: typeof fetch = fetch,
): Promise<boolean> {
  if (cachedSseSupport !== null) return cachedSseSupport;
  if (pendingSseCheck) return pendingSseCheck;

  pendingSseCheck = fetchImpl('/api/health')
    .then(async (res) => {
      if (isNoServerSyncStatus(res.status) || !res.ok) return false;
      const data = (await res.json()) as { sse?: boolean };
      return data?.sse === true;
    })
    .catch(() => false)
    .then((supported) => {
      cachedSseSupport = supported;
      pendingSseCheck = null;
      return supported;
    });

  return pendingSseCheck;
}

function notifyBroadcastChannel(alerts: HospitalAlert[] | null) {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return;
  try {
    const channel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
    channel.postMessage({ type: alerts === null ? 'reset' : 'sync', alerts });
    channel.close();
  } catch {
    // Ignore BroadcastChannel errors
  }
}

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
 * Dispatches a new pre-alert both to localStorage/BroadcastChannel (same-device tabs)
 * and to the Express backend when SSE persistence is available.
 * Silently treats 404/501 responses as no server sync available.
 */
export async function sendHospitalPreAlert(alert: HospitalAlert): Promise<HospitalAlert[]> {
  const existing = readStoredAlerts().filter((a) => a.id !== alert.id);
  const nextLocal = sortHospitalAlerts([alert, ...existing]);
  writeStoredAlerts(nextLocal);
  notifyBroadcastChannel(nextLocal);

  if (await checkSseSupport()) {
    try {
      const res = await fetch('/api/prealerts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ alert }),
      });
      if (isNoServerSyncStatus(res.status)) {
        disableServerSync();
        return nextLocal;
      }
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
  notifyBroadcastChannel(updatedLocal);

  if (await checkSseSupport()) {
    try {
      const res = await fetch(`/api/prealerts/${encodeURIComponent(alertId)}/acknowledge`, {
        method: 'POST',
      });
      if (isNoServerSyncStatus(res.status)) {
        disableServerSync();
        return sortHospitalAlerts(updatedLocal);
      }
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
  }

  return sortHospitalAlerts(updatedLocal);
}

export async function clearAllHospitalAlerts(): Promise<void> {
  writeStoredAlerts([]);
  notifyBroadcastChannel(null);
  if (await checkSseSupport()) {
    try {
      const res = await fetch('/api/reset', { method: 'POST' });
      if (isNoServerSyncStatus(res.status)) {
        disableServerSync();
      }
    } catch {
      // ignore network failure
    }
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
 * Subscribes to localStorage `storage` events + BroadcastChannel (same-device tabs)
 * and server SSE `/api/events` when the backend reports SSE support via `/api/health`.
 */
export function subscribeToAlerts(
  onUpdate: (alerts: HospitalAlert[]) => void,
  onConnectionChange?: (connected: boolean) => void,
): () => void {
  let cancelled = false;
  let source: EventSource | null = null;

  onUpdate(readStoredAlerts());

  const handleStorage = (event: StorageEvent) => {
    if (event.key === ALERTS_STORAGE_KEY) {
      onUpdate(readStoredAlerts());
    }
  };
  window.addEventListener('storage', handleStorage);

  let channel: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      channel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
      channel.onmessage = (msg) => {
        if (msg.data?.type === 'reset') {
          writeStoredAlerts([]);
          onUpdate([]);
          return;
        }
        onUpdate(readStoredAlerts());
      };
    } catch {
      channel = null;
    }
  }

  checkSseSupport().then((sseSupported) => {
    if (cancelled) return;
    if (!sseSupported) {
      onConnectionChange?.(false);
      return;
    }

    fetch('/api/alerts')
      .then((res) => {
        if (isNoServerSyncStatus(res.status)) {
          disableServerSync(onConnectionChange, source);
          return null;
        }
        return res.ok ? res.json() : null;
      })
      .then((data) => {
        if (cancelled) return;
        if (Array.isArray(data?.alerts)) {
          const merged = mergeAlertLists(data.alerts as HospitalAlert[], readStoredAlerts());
          writeStoredAlerts(merged);
          onUpdate(merged);
        }
      })
      .catch(() => {
        // ignore initial fetch error
      });

    source = new EventSource('/api/events');
    const handleSse = (event: MessageEvent) => {
      try {
        const data = JSON.parse(event.data);
        if (Array.isArray(data?.alerts)) {
          const serverList = data.alerts as HospitalAlert[];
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
  });

  return () => {
    cancelled = true;
    window.removeEventListener('storage', handleStorage);
    channel?.close();
    source?.close();
  };
}
