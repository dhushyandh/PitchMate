import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canAccessRoute,
  canUse,
  getCapabilities,
  requiredCapabilityForRoute,
  resolveAccountState,
  shouldClearPrivateCache,
  type Capability,
} from './capabilities.ts';

const LOCAL_ONLY: Capability[] = [
  'local_match_create',
  'local_scoring',
  'local_matches',
  'local_teams',
  'local_profile_stats',
  'local_analytics',
  'settings_support_legal',
];

const ONLINE_ONLY: Capability[] = [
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

test('LOCAL_GUEST allows all local features and blocks all online features', () => {
  const state = resolveAccountState({ hasSession: false, isConnected: true });
  assert.equal(state, 'LOCAL_GUEST');
  for (const cap of LOCAL_ONLY) assert.equal(canUse(state, cap), true, cap);
  assert.equal(canUse(state, 'ongoing_offline_scoring'), false);
  for (const cap of ONLINE_ONLY) assert.equal(canUse(state, cap), false, cap);
});

test('AUTHENTICATED_ONLINE permits every local and online capability', () => {
  const state = resolveAccountState({ hasSession: true, isConnected: true });
  assert.equal(state, 'AUTHENTICATED_ONLINE');
  for (const cap of [...LOCAL_ONLY, 'ongoing_offline_scoring' as const, ...ONLINE_ONLY]) {
    assert.equal(canUse(state, cap), true, cap);
  }
  assert.equal(getCapabilities(state).size, LOCAL_ONLY.length + ONLINE_ONLY.length + 1);
});

test('AUTHENTICATED_OFFLINE keeps local + ongoing offline scoring without signing out', () => {
  const state = resolveAccountState({ hasSession: true, isConnected: false });
  assert.equal(state, 'AUTHENTICATED_OFFLINE');
  for (const cap of LOCAL_ONLY) assert.equal(canUse(state, cap), true, cap);
  assert.equal(canUse(state, 'ongoing_offline_scoring'), true);
  for (const cap of ONLINE_ONLY) assert.equal(canUse(state, cap), false, cap);
});

test('state transitions and private cache isolation on logout / account switch', () => {
  // Cold start guest -> sign in online -> lose connectivity -> reconnect -> session expiry
  assert.equal(resolveAccountState({ hasSession: false, isConnected: false }), 'LOCAL_GUEST');
  assert.equal(resolveAccountState({ hasSession: true, isConnected: true }), 'AUTHENTICATED_ONLINE');
  assert.equal(resolveAccountState({ hasSession: true, isConnected: false }), 'AUTHENTICATED_OFFLINE');
  assert.equal(resolveAccountState({ hasSession: true, isConnected: true }), 'AUTHENTICATED_ONLINE');
  assert.equal(resolveAccountState({ hasSession: false, isConnected: true }), 'LOCAL_GUEST');

  // Cache isolation
  assert.equal(shouldClearPrivateCache(null, 'user-a'), false);
  assert.equal(shouldClearPrivateCache('user-a', 'user-a'), false);
  assert.equal(shouldClearPrivateCache('user-a', null), true);
  assert.equal(shouldClearPrivateCache('user-a', 'user-b'), true);
});

test('route capability guards protect online routes from guests and allow local routes', () => {
  assert.equal(canAccessRoute('LOCAL_GUEST', '/'), true);
  assert.equal(canAccessRoute('LOCAL_GUEST', '/create-match'), true);
  assert.equal(canAccessRoute('LOCAL_GUEST', '/match/local-1'), true);
  assert.equal(canAccessRoute('LOCAL_GUEST', '/tournaments'), true);
  assert.equal(canAccessRoute('LOCAL_GUEST', '/settings'), true);

  assert.equal(canAccessRoute('LOCAL_GUEST', '/backup'), false);
  assert.equal(canAccessRoute('LOCAL_GUEST', '/club-team'), false);
  assert.equal(canAccessRoute('LOCAL_GUEST', '/join'), false);
  assert.equal(canAccessRoute('LOCAL_GUEST', '/shared/abc'), false);
  assert.equal(canAccessRoute('LOCAL_GUEST', '/tournaments/discover'), false);
  assert.equal(canAccessRoute('LOCAL_GUEST', '/tournaments/online'), false);
  assert.equal(requiredCapabilityForRoute('/tournaments/live'), 'online_tournament_manage');

  assert.equal(canAccessRoute('AUTHENTICATED_ONLINE', '/tournaments/discover'), true);
  assert.equal(canAccessRoute('AUTHENTICATED_ONLINE', '/shared/abc'), true);
  assert.equal(canAccessRoute('AUTHENTICATED_OFFLINE', '/tournaments/discover'), false);
});
