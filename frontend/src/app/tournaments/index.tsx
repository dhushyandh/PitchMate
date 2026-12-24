import { usePull } from '../../components/Refresh';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Panel } from '../../components/Highlights';
import { TournamentAction, TournamentTabs } from '../../components/TournamentLayout';
import { formatLabel, tournamentView } from '../../../../shared/tournament/index';
import { useData } from '../../lib/data';
import { Back, Badge, Body, Card, Empty, Heading, Loading, Screen, s } from '../../components/ui';
import { useTheme } from '../../lib/theme';

export default function Tournaments() {
  const pull = usePull();
  const { palette, isDark } = useTheme();
  const { data, ready, error } = useData();
  const [filter, setFilter] = useState<'Active' | 'Completed' | 'Archived'>('Active');
  const items = useMemo(
    () => data.tournaments.map((t) => ({ t, view: tournamentView(t, data.matches, false) })),
    [data.tournaments, data.matches]
  );
  const visible = items.filter(({ t, view }) =>
    filter === 'Archived' ? !!t.archived : !t.archived && (filter === 'Completed' ? view.finished : !view.finished)
  );
  if (error)
    return (
      <Screen>
        <Back title="Tournaments" />
        <Body>{error}</Body>
      </Screen>
    );
  if (!ready) return <Loading />;
  return (
    <Screen scroll={false}>
      <Back title="Tournaments" />
      <FlatList
        {...pull}
        data={visible}
        keyExtractor={(x) => x.t.id}
        contentContainerStyle={{ gap: 12, paddingBottom: 30 }}
        initialNumToRender={6}
        windowSize={5}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <View style={{ gap: 12 }}>
            <Panel>
              <View style={s.row}>
                <View style={{ flex: 1, gap: 5 }}>
                  <Text style={{ fontFamily: 'PlusJakartaSans_800ExtraBold', color: 'white', fontSize: 21 }}>
                    My tournaments
                  </Text>
                  <Text style={{ fontSize: 13, color: '#ECDFFF' }}>
                    {items.filter((x) => !x.t.archived && !x.view.finished).length} active ·{' '}
                    {items.filter((x) => !x.t.archived && x.view.finished).length} completed
                  </Text>
                </View>
                <Ionicons name="trophy" color="#EDD6FF" size={33} />
              </View>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push('/tournaments/create')}
                style={{
                  flexDirection: 'row',
                  justifyContent: 'center',
                  alignItems: 'center',
                  gap: 8,
                  backgroundColor: '#EBD9FF',
                  borderRadius: 18,
                  minHeight: 46,
                }}
              >
                <Ionicons name="add" size={21} color="#402262" />
                <Text style={{ color: '#402262', fontWeight: '700' }}>Create tournament</Text>
              </Pressable>
            </Panel>
            <View style={s.row}>
              <TournamentAction
                icon="compass-outline"
                label="Discover"
                onPress={() => router.push('/tournaments/discover')}
              />
              <TournamentAction
                icon="radio-outline"
                label="Live events"
                onPress={() => router.push('/tournaments/live')}
              />
            </View>
            <TournamentTabs
              items={['Active', 'Completed', 'Archived'] as const}
              selected={filter}
              select={setFilter}
            />
          </View>
        }
        ListEmptyComponent={
          <Empty
            title={
              filter === 'Active'
                ? 'No active tournaments'
                : filter === 'Archived'
                  ? 'No archived tournaments'
                  : 'No completed tournaments'
            }
            detail={
              filter === 'Active'
                ? 'Create an event to organize fixtures and track your teams.'
                : 'Events will appear here when they are ' + (filter === 'Archived' ? 'archived.' : 'completed.')
            }
          />
        }
        renderItem={({ item: { t, view } }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={'Open ' + t.name}
            onPress={() => router.push({ pathname: '/tournaments/[id]', params: { id: t.id } })}
          >
            <Card style={{ gap: 12 }}>
              <View style={s.between}>
                <View style={{ flex: 1, gap: 5 }}>
                  <Heading>{t.name}</Heading>
                  <Body muted>
                    {formatLabel(t.format)} · {t.teams.length} squads · {t.overs} overs
                  </Body>
                </View>
                <View
                  style={{
                    paddingHorizontal: 9,
                    paddingVertical: 5,
                    borderRadius: 12,
                    backgroundColor: view.finished ? (isDark ? '#173B2A' : '#D8EBE0') : palette.accentSoft,
                  }}
                >
                  <Text
                    style={{
                      fontSize: 11,
                      fontWeight: '800',
                      color: view.finished ? palette.green : palette.accent,
                    }}
                  >
                    {t.archived ? 'Archived' : view.finished ? 'Completed' : 'Active'}
                  </Text>
                </View>
              </View>
              <View style={{ flexDirection: 'row', gap: 7, alignItems: 'center' }}>
                {t.teams.slice(0, 5).map((team) => (
                  <Badge key={team.id} team={team} size={34} />
                ))}
                {t.teams.length > 5 && <Body muted>+{t.teams.length - 5}</Body>}
                <View style={{ flex: 1 }} />
                <Ionicons name="chevron-forward" color={palette.sub} size={20} />
              </View>
              <View style={{ height: 6, backgroundColor: palette.chipBg, borderRadius: 8, overflow: 'hidden' }}>
                <View
                  style={{
                    height: 6,
                    width: ((view.completed / Math.max(1, view.total)) * 100 + '%') as `${number}%`,
                    backgroundColor: palette.accent,
                    borderRadius: 8,
                  }}
                />
              </View>
              <View style={s.between}>
                <Body muted>
                  {view.completed}/{view.total} matches resolved
                </Body>
                {view.champion && (
                  <Text style={{ fontSize: 12, fontWeight: '800', color: palette.green }}>
                    {view.champion.name}
                  </Text>
                )}
              </View>
            </Card>
          </Pressable>
        )}
      />
    </Screen>
  );
}
