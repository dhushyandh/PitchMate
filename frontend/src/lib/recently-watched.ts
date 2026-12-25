import { readPending, writePending } from './scoring-outbox';

const KEY = 'pitchmate:recently-watched:v1';
const MAX_ITEMS = 10;

export type RecentlyWatchedItem = {
  key: string;
  source: 'tournament' | 'shared';
  matchId: string;
  tournamentId?: string;
  fixtureKey?: string;
  title: string;
  subtitle: string;
  watchedAt: string;
};

export async function loadRecentlyWatched(): Promise<RecentlyWatchedItem[]> {
  try {
    const parsed = await readPending<RecentlyWatchedItem[]>(KEY);
    return Array.isArray(parsed) ? parsed.slice(0, MAX_ITEMS) : [];
  } catch {
    return [];
  }
}

export async function recordRecentlyWatched(item: Omit<RecentlyWatchedItem, 'watchedAt'>): Promise<void> {
  try {
    const existing = await loadRecentlyWatched();
    const next: RecentlyWatchedItem[] = [
      { ...item, watchedAt: new Date().toISOString() },
      ...existing.filter((x) => x.key !== item.key),
    ].slice(0, MAX_ITEMS);
    await writePending(KEY, next);
  } catch {
    // Non-fatal local convenience list.
  }
}
