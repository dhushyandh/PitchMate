import { useCallback, useMemo, useRef, useState } from 'react';
import { FlatList, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { derive } from '../../../../shared/scoring-engine/index';
import type { MatchFilter } from '../../../../shared/cricket/shared-match';
import { IllustratedEmpty } from '../../components/CricketArt';
import { CompactScoreCard } from '../../components/HomeCards';
import { RecentRow } from '../../components/Highlights';
import { usePull } from '../../components/Refresh';
import { SharedList } from '../../components/SharedList';
import { Action, Body, Chip, Heading, IconButton, Loading, Screen, Title, s } from '../../components/ui';
import { useCapabilities } from '../../lib/capabilities';
import { useData } from '../../lib/data';
import { recentMatches } from '../../lib/recent';

export default function Matches() {
  const pull = usePull();
  const { can } = useCapabilities();
  const { source } = useLocalSearchParams<{ source?: string }>();
  const canShared = can('shared_matches');
  const shared = canShared && source === 'shared';

  const { data, ready, error } = useData();
  const [filter, setFilter] = useState<MatchFilter>('All');
  const { bottom } = useSafeAreaInsets();
  const listRef = useRef<FlatList<{ match: typeof data.matches[number]; state: ReturnType<typeof derive> }>>(null);

  useFocusEffect(
    useCallback(() => {
      listRef.current?.scrollToOffset({ offset: 0, animated: false });
    }, [])
  );

  const allLocal = useMemo(
    () => recentMatches(data.matches).map((match) => ({ match, state: derive(match) })),
    [data.matches]
  );

  const resumeLocal = useMemo(
    () => allLocal.find((m) => m.state.phase !== 'completed') ?? null,
    [allLocal]
  );

  const visible = useMemo(
    () =>
      allLocal.filter(
        ({ state }) =>
          filter === 'All' || (filter === 'Completed' ? state.phase === 'completed' : state.phase !== 'completed')
      ),
    [allLocal, filter]
  );

  if (error) {
    return (
      <Screen>
        <Body>{error}</Body>
      </Screen>
    );
  }
  if (!ready) return <Loading />;

  return (
    <Screen scroll={false}>
      <FlatList
        ref={listRef}
        {...pull}
        data={shared ? [] : visible}
        keyExtractor={(item) => item.match.config.id}
        initialNumToRender={6}
        maxToRenderPerBatch={8}
        windowSize={5}
        removeClippedSubviews
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ gap: 12, paddingBottom: 112 + bottom }}
        ListHeaderComponent={
          <View style={{ gap: 12 }}>
            <View style={s.between}>
              <Title>Matches</Title>
              <IconButton label="Create match" icon="add" onPress={() => router.push('/create-match')} />
            </View>

            {/* Primary actions adapted cleanly to account capabilities */}
            {canShared ? (
              <View style={{ gap: 8 }}>
                <View style={s.row}>
                  <View style={{ flex: 1 }}>
                    <Action label="Create match" icon="add" onPress={() => router.push('/create-match')} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Action label="Join match" icon="qr-code-outline" secondary onPress={() => router.push('/join')} />
                  </View>
                </View>
                <Action
                  label="Watch live matches"
                  icon="radio-outline"
                  secondary
                  onPress={() => router.push('/live-matches')}
                />
              </View>
            ) : (
              <Action label="Create local match" icon="add" onPress={() => router.push('/create-match')} />
            )}

            {/* Quick resume card when user has an unfinished local match */}
            {!shared && resumeLocal && filter === 'All' && (
              <View style={{ gap: 7 }}>
                <Heading>Resume unfinished</Heading>
                <CompactScoreCard match={resumeLocal.match} state={resumeLocal.state} />
              </View>
            )}

            {/* Local / Shared source toggle shown only when signed in & online */}
            {canShared && (
              <View style={s.row}>
                <Chip label="On device" selected={!shared} onPress={() => router.setParams({ source: 'local' })} />
                <Chip label="Shared" selected={shared} onPress={() => router.setParams({ source: 'shared' })} />
              </View>
            )}

            <View style={[s.row, { gap: 6, flexWrap: 'wrap' }]}>
              {(['All', 'Live', 'Completed'] as const).map((f) => (
                <Chip key={f} label={f} selected={filter === f} onPress={() => setFilter(f)} />
              ))}
            </View>

            {shared ? (
              <SharedList filter={filter} />
            ) : (
              <Heading>
                {filter === 'Completed' ? 'Completed matches' : filter === 'Live' ? 'Live matches' : 'Recent local matches'} ({visible.length})
              </Heading>
            )}
          </View>
        }
        renderItem={({ item }) => <RecentRow match={item.match} state={item.state} />}
        ListEmptyComponent={
          shared ? undefined : (
            <IllustratedEmpty
              kind="bag"
              title={filter === 'Completed' ? 'No results yet' : filter === 'Live' ? 'No live matches' : 'No matches yet'}
              detail="Your scorecards will appear here."
            />
          )
        }
      />
    </Screen>
  );
}
