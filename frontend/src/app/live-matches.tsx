import {SharedLive} from '../components/SharedLive';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import {
  formatRelativeUpdate,
  type LiveMatchCard,
  type LiveMatchesPage,
} from '../../../shared/cricket/spectator';
import { useOnPull, usePull } from '../components/Refresh';
import { Action, Back, Badge, Body, Card, Chip, Empty, ErrorBanner, Heading, Screen, s } from '../components/ui';
import { useCapabilities } from '../lib/capabilities';
import { api, ApiHttpError, useCloud } from '../lib/cloud';
import { loadRecentlyWatched, type RecentlyWatchedItem } from '../lib/recently-watched';
import { useTheme } from '../lib/theme';

type FormatFilter = 'all' | 'short' | 'medium' | 'long';

const FORMAT_CHIPS: { key: FormatFilter; label: string }[] = [
  { key: 'all', label: 'All formats' },
  { key: 'short', label: 'Short (≤10)' },
  { key: 'medium', label: '11–20 ov' },
  { key: 'long', label: '20+ ov' },
];

export default function LiveMatchesScreen() {
  const [shared,setShared]=useState(false);
  const { session, loading } = useCloud();
  const { can, state: accountState } = useCapabilities();

  if (loading) {
    return (
      <Screen>
        <Back title="Live matches" />
        <View style={{ paddingVertical: 48, alignItems: 'center' }}>
          <ActivityIndicator size="large" />
        </View>
      </Screen>
    );
  }

  if (!can('watch_live') || !session) {
    return (
      <Screen>
        <Back title="Live matches" />
        <Card style={{ gap: 10 }}>
          <Heading>{accountState === 'AUTHENTICATED_OFFLINE' ? 'You are offline' : 'Sign in to watch live'}</Heading>
          <Body muted>
            {accountState === 'AUTHENTICATED_OFFLINE'
              ? 'Reconnect to browse public live matches and tournament scorecards.'
              : 'Live match discovery is available for Google-authenticated users. You can continue scoring locally anytime.'}
          </Body>
          {accountState !== 'AUTHENTICATED_OFFLINE' && (
            <Action label="Sign in from Profile" icon="person-circle-outline" onPress={() => router.push('/(tabs)/profile')} />
          )}
        </Card>
      </Screen>
    );
  }

  if(shared)return <SharedLive key={session.user.id} onBack={()=>setShared(false)}/>;
  return <LiveMatchesFeed onShared={()=>setShared(true)} key={session.user.id} token={session.access_token} />;
}

