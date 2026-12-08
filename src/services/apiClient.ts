import {
  AppDatabaseSnapshot,
  AuthUser,
  ManpowerMember,
  OrgSettings,
  ProgramSession,
} from '../types/domain';

// In-memory session token (never persisted to localStorage/sessionStorage)
let sessionBearerToken: string | null = null;

export function setSessionToken(token: string | null) {
  sessionBearerToken = token;
}

export function getSessionToken(): string | null {
  return sessionBearerToken;
}

export interface OfflineMutation {
  id: string;
  method: 'POST' | 'PUT' | 'DELETE';
  path: string;
  body?: unknown;
  createdAt: string;
}

const OFFLINE_CACHE_KEY = 'kaligonj_offline_snapshot_v1';
const OFFLINE_QUEUE_KEY = 'kaligonj_offline_queue_v1';

export function saveOfflineSnapshot(snapshot: AppDatabaseSnapshot) {
  try {
    localStorage.setItem(OFFLINE_CACHE_KEY, JSON.stringify(snapshot));
  } catch {
    // ignore storage quota
  }
}

export function loadOfflineSnapshot(): AppDatabaseSnapshot | null {
  try {
    const raw = localStorage.getItem(OFFLINE_CACHE_KEY);
    return raw ? (JSON.parse(raw) as AppDatabaseSnapshot) : null;
  } catch {
    return null;
  }
}

export function getOfflineQueue(): OfflineMutation[] {
  try {
    const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
    return raw ? (JSON.parse(raw) as OfflineMutation[]) : [];
  } catch {
    return [];
  }
}

export function enqueueOfflineMutation(mutation: Omit<OfflineMutation, 'id' | 'createdAt'>): OfflineMutation[] {
  const queue = getOfflineQueue();
  queue.push({
    ...mutation,
    id: `off_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    createdAt: new Date().toISOString(),
  });
  localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(queue));
  return queue;
}

export function clearOfflineQueueItem(id: string): OfflineMutation[] {
  const next = getOfflineQueue().filter((item) => item.id !== id);
  localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(next));
  return next;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string>),
  };
  if (options.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (sessionBearerToken) {
    headers['Authorization'] = `Bearer ${sessionBearerToken}`;
  }

  const res = await fetch(path, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `সার্ভার ত্রুটি (${res.status})`);
  }
  return data as T;
}

export interface FullStateResponse extends AppDatabaseSnapshot {
  user: AuthUser;
  accounts: AuthUser[];
}

export async function fetchFullState(): Promise<FullStateResponse> {
  const data = await apiRequest<FullStateResponse>('/api/state');
  saveOfflineSnapshot({
    members: data.members,
    programs: data.programs,
    reports: data.reports,
    collectionLinks: data.collectionLinks,
    notifications: data.notifications,
    settings: data.settings,
  });
  return data;
}

export function subscribeRealtimeEvents(
  onSync: () => void,
  onNotification: () => void
): () => void {
  const controller = new AbortController();
  let stopped = false;

  async function connect() {
    if (stopped || !sessionBearerToken) return;
    try {
      const response = await fetch('/api/events', {
        headers: {
          Authorization: `Bearer ${sessionBearerToken}`,
        },
        signal: controller.signal,
      });
      if (!response.ok || !response.body) return;
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (!stopped) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const frames = buffer.split('\n\n');
        buffer = frames.pop() || '';
        for (const frame of frames) {
          if (frame.includes('event: notification')) {
            onNotification();
          } else if (frame.includes('event: sync')) {
            onSync();
          }
        }
      }
    } catch {
      if (!stopped) {
        setTimeout(connect, 5000);
      }
    }
  }

  connect();
  return () => {
    stopped = true;
    controller.abort();
  };
}

export type MemberPayload = Omit<ManpowerMember, 'id' | 'serialNo' | 'createdBy' | 'createdAt' | 'updatedAt'>;
export type ProgramPayload = Partial<ProgramSession>;
export type SettingsPayload = Partial<OrgSettings>;
