import { Platform } from 'react-native';
import type { GuestLink } from './tournament-access';

// This intent survives the Google redirect in this tab only. Neither a route
// parameter nor signing in from Profile is enough to start a transfer.
const key = 'pitchmate:guest-tournament-link';
let pending: GuestLink | undefined;

export function setGuestLink(link?: GuestLink) {
  if (Platform.OS !== 'web') { pending = link; return; }
  if (link) sessionStorage.setItem(key, JSON.stringify(link));
  else {
    try { sessionStorage.removeItem(key); } catch { /* Storage unavailable. */ }
  }
}

export function pendingGuestLink(): GuestLink | undefined {
  try {
    const link = Platform.OS === 'web' ? JSON.parse(sessionStorage.getItem(key) ?? 'null') : pending;
    if (link && typeof link.id === 'string' && typeof link.createdAt === 'string'
        && Number.isFinite(link.expiresAt) && link.expiresAt > Date.now()) return link;
  } catch {
    // A blocked or corrupted session store must not grant access.
  }
}
