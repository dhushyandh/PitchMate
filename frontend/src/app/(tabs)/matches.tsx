import { useCallback, useContext, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useTheme } from '../../lib/theme';
import { derive } from '../../../../shared/scoring-engine/index';
import type { MatchFilter } from '../../../../shared/cricket/shared-match';
import { IllustratedEmpty } from '../../components/CricketArt';
import { CompactScoreCard } from '../../components/HomeCards';
import { RecentRow } from '../../components/Highlights';
import { usePull } from '../../components/Refresh';
import { SharedList } from '../../components/SharedList';
import { Action, Body, Chip, Heading, IconButton, Loading, Screen, TabClearance, Title, s } from '../../components/ui';
import { useCapabilities } from '../../lib/capabilities';
import { useData } from '../../lib/data';
import { recentMatches } from '../../lib/recent';

export default function Matches() {
  const pull = usePull();
  const { can } = useCapabilities();
  const { source } = useLocalSearchParams<{ source?: string }>();
  const canShared = can('shared_matches');
  const shared = canShared && source === 'shared';

  const { palette } = useTheme();
  const { data, ready, error } = useData();
  const [filter, setFilter] = useState<MatchFilter>('All');
  const [showFilters, setShowFilters] = useState(false);
  const clearance = useContext(TabClearance);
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
        contentContainerStyle={{ gap: 12, paddingBottom: clearance + 20 }}
        ListHeaderComponent={
          <View style={{ gap: 12 }}>
            <View style={s.between}>
              <Title>Matches</Title>
              <IconButton label="Create match" icon="add" onPress={() => router.push('/create-match')} />
            </View>

            {/* Primary actions — Create lives in top-right + button (no duplicate) */}
            {canShared ? (
              <View style={s.row}>
                <View style={{ flex: 1 }}>
                  <Action label="Join match" icon="qr-code-outline" secondary onPress={() => router.push('/join')} />
                </View>
                <View style={{ flex: 1 }}>
                  <Action label="Watch live" icon="radio-outline" secondary onPress={() => router.push('/live-matches')} />
                </View>
              </View>
            ) : null}

            {/* Quick resume card when user has an unfinished local match */}
            {!shared && resumeLocal && filter === 'All' && (
              <View style={{ gap: 7 }}>
                <Heading>Resume unfinished</Heading>
                <CompactScoreCard match={resumeLocal.match} state={resumeLocal.state} />
              </View>
            )}

            {/* Source toggle + collapsible Filter trigger on one clean row */}
            <View style={s.between}>
              {canShared ? (
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <Chip label="On device" selected={!shared} onPress={() => router.setParams({ source: 'local' })} />
                  <Chip label="Shared" selected={shared} onPress={() => router.setParams({ source: 'shared' })} />
                </View>
              ) : (
                <View />
              )}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={showFilters ? 'Hide filters' : 'Show filters'}
                accessibilityState={{ expanded: showFilters }}
                onPress={() => setShowFilters((v) => !v)}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 5,
                  minHeight: 34,
                  paddingHorizontal: 12,
                  borderRadius: 17,
                  borderWidth: 1,
                  borderColor: showFilters || filter !== 'All' ? palette.accent : palette.cardBorder,
                  backgroundColor: showFilters || filter !== 'All' ? palette.accentSoft : palette.card,
                  opacity: pressed ? 0.78 : 1,
                })}
              >
                <Ionicons name="options-outline" size={15} color={showFilters || filter !== 'All' ? palette.accent : palette.ink} />
                <Text style={{ fontSize: 12.5, fontWeight: '700', color: showFilters || filter !== 'All' ? palette.accent : palette.ink }}>
                  {filter !== 'All' ? filter : 'Filter'}
                </Text>
              </Pressable>
            </View>

            {showFilters && (
              <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                {(['All', 'Live', 'Completed'] as const).map((f) => (
                  <Chip key={f} label={f} selected={filter === f} onPress={() => { setFilter(f); setShowFilters(false); }} />
                ))}
              </View>
            )}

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
