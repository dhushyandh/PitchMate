import React, { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';
import {
  canAccessRoute,
  canUse,
  resolveAccountState,
  shouldClearPrivateCache,
  type AccountState,
  type Capability,
} from '../../../shared/auth/capabilities';
import { apiURL, useCloud } from './cloud';

interface CapabilityContextValue {
  state: AccountState;
  isGuest: boolean;
  isAuthenticated: boolean;
  isConnected: boolean;
  userId: string | null;
  accountEpoch: number;
  can: (capability: Capability) => boolean;
  canVisit: (pathname: string) => boolean;
  reportConnectivity: (reachable: boolean) => void;
  checkConnectivity: () => Promise<boolean>;
}

const Context = createContext<CapabilityContextValue | null>(null);

async function probeHealth(timeoutMs = 12000): Promise<boolean> {
  if (!apiURL) return true;
  if (Platform.OS === 'web' && typeof navigator !== 'undefined' && !navigator.onLine) {
    return false;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${apiURL}/health`, { method: 'GET', signal: controller.signal });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export function CapabilityProvider({ children }: { children: ReactNode }) {
  const { session } = useCloud();
  const userId = session?.user.id ?? null;

  const [isConnected, setIsConnected] = useState<boolean>(() => {
    if (Platform.OS === 'web' && typeof navigator !== 'undefined') {
      return navigator.onLine;
    }
    return true;
  });
  const [accountState, setAccountState] = useState<{ prev: string | null; epoch: number }>({
    prev: userId,
    epoch: 0,
  });
  if (accountState.prev !== userId) {
    setAccountState({
      prev: userId,
      epoch: shouldClearPrivateCache(accountState.prev, userId)
        ? accountState.epoch + 1
        : accountState.epoch,
    });
  }
  const accountEpoch = accountState.epoch;

  const failCountRef = React.useRef(0);
  const probingRef = React.useRef(false);

  const checkConnectivity = useCallback(async () => {
    if (probingRef.current) return isConnected;
    probingRef.current = true;
    try {
      const ok = await probeHealth(12000);
      if (ok) {
        failCountRef.current = 0;
        setIsConnected(true);
        return true;
      }
      // On web, if browser reports offline, flip immediately.
      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && !navigator.onLine) {
        failCountRef.current = 2;
        setIsConnected(false);
        return false;
      }
      // Avoid getting stuck in "Offline" from a single slow server cold-start.
      failCountRef.current += 1;
      if (failCountRef.current >= 2) {
        setIsConnected(false);
      }
      return false;
    } finally {
      probingRef.current = false;
    }
  }, [isConnected]);

  // Browser online/offline listeners on web.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const goOnline = () => {
      failCountRef.current = 0;
      setIsConnected(true);
      void checkConnectivity();
    };
    const goOffline = () => {
      failCountRef.current = 2;
      setIsConnected(false);
    };
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, [checkConnectivity]);

  // Recheck connectivity when app returns to foreground (never signs user out on failure).
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') void checkConnectivity();
    });
    return () => sub.remove();
  }, [checkConnectivity]);

  // Automatically retry while offline so users recover seamlessly once internet / server responds.
  useEffect(() => {
    if (isConnected) return;
    const id = setInterval(() => {
      void checkConnectivity();
    }, 10000);
    return () => clearInterval(id);
  }, [isConnected, checkConnectivity]);

  const reportConnectivity = useCallback((reachable: boolean) => {
    if (reachable) failCountRef.current = 0;
    setIsConnected((prev) => (prev === reachable ? prev : reachable));
  }, []);

  const state = useMemo(
    () => resolveAccountState({ hasSession: !!userId, isConnected }),
    [userId, isConnected]
  );

  const value = useMemo<CapabilityContextValue>(
    () => ({
      state,
      isGuest: state === 'LOCAL_GUEST',
      isAuthenticated: state !== 'LOCAL_GUEST',
      isConnected,
      userId,
      accountEpoch,
      can: (capability) => canUse(state, capability),
      canVisit: (pathname) => canAccessRoute(state, pathname),
      reportConnectivity,
      checkConnectivity,
    }),
    [state, isConnected, userId, accountEpoch, reportConnectivity, checkConnectivity]
  );

  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useCapabilities(): CapabilityContextValue {
  const ctx = useContext(Context);
  if (!ctx) throw new Error('CapabilityProvider missing');
  return ctx;
}
