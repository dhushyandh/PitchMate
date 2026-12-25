export type AccountState =
  | 'LOCAL_GUEST'
  | 'AUTHENTICATED_ONLINE'
  | 'AUTHENTICATED_OFFLINE';

export type Capability =
  | 'local_match_create'
  | 'local_scoring'
  | 'local_matches'
  | 'local_teams'
  | 'local_profile_stats'
  | 'local_analytics'
  | 'settings_support_legal'
  | 'ongoing_offline_scoring'
  | 'cloud_backup'
  | 'registered_teams'
  | 'shared_matches'
  | 'watch_live'
  | 'tournament_discovery'
  | 'tournament_registration'
  | 'online_tournament_manage'
  | 'scorer_invitations'
  | 'follow_tournaments'
  | 'cloud_sync';

const LOCAL_CAPABILITIES: readonly Capability[] = [
  'local_match_create',
  'local_scoring',
  'local_matches',
  'local_teams',
  'local_profile_stats',
  'local_analytics',
  'settings_support_legal',
];

const ONLINE_CAPABILITIES: readonly Capability[] = [
  'cloud_backup',
  'registered_teams',
  'shared_matches',
  'watch_live',
  'tournament_discovery',
  'tournament_registration',
  'online_tournament_manage',
  'scorer_invitations',
  'follow_tournaments',
  'cloud_sync',
];

const STATE_CAPABILITIES: Record<AccountState, ReadonlySet<Capability>> = {
  LOCAL_GUEST: new Set(LOCAL_CAPABILITIES),
  AUTHENTICATED_ONLINE: new Set([
    ...LOCAL_CAPABILITIES,
    'ongoing_offline_scoring',
    ...ONLINE_CAPABILITIES,
  ]),
  // Connectivity loss never signs an authenticated user out and never removes local access.
  AUTHENTICATED_OFFLINE: new Set([
    ...LOCAL_CAPABILITIES,
    'ongoing_offline_scoring',
  ]),
};

export interface AccountSnapshot {
  hasSession: boolean;
  isConnected: boolean;
}

export function resolveAccountState(snapshot: AccountSnapshot): AccountState {
  if (!snapshot.hasSession) return 'LOCAL_GUEST';
  return snapshot.isConnected ? 'AUTHENTICATED_ONLINE' : 'AUTHENTICATED_OFFLINE';
}

export function canUse(state: AccountState, capability: Capability): boolean {
  return STATE_CAPABILITIES[state].has(capability);
}

export function getCapabilities(state: AccountState): ReadonlySet<Capability> {
  return STATE_CAPABILITIES[state];
}

/**
 * Returns true when private in-memory/account-scoped caches MUST be cleared
 * (sign-out or switching from Account A to Account B). Local SQLite records
 * remain untouched on device.
 */
export function shouldClearPrivateCache(prevUserId: string | null, nextUserId: string | null): boolean {
  if (!prevUserId) return false;
  return prevUserId !== nextUserId;
}

/**
 * Maps protected app route prefixes to their required capability.
 * Unlisted routes (local scoring, home, teams, profile, legal, support) are always allowed.
 */
const ROUTE_CAPABILITY_MAP: readonly { prefix: string; capability: Capability }[] = [
  { prefix: '/backup', capability: 'cloud_backup' },
  { prefix: '/club-team', capability: 'registered_teams' },
  { prefix: '/join-team', capability: 'registered_teams' },
  { prefix: '/join-tournament', capability: 'tournament_registration' },
  { prefix: '/join', capability: 'shared_matches' },
  { prefix: '/shared/', capability: 'shared_matches' },
  { prefix: '/viewer/', capability: 'watch_live' },
  { prefix: '/tournaments/discover', capability: 'tournament_discovery' },
  { prefix: '/tournaments/community', capability: 'tournament_discovery' },
  { prefix: '/tournaments/live', capability: 'online_tournament_manage' },
  { prefix: '/tournaments/online', capability: 'online_tournament_manage' },
];

export function requiredCapabilityForRoute(pathname: string): Capability | null {
  const clean = pathname.trim().toLowerCase();
  for (const entry of ROUTE_CAPABILITY_MAP) {
    if (clean === entry.prefix || clean.startsWith(entry.prefix)) {
      return entry.capability;
    }
  }
  return null;
}

export function canAccessRoute(state: AccountState, pathname: string): boolean {
  const required = requiredCapabilityForRoute(pathname);
  if (!required) return true;
  return canUse(state, required);
}
