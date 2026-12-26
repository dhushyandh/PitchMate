import {SharedLive} from '../components/SharedLive';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Platform, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import type { NativeSpectatorSnapshot } from '../../../shared/cricket/spectator';
import { useOnPull } from '../components/Refresh';
import { SpectatorBoard, type SyncStatus } from '../components/SpectatorBoard';
import { Action, Back, Body, Card, Screen } from '../components/ui';
import { useCapabilities } from '../lib/capabilities';
import { api, ApiHttpError, apiURL, useCloud } from '../lib/cloud';
import { recordRecentlyWatched } from '../lib/recently-watched';

export default function LiveMatchScreen() {
  const { tournamentId, fixtureKey,sharedId } = useLocalSearchParams<{ sharedId?:string; tournamentId: string; fixtureKey: string }>();
  const { session, loading } = useCloud();
  const { can } = useCapabilities();

  if (loading) {
    return (
      <Screen>
        <Back title="Live match" />
        <View style={{ paddingVertical: 48, alignItems: 'center' }}>
          <ActivityIndicator size="large" />
        </View>
      </Screen>
    );
  }

  if(sharedId&&session&&can('watch_live'))return <SharedLive key={session.user.id+sharedId} mid={sharedId} onBack={()=>{}}/>;
  if (!can('watch_live') || !session || !tournamentId || !fixtureKey) {
    return (
      <Screen>
        <Back title="Live match" />
        <Card>
          <Body muted>Sign in while online to watch public tournament matches inside PitchMate.</Body>
        </Card>
      </Screen>
    );
  }

  return (
    <LiveMatchWatcher
      key={`${tournamentId}:${fixtureKey}`}
      tournamentId={tournamentId}
      fixtureKey={fixtureKey}
      token={session.access_token}
    />
  );
}

function LiveMatchWatcher({
  tournamentId,
  fixtureKey,
  token,
}: {
  tournamentId: string;
  fixtureKey: string;
  token: string;
}) {
  const [snap, setSnap] = useState<NativeSpectatorSnapshot | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('polling');
  const [lastUpdated, setLastUpdated] = useState<string>('');
  const [error, setError] = useState('');
  const stoppedRef = useRef(false);
  const streamAliveRef = useRef(false);
  const path = `/live-matches/tournament/${encodeURIComponent(tournamentId)}/${encodeURIComponent(fixtureKey)}`;

  const refresh = useCallback(async () => {
    if (stoppedRef.current) return;
    try {
      const next = await api<NativeSpectatorSnapshot>(path, { token });
      setSnap((old) => (!old || next.version >= old.version ? next : old));
      setLastUpdated(new Date().toISOString());
      setError('');
      setSyncStatus(streamAliveRef.current ? 'live' : 'polling');
      void recordRecentlyWatched({
        key: `tournament:${tournamentId}:${fixtureKey}`,
        source: 'tournament',
        matchId: next.matchId,
        tournamentId,
        fixtureKey,
        title: `${next.teams[0].name} vs ${next.teams[1].name}`,
        subtitle: next.tournamentName ?? next.round ?? 'Live tournament',
      });
    } catch (e) {
      if (e instanceof ApiHttpError && [401, 403, 404].includes(e.status)) {
        stoppedRef.current = true;
        setSyncStatus('ended');
        setError('This match is no longer publicly available.');
      } else {
        setSyncStatus('reconnecting');
        setError('Connection interrupted · showing last confirmed score.');
      }
    }
  }, [path, token, tournamentId, fixtureKey]);

  useOnPull(refresh);

  useEffect(() => {
    stoppedRef.current = false;
    let alive = true;
    let streamAbort: AbortController | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;

    const first = setTimeout(() => void refresh(), 0);

    // Realtime SSE where Fetch streaming is supported (web & modern RN)
    async function connectStream() {
      if (!alive || stoppedRef.current || Platform.OS !== 'web') return;
      streamAbort = new AbortController();
      try {
        const res = await fetch(`${apiURL}/api/v1${path}/stream`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
          signal: streamAbort.signal,
        });
        if (!res.ok || !res.body) throw new Error('Stream unavailable');
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        while (alive && !stoppedRef.current) {
          const part = await reader.read();
          if (part.done) break;
          streamAliveRef.current = true;
          setSyncStatus('live');
          buffer += decoder.decode(part.value, { stream: true });
          let end: number;
          while ((end = buffer.indexOf('\n\n')) >= 0) {
            const frame = buffer.slice(0, end);
            buffer = buffer.slice(end + 2);
            if (frame.includes('event: update') || frame.includes('event: ready')) {
              void refresh();
            }
          }
          if (buffer.length > 65536) break;
        }
      } catch {
        // Fallback to polling below.
      } finally {
        streamAliveRef.current = false;
        streamAbort?.abort();
        if (alive && !stoppedRef.current) {
          setSyncStatus('polling');
          retryTimer = setTimeout(() => void connectStream(), 5000);
        }
      }
    }

    void connectStream();

    const poll = setInterval(() => {
      if (!streamAliveRef.current && (AppState.currentState === 'active' || !AppState.currentState)) {
        void refresh();
      }
    }, 6000);

    // Authoritative snapshot refresh catches any missed SSE broadcast.
    const authRefresh = setInterval(() => {
      if (AppState.currentState === 'active' || !AppState.currentState) {
        void refresh();
      }
    }, 25000);

    const appListener = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh();
    });

    return () => {
      alive = false;
      streamAliveRef.current = false;
      streamAbort?.abort();
      if (retryTimer) clearTimeout(retryTimer);
      clearTimeout(first);
      clearInterval(poll);
      clearInterval(authRefresh);
      appListener.remove();
    };
  }, [path, token, refresh]);

  if (!snap) {
    return error ? (
      <Screen>
        <Back title="Live match" />
        <Card style={{ gap: 10 }}>
          <Body>{error}</Body>
          {syncStatus !== 'ended' && <Action label="Retry" onPress={() => void refresh()} />}
        </Card>
      </Screen>
    ) : (
      <Screen>
        <Back title="Live match" />
        <View style={{ paddingVertical: 48, alignItems: 'center' }}>
          <ActivityIndicator size="large" />
        </View>
      </Screen>
    );
  }

  return (
    <SpectatorBoard
      snap={snap}
      syncStatus={syncStatus}
      lastUpdated={lastUpdated}
      error={error}
      onRetry={() => void refresh()}
    />
  );
}