function LiveMatchesFeed({ token,onShared }: { token: string;onShared:()=>void }) {
  const params = useLocalSearchParams<{ tournamentId?: string; name?: string }>();
  const { palette, isDark } = useTheme();
  const pull = usePull();

  const [query, setQuery] = useState('');
  const [format, setFormat] = useState<FormatFilter>('all');
  const [tournamentId, setTournamentId] = useState<string>(params.tournamentId ?? '');
  const [showFilters, setShowFilters] = useState(false);
  const activeFilterCount = (format !== 'all' ? 1 : 0) + (tournamentId ? 1 : 0);
  const [items, setItems] = useState<LiveMatchCard[]>([]);
  const [tournaments, setTournaments] = useState<{ id: string; name: string }[]>([]);
  const [recent, setRecent] = useState<RecentlyWatchedItem[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const lock = useRef(false);
  const gen = useRef(0);

  const load = useCallback(
    async (offset = 0) => {
      if (lock.current && offset > 0) return;
      const seq = ++gen.current;
      lock.current = true;
      if (offset === 0) setLoading(true);
      try {
        const qs = new URLSearchParams();
        qs.set('offset', String(offset));
        qs.set('limit', '20');
        if (query.trim()) qs.set('q', query.trim());
        if (tournamentId) qs.set('tournamentId', tournamentId);
        if (format !== 'all') qs.set('format', format);

        const page = await api<LiveMatchesPage>('/live-matches?' + qs.toString(), { token });
        if (seq !== gen.current) return;
        setItems((prev) =>
          offset === 0
            ? page.matches
            : [...prev, ...page.matches.filter((m) => !prev.some((p) => p.matchId === m.matchId))]
        );
        setTournaments(page.tournaments);
        setHasMore(page.hasMore);
        setError('');
      } catch (e) {
        if (seq === gen.current) {
          if (e instanceof ApiHttpError && e.status === 404) {
            setError('Something went wrong. Live matches are not available on this server yet.');
          } else {
            setError(e instanceof Error ? e.message : 'Unable to load live matches.');
          }
        }
      } finally {
        if (seq === gen.current) setLoading(false);
        lock.current = false;
      }
    },
    [token, query, tournamentId, format]
  );

  useOnPull(() => load(0));

  useFocusEffect(
    useCallback(() => {
      let alive = true;
      void loadRecentlyWatched().then((list) => {
        if (alive) setRecent(list);
      });
      void load(0);
      const timer = setInterval(() => void load(0), 15000);
      return () => {
        alive = false;
        gen.current++;
        clearInterval(timer);
      };
    }, [load])
  );

  useEffect(() => {
    const t = setTimeout(() => void load(0), 220);
    return () => clearTimeout(t);
  }, [query, tournamentId, format, load]);

  const openMatch = (item: LiveMatchCard) => {
    router.push({
      pathname: '/live-match',
      params: { tournamentId: item.tournamentId, fixtureKey: item.fixtureKey },
    });
  };

  const openRecent = (item: RecentlyWatchedItem) => {
    if (item.source === 'tournament' && item.tournamentId && item.fixtureKey) {
      router.push({
        pathname: '/live-match',
        params: { tournamentId: item.tournamentId, fixtureKey: item.fixtureKey },
      });
    } else {
      router.push({ pathname: '/viewer/[id]', params: { id: item.matchId } });
    }
  };

  return (
    <Screen scroll={false}>
      <Back title={params.name ? params.name : 'Live matches'} />
      <FlatList
        {...pull}
        data={items}
        keyExtractor={(m) => `${m.tournamentId}:${m.fixtureKey}`}
        contentContainerStyle={{ gap: 11, paddingBottom: 32 }}
        ListHeaderComponent={
          <View style={{ gap: 10, paddingBottom: 4 }}>
             {!params.tournamentId&&<View style={{flexDirection:'row',gap:8}}>
              <Chip label="Tournaments" selected onPress={()=>void load(0)}/>
              <Chip label="Shared" selected={false} onPress={onShared}/>
            </View>}
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <View
                style={{
                  flex: 1,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 8,
                  backgroundColor: palette.fieldBg,
                  borderColor: palette.fieldBorder,
                  borderWidth: 1,
                  borderRadius: 16,
                  paddingHorizontal: 14,
                  minHeight: 46,
                }}
              >
                <Ionicons name="search" size={18} color={palette.sub} />
                <TextInput
                  value={query}
                  onChangeText={setQuery}
                  placeholder="Search team, match, or tournament…"
                  placeholderTextColor={palette.placeholder}
                  style={{ flex: 1, color: palette.ink, fontSize: 14.5, paddingVertical: 8 }}
                />
                {query.length > 0 && (
                  <Pressable onPress={() => setQuery('')} hitSlop={8}>
                    <Ionicons name="close-circle" size={18} color={palette.sub} />
                  </Pressable>
                )}
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={showFilters ? 'Hide filters' : 'Show filters'}
                accessibilityState={{ expanded: showFilters }}
                onPress={() => setShowFilters((v) => !v)}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 5,
                  minHeight: 46,
                  paddingHorizontal: 13,
                  borderRadius: 16,
                  borderWidth: 1,
                  borderColor: showFilters || activeFilterCount > 0 ? palette.accent : palette.fieldBorder,
                  backgroundColor: showFilters || activeFilterCount > 0 ? palette.accentSoft : palette.card,
                  opacity: pressed ? 0.8 : 1,
                })}
              >
                <Ionicons name="options-outline" size={18} color={showFilters || activeFilterCount > 0 ? palette.accent : palette.ink} />
                <Text style={{ fontSize: 13, fontWeight: '700', color: showFilters || activeFilterCount > 0 ? palette.accent : palette.ink }}>
                  Filter{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
                </Text>
              </Pressable>
            </View>

            {showFilters && (
              <Card style={{ gap: 10, padding: 12 }}>
                <View style={s.between}>
                  <Text style={{ fontSize: 12, fontWeight: '800', color: palette.sub, letterSpacing: 0.4 }}>FILTERS</Text>
                  {activeFilterCount > 0 && (
                    <Pressable onPress={() => { setFormat('all'); setTournamentId(''); }}>
                      <Text style={{ fontSize: 12, fontWeight: '700', color: palette.accent }}>Clear all</Text>
                    </Pressable>
                  )}
                </View>
                <View style={{ gap: 6 }}>
                  <Text style={{ fontSize: 11.5, fontWeight: '700', color: palette.sub }}>Match format</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                    {FORMAT_CHIPS.map((c) => (
                      <Chip key={c.key} label={c.label} selected={format === c.key} onPress={() => setFormat(c.key)} />
                    ))}
                  </ScrollView>
                </View>
                {tournaments.length > 0 && (
                  <View style={{ gap: 6 }}>
                    <Text style={{ fontSize: 11.5, fontWeight: '700', color: palette.sub }}>Tournament</Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                      <Chip label="All tournaments" selected={!tournamentId} onPress={() => setTournamentId('')} />
                      {tournaments.map((t) => (
                        <Chip
                          key={t.id}
                          label={t.name}
                          selected={tournamentId === t.id}
                          onPress={() => setTournamentId(tournamentId === t.id ? '' : t.id)}
                        />
                      ))}
                    </ScrollView>
                  </View>
                )}
              </Card>
            )}

            {/* Recently Watched */}
            {recent.length > 0 && !query.trim() && !tournamentId && (
              <View style={{ gap: 6 }}>
                <Heading>Recently watched</Heading>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                  {recent.map((r) => (
                    <Pressable
                      key={r.key}
                      onPress={() => openRecent(r)}
                      style={({ pressed }) => ({
                        width: 190,
                        backgroundColor: palette.card,
                        borderColor: palette.cardBorder,
                        borderWidth: 1,
                        borderRadius: 18,
                        padding: 12,
                        gap: 3,
                        opacity: pressed ? 0.8 : 1,
                      })}
                    >
                      <Text style={{ fontSize: 13, fontWeight: '800', color: palette.ink }} numberOfLines={1}>
                        {r.title}
                      </Text>
                      <Text style={{ fontSize: 11.5, color: palette.sub }} numberOfLines={1}>
                        {r.subtitle}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            )}

            {!!error && (
              <ErrorBanner
                title="Could not load live matches"
                message={error}
                onRetry={() => void load(0)}
                retryLabel="Retry"
              />
            )}
          </View>
        }
        ListEmptyComponent={
          loading ? (
            <View style={{ paddingVertical: 48, alignItems: 'center' }}>
              <ActivityIndicator size="large" color={palette.accent} />
            </View>
          ) : error ? undefined : (
            <Empty
              title="No live matches right now"
              detail={
                query.trim() || tournamentId || format !== 'all'
                  ? 'Try adjusting your search or filters.'
                  : 'Public live tournament matches appear here as soon as scoring begins.'
              }
            />
          )
        }
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Watch ${item.teams[0].name} vs ${item.teams[1].name}`}
            onPress={() => openMatch(item)}
            style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}
          >
            <Card style={{ gap: 11, padding: 14, borderColor: palette.accent }}>
              <View style={s.between}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 5,
                      backgroundColor: isDark ? '#431F2C' : '#FBE4EC',
                      paddingHorizontal: 8,
                      paddingVertical: 3,
                      borderRadius: 10,
                    }}
                  >
                    <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: isDark ? '#F694B0' : '#B82851' }} />
                    <Text style={{ fontSize: 10, fontWeight: '800', color: isDark ? '#F694B0' : '#B82851', letterSpacing: 0.4 }}>
                      {item.phase === 'innings-break' ? 'BREAK' : 'LIVE'}
                    </Text>
                  </View>
                  <Text style={{ flex: 1, fontSize: 11.5, fontWeight: '700', color: palette.accent }} numberOfLines={1}>
                    {item.tournamentName} · {item.round}
                  </Text>
                </View>
                <Text style={{ fontSize: 11, color: palette.sub, fontWeight: '600' }}>
                  {formatRelativeUpdate(item.updatedAt)}
                </Text>
              </View>

              <View style={{ gap: 8 }}>
                {item.teams.map((t, idx) => (
                  <View key={idx} style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
                    <Badge team={{ id: `${item.matchId}-${idx}`, name: t.name, players: [] }} size={30} />
                    <Text style={{ flex: 1, fontSize: 14.5, fontWeight: '800', color: palette.ink }} numberOfLines={1}>
                      {t.name}
                    </Text>
                    <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4 }}>
                      <Text
                        style={{
                          fontSize: 16,
                          fontWeight: '800',
                          color: t.score ? palette.ink : palette.sub,
                          fontVariant: ['tabular-nums'],
                        }}
                      >
                        {t.score || '—'}
                      </Text>
                      {!!t.score && (
                        <Text style={{ fontSize: 11.5, fontWeight: '600', color: palette.sub, fontVariant: ['tabular-nums'] }}>
                          ({t.overs})
                        </Text>
                      )}
                    </View>
                  </View>
                ))}
              </View>

              <View
                style={{
                  borderTopWidth: 1,
                  borderTopColor: palette.divider,
                  paddingTop: 9,
                  ...s.between,
                }}
              >
                <Text style={{ flex: 1, fontSize: 11.5, fontWeight: '600', color: palette.sub }} numberOfLines={1}>
                  {item.ground || 'Local ground'} · {item.overs} ov
                </Text>
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 3,
                    paddingHorizontal: 10,
                    paddingVertical: 5,
                    borderRadius: 11,
                    backgroundColor: palette.accentSoft,
                  }}
                >
                  <Text style={{ fontSize: 11.5, fontWeight: '800', color: palette.accent }}>Watch live</Text>
                  <Ionicons name="chevron-forward" size={13} color={palette.accent} />
                </View>
              </View>
            </Card>
          </Pressable>
        )}
        ListFooterComponent={
          hasMore ? (
            <Action
              label={loading ? 'Loading…' : 'Load more'}
              secondary
              disabled={loading}
              onPress={() => void load(items.length)}
            />
          ) : undefined
        }
      />
    </Screen>
  );
}
