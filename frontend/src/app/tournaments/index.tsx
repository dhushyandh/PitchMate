import {canOrganizeLocal,draftFor} from '../../lib/tournament-access';
import { usePull } from '../../components/Refresh';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, Text, TextInput, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Panel } from '../../components/Highlights';
import { TournamentAction, TournamentTabs } from '../../components/TournamentLayout';
import { StatusBadge } from '../../components/TournamentV2Cards';
import { formatLabel, tournamentView } from '../../../../shared/tournament/index';
import { deriveTournamentStatus, getNextActionHint } from '../../../../shared/tournament/lifecycle';
import { useCapabilities } from '../../lib/capabilities';
import { useData } from '../../lib/data';
import { Back, Badge, Body, Card, Empty, Heading, Loading, Screen, s } from '../../components/ui';
import { useTheme } from '../../lib/theme';

export default function Tournaments() {
  const pull = usePull();
  const { palette } = useTheme();
  const { data, ready, error, actor } = useData();
  const draft = draftFor(data, actor);
  const { can } = useCapabilities();
  const canOnline = can('tournament_discovery');
  const [filter, setFilter] = useState<'Active' | 'Completed' | 'Archived'>('Active');
  const [query, setQuery] = useState('');
  const [showSearch, setShowSearch] = useState(false);

  const items = useMemo(
    () =>
      data.tournaments.map((t) => {
        const view = tournamentView(t, data.matches, false);
        const status = deriveTournamentStatus(t, view);
        const hint = getNextActionHint(status, {
          teamCount: t.teams.length,
          completed: view.completed,
          total: view.total,
          unscheduledCount: view.fixtures.filter((f) => f.status !== 'bye' && !f.edit.date).length,
          needsTieBreak: view.fixtures.some((f) => f.status === 'tie-break'),
        });
        return { t, view, status, hint };
      }),
    [data.tournaments, data.matches]
  );

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter(({ t, status }) => {
      const bucketOk =
        filter === 'Archived'
          ? status === 'ARCHIVED'
          : filter === 'Completed'
            ? status === 'COMPLETED' || status === 'CANCELLED'
            : !['ARCHIVED', 'COMPLETED', 'CANCELLED'].includes(status);
      if (!bucketOk) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.ground.toLowerCase().includes(q) ||
        formatLabel(t.format).toLowerCase().includes(q)
      );
    });
  }, [items, filter, query]);

  const activeCount = items.filter((x) => !['ARCHIVED', 'COMPLETED', 'CANCELLED'].includes(x.status)).length;
  const completedCount = items.filter((x) => x.status === 'COMPLETED').length;

  if (error) {
    return (
      <Screen>
        <Back title="Tournaments" />
        <Body>{error}</Body>
      </Screen>
    );
  }
  if (!ready || actor === undefined) return <Loading />;

  return (
    <Screen scroll={false}>
      <Back
        title="Tournaments"
        right={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={showSearch ? 'Hide search' : 'Search tournaments'}
            onPress={() => {
              setShowSearch((v) => !v);
              if (showSearch) setQuery('');
            }}
            style={[s.circle, { backgroundColor: palette.circleBg }]}
          >
            <Ionicons name={showSearch ? 'close' : 'search'} size={20} color={palette.ink} />
          </Pressable>
        }
      />
      <FlatList
        {...pull}
        data={visible}
        keyExtractor={(x) => x.t.id}
        contentContainerStyle={{ gap: 12, paddingBottom: 34 }}
        initialNumToRender={6}
        windowSize={5}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <View style={{ gap: 12 }}>
            {showSearch && (
              <View
                style={{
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
                  placeholder="Search by name, venue, or format…"
                  placeholderTextColor={palette.placeholder}
                  autoFocus
                  style={{ flex: 1, color: palette.ink, fontSize: 14.5, paddingVertical: 8 }}
                />
                {query.length > 0 && (
                  <Pressable onPress={() => setQuery('')} hitSlop={8}>
                    <Ionicons name="close-circle" size={18} color={palette.sub} />
                  </Pressable>
                )}
              </View>
            )}
            <Panel>
              <View style={s.row}>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={{ fontFamily: 'PlusJakartaSans_800ExtraBold', color: 'white', fontSize: 22 }}>
                    On this device
                  </Text>
                  <Text style={{ fontSize: 13, color: '#ECDFFF' }}>
                    {activeCount} active · {completedCount} completed
                  </Text>
                </View>
                <Ionicons name="trophy" color="#EDD6FF" size={34} />
              </View>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push('/tournaments/create')}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  justifyContent: 'center',
                  alignItems: 'center',
                  gap: 8,
                  backgroundColor: '#EBD9FF',
                  borderRadius: 18,
                  minHeight: 48,
                  opacity: pressed ? 0.85 : 1,
                })}
              >
                <Ionicons name="add" size={21} color="#402262" />
                <Text style={{ color: '#402262', fontWeight: '800', fontSize: 14.5 }}>
                  {draft?'Resume draft · '+(draft.name||'New tournament'):'Create tournament'}
                </Text>
              </Pressable>
            </Panel>
            {canOnline && (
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
            )}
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
              query.trim()
                ? 'No matching tournaments'
                : filter === 'Active'
                  ? 'No active tournaments'
                  : filter === 'Archived'
                    ? 'No archived tournaments'
                    : 'No completed tournaments'
            }
            detail={
              query.trim()
                ? 'Try a different tournament name, venue, or format.'
                : filter === 'Active'
                  ? 'Create a local league, college cup, or open registration event.'
                  : 'Events will appear here when they are ' + (filter === 'Archived' ? 'archived.' : 'completed.')
            }
          />
        }
        renderItem={({ item: { t, view, status, hint } }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={'Open ' + t.name}
            onPress={() => router.push({ pathname: '/tournaments/[id]', params: { id: t.id } })}
          >
            <Card style={{ gap: 11 }}>
              <View style={s.between}>
                <View style={{ flex: 1, gap: 4 }}>
                  <Heading>{t.name}</Heading>
                  <Body muted>
                    {formatLabel(t.format)} · {t.teams.length} squads · {t.overs} ov
                    {t.ground ? ` · ${t.ground}` : ''}
                  </Body>
                </View>
                <StatusBadge status={status} />
              </View>

              <View style={{ flexDirection: 'row', gap: 7, alignItems: 'center' }}>
                {t.teams.slice(0, 5).map((team) => (
                  <Badge key={team.id} team={team} size={34} />
                ))}
                {t.teams.length > 5 && <Body muted>+{t.teams.length - 5}</Body>}
                <View style={{ flex: 1 }} />
                <Text style={{ fontSize: 12, fontWeight: '800', color: palette.accent }}>
                  {canOrganizeLocal(data, t.id, actor) ? hint.actionLabel : 'View tournament'}
                </Text>
                <Ionicons name="chevron-forward" color={palette.accent} size={17} />
              </View>

              <View style={{ height: 6, backgroundColor: palette.chipBg, borderRadius: 8, overflow: 'hidden' }}>
                <View
                  style={{
                    height: 6,
                    width: `${Math.round((view.completed / Math.max(1, view.total)) * 100)}%`,
                    backgroundColor: status === 'COMPLETED' ? palette.green : palette.accent,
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
                    🏆 {view.champion.name}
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
