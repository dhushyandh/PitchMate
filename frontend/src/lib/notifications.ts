import { readPending, writePending } from './scoring-outbox';

const KEY = 'pitchmate:notifications:v1';
const MAX_ITEMS = 100;

export type NotificationCategory =
  | 'team'
  | 'registration'
  | 'fixture'
  | 'scoring'
  | 'announcement'
  | 'discipline'
  | 'award';

export type AppNotification = {
  id: string;
  category: NotificationCategory;
  title: string;
  body: string;
  createdAt: string;
  read: boolean;
  route?: string;
};

export async function loadNotifications(): Promise<AppNotification[]> {
  try {
    const items = await readPending<AppNotification[]>(KEY);
    return Array.isArray(items) ? items : [];
  } catch {
    return [];
  }
}

export async function pushNotification(
  entry: Omit<AppNotification, 'createdAt' | 'read'> & { createdAt?: string }
): Promise<AppNotification[]> {
  try {
    const existing = await loadNotifications();
    // Deduplicate by stable ID so retries never create duplicate alerts.
    if (existing.some((n) => n.id === entry.id)) return existing;
    const next: AppNotification[] = [
      { ...entry, createdAt: entry.createdAt ?? new Date().toISOString(), read: false },
      ...existing,
    ].slice(0, MAX_ITEMS);
    await writePending(KEY, next);
    return next;
  } catch {
    return [];
  }
}

export async function markNotificationRead(id: string): Promise<AppNotification[]> {
  const existing = await loadNotifications();
  const next = existing.map((n) => (n.id === id ? { ...n, read: true } : n));
  await writePending(KEY, next).catch(() => undefined);
  return next;
}

export async function markAllNotificationsRead(): Promise<AppNotification[]> {
  const existing = await loadNotifications();
  const next = existing.map((n) => (n.read ? n : { ...n, read: true }));
  await writePending(KEY, next).catch(() => undefined);
  return next;
}
