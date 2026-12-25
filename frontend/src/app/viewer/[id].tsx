import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Platform, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import type { NativeSpectatorSnapshot } from '../../../../shared/cricket/spectator';
import { useOnPull } from '../../components/Refresh';
import { SpectatorBoard, type SyncStatus } from '../../components/SpectatorBoard';
import { Action, Back, Body, Card, Screen } from '../../components/ui';
import { api, ApiHttpError, apiURL, useCloud, type ViewerSnapshot } from '../../lib/cloud';
import { recordRecentlyWatched } from '../../lib/recently-watched';

export default function Viewer() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { viewerCredential } = useCloud();
  const credential = viewerCredential(id);
  const [snap, setSnap] = useState<ViewerSnapshot | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('polling');
  const [lastUpdated, setLastUpdated] = useState('');
  const [error, setError] = useState('');
  const stoppedRef = useRef(false);
  const streamAliveRef = useRef(false);

  const refresh = useCallback(async () => {
    if (!credential || stoppedRef.current) return;
    try {
      const r = await api<ViewerSnapshot>('/public/matches/' + encodeURIComponent(id), {
        viewerCredential: credential,
      });
      setSnap((old) => (!old || r.version >= old.version ? r : old));
      setLastUpdated(new Date().toISOString());
      setError('');
      setSyncStatus(streamAliveRef.current ? 'live' : 'polling');
      void recordRecentlyWatched({
        key: `shared:${id}`,
        source: 'shared',
        matchId: r.matchId,
        title: `${r.teams[0].name} vs ${r.teams[1].name}`,
        subtitle: r.ground || 'Shared match',
      });
    } catch (e) {
      if (e instanceof ApiHttpError && [400, 401, 403, 404].includes(e.status)) {
        stoppedRef.current = true;
        setSyncStatus('ended');
        setError('This viewer invitation is invalid, expired, or replaced.');
      } else {
        setSyncStatus('reconnecting');
        setError('Connection unavailable · showing last confirmed score.');
      }
    }
  }, [id, credential]);

  useOnPull(refresh);

  useEffect(() => {
    if (!credential) return;
    const cred = credential;
    stoppedRef.current = false;
    let alive = true;
    let streamAbort: AbortController | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;

    const first = setTimeout(() => void refresh(), 0);

    async function connectStream() {
      if (!alive || stoppedRef.current || Platform.OS !== 'web') return;
      streamAbort = new AbortController();
      try {
        const res = await fetch(`${apiURL}/api/v1/public/matches/${encodeURIComponent(id)}/stream`, {
          headers: { 'X-Viewer-Credential': cred },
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
        // Fallback to polling.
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

    const tick = setInterval(() => {
      if (!streamAliveRef.current && (AppState.currentState === 'active' || !AppState.currentState)) {
        void refresh();
      }
    }, 5000);

    const authRefresh = setInterval(() => {
      if (AppState.currentState === 'active' || !AppState.currentState) {
        void refresh();
      }
    }, 25000);

    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh();
    });

    return () => {
      alive = false;
      streamAliveRef.current = false;
      streamAbort?.abort();
      if (retryTimer) clearTimeout(retryTimer);
      clearTimeout(first);
      clearInterval(tick);
      clearInterval(authRefresh);
      listener.remove();
    };
  }, [id, credential, refresh]);

  if (!credential) {
    return (
      <Screen>
        <Back title="Viewer" />
        <Card>
          <Body>Open the invitation again to follow this match.</Body>
        </Card>
      </Screen>
    );
  }

  if (!snap) {
    return error ? (
      <Screen>
        <Back title="Viewer" />
        <Card style={{ gap: 10 }}>
          <Body>{error}</Body>
          {syncStatus !== 'ended' && <Action label="Retry" onPress={() => void refresh()} />}
        </Card>
      </Screen>
    ) : (
      <Screen>
        <Back title="Viewer" />
        <View style={{ paddingVertical: 48, alignItems: 'center' }}>
          <ActivityIndicator size="large" />
        </View>
      </Screen>
    );
  }

  const nativeSnap: NativeSpectatorSnapshot = {
    matchId: snap.matchId,
    source: 'shared',
    teams: [
      { name: snap.teams[0].name, players: [] },
      { name: snap.teams[1].name, players: [] },
    ],
    overs: snap.overs,
    ground: snap.ground,
    scorecard: snap.scorecard,
    version: snap.version,
    verified: snap.verified,
    updatedAt: lastUpdated,
  };

  return (
    <SpectatorBoard
      snap={nativeSnap}
      syncStatus={syncStatus}
      lastUpdated={lastUpdated}
      error={error}
      onRetry={() => void refresh()}
    />
  );
}
