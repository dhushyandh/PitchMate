import {Bracket,CompetitionInsights} from '../../components/CompetitionInsights';
import { usePull } from '../../components/Refresh';
import { useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, ScrollView, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import {
  FixtureFilters,
  TournamentAction,
  TournamentBanner,
  TournamentTabs,
} from '../../components/TournamentLayout';
import { NextActionCard } from '../../components/TournamentV2Cards';
import { deriveTournamentStatus, getNextActionHint } from '../../../../shared/tournament/lifecycle';
import {
  groupStandings,
  slotLabel,
  tournamentView,
  type FixtureView,
  type Tournament,
  type TournamentView,
} from '../../../../shared/tournament/index';
import { oversText, type Team } from '../../../../shared/scoring-engine/index';
import { useData } from '../../lib/data';
import {
  Action,
  Back,
  Badge,
  Body,
  Card,
  Chip,
  Empty,
  Field,
  Heading,
  IconButton,
  Loading,
  Screen,
  s,
} from '../../components/ui';
import { useTheme } from '../../lib/theme';
import { Standings, LeaderCard } from '../../components/TournamentStats';
import { PlayoffPath } from '../../components/PlayoffPath';
import { useCloud, api } from '../../lib/cloud';
import { useShareStudio } from '../../lib/share-studio';
import type { LiveTournamentDetail } from '../../../../shared/live-tournament/types';
import { useFeedback } from '../../components/Feedback';
type Tab = 'Fixtures' | 'Table' | 'Leaders' | 'Squads';
const statusText: Record<FixtureView['status'], string> = {
  waiting: 'Waiting',
  ready: 'Upcoming',
  live: 'Live',
  completed: 'Completed',
  'no-result': 'No result',
  bye: 'Bye',
  'tie-break': 'Tie-break needed',
  review: 'Review',
};
const roundName = (f: FixtureView) => f.roundLabel;
function fixtureName(f: FixtureView, n: 0 | 1) {
  if (f.teams[n]) return f.teams[n]!.name;
  const slot = n === 0 ? f.a : f.b;
  return slotLabel(slot);
}
function FixtureCard({ t, f }: { t: Tournament; f: FixtureView }) {
  const { palette, isDark } = useTheme();
  const meta = { color: palette.sub, fontSize: 12, fontWeight: '600' as const };
  const active = f.status === 'live',
    done = f.status === 'completed';
  const color = active
    ? palette.green
    : f.status === 'review' || f.status === 'tie-break'
      ? palette.pink
      : palette.accent;
  const open = () => router.push({ pathname: '/tournaments/fixture', params: { id: t.id, fixture: f.key } });
  const canOpen = !!f.match && ['ready', 'live', 'completed'].includes(f.status);
  return (
    <Card style={{ gap: 11, padding: 16 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
        <View
          style={{
            backgroundColor: active ? (isDark ? '#173B2A' : '#DDEFE5') : palette.accentSoft,
            paddingHorizontal: 9,
            paddingVertical: 5,
            borderRadius: 12,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 5,
          }}
        >
          {active && <View style={{ width: 6, height: 6, borderRadius: 4, backgroundColor: palette.green }} />}
          <Text style={{ fontSize: 11, fontWeight: '800', color }}>{statusText[f.status]}</Text>
        </View>
        <Text style={[meta, { flex: 1, textAlign: 'right' }]}>
          {f.edit.date ? f.edit.date + (f.edit.time ? ' · ' + f.edit.time : '') : 'Schedule pending'}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={'Manage fixture ' + fixtureName(f, 0) + ' vs ' + fixtureName(f, 1)}
          onPress={open}
          style={{ width: 38, minHeight: 40, alignItems: 'center', justifyContent: 'center' }}
        >
          <Ionicons name="ellipsis-horizontal" color={palette.sub} size={21} />
        </Pressable>
      </View>
      {([0, 1] as const).map((n) => {
        const team = f.teams[n],
          inn = f.score?.innings.find((i) => i.batting === n);
        return (
          <View key={n} style={s.row}>
            {team ? (
              <Badge team={team} size={36} />
            ) : (
              <View
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 20,
                  backgroundColor: palette.accentSoft,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name="people-outline" size={19} color={palette.sub} />
              </View>
            )}
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ fontFamily: 'PlusJakartaSans_600SemiBold', color: palette.ink, fontSize: 15 }}>
                {fixtureName(f, n)}
              </Text>
              {team && f.winnerId === team.id && (
                <Text style={{ fontSize: 11, fontWeight: '800', color: palette.green }}>
                  {f.status === 'bye' ? 'Advances' : 'Winner'}
                </Text>
              )}
            </View>
            {inn && (
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={{ fontSize: 21, fontFamily: 'PlusJakartaSans_800ExtraBold', color: palette.ink }}>
                  {inn.runs}/{inn.wickets}
                </Text>
                <Text style={meta}>{oversText(inn.balls)} ov</Text>
              </View>
            )}
          </View>
        );
      })}
      {f.reason && <Body muted>{f.reason}</Body>}
      {done && f.score?.result && (
        <Text style={{ fontSize: 12, color: palette.green, fontWeight: '700' }}>
          {f.score.result.replace(
            /(\d+) (run|wicket)\(s\)/g,
            (_, count, unit) => count + ' ' + unit + (count === '1' ? '' : 's')
          )}
          {f.edit.tieWinnerId && f.winnerId === f.edit.tieWinnerId ? ' · Tie-break winner recorded' : ''}
        </Text>
      )}
      {(f.edit.ground || t.ground) && (
        <Text style={meta}>
          <Ionicons name="location-outline" size={13} color={palette.sub} /> {f.edit.ground || t.ground}
        </Text>
      )}
      {f.status !== 'bye' && f.status !== 'waiting' && (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 7,
            borderTopWidth: 1,
            borderColor: palette.divider,
            paddingTop: 10,
          }}
        >
          <View style={{ flex: 1 }}>
            <Action
              label={
                canOpen
                  ? done
                    ? 'View scorecard'
                    : f.status === 'tie-break'
                      ? 'View tied scorecard'
                      : 'Continue scoring'
                  : f.status === 'ready'
                    ? 'Set up match'
                    : f.status === 'tie-break'
                      ? 'Record tie-break'
                      : 'Manage fixture'
              }
              icon={canOpen ? 'clipboard-outline' : f.status === 'ready' ? 'play-outline' : 'settings-outline'}
              secondary={done || f.status === 'no-result' || f.status === 'review'}
              onPress={() =>
                canOpen && f.match
                  ? router.push({ pathname: '/match/[id]', params: { id: f.match.config.id } })
                  : open()
              }
            />
          </View>
          {canOpen && (
            <IconButton
              label={'Fixture details ' + fixtureName(f, 0) + ' vs ' + fixtureName(f, 1)}
              icon="calendar-outline"
              onPress={open}
            />
          )}
        </View>
      )}
    </Card>
  );
}
export default function TournamentScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, ready, error } = useData();
  const t = data.tournaments.find((x) => x.id === id);
  const view = useMemo(() => (t ? tournamentView(t, data.matches) : null), [t, data.matches]);
  if (error)
    return (
      <Screen>
        <Back title="Tournament" />
        <Body>{error}</Body>
      </Screen>
    );
  if (!ready) return <Loading />;
  if (!t || !view)
    return (
      <Screen>
        <Back title="Tournament" />
        <Body>Tournament not found.</Body>
      </Screen>
    );
  return <TournamentDetail key={t.id} t={t} view={view} />;
}
function TournamentDetail({ t, view }: { t: Tournament; view: TournamentView }) {
  const pull = usePull();
  const { palette, isDark } = useTheme();
  const meta = { color: palette.sub, fontSize: 12, fontWeight: '600' as const };
  const { data, commit } = useData();
  const { notify } = useFeedback();
  const { session, loading: cloudLoading } = useCloud();
  const studio = useShareStudio();
  const [publishConfirm, setPublishConfirm] = useState(false),
    [publishing, setPublishing] = useState(false);
  const publishLock = useRef(false);
  const [tab, setTab] = useState<Tab>('Fixtures'),
    [filter, setFilter] = useState<'All' | 'Upcoming' | 'Live' | 'Results' | 'Playoffs'>('All'),
    [leaderMode, setLeaderMode] = useState<'Runs' | 'Wickets'>('Runs'),
    [search, setSearch] = useState(''),
    [archiveConfirm, setArchiveConfirm] = useState(false),
    [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const tabs: Tab[] =
    t.format === 'knockout' ? ['Fixtures', 'Leaders', 'Squads'] : ['Fixtures', 'Table', 'Leaders', 'Squads'];
  const fixtures = useMemo(
    () =>
      view.fixtures.filter((f) =>
        filter === 'Playoffs'
          ? f.stage !== 'league'
          : filter === 'All' ||
            (filter === 'Upcoming'
              ? ['ready', 'waiting'].includes(f.status)
              : filter === 'Live'
                ? ['live', 'tie-break', 'review'].includes(f.status)
                : ['completed', 'no-result', 'bye'].includes(f.status))
      ),
    [view.fixtures, filter]
  );
  const leaders = useMemo(
    () =>
      view.leaders
        .filter(
          (l) =>
            (leaderMode === 'Runs' ? l.batted : l.bowled) &&
            (l.name + ' ' + l.team.name).toLowerCase().includes(search.trim().toLowerCase())
        )
        .sort((a, b) =>
          leaderMode === 'Runs'
            ? b.runs - a.runs || b.highScore - a.highScore || a.balls - b.balls || a.name.localeCompare(b.name)
            : b.wickets - a.wickets ||
              (a.bowledBalls ? a.conceded / a.bowledBalls : Infinity) -
                (b.bowledBalls ? b.conceded / b.bowledBalls : Infinity) ||
              a.name.localeCompare(b.name)
        ),
    [view.leaders, leaderMode, search]
  );
  async function update(task: (old: Tournament) => Tournament, title: string) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      await commit((d) => ({ ...d, tournaments: d.tournaments.map((x) => (x.id === t.id ? task(x) : x)) }));
      notify({ title, tone: 'success' });
    } catch (e) {
      notify({ title: 'Could not save changes', detail: String(e), tone: 'error' });
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function refreshRoster(team: Team) {
    const saved = data.teams.find((x) => x.id === team.id);
    if (!saved || t.phase === 'cancelled') return;
    if (
      t.rules &&
      (saved.players.length < 11 || saved.players.length > 15 || view.fixtures.some((f) => f.match))
    ) {
      notify({ title: 'Squads need 11–15 players and lock when play begins', tone: 'warning' });
      return;
    }
    await update(
      (old) => ({
        ...old,
        teams: old.teams.map((x) =>
          x.id === team.id ? { ...x, roles: saved.roles, players: [...saved.players] } : x
        ),
      }),
      'Roster updated for future fixtures'
    );
  }
  async function publish() {
    if (!session || publishLock.current) return;
    publishLock.current = true;
    setPublishing(true);
    try {
      const result = await api<LiveTournamentDetail>('/live-tournaments', {
        method: 'POST',
        token: session.access_token,
        body: {
          listed: true,
          tournament: t,
          matches: data.matches.filter((m) => view.fixtures.some((f) => f.matchId === m.config.id)),
        },
      });
      setPublishConfirm(false);
      router.push({ pathname: '/tournaments/online', params: { id: result.id } });
      notify({
        title: 'Live tournament opened',
        detail: 'Use the online copy for live scoring.',
        tone: 'success',
      });
    } catch (e) {
      notify({ title: 'Could not publish tournament', detail: String(e), tone: 'error' });
    } finally {
      publishLock.current = false;
      setPublishing(false);
    }
  }
  const openPosters = () =>
    studio.openTournament({
      name: t.name,
      format: t.format,
      completed: view.completed,
      total: view.total,
      finished: view.finished,
      champion: view.champion,
      table: view.table,
      leaders: view.leaders,
      origin: 'offline',
    });
  const v2Status = deriveTournamentStatus(t, view);
  const nextHint = getNextActionHint(v2Status, {
    teamCount: t.teams.length,
    completed: view.completed,
    total: view.total,
    unscheduledCount: view.fixtures.filter((f) => f.status !== 'bye' && !f.edit.date).length,
    needsTieBreak: view.fixtures.some((f) => f.status === 'tie-break'),
  });
  const header = (
    <View style={{ gap: 10 }}>
      <TournamentBanner event={t} summary={view} role="On device" />
      <NextActionCard
        hint={nextHint}
        onPress={() => {
          if (nextHint.target === 'manage') router.push({ pathname: '/tournaments/manage', params: { id: t.id, local: '1' } });
          else if (nextHint.target === 'awards') router.push({ pathname: '/tournaments/awards', params: { id: t.id } });
          else if (nextHint.target === 'edit') router.push({ pathname: '/tournaments/create', params: { id: t.id } });
          else if (nextHint.target === 'table') setTab('Table');
          else setTab('Fixtures');
        }}
      />
      <View style={{ flexDirection: 'row', gap: 7 }}>
        {!t.archived && (
          <TournamentAction
            label="Manage"
            icon="options-outline"
            onPress={() => router.push({ pathname: '/tournaments/manage', params: { id: t.id, local: '1' } })}
          />
        )}
        {!t.archived && (
          <TournamentAction
            label="Schedule"
            icon="calendar-outline"
            onPress={() => router.push({ pathname: '/tournaments/schedule', params: { id: t.id } })}
          />
        )}
        <TournamentAction
          label="Awards"
          icon="trophy-outline"
          onPress={() => router.push({ pathname: '/tournaments/awards', params: { id: t.id } })}
        />
        <TournamentAction label="Posters" icon="image-outline" onPress={openPosters} />
        <TournamentAction
          label="Go live"
          icon="radio-outline"
          primary
          disabled={!!t.archived || t.phase === 'cancelled' || publishing || cloudLoading}
          onPress={() => (session ? setPublishConfirm((v) => !v) : router.push('/(tabs)/profile'))}
        />
      </View>
      {publishConfirm && (
        <Card>
          <Heading>Publish an online copy?</Heading>
          <Body>
            Team and recorded player names, scores and standings will be listed publicly in Discover and visible by
            link. Keep scoring in the online copy; the local version stays unchanged. You can hide the public link
            later.
          </Body>
          <Action
            label={publishing ? 'Publishing…' : 'Publish or open live copy'}
            disabled={publishing}
            onPress={() => void publish()}
          />
          <Action label="Cancel" secondary onPress={() => setPublishConfirm(false)} />
        </Card>
      )}
      <TournamentTabs items={tabs} selected={tab} select={setTab} bracket={t.format === 'knockout'} />
    </View>
  );
  return (
    <Screen scroll={false}>
      <Back
        title="Tournament"
        right={
          <IconButton
            label="Tournament settings"
            icon="settings-outline"
            onPress={() => router.push({ pathname: '/tournaments/create', params: { id: t.id } })}
          />
        }
      />

      {tab === 'Fixtures' ? (
        <FlatList
          {...pull}
          data={fixtures}
          keyExtractor={(f) => f.key}
          initialNumToRender={4}
          windowSize={5}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ gap: 10, paddingBottom: 18 }}
          ListHeaderComponent={
            <View style={{ gap: 12 }}>
              {header}
              {view.needsReview && (
                <Card style={{ backgroundColor: isDark ? '#3F1F2E' : '#F7DFE6' }}>
                  <Body>Some fixtures need review. Conflicting scorecards are not counted in the standings.</Body>
                </Card>
              )}
              <Bracket fixtures={view.fixtures}/>
              <FixtureFilters
                items={
                  [
                    'All',
                    'Upcoming',
                    'Live',
                    'Results',
                    ...(['league-semis', 'league-playoffs'].includes(t.format) ? ['Playoffs' as const] : []),
                  ] as const
                }
                selected={filter}
                select={setFilter}
              />
            </View>
          }
          renderItem={({ item, index }) => (
            <View style={{ gap: 7 }}>
              {(index === 0 || roundName(fixtures[index - 1]) !== roundName(item)) && (
                <Text
                  style={{
                    fontFamily: 'PlusJakartaSans_800ExtraBold',
                    fontSize: 16,
                    color: palette.ink,
                    marginTop: 6,
                  }}
                >
                  {item.roundLabel}
                </Text>
              )}
              <FixtureCard t={t} f={item} />
            </View>
          )}
          ListEmptyComponent={<Empty title="No fixtures in this view" detail="Choose another filter." />}
        />
      ) : tab === 'Table' ? (
        <ScrollView
          {...pull}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ gap: 10, paddingBottom: 22 }}
        >
          {header}
          <View style={s.between}>
            <Heading>Points table</Heading>
            <Text style={meta}>League matches only</Text>
          </View>
          {t.format === 'group-knockout' ? (
            groupStandings(t, view).map((g) => (
              <View key={g.group} style={{ gap: 6 }}>
                <Heading>{g.label}</Heading>
                <Standings cut={2} rows={g.rows} />
              </View>
            ))
          ) : (
            <Standings
              cut={['league-semis', 'league-playoffs'].includes(t.format) ? 4 : t.format === 'league' ? 1 : 2}
              rows={view.table}
            />
          )}
          {['league-semis', 'league-playoffs'].includes(t.format) && <PlayoffPath fixtures={view.fixtures} />}
          <Card style={{ gap: 6, padding: 12 }}>
            <Body muted>Win 2 · Tie / no result 1 · Loss 0</Body>
            <Body muted>
              Ranked by {t.rules ? 'points, wins, NRR, head-to-head and seed' : 'points, NRR, wins and seed'}. NRR
              uses actual innings and full allotted overs when a side is all out. — means insufficient data.
            </Body>
            {t.format === 'league-final' && <Body muted>Top two qualify once league fixtures are resolved.</Body>}
          </Card>
        </ScrollView>
      ) : tab === 'Leaders' ? (
        <FlatList
          {...pull}
          data={leaders}
          keyExtractor={(p) => p.key}
          initialNumToRender={7}
          windowSize={5}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ gap: 9, paddingBottom: 22 }}
          ListHeaderComponent={
            <View style={{ gap: 10 }}>
              {header}
              <CompetitionInsights players={view.leaders}/>
              <View style={s.row}>
                <Chip label="Most runs" selected={leaderMode === 'Runs'} onPress={() => setLeaderMode('Runs')} />
                <Chip
                  label="Most wickets"
                  selected={leaderMode === 'Wickets'}
                  onPress={() => setLeaderMode('Wickets')}
                />
              </View>
              <Field
                label="Find player"
                value={search}
                onChangeText={setSearch}
                placeholder="Search player or squad"
              />
            </View>
          }
          renderItem={({ item, index }) => <LeaderCard p={item} rank={index + 1} mode={leaderMode} />}
          ListEmptyComponent={
            <Empty title="No recorded performances" detail="Complete a fixture to see the tournament leaders." />
          }
        />
      ) : (
        <ScrollView
          {...pull}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ gap: 10, paddingBottom: 24 }}
        >
          {header}
          {t.teams.map((team) => {
            const saved = data.teams.find((x) => x.id === team.id);
            return (
              <Card key={team.id} style={{ gap: 9 }}>
                <View style={s.row}>
                  <Badge team={team} size={47} />
                  <View style={{ flex: 1 }}>
                    <Heading>{team.name}</Heading>
                    <Body muted>{team.players.length} players</Body>
                  </View>
                  {saved && (
                    <IconButton
                      label={'Edit squad ' + team.name}
                      icon="create-outline"
                      onPress={() => router.push({ pathname: '/team-editor', params: { id: team.id } })}
                    />
                  )}
                </View>
                {team.players.length ? (
                  <Text style={{ fontSize: 13, lineHeight: 19, color: palette.sub }}>
                    {team.players.join(', ')}
                  </Text>
                ) : (
                  <Body muted>Players can also be entered at match start.</Body>
                )}
                {saved && (
                  <Action
                    label="Refresh roster for future fixtures"
                    secondary
                    disabled={busy || JSON.stringify(saved.players) === JSON.stringify(team.players)}
                    onPress={() => void refreshRoster(team)}
                  />
                )}
              </Card>
            );
          })}
          <Card>
            <Heading>Manage tournament</Heading>
            {archiveConfirm ? (
              <>
                <Body>
                  {t.archived
                    ? 'Restore this tournament to your list?'
                    : 'Archive this tournament? Scorecards and records will be kept.'}
                </Body>
                <Action
                  label={t.archived ? 'Restore tournament' : 'Archive tournament'}
                  disabled={busy}
                  onPress={() =>
                    void update(
                      (old) => ({ ...old, archived: old.archived ? undefined : true }),
                      t.archived ? 'Tournament restored' : 'Tournament archived'
                    ).then(() => setArchiveConfirm(false))
                  }
                />
                <Action label="Cancel" secondary onPress={() => setArchiveConfirm(false)} />
              </>
            ) : (
              <Action
                label={t.archived ? 'Restore tournament' : 'Archive tournament'}
                icon="archive-outline"
                secondary
                onPress={() => setArchiveConfirm(true)}
              />
            )}
          </Card>
        </ScrollView>
      )}
    </Screen>
  );
}
